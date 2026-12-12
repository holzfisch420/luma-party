/**
 * Server-Engine für Ablegespiele – gemeinsam für Farbblitz und Tschau Sepp.
 * Die Regeln kommen als `Ruleset`, die Logik steckt in core.ts.
 */
import type { GameContext, GameEngine, GamePlayer, TimerHandle } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { callFinal, callLast, catchPlayer, current, deal, draw, pass, play, playable, removePlayer, roundPoints, top, type CardBase, type Ruleset, type Table } from './core';
import type { AblegePrivate, AblegePublic, AblegeSettings } from './types';

const ROUND_END_MS = 9000;
const OVER_MS = 6000;

export class AblegeEngine<C extends CardBase> implements GameEngine<AblegePublic<C>, AblegePrivate<C>> {
  private table!: Table<C>;
  private phase: AblegePublic<C>['phase'] = 'play';
  private round = 1;
  private scores: Record<PlayerId, number> = {};
  private roundWinner: PlayerId | null = null;
  private roundPts: Record<PlayerId, number> | null = null;
  private reveal: Record<PlayerId, C[]> | null = null;
  private turnEndsAt: number | null = null;
  private phaseEndsAt: number | null = null;
  private turnTimer: TimerHandle | null = null;
  private catchTimer: TimerHandle | null = null;
  private turnWho: PlayerId | null = null;
  private lastSeq = -1;
  private forceTimer = false;
  private seats: PlayerId[] = [];
  private finished = false;

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: AblegeSettings,
    private readonly rules: Ruleset<C>,
    private readonly label: string,
  ) {}

  start(): void {
    this.seats = this.ctx.getPlayers().filter((p) => p.isConnected).map((p) => p.id);
    for (const id of this.seats) this.scores[id] = 0;
    this.newRound();
  }

  dispose(): void {}

  private newRound() {
    const seats = this.seats.filter((id) => this.ctx.getPlayer(id));
    this.table = deal(this.rules, seats, { handSize: this.settings.handSize, stacking: this.settings.stacking }, Math.random, this.round - 1);
    // Startkarte mit Wirkung? Nur die Farbe zählt, Wunschkarten ohne Wunsch: erste Person wünscht beim Spielen
    this.phase = 'play';
    this.roundWinner = null;
    this.roundPts = null;
    this.reveal = null;
    this.phaseEndsAt = null;
    this.forceTimer = true;
    this.afterChange();
  }

  getPublicState(): AblegePublic<C> {
    const t = this.table;
    const counts: Record<PlayerId, number> = {};
    for (const id of t.order) counts[id] = t.hands[id]?.length ?? 0;
    return {
      phase: this.phase,
      round: this.round,
      rounds: this.settings.rounds,
      order: t.order,
      turn: this.phase === 'play' ? current(t) : null,
      dir: t.dir,
      counts,
      pile: t.discard.slice(-8),
      drawPileCount: t.drawPile.length,
      wish: t.wish,
      pendingDraw: t.pendingDraw,
      hasDrawn: !!t.drawn,
      called: [...t.called],
      finalCalled: [...t.finalCalled],
      catchable: t.catchable,
      last: t.last,
      scores: { ...this.scores },
      roundWinner: this.roundWinner,
      roundPoints: this.roundPts,
      turnEndsAt: this.turnEndsAt,
      phaseEndsAt: this.phaseEndsAt,
      reveal: this.reveal,
    };
  }

  getPrivateState(id: PlayerId): AblegePrivate<C> | null {
    const hand = this.table.hands[id];
    if (!hand) return null;
    return { hand, playable: this.phase === 'play' ? playable(this.rules, this.table, id) : [] };
  }

  handleAction(id: PlayerId, type: string, payload: unknown): void {
    if (this.phase !== 'play') return;
    const t = this.table;
    const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    const now = this.ctx.now();
    let res: { ok: boolean; error?: string } = { ok: false };
    switch (type) {
      case 'play':
        res = play(this.rules, t, { handSize: this.settings.handSize, stacking: this.settings.stacking }, id, String(data.cardId ?? ''), typeof data.wish === 'string' ? data.wish : null, now);
        break;
      case 'draw':
        res = draw(this.rules, t, id);
        break;
      case 'pass':
        res = pass(t, id);
        break;
      case 'call':
        res = callLast(t, id);
        break;
      case 'final':
        res = callFinal(t, id);
        break;
      case 'catch':
        res = catchPlayer(t, id, String(data.target ?? ''), now);
        break;
      default:
        return;
    }
    if (!res.ok) {
      if (res.error && type !== 'catch') this.ctx.notify(id, 'error', res.error);
      if (type === 'catch') this.ctx.notify(id, 'info', res.error ?? 'Zu spät!');
      return;
    }
    this.afterChange();
  }

  /** nach jeder Änderung: Sieg prüfen, Timer setzen, verschicken */
  private afterChange() {
    const t = this.table;
    if (t.winner && this.phase === 'play') return this.endRound();
    // Erwischen-Fenster
    this.catchTimer?.cancel();
    if (t.catchable) {
      const c = t.catchable;
      this.catchTimer = this.ctx.setTimer(Math.max(0, c.until - this.ctx.now()) + 50, () => {
        if (this.table.catchable === c) {
          this.table.catchable = null;
          this.ctx.publishState();
        }
      });
    }
    // Zugzeit: neu, wenn jemand anderes dran ist oder die Person selbst etwas gemacht hat
    const who = current(t);
    const own = t.seq !== this.lastSeq && t.last?.by === who && ['play', 'draw', 'pass', 'penalty'].includes(t.last.kind);
    if (who !== this.turnWho || own || this.forceTimer) this.armTurnTimer();
    this.turnWho = who;
    this.lastSeq = t.seq;
    this.forceTimer = false;
    this.ctx.publishState();
  }

  private armTurnTimer() {
    this.turnTimer?.cancel();
    if (!this.settings.turnSeconds) {
      this.turnEndsAt = null;
      return;
    }
    const who = current(this.table);
    // nicht verbundene Personen nicht ewig warten lassen
    const connected = this.ctx.getPlayer(who)?.isConnected ?? false;
    const ms = (connected ? this.settings.turnSeconds : 4) * 1000;
    this.turnEndsAt = this.ctx.now() + ms;
    this.turnTimer = this.ctx.setTimer(ms, () => {
      if (this.phase !== 'play' || current(this.table) !== who) return;
      if (this.table.drawn) pass(this.table, who);
      else draw(this.rules, this.table, who, Math.random, 'timeout');
      this.forceTimer = true;
      this.afterChange();
    });
  }

  private endRound() {
    const t = this.table;
    this.turnTimer?.cancel();
    this.catchTimer?.cancel();
    this.turnEndsAt = null;
    const w = t.winner!;
    const pts = roundPoints(this.rules, t);
    const gain = Object.entries(pts).reduce((s, [id, p]) => (id === w ? s : s + p), 0);
    this.scores[w] = (this.scores[w] ?? 0) + gain;
    this.roundWinner = w;
    this.roundPts = pts;
    this.reveal = Object.fromEntries(t.order.map((id) => [id, t.hands[id] ?? []]));
    const last = this.round >= this.settings.rounds;
    this.phase = last ? 'over' : 'roundEnd';
    this.phaseEndsAt = this.ctx.now() + (last ? OVER_MS + 3000 : ROUND_END_MS);
    this.ctx.publishState();
    this.ctx.setTimer(last ? OVER_MS + 3000 : ROUND_END_MS, () => {
      if (last) return this.finish();
      this.round++;
      this.newRound();
    });
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.ctx.endGame({ scores: { ...this.scores }, summary: `${this.label} · ${this.settings.rounds} ${this.settings.rounds === 1 ? 'Runde' : 'Runden'} · Punkte = Karten der anderen` });
  }

  onPlayerLeft(p: GamePlayer): void {
    if (!this.table.hands[p.id]) return;
    removePlayer(this.table, p.id);
    this.seats = this.seats.filter((id) => id !== p.id);
    if (this.table.order.length < 2 && this.phase === 'play') {
      if (this.table.order[0]) this.table.winner = this.table.order[0];
    }
    if (this.phase === 'play') {
      this.forceTimer = true;
      this.afterChange();
    } else this.ctx.publishState();
  }

  onPlayerDisconnected(p: GamePlayer): void {
    // Zug läuft über den Timer weiter; sofort kürzen, wenn die Person dran ist
    if (this.phase === 'play' && current(this.table) === p.id) {
      this.forceTimer = true;
      this.afterChange();
    }
  }

  /** für Tests */
  get state() {
    return this.table;
  }
  topCard() {
    return top(this.table);
  }
}
