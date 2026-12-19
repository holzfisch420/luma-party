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

describe('Mini-Rallye Schanzen & Extras', () => {
  it('Schanze trägt über Wasser, ohne zu versinken', () => {
    // gerade Strasse mit Wasserlücke, davor eine Schanze
    let m = { ...emptyMap('M', 'gras'), name: 'Sprung' };
    for (let x = 0; x < m.w; x++) for (const y of [6, 7]) m = withCell(m, x, y, { tile: 'r' });
    for (const y of [6, 7]) {
      m = withCell(m, 10, y, { tile: 'j', rot: 1 });
      m = withCell(m, 11, y, { tile: 'w' });
      m = withCell(m, 12, y, { tile: 'w' });
    }
    const t = new Track(m);
    const c = newCar(4.5, 6.5, 0, m);
    const ev: string[] = [];
    let maxH = 0;
    for (let i = 0; i < 60 * 3; i++) {
      stepCar(c, t, true, (e) => ev.push(e.t));
      maxH = Math.max(maxH, c.airT);
    }
    expect(ev).toContain('jump');
    expect(ev).toContain('land');
    expect(ev).not.toContain('sink');
    expect(c.x).toBeGreaterThan(14);
    expect(maxH).toBeGreaterThan(0.3);
  });

  it('Fortschritts-Karte springt über die Lücke einer Schanze', () => {
    for (const id of ['b:schanzen', 'b:krater']) {
      const a = analyze(getBuiltin(id)!);
      expect(a.ok, id).toBe(true);
      expect(a.lapLen).toBeGreaterThan(40);
    }
  });

  it('Kiste gibt ein Extra, Einsatz und Treffer funktionieren', () => {
    const s = setup(2, { races: 1, maps: ['b:ring'], items: true });
    s.engine.start();
    s.advance(7000);
    const [a, b] = [s.eng.racers.get('p0'), s.eng.racers.get('p1')];
    // Kiste unter Auto A
    const m = s.eng.track.map;
    const box = m.tiles.indexOf('i');
    a.car.x = (box % m.w) + 0.5;
    a.car.y = Math.floor(box / m.w) + 0.5;
    s.eng.step();
    expect(a.item).not.toBeNull();
    expect(s.engine.getPrivateState('p0')?.item).toBe(a.item);
    expect(s.engine.getPrivateState('p0')?.itemRollUntil).not.toBeNull();
    // erst nach dem Auswürfeln einsetzbar
    s.engine.handleAction('p0', 'item', {});
    expect(a.item).not.toBeNull();
    s.eng.simMs += 2000;
    // Schild schützt vor der Schockwelle
    a.item = 'shock';
    b.car.x = a.car.x + 1;
    b.car.y = a.car.y;
    b.car.shieldT = 5;
    s.engine.handleAction('p0', 'item', {});
    expect(a.item).toBeNull();
    expect(b.car.shieldT).toBe(0);
    expect(b.car.spinT).toBe(0);
    // ohne Schild dreht es
    a.item = 'shock';
    s.engine.handleAction('p0', 'item', {});
    expect(b.car.spinT).toBeGreaterThan(0);
    // Ölfleck hinter A trifft B
    b.car.spinT = 0;
    a.item = 'oil';
    s.engine.handleAction('p0', 'item', {});
    const oil = s.eng.oils[0];
    expect(oil).toBeTruthy();
    b.car.x = oil.x;
    b.car.y = oil.y;
    b.car.vx = b.car.vy = 0;
    s.eng.step();
    expect(b.car.spinT).toBeGreaterThan(0);
    expect(s.eng.oils).toHaveLength(0);
    // Frames enthalten den Welt-Zustand
    s.eng.emitFrame();
    const last = s.events.filter((e) => e.name === 'frame').at(-1)!.payload;
    expect(last.w.b.length).toBeGreaterThan(0);
  });

  it('Zielrakete jagt das Auto davor', () => {
    const s = setup(2, { races: 1, maps: ['b:kurz'], items: true });
    s.engine.start();
    s.advance(7000);
    const [a, b] = [s.eng.racers.get('p0'), s.eng.racers.get('p1')];
    // B liegt vorne
    b.car.prog = a.car.prog + 6;
    b.car.x = a.car.x + 3;
    b.car.y = a.car.y + 0.6;
    b.car.vx = b.car.vy = a.car.vx = a.car.vy = 0;
    a.item = 'rocket';
    a.itemReadyAt = 0;
    s.engine.handleAction('p0', 'item', {});
    expect(s.eng.rockets).toHaveLength(1);
    for (let i = 0; i < 90 && s.eng.rockets.length; i++) {
      b.car.vx = b.car.vy = 0;
      s.eng.step();
    }
    expect(s.eng.rockets).toHaveLength(0);
    expect(b.car.spinT).toBeGreaterThan(0);
  });

  it('Computerfahrer füllen auf, fahren mit und zählen nicht in die Punkte', () => {
    const s = setup(1, { races: 1, maps: ['b:kurz'], cpus: 3, cpuLevel: 'hard' });
    s.engine.start();
    const st = s.engine.getPublicState();
    expect(st.racers).toHaveLength(4);
    expect(st.racers.filter((r) => r.cpu)).toHaveLength(3);
    expect(st.racers.find((r) => r.cpu)?.name).toMatch(/🤖/);
    let guard = 0;
    while (!s.ended() && guard++ < 20_000) s.advance(50, () => botInput(s.eng.racers.get('p0').car, s.eng.track));
    const end = s.ended();
    expect(end).toBeTruthy();
    expect(Object.keys(end.scores)).toEqual(['p0']);
    expect([...s.eng.racers.values()].some((r: any) => r.cpu && r.finishMs !== null)).toBe(true);
  });

  it('volles Feld: neue Person ersetzt einen Computerfahrer', () => {
    const s = setup(1, { races: 1, maps: ['b:ring'], cpus: 7 });
    s.engine.start();
    expect(s.engine.getPublicState().racers).toHaveLength(8);
    s.engine.onPlayerJoined({ id: 'neu', name: 'Neu', avatarColor: '#fff', isConnected: true, joinedAt: 9, avatar: null } as GamePlayer);
    const st = s.engine.getPublicState();
    expect(st.racers).toHaveLength(8);
    expect(st.racers.find((r) => r.playerId === 'neu')?.slot).toBeGreaterThanOrEqual(0);
  });

  it('Rundenrekorde werden pro Strecken-Inhalt gespeichert', async () => {
    const { MemoryDocumentStore } = await import('../src/server/storage/document-store');
    const { RallyeRecordStore } = await import('../src/server/storage/rallye-record-store');
    const { mapKey } = await import('../src/games/rallye/map');
    const doc = new MemoryDocumentStore();
    const rec = new RallyeRecordStore(doc);
    const m = getBuiltin('b:ring')!;
    const k = mapKey(m);
    expect(mapKey(withCell(m, 0, 0, { obj: 'B' }))).not.toBe(k);
    expect(rec.submit(k, 12_000, 'Anna')).toBe(true);
    expect(rec.submit(k, 13_000, 'Ben')).toBe(false);
    expect(rec.submit(k, 11_000, 'Ben')).toBe(true);
    expect(rec.get(k)).toEqual({ ms: 11_000, name: 'Ben' });
    await new Promise((r) => setTimeout(r, 0));
    const rec2 = new RallyeRecordStore(doc);
    await rec2.load();
    expect(rec2.get(k)?.name).toBe('Ben');
  });
});

describe('Mini-Rallye K.O.-Modus', () => {
  it('bei jeder Runde der Spitze fliegt das letzte Auto raus, bis eins übrig ist', () => {
    const s = setup(1, { races: 1, maps: ['b:kurz'], mode: 'ko', cpus: 3, items: false });
    s.engine.start();
    expect(s.engine.getPublicState().mode).toBe('ko');
    let guard = 0;
    while (!s.ended() && guard++ < 20_000) s.advance(50, () => botInput(s.eng.racers.get('p0').car, s.eng.track));
    expect(s.ended()).toBeTruthy();
    const racers = [...s.eng.racers.values()] as any[];
    expect(racers.filter((r) => r.out !== null)).toHaveLength(3);
    expect(racers.filter((r) => r.finishMs !== null)).toHaveLength(1);
    const kos = s.events.filter((e) => e.name === 'frame').flatMap((e) => e.payload.fx).filter((f: any) => f.t === 'ko');
    expect(kos).toHaveLength(3);
    // Punkte: alle bekommen volle Platzpunkte
    expect(racers.map((r) => r.gained).sort((a, b) => b - a)).toEqual([10, 8, 6, 5]);
  });
});
