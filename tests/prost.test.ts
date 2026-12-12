import { describe, expect, it } from 'vitest';
import { CATEGORIES, NEVER, TRUTH, WHO_WOULD } from '../src/games/prost/content';
import { INTRO_MS, ProstEngine } from '../src/games/prost/engine';
import { DEFAULT_PROST_SETTINGS } from '../src/games/prost/game-config';
import type { ProstKind, ProstSettings } from '../src/games/prost/types';
import type { GameContext, GamePlayer } from '../src/server/game-engine/types';

function setup(n: number, s: Partial<ProstSettings> = {}) {
  let now = 1_000_000;
  const timers: { at: number; fn: () => void; dead: boolean }[] = [];
  let ended: any = null;
  const players: GamePlayer[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatarColor: '#fff', isConnected: true, joinedAt: i, avatar: null }));
  const ctx: GameContext = {
    roomCode: 'T', gameId: 'prost', services: {} as any,
    getPlayers: () => players, getPlayer: (id) => players.find((p) => p.id === id),
    publishState: () => {}, emit: () => {}, notify: () => {},
    setTimer: (ms, fn) => { const t = { at: now + ms, fn, dead: false }; timers.push(t); return { cancel: () => (t.dead = true) }; },
    now: () => now, endGame: (r) => (ended = r), log: () => {},
  };
  const engine = new ProstEngine(ctx, { ...DEFAULT_PROST_SETTINGS, ...s }, () => 0.3);
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const next = timers.filter((t) => !t.dead && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = next.at; next.dead = true; next.fn();
    }
    now = end;
  };
  return { engine, advance, players, ended: () => ended, now: () => now };
}

const only = (k: ProstKind) => ({ kinds: [k] as ProstKind[], rounds: 5 });

describe('Prost!', () => {
  it('hat genug eigene Inhalte ohne Doppelte', () => {
    for (const [a, min] of [[WHO_WOULD, 50], [NEVER, 45], [TRUTH, 30], [CATEGORIES, 35]] as const) {
      expect(a.length).toBeGreaterThanOrEqual(min);
      expect(new Set(a).size).toBe(a.length);
    }
  });

  it('Wer würde eher: meiste Stimmen trinkt, einstimmig doppelt', () => {
    const g = setup(4, { ...only('vote'), intensity: 2 });
    g.engine.start();
    g.advance(INTRO_MS);
    for (const p of g.players) g.engine.handleAction(p.id, 'choose', { value: 'p2' });
    g.advance(1000);
    const r = g.engine.getPublicState().reveal!;
    expect(r.drinks).toEqual([{ id: 'p2', sips: 4, reason: '4 Stimmen' }]);
    expect(g.engine.getPublicState().sips.p2).toBe(4);
  });

  it('Ich hab noch nie: wer „hab ich“ drückt oder nichts sagt, trinkt', () => {
    const g = setup(3, only('never'));
    g.engine.start();
    g.advance(INTRO_MS);
    g.engine.handleAction('p0', 'choose', { value: 'yes' });
    g.engine.handleAction('p1', 'choose', { value: 'no' });
    g.advance(20000);
    const ids = g.engine.getPublicState().reveal!.drinks.map((d) => d.id).sort();
    expect(ids).toEqual(['p0', 'p2']);
  });

  it('Schnellster Finger: zu früh und langsamste trinken', () => {
    const g = setup(3, only('fast'));
    g.engine.start();
    g.advance(INTRO_MS);
    const pub = g.engine.getPublicState();
    expect(pub.goAt).toBeGreaterThan(g.now());
    g.engine.handleAction('p0', 'tap', {});
    g.advance(pub.goAt! - g.now() + 10);
    g.engine.handleAction('p1', 'tap', { rt: 250 });
    g.engine.handleAction('p2', 'tap', { rt: 600 });
    g.advance(1000);
    const d = g.engine.getPublicState().reveal!.drinks;
    expect(d.map((x) => x.id).sort()).toEqual(['p0', 'p2']);
  });

  it('Bombe: nur wer sie hält, gibt weiter; beim Platzen trinkt die haltende Person doppelt', () => {
    const g = setup(3, { ...only('bomb'), intensity: 1 });
    g.engine.start();
    g.advance(INTRO_MS);
    const holder = g.engine.getPublicState().target!;
    const other = g.players.find((p) => p.id !== holder)!.id;
    g.engine.handleAction(other, 'pass', {});
    expect(g.engine.getPublicState().passes).toBe(0);
    g.engine.handleAction(holder, 'pass', {});
    const next = g.engine.getPublicState().target!;
    expect(next).not.toBe(holder);
    g.advance(19000);
    const r = g.engine.getPublicState();
    expect(r.phase).toBe('reveal');
    expect(r.reveal!.drinks).toEqual([{ id: next, sips: 2, reason: 'BUMM!' }]);
  });

  it('spielt alle Runden durch und endet mit Schluck-Rangliste', () => {
    const g = setup(4, { rounds: 12 });
    g.engine.start();
    for (let i = 0; i < 200 && !g.ended(); i++) g.advance(5000);
    expect(g.ended()).toBeTruthy();
    expect(Object.keys(g.ended().scores)).toHaveLength(4);
  });
});
