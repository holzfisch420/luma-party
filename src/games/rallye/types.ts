import type { PlayerId } from '../../shared/types/room';
import type { RallyeMap } from './map';

export type RallyePhase = 'intro' | 'countdown' | 'race' | 'results';

export interface RallyeRacer {
  playerId: PlayerId;
  slot: number;
  points: number;
  gained: number;
  inRace: boolean;
  place: number;
  lap: number;
  finished: boolean;
  finishMs: number | null;
  bestLapMs: number | null;
}

export interface RallyePublic {
  phase: RallyePhase;
  race: number;
  totalRaces: number;
  map: RallyeMap;
  laps: number;
  phaseEndsAt: number | null;
  raceStartAt: number | null;
  finishDeadline: number | null;
  racers: RallyeRacer[];
}

export interface RallyePrivate {
  slot: number;
  inRace: boolean;
  place: number;
  lap: number;
  laps: number;
  finished: boolean;
  racers: number;
}

/** [slot, x·100, y·100, Winkel·1000, Tempo·10, Flags] */
export type CarFrame = [number, number, number, number, number, number];
export const FLAG = { boost: 1, sink: 2, ghost: 4, finished: 8, wrongWay: 16, offroad: 32, skid: 64, water: 128, void: 256, lava: 512, sand: 1024 } as const;

export type RallyeFx =
  | { t: 'lap'; s: number }
  | { t: 'finish'; s: number; place: number }
  | { t: 'wall'; s: number; x: number; y: number; f: number }
  | { t: 'car'; x: number; y: number; f: number }
  | { t: 'sink'; s: number; x: number; y: number; k: 'water' | 'void' | 'lava' }
  | { t: 'boost'; s: number }
  | { t: 'respawn'; s: number };

export interface RallyeFrame {
  t: number;
  c: CarFrame[];
  fx: RallyeFx[];
}

export const RALLYE_FRAME = 'frame';
