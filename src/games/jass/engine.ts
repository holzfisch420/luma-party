/**
 * Schieber-Jass – Server-Engine. Plätze 0–3 im Uhrzeigersinn, Team = Platz % 2.
 * Leere Plätze (und Leute, die gehen) übernehmen Computer-Jasser.
 */
import type { GameContext, GameEngine, GamePlayer, TimerHandle } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { botChooseMode, botPlay, cardPoints, deal, findWeis, hasStoeck, legalCards, MODE_MULT, MODES, shuffle, sortHand, trickWinner, weisWinner, type JassCard, type Mode, type Play, type Weis } from './core';
import type { JassEvent, JassPrivate, JassPublic, JassSeat, JassSettings } from './types';

const BOT_NAMES = ['Ueli', 'Vreni', 'Hansruedi'];
const TRICK_MS = 1700;
const HAND_END_MS = 9000;
const OVER_MS = 8000;
const BOT_MS = 950;

export class JassEngine implements GameEngine<JassPublic, JassPrivate> {
  private seats: JassSeat[] = [];
  private hands: JassCard[][] = [[], [], [], []];
  private phase: JassPublic['phase'] = 'choose';
  private totals: [number, number] = [0, 0];
  private handNo = 0;
  private declarer = 0;
  private chooser = 0;
  private pushed = false;
  private mode: Mode | null = null;
  private turn: number | null = null;
  private trick: Play[] = [];
  private shownWinner: number | null = null;
  private lastTrick: JassPublic['lastTrick'] = null;
  private tricks: [number, number] = [0, 0];
  private handPts: [number, number] = [0, 0];
  private bonus: [number, number] = [0, 0];
  private trickNo = 0;
  private pendingWeis: Weis[] = [];
  private weis: JassPublic['weis'] = null;
  private stoeckSeat: number | null = null;
  private stoeckShown = 0;
  private event: JassEvent | null = null;
  private seq = 0;
  private turnEndsAt: number | null = null;
  private phaseEndsAt: number | null = null;
  private handResult: JassPublic['handResult'] = null;
  private winner: number | null = null;
  private timer: TimerHandle | null = null;

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: JassSettings,
    private readonly rnd: () => number = Math.random,
  ) {}

  start(): void {
    let humans = this.ctx.getPlayers().filter((p) => p.isConnected).slice(0, 4);
    if (this.settings.teams === 'random') humans = shuffle(humans, this.rnd);
    const at: (GamePlayer | null)[] = [null, null, null, null];
    if (humans.length === 2 && this.settings.teams === 'together') {
      at[0] = humans[0]!;
      at[2] = humans[1]!;
    } else humans.forEach((h, i) => (at[i] = h));
    let b = 0;
    this.seats = at.map((p, i) => (p ? { id: p.id, name: p.name, bot: false } : { id: `bot-${i}`, name: BOT_NAMES[b++ % BOT_NAMES.length]!, bot: true }));
    this.declarer = Math.floor(this.rnd() * 4);
    this.newHand(true);
  }

  dispose(): void {
    this.timer?.cancel();
  }

  // ---------- Ablauf ----------

  private emit(e: Omit<JassEvent, 'seq'>) {
    this.event = { ...e, seq: ++this.seq };
  }

  private newHand(first = false) {
    if (!first) this.declarer = (this.declarer + 1) % 4;
    this.handNo++;
    this.hands = deal(this.rnd);
    this.phase = 'choose';
    this.chooser = this.declarer;
    this.pushed = false;
    this.mode = null;
    this.turn = null;
    this.trick = [];
    this.shownWinner = null;
    this.lastTrick = null;
    this.tricks = [0, 0];
    this.handPts = [0, 0];
    this.bonus = [0, 0];
    this.trickNo = 0;
    this.pendingWeis = [];
    this.weis = null;
    this.stoeckSeat = null;
    this.stoeckShown = 0;
    this.handResult = null;
    this.phaseEndsAt = null;
    this.emit({ kind: 'deal', seat: this.declarer });
    this.schedule();
  }

  /** Timer für die Person/den Computer, der gerade handeln muss */
  private schedule() {
    this.timer?.cancel();
    this.timer = null;
    this.turnEndsAt = null;
    const actor = this.phase === 'choose' ? this.chooser : this.phase === 'play' ? this.turn : null;
    if (actor !== null) {
      const s = this.seats[actor]!;
      const gone = !s.bot && !this.ctx.getPlayer(s.id)?.isConnected;
      if (s.bot || gone) this.timer = this.ctx.setTimer(s.bot ? BOT_MS + this.rnd() * 500 : 3000, () => this.auto(actor, false));
      else if (this.settings.turnSeconds > 0) {
        const ms = this.settings.turnSeconds * 1000;
        this.turnEndsAt = this.ctx.now() + ms;
        this.timer = this.ctx.setTimer(ms, () => this.auto(actor, true));
      }
    }
    this.ctx.publishState();
  }

  private auto(seat: number, timeout: boolean) {
    if (timeout) this.emit({ kind: 'timeout', seat });
    if (this.phase === 'choose' && this.chooser === seat) {
      const c = botChooseMode(this.hands[seat]!, !this.pushed);
      if (c === 'push') this.push(seat);
      else this.choose(seat, c);
    } else if (this.phase === 'play' && this.turn === seat && this.mode) {
      this.playCard(seat, botPlay(this.hands[seat]!, this.trick, this.mode, seat).id);
    }
  }

  private push(seat: number) {
    if (this.phase !== 'choose' || this.chooser !== seat || this.pushed) return;
    this.pushed = true;
    this.chooser = (this.declarer + 2) % 4;
    this.emit({ kind: 'push', seat });
    this.schedule();
  }

  private choose(seat: number, mode: Mode) {
    if (this.phase !== 'choose' || this.chooser !== seat) return;
    this.mode = mode;
    this.hands = this.hands.map((h) => sortHand(h, mode));
    this.phase = 'play';
    this.turn = this.declarer;
    this.pendingWeis = this.settings.weis ? this.hands.flatMap((h, s) => findWeis(h, s, mode)) : [];
    this.stoeckSeat = this.hands.findIndex((h) => hasStoeck(h, mode));
    if (this.stoeckSeat < 0) this.stoeckSeat = null;
    this.emit({ kind: 'mode', seat, mode });
    this.schedule();
  }

  private playCard(seat: number, cardId: string) {
    if (this.phase !== 'play' || this.turn !== seat || !this.mode) return;
    const hand = this.hands[seat]!;
    const card = hand.find((c) => c.id === cardId);
    if (!card || !legalCards(hand, this.trick, this.mode).includes(card)) return;
    this.hands[seat] = hand.filter((c) => c !== card);
    this.trick.push({ seat, card });
    this.emit({ kind: 'play', seat, card });
    // Stöck: beim Ausspielen der zweiten der beiden Karten
    if (this.stoeckSeat === seat && card.suit === this.mode && (card.rank === 'K' || card.rank === 'O')) {
      this.stoeckShown++;
      if (this.stoeckShown === 2) {
        this.bonus[seat % 2] += 20;
        this.emit({ kind: 'stoeck', seat, team: seat % 2, points: 20 });
      }
    }
    if (this.trick.length < 4) {
      this.turn = (seat + 1) % 4;
      this.schedule();
      return;
    }
    // Stich komplett – kurz zeigen
    this.shownWinner = this.trick[trickWinner(this.trick, this.mode)]!.seat;
    this.phase = 'trick';
    this.turn = null;
    this.schedule();
    this.timer = this.ctx.setTimer(TRICK_MS, () => this.resolveTrick());
  }

  private resolveTrick() {
    if (this.phase !== 'trick' || !this.mode || this.shownWinner === null) return;
    const w = this.shownWinner;
    const team = w % 2;
    this.trickNo++;
    let pts = this.trick.reduce((s, p) => s + cardPoints(p.card, this.mode!), 0);
    if (this.trickNo === 9) pts += 5;
    this.handPts[team] += pts;
    this.tricks[team]++;
    this.lastTrick = { plays: this.trick, winner: w, points: pts };
    this.trick = [];
    this.shownWinner = null;
    this.emit({ kind: 'trick', seat: w, team, points: pts });
    // Weis nach dem ersten Stich
    if (this.trickNo === 1 && this.pendingWeis.length) {
      const wt = weisWinner(this.pendingWeis, this.declarer);
      if (wt !== null) {
        const list = this.pendingWeis.filter((x) => x.seat % 2 === wt);
        const sum = list.reduce((s, x) => s + x.points, 0);
        this.bonus[wt] += sum;
        this.weis = { team: wt, list };
        this.emit({ kind: 'weis', team: wt, points: sum });
      }
    }
    if (this.trickNo === 9) return this.endHand();
    this.phase = 'play';
    this.turn = w;
    this.schedule();
  }

  private endHand() {
    const mult = this.settings.multipliers && this.mode ? MODE_MULT[this.mode] : 1;
    const match = this.tricks[0] === 9 ? 0 : this.tricks[1] === 9 ? 1 : null;
    const gained: [number, number] = [0, 1].map((t) => (this.handPts[t]! + (match === t ? 100 : 0) + this.bonus[t]!) * mult) as [number, number];
    this.totals = [this.totals[0] + gained[0], this.totals[1] + gained[1]];
    this.handResult = { gained, match, mult };
    this.emit(match !== null ? { kind: 'match', team: match, points: gained[match] } : { kind: 'hand' });
    const reached = this.totals.map((v) => v >= this.settings.target);
    this.phase = 'handEnd';
    this.turn = null;
    if (reached[0] || reached[1]) {
      this.winner = reached[0] && reached[1] ? (this.totals[0] >= this.totals[1] ? 0 : 1) : reached[0] ? 0 : 1;
      this.phaseEndsAt = this.ctx.now() + HAND_END_MS;
      this.schedule();
      this.timer = this.ctx.setTimer(HAND_END_MS, () => this.finish());
      return;
    }
    this.phaseEndsAt = this.ctx.now() + HAND_END_MS;
    this.schedule();
    this.timer = this.ctx.setTimer(HAND_END_MS, () => this.newHand());
  }

  private finish() {
    this.phase = 'over';
    this.emit({ kind: 'over', team: this.winner ?? 0 });
    this.phaseEndsAt = this.ctx.now() + OVER_MS;
    this.schedule();
    this.timer = this.ctx.setTimer(OVER_MS, () => {
      const scores: Record<PlayerId, number> = {};
      for (const p of this.ctx.getPlayers()) {
        const i = this.seats.findIndex((s) => s.id === p.id);
        if (i >= 0) scores[p.id] = this.totals[i % 2]!;
      }
      const w = this.winner ?? 0;
      const names = this.seats.filter((_, i) => i % 2 === w).map((s) => s.name).join(' & ');
      this.ctx.endGame({ scores, summary: `${names} gewinnen den Jass mit ${this.totals[w]} zu ${this.totals[1 - w]} Punkten.` });
    });
  }

  // ---------- Zustand ----------

  getPublicState(): JassPublic {
    return {
      phase: this.phase,
      seats: this.seats,
      totals: this.totals,
      target: this.settings.target,
      handNo: this.handNo,
      declarer: this.declarer,
      chooser: this.chooser,
      pushed: this.pushed,
      mode: this.mode,
      mult: this.settings.multipliers && this.mode ? MODE_MULT[this.mode] : 1,
      turn: this.turn,
      trick: this.trick,
      trickWinner: this.shownWinner,
      lastTrick: this.lastTrick,
      tricks: this.tricks,
      handPts: this.handPts,
      bonus: this.bonus,
      counts: this.hands.map((h) => h.length),
      weis: this.weis,
      event: this.event,
      turnEndsAt: this.turnEndsAt,
      phaseEndsAt: this.phaseEndsAt,
      handResult: this.handResult,
      winner: this.winner,
    };
  }

  getPrivateState(playerId: PlayerId): JassPrivate | null {
    const seat = this.seats.findIndex((s) => s.id === playerId && !s.bot);
    if (seat < 0) return null;
    const hand = this.hands[seat]!;
    const legal = this.phase === 'play' && this.turn === seat && this.mode ? legalCards(hand, this.trick, this.mode).map((c) => c.id) : [];
    return { seat, hand, legal, canPush: this.phase === 'choose' && this.chooser === seat && !this.pushed };
  }

  handleAction(playerId: PlayerId, type: string, payload: unknown): void {
    const seat = this.seats.findIndex((s) => s.id === playerId && !s.bot);
    if (seat < 0) return;
    const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    if (type === 'push') this.push(seat);
    else if (type === 'choose' && MODES.includes(p.mode as Mode)) this.choose(seat, p.mode as Mode);
    else if (type === 'play' && typeof p.cardId === 'string') this.playCard(seat, p.cardId);
  }

  onPlayerLeft(player: GamePlayer): void {
    const i = this.seats.findIndex((s) => s.id === player.id);
    if (i < 0) return;
    const used = new Set(this.seats.filter((s) => s.bot).map((s) => s.name));
    this.seats = this.seats.map((s, k) => (k === i ? { id: `bot-${k}`, name: BOT_NAMES.find((n) => !used.has(n)) ?? 'Bot', bot: true } : s));
    this.ctx.notify('all', 'info', `${player.name} ist weg – ein Computer übernimmt den Platz.`);
    this.schedule();
  }

  onPlayerDisconnected(player: GamePlayer): void {
    const i = this.seats.findIndex((s) => s.id === player.id);
    const actor = this.phase === 'choose' ? this.chooser : this.turn;
    if (i >= 0 && i === actor) this.schedule();
  }

  onPlayerReconnected(player: GamePlayer): void {
    this.onPlayerDisconnected(player);
  }
}
