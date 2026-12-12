import { describe, expect, it } from 'vitest';
import { cardPoints, findWeis, legalCards, makeDeck, MODES, trickWinner, weisWinner, type JassCard, type Mode } from '../src/games/jass/core';
import { JassEngine } from '../src/games/jass/engine';
import { DEFAULT_JASS_SETTINGS } from '../src/games/jass/game-config';
import type { JassSettings } from '../src/games/jass/types';
import type { GameContext, GamePlayer } from '../src/server/game-engine/types';

const C = (suit: JassCard['suit'], rank: JassCard['rank']): JassCard => ({ id: `${suit}${rank}`, suit, rank });

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function setup(n: number, s: Partial<JassSettings> = {}, seed = 1) {
  let now = 1_000_000;
  const timers: { at: number; fn: () => void; dead: boolean }[] = [];
  let ended: any = null;
  const players: GamePlayer[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatarColor: '#fff', isConnected: true, joinedAt: i, avatar: null }));
  const ctx: GameContext = {
    roomCode: 'T',
    gameId: 'jass',
    services: {} as any,
    getPlayers: () => players,
    getPlayer: (id) => players.find((p) => p.id === id),
    publishState: () => {},
    emit: () => {},
    notify: () => {},
    setTimer: (ms, fn) => {
      const t = { at: now + ms, fn, dead: false };
      timers.push(t);
      return { cancel: () => (t.dead = true) };
    },
    now: () => now,
    endGame: (r) => (ended = r),
    log: () => {},
  };
  const engine = new JassEngine(ctx, { ...DEFAULT_JASS_SETTINGS, ...s }, rng(seed));
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const next = timers.filter((t) => !t.dead && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = next.at;
      next.dead = true;
      next.fn();
    }
    now = end;
  };
  return { engine, advance, players, ended: () => ended };
}

describe('Jass – Regeln', () => {
  it('jede Spielart hat 152 Kartenpunkte (+5 letzter Stich = 157)', () => {
    for (const m of MODES) expect(makeDeck().reduce((s, c) => s + cardPoints(c, m), 0)).toBe(152);
  });

  it('Buur sticht Nell sticht Trumpf-Ass; Trumpf sticht Farbe', () => {
    const m: Mode = 'rosen';
    expect(trickWinner([{ seat: 0, card: C('rosen', 'A') }, { seat: 1, card: C('rosen', '9') }, { seat: 2, card: C('rosen', 'U') }, { seat: 3, card: C('rosen', 'K') }], m)).toBe(2);
    expect(trickWinner([{ seat: 0, card: C('eicheln', 'A') }, { seat: 1, card: C('rosen', '6') }, { seat: 2, card: C('eicheln', 'K') }, { seat: 3, card: C('schellen', 'A') }], m)).toBe(1);
    expect(trickWinner([{ seat: 0, card: C('eicheln', '6') }, { seat: 1, card: C('eicheln', 'A') }, { seat: 2, card: C('schellen', 'A') }, { seat: 3, card: C('eicheln', '7') }], 'unde')).toBe(0);
    expect(trickWinner([{ seat: 0, card: C('eicheln', '6') }, { seat: 1, card: C('eicheln', 'A') }, { seat: 2, card: C('schellen', 'A') }, { seat: 3, card: C('eicheln', '7') }], 'obe')).toBe(1);
  });

  it('bedienen oder stechen, kein Untertrumpfen, Buur-Ausnahme', () => {
    const m: Mode = 'rosen';
    const hand = [C('eicheln', '7'), C('rosen', '6'), C('schellen', 'A')];
    // Eicheln angespielt: Eicheln oder Trumpf
    expect(legalCards(hand, [{ seat: 0, card: C('eicheln', 'K') }], m).map((c) => c.id).sort()).toEqual(['eicheln7', 'rosen6']);
    // Schilten angespielt (fehlt), Rosen-König schon gestochen: Rosen 6 wäre Untertrumpfen
    expect(legalCards(hand, [{ seat: 0, card: C('schilten', 'K') }, { seat: 1, card: C('rosen', 'K') }], m).map((c) => c.id).sort()).toEqual(['eicheln7', 'schellenA']);
    // nur noch Trumpf in der Hand: untertrumpfen erlaubt
    expect(legalCards([C('rosen', '6')], [{ seat: 0, card: C('schilten', 'K') }, { seat: 1, card: C('rosen', 'K') }], m)).toHaveLength(1);
    // Trumpf angespielt, einziger Trumpf ist der Buur: freie Wahl
    const h2 = [C('rosen', 'U'), C('eicheln', '7')];
    expect(legalCards(h2, [{ seat: 0, card: C('rosen', 'A') }], m)).toHaveLength(2);
    expect(legalCards([C('rosen', '6'), C('eicheln', '7')], [{ seat: 0, card: C('rosen', 'A') }], m).map((c) => c.id)).toEqual(['rosen6']);
    // Obenabe: nur bedienen
    expect(legalCards(hand, [{ seat: 0, card: C('eicheln', 'K') }], 'obe').map((c) => c.id)).toEqual(['eicheln7']);
  });

  it('Weis: Dreiblatt, Vierblatt, vier Buure und Vergleich', () => {
    const h = [C('rosen', '6'), C('rosen', '7'), C('rosen', '8'), C('eicheln', 'U'), C('rosen', 'U'), C('schellen', 'U'), C('schilten', 'U'), C('eicheln', '9'), C('eicheln', '10')];
    const w = findWeis(h, 0, 'obe');
    expect(w.map((x) => x.points).sort((a, b) => a - b)).toEqual([20, 20, 200]);
    const other = findWeis([C('schellen', '9'), C('schellen', '10'), C('schellen', 'U'), C('schellen', 'O')], 1, 'obe');
    expect(other[0]!.points).toBe(50);
    expect(weisWinner([...w, ...other], 0)).toBe(0);
    expect(weisWinner(other, 0)).toBe(1);
  });
});

describe('Jass – Engine', () => {
  for (const n of [2, 3, 4]) {
    it(`${n} Personen + Computer spielen einen ganzen Jass bis zum Ziel`, () => {
      const g = setup(n, { target: 600, turnSeconds: 5 }, n * 7);
      g.engine.start();
      const pub = g.engine.getPublicState();
      expect(pub.seats.filter((s) => s.bot)).toHaveLength(4 - n);
      let hands = 0;
      let lastHand = 0;
      for (let i = 0; i < 4000 && !g.ended(); i++) {
        g.advance(1000);
        const p = g.engine.getPublicState();
        if (p.phase === 'handEnd' && p.handNo !== lastHand) {
          lastHand = p.handNo;
          hands++;
          const r = p.handResult!;
          // ohne Multiplikator: 157 (Match 257) + Bonus
          const base = r.gained[0] + r.gained[1] - p.bonus[0] - p.bonus[1];
          expect(base).toBe(r.match === null ? 157 : 257);
        }
      }
      expect(g.ended()).toBeTruthy();
      expect(hands).toBeGreaterThanOrEqual(2);
      const s = g.ended().scores;
      expect(Object.keys(s)).toHaveLength(n);
    });
  }

  it('Schieben gibt die Wahl an die Partnerin; Spielende Person spielt aus', () => {
    const g = setup(4, { turnSeconds: 0 });
    g.engine.start();
    const p = g.engine.getPublicState();
    const d = p.declarer;
    const me = `p${d}`;
    expect(g.engine.getPrivateState(me)!.canPush).toBe(true);
    g.engine.handleAction(me, 'push', {});
    expect(g.engine.getPublicState().chooser).toBe((d + 2) % 4);
    expect(g.engine.getPrivateState(`p${(d + 2) % 4}`)!.canPush).toBe(false);
    g.engine.handleAction(`p${(d + 2) % 4}`, 'choose', { mode: 'obe' });
    const q = g.engine.getPublicState();
    expect(q.mode).toBe('obe');
    expect(q.turn).toBe(d);
    // illegale Karte wird abgelehnt
    const priv = g.engine.getPrivateState(me)!;
    g.engine.handleAction(me, 'play', { cardId: priv.legal[0] });
    expect(g.engine.getPublicState().trick).toHaveLength(1);
  });

  it('wer geht, wird durch einen Computer ersetzt', () => {
    const g = setup(4, { turnSeconds: 0 });
    g.engine.start();
    g.engine.onPlayerLeft!(g.players[1]!);
    expect(g.engine.getPublicState().seats[1]!.bot).toBe(true);
  });
});
