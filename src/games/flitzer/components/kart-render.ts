/**
 * Zeichnen der Karts (Handy-Vorschau, Werkstatt und Rennen auf dem Fernseher).
 */
import { CANVAS, KART_WORLD_WIDTH, WHEEL_SIZES, type TireKind } from '../game-config';
import type { KartDrawing, PlacedPart, Stroke } from '../types';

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

/** Rad: Reifen, Felge in Spielerfarbe, Speichen (drehen sich mit); Feder- und schwere Reifen sehen anders aus */
export function drawWheel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, color: string, tire: TireKind = 'normal', spikes = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  if (spikes) {
    ctx.fillStyle = '#d1d5db';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.12) * r * 0.95, Math.sin(a - 0.12) * r * 0.95);
      ctx.lineTo(Math.cos(a) * r * 1.18, Math.sin(a) * r * 1.18);
      ctx.lineTo(Math.cos(a + 0.12) * r * 0.95, Math.sin(a + 0.12) * r * 0.95);
      ctx.fill();
    }
  }
  ctx.fillStyle = tire === 'heavy' ? '#030712' : '#111827';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  if (tire === 'spring') {
    // Feder als Spirale statt Speichen
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.5, r * 0.13);
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 6; a += 0.2) {
      const rr = r * (0.12 + (a / (Math.PI * 6)) * 0.62);
      if (a === 0) ctx.moveTo(rr, 0);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Profil
  ctx.strokeStyle = tire === 'heavy' ? '#4b5563' : '#374151';
  ctx.lineWidth = Math.max(1, r * (tire === 'heavy' ? 0.22 : 0.12));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
    ctx.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
    ctx.stroke();
  }
  ctx.fillStyle = tire === 'heavy' ? '#6b7280' : color;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  if (tire === 'heavy') {
    // Schrauben
    ctx.fillStyle = '#d1d5db';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  }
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

const PART_SIZE = 26;

/** ein Teil an seiner Stelle (Zeichenflächen-Pixel). Rotorblätter zeichnet drawRotor. */
export function drawPart(ctx: CanvasRenderingContext2D, p: PlacedPart) {
  const { x, y } = p;
  const S = PART_SIZE;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0f172a';
  if (p.k === 'rotor') {
    // Mast und Nabe
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-3, -S * 0.9, 6, S * 0.9);
    ctx.strokeRect(-3, -S * 0.9, 6, S * 0.9);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, -S * 0.9, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (p.k === 'rocket') {
    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.moveTo(-S, -S * 0.32);
    ctx.lineTo(S * 0.55, -S * 0.32);
    ctx.quadraticCurveTo(S * 1.05, 0, S * 0.55, S * 0.32);
    ctx.lineTo(-S, S * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-S, -S * 0.32);
    ctx.lineTo(-S * 1.25, -S * 0.7);
    ctx.lineTo(-S * 0.6, -S * 0.32);
    ctx.moveTo(-S, S * 0.32);
    ctx.lineTo(-S * 1.25, S * 0.7);
    ctx.lineTo(-S * 0.6, S * 0.32);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(S * 0.2, 0, S * 0.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.k === 'spoiler') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(-3, -S * 0.1, 6, S * 0.7);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-S * 1.1, -S * 0.3);
    ctx.quadraticCurveTo(0, -S * 0.75, S * 0.9, -S * 0.25);
    ctx.lineTo(S * 0.9, 0);
    ctx.quadraticCurveTo(0, -S * 0.35, -S * 1.1, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.k === 'float') {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.ellipse(0, 0, S * 1.2, S * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    for (const dx of [-0.6, 0.6]) ctx.fillRect(dx * S - 4, -S * 0.42, 8, S * 0.84);
  } else if (p.k === 'ballast') {
    ctx.fillStyle = '#374151';
    ctx.beginPath();
    ctx.moveTo(-S * 0.7, S * 0.5);
    ctx.lineTo(-S * 0.5, -S * 0.45);
    ctx.lineTo(S * 0.5, -S * 0.45);
    ctx.lineTo(S * 0.7, S * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e5e7eb';
    ctx.font = `900 ${Math.round(S * 0.5)}px Nunito, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('10t', 0, S * 0.05);
  } else if (p.k === 'turbo') {
    // Turbolader-Schnecke mit Auspuff nach hinten
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(0, 0, S * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#475569';
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = i * 0.45;
      const r = S * 0.08 + i * S * 0.014;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-S * 1.15, S * 0.12, S * 0.7, S * 0.26);
    ctx.strokeRect(-S * 1.15, S * 0.12, S * 0.7, S * 0.26);
    ctx.fillStyle = '#facc15';
    ctx.font = `900 ${Math.round(S * 0.55)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡', 0, -S * 0.75);
  } else if (p.k === 'pogo') {
    // Sprungfeder nach unten mit Fussplatte
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -S * 0.3);
    for (let i = 0; i < 6; i++) ctx.lineTo(i % 2 ? S * 0.32 : -S * 0.32, -S * 0.15 + i * S * 0.17);
    ctx.lineTo(0, S * 0.9);
    ctx.stroke();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(-S * 0.5, S * 0.85, S, S * 0.22);
    ctx.strokeRect(-S * 0.5, S * 0.85, S, S * 0.22);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-S * 0.4, -S * 0.45, S * 0.8, S * 0.2);
  } else if (p.k === 'chute') {
    // gepackter Fallschirm-Rucksack
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.roundRect(-S * 0.55, -S * 0.5, S * 1.1, S, S * 0.25);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-S * 0.55, 0);
    ctx.lineTo(S * 0.55, 0);
    ctx.moveTo(0, -S * 0.5);
    ctx.lineTo(0, S * 0.5);
    ctx.stroke();
  } else if (p.k === 'rollbar') {
    // Bügel aus Rohr
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-S * 0.8, S * 0.5);
    ctx.lineTo(-S * 0.55, -S * 0.55);
    ctx.quadraticCurveTo(0, -S * 0.95, S * 0.55, -S * 0.55);
    ctx.lineTo(S * 0.8, S * 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (p.k === 'shield') {
    // Hitzeschild: silberne Platte mit Flammen-Symbol
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-S * 0.7, -S * 0.55);
    ctx.lineTo(S * 0.7, -S * 0.55);
    ctx.lineTo(S * 0.6, S * 0.2);
    ctx.quadraticCurveTo(0, S * 0.85, -S * 0.6, S * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, -S * 0.4);
    ctx.quadraticCurveTo(S * 0.35, -S * 0.05, S * 0.12, S * 0.3);
    ctx.quadraticCurveTo(0, S * 0.05, -S * 0.12, S * 0.3);
    ctx.quadraticCurveTo(-S * 0.35, -S * 0.05, 0, -S * 0.4);
    ctx.fill();
  }
  ctx.restore();
}

/** offener Fallschirm über (x, y) in Bildschirm-Pixeln */
export function drawChute(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, sway: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  const w = size;
  const top = -size * 1.15;
  ctx.strokeStyle = 'rgba(15,23,42,0.6)';
  ctx.lineWidth = Math.max(1, size / 50);
  ctx.beginPath();
  for (const f of [-1, -0.35, 0.35, 1]) {
    ctx.moveTo(0, 0);
    ctx.lineTo(f * w, top + size * 0.12);
  }
  ctx.stroke();
  const cols = ['#a855f7', '#fde047', '#a855f7', '#fde047'];
  for (let i = 0; i < 4; i++) {
    const a0 = Math.PI + (i * Math.PI) / 4;
    const a1 = a0 + Math.PI / 4;
    ctx.fillStyle = cols[i]!;
    ctx.beginPath();
    ctx.moveTo(0, top + size * 0.12);
    ctx.ellipse(0, top + size * 0.12, w, size * 0.55, 0, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1.5, size / 30);
  ctx.beginPath();
  ctx.ellipse(0, top + size * 0.12, w, size * 0.55, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Rotorblätter (drehen sich: Breite schwankt mit cos) */
export function drawRotor(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, phase: number) {
  const k = Math.cos(phase);
  ctx.save();
  ctx.fillStyle = 'rgba(30,41,59,0.9)';
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(2, Math.abs(k) * len), len * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(148,163,184,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, len, len * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** ganze Vorschau (Zeichnung, Räder, Teile) in Zeichenflächen-Koordinaten */
export function drawKartPreview(ctx: CanvasRenderingContext2D, d: KartDrawing, color: string, wheelRot = 0) {
  const r = wheelRadiusPx(d);
  const spikes = !!d.parts?.some((p) => p.k === 'spikes');
  // Räder hinter der Karosserie
  d.axles.forEach(([x, y], i) => drawWheel(ctx, x, y, r, wheelRot, color, d.tires?.[i] ?? 'normal', spikes));
  drawStrokes(ctx, d.strokes);
  for (const p of d.parts ?? []) drawPart(ctx, p);
  const rotor = d.parts?.find((p) => p.k === 'rotor');
  if (rotor) drawRotor(ctx, rotor.x, rotor.y - PART_SIZE * 0.9, 80, wheelRot * 2.3);
}

export const ROTOR_MAST = PART_SIZE * 0.9;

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
  for (const p of d.parts ?? []) drawPart(ctx, p);
  cache.set(d, c);
  return c;
}
