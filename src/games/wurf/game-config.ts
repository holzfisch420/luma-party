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

/**
 * Killcam: Kurz vor einem K.O. läuft die Wiedergabe in Zeitlupe, danach ein Standbild.
 * Server und Fernseher rechnen mit denselben Funktionen, damit die Zugdauer passt.
 */
export const KILLCAM = {
  /** so viele Replay-Sekunden vor dem K.O. beginnt die Zeitlupe */
  lead: 0.22,
  /** echte Sekunden Zeitlupe */
  slow: 1.7,
  /** Tempo in der Zeitlupe */
  rate: 0.2,
  /** echte Sekunden Standbild danach */
  hold: 1.3,
} as const;

/** Startzeitpunkte (Replay-Sekunden) der Killcams; K.O.s kurz nacheinander teilen sich eine */
export function killMoments(events: readonly { t: number; type: string }[]): number[] {
  const out: number[] = [];
  const span = KILLCAM.slow * KILLCAM.rate;
  for (const e of events) {
    if (e.type !== 'death') continue;
    const s = Math.max(0, e.t - KILLCAM.lead);
    const last = out[out.length - 1];
    if (last === undefined || e.t > last + span) out.push(s);
  }
  return out;
}

const KILL_EXTRA = KILLCAM.slow * (1 - KILLCAM.rate) + KILLCAM.hold;

/** echte Dauer einer Wiedergabe inklusive Killcams */
export function replayRealDuration(duration: number, moments: readonly number[]) {
  return duration + moments.length * KILL_EXTRA;
}

/** echte Sekunden seit Start → Replay-Sekunden, plus welche Killcam gerade läuft */
export function replayClock(real: number, moments: readonly number[]): { t: number; kill: number; stage: 'slow' | 'hold' | null; k: number } {
  let off = 0;
  for (let i = 0; i < moments.length; i++) {
    const s = moments[i]!;
    const rs = s + off;
    if (real < rs) return { t: real - off, kill: -1, stage: null, k: 0 };
    if (real < rs + KILLCAM.slow) return { t: s + (real - rs) * KILLCAM.rate, kill: i, stage: 'slow', k: (real - rs) / KILLCAM.slow };
    if (real < rs + KILLCAM.slow + KILLCAM.hold) return { t: s + KILLCAM.slow * KILLCAM.rate, kill: i, stage: 'hold', k: (real - rs - KILLCAM.slow) / KILLCAM.hold };
    off += KILL_EXTRA;
  }
  return { t: real - off, kill: -1, stage: null, k: 0 };
}

/** Geschwindigkeit der Fähigkeiten-Abwürfe */
export const MOVE_PHYS = {
  grappleRange: [260, 760] as const,
  grappleSpeed: 1500,
  pullSpeed: 950,
  tunnelLen: [120, 460] as const,
  tunnelSpeed: 460,
  blinkLen: [90, 360] as const,
  batLen: [150, 560] as const,
  batSpeed: 760,
  parachuteRange: 1100,
  jetpackTime: 1.4,
  jetpackAcc: [1250, 1750] as const,
  slideSpeed: [320, 820] as const,
  slideTime: 2.4,
} as const;
