/**
 * Mini-Rallye – Fahrphysik in Feld-Einheiten (rein, ohne Server – gut testbar).
 * Gas gibt das Auto selbst; links/rechts lenkt, beide zusammen bremsen (langsam: rückwärts).
 */
import { analyze, DIRS, getTheme, idx, inside, objAt, objDef, progressAt, rotAt, solidCell, surfaceAt, tileAt, type Analysis, type RallyeMap, type Theme } from './map';

export const DT = 1 / 60;
export const CAR_R = 0.19;
const ACC = 8.5;
const BOOST_ACC = 22;
const BOOST_MAX = 8.6;
const BOOST_S = 0.95;
const BRAKE = 14;
const REVERSE_MAX = 1.6;
const STEER = 4.8;
const SINK_S = 1.1;
const GHOST_S = 1.3;

export interface SimCar {
  x: number;
  y: number;
  a: number;
  vx: number;
  vy: number;
  left: boolean;
  right: boolean;
  boostT: number;
  sinkT: number;
  sinkKind: 'water' | 'void' | 'lava' | null;
  hazardT: number;
  ghostT: number;
  lastSafe: number;
  lap: number;
  prog: number;
  best: number;
  progHist: number[];
  wrongWay: boolean;
  offroad: boolean;
  surface: string;
  skid: boolean;
  finished: boolean;
  /** Sprung: verbleibende / gesamte Flugzeit */
  airT: number;
  airMax: number;
  jumpCool: number;
  /** Dreher nach Treffer (Ölfleck, Rakete, Schockwelle) */
  spinT: number;
  spinDir: number;
  shieldT: number;
  /** Motorleistung (Computerfahrer-Stärke) */
  power: number;
}

/** Höhe über dem Boden (0..1) während eines Sprungs */
export const airHeight = (c: SimCar) => (c.airT > 0 && c.airMax > 0 ? Math.sin(Math.PI * (1 - c.airT / c.airMax)) : 0);

export type SimEvent = { t: 'jump' } | { t: 'land' } | { t: 'wall'; f: number } | { t: 'sink'; k: 'water' | 'void' | 'lava' } | { t: 'boost' } | { t: 'respawn' } | { t: 'lap'; lap: number };

export class Track {
  readonly theme: Theme;
  readonly an: Analysis;
  constructor(readonly map: RallyeMap) {
    this.theme = getTheme(map.theme);
    this.an = analyze(map);
  }
  prog(x: number, y: number) {
    return progressAt(this.map, this.an, x, y);
  }
}

export function newCar(x: number, y: number, a: number, m: RallyeMap): SimCar {
  return {
    x, y, a, vx: 0, vy: 0, left: false, right: false, boostT: 0, sinkT: 0, sinkKind: null, hazardT: 0, ghostT: 0,
    lastSafe: idx(m, Math.floor(x), Math.floor(y)), lap: 0, prog: 0, best: 0, progHist: [], wrongWay: false, offroad: false, surface: 'r', skid: false, finished: false,
    airT: 0, airMax: 0, jumpCool: 0, spinT: 0, spinDir: 1, shieldT: 0, power: 1,
  };
}

/** Abstand eines Punkts zu einer abgerundeten Box (h = halbe Kante, r = Eckradius); negativ = drin */
function roundBox(px: number, py: number, h: number, r: number): { d: number; nx: number; ny: number } {
  const qx = Math.abs(px) - (h - r);
  const qy = Math.abs(py) - (h - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const outside = Math.hypot(ox, oy);
  const d = outside + Math.min(Math.max(qx, qy), 0) - r;
  let nx: number;
  let ny: number;
  if (outside > 1e-6) {
    nx = (ox / outside) * Math.sign(px);
    ny = (oy / outside) * Math.sign(py);
  } else if (qx > qy) {
    nx = Math.sign(px) || 1;
    ny = 0;
  } else {
    nx = 0;
    ny = Math.sign(py) || 1;
  }
  return { d, nx, ny };
}

/** Kollisionen mit Objekten und Kartenrand; gibt die Aufprallstärke zurück */
function collide(c: SimCar, m: RallyeMap, air = false): number {
  let hit = 0;
  const push = (nx: number, ny: number, depth: number) => {
    c.x += nx * depth;
    c.y += ny * depth;
    const vn = c.vx * nx + c.vy * ny;
    if (vn < 0) {
      hit = Math.max(hit, -vn);
      c.vx -= vn * nx * 1.45;
      c.vy -= vn * ny * 1.45;
      // etwas Reibung entlang der Wand
      c.vx *= 0.82;
      c.vy *= 0.82;
    }
  };
  const cx = Math.floor(c.x);
  const cy = Math.floor(c.y);
  for (let oy = -1; oy <= 1; oy++)
    for (let ox = -1; ox <= 1; ox++) {
      const x = cx + ox;
      const y = cy + oy;
      if (!inside(m, x, y)) continue;
      const d = objDef(objAt(m, x, y));
      if (!d?.hit || (air && d.kind === 'deco')) continue;
      const px = c.x - (x + 0.5);
      const py = c.y - (y + 0.5);
      if (d.hit.t === 'circle') {
        const dist = Math.hypot(px, py);
        const pen = d.hit.r + CAR_R - dist;
        if (pen > 0 && dist > 1e-6) push(px / dist, py / dist, pen);
      } else {
        const b = roundBox(px, py, d.hit.h, d.hit.r);
        // innere Kanten zwischen gleichen Blöcken ignorieren: Normal zeigt in einen anderen festen Block
        if (b.d < CAR_R) {
          const nxCell = x + Math.round(b.nx);
          const nyCell = y + Math.round(b.ny);
          if (d.kind !== 'deco' && (Math.abs(b.nx) > 0.9 || Math.abs(b.ny) > 0.9) && solidCell(m, nxCell, nyCell)) continue;
          push(b.nx, b.ny, CAR_R - b.d);
        }
      }
    }
  // Kartenrand
  if (c.x < CAR_R) push(1, 0, CAR_R - c.x);
  if (c.y < CAR_R) push(0, 1, CAR_R - c.y);
  if (c.x > m.w - CAR_R) push(-1, 0, c.x - (m.w - CAR_R));
  if (c.y > m.h - CAR_R) push(0, -1, c.y - (m.h - CAR_R));
  return hit;
}

/** Wiederbelebung auf dem letzten sicheren Feld, Blick in Fahrtrichtung */
export function respawn(c: SimCar, t: Track) {
  const m = t.map;
  const sx = c.lastSafe % m.w;
  const sy = Math.floor(c.lastSafe / m.w);
  c.x = sx + 0.5;
  c.y = sy + 0.5;
  // Richtung: Nachbar mit etwas grösserem Fortschritt
  const here = t.an.field[c.lastSafe]!;
  let best = -Infinity;
  let ba = c.a;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const nx = Math.round(Math.cos(a));
    const ny = Math.round(Math.sin(a));
    if (!inside(m, sx + nx, sy + ny)) continue;
    const v = t.an.field[idx(m, sx + nx, sy + ny)]!;
    if (!Number.isFinite(v)) continue;
    // nur in Richtung befahrbarer, ungefährlicher Felder schauen
    if (surfaceAt(m, t.theme, sx + nx + 0.5, sy + ny + 0.5).hazard || solidCell(m, sx + nx, sy + ny)) continue;
    let gain = v - here;
    if (!'rcbSsji'.includes(tileAt(m, sx + nx, sy + ny))) gain -= 0.5;
    if (gain < -t.an.lapLen / 2) gain += t.an.lapLen;
    if (gain > best) {
      best = gain;
      ba = Math.atan2(ny, nx);
    }
  }
  c.a = ba;
  c.vx = c.vy = 0;
  c.sinkT = 0;
  c.sinkKind = null;
  c.hazardT = 0;
  c.boostT = 0;
  c.ghostT = GHOST_S;
}

/** ein Simulationsschritt für ein Auto */
export function stepCar(c: SimCar, t: Track, canDrive: boolean, ev: (e: SimEvent) => void) {
  const m = t.map;
  if (c.sinkT > 0) {
    c.sinkT += DT;
    c.vx *= 0.9;
    c.vy *= 0.9;
    c.x += c.vx * DT;
    c.y += c.vy * DT;
    if (c.sinkT > SINK_S) {
      respawn(c, t);
      ev({ t: 'respawn' });
    }
    return;
  }
  c.ghostT = Math.max(0, c.ghostT - DT);
  c.shieldT = Math.max(0, c.shieldT - DT);
  c.jumpCool = Math.max(0, c.jumpCool - DT);
  if (c.spinT > 0) {
    c.spinT = Math.max(0, c.spinT - DT);
    c.a += c.spinDir * 11 * DT;
  }
  // in der Luft: keine Kontrolle, keine Gefahren – nur fliegen
  if (c.airT > 0) {
    c.airT = Math.max(0, c.airT - DT);
    c.vx *= 1 - 0.15 * DT;
    c.vy *= 1 - 0.15 * DT;
    c.x += c.vx * DT;
    c.y += c.vy * DT;
    collide(c, m, true);
    c.skid = false;
    if (c.airT === 0) {
      ev({ t: 'land' });
      c.jumpCool = 0.3;
    }
    trackProgress(c, t, ev, canDrive && !c.finished);
    return;
  }
  const s = surfaceAt(m, t.theme, c.x, c.y);
  const ch = tileAt(m, Math.floor(c.x), Math.floor(c.y));
  c.surface = ch;
  c.offroad = ch === '.' || ch === 's';
  const fx = Math.cos(c.a);
  const fy = Math.sin(c.a);
  let fwd = c.vx * fx + c.vy * fy;
  let lat = -c.vx * fy + c.vy * fx;
  const drive = canDrive && !c.finished && c.spinT === 0;
  const brake = drive && c.left && c.right;
  if (s.boost && drive) {
    if (c.boostT < BOOST_S - 0.3) ev({ t: 'boost' });
    c.boostT = BOOST_S;
  }
  c.boostT = Math.max(0, c.boostT - DT);
  const steering = drive && c.left !== c.right;
  // beim Lenken etwas Tempo verlieren – so passen auch enge Kurven
  const max = (c.boostT > 0 ? BOOST_MAX : s.max) * (steering ? 0.76 : 1) * c.power;
  if (brake) {
    if (fwd > 0.3) fwd = Math.max(0, fwd - BRAKE * DT);
    else fwd = Math.max(-REVERSE_MAX, fwd - ACC * 0.5 * DT);
  } else if (drive) {
    if (fwd < max) fwd = Math.min(max, fwd + (c.boostT > 0 ? BOOST_ACC : ACC * c.power) * DT);
  } else fwd *= 1 - (c.spinT > 0 ? 3 : 2.2) * DT;
  // zu schnell für den Untergrund: abbremsen
  if (fwd > max) fwd -= (fwd - max) * 3.2 * DT;
  // Lenken (rückwärts umgekehrt)
  const steer = drive && !brake ? (c.right ? 1 : 0) - (c.left ? 1 : 0) : 0;
  // auch fast im Stand drehbar (an der Wand nicht stecken bleiben)
  const steerF = Math.max(0.6, Math.min(1, Math.abs(fwd) / 0.8)) * (fwd >= -0.05 ? 1 : -1);
  c.a += steer * STEER * steerF * DT;
  // Seitenhaftung
  const grip = c.spinT > 0 ? 1.5 : c.boostT > 0 ? s.grip * 0.8 : s.grip;
  c.skid = Math.abs(lat) > 1.1 || (brake && fwd > 2);
  lat *= Math.exp(-grip * DT);
  const nfx = Math.cos(c.a);
  const nfy = Math.sin(c.a);
  c.vx = nfx * fwd - nfy * lat;
  c.vy = nfy * fwd + nfx * lat;
  c.x += c.vx * DT;
  c.y += c.vy * DT;
  const hit = collide(c, m);
  if (hit > 1.2) ev({ t: 'wall', f: hit });
  // Sprungschanze: in Schanzenrichtung mit Tempo drauf → abheben
  const jx = Math.floor(c.x);
  const jy = Math.floor(c.y);
  if (tileAt(m, jx, jy) === 'j' && c.jumpCool === 0) {
    const [dx, dy] = DIRS[rotAt(m, jx, jy)]!;
    const along = c.vx * dx + c.vy * dy;
    if (along > 2.2) {
      const sp = Math.max(Math.hypot(c.vx, c.vy), 5.6 * Math.min(1, c.power + 0.05));
      // die Schanze richtet das Auto grösstenteils gerade aus
      const ra = Math.atan2(dy, dx);
      let da = Math.atan2(c.vy, c.vx) - ra;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const va = ra + da * 0.2;
      c.vx = Math.cos(va) * sp;
      c.vy = Math.sin(va) * sp;
      let fa = c.a - ra;
      while (fa > Math.PI) fa -= 2 * Math.PI;
      while (fa < -Math.PI) fa += 2 * Math.PI;
      c.a = ra + fa * 0.3;
      c.airMax = c.airT = 0.35 + sp * 0.065;
      ev({ t: 'jump' });
      trackProgress(c, t, ev, drive);
      return;
    }
  }
  // Gefahren
  const s2 = surfaceAt(m, t.theme, c.x, c.y);
  if (s2.hazard && c.ghostT <= 0) {
    c.hazardT += DT;
    if (c.hazardT > 0.1) {
      c.sinkT = DT;
      c.sinkKind = s2.hazard;
      ev({ t: 'sink', k: s2.hazard });
      return;
    }
  } else c.hazardT = 0;
  // sicheres Feld merken
  const cx = Math.floor(c.x);
  const cy = Math.floor(c.y);
  if (!s2.hazard && inside(m, cx, cy) && Number.isFinite(t.an.field[idx(m, cx, cy)]!)) c.lastSafe = idx(m, cx, cy);
  trackProgress(c, t, ev, drive);
}

/** Fortschritt, Runden und Falschfahrer-Erkennung */
function trackProgress(c: SimCar, t: Track, ev: (e: SimEvent) => void, drive: boolean) {
  // Fortschritt & Runden
  const p = t.prog(c.x, c.y);
  if (!Number.isNaN(p)) {
    const L = t.an.lapLen;
    if (c.prog > 0.6 * L && p < 0.3 * L) {
      c.lap++;
      ev({ t: 'lap', lap: c.lap });
    } else if (c.prog < 0.3 * L && p > 0.6 * L) c.lap--;
    c.prog = p;
  }
  const total = c.lap * t.an.lapLen + c.prog;
  c.progHist.push(total);
  if (c.progHist.length > 60) c.progHist.shift();
  c.wrongWay = drive && c.progHist.length >= 60 && c.progHist[0]! - total > 1.5;
}

/** Autos untereinander anstossen; gibt Treffer (Mittelpunkt, Stärke) zurück */
export function carCollisions(cars: SimCar[]): { x: number; y: number; f: number }[] {
  const hits: { x: number; y: number; f: number }[] = [];
  for (let i = 0; i < cars.length; i++)
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i]!;
      const b = cars[j]!;
      if (a.sinkT > 0 || b.sinkT > 0 || a.ghostT > 0 || b.ghostT > 0 || a.airT > 0 || b.airT > 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_R * 2;
      if (d >= min || d < 1e-6) continue;
      const nx = dx / d;
      const ny = dy / d;
      const pen = (min - d) / 2;
      a.x -= nx * pen;
      a.y -= ny * pen;
      b.x += nx * pen;
      b.y += ny * pen;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const j2 = -rel * 0.9;
        a.vx -= nx * j2;
        a.vy -= ny * j2;
        b.vx += nx * j2;
        b.vy += ny * j2;
        if (-rel > 1) hits.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, f: -rel });
      }
    }
  return hits;
}

export const totalProgress = (c: SimCar, t: Track) => c.lap * t.an.lapLen + c.prog;
