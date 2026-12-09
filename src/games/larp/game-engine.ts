/**
 * Larpmaxxer – Server-Engine.
 *
 * Ablauf: Cutscene → je Frage: alle larpen eine falsche Antwort → alle suchen die Wahrheit
 * zwischen den Larps (plus einem Larp von Meister Larp) → dramatische Auflösung.
 * Nach jeder Runde die Aura-Rangliste, am Ende die Krönung.
 */
import { randomUUID } from 'node:crypto';
import type { GameContext, GameEngine, GamePlayer, ServerGameModule, TimerHandle } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { sanitizeText } from '../../shared/utils/text';
import { normalizeGuess } from '../montagsmaler/logic/word-utils';
import { factsFor, type LarpFact } from './facts';
import { ANSWER_MAX, AURA, DEFAULT_LARP_SETTINGS, larpMeta, parseLarpSettings, revealSeconds, ROUNDS, TIMING, type LarpSettings } from './game-config';
import type { CutsceneKind, LarpOption, LarpPhase, LarpPrivateState, LarpPublicState, LarpReveal, RevealEntry } from './types';

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Abstand nach Levenshtein (für „fast die Wahrheit“) */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length]!;
}

/** Ist dieser Larp (fast) die Wahrheit? */
export function isTooTrue(fact: Pick<LarpFact, 'a' | 'alts'>, text: string): boolean {
  const t = normalizeGuess(text);
  if (!t) return false;
  for (const raw of [fact.a, ...(fact.alts ?? [])]) {
    const v = normalizeGuess(raw);
    if (!v) continue;
    if (t === v) return true;
    // Wahrheit steckt im Larp („ein Kaninchen!“) – nur bei längeren Wörtern, damit „Pi“ nicht überall passt
    if (v.length >= 4 && t.includes(v)) return true;
    if (v.length >= 5 && distance(t, v) <= 1) return true;
  }
  return false;
}

interface Option extends LarpOption {
  kind: 'lie' | 'house' | 'truth';
  authors: PlayerId[];
}

export class LarpEngine implements GameEngine<LarpPublicState, LarpPrivateState> {
  private phase: LarpPhase = 'intro';
  private cutscene: CutsceneKind | null = 'welcome';
  private round = 0;
  private qIndex = 0;
  private deck: LarpFact[] = [];
  private fact: LarpFact | null = null;
  private answers = new Map<PlayerId, string>();
  private suggestions = new Map<PlayerId, string>();
  private votes = new Map<PlayerId, string>();
  private ws = new Map<PlayerId, Set<string>>();
  private options: Option[] = [];
  private reveal: LarpReveal | null = null;
  private scores = new Map<PlayerId, number>();
  private skip = new Set<PlayerId>();
  private players: PlayerId[] = [];
  private phaseEndsAt: number | null = null;
  private timer: TimerHandle | null = null;
  private finished = false;
  private winners: PlayerId[] = [];

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: LarpSettings,
  ) {}

  start(): void {
    this.players = this.ctx.getPlayers().filter((p) => p.isConnected).map((p) => p.id);
    for (const p of this.ctx.getPlayers()) this.scores.set(p.id, 0);
    this.deck = shuffle(factsFor(this.settings.categories));
    this.setPhase('intro', TIMING.welcomeSeconds, () => this.startQuestion());
  }

  dispose(): void {
    this.timer?.cancel();
  }

  private active(): PlayerId[] {
    return this.players.filter((id) => this.ctx.getPlayer(id)?.isConnected);
  }

  private get qInRound() {
    return this.round >= 2 ? 1 : this.settings.perRound;
  }

  private get mult() {
    return ROUNDS[this.round]?.mult ?? 1;
  }

  // ------------------------------------------------------------------ Zustand

  getPublicState(): LarpPublicState {
    return {
      phase: this.phase,
      cutscene: this.phase === 'intro' || this.phase === 'finale' ? this.cutscene : null,
      round: this.round,
      q: this.qIndex + 1,
      qInRound: this.qInRound,
      mult: this.mult,
      question: this.fact && this.phase !== 'intro' ? { text: this.fact.q, cat: this.fact.cat } : null,
      phaseEndsAt: this.phaseEndsAt,
      submitted: [...this.answers.keys()],
      voted: [...this.votes.keys()],
      options: this.phase === 'vote' || this.phase === 'reveal' ? this.options.map((o) => ({ id: o.id, text: o.text })) : [],
      reveal: this.phase === 'reveal' ? this.reveal : null,
      scores: Object.fromEntries(this.scores),
      skip: [...this.skip],
      voice: this.settings.voice,
      winners: this.winners,
    };
  }

  getPrivateState(playerId: PlayerId): LarpPrivateState {
    return {
      myAnswer: this.answers.get(playerId) ?? null,
      myVote: this.votes.get(playerId) ?? null,
      myWs: [...(this.ws.get(playerId) ?? [])],
      ownOptionIds: this.options.filter((o) => o.authors.includes(playerId)).map((o) => o.id),
      suggestion: this.suggestions.get(playerId) ?? null,
    };
  }

  // ------------------------------------------------------------------ Aktionen

  handleAction(playerId: PlayerId, type: string, payload: unknown): void {
    if (this.finished) return;
    const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    if (type === 'skip') {
      if (this.phase !== 'intro' && this.phase !== 'board') return;
      this.skip.add(playerId);
      // die Hälfte reicht
      if (this.skip.size * 2 >= Math.max(1, this.active().length)) this.timer && this.endPhaseNow();
      else this.ctx.publishState();
      return;
    }
    if (!this.players.includes(playerId)) return;
    if (type === 'answer') {
      if (this.phase !== 'write' || !this.fact) return;
      const text = sanitizeText(data.text, ANSWER_MAX);
      if (!text) return;
      if (isTooTrue(this.fact, text)) {
        this.ctx.notify(playerId, 'error', 'Das ist (fast) die Wahrheit! Larp härter – schreib etwas Falsches.');
        return;
      }
      this.answers.set(playerId, text);
      if (this.active().every((id) => this.answers.has(id))) this.startVote();
      else this.ctx.publishState();
      return;
    }
    if (type === 'suggest') {
      if (this.phase !== 'write' || !this.fact || this.suggestions.has(playerId)) return;
      const taken = new Set([...this.suggestions.values()].map(normalizeGuess));
      const free = this.fact.lies.filter((l) => !taken.has(normalizeGuess(l)));
      if (!free.length) {
        this.ctx.notify(playerId, 'info', 'Meister Larp hat keine Ideen mehr – du musst selbst larpen!');
        return;
      }
      this.suggestions.set(playerId, free[Math.floor(Math.random() * free.length)]!);
      this.ctx.publishState();
      return;
    }
    if (type === 'vote') {
      if (this.phase !== 'vote') return;
      const option = this.options.find((o) => o.id === data.optionId);
      if (!option || option.authors.includes(playerId)) return;
      this.votes.set(playerId, option.id);
      if (this.voters().every((id) => this.votes.has(id))) this.finishQuestion();
      else this.ctx.publishState();
      return;
    }
    if (type === 'w') {
      if (this.phase !== 'vote') return;
      const option = this.options.find((o) => o.id === data.optionId);
      // auch auf Wahrheit und Meister-Larps erlaubt (sonst verriete die Ablehnung die Wahrheit) – Aura gibt es nur für Larps von Leuten
      if (!option || option.authors.includes(playerId)) return;
      const set = this.ws.get(playerId) ?? new Set<string>();
      if (set.has(option.id)) set.delete(option.id);
      else set.add(option.id);
      this.ws.set(playerId, set);
      this.ctx.publishState();
    }
  }

  /** wer abstimmen kann: alle, für die es noch eine fremde Antwort gibt */
  private voters(): PlayerId[] {
    return this.active().filter((id) => this.options.some((o) => !o.authors.includes(id)));
  }

  onPlayerJoined(p: GamePlayer): void {
    if (!this.scores.has(p.id)) this.scores.set(p.id, 0);
    if (!this.players.includes(p.id)) this.players.push(p.id);
    this.ctx.publishState();
  }

  onPlayerLeft(p: GamePlayer): void {
    this.answers.delete(p.id);
    this.votes.delete(p.id);
    this.skip.delete(p.id);
    this.players = this.players.filter((id) => id !== p.id);
    if (this.players.length < 2) {
      this.finish();
      return;
    }
    this.checkProgress();
  }

  onPlayerDisconnected(): void {
    this.checkProgress();
  }

  onPlayerReconnected(): void {
    this.ctx.publishState();
  }

  private checkProgress() {
    if (this.phase === 'write' && this.active().length && this.active().every((id) => this.answers.has(id))) this.startVote();
    else if (this.phase === 'vote' && this.voters().every((id) => this.votes.has(id))) this.finishQuestion();
    else this.ctx.publishState();
  }

  // ------------------------------------------------------------------ Ablauf

  private onEnd: (() => void) | null = null;

  private setPhase(phase: LarpPhase, seconds: number, onEnd: () => void) {
    this.timer?.cancel();
    this.phase = phase;
    this.skip.clear();
    this.onEnd = onEnd;
    this.phaseEndsAt = this.ctx.now() + seconds * 1000;
    this.timer = this.ctx.setTimer(seconds * 1000, () => {
      this.onEnd = null;
      onEnd();
    });
    this.ctx.publishState();
  }

  private endPhaseNow() {
    const fn = this.onEnd;
    this.timer?.cancel();
    this.onEnd = null;
    fn?.();
  }

  private startQuestion() {
    if (this.deck.length === 0) this.deck = shuffle(factsFor(this.settings.categories));
    this.fact = this.deck.pop()!;
    this.answers.clear();
    this.suggestions.clear();
    this.votes.clear();
    this.ws.clear();
    this.options = [];
    this.reveal = null;
    this.cutscene = null;
    this.setPhase('write', this.settings.writeSeconds, () => this.startVote());
  }

  private startVote() {
    const fact = this.fact!;
    const byKey = new Map<string, Option>();
    const truthKey = normalizeGuess(fact.a);
    byKey.set(truthKey, { id: randomUUID().slice(0, 8), text: fact.a, kind: 'truth', authors: [] });
    for (const [id, text] of this.answers) {
      const key = normalizeGuess(text) || text;
      const existing = byKey.get(key);
      if (existing) {
        if (existing.kind === 'lie') existing.authors.push(id);
      } else byKey.set(key, { id: randomUUID().slice(0, 8), text, kind: 'lie', authors: [id] });
    }
    // Meister Larp mischt mit: immer einer bei bis zu 6 Leuten, und genug, damit es mindestens 4 Antworten gibt
    const unused = shuffle(fact.lies.filter((l) => !byKey.has(normalizeGuess(l))));
    const want = Math.max(this.active().length <= 6 ? 1 : 0, 4 - byKey.size);
    for (const l of unused.slice(0, want)) byKey.set(normalizeGuess(l), { id: randomUUID().slice(0, 8), text: l, kind: 'house', authors: [] });
    this.options = shuffle([...byKey.values()]);
    this.votes.clear();
    if (this.voters().length === 0) {
      this.finishQuestion();
      return;
    }
    this.setPhase('vote', TIMING.voteSeconds, () => this.finishQuestion());
  }

  private finishQuestion() {
    const mult = this.mult;
    const gained: Record<PlayerId, number> = {};
    const add = (id: PlayerId, n: number) => {
      gained[id] = (gained[id] ?? 0) + n;
      this.scores.set(id, (this.scores.get(id) ?? 0) + n);
    };
    for (const [voter, optionId] of this.votes) {
      const opt = this.options.find((o) => o.id === optionId);
      if (!opt) continue;
      if (opt.kind === 'truth') add(voter, AURA.truth * mult);
      else if (opt.kind === 'house') add(voter, AURA.house * mult);
      else for (const author of opt.authors) if (author !== voter) add(author, AURA.fooled * mult);
    }
    const wsOf = (id: string) => [...this.ws.values()].filter((s) => s.has(id)).length;
    for (const o of this.options) {
      const n = wsOf(o.id);
      if (n && o.kind === 'lie') for (const a of o.authors) add(a, AURA.w * n);
    }
    const entries: RevealEntry[] = this.options.map((o) => ({
      id: o.id,
      text: o.text,
      kind: o.kind,
      authors: o.authors,
      voters: [...this.votes].filter(([, v]) => v === o.id).map(([k]) => k),
      ws: wsOf(o.id),
    }));
    const truth = entries.find((e) => e.kind === 'truth')!;
    const picked = entries.filter((e) => e.kind !== 'truth' && e.voters.length > 0).sort((a, b) => a.voters.length - b.voters.length);
    const ignored = entries.filter((e) => e.kind !== 'truth' && e.voters.length === 0);
    this.reveal = { steps: [...picked, truth], ignored, why: this.fact!.why, gained, startedAt: this.ctx.now() };
    this.setPhase('reveal', revealSeconds(picked.length), () => this.next());
  }

  private next() {
    this.qIndex++;
    if (this.qIndex < this.qInRound) {
      this.startQuestion();
      return;
    }
    // Runde vorbei: Rangliste, dann nächste Runde oder Krönung
    this.setPhase('board', TIMING.boardSeconds, () => {
      this.qIndex = 0;
      this.round++;
      if (this.round >= ROUNDS.length) {
        this.crown();
        return;
      }
      this.cutscene = 'round';
      this.fact = null;
      this.setPhase('intro', TIMING.roundSeconds, () => this.startQuestion());
    });
  }

  private crown() {
    const best = Math.max(...this.players.map((id) => this.scores.get(id) ?? 0));
    this.winners = this.players.filter((id) => (this.scores.get(id) ?? 0) === best);
    this.cutscene = 'finale';
    this.fact = null;
    this.setPhase('finale', TIMING.finaleSeconds, () => this.finish());
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.timer?.cancel();
    const scores: Record<PlayerId, number> = {};
    for (const p of this.ctx.getPlayers()) scores[p.id] = this.scores.get(p.id) ?? 0;
    this.ctx.endGame({ scores, summary: `${ROUNDS.length} Runden gelarpt` });
  }
}

export const larpServerModule: ServerGameModule<LarpSettings> = {
  meta: larpMeta,
  defaultSettings: DEFAULT_LARP_SETTINGS,
  parseSettings: parseLarpSettings,
  canStart(players) {
    if (players.filter((p) => p.isConnected).length < 2) return 'Larpmaxxer braucht mindestens 2 Spieler.';
    return null;
  },
  createEngine(ctx, settings) {
    return new LarpEngine(ctx, settings);
  },
};
