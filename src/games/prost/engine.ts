/**
 * Prost! – Server-Engine. Jede Runde: Intro → Aktion (Handys) → Auflösung (wer trinkt) → nächste Runde.
 */
import type { GameContext, GameEngine, GamePlayer, TimerHandle } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { CATEGORIES, NEVER, TRUTH, WHO_WOULD } from './content';
import { PROST_KIND_INFO, type ProstDrink, type ProstKind, type ProstPrivate, type ProstPublic, type ProstSettings } from './types';

export const INTRO_MS = 3200;
export const REVEAL_MS = 7000;
const ACTION_MS: Record<ProstKind, number> = { vote: 20000, never: 15000, fast: 0, hilo: 12000, truth: 30000, bomb: 0 };

function shuffle<T>(a: T[], rnd: () => number): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}

export class ProstEngine implements GameEngine<ProstPublic, ProstPrivate> {
  private phase: ProstPublic['phase'] = 'intro';
  private round = 0;
  private kind: ProstKind = 'vote';
  private prompt = '';
  private players: PlayerId[] = [];
  private choices = new Map<PlayerId, string>();
  private times = new Map<PlayerId, number | 'early'>();
  private target: PlayerId | null = null;
  private card: number | null = null;
  private nextCard: number | null = null;
  private goAt: number | null = null;
  private passes = 0;
  private endsAt: number | null = null;
  private reveal: ProstPublic['reveal'] = null;
  private sips: Record<PlayerId, number> = {};
  private seq = 0;
  private timer: TimerHandle | null = null;
  private pools: Record<string, string[]> = {};
  private kindQueue: ProstKind[] = [];
  private lastKind: ProstKind | null = null;

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: ProstSettings,
    private readonly rnd: () => number = Math.random,
  ) {}

  start(): void {
    this.players = this.ctx.getPlayers().filter((p) => p.isConnected).map((p) => p.id);
    for (const id of this.players) this.sips[id] = 0;
    this.nextRound();
  }

  dispose(): void {
    this.timer?.cancel();
  }

  private active(): PlayerId[] {
    return this.players.filter((id) => this.ctx.getPlayer(id)?.isConnected);
  }

  private draw(pool: string, src: string[]): string {
    if (!this.pools[pool]?.length) this.pools[pool] = shuffle(src, this.rnd);
    return this.pools[pool]!.pop()!;
  }

  private pickKind(): ProstKind {
    const kinds = this.settings.kinds.filter((k) => k !== 'vote' || this.active().length >= 3 || this.settings.kinds.length === 1);
    const list = kinds.length ? kinds : this.settings.kinds;
    if (!this.kindQueue.length) this.kindQueue = shuffle(list, this.rnd);
    let k = this.kindQueue.pop()!;
    if (k === this.lastKind && this.kindQueue.length) {
      const other = this.kindQueue.pop()!;
      this.kindQueue.unshift(k);
      k = other;
    }
    this.lastKind = k;
    return k;
  }

  private set(ms: number, fn: () => void) {
    this.timer?.cancel();
    this.timer = this.ctx.setTimer(ms, fn);
  }

  private nextRound() {
    if (this.round >= this.settings.rounds) return this.finish();
    this.round++;
    this.seq++;
    this.kind = this.pickKind();
    this.choices.clear();
    this.times.clear();
    this.target = null;
    this.card = null;
    this.nextCard = null;
    this.goAt = null;
    this.passes = 0;
    this.reveal = null;
    const act = this.active();
    switch (this.kind) {
      case 'vote':
        this.prompt = this.draw('vote', WHO_WOULD);
        break;
      case 'never':
        this.prompt = this.draw('never', NEVER);
        break;
      case 'fast':
        this.prompt = 'Wartet auf GRÜN – dann so schnell wie möglich tippen!';
        break;
      case 'hilo':
        this.card = 2 + Math.floor(this.rnd() * 13);
        this.prompt = 'Kommt eine höhere oder eine tiefere Karte?';
        break;
      case 'truth':
        this.target = act[Math.floor(this.rnd() * act.length)] ?? null;
        this.prompt = this.draw('truth', TRUTH);
        break;
      case 'bomb':
        this.target = act[Math.floor(this.rnd() * act.length)] ?? null;
        this.prompt = this.draw('bomb', CATEGORIES);
        break;
    }
    this.phase = 'intro';
    this.endsAt = this.ctx.now() + INTRO_MS;
    this.ctx.publishState();
    this.set(INTRO_MS, () => this.startAction());
  }

  private startAction() {
    this.phase = 'action';
    const now = this.ctx.now();
    if (this.kind === 'fast') {
      this.goAt = now + 2500 + this.rnd() * 3500;
      this.endsAt = this.goAt + 4000;
    } else if (this.kind === 'bomb') {
      this.endsAt = null; // geheim!
      this.set(14000 + this.rnd() * 14000, () => this.resolve());
      this.ctx.publishState();
      return;
    } else this.endsAt = now + ACTION_MS[this.kind];
    this.ctx.publishState();
    this.set(this.endsAt - now, () => this.resolve());
  }

  /** alle nötigen Antworten da? */
  private complete(): boolean {
    const act = this.active();
    if (this.kind === 'truth') return !!this.target && this.choices.has(this.target);
    if (this.kind === 'fast') return act.every((id) => this.times.has(id));
    if (this.kind === 'bomb') return false;
    return act.every((id) => this.choices.has(id));
  }

  private resolve() {
    if (this.phase !== 'action') return;
    const base = this.settings.intensity;
    const drinks: ProstDrink[] = [];
    const act = this.active();
    let note: string | undefined;
    const votes: Record<string, string> = {};
    const choices: Record<string, string> = {};
    for (const [k, v] of this.choices) (this.kind === 'vote' ? votes : choices)[k] = v;
    const times: Record<string, number | 'early' | null> = {};
    switch (this.kind) {
      case 'vote': {
        const tally = new Map<string, number>();
        for (const v of Object.values(votes)) tally.set(v, (tally.get(v) ?? 0) + 1);
        const max = Math.max(0, ...tally.values());
        if (max === 0) {
          note = 'Niemand hat abgestimmt – alle trinken!';
          for (const id of act) drinks.push({ id, sips: base, reason: 'keine Stimmen' });
        } else for (const [id, n] of tally) if (n === max) drinks.push({ id, sips: base * (tally.size === 1 && act.length > 2 ? 2 : 1), reason: `${n} Stimme${n > 1 ? 'n' : ''}` });
        if (tally.size === 1 && act.length > 2) note = 'Einstimmig – doppelt!';
        break;
      }
      case 'never':
        for (const id of act) {
          const c = choices[id];
          if (c === 'yes') drinks.push({ id, sips: base, reason: 'hat schon' });
          else if (!c) drinks.push({ id, sips: base, reason: 'nicht geantwortet' });
        }
        if (!drinks.length) note = 'Alle unschuldig – angeblich …';
        break;
      case 'fast': {
        for (const id of act) times[id] = this.times.get(id) ?? null;
        for (const id of act) {
          const t = times[id];
          if (t === 'early') drinks.push({ id, sips: base, reason: 'zu früh!' });
          else if (t === null) drinks.push({ id, sips: base, reason: 'eingeschlafen' });
        }
        const valid = act.filter((id) => typeof times[id] === 'number').sort((a, b) => (times[a] as number) - (times[b] as number));
        if (valid.length >= 2) {
          const slow = valid[valid.length - 1]!;
          drinks.push({ id: slow, sips: base, reason: `langsamste (${times[slow]} ms)` });
          note = `Blitzschnell: ${this.ctx.getPlayer(valid[0]!)?.name ?? '?'} mit ${times[valid[0]!]} ms`;
        }
        break;
      }
      case 'hilo': {
        const n = 2 + Math.floor(this.rnd() * 13);
        this.nextCard = n;
        for (const id of act) {
          const c = choices[id];
          if (n === this.card) drinks.push({ id, sips: base, reason: 'gleich – alle trinken!' });
          else if (!c) drinks.push({ id, sips: base, reason: 'nicht geraten' });
          else if ((c === 'higher') !== n > this.card!) drinks.push({ id, sips: base, reason: 'falsch geraten' });
        }
        if (n === this.card) note = 'Gleiche Karte – alle trinken!';
        break;
      }
      case 'truth': {
        const c = this.target ? choices[this.target] : undefined;
        if (this.target && c !== 'answer') drinks.push({ id: this.target, sips: base * 2, reason: c === 'drink' ? 'trinkt lieber' : 'keine Antwort' });
        if (c === 'answer') note = 'Ehrlich geantwortet – Respekt! Alle anderen: ein Schluck auf die Ehrlichkeit 🥂';
        if (c === 'answer') for (const id of act) if (id !== this.target) drinks.push({ id, sips: 1, reason: 'Anstossen' });
        break;
      }
      case 'bomb':
        if (this.target) drinks.push({ id: this.target, sips: base * 2, reason: 'BUMM!' });
        break;
    }
    for (const d of drinks) this.sips[d.id] = (this.sips[d.id] ?? 0) + d.sips;
    this.reveal = { drinks, votes, choices, times, note };
    this.phase = 'reveal';
    this.endsAt = this.ctx.now() + REVEAL_MS;
    this.ctx.publishState();
    this.set(REVEAL_MS, () => this.nextRound());
  }

  private finish() {
    this.phase = 'over';
    this.endsAt = this.ctx.now() + 6000;
    this.ctx.publishState();
    this.set(6000, () => {
      const top = Object.entries(this.sips).sort((a, b) => b[1] - a[1])[0];
      const name = top ? this.ctx.getPlayer(top[0])?.name : null;
      this.ctx.endGame({ scores: { ...this.sips }, summary: name ? `Durstigste Kehle: ${name} mit ${top![1]} Schlucken. Prost! 🍻` : 'Prost!' });
    });
  }

  getPublicState(): ProstPublic {
    return {
      phase: this.phase,
      round: this.round,
      rounds: this.settings.rounds,
      kind: this.kind,
      prompt: this.prompt,
      players: this.players,
      answered: this.kind === 'fast' ? [...this.times.keys()] : [...this.choices.keys()],
      target: this.target,
      card: this.card,
      nextCard: this.nextCard,
      goAt: this.goAt,
      passes: this.passes,
      endsAt: this.endsAt,
      reveal: this.reveal,
      sips: { ...this.sips },
      intensity: this.settings.intensity,
      seq: this.seq,
    };
  }

  getPrivateState(playerId: PlayerId): ProstPrivate | null {
    if (!this.players.includes(playerId)) return null;
    return { choice: this.kind === 'fast' ? (this.times.has(playerId) ? 'done' : null) : (this.choices.get(playerId) ?? null) };
  }

  handleAction(playerId: PlayerId, type: string, payload: unknown): void {
    if (this.phase !== 'action' || !this.players.includes(playerId)) return;
    const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    if (this.kind === 'bomb') {
      if (type !== 'pass' || playerId !== this.target) return;
      const act = this.active();
      const i = act.indexOf(playerId);
      this.target = act[(i + 1) % act.length] ?? playerId;
      this.passes++;
      this.ctx.publishState();
      return;
    }
    if (this.kind === 'fast') {
      if (type !== 'tap' || this.times.has(playerId)) return;
      const early = p.early === true || this.ctx.now() < (this.goAt ?? 0) - 250;
      const rt = typeof p.rt === 'number' ? Math.round(Math.min(5000, Math.max(80, p.rt))) : Math.max(80, this.ctx.now() - (this.goAt ?? 0));
      this.times.set(playerId, early ? 'early' : rt);
    } else {
      if (type !== 'choose' || typeof p.value !== 'string') return;
      const v = p.value;
      if (this.kind === 'vote' && !this.players.includes(v)) return;
      if (this.kind === 'never' && v !== 'yes' && v !== 'no') return;
      if (this.kind === 'hilo' && v !== 'higher' && v !== 'lower') return;
      if (this.kind === 'truth' && (playerId !== this.target || (v !== 'answer' && v !== 'drink'))) return;
      this.choices.set(playerId, v);
    }
    if (this.complete()) {
      // kurze Pause, damit die letzte Antwort noch sichtbar ist
      this.set(this.kind === 'truth' && this.choices.get(this.target!) === 'answer' ? 12000 : 700, () => this.resolve());
      if (this.kind === 'truth' && this.choices.get(this.target!) === 'answer') this.endsAt = this.ctx.now() + 12000;
    }
    this.ctx.publishState();
  }

  onPlayerJoined(player: GamePlayer): void {
    if (!this.players.includes(player.id)) {
      this.players.push(player.id);
      this.sips[player.id] = 0;
      this.ctx.publishState();
    }
  }

  onPlayerLeft(player: GamePlayer): void {
    if (this.kind === 'bomb' && this.target === player.id && this.phase === 'action') {
      const act = this.active();
      this.target = act[0] ?? null;
    }
    this.players = this.players.filter((id) => id !== player.id);
    this.ctx.publishState();
  }

  onPlayerDisconnected(player: GamePlayer): void {
    if (this.kind === 'bomb' && this.target === player.id && this.phase === 'action') {
      this.target = this.active()[0] ?? null;
      this.ctx.publishState();
    }
  }
}

export { PROST_KIND_INFO };
