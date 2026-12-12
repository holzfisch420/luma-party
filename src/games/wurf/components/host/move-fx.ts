/**
 * Zeichnungen für die Fähigkeiten (Schirm, Fallschirm, Flugzeug, Fledermäuse, Düse …),
 * die angepasste Zielhilfe und die Seele bei einem K.O.
 */
import type { CharacterDef, WeaponKind } from '../../characters';
import type { MoveGuide, ThrowGuide } from '../../logic/preview';
import { BLAST } from '../../logic/preview';

type Ctx = CanvasRenderingContext2D;
const INK = '#1b1b2f';

export function drawUmbrella(ctx: Ctx, x: number, y: number, color: string, time: number) {
  ctx.save();
  ctx.translate(x, y - 74);
  ctx.rotate(Math.sin(time * 3) * 0.08);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(0, 36);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.quadraticCurveTo(0, -42, 34, 0);
  for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(25.5 - i * 17, -9, 17 - i * 17, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawParachute(ctx: Ctx, x: number, y: number, time: number) {
  ctx.save();
  ctx.translate(x, y - 40);
  ctx.rotate(Math.sin(time * 2.4) * 0.1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  for (const dx of [-36, -12, 12, 36]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dx, -58);
    ctx.stroke();
  }
  const cols = ['#e63946', '#f1faee', '#e63946', '#f1faee'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = cols[i]!;
    ctx.beginPath();
    ctx.moveTo(-42 + i * 21, -58);
    ctx.quadraticCurveTo(-31.5 + i * 21, -92 + Math.abs(i - 1.5) * 8, -21 + i * 21, -58);
    ctx.closePath();
    ctx.fill();
  }
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-42, -58);
  ctx.quadraticCurveTo(0, -112, 42, -58);
  ctx.stroke();
  ctx.restore();
}

export function drawPlane(ctx: Ctx, x: number, y: number, dir: number, time: number) {
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 4) * 3);
  ctx.scale(dir, 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.fillStyle = '#606c38';
  // Rumpf
  ctx.beginPath();
  ctx.ellipse(0, 0, 58, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Flügel + Leitwerk
  ctx.fillStyle = '#dda15e';
  ctx.beginPath();
  ctx.moveTo(-8, -2);
  ctx.lineTo(18, -2);
  ctx.lineTo(4, 30);
  ctx.lineTo(-18, 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-46, -4);
  ctx.lineTo(-62, -28);
  ctx.lineTo(-52, -28);
  ctx.lineTo(-34, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Fenster + Propeller
  ctx.fillStyle = '#a8dadc';
  ctx.beginPath();
  ctx.arc(30, -4, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  const blade = Math.sin(time * 60) * 16;
  ctx.fillRect(56, -blade, 4, blade * 2 || 1);
  ctx.restore();
}

export function drawBats(ctx: Ctx, x: number, y: number, time: number, color: string) {
  for (let i = 0; i < 9; i++) {
    const a = time * 5 + (i / 9) * Math.PI * 2;
    const r = 14 + (i % 3) * 9;
    const bx = x + Math.cos(a) * r;
    const by = y + Math.sin(a * 1.3) * r * 0.7;
    const flap = Math.sin(time * 30 + i) * 6;
    ctx.fillStyle = i % 3 === 0 ? color : INK;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx - 7, by - 4 - flap, bx - 12, by + 1);
    ctx.quadraticCurveTo(bx - 6, by, bx, by + 3);
    ctx.quadraticCurveTo(bx + 6, by, bx + 12, by + 1);
    ctx.quadraticCurveTo(bx + 7, by - 4 - flap, bx, by);
    ctx.fill();
  }
}

export function drawTumbleweed(ctx: Ctx, x: number, y: number, spin: number) {
  ctx.save();
  ctx.translate(x, y - 24);
  ctx.rotate(spin);
  ctx.strokeStyle = '#a0763d';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 14 + i * 2, (i / 7) * Math.PI, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBoomBoard(ctx: Ctx, x: number, y: number, time: number) {
  ctx.save();
  ctx.translate(x, y + 4);
  ctx.rotate(Math.sin(time * 8) * 0.15);
  ctx.fillStyle = '#e9c46a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-40, -2);
  ctx.quadraticCurveTo(0, -18, 40, -2);
  ctx.quadraticCurveTo(0, -4, -40, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawFlame(ctx: Ctx, x: number, y: number, angle: number, time: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const len = 26 + Math.sin(time * 50) * 6;
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, '#fff3b0');
  g.addColorStop(0.4, '#ffb703');
  g.addColorStop(1, 'rgba(230,57,70,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.quadraticCurveTo(len * 0.6, -9, len, 0);
  ctx.quadraticCurveTo(len * 0.6, 9, 0, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawCannon(ctx: Ctx, x: number, y: number, angle: number) {
  ctx.save();
  ctx.translate(x, y - 10);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.save();
  ctx.rotate(-angle);
  ctx.fillStyle = '#ef476f';
  ctx.fillRect(-6, -12, 52, 24);
  ctx.strokeRect(-6, -12, 52, 24);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(40, -15, 10, 30);
  ctx.strokeRect(40, -15, 10, 30);
  ctx.restore();
  ctx.fillStyle = '#6c584c';
  ctx.beginPath();
  ctx.arc(0, 6, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawHook(ctx: Ctx, fromX: number, fromY: number, x: number, y: number) {
  ctx.strokeStyle = '#7f5539';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(x, y);
  ctx.stroke();
  const a = Math.atan2(y - fromY, x - fromX);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.strokeStyle = '#adb5bd';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(4, 0);
  ctx.moveTo(4, 0);
  ctx.quadraticCurveTo(0, -10, -6, -9);
  ctx.moveTo(4, 0);
  ctx.quadraticCurveTo(0, 10, -6, 9);
  ctx.stroke();
  ctx.restore();
}

/** Seele, die nach einem K.O. aufsteigt */
export function drawGhost(ctx: Ctx, x: number, y: number, alpha: number, time: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x + Math.sin(time * 3) * 8, y);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.strokeStyle = 'rgba(27,27,47,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-16, 10);
  ctx.quadraticCurveTo(-18, -26, 0, -26);
  ctx.quadraticCurveTo(18, -26, 16, 10);
  for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(12 - i * 8 - 4, 18 + Math.sin(time * 10 + i) * 3, 8 - i * 8, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-6, -10, 3, 4.5, 0, 0, Math.PI * 2);
  ctx.ellipse(6, -10, 3, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ Zielhilfe

type Mark = 'dot' | 'dash' | 'diamond' | 'star' | 'chevron' | 'square' | 'ring';

const MARK: Record<WeaponKind, Mark> = {
  arrow: 'dash',
  triple: 'dash',
  icicle: 'diamond',
  star: 'star',
  bat: 'dot',
  boomerang: 'chevron',
  bomb: 'dot',
  grenade: 'ring',
  cluster: 'dot',
  anvil: 'square',
  drill: 'dash',
  flare: 'dot',
  rocket: 'chevron',
  ball: 'ring',
};

const CONFETTI = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#c77dff'];

function mark(ctx: Ctx, kind: Mark, x: number, y: number, ang: number, size: number, fill: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = fill;
  ctx.strokeStyle = 'rgba(27,27,47,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  switch (kind) {
    case 'dash':
      ctx.roundRect(-size * 1.6, -size * 0.45, size * 3.2, size * 0.9, size * 0.4);
      break;
    case 'diamond':
      ctx.moveTo(size * 1.5, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 1.5, 0);
      ctx.lineTo(0, -size);
      ctx.closePath();
      break;
    case 'star':
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? size * 0.5 : size * 1.4;
        const a = (i / 8) * Math.PI * 2;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      break;
    case 'chevron':
      ctx.moveTo(-size, -size);
      ctx.lineTo(size * 0.6, 0);
      ctx.lineTo(-size, size);
      ctx.lineTo(-size * 0.4, 0);
      ctx.closePath();
      break;
    case 'square':
      ctx.rect(-size, -size, size * 2, size * 2);
      break;
    case 'ring':
      ctx.arc(0, 0, size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.45, 0, Math.PI * 2);
      break;
    default:
      ctx.arc(0, 0, size, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function dots(ctx: Ctx, pts: number[], kind: Mark, color: (i: number) => string, every: number, big: number, startAlpha = 1) {
  const n = pts.length / 2;
  for (let i = every; i < n; i += every) {
    const a = 1 - i / Math.max(n, 1);
    const x = pts[i * 2]!;
    const y = pts[i * 2 + 1]!;
    const px = pts[(i - 1) * 2]!;
    const py = pts[(i - 1) * 2 + 1]!;
    ctx.globalAlpha = (0.3 + a * 0.7) * startAlpha;
    mark(ctx, kind, x, y, Math.atan2(y - py, x - px), big * (0.6 + a * 0.5), color(i));
  }
  ctx.globalAlpha = 1;
}

/** Wurf-Zielhilfe in Waffen- und Charakter-Stil */
export function drawThrowGuide(ctx: Ctx, g: ThrowGuide, weapon: WeaponKind, ch: CharacterDef, time: number) {
  const kind = MARK[weapon];
  const col = (i: number) => (weapon === 'cluster' ? CONFETTI[Math.floor(i / 3) % CONFETTI.length]! : weapon === 'flare' ? '#ff4d4d' : weapon === 'icicle' ? '#caf0f8' : ch.look.accent);
  const size = weapon === 'anvil' ? 6 : weapon === 'bomb' || weapon === 'grenade' ? 5.5 : 4.5;
  dots(ctx, g.pts, kind, col, 3, size);
  for (const b of g.branches) dots(ctx, b, 'dash', col, 3, 3.6, 0.85);
  if (g.hit) {
    const r = BLAST[weapon];
    const pulse = 1 + Math.sin(time * 8) * 0.06;
    ctx.save();
    ctx.translate(g.hit.x, g.hit.y);
    if (r > 0 && weapon !== 'grenade') {
      ctx.fillStyle = 'rgba(255, 77, 77, 0.16)';
      ctx.strokeStyle = 'rgba(255, 77, 77, 0.85)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Fadenkreuz
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-9, -9);
    ctx.lineTo(9, 9);
    ctx.moveTo(9, -9);
    ctx.lineTo(-9, 9);
    ctx.stroke();
    ctx.restore();
  }
}

/** Fähigkeits-Zielhilfe: Weg, Seil, Landepunkt (rot, wenn es ins Wasser geht) */
export function drawMoveGuide(ctx: Ctx, g: MoveGuide, ch: CharacterDef, time: number) {
  const color = g.dies ? '#ff4d4d' : ch.look.accent;
  // Weg (Füße → etwas höher, damit er über dem Boden schwebt)
  const n = g.pts.length / 2;
  ctx.setLineDash([2, 10]);
  ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(27,27,47,0.45)';
  ctx.beginPath();
  for (let i = 0; i < n; i++) ctx.lineTo(g.pts[i * 2]!, g.pts[i * 2 + 1]! - 20);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = color;
  ctx.lineDashOffset = -time * 30;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  if (g.hook.length >= 4) {
    const hx = g.hook[g.hook.length - 2]!;
    const hy = g.hook[g.hook.length - 1]!;
    ctx.globalAlpha = 0.85;
    drawHook(ctx, g.hook[0]!, g.hook[1]!, hx, hy);
    ctx.globalAlpha = 1;
  }
  // Landepunkt
  const { x, y } = g.end;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.55 + Math.sin(time * 6) * 0.2;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.ellipse(0, -24, 15, 26, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  if (g.dies) {
    ctx.font = '900 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('☠️', 0, -60);
  }
  ctx.restore();
}
