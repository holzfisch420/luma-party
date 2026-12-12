import { describe, expect, it } from 'vitest';
import { parseWurfSettings, SCORE, TIMING } from '../src/games/wurf/game-config';
import { WurfEngine } from '../src/games/wurf/game-engine';
import type { GameContext, GamePlayer } from '../src/server/game-engine/types';

function setup(n: number, overrides = {}) {
  let now = 1_000_000;
  const timers: { at: number; fn: () => void; dead: boolean }[] = [];
  let ended: any = null;
  const emits: { name: string; payload: any; target: any }[] = [];
  const players: GamePlayer[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatarColor: '#fff', isConnected: true, joinedAt: i, avatar: null }));
  const ctx: GameContext = {
    roomCode: 'T',
    gameId: 'wurfgewitter',
    services: {} as any,
    getPlayers: () => players,
    getPlayer: (id) => players.find((p) => p.id === id),
    publishState: () => {},
    emit: (name, payload, target) => emits.push({ name, payload, target }),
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
  const engine = new WurfEngine(ctx, parseWurfSettings(overrides));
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
  return { engine, advance, players, emits, pub: () => engine.getPublicState(), ended: () => ended };
}

describe('Wurfgewitter – Ablauf', () => {
  it('Charakterauswahl: wählen, bereit, Runde startet mit allen auf dem Feld', () => {
    const t = setup(3);
    t.engine.start();
    expect(t.pub().phase).toBe('select');
    t.engine.handleAction('p0', 'pick', { charId: 'pia' });
    t.engine.handleAction('p0', 'pick', { charId: 'gibtsnicht' });
    expect(t.pub().picks.p0).toBe('pia');
    // bereit nur mit Auswahl
    t.engine.handleAction('p1', 'ready', {});
    expect(t.pub().ready).not.toContain('p1');
    t.engine.handleAction('p1', 'pick', { charId: 'bumm' });
    t.engine.handleAction('p2', 'pick', { charId: 'pia' }); // doppelt erlaubt
    for (const id of ['p0', 'p1', 'p2']) t.engine.handleAction(id, 'ready', {});
    const p = t.pub();
    expect(p.phase).toBe('intro');
    expect(p.round).toBe(1);
    expect(Object.keys(p.fighters).sort()).toEqual(['p0', 'p1', 'p2']);
    for (const f of Object.values(p.fighters)) expect(f.hp).toBe(100);
  });

  it('Auswahl-Zeit läuft ab: zufällige Charaktere', () => {
    const t = setup(2);
    t.engine.start();
    t.advance(TIMING.selectSeconds * 1000);
    expect(t.pub().phase).toBe('intro');
    expect(Object.keys(t.pub().picks)).toHaveLength(2);
  });

  it('Zielen nur am Zug, Ziel geht an den Fernseher, Wurf erzeugt Wiedergabe und nächster Zug', () => {
    const t = setup(2, { aimSeconds: 10 });
    t.engine.start();
    t.advance(TIMING.selectSeconds * 1000 + TIMING.introSeconds * 1000);
    const p = t.pub();
    expect(p.phase).toBe('aim');
    const me = p.turn!;
    const other = me === 'p0' ? 'p1' : 'p0';
    t.engine.handleAction(other, 'aim', { angle: 1, power: 0.5 });
    expect(t.emits).toHaveLength(0);
    t.engine.handleAction(me, 'aim', { angle: 0.7, power: 0.6 });
    expect(t.emits.at(-1)).toMatchObject({ payload: { id: me, angle: 0.7, power: 0.6 }, target: { to: 'host' } });
    t.engine.handleAction(me, 'fire', { angle: 0.7, power: 0.6 });
    const s = t.pub();
    expect(s.phase).toBe('shot');
    expect(s.replay!.shooter).toBe(me);
    expect(s.replay!.projectiles.length).toBeGreaterThan(0);
    t.advance((s.replay!.duration + 0.2) * 1000);
    expect(t.pub().phase === 'aim' || t.pub().phase === 'roundEnd').toBe(true);
    if (t.pub().phase === 'aim') expect(t.pub().turn).toBe(other);
  });

  it('Fähigkeit: einmal pro Runde bewegen, danach ist dieselbe Person weiter dran', () => {
    const t = setup(2, { aimSeconds: 12 });
    t.engine.start();
    t.advance((TIMING.selectSeconds + TIMING.introSeconds) * 1000);
    const me = t.pub().turn!;
    t.engine.handleAction(me, 'aim', { angle: 1.2, power: 0.5, mode: 'move' });
    expect(t.emits.at(-1)).toMatchObject({ payload: { id: me, mode: 'move' } });
    t.engine.handleAction(me, 'fire', { angle: 1.2, power: 0.5, mode: 'move' });
    let s = t.pub();
    expect(s.phase).toBe('shot');
    expect(s.replay!.move).toBeTruthy();
    expect(s.moveUsed).toContain(me);
    // bis zum Ende der Wiedergabe
    t.advance(Math.max(0, s.phaseEndsAt! - (s.replay!.startedAt - 150)) + 10);
    s = t.pub();
    if (s.phase !== 'aim') return; // (sehr selten: ins Wasser gefallen)
    expect(s.turn).toBe(me);
    // zweites Mal: wird zum normalen Wurf
    t.engine.handleAction(me, 'fire', { angle: 1.2, power: 0.5, mode: 'move' });
    expect(t.pub().replay!.move).toBeUndefined();
    expect(t.pub().replay!.projectiles.length).toBeGreaterThan(0);
  });

  it('Zeit abgelaufen: mit letzter Zielrichtung werfen, ohne Zielen aussetzen', () => {
    const t = setup(2, { aimSeconds: 10 });
    t.engine.start();
    t.advance((TIMING.selectSeconds + TIMING.introSeconds) * 1000);
    const first = t.pub().turn!;
    t.advance(10_000);
    expect(t.pub().phase).toBe('aim');
    expect(t.pub().turn).not.toBe(first);
    const second = t.pub().turn!;
    t.engine.handleAction(second, 'aim', { angle: 2.2, power: 0.5 });
    t.advance(10_000);
    expect(t.pub().phase).toBe('shot');
  });

  it('ganze Partie: Runden enden, Sieg + Abschüsse geben Punkte, Spiel endet', () => {
    const t = setup(3, { rounds: 2, aimSeconds: 8, hp: 50 });
    t.engine.start();
    for (const id of ['p0', 'p1', 'p2']) {
      t.engine.handleAction(id, 'pick', { charId: 'bumm' });
      t.engine.handleAction(id, 'ready', {});
    }
    let guard = 0;
    const winners: (string | null)[] = [];
    while (!t.ended() && guard++ < 2000) {
      const p = t.pub();
      if (p.phase === 'aim' && p.turn) {
        // grob auf die nächste Person zielen
        const me = p.fighters[p.turn]!;
        const target = Object.entries(p.fighters).find(([id, f]) => id !== p.turn && f.alive)?.[1];
        const dir = target && target.x < me.x ? Math.PI - 0.8 : 0.8;
        const dist = target ? Math.abs(target.x - me.x) : 400;
        t.engine.handleAction(p.turn, 'fire', { angle: dir, power: Math.min(1, 0.2 + dist / 1500 + Math.random() * 0.15) });
      } else if (p.phase === 'roundEnd') {
        winners.push(p.roundWinner);
        t.advance(TIMING.roundEndSeconds * 1000);
      } else t.advance(500);
    }
    expect(t.ended()).not.toBeNull();
    expect(winners).toHaveLength(2);
    const total = Object.values(t.ended().scores as Record<string, number>).reduce((a, b) => a + b, 0);
    const roundWins = winners.filter(Boolean).length;
    expect(total).toBeGreaterThanOrEqual(roundWins * SCORE.win);
  });

  it('Sudden Death: das Wasser steigt, irgendwann ist die Runde vorbei', () => {
    const t = setup(2, { rounds: 1, aimSeconds: 8 });
    t.engine.start();
    t.advance(TIMING.selectSeconds * 1000);
    let guard = 0;
    while (!t.ended() && guard++ < 3000) t.advance(1000); // niemand wirft
    expect(t.ended()).not.toBeNull();
  });

  it('wer geht, verschwindet; mit nur einer Person endet das Spiel', () => {
    const t = setup(3);
    t.engine.start();
    t.advance((TIMING.selectSeconds + TIMING.introSeconds) * 1000);
    const turn = t.pub().turn!;
    t.engine.onPlayerLeft(t.players.find((p) => p.id === turn)!);
    expect(t.pub().fighters[turn]).toBeUndefined();
    expect(t.pub().turn).not.toBe(turn);
    expect(t.pub().phase).toBe('aim');
    const rest = Object.keys(t.pub().fighters);
    t.engine.onPlayerLeft(t.players.find((p) => p.id === rest[0])!);
    expect(t.ended()).not.toBeNull();
  });
});
