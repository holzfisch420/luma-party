/**
 * „Tschau Sepp“ – Server: gemeinsame Ablege-Engine mit eigenem Regelwerk.
 */
import type { ServerGameModule } from '../../server/game-engine/types';
import { AblegeEngine } from '../ablegen/engine';
import { DEFAULT_TSCHAU_SETTINGS, tschauMeta, parseTschauSettings, type TschauSettings } from './game-config';
import { tschauRules } from './rules';

export const tschauServerModule: ServerGameModule<TschauSettings> = {
  meta: tschauMeta,
  defaultSettings: DEFAULT_TSCHAU_SETTINGS,
  parseSettings: parseTschauSettings,
  canStart(players) {
    if (players.filter((p) => p.isConnected).length < 2) return 'Tschau Sepp braucht mindestens 2 Personen.';
    return null;
  },
  createEngine(ctx, settings) {
    return new AblegeEngine(ctx, settings, tschauRules, 'Tschau Sepp');
  },
};
