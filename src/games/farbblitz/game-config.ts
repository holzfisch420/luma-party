/**
 * „Farbblitz“ – Metadaten und Einstellungen (Client + Server).
 */
import type { GameMeta } from '../../shared/types/game';
import { ablegeSettingsSchema, type AblegeSettings } from '../ablegen/types';

export const FARBBLITZ_ID = 'farbblitz';

export const farbblitzMeta: GameMeta = {
  id: FARBBLITZ_ID,
  name: 'Farbblitz',
  tagline: 'Farbe oder Zahl – und dann knallt der Blitz!',
  description: 'Das schnelle Farben-Ablegespiel: Leg passende Farbe oder Zahl ab, ärgere die anderen mit Aussetzen, Kehrt, +2 und +4 – und mit dem Wirbel tauschen alle ihre Hände. Mit zwei Karten „Letzte!“ drücken, sonst wirst du erwischt!',
  minPlayers: 2,
  maxPlayers: 10,
  durationMinutes: [10, 30],
  status: 'available',
  theme: { from: '#2a1e6e', via: '#ff3b5c', to: '#ffc21a', accent: '#ffc21a' },
  tags: ['Karten', 'Party', 'Klassiker'],
};

export type FarbblitzSettings = AblegeSettings;
export const DEFAULT_FARBBLITZ_SETTINGS: FarbblitzSettings = { rounds: 3, turnSeconds: 30, stacking: true, handSize: 7 };

export function parseFarbblitzSettings(raw: unknown): FarbblitzSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<FarbblitzSettings>;
  return ablegeSettingsSchema.parse({ ...DEFAULT_FARBBLITZ_SETTINGS, ...obj });
}
