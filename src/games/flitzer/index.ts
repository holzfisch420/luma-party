/**
 * Hügelflitzer – Client-Modul.
 */
import { BookOpen, Flag, SlidersHorizontal } from 'lucide-react';
import type { ClientGameModule } from '../game-types';
import { lazyView } from '../lazy-view';
import { FlitzerCover } from './components/Cover';
import { FlitzerSettingsPanel } from './components/SettingsPanel';
import { flitzerMeta, type FlitzerSettings } from './game-config';
import type { FlitzerPrivateState, FlitzerPublicState } from './types';

const FlitzerTitleScreen = lazyView(() => import('./components/TitleScreen'), 'FlitzerTitleScreen');
const FlitzerHostView = lazyView(() => import('./components/host/FlitzerHostView'), 'FlitzerHostView');
const FlitzerController = lazyView(() => import('./components/player/FlitzerController'), 'FlitzerController');

export const flitzerModule: ClientGameModule<FlitzerPublicState, FlitzerPrivateState, FlitzerSettings> = {
  meta: flitzerMeta,
  music: 'racer',
  Cover: FlitzerCover,
  HostView: FlitzerHostView,
  PlayerView: FlitzerController,
  SettingsPanel: FlitzerSettingsPanel,
  rules: [
    'Werkstatt: Zeichne auf dem Handy dein Kart von der Seite (Nase nach rechts) und setze zwei Achsen – dort kommen die Räder hin. Kleine, mittlere oder grosse Räder wählen.',
    'Teile-Shop: Vor jedem Rennen gibt es ein Budget (wer hinten liegt, bekommt mehr). Kaufe Helikopterrotor, Rakete, Feder- oder schwere Reifen, Spoiler, Schwimmer, Spikes, Ballast, Turbolader, Sprungfeder (HÜPF-Knopf), Fallschirm, Überrollbügel oder Hitzeschild und setze sie aufs Kart.',
    'Rennen: Gas, Rückwärts und Nitro (mit Rakete zweimal). In der Luft kippt Gas das Kart nach hinten, Rückwärts nach vorne. Überschlagen? Tippe „Aufstellen“.',
    'Acht Welten – Wiese, Strand, Vulkan, Wolken, Gletscher, Mond, Bonbonland und Baustelle – mit Wolken zum Drüberfahren, Wasserbecken, Lava, Geysiren, Wind und mehr.',
    'Die ersten drei fahren aufs Podest. Punkte je Platz: 10, 8, 6, 5, 4, 3, 2, 1.',
  ],
  spectating: ({ public: p }, me) => (p.phase === 'race' || p.phase === 'countdown') && (!p.racers.includes(me) || p.finished.includes(me)),
  TitleScreen: FlitzerTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Ab in die Werkstatt', icon: Flag, action: { kind: 'start' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'So geht’s', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
  },
};
