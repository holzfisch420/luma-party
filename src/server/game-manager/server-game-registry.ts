/**
 * Serverseitige Registrierung spielbarer Spiele.
 * Ein neues Spiel wird hier mit seinem ServerGameModule eingetragen – sonst nirgendwo.
 */
import type { ServerGameModule } from '../game-engine/types';
import { montagsmalerServerModule } from '../../games/montagsmaler/game-engine';
import { panzerServerModule } from '../../games/panzer/game-engine';
import { theaterServerModule } from '../../games/theater/game-engine';
import { imposterServerModule } from '../../games/imposter/game-engine';
import { huhnServerModule } from '../../games/huhn/game-engine';
import { echtServerModule } from '../../games/echt/game-engine';
import { larpServerModule } from '../../games/larp/game-engine';
import { wurfServerModule } from '../../games/wurf/game-engine';
import { wasServerModule } from '../../games/wasistdas/game-engine';
import { wessenServerModule } from '../../games/wessen/game-engine';
import { flitzerServerModule } from '../../games/flitzer/game-engine';
import { rallyeServerModule } from '../../games/rallye/game-engine';
import { ploppServerModule } from '../../games/plopp/game-engine';
import { wortServerModule } from '../../games/wort/game-engine';
import { klingenServerModule } from '../../games/klingen/game-engine';
import { vollmondServerModule } from '../../games/vollmond/game-engine';
import { schachServerModule } from '../../games/schach/game-engine';
import { muehleServerModule } from '../../games/muehle/game-engine';
import { kinoServerModule } from '../../games/kino/game-engine';
import { farbblitzServerModule } from '../../games/farbblitz/game-engine';
import { tschauServerModule } from '../../games/tschau/game-engine';
import { jassServerModule } from '../../games/jass/game-engine';
import { prostServerModule } from '../../games/prost/game-engine';

const modules = new Map<string, ServerGameModule<any>>();

export function registerServerGame(module: ServerGameModule<any>): void {
  if (modules.has(module.meta.id)) throw new Error(`Spiel ${module.meta.id} ist bereits registriert`);
  modules.set(module.meta.id, module);
}

export function getServerGame(id: string): ServerGameModule<unknown> | undefined {
  return modules.get(id);
}

export function listServerGames(): ServerGameModule<unknown>[] {
  return [...modules.values()];
}

registerServerGame(montagsmalerServerModule);
registerServerGame(panzerServerModule);
registerServerGame(theaterServerModule);
registerServerGame(imposterServerModule);
registerServerGame(huhnServerModule);
registerServerGame(echtServerModule);
registerServerGame(larpServerModule);
registerServerGame(wurfServerModule);
registerServerGame(wasServerModule);
registerServerGame(wessenServerModule);
registerServerGame(flitzerServerModule);
registerServerGame(rallyeServerModule);
registerServerGame(ploppServerModule);
registerServerGame(wortServerModule);
registerServerGame(klingenServerModule);
registerServerGame(vollmondServerModule);
registerServerGame(schachServerModule);
registerServerGame(muehleServerModule);
registerServerGame(kinoServerModule);
registerServerGame(farbblitzServerModule);
registerServerGame(tschauServerModule);
registerServerGame(jassServerModule);
registerServerGame(prostServerModule);
