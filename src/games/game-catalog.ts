/**
 * Metadaten aller Spiele, die im Launcher erscheinen – frei von React und Server-Code.
 * Neues Spiel: Meta hier eintragen (bzw. aus dem Modul importieren).
 */
import type { GameMeta } from '../shared/types/game';
import { montagsmalerMeta } from './montagsmaler/game-config';
import { panzerMeta } from './panzer/game-config';
import { theaterMeta } from './theater/game-config';
import { imposterMeta } from './imposter/game-config';
import { huhnMeta } from './huhn/game-config';
import { echtMeta } from './echt/game-config';
import { larpMeta } from './larp/game-config';
import { wurfMeta } from './wurf/game-config';
import { rallyeMeta } from './rallye/game-config';
import { ploppMeta } from './plopp/game-config';
import { wortMeta } from './wort/game-config';
import { klingenMeta } from './klingen/game-config';
import { vollmondMeta } from './vollmond/game-config';
import { schachMeta } from './schach/game-config';
import { muehleMeta } from './muehle/game-config';
import { kinoMeta } from './kino/game-config';
import { wasMeta } from './wasistdas/game-config';
import { wessenMeta } from './wessen/game-config';
import { flitzerMeta } from './flitzer/game-config';
import { farbblitzMeta } from './farbblitz/game-config';
import { tschauMeta } from './tschau/game-config';
import { jassMeta } from './jass/game-config';
import { prostMeta } from './prost/game-config';

export const GAME_CATALOG: GameMeta[] = [
  // zuerst die Favoriten, in dieser Reihenfolge
  montagsmalerMeta,
  ploppMeta,
  klingenMeta,
  flitzerMeta,
  panzerMeta,
  wasMeta,
  wessenMeta,
  // danach der Rest
  farbblitzMeta,
  tschauMeta,
  jassMeta,
  prostMeta,
  vollmondMeta,
  imposterMeta,
  echtMeta,
  larpMeta,
  wortMeta,
  rallyeMeta,
  huhnMeta,
  wurfMeta,
  theaterMeta,
  kinoMeta,
  schachMeta,
  muehleMeta,
];

export const DEFAULT_GAME_ID = montagsmalerMeta.id;

export function getGameMeta(id: string): GameMeta | undefined {
  return GAME_CATALOG.find((g) => g.id === id);
}
