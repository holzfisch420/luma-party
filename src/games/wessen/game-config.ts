/**
 * „Wessen Foto?“ – ein Foto aus der Galerie einer mitspielenden Person erscheint,
 * alle tippen, wem es gehört. Metadaten und Einstellungen (Client + Server).
 */
import { z } from 'zod';
import type { GameMeta } from '../../shared/types/game';

export const WESSEN_ID = 'wessen';

export const wessenMeta: GameMeta = {
  id: WESSEN_ID,
  name: 'Wessen Foto?',
  tagline: 'Wer hat das bloss auf dem Handy?',
  description:
    'Alle teilen ein paar Fotos aus ihrer Galerie. In der Dunkelkammer wird eins nach dem anderen entwickelt – und ihr ratet, von wem es stammt. Wer richtig liegt, punktet; wer mit dem eigenen Foto alle täuscht, auch.',
  minPlayers: 3,
  maxPlayers: 12,
  durationMinutes: [5, 15],
  status: 'available',
  theme: { from: '#1a0606', via: '#7f1d1d', to: '#f87171', accent: '#fde68a' },
  tags: ['Fotos', 'Raten', 'Lustig'],
  minPhotoOwners: 2,
};

export const wessenSettingsSchema = z.object({
  rounds: z.number().int().min(3).max(30),
  seconds: z.number().int().min(8).max(30),
});
export type WessenSettings = z.infer<typeof wessenSettingsSchema>;

export const DEFAULT_WESSEN_SETTINGS: WessenSettings = { rounds: 10, seconds: 15 };

export function parseWessenSettings(raw: unknown): WessenSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<WessenSettings>;
  return wessenSettingsSchema.parse({ ...DEFAULT_WESSEN_SETTINGS, ...obj });
}

export const TIMING = { introSeconds: 2.5, revealSeconds: 6, developSeconds: 2.2 } as const;
/** richtig: 100 + bis zu 50 für Tempo; wer das Foto geteilt hat: 25 pro getäuschter Person */
export const POINTS = { correct: 100, speed: 50, fooled: 25 } as const;
