import { describe, expect, it } from 'vitest';
import { callFinal, callLast, catchPlayer, current, deal, draw, pass, play, playable, removePlayer, roundPoints, top, type Table } from '../src/games/ablegen/core';
import { farbblitzRules, makeFbDeck, type FbCard } from '../src/games/farbblitz/rules';
import { makeJassDeck, tschauRules, type JassCard } from '../src/games/tschau/rules';

const O = { handSize: 7, stacking: true };
const fb = (id: string, color: FbCard['color'], value: FbCard['value']): FbCard => ({ id, color, value });
const js = (id: string, suit: JassCard['suit'], rank: JassCard['rank']): JassCard => ({ id, suit, rank });

function fbTable(hands: Record<string, FbCard[]>, topCard: FbCard, opts = O): Table<FbCard> {
  const t = deal(farbblitzRules, Object.keys(hands), opts);
  t.hands = hands;
  t.discard = [topCard];
  t.turn = 0;
  return t;
}

describe('Ablegen: Austeilen', () => {
  it('teilt aus und deckt eine Zahlenkarte auf', () => {
    const t = deal(farbblitzRules, ['a', 'b', 'c'], O);
    expect(t.hands.a).toHaveLength(7);
    expect(/^[0-9]$/.test(top(t).value)).toBe(true);
    expect(t.drawPile.length + 21 + 1).toBe(112);
  });
  it('nimmt bei vielen Personen mehrere Kartenspiele', () => {
    expect(makeFbDeck(8)).toHaveLength(224);
    expect(makeJassDeck(5)).toHaveLength(72);
    expect(new Set(makeFbDeck(8).map((c) => c.id)).size).toBe(224);
  });
});

describe('Farbblitz', () => {
  it('Farbe oder Wert passt, sonst nicht', () => {
    const t = fbTable({ a: [fb('1', 'r', '5'), fb('2', 'b', '7'), fb('3', 'g', '1')], b: [fb('4', 'y', '1')] }, fb('t', 'r', '7'));
    expect(playable(farbblitzRules, t, 'a').sort()).toEqual(['1', '2']);
    expect(play(farbblitzRules, t, O, 'a', '3', null, 0).ok).toBe(false);
    expect(play(farbblitzRules, t, O, 'a', '2', null, 0).ok).toBe(true);
    expect(current(t)).toBe('b');
  });
  it('Aussetzen überspringt, Kehrt dreht die Richtung', () => {
    const t = fbTable({ a: [fb('1', 'r', 'skip'), fb('x', 'r', '1')], b: [fb('2', 'r', '2')], c: [fb('3', 'r', 'rev'), fb('y', 'g', '3')] }, fb('t', 'r', '7'));
    play(farbblitzRules, t, O, 'a', '1', null, 0);
    expect(current(t)).toBe('c');
    expect(t.last?.target).toBe('b');
    play(farbblitzRules, t, O, 'c', '3', null, 0);
    expect(current(t)).toBe('b');
  });
  it('Kehrt zu zweit = nochmal dran', () => {
    const t = fbTable({ a: [fb('1', 'r', 'rev'), fb('x', 'r', '1')], b: [fb('2', 'r', '2')] }, fb('t', 'r', '7'));
    play(farbblitzRules, t, O, 'a', '1', null, 0);
    expect(current(t)).toBe('a');
  });
  it('+2 stapeln, wer nicht stapeln kann, zieht alles', () => {
    const t = fbTable({ a: [fb('1', 'r', 'plus2'), fb('x', 'r', '1')], b: [fb('2', 'b', 'plus2'), fb('z', 'g', '1')], c: [fb('3', 'g', '4')] }, fb('t', 'r', '7'));
    play(farbblitzRules, t, O, 'a', '1', null, 0);
    expect(t.pendingDraw).toBe(2);
    expect(playable(farbblitzRules, t, 'b')).toEqual(['2']);
    play(farbblitzRules, t, O, 'b', '2', null, 0);
    expect(t.pendingDraw).toBe(4);
    expect(playable(farbblitzRules, t, 'c')).toEqual([]);
    const r = draw(farbblitzRules, t, 'c');
    expect(r.drawn).toHaveLength(4);
    expect(t.hands.c).toHaveLength(5);
    expect(current(t)).toBe('a');
  });
  it('ohne Stapeln zieht die nächste Person sofort und setzt aus', () => {
    const o = { handSize: 7, stacking: false };
    const t = fbTable({ a: [fb('1', 'r', 'plus2'), fb('x', 'r', '1')], b: [fb('2', 'b', 'plus2')], c: [fb('3', 'g', '4')] }, fb('t', 'r', '7'), o);
    play(farbblitzRules, t, o, 'a', '1', null, 0);
    expect(t.hands.b).toHaveLength(3);
    expect(current(t)).toBe('c');
    expect(t.pendingDraw).toBe(0);
  });
  it('Farbwahl braucht einen Wunsch und bestimmt die Farbe', () => {
    const t = fbTable({ a: [fb('1', null, 'wild'), fb('x', 'r', '1')], b: [fb('2', 'b', '3'), fb('3', 'g', '3')] }, fb('t', 'r', '7'));
    expect(play(farbblitzRules, t, O, 'a', '1', null, 0).ok).toBe(false);
    expect(play(farbblitzRules, t, O, 'a', '1', 'g', 0).ok).toBe(true);
    expect(playable(farbblitzRules, t, 'b')).toEqual(['3']);
  });
  it('gezogene Karte darf gespielt werden, sonst automatisch weiter', () => {
    const t = fbTable({ a: [fb('1', 'g', '1')], b: [fb('2', 'g', '2')] }, fb('t', 'r', '7'));
    t.drawPile = [fb('d', 'r', '3')];
    const r = draw(farbblitzRules, t, 'a');
    expect(r.autoPassed).toBeUndefined();
    expect(playable(farbblitzRules, t, 'a')).toEqual(['d']);
    expect(pass(t, 'a').ok).toBe(true);
    expect(current(t)).toBe('b');
    t.drawPile = [fb('e', 'y', '9')];
    const r2 = draw(farbblitzRules, t, 'b');
    expect(r2.autoPassed).toBe(true);
    expect(current(t)).toBe('a');
  });
  it('Wirbel: alle Hände wandern weiter', () => {
    const t = fbTable({ a: [fb('1', 'r', 'swirl'), fb('a1', 'g', '1')], b: [fb('b1', 'g', '2')], c: [fb('c1', 'g', '3'), fb('c2', 'g', '4')] }, fb('t', 'r', '7'));
    play(farbblitzRules, t, O, 'a', '1', null, 0);
    expect(t.hands.b!.map((c) => c.id)).toEqual(['a1']);
    expect(t.hands.c!.map((c) => c.id)).toEqual(['b1']);
    expect(t.hands.a!.map((c) => c.id)).toEqual(['c1', 'c2']);
  });
  it('Letzte! vergessen: andere können erwischen', () => {
    const t = fbTable({ a: [fb('1', 'r', '1'), fb('2', 'r', '2')], b: [fb('3', 'g', '2'), fb('4', 'g', '9')] }, fb('t', 'r', '7'));
    play(farbblitzRules, t, O, 'a', '1', null, 1000);
    expect(t.catchable?.id).toBe('a');
    expect(catchPlayer(t, 'b', 'a', 9000).ok).toBe(false);
    t.catchable = { id: 'a', until: 5000 };
    expect(catchPlayer(t, 'b', 'a', 2000).ok).toBe(true);
    expect(t.hands.a).toHaveLength(3);
  });
  it('Letzte! angesagt: nicht erwischbar, auch noch im Fenster rettbar', () => {
    const t = fbTable({ a: [fb('1', 'r', '1'), fb('2', 'r', '2')], b: [fb('3', 'g', '2'), fb('4', 'g', '9')] }, fb('t', 'r', '7'));
    expect(callLast(t, 'a').ok).toBe(true);
    play(farbblitzRules, t, O, 'a', '1', null, 1000);
    expect(t.catchable).toBeNull();
    const u = fbTable({ a: [fb('1', 'r', '1'), fb('2', 'r', '2')], b: [fb('3', 'g', '2')] }, fb('t', 'r', '7'));
    play(farbblitzRules, u, O, 'a', '1', null, 1000);
    callLast(u, 'a');
    expect(catchPlayer(u, 'b', 'a', 1500).ok).toBe(false);
  });
  it('letzte Karte gewinnt, Punkte zählen die Hände', () => {
    const t = fbTable({ a: [fb('1', 'r', '1')], b: [fb('3', 'g', '2'), fb('4', null, 'wild'), fb('5', 'b', 'skip')] }, fb('t', 'r', '7'));
    play(farbblitzRules, t, O, 'a', '1', null, 0);
    expect(t.winner).toBe('a');
    expect(roundPoints(farbblitzRules, t).b).toBe(72);
  });
  it('Zufallsspiel bleibt stimmig (keine Karte geht verloren)', () => {
    for (let g = 0; g < 30; g++) {
      const ids = ['a', 'b', 'c', 'd', 'e'].slice(0, 2 + (g % 4));
      const t = deal(farbblitzRules, ids, { handSize: 7, stacking: g % 2 === 0 });
      const total = () => t.drawPile.length + t.discard.length + ids.reduce((s, id) => s + (t.hands[id]?.length ?? 0), 0);
      const start = total();
      for (let i = 0; i < 2000 && !t.winner; i++) {
        const id = current(t);
        const p = playable(farbblitzRules, t, id);
        if (p.length) {
          const c = t.hands[id]!.find((x) => x.id === p[0])!;
          if (t.hands[id]!.length === 2) callLast(t, id);
          expect(play(farbblitzRules, t, { handSize: 7, stacking: g % 2 === 0 }, id, c.id, 'r', i).ok).toBe(true);
        } else if (t.drawn) pass(t, id);
        else draw(farbblitzRules, t, id);
        expect(total()).toBe(start);
      }
      expect(t.winner).not.toBeNull();
    }
  });
});

describe('Tschau Sepp', () => {
  const T = (hands: Record<string, JassCard[]>, topCard: JassCard) => {
    const t = deal(tschauRules, Object.keys(hands), O);
    t.hands = hands;
    t.discard = [topCard];
    t.turn = 0;
    return t;
  };
  it('Under passt auf alles und wünscht', () => {
    const t = T({ a: [js('1', 'rosen', 'U'), js('x', 'rosen', '6')], b: [js('2', 'eicheln', '9'), js('3', 'schellen', 'K')] }, js('t', 'schellen', '9'));
    expect(playable(tschauRules, t, 'a')).toEqual(['1']);
    play(tschauRules, t, O, 'a', '1', 'eicheln', 0);
    expect(playable(tschauRules, t, 'b')).toEqual(['2']);
  });
  it('7 = zwei ziehen (stapelbar), Ass = nochmal', () => {
    const t = T({ a: [js('1', 'rosen', '7'), js('a2', 'rosen', 'A'), js('a3', 'rosen', '6')], b: [js('2', 'eicheln', '7'), js('b2', 'eicheln', '8')], c: [js('3', 'rosen', '9')] }, js('t', 'rosen', '9'));
    play(tschauRules, t, O, 'a', 'a2', null, 0);
    expect(current(t)).toBe('a');
    play(tschauRules, t, O, 'a', '1', null, 0);
    play(tschauRules, t, O, 'b', '2', null, 0);
    expect(t.pendingDraw).toBe(4);
    draw(tschauRules, t, 'c');
    expect(t.hands.c).toHaveLength(5);
  });
  it('ohne „Sepp!“ zählt die letzte Karte nicht', () => {
    const t = T({ a: [js('1', 'rosen', '6')], b: [js('2', 'eicheln', '9')] }, js('t', 'rosen', '9'));
    play(tschauRules, t, O, 'a', '1', null, 0);
    expect(t.winner).toBeNull();
    expect(t.hands.a).toHaveLength(2);
    expect(t.last?.reason).toBe('forgot-final');
  });
  it('mit „Sepp!“ gewinnt die letzte Karte', () => {
    const t = T({ a: [js('1', 'rosen', '6')], b: [js('2', 'eicheln', '9')] }, js('t', 'rosen', '9'));
    expect(callFinal(t, 'a').ok).toBe(true);
    play(tschauRules, t, O, 'a', '1', null, 0);
    expect(t.winner).toBe('a');
  });
});

describe('Ablegen: Verlassen', () => {
  it('wer geht, gibt den Zug weiter', () => {
    const t = fbTable({ a: [fb('1', 'r', '1')], b: [fb('2', 'r', '2')], c: [fb('3', 'r', '3')] }, fb('t', 'r', '7'));
    t.turn = 1;
    removePlayer(t, 'b');
    expect(current(t)).toBe('c');
    removePlayer(t, 'a');
    expect(t.winner).toBe('c');
  });
});
