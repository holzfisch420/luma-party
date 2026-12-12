/**
 * Mini-Rallye – Metadaten und Einstellungen (Client + Server).
 */
import { z } from 'zod';
import type { GameMeta } from '../../shared/types/game';
import { rallyeMapSchema } from './map';

export const RALLYE_ID = 'rallye';

export const rallyeMeta: GameMeta = {
  id: RALLYE_ID,
  name: 'Mini-Rallye',
  tagline: 'Draufsicht-Rennen auf selbst gebauten Strecken.',
  description:
    'Bis zu 8 kleine Flitzer in der Draufsicht: Strasse, Randsteine, Sand bremst, Wasser lässt versinken, Booster schiessen dich nach vorn. Gesteuert wird nur mit links und rechts – Gas gibt das Auto selbst. Im Strecken-Editor baust du eigene Kurse aus Rasterfeldern in neun Welten und speicherst sie.',
  minPlayers: 1,
  maxPlayers: 8,
  durationMinutes: [5, 20],
  status: 'available',
  theme: { from: '#38b000', via: '#2b9348', to: '#ffb703', accent: '#ffb703' },
  tags: ['Rennen', 'Editor', 'Party'],
};

export const MAX_CARS = 8;
export const CAR_COLORS = ['#ef233c', '#3a86ff', '#ffbe0b', '#2dc653', '#9d4edd', '#ff7b00', '#00bbf9', '#ff5d8f'];
export const CAR_NAMES = ['Rot', 'Blau', 'Gelb', 'Grün', 'Lila', 'Orange', 'Türkis', 'Pink'];
export const PLACE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1] as const;
export const TIMING = { introMs: 3800, countdownMs: 3000, graceMs: 20_000, resultsMs: 8500, maxRaceMs: 4 * 60_000 } as const;

export const rallyeSettingsSchema = z.object({
  races: z.number().int().min(1).max(8),
  /** Strecken-IDs (b:… eingebaut, sonst gespeichert, „draft“ = Entwurf aus dem Editor); leer = alle eingebauten */
  maps: z.array(z.string().max(80)).max(60),
  order: z.enum(['rotation', 'random']),
  collisions: z.boolean(),
  /** Entwurf aus dem Editor – wird live auf dem Fernseher angezeigt */
  draft: rallyeMapSchema.nullable(),
});
export type RallyeSettings = z.infer<typeof rallyeSettingsSchema>;

export const DEFAULT_RALLYE_SETTINGS: RallyeSettings = { races: 3, maps: [], order: 'rotation', collisions: true, draft: null };

export function parseRallyeSettings(raw: unknown): RallyeSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<RallyeSettings>;
  return rallyeSettingsSchema.parse({ ...DEFAULT_RALLYE_SETTINGS, ...obj });
}
