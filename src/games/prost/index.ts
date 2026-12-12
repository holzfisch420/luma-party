/**
 * „Prost!“ – Client-Modul.
 */
import { BookOpen, Play, SlidersHorizontal } from 'lucide-react';
import type { ClientGameModule } from '../game-types';
import { lazyView } from '../lazy-view';
import { ProstCover } from './components/Cover';
import { ProstSettingsPanel } from './components/SettingsPanel';
import { prostMeta, type ProstSettings } from './game-config';
import type { ProstPrivate, ProstPublic } from './types';

const ProstTitleScreen = lazyView(() => import('./components/TitleScreen'), 'ProstTitleScreen');
const ProstHostView = lazyView(() => import('./components/host/ProstHostView'), 'ProstHostView');
const ProstController = lazyView(() => import('./components/player/ProstController'), 'ProstController');

export const prostModule: ClientGameModule<ProstPublic, ProstPrivate, ProstSettings> = {
  meta: prostMeta,
  music: 'plopp',
  Cover: ProstCover,
  HostView: ProstHostView,
  PlayerView: ProstController,
  SettingsPanel: ProstSettingsPanel,
  rules: [
    'Jede Runde ist ein anderes Trinkspiel – der Fernseher erklärt es kurz, gespielt wird auf dem Handy.',
    'Wer würde eher … – alle stimmen ab, wer die meisten Stimmen hat, trinkt (einstimmig: doppelt).',
    'Ich hab noch nie … – wer es schon gemacht hat, trinkt. Ehrlich sein!',
    'Schnellster Finger – tippen, sobald es grün wird. Zu früh oder am langsamsten: trinken.',
    'Höher oder Tiefer – falsch geraten: trinken. Gleiche Karte: alle trinken.',
    'Wahrheit oder Schluck – ehrlich antworten (alle stossen an) oder doppelt trinken.',
    'Kategorie-Bombe – Begriff sagen, auf „Weiter“ tippen. Wer die Bombe hält, wenn sie platzt, trinkt doppelt.',
    'Die Intensität bestimmt, wie viele Schlucke ein „Trinken!“ sind. Wasser zählt auch. 💧',
  ],
  spectating: ({ public: p }, me) => !p.players.includes(me),
  TitleScreen: ProstTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Spielen', icon: Play, action: { kind: 'start' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'Regeln', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
  },
};
