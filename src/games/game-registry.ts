/**
 * Client-Registry spielbarer Spiele.
 * Neues Spiel hinzufügen = Modul importieren und hier eintragen.
 */
import type { GameMeta } from '../shared/types/game';
import { GAME_CATALOG } from './game-catalog';
import type { ClientGameModule } from './game-types';
import { montagsmalerModule } from './montagsmaler';
import { panzerModule } from './panzer';
import { theaterModule } from './theater';
import { imposterModule } from './imposter';
import { huhnModule } from './huhn';
import { echtModule } from './echt';
import { larpModule } from './larp';
import { wurfModule } from './wurf';
import { wasModule } from './wasistdas';
import { wessenModule } from './wessen';
import { flitzerModule } from './flitzer';
import { rallyeModule } from './rallye';
import { ploppModule } from './plopp';
import { wortModule } from './wort';
import { klingenModule } from './klingen';
import { vollmondModule } from './vollmond';
import { schachModule } from './schach';
import { muehleModule } from './muehle';
import { kinoModule } from './kino';
import { farbblitzModule } from './farbblitz';
import { tschauModule } from './tschau';
import { jassModule } from './jass';
import { prostModule } from './prost';

const modules = new Map<string, ClientGameModule>();

export function registerClientGame(module: ClientGameModule) {
  modules.set(module.meta.id, module);
}

registerClientGame(montagsmalerModule);
registerClientGame(panzerModule);
registerClientGame(theaterModule);
registerClientGame(imposterModule);
registerClientGame(huhnModule);
registerClientGame(echtModule);
registerClientGame(larpModule);
registerClientGame(wurfModule);
registerClientGame(wasModule);
registerClientGame(wessenModule);
registerClientGame(flitzerModule);
registerClientGame(rallyeModule);
registerClientGame(ploppModule);
registerClientGame(wortModule);
registerClientGame(klingenModule);
registerClientGame(vollmondModule);
registerClientGame(schachModule);
registerClientGame(muehleModule);
registerClientGame(kinoModule);
registerClientGame(farbblitzModule);
registerClientGame(tschauModule);
registerClientGame(jassModule);
registerClientGame(prostModule);

export function getClientGame(id: string | null | undefined): ClientGameModule | undefined {
  return id ? modules.get(id) : undefined;
}

/** alle Spiele für den Launcher (verfügbare zuerst) */
export function listLauncherGames(): GameMeta[] {
  return [...GAME_CATALOG].sort((a, b) => Number(a.status === 'coming-soon') - Number(b.status === 'coming-soon'));
}
