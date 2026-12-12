/**
 * „Jass“ (Schieber) – Client-Modul.
 */
import { BookOpen, Play, SlidersHorizontal } from 'lucide-react';
import type { ClientGameModule } from '../game-types';
import { lazyView } from '../lazy-view';
import { JassCover } from './components/Cover';
import { JassSettingsPanel } from './components/SettingsPanel';
import { jassMeta, type JassSettings } from './game-config';
import type { JassPrivate, JassPublic } from './types';

const JassTitleScreen = lazyView(() => import('./components/TitleScreen'), 'JassTitleScreen');
const JassHostView = lazyView(() => import('./components/host/JassHostView'), 'JassHostView');
const JassController = lazyView(() => import('./components/player/JassController'), 'JassController');

export const jassModule: ClientGameModule<JassPublic, JassPrivate, JassSettings> = {
  meta: jassMeta,
  music: 'wort',
  Cover: JassCover,
  HostView: JassHostView,
  PlayerView: JassController,
  SettingsPanel: JassSettingsPanel,
  rules: [
    'Schieber zu viert: Wer sich gegenübersitzt, spielt zusammen. Fehlen Leute, springen Computer-Jasser ein.',
    'Wer ansagt, wählt Trumpf (Schellen, Rosen, Schilten, Eicheln), Obenabe oder Undenufe – oder schiebt zur Partnerin/zum Partner.',
    'Farbe angeben oder stechen. Untertrumpfen ist verboten, ausser man hat nur noch Trumpf. Den Trumpf-Buur muss man nie angeben.',
    'Trumpf: Buur 20, Nell 14, Ass 11, König 4, Ober 3, Banner 10. Obenabe/Undenufe: Achter 8. Letzter Stich +5, alle Stiche = Match (+100).',
    'Stöck (König + Ober im Trumpf) = 20. Weis (Folgen ab drei Karten, Vierlinge) werden nach dem ersten Stich automatisch gezählt – nur das Team mit dem höchsten Weis bekommt sie.',
    'Das erste Team, das die eingestellten Punkte erreicht, gewinnt.',
  ],
  spectating: ({ public: p }, me) => !p.seats.some((s) => s.id === me),
  TitleScreen: JassTitleScreen,
  menu: {
    items: [
      { id: 'play', label: 'Spielen', icon: Play, action: { kind: 'start' } },
      { id: 'settings', label: 'Einstellungen', icon: SlidersHorizontal, action: { kind: 'view', view: 'settings' } },
      { id: 'rules', label: 'Regeln', icon: BookOpen, action: { kind: 'view', view: 'rules' } },
    ],
  },
};
