/**
 * Larpmaxxer – wahre kuriose Fakten mit Lücke: alle larpen eine falsche Antwort,
 * dann muss man die Wahrheit zwischen den Larps finden. Moderiert von Meister Larp.
 * Metadaten und Einstellungen (Client + Server).
 */
import { z } from 'zod';
import type { GameMeta } from '../../shared/types/game';
import type { FactCategory } from './facts';

export const LARP_ID = 'larpmaxxer';

export const larpMeta: GameMeta = {
  id: LARP_ID,
  name: 'Larpmaxxer',
  tagline: 'Larp so hart, dass alle es glauben.',
  description:
    'Meister Larp zeigt einen wahren, absurden Fakt mit einer Lücke. Alle larpen eine Antwort, die echt klingt – dann gilt es, die Wahrheit zwischen den Larps zu finden. Wahrheit gefunden: +Aura. Andere reingelegt: +Aura. Auf den Meister reingefallen: −Aura.',
  minPlayers: 2,
  maxPlayers: 10,
  durationMinutes: [15, 30],
  status: 'available',
  theme: { from: '#1a0b2e', via: '#7b2cbf', to: '#ff4fd8', accent: '#ffd60a' },
  tags: ['Bluffen', 'Schreiben', 'Wissen'],
};

export const ANSWER_MAX = 50;
export const CATEGORIES: FactCategory[] = ['tiere', 'geschichte', 'mittelalter', 'popkultur', 'welt', 'kurios'];
const OLD_CATEGORIES: FactCategory[] = ['tiere', 'geschichte', 'mittelalter', 'popkultur', 'welt'];

export const larpSettingsSchema = z.object({
  /** Fragen pro Runde (Runde 1 und 2; das Finale hat immer eine) */
  perRound: z.number().int().min(1).max(5),
  writeSeconds: z.number().int().min(30).max(120),
  categories: z.array(z.enum(CATEGORIES as [FactCategory, ...FactCategory[]])).max(CATEGORIES.length),
  /** Meister Larp spricht mit der Systemstimme */
  voice: z.boolean(),
  /** Stand der Themenliste – ältere gespeicherte Einstellungen bekommen neue Themen dazu */
  catsVersion: z.number().int().optional(),
});
export type LarpSettings = z.infer<typeof larpSettingsSchema>;

export const DEFAULT_LARP_SETTINGS: LarpSettings = { perRound: 3, writeSeconds: 60, categories: [...CATEGORIES], voice: true, catsVersion: 2 };

export function parseLarpSettings(raw: unknown): LarpSettings {
  const obj = { ...((raw && typeof raw === 'object' ? raw : {}) as Partial<LarpSettings>) };
  // „Absurd & Kurios“ kam später dazu: ältere Einstellungen mit allen alten Themen bekommen es automatisch
  if ((obj.catsVersion ?? 1) < 2) {
    if (Array.isArray(obj.categories) && OLD_CATEGORIES.every((c) => obj.categories!.includes(c)) && !obj.categories.includes('kurios')) obj.categories = [...obj.categories, 'kurios'];
    obj.catsVersion = 2;
  }
  return larpSettingsSchema.parse({ ...DEFAULT_LARP_SETTINGS, ...obj });
}

/** Runden: Aufwärmen ×1, Doppelte Aura ×2, Finale ×3 (eine Frage) */
export const ROUNDS = [
  { name: 'Runde 1', title: 'Das Aufwärmen', mult: 1 },
  { name: 'Runde 2', title: 'Doppelte Aura', mult: 2 },
  { name: 'Finale', title: 'Der Endboss-Larp', mult: 3 },
] as const;

export const TIMING = {
  /** Cutscenes */
  welcomeSeconds: 14,
  roundSeconds: 8,
  finaleSeconds: 13,
  voteSeconds: 35,
  boardSeconds: 8,
  /** Auflösung: Einleitung, je enttarntem Larp, Wahrheit */
  revealIntro: 2.2,
  revealStep: 3.4,
  revealTruth: 6,
} as const;

export const AURA = {
  truth: 1000,
  fooled: 500,
  /** auf einen Larp von Meister Larp hereingefallen */
  house: -500,
  /** W (Like) für einen guten Larp – nicht mit der Runde multipliziert */
  w: 100,
} as const;

/** Dauer der Auflösung in Sekunden bei n enttarnten Larps */
export function revealSeconds(steps: number): number {
  return TIMING.revealIntro + steps * TIMING.revealStep + TIMING.revealTruth;
}
