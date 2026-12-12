/**
 * „Farbblitz“ – Client-Modul.
 */
import { BookOpen, Play, SlidersHorizontal } from 'lucide-react';
import type { ClientGameModule } from '../game-types';
import { lazyView } from '../lazy-view';
import type { AblegePrivate, AblegePublic } from '../ablegen/types';
import { FarbblitzCover } from './components/Cover';
import { FarbblitzSettingsPanel } from './components/SettingsPanel';
import { farbblitzMeta, type FarbblitzSettings } from './game-config';
import type { FbCard } from './rules';

const FarbblitzTitleScreen = lazyView(() => import('./components/TitleScreen'), 'FarbblitzTitleScreen');
const FarbblitzHostView = lazyView(() => import('./components/host/FarbblitzHostView'), 'FarbblitzHostView');
const FarbblitzController = lazyView(() => import('./components/player/FarbblitzController'), 'FarbblitzController');

export const farbblitzModule: ClientGameModule<AblegePublic<FbCard>, AblegePrivate<FbCard>, FarbblitzSettings> = {
  meta: farbblitzMeta,
  music: 'plopp',
  Cover: FarbblitzCover,
  HostView: FarbblitzHostView,
  PlayerView: FarbblitzController,
  SettingsPanel: FarbblitzSettingsPanel,
  rules: [
    'Alle bekommen Karten aufs Handy. Reihum legst du eine Karte ab, die in Farbe oder Wert zur obersten Karte passt – oder du ziehst.',
    'Aktionskarten: ⊘ Aussetzen, ⇄ Kehrt (Richtung wechselt), +2, Farbwahl, +4 Farbwahl. Neu: der Wirbel – alle Hände wandern einen Platz weiter!',
    '+2 und +4 lassen sich stapeln: Wer nicht kontern kann, zieht alles.',
    'Mit zwei Karten „Letzte!“ drücken. Vergessen? Dann können dich die anderen ein paar Sekunden lang erwischen: zwei Strafkarten.',
    'Wer zuerst keine Karten mehr hat, bekommt die Punkte aus den Händen der anderen. Nach allen Runden gewinnt die meiste Punktzahl.',
  ],
  spectating: ({ public: p }, me) => !p.order.includes(me),
  TitleScreen: FarbblitzTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Spielen', icon: Play, action: { kind: 'start' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'Regeln', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
  },
};
