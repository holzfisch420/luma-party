/**
 * Wurfgewitter – Client-Modul.
 */
import type { ClientGameModule } from '../game-types';
import { BookOpen, Crosshair, SlidersHorizontal } from 'lucide-react';
import { lazyView } from '../lazy-view';
import { WurfCover } from './components/Cover';
import { WurfQuickSettings, WurfSettingsPanel } from './components/SettingsPanel';
import { wurfMeta, type WurfSettings } from './game-config';
import type { WurfPublicState } from './types';

const WurfTitleScreen = lazyView(() => import('./components/TitleScreen'), 'WurfTitleScreen');
const WurfHostView = lazyView(() => import('./components/host/WurfHostView'), 'WurfHostView');
const WurfController = lazyView(() => import('./components/player/WurfController'), 'WurfController');

export const wurfModule: ClientGameModule<WurfPublicState, null, WurfSettings> = {
  meta: wurfMeta,
  music: 'wurf',
  Cover: WurfCover,
  HostView: WurfHostView,
  PlayerView: WurfController,
  SettingsPanel: WurfSettingsPanel,
  QuickSettings: WurfQuickSettings,
  rules: [
    'Zuerst wählen alle auf dem Handy einen von 14 Kämpfern – jeder hat eine eigene Waffe: Pfeil, Bombe, Bumerang, Luftschlag, Teleport-Stern und mehr.',
    'Reihum ist eine Person dran: Auf dem Handy den Joystick in die Wurfrichtung ziehen – je weiter, desto stärker – und loslassen. Der Fernseher zeigt die Flugbahn ein Stück als Punkte.',
    'Jeder Kämpfer hat eine eigene Fähigkeit zur Fortbewegung (Seilpfeil, Schirmflug, Fallschirm-Abwurf, Tunnelblitz …) – einmal pro Runde im eigenen Zug, danach darfst du noch werfen. Umschalten oben am Handy.',
    'Die Zielhilfe passt sich an: jede Waffe hat ihre eigene Punktelinie samt Einschlagkreis, bei der Fähigkeit siehst du den ganzen Weg und wo du landest.',
    'Explosive Waffen sprengen Löcher ins Gelände. Wer keinen Boden mehr hat, fällt – ins Wasser heißt: raus. Nach einer Weile steigt das Wasser.',
    'Wer als Letztes steht, gewinnt die Runde (+3). Jeder Abschuss bringt +1. Nach allen Runden gewinnt, wer die meisten Punkte hat.',
  ],
  spectating: ({ public: p }, me) => !(me in p.scores),
  TitleScreen: WurfTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Spielen', icon: Crosshair, action: { kind: 'start' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'Regeln', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
  },
};
