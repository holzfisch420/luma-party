/**
 * „Prost!“ – Server-Modul.
 */
import type { ServerGameModule } from '../../server/game-engine/types';
import { ProstEngine } from './engine';
import { DEFAULT_PROST_SETTINGS, parseProstSettings, prostMeta, type ProstSettings } from './game-config';

export const prostServerModule: ServerGameModule<ProstSettings> = {
  meta: prostMeta,
  defaultSettings: DEFAULT_PROST_SETTINGS,
  parseSettings: parseProstSettings,
  canStart(players) {
    if (players.filter((p) => p.isConnected).length < 2) return 'Prost! braucht mindestens 2 Personen.';
    return null;
  },
  createEngine(ctx, settings) {
    return new ProstEngine(ctx, settings);
  },
};
