import type { PlayerId } from '../../shared/types/room';
import type { RallyeMap } from './map';

export type ItemKind = 'nitro' | 'oil' | 'rocket' | 'shield' | 'shock';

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
  /** Computerfahrer: eigener Name */
  cpu: boolean;
  name: string | null;
  item: ItemKind | null;
  /** K.O.-Modus: ausgeschieden */
  out: boolean;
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
  items: boolean;
  mode: 'race' | 'ko';
  /** Rundenrekord dieser Strecke */
  record: { ms: number; name: string } | null;
}

export interface RallyePrivate {
  slot: number;
  inRace: boolean;
  place: number;
  lap: number;
  laps: number;
  finished: boolean;
  racers: number;
  item: ItemKind | null;
  /** Extra noch am Auswürfeln (Serverzeit, bis wann) */
  itemRollUntil: number | null;
  items: boolean;
  /** getroffen / geschützt – für Vibration */
  spin: boolean;
  shield: boolean;
  /** K.O.: ausgeschieden / gerade Letzte/r */
  out: boolean;
  danger: boolean;
}

/** [slot, x·100, y·100, Winkel·1000, Tempo·10, Flags, Sprunghöhe·100] */
export type CarFrame = [number, number, number, number, number, number, number];
export const FLAG = { boost: 1, sink: 2, ghost: 4, finished: 8, wrongWay: 16, offroad: 32, skid: 64, water: 128, void: 256, lava: 512, sand: 1024, spin: 2048, shield: 4096, air: 8192 } as const;

export type RallyeFx =
  | { t: 'lap'; s: number }
  | { t: 'finish'; s: number; place: number }
  | { t: 'wall'; s: number; x: number; y: number; f: number }
  | { t: 'car'; x: number; y: number; f: number }
  | { t: 'sink'; s: number; x: number; y: number; k: 'water' | 'void' | 'lava' }
  | { t: 'boost'; s: number }
  | { t: 'respawn'; s: number }
  | { t: 'jump'; s: number }
  | { t: 'land'; s: number; x: number; y: number }
  | { t: 'pickup'; s: number; x: number; y: number }
  | { t: 'use'; s: number; it: ItemKind }
  | { t: 'boom'; x: number; y: number }
  | { t: 'hit'; s: number; by: number | null }
  | { t: 'block'; s: number }
  | { t: 'shock'; s: number; x: number; y: number }
  | { t: 'record'; s: number; ms: number }
  | { t: 'ko'; s: number; x: number; y: number };

/** Welt-Zustand der Extras: leere Kisten (Feldindex), Ölflecken [x·100, y·100]…, Raketen [x·100, y·100, Winkel·1000]… */
export interface RallyeWorld {
  b: number[];
  o: number[];
  k: number[];
}

export interface RallyeFrame {
  t: number;
  c: CarFrame[];
  fx: RallyeFx[];
  w?: RallyeWorld;
}

export const RALLYE_FRAME = 'frame';
