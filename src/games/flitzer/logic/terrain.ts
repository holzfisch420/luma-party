/**
 * Strecke aus Seed und Welt – auf Server und Fernseher identisch berechnet.
 * Boden als Höhenraster (alle STEP Einheiten, y nach oben). Dazu Zonen (Bodenbelag), Becken (Wasser, Lava …),
 * Plattformen (Wolken, Stahlträger, Eisschollen – von oben befahrbar, von unten durchlässig) und Mechanismen
 * (Geysire, Wind).
 */
import { MATERIALS, WORLDS, type FeatureKind, type Material, type WorldId } from './worlds';

export const STEP = 5;
export const START_X = 300;
/** flacher Anlauf und Auslauf */
const FLAT_START = 900;
const FLAT_END = 900;
/** Podest hinter der Ziellinie */
export const PODIUM_OFFSET = 420;

export interface Obstacle {
  kind: FeatureKind;
  x: number;
  /** Breite in Einheiten */
  w: number;
  /** Höhe (Buckel) bzw. Tiefe (Krater) */
  h: number;
}

export interface Zone {
  mat: Material;
  x1: number;
  x2: number;
}

export type PoolKind = 'water' | 'lava' | 'choc' | 'pit' | 'icewater';
export interface Pool {
  kind: PoolKind;
  x1: number;
  x2: number;
  /** Flüssigkeitsspiegel (bei Gruben: Rand) */
  level: number;
}

export type PlatformKind = 'cloud' | 'girder' | 'floe' | 'pumice' | 'asteroid' | 'candy';
export interface Platform {
  kind: PlatformKind;
  mat: Material;
  /** Oberkante als Linienzug, x aufsteigend */
  pts: [number, number][];
}

export interface Mech {
  kind: 'geyser' | 'wind';
  x1: number;
  x2: number;
  /** Geysir: Periode/aktive Dauer in ms; Wind: Periode der Böen */
  period: number;
  active: number;
  phase: number;
  power: number;
}

export interface Terrain {
  seed: number;
  length: number;
  world: WorldId;
  /** Ziellinie */
  finishX: number;
  podiumX: number;
  heights: Float32Array;
  obstacles: Obstacle[];
  zones: Zone[];
  pools: Pool[];
  platforms: Platform[];
  mechs: Mech[];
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

function pick<K extends string>(r: () => number, weights: Partial<Record<K, number>>): K {
  const entries = Object.entries(weights) as [K, number][];
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let v = r() * total;
  for (const [k, w] of entries) {
    v -= w;
    if (v <= 0) return k;
  }
  return entries[0]![0];
}

export function buildTerrain(seed: number, length: number, world: WorldId = 'wiese', checkpointEvery = 1500): Terrain {
  const W = WORLDS[world];
  const r = rng(seed);
  const finishX = length - FLAT_END + 300;
  const total = length + 1200;
  const n = Math.ceil(total / STEP) + 1;
  const heights = new Float32Array(n);
  const hIdx = (x: number) => Math.max(0, Math.min(n - 1, Math.round(x / STEP)));
  const hAt = (x: number) => heights[hIdx(x)]!;

  // ---- Hügel: mehrere Wellen, die mit der Strecke grösser werden
  const waves = Array.from({ length: 4 }, (_, i) => ({
    a: [95, 22, 6, 1.5][i]! * (0.75 + r() * 0.5) * W.hills,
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
    y += Math.sin(x / 3800 + basePhase) * 140 * W.hills;
    heights[i] = y * ramp * grow;
  }
  const h0 = heights[Math.round((FLAT_START * 0.6) / STEP)]!;
  for (let i = 0; i < n; i++) if (i * STEP < FLAT_START * 0.6) heights[i] = h0;

  // Steigungen begrenzen, damit jedes Kart hochkommt
  const clampSlopes = (from = 1, to = n) => {
    const maxSlope = 0.55 * STEP;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = Math.max(1, from); i < to; i++) {
        const d = heights[i]! - heights[i - 1]!;
        if (Math.abs(d) > maxSlope) heights[i] = heights[i - 1]! + Math.sign(d) * maxSlope;
      }
    }
  };
  clampSlopes();

  let lastEnd = 0;
  /** Bereich ebnen (mit weichem Übergang), z. B. für Becken und Brücken */
  const flatten = (x1: number, x2: number) => {
    let sum = 0;
    let cnt = 0;
    for (let x = x1; x <= x2; x += STEP) {
      sum += hAt(x);
      cnt++;
    }
    const target = sum / Math.max(1, cnt);
    const dl = Math.abs(hAt(x1) - target);
    const dr = Math.abs(hAt(x2) - target);
    // nicht in das vorige Hindernis hineinreichen
    const bl = Math.min(Math.max(160, dl / 0.35), Math.max(160, x1 - lastEnd - 20));
    const br = Math.max(160, dr / 0.35);
    for (let i = hIdx(x1 - bl); i <= hIdx(x2 + br); i++) {
      const x = i * STEP;
      const w = x < x1 ? smooth(x1 - bl, x1, x) : x > x2 ? 1 - smooth(x2, x2 + br, x) : 1;
      heights[i] = heights[i]! + (target - heights[i]!) * w;
    }
    return target;
  };

  /** Form auf das Raster addieren (auch negativ) */
  const addShape = (cx: number, half: number, f: (dx: number) => number) => {
    for (let i = hIdx(cx - half); i <= hIdx(cx + half); i++) {
      const v = f(i * STEP - cx);
      if (Number.isFinite(v)) heights[i] = heights[i]! + v;
    }
  };

  /** nur auf eher flachen Stücken – ein Stamm mitten im Steilhang wäre unfair */
  const flatAt = (cx: number, half = 120) => {
    for (let d = -half; d <= half; d += 20) {
      const i = hIdx(cx + d);
      if (Math.abs((heights[Math.min(n - 1, i + 2)]! - heights[Math.max(0, i - 2)]!) / (STEP * 4)) > 0.34) return false;
    }
    return true;
  };

  const obstacles: Obstacle[] = [];
  const zones: Zone[] = [];
  const pools: Pool[] = [];
  const platforms: Platform[] = [];
  const mechs: Mech[] = [];
  const end = length - FLAT_END - 500;

  /** Becken ausheben: Wände mit begrenzter Steigung */
  const basin = (x1: number, x2: number, depth: number) => {
    const rim = flatten(x1 - 60, x2 + 60);
    const wall = depth / 0.42;
    for (let i = hIdx(x1); i <= hIdx(x2); i++) {
      const x = i * STEP;
      const d = Math.min(x - x1, x2 - x);
      heights[i] = rim - depth * smooth(0, wall, d);
    }
    return rim;
  };

  /** Brücke aus Inseln: steigt von der Startstelle an, dann Inseln mit Lücken */
  const skyBridge = (kind: PlatformKind, mat: Material, x0: number, height: number, islands: number, gapMin: number, gapMax: number, lenMin: number, lenMax: number, climb = 0.42) => {
    const g0 = flatten(x0 - 80, x0 + 80);
    const top = g0 + height;
    const up = height / climb;
    let x = x0 + up;
    const first: [number, number][] = [
      [x0 - 60, g0 + 1],
      [x0, g0 + 2],
      [x, top],
    ];
    const len0 = lenMin + r() * (lenMax - lenMin);
    first.push([x + len0, top]);
    platforms.push({ kind, mat, pts: first });
    x += len0;
    for (let k = 1; k < islands; k++) {
      x += gapMin + r() * (gapMax - gapMin);
      const len = lenMin + r() * (lenMax - lenMin);
      const y = top + (r() - 0.5) * 40;
      platforms.push({
        kind,
        mat,
        pts: [
          [x, y],
          [x + len, y],
        ],
      });
      x += len;
    }
    return x;
  };

  let x = FLAT_START + 500 + r() * 400;
  let guard = 0;
  while (x < end && guard++ < 400) {
    const kind = pick(r, W.features);
    let span = 0;

    // ---- Buckel und Mulden (nur auf flachen Stücken)
    if (kind === 'log' || kind === 'rock' || kind === 'ramp' || kind === 'crate' || kind === 'pad') {
      let tries = 0;
      while (!flatAt(x) && tries++ < 60) x += 25;
      if (tries >= 60 || x >= end) {
        x += 300;
        continue;
      }
      if (kind === 'log') {
        const rad = 16 + r() * 10;
        obstacles.push({ kind, x, w: rad * 2, h: rad * 2 });
        addShape(x, rad, (dx) => Math.max(0, Math.sqrt(Math.max(0, rad * rad - dx * dx)) * 0.95 + rad * 0.15));
        span = rad * 2;
      } else if (kind === 'rock') {
        const h = 22 + r() * 22;
        const w = h * (1.6 + r() * 0.6);
        obstacles.push({ kind, x, w, h });
        addShape(x, w / 2, (dx) => h * Math.pow(Math.max(0, 1 - Math.abs(dx) / (w / 2)), 0.7));
        span = w;
      } else if (kind === 'crate') {
        const h = 20 + r() * 12;
        const w = h * (1.5 + r() * 0.5) + 50;
        const taper = 30;
        obstacles.push({ kind, x, w, h });
        addShape(x, w / 2, (dx) => h * Math.min(1, Math.max(0, (w / 2 - Math.abs(dx)) / taper)));
        span = w;
      } else if (kind === 'pad') {
        const w = 80;
        obstacles.push({ kind, x, w, h: 12 });
        addShape(x, w / 2, (dx) => 12 * Math.cos((dx / (w / 2)) * (Math.PI / 2)));
        zones.push({ mat: 'pad', x1: x - w / 2 + 6, x2: x + w / 2 - 6 });
        span = w;
      } else {
        const h = (45 + r() * 45) * (world === 'mond' ? 1.2 : 1);
        const w = 170 + r() * 110;
        obstacles.push({ kind, x, w, h });
        // Rampe steigt an und bricht vorne steil ab
        addShape(x, w / 2, (dx) => (dx < -w / 2 || dx > w / 2 ? 0 : dx > w / 2 - 12 ? h * (1 - (dx - (w / 2 - 12)) / 12) : h * ((dx + w / 2) / (w - 12)) ** 1.25));
        span = w;
      }
    } else if (kind === 'crater') {
      const w = 320 + r() * 260;
      const d = 40 + r() * 45;
      flatten(x - w / 2 - 40, x + w / 2 + 40);
      obstacles.push({ kind, x, w, h: d });
      addShape(x, w / 2, (dx) => -d * (0.5 + 0.5 * Math.cos((dx / (w / 2)) * Math.PI)) + (Math.abs(dx) > w / 2 - 50 ? 10 * Math.sin(((w / 2 - Math.abs(dx)) / 50) * Math.PI) : 0));
      span = w;
    }
    // ---- Bodenbelag
    else if (kind === 'mud' || kind === 'sand' || kind === 'snow' || kind === 'ice' || kind === 'caramel' || kind === 'boost') {
      const w = { mud: [260, 520], sand: [420, 700], snow: [320, 520], ice: [420, 820], caramel: [200, 340], boost: [150, 220] }[kind];
      const width = w[0]! + r() * (w[1]! - w[0]!);
      zones.push({ mat: kind, x1: x - width / 2, x2: x + width / 2 });
      obstacles.push({ kind, x, w: width, h: 0 });
      span = width;
    }
    // ---- Becken
    else if (kind === 'water' || kind === 'choc' || kind === 'lava' || kind === 'pit' || kind === 'floes') {
      const width = kind === 'pit' ? 340 + r() * 140 : kind === 'lava' ? 320 + r() * 120 : 280 + r() * 160;
      const depth = kind === 'pit' ? 120 : kind === 'lava' ? 95 : 80 + r() * 30;
      const x1 = x;
      const x2 = x + width;
      const rim = basin(x1, x2, depth);
      const pk: PoolKind = kind === 'floes' ? 'icewater' : kind;
      pools.push({ kind: pk, x1, x2, level: kind === 'pit' ? rim : rim - 8 });
      obstacles.push({ kind, x: (x1 + x2) / 2, w: width, h: depth });
      if (kind === 'lava' || kind === 'floes') {
        // Trittsteine bzw. Eisschollen quer über das Becken
        // jedes zweite Lavabecken: nur zwei Steine mit grosser Lücke – Anlauf nehmen oder Hitzeschild
        const wide = kind === 'lava' && r() < 0.5;
        const pieces = wide ? 2 : 3;
        const gap = wide ? 230 : kind === 'lava' ? 32 : 40;
        const len = (width + 40 - gap * (pieces - 1)) / pieces;
        for (let k = 0; k < pieces; k++) {
          const a = x1 - 20 + k * (len + gap);
          const y = rim - 3 + (k === 1 && !wide ? 4 : 0);
          platforms.push({
            kind: kind === 'lava' ? 'pumice' : 'floe',
            mat: kind === 'lava' ? 'normal' : 'ice',
            pts: [
              [a, y],
              [a + len, y],
            ],
          });
        }
      } else if (kind === 'pit') {
        // Stahlträger-Brücke mit einer Lücke in der Mitte
        const gap = 46;
        const mid = (x1 + x2) / 2;
        platforms.push({ kind: 'girder', mat: 'normal', pts: [[x1 - 40, rim + 1], [mid - gap / 2, rim + 1]] });
        platforms.push({ kind: 'girder', mat: 'normal', pts: [[mid + gap / 2, rim + 1], [x2 + 40, rim + 1]] });
      }
      span = width;
    }
    // ---- Hochwege
    else if (kind === 'clouds') {
      const cloudKind: PlatformKind = world === 'bonbon' ? 'candy' : 'cloud';
      const startX = x;
      const endX = skyBridge(cloudKind, 'cloud', x, 150 + r() * 90, 3 + Math.floor(r() * 2), 60, 95, 240, 340);
      // unten wartet Unangenehmes
      const mid = (startX + endX) / 2;
      if (world === 'wolken') zones.push({ mat: 'mud', x1: mid - 200, x2: mid + 200 });
      else zones.push({ mat: world === 'bonbon' ? 'caramel' : 'mud', x1: mid - 220, x2: mid + 220 });
      obstacles.push({ kind, x: mid, w: endX - startX, h: 0 });
      span = endX - startX;
    } else if (kind === 'girder') {
      const startX = x;
      const endX = skyBridge('girder', 'normal', x, 130 + r() * 50, 2 + Math.floor(r() * 2), 50, 70, 300, 420, 0.5);
      const mid = (startX + endX) / 2;
      // Kisten darunter
      for (let k = -1; k <= 1; k++) {
        const cx = mid + k * 220;
        obstacles.push({ kind: 'crate', x: cx, w: 90, h: 26 });
        addShape(cx, 45, (dx) => 26 * Math.min(1, Math.max(0, (45 - Math.abs(dx)) / 30)));
      }
      obstacles.push({ kind, x: mid, w: endX - startX, h: 0 });
      span = endX - startX;
    } else if (kind === 'asteroids') {
      // Schanze und schwebende Brocken, je höher, desto weiter hinten
      const rampH = 70;
      const rw = 220;
      flatten(x - 100, x + rw + 900);
      addShape(x + rw / 2, rw / 2, (dx) => (dx > rw / 2 - 12 ? rampH * (1 - (dx - (rw / 2 - 12)) / 12) : rampH * ((dx + rw / 2) / (rw - 12)) ** 1.25));
      obstacles.push({ kind: 'ramp', x: x + rw / 2, w: rw, h: rampH });
      const g = hAt(x + rw + 100);
      let ax = x + rw + 120;
      for (let k = 0; k < 3; k++) {
        const len = 150 + r() * 70;
        const y = g + 110 + k * 55;
        platforms.push({ kind: 'asteroid', mat: 'normal', pts: [[ax, y], [ax + len, y]] });
        ax += len + 90 + r() * 50;
      }
      obstacles.push({ kind, x: (x + ax) / 2, w: ax - x, h: 0 });
      span = ax - x;
    }
    // ---- Mechanismen
    else if (kind === 'geyser') {
      let tries = 0;
      while (!flatAt(x, 60) && tries++ < 60) x += 25;
      const w = 64;
      addShape(x, 40, (dx) => 10 * Math.cos((dx / 40) * (Math.PI / 2)));
      mechs.push({ kind: 'geyser', x1: x - w / 2, x2: x + w / 2, period: 3000 + r() * 1400, active: 1100, phase: r() * 4000, power: 3600 });
      obstacles.push({ kind, x, w, h: 10 });
      span = 80;
    } else if (kind === 'wind') {
      const width = 800 + r() * 600;
      mechs.push({ kind: 'wind', x1: x, x2: x + width, period: 5000 + r() * 3000, active: 0, phase: r() * 6000, power: 650 });
      obstacles.push({ kind, x: x + width / 2, w: width, h: 0 });
      span = width;
    }
    lastEnd = x + span;
    x += span + 650 + r() * 800;
  }

  const checkpoints: number[] = [];
  for (let c = START_X + checkpointEvery; c < finishX - 300; c += checkpointEvery) checkpoints.push(c);
  return { seed, length, world, finishX, podiumX: finishX + PODIUM_OFFSET, heights, obstacles, zones, pools, platforms, mechs, checkpoints };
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

/** Bodenbelag am Boden (nicht auf Plattformen) */
export function groundMat(t: Terrain, x: number): Material {
  for (const z of t.zones) if (x >= z.x1 && x <= z.x2) return z.mat;
  return WORLDS[t.world].ground;
}

/** alte Schnittstelle (Tests, Fernseher) */
export function inMud(t: Terrain, x: number): boolean {
  const m = groundMat(t, x);
  return m === 'mud' || m === 'caramel';
}

export interface Surface {
  h: number;
  slope: number;
  mat: Material;
  platform: boolean;
}

/** Oberkante einer Plattform bei x (oder null) */
export function platformTop(p: Platform, x: number): { h: number; slope: number } | null {
  const pts = p.pts;
  if (x < pts[0]![0] || x > pts[pts.length - 1]![0]) return null;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[i + 1]!;
    if (x >= ax && x <= bx) {
      const slope = bx > ax ? (by - ay) / (bx - ax) : 0;
      return { h: ay + slope * (x - ax), slope };
    }
  }
  return null;
}

/**
 * Oberste Fläche unter dem Punkt (x, y): Boden oder eine Plattform, deren Oberkante höchstens tol über y liegt.
 * Plattformen sind nur von oben befahrbar.
 */
export function surfaceAt(t: Terrain, x: number, y: number, tol: number): Surface {
  let best: Surface = { h: groundY(t, x), slope: groundSlope(t, x), mat: groundMat(t, x), platform: false };
  for (const p of t.platforms) {
    const top = platformTop(p, x);
    if (!top || top.h > y + tol || top.h <= best.h) continue;
    best = { h: top.h, slope: top.slope, mat: p.mat, platform: true };
  }
  return best;
}

export function poolAt(t: Terrain, x: number): Pool | null {
  for (const p of t.pools) if (x >= p.x1 && x <= p.x2) return p;
  return null;
}

/** Stärke eines Mechanismus zur Rennzeit (Geysir: 0 oder 1, Wind: −0.4…1) */
export function mechStrength(m: Mech, simMs: number): number {
  if (m.kind === 'geyser') return (simMs + m.phase) % m.period < m.active ? 1 : 0;
  return 0.3 + 0.7 * Math.sin(((simMs + m.phase) / m.period) * Math.PI * 2);
}

/** Geysir kündigt sich kurz vorher an (für Fernseher) */
export function geyserWarning(m: Mech, simMs: number): boolean {
  const p = (simMs + m.phase) % m.period;
  return p > m.period - 700;
}

/** sichere Stelle zum Wiedereinsetzen; forward = erst ab x vorwärts suchen (Abschleppen) */
export function safeSpawnX(t: Terrain, x: number, forward = false): number {
  const ok = (cx: number) =>
    cx > 60 &&
    Math.abs(groundSlope(t, cx)) < 0.3 &&
    Math.abs(groundSlope(t, cx - 50)) < 0.4 &&
    Math.abs(groundSlope(t, cx + 50)) < 0.4 &&
    !t.pools.some((p) => cx > p.x1 - 140 && cx < p.x2 + 120) &&
    !t.mechs.some((m) => m.kind === 'geyser' && cx > m.x1 - 110 && cx < m.x2 + 110) &&
    !t.obstacles.some((o) => (o.kind === 'log' || o.kind === 'rock' || o.kind === 'ramp' || o.kind === 'crate' || o.kind === 'pad') && Math.abs(o.x - cx) < o.w / 2 + 110);
  if (forward) for (let d = 0; d <= 1500; d += 20) if (ok(x + d)) return x + d;
  for (let d = 0; d <= 900; d += 20) {
    if (ok(x - d)) return x - d;
    if (d <= 200 && ok(x + d)) return x + d;
  }
  // Notfall: irgendeine Stelle ausserhalb von Becken, sonst der Start
  const dry = (cx: number) => cx > 60 && !t.pools.some((p) => cx > p.x1 - 140 && cx < p.x2 + 120);
  for (let d = 300; d <= 3000; d += 20) if (dry(x - d)) return x - d;
  return START_X;
}

export const materialInfo = MATERIALS;
