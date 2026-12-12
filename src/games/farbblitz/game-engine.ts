/**
 * „Farbblitz“ – Server: gemeinsame Ablege-Engine mit eigenem Regelwerk.
 */
import type { ServerGameModule } from '../../server/game-engine/types';
import { AblegeEngine } from '../ablegen/engine';
import { DEFAULT_FARBBLITZ_SETTINGS, farbblitzMeta, parseFarbblitzSettings, type FarbblitzSettings } from './game-config';
import { farbblitzRules } from './rules';

export const farbblitzServerModule: ServerGameModule<FarbblitzSettings> = {
  meta: farbblitzMeta,
  defaultSettings: DEFAULT_FARBBLITZ_SETTINGS,
  parseSettings: parseFarbblitzSettings,
  canStart(players) {
    if (players.filter((p) => p.isConnected).length < 2) return 'Farbblitz braucht mindestens 2 Personen.';
    return null;
  },
  createEngine(ctx, settings) {
    return new AblegeEngine(ctx, settings, farbblitzRules, 'Farbblitz');
  },
};
