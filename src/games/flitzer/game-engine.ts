/**
 * Hügelflitzer – Server-Engine.
 *
 * Werkstatt: alle zeichnen ihr Kart (Vorschau live auf dem Fernseher) und setzen zwei Achsen.
 * Rennen: 240 Hz Physik, 30 Hz Frames an den Fernseher. Handys schicken nur Gas, Rückwärts, Nitro.
 * Wer auf dem Kopf liegt, wird nach kurzer Zeit wieder auf die Räder gestellt; wer lange feststeckt,
 * wird ein Stück weiter abgeschleppt.
 */
import type { GameContext, GameEngine, GamePlayer, ServerGameModule, TimerHandle, Viewer } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { BUDGET, DEFAULT_FLITZER_SETTINGS, flitzerMeta, LENGTHS, parseFlitzerSettings, PHYS, PLACE_POINTS, TIMING, type FlitzerSettings } from './game-config';
import { buildKartSpec, DEFAULT_DRAWING, sanitizeDrawing, type KartSpec } from './logic/kart';
import { pogoJump, spawnBody, stepKart, type KartBody } from './logic/physics';
import { podiumPose } from './logic/podium';
import { buildTerrain, poolAt, safeSpawnX, START_X, type Terrain } from './logic/terrain';
import { WORLD_IDS, type WorldId } from './logic/worlds';
import {
  FLITZER_EVENTS,
  KART_FLAG,
  type FlitzerFrame,
  type FlitzerFx,
  type FlitzerPhase,
  type FlitzerPrivateState,
  type FlitzerPublicState,
  type KartDrawing,
  type KartEvent,
  type KartFrame,
  type RaceResult,
} from './types';

const DT = 1 / PHYS.hz;
const LOOP_HZ = 60;
const STUCK_MS = 8000;

interface Kart {
  playerId: PlayerId;
  drawing: KartDrawing | null;
  ready: boolean;
  lastPreviewAt: number;
  spec: KartSpec | null;
  body: KartBody | null;
  slot: number;
  inRace: boolean;
  gas: boolean;
  back: boolean;
  nitro: 'bereit' | 'aktiv' | 'weg';
  finished: boolean;
  finishMs: number | null;
  nextCp: number;
  bestX: number;
  stuckMs: number;
  lastResetAt: number;
  points: number;
  budget: number;
  nitroLeft: number;
  /** Lava-Unfälle je Becken (nach dem zweiten darf man drüber) */
  burns: Map<number, number>;
}

export class FlitzerEngine implements GameEngine<FlitzerPublicState, FlitzerPrivateState> {
  private karts = new Map<PlayerId, Kart>();
  private phase: FlitzerPhase = 'build';
  private phaseEndsAt: number | null = null;
  private phaseTimer: TimerHandle | null = null;
  private loop: TimerHandle | null = null;
  private race = 0;
  terrain: Terrain;
  private seed = 1;
  private raceStartAt: number | null = null;
  private simMs = 0;
  private lastTickAt = 0;
  private acc = 0;
  private steps = 0;
  private fx: FlitzerFx[] = [];
  private finishOrder: PlayerId[] = [];
  private results: RaceResult[] | null = null;
  private graceTimer: TimerHandle | null = null;
  private finished = false;
  private world: WorldId = 'wiese';
  private usedWorlds: WorldId[] = [];

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: FlitzerSettings,
  ) {
    this.terrain = buildTerrain(this.seed, LENGTHS[settings.length], 'wiese', PHYS.checkpointEvery);
  }

  start(): void {
    for (const p of this.ctx.getPlayers()) this.addKart(p.id);
    this.beginBuild();
  }

  /** Werkstatt vor jedem Rennen: Welt festlegen, Budget verteilen, Teile kaufen */
  private beginBuild() {
    this.world = this.pickWorld();
    this.terrain = buildTerrain(this.seed, LENGTHS[this.settings.length], this.world, PHYS.checkpointEvery);
    const ks = [...this.karts.values()];
    for (const k of ks) {
      const ahead = ks.filter((o) => o.points > k.points).length;
      k.budget = BUDGET.base + BUDGET.perRankBehind * ahead;
      k.ready = false;
      k.spec = null;
      k.inRace = false;
      k.body = null;
    }
    this.finishOrder = [];
    const secs = this.race === 0 ? this.settings.buildSeconds : Math.min(this.settings.buildSeconds, TIMING.shopSeconds);
    this.setPhase('build', secs * 1000, () => this.startRace());
  }

  private pickWorld(): WorldId {
    if (this.settings.world !== 'mix') return this.settings.world;
    let pool = WORLD_IDS.filter((w) => !this.usedWorlds.includes(w));
    if (!pool.length) {
      this.usedWorlds = [];
      pool = WORLD_IDS.filter((w) => w !== this.world);
    }
    const w = pool[Math.floor(Math.random() * pool.length)]!;
    this.usedWorlds.push(w);
    return w;
  }

  dispose(): void {
    this.loop?.cancel();
    this.phaseTimer?.cancel();
    this.graceTimer?.cancel();
  }

  private addKart(id: PlayerId): Kart {
    let k = this.karts.get(id);
    if (!k) {
      k = { playerId: id, drawing: null, ready: false, lastPreviewAt: 0, spec: null, body: null, slot: -1, inRace: false, gas: false, back: false, nitro: 'bereit', finished: false, finishMs: null, nextCp: 0, bestX: 0, stuckMs: 0, lastResetAt: 0, points: 0, budget: BUDGET.base, nitroLeft: 1, burns: new Map() };
      this.karts.set(id, k);
    }
    return k;
  }

  private racers(): Kart[] {
    return [...this.karts.values()].filter((k) => k.inRace).sort((a, b) => a.slot - b.slot);
  }

  // ------------------------------------------------------------------ Zustand

  getPublicState(): FlitzerPublicState {
    const points: Record<PlayerId, number> = {};
    for (const k of this.karts.values()) points[k.playerId] = k.points;
    return {
      phase: this.phase,
      race: this.race,
      races: this.settings.races,
      phaseEndsAt: this.phaseEndsAt,
      raceStartAt: this.raceStartAt,
      track: { seed: this.seed, length: this.terrain.length, world: this.world },
      ready: [...this.karts.values()].filter((k) => k.ready).map((k) => k.playerId),
      racers: this.racers().map((k) => k.playerId),
      finished: [...this.finishOrder],
      nitroUsed: [...this.karts.values()].filter((k) => k.nitro !== 'bereit').map((k) => k.playerId),
      results: this.results,
      points,
    };
  }

  getPrivateState(playerId: PlayerId): FlitzerPrivateState {
    const k = this.karts.get(playerId);
    return {
      ready: !!k?.ready,
      drawing: k?.drawing ?? null,
      place: this.placeOf(playerId),
      progress: this.progressOf(k),
      nitro: k?.nitro ?? 'bereit',
      nitroLeft: k?.nitroLeft ?? 1,
      budget: k?.budget ?? BUDGET.base,
      rotor: k?.spec?.rotor && k.body ? Math.round(k.body.rotorE * 100) / 100 : null,
    };
  }

  private progressOf(k: Kart | undefined): number {
    if (!k?.body) return 0;
    if (k.finished) return 1;
    return Math.min(1, Math.max(0, (k.body.x - START_X) / (this.terrain.finishX - START_X)));
  }

  /** aktuelle Platzierung im Rennen */
  private placeOf(id: PlayerId): number | null {
    const order = this.ranking();
    const i = order.findIndex((k) => k.playerId === id);
    return i >= 0 ? i + 1 : null;
  }

  private ranking(): Kart[] {
    return this.racers().sort((a, b) => {
      if (a.finished && b.finished) return (a.finishMs ?? 0) - (b.finishMs ?? 0);
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return (b.body?.x ?? 0) - (a.body?.x ?? 0);
    });
  }

  // ------------------------------------------------------------------ Aktionen

  handleAction(playerId: PlayerId, type: string, payload: unknown): void {
    if (this.finished) return;
    const k = this.karts.get(playerId);
    if (!k) return;
    const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    const now = this.ctx.now();

    if (this.phase === 'build') {
      if (type === 'draw') {
        // Vorschau für den Fernseher (höchstens ~3× pro Sekunde)
        if (k.ready || now - k.lastPreviewAt < 300) return;
        const d = sanitizePreview(data.drawing);
        if (!d) return;
        k.lastPreviewAt = now;
        k.drawing = d;
        this.ctx.emit(FLITZER_EVENTS.kart, { playerId, drawing: d, ready: false } satisfies KartEvent, { to: 'host' });
      } else if (type === 'ready') {
        const d = sanitizeDrawing(data.drawing, k.budget);
        if (!d) {
          this.ctx.notify(playerId, 'error', 'Zeichne etwas und setze beide Achsen.');
          return;
        }
        k.drawing = d;
        k.ready = true;
        k.spec = buildKartSpec(d);
        this.ctx.emit(FLITZER_EVENTS.kart, { playerId, drawing: d, ready: true } satisfies KartEvent, { to: 'host' });
        this.ctx.publishState();
        this.checkAllReady();
      } else if (type === 'unready') {
        k.ready = false;
        this.ctx.publishState();
      }
      return;
    }

    if (type === 'input') {
      k.gas = data.g === true;
      k.back = data.b === true && !k.gas;
      return;
    }
    if (type === 'nitro' && this.phase === 'race' && k.inRace && !k.finished && k.nitro === 'bereit' && k.nitroLeft > 0 && k.body) {
      k.nitro = 'aktiv';
      k.nitroLeft--;
      k.body.nitroMs = PHYS.nitroMs;
      this.fx.push({ t: 'nitro', s: k.slot });
      this.ctx.publishState();
      return;
    }
    if (type === 'jump' && this.phase === 'race' && k.inRace && !k.finished && k.body && k.spec) {
      if (pogoJump(k.body, k.spec, this.terrain)) this.fx.push({ t: 'jump', s: k.slot });
      return;
    }
    if (type === 'reset' && this.phase === 'race' && k.inRace && !k.finished && k.body && now - k.lastResetAt > 3000) {
      k.lastResetAt = now;
      this.respawn(k, k.body.x);
    }
  }

  private checkAllReady() {
    if (this.phase !== 'build') return;
    const present = this.ctx.getPlayers().filter((p) => p.isConnected);
    if (present.length > 0 && present.every((p) => this.karts.get(p.id)?.ready)) {
      // kurz zeigen, dass alle fertig sind
      this.setPhase('build', 1500, () => this.startRace());
    }
  }

  onPlayerJoined(p: GamePlayer): void {
    this.addKart(p.id);
    this.ctx.publishState();
  }

  onPlayerLeft(p: GamePlayer): void {
    const k = this.karts.get(p.id);
    if (k) k.inRace = false;
    this.ctx.publishState();
    this.checkAllReady();
    this.checkRaceOver();
  }

  onPlayerDisconnected(): void {
    this.checkAllReady();
    this.checkRaceOver();
  }

  onPlayerReconnected(): void {
    this.ctx.publishState();
  }

  onViewerSync(viewer: Viewer): void {
    if (viewer.kind !== 'host') return;
    for (const k of this.karts.values()) {
      if (k.drawing) this.ctx.emit(FLITZER_EVENTS.kart, { playerId: k.playerId, drawing: k.drawing, ready: k.ready } satisfies KartEvent, { to: 'host' });
    }
  }

  // ------------------------------------------------------------------ Ablauf

  private setPhase(phase: FlitzerPhase, ms: number | null, onEnd?: () => void) {
    this.phaseTimer?.cancel();
    this.phaseTimer = null;
    this.phase = phase;
    this.phaseEndsAt = ms ? this.ctx.now() + ms : null;
    if (ms && onEnd) this.phaseTimer = this.ctx.setTimer(ms, onEnd);
    this.ctx.publishState();
  }

  private startRace() {
    this.race++;
    this.seed = 1 + Math.floor(Math.random() * 2_000_000_000);
    this.terrain = buildTerrain(this.seed, LENGTHS[this.settings.length], this.world, PHYS.checkpointEvery);
    this.finishOrder = [];
    this.results = null;
    this.simMs = 0;
    this.raceStartAt = null;
    this.graceTimer?.cancel();
    let slot = 0;
    for (const p of this.ctx.getPlayers()) {
      const k = this.addKart(p.id);
      if (!p.isConnected) {
        k.inRace = false;
        continue;
      }
      // wer nicht fertig wurde: halbfertige Zeichnung verwenden, sonst das Standard-Kart
      if (!k.spec) {
        const d = sanitizeDrawing(k.drawing, k.budget) ?? DEFAULT_DRAWING;
        k.drawing = d;
        k.spec = buildKartSpec(d);
        this.ctx.emit(FLITZER_EVENTS.kart, { playerId: k.playerId, drawing: d, ready: true } satisfies KartEvent, { to: 'host' });
      }
      k.ready = true;
      k.inRace = true;
      k.slot = slot++;
      k.body = spawnBody(k.spec, this.terrain, START_X);
      Object.assign(k, { gas: false, back: false, nitro: 'bereit', nitroLeft: k.spec.rocket ? 2 : 1, finished: false, finishMs: null, nextCp: 0, bestX: START_X, stuckMs: 0, lastResetAt: 0, burns: new Map() });
    }
    this.ensureLoop();
    this.setPhase('countdown', TIMING.countdownMs, () => {
      this.raceStartAt = this.ctx.now();
      // grobe Obergrenze, falls niemand ins Ziel kommt
      const maxMs = (this.terrain.finishX / 260) * 1000 + 30_000;
      this.setPhase('race', maxMs, () => this.endRace());
    });
  }

  private ensureLoop() {
    if (this.loop) return;
    this.lastTickAt = this.ctx.now();
    const tick = () => {
      if (this.finished) return;
      const now = this.ctx.now();
      this.acc = Math.min(this.acc + (now - this.lastTickAt) / 1000, DT * 40);
      this.lastTickAt = now;
      while (this.acc >= DT) {
        this.acc -= DT;
        this.step();
      }
      this.loop = this.ctx.setTimer(1000 / LOOP_HZ, tick);
    };
    this.loop = this.ctx.setTimer(1000 / LOOP_HZ, tick);
  }

  /** ein Physikschritt für alle Karts */
  step() {
    if (this.phase !== 'race' && this.phase !== 'countdown') return;
    const racing = this.phase === 'race';
    if (racing) this.simMs += DT * 1000;
    const t = this.terrain;
    for (const k of this.racers()) {
      const b = k.body;
      if (!b || !k.spec) continue;
      const drive = racing && !k.finished;
      if (b.frozen) continue;
      const ev = stepKart(b, k.spec, { gas: drive && k.gas, back: drive && k.back }, t, DT, this.simMs);
      if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) {
        this.respawn(k, k.bestX);
        continue;
      }
      if (ev.landed !== null && ev.landed > 420) this.fx.push({ t: 'land', s: k.slot, v: Math.round(ev.landed) });
      if (ev.splash !== null && ev.splash > 120) this.fx.push({ t: 'splash', s: k.slot, v: Math.round(ev.splash) });
      if (ev.pad) this.fx.push({ t: 'pad', s: k.slot });
      if (ev.geyser) this.fx.push({ t: 'geyser', s: k.slot });
      if (k.nitro === 'aktiv' && b.nitroMs <= 0) {
        k.nitro = k.nitroLeft > 0 ? 'bereit' : 'weg';
        this.ctx.publishState();
      }
      if (!drive) continue;
      // Lava → vor das Becken zurück (nach dem zweiten Mal dahinter)
      if (ev.burned) {
        const pool = poolAt(t, b.x);
        this.fx.push({ t: 'burn', s: k.slot });
        if (pool) {
          const n = (k.burns.get(pool.x1) ?? 0) + 1;
          k.burns.set(pool.x1, n);
          this.respawn(k, n >= 2 ? pool.x2 + 160 : pool.x1 - 160, n >= 2);
        } else this.respawn(k, b.x);
        continue;
      }
      // auf dem Kopf → zurück auf die Räder
      if (b.crashMs > PHYS.crashMs) {
        this.fx.push({ t: 'crash', s: k.slot });
        this.respawn(k, b.x);
        continue;
      }
      // feststecken → ein Stück weiter abschleppen
      if (b.x > k.bestX + 40) {
        k.bestX = b.x;
        k.stuckMs = 0;
      } else if (k.gas || k.back) k.stuckMs += DT * 1000;
      if (k.stuckMs > STUCK_MS) {
        k.stuckMs = 0;
        this.respawn(k, k.bestX + 300, true);
        continue;
      }
      // Kontrollpunkte (nur für Geräusche) und Ziel
      while (k.nextCp < t.checkpoints.length && b.x >= t.checkpoints[k.nextCp]!) {
        k.nextCp++;
        this.fx.push({ t: 'cp', s: k.slot });
      }
      if (b.x >= t.finishX) this.finishKart(k);
    }
    this.steps++;
    if (this.steps % (PHYS.hz / PHYS.frameHz) === 0) this.emitFrame();
    if (this.steps % (PHYS.hz / 2) === 0) this.emitPositions();
  }

  private respawn(k: Kart, x: number, forward = false) {
    if (!k.spec) return;
    const want = Math.min(this.terrain.finishX - 200, Math.max(START_X, x));
    // vorwärts: die erste sichere Stelle ab x suchen
    const sx = Math.min(this.terrain.finishX - 150, safeSpawnX(this.terrain, want, forward));
    const nitroMs = k.body?.nitroMs ?? 0;
    k.body = spawnBody(k.spec, this.terrain, sx);
    k.body.nitroMs = nitroMs;
    k.bestX = Math.max(k.bestX, sx);
    // stuckMs läuft weiter: wer sich an derselben Stelle immer wieder überschlägt, wird trotzdem abgeschleppt
    this.fx.push({ t: 'respawn', s: k.slot });
  }

  private finishKart(k: Kart) {
    if (k.finished) return;
    k.finished = true;
    k.finishMs = this.simMs;
    k.gas = false;
    k.back = false;
    this.finishOrder.push(k.playerId);
    const place = this.finishOrder.length;
    this.fx.push({ t: 'finish', s: k.slot, place });
    // aufs Podest bzw. daneben stellen (der Fernseher animiert den Flug dorthin)
    if (k.body && k.spec) {
      const pose = podiumPose(this.terrain, place, k.spec);
      Object.assign(k.body, { x: pose.x, y: pose.y, a: 0, vx: 0, vy: 0, w: 0, nitroMs: 0, crashMs: 0, frozen: true });
    }
    this.ctx.publishState();
    if (this.finishOrder.length === 1 && this.phase === 'race') this.graceTimer = this.ctx.setTimer(TIMING.finishGraceMs, () => this.endRace());
    this.checkRaceOver();
  }

  private checkRaceOver() {
    if (this.phase !== 'race') return;
    const racing = this.racers().filter((k) => this.ctx.getPlayer(k.playerId)?.isConnected);
    if (racing.length === 0 || racing.every((k) => k.finished)) this.endRace();
  }

  private endRace() {
    if (this.phase !== 'race') return;
    this.graceTimer?.cancel();
    const ranking = this.ranking();
    this.results = ranking.map((k, i) => {
      const gained = k.finished ? (PLACE_POINTS[i] ?? 0) : 0;
      k.points += gained;
      return { playerId: k.playerId, place: i + 1, timeMs: k.finishMs, progress: this.progressOf(k), gained };
    });
    this.emitFrame();
    this.setPhase('results', TIMING.resultsMs, () => {
      if (this.race >= this.settings.races) this.finish();
      else this.beginBuild();
    });
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.loop?.cancel();
    this.phaseTimer?.cancel();
    this.graceTimer?.cancel();
    const scores: Record<PlayerId, number> = {};
    for (const p of this.ctx.getPlayers()) scores[p.id] = this.karts.get(p.id)?.points ?? 0;
    this.ctx.endGame({ scores, summary: `${this.race} Rennen gefahren` });
  }

  private emitFrame() {
    const r1 = (v: number) => Math.round(v * 10) / 10;
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    const k: KartFrame[] = this.racers()
      .filter((x) => x.body)
      .map((x) => {
        const b = x.body!;
        const flags =
          (b.nitroMs > 0 ? KART_FLAG.nitro : 0) |
          (b.crashMs > 200 ? KART_FLAG.crashed : 0) |
          (x.finished ? KART_FLAG.finished : 0) |
          (b.groundedWheels > 0 ? KART_FLAG.ground : 0) |
          (x.gas && this.phase === 'race' ? KART_FLAG.gas : 0) |
          (x.back && this.phase === 'race' ? KART_FLAG.back : 0) |
          (b.rotorOn ? KART_FLAG.rotor : 0) |
          (b.inLiquid ? KART_FLAG.liquid : 0) |
          (b.chuteOn ? KART_FLAG.chute : 0);
        return [x.slot, r1(b.x), r1(b.y), r3(b.a), r3(b.wheelRot[0]), r3(b.wheelRot[1]), flags];
      });
    const frame: FlitzerFrame = { t: this.ctx.now(), st: Math.round(this.simMs), k, fx: this.fx };
    this.fx = [];
    this.ctx.emit(FLITZER_EVENTS.frame, frame, { to: 'host' });
  }

  /** Platz und Fortschritt fürs Handy (2× pro Sekunde, nur wer fährt) */
  private emitPositions() {
    if (this.phase !== 'race') return;
    for (const k of this.racers()) {
      this.ctx.emit('pos', { place: this.placeOf(k.playerId), progress: Math.round(this.progressOf(k) * 1000) / 1000, of: this.racers().length, rotor: k.spec?.rotor && k.body ? Math.round(k.body.rotorE * 100) / 100 : null }, { to: 'player', playerId: k.playerId });
    }
  }
}

/** Vorschau: wie sanitizeDrawing, aber Achsen dürfen noch fehlen */
function sanitizePreview(raw: unknown): KartDrawing | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const axles = Array.isArray(d.axles) ? d.axles.slice(0, 2) : [];
  const fill = [...axles];
  while (fill.length < 2) fill.push([fill.length ? 300 : 100, 240]);
  const clean = sanitizeDrawing({ ...d, axles: fill });
  if (!clean) return null;
  return { ...clean, axles: clean.axles.slice(0, axles.length) };
}

export const flitzerServerModule: ServerGameModule<FlitzerSettings> = {
  meta: flitzerMeta,
  defaultSettings: DEFAULT_FLITZER_SETTINGS,
  parseSettings: parseFlitzerSettings,
  canStart(players) {
    if (!players.some((p) => p.isConnected)) return 'Mindestens ein Handy muss verbunden sein.';
    return null;
  },
  createEngine(ctx, settings) {
    return new FlitzerEngine(ctx, settings);
  },
};
