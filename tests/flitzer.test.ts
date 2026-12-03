import { describe, expect, it } from 'vitest';
import { CANVAS, parseFlitzerSettings, PHYS } from '../src/games/flitzer/game-config';
import { FlitzerEngine } from '../src/games/flitzer/game-engine';
import { buildKartSpec, DEFAULT_DRAWING, sanitizeDrawing } from '../src/games/flitzer/logic/kart';
import { spawnBody, stepKart } from '../src/games/flitzer/logic/physics';
import { buildTerrain, groundY, safeSpawnX, START_X } from '../src/games/flitzer/logic/terrain';
import type { GameContext, GamePlayer } from '../src/server/game-engine/types';

describe('Hügelflitzer – Strecke', () => {
  it('ist aus dem Seed reproduzierbar, endlich und hat Hindernisse', () => {
    const a = buildTerrain(1234, 20000);
    const b = buildTerrain(1234, 20000);
    expect(Array.from(a.heights)).toEqual(Array.from(b.heights));
    expect(a.heights.every((h) => Number.isFinite(h))).toBe(true);
    expect(a.obstacles.length).toBeGreaterThan(5);
    expect(a.finishX).toBeGreaterThan(19000);
    expect(buildTerrain(99, 20000).heights[2000]).not.toBe(a.heights[2000]);
    // Start ist flach
    expect(groundY(a, START_X)).toBeCloseTo(groundY(a, START_X + 200), 3);
    // Wiedereinsetzen nie direkt auf einem Hindernis
    for (const o of a.obstacles.filter((x) => x.kind !== 'mud')) expect(Math.abs(safeSpawnX(a, o.x) - o.x)).toBeGreaterThan(o.w / 2);
  });
});

describe('Hügelflitzer – Zeichnung', () => {
  it('prüft Eingaben: Achsen nötig, Koordinaten begrenzt, nur erlaubte Farben', () => {
    expect(sanitizeDrawing({ strokes: [{ c: '#ef4444', w: 6, p: [1, 2, 3, 4] }], axles: [[10, 10]], wheel: 'm' })).toBeNull();
    expect(sanitizeDrawing({ strokes: [], axles: [[10, 10], [200, 10]] })).toBeNull();
    const d = sanitizeDrawing({ strokes: [{ c: 'javascript:alert(1)', w: 99, p: [-50, 20, 9999, 30, 'x', 5] }], axles: [[300, 200], [100, 200]], wheel: 'gross' })!;
    expect(d.strokes[0]!.c).toBe('#ef4444');
    expect(d.strokes[0]!.w).toBe(16);
    expect(d.strokes[0]!.p).toEqual([0, 20, CANVAS.w, 30]);
    expect(d.wheel).toBe('m');
    // Achsen sortiert (hinten zuerst)
    expect(d.axles[0]![0]).toBe(100);
    // zu nah beieinander → auseinandergeschoben
    const close = sanitizeDrawing({ strokes: [{ c: '#ef4444', w: 6, p: [1, 2, 3, 4] }], axles: [[200, 200], [205, 200]] })!;
    expect(close.axles[1]![0] - close.axles[0]![0]).toBeGreaterThanOrEqual(49);
  });
});

describe('Hügelflitzer – Physik', () => {
  it('Standard-Kart steht ruhig auf den Rädern und fährt mit Gas los', () => {
    const t = buildTerrain(5, 12000);
    const spec = buildKartSpec(DEFAULT_DRAWING);
    const b = spawnBody(spec, t, START_X);
    for (let i = 0; i < PHYS.hz; i++) stepKart(b, spec, { gas: false, back: false }, t, 1 / PHYS.hz);
    expect(b.groundedWheels).toBe(2);
    expect(Math.abs(b.a)).toBeLessThan(0.05);
    expect(Math.abs(b.vx)).toBeLessThan(5);
    for (let i = 0; i < PHYS.hz * 1.5; i++) stepKart(b, spec, { gas: true, back: false }, t, 1 / PHYS.hz);
    expect(b.x).toBeGreaterThan(START_X + 400);
    const x = b.x;
    for (let i = 0; i < PHYS.hz * 3; i++) stepKart(b, spec, { gas: false, back: true }, t, 1 / PHYS.hz);
    expect(b.x).toBeLessThan(x + 400);
    expect(b.vx).toBeLessThan(0);
  });
});

function setup(n: number, overrides = {}) {
  let now = 1_000_000;
  const timers: { at: number; fn: () => void; dead: boolean }[] = [];
  let ended: any = null;
  const events: { name: string; payload: any; target: any }[] = [];
  const players: GamePlayer[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatarColor: '#fff', isConnected: true, joinedAt: i, avatar: null }));
  const ctx: GameContext = {
    roomCode: 'T',
    gameId: 'flitzer',
    services: {} as any,
    getPlayers: () => players,
    getPlayer: (id) => players.find((p) => p.id === id),
    publishState: () => {},
    emit: (name, payload, target) => events.push({ name, payload, target }),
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
  const engine = new FlitzerEngine(ctx, parseFlitzerSettings({ races: 1, length: 'kurz', buildSeconds: 60, ...overrides }));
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
  return { engine, advance, events, players, pub: () => engine.getPublicState(), priv: (id: string) => engine.getPrivateState(id), ended: () => ended };
}

describe('Hügelflitzer – Ablauf', () => {
  it('Werkstatt → alle fertig → Countdown → Rennen → Ziel → Punkte', () => {
    const t = setup(2);
    t.engine.start();
    expect(t.pub().phase).toBe('build');
    // Vorschau geht an den Fernseher
    t.engine.handleAction('p0', 'draw', { drawing: { strokes: DEFAULT_DRAWING.strokes, axles: [], wheel: 'm' } });
    expect(t.events.some((e) => e.name === 'kart' && e.target?.to === 'host' && !e.payload.ready)).toBe(true);
    // ungültig → nicht fertig
    t.engine.handleAction('p0', 'ready', { drawing: { strokes: [], axles: [] } });
    expect(t.priv('p0').ready).toBe(false);
    t.engine.handleAction('p0', 'ready', { drawing: DEFAULT_DRAWING });
    t.engine.handleAction('p1', 'ready', { drawing: { ...DEFAULT_DRAWING, wheel: 'l' } });
    expect(t.pub().ready).toEqual(['p0', 'p1']);
    t.advance(1600);
    expect(t.pub().phase).toBe('countdown');
    expect(t.pub().racers).toEqual(['p0', 'p1']);
    // Gas während des Countdowns bewegt nichts
    t.engine.handleAction('p0', 'input', { g: true });
    t.engine.handleAction('p1', 'input', { g: true });
    t.advance(3600);
    expect(t.pub().phase).toBe('race');
    // Nitro nur einmal
    t.engine.handleAction('p0', 'nitro', {});
    expect(t.priv('p0').nitro).toBe('aktiv');
    t.advance(3000);
    expect(t.priv('p0').nitro).toBe('weg');
    expect(t.pub().nitroUsed).toEqual(['p0']);
    expect(t.events.some((e) => e.name === 'frame')).toBe(true);
    // bis ins Ziel fahren
    for (let i = 0; i < 240 && t.pub().phase === 'race'; i++) t.advance(1000);
    const r = t.pub().results!;
    expect(r).toHaveLength(2);
    // die erste Person kommt sicher an, die zweite hat danach noch 25 s Zeit
    expect(r[0]!.timeMs).not.toBeNull();
    expect(r[0]!.gained).toBe(10);
    expect(r[1]!.gained).toBe(r[1]!.timeMs === null ? 0 : 8);
    expect(r[1]!.progress).toBeGreaterThan(0.5);
    t.advance(9000);
    expect(t.ended()).not.toBeNull();
    expect(t.ended().scores.p0 + t.ended().scores.p1).toBe(10 + r[1]!.gained);
  });

  it('wer nicht fertig zeichnet, fährt mit dem Standard-Kart', () => {
    const t = setup(2, { buildSeconds: 30 });
    t.engine.start();
    t.engine.handleAction('p0', 'ready', { drawing: DEFAULT_DRAWING });
    t.advance(30_100);
    expect(t.pub().phase).toBe('countdown');
    expect(t.pub().racers).toEqual(['p0', 'p1']);
    expect(t.events.some((e) => e.name === 'kart' && e.payload.playerId === 'p1' && e.payload.ready)).toBe(true);
  });
});
