/**
 * „Tschau Sepp“ – Metadaten und Einstellungen (Client + Server).
 */
import type { GameMeta } from '../../shared/types/game';
import { ablegeSettingsSchema, type AblegeSettings } from '../ablegen/types';

export const TSCHAU_ID = 'tschau';

export const tschauMeta: GameMeta = {
  id: TSCHAU_ID,
  name: 'Tschau Sepp',
  tagline: 'Jasskarten ablegen – und ja nicht vergessen: Tschau … Sepp!',
  description: 'Der Schweizer Klassiker mit Jasskarten: Gleiche Farbe oder gleicher Wert. Die 7 lässt zwei ziehen, die 8 setzt aus, der Banner dreht die Richtung, der Under wünscht eine Farbe und mit dem Ass bist du nochmal dran. Mit der zweitletzten Karte „Tschau!“, vor der letzten „Sepp!“ – sonst gibt’s Strafkarten.',
  minPlayers: 2,
  maxPlayers: 10,
  durationMinutes: [10, 30],
  status: 'available',
  theme: { from: '#0f5132', via: '#198754', to: '#c9a227', accent: '#f4c542' },
  tags: ['Karten', 'Schweiz', 'Klassiker'],
};

export type TschauSettings = AblegeSettings;
export const DEFAULT_TSCHAU_SETTINGS: TschauSettings = { rounds: 3, turnSeconds: 30, stacking: true, handSize: 7 };

export function parseTschauSettings(raw: unknown): TschauSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<TschauSettings>;
  return ablegeSettingsSchema.parse({ ...DEFAULT_TSCHAU_SETTINGS, ...obj });
}
