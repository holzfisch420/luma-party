/**
 * Mini-Rallye – Kartenformat, Themen, Objekte, Hitboxen und Streckenanalyse (Client + Server).
 *
 * Eine Karte ist ein Raster aus quadratischen Feldern mit drei gleich langen Zeichenketten:
 *   tiles – Untergrund: . Boden · r Strasse · c Randstein · w Wasser · s Sand · b Booster · S Start/Ziel
 *           j Sprungschanze · i Extra-Kiste
 *   objs  – Objekte:    . nichts · 0–9 Block (Farbe) · T Tribüne · Buchstaben = Deko (siehe OBJ_DEFS)
 *   rot   – Drehung 0–3 (0 = hoch, 1 = rechts, 2 = runter, 3 = links) für Start, Booster, Schanze, Tribüne
 * Gleiche Felder verbinden sich beim Zeichnen zu einer abgerundeten Fläche.
 */
import { z } from 'zod';

export type TileChar = '.' | 'r' | 'c' | 'w' | 's' | 'b' | 'S' | 'j' | 'i';
export const TILE_CHARS: TileChar[] = ['.', 'r', 'c', 'w', 's', 'b', 'S', 'j', 'i'];

export const TILE_INFO: Record<Exclude<TileChar, '.'>, { name: string; color: string }> = {
  r: { name: 'Strasse', color: '#4a4e5a' },
  c: { name: 'Randstein', color: '#e63946' },
  w: { name: 'Wasser', color: '#2f8fdc' },
  s: { name: 'Sand', color: '#e9c46a' },
  b: { name: 'Booster', color: '#ff9f1c' },
  S: { name: 'Start/Ziel', color: '#ffffff' },
  j: { name: 'Sprungschanze', color: '#ffd23f' },
  i: { name: 'Extra-Kiste', color: '#c77dff' },
};

/** Sprungschanze: wie weit (Felder) die Fortschritts-Karte über eine Lücke springen darf */
export const JUMP_REACH = 5;

// ---------------------------------------------------------------- Themen

export type GroundKind = 'slow' | 'ice' | 'void' | 'lava' | 'firm';
export interface Theme {
  id: string;
  name: string;
  emoji: string;
  /** zwei Bodenfarben im Schachbrett */
  a: string;
  b: string;
  /** Hintergrund ausserhalb der Karte */
  outside: string;
  ground: GroundKind;
  /** Strassenfarbe */
  road: string;
}

export const THEMES: Theme[] = [
  { id: 'gras', name: 'Graslandschaft', emoji: '🌿', a: '#7ccf52', b: '#72c449', outside: '#5aa83a', ground: 'slow', road: '#4a4e5a' },
  { id: 'wueste', name: 'Wüste', emoji: '🏜️', a: '#f1d49b', b: '#ebca88', outside: '#d9b06a', ground: 'slow', road: '#6b5b4b' },
  { id: 'eis', name: 'Eislandschaft', emoji: '❄️', a: '#e4f5ff', b: '#d5edfb', outside: '#b9dcf2', ground: 'ice', road: '#5a6b7d' },
  { id: 'weltall', name: 'Weltall', emoji: '🪐', a: '#0d0b2a', b: '#0d0b2a', outside: '#05041a', ground: 'void', road: '#5b5f86' },
  { id: 'wolken', name: 'Wolken', emoji: '☁️', a: '#8fd3ff', b: '#8fd3ff', outside: '#74c4f5', ground: 'void', road: '#f2f6ff' },
  { id: 'lava', name: 'Vulkan', emoji: '🌋', a: '#c2410c', b: '#b8390a', outside: '#7c1d06', ground: 'lava', road: '#3b3238' },
  { id: 'strand', name: 'Strand', emoji: '🏖️', a: '#f7e7b5', b: '#f2dfa5', outside: '#e8d08c', ground: 'slow', road: '#7a7f8c' },
  { id: 'herbst', name: 'Herbstwald', emoji: '🍂', a: '#d98b3a', b: '#cf8134', outside: '#a8622a', ground: 'slow', road: '#4f4646' },
  { id: 'nacht', name: 'Stadt bei Nacht', emoji: '🌃', a: '#2a2d3e', b: '#262938', outside: '#171926', ground: 'firm', road: '#3e4257' },
];
export const THEME_IDS = THEMES.map((t) => t.id) as [string, ...string[]];
export const getTheme = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0]!;

// ---------------------------------------------------------------- Objekte

export type Hitbox = { t: 'circle'; r: number } | { t: 'box'; h: number; r: number } | null;
export interface ObjDef {
  char: string;
  name: string;
  kind: 'block' | 'stand' | 'deco';
  hit: Hitbox;
  /** kann gedreht werden */
  rot?: boolean;
}

export const BLOCK_COLORS = ['#ef476f', '#f78c2b', '#ffd23f', '#3bb273', '#2ec4b6', '#3a86ff', '#8338ec', '#ff70a6', '#f1f1f1', '#3d405b'];
export const BLOCK_NAMES = ['Rot', 'Orange', 'Gelb', 'Grün', 'Türkis', 'Blau', 'Lila', 'Pink', 'Weiss', 'Dunkel'];

export const OBJ_DEFS: ObjDef[] = [
  ...BLOCK_COLORS.map((_, i) => ({ char: String(i), name: `Block ${BLOCK_NAMES[i]}`, kind: 'block' as const, hit: { t: 'box' as const, h: 0.5, r: 0.12 } })),
  { char: 'T', name: 'Tribüne', kind: 'stand', hit: { t: 'box', h: 0.5, r: 0.06 }, rot: true },
  { char: 'B', name: 'Busch', kind: 'deco', hit: { t: 'circle', r: 0.36 } },
  { char: 'K', name: 'Kaktus', kind: 'deco', hit: { t: 'circle', r: 0.18 } },
  { char: 'R', name: 'Stein', kind: 'deco', hit: { t: 'circle', r: 0.26 } },
  { char: 'A', name: 'Baum', kind: 'deco', hit: { t: 'circle', r: 0.2 } },
  { char: 'P', name: 'Palme', kind: 'deco', hit: { t: 'circle', r: 0.15 } },
  { char: 'Y', name: 'Reifenstapel', kind: 'deco', hit: { t: 'circle', r: 0.33 } },
  { char: 'H', name: 'Hütchen', kind: 'deco', hit: { t: 'circle', r: 0.12 } },
  { char: 'L', name: 'Heuballen', kind: 'deco', hit: { t: 'box', h: 0.4, r: 0.1 } },
  { char: 'F', name: 'Fass', kind: 'deco', hit: { t: 'circle', r: 0.24 } },
  { char: 'M', name: 'Schneemann', kind: 'deco', hit: { t: 'circle', r: 0.28 } },
  { char: 'X', name: 'Asteroid', kind: 'deco', hit: { t: 'circle', r: 0.42 } },
  { char: 'G', name: 'Kristall', kind: 'deco', hit: { t: 'circle', r: 0.22 } },
  { char: 'Q', name: 'Leuchtsäule', kind: 'deco', hit: { t: 'circle', r: 0.14 } },
  { char: 'Z', name: 'Blumen', kind: 'deco', hit: null },
];
const OBJ_BY_CHAR = new Map(OBJ_DEFS.map((d) => [d.char, d]));
export const objDef = (c: string) => OBJ_BY_CHAR.get(c);
export const OBJ_CHARS = ['.', ...OBJ_DEFS.map((d) => d.char)];

// ---------------------------------------------------------------- Karte

export const SIZES = { S: [20, 12], M: [26, 15], L: [32, 18] } as const;
export type SizeId = keyof typeof SIZES;

export interface RallyeMap {
  id?: string;
  name: string;
  theme: string;
  w: number;
  h: number;
  laps: number;
  tiles: string;
  objs: string;
  rot: string;
}

const tileRe = new RegExp(`^[${TILE_CHARS.join('').replace('.', '\\.')}]*$`);
const objRe = new RegExp(`^[${OBJ_CHARS.join('').replace('.', '\\.')}]*$`);

export const rallyeMapSchema = z
  .object({
    id: z.string().max(80).optional(),
    name: z.string().max(60),
    theme: z.enum(THEME_IDS),
    w: z.number().int().min(8).max(40),
    h: z.number().int().min(6).max(24),
    laps: z.number().int().min(1).max(9),
    tiles: z.string().max(40 * 24).regex(tileRe),
    objs: z.string().max(40 * 24).regex(objRe),
    rot: z.string().max(40 * 24).regex(/^[0-3]*$/),
  })
  .refine((m) => m.tiles.length === m.w * m.h && m.objs.length === m.w * m.h && m.rot.length === m.w * m.h, 'Kartengrösse passt nicht');

export function emptyMap(size: SizeId = 'M', theme = 'gras'): RallyeMap {
  const [w, h] = SIZES[size];
  const n = w * h;
  return { name: 'Neue Strecke', theme, w, h, laps: 3, tiles: '.'.repeat(n), objs: '.'.repeat(n), rot: '0'.repeat(n) };
}

/** Karte auf neue Grösse bringen (oben links bleibt) */
export function resizeMap(m: RallyeMap, w: number, h: number): RallyeMap {
  let tiles = '';
  let objs = '';
  let rot = '';
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = x < m.w && y < m.h;
      const i = y * m.w + x;
      tiles += inside ? m.tiles[i] : '.';
      objs += inside ? m.objs[i] : '.';
      rot += inside ? m.rot[i] : '0';
    }
  return { ...m, w, h, tiles, objs, rot };
}

export const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export const idx = (m: { w: number }, x: number, y: number) => y * m.w + x;
export const inside = (m: { w: number; h: number }, x: number, y: number) => x >= 0 && y >= 0 && x < m.w && y < m.h;
export const tileAt = (m: RallyeMap, x: number, y: number): TileChar => (inside(m, x, y) ? (m.tiles[idx(m, x, y)] as TileChar) : '.');
export const objAt = (m: RallyeMap, x: number, y: number) => (inside(m, x, y) ? m.objs[idx(m, x, y)]! : '.');
export const rotAt = (m: RallyeMap, x: number, y: number) => (inside(m, x, y) ? Number(m.rot[idx(m, x, y)]) : 0);

const setChar = (s: string, i: number, c: string) => s.slice(0, i) + c + s.slice(i + 1);
export function withCell(m: RallyeMap, x: number, y: number, p: { tile?: string; obj?: string; rot?: number }): RallyeMap {
  if (!inside(m, x, y)) return m;
  const i = idx(m, x, y);
  return {
    ...m,
    tiles: p.tile !== undefined ? setChar(m.tiles, i, p.tile) : m.tiles,
    objs: p.obj !== undefined ? setChar(m.objs, i, p.obj) : m.objs,
    rot: p.rot !== undefined ? setChar(m.rot, i, String(p.rot & 3)) : m.rot,
  };
}

// ---------------------------------------------------------------- Fahreigenschaften

export interface Surface {
  /** Höchsttempo in Feldern pro Sekunde */
  max: number;
  /** Seitenhaftung */
  grip: number;
  /** Gefahr: Auto versinkt/fällt/verbrennt */
  hazard: 'water' | 'void' | 'lava' | null;
  boost: boolean;
  /** Kosten für die Fortschritts-Karte (Infinity = nicht befahrbar) */
  cost: number;
}

export function surfaceAt(m: RallyeMap, theme: Theme, x: number, y: number): Surface {
  const t = tileAt(m, Math.floor(x), Math.floor(y));
  switch (t) {
    case 'r':
    case 'S':
    case 'j':
    case 'i':
      return { max: 5.4, grip: 9, hazard: null, boost: false, cost: 1 };
    case 'c':
      return { max: 5.1, grip: 9, hazard: null, boost: false, cost: 1 };
    case 'b':
      return { max: 5.4, grip: 9, hazard: null, boost: true, cost: 1 };
    case 's':
      return { max: 2.5, grip: 6, hazard: null, boost: false, cost: 2.5 };
    case 'w':
      return { max: 2, grip: 2, hazard: 'water', boost: false, cost: Infinity };
    default:
      switch (theme.ground) {
        case 'slow':
          return { max: 3.1, grip: 7, hazard: null, boost: false, cost: 4 };
        case 'ice':
          return { max: 4.3, grip: 1.1, hazard: null, boost: false, cost: 3 };
        case 'firm':
          return { max: 3.8, grip: 7.5, hazard: null, boost: false, cost: 3 };
        case 'void':
          return { max: 2, grip: 2, hazard: 'void', boost: false, cost: Infinity };
        case 'lava':
          return { max: 2, grip: 2, hazard: 'lava', boost: false, cost: Infinity };
      }
  }
}

/** Feld ist durch ein festes Objekt (Block/Tribüne) komplett gesperrt */
export const solidCell = (m: RallyeMap, x: number, y: number) => {
  const d = objDef(objAt(m, x, y));
  return !!d && d.kind !== 'deco';
};

// ---------------------------------------------------------------- Analyse

export interface Analysis {
  ok: boolean;
  errors: string[];
  /** Fortschritt pro Feld ab der Startlinie (Infinity = nicht erreichbar) */
  field: Float32Array;
  /** Länge einer Runde in Fortschritts-Einheiten */
  lapLen: number;
  startCells: number[];
  dir: number;
  /** Startaufstellung: Position und Blickrichtung (rad, 0 = rechts) */
  grid: { x: number; y: number; a: number }[];
}

export const ROADISH = new Set(['r', 'c', 'b', 'S', 's', 'j', 'i']);
/** Kosten für die Fortschritts-Karte: nur auf der Strecke (Boden zählt nicht – sonst Abkürzung um die Linie) */
const TRACK_COST: Record<string, number> = { r: 1, c: 1, b: 1, S: 1, s: 1.6, j: 1, i: 1 };

/**
 * Start/Ziel-Linie finden (alle S-Felder, quer zur Fahrtrichtung über die ganze Strassenbreite verlängert),
 * dann per Dijkstra die Fortschritts-Karte vorwärts ab der Linie berechnen.
 */
export function analyze(m: RallyeMap): Analysis {
  const theme = getTheme(m.theme);
  const n = m.w * m.h;
  const field = new Float32Array(n).fill(Infinity);
  const errors: string[] = [];
  const fail = (e: string): Analysis => ({ ok: false, errors: [...errors, e], field, lapLen: 1, startCells: [], dir: 0, grid: [] });

  const starts: number[] = [];
  for (let i = 0; i < n; i++) if (m.tiles[i] === 'S') starts.push(i);
  if (!starts.length) return fail('Setze eine Start/Ziel-Linie auf die Strecke.');
  const dir = Number(m.rot[starts[0]!]);
  const [dx, dy] = DIRS[dir]!;
  // Linie quer verlängern
  const line = new Set(starts);
  const px = dy !== 0 ? 1 : 0;
  const py = dx !== 0 ? 1 : 0;
  for (const s of starts) {
    const sx = s % m.w;
    const sy = Math.floor(s / m.w);
    for (const sgn of [1, -1]) {
      let k = 1;
      for (;;) {
        const x = sx + px * k * sgn;
        const y = sy + py * k * sgn;
        if (!inside(m, x, y) || !ROADISH.has(tileAt(m, x, y)) || solidCell(m, x, y)) break;
        line.add(idx(m, x, y));
        k++;
      }
    }
  }
  const cost = (x: number, y: number) => (solidCell(m, x, y) ? Infinity : (TRACK_COST[tileAt(m, x, y)] ?? Infinity));
  const passable = (x: number, y: number) => !solidCell(m, x, y) && !surfaceAt(m, theme, x + 0.5, y + 0.5).hazard;
  // gesperrt: Felder direkt hinter der Linie (damit der Weg vorwärts geht)
  const behind = new Set<number>();
  for (const s of line) {
    const x = (s % m.w) - dx;
    const y = Math.floor(s / m.w) - dy;
    if (inside(m, x, y) && !line.has(idx(m, x, y))) behind.add(idx(m, x, y));
  }
  // Dijkstra (kleine Raster – einfache Prioritätsliste reicht)
  const open: number[] = [];
  for (const s of line) {
    field[s] = 0;
    open.push(s);
  }
  const done = new Uint8Array(n);
  while (open.length) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (field[open[k]!]! < field[open[bi]!]!) bi = k;
    const cur = open[bi]!;
    open[bi] = open[open.length - 1]!;
    open.pop();
    if (done[cur]) continue;
    done[cur] = 1;
    const cx = cur % m.w;
    const cy = Math.floor(cur / m.w);
    for (let ox = -1; ox <= 1; ox++)
      for (let oy = -1; oy <= 1; oy++) {
        if (!ox && !oy) continue;
        const x = cx + ox;
        const y = cy + oy;
        if (!inside(m, x, y)) continue;
        const ni = idx(m, x, y);
        if (done[ni]) continue;
        // von der Linie aus nicht rückwärts
        if (line.has(cur) && behind.has(ni)) continue;
        if (line.has(cur) && ox * dx + oy * dy <= 0 && !line.has(ni)) continue;
        const c = cost(x, y);
        if (!Number.isFinite(c)) continue;
        if (ox && oy && (!Number.isFinite(cost(cx + ox, cy)) || !Number.isFinite(cost(cx, cy + oy)))) continue;
        const d = field[cur]! + c * (ox && oy ? Math.SQRT2 : 1);
        if (d < field[ni]!) {
          field[ni] = d;
          open.push(ni);
        }
      }
    // Sprungschanze: über die Lücke in Schanzenrichtung zum nächsten Streckenfeld
    if (m.tiles[cur] === 'j') {
      const [jx, jy] = DIRS[Number(m.rot[cur])]!;
      let gap = false;
      for (let k = 1; k <= JUMP_REACH; k++) {
        const x = cx + jx * k;
        const y = cy + jy * k;
        if (!inside(m, x, y) || solidCell(m, x, y)) break;
        const c = TRACK_COST[tileAt(m, x, y)];
        if (c === undefined) {
          gap = true;
          continue;
        }
        if (!gap) break;
        const ni = idx(m, x, y);
        const d = field[cur]! + k;
        if (!done[ni] && d < field[ni]!) {
          field[ni] = d;
          open.push(ni);
        }
        break;
      }
    }
  }
  let lapLen = 0;
  for (const b of behind) if (Number.isFinite(field[b]!)) lapLen = Math.max(lapLen, field[b]! + 1);
  // Boden neben der Strecke bekommt den Wert des nächsten Streckenfelds (bis 3 Felder weit)
  let front = [...Array(n).keys()].filter((i) => Number.isFinite(field[i]!));
  for (let step = 0; step < 3; step++) {
    const next: number[] = [];
    for (const cur of front) {
      const cx = cur % m.w;
      const cy = Math.floor(cur / m.w);
      for (const [ox, oy] of DIRS) {
        const x = cx + ox;
        const y = cy + oy;
        if (!inside(m, x, y) || !passable(x, y)) continue;
        const ni = idx(m, x, y);
        if (Number.isFinite(field[ni]!)) continue;
        field[ni] = field[cur]!;
        next.push(ni);
      }
    }
    front = next;
  }
  if (!lapLen || lapLen < 8) return fail('Die Strecke muss ein geschlossener Rundkurs sein – vom Start einmal rundherum zurück zur Linie.');

  // Startaufstellung: Felder hinter der Linie, je zwei Autos pro Feld
  const grid: { x: number; y: number; a: number }[] = [];
  const a = Math.atan2(dy, dx);
  const lineCells = [...line].sort((p, q) => (px ? (p % m.w) - (q % m.w) : Math.floor(p / m.w) - Math.floor(q / m.w)));
  for (let row = 1; row <= 6 && grid.length < 8; row++) {
    for (const s of lineCells) {
      const x = (s % m.w) - dx * row;
      const y = Math.floor(s / m.w) - dy * row;
      if (!inside(m, x, y) || !passable(x, y)) continue;
      for (const off of [-0.24, 0.24]) grid.push({ x: x + 0.5 + px * off + dx * 0.15, y: y + 0.5 + py * off + dy * 0.15, a });
    }
  }
  if (grid.length < 2) return fail('Hinter der Startlinie ist kein Platz für die Startaufstellung.');
  return { ok: true, errors, field, lapLen, startCells: [...line], dir, grid: grid.slice(0, 8) };
}

/** Fortschritt an einer Position (Feld-genau) */
export function progressAt(m: RallyeMap, a: Analysis, x: number, y: number): number {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (!inside(m, cx, cy)) return NaN;
  const v = a.field[idx(m, cx, cy)]!;
  return Number.isFinite(v) ? v : NaN;
}

/** kurzer Schlüssel für den Inhalt einer Strecke (Rundenrekorde) */
export function mapKey(m: RallyeMap): string {
  let h = 0x811c9dc5;
  const str = `${m.theme}|${m.w}x${m.h}|${m.tiles}|${m.objs}|${m.rot}`;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${m.w}${m.h}-${(h >>> 0).toString(36)}`;
}
