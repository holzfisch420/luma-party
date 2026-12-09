/**
 * Zerstörbares Gelände als Raster (1 = fest). Wird aus Startwert + Form deterministisch erzeugt –
 * Server und Fernseher bauen exakt dasselbe Gelände und wenden danach dieselben Löcher an.
 */
import { GRID, PHYS, WORLD } from '../game-config';

export type MapShape = 'huegel' | 'inseln' | 'schlucht' | 'schweben';
export type MapTheme = 'wiese' | 'wueste' | 'schnee' | 'vulkan';

export const MAP_SHAPES: MapShape[] = ['huegel', 'inseln', 'schlucht', 'schweben'];
export const MAP_THEMES: MapTheme[] = ['wiese', 'wueste', 'schnee', 'vulkan'];

export const SHAPE_NAMES: Record<MapShape, string> = { huegel: 'Hügelland', inseln: 'Inselkette', schlucht: 'Die Schlucht', schweben: 'Schwebende Inseln' };
export const THEME_NAMES: Record<MapTheme, string> = { wiese: 'Wiese', wueste: 'Wüste', schnee: 'Schnee', vulkan: 'Vulkan' };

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

const C = WORLD.cell;

export class Terrain {
  readonly cells: Uint8Array;
  constructor(cells?: Uint8Array) {
    this.cells = cells ?? new Uint8Array(GRID.w * GRID.h);
  }

  /** fest an Weltkoordinate? Außerhalb der Welt ist nichts fest */
  solid(x: number, y: number): boolean {
    const cx = Math.floor(x / C);
    const cy = Math.floor(y / C);
    if (cx < 0 || cy < 0 || cx >= GRID.w || cy >= GRID.h) return false;
    return this.cells[cy * GRID.w + cx] === 1;
  }

  setCell(cx: number, cy: number, v: 0 | 1) {
    if (cx < 0 || cy < 0 || cx >= GRID.w || cy >= GRID.h) return;
    this.cells[cy * GRID.w + cx] = v;
  }

  /** Kreis ausstanzen; gibt zurück, ob sich etwas geändert hat */
  carve(x: number, y: number, r: number): boolean {
    let changed = false;
    const x0 = Math.floor((x - r) / C);
    const x1 = Math.floor((x + r) / C);
    const y0 = Math.floor((y - r) / C);
    const y1 = Math.floor((y + r) / C);
    for (let cy = Math.max(0, y0); cy <= Math.min(GRID.h - 1, y1); cy++)
      for (let cx = Math.max(0, x0); cx <= Math.min(GRID.w - 1, x1); cx++) {
        const dx = cx * C + C / 2 - x;
        const dy = cy * C + C / 2 - y;
        if (dx * dx + dy * dy <= r * r && this.cells[cy * GRID.w + cx]) {
          this.cells[cy * GRID.w + cx] = 0;
          changed = true;
        }
      }
    return changed;
  }

  /** Löcher als flache Liste [x, y, r, x, y, r, …] anwenden */
  applyHoles(holes: number[], from = 0) {
    for (let i = from * 3; i + 2 < holes.length; i += 3) this.carve(holes[i]!, holes[i + 1]!, holes[i + 2]!);
  }

  /** erste feste Stelle von oben ab fromY in Spalte x (Weltkoordinate) */
  surfaceY(x: number, fromY = 0): number | null {
    const cx = Math.floor(x / C);
    if (cx < 0 || cx >= GRID.w) return null;
    for (let cy = Math.max(0, Math.floor(fromY / C)); cy < GRID.h; cy++) if (this.cells[cy * GRID.w + cx]) return cy * C;
    return null;
  }

  /** grobe Oberflächennormale (zeigt aus dem Gelände heraus) */
  normal(x: number, y: number): { nx: number; ny: number } {
    let nx = 0;
    let ny = 0;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        if (this.solid(x + dx * C, y + dy * C)) {
          nx -= dx;
          ny -= dy;
        }
      }
    const l = Math.hypot(nx, ny);
    return l < 0.001 ? { nx: 0, ny: -1 } : { nx: nx / l, ny: ny / l };
  }

  clone() {
    return new Terrain(new Uint8Array(this.cells));
  }
}

/** Gelände erzeugen – rein deterministisch */
export function generateTerrain(seed: number, shape: MapShape): Terrain {
  const t = new Terrain();
  const r = rng(seed);
  const waves = Array.from({ length: 4 }, (_, i) => ({ a: (40 + r() * 50) / (i + 1), f: (0.002 + r() * 0.003) * (i + 1), p: r() * 100 }));
  const wobble = (x: number) => waves.reduce((s, w) => s + Math.sin(x * w.f + w.p) * w.a, 0);
  const fill = (x: number, top: number, bottom: number = WORLD.h) => {
    const cx = Math.floor(x / C);
    for (let cy = Math.max(0, Math.floor(top / C)); cy < Math.min(GRID.h, Math.ceil(bottom / C)); cy++) t.setCell(cx, cy, 1);
  };
  const edge = (x: number) => {
    // an den Rändern fällt das Land ins Wasser ab
    const d = Math.min(x, WORLD.w - x);
    return d < 110 ? (110 - d) * 4 : 0;
  };

  for (let cx = 0; cx < GRID.w; cx++) {
    const x = cx * C + C / 2;
    if (shape === 'huegel') {
      fill(x, 560 + wobble(x) * 1.1 + edge(x));
    } else if (shape === 'inseln') {
      // 4 Inseln mit Wasser dazwischen
      const n = 4;
      const slot = WORLD.w / n;
      const i = Math.min(n - 1, Math.floor(x / slot));
      const local = (x - i * slot) / slot; // 0..1
      const half = 0.36 + ((i * 7919 + seed) % 7) / 100;
      const d = Math.abs(local - 0.5) / half;
      if (d < 1) {
        const top = 520 + wobble(x) * 0.8 + d ** 4 * 280;
        fill(x, top, 860 + 60 * (1 - d));
      }
    } else if (shape === 'schlucht') {
      const left = 600 + (seed % 60);
      const right = 1000 - (seed % 50);
      const top = x < left ? 420 + wobble(x) * 0.5 : x > right ? 440 + wobble(x) * 0.5 : 780 + wobble(x) * 0.25;
      const ramp = x >= left && x < left + 60 ? (x - left) / 60 : x <= right && x > right - 60 ? (right - x) / 60 : null;
      fill(x, ramp === null ? top + edge(x) : 420 + ramp * 360);
    } else {
      // schwebende Inseln: Kuppeln nach unten
      const islands = floatingIslands(seed);
      for (const is of islands) {
        const d = Math.abs(x - is.x) / is.w;
        if (d < 1) {
          const top = is.y + wobble(x) * 0.25 + d ** 6 * 40;
          const bottom = is.y + is.depth * Math.sqrt(1 - d * d);
          fill(x, top, bottom);
        }
      }
    }
  }
  // ein paar Höhlen in den Hügeln
  if (shape === 'huegel' || shape === 'schlucht') {
    for (let i = 0; i < 2; i++) {
      const x = 250 + r() * 1100;
      const s = t.surfaceY(x);
      if (s !== null) t.carve(x, s + 90 + r() * 80, 34 + r() * 22);
    }
  }
  if (shape === 'schlucht') {
    // schwebender Felsen über der Schlucht
    const x = WORLD.w / 2 + (r() - 0.5) * 80;
    for (let cx = Math.floor((x - 90) / C); cx < Math.ceil((x + 90) / C); cx++) {
      const xx = cx * C;
      const d = Math.abs(xx - x) / 90;
      fill(xx, 440 + d * d * 20, 440 + 60 * Math.sqrt(Math.max(0, 1 - d * d)));
    }
  }
  return t;
}

export function floatingIslands(seed: number) {
  const r = rng(seed ^ 0x5bd1e995);
  const n = 6;
  return Array.from({ length: n }, (_, i) => ({
    x: 130 + (i * (WORLD.w - 260)) / (n - 1) + (r() - 0.5) * 60,
    y: 330 + r() * 320,
    w: 95 + r() * 50,
    depth: 70 + r() * 60,
  }));
}

/** Startpunkte: möglichst gleichmäßig verteilt, mit festem Boden und Platz darüber */
export function spawnPoints(t: Terrain, n: number, seed: number): { x: number; y: number }[] {
  const r = rng(seed ^ 0x9e3779b9);
  const candidates: { x: number; y: number }[] = [];
  for (let x = 70; x <= WORLD.w - 70; x += 8) {
    const y = t.surfaceY(x);
    if (y === null || y > PHYS.water - 40 || y < 120) continue;
    // Kopffreiheit und etwas Boden links und rechts
    let ok = t.solid(x - 8, y + 6) && t.solid(x + 8, y + 6);
    for (let dy = 8; dy <= 60 && ok; dy += 8) if (t.solid(x, y - dy)) ok = false;
    if (ok) candidates.push({ x, y });
  }
  const out: { x: number; y: number }[] = [];
  const order = Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5);
  for (const i of order) {
    const target = ((i + 0.5) / n) * WORLD.w;
    let best: { x: number; y: number } | null = null;
    let bestScore = Infinity;
    for (const c of candidates) {
      const near = out.reduce((m, o) => Math.min(m, Math.abs(o.x - c.x)), Infinity);
      if (near < 90) continue;
      const score = Math.abs(c.x - target);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (!best) best = candidates[Math.floor(r() * candidates.length)] ?? { x: target, y: 400 };
    out.push(best);
  }
  // nach der zufälligen Reihenfolge wieder links → rechts verteilt zurückgeben (Spieler werden gemischt zugeteilt)
  return out;
}
