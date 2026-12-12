/**
 * „Jass“ – Server-Modul.
 */
import type { ServerGameModule } from '../../server/game-engine/types';
import { JassEngine } from './engine';
import { DEFAULT_JASS_SETTINGS, jassMeta, parseJassSettings, type JassSettings } from './game-config';

export const jassServerModule: ServerGameModule<JassSettings> = {
  meta: jassMeta,
  defaultSettings: DEFAULT_JASS_SETTINGS,
  parseSettings: parseJassSettings,
  canStart(players) {
    const n = players.filter((p) => p.isConnected).length;
    if (n < 2) return 'Jass braucht mindestens 2 Personen (der Rest wird mit Computern aufgefüllt).';
    if (n > 4) return 'Am Jasstisch haben nur 4 Personen Platz.';
    return null;
  },
  createEngine(ctx, settings) {
    return new JassEngine(ctx, settings);
  },
};
