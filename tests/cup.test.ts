import { describe, expect, it } from 'vitest';
import { applyCup, cupPointsFor, emptyCup } from '../src/shared/cup';
import { buildResults } from '../src/server/rooms/room';
import type { GamePlayer } from '../src/server/game-engine/types';

const pl = (id: string, name: string): GamePlayer => ({ id, name, avatarColor: '#f00', isConnected: true, joinedAt: 0, avatar: null });
const players = [pl('a', 'Anna'), pl('b', 'Ben'), pl('c', 'Cleo')];
const res = (scores: Record<string, number>, gameId = 'quiz') => buildResults(gameId, players, { scores });

describe('Party-Pokal', () => {
  it('vergibt Punkte nach Platz, geteilte Plätze gleich', () => {
    expect(cupPointsFor(1)).toBe(10);
    expect(cupPointsFor(2)).toBe(7);
    expect(cupPointsFor(9)).toBe(1);
    const cup = applyCup(emptyCup(), res({ a: 5, b: 5, c: 1 }))!;
    expect(cup.games).toBe(1);
    const by = Object.fromEntries(cup.entries.map((e) => [e.name, e]));
    expect(by.Anna!.points).toBe(10);
    expect(by.Ben!.points).toBe(10);
    expect(by.Cleo!.points).toBe(5);
    expect(by.Anna!.rank).toBe(1);
    expect(by.Ben!.rank).toBe(1);
    expect(by.Cleo!.rank).toBe(3);
    expect(by.Anna!.prevRank).toBeNull();
  });

  it('summiert über Spiele, merkt Platzwechsel und Siegesserien', () => {
    let cup = applyCup(emptyCup(), res({ a: 9, b: 5, c: 1 }))!;
    cup = applyCup(cup, res({ c: 9, b: 5, a: 1 }))!;
    cup = applyCup(cup, res({ c: 9, b: 5, a: 1 }))!;
    const by = Object.fromEntries(cup.entries.map((e) => [e.name, e]));
    expect(cup.games).toBe(3);
    expect(by.Cleo!.points).toBe(25);
    expect(by.Cleo!.streak).toBe(2);
    expect(by.Cleo!.rank).toBe(1);
    expect(by.Cleo!.prevRank).toBe(1); // nach Spiel 2 punktgleich mit Anna
    expect(by.Cleo!.delta).toBe(10);
    expect(by.Anna!.streak).toBe(0);
    expect(cup.rounds.map((r) => r.winners)).toEqual([['Anna'], ['Cleo'], ['Cleo']]);
  });

  it('erkennt Personen am Namen wieder und behält Abwesende', () => {
    let cup = applyCup(emptyCup(), res({ a: 9, b: 5, c: 1 }))!;
    const newcomers = [pl('x', 'anna '), pl('b', 'Ben')];
    cup = applyCup(cup, buildResults('quiz', newcomers, { scores: { x: 3, b: 1 } }))!;
    const anna = cup.entries.find((e) => e.key === 'anna')!;
    expect(anna.points).toBe(20);
    expect(anna.games).toBe(2);
    expect(cup.entries.find((e) => e.name === 'Cleo')!.delta).toBe(0);
    expect(cup.entries).toHaveLength(3);
  });

  it('zählt Solo-Runden und Partien ohne Punkte nicht', () => {
    expect(applyCup(emptyCup(), buildResults('quiz', [pl('a', 'Anna')], { scores: { a: 4 } }))).toBeNull();
    expect(applyCup(emptyCup(), res({}))).toBeNull();
  });
});

describe('Party-Pokal bei Duellen', () => {
  it('zählt nur die Mitspielenden, Zuschauende bekommen nichts', () => {
    const r = buildResults('schach', players, { scores: { a: 3, b: 0, c: 0 }, participants: ['a', 'b'] });
    const cup = applyCup(emptyCup(), r)!;
    expect(cup.entries.map((e) => [e.name, e.points])).toEqual([
      ['Anna', 10],
      ['Ben', 7],
    ]);
  });
});

describe('Strafe bei Duellen', () => {
  it('trifft nicht die Zuschauenden', async () => {
    const { penaltyLosers } = await import('../src/components/penalty/Penalty');
    const r = buildResults('schach', players, { scores: { a: 3, b: 0, c: 0 }, participants: ['a', 'b'] });
    expect(penaltyLosers(r)).toEqual(['b']);
  });
});
