/**
 * Farbblitz – Regelwerk: vier Farben (Glut, Welle, Blatt, Sonne), Zahlen 0–9 und Aktionskarten.
 * Ablegen auf gleiche Farbe oder gleichen Wert; Farbwahl und +4 gehen immer.
 * Eigene Spezialkarte: „Wirbel“ – alle Hände wandern einen Platz weiter.
 */
import type { Ruleset } from '../ablegen/core';

export type FbColor = 'r' | 'b' | 'g' | 'y';
export type FbValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'rev' | 'plus2' | 'swirl' | 'wild' | 'plus4';

export interface FbCard {
  id: string;
  color: FbColor | null;
  value: FbValue;
}

export const FB_COLORS: FbColor[] = ['r', 'b', 'g', 'y'];
export const FB_COLOR_NAME: Record<FbColor, string> = { r: 'Glut', b: 'Welle', g: 'Blatt', y: 'Sonne' };
export const FB_COLOR_HEX: Record<FbColor, string> = { r: '#ff3b5c', b: '#2f7bff', g: '#17c964', y: '#ffc21a' };

export function makeFbDeck(players: number): FbCard[] {
  const decks = Math.max(1, Math.ceil(players / 7));
  const out: FbCard[] = [];
  let n = 0;
  const add = (color: FbColor | null, value: FbValue) => out.push({ id: `c${n++}`, color, value });
  for (let d = 0; d < decks; d++) {
    for (const c of FB_COLORS) {
      add(c, '0');
      for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'plus2'] as FbValue[]) {
        add(c, v);
        add(c, v);
      }
      add(c, 'swirl');
    }
    for (let i = 0; i < 4; i++) {
      add(null, 'wild');
      add(null, 'plus4');
    }
  }
  return out;
}

export const farbblitzRules: Ruleset<FbCard> = {
  makeDeck: makeFbDeck,
  starter: (c) => /^[0-9]$/.test(c.value),
  canPlay(card, t) {
    const top = t.top;
    if (t.pendingDraw > 0) {
      if (card.value === 'plus4') return true;
      return card.value === 'plus2' && (top.value === 'plus2' || (t.wish ? card.color === t.wish : false));
    }
    if (card.value === 'wild' || card.value === 'plus4') return true;
    const color = t.wish ?? top.color;
    if (card.color === color) return true;
    return top.color !== null && card.value === top.value;
  },
  effect(c) {
    switch (c.value) {
      case 'skip':
        return { skip: true };
      case 'rev':
        return { reverse: true };
      case 'plus2':
        return { draw: 2 };
      case 'plus4':
        return { draw: 4, wish: true };
      case 'wild':
        return { wish: true };
      case 'swirl':
        return { swapAll: true };
      default:
        return {};
    }
  },
  points(c) {
    if (c.value === 'wild' || c.value === 'plus4') return 50;
    if (/^[0-9]$/.test(c.value)) return Number(c.value);
    return 20;
  },
  wishes: FB_COLORS,
  finalCall: false,
};
