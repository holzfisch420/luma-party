/**
 * Mini-Rallye – Zeichnen mit Canvas 2D (Fernseher, Editor, Vorschaubilder).
 * Alle Funktionen arbeiten in Feld-Einheiten (1 = ein Rasterfeld); der Aufrufer skaliert.
 * Gleiche Felder verschmelzen zu einer abgerundeten Fläche (konvexe Ecken rund, Innenecken mit Hohlkehle).
 */
import { BLOCK_COLORS, DIRS, getTheme, inside, objAt, objDef, rotAt, tileAt, type RallyeMap, type Theme } from './map';

type Ctx = CanvasRenderingContext2D;
const R = 0.34;
const EPS = 0.02;

/** deterministischer Zufall pro Feld */
export function hash2(x: number, y: number, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Fläche aller Felder, für die `same` gilt – mit runden Aussenecken (Hohlkehlen: filletPath) */
export function mergedPath(m: { w: number; h: number }, same: (x: number, y: number) => boolean, r = R): Path2D {
  const p = new Path2D();
  const S = (x: number, y: number) => inside(m, x, y) && same(x, y);
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      if (S(x, y)) {
        const n = S(x, y - 1);
        const s = S(x, y + 1);
        const w = S(x - 1, y);
        const e = S(x + 1, y);
        const x0 = x - (w ? EPS : 0);
        const x1 = x + 1 + (e ? EPS : 0);
        const y0 = y - (n ? EPS : 0);
        const y1 = y + 1 + (s ? EPS : 0);
        const tl = !n && !w ? r : 0;
        const tr = !n && !e ? r : 0;
        const br = !s && !e ? r : 0;
        const bl = !s && !w ? r : 0;
        p.moveTo(x0 + tl, y0);
        p.lineTo(x1 - tr, y0);
        if (tr) p.arcTo(x1, y0, x1, y0 + tr, tr);
        else p.lineTo(x1, y0);
        p.lineTo(x1, y1 - br);
        if (br) p.arcTo(x1, y1, x1 - br, y1, br);
        else p.lineTo(x1, y1);
        p.lineTo(x0 + bl, y1);
        if (bl) p.arcTo(x0, y1, x0, y1 - bl, bl);
        else p.lineTo(x0, y1);
        p.lineTo(x0, y0 + tl);
        if (tl) p.arcTo(x0, y0, x0 + tl, y0, tl);
        else p.lineTo(x0, y0);
        p.closePath();
      }
    }
  return p;
}

/** Hohlkehlen separat (die Kurve muss zur Ecke hin gewölbt sein) */
function filletPath(m: { w: number; h: number }, same: (x: number, y: number) => boolean, r = R): Path2D {
  const p = new Path2D();
  const S = (x: number, y: number) => inside(m, x, y) && same(x, y);
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      if (S(x, y)) continue;
      for (const [ox, oy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        if (!S(x + ox, y) || !S(x, y + oy)) continue;
        const px = x + (ox > 0 ? 1 : 0);
        const py = y + (oy > 0 ? 1 : 0);
        const sx = -ox;
        const sy = -oy;
        // Mittelpunkt des Viertelkreises liegt diagonal im Feld
        const cx = px + sx * r;
        const cy = py + sy * r;
        p.moveTo(px, py);
        p.lineTo(px + sx * r, py);
        // Kreisbogen von (px+sx*r, py) nach (px, py+sy*r) um (cx, cy)
        const start = Math.atan2(py - cy, px + sx * r - cx);
        const end = Math.atan2(py + sy * r - cy, px - cx);
        p.arc(cx, cy, r, start, end, sx * sy > 0);
        p.closePath();
      }
    }
  return p;
}

/** Fläche inkl. Hohlkehlen */
export function shapeOf(m: { w: number; h: number }, same: (x: number, y: number) => boolean, r = R): Path2D {
  const p = mergedPath(m, same, r);
  p.addPath(filletPath(m, same, r));
  return p;
}

// ---------------------------------------------------------------- Muster

const patterns = new Map<string, CanvasPattern | null>();
function stripePattern(ctx: Ctx, a: string, b: string, scale: number): CanvasPattern | null {
  const key = `${a}${b}${scale}`;
  if (patterns.has(key)) return patterns.get(key)!;
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d')!;
  g.fillStyle = a;
  g.fillRect(0, 0, 16, 16);
  g.strokeStyle = b;
  g.lineWidth = 5.6;
  for (let i = -16; i <= 32; i += 16) {
    g.beginPath();
    g.moveTo(i, 16);
    g.lineTo(i + 16, 0);
    g.stroke();
  }
  const pat = ctx.createPattern(c, 'repeat');
  pat?.setTransform(new DOMMatrix().scale(scale / 16));
  patterns.set(key, pat);
  return pat;
}

// ---------------------------------------------------------------- Boden

function drawGround(ctx: Ctx, m: RallyeMap, th: Theme) {
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      ctx.fillStyle = (x + y) % 2 ? th.b : th.a;
      ctx.fillRect(x, y, 1.01, 1.01);
    }
  ctx.save();
  switch (th.id) {
    case 'weltall':
      for (let i = 0; i < m.w * m.h * 0.9; i++) {
        const x = hash2(i, 1) * m.w;
        const y = hash2(i, 2) * m.h;
        const s = hash2(i, 3);
        ctx.fillStyle = s > 0.92 ? '#ffd6ff' : s > 0.85 ? '#a5d8ff' : '#ffffff';
        ctx.globalAlpha = 0.35 + s * 0.6;
        ctx.beginPath();
        ctx.arc(x, y, 0.015 + s * s * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.25;
      for (let i = 0; i < 3; i++) {
        const g = ctx.createRadialGradient(hash2(i, 9) * m.w, hash2(i, 8) * m.h, 0, hash2(i, 9) * m.w, hash2(i, 8) * m.h, 5);
        g.addColorStop(0, ['#7b2ff7', '#f107a3', '#00c2ff'][i]!);
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, m.w, m.h);
      }
      break;
    case 'wolken':
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < m.w * m.h * 0.05; i++) {
        const x = hash2(i, 4) * m.w;
        const y = hash2(i, 5) * m.h;
        ctx.globalAlpha = 0.5 + hash2(i, 6) * 0.4;
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.arc(x + k * 0.45 - 0.7, y + (k % 2) * 0.2, 0.45 + hash2(i, k) * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    case 'lava':
      ctx.strokeStyle = '#ffb703';
      ctx.lineWidth = 0.06;
      ctx.globalAlpha = 0.6;
      for (let i = 0; i < m.w * m.h * 0.12; i++) {
        const x = hash2(i, 7) * m.w;
        const y = hash2(i, 8) * m.h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + hash2(i, 1) - 0.5, y + hash2(i, 2) - 0.5);
        ctx.lineTo(x + hash2(i, 3) * 1.2 - 0.6, y + hash2(i, 4) * 1.2 - 0.6);
        ctx.stroke();
      }
      break;
    case 'herbst': {
      const cols = ['#f4a261', '#e76f51', '#e9c46a', '#a0522d'];
      for (let i = 0; i < m.w * m.h * 1.2; i++) {
        ctx.fillStyle = cols[i % 4]!;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.ellipse(hash2(i, 1) * m.w, hash2(i, 2) * m.h, 0.08, 0.045, hash2(i, 3) * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'gras':
    case 'strand':
    case 'wueste':
      ctx.fillStyle = th.id === 'gras' ? '#5fae3c' : '#c9a35f';
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < m.w * m.h * 1.5; i++) {
        ctx.beginPath();
        ctx.arc(hash2(i, 1) * m.w, hash2(i, 2) * m.h, 0.025 + hash2(i, 3) * 0.03, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'eis':
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.04;
      ctx.globalAlpha = 0.8;
      for (let i = 0; i < m.w * m.h * 0.2; i++) {
        const x = hash2(i, 1) * m.w;
        const y = hash2(i, 2) * m.h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 0.5, y + 0.25);
        ctx.stroke();
      }
      break;
    case 'nacht':
      ctx.strokeStyle = '#3a3f5c';
      ctx.lineWidth = 0.03;
      for (let x = 0; x <= m.w; x++) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, m.h);
        ctx.stroke();
      }
      for (let y = 0; y <= m.h; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(m.w, y);
        ctx.stroke();
      }
      break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- Deko

export function drawShadow(ctx: Ctx, x: number, y: number, rx: number, ry = rx) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 0.07, y + 0.1, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

const circle = (ctx: Ctx, x: number, y: number, r: number, fill: string, stroke?: string, lw = 0.04) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
};

/** ein Deko-Objekt, Mittelpunkt (x, y) */
export function drawDeco(ctx: Ctx, ch: string, x: number, y: number, themeId: string, seed = 0) {
  ctx.save();
  switch (ch) {
    case 'B': {
      drawShadow(ctx, x, y, 0.4, 0.34);
      const g = themeId === 'herbst' ? ['#9c6644', '#c8553d'] : themeId === 'eis' ? ['#7fa99b', '#e8f6ff'] : ['#2d8a34', '#45b549'];
      circle(ctx, x - 0.15, y + 0.06, 0.24, g[0]!);
      circle(ctx, x + 0.16, y + 0.04, 0.22, g[0]!);
      circle(ctx, x, y - 0.12, 0.26, g[1]!);
      circle(ctx, x - 0.07, y - 0.18, 0.08, 'rgba(255,255,255,0.35)');
      break;
    }
    case 'K':
      drawShadow(ctx, x, y, 0.22, 0.12);
      ctx.fillStyle = '#2f9e44';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 0.035;
      for (const [rx, ry, w, h] of [
        [x - 0.07, y - 0.32, 0.14, 0.62],
        [x - 0.27, y - 0.15, 0.11, 0.24],
        [x + 0.16, y - 0.24, 0.11, 0.24],
      ] as const) {
        ctx.beginPath();
        ctx.roundRect(rx, ry, w, h, 0.06);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillRect(x - 0.24, y - 0.03, 0.2, 0.07);
      ctx.fillRect(x + 0.04, y - 0.1, 0.16, 0.07);
      circle(ctx, x, y - 0.33, 0.05, '#ff70a6');
      break;
    case 'R': {
      drawShadow(ctx, x, y, 0.3, 0.24);
      ctx.fillStyle = themeId === 'wueste' || themeId === 'lava' ? '#8d6e63' : '#8e9aaf';
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 0.035;
      ctx.beginPath();
      const k = 7;
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2;
        const rr = 0.24 + hash2(i, seed) * 0.07;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      circle(ctx, x - 0.07, y - 0.08, 0.07, 'rgba(255,255,255,0.3)');
      break;
    }
    case 'A': {
      drawShadow(ctx, x + 0.08, y + 0.06, 0.6, 0.5);
      const col = themeId === 'herbst' ? ['#c2410c', '#f97316'] : themeId === 'eis' ? ['#2f6f5e', '#f4fbff'] : themeId === 'nacht' ? ['#1f5130', '#2d7a46'] : ['#1f7a34', '#36a852'];
      circle(ctx, x, y, 0.6, col[0]!);
      circle(ctx, x - 0.08, y - 0.08, 0.46, col[1]!);
      circle(ctx, x - 0.2, y - 0.22, 0.14, 'rgba(255,255,255,0.25)');
      break;
    }
    case 'P': {
      drawShadow(ctx, x + 0.1, y + 0.08, 0.5, 0.4);
      ctx.fillStyle = '#2e9e4f';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((i / 6) * Math.PI * 2 + seed);
        ctx.beginPath();
        ctx.ellipse(0.27, 0, 0.3, 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      circle(ctx, x, y, 0.1, '#8d5a2b');
      circle(ctx, x + 0.06, y + 0.05, 0.05, '#6d4c41');
      break;
    }
    case 'Y':
      drawShadow(ctx, x, y, 0.36);
      circle(ctx, x, y, 0.33, '#1d1d24', '#3c3c48', 0.05);
      circle(ctx, x, y, 0.22, '#2b2b35', '#f1f1f1', 0.035);
      circle(ctx, x, y, 0.1, '#111');
      break;
    case 'H':
      drawShadow(ctx, x, y, 0.16);
      ctx.fillStyle = '#ff6b1a';
      ctx.beginPath();
      ctx.roundRect(x - 0.17, y - 0.17, 0.34, 0.34, 0.05);
      ctx.fill();
      circle(ctx, x, y, 0.12, '#ff8c42', '#ffffff', 0.04);
      circle(ctx, x, y, 0.04, '#ffffff');
      break;
    case 'L':
      drawShadow(ctx, x, y, 0.42, 0.36);
      ctx.fillStyle = '#e9c46a';
      ctx.strokeStyle = '#b08d3a';
      ctx.lineWidth = 0.04;
      ctx.beginPath();
      ctx.roundRect(x - 0.4, y - 0.4, 0.8, 0.8, 0.1);
      ctx.fill();
      ctx.stroke();
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(x - 0.36, y + i * 0.13);
        ctx.lineTo(x + 0.36, y + i * 0.13);
        ctx.stroke();
      }
      break;
    case 'F':
      drawShadow(ctx, x, y, 0.27);
      circle(ctx, x, y, 0.24, '#d62828', '#8b1e1e', 0.04);
      circle(ctx, x, y, 0.16, '#e63946', '#ffd166', 0.05);
      circle(ctx, x - 0.06, y - 0.06, 0.04, 'rgba(255,255,255,0.5)');
      break;
    case 'M':
      drawShadow(ctx, x, y, 0.3);
      circle(ctx, x, y + 0.05, 0.28, '#ffffff', '#c9d6e3');
      circle(ctx, x, y - 0.12, 0.17, '#ffffff', '#c9d6e3');
      ctx.fillStyle = '#ff7f11';
      ctx.beginPath();
      ctx.moveTo(x, y - 0.12);
      ctx.lineTo(x + 0.2, y - 0.08);
      ctx.lineTo(x, y - 0.06);
      ctx.fill();
      circle(ctx, x - 0.05, y - 0.16, 0.025, '#222');
      circle(ctx, x + 0.05, y - 0.16, 0.025, '#222');
      break;
    case 'X': {
      drawShadow(ctx, x, y, 0.42);
      ctx.fillStyle = '#7d7f8a';
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const rr = 0.38 + hash2(i, seed + 3) * 0.08;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      circle(ctx, x + 0.1, y - 0.08, 0.1, '#5f616b');
      circle(ctx, x - 0.14, y + 0.12, 0.07, '#5f616b');
      circle(ctx, x - 0.08, y - 0.18, 0.05, '#9a9ca6');
      break;
    }
    case 'G':
      drawShadow(ctx, x, y, 0.24, 0.18);
      ctx.shadowColor = '#7df9ff';
      ctx.shadowBlur = 0.3;
      ctx.fillStyle = '#5ee7ff';
      ctx.beginPath();
      ctx.moveTo(x, y - 0.34);
      ctx.lineTo(x + 0.2, y);
      ctx.lineTo(x, y + 0.26);
      ctx.lineTo(x - 0.2, y);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.moveTo(x, y - 0.34);
      ctx.lineTo(x + 0.08, y - 0.02);
      ctx.lineTo(x - 0.08, y - 0.02);
      ctx.fill();
      break;
    case 'Q': {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 0.5);
      g.addColorStop(0, 'rgba(255,80,220,0.7)');
      g.addColorStop(1, 'rgba(255,80,220,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
      circle(ctx, x, y, 0.14, '#2b2d42', '#ff50dc', 0.05);
      circle(ctx, x, y, 0.07, '#ffe0fb');
      break;
    }
    case 'Z': {
      const cols = ['#ff70a6', '#ffd23f', '#ffffff', '#c77dff', '#ff9f1c'];
      for (let i = 0; i < 6; i++) {
        const fx = x + (hash2(i, seed, 1) - 0.5) * 0.7;
        const fy = y + (hash2(i, seed, 2) - 0.5) * 0.7;
        for (let k = 0; k < 5; k++) circle(ctx, fx + Math.cos((k / 5) * 6.28) * 0.045, fy + Math.sin((k / 5) * 6.28) * 0.045, 0.035, cols[(i + seed) % cols.length]!);
        circle(ctx, fx, fy, 0.025, '#ffe066');
      }
      break;
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- Blöcke, Tribünen

function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

function drawBlocks(ctx: Ctx, m: RallyeMap) {
  for (let ci = 0; ci < 10; ci++) {
    const ch = String(ci);
    let any = false;
    for (let i = 0; i < m.objs.length && !any; i++) any = m.objs[i] === ch;
    if (!any) continue;
    const same = (x: number, y: number) => objAt(m, x, y) === ch;
    const shape = shapeOf(m, same, 0.22);
    const base = BLOCK_COLORS[ci]!;
    ctx.save();
    ctx.translate(0.1, 0.16);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill(shape);
    ctx.restore();
    ctx.save();
    ctx.translate(0, 0.12);
    ctx.fillStyle = shade(base, -0.38);
    ctx.fill(shape);
    ctx.restore();
    ctx.fillStyle = base;
    ctx.fill(shape);
    ctx.save();
    ctx.clip(shape);
    ctx.strokeStyle = shade(base, 0.35);
    ctx.lineWidth = 0.08;
    ctx.translate(0.04, 0.04);
    ctx.stroke(shape);
    ctx.restore();
  }
}

function drawStands(ctx: Ctx, m: RallyeMap) {
  const same = (x: number, y: number) => objAt(m, x, y) === 'T';
  const shape = shapeOf(m, same, 0.12);
  ctx.save();
  ctx.translate(0.08, 0.14);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fill(shape);
  ctx.restore();
  ctx.fillStyle = '#5c677d';
  ctx.fill(shape);
  // Stufen quer zur Blickrichtung
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      if (!same(x, y)) continue;
      const r = rotAt(m, x, y);
      const [dx, dy] = DIRS[r]!;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, 1, 1);
      ctx.clip();
      for (let k = 0; k < 4; k++) {
        // Reihe k: vorne (Richtung Blick) tief, hinten hoch
        const t = 0.12 + k * 0.22;
        ctx.fillStyle = k % 2 ? '#7d8597' : '#979dac';
        if (dx === 0) ctx.fillRect(x, dy > 0 ? y + 1 - t - 0.2 : y + t, 1, 0.2);
        else ctx.fillRect(dx > 0 ? x + 1 - t - 0.2 : x + t, y, 0.2, 1);
      }
      ctx.restore();
    }
}

/** Zuschauer auf Tribünen – wackeln, jubeln (`cheer` 0–1) */
export function drawSpectators(ctx: Ctx, m: RallyeMap, t: number, cheer: number) {
  const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#ffffff', '#f78c2b', '#c77dff'];
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      if (objAt(m, x, y) !== 'T') continue;
      const r = rotAt(m, x, y);
      const [dx, dy] = DIRS[r]!;
      for (let k = 0; k < 4; k++)
        for (let j = 0; j < 4; j++) {
          const seed = hash2(x * 4 + j, y * 4 + k, 7);
          if (seed < 0.25) continue;
          const depth = 0.22 + k * 0.22;
          const lat = 0.14 + j * 0.24;
          const bob = Math.max(0, Math.sin(t * (6 + seed * 5) + seed * 20)) * (0.03 + cheer * 0.1);
          let px: number;
          let py: number;
          if (dx === 0) {
            px = x + lat;
            py = dy > 0 ? y + 1 - depth : y + depth;
            py -= dy * bob;
          } else {
            py = y + lat;
            px = dx > 0 ? x + 1 - depth : x + depth;
            px -= dx * bob;
          }
          circle(ctx, px, py, 0.075, cols[Math.floor(seed * 70) % cols.length]!);
          circle(ctx, px - dx * 0.03, py - dy * 0.03, 0.04, '#ffdbac');
        }
    }
}

// ---------------------------------------------------------------- Ganze Karte

/** statische Ebene der Karte (ohne Animationen) */
export function drawMap(ctx: Ctx, m: RallyeMap, opts: { grid?: boolean } = {}) {
  const th = getTheme(m.theme);
  drawGround(ctx, m, th);
  const t = (c: string) => (x: number, y: number) => tileAt(m, x, y) === c;
  const roadLike = (x: number, y: number) => {
    const c = tileAt(m, x, y);
    return c === 'r' || c === 'S' || c === 'b' || c === 'j' || c === 'i';
  };
  const any = (pred: (x: number, y: number) => boolean) => {
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (pred(x, y)) return true;
    return false;
  };
  // schwebende Strecke über dem Nichts: Schatten
  if (th.ground === 'void') {
    const all = shapeOf(m, (x, y) => tileAt(m, x, y) !== '.' || (objAt(m, x, y) !== '.' && objDef(objAt(m, x, y))?.kind !== 'deco'));
    ctx.save();
    ctx.translate(0.18, 0.3);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill(all);
    ctx.restore();
  }
  // Wasser
  if (any(t('w'))) {
    const p = shapeOf(m, t('w'), 0.42);
    ctx.fillStyle = '#1e6fb8';
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    ctx.fillStyle = '#2f8fdc';
    ctx.translate(-0.06, -0.06);
    ctx.fill(p);
    ctx.restore();
  }
  // Sand
  if (any(t('s'))) {
    const p = shapeOf(m, t('s'), 0.4);
    ctx.fillStyle = '#e9c46a';
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    ctx.fillStyle = '#d4a84b';
    for (let i = 0; i < m.w * m.h; i++) {
      const x = hash2(i, 11) * m.w;
      const y = hash2(i, 12) * m.h;
      if (tileAt(m, Math.floor(x), Math.floor(y)) !== 's') continue;
      ctx.beginPath();
      ctx.arc(x, y, 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Strasse (inkl. Start und Booster als ein Belag)
  if (any(roadLike)) {
    const p = shapeOf(m, roadLike, 0.34);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 0.08;
    ctx.stroke(p);
    ctx.fillStyle = th.road;
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < m.w * m.h * 2; i++) {
      const x = hash2(i, 21) * m.w;
      const y = hash2(i, 22) * m.h;
      ctx.fillRect(x, y, 0.04, 0.04);
    }
    ctx.restore();
  }
  // Randstein rot-weiss
  if (any(t('c'))) {
    const p = shapeOf(m, t('c'), 0.3);
    ctx.fillStyle = stripePattern(ctx, '#e63946', '#ffffff', 0.5) ?? '#e63946';
    ctx.fill(p);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 0.03;
    ctx.stroke(p);
  }
  // Booster-Felder
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      if (tileAt(m, x, y) !== 'b') continue;
      ctx.fillStyle = 'rgba(255,159,28,0.45)';
      ctx.beginPath();
      ctx.roundRect(x + 0.08, y + 0.08, 0.84, 0.84, 0.18);
      ctx.fill();
    }
  // Start/Ziel, Schanzen, Kistenplätze
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const c = tileAt(m, x, y);
      if (c === 'S') drawStartCell(ctx, x, y, rotAt(m, x, y));
      else if (c === 'j') drawRamp(ctx, x, y, rotAt(m, x, y));
      else if (c === 'i') {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 0.04;
        ctx.setLineDash([0.08, 0.07]);
        ctx.beginPath();
        ctx.roundRect(x + 0.14, y + 0.14, 0.72, 0.72, 0.16);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  drawStands(ctx, m);
  drawBlocks(ctx, m);
  // Deko
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const c = objAt(m, x, y);
      if (objDef(c)?.kind === 'deco') drawDeco(ctx, c, x + 0.5, y + 0.5, th.id, x * 7 + y);
    }
  if (opts.grid) {
    ctx.strokeStyle = th.ground === 'void' || th.id === 'nacht' || th.id === 'lava' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 0.035;
    for (let x = 0; x <= m.w; x++) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, m.h);
      ctx.stroke();
    }
    for (let y = 0; y <= m.h; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(m.w, y);
      ctx.stroke();
    }
  }
}

export function drawStartCell(ctx: Ctx, x: number, y: number, r: number) {
  const [dx] = DIRS[r]!;
  const n = 6;
  const s = 1 / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
      if (dx === 0) ctx.fillRect(x + i * s, y + 0.5 - s + j * s, s + 0.005, s + 0.005);
      else ctx.fillRect(x + 0.5 - s + j * s, y + i * s, s + 0.005, s + 0.005);
    }
}

/** Sprungschanze: Keil mit Warnstreifen, hell zur Kante hin, Pfeil in Sprungrichtung */
export function drawRamp(ctx: Ctx, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x + 0.5, y + 0.5);
  ctx.rotate((r - 1) * (Math.PI / 2));
  // jetzt zeigt die Sprungrichtung nach rechts (+x)
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.roundRect(-0.44, -0.44, 0.92, 0.92, 0.1);
  ctx.fill();
  const g = ctx.createLinearGradient(-0.45, 0, 0.45, 0);
  g.addColorStop(0, '#b8860b');
  g.addColorStop(1, '#ffe066');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-0.45, -0.45, 0.9, 0.9, 0.1);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-0.45, -0.45, 0.9, 0.9, 0.1);
  ctx.clip();
  ctx.fillStyle = 'rgba(20,20,20,0.75)';
  for (let k = -3; k <= 3; k++) {
    ctx.beginPath();
    ctx.moveTo(-0.45 + k * 0.3, -0.45);
    ctx.lineTo(-0.3 + k * 0.3, -0.45);
    ctx.lineTo(-0.3 + k * 0.3 + 0.9, 0.45);
    ctx.lineTo(-0.45 + k * 0.3 + 0.9, 0.45);
    ctx.fill();
  }
  ctx.restore();
  // Kante
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0.36, -0.45, 0.09, 0.9);
  // Pfeil
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  ctx.moveTo(0.22, 0);
  ctx.lineTo(-0.08, -0.22);
  ctx.lineTo(-0.08, -0.09);
  ctx.lineTo(-0.3, -0.09);
  ctx.lineTo(-0.3, 0.09);
  ctx.lineTo(-0.08, 0.09);
  ctx.lineTo(-0.08, 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** schwebende Extra-Kiste mit Fragezeichen */
export function drawItemBox(ctx: Ctx, x: number, y: number, t: number, seed = 0) {
  const bob = Math.sin(t * 3 + seed) * 0.05;
  const rot = Math.sin(t * 1.7 + seed) * 0.25;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 0.05, y + 0.2, 0.26, 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y - 0.06 + bob);
  ctx.rotate(rot);
  const hue = (t * 90 + seed * 40) % 360;
  const g = ctx.createLinearGradient(-0.3, -0.3, 0.3, 0.3);
  g.addColorStop(0, `hsl(${hue} 95% 68%)`);
  g.addColorStop(1, `hsl(${(hue + 80) % 360} 90% 52%)`);
  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.roundRect(-0.27, -0.27, 0.54, 0.54, 0.12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.roundRect(-0.21, -0.22, 0.42, 0.13, 0.06);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 0.4px Nunito, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 0.03);
  ctx.restore();
}

/** Ölfleck mit Regenbogen-Schimmer */
export function drawOil(ctx: Ctx, x: number, y: number, t: number, seed = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#16141f';
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 0.3 + 0.07 * Math.sin(a * 3 + seed);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.85);
  }
  ctx.fill();
  ctx.globalAlpha = 0.55;
  const g = ctx.createLinearGradient(-0.25, -0.2, 0.25, 0.2);
  const h = (t * 60 + seed * 30) % 360;
  g.addColorStop(0, `hsla(${h},90%,60%,0)`);
  g.addColorStop(0.5, `hsla(${(h + 120) % 360},90%,65%,0.8)`);
  g.addColorStop(1, `hsla(${(h + 240) % 360},90%,60%,0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(-0.04, -0.05, 0.18, 0.1, 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Zielrakete */
export function drawRocket(ctx: Ctx, x: number, y: number, a: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const fl = 0.16 + Math.sin(t * 70) * 0.05;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(-0.16, -0.06);
  ctx.lineTo(-0.16 - fl, 0);
  ctx.lineTo(-0.16, 0.06);
  ctx.fill();
  ctx.fillStyle = '#f1f1f1';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(0.22, 0);
  ctx.quadraticCurveTo(0.14, -0.08, -0.16, -0.07);
  ctx.lineTo(-0.16, 0.07);
  ctx.quadraticCurveTo(0.14, 0.08, 0.22, 0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ef233c';
  ctx.beginPath();
  ctx.moveTo(0.22, 0);
  ctx.quadraticCurveTo(0.18, -0.06, 0.1, -0.07);
  ctx.lineTo(0.1, 0.07);
  ctx.quadraticCurveTo(0.18, 0.06, 0.22, 0);
  ctx.fill();
  ctx.fillRect(-0.17, -0.12, 0.08, 0.24);
  ctx.restore();
}

/** animierte Ebene: Wellen, Booster-Pfeile, Lava-Glühen, Kisten, Zuschauer */
export function drawAnimated(ctx: Ctx, m: RallyeMap, t: number, cheer = 0, emptyBoxes?: Set<number>) {
  const th = getTheme(m.theme);
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const c = tileAt(m, x, y);
      if (c === 'w') {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 0.04;
        for (let k = 0; k < 2; k++) {
          const ph = (t * 0.6 + hash2(x, y, k)) % 1;
          ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.8;
          ctx.beginPath();
          const yy = y + 0.25 + k * 0.45;
          ctx.moveTo(x + 0.2 + ph * 0.2, yy);
          ctx.quadraticCurveTo(x + 0.35 + ph * 0.2, yy - 0.08, x + 0.5 + ph * 0.2, yy);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (c === 'b') {
        const [dx, dy] = DIRS[rotAt(m, x, y)]!;
        const a = Math.atan2(dy, dx);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, 1, 1);
        ctx.clip();
        ctx.translate(x + 0.5, y + 0.5);
        ctx.rotate(a);
        for (let k = 0; k < 3; k++) {
          const off = (((t * 1.6 + k / 3) % 1) - 0.5) * 1.1;
          ctx.globalAlpha = 1 - Math.abs(off) * 1.4;
          ctx.strokeStyle = k % 2 ? '#ffd166' : '#ffffff';
          ctx.lineWidth = 0.11;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(off - 0.14, -0.24);
          ctx.lineTo(off + 0.1, 0);
          ctx.lineTo(off - 0.14, 0.24);
          ctx.stroke();
        }
        ctx.restore();
      } else if (c === 'i') {
        if (!emptyBoxes?.has(y * m.w + x)) drawItemBox(ctx, x + 0.5, y + 0.5, t, x * 3 + y);
      } else if (c === '.' && th.ground === 'lava' && hash2(x, y, 5) > 0.8) {
        ctx.fillStyle = `rgba(255,200,40,${0.12 + 0.12 * Math.sin(t * 2 + hash2(x, y) * 9)})`;
        ctx.beginPath();
        ctx.arc(x + 0.5, y + 0.5, 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  drawSpectators(ctx, m, t, cheer);
}

// ---------------------------------------------------------------- Autos

export function drawCar(ctx: Ctx, x: number, y: number, a: number, color: string, o: { boost?: boolean; scale?: number; alpha?: number; t?: number; z?: number; shield?: boolean } = {}) {
  const z = o.z ?? 0;
  const s = (o.scale ?? 1) * (1 + z * 0.55);
  // Schatten am Boden (beim Sprung weiter weg und kleiner)
  if (z > 0) {
    ctx.save();
    ctx.globalAlpha = (o.alpha ?? 1) * (0.35 - z * 0.15);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x + 0.06 + z * 0.35, y + 0.1 + z * 0.55, 0.26 * (1 - z * 0.25), 0.16 * (1 - z * 0.25), a, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y - z * 0.25);
  ctx.rotate(a);
  ctx.scale(s, s);
  ctx.globalAlpha = o.alpha ?? 1;
  // Schatten
  if (z === 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.roundRect(-0.22, -0.11, 0.48, 0.3, 0.1);
    ctx.fill();
  }
  if (o.boost) {
    const fl = 0.18 + Math.sin((o.t ?? 0) * 60) * 0.05;
    const g = ctx.createLinearGradient(-0.24 - fl, 0, -0.24, 0);
    g.addColorStop(0, 'rgba(255,80,0,0)');
    g.addColorStop(1, '#ffd166');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-0.24, -0.08);
    ctx.lineTo(-0.24 - fl, 0);
    ctx.lineTo(-0.24, 0.08);
    ctx.fill();
  }
  // Räder
  ctx.fillStyle = '#16161d';
  for (const [wx, wy] of [
    [0.12, -0.15],
    [0.12, 0.09],
    [-0.17, -0.15],
    [-0.17, 0.09],
  ])
    ctx.fillRect(wx!, wy!, 0.1, 0.06);
  // Karosserie
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 0.025;
  ctx.beginPath();
  ctx.roundRect(-0.24, -0.13, 0.48, 0.26, 0.09);
  ctx.fill();
  ctx.stroke();
  // Scheiben
  ctx.fillStyle = '#1b2a41';
  ctx.beginPath();
  ctx.roundRect(0.03, -0.1, 0.1, 0.2, 0.04);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-0.17, -0.09, 0.06, 0.18, 0.03);
  ctx.fill();
  // Dach-Glanz und Streifen
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(-0.1, -0.025, 0.12, 0.05);
  // Lichter
  ctx.fillStyle = '#fff6b0';
  ctx.fillRect(0.21, -0.11, 0.03, 0.05);
  ctx.fillRect(0.21, 0.06, 0.03, 0.05);
  ctx.fillStyle = '#ff3b3b';
  ctx.fillRect(-0.245, -0.11, 0.025, 0.04);
  ctx.fillRect(-0.245, 0.07, 0.025, 0.04);
  if (o.shield) {
    const p = 0.5 + 0.5 * Math.sin((o.t ?? 0) * 6);
    ctx.globalAlpha = (o.alpha ?? 1) * (0.25 + p * 0.15);
    ctx.fillStyle = '#7ad7ff';
    ctx.beginPath();
    ctx.arc(0, 0, 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = (o.alpha ?? 1) * 0.9;
    ctx.strokeStyle = '#e0f7ff';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.arc(0, 0, 0.38, -0.6 + (o.t ?? 0) * 3, 1.4 + (o.t ?? 0) * 3);
    ctx.stroke();
  }
  ctx.restore();
}

/** fertig gezeichnetes Vorschaubild */
export function renderThumb(m: RallyeMap, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const cs = px / m.w;
  c.width = Math.round(m.w * cs);
  c.height = Math.round(m.h * cs);
  const ctx = c.getContext('2d')!;
  ctx.scale(cs, cs);
  drawMap(ctx, m);
  drawAnimated(ctx, m, 0.3);
  return c;
}
