/**
 * Zeichnet Charaktere, Waffen und Geschosse auf ein Canvas – für Arena, Auswahl und Handy.
 * Ursprung = Füße, y nach oben negativ.
 */
import type { CharacterDef, CharLook, WeaponKind } from '../characters';
import type { ProjKind } from '../types';

type Ctx = CanvasRenderingContext2D;
const OUT = '#1b1b2f';

function circle(ctx: Ctx, x: number, y: number, r: number, fill: string, stroke = true) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) ctx.stroke();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke = true) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) ctx.stroke();
}

export interface FighterPose {
  /** Zielwinkel (Bogenmaß, 0 = rechts, positiv = oben); null = Arm locker */
  aim: number | null;
  facing: 1 | -1;
  /** 0..1 – kurz nach einem Treffer */
  hurt?: number;
  frozen?: boolean;
  dead?: boolean;
  /** Zeit in Sekunden für Atmen/Wackeln */
  time?: number;
  /** Waffe in der Hand zeigen */
  holding?: boolean;
}

/** ganzer Charakter */
export function drawFighter(ctx: Ctx, ch: CharacterDef, pose: FighterPose) {
  const L = ch.look;
  ctx.save();
  ctx.scale(L.size, L.size);
  if (pose.dead) {
    drawGrave(ctx);
    ctx.restore();
    return;
  }
  const breathe = Math.sin((pose.time ?? 0) * 3) * 0.8;
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const f = pose.facing;
  ctx.save();
  ctx.scale(f, 1);
  // Beine
  ctx.fillStyle = shade(L.outfit, -0.35);
  roundRect(ctx, -9, -10, 7, 10, 2);
  roundRect(ctx, 2, -10, 7, 10, 2);
  // Umhang (Vampir) hinter dem Körper
  if (L.hat === 'vampire') {
    ctx.beginPath();
    ctx.moveTo(-10, -32);
    ctx.lineTo(-20, -2);
    ctx.lineTo(14, -2);
    ctx.lineTo(10, -32);
    ctx.closePath();
    ctx.fillStyle = L.accent;
    ctx.fill();
    ctx.stroke();
  }
  // Körper
  ellipse(ctx, 0, -20 + breathe * 0.3, 14, 14, L.outfit);
  // Gürtel / Akzent
  ctx.fillStyle = L.accent;
  ctx.fillRect(-13, -17 + breathe * 0.3, 26, 4);
  ctx.strokeRect(-13, -17 + breathe * 0.3, 26, 4);
  // Kopf
  const hy = -44 + breathe;
  drawHead(ctx, L, hy, pose);
  ctx.restore();
  // Arm mit Waffe (nicht gespiegelt, folgt dem Winkel)
  const aim = pose.aim ?? (f > 0 ? -0.6 : Math.PI + 0.6);
  const sx = 0;
  const sy = -26 + breathe * 0.3;
  const ax = Math.cos(aim);
  const ay = -Math.sin(aim);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + ax * 16, sy + ay * 16);
  ctx.stroke();
  ctx.strokeStyle = L.outfit;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  circle(ctx, sx + ax * 17, sy + ay * 17, 3.6, L.skin);
  if (pose.holding !== false) {
    ctx.save();
    ctx.translate(sx + ax * 20, sy + ay * 20);
    ctx.rotate(-aim);
    drawItem(ctx, ch.weapon, 0.85);
    ctx.restore();
  }
  // eingefroren: Eisblock
  if (pose.frozen) {
    ctx.fillStyle = 'rgba(160, 220, 255, 0.55)';
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    roundRect(ctx, -19, -62, 38, 64, 6);
    ctx.beginPath();
    ctx.moveTo(-12, -54);
    ctx.lineTo(-4, -40);
    ctx.stroke();
  }
  // Treffer: rot aufblitzen
  if (pose.hurt && pose.hurt > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(255, 40, 40, ${0.55 * pose.hurt})`;
    ctx.fillRect(-30, -70, 60, 72);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

function drawHead(ctx: Ctx, L: CharLook, hy: number, pose: FighterPose) {
  // Haare hinten
  if (L.hat === 'bun') circle(ctx, -8, hy - 12, 6, L.hair);
  if (L.hat === 'clown') {
    for (const [x, y] of [[-12, -4], [-8, -12], [0, -15], [8, -12], [12, -4]] as const) circle(ctx, x, hy + y, 6, [L.hair, L.accent, '#ef476f', '#118ab2', L.hair][(x + 12) % 5]!);
  }
  if (L.hat === 'witch') {
    ctx.fillStyle = L.hair;
    ctx.beginPath();
    ctx.moveTo(-12, hy - 4);
    ctx.lineTo(-14, hy + 12);
    ctx.lineTo(-6, hy + 6);
    ctx.fill();
  }
  // Gesicht
  const astro = L.hat === 'astro';
  circle(ctx, 0, hy, 12, L.skin);
  // Augen
  const eyeY = hy - 2;
  if (L.hat === 'ninja') {
    ctx.fillStyle = L.outfit;
    ctx.beginPath();
    ctx.arc(0, hy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = L.skin;
    ctx.fillRect(-9, hy - 5, 18, 6);
    ctx.fillStyle = L.accent;
    ctx.fillRect(-12, hy - 9, 24, 3);
    ctx.beginPath();
    ctx.moveTo(-12, hy - 8);
    ctx.lineTo(-20, hy - 4);
    ctx.lineTo(-18, hy - 10);
    ctx.fill();
  }
  if (pose.hurt && pose.hurt > 0.5) {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2;
    for (const ex of [2, 8]) {
      ctx.beginPath();
      ctx.moveTo(ex - 2, eyeY - 2);
      ctx.lineTo(ex + 2, eyeY + 2);
      ctx.moveTo(ex + 2, eyeY - 2);
      ctx.lineTo(ex - 2, eyeY + 2);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = L.hat === 'vampire' ? '#d00000' : OUT;
    circle(ctx, 3, eyeY, 1.9, ctx.fillStyle as string, false);
    circle(ctx, 9, eyeY, 1.9, ctx.fillStyle as string, false);
  }
  if (L.glasses) {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(3, eyeY, 3.6, 0, Math.PI * 2);
    ctx.moveTo(12.6, eyeY);
    ctx.arc(9, eyeY, 3.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  // Nase
  if (L.nose) circle(ctx, 12, hy + 2, L.hat === 'clown' ? 4 : 3, L.nose);
  // Mund
  if (L.hat !== 'ninja') {
    ctx.beginPath();
    ctx.lineWidth = 1.8;
    ctx.arc(6, hy + 5, 3.5, 0.1, Math.PI - 0.6);
    ctx.stroke();
    if (L.hat === 'vampire') {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(4, hy + 6);
      ctx.lineTo(5, hy + 9);
      ctx.lineTo(6, hy + 6);
      ctx.fill();
    }
  }
  ctx.lineWidth = 2.2;
  if (L.beard) {
    ctx.fillStyle = L.beard;
    ctx.beginPath();
    ctx.moveTo(-6, hy + 2);
    ctx.quadraticCurveTo(4, hy + 22, 13, hy + 3);
    ctx.quadraticCurveTo(6, hy + 9, -6, hy + 2);
    ctx.fill();
    ctx.stroke();
  }
  if (L.mustache) {
    ctx.fillStyle = L.mustache;
    ctx.beginPath();
    ctx.ellipse(8, hy + 3.5, 6, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Kopfbedeckung
  switch (L.hat) {
    case 'hood':
      ctx.fillStyle = L.outfit;
      ctx.beginPath();
      ctx.moveTo(-14, hy + 6);
      ctx.quadraticCurveTo(-16, hy - 18, 4, hy - 16);
      ctx.quadraticCurveTo(14, hy - 14, 14, hy - 6);
      ctx.quadraticCurveTo(4, hy - 12, -6, hy - 6);
      ctx.lineTo(-10, hy + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'bald':
      ctx.fillStyle = L.hair;
      ctx.beginPath();
      ctx.arc(-6, hy + 1, 6, Math.PI * 0.6, Math.PI * 1.4);
      ctx.fill();
      // Schutzbrille auf der Stirn
      ctx.fillStyle = '#ffd166';
      roundRect(ctx, -6, hy - 12, 18, 5, 2);
      break;
    case 'cowboy':
      ctx.fillStyle = '#8d5524';
      ellipse(ctx, 0, hy - 9, 20, 4, '#8d5524');
      ctx.beginPath();
      ctx.moveTo(-9, hy - 9);
      ctx.quadraticCurveTo(-8, hy - 24, 0, hy - 21);
      ctx.quadraticCurveTo(8, hy - 24, 9, hy - 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = L.accent;
      ctx.fillRect(-8, hy - 13, 17, 3);
      // Stacheln am Körper deuten wir am Kopf an
      ctx.strokeStyle = '#fefae0';
      ctx.lineWidth = 1.4;
      for (const [x, y] of [[-11, hy + 2], [-9, hy + 8], [12, hy + 8]] as const) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (x < 0 ? -4 : 4), y - 2);
        ctx.stroke();
      }
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.2;
      break;
    case 'bun':
      ctx.fillStyle = L.hair;
      ctx.beginPath();
      ctx.arc(0, hy - 3, 12, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'sunhat':
      ellipse(ctx, 0, hy - 8, 19, 5, L.hair);
      ellipse(ctx, 0, hy - 12, 10, 7, L.hair);
      ctx.fillStyle = L.accent;
      ctx.fillRect(-9, hy - 10, 18, 3);
      break;
    case 'beard':
      ctx.fillStyle = L.hair;
      ctx.beginPath();
      ctx.arc(0, hy - 3, 12, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
      // Schürze
      break;
    case 'hardhat':
      ctx.fillStyle = L.accent;
      ctx.beginPath();
      ctx.arc(0, hy - 4, 13, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-16, hy - 5, 32, 3);
      circle(ctx, 9, hy - 9, 3, '#fff3b0');
      // Ohren
      circle(ctx, -11, hy - 10, 3.5, L.skin);
      break;
    case 'clown':
      break;
    case 'vampire':
      ctx.fillStyle = L.hair;
      ctx.beginPath();
      ctx.moveTo(-12, hy - 1);
      ctx.quadraticCurveTo(-10, hy - 16, 2, hy - 14);
      ctx.lineTo(0, hy - 6);
      ctx.lineTo(4, hy - 14);
      ctx.quadraticCurveTo(12, hy - 14, 12, hy - 5);
      ctx.quadraticCurveTo(4, hy - 12, -12, hy - 1);
      ctx.fill();
      // Kragen
      ctx.fillStyle = L.accent;
      ctx.beginPath();
      ctx.moveTo(-12, hy + 10);
      ctx.lineTo(-16, hy - 2);
      ctx.lineTo(-6, hy + 8);
      ctx.fill();
      break;
    case 'helmet':
      ctx.fillStyle = L.outfit;
      ctx.beginPath();
      ctx.arc(0, hy - 3, 14, Math.PI * 1.02, Math.PI * 1.98);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Antenne
      ctx.beginPath();
      ctx.moveTo(-8, hy - 14);
      ctx.lineTo(-12, hy - 30);
      ctx.stroke();
      circle(ctx, -12, hy - 31, 2.4, '#e63946');
      break;
    case 'astro':
      break;
    case 'headband':
      ctx.fillStyle = L.hair;
      ctx.beginPath();
      ctx.moveTo(-12, hy - 4);
      for (let i = 0; i <= 6; i++) ctx.lineTo(-12 + i * 4, hy - 12 - (i % 2 ? 6 : 0));
      ctx.lineTo(12, hy - 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = L.accent;
      ctx.fillRect(-12, hy - 8, 24, 4);
      break;
    case 'witch':
      ctx.fillStyle = L.outfit;
      ellipse(ctx, 0, hy - 8, 18, 4, L.outfit);
      ctx.beginPath();
      ctx.moveTo(-9, hy - 9);
      ctx.lineTo(6, hy - 34);
      ctx.lineTo(9, hy - 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      circle(ctx, 6, hy - 34, 2.5, L.accent);
      break;
    default:
      break;
  }
  if (astro) {
    ctx.fillStyle = 'rgba(200, 230, 255, 0.35)';
    ctx.strokeStyle = '#e9ecef';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, hy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, hy, 12, Math.PI * 1.15, Math.PI * 1.45);
    ctx.stroke();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.2;
  }
}

function drawGrave(ctx: Ctx) {
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.fillStyle = '#adb5bd';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(-12, -22);
  ctx.arc(0, -22, 12, Math.PI, 0);
  ctx.lineTo(12, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#495057';
  ctx.fillRect(-1.5, -28, 3, 14);
  ctx.fillRect(-6, -24, 12, 3);
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}

export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${c((n >> 16) & 255)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}

/** Waffe in der Hand (Ursprung = Griff, zeigt nach rechts) */
export function drawItem(ctx: Ctx, kind: WeaponKind | ProjKind, s = 1) {
  ctx.save();
  ctx.scale(s, s);
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  switch (kind) {
    case 'arrow':
      // Bogen
      ctx.strokeStyle = '#8d5524';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-4, 0, 14, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = '#f8f9fa';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(1.4, -13);
      ctx.lineTo(1.4, 13);
      ctx.stroke();
      break;
    case 'bomb':
    case 'cluster':
      circle(ctx, 6, 0, 8, kind === 'cluster' ? '#ef476f' : '#212529');
      ctx.strokeStyle = '#d4a373';
      ctx.beginPath();
      ctx.moveTo(10, -6);
      ctx.quadraticCurveTo(14, -12, 18, -10);
      ctx.stroke();
      circle(ctx, 18, -10, 2, '#ffd60a', false);
      if (kind === 'cluster') {
        circle(ctx, 3, -2, 1.6, '#ffd166', false);
        circle(ctx, 8, 3, 1.6, '#06d6a0', false);
      }
      break;
    case 'triple':
    case 'spike':
      ctx.fillStyle = '#52b788';
      ctx.beginPath();
      ctx.moveTo(-2, -3);
      ctx.lineTo(16, 0);
      ctx.lineTo(-2, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'grenade':
      circle(ctx, 6, 0, 7, '#e0aaff');
      ctx.strokeStyle = '#9d4edd';
      ctx.lineWidth = 1.2;
      for (const a of [-0.6, 0, 0.6]) {
        ctx.beginPath();
        ctx.ellipse(6, 0, 7, 3, a, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#adb5bd';
      ctx.beginPath();
      ctx.moveTo(12, -4);
      ctx.lineTo(18, -10);
      ctx.stroke();
      break;
    case 'boomerang':
      ctx.fillStyle = '#e9c46a';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(8, -10, 18, -10);
      ctx.quadraticCurveTo(10, -5, 6, 2);
      ctx.quadraticCurveTo(10, 8, 18, 12);
      ctx.quadraticCurveTo(6, 12, 0, 0);
      ctx.fill();
      ctx.stroke();
      break;
    case 'anvil':
      ctx.fillStyle = '#495057';
      ctx.beginPath();
      ctx.moveTo(-2, -8);
      ctx.lineTo(22, -8);
      ctx.lineTo(16, -2);
      ctx.lineTo(12, -2);
      ctx.lineTo(14, 6);
      ctx.lineTo(4, 6);
      ctx.lineTo(6, -2);
      ctx.lineTo(-2, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'drill':
      ctx.fillStyle = '#adb5bd';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(20, 0);
      ctx.lineTo(0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#495057';
      for (const x of [5, 10, 15]) {
        ctx.beginPath();
        ctx.moveTo(x, -5 + x * 0.25);
        ctx.lineTo(x + 3, 5 - x * 0.25);
        ctx.stroke();
      }
      break;
    case 'star':
      ctx.fillStyle = '#ced4da';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 ? 3 : 9;
        ctx.lineTo(8 + Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'bat':
      ctx.fillStyle = '#240046';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.quadraticCurveTo(0, -10, -6, -4);
      ctx.quadraticCurveTo(2, -2, 8, 0);
      ctx.quadraticCurveTo(16, -10, 22, -4);
      ctx.quadraticCurveTo(14, -2, 8, 0);
      ctx.fill();
      circle(ctx, 8, 0, 3.5, '#3c096c');
      break;
    case 'flare':
      ctx.fillStyle = '#e63946';
      ctx.fillRect(0, -3, 16, 6);
      ctx.strokeRect(0, -3, 16, 6);
      ctx.fillStyle = '#495057';
      ctx.fillRect(2, 2, 4, 6);
      break;
    case 'rocket':
      ctx.fillStyle = '#e9ecef';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(16, -4);
      ctx.quadraticCurveTo(24, 0, 16, 4);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4361ee';
      ctx.fillRect(0, -7, 5, 14);
      break;
    case 'ball':
      circle(ctx, 8, 0, 8, '#8338ec');
      ctx.strokeStyle = '#ff006e';
      ctx.beginPath();
      ctx.arc(8, 0, 5, 0.3, 2.4);
      ctx.stroke();
      break;
    case 'icicle':
      ctx.fillStyle = '#90e0ef';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(22, 0);
      ctx.lineTo(0, 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      break;
    case 'bomblet':
      circle(ctx, 0, 0, 5, ['#ffd166', '#06d6a0', '#118ab2', '#ef476f'][Math.floor(Math.random() * 4)]!);
      break;
    case 'airbomb':
      ctx.fillStyle = '#343a40';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e63946';
      ctx.fillRect(-14, -5, 4, 10);
      break;
    default:
      break;
  }
  ctx.restore();
}

/** Geschoss im Flug (Ursprung = Mitte), Winkel = Flugrichtung */
export function drawProjectile(ctx: Ctx, kind: ProjKind, x: number, y: number, dirAngle: number, time: number) {
  ctx.save();
  ctx.translate(x, y);
  switch (kind) {
    case 'arrow':
      ctx.rotate(dirAngle);
      ctx.strokeStyle = '#8d5524';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = '#adb5bd';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(8, -4);
      ctx.lineTo(8, 4);
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.fillRect(-20, -3, 5, 6);
      break;
    case 'boomerang':
    case 'star':
    case 'ball':
    case 'grenade':
    case 'bomb':
    case 'cluster':
    case 'anvil':
      ctx.rotate(kind === 'anvil' ? 0 : time * (kind === 'boomerang' || kind === 'star' ? 18 : 6));
      ctx.translate(-8, 0);
      drawItem(ctx, kind, kind === 'anvil' ? 1.4 : 1.15);
      break;
    case 'bat':
      ctx.scale(Math.cos(dirAngle) < 0 ? -1 : 1, 1);
      ctx.translate(-8, Math.sin(time * 30) * 2);
      ctx.scale(1.3, Math.abs(Math.sin(time * 25)) * 0.8 + 0.4);
      drawItem(ctx, 'bat');
      break;
    case 'airbomb':
      ctx.rotate(Math.PI / 2);
      drawItem(ctx, 'airbomb');
      break;
    default:
      ctx.rotate(dirAngle);
      ctx.translate(-10, 0);
      drawItem(ctx, kind, 1.2);
      break;
  }
  ctx.restore();
}
