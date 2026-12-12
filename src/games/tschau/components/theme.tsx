import type { AblegeTheme } from '../../ablegen/components/theme';
import { RANK_NAME, SUIT_NAME, SUITS, type JassCard, type Suit } from '../rules';
import { JassBack, JassCardView, SuitIcon } from './JassCards';

export const SUIT_HEX: Record<Suit, string> = { schellen: '#e0a91b', rosen: '#d6293e', schilten: '#2e7d32', eicheln: '#8d5524' };

export const tschauTheme: AblegeTheme<JassCard> = {
  title: 'TSCHAU SEPP',
  background: 'radial-gradient(ellipse at 50% 40%, #1c7a45, #0a3320 75%)',
  titleClass: 'font-bangers text-[5vh] tracking-wider text-[#f4c542] [text-shadow:0.06em_0.06em_0_#7a1f1f,0.12em_0.12em_0_#0a1f12]',
  accent: '#f4c542',
  Card: JassCardView,
  Back: JassBack,
  colorOf: (c) => SUIT_HEX[c.suit],
  needsWish: (c) => c.rank === 'U',
  wishes: SUITS.map((s) => ({ id: s, name: SUIT_NAME[s], color: SUIT_HEX[s], icon: <SuitIcon suit={s} size="1.4em" /> })),
  callLabel: 'TSCHAU!',
  finalLabel: 'SEPP!',
  effectText: (c) => ({ '7': 'ZWEI ZIEHEN!', '8': 'AUSSETZEN!', '10': 'RICHTUNGSWECHSEL!', U: 'UNDER – WUNSCH!', A: 'ASS – NOCHMAL!' })[c.rank as '7'] ?? null,
  cardName: (c) => `${SUIT_NAME[c.suit]} ${RANK_NAME[c.rank]}`,
  cheat: ['Gleiche Farbe oder gleicher Wert', '7 = zwei ziehen · 8 = aussetzen · 10 = Richtung', 'Under wünscht · Ass = nochmal', '„Tschau!“ mit 2, „Sepp!“ mit 1 Karte'],
};
