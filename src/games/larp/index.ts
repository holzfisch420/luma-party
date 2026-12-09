/**
 * Larpmaxxer – Client-Modul.
 */
import type { ClientGameModule } from '../game-types';
import { BookOpen, Crown, SlidersHorizontal } from 'lucide-react';
import { lazyView } from '../lazy-view';
import { LarpCover } from './components/Cover';
import { LarpQuickSettings, LarpSettingsPanel } from './components/SettingsPanel';
import { larpMeta, type LarpSettings } from './game-config';
import type { LarpPrivateState, LarpPublicState } from './types';

const LarpTitleScreen = lazyView(() => import('./components/TitleScreen'), 'LarpTitleScreen');
const LarpHostView = lazyView(() => import('./components/host/LarpHostView'), 'LarpHostView');
const LarpController = lazyView(() => import('./components/player/LarpController'), 'LarpController');

export const larpModule: ClientGameModule<LarpPublicState, LarpPrivateState, LarpSettings> = {
  meta: larpMeta,
  music: 'larp',
  Cover: LarpCover,
  HostView: LarpHostView,
  PlayerView: LarpController,
  SettingsPanel: LarpSettingsPanel,
  QuickSettings: LarpQuickSettings,
  rules: [
    'Meister Larp zeigt einen wahren, absurden Fakt mit einer Lücke. Alle larpen auf dem Handy eine falsche Antwort, die möglichst echt klingt. Keine Idee? „Larp für mich“ flüstert dir einen Larp ein.',
    'Dann erscheinen alle Larps zusammen mit der Wahrheit – und ein paar Larps von Meister Larp selbst. Tippe auf die Antwort, die du für wahr hältst, und gib guten Larps ein 💜 W.',
    'Wahrheit gefunden: +1000 Aura. Jede Person, die auf deinen Larp reinfällt: +500. Auf einen Larp von Meister Larp reingefallen: −500. Jedes W: +100.',
    'Drei Runden: Aufwärmen (×1), Doppelte Aura (×2) und der Endboss-Larp im Finale (×3). Wer am Ende die meiste Aura hat, wird zum Larpmaxxer gekrönt.',
  ],
  spectating: ({ public: p }, me) => !(me in p.scores),
  TitleScreen: LarpTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Larpen!', icon: Crown, action: { kind: 'start' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'Regeln', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
  },
};
