/**
 * „Wessen Foto?“ – Client-Modul.
 */
import { BookOpen, Play, SlidersHorizontal } from 'lucide-react';
import type { ClientGameModule } from '../game-types';
import { lazyView } from '../lazy-view';
import { WessenCover } from './components/Cover';
import { WessenSettingsPanel } from './components/SettingsPanel';
import { wessenMeta, type WessenSettings } from './game-config';
import type { WessenPrivateState, WessenPublicState } from './types';

const WessenTitleScreen = lazyView(() => import('./components/TitleScreen'), 'WessenTitleScreen');
const WessenHostView = lazyView(() => import('./components/host/WessenHostView'), 'WessenHostView');
const WessenController = lazyView(() => import('./components/player/WessenController'), 'WessenController');

export const wessenModule: ClientGameModule<WessenPublicState, WessenPrivateState, WessenSettings> = {
  meta: wessenMeta,
  music: 'echt',
  Cover: WessenCover,
  HostView: WessenHostView,
  PlayerView: WessenController,
  SettingsPanel: WessenSettingsPanel,
  rules: [
    'Vorher teilen alle auf dem Handy ein paar Fotos aus der Galerie (mindestens zwei Personen). Die Bilder werden verkleinert und nur in diesem Raum gezeigt.',
    'In der Dunkelkammer wird ein Foto nach dem anderen entwickelt. Tippe auf dem Handy, wem es gehört – wer das Foto geteilt hat, setzt ein Pokerface auf.',
    'Richtig: 100 Punkte plus bis zu 50 fürs Tempo. Wer das Foto geteilt hat, bekommt 25 Punkte für jede Person, die falsch liegt.',
  ],
  // eigenes Foto: anfeuern statt raten
  spectating: ({ public: p, private: priv }) => p.phase === 'guess' && !!priv?.ownPhoto,
  TitleScreen: WessenTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Entwickeln', icon: Play, action: { kind: 'start' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'So geht’s', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
  },
};
