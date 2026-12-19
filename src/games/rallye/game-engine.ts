/**
 * Mini-Rallye – Server-Modul.
 */
import type { ServerGameModule } from '../../server/game-engine/types';
import { RallyeEngine } from './engine';
import { DEFAULT_RALLYE_SETTINGS, parseRallyeSettings, rallyeMeta, type RallyeSettings } from './game-config';

export const rallyeServerModule: ServerGameModule<RallyeSettings> = {
  meta: rallyeMeta,
  defaultSettings: DEFAULT_RALLYE_SETTINGS,
  parseSettings: parseRallyeSettings,
  canStart(players) {
    if (players.filter((p) => p.isConnected).length < 1) return 'Mindestens eine Person muss mitfahren.';
    return null;
  },
  createEngine(ctx, settings) {
    return new RallyeEngine(ctx, settings, (id) => ctx.services.rallyeMaps?.get(id), ctx.services.rallyeRecords);
  },
};
