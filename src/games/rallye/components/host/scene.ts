/**
 * Mini-Rallye – Fernseher-Szene: statische Karte (zwischengespeichert), Bremsspuren, Partikel,
 * interpolierte Autos und alle Effekte. Reines Canvas 2D, Einheiten = Rasterfelder.
 */
import { playSfx } from '../../../../app/audio/sfx';
import { CAR_COLORS } from '../../game-config';
import { getTheme, type RallyeMap } from '../../map';
import { drawAnimated, drawCar, drawMap, drawOil, drawRocket } from '../../render';
import { FLAG, type CarFrame, type RallyeFrame, type RallyeFx, type RallyeWorld } from '../../types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'dust' | 'spark' | 'drop' | 'smoke' | 'flame' | 'ring' | 'star';
}

export interface CarState {
  slot: number;
  x: number;
  y: number;
  a: number;
  speed: number;
  flags: number;
  z: number;
}

const DELAY = 90;

export class RallyeScene {
  private ctx: CanvasRenderingContext2D;
  private map: RallyeMap | null = null;
  private staticLayer: HTMLCanvasElement | null = null;
  private skid: HTMLCanvasElement | null = null;
  private skidCtx: CanvasRenderingContext2D | null = null;
  private frames: RallyeFrame[] = [];
  private parts: Particle[] = [];
  private raf = 0;
  private cell = 32;
  private ox = 0;
  private oy = 0;
  private lastT = performance.now();
  private prevCars = new Map<number, CarState>();
  private sinkStart = new Map<number, number>();
  private cheer = 0;
  private shakeT = 0;
  private shakeP = 0;
  private world: RallyeWorld | null = null;
  private emptyBoxes = new Set<number>();
  /** Serverzeit-Versatz (Serverzeit = Date.now() + offset) */
  offset = 0;
  /** Namen je Startplatz */
  names = new Map<number, string>();
  showNames = true;
  latest = new Map<number, CarState>();
  onFx: ((fx: RallyeFx) => void) | null = null;
  /** Bildschirmposition (0..1) eines Feldpunkts – für Effekte im React-Overlay */
  toScreen = (x: number, y: number) => ({ x: (this.ox + x * this.cell) / this.canvas.width, y: (this.oy + y * this.cell) / this.canvas.height });

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    const loop = () => {
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }

  setMap(m: RallyeMap) {
    if (this.map && JSON.stringify(this.map) === JSON.stringify(m)) return;
    this.map = m;
    this.frames = [];
    this.parts = [];
    this.prevCars.clear();
    this.world = null;
    this.night = null;
    this.emptyBoxes.clear();
    this.staticLayer = null;
    this.skid = null;
  }

  private layout() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(this.canvas.clientWidth * dpr);
    const H = Math.round(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
      this.staticLayer = null;
      this.skid = null;
    }
    const m = this.map!;
    // oben Platz für die Kopfzeile lassen
    const top = H * 0.085;
    const pad = H * 0.02;
    const cell = Math.max(4, Math.min((W - pad * 2) / m.w, (H - top - pad) / m.h));
    if (Math.abs(cell - this.cell) > 0.01) {
      this.cell = cell;
      this.staticLayer = null;
      this.skid = null;
    }
    this.ox = (W - m.w * cell) / 2;
    this.oy = top + (H - top - pad - m.h * cell) / 2;
  }

  private buildLayers() {
    const m = this.map!;
    const c = document.createElement('canvas');
    c.width = Math.ceil(m.w * this.cell);
    c.height = Math.ceil(m.h * this.cell);
    const g = c.getContext('2d')!;
    g.scale(this.cell, this.cell);
    drawMap(g, m);
    this.staticLayer = c;
    const s = document.createElement('canvas');
    s.width = c.width;
    s.height = c.height;
    this.skid = s;
    this.skidCtx = s.getContext('2d')!;
    this.skidCtx.scale(this.cell, this.cell);
  }

  pushFrame(f: RallyeFrame) {
    this.frames.push(f);
    if (this.frames.length > 12) this.frames.shift();
    for (const fx of f.fx) this.handleFx(fx);
  }

  shake(p: number) {
    this.shakeP = Math.max(this.shakeP, p);
    this.shakeT = 0.35;
  }

  burst(x: number, y: number, kind: Particle['kind'], n: number, colors: string[], speed = 2, size = 0.08, life = 0.7) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.4), max: life, size: size * (0.6 + Math.random() * 0.8), color: colors[i % colors.length]!, kind });
    }
  }

  private carAt(slot: number) {
    return this.latest.get(slot);
  }

  private handleFx(fx: RallyeFx) {
    const color = (s: number) => CAR_COLORS[s % CAR_COLORS.length]!;
    switch (fx.t) {
      case 'wall':
        this.burst(fx.x, fx.y, 'spark', 10, ['#fff3b0', '#ffd166', '#ffffff'], 3.5, 0.05, 0.4);
        this.shake(Math.min(10, fx.f * 2));
        playSfx(fx.f > 3 ? 'crash' : 'bonk', { vol: Math.min(0.7, 0.2 + fx.f * 0.08), vary: 0.15 });
        break;
      case 'car':
        this.burst(fx.x, fx.y, 'star', 8, ['#ffffff', '#ffd166'], 2.6, 0.07, 0.45);
        playSfx('bonk', { vol: Math.min(0.6, 0.2 + fx.f * 0.1), rate: 1.3, vary: 0.2 });
        break;
      case 'sink': {
        const k = fx.k;
        if (k === 'water') {
          this.burst(fx.x, fx.y, 'drop', 22, ['#bde0fe', '#ffffff', '#90e0ef'], 2.4, 0.08, 0.8);
          this.parts.push({ x: fx.x, y: fx.y, vx: 0, vy: 0, life: 0.9, max: 0.9, size: 0.9, color: '#ffffff', kind: 'ring' });
          playSfx('splash', { vol: 0.6, vary: 0.1 });
        } else if (k === 'lava') {
          this.burst(fx.x, fx.y, 'flame', 24, ['#ffd166', '#ff7b00', '#ff2e00'], 2, 0.12, 0.9);
          this.burst(fx.x, fx.y, 'smoke', 8, ['#3d3d3d'], 0.8, 0.25, 1.3);
          playSfx('explosion-small', { vol: 0.5 });
        } else {
          this.burst(fx.x, fx.y, 'star', 14, ['#c77dff', '#ffffff', '#4cc9f0'], 1.4, 0.07, 1);
          playSfx('slide-down', { vol: 0.5 });
        }
        this.sinkStart.set(fx.s, performance.now());
        break;
      }
      case 'boost': {
        const c = this.carAt(fx.s);
        if (c) this.burst(c.x, c.y, 'flame', 10, ['#ffd166', '#ff9f1c'], 1.6, 0.1, 0.4);
        playSfx('powerup', { vol: 0.35, rate: 1.3, vary: 0.1 });
        break;
      }
      case 'respawn': {
        const c = this.carAt(fx.s);
        this.sinkStart.delete(fx.s);
        if (c) this.parts.push({ x: c.x, y: c.y, vx: 0, vy: 0, life: 0.6, max: 0.6, size: 0.7, color: color(fx.s), kind: 'ring' });
        playSfx('pop', { vol: 0.35, rate: 1.2 });
        break;
      }
      case 'lap': {
        const c = this.carAt(fx.s);
        if (c) this.burst(c.x, c.y, 'star', 14, [color(fx.s), '#ffffff', '#ffd166'], 2.2, 0.08, 0.8);
        playSfx('lap', { vol: 0.5 });
        this.cheer = Math.max(this.cheer, 0.6);
        break;
      }
      case 'jump':
        playSfx('whoosh', { vol: 0.45, rate: 1.1, vary: 0.15 });
        break;
      case 'land':
        this.burst(fx.x, fx.y, 'dust', 10, ['rgba(255,255,255,0.7)', 'rgba(120,100,80,0.5)'], 1.8, 0.12, 0.6);
        this.shake(3);
        playSfx('bonk', { vol: 0.35, rate: 0.8, vary: 0.1 });
        break;
      case 'pickup':
        this.burst(fx.x, fx.y, 'star', 12, ['#c77dff', '#ffd166', '#4cc9f0', '#ff70a6', '#ffffff'], 2.6, 0.08, 0.6);
        this.parts.push({ x: fx.x, y: fx.y, vx: 0, vy: 0, life: 0.4, max: 0.4, size: 0.7, color: '#ffffff', kind: 'ring' });
        playSfx('bubble-2', { vol: 0.5, vary: 0.2 });
        break;
      case 'use': {
        const c = this.carAt(fx.s);
        if (fx.it === 'nitro') {
          if (c) this.burst(c.x, c.y, 'flame', 22, ['#ffd166', '#ff7b00', '#ff2e00'], 2.4, 0.12, 0.5);
          playSfx('powerup', { vol: 0.5 });
        } else if (fx.it === 'oil') playSfx('slide-down', { vol: 0.4, rate: 0.7 });
        else if (fx.it === 'rocket') playSfx('whoosh-big', { vol: 0.55, rate: 1.2 });
        else if (fx.it === 'shield') {
          if (c) this.parts.push({ x: c.x, y: c.y, vx: 0, vy: 0, life: 0.5, max: 0.5, size: 0.9, color: '#7ad7ff', kind: 'ring' });
          playSfx('powerup', { vol: 0.45, rate: 0.8 });
        }
        break;
      }
      case 'shock':
        for (let k = 0; k < 3; k++) this.parts.push({ x: fx.x, y: fx.y, vx: 0, vy: 0, life: 0.6 + k * 0.15, max: 0.6 + k * 0.15, size: 3.4, color: k % 2 ? '#ffffff' : '#ffd23f', kind: 'ring' });
        this.burst(fx.x, fx.y, 'spark', 30, ['#ffd23f', '#ffffff', '#fff3b0'], 5, 0.06, 0.5);
        this.shake(14);
        playSfx('explosion-small', { vol: 0.6, rate: 1.3 });
        break;
      case 'boom':
        this.burst(fx.x, fx.y, 'flame', 30, ['#ffd166', '#ff7b00', '#ff2e00', '#ffffff'], 3.4, 0.14, 0.7);
        this.burst(fx.x, fx.y, 'smoke', 10, ['#555', '#777'], 1.2, 0.28, 1.1);
        this.parts.push({ x: fx.x, y: fx.y, vx: 0, vy: 0, life: 0.5, max: 0.5, size: 1.4, color: '#ffd166', kind: 'ring' });
        this.shake(12);
        playSfx('explosion-small', { vol: 0.7 });
        break;
      case 'hit': {
        const c = this.carAt(fx.s);
        if (c) this.burst(c.x, c.y, 'star', 14, ['#ffffff', '#ffd166', color(fx.s)], 2.8, 0.09, 0.7);
        playSfx('crash', { vol: 0.5, rate: 1.2, vary: 0.15 });
        break;
      }
      case 'block': {
        const c = this.carAt(fx.s);
        if (c) {
          this.parts.push({ x: c.x, y: c.y, vx: 0, vy: 0, life: 0.6, max: 0.6, size: 1.2, color: '#7ad7ff', kind: 'ring' });
          this.burst(c.x, c.y, 'spark', 16, ['#7ad7ff', '#ffffff'], 3, 0.06, 0.5);
        }
        playSfx('success', { vol: 0.5, rate: 1.5 });
        break;
      }
      case 'record': {
        const c = this.carAt(fx.s);
        if (c) this.burst(c.x, c.y, 'star', 30, ['#ffd166', '#ffffff', '#06d6a0'], 3.2, 0.1, 1.1);
        playSfx('fanfare', { vol: 0.5, rate: 1.15 });
        this.cheer = Math.max(this.cheer, 1);
        break;
      }
      case 'ko':
        this.burst(fx.x, fx.y, 'flame', 50, ['#ffd166', '#ff7b00', '#ff2e00', '#ffffff'], 4.5, 0.16, 0.9);
        this.burst(fx.x, fx.y, 'smoke', 16, ['#444', '#666', '#222'], 1.6, 0.32, 1.6);
        this.burst(fx.x, fx.y, 'spark', 24, [color(fx.s), '#ffffff'], 6, 0.07, 0.7);
        for (let k = 0; k < 2; k++) this.parts.push({ x: fx.x, y: fx.y, vx: 0, vy: 0, life: 0.7 + k * 0.2, max: 0.7 + k * 0.2, size: 2.2 + k, color: k ? color(fx.s) : '#ffd166', kind: 'ring' });
        this.shake(22);
        playSfx('explosion-small', { vol: 0.8, rate: 0.75 });
        playSfx('crash', { vol: 0.5 });
        break;
      case 'finish': {
        const c = this.carAt(fx.s);
        if (c) {
          this.burst(c.x, c.y, 'star', 40, ['#ffd166', '#ffffff', color(fx.s), '#06d6a0', '#ff4d6d'], 3.5, 0.1, 1.4);
          this.parts.push({ x: c.x, y: c.y, vx: 0, vy: 0, life: 1, max: 1, size: 1.6, color: '#ffd166', kind: 'ring' });
        }
        playSfx(fx.place === 1 ? 'fanfare' : 'success', { vol: 0.6 });
        if (fx.place === 1) playSfx('cheer', { vol: 0.5 });
        this.cheer = 1.5;
        break;
      }
    }
    this.onFx?.(fx);
  }

  /** zwischen zwei Frames interpolierte Autos */
  private sample(): CarState[] {
    const fr = this.frames;
    if (!fr.length) return [];
    const t = Date.now() + this.offset - DELAY;
    let a = fr[0]!;
    let b = fr[fr.length - 1]!;
    for (let i = 0; i < fr.length - 1; i++)
      if (fr[i]!.t <= t && fr[i + 1]!.t >= t) {
        a = fr[i]!;
        b = fr[i + 1]!;
        break;
      }
    const k = b.t === a.t ? 1 : Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t)));
    if (b.w !== this.world) {
      this.world = b.w ?? null;
      this.emptyBoxes = new Set(b.w?.b ?? []);
    }
    const prev = new Map<number, CarFrame>(a.c.map((c) => [c[0], c]));
    return b.c.map((c) => {
      const p = prev.get(c[0]) ?? c;
      // grosse Sprünge (Rückstellung) nicht interpolieren
      const jump = Math.hypot(c[1] - p[1], c[2] - p[2]) > 150;
      const kk = jump ? 1 : k;
      let da = c[3] - p[3];
      while (da > 3142) da -= 6283;
      while (da < -3142) da += 6283;
      return {
        slot: c[0],
        x: (p[1] + (c[1] - p[1]) * kk) / 100,
        y: (p[2] + (c[2] - p[2]) * kk) / 100,
        a: (p[3] + da * kk) / 1000,
        speed: c[4] / 10,
        flags: c[5],
        z: ((p[6] ?? 0) + ((c[6] ?? 0) - (p[6] ?? 0)) * kk) / 100,
      };
    });
  }

  private draw() {
    const ctx = this.ctx;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastT) / 1000);
    this.lastT = now;
    const t = now / 1000;
    const m = this.map;
    const W = this.canvas.width;
    const H = this.canvas.height;
    if (!m) {
      ctx.clearRect(0, 0, W, H);
      return;
    }
    this.layout();
    if (!W || !H || this.canvas.width === 0) return;
    if (!this.staticLayer) this.buildLayers();
    const th = getTheme(m.theme);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = th.outside;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.shakeT = Math.max(0, this.shakeT - dt);
    const sh = this.shakeT > 0 ? this.shakeP * (this.shakeT / 0.35) : 0;
    if (!this.shakeT) this.shakeP = 0;
    const sx = (Math.random() - 0.5) * sh;
    const sy = (Math.random() - 0.5) * sh;
    ctx.save();
    ctx.translate(this.ox + sx, this.oy + sy);
    ctx.drawImage(this.staticLayer!, 0, 0);
    ctx.drawImage(this.skid!, 0, 0);
    ctx.scale(this.cell, this.cell);
    this.cheer = Math.max(0, this.cheer - dt * 0.6);
    const cars = this.sample();
    drawAnimated(ctx, m, t, Math.min(1, this.cheer), this.emptyBoxes);
    // Ölflecken
    const w = this.world;
    if (w) for (let i = 0; i < w.o.length; i += 2) drawOil(ctx, w.o[i]! / 100, w.o[i + 1]! / 100, t, i);
    this.latest = new Map(cars.map((c) => [c.slot, c]));
    // Bremsspuren & Staub
    const sk = this.skidCtx!;
    for (const c of cars) {
      const p = this.prevCars.get(c.slot);
      if (p && !(c.flags & (FLAG.sink | FLAG.air)) && Math.hypot(c.x - p.x, c.y - p.y) < 0.6) {
        if (c.flags & FLAG.skid || (c.flags & FLAG.offroad && c.speed > 1.5)) {
          sk.strokeStyle = c.flags & FLAG.offroad ? 'rgba(60,40,20,0.10)' : 'rgba(20,20,20,0.22)';
          sk.lineWidth = 0.06;
          sk.lineCap = 'round';
          for (const side of [-0.1, 0.1]) {
            const nx = -Math.sin(c.a) * side;
            const ny = Math.cos(c.a) * side;
            sk.beginPath();
            sk.moveTo(p.x + nx - Math.cos(p.a) * 0.15, p.y + ny - Math.sin(p.a) * 0.15);
            sk.lineTo(c.x + nx - Math.cos(c.a) * 0.15, c.y + ny - Math.sin(c.a) * 0.15);
            sk.stroke();
          }
        }
        if (c.flags & (FLAG.offroad | FLAG.sand) && c.speed > 1 && Math.random() < 0.5) {
          const col = c.flags & FLAG.sand ? '#e9c46a' : th.ground === 'ice' ? '#ffffff' : 'rgba(110,85,55,0.6)';
          this.parts.push({ x: c.x - Math.cos(c.a) * 0.25, y: c.y - Math.sin(c.a) * 0.25, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6, life: 0.6, max: 0.6, size: 0.12 + Math.random() * 0.1, color: col, kind: 'dust' });
        }
        if (c.flags & FLAG.boost && Math.random() < 0.8) {
          this.parts.push({ x: c.x - Math.cos(c.a) * 0.28, y: c.y - Math.sin(c.a) * 0.28, vx: -Math.cos(c.a) * 1.5 + (Math.random() - 0.5), vy: -Math.sin(c.a) * 1.5 + (Math.random() - 0.5), life: 0.35, max: 0.35, size: 0.09, color: Math.random() < 0.5 ? '#ffd166' : '#ff7b00', kind: 'flame' });
        }
      }
    }
    this.prevCars = new Map(cars.map((c) => [c.slot, c]));

    // Partikel (unter den Autos: Staub, Ringe)
    this.stepParticles(dt, false);
    // Nacht: Dunkelheit mit Scheinwerfern und Laternen
    if (th.id === 'nacht') this.drawNight(cars, t);
    // Autos (springende obenauf)
    cars.sort((p, q) => p.z - q.z);
    for (const c of cars) {
      const color = CAR_COLORS[c.slot % CAR_COLORS.length]!;
      let scale = 1;
      let alpha = 1;
      if (c.flags & FLAG.sink) {
        const st = this.sinkStart.get(c.slot) ?? now;
        const k = Math.min(1, (now - st) / 1000);
        if (c.flags & FLAG.void) {
          scale = 1 - k * 0.85;
          alpha = 1 - k * 0.7;
        } else {
          scale = 1 - k * 0.35;
          alpha = 1 - k;
        }
      }
      if (c.flags & FLAG.ghost) alpha *= 0.45 + 0.35 * Math.sin(t * 25);
      drawCar(ctx, c.x, c.y, c.a + (c.flags & FLAG.sink && c.flags & FLAG.void ? (now % 2000) / 120 : 0), color, { boost: !!(c.flags & FLAG.boost), scale: scale * 1.25, alpha, t, z: c.z, shield: !!(c.flags & FLAG.shield) });
      // Sterne über dem Kopf nach einem Treffer
      if (c.flags & FLAG.spin) {
        for (let k = 0; k < 3; k++) {
          const a = t * 7 + (k / 3) * Math.PI * 2;
          this.star(c.x + Math.cos(a) * 0.32, c.y - 0.12 + Math.sin(a) * 0.14, 0.09, k % 2 ? '#ffd166' : '#ffffff');
        }
      }
    }
    // Raketen
    if (w)
      for (let i = 0; i < w.k.length; i += 3) {
        const x = w.k[i]! / 100;
        const y = w.k[i + 1]! / 100;
        const a = w.k[i + 2]! / 1000;
        drawRocket(ctx, x, y, a, t);
        if (Math.random() < 0.9) this.parts.push({ x: x - Math.cos(a) * 0.25, y: y - Math.sin(a) * 0.25, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, life: 0.5, max: 0.5, size: 0.08, color: 'rgba(230,230,230,0.7)', kind: 'smoke' });
      }
    this.stepParticles(dt, true);

    // Namensschilder & „falsche Richtung“
    if (this.showNames) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (const c of cars) {
        if (c.flags & FLAG.sink) continue;
        const name = this.names.get(c.slot);
        if (!name) continue;
        const color = CAR_COLORS[c.slot % CAR_COLORS.length]!;
        ctx.font = `900 ${0.34}px Nunito, system-ui, sans-serif`;
        const w = Math.min(3, ctx.measureText(name).width + 0.24);
        const y = c.y - 0.42 - c.z * 0.45;
        ctx.globalAlpha = c.flags & FLAG.finished ? 0.6 : 0.92;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.beginPath();
        ctx.roundRect(c.x - w / 2, y - 0.4, w, 0.42, 0.14);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.fillRect(c.x - w / 2 + 0.08, y - 0.08, w - 0.16, 0.04);
        ctx.fillStyle = '#fff';
        ctx.fillText(c.flags & FLAG.finished ? `🏁 ${name}` : name, c.x, y - 0.06, 2.8);
        if (c.flags & FLAG.wrongWay && Math.floor(t * 4) % 2) {
          ctx.fillStyle = '#ff4d4d';
          ctx.font = `900 0.36px Nunito, system-ui, sans-serif`;
          ctx.fillText('⟲ falsch!', c.x, y - 0.46);
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private night: HTMLCanvasElement | null = null;
  private lamps: [number, number][] = [];

  private drawNight(cars: CarState[], t: number) {
    const m = this.map!;
    const base = this.staticLayer!;
    if (!this.night || this.night.width !== base.width || this.night.height !== base.height) {
      this.night = document.createElement('canvas');
      this.night.width = base.width;
      this.night.height = base.height;
      this.lamps = [];
      for (let i = 0; i < m.objs.length; i++) if (m.objs[i] === 'Q') this.lamps.push([(i % m.w) + 0.5, Math.floor(i / m.w) + 0.5]);
    }
    const g = this.night.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, this.night.width, this.night.height);
    g.fillStyle = 'rgba(3,5,20,0.66)';
    g.fillRect(0, 0, this.night.width, this.night.height);
    g.scale(this.cell, this.cell);
    g.globalCompositeOperation = 'destination-out';
    const hole = (x: number, y: number, r: number, a = 1) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(0,0,0,${a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    };
    for (const [x, y] of this.lamps) hole(x, y, 1.7 + Math.sin(t * 3 + x) * 0.05, 0.95);
    for (const c of cars) {
      if (c.flags & FLAG.sink) continue;
      hole(c.x, c.y, 0.7, 0.8);
      // Scheinwerfer-Kegel
      const fx = Math.cos(c.a);
      const fy = Math.sin(c.a);
      const L = 3.2;
      const gr = g.createRadialGradient(c.x + fx * 0.2, c.y + fy * 0.2, 0.1, c.x + fx * 0.2, c.y + fy * 0.2, L);
      gr.addColorStop(0, 'rgba(0,0,0,0.95)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(c.x + fx * 0.2, c.y + fy * 0.2);
      g.arc(c.x + fx * 0.2, c.y + fy * 0.2, L, c.a - 0.45, c.a + 0.45);
      g.closePath();
      g.fill();
      if (c.flags & FLAG.boost) hole(c.x - fx * 0.4, c.y - fy * 0.4, 0.9, 0.7);
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(1 / this.cell, 1 / this.cell);
    ctx.drawImage(this.night, 0, 0);
    ctx.restore();
    // warmes Licht obendrauf
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const c of cars) {
      if (c.flags & FLAG.sink) continue;
      const fx = Math.cos(c.a);
      const fy = Math.sin(c.a);
      const gr = ctx.createRadialGradient(c.x, c.y, 0.1, c.x, c.y, 2.6);
      gr.addColorStop(0, 'rgba(255,230,160,0.22)');
      gr.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(c.x + fx * 0.2, c.y + fy * 0.2);
      ctx.arc(c.x + fx * 0.2, c.y + fy * 0.2, 2.6, c.a - 0.4, c.a + 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private star(x: number, y: number, s: number, color: string) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? s * 0.45 : s;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.fill();
  }

  private stepParticles(dt: number, top: boolean) {
    const ctx = this.ctx;
    const keep: Particle[] = [];
    for (const p of this.parts) {
      const isTop = p.kind === 'spark' || p.kind === 'star' || p.kind === 'flame' || p.kind === 'drop';
      if (isTop !== top) {
        keep.push(p);
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) continue;
      keep.push(p);
      const drag = p.kind === 'dust' || p.kind === 'smoke' ? 2.5 : 1.4;
      p.vx *= Math.exp(-drag * dt);
      p.vy *= Math.exp(-drag * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 1.4);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 0.06 * k;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - k) + 0.1, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'star') {
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.life * 8);
        const s = p.size;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? s * 0.45 : s;
          const a = (i / 10) * Math.PI * 2;
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        const s = p.kind === 'dust' || p.kind === 'smoke' ? p.size * (1.6 - k * 0.6) : p.size * (0.4 + k * 0.6);
        ctx.beginPath();
        ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    this.parts = keep.length > 900 ? keep.slice(-900) : keep;
  }
}
