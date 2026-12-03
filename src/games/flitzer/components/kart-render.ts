/**
 * Zeichnen der Karts (Handy-Vorschau, Werkstatt und Rennen auf dem Fernseher).
 */
import { CANVAS, KART_WORLD_WIDTH, WHEEL_SIZES } from '../game-config';
import type { KartDrawing, Stroke } from '../types';

/** einen Strich glatt zeichnen (Koordinaten in Zeichenflächen-Pixeln) */
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke) {
  const p = s.p;
  if (p.length < 2) return;
  ctx.strokeStyle = s.c;
  ctx.fillStyle = s.c;
  ctx.lineWidth = s.w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (p.length === 2) {
    ctx.beginPath();
    ctx.arc(p[0]!, p[1]!, s.w / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(p[0]!, p[1]!);
  for (let i = 2; i + 3 < p.length; i += 2) {
    const mx = (p[i]! + p[i + 2]!) / 2;
    const my = (p[i + 1]! + p[i + 3]!) / 2;
    ctx.quadraticCurveTo(p[i]!, p[i + 1]!, mx, my);
  }
  ctx.lineTo(p[p.length - 2]!, p[p.length - 1]!);
  ctx.stroke();
}

/** dunkle Kontur hinter jedem Strich, damit Karts auf jedem Hintergrund lesbar sind */
export function drawStrokes(ctx: CanvasRenderingContext2D, strokes: Stroke[], outline = true) {
  if (outline) {
    for (const s of strokes) drawStroke(ctx, { ...s, c: 'rgba(15,23,42,0.85)', w: s.w + 4 });
  }
  for (const s of strokes) drawStroke(ctx, s);
}

/** Rad: Reifen, Felge in Spielerfarbe, Speichen (drehen sich mit) */
export function drawWheel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  // Profil
  ctx.strokeStyle = '#374151';
  ctx.lineWidth = Math.max(1, r * 0.12);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
    ctx.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1, r * 0.1);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
    ctx.stroke();
  }
  ctx.fillStyle = '#e5e7eb';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Radius in Zeichenflächen-Pixeln */
export function wheelRadiusPx(d: KartDrawing): number {
  return WHEEL_SIZES[d.wheel] / (KART_WORLD_WIDTH / CANVAS.w);
}

/** ganze Vorschau (Zeichnung + Räder) in Zeichenflächen-Koordinaten */
export function drawKartPreview(ctx: CanvasRenderingContext2D, d: KartDrawing, color: string, wheelRot = 0) {
  const r = wheelRadiusPx(d);
  // Räder hinter der Karosserie
  for (const [x, y] of d.axles) drawWheel(ctx, x, y, r, wheelRot, color);
  drawStrokes(ctx, d.strokes);
}

/** Karosserie als vorgerendertes Bild (für schnelles Zeichnen im Rennen) */
const cache = new WeakMap<KartDrawing, HTMLCanvasElement>();
export const BODY_SCALE = 2;
export function bodyImage(d: KartDrawing): HTMLCanvasElement {
  let c = cache.get(d);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = CANVAS.w * BODY_SCALE;
  c.height = CANVAS.h * BODY_SCALE;
  const ctx = c.getContext('2d')!;
  ctx.scale(BODY_SCALE, BODY_SCALE);
  drawStrokes(ctx, d.strokes);
  cache.set(d, c);
  return c;
}
