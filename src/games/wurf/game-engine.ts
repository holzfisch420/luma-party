/**
 * Wurfgewitter – Server: Charakterauswahl, Runden auf zufälligen Karten, Züge reihum,
 * Würfe werden in einem Rutsch simuliert und als Wiedergabe an den Fernseher geschickt.
 */
import type { GameContext, GameEngine, GamePlayer, ServerGameModule, TimerHandle } from '../../server/game-engine/types';
import type { PlayerId } from '../../shared/types/room';
import { CHARACTER_IDS, getCharacter } from './characters';
import { DEFAULT_WURF_SETTINGS, killMoments, parseWurfSettings, PHYS, replayRealDuration, SCORE, TIMING, wurfMeta, type WurfSettings } from './game-config';
import { simulateShot } from './logic/sim';
import { generateTerrain, MAP_SHAPES, MAP_THEMES, spawnPoints, type MapShape, type MapTheme, type Terrain } from './logic/terrain';
import { WURF_EVENTS, type AimEvent, type AimMode, type Fighter, type ShotReplay, type WurfPhase, type WurfPublicState } from './types';

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);

export class WurfEngine implements GameEngine<WurfPublicState, null> {
  private phase: WurfPhase = 'select';
  private phaseEndsAt: number | null = null;
  private timer: TimerHandle | null = null;
  private players: PlayerId[] = [];
  private picks = new Map<PlayerId, string>();
  private ready = new Set<PlayerId>();
  private round = 0;
  private map: { seed: number; shape: MapShape; theme: MapTheme } | null = null;
  private terrain: Terrain | null = null;
  private holes: number[] = [];
  private water: number = PHYS.water;
  private fighters: Record<PlayerId, Fighter> = {};
  /** Reihenfolge der Runde */
  private order: PlayerId[] = [];
  private turn: PlayerId | null = null;
  private turnCount = 0;
  private aim: { angle: number; power: number; mode: AimMode } | null = null;
  /** Fähigkeit in dieser Runde schon benutzt */
  private moveUsed = new Set<PlayerId>();
  private replay: ShotReplay | null = null;
  private shotId = 0;
  private scores = new Map<PlayerId, number>();
  private kills = new Map<PlayerId, number>();
  private roundWinner: PlayerId | null = null;
  private shapeOffset = Math.floor(Math.random() * MAP_SHAPES.length);
  private finished = false;

  constructor(
    private readonly ctx: GameContext,
    private readonly settings: WurfSettings,
  ) {
    for (const p of ctx.getPlayers()) {
      this.players.push(p.id);
      this.scores.set(p.id, 0);
      this.kills.set(p.id, 0);
    }
  }

  start(): void {
    this.setPhase('select', TIMING.selectSeconds, () => this.startRound());
  }

  dispose(): void {
    this.timer?.cancel();
  }

  // ------------------------------------------------------------------ Zustand

  getPublicState(): WurfPublicState {
    return {
      phase: this.phase,
      round: this.round,
      rounds: this.settings.rounds,
      map: this.map,
      holes: this.holes,
      water: this.water,
      fighters: this.fighters,
      picks: Object.fromEntries(this.picks),
      ready: [...this.ready],
      turn: this.turn,
      phaseEndsAt: this.phaseEndsAt,
      replay: this.phase === 'shot' ? this.replay : null,
      scores: Object.fromEntries(this.scores),
      kills: Object.fromEntries(this.kills),
      roundWinner: this.roundWinner,
      aimHelp: this.settings.aimHelp,
      hp: this.settings.hp,
      rising: this.water < PHYS.water,
      moveUsed: [...this.moveUsed],
    };
  }

  getPrivateState(): null {
    return null;
  }

  // ------------------------------------------------------------------ Aktionen

  handleAction(playerId: PlayerId, type: string, payload: unknown): void {
    if (this.finished || !this.players.includes(playerId)) return;
    const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    if (type === 'pick') {
      if (this.phase !== 'select' || typeof data.charId !== 'string' || !CHARACTER_IDS.includes(data.charId)) return;
      this.picks.set(playerId, data.charId);
      this.ctx.publishState();
      return;
    }
    if (type === 'ready') {
      if (this.phase !== 'select' || !this.picks.has(playerId)) return;
      if (data.ready === false) this.ready.delete(playerId);
      else this.ready.add(playerId);
      const connected = this.players.filter((id) => this.ctx.getPlayer(id)?.isConnected);
      if (connected.length >= 2 && connected.every((id) => this.ready.has(id))) this.startRound();
      else this.ctx.publishState();
      return;
    }
    if (type === 'aim' || type === 'fire') {
      if (this.phase !== 'aim' || this.turn !== playerId) return;
      const angle = num(data.angle, -Math.PI, Math.PI);
      const power = num(data.power, 0, 1);
      if (angle === null || power === null) return;
      const mode: AimMode = data.mode === 'move' && !this.moveUsed.has(playerId) ? 'move' : 'throw';
      this.aim = { angle, power, mode };
      const f = this.fighters[playerId];
      if (f) f.facing = Math.cos(angle) >= 0 ? 1 : -1;
      if (type === 'aim') {
        const ev: AimEvent = { id: playerId, angle, power, mode };
        this.ctx.emit(WURF_EVENTS.aim, ev, { to: 'host' });
        return;
      }
      if (power < 0.05) return;
      if (mode === 'move') this.doMove(playerId, angle, power);
      else this.shoot(playerId, angle, power);
    }
  }

  // ------------------------------------------------------------------ Ablauf

  private setPhase(phase: WurfPhase, seconds: number | null, onEnd?: () => void) {
    this.timer?.cancel();
    this.timer = null;
    this.phase = phase;
    this.phaseEndsAt = seconds === null ? null : this.ctx.now() + seconds * 1000;
    if (seconds !== null && onEnd) this.timer = this.ctx.setTimer(seconds * 1000, onEnd);
    this.ctx.publishState();
  }

  private connected(id: PlayerId) {
    return !!this.ctx.getPlayer(id)?.isConnected;
  }

  private startRound() {
    // wer nichts gewählt hat, bekommt jemanden zufällig
    for (const id of this.players) if (!this.picks.has(id)) this.picks.set(id, CHARACTER_IDS[Math.floor(Math.random() * CHARACTER_IDS.length)]!);
    this.round++;
    const seed = Math.floor(Math.random() * 1e9);
    const shape = MAP_SHAPES[(this.shapeOffset + this.round - 1) % MAP_SHAPES.length]!;
    const theme = MAP_THEMES[Math.floor(Math.random() * MAP_THEMES.length)]!;
    this.map = { seed, shape, theme };
    this.terrain = generateTerrain(seed, shape);
    this.holes = [];
    this.water = PHYS.water;
    this.turnCount = 0;
    this.roundWinner = null;
    this.replay = null;
    this.aim = null;
    this.moveUsed.clear();
    const playing = this.players.filter((id) => this.connected(id));
    const spots = spawnPoints(this.terrain, playing.length, seed);
    const seats = shuffle(playing);
    this.fighters = {};
    seats.forEach((id, i) => {
      const s = spots[i]!;
      this.fighters[id] = { x: s.x, y: s.y, hp: this.settings.hp, alive: true, frozen: false, facing: s.x < 800 ? 1 : -1 };
    });
    // Reihenfolge: jede Runde fängt jemand anderes an
    const start = (this.round - 1) % Math.max(1, playing.length);
    this.order = [...playing.slice(start), ...playing.slice(0, start)];
    this.turn = null;
    this.setPhase('intro', TIMING.introSeconds, () => this.nextTurn());
  }

  private alive() {
    return Object.entries(this.fighters)
      .filter(([, f]) => f.alive)
      .map(([id]) => id);
  }

  private nextTurn() {
    if (this.finished) return;
    this.replay = null;
    this.aim = null;
    if (this.alive().length <= 1) {
      this.endRound();
      return;
    }
    // Sudden Death: Wasser steigt
    this.turnCount++;
    if (this.settings.suddenDeath && this.turnCount > this.alive().length * TIMING.suddenDeathTurns) {
      this.water -= TIMING.waterRise;
      for (const f of Object.values(this.fighters)) if (f.alive && f.y > this.water) {
        f.alive = false;
        f.hp = 0;
      }
      if (this.alive().length <= 1) {
        this.endRound();
        return;
      }
    }
    // nächste lebende, verbundene Person – eingefrorene setzen einmal aus
    const startIdx = this.turn ? this.order.indexOf(this.turn) : -1;
    let next: PlayerId | null = null;
    for (let k = 1; k <= this.order.length * 2; k++) {
      const id = this.order[(startIdx + k + this.order.length) % this.order.length]!;
      const f = this.fighters[id];
      if (!f?.alive || !this.connected(id)) continue;
      if (f.frozen) {
        f.frozen = false;
        this.ctx.notify('all', 'info', `${this.ctx.getPlayer(id)?.name ?? '?'} ist eingefroren und setzt aus 🧊`);
        // Auftauen braucht einen Zug: als „dran gewesen“ zählen
        this.turn = id;
        continue;
      }
      next = id;
      break;
    }
    if (!next) {
      this.endRound();
      return;
    }
    this.turn = next;
    this.setPhase('aim', this.settings.aimSeconds, this.aimTimeout);
  }

  /** Zielzeit vorbei: mit der letzten Wurfrichtung werfen, sonst aussetzen */
  private aimTimeout = () => {
    const a = this.aim;
    if (a && a.mode === 'throw' && a.power >= 0.1 && this.turn) this.shoot(this.turn, a.angle, a.power);
    else this.nextTurn();
  };

  /** Fähigkeit: bewegen statt werfen – danach darf dieselbe Person noch werfen */
  private doMove(playerId: PlayerId, angle: number, power: number) {
    const terrain = this.terrain!;
    const before: Record<PlayerId, Fighter> = {};
    for (const [id, f] of Object.entries(this.fighters)) before[id] = { ...f };
    const ch = getCharacter(this.picks.get(playerId));
    const left = this.phaseEndsAt ? (this.phaseEndsAt - this.ctx.now()) / 1000 : this.settings.aimSeconds;
    this.moveUsed.add(playerId);
    const res = simulateShot({ terrain, fighters: this.fighters, water: this.water, shooter: playerId, weapon: ch.weapon, angle, power, seed: Math.floor(Math.random() * 1e9), move: ch.move });
    const replay = this.applyResult(playerId, angle, power, before, res);
    replay.move = { kind: ch.move, end: res.moveEnd ?? 0 };
    this.replay = replay;
    this.turn = playerId;
    this.aim = null;
    // nach der Bewegung geht der Zug weiter (mit etwas Zeit obendrauf)
    const resume = Math.max(6, Math.min(this.settings.aimSeconds, left + 3));
    this.setPhase('shot', replayRealDuration(res.duration, killMoments(res.events)) + 0.15, () => {
      const me = this.fighters[playerId];
      if (!me?.alive || this.alive().length <= 1 || !this.connected(playerId)) this.nextTurn();
      else this.setPhase('aim', resume, this.aimTimeout);
    });
  }

  private applyResult(playerId: PlayerId, angle: number, power: number, before: Record<PlayerId, Fighter>, res: ReturnType<typeof simulateShot>): ShotReplay {
    const holesBefore = this.holes.length / 3;
    this.holes = [...this.holes, ...res.holes];
    this.fighters = res.fighters;
    for (const k of res.kills) {
      this.scores.set(k.killer, (this.scores.get(k.killer) ?? 0) + SCORE.kill);
      this.kills.set(k.killer, (this.kills.get(k.killer) ?? 0) + 1);
    }
    return {
      id: ++this.shotId,
      shooter: playerId,
      weapon: getCharacter(this.picks.get(playerId)).weapon,
      angle,
      power,
      startedAt: this.ctx.now() + 150,
      duration: res.duration,
      before,
      holesBefore,
      projectiles: res.projectiles,
      events: res.events,
      tracks: res.tracks,
    };
  }

  private shoot(playerId: PlayerId, angle: number, power: number) {
    const terrain = this.terrain!;
    const before: Record<PlayerId, Fighter> = {};
    for (const [id, f] of Object.entries(this.fighters)) before[id] = { ...f };
    const weapon = getCharacter(this.picks.get(playerId)).weapon;
    const res = simulateShot({ terrain, fighters: this.fighters, water: this.water, shooter: playerId, weapon, angle, power, seed: Math.floor(Math.random() * 1e9) });
    this.replay = this.applyResult(playerId, angle, power, before, res);
    this.turn = playerId;
    this.aim = null;
    this.setPhase('shot', replayRealDuration(res.duration, killMoments(res.events)) + 0.15, () => this.nextTurn());
  }

  private endRound() {
    const alive = this.alive();
    this.roundWinner = alive.length === 1 ? alive[0]! : null;
    if (this.roundWinner) this.scores.set(this.roundWinner, (this.scores.get(this.roundWinner) ?? 0) + SCORE.win);
    this.turn = null;
    this.setPhase('roundEnd', TIMING.roundEndSeconds, () => {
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
    this.ctx.endGame({ scores, summary: `${this.round} ${this.round === 1 ? 'Runde' : 'Runden'} Wurfgewitter` });
  }

  // ------------------------------------------------------------------ Spieler

  onPlayerJoined(p: GamePlayer): void {
    if (!this.players.includes(p.id)) this.players.push(p.id);
    if (!this.scores.has(p.id)) this.scores.set(p.id, 0);
    if (!this.kills.has(p.id)) this.kills.set(p.id, 0);
    this.ctx.publishState();
  }

  onPlayerLeft(p: GamePlayer): void {
    this.players = this.players.filter((id) => id !== p.id);
    this.ready.delete(p.id);
    this.picks.delete(p.id);
    const f = this.fighters[p.id];
    if (f) delete this.fighters[p.id];
    this.order = this.order.filter((id) => id !== p.id);
    if (this.players.length < 2) {
      this.finish();
      return;
    }
    if ((this.phase === 'aim' && this.turn === p.id) || (this.phase === 'aim' && this.alive().length <= 1)) this.nextTurn();
    else this.ctx.publishState();
  }

  onPlayerDisconnected(p: GamePlayer): void {
    // wer am Zug ist und weg ist, wird übersprungen
    if (this.phase === 'aim' && this.turn === p.id) this.nextTurn();
    else this.ctx.publishState();
  }

  onPlayerReconnected(): void {
    this.ctx.publishState();
  }
}

export const wurfServerModule: ServerGameModule<WurfSettings> = {
  meta: wurfMeta,
  defaultSettings: DEFAULT_WURF_SETTINGS,
  parseSettings: parseWurfSettings,
  canStart(players) {
    if (players.filter((p) => p.isConnected).length < 2) return 'Wurfgewitter braucht mindestens 2 Spieler.';
    return null;
  },
  createEngine(ctx, settings) {
    return new WurfEngine(ctx, settings);
  },
};
