/**
 * Gezeichnete Karts: Eingaben prüfen und daraus die Fahrzeugdaten (Räder, Umriss, Schwerpunkt) berechnen.
 */
import { CANVAS, DRAW_COLORS, DRAW_LIMITS, KART_WORLD_WIDTH, PART_INFO, WHEEL_SIZES, type PartKind, type TireKind, type WheelSize } from '../game-config';
import type { KartDrawing, PlacedPart, Stroke } from '../types';

export interface KartSpec {
  /** Zeichenflächen-Pixel → Welt: Massstab und Schwerpunkt in Pixeln */
  scale: number;
  comPx: [number, number];
  /** Räder relativ zum Schwerpunkt (Welt, y nach oben) */
  wheels: { x: number; y: number; r: number; tire: TireKind }[];
  /** Umriss der Karosserie als Prüfpunkte */
  hull: [number, number][];
  inertia: number;
  /** Teile (Rotor-Position lokal für die Anzeige) */
  rotor: [number, number] | null;
  rocket: boolean;
  spoiler: boolean;
  float: boolean;
  spikes: boolean;
  turbo: boolean;
  /** Sprungfeder: Position lokal (Hebel für das Drehmoment) */
  pogo: [number, number] | null;
  chute: boolean;
  rollbar: boolean;
  shield: boolean;
}

const SCALE = KART_WORLD_WIDTH / CANVAS.w;

/** einfaches Standard-Kart für alle, die nicht fertig geworden sind */
export const DEFAULT_DRAWING: KartDrawing = {
  strokes: [
    { c: '#3b82f6', w: 8, p: [70, 165, 70, 120, 140, 115, 175, 70, 255, 70, 290, 115, 335, 125, 335, 165, 70, 165] },
    { c: '#1f2937', w: 5, p: [190, 80, 190, 112, 270, 112, 250, 80, 190, 80] },
    { c: '#facc15', w: 6, p: [325, 135, 333, 135] },
  ],
  axles: [
    [120, 172],
    [290, 172],
  ],
  wheel: 'm',
  tires: ['normal', 'normal'],
  parts: [],
};

/** Kosten der Teile einer Zeichnung */
export function partsCost(d: Pick<KartDrawing, 'tires' | 'parts'>): number {
  let c = 0;
  for (const t of d.tires) if (t !== 'normal') c += PART_INFO[t === 'spring' ? 'tire-spring' : 'tire-heavy'].price;
  for (const p of d.parts) c += PART_INFO[p.k].price;
  return c;
}

const BODY_PARTS: PartKind[] = ['rotor', 'rocket', 'spoiler', 'float', 'ballast', 'spikes', 'turbo', 'pogo', 'chute', 'rollbar', 'shield'];

const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);

/** prüft und begrenzt eine Zeichnung vom Handy; null = unbrauchbar */
export function sanitizeDrawing(raw: unknown, maxCost = Infinity): KartDrawing | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const strokes: Stroke[] = [];
  let budget: number = DRAW_LIMITS.points;
  if (Array.isArray(d.strokes)) {
    for (const s of d.strokes.slice(0, DRAW_LIMITS.strokes)) {
      if (!s || typeof s !== 'object') continue;
      const st = s as Record<string, unknown>;
      const c = typeof st.c === 'string' && DRAW_COLORS.includes(st.c) ? st.c : DRAW_COLORS[0]!;
      const w = num(st.w, 2, 16) ?? 6;
      const p: number[] = [];
      if (Array.isArray(st.p)) {
        for (let i = 0; i + 1 < st.p.length && budget > 0; i += 2) {
          const x = num(st.p[i], 0, CANVAS.w);
          const y = num(st.p[i + 1], 0, CANVAS.h);
          if (x === null || y === null) continue;
          p.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
          budget--;
        }
      }
      if (p.length >= 2) strokes.push({ c, w, p });
    }
  }
  const wheel: WheelSize = d.wheel === 's' || d.wheel === 'l' ? d.wheel : 'm';
  const axles: [number, number][] = [];
  if (Array.isArray(d.axles)) {
    for (const a of d.axles.slice(0, 2)) {
      if (!Array.isArray(a)) continue;
      const x = num(a[0], 0, CANVAS.w);
      const y = num(a[1], 0, CANVAS.h);
      if (x !== null && y !== null) axles.push([x, y]);
    }
  }
  if (!strokes.length || axles.length !== 2) return null;
  // Achsen sortieren (hinten links, vorne rechts) und Mindestabstand erzwingen
  axles.sort((a, b) => a[0] - b[0]);
  const gap = Math.hypot(axles[1]![0] - axles[0]![0], axles[1]![1] - axles[0]![1]);
  if (gap < DRAW_LIMITS.minAxleGap) {
    const mx = (axles[0]![0] + axles[1]![0]) / 2;
    axles[0] = [Math.max(0, mx - DRAW_LIMITS.minAxleGap / 2), axles[0]![1]];
    axles[1] = [Math.min(CANVAS.w, mx + DRAW_LIMITS.minAxleGap / 2), axles[1]![1]];
  }
  // Reifen und Teile: jede Art höchstens einmal, nur so viel wie das Budget hergibt
  const tires: [TireKind, TireKind] = ['normal', 'normal'];
  if (Array.isArray(d.tires)) for (let i = 0; i < 2; i++) if (d.tires[i] === 'spring' || d.tires[i] === 'heavy') tires[i] = d.tires[i];
  // Achsen wurden sortiert – Reifen folgen ihrer Achse
  if (rawAxlesSwapped(d.axles)) tires.reverse();
  const parts: PlacedPart[] = [];
  if (Array.isArray(d.parts)) {
    for (const raw of d.parts.slice(0, 12)) {
      if (!raw || typeof raw !== 'object') continue;
      const pr = raw as Record<string, unknown>;
      const k = pr.k as PartKind;
      if (!BODY_PARTS.includes(k) || parts.some((p) => p.k === k)) continue;
      parts.push({ k, x: num(pr.x, 0, CANVAS.w) ?? CANVAS.w / 2, y: num(pr.y, 0, CANVAS.h) ?? CANVAS.h / 2 });
    }
  }
  const out: KartDrawing = { strokes, axles, wheel, tires, parts };
  while (partsCost(out) > maxCost) {
    if (out.parts.length) out.parts.pop();
    else if (out.tires[1] !== 'normal') out.tires[1] = 'normal';
    else out.tires[0] = 'normal';
  }
  return out;
}

function rawAxlesSwapped(raw: unknown): boolean {
  if (!Array.isArray(raw) || raw.length < 2 || !Array.isArray(raw[0]) || !Array.isArray(raw[1])) return false;
  const a = Number(raw[0][0]);
  const b = Number(raw[1][0]);
  return Number.isFinite(a) && Number.isFinite(b) && a > b;
}

/** konvexe Hülle (Monotone Chain) */
function convexHull(points: [number, number][]): [number, number][] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (const p of pts.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export function buildKartSpec(d: KartDrawing): KartSpec {
  const pts: [number, number][] = [];
  for (const s of d.strokes) for (let i = 0; i + 1 < s.p.length; i += 2) pts.push([s.p[i]!, s.p[i + 1]!]);
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const [a1, a2] = d.axles;
  const mx = (a1![0] + a2![0]) / 2;
  const my = (a1![1] + a2![1]) / 2;
  // Schwerpunkt: halb Zeichnung, halb zwischen den Achsen – so fährt auch Wildes noch
  let comPx: [number, number] = [(cx + mx) / 2, (cy + my) / 2];
  const has = (k: PartKind) => d.parts.find((p) => p.k === k);
  const ballast = has('ballast');
  // Ballast zieht den Schwerpunkt deutlich zu sich
  if (ballast) comPx = [comPx[0] + (ballast.x - comPx[0]) * 0.45, comPx[1] + (ballast.y - comPx[1]) * 0.45];
  const toLocal = (x: number, y: number): [number, number] => [(x - comPx[0]) * SCALE, (comPx[1] - y) * SCALE];
  const r = WHEEL_SIZES[d.wheel];
  const tires = d.tires ?? ['normal', 'normal'];
  const wheels = d.axles.map(([x, y], i) => {
    const [lx, ly] = toLocal(x, y);
    return { x: lx, y: ly, r, tire: tires[i] ?? 'normal' };
  });
  let hull = convexHull(pts).map(([x, y]) => toLocal(x, y));
  if (hull.length > 14) {
    const step = hull.length / 14;
    hull = Array.from({ length: 14 }, (_, i) => hull[Math.floor(i * step)]!);
  }
  const spread = hull.reduce((a, [x, y]) => a + x * x + y * y, 0) / Math.max(1, hull.length);
  let inertia = Math.max(900, spread * 1.0 + wheels.reduce((a, w) => a + (w.x * w.x + w.y * w.y) * (w.tire === 'heavy' ? 0.45 : 0.2), 0));
  if (ballast) inertia *= 1.25;
  const rotor = has('rotor');
  const pogo = has('pogo');
  return {
    scale: SCALE,
    comPx,
    wheels,
    hull,
    inertia,
    rotor: rotor ? toLocal(rotor.x, rotor.y) : null,
    rocket: !!has('rocket'),
    spoiler: !!has('spoiler'),
    float: !!has('float'),
    spikes: !!has('spikes'),
    turbo: !!has('turbo'),
    pogo: pogo ? toLocal(pogo.x, pogo.y) : null,
    chute: !!has('chute'),
    rollbar: !!has('rollbar'),
    shield: !!has('shield'),
  };
}
