/**
 * „Was ist das?“ – ein Bild wird langsam enthüllt, wer es zuerst erkennt, holt die meisten Punkte.
 * Metadaten und Einstellungen (Client + Server).
 */
import { z } from 'zod';
import type { GameMeta } from '../../shared/types/game';

export const WAS_ID = 'wasistdas';

export const wasMeta: GameMeta = {
  id: WAS_ID,
  name: 'Was ist das?',
  tagline: 'Erkennst du es, bevor es scharf ist?',
  description:
    'Auf dem Fernseher taucht ein Bild auf – erst verschwommen, ganz nah, verpixelt oder im Dunkeln. Es wird langsam klarer. Wer es zuerst errät, holt die meisten Punkte; falsche Tipps fliegen lustig über den Bildschirm.',
  minPlayers: 1,
  maxPlayers: 12,
  durationMinutes: [5, 20],
  status: 'available',
  theme: { from: '#1d1b4b', via: '#6d28d9', to: '#f472b6', accent: '#facc15' },
  tags: ['Raten', 'Schnell', 'Lustig'],
};

/** Arten der Enthüllung */
export const REVEAL_MODES = ['blur', 'zoom', 'pixel', 'tiles', 'spotlight', 'silhouette'] as const;
export type RevealMode = (typeof REVEAL_MODES)[number];
export const REVEAL_LABELS: Record<RevealMode | 'mix', { label: string; hint: string }> = {
  mix: { label: 'Mix', hint: 'Jede Runde eine andere Art' },
  blur: { label: 'Verschwommen', hint: 'Wird langsam scharf' },
  zoom: { label: 'Ganz nah', hint: 'Startet extrem gezoomt' },
  pixel: { label: 'Pixel', hint: 'Grobe Klötze werden feiner' },
  tiles: { label: 'Kacheln', hint: 'Deckt sich Stück für Stück auf' },
  spotlight: { label: 'Taschenlampe', hint: 'Ein Lichtkegel tastet sich herum' },
  silhouette: { label: 'Silhouette', hint: 'Erst nur der Umriss' },
};

/** Bildersammlungen */
export const CATEGORIES = ['tiere', 'essen', 'dinge', 'natur', 'fahrzeuge', 'freizeit', 'filme', 'fotos'] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, { label: string; icon: string }> = {
  tiere: { label: 'Tiere', icon: '🐾' },
  essen: { label: 'Essen & Trinken', icon: '🍽️' },
  dinge: { label: 'Dinge', icon: '📦' },
  natur: { label: 'Natur & Wetter', icon: '🍃' },
  fahrzeuge: { label: 'Fahrzeuge', icon: '🛣️' },
  freizeit: { label: 'Sport & Freizeit', icon: '🎉' },
  filme: { label: 'Filme & Serien', icon: '🎬' },
  fotos: { label: 'Eure Fotos', icon: '📸' },
};

export const ANSWER_MODES = ['tippen', 'auswahl'] as const;
export type AnswerMode = (typeof ANSWER_MODES)[number];

export const wasSettingsSchema = z.object({
  rounds: z.number().int().min(3).max(30),
  seconds: z.number().int().min(10).max(60),
  reveal: z.enum(['mix', ...REVEAL_MODES]),
  answer: z.enum(ANSWER_MODES),
  categories: z.array(z.enum(CATEGORIES)).max(CATEGORIES.length),
});
export type WasSettings = z.infer<typeof wasSettingsSchema>;

export const DEFAULT_WAS_SETTINGS: WasSettings = {
  rounds: 10,
  seconds: 25,
  reveal: 'mix',
  answer: 'tippen',
  categories: ['tiere', 'essen', 'dinge', 'natur', 'fahrzeuge', 'freizeit', 'fotos'],
};

export function parseWasSettings(raw: unknown): WasSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<WasSettings>;
  return wasSettingsSchema.parse({ ...DEFAULT_WAS_SETTINGS, ...obj });
}

export const TIMING = { revealSeconds: 6, introSeconds: 3, guessCooldownMs: 1200 } as const;
export const POINTS = { max: 100, min: 10, firstBonus: 25 } as const;
export const GUESS_MAX = 40;
