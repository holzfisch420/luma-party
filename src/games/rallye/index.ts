/**
 * Mini-Rallye – Client-Modul.
 */
import { createElement, Suspense } from 'react';
import { BookOpen, Flag, Hammer, Map as MapIcon, SlidersHorizontal } from 'lucide-react';
import type { ClientGameModule } from '../game-types';
import { lazyView } from '../lazy-view';
import { RallyeCover } from './components/Cover';
import { RallyeSettingsPanel } from './components/SettingsPanel';
import { rallyeMeta, type RallyeSettings } from './game-config';
import type { RallyePrivate, RallyePublic } from './types';

const RallyeTitleScreen = lazyView(() => import('./components/TitleScreen'), 'RallyeTitleScreen');
const RallyeHostView = lazyView(() => import('./components/host/RallyeHostView'), 'RallyeHostView');
const RallyeController = lazyView(() => import('./components/player/RallyeController'), 'RallyeController');
const MapPicker = lazyView(() => import('./components/MapPicker'), 'MapPicker');
const RallyeEditor = lazyView(() => import('./components/editor/RallyeEditor'), 'RallyeEditor');

export const rallyeModule: ClientGameModule<RallyePublic, RallyePrivate, RallyeSettings> = {
  meta: rallyeMeta,
  music: 'racer',
  Cover: RallyeCover,
  HostView: RallyeHostView,
  PlayerView: RallyeController,
  SettingsPanel: RallyeSettingsPanel,
  rules: [
    'Gas gibt das Auto von selbst. Linke Handyhälfte lenkt links, rechte Hälfte lenkt rechts – beide zusammen bremsen (und fahren langsam rückwärts).',
    'Sand bremst, Booster schiessen dich nach vorn. Im Wasser, in der Lava oder im Nichts versinkst du und startest kurz danach wieder auf der Strecke.',
    'Sprungschanzen: mit Tempo gerade drauf – in der Luft fliegst du über Wasser, Lava und Abgründe. Wer zu langsam oder schräg springt, landet im Nass.',
    'Extra-Kisten ❓ geben ein zufälliges Extra – hinten eher Angriff, vorne eher Verteidigung. Einsetzen mit dem runden Knopf oder nach oben wischen: 🔥 Nitro, 🛢️ Ölfleck (hinter dir), 🚀 Zielrakete (jagt das Auto vor dir), 🛡️ Schild (hält einen Treffer ab), ⚡ Schockwelle (wirbelt alle in der Nähe herum).',
    'Computerfahrer 🤖 füllen das Feld auf (Einstellungen). Kommt jemand Neues dazu, macht ein Computer Platz. Jede Strecke merkt sich den schnellsten Rundenrekord.',
    'K.O.-Modus (Einstellungen): Immer wenn die Spitze eine neue Runde beginnt, fliegt das letzte Auto raus – wer übrig bleibt, gewinnt.',
    'Wer zuerst alle Runden fährt, gewinnt das Rennen. Punkte je Platz: 10, 8, 6, 5, 4, 3, 2, 1. Nach dem ersten Zieleinlauf bleiben 20 Sekunden.',
    'Im Strecken-Editor malst du auf einem Raster: Strasse, Randsteine, Sand, Wasser, Booster, Schanzen, Extra-Kisten, Start/Ziel, Blöcke in 10 Farben, Tribünen und Deko. Gleiche Teile verbinden sich von selbst.',
  ],
  spectating: ({ public: p }, me) => {
    const r = p.racers.find((x) => x.playerId === me);
    return p.phase === 'race' && (!r || !r.inRace);
  },
  TitleScreen: RallyeTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Rennen starten', icon: Flag, action: { kind: 'start' } },
      { id: 'tracks', label: 'Strecken wählen', icon: MapIcon, action: { kind: 'view', view: 'tracks' } },
      { id: 'editor', label: 'Strecken-Editor', icon: Hammer, action: { kind: 'view', view: 'editor' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'Regeln', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
    views: [
      { id: 'tracks', title: 'Strecken', Content: (p) => createElement(Suspense, { fallback: null }, createElement(MapPicker, p)) },
      { id: 'editor', title: 'Strecken-Editor', Content: (p) => createElement(Suspense, { fallback: null }, createElement(RallyeEditor, p)) },
    ],
  },
};
