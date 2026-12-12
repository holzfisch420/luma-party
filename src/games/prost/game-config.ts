/**
 * „Prost!“ – Trinkspiel-Party. Metadaten und Einstellungen (Client + Server).
 */
import type { GameMeta } from '../../shared/types/game';
import { PROST_KINDS, prostSettingsSchema, type ProstSettings } from './types';

export const PROST_ID = 'prost';

export const prostMeta: GameMeta = {
  id: PROST_ID,
  name: 'Prost!',
  tagline: 'Die Trinkspiel-Party: abstimmen, reagieren, raten – und anstossen.',
  description: 'Sechs Trinkspiele in einer Party: Wer würde eher, Ich hab noch nie, Schnellster Finger, Höher oder Tiefer, Wahrheit oder Schluck und die Kategorie-Bombe. Der Fernseher zählt die Schlucke. Wasser zählt auch!',
  minPlayers: 2,
  maxPlayers: 16,
  durationMinutes: [10, 40],
  status: 'available',
  theme: { from: '#3a0ca3', via: '#7209b7', to: '#f9a620', accent: '#ffd166' },
  tags: ['Trinkspiel', 'Party', '18+'],
};

export type { ProstSettings };
export const DEFAULT_PROST_SETTINGS: ProstSettings = { rounds: 20, intensity: 1, kinds: [...PROST_KINDS] };

export function parseProstSettings(raw: unknown): ProstSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProstSettings>;
  return prostSettingsSchema.parse({ ...DEFAULT_PROST_SETTINGS, ...obj });
}
