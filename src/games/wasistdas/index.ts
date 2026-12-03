/**
 * „Was ist das?“ – Client-Modul.
 */
import { createElement } from 'react';
import { BookOpen, Images, Play, SlidersHorizontal } from 'lucide-react';
import type { ClientGameModule } from '../game-types';
import { lazyView } from '../lazy-view';
import { WasCover } from './components/Cover';
import { WasQuickSettings, WasSettingsPanel } from './components/SettingsPanel';
import { wasMeta, type WasSettings } from './game-config';
import type { WasPrivateState, WasPublicState } from './types';

const WasTitleScreen = lazyView(() => import('./components/TitleScreen'), 'WasTitleScreen');
const WasHostView = lazyView(() => import('./components/host/WasHostView'), 'WasHostView');
const WasController = lazyView(() => import('./components/player/WasController'), 'WasController');

export const wasModule: ClientGameModule<WasPublicState, WasPrivateState, WasSettings> = {
  meta: wasMeta,
  music: 'plopp',
  Cover: WasCover,
  HostView: WasHostView,
  PlayerView: WasController,
  SettingsPanel: WasSettingsPanel,
  QuickSettings: WasQuickSettings,
  rules: [
    'Auf dem Fernseher erscheint ein Bild – verschwommen, ganz nah, verpixelt, hinter Kacheln, im Taschenlampenlicht oder nur als Umriss. Es wird mit der Zeit immer klarer.',
    'Tippe auf dem Handy, was es ist. Im Tippmodus darfst du so oft raten, wie du willst – kleine Tippfehler zählen. Im Auswahlmodus gibt es vier Antworten und nur einen Versuch.',
    'Je schneller du richtig liegst, desto mehr Punkte (100 bis 10). Die erste Person bekommt 25 Bonuspunkte. Falsche Tipps fliegen für alle sichtbar über den Fernseher.',
  ],
  // wer es schon hat, darf anfeuern
  spectating: ({ public: p, private: priv }, me) => p.phase === 'guess' && (p.solved.includes(me) || !!priv?.ownPhoto),
  TitleScreen: WasTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Spielen', icon: Play, action: { kind: 'start' } },
      { id: 'pictures', label: 'Bilder & Enthüllung', icon: Images, action: { kind: 'view', view: 'pictures' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'Regeln', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
    views: [{ id: 'pictures', title: 'Kategorien & Art der Enthüllung', Content: (p) => createElement(WasQuickSettings, p) }],
  },
};
