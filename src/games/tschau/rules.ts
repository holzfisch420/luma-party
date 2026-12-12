/**
 * Tschau Sepp – Regelwerk mit Schweizer Jasskarten (Schellen, Rosen, Schilten, Eicheln; 6 bis Ass).
 * Ablegen auf gleiche Farbe oder gleichen Wert.
 *   7 = nächste Person zieht 2 (stapelbar mit 7) · 8 = Aussetzen · 10 = Richtungswechsel
 *   Under (Bauer) = Wunschfarbe, passt auf alles · Ass = nochmal spielen
 * Mit der zweitletzten Karte „Tschau!“ sagen, vor der letzten „Sepp!“.
 */
import type { Ruleset } from '../ablegen/core';

export type Suit = 'schellen' | 'rosen' | 'schilten' | 'eicheln';
export type Rank = '6' | '7' | '8' | '9' | '10' | 'U' | 'O' | 'K' | 'A';

export interface JassCard {
  id: string;
  suit: Suit;
  rank: Rank;
}

export const SUITS: Suit[] = ['schellen', 'rosen', 'schilten', 'eicheln'];
export const RANKS: Rank[] = ['6', '7', '8', '9', '10', 'U', 'O', 'K', 'A'];
export const SUIT_NAME: Record<Suit, string> = { schellen: 'Schellen', rosen: 'Rosen', schilten: 'Schilten', eicheln: 'Eicheln' };
export const RANK_NAME: Record<Rank, string> = { '6': 'Sechs', '7': 'Sieben', '8': 'Acht', '9': 'Neun', '10': 'Banner', U: 'Under', O: 'Ober', K: 'König', A: 'Ass' };

export function makeJassDeck(players: number): JassCard[] {
  const decks = Math.max(1, Math.ceil(players / 4));
  const out: JassCard[] = [];
  let n = 0;
  for (let d = 0; d < decks; d++) for (const suit of SUITS) for (const rank of RANKS) out.push({ id: `j${n++}`, suit, rank });
  return out;
}

export const tschauRules: Ruleset<JassCard> = {
  makeDeck: makeJassDeck,
  starter: (c) => ['6', '9', 'O', 'K'].includes(c.rank),
  canPlay(card, t) {
    if (t.pendingDraw > 0) return card.rank === '7';
    if (card.rank === 'U') return true;
    const suit = t.wish ?? t.top.suit;
    return card.suit === suit || (!t.wish && card.rank === t.top.rank);
  },
  effect(c) {
    switch (c.rank) {
      case '7':
        return { draw: 2 };
      case '8':
        return { skip: true };
      case '10':
        return { reverse: true };
      case 'U':
        return { wish: true };
      case 'A':
        return { again: true };
      default:
        return {};
    }
  },
  points(c) {
    if (c.rank === 'U') return 20;
    if (c.rank === 'A') return 11;
    if (c.rank === '10' || c.rank === 'O' || c.rank === 'K') return 10;
    return Number(c.rank);
  },
  wishes: SUITS,
  finalCall: true,
};
