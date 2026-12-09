/**
 * Hügelflitzer – selbst gezeichnete Karts rasen über eine hügelige Strecke.
 * Metadaten, Einstellungen und Physik-Konstanten (Client + Server).
 */
import { z } from 'zod';
import type { GameMeta } from '../../shared/types/game';
import { WORLD_IDS } from './logic/worlds';

export const FLITZER_ID = 'flitzer';

export const flitzerMeta: GameMeta = {
  id: FLITZER_ID,
  name: 'Hügelflitzer',
  tagline: 'Mal dein Kart – und ab über die Hügel!',
  description:
    'Jede Person zeichnet auf dem Handy ihr eigenes Kart von der Seite, setzt zwei Achsen und kauft mit ihrem Budget Teile wie Helikopterrotor, Federreifen oder Raketen. Dann geht’s gleichzeitig durch acht Welten – vom Strand über den Vulkan bis zum Mond. Gas, Rückwärts und Nitro – wer steht zuerst auf dem Podest?',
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
  races: z.number().int().min(1).max(6),
  world: z.enum(['mix', ...WORLD_IDS]),
  length: z.enum(['kurz', 'mittel', 'lang']),
  buildSeconds: z.number().int().min(30).max(180),
});
export type FlitzerSettings = z.infer<typeof flitzerSettingsSchema>;

export const DEFAULT_FLITZER_SETTINGS: FlitzerSettings = { races: 3, length: 'mittel', buildSeconds: 90, world: 'mix' };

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

export const TIMING = { countdownMs: 3500, resultsMs: 9000, finishGraceMs: 25000, introMs: 2500, shopSeconds: 45 } as const;

// ------------------------------------------------------------------ Teile

export type TireKind = 'normal' | 'spring' | 'heavy';
export type PartKind = 'rotor' | 'rocket' | 'spoiler' | 'float' | 'ballast' | 'spikes' | 'tire-spring' | 'tire-heavy' | 'turbo' | 'pogo' | 'chute' | 'rollbar' | 'shield';
/** body = auf das Kart setzen, axle = auf eine Achse, none = wirkt einfach */
export type PartPlace = 'body' | 'axle' | 'none';

export interface PartInfo {
  kind: PartKind;
  name: string;
  emoji: string;
  price: number;
  place: PartPlace;
  text: string;
}

export const PARTS: PartInfo[] = [
  { kind: 'rotor', name: 'Helikopterrotor', emoji: '🚁', price: 60, place: 'body', text: 'In der Luft Gas halten: schweben und gleiten.' },
  { kind: 'rocket', name: 'Rakete', emoji: '🚀', price: 45, place: 'body', text: 'Ein zweiter Nitro pro Rennen.' },
  { kind: 'tire-spring', name: 'Federreifen', emoji: '🌀', price: 20, place: 'axle', text: 'Weich und hüpfig – fängt harte Landungen ab.' },
  { kind: 'tire-heavy', name: 'Schwere Reifen', emoji: '⚙️', price: 20, place: 'axle', text: 'Kleben an der Strecke, kaum Sprünge, mehr Grip.' },
  { kind: 'spoiler', name: 'Spoiler', emoji: '🪽', price: 25, place: 'body', text: 'Mehr Anpressdruck, richtet sich in der Luft schneller auf.' },
  { kind: 'float', name: 'Schwimmer', emoji: '🛟', price: 30, place: 'body', text: 'Schwimmt auf Wasser und Schoko und paddelt schneller.' },
  { kind: 'spikes', name: 'Spikes', emoji: '📌', price: 25, place: 'none', text: 'Grip auf Eis, Schnee, Sand und Schlamm.' },
  { kind: 'ballast', name: 'Ballast', emoji: '🧱', price: 15, place: 'body', text: 'Verschiebt den Schwerpunkt dorthin, wo du ihn hinsetzt.' },
  { kind: 'turbo', name: 'Turbolader', emoji: '⚡', price: 40, place: 'body', text: 'Mehr Kraft und höheres Tempo am Boden.' },
  { kind: 'pogo', name: 'Sprungfeder', emoji: '🦘', price: 35, place: 'body', text: 'Neuer HÜPF-Knopf! Vorne gesetzt hebt sie die Nase, hinten das Heck.' },
  { kind: 'chute', name: 'Fallschirm', emoji: '🪂', price: 25, place: 'body', text: 'Geht bei tiefen Stürzen auf: sanft und gerade landen.' },
  { kind: 'rollbar', name: 'Überrollbügel', emoji: '🔄', price: 20, place: 'body', text: 'Dreht dich nach einem Überschlag von selbst zurück.' },
  { kind: 'shield', name: 'Hitzeschild', emoji: '🛡️', price: 30, place: 'body', text: 'Fährt durch Lava, ohne zu verbrennen – ideal für den Vulkan.' },
];
export const PART_INFO = Object.fromEntries(PARTS.map((p) => [p.kind, p])) as Record<PartKind, PartInfo>;

/** Budget pro Rennen: Grundbetrag plus Aufholhilfe je Rang hinter der Spitze */
export const BUDGET = { base: 100, perRankBehind: 15 } as const;
export const PLACE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1] as const;
