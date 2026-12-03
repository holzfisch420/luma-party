/**
 * Hügelflitzer – selbst gezeichnete Karts rasen über eine hügelige Strecke.
 * Metadaten, Einstellungen und Physik-Konstanten (Client + Server).
 */
import { z } from 'zod';
import type { GameMeta } from '../../shared/types/game';

export const FLITZER_ID = 'flitzer';

export const flitzerMeta: GameMeta = {
  id: FLITZER_ID,
  name: 'Hügelflitzer',
  tagline: 'Mal dein Kart – und ab über die Hügel!',
  description:
    'Jede Person zeichnet auf dem Handy ihr eigenes Kart von der Seite und setzt zwei Achsen. Dann geht’s gleichzeitig über eine hügelige Strecke voller Baumstämme, Felsen, Schanzen und Schlamm. Gas, Rückwärts und ein einmaliger Nitro – wer ist zuerst im Ziel?',
  minPlayers: 1,
  maxPlayers: 8,
  durationMinutes: [5, 15],
  status: 'available',
  theme: { from: '#38bdf8', via: '#22c55e', to: '#a16207', accent: '#f97316' },
  tags: ['Rennen', 'Zeichnen', 'Physik'],
};

export const LENGTHS = { kurz: 12000, mittel: 20000, lang: 30000 } as const;
export type TrackLength = keyof typeof LENGTHS;

export const flitzerSettingsSchema = z.object({
  races: z.number().int().min(1).max(5),
  length: z.enum(['kurz', 'mittel', 'lang']),
  buildSeconds: z.number().int().min(30).max(180),
});
export type FlitzerSettings = z.infer<typeof flitzerSettingsSchema>;

export const DEFAULT_FLITZER_SETTINGS: FlitzerSettings = { races: 2, length: 'mittel', buildSeconds: 90 };

export function parseFlitzerSettings(raw: unknown): FlitzerSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<FlitzerSettings>;
  return flitzerSettingsSchema.parse({ ...DEFAULT_FLITZER_SETTINGS, ...obj });
}

/** Zeichenfläche auf dem Handy (logische Pixel) */
export const CANVAS = { w: 400, h: 250 } as const;
/** so breit ist die ganze Zeichenfläche in der Spielwelt */
export const KART_WORLD_WIDTH = 150;
export const WHEEL_SIZES = { s: 15, m: 21, l: 28 } as const;
export type WheelSize = keyof typeof WHEEL_SIZES;
export const DRAW_COLORS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#1f2937', '#ffffff', '#92400e'];
export const DRAW_LIMITS = { strokes: 80, points: 1600, minAxleGap: 50 } as const;

export const PHYS = {
  hz: 240,
  frameHz: 30,
  gravity: 1400,
  /** Federung der Räder */
  wheelK: 260,
  wheelD: 16,
  wheelHardK: 4000,
  /** Karosserie am Boden (hart) */
  bodyK: 2600,
  bodyD: 40,
  bodyFriction: 0.9,
  grip: 1.5,
  mudGrip: 0.95,
  maxSpeed: 680,
  reverseSpeed: 260,
  /** Antriebskraft pro Rad (Beschleunigung) */
  drive: 650,
  driveGain: 9,
  rolling: 0.35,
  mudRolling: 1.6,
  airTorque: 7,
  airLevel: 2.6,
  angularDamping: 0.4,
  nitroMs: 2600,
  nitroPush: 950,
  nitroSpeed: 1.55,
  /** auf dem Kopf liegen → nach so langer Zeit zurück auf die Räder */
  crashMs: 1300,
  checkpointEvery: 1500,
} as const;

export const TIMING = { countdownMs: 3500, resultsMs: 8000, finishGraceMs: 25000, introMs: 2500 } as const;
export const PLACE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1] as const;
