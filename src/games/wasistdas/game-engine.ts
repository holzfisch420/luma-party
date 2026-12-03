/**
 * „Was ist das?“ – Server-Engine.
 *
 * Ablauf je Runde: kurzes Intro (Runde + Art der Enthüllung) → Ratezeit, in der das Bild auf dem
 * Fernseher langsam klarer wird → Auflösung. Im Tippmodus darf man beliebig oft raten (mit kurzer
 * Pause), falsche Tipps fliegen über den Fernseher. Im Auswahlmodus gibt es genau einen Tipp.
 */
import type { GameContext, GameEngine, GamePlayer, ServerGameModule, TimerHandle } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { sanitizeText } from '../../shared/utils/text';
import { DEFAULT_WAS_SETTINGS, GUESS_MAX, parseWasSettings, REVEAL_MODES, TIMING, wasMeta, type RevealMode, type WasSettings } from './game-config';
import { allPictures, buildDeck, checkGuess, makeChoices, photoPictures, pointsFor, shuffle } from './logic';
import type { Picture, WasPhase, WasPrivateState, WasPublicState, WasReveal, WrongGuessEvent } from './types';

export class WasEngine implements GameEngine<WasPublicState, WasPrivateState> {
  private phase: WasPhase = 'intro';
  private deck: Picture[] = [];
  private round = 0;
  private current!: Picture;
  private mode: RevealMode = 'blur';
  private modeBag: RevealMode[] = [];
  private seed = 0;
  private choices: string[] | null = null;
  private guessStartsAt = 0;
  private phaseEndsAt = 0;
  private solved: PlayerId[] = [];
  private picks = new Map<PlayerId, string>();
  private lastWrong = new Map<PlayerId, { text: string; close: boolean }>();
  private nextGuessAt = new Map<PlayerId, number>();
  private gained: Record<PlayerId, number> = {};
  private reveal: WasReveal | null = null;
  private scores = new Map<PlayerId, number>();
  private timer: TimerHandle | null = null;
  private finished = false;
  /** Fotos der Mitspielenden (beim Start eingesammelt) */
  private photos: Picture[] = [];

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: WasSettings,
  ) {}

  start(): void {
    for (const p of this.ctx.getPlayers()) this.scores.set(p.id, 0);
    this.photos = this.settings.categories.includes('fotos') ? photoPictures(this.ctx.getPhotos?.() ?? []) : [];
    this.deck = buildDeck(this.settings, Math.random, this.photos);
    this.startRound();
  }

  dispose(): void {
    this.timer?.cancel();
  }

  private get totalRounds() {
    return Math.min(this.settings.rounds, this.round + this.deck.length);
  }

  /** wer gerade mitspielt (wer das Foto geteilt hat, rät nicht mit) */
  private active(): PlayerId[] {
    return this.ctx
      .getPlayers()
      .filter((p) => p.isConnected && p.id !== this.current.ownerId)
      .map((p) => p.id);
  }

  // ------------------------------------------------------------------ Zustand

  getPublicState(): WasPublicState {
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      mode: this.mode,
      answerMode: this.settings.answer,
      picture: { kind: this.current.kind, src: this.current.src, seed: this.seed, category: this.current.category },
      guessStartsAt: this.guessStartsAt,
      phaseEndsAt: this.phaseEndsAt,
      choices: this.choices,
      solved: [...this.solved],
      photoOwner: this.current.ownerId ?? null,
      answered: [...this.picks.keys()],
      reveal: this.reveal,
      scores: Object.fromEntries(this.scores),
    };
  }

  getPrivateState(playerId: PlayerId): WasPrivateState {
    const wrong = this.lastWrong.get(playerId);
    return { solved: this.solved.includes(playerId), picked: this.picks.get(playerId) ?? null, lastWrong: wrong?.text ?? null, close: wrong?.close ?? false, ownPhoto: !!this.current.ownerId && this.current.ownerId === playerId };
  }

  // ------------------------------------------------------------------ Aktionen

  handleAction(playerId: PlayerId, type: string, payload: unknown): void {
    if (this.finished || this.phase !== 'guess' || this.solved.includes(playerId)) return;
    if (!this.ctx.getPlayer(playerId) || playerId === this.current.ownerId) return;
    const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    const now = this.ctx.now();

    if (type === 'guess' && this.settings.answer === 'tippen') {
      if (now < (this.nextGuessAt.get(playerId) ?? 0)) return;
      const text = sanitizeText(data.text, GUESS_MAX);
      if (!text) return;
      this.nextGuessAt.set(playerId, now + TIMING.guessCooldownMs);
      const result = checkGuess(text, this.current);
      if (result === 'correct') {
        this.lastWrong.delete(playerId);
        this.score(playerId);
      } else {
        this.lastWrong.set(playerId, { text, close: result === 'close' });
        this.ctx.emit('wrong', { playerId, text } satisfies WrongGuessEvent);
      }
      this.checkDone();
      return;
    }

    if (type === 'pick' && this.settings.answer === 'auswahl' && this.choices) {
      if (this.picks.has(playerId) || typeof data.choice !== 'string' || !this.choices.includes(data.choice)) return;
      this.picks.set(playerId, data.choice);
      if (data.choice === this.current.answer) this.score(playerId);
      this.checkDone();
    }
  }

  private score(playerId: PlayerId) {
    const pts = pointsFor(this.ctx.now() - this.guessStartsAt, this.settings.seconds * 1000, this.solved.length === 0);
    this.solved.push(playerId);
    this.gained[playerId] = pts;
    this.scores.set(playerId, (this.scores.get(playerId) ?? 0) + pts);
  }

  /** Runde vorbei, sobald alle Anwesenden fertig sind */
  private checkDone() {
    const active = this.active();
    const done = this.settings.answer === 'auswahl' ? active.every((id) => this.picks.has(id)) : active.every((id) => this.solved.includes(id));
    if (this.phase === 'guess' && active.length > 0 && done) this.finishRound();
    else this.ctx.publishState();
  }

  onPlayerJoined(p: GamePlayer): void {
    if (!this.scores.has(p.id)) this.scores.set(p.id, 0);
    this.ctx.publishState();
  }

  onPlayerLeft(): void {
    if (this.phase === 'guess') this.checkDone();
    else this.ctx.publishState();
  }

  onPlayerDisconnected(): void {
    this.onPlayerLeft();
  }

  onPlayerReconnected(): void {
    this.ctx.publishState();
  }

  // ------------------------------------------------------------------ Ablauf

  private setPhase(phase: WasPhase, ms: number, onEnd: () => void) {
    this.timer?.cancel();
    this.phase = phase;
    this.phaseEndsAt = this.ctx.now() + ms;
    this.timer = this.ctx.setTimer(ms, onEnd);
    this.ctx.publishState();
  }

  private nextMode(): RevealMode {
    if (this.settings.reveal !== 'mix') return this.settings.reveal;
    // Silhouette nur bei Emojis – Cover und Fotos haben keinen klaren Umriss
    if (this.modeBag.length === 0) this.modeBag = shuffle(REVEAL_MODES);
    let m = this.modeBag.pop()!;
    if (m === 'silhouette' && this.current.kind !== 'emoji') m = this.modeBag.pop() ?? 'blur';
    return m;
  }

  private startRound() {
    const next = this.deck.pop();
    if (!next) {
      this.finish();
      return;
    }
    this.round++;
    this.current = next;
    this.mode = this.nextMode();
    this.seed = Math.floor(Math.random() * 1_000_000);
    this.choices = this.settings.answer === 'auswahl' ? makeChoices(next, allPictures(this.settings.categories, this.photos)) : null;
    this.solved = [];
    this.picks.clear();
    this.lastWrong.clear();
    this.nextGuessAt.clear();
    this.gained = {};
    this.reveal = null;
    this.guessStartsAt = this.ctx.now() + TIMING.introSeconds * 1000;
    this.setPhase('intro', TIMING.introSeconds * 1000, () => {
      this.guessStartsAt = this.ctx.now();
      this.setPhase('guess', this.settings.seconds * 1000, () => this.finishRound());
    });
  }

  private finishRound() {
    this.reveal = { answer: this.current.answer, ownerId: this.current.ownerId ?? null, gained: { ...this.gained } };
    this.setPhase('reveal', TIMING.revealSeconds * 1000, () => {
      if (this.round >= this.settings.rounds) this.finish();
      else this.startRound();
    });
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.timer?.cancel();
    const scores: Record<PlayerId, number> = {};
    for (const p of this.ctx.getPlayers()) scores[p.id] = this.scores.get(p.id) ?? 0;
    this.ctx.endGame({ scores, summary: `${this.round} ${this.round === 1 ? 'Bild' : 'Bilder'} erraten` });
  }
}

export const wasServerModule: ServerGameModule<WasSettings> = {
  meta: wasMeta,
  defaultSettings: DEFAULT_WAS_SETTINGS,
  parseSettings: parseWasSettings,
  canStart(players, settings, _services, photos = []) {
    if (players.filter((p) => p.isConnected).length < 1) return '„Was ist das?“ braucht mindestens eine Person.';
    if (settings.categories.length === 0) return 'Bitte mindestens eine Kategorie auswählen.';
    if (settings.categories.length === 1 && settings.categories[0] === 'fotos' && photoPictures(photos).length === 0)
      return 'Noch keine Fotos mit Beschreibung – teilt auf dem Handy Fotos und schreibt dazu, was drauf ist.';
    return null;
  },
  createEngine(ctx, settings) {
    return new WasEngine(ctx, settings);
  },
};
