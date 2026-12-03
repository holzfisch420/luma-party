/**
 * Zeichnet das Rennen auf dem Fernseher: Himmel, Hügel im Hintergrund, Strecke mit Hindernissen,
 * Karts (interpoliert zwischen den Server-Frames), Partikel, Kamera und Minikarte.
 */
import { KART_FLAG, type FlitzerFrame, type KartDrawing } from '../../types';
import type { KartSpec } from '../../logic/kart';
import { groundY, inMud, rng, START_X, type Terrain } from '../../logic/terrain';
import { BODY_SCALE, bodyImage, drawWheel } from '../kart-render';

export interface RenderKart {
  slot: number;
  name: string;
  color: string;
  drawing: KartDrawing;
  spec: KartSpec;
}

interface Pose {
  x: number;
  y: number;
  a: number;
  w0: number;
  w1: number;
  flags: number;
  vx: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

export class RaceRenderer {
  private frames: { at: number; f: FlitzerFrame }[] = [];
  private particles: Particle[] = [];
  private cam = { x: START_X + 400, y: 100, zoom: 0.8, init: false };
  private lastDraw = 0;
  private clouds: { x: number; y: number; s: number }[];
  private sky: [string, string, string];
  poses = new Map<number, Pose>();

  constructor(
    public terrain: Terrain,
    public karts: RenderKart[],
  ) {
    const r = rng(terrain.seed + 9);
    this.clouds = Array.from({ length: 14 }, () => ({ x: r() * 6000, y: 0.08 + r() * 0.3, s: 0.6 + r() * 0.9 }));
    const skies: [string, string, string][] = [
      ['#38bdf8', '#7dd3fc', '#e0f2fe'],
      ['#f97316', '#fb7185', '#fde68a'],
      ['#6366f1', '#a78bfa', '#fbcfe8'],
      ['#0ea5e9', '#67e8f9', '#ecfeff'],
    ];
    this.sky = skies[Math.floor(r() * skies.length)]!;
  }

  pushFrame(f: FlitzerFrame) {
    this.frames.push({ at: performance.now(), f });
    if (this.frames.length > 12) this.frames.shift();
  }

  /** Staubwolke, z. B. bei harter Landung */
  puff(slot: number, n = 14, color = 'rgba(161,98,7,0.7)') {
    const p = this.poses.get(slot);
    if (!p) return;
    const k = this.karts.find((x) => x.slot === slot);
    const low = k ? Math.min(...k.spec.wheels.map((w) => w.y - w.r)) : -30;
    for (let i = 0; i < n; i++) {
      this.particles.push({ x: p.x + (Math.random() - 0.5) * 80, y: p.y + low, vx: (Math.random() - 0.5) * 260, vy: 60 + Math.random() * 160, life: 0, max: 0.5 + Math.random() * 0.5, size: 6 + Math.random() * 10, color });
    }
  }

  /** interpolierte Positionen zum Zeitpunkt jetzt − Puffer */
  private sample(now: number) {
    const delay = 75;
    const t = now - delay;
    const fs = this.frames;
    if (!fs.length) return;
    let a = fs[0]!;
    let b = fs[fs.length - 1]!;
    for (let i = 0; i < fs.length - 1; i++) {
      if (fs[i]!.at <= t && fs[i + 1]!.at >= t) {
        a = fs[i]!;
        b = fs[i + 1]!;
        break;
      }
    }
    const span = Math.max(1, b.at - a.at);
    const u = Math.min(1, Math.max(0, (t - a.at) / span));
    for (const kb of b.f.k) {
      const ka = a.f.k.find((x) => x[0] === kb[0]) ?? kb;
      // nach einem Sprung (Wiedereinsetzen) nicht interpolieren
      const jump = Math.abs(ka[1] - kb[1]) > 400;
      const uu = jump ? 1 : u;
      const dtS = span / 1000;
      this.poses.set(kb[0], {
        x: lerp(ka[1], kb[1], uu),
        y: lerp(ka[2], kb[2], uu),
        a: lerpAngle(ka[3], kb[3], uu),
        w0: lerp(ka[4], kb[4], uu),
        w1: lerp(ka[5], kb[5], uu),
        flags: kb[6],
        vx: jump ? 0 : (kb[1] - ka[1]) / Math.max(0.016, dtS),
      });
    }
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number) {
    const now = performance.now();
    const dt = Math.min(0.05, this.lastDraw ? (now - this.lastDraw) / 1000 : 0.016);
    this.lastDraw = now;
    this.sample(now);
    this.updateCamera(W, H, dt);
    const { x: cx, y: cy, zoom } = this.cam;
    const sx = (wx: number) => (wx - cx) * zoom + W / 2;
    const sy = (wy: number) => H / 2 - (wy - cy) * zoom;
    const t = this.terrain;

    // ---- Himmel
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, this.sky[0]);
    g.addColorStop(0.55, this.sky[1]);
    g.addColorStop(1, this.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Sonne
    ctx.fillStyle = 'rgba(255,247,200,0.85)';
    ctx.beginPath();
    ctx.arc(W * 0.82, H * 0.18, H * 0.07, 0, Math.PI * 2);
    ctx.fill();
    // Wolken (langsamer Parallax)
    for (const c of this.clouds) {
      const x = ((((c.x - cx * 0.08) % 6000) + 6000) % 6000) / 6000;
      this.cloud(ctx, x * (W + 400) - 200, c.y * H, c.s * H * 0.06);
    }
    // ferne Hügel (zwei Schichten)
    this.hills(ctx, W, H, cx, 0.15, H * 0.42, H * 0.12, 'rgba(34,94,64,0.35)', 1);
    this.hills(ctx, W, H, cx, 0.35, H * 0.55, H * 0.1, 'rgba(22,101,52,0.55)', 2);

    // ---- Boden
    const x0 = cx - W / 2 / zoom - 20;
    const x1 = cx + W / 2 / zoom + 20;
    const stepW = Math.max(4, 6 / zoom);
    ctx.beginPath();
    ctx.moveTo(sx(x0), H + 10);
    for (let x = x0; x <= x1; x += stepW) ctx.lineTo(sx(x), sy(groundY(t, x)));
    ctx.lineTo(sx(x1), H + 10);
    ctx.closePath();
    const dirt = ctx.createLinearGradient(0, sy(cy), 0, sy(cy) + 400 * zoom);
    dirt.addColorStop(0, '#92400e');
    dirt.addColorStop(1, '#451a03');
    ctx.fillStyle = dirt;
    ctx.fill();
    // Gras-Kante
    ctx.beginPath();
    for (let x = x0; x <= x1; x += stepW) {
      const y = sy(groundY(t, x));
      if (x === x0) ctx.moveTo(sx(x), y);
      else ctx.lineTo(sx(x), y);
    }
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = Math.max(4, 14 * zoom);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = Math.max(1.5, 4 * zoom);
    ctx.stroke();
    // Steinchen im Erdreich
    const r = rng(7);
    for (let i = 0; i < 60; i++) {
      const wx = Math.floor(x0 / 300) * 300 + i * 53 + r() * 40;
      if (wx > x1) break;
      const depth = 40 + ((wx * 7919) % 260);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.ellipse(sx(wx), sy(groundY(t, wx) - depth), 7 * zoom, 4 * zoom, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // ---- Hindernisse
    for (const o of t.obstacles) {
      if (o.x + o.w < x0 || o.x - o.w > x1) continue;
      if (o.kind === 'mud') {
        ctx.beginPath();
        for (let x = o.x - o.w / 2; x <= o.x + o.w / 2; x += stepW) {
          const y = sy(groundY(t, x)) - 2;
          if (x === o.x - o.w / 2) ctx.moveTo(sx(x), y);
          else ctx.lineTo(sx(x), y);
        }
        ctx.strokeStyle = '#57381c';
        ctx.lineWidth = Math.max(5, 16 * zoom);
        ctx.stroke();
        // Blasen
        for (let i = 0; i < 6; i++) {
          const bx = o.x - o.w / 2 + ((i + 0.5) / 6) * o.w;
          const pulse = (Math.sin(now / 400 + i * 1.7) + 1) / 2;
          ctx.fillStyle = `rgba(120,80,40,${0.5 + pulse * 0.4})`;
          ctx.beginPath();
          ctx.arc(sx(bx), sy(groundY(t, bx)) - 6 * zoom, (3 + pulse * 4) * zoom, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }
      // Fläche der Erhebung einfärben
      const a = o.x - o.w / 2;
      const b = o.x + o.w / 2;
      const ya = groundY(t, a);
      const yb = groundY(t, b);
      ctx.beginPath();
      ctx.moveTo(sx(a), sy(ya));
      for (let x = a; x <= b; x += Math.max(2, 3 / zoom)) ctx.lineTo(sx(x), sy(groundY(t, x)));
      ctx.lineTo(sx(b), sy(yb));
      ctx.closePath();
      if (o.kind === 'log') {
        const rad = o.w / 2;
        const base = Math.min(ya, yb);
        ctx.fillStyle = '#7c4a1e';
        ctx.beginPath();
        ctx.ellipse(sx(o.x), sy(base + rad * 0.95), rad * zoom, rad * zoom, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4a2a0c';
        ctx.lineWidth = Math.max(1, 3 * zoom);
        ctx.stroke();
        // Jahresringe (Stirnseite)
        ctx.fillStyle = '#d6a66a';
        ctx.beginPath();
        ctx.ellipse(sx(o.x), sy(base + rad * 0.95), rad * 0.55 * zoom, rad * 0.55 * zoom, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#a0703a';
        ctx.beginPath();
        ctx.arc(sx(o.x), sy(base + rad * 0.95), rad * 0.3 * zoom, 0, Math.PI * 2);
        ctx.stroke();
      } else if (o.kind === 'rock') {
        ctx.fillStyle = '#6b7280';
        ctx.fill();
        ctx.strokeStyle = '#374151';
        ctx.lineWidth = Math.max(1, 3 * zoom);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.ellipse(sx(o.x - o.w * 0.12), sy(groundY(t, o.x) - o.h * 0.25), o.w * 0.12 * zoom, o.h * 0.12 * zoom, -0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Schanze aus Holzplanken
        ctx.fillStyle = '#b45309';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(69,26,3,0.6)';
        ctx.lineWidth = Math.max(1, 2.5 * zoom);
        for (let x = a; x < b; x += 26) {
          ctx.beginPath();
          ctx.moveTo(sx(x), sy(ya - 200));
          ctx.lineTo(sx(x + 12), sy(groundY(t, x + 12) + 10));
          ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = Math.max(2, 5 * zoom);
        ctx.beginPath();
        for (let x = a; x <= b - 12; x += 4) {
          if (x === a) ctx.moveTo(sx(x), sy(groundY(t, x)));
          else ctx.lineTo(sx(x), sy(groundY(t, x)));
        }
        ctx.stroke();
      }
    }

    // ---- Start, Kontrollpunkte, Ziel
    this.flag(ctx, sx(START_X), sy(groundY(t, START_X)), zoom, '#ffffff', 'START');
    for (const c of t.checkpoints) if (c > x0 - 100 && c < x1 + 100) this.flag(ctx, sx(c), sy(groundY(t, c)), zoom, '#facc15');
    this.finishLine(ctx, sx(t.finishX), sy(groundY(t, t.finishX)), zoom);

    // ---- Karts
    for (const k of this.karts) {
      const p = this.poses.get(k.slot);
      if (!p) continue;
      this.drawKart(ctx, k, p, sx(p.x), sy(p.y), zoom, now, dt);
    }

    // ---- Partikel
    for (const q of this.particles) {
      q.life += dt;
      q.vy -= 300 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const a = 1 - q.life / q.max;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = q.color;
      ctx.beginPath();
      ctx.arc(sx(q.x), sy(q.y), q.size * zoom * (1 + q.life), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter((q) => q.life < q.max);

    // ---- Karts ausserhalb des Bildes
    for (const k of this.karts) {
      const p = this.poses.get(k.slot);
      if (!p) continue;
      const px = sx(p.x);
      if (px >= -20 && px <= W + 20) continue;
      const left = px < 0;
      const y = Math.min(H - 60, Math.max(120, sy(p.y)));
      const dist = Math.round(Math.abs(p.x - cx) / 10);
      const label = `${left ? '◀ ' : ''}${k.name} ${dist} m${left ? '' : ' ▶'}`;
      ctx.font = `800 ${Math.round(H * 0.022)}px Nunito, sans-serif`;
      const w = ctx.measureText(label).width + 24;
      const bx = left ? 12 : W - w - 12;
      ctx.fillStyle = k.color;
      this.pill(ctx, bx, y - H * 0.02, w, H * 0.04);
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 12, y);
    }

    this.minimap(ctx, W, H);
  }

  private updateCamera(W: number, H: number, dt: number) {
    const poses = [...this.poses.values()];
    if (!poses.length) return;
    const lead = Math.max(...poses.map((p) => p.x));
    // das Feld zeigen, aber höchstens ~2400 Einheiten hinter der Spitze
    const pack = poses.filter((p) => p.x > lead - 2400);
    const minX = Math.min(...pack.map((p) => p.x));
    const maxX = Math.max(...pack.map((p) => p.x));
    const scale = H / 900;
    const span = maxX - minX + 600;
    const zoom = Math.min(1.45 * scale, Math.max(0.42 * scale, W / span));
    const tx = (minX + maxX) / 2 + 120 / zoom;
    const groundMid = groundY(this.terrain, tx);
    const meanY = pack.reduce((a, p) => a + p.y, 0) / pack.length;
    // Boden im unteren Drittel halten, Karts im Bild
    const ty = Math.max(meanY - 40, groundMid + (H * 0.12) / zoom);
    if (!this.cam.init) {
      Object.assign(this.cam, { x: tx, y: ty, zoom, init: true });
      return;
    }
    const k = Math.min(1, dt * 2.6);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k * 0.8;
    this.cam.zoom += (zoom - this.cam.zoom) * Math.min(1, dt * 1.5);
  }

  private drawKart(ctx: CanvasRenderingContext2D, k: RenderKart, p: Pose, x: number, y: number, zoom: number, now: number, dt: number) {
    const s = k.spec;
    const c = Math.cos(p.a);
    const sn = Math.sin(p.a);
    const toScreen = (lx: number, ly: number): [number, number] => [x + (lx * c - ly * sn) * zoom, y - (lx * sn + ly * c) * zoom];

    // Nitro-Flammen hinter dem Kart
    if (p.flags & KART_FLAG.nitro) {
      const back = Math.min(...s.hull.map((h) => h[0]));
      const [fx, fy] = toScreen(back - 4, 0);
      const len = (60 + Math.random() * 40) * zoom;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(-p.a);
      const fl = ctx.createLinearGradient(0, 0, -len, 0);
      fl.addColorStop(0, '#fff7ed');
      fl.addColorStop(0.3, '#fb923c');
      fl.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = fl;
      ctx.beginPath();
      ctx.moveTo(0, -14 * zoom);
      ctx.quadraticCurveTo(-len * 0.6, -20 * zoom, -len, 0);
      ctx.quadraticCurveTo(-len * 0.6, 20 * zoom, 0, 14 * zoom);
      ctx.fill();
      ctx.restore();
    }

    // Räder hinter der Karosserie
    for (let i = 0; i < s.wheels.length; i++) {
      const w = s.wheels[i]!;
      const [wx, wy] = toScreen(w.x, w.y);
      drawWheel(ctx, wx, wy, w.r * zoom, -(i === 0 ? p.w0 : p.w1), k.color);
    }
    // Karosserie
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-p.a);
    const sc = (zoom * s.scale) / BODY_SCALE;
    ctx.scale(sc, sc);
    ctx.drawImage(bodyImage(k.drawing), -s.comPx[0] * BODY_SCALE, -s.comPx[1] * BODY_SCALE);
    ctx.restore();

    // Staub beim Gasgeben am Boden
    if (p.flags & KART_FLAG.ground && p.flags & (KART_FLAG.gas | KART_FLAG.back) && Math.random() < dt * 30) {
      const rear = s.wheels[0]!;
      const wx = p.x + rear.x * c - rear.y * sn;
      const wy = p.y + rear.x * sn + rear.y * c - rear.r;
      this.particles.push({ x: wx, y: wy, vx: -Math.sign(p.vx || 1) * (60 + Math.random() * 120), vy: 40 + Math.random() * 90, life: 0, max: 0.4 + Math.random() * 0.3, size: 3 + Math.random() * 5, color: inMud(this.terrain, wx) ? 'rgba(87,56,28,0.8)' : 'rgba(180,140,90,0.6)' });
    }

    // Name über dem Kart
    const top = Math.max(...s.hull.map((h) => h[1]), ...s.wheels.map((w) => w.y + w.r));
    const ny = y - (top + 30) * zoom - 10;
    ctx.font = `900 ${Math.max(12, Math.round(22 * zoom))}px Nunito, sans-serif`;
    const tw = ctx.measureText(k.name).width + 18;
    ctx.fillStyle = k.color;
    this.pill(ctx, x - tw / 2, ny - 14 * Math.max(0.6, zoom), tw, 28 * Math.max(0.6, zoom));
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(k.name, x, ny);
    ctx.textAlign = 'left';
    if (p.flags & KART_FLAG.crashed) {
      // Sternchen über dem Kopf
      for (let i = 0; i < 3; i++) {
        const a = now / 300 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = '#fde047';
        ctx.font = `${Math.round(24 * zoom)}px sans-serif`;
        ctx.fillText('★', x + Math.cos(a) * 30 * zoom - 8 * zoom, ny - 26 * zoom + Math.sin(a) * 8 * zoom);
      }
    }
    if (p.flags & KART_FLAG.finished) {
      ctx.font = `${Math.round(30 * zoom)}px sans-serif`;
      ctx.fillText('🏁', x + tw / 2 + 4, ny + 10 * zoom);
    }
  }

  private flag(ctx: CanvasRenderingContext2D, x: number, y: number, zoom: number, color: string, text?: string) {
    const h = 120 * zoom;
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = Math.max(2, 5 * zoom);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - h);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + 50 * zoom, y - h + 16 * zoom);
    ctx.lineTo(x, y - h + 32 * zoom);
    ctx.fill();
    if (text) {
      ctx.fillStyle = '#111827';
      ctx.font = `900 ${Math.round(18 * zoom)}px Nunito, sans-serif`;
      ctx.fillText(text, x + 6 * zoom, y - h - 8 * zoom);
    }
  }

  private finishLine(ctx: CanvasRenderingContext2D, x: number, y: number, zoom: number) {
    const h = 260 * zoom;
    const w = 300 * zoom;
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(x - w / 2 - 6 * zoom, y - h, 10 * zoom, h);
    ctx.fillRect(x + w / 2 - 4 * zoom, y - h, 10 * zoom, h);
    const cell = 20 * zoom;
    for (let i = 0; i < Math.ceil(w / cell); i++) {
      for (let j = 0; j < 3; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#111827' : '#ffffff';
        ctx.fillRect(x - w / 2 + i * cell, y - h + j * cell, cell, cell);
      }
    }
    // Zielstreifen am Boden
    for (let j = 0; j < 6; j++) {
      ctx.fillStyle = j % 2 ? '#111827' : '#ffffff';
      ctx.fillRect(x - 6 * zoom, y - j * 8 * zoom, 12 * zoom, 8 * zoom);
    }
  }

  private hills(ctx: CanvasRenderingContext2D, W: number, H: number, cx: number, par: number, base: number, amp: number, color: string, seed: number) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) {
      const wx = x + cx * par;
      const y = base - amp * (Math.sin(wx / (260 + seed * 70)) * 0.6 + Math.sin(wx / (97 + seed * 31) + seed) * 0.25 + Math.sin(wx / 610) * 0.5);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }

  private cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.arc(x + s * 1.1, y - s * 0.4, s * 1.2, 0, Math.PI * 2);
    ctx.arc(x + s * 2.3, y, s * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  private pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
  }

  /** Streckenprofil oben mit allen Karts */
  private profile: Path2D | null = null;
  private minimap(ctx: CanvasRenderingContext2D, W: number, H: number) {
    const t = this.terrain;
    const mw = W * 0.5;
    const mh = H * 0.07;
    const mx = (W - mw) / 2;
    const my = H * 0.035;
    let lo = Infinity;
    let hi = -Infinity;
    for (let x = 0; x <= t.finishX; x += 100) {
      const y = groundY(t, x);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const px = (x: number) => mx + (x / t.finishX) * mw;
    const py = (y: number) => my + mh - ((y - lo) / Math.max(1, hi - lo)) * mh * 0.8;
    if (!this.profile) {
      const path = new Path2D();
      path.moveTo(px(0), my + mh);
      for (let x = 0; x <= t.finishX; x += 60) path.lineTo(px(x), py(groundY(t, x)));
      path.lineTo(px(t.finishX), my + mh);
      path.closePath();
      this.profile = path;
    }
    ctx.fillStyle = 'rgba(15,23,42,0.45)';
    this.pill(ctx, mx - 16, my - 8, mw + 32, mh + 16);
    ctx.fillStyle = 'rgba(74,222,128,0.85)';
    ctx.fill(this.profile);
    // Ziel
    ctx.fillStyle = '#fff';
    ctx.fillRect(px(t.finishX) - 2, my - 4, 4, mh + 8);
    for (const k of this.karts) {
      const p = this.poses.get(k.slot);
      if (!p) continue;
      const x = px(Math.min(t.finishX, p.x));
      const y = py(groundY(t, p.x)) - 6;
      ctx.fillStyle = k.color;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(5, H * 0.009), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
