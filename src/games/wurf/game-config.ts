/**
 * Wurfgewitter – rundenbasiertes Wurf-Duell für viele: Charakter wählen, mit dem Joystick zielen,
 * loslassen, treffen. Explosive Waffen sprengen Löcher ins Gelände.
 * Metadaten, Einstellungen und Konstanten (Client + Server).
 */
import { z } from 'zod';
import type { GameMeta } from '../../shared/types/game';

export const WURF_ID = 'wurfgewitter';

export const wurfMeta: GameMeta = {
  id: WURF_ID,
  name: 'Wurfgewitter',
  tagline: 'Zielen. Loslassen. Krawumm!',
  description:
    'Rundenbasiertes Wurf-Duell für 2–8 Leute: 14 Charaktere mit eigenen Waffen – Pfeile, Bomben, Bumerangs, Luftschläge. Auf dem Handy mit dem Joystick zielen und loslassen. Explosionen sprengen das Gelände weg – wer als Letztes steht, gewinnt die Runde.',
  minPlayers: 2,
  maxPlayers: 8,
  durationMinutes: [10, 25],
  status: 'available',
  theme: { from: '#8ecae6', via: '#219ebc', to: '#023047', accent: '#ffb703' },
  tags: ['Action', 'Zielen', 'Runden'],
};

/** Welt in Pixeln; das Gelände ist ein Raster aus CELL×CELL-Zellen */
export const WORLD = { w: 1600, h: 900, cell: 4 } as const;
export const GRID = { w: WORLD.w / WORLD.cell, h: WORLD.h / WORLD.cell } as const;

/** Physik */
export const PHYS = {
  gravity: 900,
  dt: 1 / 120,
  /** Abwurfgeschwindigkeit bei Stärke 0 bzw. 1 */
  minSpeed: 320,
  maxSpeed: 1180,
  /** Wasser unten am Rand */
  water: 866,
  /** Körper: Mittelpunkt 18 px über den Füßen, Kopf 44 px */
  bodyY: 18,
  bodyR: 16,
  headY: 44,
  headR: 11,
  /** Wurfhand */
  handY: 40,
  /** ab dieser Fallgeschwindigkeit gibt es Fallschaden */
  fallSafe: 650,
  maxSimSeconds: 14,
} as const;

export const AIM_HELP = ['kurz', 'lang', 'aus'] as const;
export type AimHelp = (typeof AIM_HELP)[number];

export const wurfSettingsSchema = z.object({
  rounds: z.number().int().min(1).max(5),
  aimSeconds: z.number().int().min(8).max(30),
  hp: z.number().int().min(50).max(200),
  aimHelp: z.enum(AIM_HELP),
  /** nach einer Weile steigt das Wasser */
  suddenDeath: z.boolean(),
});
export type WurfSettings = z.infer<typeof wurfSettingsSchema>;

export const DEFAULT_WURF_SETTINGS: WurfSettings = { rounds: 3, aimSeconds: 15, hp: 100, aimHelp: 'kurz', suddenDeath: true };

export function parseWurfSettings(raw: unknown): WurfSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<WurfSettings>;
  return wurfSettingsSchema.parse({ ...DEFAULT_WURF_SETTINGS, ...obj });
}

export const TIMING = {
  selectSeconds: 50,
  introSeconds: 3.5,
  roundEndSeconds: 6,
  /** nach so vielen Zügen pro lebender Person beginnt das Wasser zu steigen */
  suddenDeathTurns: 5,
  waterRise: 34,
} as const;

export const SCORE = { win: 3, kill: 1 } as const;

/** Vorschau: so viele Sekunden der Flugbahn zeigt der Fernseher als Punkte */
export const AIM_PREVIEW: Record<AimHelp, number> = { kurz: 0.32, lang: 0.75, aus: 0 };

/** Abwurfgeschwindigkeit (px/s) für Winkel (Bogenmaß, 0 = rechts, positiv = nach oben) und Stärke 0..1 */
export function launchVelocity(angle: number, power: number, speedMul = 1) {
  const s = (PHYS.minSpeed + (PHYS.maxSpeed - PHYS.minSpeed) * Math.max(0, Math.min(1, power))) * speedMul;
  return { vx: Math.cos(angle) * s, vy: -Math.sin(angle) * s };
}
