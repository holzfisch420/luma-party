import { describe, expect, it } from 'vitest';
import { BUILTIN_MAPS, getBuiltin } from '../src/games/rallye/builtins';
import { RallyeEngine } from '../src/games/rallye/engine';
import { DEFAULT_RALLYE_SETTINGS, parseRallyeSettings, type RallyeSettings } from '../src/games/rallye/game-config';
import { botInput } from '../src/games/rallye/bot';
import { analyze, emptyMap, idx, rallyeMapSchema, withCell, type RallyeMap } from '../src/games/rallye/map';
import { DT, newCar, stepCar, Track } from '../src/games/rallye/physics';
import type { GameContext, GamePlayer } from '../src/server/game-engine/types';

function setup(n: number, settings: Partial<RallyeSettings> = {}) {
  let now = 1_000_000;
  const timers: { at: number; fn: () => void; dead: boolean }[] = [];
  const events: { name: string; payload: any }[] = [];
  let ended: any = null;
  const players: GamePlayer[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatarColor: '#fff', isConnected: true, joinedAt: i, avatar: null }));
  const ctx: GameContext = {
    roomCode: 'TEST',
    gameId: 'rallye',
    services: {} as any,
    getPlayers: () => players,
    getPlayer: (id) => players.find((p) => p.id === id),
    publishState: () => {},
    emit: (name, payload) => events.push({ name, payload }),
    notify: () => {},
    setTimer: (ms, fn) => {
      const t = { at: now + ms, fn, dead: false };
      timers.push(t);
      return { cancel: () => (t.dead = true) };
    },
    now: () => now,
    endGame: (r) => (ended = r),
    log: () => {},
  } as GameContext;
  const engine = new RallyeEngine(ctx, parseRallyeSettings({ ...DEFAULT_RALLYE_SETTINGS, ...settings }));
  const eng = engine as any;
  const advance = (ms: number, each?: () => void) => {
    const end = now + ms;
    for (;;) {
      const next = timers.filter((t) => !t.dead && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = next.at;
      next.dead = true;
      next.fn();
      each?.();
    }
    now = end;
  };
  return { engine, eng, advance, events, ended: () => ended };
}

describe('Mini-Rallye Strecken', () => {
  it('alle eingebauten Strecken sind gültig und fahrbar', () => {
    expect(BUILTIN_MAPS.length).toBeGreaterThanOrEqual(10);
    for (const m of BUILTIN_MAPS) {
      expect(rallyeMapSchema.safeParse(m).success).toBe(true);
      const a = analyze(m);
      expect(a.ok, `${m.id}: ${a.errors.join(', ')}`).toBe(true);
      expect(a.grid.length).toBe(8);
    }
  });

  it('leere Karte ist nicht fahrbar und meldet einen Fehler', () => {
    const a = analyze(emptyMap('M', 'gras'));
    expect(a.ok).toBe(false);
    expect(a.errors.length).toBeGreaterThan(0);
  });

  it('ein Bot fährt auf jeder eingebauten Strecke eine Runde', () => {
    for (const m of BUILTIN_MAPS) {
      const t = new Track(m);
      const g = t.an.grid[0]!;
      const c = newCar(g.x, g.y, g.a, m);
      c.prog = t.prog(g.x, g.y);
      let laps = 0;
      for (let i = 0; i < 60 * 90 && laps < 2; i++) {
        botInput(c, t);
        stepCar(c, t, true, (e) => {
          if (e.t === 'lap') laps = e.lap;
        });
      }
      expect(laps, m.id!).toBeGreaterThanOrEqual(2);
    }
  });

  it('Wasser lässt versinken und setzt aufs letzte sichere Feld zurück', () => {
    const m = getBuiltin('b:ring')!;
    const t = new Track(m);
    // Wasserfeld direkt vor dem Auto
    const g = t.an.grid[0]!;
    let water: RallyeMap = m;
    const fx = Math.round(Math.cos(g.a));
    const fy = Math.round(Math.sin(g.a));
    for (let k = 1; k <= 3; k++) water = withCell(water, Math.floor(g.x) + fx * k, Math.floor(g.y) + fy * k, { tile: 'w' });
    const tw = new Track(water);
    const c = newCar(g.x, g.y, g.a, water);
    const ev: string[] = [];
    for (let i = 0; i < 60 * 4; i++) stepCar(c, tw, true, (e) => ev.push(e.t));
    expect(ev).toContain('sink');
    expect(ev).toContain('respawn');
    expect(water.tiles[c.lastSafe]).not.toBe('w');
    expect(t.map.id).toBe('b:ring');
  });

  it('Sand bremst', () => {
    const m = getBuiltin('b:ring')!;
    const t = new Track(m);
    const g = t.an.grid[0]!;
    const c = newCar(g.x, g.y, g.a, m);
    for (let i = 0; i < 90; i++) stepCar(c, t, true, () => {});
    const road = Math.hypot(c.vx, c.vy);
    let sandy = m;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.tiles[idx(m, x, y)] === 'r') sandy = withCell(sandy, x, y, { tile: 's' });
    const ts = new Track(sandy);
    const c2 = newCar(g.x, g.y, g.a, sandy);
    for (let i = 0; i < 90; i++) stepCar(c2, ts, true, () => {});
    expect(Math.hypot(c2.vx, c2.vy)).toBeLessThan(road * 0.7);
    expect(DT).toBeCloseTo(1 / 60);
  });
});

describe('Mini-Rallye Engine', () => {
  it('ganzes Rennen mit Bots bis zum Spielende', () => {
    const s = setup(3, { races: 2, maps: ['b:kurz', 'b:ring'] });
    s.engine.start();
    expect(s.engine.getPublicState().phase).toBe('intro');
    let guard = 0;
    while (!s.ended() && guard++ < 20_000) {
      s.advance(50, () => {
        for (const r of s.eng.racers.values()) if (r.car) botInput(r.car, s.eng.track);
      });
    }
    const end = s.ended();
    expect(end).toBeTruthy();
    const total = Object.values(end.scores as Record<string, number>).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(0);
    expect(s.events.some((e) => e.name === 'frame')).toBe(true);
    // alle haben das Ziel erreicht
    const st = s.engine.getPublicState();
    expect(st.race).toBe(2);
  });

  it('Eingaben und Rückstellung werden angenommen', () => {
    const s = setup(1, { races: 1, maps: ['b:ring'] });
    s.engine.start();
    s.advance(7000);
    expect(s.engine.getPublicState().phase).toBe('race');
    s.engine.handleAction('p0', 'input', { l: true, r: false });
    const r = s.eng.racers.get('p0');
    expect(r.car.left).toBe(true);
    s.engine.handleAction('p0', 'respawn', {});
    expect(r.car.ghostT).toBeGreaterThan(0);
    expect(s.engine.getPrivateState('p0')?.inRace).toBe(true);
  });

  it('ungültige Streckenwahl fällt auf eingebaute zurück, Entwurf wird gefahren', () => {
    const s = setup(1, { maps: ['c:gibtsnicht'] });
    s.engine.start();
    expect(s.engine.getPublicState().map.id).toBe(BUILTIN_MAPS[0]!.id);
    const draft = { ...getBuiltin('b:kurz')!, id: undefined, name: 'Mein Entwurf' };
    const s2 = setup(1, { maps: ['draft'], draft });
    s2.engine.start();
    expect(s2.engine.getPublicState().map.name).toBe('Mein Entwurf');
  });
});

describe('Mini-Rallye Streckenspeicher', () => {
  it('speichert, listet pro Besitzer, aktualisiert und löscht', async () => {
    const { MemoryDocumentStore } = await import('../src/server/storage/document-store');
    const { RallyeMapStore, RallyeMapError } = await import('../src/server/storage/rallye-map-store');
    const store = new RallyeMapStore(new MemoryDocumentStore());
    await store.load();
    const base = { ...getBuiltin('b:kurz')!, id: undefined, name: '  Meine   Bahn ' };
    const saved = await store.save(base, 'ownerA_123456789012');
    expect(saved.id).toMatch(/^c:/);
    expect(saved.name).toBe('Meine Bahn');
    expect(store.list('ownerA_123456789012')).toHaveLength(1);
    expect(store.list('ownerB_123456789012')).toHaveLength(0);
    expect(store.list(null)).toHaveLength(1);
    await expect(store.save(emptyMap('S', 'gras'), 'ownerA_123456789012')).rejects.toBeInstanceOf(RallyeMapError);
    await expect(store.save({ ...base, name: 'x' }, 'ownerB_123456789012', saved.id!)).rejects.toBeInstanceOf(RallyeMapError);
    const upd = await store.save({ ...base, name: 'Neu' }, 'ownerA_123456789012', saved.id!);
    expect(upd.name).toBe('Neu');
    expect(store.get(saved.id!)?.name).toBe('Neu');
    await store.remove(saved.id!, 'ownerA_123456789012');
    expect(store.get(saved.id!)).toBeUndefined();
  });
});
