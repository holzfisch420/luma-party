/**
 * Mini-Rallye – Server-Engine: 60 Hz Simulation, 30 Hz Positions-Frames an den Fernseher.
 * Ablauf pro Rennen: Intro → Countdown → Rennen → Ergebnis; danach nächste Strecke.
 */
import type { GameContext, GameEngine, GamePlayer, TimerHandle } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { BUILTIN_MAPS, getBuiltin } from './builtins';
import { botInput } from './bot';
import { CPU_NAMES, CPU_POWER, ITEM_ROLL_MS, MAX_CARS, PLACE_POINTS, TIMING, type RallyeSettings } from './game-config';
import { analyze, idx, inside, mapKey, rallyeMapSchema, solidCell, type RallyeMap } from './map';
import { airHeight, carCollisions, DT, newCar, respawn, stepCar, totalProgress, Track, type SimCar } from './physics';
import { FLAG, RALLYE_FRAME, type CarFrame, type ItemKind, type RallyeFx, type RallyePhase, type RallyePrivate, type RallyePublic } from './types';

/** Rundenrekorde (Server-Dienst; in Tests weggelassen) */
export interface RecordBook {
  get(key: string): { ms: number; name: string } | undefined;
  submit(key: string, ms: number, name: string): boolean;
}

interface Oil {
  x: number;
  y: number;
  owner: number;
  armAt: number;
  until: number;
}
interface Rocket {
  x: number;
  y: number;
  a: number;
  owner: number;
  target: PlayerId | null;
  bornAt: number;
}

const ITEM_KINDS: ItemKind[] = ['nitro', 'oil', 'rocket', 'shield', 'shock'];
const ROCKET_SPEED = 9.5;
const SHOCK_R = 3.4;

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
  cpu: { power: number; useAt: number; best: number; bestAt: number } | null;
  name: string | null;
  item: ItemKind | null;
  itemReadyAt: number;
  /** K.O.-Modus: rausgeflogen (Simulationszeit) */
  out: number | null;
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
  /** leere Kisten: Feldindex → Simulationszeit, ab der sie wieder da ist */
  private boxes = new Map<number, number>();
  private oils: Oil[] = [];
  private rockets: Rocket[] = [];
  private recordKey = '';
  /** K.O.-Modus in diesem Rennen aktiv / höchste gefahrene Runde */
  private ko = false;
  private koLap = 1;
  private record: { ms: number; name: string } | null = null;

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: RallyeSettings,
    private readonly lookup?: (id: string) => RallyeMap | undefined,
    private readonly records?: RecordBook,
  ) {}

  start(): void {
    const ids = this.settings.maps.length ? this.settings.maps : BUILTIN_MAPS.map((m) => m.id!);
    let maps = ids.map((id) => resolveMap(id, this.settings, this.lookup)).filter((m): m is RallyeMap => !!m);
    if (!maps.length) maps = [BUILTIN_MAPS[0]!];
    if (this.settings.order === 'random') maps = maps.sort(() => Math.random() - 0.5);
    this.playlist = maps;
    for (const p of this.ctx.getPlayers()) this.addRacer(p);
    const humans = this.racers.size;
    const cpus = Math.max(0, Math.min(this.settings.cpus, MAX_CARS - humans));
    for (let i = 0; i < cpus; i++) this.addCpu(i);
    this.startRace();
  }

  dispose(): void {
    this.loop?.cancel();
    this.phaseTimer?.cancel();
  }

  private freeSlot() {
    const used = new Set([...this.racers.values()].map((r) => r.slot));
    for (let i = 0; i < MAX_CARS; i++) if (!used.has(i)) return i;
    return -1;
  }

  private blank(id: PlayerId, slot: number): Racer {
    return { playerId: id, slot, points: 0, gained: 0, inRace: false, car: null, finishMs: null, lapStart: 0, bestLapMs: null, cpu: null, name: null, item: null, itemReadyAt: 0, out: null };
  }

  private addRacer(p: GamePlayer) {
    if (this.racers.has(p.id)) return;
    let slot = this.freeSlot();
    // volles Feld: ein Computerfahrer macht Platz (der nicht gerade fährt)
    if (slot < 0) {
      const cpu = [...this.racers.values()].reverse().find((r) => r.cpu && (!r.inRace || this.phase === 'results' || this.phase === 'intro'));
      if (cpu) {
        this.racers.delete(cpu.playerId);
        slot = cpu.slot;
      }
    }
    this.racers.set(p.id, this.blank(p.id, slot));
  }

  private addCpu(i: number) {
    const slot = this.freeSlot();
    if (slot < 0) return;
    const r = this.blank(`cpu:${i}`, slot);
    r.cpu = { power: CPU_POWER[this.settings.cpuLevel], useAt: 0, best: 0, bestAt: 0 };
    r.name = `🤖 ${CPU_NAMES[i % CPU_NAMES.length]}`;
    this.racers.set(r.playerId, r);
  }

  private isActive(r: Racer) {
    return r.slot >= 0 && (r.cpu !== null || !!this.ctx.getPlayer(r.playerId)?.isConnected);
  }

  // ---------------------------------------------------------------- Zustand

  private ranking(): Racer[] {
    return [...this.racers.values()]
      .filter((r) => r.inRace && r.car)
      .sort((a, b) => {
        const g = (r: Racer) => (r.finishMs !== null ? 0 : r.out !== null ? 2 : 1);
        if (g(a) !== g(b)) return g(a) - g(b);
        if (a.finishMs !== null && b.finishMs !== null) return a.finishMs - b.finishMs;
        if (a.out !== null && b.out !== null) return b.out - a.out;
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
          cpu: r.cpu !== null,
          name: r.name,
          item: r.item,
          out: r.out !== null,
        })),
      items: this.settings.items,
      mode: this.ko ? 'ko' : 'race',
      record: this.record,
    };
  }

  getPrivateState(playerId: PlayerId): RallyePrivate | null {
    const r = this.racers.get(playerId);
    if (!r) return null;
    return {
      slot: r.slot,
      inRace: r.inRace,
      place: this.ranking().indexOf(r) + 1,
      lap: this.lapOf(r),
      laps: this.track.map.laps,
      finished: r.finishMs !== null,
      racers: this.ranking().length,
      item: r.item,
      itemRollUntil: r.item && r.itemReadyAt > this.simMs ? this.ctx.now() + (r.itemReadyAt - this.simMs) : null,
      items: this.settings.items,
      spin: (r.car?.spinT ?? 0) > 0,
      shield: (r.car?.shieldT ?? 0) > 0,
      out: r.out !== null,
      danger: this.ko && this.phase === 'race' && r.out === null && r.finishMs === null && this.lastAlive() === r,
    };
  }

  handleAction(playerId: PlayerId, type: string, payload: unknown): void {
    const r = this.racers.get(playerId);
    if (!r?.car || !r.inRace || this.over || r.cpu) return;
    const d = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    if (type === 'input') {
      r.car.left = d.l === true || d.l === 1;
      r.car.right = d.r === true || d.r === 1;
    } else if (type === 'respawn' && this.phase === 'race' && r.finishMs === null && r.out === null && r.car.sinkT === 0) {
      respawn(r.car, this.track);
      this.fx.push({ t: 'respawn', s: r.slot });
    } else if (type === 'item') this.useItem(r);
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
    this.boxes.clear();
    this.oils = [];
    this.rockets = [];
    this.recordKey = mapKey(map);
    this.record = this.records?.get(this.recordKey) ?? null;
    const grid = this.track.an.grid;
    // Menschen vorne in der Startaufstellung, Computer dahinter
    const active = [...this.racers.values()].filter((r) => this.isActive(r)).sort((a, b) => Number(!!a.cpu) - Number(!!b.cpu) || a.slot - b.slot);
    for (const r of this.racers.values()) {
      r.inRace = false;
      r.car = null;
      r.out = null;
    }
    active.forEach((r, i) => {
      const g = grid[i % grid.length]!;
      r.inRace = true;
      r.car = newCar(g.x, g.y, g.a, map);
      r.car.prog = this.track.prog(g.x, g.y) || this.track.an.lapLen - 1;
      r.finishMs = null;
      r.gained = 0;
      r.bestLapMs = null;
      r.item = null;
      r.out = null;
      if (r.cpu) {
        r.car.power = r.cpu.power;
        r.cpu.best = -Infinity;
        r.cpu.bestAt = 0;
      }
    });
    this.ko = this.settings.mode === 'ko' && active.length >= 2;
    this.koLap = 1;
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
    const list = [...this.racers.values()].filter((r) => r.inRace && r.car && r.out === null);
    let changed = false;
    for (const r of list) {
      const c = r.car!;
      if (r.cpu) {
        if (racing && r.finishMs === null) {
          botInput(c, this.track, ((r.slot * 0.37) % 0.36) - 0.18);
          // Notbremse: hängt ein Computer fest, setzt er sich selbst zurück
          const tp = totalProgress(c, this.track);
          if (tp > r.cpu.best + 1 || c.sinkT > 0) {
            r.cpu.best = Math.max(tp, r.cpu.best);
            r.cpu.bestAt = this.simMs;
          } else if (this.simMs - r.cpu.bestAt > 6000) {
            respawn(c, this.track);
            r.cpu.bestAt = this.simMs;
            r.cpu.best = tp;
            this.fx.push({ t: 'respawn', s: r.slot });
          }
        } else c.left = c.right = false;
      }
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
          case 'jump':
            this.fx.push({ t: 'jump', s: r.slot });
            break;
          case 'land':
            this.fx.push({ t: 'land', s: r.slot, x: c.x, y: c.y });
            break;
          case 'lap':
            if (!racing || r.finishMs !== null) break;
            if (e.lap >= 2) {
              const lapMs = this.simMs - r.lapStart;
              if (r.bestLapMs === null || lapMs < r.bestLapMs) r.bestLapMs = Math.round(lapMs);
              this.checkRecord(r, lapMs);
            }
            r.lapStart = this.simMs;
            if (this.ko) {
              if (e.lap >= 2 && e.lap > this.koLap) {
                this.koLap = e.lap;
                this.eliminate();
              }
            } else if (e.lap > this.track.map.laps) {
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
    if (racing && this.settings.items) this.stepItems(list);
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
    if (list.length && list.every((r) => r.finishMs !== null || r.out !== null)) this.endRace();
  }

  /** K.O.: wer gerade Letzte/r ist */
  private lastAlive(): Racer | undefined {
    return this.ranking()
      .filter((r) => r.out === null && r.finishMs === null)
      .at(-1);
  }

  /** K.O.: Letzte/r fliegt raus; bleibt nur noch eine Person, gewinnt sie */
  private eliminate() {
    const victim = this.lastAlive();
    if (!victim?.car) return;
    victim.out = this.simMs;
    victim.item = null;
    this.fx.push({ t: 'ko', s: victim.slot, x: victim.car.x, y: victim.car.y });
    const alive = [...this.racers.values()].filter((r) => r.inRace && r.car && r.out === null && r.finishMs === null);
    if (alive.length === 1) {
      const w = alive[0]!;
      w.finishMs = Math.round(this.simMs);
      w.car!.finished = true;
      this.fx.push({ t: 'finish', s: w.slot, place: 1 });
      this.finishDeadline = this.ctx.now() + 2500;
    }
    this.ctx.publishState();
  }

  private endRace() {
    if (this.phase !== 'race') return;
    this.finishDeadline = null;
    const rank = this.ranking();
    rank.forEach((r, i) => {
      r.gained = r.finishMs !== null || r.out !== null ? (PLACE_POINTS[i] ?? 0) : Math.floor((PLACE_POINTS[i] ?? 0) / 2);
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
    for (const r of this.racers.values()) if (!r.cpu) scores[r.playerId] = r.points;
    const sorted = [...this.racers.values()].sort((a, b) => b.points - a.points);
    const best = sorted[0];
    const human = sorted.find((r) => !r.cpu);
    let summary: string | undefined;
    if (best && !best.cpu) summary = `${this.nameOf(best)} gewinnt die Mini-Rallye mit ${best.points} Punkten!`;
    else if (best && human) summary = `Gesamtsieg für ${this.nameOf(best)} (${best.points} Punkte) – beste Person: ${this.nameOf(human)} mit ${human.points} Punkten.`;
    this.ctx.endGame({ scores, summary });
  }

  // ---------------------------------------------------------------- Extras & Rekorde

  private nameOf(r: Racer) {
    return r.name ?? this.ctx.getPlayer(r.playerId)?.name ?? '?';
  }

  private checkRecord(r: Racer, lapMs: number) {
    if (r.cpu || lapMs < 500) return;
    const ms = Math.round(lapMs);
    if (this.record && this.record.ms <= ms) return;
    const had = this.record !== null;
    this.record = { ms, name: this.nameOf(r) };
    this.records?.submit(this.recordKey, ms, this.record.name);
    if (had) this.fx.push({ t: 'record', s: r.slot, ms });
  }

  /** Extra auswürfeln: vorne eher Verteidigung, hinten eher Angriff */
  private rollItem(r: Racer): ItemKind {
    const rank = this.ranking();
    const n = rank.length;
    const f = n > 1 ? rank.indexOf(r) / (n - 1) : 0.5;
    const w: Record<ItemKind, number> = { nitro: 1 + 2 * f, oil: 3 - 2.2 * f, rocket: n > 1 ? 0.3 + 2.7 * f : 0, shield: 2 - f, shock: n > 1 ? 0.3 + 1.6 * f : 0 };
    let sum = 0;
    for (const k of ITEM_KINDS) sum += w[k];
    let x = Math.random() * sum;
    for (const k of ITEM_KINDS) {
      x -= w[k];
      if (x <= 0) return k;
    }
    return 'nitro';
  }

  private hit(r: Racer, by: Racer | null) {
    const c = r.car!;
    if (c.airT > 0 || c.sinkT > 0 || r.finishMs !== null || r.out !== null) return;
    if (c.shieldT > 0) {
      c.shieldT = 0;
      this.fx.push({ t: 'block', s: r.slot });
      return;
    }
    if (c.spinT > 0) return;
    c.spinT = 1.15;
    c.spinDir = Math.random() < 0.5 ? -1 : 1;
    c.vx *= 0.45;
    c.vy *= 0.45;
    c.boostT = 0;
    this.fx.push({ t: 'hit', s: r.slot, by: by?.slot ?? null });
  }

  /** Extra einsetzen (Handy-Knopf oder Computerfahrer) */
  private useItem(r: Racer) {
    const c = r.car;
    if (!c || !r.item || this.phase !== 'race' || r.finishMs !== null || r.out !== null || c.sinkT > 0 || this.simMs < r.itemReadyAt) return;
    const it = r.item;
    r.item = null;
    const fx = Math.cos(c.a);
    const fy = Math.sin(c.a);
    switch (it) {
      case 'nitro':
        c.boostT = 2.2;
        c.spinT = 0;
        break;
      case 'oil':
        this.oils.push({ x: c.x - fx * 0.55, y: c.y - fy * 0.55, owner: r.slot, armAt: this.simMs + 700, until: this.simMs + 25_000 });
        if (this.oils.length > 24) this.oils.shift();
        break;
      case 'rocket': {
        const rank = this.ranking();
        const ahead = rank[rank.indexOf(r) - 1];
        this.rockets.push({ x: c.x + fx * 0.4, y: c.y + fy * 0.4, a: c.a, owner: r.slot, target: ahead?.playerId ?? null, bornAt: this.simMs });
        break;
      }
      case 'shield':
        c.shieldT = 10;
        break;
      case 'shock':
        this.fx.push({ t: 'shock', s: r.slot, x: c.x, y: c.y });
        for (const o of this.racers.values()) {
          const oc = o.car;
          if (o === r || !o.inRace || !oc || o.out !== null) continue;
          const dx = oc.x - c.x;
          const dy = oc.y - c.y;
          const d = Math.hypot(dx, dy);
          if (d > SHOCK_R || d < 1e-3) continue;
          const shielded = oc.shieldT > 0;
          this.hit(o, r);
          if (!shielded && oc.airT === 0 && oc.sinkT === 0) {
            const push = 3.2 * (1 - d / SHOCK_R) + 1;
            oc.vx += (dx / d) * push;
            oc.vy += (dy / d) * push;
          }
        }
        break;
    }
    this.fx.push({ t: 'use', s: r.slot, it });
    this.ctx.publishState();
  }

  private stepItems(list: Racer[]) {
    const m = this.track.map;
    let changed = false;
    // Kisten wieder auffüllen
    for (const [i, at] of this.boxes) if (this.simMs >= at) this.boxes.delete(i);
    for (const r of list) {
      const c = r.car!;
      if (c.sinkT > 0 || c.airT > 0 || r.finishMs !== null) continue;
      const cx = Math.floor(c.x);
      const cy = Math.floor(c.y);
      // Kiste einsammeln
      if (inside(m, cx, cy)) {
        const i = idx(m, cx, cy);
        if (m.tiles[i] === 'i' && !this.boxes.has(i) && Math.hypot(c.x - cx - 0.5, c.y - cy - 0.5) < 0.62) {
          this.boxes.set(i, this.simMs + 2800);
          this.fx.push({ t: 'pickup', s: r.slot, x: cx + 0.5, y: cy + 0.5 });
          if (!r.item) {
            r.item = this.rollItem(r);
            r.itemReadyAt = this.simMs + ITEM_ROLL_MS;
            if (r.cpu) r.cpu.useAt = r.itemReadyAt + 400 + Math.random() * 2600;
            changed = true;
          }
        }
      }
      // Ölflecken
      for (let k = this.oils.length - 1; k >= 0; k--) {
        const o = this.oils[k]!;
        if (o.owner === r.slot && this.simMs < o.armAt) continue;
        if (Math.hypot(o.x - c.x, o.y - c.y) < 0.42) {
          this.oils.splice(k, 1);
          this.hit(r, [...this.racers.values()].find((x) => x.slot === o.owner) ?? null);
          changed = true;
        }
      }
      // Computerfahrer setzen ihr Extra ein
      if (r.cpu && r.item && this.simMs >= r.cpu.useAt) {
        if (this.cpuWantsItem(r, list)) {
          this.useItem(r);
          changed = true;
        } else r.cpu.useAt = this.simMs + 500;
      }
    }
    this.oils = this.oils.filter((o) => o.until > this.simMs);
    // Raketen
    const dt = DT;
    for (let k = this.rockets.length - 1; k >= 0; k--) {
      const rk = this.rockets[k]!;
      const target = rk.target ? this.racers.get(rk.target) : undefined;
      const tc = target?.inRace && target.finishMs === null && target.out === null ? target.car : null;
      if (tc && tc.sinkT === 0) {
        let da = Math.atan2(tc.y - rk.y, tc.x - rk.x) - rk.a;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        const turn = this.simMs - rk.bornAt < 250 ? 2 : 7;
        rk.a += Math.max(-turn * dt, Math.min(turn * dt, da));
      }
      rk.x += Math.cos(rk.a) * ROCKET_SPEED * dt;
      rk.y += Math.sin(rk.a) * ROCKET_SPEED * dt;
      let boom = this.simMs - rk.bornAt > 4500 || !inside(m, Math.floor(rk.x), Math.floor(rk.y)) || solidCell(m, Math.floor(rk.x), Math.floor(rk.y));
      if (!boom)
        for (const r of list) {
          const c = r.car!;
          if (c.airT > 0 || c.sinkT > 0 || r.finishMs !== null) continue;
          if (r.slot === rk.owner && this.simMs - rk.bornAt < 600) continue;
          if (Math.hypot(c.x - rk.x, c.y - rk.y) < 0.42) {
            this.hit(r, [...this.racers.values()].find((x) => x.slot === rk.owner) ?? null);
            boom = true;
            break;
          }
        }
      if (boom) {
        this.fx.push({ t: 'boom', x: rk.x, y: rk.y });
        this.rockets.splice(k, 1);
        changed = true;
      }
    }
    if (changed) this.ctx.publishState();
  }

  private cpuWantsItem(r: Racer, list: Racer[]) {
    const c = r.car!;
    const rank = this.ranking();
    const near = (d: number) => list.some((o) => o !== r && o.car && Math.hypot(o.car.x - c.x, o.car.y - c.y) < d);
    switch (r.item) {
      case 'rocket':
        return rank.indexOf(r) > 0 || Math.random() < 0.1;
      case 'shock':
        return near(2.6) || Math.random() < 0.05;
      case 'oil':
        return near(4) || Math.random() < 0.08;
      default:
        return true;
    }
  }

  private emitFrame() {
    const c: CarFrame[] = [];
    for (const r of this.racers.values()) {
      const k = r.car;
      if (!r.inRace || !k || r.out !== null) continue;
      let f = 0;
      if (k.boostT > 0) f |= FLAG.boost;
      if (k.sinkT > 0) f |= FLAG.sink | (k.sinkKind === 'water' ? FLAG.water : k.sinkKind === 'void' ? FLAG.void : FLAG.lava);
      if (k.ghostT > 0) f |= FLAG.ghost;
      if (r.finishMs !== null) f |= FLAG.finished;
      if (k.wrongWay) f |= FLAG.wrongWay;
      if (k.offroad) f |= FLAG.offroad;
      if (k.skid) f |= FLAG.skid;
      if (k.surface === 's') f |= FLAG.sand;
      if (k.spinT > 0) f |= FLAG.spin;
      if (k.shieldT > 0) f |= FLAG.shield;
      if (k.airT > 0) f |= FLAG.air;
      c.push([r.slot, Math.round(k.x * 100), Math.round(k.y * 100), Math.round(k.a * 1000), Math.round(Math.hypot(k.vx, k.vy) * 10), f, Math.round(airHeight(k) * 100)]);
    }
    const w = this.settings.items
      ? {
          b: [...this.boxes.keys()],
          o: this.oils.flatMap((o) => [Math.round(o.x * 100), Math.round(o.y * 100)]),
          k: this.rockets.flatMap((k) => [Math.round(k.x * 100), Math.round(k.y * 100), Math.round(k.a * 1000)]),
        }
      : undefined;
    this.ctx.emit(RALLYE_FRAME, { t: this.ctx.now(), c, fx: this.fx, w }, { to: 'host' });
    this.fx = [];
  }
}
