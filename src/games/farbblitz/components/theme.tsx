import type { AblegeTheme } from '../../ablegen/components/theme';
import { FB_COLOR_HEX, FB_COLOR_NAME, FB_COLORS, type FbCard } from '../rules';
import { FbBack, FbCardView } from './Cards';

const ICON: Record<string, string> = { r: '🔥', b: '🌊', g: '🍀', y: '☀️' };
const VALUE_NAME: Record<string, string> = { skip: 'Aussetzen', rev: 'Kehrt', plus2: '+2', plus4: '+4 Farbwahl', wild: 'Farbwahl', swirl: 'Wirbel' };

export const farbblitzTheme: AblegeTheme<FbCard> = {
  title: 'FARBBLITZ',
  background: 'radial-gradient(ellipse at 50% 40%, #2a1e6e, #0c0726 75%)',
  titleClass: 'font-bangers text-[5vh] tracking-wider text-[#ffc21a] [text-shadow:0.06em_0.06em_0_#ff3b5c,0.12em_0.12em_0_#1b1b2f]',
  accent: '#ffc21a',
  Card: FbCardView,
  Back: FbBack,
  colorOf: (c) => (c.color ? FB_COLOR_HEX[c.color] : null),
  needsWish: (c) => c.value === 'wild' || c.value === 'plus4',
  wishes: FB_COLORS.map((c) => ({ id: c, name: FB_COLOR_NAME[c], color: FB_COLOR_HEX[c], icon: ICON[c] })),
  callLabel: 'LETZTE!',
  effectText: (c) => ({ skip: 'AUSSETZEN!', rev: 'KEHRT!', plus2: '+2!', plus4: '+4!!', wild: 'FARBWAHL!', swirl: 'WIRBEL!' })[c.value as 'skip'] ?? null,
  cardName: (c) => (c.color ? `${FB_COLOR_NAME[c.color]} ${VALUE_NAME[c.value] ?? c.value}` : VALUE_NAME[c.value] ?? c.value),
  cheat: ['Gleiche Farbe oder gleicher Wert', '⊘ Aussetzen · ⇄ Kehrt · +2 / +4 stapelbar', 'Wirbel: alle Hände wandern weiter', 'Mit 2 Karten „Letzte!“ drücken'],
};
