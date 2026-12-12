/**
 * Mini-Rallye – Server-Engine: 60 Hz Simulation, 30 Hz Positions-Frames an den Fernseher.
 * Ablauf pro Rennen: Intro → Countdown → Rennen → Ergebnis; danach nächste Strecke.
 */
import type { GameContext, GameEngine, GamePlayer, TimerHandle } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { BUILTIN_MAPS, getBuiltin } from './builtins';
import { MAX_CARS, PLACE_POINTS, TIMING, type RallyeSettings } from './game-config';
import { analyze, rallyeMapSchema, type RallyeMap } from './map';
import { carCollisions, DT, newCar, respawn, stepCar, totalProgress, Track, type SimCar } from './physics';
import { FLAG, RALLYE_FRAME, type CarFrame, type RallyeFx, type RallyePhase, type RallyePrivate, type RallyePublic } from './types';

interface Racer {
  playerId: PlayerId;
  slot: number;
  points: number;
  gained: number;
  inRace: boolean;
  car: SimCar | null;
  finishMs: number | null;
  lapStart: number;
  bestLapMs: number | null;
}

/** gespeicherte Strecke laden (eingebaut, Entwurf oder aus dem Speicher) */
export function resolveMap(id: string, settings: RallyeSettings, lookup?: (id: string) => RallyeMap | undefined): RallyeMap | null {
  const m = id === 'draft' ? settings.draft : (getBuiltin(id) ?? lookup?.(id));
  if (!m) return null;
  const ok = rallyeMapSchema.safeParse(m);
  if (!ok.success || !analyze(ok.data).ok) return null;
  return ok.data;
}

export class RallyeEngine implements GameEngine<RallyePublic, RallyePrivate> {
  private racers = new Map<PlayerId, Racer>();
  private phase: RallyePhase = 'intro';
  private phaseEndsAt: number | null = null;
  private phaseTimer: TimerHandle | null = null;
  private loop: TimerHandle | null = null;
  private race = 0;
  private playlist: RallyeMap[] = [];
  private track!: Track;
  private raceStartAt: number | null = null;
  private finishDeadline: number | null = null;
  private simMs = 0;
  private fx: RallyeFx[] = [];
  private lastTickAt = 0;
  private acc = 0;
  private ticks = 0;
  private over = false;

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: RallyeSettings,
    private readonly lookup?: (id: string) => RallyeMap | undefined,
  ) {}

  start(): void {
    const ids = this.settings.maps.length ? this.settings.maps : BUILTIN_MAPS.map((m) => m.id!);
    let maps = ids.map((id) => resolveMap(id, this.settings, this.lookup)).filter((m): m is RallyeMap => !!m);
    if (!maps.length) maps = [BUILTIN_MAPS[0]!];
    if (this.settings.order === 'random') maps = maps.sort(() => Math.random() - 0.5);
    this.playlist = maps;
    for (const p of this.ctx.getPlayers()) this.addRacer(p);
    this.startRace();
  }

  dispose(): void {
    this.loop?.cancel();
    this.phaseTimer?.cancel();
  }

  private addRacer(p: GamePlayer) {
    if (this.racers.has(p.id)) return;
    const used = new Set([...this.racers.values()].map((r) => r.slot));
    let slot = -1;
    for (let i = 0; i < MAX_CARS; i++)
      if (!used.has(i)) {
        slot = i;
        break;
      }
    this.racers.set(p.id, { playerId: p.id, slot, points: 0, gained: 0, inRace: false, car: null, finishMs: null, lapStart: 0, bestLapMs: null });
  }

  // ---------------------------------------------------------------- Zustand

  private ranking(): Racer[] {
    return [...this.racers.values()]
      .filter((r) => r.inRace && r.car)
      .sort((a, b) => {
        if ((a.finishMs !== null) !== (b.finishMs !== null)) return a.finishMs !== null ? -1 : 1;
        if (a.finishMs !== null && b.finishMs !== null) return a.finishMs - b.finishMs;
        return totalProgress(b.car!, this.track) - totalProgress(a.car!, this.track);
      });
  }

  private lapOf(r: Racer) {
    return Math.min(this.track.map.laps, Math.max(1, r.car?.lap ?? 1));
  }

  getPublicState(): RallyePublic {
    const rank = this.ranking();
    return {
      phase: this.phase,
      race: this.race,
      totalRaces: this.settings.races,
      map: this.track.map,
      laps: this.track.map.laps,
      phaseEndsAt: this.phaseEndsAt,
      raceStartAt: this.raceStartAt,
      finishDeadline: this.finishDeadline,
      racers: [...this.racers.values()]
        .filter((r) => r.slot >= 0)
        .map((r) => ({
          playerId: r.playerId,
          slot: r.slot,
          points: r.points,
          gained: r.gained,
          inRace: r.inRace,
          place: rank.indexOf(r) + 1,
          lap: this.lapOf(r),
          finished: r.finishMs !== null,
          finishMs: r.finishMs,
          bestLapMs: r.bestLapMs,
        })),
    };
  }

  getPrivateState(playerId: PlayerId): RallyePrivate | null {
    const r = this.racers.get(playerId);
    if (!r) return null;
    return { slot: r.slot, inRace: r.inRace, place: this.ranking().indexOf(r) + 1, lap: this.lapOf(r), laps: this.track.map.laps, finished: r.finishMs !== null, racers: this.ranking().length };
  }

  handleAction(playerId: PlayerId, type: string, payload: unknown): void {
    const r = this.racers.get(playerId);
    if (!r?.car || !r.inRace || this.over) return;
    const d = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    if (type === 'input') {
      r.car.left = d.l === true || d.l === 1;
      r.car.right = d.r === true || d.r === 1;
    } else if (type === 'respawn' && this.phase === 'race' && r.finishMs === null && r.car.sinkT === 0) {
      respawn(r.car, this.track);
      this.fx.push({ t: 'respawn', s: r.slot });
    }
  }

  onPlayerJoined(p: GamePlayer): void {
    this.addRacer(p);
    this.ctx.publishState();
  }

  onPlayerLeft(p: GamePlayer): void {
    this.racers.delete(p.id);
    this.checkOver();
    this.ctx.publishState();
  }

  onPlayerDisconnected(p: GamePlayer): void {
    const r = this.racers.get(p.id);
    if (r?.car) r.car.left = r.car.right = false;
  }

  onViewerSync(viewer: { kind: 'host' } | { kind: 'player'; playerId: string }): void {
    if (viewer.kind === 'host') this.emitFrame();
  }

  // ---------------------------------------------------------------- Ablauf

  private setPhase(phase: RallyePhase, ms: number | null, onEnd?: () => void) {
    this.phaseTimer?.cancel();
    this.phaseTimer = null;
    this.phase = phase;
    this.phaseEndsAt = ms ? this.ctx.now() + ms : null;
    if (ms && onEnd) this.phaseTimer = this.ctx.setTimer(ms, onEnd);
    this.ctx.publishState();
  }

  private startRace() {
    const map = this.playlist[this.race % this.playlist.length]!;
    this.race++;
    this.track = new Track(map);
    this.raceStartAt = null;
    this.finishDeadline = null;
    this.simMs = 0;
    this.fx = [];
    const grid = this.track.an.grid;
    const active = [...this.racers.values()].filter((r) => r.slot >= 0 && this.ctx.getPlayer(r.playerId)?.isConnected).sort((a, b) => a.slot - b.slot);
    for (const r of this.racers.values()) {
      r.inRace = false;
      r.car = null;
    }
    active.forEach((r, i) => {
      const g = grid[i % grid.length]!;
      r.inRace = true;
      r.car = newCar(g.x, g.y, g.a, map);
      r.car.prog = this.track.prog(g.x, g.y) || this.track.an.lapLen - 1;
      r.finishMs = null;
      r.gained = 0;
      r.bestLapMs = null;
    });
    this.setPhase('intro', TIMING.introMs, () =>
      this.setPhase('countdown', TIMING.countdownMs, () => {
        this.raceStartAt = this.ctx.now();
        for (const r of this.racers.values()) r.lapStart = 0;
        this.setPhase('race', TIMING.maxRaceMs, () => this.endRace());
      }),
    );
    this.emitFrame();
    this.ensureLoop();
  }

  private ensureLoop() {
    if (this.loop) return;
    this.lastTickAt = this.ctx.now();
    const tick = () => {
      if (this.over) return;
      const now = this.ctx.now();
      this.acc = Math.min(this.acc + (now - this.lastTickAt) / 1000, DT * 6);
      this.lastTickAt = now;
      while (this.acc >= DT) {
        this.acc -= DT;
        this.step();
        this.ticks++;
        if (this.ticks % 2 === 0) this.emitFrame();
      }
      this.loop = this.ctx.setTimer(1000 / 60, tick);
    };
    this.loop = this.ctx.setTimer(1000 / 60, tick);
  }

  /** ein Simulationsschritt (öffentlich für Tests) */
  step() {
    const racing = this.phase === 'race';
    if (racing) this.simMs += DT * 1000;
    const list = [...this.racers.values()].filter((r) => r.inRace && r.car);
    let changed = false;
    for (const r of list) {
      const c = r.car!;
      stepCar(c, this.track, racing, (e) => {
        switch (e.t) {
          case 'wall':
            this.fx.push({ t: 'wall', s: r.slot, x: c.x, y: c.y, f: e.f });
            break;
          case 'sink':
            this.fx.push({ t: 'sink', s: r.slot, x: c.x, y: c.y, k: e.k });
            break;
          case 'boost':
            this.fx.push({ t: 'boost', s: r.slot });
            break;
          case 'respawn':
            this.fx.push({ t: 'respawn', s: r.slot });
            break;
          case 'lap':
            if (!racing || r.finishMs !== null) break;
            if (e.lap >= 2) {
              const lapMs = this.simMs - r.lapStart;
              if (r.bestLapMs === null || lapMs < r.bestLapMs) r.bestLapMs = Math.round(lapMs);
            }
            r.lapStart = this.simMs;
            if (e.lap > this.track.map.laps) {
              r.finishMs = Math.round(this.simMs);
              c.finished = true;
              const place = list.filter((x) => x.finishMs !== null).length;
              this.fx.push({ t: 'finish', s: r.slot, place });
              if (!this.finishDeadline) this.finishDeadline = this.ctx.now() + TIMING.graceMs;
            } else if (e.lap >= 2) this.fx.push({ t: 'lap', s: r.slot });
            changed = true;
            break;
        }
      });
    }
    if (this.settings.collisions) for (const h of carCollisions(list.map((r) => r.car!))) this.fx.push({ t: 'car', x: h.x, y: h.y, f: h.f });
    if (changed) {
      this.ctx.publishState();
      this.checkOver();
    }
    if (racing && this.finishDeadline && this.ctx.now() >= this.finishDeadline) this.endRace();
    // Platzierung etwa zweimal pro Sekunde aktualisieren
    if (racing && this.ticks % 30 === 0) this.ctx.publishState();
  }

  private checkOver() {
    if (this.phase !== 'race') return;
    const list = [...this.racers.values()].filter((r) => r.inRace && r.car);
    if (list.length && list.every((r) => r.finishMs !== null)) this.endRace();
  }

  private endRace() {
    if (this.phase !== 'race') return;
    this.finishDeadline = null;
    const rank = this.ranking();
    rank.forEach((r, i) => {
      r.gained = r.finishMs !== null ? (PLACE_POINTS[i] ?? 0) : Math.floor((PLACE_POINTS[i] ?? 0) / 2);
      r.points += r.gained;
    });
    const last = this.race >= this.settings.races;
    this.setPhase('results', TIMING.resultsMs, () => {
      if (last) this.finish();
      else this.startRace();
    });
  }

  private finish() {
    this.over = true;
    this.loop?.cancel();
    const scores: Record<PlayerId, number> = {};
    for (const r of this.racers.values()) scores[r.playerId] = r.points;
    const best = [...this.racers.values()].sort((a, b) => b.points - a.points)[0];
    const name = best ? this.ctx.getPlayer(best.playerId)?.name : null;
    this.ctx.endGame({ scores, summary: name ? `${name} gewinnt die Mini-Rallye mit ${best!.points} Punkten!` : undefined });
  }

  private emitFrame() {
    const c: CarFrame[] = [];
    for (const r of this.racers.values()) {
      const k = r.car;
      if (!r.inRace || !k) continue;
      let f = 0;
      if (k.boostT > 0) f |= FLAG.boost;
      if (k.sinkT > 0) f |= FLAG.sink | (k.sinkKind === 'water' ? FLAG.water : k.sinkKind === 'void' ? FLAG.void : FLAG.lava);
      if (k.ghostT > 0) f |= FLAG.ghost;
      if (r.finishMs !== null) f |= FLAG.finished;
      if (k.wrongWay) f |= FLAG.wrongWay;
      if (k.offroad) f |= FLAG.offroad;
      if (k.skid) f |= FLAG.skid;
      if (k.surface === 's') f |= FLAG.sand;
      c.push([r.slot, Math.round(k.x * 100), Math.round(k.y * 100), Math.round(k.a * 1000), Math.round(Math.hypot(k.vx, k.vy) * 10), f]);
    }
    this.ctx.emit(RALLYE_FRAME, { t: this.ctx.now(), c, fx: this.fx }, { to: 'host' });
    this.fx = [];
  }
}
