/**
 * „Tschau Sepp“ – Client-Modul.
 */
import { BookOpen, Play, SlidersHorizontal } from 'lucide-react';
import type { ClientGameModule } from '../game-types';
import { lazyView } from '../lazy-view';
import type { AblegePrivate, AblegePublic } from '../ablegen/types';
import { TschauCover } from './components/Cover';
import { TschauSettingsPanel } from './components/SettingsPanel';
import { tschauMeta, type TschauSettings } from './game-config';
import type { JassCard } from './rules';

const TschauTitleScreen = lazyView(() => import('./components/TitleScreen'), 'TschauTitleScreen');
const TschauHostView = lazyView(() => import('./components/host/TschauHostView'), 'TschauHostView');
const TschauController = lazyView(() => import('./components/player/TschauController'), 'TschauController');

export const tschauModule: ClientGameModule<AblegePublic<JassCard>, AblegePrivate<JassCard>, TschauSettings> = {
  meta: tschauMeta,
  music: 'huhn',
  Cover: TschauCover,
  HostView: TschauHostView,
  PlayerView: TschauController,
  SettingsPanel: TschauSettingsPanel,
  rules: [
    'Gespielt wird mit Schweizer Jasskarten (Schellen, Rosen, Schilten, Eicheln). Leg eine Karte gleicher Farbe oder gleichen Werts – oder zieh eine.',
    '7 = die nächste Person zieht zwei (mit einer 7 kontern geht) · 8 = Aussetzen · Banner (10) = Richtungswechsel · Ass = du spielst nochmal.',
    'Der Under passt auf alles und du wünschst dir eine Farbe.',
    'Mit der zweitletzten Karte „Tschau!“ drücken – sonst können dich die anderen erwischen (zwei Strafkarten).',
    'Vor der letzten Karte „Sepp!“ drücken – vergessen heißt: zwei Strafkarten statt Sieg.',
    'Wer ablegt, bekommt die Kartenpunkte der anderen (Under 20, Ass 11, Banner/Ober/König 10, sonst Augenzahl).',
  ],
  spectating: ({ public: p }, me) => !p.order.includes(me),
  TitleScreen: TschauTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Spielen', icon: Play, action: { kind: 'start' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'Regeln', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
  },
};
