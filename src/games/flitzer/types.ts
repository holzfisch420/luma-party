import type { PlayerId } from '../../shared/types/room';
import type { WheelSize } from './game-config';

/** ein Strich: Farbe, Breite und Punkte als flache Liste [x0, y0, x1, y1, …] in Zeichenflächen-Pixeln */
export interface Stroke {
  c: string;
  w: number;
  p: number[];
}

export interface KartDrawing {
  strokes: Stroke[];
  /** zwei Achsen in Zeichenflächen-Pixeln */
  axles: [number, number][];
  wheel: WheelSize;
}

export type FlitzerPhase = 'build' | 'countdown' | 'race' | 'results';

export interface RaceResult {
  playerId: PlayerId;
  place: number;
  timeMs: number | null;
  /** zurückgelegter Anteil der Strecke 0…1 (für alle ohne Zielankunft) */
  progress: number;
  gained: number;
}

export interface FlitzerPublicState {
  phase: FlitzerPhase;
  race: number;
  races: number;
  phaseEndsAt: number | null;
  raceStartAt: number | null;
  track: { seed: number; length: number };
  /** wer sein Kart fertig hat */
  ready: PlayerId[];
  /** wer mitfährt (Reihenfolge = Startplatz/Farbe) */
  racers: PlayerId[];
  finished: PlayerId[];
  /** wer den Nitro schon verbraucht hat */
  nitroUsed: PlayerId[];
  results: RaceResult[] | null;
  points: Record<PlayerId, number>;
}

export interface FlitzerPrivateState {
  ready: boolean;
  /** eigene Zeichnung (zum Weiterbearbeiten nach dem Neuladen) */
  drawing: KartDrawing | null;
  place: number | null;
  progress: number;
  nitro: 'bereit' | 'aktiv' | 'weg';
}

/** Frame an den Fernseher: je Kart [Slot, x, y, Winkel, Rad1-Drehung, Rad2-Drehung, Flags] */
export type KartFrame = [number, number, number, number, number, number, number];
export const KART_FLAG = { nitro: 1, crashed: 2, finished: 4, ground: 8, gas: 16, back: 32 } as const;

export type FlitzerFx =
  | { t: 'nitro'; s: number }
  | { t: 'land'; s: number; v: number }
  | { t: 'crash'; s: number }
  | { t: 'cp'; s: number }
  | { t: 'finish'; s: number; place: number }
  | { t: 'respawn'; s: number };

export interface FlitzerFrame {
  t: number;
  k: KartFrame[];
  fx: FlitzerFx[];
}

export const FLITZER_EVENTS = {
  frame: 'frame',
  /** Zeichnung einer Person (Vorschau oder fertig) – nur an den Fernseher */
  kart: 'kart',
} as const;

export interface KartEvent {
  playerId: PlayerId;
  drawing: KartDrawing;
  ready: boolean;
}
