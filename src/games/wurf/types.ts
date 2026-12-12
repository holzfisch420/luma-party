import type { PlayerId } from '../../shared/types/room';
import type { AimHelp } from './game-config';
import type { MoveKind, WeaponKind } from './characters';
import type { MapShape, MapTheme } from './logic/terrain';

export type WurfPhase = 'select' | 'intro' | 'aim' | 'shot' | 'roundEnd';

export interface Fighter {
  x: number;
  y: number;
  hp: number;
  alive: boolean;
  frozen: boolean;
  /** Blickrichtung: 1 = rechts, -1 = links */
  facing: 1 | -1;
}

/** Geschoss-Arten in der Wiedergabe (inkl. Teilgeschosse) */
export type ProjKind = WeaponKind | 'spike' | 'bomblet' | 'airbomb' | 'hook' | 'plane';

/** Effekte der Fähigkeiten (nur Optik) */
export type MoveFx = 'smoke' | 'confetti' | 'ice' | 'dust' | 'quake' | 'flame';

/** Zielmodus am Handy */
export type AimMode = 'throw' | 'move';

export type ReplayEvent =
  | { t: number; type: 'explode'; x: number; y: number; r: number }
  | { t: number; type: 'carve'; x: number; y: number; r: number }
  | { t: number; type: 'hit'; id: PlayerId; dmg: number; head: boolean; x: number; y: number }
  | { t: number; type: 'heal'; id: PlayerId; amount: number }
  | { t: number; type: 'death'; id: PlayerId; cause: 'hp' | 'water'; by?: PlayerId }
  | { t: number; type: 'splash'; x: number; y: number }
  | { t: number; type: 'bounce'; x: number; y: number }
  | { t: number; type: 'freeze'; id: PlayerId }
  | { t: number; type: 'teleport'; id: PlayerId }
  | { t: number; type: 'flare'; x: number; y: number }
  | { t: number; type: 'land'; id: PlayerId; dmg: number }
  | { t: number; type: 'fx'; fx: MoveFx; x: number; y: number };

export interface ReplayProjectile {
  kind: ProjKind;
  /** Startzeit in Sekunden */
  t0: number;
  /** Positionen mit 60 Hz: [x, y, x, y, …] */
  pts: number[];
}

export interface ReplayTrack {
  id: PlayerId;
  t0: number;
  /** Positionen mit 30 Hz */
  pts: number[];
}

export interface ShotReplay {
  id: number;
  shooter: PlayerId;
  weapon: WeaponKind;
  angle: number;
  power: number;
  /** Server-Zeit, zu der die Wiedergabe beginnt */
  startedAt: number;
  duration: number;
  /** Zustand vor dem Wurf */
  before: Record<PlayerId, Fighter>;
  holesBefore: number;
  projectiles: ReplayProjectile[];
  events: ReplayEvent[];
  tracks: ReplayTrack[];
  /** Fähigkeit statt Wurf: welche, und bis wann (Replay-Sekunden) sie läuft */
  move?: { kind: MoveKind; end: number };
}

export interface WurfPublicState {
  phase: WurfPhase;
  round: number;
  rounds: number;
  map: { seed: number; shape: MapShape; theme: MapTheme } | null;
  /** Löcher im Gelände: [x, y, r, …] */
  holes: number[];
  water: number;
  fighters: Record<PlayerId, Fighter>;
  /** gewählte Charaktere */
  picks: Record<PlayerId, string>;
  ready: PlayerId[];
  turn: PlayerId | null;
  phaseEndsAt: number | null;
  replay: ShotReplay | null;
  scores: Record<PlayerId, number>;
  kills: Record<PlayerId, number>;
  roundWinner: PlayerId | null;
  aimHelp: AimHelp;
  hp: number;
  /** Wasser steigt (Sudden Death) */
  rising: boolean;
  /** wer die Fähigkeit in dieser Runde schon benutzt hat */
  moveUsed: PlayerId[];
}

/** kurzlebiges Ereignis: aktuelle Zielrichtung der Person am Zug (nur an den Fernseher) */
export interface AimEvent {
  id: PlayerId;
  angle: number;
  power: number;
  mode: AimMode;
}

export const WURF_EVENTS = { aim: 'wurf:aim' } as const;
