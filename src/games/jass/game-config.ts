/**
 * „Jass“ (Schieber) – Metadaten und Einstellungen (Client + Server).
 */
import type { GameMeta } from '../../shared/types/game';
import { jassSettingsSchema, type JassSettings } from './types';

export const JASS_ID = 'jass';

export const jassMeta: GameMeta = {
  id: JASS_ID,
  name: 'Jass',
  tagline: 'Schieber zu viert – Trumpf, Stöck, Wys und Match!',
  description: 'Der Schweizer Nationalsport als Schieber: zwei Teams, Trumpf, Obenabe oder Undenufe – oder schieben. Bedienen, Buur und Nell, Stöck und Weis werden automatisch gezählt. Fehlen Leute, springen Computer-Jasser ein.',
  minPlayers: 2,
  maxPlayers: 4,
  durationMinutes: [20, 60],
  status: 'available',
  theme: { from: '#0b3d2e', via: '#14593f', to: '#7a1f1f', accent: '#f2c230' },
  tags: ['Karten', 'Schweiz', 'Teams'],
};

export type { JassSettings };
export const DEFAULT_JASS_SETTINGS: JassSettings = { target: 1000, turnSeconds: 40, multipliers: false, teams: 'mixed', weis: true };

export function parseJassSettings(raw: unknown): JassSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<JassSettings>;
  return jassSettingsSchema.parse({ ...DEFAULT_JASS_SETTINGS, ...obj });
}
