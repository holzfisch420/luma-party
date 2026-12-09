/**
 * Zeichnet das Rennen auf dem Fernseher: Welt (Himmel, Hintergrund, Boden, Hindernisse, Becken, Plattformen,
 * Geysire, Wind), Karts (interpoliert), Partikel, Podest mit Zielflug-Animation, Kamera über alle Fahrenden,
 * Bild-im-Bild vom Podest und Minikarte.
 */
import { KART_FLAG, type FlitzerFrame, type KartDrawing } from '../../types';
import type { KartSpec } from '../../logic/kart';
import { PODIUM_STEPS } from '../../logic/podium';
import { geyserWarning, groundMat, groundY, mechStrength, platformTop, rng, START_X, type Platform, type Pool, type Terrain } from '../../logic/terrain';
import { WORLDS, type Material, type World } from '../../logic/worlds';
import { BODY_SCALE, bodyImage, drawChute, drawRotor, drawWheel, ROTOR_MAST } from '../kart-render';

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
  /** Konfetti: Rechteck, fällt langsam */
  rect?: boolean;
  grav?: number;
}

interface Cam {
  x: number;
  y: number;
  zoom: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const FINISH_FLIGHT_MS = 1700;

export class RaceRenderer {
  private frames: { at: number; f: FlitzerFrame }[] = [];
  private particles: Particle[] = [];
  private cam: Cam & { init: boolean } = { x: START_X + 400, y: 100, zoom: 0.8, init: false };
  private lastDraw = 0;
  private world: World;
  private decorSeed: number;
  /** Flug aufs Podest: von → nach */
  private flights = new Map<number, { from: Pose; start: number }>();
  private lastPoses = new Map<number, Pose>();
  poses = new Map<number, Pose>();
  /** Rennzeit des Servers (für Geysire und Wind) */
  private simAt = { st: 0, at: 0 };

  constructor(
    public terrain: Terrain,
    public karts: RenderKart[],
  ) {
    this.world = WORLDS[terrain.world];
    this.decorSeed = terrain.seed;
  }

  pushFrame(f: FlitzerFrame) {
    const now = performance.now();
    this.frames.push({ at: now, f });
    if (this.frames.length > 12) this.frames.shift();
    this.simAt = { st: f.st, at: now };
  }

  private simNow(now: number) {
    return this.simAt.st + Math.min(500, now - this.simAt.at);
  }

  /** Partikelwolke an einem Kart */
  burst(slot: number, n: number, color: string, opts: { up?: number; spread?: number; size?: number; grav?: number } = {}) {
    const p = this.poses.get(slot);
    if (!p) return;
    const k = this.karts.find((x) => x.slot === slot);
    const low = k ? Math.min(...k.spec.wheels.map((w) => w.y - w.r)) : -30;
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 80,
        y: p.y + low,
        vx: (Math.random() - 0.5) * (opts.spread ?? 260),
        vy: (opts.up ?? 60) + Math.random() * 160,
        life: 0,
        max: 0.5 + Math.random() * 0.5,
        size: (opts.size ?? 6) + Math.random() * 10,
        color,
        grav: opts.grav,
      });
    }
  }

  puff(slot: number, n = 14, color = 'rgba(161,98,7,0.7)') {
    this.burst(slot, n, color);
  }

  splash(slot: number, v: number) {
    this.burst(slot, Math.min(40, 10 + Math.round(v / 30)), this.terrain.world === 'bonbon' ? 'rgba(120,53,15,0.85)' : 'rgba(186,230,253,0.85)', { up: 250, spread: 420, size: 4, grav: 900 });
  }

  burn(slot: number) {
    this.burst(slot, 30, 'rgba(249,115,22,0.9)', { up: 200, spread: 300, size: 5 });
    this.burst(slot, 16, 'rgba(68,64,60,0.7)', { up: 120, spread: 160, size: 14, grav: -60 });
  }

  /** Konfetti über dem Podest */
  confetti(place: number) {
    const x0 = this.terrain.podiumX + (PODIUM_STEPS[place - 1]?.dx ?? 0);
    const y0 = groundY(this.terrain, this.terrain.podiumX) + 420;
    const colors = ['#facc15', '#f472b6', '#38bdf8', '#4ade80', '#f97316', '#a78bfa'];
    for (let i = 0; i < 90; i++) {
      this.particles.push({ x: x0 + (Math.random() - 0.5) * 300, y: y0 + Math.random() * 120, vx: (Math.random() - 0.5) * 300, vy: Math.random() * 200, life: 0, max: 2.5 + Math.random() * 1.5, size: 5 + Math.random() * 5, color: colors[i % colors.length]!, rect: true, grav: 260 });
    }
  }

  /** interpolierte Positionen zum Zeitpunkt jetzt − Puffer */
  private sample(now: number) {
    const t = now - 75;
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
      const slot = kb[0];
      const ka = a.f.k.find((x) => x[0] === slot) ?? kb;
      const jump = Math.abs(ka[1] - kb[1]) > 400 || Math.abs(ka[2] - kb[2]) > 400;
      const uu = jump ? 1 : u;
      let pose: Pose = {
        x: lerp(ka[1], kb[1], uu),
        y: lerp(ka[2], kb[2], uu),
        a: lerpAngle(ka[3], kb[3], uu),
        w0: lerp(ka[4], kb[4], uu),
        w1: lerp(ka[5], kb[5], uu),
        flags: kb[6],
        vx: jump ? 0 : (kb[1] - ka[1]) / Math.max(0.016, span / 1000),
      };
      // Ziel erreicht → im Bogen mit Salto aufs Podest fliegen
      const prev = this.lastPoses.get(slot);
      if (pose.flags & KART_FLAG.finished) {
        if (!this.flights.has(slot)) this.flights.set(slot, { from: prev ?? pose, start: now });
        const fl = this.flights.get(slot)!;
        const p = Math.min(1, (now - fl.start) / FINISH_FLIGHT_MS);
        if (p < 1) {
          const e = ease(p);
          pose = {
            ...pose,
            x: lerp(fl.from.x, pose.x, e),
            y: lerp(fl.from.y, pose.y, e) + Math.sin(p * Math.PI) * 420,
            a: lerpAngle(fl.from.a, 0, e) + e * Math.PI * 2,
            vx: 0,
          };
        }
      } else this.lastPoses.set(slot, pose);
      this.poses.set(slot, pose);
    }
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number) {
    const now = performance.now();
    const dt = Math.min(0.05, this.lastDraw ? (now - this.lastDraw) / 1000 : 0.016);
    this.lastDraw = now;
    this.sample(now);
    this.updateCamera(W, H, dt);
    const sim = this.simNow(now);
    this.drawScene(ctx, this.cam, 0, 0, W, H, now, sim, true);

    // Partikel weiterrechnen (einmal pro Bild)
    for (const q of this.particles) {
      q.life += dt;
      q.vy -= (q.grav ?? 300) * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (q.rect) q.vx *= 1 - dt * 0.8;
    }
    this.particles = this.particles.filter((q) => q.life < q.max);

    this.offscreenMarkers(ctx, W, H);
    // Podest als Bild-im-Bild, solange noch jemand fährt
    const poses = [...this.poses.values()];
    const done = poses.filter((p) => p.flags & KART_FLAG.finished).length;
    if (done > 0 && done < poses.length) {
      const pw = Math.round(W * 0.26);
      const ph = Math.round(pw * 0.56);
      const px = Math.round(W * 0.015);
      const py = Math.round(H - ph - H * 0.03);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 18);
      ctx.clip();
      const scale = H / 900;
      const pcam: Cam = { x: this.terrain.podiumX, y: groundY(this.terrain, this.terrain.podiumX) + 140, zoom: (pw / 1250) * Math.max(1, scale * 0.8) };
      this.drawScene(ctx, pcam, px, py, pw, ph, now, sim, false);
      ctx.restore();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 18);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.font = `900 ${Math.round(H * 0.022)}px Nunito, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.fillText('🏆 Podest', px + 14, py + 10);
    }
    this.minimap(ctx, W, H);
  }

  /** Kamera: alle, die noch fahren (oder alle, wenn alle im Ziel sind) im Bild */
  private updateCamera(W: number, H: number, dt: number) {
    const all = [...this.poses.values()];
    if (!all.length) return;
    const racing = all.filter((p) => !(p.flags & KART_FLAG.finished));
    const set = racing.length ? racing : all;
    const minX = Math.min(...set.map((p) => p.x));
    const maxX = Math.max(...set.map((p) => p.x));
    const minY = Math.min(...set.map((p) => Math.min(p.y, groundY(this.terrain, p.x))));
    const maxY = Math.max(...set.map((p) => p.y));
    const scale = H / 900;
    const spanX = maxX - minX + 620;
    const spanY = maxY - minY + 520;
    const zoom = Math.min(1.3 * scale, Math.max(0.08 * scale, Math.min(W / spanX, H / spanY)));
    const tx = (minX + maxX) / 2 + 60 / zoom;
    const ty = (minY + maxY) / 2 + 90;
    if (!this.cam.init) {
      Object.assign(this.cam, { x: tx, y: ty, zoom, init: true });
      return;
    }
    const k = Math.min(1, dt * 2.8);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k * 0.9;
    // rauszoomen schnell, reinzoomen gemächlich
    this.cam.zoom += (zoom - this.cam.zoom) * Math.min(1, dt * (zoom < this.cam.zoom ? 3.5 : 1.2));
  }

  // ------------------------------------------------------------------ Szene

  private drawScene(ctx: CanvasRenderingContext2D, cam: Cam, ox: number, oy: number, W: number, H: number, now: number, sim: number, main: boolean) {
    const { x: cx, y: cy, zoom } = cam;
    const sx = (wx: number) => ox + (wx - cx) * zoom + W / 2;
    const sy = (wy: number) => oy + H / 2 - (wy - cy) * zoom;
    const t = this.terrain;
    const wc = this.world.colors;

    // ---- Himmel
    const g = ctx.createLinearGradient(0, oy, 0, oy + H);
    g.addColorStop(0, wc.sky[0]);
    g.addColorStop(0.55, wc.sky[1]);
    g.addColorStop(1, wc.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(ox, oy, W, H);
    this.skyDecor(ctx, ox, oy, W, H, cx, now);
    this.hills(ctx, ox, oy, W, H, cx, 0.12, H * 0.45, H * 0.12, wc.far, 1);
    this.backDecor(ctx, ox, oy, W, H, cx, now);
    this.hills(ctx, ox, oy, W, H, cx, 0.3, H * 0.58, H * 0.1, wc.near, 2);

    const x0 = cx - W / 2 / zoom - 40;
    const x1 = cx + W / 2 / zoom + 40;
    const stepW = Math.max(4, 6 / zoom);

    // ---- Becken (Flüssigkeit hinter dem Boden-Rand zeichnen)
    for (const p of t.pools) if (p.x2 > x0 && p.x1 < x1) this.poolLiquid(ctx, p, sx, sy, zoom, now, stepW);

    // ---- Boden
    ctx.beginPath();
    ctx.moveTo(sx(x0), oy + H + 10);
    for (let x = x0; x <= x1; x += stepW) ctx.lineTo(sx(x), sy(groundY(t, x)));
    ctx.lineTo(sx(x1), oy + H + 10);
    ctx.closePath();
    const dirt = ctx.createLinearGradient(0, sy(cy), 0, sy(cy) + 500 * zoom);
    dirt.addColorStop(0, wc.dirt[0]);
    dirt.addColorStop(1, wc.dirt[1]);
    ctx.fillStyle = dirt;
    ctx.fill();
    // Becken über dem Boden nochmals (Flüssigkeit vorne, durchsichtig)
    for (const p of t.pools) if (p.x2 > x0 && p.x1 < x1 && p.kind !== 'pit') this.poolLiquid(ctx, p, sx, sy, zoom, now, stepW, true);
    // Oberkante
    ctx.beginPath();
    for (let x = x0; x <= x1; x += stepW) {
      const y = sy(groundY(t, x));
      if (x === x0) ctx.moveTo(sx(x), y);
      else ctx.lineTo(sx(x), y);
    }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = wc.top;
    ctx.lineWidth = Math.max(4, 14 * zoom);
    ctx.stroke();
    ctx.strokeStyle = wc.topLight;
    ctx.lineWidth = Math.max(1.5, 4 * zoom);
    ctx.stroke();
    this.groundDecor(ctx, x0, x1, sx, sy, zoom);

    // ---- Bodenbeläge
    for (const z of t.zones) if (z.x2 > x0 && z.x1 < x1) this.zone(ctx, z.mat, z.x1, z.x2, sx, sy, zoom, now, stepW);

    // ---- Hindernisse
    for (const o of t.obstacles) {
      if (o.x + o.w < x0 || o.x - o.w > x1) continue;
      if (o.kind === 'log' || o.kind === 'rock' || o.kind === 'crate' || o.kind === 'ramp' || o.kind === 'pad') this.bump(ctx, o.kind, o.x, o.w, o.h, sx, sy, zoom, now);
    }

    // ---- Mechanismen
    for (const m of t.mechs) {
      if (m.x2 < x0 || m.x1 > x1) continue;
      const str = mechStrength(m, sim);
      if (m.kind === 'geyser') this.geyser(ctx, (m.x1 + m.x2) / 2, m.x2 - m.x1, str > 0, geyserWarning(m, sim), sx, sy, zoom, now);
      else this.wind(ctx, m.x1, m.x2, str, sx, sy, zoom, now);
    }

    // ---- Plattformen
    for (const p of t.platforms) {
      const a = p.pts[0]![0];
      const b = p.pts[p.pts.length - 1]![0];
      if (b < x0 || a > x1) continue;
      this.platform(ctx, p, sx, sy, zoom, now);
    }

    // ---- Start, Kontrollpunkte, Ziel, Podest
    this.flag(ctx, sx(START_X), sy(groundY(t, START_X)), zoom, '#ffffff', 'START');
    for (const c of t.checkpoints) if (c > x0 - 100 && c < x1 + 100) this.flag(ctx, sx(c), sy(groundY(t, c)), zoom, '#facc15');
    this.finishLine(ctx, sx(t.finishX), sy(groundY(t, t.finishX)), zoom);
    if (t.podiumX - 900 < x1 && t.podiumX + 900 > x0) this.podium(ctx, sx, sy, zoom);

    // ---- Karts
    const scale = H / 900;
    const mag = main ? Math.min(3.2, Math.max(1, (0.42 * scale) / zoom)) : 1;
    for (const k of this.karts) {
      const p = this.poses.get(k.slot);
      if (!p) continue;
      this.drawKart(ctx, k, p, sx(p.x), sy(p.y), zoom, mag, now, main);
    }

    // ---- Partikel
    for (const q of this.particles) {
      const a = 1 - q.life / q.max;
      if (a <= 0) continue;
      ctx.globalAlpha = Math.min(1, a * (q.rect ? 2 : 1));
      ctx.fillStyle = q.color;
      if (q.rect) {
        ctx.save();
        ctx.translate(sx(q.x), sy(q.y));
        ctx.rotate(q.life * 6 + q.size);
        ctx.fillRect(-q.size * zoom, -q.size * 0.5 * zoom, q.size * 2 * zoom, q.size * zoom);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(sx(q.x), sy(q.y), q.size * zoom * (1 + q.life), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ Welt-Hintergrund

  private skyDecor(ctx: CanvasRenderingContext2D, ox: number, oy: number, W: number, H: number, cx: number, now: number) {
    const id = this.world.id;
    const r = rng(this.decorSeed + 3);
    if (id === 'mond' || id === 'vulkan') {
      // Sterne
      ctx.fillStyle = id === 'mond' ? 'rgba(255,255,255,0.85)' : 'rgba(254,215,170,0.5)';
      for (let i = 0; i < (id === 'mond' ? 120 : 40); i++) {
        const x = ox + ((r() * W * 2 - cx * 0.02) % W + W) % W;
        const y = oy + r() * H * (id === 'mond' ? 0.7 : 0.35);
        const tw = 0.5 + 0.5 * Math.sin(now / 500 + i);
        ctx.globalAlpha = 0.4 + tw * 0.6;
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    if (id === 'mond') {
      // Erde am Himmel
      const ex = ox + W * 0.8;
      const ey = oy + H * 0.2;
      const er = H * 0.08;
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.ellipse(ex - er * 0.3, ey - er * 0.2, er * 0.4, er * 0.25, 0.4, 0, Math.PI * 2);
      ctx.ellipse(ex + er * 0.35, ey + er * 0.3, er * 0.3, er * 0.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (id === 'vulkan') return;
    // Sonne
    ctx.fillStyle = id === 'gletscher' ? 'rgba(255,255,255,0.8)' : 'rgba(255,247,200,0.9)';
    ctx.beginPath();
    ctx.arc(ox + W * 0.82, oy + H * 0.16, H * 0.06, 0, Math.PI * 2);
    ctx.fill();
    if (id === 'wolken') {
      // Regenbogen
      const colors = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6'];
      ctx.lineWidth = H * 0.018;
      colors.forEach((c, i) => {
        ctx.strokeStyle = c;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.arc(ox + W * 0.3 - (cx * 0.03) % W, oy + H * 0.75, H * (0.5 - i * 0.018), Math.PI, Math.PI * 2);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }
    // Wolken (langsamer Parallax)
    const n = id === 'wolken' ? 18 : 10;
    for (let i = 0; i < n; i++) {
      const cxp = r() * 6000;
      const y = 0.06 + r() * (id === 'wolken' ? 0.5 : 0.28);
      const s = 0.6 + r() * 0.9;
      const x = ((((cxp - cx * 0.08 - now * 0.004) % 6000) + 6000) % 6000) / 6000;
      this.cloudPuff(ctx, ox + x * (W + 400) - 200, oy + y * H, s * H * 0.05, id === 'wolken' ? 0.75 : 0.85);
    }
    if (id === 'gletscher') {
      // Schneefall
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 70; i++) {
        const x = ox + ((r() * W + now * 0.02 * (0.5 + r())) % W);
        const y = oy + ((r() * H + now * 0.05 * (0.6 + r())) % H);
        ctx.beginPath();
        ctx.arc(x, y, 1.5 + r() * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private backDecor(ctx: CanvasRenderingContext2D, ox: number, oy: number, W: number, H: number, cx: number, now: number) {
    const id = this.world.id;
    const par = (p: number, period: number) => (((-cx * p) % period) + period) % period;
    if (id === 'vulkan') {
      // Vulkan mit Glut und Rauch
      const vx = ox + par(0.05, W * 1.6) - W * 0.2;
      const base = oy + H * 0.6;
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.moveTo(vx - H * 0.5, base);
      ctx.lineTo(vx - H * 0.08, oy + H * 0.22);
      ctx.lineTo(vx + H * 0.08, oy + H * 0.22);
      ctx.lineTo(vx + H * 0.5, base);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(vx - H * 0.08, oy + H * 0.22);
      ctx.lineTo(vx - H * 0.02, oy + H * 0.33);
      ctx.lineTo(vx + H * 0.03, oy + H * 0.27);
      ctx.lineTo(vx + H * 0.08, oy + H * 0.22);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        const p = ((now / 4000 + i / 6) % 1);
        ctx.fillStyle = `rgba(68,64,60,${0.55 * (1 - p)})`;
        ctx.beginPath();
        ctx.arc(vx + Math.sin(i * 2 + now / 2000) * 30 + p * 80, oy + H * 0.2 - p * H * 0.25, H * (0.03 + p * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'gletscher' || id === 'mond') {
      // Bergkette
      const r = rng(this.decorSeed + 11);
      for (let i = 0; i < 6; i++) {
        const w = H * (0.4 + r() * 0.3);
        const x = ox + ((r() * W * 1.5 - cx * 0.06) % (W * 1.5) + W * 1.5) % (W * 1.5) - W * 0.25;
        const top = oy + H * (0.22 + r() * 0.15);
        ctx.fillStyle = id === 'mond' ? '#334155' : '#93c5fd';
        ctx.beginPath();
        ctx.moveTo(x - w / 2, oy + H * 0.62);
        ctx.lineTo(x, top);
        ctx.lineTo(x + w / 2, oy + H * 0.62);
        ctx.fill();
        if (id === 'gletscher') {
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.moveTo(x - w * 0.12, top + w * 0.15);
          ctx.lineTo(x, top);
          ctx.lineTo(x + w * 0.12, top + w * 0.15);
          ctx.lineTo(x, top + w * 0.1);
          ctx.fill();
        }
      }
    } else if (id === 'strand') {
      // Meer am Horizont
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(ox, oy + H * 0.5, W, H * 0.12);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 12; i++) ctx.fillRect(ox + ((i * 173 + now * 0.03 - cx * 0.1) % W + W) % W, oy + H * 0.52 + (i % 3) * H * 0.03, H * 0.04, 2);
      // Palmen
      for (let i = 0; i < 4; i++) {
        const x = ox + par(0.22, W * 1.3) + i * W * 0.35 - W * 0.15;
        this.palm(ctx, x, oy + H * 0.62, H * 0.22);
      }
    } else if (id === 'bonbon') {
      for (let i = 0; i < 5; i++) {
        const x = ox + par(0.2, W * 1.4) + i * W * 0.3 - W * 0.2;
        const base = oy + H * 0.64;
        // Lolli
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(x - 3, base - H * 0.2, 6, H * 0.2);
        ctx.save();
        ctx.translate(x, base - H * 0.22);
        ctx.rotate(now / 1500 + i);
        const rr = H * 0.045;
        for (let k = 0; k < 6; k++) {
          ctx.fillStyle = k % 2 ? '#f472b6' : '#fff';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, rr, (k / 6) * Math.PI * 2, ((k + 1) / 6) * Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    } else if (id === 'baustelle') {
      // Kräne
      for (let i = 0; i < 3; i++) {
        const x = ox + par(0.15, W * 1.5) + i * W * 0.55 - W * 0.25;
        const base = oy + H * 0.62;
        const h = H * 0.42;
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 4;
        ctx.strokeRect(x - 6, base - h, 12, h);
        ctx.beginPath();
        ctx.moveTo(x - H * 0.1, base - h);
        ctx.lineTo(x + H * 0.3, base - h);
        ctx.stroke();
        const hook = x + H * (0.15 + 0.1 * Math.sin(now / 3000 + i));
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(hook, base - h);
        ctx.lineTo(hook, base - h + H * 0.15);
        ctx.stroke();
        ctx.fillStyle = '#78716c';
        ctx.fillRect(hook - 10, base - h + H * 0.15, 20, 12);
      }
    } else if (id === 'wiese') {
      // Bäume
      for (let i = 0; i < 6; i++) {
        const x = ox + par(0.25, W * 1.4) + i * W * 0.25 - W * 0.2;
        const base = oy + H * 0.6;
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x - 4, base - H * 0.08, 8, H * 0.08);
        ctx.fillStyle = 'rgba(21,128,61,0.75)';
        ctx.beginPath();
        ctx.arc(x, base - H * 0.1, H * 0.05, 0, Math.PI * 2);
        ctx.arc(x - H * 0.03, base - H * 0.07, H * 0.035, 0, Math.PI * 2);
        ctx.arc(x + H * 0.03, base - H * 0.07, H * 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private groundDecor(ctx: CanvasRenderingContext2D, x0: number, x1: number, sx: (x: number) => number, sy: (y: number) => number, zoom: number) {
    const t = this.terrain;
    const id = this.world.id;
    const step = 70;
    const start = Math.floor(x0 / step) * step;
    for (let wx = start; wx < x1; wx += step) {
      const h = ((wx * 2654435761) >>> 0) % 1000 / 1000;
      if (t.pools.some((p) => wx > p.x1 - 30 && wx < p.x2 + 30)) continue;
      const gx = sx(wx + h * 40);
      const gy = sy(groundY(t, wx + h * 40));
      if (id === 'wiese' && h < 0.45) {
        ctx.fillStyle = ['#f472b6', '#facc15', '#ffffff', '#a78bfa'][Math.floor(h * 9) % 4]!;
        ctx.beginPath();
        ctx.arc(gx, gy - 7 * zoom, Math.max(1.5, 4 * zoom), 0, Math.PI * 2);
        ctx.fill();
      } else if (id === 'strand' && h < 0.25) {
        ctx.fillStyle = '#fda4af';
        ctx.beginPath();
        ctx.ellipse(gx, gy - 2 * zoom, 6 * zoom, 3 * zoom, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (id === 'bonbon' && h < 0.6) {
        ctx.fillStyle = ['#60a5fa', '#fde047', '#4ade80', '#fff'][Math.floor(h * 10) % 4]!;
        ctx.fillRect(gx, gy + 6 * zoom, Math.max(2, 7 * zoom), Math.max(1, 2.5 * zoom));
      } else if (id === 'vulkan' && h < 0.3) {
        ctx.fillStyle = 'rgba(249,115,22,0.8)';
        ctx.fillRect(gx, gy + 10 * zoom, Math.max(1, 10 * zoom), Math.max(1, 2 * zoom));
      } else if (id === 'mond' && h < 0.3) {
        ctx.strokeStyle = 'rgba(71,85,105,0.6)';
        ctx.lineWidth = Math.max(1, 2 * zoom);
        ctx.beginPath();
        ctx.ellipse(gx, gy + 30 * zoom, 14 * zoom, 5 * zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (id === 'baustelle' && h < 0.12) {
        // Absperrbake
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(gx - 4 * zoom, gy - 34 * zoom, 8 * zoom, 34 * zoom);
        ctx.fillStyle = '#fff';
        ctx.fillRect(gx - 4 * zoom, gy - 26 * zoom, 8 * zoom, 6 * zoom);
        ctx.fillRect(gx - 4 * zoom, gy - 14 * zoom, 8 * zoom, 6 * zoom);
      }
    }
  }

  // ------------------------------------------------------------------ Strecken-Elemente

  private zone(ctx: CanvasRenderingContext2D, mat: Material, x1: number, x2: number, sx: (x: number) => number, sy: (y: number) => number, zoom: number, now: number, stepW: number) {
    const t = this.terrain;
    const line = (off: number) => {
      ctx.beginPath();
      for (let x = x1; x <= x2; x += stepW) {
        const y = sy(groundY(t, x)) + off;
        if (x === x1) ctx.moveTo(sx(x), y);
        else ctx.lineTo(sx(x), y);
      }
    };
    const styles: Partial<Record<Material, [string, number]>> = {
      mud: ['#57381c', 16],
      sand: ['#fcd34d', 18],
      snow: ['#ffffff', 20],
      ice: ['#bae6fd', 12],
      caramel: ['#d97706', 14],
    };
    const st = styles[mat];
    if (st) {
      line(-2 * zoom);
      ctx.strokeStyle = st[0];
      ctx.lineWidth = Math.max(4, st[1] * zoom);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.lineCap = 'butt';
      if (mat === 'ice') {
        line(-5 * zoom);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = Math.max(1, 2.5 * zoom);
        ctx.stroke();
      }
      if (mat === 'mud' || mat === 'caramel') {
        for (let i = 0; i < 6; i++) {
          const bx = x1 + ((i + 0.5) / 6) * (x2 - x1);
          const pulse = (Math.sin(now / 400 + i * 1.7) + 1) / 2;
          ctx.fillStyle = mat === 'mud' ? `rgba(120,80,40,${0.5 + pulse * 0.4})` : `rgba(251,191,36,${0.5 + pulse * 0.4})`;
          ctx.beginPath();
          ctx.arc(sx(bx), sy(groundY(t, bx)) - 6 * zoom, (3 + pulse * 4) * zoom, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (mat === 'sand') {
        ctx.fillStyle = 'rgba(161,98,7,0.5)';
        for (let x = x1; x < x2; x += 18) ctx.fillRect(sx(x), sy(groundY(t, x)) - 4 * zoom + ((x * 7) % 5) * zoom, Math.max(1, 2 * zoom), Math.max(1, 2 * zoom));
      }
      return;
    }
    if (mat === 'boost') {
      // Pfeile, die nach vorne laufen (Baustelle: Förderband)
      const belt = this.world.id === 'baustelle';
      line(-3 * zoom);
      ctx.strokeStyle = belt ? '#1f2937' : '#a855f7';
      ctx.lineWidth = Math.max(4, 12 * zoom);
      ctx.stroke();
      const off = (now / 4) % 40;
      for (let x = x1 + off; x < x2 - 10; x += 40) {
        const y = sy(groundY(t, x)) - 4 * zoom;
        ctx.fillStyle = belt ? '#facc15' : ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6'][Math.floor(x / 40) % 5]!;
        ctx.beginPath();
        ctx.moveTo(sx(x), y - 6 * zoom);
        ctx.lineTo(sx(x + 12), y);
        ctx.lineTo(sx(x), y + 6 * zoom);
        ctx.fill();
      }
    }
  }

  private poolLiquid(ctx: CanvasRenderingContext2D, p: Pool, sx: (x: number) => number, sy: (y: number) => number, zoom: number, now: number, stepW: number, front = false) {
    if (p.kind === 'pit') {
      if (front) return;
      // Warnschilder an der Kante
      for (const x of [p.x1 - 30, p.x2 + 30]) {
        const y = sy(groundY(this.terrain, x));
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(sx(x), y - 60 * zoom);
        ctx.lineTo(sx(x) + 16 * zoom, y - 34 * zoom);
        ctx.lineTo(sx(x) - 16 * zoom, y - 34 * zoom);
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.font = `900 ${Math.max(8, 16 * zoom)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('!', sx(x), y - 38 * zoom);
        ctx.textAlign = 'left';
      }
      return;
    }
    const colors: Record<string, [string, string]> = {
      water: ['rgba(14,165,233,0.75)', 'rgba(186,230,253,0.95)'],
      icewater: ['rgba(30,64,175,0.8)', 'rgba(191,219,254,0.95)'],
      choc: ['rgba(92,51,23,0.95)', 'rgba(146,84,40,1)'],
      lava: ['rgba(234,88,12,0.95)', 'rgba(253,224,71,1)'],
    };
    const [fill, top] = colors[p.kind]!;
    const wave = (x: number) => Math.sin(x / 30 + now / 300) * 3;
    ctx.beginPath();
    ctx.moveTo(sx(p.x1), sy(p.level));
    for (let x = p.x1; x <= p.x2; x += stepW) ctx.lineTo(sx(x), sy(p.level + wave(x)));
    ctx.lineTo(sx(p.x2), sy(p.level - 200));
    ctx.lineTo(sx(p.x1), sy(p.level - 200));
    ctx.closePath();
    if (front) {
      ctx.save();
      ctx.globalAlpha = p.kind === 'lava' || p.kind === 'choc' ? 0.35 : 0.45;
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (!front) return;
    ctx.beginPath();
    for (let x = p.x1; x <= p.x2; x += stepW) {
      if (x === p.x1) ctx.moveTo(sx(x), sy(p.level + wave(x)));
      else ctx.lineTo(sx(x), sy(p.level + wave(x)));
    }
    ctx.strokeStyle = top;
    ctx.lineWidth = Math.max(2, 5 * zoom);
    ctx.stroke();
    if (p.kind === 'lava') {
      // Blasen und Glut
      for (let i = 0; i < 7; i++) {
        const bx = p.x1 + ((i + 0.5) / 7) * (p.x2 - p.x1);
        const ph = (now / 900 + i * 0.37) % 1;
        ctx.fillStyle = `rgba(254,240,138,${0.9 * (1 - ph)})`;
        ctx.beginPath();
        ctx.arc(sx(bx), sy(p.level + ph * 30), (4 + ph * 8) * zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private bump(ctx: CanvasRenderingContext2D, kind: string, x: number, w: number, h: number, sx: (x: number) => number, sy: (y: number) => number, zoom: number, now: number) {
    const t = this.terrain;
    const id = this.world.id;
    const a = x - w / 2;
    const b = x + w / 2;
    const outline = () => {
      ctx.beginPath();
      ctx.moveTo(sx(a), sy(groundY(t, a)));
      for (let xx = a; xx <= b; xx += Math.max(2, 3 / zoom)) ctx.lineTo(sx(xx), sy(groundY(t, xx)));
      ctx.lineTo(sx(b), sy(groundY(t, b)));
      ctx.closePath();
    };
    const lw = Math.max(1, 3 * zoom);
    if (kind === 'log') {
      const rad = w / 2;
      const base = Math.min(groundY(t, a), groundY(t, b));
      const cy = sy(base + rad * 0.95);
      if (id === 'bonbon') {
        // Zuckerstange als Rolle
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx(x), cy, rad * zoom, 0, Math.PI * 2);
        ctx.clip();
        for (let i = -4; i < 4; i++) {
          ctx.fillStyle = i % 2 ? '#fff' : '#ef4444';
          ctx.save();
          ctx.translate(sx(x), cy);
          ctx.rotate(0.6);
          ctx.fillRect(i * rad * 0.5 * zoom, -rad * 2 * zoom, rad * 0.5 * zoom, rad * 4 * zoom);
          ctx.restore();
        }
        ctx.restore();
        return;
      }
      ctx.fillStyle = id === 'strand' ? '#d6b88f' : '#7c4a1e';
      ctx.beginPath();
      ctx.arc(sx(x), cy, rad * zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4a2a0c';
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.fillStyle = '#e7c493';
      ctx.beginPath();
      ctx.arc(sx(x), cy, rad * 0.55 * zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a0703a';
      ctx.beginPath();
      ctx.arc(sx(x), cy, rad * 0.3 * zoom, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }
    if (kind === 'rock') {
      outline();
      ctx.fillStyle = id === 'vulkan' ? '#292524' : id === 'gletscher' ? '#93c5fd' : id === 'mond' ? '#94a3b8' : '#6b7280';
      ctx.fill();
      ctx.strokeStyle = id === 'vulkan' ? '#f97316' : '#374151';
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(sx(x - w * 0.12), sy(groundY(t, x) - h * 0.25), w * 0.12 * zoom, h * 0.12 * zoom, -0.4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (kind === 'crate') {
      outline();
      if (id === 'strand') {
        // Sandburg mit Zinnen und Fähnchen
        ctx.fillStyle = '#facc15';
        ctx.fill();
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = lw;
        ctx.stroke();
        const top = sy(groundY(t, x));
        for (const dx of [-w * 0.25, 0, w * 0.25]) ctx.fillRect(sx(x + dx) - 6 * zoom, top - 12 * zoom, 12 * zoom, 12 * zoom);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(sx(x), top - 34 * zoom, 2 * zoom, 22 * zoom);
        ctx.beginPath();
        ctx.moveTo(sx(x) + 2 * zoom, top - 34 * zoom);
        ctx.lineTo(sx(x) + 14 * zoom, top - 29 * zoom);
        ctx.lineTo(sx(x) + 2 * zoom, top - 24 * zoom);
        ctx.fill();
        return;
      }
      ctx.fillStyle = '#b45309';
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(69,26,3,0.7)';
      ctx.lineWidth = Math.max(1, 3 * zoom);
      const top = sy(groundY(t, x));
      const bot = sy(groundY(t, a));
      ctx.beginPath();
      ctx.moveTo(sx(a + 12), top);
      ctx.lineTo(sx(b - 12), bot);
      ctx.moveTo(sx(b - 12), top);
      ctx.lineTo(sx(a + 12), bot);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (kind === 'pad') {
      const gy = sy(groundY(t, x));
      const squash = 1 + Math.sin(now / 180) * 0.06;
      if (id === 'wiese') {
        // Pilz
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(sx(x) - 10 * zoom, gy - 18 * zoom, 20 * zoom, 18 * zoom);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.ellipse(sx(x), gy - 18 * zoom, (w / 2) * zoom, 22 * zoom * squash, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        for (const dx of [-18, 0, 18]) {
          ctx.beginPath();
          ctx.arc(sx(x + dx), gy - (dx ? 26 : 34) * zoom, 4 * zoom, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (id === 'baustelle') {
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = Math.max(1, 4 * zoom);
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) ctx.lineTo(sx(x) + (i % 2 ? 14 : -14) * zoom, gy - i * 3 * zoom * squash);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(sx(a + 4), gy - 28 * zoom * squash, (w - 8) * zoom, 6 * zoom);
      } else {
        const colors: Record<string, string> = { strand: '#f43f5e', bonbon: 'rgba(74,222,128,0.85)', wolken: '#c084fc', gletscher: '#38bdf8', mond: '#a3e635', vulkan: '#f97316' };
        ctx.fillStyle = colors[id] ?? '#f43f5e';
        ctx.beginPath();
        ctx.ellipse(sx(x), gy - 10 * zoom, (w / 2) * zoom, 14 * zoom * squash, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = Math.max(1, 3 * zoom);
        ctx.beginPath();
        ctx.ellipse(sx(x), gy - 14 * zoom, (w / 2.6) * zoom, 5 * zoom, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      return;
    }
    // Schanze
    outline();
    const ya = groundY(t, a);
    const rampColor: Record<string, [string, string]> = {
      wolken: ['#f9a8d4', '#fff'],
      mond: ['#64748b', '#e2e8f0'],
      vulkan: ['#1c1917', '#f97316'],
      gletscher: ['#bfdbfe', '#fff'],
      bonbon: ['#f472b6', '#fde047'],
    };
    const [fill, edge] = rampColor[id] ?? ['#b45309', '#fbbf24'];
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = Math.max(1, 2.5 * zoom);
    for (let xx = a; xx < b; xx += 26) {
      ctx.beginPath();
      ctx.moveTo(sx(xx), sy(ya - 200));
      ctx.lineTo(sx(xx + 12), sy(groundY(t, xx + 12) + 10));
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(2, 5 * zoom);
    ctx.beginPath();
    for (let xx = a; xx <= b - 12; xx += 4) {
      if (xx === a) ctx.moveTo(sx(xx), sy(groundY(t, xx)));
      else ctx.lineTo(sx(xx), sy(groundY(t, xx)));
    }
    ctx.stroke();
  }

  private platform(ctx: CanvasRenderingContext2D, p: Platform, sx: (x: number) => number, sy: (y: number) => number, zoom: number, now: number) {
    const pts = p.pts;
    const a = pts[0]![0];
    const b = pts[pts.length - 1]![0];
    const top = (x: number) => platformTop(p, x)?.h ?? pts[0]![1];
    if (p.kind === 'cloud' || p.kind === 'candy') {
      const color = p.kind === 'candy' ? '#fbcfe8' : '#ffffff';
      const shade = p.kind === 'candy' ? '#f9a8d4' : '#e0e7ff';
      const bob = Math.sin(now / 700 + a) * 2;
      for (const [c, off, rr] of [
        [shade, 10, 26],
        [color, 0, 24],
      ] as const) {
        ctx.fillStyle = c;
        ctx.beginPath();
        for (let x = a; x <= b; x += 22) {
          const y = top(x) - 14 + off + bob;
          ctx.moveTo(sx(x) + rr * zoom, sy(y));
          ctx.arc(sx(x), sy(y), (rr + ((x * 13) % 7)) * zoom, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      return;
    }
    if (p.kind === 'girder') {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = Math.max(1, 2.5 * zoom);
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i]!;
        const [bx, by] = pts[i + 1]!;
        ctx.beginPath();
        ctx.moveTo(sx(ax), sy(ay));
        ctx.lineTo(sx(bx), sy(by));
        ctx.lineTo(sx(bx), sy(by - 26));
        ctx.lineTo(sx(ax), sy(ay - 26));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Fachwerk
        ctx.beginPath();
        for (let x = ax; x < bx; x += 26) {
          const y1 = ay + ((by - ay) * (x - ax)) / Math.max(1, bx - ax);
          ctx.moveTo(sx(x), sy(y1));
          ctx.lineTo(sx(x + 13), sy(y1 - 26));
          ctx.lineTo(sx(x + 26), sy(y1));
        }
        ctx.stroke();
      }
      return;
    }
    // Schollen, Bimsstein, Asteroiden: Brocken
    const fills: Record<string, [string, string]> = { floe: ['#e0f2fe', '#7dd3fc'], pumice: ['#57534e', '#f97316'], asteroid: ['#64748b', '#334155'] };
    const [fill, edge] = fills[p.kind] ?? ['#9ca3af', '#4b5563'];
    const bob = p.kind === 'floe' ? Math.sin(now / 600 + a) * 2 : p.kind === 'asteroid' ? Math.sin(now / 900 + a) * 3 : 0;
    const depth = p.kind === 'floe' ? 20 : 40;
    ctx.beginPath();
    ctx.moveTo(sx(a), sy(top(a) + bob));
    ctx.lineTo(sx(b), sy(top(b) + bob));
    ctx.lineTo(sx(b - 12), sy(top(b) - depth + bob));
    ctx.quadraticCurveTo(sx((a + b) / 2), sy(top((a + b) / 2) - depth * 1.6 + bob), sx(a + 12), sy(top(a) - depth + bob));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(1, 3 * zoom);
    ctx.stroke();
    if (p.kind === 'floe') {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(1, 4 * zoom);
      ctx.beginPath();
      ctx.moveTo(sx(a), sy(top(a) + bob));
      ctx.lineTo(sx(b), sy(top(b) + bob));
      ctx.stroke();
    }
  }

  private geyser(ctx: CanvasRenderingContext2D, x: number, w: number, active: boolean, warn: boolean, sx: (x: number) => number, sy: (y: number) => number, zoom: number, now: number) {
    const gy = groundY(this.terrain, x);
    const lava = this.world.id === 'vulkan';
    // Schlot
    ctx.fillStyle = lava ? '#1c1917' : '#475569';
    ctx.beginPath();
    ctx.ellipse(sx(x), sy(gy), (w / 2) * zoom, 12 * zoom, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lava ? '#f97316' : '#7dd3fc';
    ctx.beginPath();
    ctx.ellipse(sx(x), sy(gy + 6), (w / 4) * zoom, 4 * zoom, 0, 0, Math.PI * 2);
    ctx.fill();
    if (warn && !active) {
      for (let i = 0; i < 4; i++) {
        const ph = ((now / 300 + i / 4) % 1);
        ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - ph)})`;
        ctx.beginPath();
        ctx.arc(sx(x + Math.sin(i * 3) * 12), sy(gy + 10 + ph * 50), (5 + ph * 6) * zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (active) {
      const h = 620;
      const g = ctx.createLinearGradient(0, sy(gy), 0, sy(gy + h));
      g.addColorStop(0, lava ? 'rgba(254,240,138,0.95)' : 'rgba(224,242,254,0.95)');
      g.addColorStop(0.6, lava ? 'rgba(249,115,22,0.7)' : 'rgba(125,211,252,0.6)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      const wob = Math.sin(now / 60) * 6;
      ctx.beginPath();
      ctx.moveTo(sx(x - w / 3), sy(gy));
      ctx.quadraticCurveTo(sx(x - w / 2 + wob), sy(gy + h / 2), sx(x - w * 0.8), sy(gy + h));
      ctx.lineTo(sx(x + w * 0.8), sy(gy + h));
      ctx.quadraticCurveTo(sx(x + w / 2 - wob), sy(gy + h / 2), sx(x + w / 3), sy(gy));
      ctx.fill();
    }
  }

  private wind(ctx: CanvasRenderingContext2D, x1: number, x2: number, str: number, sx: (x: number) => number, sy: (y: number) => number, zoom: number, now: number) {
    const t = this.terrain;
    ctx.strokeStyle = str >= 0 ? 'rgba(255,255,255,0.75)' : 'rgba(30,41,59,0.5)';
    ctx.lineWidth = Math.max(1, 3 * zoom);
    ctx.lineCap = 'round';
    const speed = str * 0.6;
    for (let i = 0; i < 18; i++) {
      const span = x2 - x1;
      const base = ((i * 977) % 1000) / 1000;
      const x = x1 + ((((base * span + now * speed) % span) + span) % span);
      const y = groundY(t, x) + 40 + ((i * 53) % 220);
      ctx.beginPath();
      ctx.moveTo(sx(x), sy(y));
      ctx.lineTo(sx(x - Math.sign(str || 1) * 60 * Math.max(0.3, Math.abs(str))), sy(y));
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    // Windsack am Anfang
    const gx = sx(x1);
    const gy = sy(groundY(t, x1));
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = Math.max(1, 4 * zoom);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx, gy - 110 * zoom);
    ctx.stroke();
    ctx.fillStyle = '#f97316';
    const len = 50 * Math.max(0.2, Math.abs(str)) * zoom * Math.sign(str || 1);
    ctx.beginPath();
    ctx.moveTo(gx, gy - 110 * zoom);
    ctx.lineTo(gx + len, gy - 104 * zoom + Math.sin(now / 120) * 3 * zoom);
    ctx.lineTo(gx, gy - 92 * zoom);
    ctx.fill();
  }

  private podium(ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number, zoom: number) {
    const t = this.terrain;
    const gy = groundY(t, t.podiumX);
    const colors = ['#facc15', '#cbd5e1', '#d97706'];
    PODIUM_STEPS.forEach((s, i) => {
      const x = t.podiumX + s.dx;
      ctx.fillStyle = colors[i]!;
      ctx.fillRect(sx(x - s.w / 2), sy(gy + s.h), s.w * zoom, s.h * zoom);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = Math.max(1, 3 * zoom);
      ctx.strokeRect(sx(x - s.w / 2), sy(gy + s.h), s.w * zoom, s.h * zoom);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.font = `900 ${Math.max(10, 46 * zoom)}px Nunito, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), sx(x), sy(gy + s.h / 2));
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // ------------------------------------------------------------------ Karts

  private drawKart(ctx: CanvasRenderingContext2D, k: RenderKart, p: Pose, x: number, y: number, zoom: number, mag: number, now: number, main: boolean) {
    const s = k.spec;
    const low = Math.min(...s.wheels.map((w) => w.y - w.r));
    // bei kleinem Zoom grösser zeichnen, verankert am tiefsten Punkt
    const z = zoom * mag;
    const c = Math.cos(p.a);
    const sn = Math.sin(p.a);
    // Ankerpunkt (unten) auf dem Bildschirm, dann Schwerpunkt im vergrösserten Massstab davon aus
    const ax = x + -low * sn * zoom;
    const ay = y - low * c * zoom;
    const ox = ax - -low * sn * z;
    const oy = ay + low * c * z;
    const toScreen = (lx: number, ly: number): [number, number] => [ox + (lx * c - ly * sn) * z, oy - (lx * sn + ly * c) * z];

    // Nitro-Flammen
    if (p.flags & KART_FLAG.nitro) {
      const back = Math.min(...s.hull.map((h) => h[0]));
      const [fx, fy] = toScreen(back - 4, 0);
      const len = (60 + Math.random() * 40) * z;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(-p.a);
      const fl = ctx.createLinearGradient(0, 0, -len, 0);
      fl.addColorStop(0, '#fff7ed');
      fl.addColorStop(0.3, '#fb923c');
      fl.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = fl;
      ctx.beginPath();
      ctx.moveTo(0, -14 * z);
      ctx.quadraticCurveTo(-len * 0.6, -20 * z, -len, 0);
      ctx.quadraticCurveTo(-len * 0.6, 20 * z, 0, 14 * z);
      ctx.fill();
      ctx.restore();
    }

    const spikes = s.spikes;
    for (let i = 0; i < s.wheels.length; i++) {
      const w = s.wheels[i]!;
      const [wx, wy] = toScreen(w.x, w.y);
      drawWheel(ctx, wx, wy, w.r * z, -(i === 0 ? p.w0 : p.w1), k.color, w.tire, spikes);
    }
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(-p.a);
    const sc = (z * s.scale) / BODY_SCALE;
    ctx.scale(sc, sc);
    ctx.drawImage(bodyImage(k.drawing), -s.comPx[0] * BODY_SCALE, -s.comPx[1] * BODY_SCALE);
    ctx.restore();
    if (s.rotor) {
      const [rx, ry] = toScreen(s.rotor[0], s.rotor[1] + ROTOR_MAST * s.scale);
      const speed = p.flags & KART_FLAG.rotor ? 40 : p.flags & KART_FLAG.gas ? 14 : 4;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(-p.a);
      drawRotor(ctx, 0, 0, 34 * z, (now / 1000) * speed);
      ctx.restore();
    }

    if (p.flags & KART_FLAG.chute) {
      const top = Math.max(...s.hull.map((h) => h[1]));
      const [cx, cy] = toScreen(0, top + 10);
      drawChute(ctx, cx, cy, 70 * z, Math.sin(now / 400) * 0.12);
    }

    if (!main) return;
    // Staub beim Gasgeben am Boden
    if (p.flags & KART_FLAG.ground && p.flags & (KART_FLAG.gas | KART_FLAG.back) && Math.random() < 0.5) {
      const rear = s.wheels[0]!;
      const wx = p.x + rear.x * c - rear.y * sn;
      const wy = p.y + rear.x * sn + rear.y * c - rear.r;
      const mat = groundMat(this.terrain, wx);
      const col: Partial<Record<Material, string>> = { mud: 'rgba(87,56,28,0.8)', sand: 'rgba(253,224,71,0.7)', snow: 'rgba(255,255,255,0.9)', ice: 'rgba(224,242,254,0.8)', cloud: 'rgba(255,255,255,0.8)', caramel: 'rgba(217,119,6,0.8)' };
      this.particles.push({ x: wx, y: wy, vx: -Math.sign(p.vx || 1) * (60 + Math.random() * 120), vy: 40 + Math.random() * 90, life: 0, max: 0.4 + Math.random() * 0.3, size: 3 + Math.random() * 5, color: col[mat] ?? (this.world.id === 'mond' ? 'rgba(203,213,225,0.6)' : 'rgba(180,140,90,0.6)'), grav: this.world.id === 'mond' ? 80 : 300 });
    }

    // Name über dem Kart
    const top = Math.max(...s.hull.map((h) => h[1]), ...s.wheels.map((w) => w.y + w.r));
    const ny = oy - (top + 30) * z - 10;
    const fs = Math.max(13, Math.round(22 * Math.max(zoom, 0.55 * mag * zoom)));
    ctx.font = `900 ${fs}px Nunito, sans-serif`;
    const tw = ctx.measureText(k.name).width + 18;
    ctx.fillStyle = k.color;
    this.pill(ctx, ox - tw / 2, ny - fs * 0.7, tw, fs * 1.4);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(k.name, ox, ny);
    ctx.textAlign = 'left';
    if (p.flags & KART_FLAG.crashed) {
      for (let i = 0; i < 3; i++) {
        const a = now / 300 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = '#fde047';
        ctx.font = `${fs}px sans-serif`;
        ctx.fillText('★', ox + Math.cos(a) * fs * 1.4 - fs * 0.35, ny - fs * 1.3 + Math.sin(a) * fs * 0.4);
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  private offscreenMarkers(ctx: CanvasRenderingContext2D, W: number, H: number) {
    const { x: cx, y: cy, zoom } = this.cam;
    for (const k of this.karts) {
      const p = this.poses.get(k.slot);
      if (!p || p.flags & KART_FLAG.finished) continue;
      const px = (p.x - cx) * zoom + W / 2;
      const py = H / 2 - (p.y - cy) * zoom;
      if (px >= -20 && px <= W + 20 && py >= -20 && py <= H + 20) continue;
      const left = px < 0;
      const y = Math.min(H - 60, Math.max(120, py));
      const label = `${left ? '◀ ' : py < 0 ? '▲ ' : ''}${k.name}${left ? '' : px > W ? ' ▶' : ''}`;
      ctx.font = `800 ${Math.round(H * 0.022)}px Nunito, sans-serif`;
      const w = ctx.measureText(label).width + 24;
      const bx = left ? 12 : px > W ? W - w - 12 : Math.min(W - w - 12, Math.max(12, px - w / 2));
      ctx.fillStyle = k.color;
      this.pill(ctx, bx, (py < 0 ? 90 : y) - H * 0.02, w, H * 0.04);
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 12, py < 0 ? 90 : y);
      ctx.textBaseline = 'alphabetic';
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
    for (let j = 0; j < 6; j++) {
      ctx.fillStyle = j % 2 ? '#111827' : '#ffffff';
      ctx.fillRect(x - 6 * zoom, y - j * 8 * zoom, 12 * zoom, 8 * zoom);
    }
  }

  private hills(ctx: CanvasRenderingContext2D, ox: number, oy: number, W: number, H: number, cx: number, par: number, base: number, amp: number, color: string, seed: number) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ox, oy + H);
    for (let x = 0; x <= W; x += 8) {
      const wx = x + cx * par;
      const y = base - amp * (Math.sin(wx / (260 + seed * 70)) * 0.6 + Math.sin(wx / (97 + seed * 31) + seed) * 0.25 + Math.sin(wx / 610) * 0.5);
      ctx.lineTo(ox + x, oy + y);
    }
    ctx.lineTo(ox + W, oy + H);
    ctx.closePath();
    ctx.fill();
  }

  private cloudPuff(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, alpha: number) {
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.arc(x + s * 1.1, y - s * 0.4, s * 1.2, 0, Math.PI * 2);
    ctx.arc(x + s * 2.3, y, s * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  private palm(ctx: CanvasRenderingContext2D, x: number, base: number, h: number) {
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = h * 0.06;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + h * 0.15, base - h * 0.5, x + h * 0.05, base - h);
    ctx.stroke();
    ctx.fillStyle = '#15803d';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.6;
      ctx.beginPath();
      ctx.ellipse(x + h * 0.05 + Math.cos(a) * h * 0.18, base - h + Math.sin(a) * h * 0.1 + h * 0.06, h * 0.2, h * 0.05, a, 0, Math.PI * 2);
      ctx.fill();
    }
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
    const px = (x: number) => mx + (Math.min(x, t.finishX) / t.finishX) * mw;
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
    ctx.fillStyle = this.world.colors.top === '#ffffff' ? 'rgba(196,181,253,0.9)' : this.world.colors.top;
    ctx.fill(this.profile);
    // Becken und Plattformen andeuten
    for (const p of t.pools) {
      ctx.fillStyle = p.kind === 'lava' ? '#f97316' : p.kind === 'choc' ? '#78350f' : p.kind === 'pit' ? '#1f2937' : '#38bdf8';
      ctx.fillRect(px(p.x1), py(p.level) - 2, Math.max(2, px(p.x2) - px(p.x1)), 4);
    }
    ctx.fillStyle = '#fff';
    ctx.fillRect(px(t.finishX) - 2, my - 4, 4, mh + 8);
    for (const k of this.karts) {
      const p = this.poses.get(k.slot);
      if (!p) continue;
      const x = px(p.flags & KART_FLAG.finished ? t.finishX : p.x);
      const y = py(groundY(t, Math.min(p.x, t.finishX))) - 6;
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
