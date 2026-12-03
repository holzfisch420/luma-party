import { describe, expect, it } from 'vitest';
import { parseWessenSettings } from '../src/games/wessen/game-config';
import { buildPhotoDeck, pointsForGuess, WessenEngine, wessenServerModule } from '../src/games/wessen/game-engine';
import type { GameContext, GamePhoto, GamePlayer } from '../src/server/game-engine/types';

const photo = (id: string, ownerId: string): GamePhoto => ({ id, ownerId, caption: '', url: `/api/photos/T/${id}` });

function setup(n: number, photos: GamePhoto[], overrides = {}) {
  let now = 1_000_000;
  const timers: { at: number; fn: () => void; dead: boolean }[] = [];
  let ended: any = null;
  const players: GamePlayer[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatarColor: '#fff', isConnected: true, joinedAt: i, avatar: null }));
  const ctx: GameContext = {
    roomCode: 'T',
    gameId: 'wessen',
    services: {} as any,
    getPlayers: () => players,
    getPlayer: (id) => players.find((p) => p.id === id),
    getPhotos: () => photos,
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
  const engine = new WessenEngine(ctx, parseWessenSettings({ rounds: 10, seconds: 10, ...overrides }));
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
  const owner = () => (engine as any).current.ownerId as string;
  return { engine, advance, players, owner, pub: () => engine.getPublicState(), priv: (id: string) => engine.getPrivateState(id), ended: () => ended };
}

describe('Wessen Foto?', () => {
  it('mischt die Fotos so, dass sich die Besitzer:innen abwechseln', () => {
    const photos = [photo('a1', 'A'), photo('a2', 'A'), photo('a3', 'A'), photo('b1', 'B'), photo('b2', 'B'), photo('c1', 'C')];
    for (let k = 0; k < 20; k++) {
      const deck = buildPhotoDeck(photos, 10);
      expect(deck).toHaveLength(6);
      for (let i = 1; i < deck.length; i++) expect(deck[i]!.ownerId).not.toBe(deck[i - 1]!.ownerId);
    }
    expect(buildPhotoDeck(photos, 3)).toHaveLength(3);
  });

  it('Punkte: schneller = mehr', () => {
    expect(pointsForGuess(0, 10_000)).toBe(150);
    expect(pointsForGuess(10_000, 10_000)).toBe(100);
    expect(pointsForGuess(5_000, 10_000)).toBe(125);
  });

  it('Runde: Besitzer:in tippt nicht, richtige Tipps punkten, Getäuschte bringen Pokerface-Punkte', () => {
    const t = setup(4, [photo('x', 'p0'), photo('y', 'p1')], { rounds: 3 });
    t.engine.start();
    expect(t.pub().totalRounds).toBe(2);
    t.advance(2500);
    expect(t.pub().phase).toBe('guess');
    const owner = t.owner();
    const others = t.players.map((p) => p.id).filter((id) => id !== owner);
    expect(t.priv(owner).ownPhoto).toBe(true);
    // Besitzer:in und Selbst-Tipps zählen nicht
    t.engine.handleAction(owner, 'vote', { target: others[0] });
    t.engine.handleAction(others[0]!, 'vote', { target: others[0] });
    expect(t.pub().voted).toEqual([]);
    t.engine.handleAction(others[0]!, 'vote', { target: owner });
    t.advance(5000);
    t.engine.handleAction(others[1]!, 'vote', { target: owner });
    t.engine.handleAction(others[2]!, 'vote', { target: others[0] });
    // alle haben getippt → Auflösung
    expect(t.pub().phase).toBe('reveal');
    const r = t.pub().reveal!;
    expect(r.ownerId).toBe(owner);
    expect(r.gained[others[0]!]).toBe(150);
    expect(r.gained[others[1]!]).toBe(125);
    expect(r.gained[others[2]!]).toBeUndefined();
    expect(r.gained[owner]).toBe(25);
    // zweites Foto gehört der anderen Person, danach ist Schluss
    t.advance(6000);
    expect(t.pub().round).toBe(2);
    expect(t.owner()).not.toBe(owner);
    t.advance(2500 + 10_000 + 6000);
    expect(t.ended()).not.toBeNull();
  });

  it('Start braucht drei Personen und Fotos von mindestens zwei', () => {
    const players = ['p0', 'p1', 'p2'].map((id, i) => ({ id, name: id, avatarColor: '#fff', isConnected: true, joinedAt: i, avatar: null }));
    const s = parseWessenSettings({});
    expect(wessenServerModule.canStart!(players.slice(0, 2), s, {} as any, [photo('a', 'p0'), photo('b', 'p1')])).toMatch(/mindestens 3/);
    expect(wessenServerModule.canStart!(players, s, {} as any, [photo('a', 'p0'), photo('b', 'p0')])).toMatch(/zwei Personen/);
    expect(wessenServerModule.canStart!(players, s, {} as any, [photo('a', 'p0'), photo('b', 'p2')])).toBeNull();
  });
});
