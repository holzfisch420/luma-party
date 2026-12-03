/**
 * „Wessen Foto?“ – Server-Engine.
 *
 * Ablauf je Runde: kurzes Intro → Foto wird „entwickelt“, alle außer der Besitzerin/dem Besitzer
 * tippen, wem es gehört → Auflösung. Richtig: 100 + Tempo-Bonus. Wer das Foto geteilt hat, bekommt
 * für jede getäuschte Person Punkte.
 */
import type { GameContext, GameEngine, GamePhoto, GamePlayer, ServerGameModule, TimerHandle } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { DEFAULT_WESSEN_SETTINGS, parseWessenSettings, POINTS, TIMING, wessenMeta, type WessenSettings } from './game-config';
import type { WessenPhase, WessenPrivateState, WessenPublicState, WessenReveal } from './types';

function shuffle<T>(list: readonly T[], rnd = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Fotos so mischen, dass die Besitzer:innen sich abwechseln (nie zweimal dieselbe Person hintereinander, wenn möglich) */
export function buildPhotoDeck(photos: readonly GamePhoto[], rounds: number, rnd = Math.random): GamePhoto[] {
  const byOwner = new Map<PlayerId, GamePhoto[]>();
  for (const p of shuffle(photos, rnd)) byOwner.set(p.ownerId, [...(byOwner.get(p.ownerId) ?? []), p]);
  const deck: GamePhoto[] = [];
  let last: PlayerId | null = null;
  while (deck.length < rounds) {
    // die Person mit den meisten übrigen Fotos zuerst (Gleichstand zufällig), aber nicht zweimal hintereinander
    const owners = shuffle([...byOwner.keys()].filter((o) => byOwner.get(o)!.length > 0), rnd).sort((a, b) => byOwner.get(b)!.length - byOwner.get(a)!.length);
    if (!owners.length) break;
    const owner = owners.find((o) => o !== last) ?? owners[0]!;
    deck.push(byOwner.get(owner)!.shift()!);
    last = owner;
  }
  return deck;
}

export function pointsForGuess(elapsedMs: number, totalMs: number): number {
  const f = Math.min(1, Math.max(0, elapsedMs / totalMs));
  return POINTS.correct + Math.round(POINTS.speed * (1 - f));
}

export class WessenEngine implements GameEngine<WessenPublicState, WessenPrivateState> {
  private phase: WessenPhase = 'intro';
  private deck: GamePhoto[] = [];
  private round = 0;
  private current: GamePhoto = { id: '', ownerId: '', caption: '', url: '' };
  private seed = 0;
  private guessStartsAt = 0;
  private phaseEndsAt = 0;
  private candidates: PlayerId[] = [];
  private votes = new Map<PlayerId, { target: PlayerId; at: number }>();
  private reveal: WessenReveal | null = null;
  private scores = new Map<PlayerId, number>();
  private timer: TimerHandle | null = null;
  private finished = false;
  private total = 0;

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: WessenSettings,
  ) {}

  start(): void {
    for (const p of this.ctx.getPlayers()) this.scores.set(p.id, 0);
    this.deck = buildPhotoDeck(this.ctx.getPhotos?.() ?? [], this.settings.rounds);
    this.total = this.deck.length;
    this.startRound();
  }

  dispose(): void {
    this.timer?.cancel();
  }

  /** wer gerade tippen soll: alle Verbundenen außer der Person, der das Foto gehört */
  private voters(): PlayerId[] {
    return this.ctx
      .getPlayers()
      .filter((p) => p.isConnected && p.id !== this.current.ownerId)
      .map((p) => p.id);
  }

  getPublicState(): WessenPublicState {
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.total,
      photo: { url: this.current.url, seed: this.seed },
      guessStartsAt: this.guessStartsAt,
      phaseEndsAt: this.phaseEndsAt,
      candidates: [...this.candidates],
      voted: [...this.votes.keys()],
      reveal: this.reveal,
      scores: Object.fromEntries(this.scores),
    };
  }

  getPrivateState(playerId: PlayerId): WessenPrivateState {
    return { vote: this.votes.get(playerId)?.target ?? null, ownPhoto: this.current.ownerId === playerId };
  }

  handleAction(playerId: PlayerId, type: string, payload: unknown): void {
    if (this.finished || this.phase !== 'guess' || type !== 'vote') return;
    if (playerId === this.current.ownerId || this.votes.has(playerId) || !this.ctx.getPlayer(playerId)) return;
    const target = (payload as { target?: unknown } | null)?.target;
    if (typeof target !== 'string' || target === playerId || !this.candidates.includes(target)) return;
    this.votes.set(playerId, { target, at: this.ctx.now() });
    const voters = this.voters();
    if (voters.length > 0 && voters.every((id) => this.votes.has(id))) this.finishRound();
    else this.ctx.publishState();
  }

  onPlayerJoined(p: GamePlayer): void {
    if (!this.scores.has(p.id)) this.scores.set(p.id, 0);
    this.ctx.publishState();
  }

  onPlayerLeft(): void {
    if (this.phase === 'guess') {
      const voters = this.voters();
      if (voters.length > 0 && voters.every((id) => this.votes.has(id))) return this.finishRound();
    }
    this.ctx.publishState();
  }

  onPlayerDisconnected(): void {
    this.onPlayerLeft();
  }

  onPlayerReconnected(): void {
    this.ctx.publishState();
  }

  private setPhase(phase: WessenPhase, ms: number, onEnd: () => void) {
    this.timer?.cancel();
    this.phase = phase;
    this.phaseEndsAt = this.ctx.now() + ms;
    this.timer = this.ctx.setTimer(ms, onEnd);
    this.ctx.publishState();
  }

  private startRound() {
    // Fotos von Personen, die gegangen sind, überspringen
    let next = this.deck.shift();
    while (next && !this.ctx.getPlayer(next.ownerId)) {
      this.total--;
      next = this.deck.shift();
    }
    if (!next) return this.finish();
    this.round++;
    this.current = next;
    this.seed = Math.floor(Math.random() * 1_000_000);
    this.candidates = this.ctx.getPlayers().map((p) => p.id);
    this.votes.clear();
    this.reveal = null;
    this.guessStartsAt = this.ctx.now() + TIMING.introSeconds * 1000;
    this.setPhase('intro', TIMING.introSeconds * 1000, () => {
      this.guessStartsAt = this.ctx.now();
      this.setPhase('guess', this.settings.seconds * 1000, () => this.finishRound());
    });
  }

  private finishRound() {
    const owner = this.current.ownerId;
    const gained: Record<PlayerId, number> = {};
    const votes: Record<PlayerId, PlayerId> = {};
    let fooled = 0;
    for (const [voter, v] of this.votes) {
      votes[voter] = v.target;
      if (v.target === owner) gained[voter] = pointsForGuess(v.at - this.guessStartsAt, this.settings.seconds * 1000);
      else fooled++;
    }
    if (fooled > 0) gained[owner] = fooled * POINTS.fooled;
    for (const [id, pts] of Object.entries(gained)) this.scores.set(id, (this.scores.get(id) ?? 0) + pts);
    this.reveal = { ownerId: owner, votes, gained };
    this.setPhase('reveal', TIMING.revealSeconds * 1000, () => (this.deck.length ? this.startRound() : this.finish()));
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.timer?.cancel();
    const scores: Record<PlayerId, number> = {};
    for (const p of this.ctx.getPlayers()) scores[p.id] = this.scores.get(p.id) ?? 0;
    this.ctx.endGame({ scores, summary: `${this.round} ${this.round === 1 ? 'Foto' : 'Fotos'} entwickelt` });
  }
}

export const wessenServerModule: ServerGameModule<WessenSettings> = {
  meta: wessenMeta,
  defaultSettings: DEFAULT_WESSEN_SETTINGS,
  parseSettings: parseWessenSettings,
  canStart(players, _settings, _services, photos = []) {
    const connected = players.filter((p) => p.isConnected);
    if (connected.length < wessenMeta.minPlayers) return `„Wessen Foto?“ braucht mindestens ${wessenMeta.minPlayers} Personen.`;
    const owners = new Set(photos.filter((p) => players.some((x) => x.id === p.ownerId)).map((p) => p.ownerId));
    if (owners.size < 2) return 'Mindestens zwei Personen müssen auf dem Handy Fotos teilen.';
    return null;
  },
  createEngine(ctx, settings) {
    return new WessenEngine(ctx, settings);
  },
};
