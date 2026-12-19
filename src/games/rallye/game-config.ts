/**
 * Mini-Rallye – Metadaten und Einstellungen (Client + Server).
 */
import { z } from 'zod';
import type { GameMeta } from '../../shared/types/game';
import { rallyeMapSchema } from './map';
import type { ItemKind } from './types';

export const RALLYE_ID = 'rallye';

export const rallyeMeta: GameMeta = {
  id: RALLYE_ID,
  name: 'Mini-Rallye',
  tagline: 'Draufsicht-Rennen auf selbst gebauten Strecken.',
  description:
    'Bis zu 8 kleine Flitzer in der Draufsicht: Sprungschanzen über Wasser und Abgründe, Extra-Kisten mit Nitro, Ölflecken, Zielraketen, Schild und Schockwelle, Computerfahrer zum Auffüllen und Rundenrekorde pro Strecke. Gesteuert wird nur mit links und rechts – Gas gibt das Auto selbst. Im Strecken-Editor baust du eigene Kurse in neun Welten und speicherst sie.',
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
export const CPU_NAMES = ['Turbo-Toni', 'Blitz-Bea', 'Rost-Rudi', 'Kurven-Kim', 'Vollgas-Vreni', 'Nitro-Nils', 'Drift-Doris', 'Kolben-Kari'];
export const CPU_POWER = { easy: 0.84, normal: 0.93, hard: 1 } as const;

export const ITEM_INFO: Record<ItemKind, { emoji: string; name: string; hint: string; color: string }> = {
  nitro: { emoji: '🔥', name: 'Nitro', hint: 'Zwei Sekunden Vollgas', color: '#ff7b00' },
  oil: { emoji: '🛢️', name: 'Ölfleck', hint: 'Fällt hinter dir auf die Strecke', color: '#3d3d4e' },
  rocket: { emoji: '🚀', name: 'Zielrakete', hint: 'Jagt das Auto vor dir', color: '#ef233c' },
  shield: { emoji: '🛡️', name: 'Schild', hint: 'Hält einen Treffer ab', color: '#00bbf9' },
  shock: { emoji: '⚡', name: 'Schockwelle', hint: 'Wirbelt alle in der Nähe herum', color: '#ffd23f' },
};
export const ITEM_ROLL_MS = 1100;

export const TIMING = { introMs: 3800, countdownMs: 3000, graceMs: 20_000, resultsMs: 8500, maxRaceMs: 4 * 60_000 } as const;

export const rallyeSettingsSchema = z.object({
  races: z.number().int().min(1).max(8),
  /** Strecken-IDs (b:… eingebaut, sonst gespeichert, „draft“ = Entwurf aus dem Editor); leer = alle eingebauten */
  maps: z.array(z.string().max(80)).max(60),
  order: z.enum(['rotation', 'random']),
  collisions: z.boolean(),
  /** Rennen nach Runden oder K.O. (Letzte/r fliegt bei jeder Runde der Spitze raus) */
  mode: z.enum(['race', 'ko']),
  /** Extra-Kisten aktiv */
  items: z.boolean(),
  /** Computerfahrer zum Auffüllen */
  cpus: z.number().int().min(0).max(7),
  cpuLevel: z.enum(['easy', 'normal', 'hard']),
  /** Entwurf aus dem Editor – wird live auf dem Fernseher angezeigt */
  draft: rallyeMapSchema.nullable(),
});
export type RallyeSettings = z.infer<typeof rallyeSettingsSchema>;

export const DEFAULT_RALLYE_SETTINGS: RallyeSettings = { races: 3, maps: [], order: 'rotation', collisions: true, mode: 'race', items: true, cpus: 0, cpuLevel: 'normal', draft: null };

export function parseRallyeSettings(raw: unknown): RallyeSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<RallyeSettings>;
  return rallyeSettingsSchema.parse({ ...DEFAULT_RALLYE_SETTINGS, ...obj });
}
