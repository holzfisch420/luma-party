/**
 * Hügelige Strecke aus einem Seed – auf Server und Fernseher identisch berechnet.
 * Höhen als Raster (alle STEP Einheiten), y zeigt nach oben.
 */

export const STEP = 5;
export const START_X = 300;
/** flacher Anlauf und Auslauf */
const FLAT_START = 900;
const FLAT_END = 900;

export type ObstacleKind = 'log' | 'rock' | 'ramp' | 'mud';

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
  /** Breite in Einheiten */
  w: number;
  /** Höhe (Stamm/Fels/Schanze) */
  h: number;
}

export interface Terrain {
  seed: number;
  length: number;
  /** Ziellinie */
  finishX: number;
  heights: Float32Array;
  obstacles: Obstacle[];
  /** Bereiche mit Schlamm [von, bis] */
  mud: [number, number][];
  checkpoints: number[];
}

export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export function buildTerrain(seed: number, length: number, checkpointEvery = 1500): Terrain {
  const r = rng(seed);
  const finishX = length - FLAT_END + 300;
  const total = length + 1200;
  const n = Math.ceil(total / STEP) + 1;
  const heights = new Float32Array(n);

  // Hügel: mehrere Wellen, die mit der Strecke grösser werden
  const waves = Array.from({ length: 4 }, (_, i) => ({
    a: [95, 22, 6, 1.5][i]! * (0.75 + r() * 0.5),
    f: [1 / 1700, 1 / 760, 1 / 280, 1 / 85][i]! * (0.8 + r() * 0.4),
    p: r() * Math.PI * 2,
  }));
  const basePhase = r() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const x = i * STEP;
    const ramp = smooth(FLAT_START * 0.6, FLAT_START + 2500, x) * (1 - smooth(length - FLAT_END, length - FLAT_END * 0.4, x));
    const grow = 0.75 + 0.5 * Math.min(1, x / length);
    let y = 0;
    for (const w of waves) y += w.a * Math.sin(x * w.f * Math.PI * 2 + w.p);
    // langsam ansteigender Grundverlauf: es geht bergauf und bergab
    y += Math.sin(x / 3800 + basePhase) * 140;
    heights[i] = y * ramp * grow;
  }
  // sanfter Übergang am Anfang und Ende auf konstante Höhe
  const h0 = heights[Math.round(FLAT_START * 0.6 / STEP)]!;
  for (let i = 0; i < n; i++) {
    const x = i * STEP;
    if (x < FLAT_START * 0.6) heights[i] = h0;
  }

  // Steigungen begrenzen, damit jedes Kart hochkommt
  const maxSlope = 0.55 * STEP;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < n; i++) {
      const d = heights[i]! - heights[i - 1]!;
      if (Math.abs(d) > maxSlope) heights[i] = heights[i - 1]! + Math.sign(d) * maxSlope;
    }
  }

  // Hindernisse
  const obstacles: Obstacle[] = [];
  const mud: [number, number][] = [];
  let x = FLAT_START + 500 + r() * 400;
  while (x < length - FLAT_END - 400) {
    // nur auf eher flachen Stücken – ein Stamm mitten im Steilhang wäre unfair
    const flat = (cx: number) => {
      for (let d = -120; d <= 120; d += 20) {
        const i = Math.round((cx + d) / STEP);
        if (Math.abs((heights[i + 2]! - heights[i - 2]!) / (STEP * 4)) > 0.34) return false;
      }
      return true;
    };
    let tries = 0;
    while (!flat(x) && tries++ < 60) x += 25;
    if (tries >= 60 || x >= length - FLAT_END - 400) {
      x += 300;
      continue;
    }
    const roll = r();
    const kind: ObstacleKind = roll < 0.32 ? 'log' : roll < 0.55 ? 'rock' : roll < 0.8 ? 'ramp' : 'mud';
    if (kind === 'log') {
      const rad = 16 + r() * 10;
      obstacles.push({ kind, x, w: rad * 2, h: rad * 2 });
      addBump(heights, x, rad, (dx) => Math.sqrt(Math.max(0, rad * rad - dx * dx)) * 0.95 + rad * 0.15);
    } else if (kind === 'rock') {
      const h = 22 + r() * 22;
      const w = h * (1.6 + r() * 0.6);
      obstacles.push({ kind, x, w, h });
      addBump(heights, x, w / 2, (dx) => h * Math.pow(Math.max(0, 1 - Math.abs(dx) / (w / 2)), 0.7));
    } else if (kind === 'ramp') {
      const h = 45 + r() * 45;
      const w = 170 + r() * 110;
      obstacles.push({ kind, x, w, h });
      // Rampe steigt an und bricht vorne steil ab
      addBump(heights, x, w / 2, (dx) => (dx < -w / 2 || dx > w / 2 ? 0 : dx > w / 2 - 12 ? h * (1 - (dx - (w / 2 - 12)) / 12) : h * ((dx + w / 2) / (w - 12)) ** 1.25));
    } else {
      const w = 260 + r() * 260;
      mud.push([x - w / 2, x + w / 2]);
      obstacles.push({ kind, x, w, h: 0 });
    }
    x += 700 + r() * 900;
  }

  const checkpoints: number[] = [];
  for (let c = START_X + checkpointEvery; c < finishX - 300; c += checkpointEvery) checkpoints.push(c);
  return { seed, length, finishX, heights, obstacles, mud, checkpoints };
}

/** Erhebung auf das Raster addieren */
function addBump(h: Float32Array, cx: number, half: number, f: (dx: number) => number) {
  const from = Math.max(0, Math.floor((cx - half) / STEP));
  const to = Math.min(h.length - 1, Math.ceil((cx + half) / STEP));
  for (let i = from; i <= to; i++) {
    const v = f(i * STEP - cx);
    if (Number.isFinite(v) && v > 0) h[i] = h[i]! + v;
  }
}

/** Bodenhöhe an Stelle x (linear zwischen Rasterpunkten) */
export function groundY(t: Terrain, x: number): number {
  const f = x / STEP;
  const i = Math.floor(f);
  if (i < 0) return t.heights[0]!;
  if (i >= t.heights.length - 1) return t.heights[t.heights.length - 1]!;
  const a = t.heights[i]!;
  return a + (t.heights[i + 1]! - a) * (f - i);
}

/** Steigung (dy/dx), über ein paar Rasterpunkte geglättet */
export function groundSlope(t: Terrain, x: number): number {
  return (groundY(t, x + STEP * 1.5) - groundY(t, x - STEP * 1.5)) / (STEP * 3);
}

export function inMud(t: Terrain, x: number): boolean {
  for (const [a, b] of t.mud) if (x >= a && x <= b) return true;
  return false;
}

/** sichere Stelle zum Wiedereinsetzen: flach und nicht auf einem Hindernis, bevorzugt etwas zurück */
export function safeSpawnX(t: Terrain, x: number): number {
  const ok = (cx: number) =>
    cx > 60 &&
    Math.abs(groundSlope(t, cx)) < 0.3 &&
    Math.abs(groundSlope(t, cx - 50)) < 0.4 &&
    Math.abs(groundSlope(t, cx + 50)) < 0.4 &&
    !t.obstacles.some((o) => o.kind !== 'mud' && Math.abs(o.x - cx) < o.w / 2 + 110);
  for (let d = 0; d <= 600; d += 20) {
    if (ok(x - d)) return x - d;
    if (d <= 200 && ok(x + d)) return x + d;
  }
  return Math.max(START_X, x - 300);
}
