import { describe, expect, it } from 'vitest';
import { CHARACTERS, MOVES, WEAPONS, type MoveKind, type WeaponKind } from '../src/games/wurf/characters';
import { GRID, KILLCAM, killMoments, PHYS, replayClock, replayRealDuration, WORLD } from '../src/games/wurf/game-config';
import { handPos, previewPath, simulateShot } from '../src/games/wurf/logic/sim';
import { generateTerrain, MAP_SHAPES, spawnPoints, Terrain } from '../src/games/wurf/logic/terrain';
import type { Fighter } from '../src/games/wurf/types';

/** flacher Boden ab y */
function flat(y = 500) {
  const t = new Terrain();
  for (let cy = Math.floor(y / WORLD.cell); cy < GRID.h; cy++) for (let cx = 0; cx < GRID.w; cx++) t.setCell(cx, cy, 1);
  return t;
}
const fighter = (x: number, y = 500, facing: 1 | -1 = 1): Fighter => ({ x, y, hp: 100, alive: true, frozen: false, facing });

/** Winkel/Stärke suchen, die die Zielperson direkt trifft */
function aimAt(terrain: Terrain, a: Fighter, b: Fighter, weapon: WeaponKind) {
  for (let power = 0.3; power <= 1; power += 0.02)
    for (let deg = 10; deg <= 75; deg += 1) {
      const r = simulateShot({ terrain: terrain.clone(), fighters: { a, b }, water: PHYS.water, shooter: 'a', weapon, angle: (deg * Math.PI) / 180, power, seed: 1 });
      if (r.events.some((e) => e.type === 'hit' && e.id === 'b')) return { r, deg, power };
    }
  return null;
}

describe('Wurfgewitter – Gelände', () => {
  it('ist deterministisch, Löcher stanzen Zellen aus', () => {
    const a = generateTerrain(42, 'huegel');
    const b = generateTerrain(42, 'huegel');
    expect(Buffer.from(a.cells).equals(Buffer.from(b.cells))).toBe(true);
    const y = a.surfaceY(800)!;
    expect(a.solid(800, y + 20)).toBe(true);
    a.carve(800, y + 20, 30);
    expect(a.solid(800, y + 20)).toBe(false);
    const c = generateTerrain(42, 'huegel');
    c.applyHoles([800, y + 20, 30]);
    expect(Buffer.from(a.cells).equals(Buffer.from(c.cells))).toBe(true);
  });

  it('jede Kartenform hat Platz für 8 Leute mit Boden und Abstand', () => {
    for (const shape of MAP_SHAPES)
      for (let seed = 1; seed <= 12; seed++) {
        const t = generateTerrain(seed * 977, shape);
        const pts = spawnPoints(t, 8, seed);
        expect(pts, `${shape} ${seed}`).toHaveLength(8);
        for (const p of pts) {
          expect(t.solid(p.x, p.y + 4), `${shape} ${seed}`).toBe(true);
          expect(t.solid(p.x, p.y - 30), `${shape} ${seed}`).toBe(false);
          expect(p.y).toBeLessThan(PHYS.water - 30);
        }
        const xs = pts.map((p) => p.x).sort((x, y) => x - y);
        for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(80);
      }
  });
});

describe('Wurfgewitter – Charaktere & Waffen', () => {
  it('14 Charaktere mit eindeutigen Kennungen und unterschiedlichen Waffen', () => {
    expect(CHARACTERS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(CHARACTERS.map((c) => c.id)).size).toBe(CHARACTERS.length);
    expect(new Set(CHARACTERS.map((c) => c.weapon)).size).toBe(CHARACTERS.length);
    for (const c of CHARACTERS) expect(WEAPONS[c.weapon]).toBeTruthy();
  });

  it('Pfeil: trifft, Kopftreffer zählen mehr, kein Loch im Boden', () => {
    const t = flat();
    const found = aimAt(t, fighter(300), fighter(900, 500, -1), 'arrow');
    expect(found).not.toBeNull();
    const hit = found!.r.events.find((e) => e.type === 'hit')!;
    expect(hit.type === 'hit' && (hit.dmg === 32 || hit.dmg === 58)).toBe(true);
    expect(found!.r.holes).toHaveLength(0);
  });

  it('Bombe: sprengt einen Krater, Schaden und Rückstoß', () => {
    const t = flat();
    const found = aimAt(t, fighter(300), fighter(900, 500, -1), 'bomb');
    expect(found).not.toBeNull();
    const { r } = found!;
    expect(r.holes.length).toBeGreaterThan(0);
    expect(r.events.some((e) => e.type === 'explode')).toBe(true);
    expect(r.fighters.b!.hp).toBeLessThan(100);
    expect(r.tracks.some((tr) => tr.id === 'b')).toBe(true);
  });

  it('jede Waffe läuft durch, endet in begrenzter Zeit und ist deterministisch', () => {
    for (const c of CHARACTERS) {
      const run = () =>
        simulateShot({ terrain: flat(), fighters: { a: fighter(300), b: fighter(1000, 500, -1) }, water: PHYS.water, shooter: 'a', weapon: c.weapon, angle: 0.8, power: 0.35, seed: 7 });
      const r1 = run();
      const r2 = run();
      expect(r1.duration, c.weapon).toBeLessThan(PHYS.maxSimSeconds + 1);
      expect(r1.projectiles.length, c.weapon).toBeGreaterThan(0);
      expect(JSON.stringify(r1)).toBe(JSON.stringify(r2));
      // Explosive Waffen sprengen, andere nicht
      expect(r1.holes.length > 0, c.weapon).toBe(WEAPONS[c.weapon].explosive);
    }
  });

  it('Stachel-Trio teilt sich, Konfetti-Bombe streut, Luftschlag ruft drei Bomben', () => {
    const base = { fighters: { a: fighter(300), b: fighter(1200, 500, -1) }, water: PHYS.water, shooter: 'a', angle: 0.9, power: 0.6, seed: 3 };
    const tri = simulateShot({ ...base, terrain: flat(), weapon: 'triple' });
    expect(tri.projectiles.filter((p) => p.kind === 'spike')).toHaveLength(3);
    const cl = simulateShot({ ...base, terrain: flat(), weapon: 'cluster' });
    expect(cl.projectiles.filter((p) => p.kind === 'bomblet')).toHaveLength(5);
    expect(cl.events.filter((e) => e.type === 'explode').length).toBe(6);
    const fl = simulateShot({ ...base, terrain: flat(), weapon: 'flare' });
    expect(fl.projectiles.filter((p) => p.kind === 'airbomb')).toHaveLength(3);
    expect(fl.events.filter((e) => e.type === 'explode').length).toBe(3);
  });

  it('Hüpfgranate prallt ab und explodiert erst nach der Zündzeit', () => {
    const r = simulateShot({ terrain: flat(), fighters: { a: fighter(300) , b: fighter(1400) }, water: PHYS.water, shooter: 'a', weapon: 'grenade', angle: 0.6, power: 0.5, seed: 1 });
    expect(r.events.some((e) => e.type === 'bounce')).toBe(true);
    const ex = r.events.find((e) => e.type === 'explode')!;
    expect(ex.t).toBeGreaterThanOrEqual(2.35);
  });

  it('Bohrer gräbt tiefer als die Oberfläche', () => {
    const r = simulateShot({ terrain: flat(), fighters: { a: fighter(300), b: fighter(1400) }, water: PHYS.water, shooter: 'a', weapon: 'drill', angle: 0.7, power: 0.6, seed: 1 });
    const ex = r.events.find((e) => e.type === 'explode')!;
    expect(ex.type === 'explode' && ex.y).toBeGreaterThan(540);
  });

  it('Teleport-Stern versetzt die werfende Person, Fledermaus heilt, Eiszapfen friert ein', () => {
    const st = simulateShot({ terrain: flat(), fighters: { a: fighter(300), b: fighter(1400) }, water: PHYS.water, shooter: 'a', weapon: 'star', angle: 0.7, power: 0.5, seed: 1 });
    expect(st.events.some((e) => e.type === 'teleport')).toBe(true);
    expect(Math.abs(st.fighters.a!.x - 300)).toBeGreaterThan(200);
    expect(st.fighters.a!.y).toBeLessThanOrEqual(502);

    const hurt = { ...fighter(300), hp: 50 };
    const bat = aimAt(flat(), hurt, fighter(900, 500, -1), 'bat')!;
    expect(bat).not.toBeNull();
    expect(bat.r.fighters.a!.hp).toBeGreaterThan(50);

    const ice = aimAt(flat(), fighter(300), fighter(900, 500, -1), 'icicle')!;
    expect(ice.r.fighters.b!.frozen).toBe(true);
  });

  it('Bumerang kommt zurück, Flummi springt mehrmals', () => {
    const bo = simulateShot({ terrain: flat(), fighters: { a: fighter(300), b: fighter(1400) }, water: PHYS.water, shooter: 'a', weapon: 'boomerang', angle: 0.35, power: 0.8, seed: 1 });
    const pts = bo.projectiles[0]!.pts;
    const maxX = Math.max(...pts.filter((_, i) => i % 2 === 0));
    expect(maxX).toBeGreaterThan(500);
    expect(pts.at(-2)!).toBeLessThan(maxX - 150);
    const ball = simulateShot({ terrain: flat(), fighters: { a: fighter(300), b: fighter(1500) }, water: PHYS.water, shooter: 'a', weapon: 'ball', angle: 0.5, power: 0.5, seed: 1 });
    expect(ball.events.filter((e) => e.type === 'bounce').length).toBeGreaterThanOrEqual(3);
  });

  it('wer über die Kante ins Wasser fliegt, ertrinkt – der Wurf zählt als Abschuss', () => {
    // Plattform endet bei x=400, darunter Wasser
    const t = new Terrain();
    for (let cy = 500 / WORLD.cell; cy < 560 / WORLD.cell; cy++) for (let cx = 0; cx < 400 / WORLD.cell; cx++) t.setCell(cx, cy, 1);
    const b = fighter(385, 500, -1);
    const a = fighter(100);
    // Bombe direkt neben b zünden: von a flach werfen, bis etwas explodiert
    let drowned = false;
    for (let power = 0.3; power < 0.9 && !drowned; power += 0.02) {
      const r = simulateShot({ terrain: t.clone(), fighters: { a, b }, water: PHYS.water, shooter: 'a', weapon: 'bomb', angle: 0.5, power, seed: 1 });
      if (r.events.some((e) => e.type === 'death' && e.id === 'b' && e.cause === 'water')) {
        drowned = true;
        expect(r.kills).toEqual([{ killer: 'a', victim: 'b' }]);
      }
    }
    expect(drowned).toBe(true);
  });

  it('Zielhilfe folgt der echten Flugbahn', () => {
    const a = fighter(300);
    const r = simulateShot({ terrain: new Terrain(), fighters: { a }, water: 5000, shooter: 'a', weapon: 'arrow', angle: 0.8, power: 0.6, seed: 1 });
    const prev = previewPath(handPos(a), 'arrow', 0.8, 0.6, 0.5);
    // nach 0,5 s fast dieselbe Stelle
    const i = 29;
    expect(Math.abs(prev[i * 2]! - r.projectiles[0]!.pts[(i + 1) * 2]!)).toBeLessThan(15);
  });
});

describe('Wurfgewitter – Fähigkeiten', () => {
  const run = (terrain: Terrain, move: MoveKind, deg: number, power: number, others: Record<string, Fighter> = {}) =>
    simulateShot({ terrain, fighters: { a: fighter(600), ...others }, water: PHYS.water, shooter: 'a', weapon: 'arrow', angle: (deg * Math.PI) / 180, power, seed: 3, move });

  it('jeder Charakter hat eine eigene Fähigkeit', () => {
    expect(new Set(CHARACTERS.map((c) => c.move)).size).toBe(CHARACTERS.length);
    for (const c of CHARACTERS) expect(MOVES[c.move].name.length).toBeGreaterThan(3);
  });

  it('jede Fähigkeit bewegt die Person, endet in begrenzter Zeit, ohne Selbstschaden und ohne Geschoss-Wurf', () => {
    for (const move of Object.keys(MOVES) as MoveKind[]) {
      // Seilpfeil braucht eine Wand: kleine Klippe rechts
      const t = flat();
      if (move === 'grapple') for (let cy = 60; cy < 125; cy++) for (let cx = 200; cx < 230; cx++) t.setCell(cx, cy, 1);
      const deg = move === 'grapple' ? 20 : move === 'tunnel' ? -20 : 40;
      const r = run(t, move, deg, 0.8);
      const f = r.fighters.a!;
      expect(f.alive, move).toBe(true);
      expect(f.hp, move).toBe(100);
      expect(Math.hypot(f.x - 600, f.y - 500), move).toBeGreaterThan(40);
      expect(Number.isFinite(f.x) && Number.isFinite(f.y), move).toBe(true);
      expect(r.duration, move).toBeLessThan(PHYS.maxSimSeconds + 1);
      expect(r.moveEnd, move).toBeGreaterThan(0);
      expect(r.projectiles.every((p) => p.kind === 'hook' || p.kind === 'plane'), move).toBe(true);
      // steht am Ende auf Boden
      expect(t.solid(f.x, f.y + 4) || t.solid(f.x - 6, f.y + 4) || t.solid(f.x + 6, f.y + 4), move).toBe(true);
    }
  });

  it('Amboss-Stampfer und Bombensprung treffen andere, nicht sich selbst', () => {
    const stomp = run(flat(), 'stomp', 80, 0.3, { b: fighter(640) });
    expect(stomp.events.some((e) => e.type === 'hit' && e.id === 'b')).toBe(true);
    expect(stomp.events.some((e) => e.type === 'hit' && e.id === 'a')).toBe(false);
    const jump = run(flat(), 'rocketjump', 60, 0.6, { b: fighter(625) });
    expect(jump.events.some((e) => e.type === 'hit' && e.id === 'b')).toBe(true);
    expect(jump.fighters.a!.hp).toBe(100);
    expect(jump.holes.length).toBeGreaterThan(0);
  });

  it('Tunnelblitz gräbt, Fallschirm landet beim Ziel, Seilpfeil ohne Halt bleibt stehen', () => {
    const t = flat();
    const tun = run(t, 'tunnel', -10, 1);
    expect(tun.holes.length).toBeGreaterThan(6);
    expect(tun.fighters.a!.x).toBeGreaterThan(900);
    const chute = run(flat(), 'parachute', 0, 0.5);
    expect(Math.abs(chute.fighters.a!.x - (600 + 0.5 * 1100))).toBeLessThan(40);
    expect(chute.projectiles.some((p) => p.kind === 'plane')).toBe(true);
    const miss = run(flat(), 'grapple', 80, 0.3);
    expect(miss.fighters.a!.x).toBe(600);
  });

  it('auf echten Karten in alle Richtungen: endet immer, keine kaputten Positionen', () => {
    let n = 0;
    for (const shape of MAP_SHAPES)
      for (const move of Object.keys(MOVES) as MoveKind[])
        for (const deg of [-150, -60, 0, 35, 90, 140]) {
          const t = generateTerrain(1000 + n, shape);
          const [sp] = spawnPoints(t, 1, n);
          const r = simulateShot({ terrain: t, fighters: { a: { ...fighter(sp!.x, sp!.y) } }, water: PHYS.water, shooter: 'a', weapon: 'arrow', angle: (deg * Math.PI) / 180, power: (n % 5) / 4, seed: n, move });
          const f = r.fighters.a!;
          expect(Number.isFinite(f.x) && Number.isFinite(f.y), `${shape} ${move} ${deg}`).toBe(true);
          if (f.alive) expect(f.x >= 0 && f.x <= WORLD.w, `${shape} ${move} ${deg}`).toBe(true);
          expect(r.duration).toBeLessThan(PHYS.maxSimSeconds + 1);
          if (f.alive) expect(f.hp, `${shape} ${move} ${deg}`).toBe(100);
          n++;
        }
  });

  it('wer mit der Fähigkeit ins Wasser fällt, ist raus – ohne Abschusspunkt', () => {
    const t = new Terrain();
    for (let cy = Math.floor(500 / WORLD.cell); cy < GRID.h; cy++) for (let cx = 100; cx < 200; cx++) t.setCell(cx, cy, 1);
    const r = simulateShot({ terrain: t, fighters: { a: fighter(600) }, water: PHYS.water, shooter: 'a', weapon: 'arrow', angle: 0, power: 1, seed: 1, move: 'iceslide' });
    expect(r.fighters.a!.alive).toBe(false);
    expect(r.kills).toHaveLength(0);
  });
});

describe('Wurfgewitter – Killcam', () => {
  it('Zeitlupe und Standbild verlängern die Wiedergabe genau so, wie der Fernseher sie abspielt', () => {
    const events = [
      { t: 1, type: 'death' },
      { t: 1.1, type: 'death' },
      { t: 3, type: 'death' },
    ];
    const m = killMoments(events);
    expect(m).toHaveLength(2);
    const real = replayRealDuration(5, m);
    expect(real).toBeGreaterThan(5 + 2 * KILLCAM.hold);
    // am Ende der echten Zeit ist auch die Wiedergabe am Ende
    expect(replayClock(real, m).t).toBeCloseTo(5, 5);
    // monoton, Zeitlupe langsamer
    let last = -1;
    for (let r = 0; r <= real; r += 0.05) {
      const c = replayClock(r, m);
      expect(c.t).toBeGreaterThanOrEqual(last - 1e-9);
      last = c.t;
    }
    const slow = replayClock(m[0]! + 0.5, m);
    expect(slow.stage).toBe('slow');
    expect(slow.t).toBeCloseTo(m[0]! + 0.5 * KILLCAM.rate, 5);
    expect(replayClock(0.2, m).stage).toBeNull();
  });
});
