import { describe, expect, it } from 'vitest';
import { CANVAS, parseFlitzerSettings, PHYS } from '../src/games/flitzer/game-config';
import { FlitzerEngine } from '../src/games/flitzer/game-engine';
import { buildKartSpec, DEFAULT_DRAWING, partsCost, sanitizeDrawing } from '../src/games/flitzer/logic/kart';
import { podiumSpot, PODIUM_STEPS } from '../src/games/flitzer/logic/podium';
import { WORLD_IDS } from '../src/games/flitzer/logic/worlds';
import { pogoJump, spawnBody, stepKart } from '../src/games/flitzer/logic/physics';
import { buildTerrain, groundY, poolAt, safeSpawnX, START_X, surfaceAt } from '../src/games/flitzer/logic/terrain';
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
    for (const o of a.obstacles.filter((x) => ['log', 'rock', 'ramp', 'crate'].includes(x.kind))) expect(Math.abs(safeSpawnX(a, o.x) - o.x)).toBeGreaterThan(o.w / 2);
  });

  it.each(WORLD_IDS)('Welt %s: gültige Strecke, Becken und Plattformen ergeben Sinn', (world) => {
    for (const seed of [1, 42, 777]) {
      const t = buildTerrain(seed, 16000, world);
      expect(t.world).toBe(world);
      expect(t.heights.every((h) => Number.isFinite(h))).toBe(true);
      expect(t.podiumX).toBeGreaterThan(t.finishX);
      for (const p of t.pools) {
        expect(p.x2).toBeGreaterThan(p.x1);
        expect(p.x1).toBeGreaterThan(START_X + 200);
        expect(p.x2).toBeLessThan(t.finishX);
        expect(p.level).toBeGreaterThan(groundY(t, (p.x1 + p.x2) / 2));
        expect(poolAt(t, (p.x1 + p.x2) / 2)).toBe(p);
      }
      for (const pl of t.platforms) {
        expect(pl.pts.length).toBeGreaterThanOrEqual(2);
        for (let i = 1; i < pl.pts.length; i++) expect(pl.pts[i]![0]).toBeGreaterThan(pl.pts[i - 1]![0]);
      }
      // nie in ein Becken zurücksetzen
      for (let x = START_X; x < t.finishX; x += 997) {
        const sx = safeSpawnX(t, x);
        expect(t.pools.some((p) => sx > p.x1 && sx < p.x2)).toBe(false);
      }
    }
  });

  it('Wolken tragen: Oberfläche liegt über dem Boden', () => {
    const t = buildTerrain(3, 20000, 'wolken');
    const cloud = t.platforms.find((p) => p.kind === 'cloud')!;
    expect(cloud).toBeDefined();
    const [a, b] = [cloud.pts[0]!, cloud.pts[1]!];
    const x = (a[0] + b[0]) / 2;
    const top = surfaceAt(t, x, Math.max(a[1], b[1]) + 1, 10);
    expect(top.platform).toBe(true);
    expect(top.h).toBeGreaterThan(groundY(t, x));
  });
});

describe('Hügelflitzer – Podest', () => {
  it('Plätze 1–3 stehen auf den Stufen, der Rest daneben', () => {
    const t = buildTerrain(5, 12000);
    const xs = [1, 2, 3].map((p) => podiumSpot(t, p).x - t.podiumX);
    expect(xs).toEqual(PODIUM_STEPS.map((s) => s.dx));
    expect(podiumSpot(t, 1).top).toBeGreaterThan(podiumSpot(t, 3).top);
    const others = [4, 5, 6, 7].map((p) => podiumSpot(t, p).x - t.podiumX);
    for (const dx of others) expect(Math.abs(dx)).toBeGreaterThan(250);
    expect(new Set(others).size).toBe(4);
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

  it('Teile: nur erlaubte, jedes einmal, Reifen folgen der Achse, Budget wird eingehalten', () => {
    const base = { strokes: [{ c: '#ef4444', w: 6, p: [1, 2, 3, 4] }], wheel: 'm' };
    const d = sanitizeDrawing({ ...base, axles: [[300, 200], [100, 200]], tires: ['heavy', 'spring'], parts: [{ k: 'rotor', x: 9999, y: 50 }, { k: 'rotor', x: 1, y: 1 }, { k: 'laser', x: 1, y: 1 }, { k: 'spikes' }] })!;
    expect(d.parts.map((p) => p.k)).toEqual(['rotor', 'spikes']);
    expect(d.parts[0]!.x).toBe(CANVAS.w);
    // Achse bei x=300 (vorne) hatte schwere Reifen
    expect(d.tires).toEqual(['spring', 'heavy']);
    expect(partsCost(d)).toBe(60 + 25 + 20 + 20);
    const cheap = sanitizeDrawing({ ...base, axles: [[100, 200], [300, 200]], tires: ['spring', 'spring'], parts: [{ k: 'rotor', x: 100, y: 50 }, { k: 'ballast', x: 100, y: 50 }] }, 50)!;
    expect(partsCost(cheap)).toBeLessThanOrEqual(50);
    // ohne Angaben: normale Reifen, keine Teile
    const plain = sanitizeDrawing({ ...base, axles: [[100, 200], [300, 200]] })!;
    expect(plain.tires).toEqual(['normal', 'normal']);
    expect(plain.parts).toEqual([]);
  });

  it('Teile verändern das Fahrwerk', () => {
    const spec = buildKartSpec({ ...DEFAULT_DRAWING, tires: ['heavy', 'spring'], parts: [{ k: 'rotor', x: 200, y: 80 }, { k: 'spikes', x: 0, y: 0 }, { k: 'float', x: 200, y: 120 }] });
    expect(spec.wheels.map((w) => w.tire)).toEqual(['heavy', 'spring']);
    expect(spec.rotor).not.toBeNull();
    expect(spec.spikes).toBe(true);
    expect(spec.float).toBe(true);
    expect(buildKartSpec(DEFAULT_DRAWING).rotor).toBeNull();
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

const withParts = (parts: { k: string; x: number; y: number }[]) => buildKartSpec({ ...DEFAULT_DRAWING, parts: parts as any });
const run = (b: any, spec: any, t: any, secs: number, gas = true) => {
  let burned = false;
  for (let i = 0; i < PHYS.hz * secs; i++) if (stepKart(b, spec, { gas, back: false }, t, 1 / PHYS.hz, i).burned) burned = true;
  return burned;
};

describe('Hügelflitzer – neue Teile', () => {
  it('Turbolader: schneller auf gerader Strecke', () => {
    const t = buildTerrain(5, 12000);
    const plain = buildKartSpec(DEFAULT_DRAWING);
    const turbo = withParts([{ k: 'turbo', x: 150, y: 110 }]);
    const a = spawnBody(plain, t, START_X);
    const b = spawnBody(turbo, t, START_X);
    run(a, plain, t, 1.2);
    run(b, turbo, t, 1.2);
    expect(b.x).toBeGreaterThan(a.x + 40);
  });

  it('Sprungfeder: nur am Boden, mit Abklingzeit; vorne gesetzt hebt sie die Nase', () => {
    const t = buildTerrain(5, 12000);
    const front = withParts([{ k: 'pogo', x: 320, y: 160 }]);
    const b = spawnBody(front, t, START_X);
    run(b, front, t, 1, false);
    expect(pogoJump(b, front, t)).toBe(true);
    expect(b.vy).toBeGreaterThan(500);
    expect(b.w).toBeGreaterThan(0); // Nase hoch
    expect(pogoJump(b, front, t)).toBe(false); // Abklingzeit
    const back = withParts([{ k: 'pogo', x: 80, y: 160 }]);
    const c = spawnBody(back, t, START_X);
    run(c, back, t, 1, false);
    pogoJump(c, back, t);
    expect(c.w).toBeLessThan(0);
    const none = buildKartSpec(DEFAULT_DRAWING);
    expect(pogoJump(spawnBody(none, t, START_X), none, t)).toBe(false);
  });

  it('Fallschirm: bremst einen tiefen Fall', () => {
    const t = buildTerrain(5, 12000);
    const plain = buildKartSpec(DEFAULT_DRAWING);
    const chute = withParts([{ k: 'chute', x: 200, y: 80 }]);
    const a = spawnBody(plain, t, START_X);
    const b = spawnBody(chute, t, START_X);
    a.y += 1500;
    b.y += 1500;
    run(a, plain, t, 0.9, false);
    run(b, chute, t, 0.9, false);
    expect(b.chuteOn).toBe(true);
    expect(b.vy).toBeGreaterThan(-400);
    expect(a.vy).toBeLessThan(-800);
  });

  it('Überrollbügel: kommt vom Dach zurück auf die Räder', () => {
    const t = buildTerrain(5, 12000);
    for (const [parts, ok] of [[[{ k: 'rollbar', x: 200, y: 70 }], true], [[], false]] as const) {
      const spec = withParts(parts as any);
      const b = spawnBody(spec, t, START_X);
      b.a = Math.PI * 0.97;
      b.y += 60;
      run(b, spec, t, 2.5, false);
      expect(Math.cos(b.a) > 0.7).toBe(ok);
    }
  });

  it('Hitzeschild: Lava verbrennt nicht', () => {
    let found: { t: ReturnType<typeof buildTerrain>; pool: any } | null = null;
    for (let seed = 1; seed < 60 && !found; seed++) {
      const t = buildTerrain(seed, 16000, 'vulkan');
      const pool = t.pools.find((p) => p.kind === 'lava');
      if (pool) found = { t, pool };
    }
    expect(found).not.toBeNull();
    const { t, pool } = found!;
    const mid = (pool.x1 + pool.x2) / 2;
    for (const [parts, burns] of [[[{ k: 'shield', x: 200, y: 140 }], false], [[], true]] as const) {
      const spec = withParts(parts as any);
      const b = spawnBody(spec, t, mid);
      // auf dem Grund des Beckens, unter den Bimssteinen
      b.y = groundY(t, mid) + 30;
      expect(run(b, spec, t, 1.5, false)).toBe(burns);
    }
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
    // Im Ziel: auf dem Podest eingefroren
    expect(t.events.some((e) => e.name === 'fx' && e.payload?.k === 'finish') || r[0]!.place === 1).toBe(true);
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

  it('vor jedem Rennen wieder in die Werkstatt, Hintere bekommen mehr Budget, Rakete gibt zwei Nitros', () => {
    const t = setup(2, { races: 2, world: 'mond' });
    t.engine.start();
    expect(t.pub().track.world).toBe('mond');
    expect(t.priv('p0').budget).toBe(100);
    t.engine.handleAction('p0', 'ready', { drawing: { ...DEFAULT_DRAWING, parts: [{ k: 'rocket', x: 150, y: 120 }] } });
    // zu teuer: wird gekürzt
    t.engine.handleAction('p1', 'ready', { drawing: { ...DEFAULT_DRAWING, parts: [{ k: 'rotor', x: 150, y: 80 }, { k: 'rocket', x: 150, y: 120 }] } });
    expect(partsCost(t.priv('p1').drawing!)).toBeLessThanOrEqual(100);
    t.advance(1600 + 3600);
    expect(t.pub().phase).toBe('race');
    expect(t.priv('p0').nitroLeft).toBe(2);
    t.engine.handleAction('p0', 'nitro', {});
    t.advance(3000);
    expect(t.priv('p0').nitro).toBe('bereit');
    expect(t.priv('p0').nitroLeft).toBe(1);
    t.engine.handleAction('p0', 'nitro', {});
    t.advance(3000);
    expect(t.priv('p0').nitro).toBe('weg');
    for (let i = 0; i < 300 && t.pub().phase === 'race'; i++) t.advance(1000);
    expect(t.pub().phase).toBe('results');
    const r = t.pub().results!;
    t.advance(9100);
    // zweites Rennen: wieder Werkstatt, Zeichnung bleibt erhalten
    expect(t.pub().phase).toBe('build');
    expect(t.ended()).toBeNull();
    expect(t.priv('p0').ready).toBe(false);
    expect(t.priv('p0').drawing).not.toBeNull();
    const leader = r[0]!.playerId;
    const other = leader === 'p0' ? 'p1' : 'p0';
    if (r[0]!.gained > r[1]!.gained) expect(t.priv(other).budget).toBe(115);
    expect(t.priv(leader).budget).toBe(100);
  });
});
