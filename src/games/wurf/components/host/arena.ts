/**
 * Arena-Zeichner für den Fernseher: Himmel, Hintergrund, zerstörbares Gelände, Wasser/Lava,
 * Charaktere, Geschosse, Partikel, Zielpunkte und eine Kamera, die beim Wurf mitgeht.
 */
import type { PlayerId } from '../../../../shared/types/room';
import { getCharacter } from '../../characters';
import { AIM_PREVIEW, GRID, KILLCAM, killMoments, PHYS, replayClock, WORLD } from '../../game-config';
import { handPos, moveGuide, throwGuide, type MoveGuide, type ThrowGuide } from '../../logic/preview';
import { generateTerrain, rng, type MapTheme, Terrain } from '../../logic/terrain';
import type { AimEvent, Fighter, ReplayEvent, ShotReplay, WurfPublicState } from '../../types';
import { drawFighter, drawProjectile } from '../fighter-render';
import { drawBats, drawBoomBoard, drawCannon, drawFlame, drawGhost, drawHook, drawMoveGuide, drawParachute, drawPlane, drawThrowGuide, drawTumbleweed, drawUmbrella } from './move-fx';

const KO_LINES = ['schickt {v} in den Ruhestand', 'macht {v} platt', 'erledigt {v} mit Stil', 'schreibt {v} ab', 'verabschiedet {v}', 'gibt {v} den Rest'];

export interface Theme {
  sky: [string, string];
  top: string;
  top2: string;
  dirt: string;
  dirt2: string;
  rock: string;
  water: string;
  water2: string;
  far: [string, string];
  lava?: boolean;
  night?: boolean;
}

export const THEMES: Record<MapTheme, Theme> = {
  wiese: { sky: ['#6ec6f0', '#e8f8ff'], top: '#6ab04c', top2: '#3e8e41', dirt: '#9c6644', dirt2: '#8a5a3b', rock: '#6b705c', water: '#1e88c8', water2: '#62c3f0', far: ['#a7d7a1', '#7fbf7a'] },
  wueste: { sky: ['#ffb347', '#ffe8b0'], top: '#f2d16b', top2: '#dcae52', dirt: '#e0a05a', dirt2: '#cf8c48', rock: '#a26a3c', water: '#1fa59a', water2: '#6ad3c4', far: ['#f4b974', '#e8955a'] },
  schnee: { sky: ['#8ab8f0', '#f0f7ff'], top: '#ffffff', top2: '#cfe8f6', dirt: '#8d99ae', dirt2: '#7a869b', rock: '#5c677d', water: '#2f8fc9', water2: '#8fd3f5', far: ['#dbe4ee', '#b9c6d6'] },
  vulkan: { sky: ['#1d1a2f', '#6e2328'], top: '#5a5560', top2: '#3e3a44', dirt: '#3d2c2e', dirt2: '#33252a', rock: '#7a1f1f', water: '#ff6a00', water2: '#ffd166', far: ['#3a2430', '#2a1a24'], lava: true, night: true },
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  kind: 'debris' | 'smoke' | 'spark' | 'drop' | 'text' | 'ring' | 'flash' | 'ghost' | 'confetti' | 'ice';
  /** läuft in Echtzeit weiter (auch während der Killcam) */
  real?: boolean;
  text?: string;
  g?: number;
}

export interface ArenaInput {
  pub: WurfPublicState;
  aim: AimEvent | null;
  /** Server-Zeit in ms */
  serverNow: number;
  names: Record<PlayerId, { name: string; color: string }>;
}

export class ArenaRenderer {
  private terrain: Terrain | null = null;
  private mapKey = '';
  private applied = 0;
  private mask: HTMLCanvasElement;
  private ground: HTMLCanvasElement;
  private bg: HTMLCanvasElement;
  private theme: Theme = THEMES.wiese;
  private particles: Particle[] = [];
  private shake = 0;
  private replayId = -1;
  private eventIdx = 0;
  private hurt: Record<string, number> = {};
  private cam = { x: WORLD.w / 2, y: WORLD.h / 2, z: 1 };
  private lastFrame = performance.now();
  private waterShown: number = PHYS.water;
  private clouds: { x: number; y: number; s: number; v: number }[] = [];

  private moments: number[] = [];
  private cueKill = -1;
  private koSeen = new Set<string>();
  private guideKey = '';
  private guide: { t: ThrowGuide | null; m: MoveGuide | null } = { t: null, m: null };
  private spin = 0;

  constructor(
    private readonly onEvent: (e: ReplayEvent, replay: ShotReplay) => void,
    private readonly onCue: (cue: 'killcam') => void = () => {},
  ) {
    this.mask = document.createElement('canvas');
    this.mask.width = GRID.w;
    this.mask.height = GRID.h;
    this.ground = document.createElement('canvas');
    this.ground.width = WORLD.w;
    this.ground.height = WORLD.h;
    this.bg = document.createElement('canvas');
  }

  // ------------------------------------------------------------------ Gelände

  private syncTerrain(pub: WurfPublicState, holeCount: number) {
    if (!pub.map) return;
    const key = `${pub.map.seed}-${pub.map.shape}`;
    if (key !== this.mapKey || holeCount < this.applied) {
      this.mapKey = key;
      this.theme = THEMES[pub.map.theme];
      this.terrain = generateTerrain(pub.map.seed, pub.map.shape);
      this.applied = 0;
      this.painted = false;
      this.bg.width = 0;
      this.waterShown = pub.water;
      const r = rng(pub.map.seed);
      this.clouds = Array.from({ length: 6 }, () => ({ x: r() * WORLD.w, y: 60 + r() * 220, s: 0.6 + r() * 0.8, v: 6 + r() * 12 }));
    }
    if (holeCount > this.applied && this.terrain) {
      this.terrain.applyHoles(pub.holes.slice(0, holeCount * 3), this.applied);
      this.applied = holeCount;
      this.paintGround();
    } else if (this.terrain && !this.painted) this.paintGround();
  }

  private painted = false;

  private paintGround() {
    const t = this.terrain!;
    this.painted = true;
    const mctx = this.mask.getContext('2d')!;
    const img = mctx.createImageData(GRID.w, GRID.h);
    const th = this.theme;
    const rgb = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
    };
    const top = rgb(th.top);
    const top2 = rgb(th.top2);
    const dirt = rgb(th.dirt);
    const dirt2 = rgb(th.dirt2);
    const rock = rgb(th.rock);
    const cells = t.cells;
    for (let cx = 0; cx < GRID.w; cx++) {
      let depth = 0;
      for (let cy = 0; cy < GRID.h; cy++) {
        const i = cy * GRID.w + cx;
        if (!cells[i]) {
          depth = 0;
          continue;
        }
        const h = ((cx * 73856093) ^ (cy * 19349663)) >>> 0;
        const noise = (h % 1000) / 1000;
        let c: readonly [number, number, number] = depth <= 2 ? top : depth <= 4 ? top2 : noise < 0.04 ? rock : (cx + cy * 3) % 7 < 3 || noise < 0.3 ? dirt2 : dirt;
        // Kante: dunkler
        const edge = (cx > 0 && !cells[i - 1]) || (cx < GRID.w - 1 && !cells[i + 1]) || (cy < GRID.h - 1 && !cells[i + GRID.w]);
        const k = edge && depth > 2 ? 0.72 : 1;
        if (depth === 0) c = top.map((v) => Math.min(255, v + 25)) as unknown as readonly [number, number, number];
        const o = i * 4;
        img.data[o] = c[0] * k;
        img.data[o + 1] = c[1] * k;
        img.data[o + 2] = c[2] * k;
        img.data[o + 3] = 255;
        depth++;
      }
    }
    mctx.putImageData(img, 0, 0);
    const g = this.ground.getContext('2d')!;
    g.clearRect(0, 0, WORLD.w, WORLD.h);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.mask, 0, 0, WORLD.w, WORLD.h);
  }

  private paintBg(w: number, h: number, seed: number) {
    this.bg.width = w;
    this.bg.height = h;
    const c = this.bg.getContext('2d')!;
    const th = this.theme;
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, th.sky[0]);
    grad.addColorStop(1, th.sky[1]);
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    // Sonne / Mond
    c.fillStyle = th.night ? '#ffe8d6' : 'rgba(255, 250, 220, 0.9)';
    c.beginPath();
    c.arc(w * 0.82, h * 0.16, h * 0.07, 0, Math.PI * 2);
    c.fill();
    if (th.night) {
      const r = rng(seed);
      c.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 80; i++) c.fillRect(r() * w, r() * h * 0.5, 2, 2);
    }
    // ferne Hügel in zwei Lagen
    const r = rng(seed ^ 77);
    th.far.forEach((col, layer) => {
      const base = h * (0.55 + layer * 0.12);
      const a = h * (0.12 - layer * 0.03);
      const f1 = 0.002 + r() * 0.003;
      const p = r() * 100;
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, base - Math.abs(Math.sin(x * f1 + p)) * a - Math.sin(x * f1 * 3.1 + p) * a * 0.3);
      c.lineTo(w, h);
      c.fill();
    });
  }

  // ------------------------------------------------------------------ Partikel

  private boom(x: number, y: number, r: number) {
    const th = this.theme;
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.25, max: 0.25, color: '#fff7d6', size: r * 1.4, kind: 'flash' });
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.5, max: 0.5, color: '#ffd166', size: r, kind: 'ring' });
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 120 + Math.random() * 380;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 150, life: 1 + Math.random() * 0.8, max: 1.8, color: [th.dirt, th.top, th.dirt2, th.rock][i % 4]!, size: 3 + Math.random() * 4, kind: 'debris', g: 900 });
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.push({ x: x + Math.cos(a) * r * 0.4, y: y + Math.sin(a) * r * 0.4, vx: Math.cos(a) * 30, vy: -30 - Math.random() * 40, life: 1.4, max: 1.4, color: 'rgba(80,80,90,0.5)', size: r * 0.5, kind: 'smoke' });
    }
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 200 + Math.random() * 300;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, max: 0.5, color: '#ffbe0b', size: 2.5, kind: 'spark' });
    }
    this.shake = Math.min(18, this.shake + r * 0.25);
  }

  private splash(x: number, y: number) {
    for (let i = 0; i < 22; i++)
      this.particles.push({ x: x + (Math.random() - 0.5) * 20, y, vx: (Math.random() - 0.5) * 220, vy: -200 - Math.random() * 300, life: 1, max: 1, color: this.theme.water2, size: 3 + Math.random() * 3, kind: 'drop', g: 900 });
  }

  private text(x: number, y: number, text: string, color: string, big = false) {
    this.particles.push({ x, y, vx: 0, vy: -55, life: 1.6, max: 1.6, color, size: big ? 30 : 24, kind: 'text', text });
  }

  private puff(x: number, y: number, color: string) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.particles.push({ x, y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.6, max: 0.6, color, size: 6, kind: 'smoke' });
    }
  }

  /** episches K.O.: Blitz, Ringe, Konfetti in den Charakterfarben, Seele steigt auf */
  private death(id: PlayerId, replay: ShotReplay) {
    this.koSeen.add(id);
    const tr = replay.tracks.find((x) => x.id === id);
    const b = replay.before[id];
    const pos = this.lastPos[id] ?? (tr ? { x: tr.pts[tr.pts.length - 2]!, y: tr.pts[tr.pts.length - 1]! } : { x: b?.x ?? 0, y: b?.y ?? 0 });
    const x = pos.x;
    const y = Math.min(pos.y, this.waterShown) - 30;
    const look = this.looks[id];
    const cols = look ? [look.outfit, look.accent, look.hair, '#ffffff', '#ffd60a'] : ['#ffffff', '#ffd60a', '#ef476f'];
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.5, max: 0.5, color: '#ffffff', size: 160, kind: 'flash' });
    for (let i = 0; i < 3; i++) this.particles.push({ x, y, vx: 0, vy: 0, life: 0.7 + i * 0.25, max: 0.7 + i * 0.25, color: '#ffffff', size: 70 + i * 45, kind: 'ring' });
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 150 + Math.random() * 520;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 260, life: 1.6 + Math.random(), max: 2.6, color: cols[i % cols.length]!, size: 4 + Math.random() * 4, kind: 'confetti', g: 700 });
    }
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 300 + Math.random() * 400;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, max: 0.6, color: '#ffd60a', size: 3, kind: 'spark' });
    }
    this.particles.push({ x, y: y - 10, vx: 0, vy: -70, life: 3.2, max: 3.2, color: '#fff', size: 1, kind: 'ghost', real: true });
    this.text(x, y - 70, '💀', '#ffffff', true);
    this.shake = 26;
  }

  private moveFx(kind: string, x: number, y: number) {
    const add = (n: number, f: (i: number) => Partial<Particle>) => {
      for (let i = 0; i < n; i++) this.particles.push({ x, y, vx: 0, vy: 0, life: 0.8, max: 0.8, color: '#fff', size: 5, kind: 'smoke', ...f(i) });
    };
    switch (kind) {
      case 'smoke':
        add(18, () => {
          const a = Math.random() * Math.PI * 2;
          return { vx: Math.cos(a) * 140, vy: Math.sin(a) * 140 - 40, color: 'rgba(90,90,100,0.6)', size: 10, life: 1.1, max: 1.1 };
        });
        break;
      case 'confetti':
        add(50, (i) => {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
          const s = 250 + Math.random() * 450;
          return { vx: Math.cos(a) * s, vy: Math.sin(a) * s, color: ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#c77dff'][i % 5]!, size: 4 + Math.random() * 3, kind: 'confetti', g: 600, life: 2, max: 2 };
        });
        this.shake += 6;
        break;
      case 'ice':
        add(10, () => ({ vx: (Math.random() - 0.5) * 160, vy: -80 - Math.random() * 120, color: '#caf0f8', size: 3, kind: 'ice', g: 600, life: 0.7, max: 0.7 }));
        break;
      case 'dust':
        add(16, () => ({ vx: (Math.random() - 0.5) * 260, vy: -30 - Math.random() * 90, color: 'rgba(160,130,90,0.55)', size: 7, life: 0.9, max: 0.9 }));
        break;
      case 'quake':
        this.particles.push({ x, y, vx: 0, vy: 0, life: 0.6, max: 0.6, color: '#fff', size: 120, kind: 'ring' });
        add(30, () => ({ x: x + (Math.random() - 0.5) * 200, vx: (Math.random() - 0.5) * 120, vy: -150 - Math.random() * 250, color: [this.theme.dirt, this.theme.top, this.theme.rock][Math.floor(Math.random() * 3)]!, size: 4 + Math.random() * 4, kind: 'debris', g: 900, life: 1.2, max: 1.2 }));
        this.shake = 24;
        break;
      case 'flame':
        add(6, () => ({ vx: (Math.random() - 0.5) * 60, vy: 120 + Math.random() * 80, color: Math.random() < 0.5 ? 'rgba(255,183,3,0.8)' : 'rgba(230,57,70,0.7)', size: 6, life: 0.4, max: 0.4 }));
        break;
    }
  }

  private lastPos: Record<string, { x: number; y: number }> = {};
  private looks: Record<string, { outfit: string; accent: string; hair: string }> = {};

  private handleEvent(e: ReplayEvent, replay: ShotReplay, _names: ArenaInput['names']) {
    switch (e.type) {
      case 'explode':
        this.boom(e.x, e.y, e.r);
        break;
      case 'hit':
        this.hurt[e.id] = 1;
        this.text(e.x, e.y - 30, `-${e.dmg}`, '#ff4d4d', e.dmg >= 40);
        if (e.head) this.text(e.x, e.y - 62, 'KOPFTREFFER!', '#ffd60a', true);
        for (let i = 0; i < 8; i++) this.particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 220, life: 0.5, max: 0.5, color: '#fff', size: 3, kind: 'spark' });
        break;
      case 'heal':
        this.text(replay.before[e.id]?.x ?? 0, (replay.before[e.id]?.y ?? 0) - 90, `+${e.amount}`, '#06d6a0', true);
        break;
      case 'splash':
        this.splash(e.x, e.y);
        break;
      case 'death':
        this.death(e.id, replay);
        break;
      case 'fx':
        this.moveFx(e.fx, e.x, e.y);
        break;
      case 'freeze':
        this.text(replay.before[e.id]?.x ?? 0, (replay.before[e.id]?.y ?? 0) - 95, 'EINGEFROREN', '#90e0ef', true);
        break;
      case 'teleport':
        this.puff(replay.before[e.id]?.x ?? 0, (replay.before[e.id]?.y ?? 0) - 25, 'rgba(180, 120, 255, 0.7)');
        break;
      case 'flare':
        for (let i = 0; i < 20; i++) this.particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 60, vy: -80 - Math.random() * 80, life: 1.2, max: 1.2, color: 'rgba(255, 60, 60, 0.6)', size: 7, kind: 'smoke' });
        break;
      case 'land':
        if (e.dmg) this.shake += 4;
        break;
      default:
        break;
    }
    this.onEvent(e, replay);
  }

  // ------------------------------------------------------------------ Bild

  render(ctx: CanvasRenderingContext2D, W: number, H: number, input: ArenaInput) {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const { pub } = input;
    const replay = pub.phase === 'shot' ? pub.replay : null;

    // neue Wiedergabe: Killcam-Momente berechnen
    if (replay && replay.id !== this.replayId) {
      this.replayId = replay.id;
      this.eventIdx = 0;
      this.moments = killMoments(replay.events);
      this.cueKill = -1;
      this.koSeen.clear();
    }
    const real = replay ? (input.serverNow - replay.startedAt) / 1000 : 0;
    const clk = replay ? replayClock(real, this.moments) : { t: 0, kill: -1, stage: null, k: 0 };
    const rt = clk.t;
    if (clk.kill >= 0 && clk.kill !== this.cueKill) {
      this.cueKill = clk.kill;
      this.onCue('killcam');
    }
    // Zeitlupe für Partikel und Wackeln
    const sdt = clk.stage === 'slow' ? dt * KILLCAM.rate : clk.stage === 'hold' ? 0 : dt;
    for (const [id, p] of Object.entries(pub.picks)) {
      const L = getCharacter(p).look;
      this.looks[id] = { outfit: L.outfit, accent: L.accent, hair: L.hair };
    }

    // Charakter-Positionen zuerst (für Effekte bei Ereignissen)
    const fighters = fightersAt(pub, replay, rt);
    for (const [id, f] of Object.entries(fighters)) this.lastPos[id] = { x: f.x, y: f.y };

    if (replay) while (this.eventIdx < replay.events.length && replay.events[this.eventIdx]!.t <= rt) this.handleEvent(replay.events[this.eventIdx++]!, replay, input.names);

    // Löcher bis jetzt
    let holeCount = pub.holes.length / 3;
    if (replay && rt < replay.duration) holeCount = replay.holesBefore + replay.events.slice(0, this.eventIdx).filter((e) => e.type === 'carve').length;
    this.syncTerrain(pub, holeCount);
    if (!this.terrain || !pub.map) return;

    // Kamera
    const base = Math.min(W / WORLD.w, H / WORLD.h);
    let tx = WORLD.w / 2;
    let ty = WORLD.h / 2;
    let tz = 1;
    let rate = 2.2;
    const moving = replay?.move && rt < replay.move.end + 0.3 ? fighters[replay.shooter] : null;
    const lead = replay && rt < replay.duration ? leadProjectile(replay, rt) : null;
    const victims = replay && clk.kill >= 0 ? killVictims(replay, this.moments, clk.kill) : [];
    if (victims.length && replay) {
      const v = fighters[victims[0]!] ?? replay.before[victims[0]!];
      const pos = this.lastPos[victims[0]!] ?? v;
      if (pos) {
        tx = pos.x;
        ty = Math.min(pos.y, this.waterShown) - 40;
      }
      tz = 2.2;
      rate = 7;
    } else if (moving) {
      tx = moving.x;
      ty = moving.y - 60;
      tz = 1.35;
      rate = 3;
    } else if (lead) {
      tx = lead.x;
      ty = lead.y;
      tz = 1.3;
    }
    const k = 1 - Math.exp(-dt * rate);
    this.cam.z += (tz - this.cam.z) * k;
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    const scale = base * this.cam.z;
    const halfW = W / scale / 2;
    const halfH = H / scale / 2;
    const cx = halfW * 2 >= WORLD.w ? WORLD.w / 2 : Math.max(halfW, Math.min(WORLD.w - halfW, this.cam.x));
    const cy = halfH * 2 >= WORLD.h ? WORLD.h / 2 : Math.max(halfH, Math.min(WORLD.h - halfH, this.cam.y));
    this.shake = Math.max(0, this.shake - dt * 30);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;

    // Hintergrund (Bildschirm)
    if (this.bg.width !== W || this.bg.height !== H) this.paintBg(W, H, pub.map.seed);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);

    ctx.setTransform(scale, 0, 0, scale, W / 2 - cx * scale + sx, H / 2 - cy * scale + sy);
    // Wolken
    ctx.fillStyle = this.theme.night ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.8)';
    for (const c of this.clouds) {
      c.x = (c.x + c.v * sdt) % (WORLD.w + 300);
      const x = c.x - 150;
      ctx.beginPath();
      ctx.ellipse(x, c.y, 60 * c.s, 22 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 40 * c.s, c.y - 14 * c.s, 40 * c.s, 22 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 38 * c.s, c.y - 6 * c.s, 34 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gelände
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.ground, 0, 0);
    ctx.imageSmoothingEnabled = true;

    const time = now / 1000;
    // Zeit für Animationen (steht in der Killcam fast still)
    this.spin += sdt;
    const atime = this.spin;
    const hpNow = hpAt(pub, replay, rt);
    for (const id of Object.keys(this.hurt)) this.hurt[id] = Math.max(0, this.hurt[id]! - sdt * 2.5);
    const aimFor = pub.phase === 'aim' && input.aim && input.aim.id === pub.turn ? input.aim : null;

    // Fähigkeit: Requisiten hinter der Figur
    const mv = replay?.move;
    const mover = replay && mv ? fighters[replay.shooter] : null;
    const moverCh = replay && mv ? getCharacter(pub.picks[replay.shooter]) : null;
    const moveOn = !!(mv && mover && rt >= 0 && rt < mv.end);
    let hideMover = false;
    let moverAlpha = 1;
    if (replay && mv && mover && moverCh) {
      const plane = replay.projectiles.find((p) => p.kind === 'plane');
      const ps = plane ? sampleProjectile(plane.pts, plane.t0, rt) : null;
      const hook = replay.projectiles.find((p) => p.kind === 'hook');
      const hs = hook ? sampleProjectile(hook.pts, hook.t0, rt) : null;
      const b = replay.before[replay.shooter];
      if (mv.kind === 'cannon' && b && rt < Math.min(1.2, mv.end + 0.4)) drawCannon(ctx, b.x, b.y, replay.angle);
      if (moveOn) {
        switch (mv.kind) {
          case 'umbrella':
            if (rt > 0.35) drawUmbrella(ctx, mover.x, mover.y, moverCh.look.accent, atime);
            break;
          case 'parachute':
            if (ps && Math.abs(ps.x - mover.x) < 50 && mover.y < 140) {
              ctx.strokeStyle = '#1b1b2f';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(ps.x, ps.y + 12);
              ctx.lineTo(mover.x, mover.y - 60);
              ctx.stroke();
            } else if (rt > 0.8) drawParachute(ctx, mover.x, mover.y, atime);
            break;
          case 'boomride':
            drawBoomBoard(ctx, mover.x, mover.y, atime);
            break;
          case 'tumble':
            hideMover = true;
            break;
          case 'batflight':
            hideMover = true;
            break;
          case 'blink': {
            const d = Math.abs(rt - mv.end);
            moverAlpha = rt < 0.28 ? Math.max(0, 1 - rt / 0.28) : Math.min(1, d / 0.2);
            break;
          }
          case 'jetpack':
            drawFlame(ctx, mover.x - mover.facing * 10, mover.y - 30, Math.PI / 2, atime);
            if (Math.random() < 0.6) this.moveFx('flame', mover.x - mover.facing * 10, mover.y - 14);
            break;
          case 'rocketjump':
          case 'cannon':
          case 'superbounce':
            if (Math.random() < 0.5) this.particles.push({ x: mover.x, y: mover.y - 30, vx: (Math.random() - 0.5) * 30, vy: 0, life: 0.6, max: 0.6, color: mv.kind === 'cannon' ? ['#ef476f', '#ffd166', '#06d6a0'][Math.floor(Math.random() * 3)]! : 'rgba(200,200,200,0.5)', size: mv.kind === 'cannon' ? 3 : 7, kind: mv.kind === 'cannon' ? 'confetti' : 'smoke' });
            break;
          case 'iceslide':
            if (Math.random() < 0.4) this.moveFx('ice', mover.x, mover.y);
            break;
          case 'tunnel':
            if (Math.random() < 0.6) this.moveFx('dust', mover.x, mover.y - 26);
            break;
          default:
            break;
        }
      }
      if (hs && b) {
        const from = mover ? handPos({ ...mover, facing: hs.x >= mover.x ? 1 : -1 }) : handPos(b);
        drawHook(ctx, from.x, from.y, hs.x, hs.y);
      }
      if (ps) drawPlane(ctx, ps.x, ps.y, ps.angle !== 0 ? Math.sign(Math.cos(ps.angle)) || 1 : 1, time);
    }

    // Charaktere
    for (const [id, f] of Object.entries(fighters)) {
      const ch = getCharacter(pub.picks[id]);
      const isMover = !!(replay && replay.shooter === id && moveOn);
      const aiming = aimFor && aimFor.id === id ? aimFor.angle : replay && replay.shooter === id && rt < 0.6 && !mv ? replay.angle : null;
      const facing: 1 | -1 = aiming !== null ? (Math.cos(aiming) >= 0 ? 1 : -1) : f.facing;
      if (isMover && hideMover && mv) {
        if (mv.kind === 'tumble') drawTumbleweed(ctx, f.x, f.y, atime * 14 * f.facing);
        else drawBats(ctx, f.x, f.y - 30, atime, ch.look.accent);
      } else {
        ctx.save();
        ctx.translate(f.x, f.y);
        if (isMover) ctx.globalAlpha = moverAlpha;
        if (isMover && mv && (mv.kind === 'superbounce' || mv.kind === 'cannon' || mv.kind === 'rocketjump')) {
          ctx.translate(0, -30);
          ctx.rotate(atime * 9 * f.facing);
          ctx.translate(0, 30);
        }
        drawFighter(ctx, ch, { aim: aiming, facing, hurt: this.hurt[id], frozen: f.frozen, dead: !f.alive, time: time + f.x * 0.01, holding: !(replay && replay.shooter === id && !mv && rt > 0.05 && rt < replay.duration) });
        ctx.restore();
      }
      if (!f.alive) continue;
      // Namensschild + Leben
      const name = input.names[id];
      const hp = hpNow[id] ?? f.hp;
      const isTurn = pub.turn === id && (pub.phase === 'aim' || pub.phase === 'shot');
      const top = f.y - 74 * ch.look.size;
      ctx.font = '800 15px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(name?.name ?? '?', f.x, top - 10);
      ctx.fillStyle = isTurn ? '#ffd60a' : '#ffffff';
      ctx.fillText(name?.name ?? '?', f.x, top - 10);
      const bw = 44;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(f.x - bw / 2 - 2, top - 4, bw + 4, 8);
      ctx.fillStyle = hp > pub.hp * 0.5 ? '#06d6a0' : hp > pub.hp * 0.25 ? '#ffd166' : '#ef476f';
      ctx.fillRect(f.x - bw / 2, top - 2, (bw * Math.max(0, Math.min(pub.hp, hp))) / pub.hp, 4);
      if (isTurn && pub.phase === 'aim') {
        const by = top - 34 + Math.sin(time * 6) * 5;
        ctx.fillStyle = name?.color ?? '#ffd60a';
        ctx.strokeStyle = '#1b1b2f';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(f.x - 10, by - 10);
        ctx.lineTo(f.x + 10, by - 10);
        ctx.lineTo(f.x, by + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Zielhilfe – passt sich an Waffe, Charakter und Modus an
    if (aimFor && pub.turn && AIM_PREVIEW[pub.aimHelp] > 0) {
      const f = fighters[pub.turn];
      if (f) {
        const ch = getCharacter(pub.picks[pub.turn]);
        const facing: 1 | -1 = Math.cos(aimFor.angle) >= 0 ? 1 : -1;
        const mode = aimFor.mode ?? 'throw';
        const key = `${pub.turn}|${mode}|${aimFor.angle.toFixed(3)}|${aimFor.power.toFixed(3)}|${this.applied}|${pub.aimHelp}|${Math.round(f.x)}|${Math.round(f.y)}|${pub.water}`;
        if (key !== this.guideKey) {
          this.guideKey = key;
          if (mode === 'move') this.guide = { t: null, m: moveGuide(this.terrain, pub.turn, { ...f, facing }, ch.move, ch.weapon, aimFor.angle, aimFor.power, pub.water) };
          else this.guide = { t: throwGuide(this.terrain, handPos({ ...f, facing }), ch.weapon, aimFor.angle, aimFor.power, AIM_PREVIEW[pub.aimHelp]), m: null };
        }
        if (this.guide.m) drawMoveGuide(ctx, this.guide.m, ch, time);
        else if (this.guide.t) drawThrowGuide(ctx, this.guide.t, ch.weapon, ch, time);
      }
    } else this.guideKey = '';

    // Geschosse
    if (replay && rt >= 0) {
      for (const p of replay.projectiles) {
        if (p.kind === 'hook' || p.kind === 'plane') continue;
        const s = sampleProjectile(p.pts, p.t0, rt);
        if (!s) continue;
        drawProjectile(ctx, p.kind, s.x, s.y, s.angle, atime);
        if ((p.kind === 'rocket' || p.kind === 'flare' || p.kind === 'drill') && Math.random() < 0.7 * (sdt / Math.max(dt, 1e-6)))
          this.particles.push({ x: s.x, y: s.y, vx: (Math.random() - 0.5) * 20, vy: -10, life: 0.6, max: 0.6, color: p.kind === 'flare' ? 'rgba(255,80,80,0.5)' : 'rgba(200,200,200,0.5)', size: 6, kind: 'smoke' });
      }
    }

    // Partikel
    for (const p of this.particles) {
      const pd = p.real || p.kind === 'flash' || p.kind === 'ring' ? dt : sdt;
      p.life -= pd;
      p.vy += (p.g ?? 0) * pd;
      if (p.kind === 'confetti') {
        p.vx *= 1 - pd * 1.5;
        p.vy = Math.min(p.vy, 180);
      }
      p.x += p.vx * pd;
      p.y += p.vy * pd;
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'flash') {
        ctx.fillStyle = `rgba(255, 247, 214, ${a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.2 - a * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color === '#fff' || p.color === '#ffffff' ? `rgba(255, 255, 255, ${a})` : `rgba(255, 209, 102, ${a})`;
        ctx.lineWidth = 6 * a + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - a * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'ghost') {
        drawGhost(ctx, p.x, p.y, Math.min(1, a * 1.6), time);
      } else if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.x * 0.05 + p.life * 8);
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
        ctx.restore();
      } else if (p.kind === 'text') {
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.font = `900 ${p.size}px Bangers, Impact, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#1b1b2f';
        ctx.strokeText(p.text!, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text!, p.x, p.y);
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = p.kind === 'smoke' ? a * 0.8 : a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.kind === 'smoke' ? p.size * (1.6 - a * 0.6) : p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    // Wasser / Lava (steigt sanft)
    this.waterShown += (pub.water - this.waterShown) * (1 - Math.exp(-dt * 1.5));
    const wy = this.waterShown;
    const left = cx - halfW - 20;
    const right = cx + halfW + 20;
    ctx.fillStyle = this.theme.water;
    ctx.globalAlpha = this.theme.lava ? 1 : 0.88;
    ctx.beginPath();
    ctx.moveTo(left, WORLD.h + 400);
    for (let x = left; x <= right; x += 16) ctx.lineTo(x, wy + Math.sin(x * 0.02 + atime * 2) * 4 + Math.sin(x * 0.05 - atime * 3) * 2);
    ctx.lineTo(right, WORLD.h + 400);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = this.theme.water2;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = left; x <= right; x += 16) ctx.lineTo(x, wy + Math.sin(x * 0.02 + atime * 2) * 4 + Math.sin(x * 0.05 - atime * 3) * 2);
    ctx.stroke();
    if (this.theme.lava && Math.random() < 0.3) this.particles.push({ x: left + Math.random() * (right - left), y: wy, vx: 0, vy: -60 - Math.random() * 60, life: 0.8, max: 0.8, color: '#ffd166', size: 2.5, kind: 'spark', g: 200 });
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Killcam-Overlay (Bildschirm-Koordinaten)
    if (replay && clk.kill >= 0) this.killOverlay(ctx, W, H, replay, clk, victims, input.names);
  }

  private killOverlay(ctx: CanvasRenderingContext2D, W: number, H: number, replay: ShotReplay, clk: { stage: 'slow' | 'hold' | null; k: number }, victims: PlayerId[], names: ArenaInput['names']) {
    const inK = clk.stage === 'slow' ? Math.min(1, clk.k * 4) : clk.stage === 'hold' ? (clk.k > 0.85 ? (1 - clk.k) / 0.15 : 1) : 0;
    // Balken oben/unten
    const bar = H * 0.1 * inK;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    // rote Vignette
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, 'rgba(120,0,0,0)');
    g.addColorStop(1, `rgba(150,0,20,${0.55 * inK})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (!victims.some((v) => this.koSeen.has(v))) return;
    // K.O.-Schriftzug knallt rein
    const since = clk.stage === 'hold' ? 1 : Math.min(1, Math.max(0, (clk.k - (KILLCAM.lead / KILLCAM.rate) / KILLCAM.slow) * 5));
    const s = since < 1 ? 2.6 - since * 1.6 : 1 + Math.sin(performance.now() / 90) * 0.02;
    const label = victims.length > 1 ? 'DOPPEL-K.O.!' : 'K.O.!';
    ctx.save();
    ctx.translate(W / 2, H * 0.32);
    ctx.rotate(-0.06);
    ctx.scale(s, s);
    ctx.globalAlpha = Math.min(1, since * 2) * inK;
    ctx.font = `900 ${Math.round(H * 0.14)}px Bangers, Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = H * 0.018;
    ctx.strokeStyle = '#1b1b2f';
    ctx.strokeText(label, 0, 0);
    const tg = ctx.createLinearGradient(0, -H * 0.07, 0, H * 0.07);
    tg.addColorStop(0, '#fff3b0');
    tg.addColorStop(0.5, '#ffd60a');
    tg.addColorStop(1, '#ff6b00');
    ctx.fillStyle = tg;
    ctx.fillText(label, 0, 0);
    ctx.restore();
    // Wer hat wen erwischt
    if (clk.stage === 'hold') {
      const lines: string[] = [];
      for (const v of victims) {
        const e = replay.events.find((x) => x.type === 'death' && x.id === v) as Extract<ReplayEvent, { type: 'death' }> | undefined;
        const vn = names[v]?.name ?? '?';
        if (!e) continue;
        if (e.cause === 'water') lines.push(`${vn} geht baden${this.theme.lava ? ' – in Lava' : ''}!`);
        else if (!e.by || e.by === v) lines.push(`${vn} erwischt sich selbst!`);
        else {
          const phrase = KO_LINES[(replay.id + v.length) % KO_LINES.length]!.replace('{v}', vn);
          lines.push(`${names[e.by]?.name ?? '?'} ${phrase}!`);
        }
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, clk.k * 5) * inK;
      ctx.font = `900 ${Math.round(H * 0.045)}px Nunito, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#000';
      ctx.fillStyle = '#fff';
      lines.forEach((l, i) => {
        const y = H - bar - H * 0.05 - (lines.length - 1 - i) * H * 0.055;
        ctx.strokeText(l, W / 2, y);
        ctx.fillText(l, W / 2, y);
      });
      ctx.restore();
    }
  }
}

/** wer in diesem Killcam-Moment fällt */
function killVictims(replay: ShotReplay, moments: number[], i: number): PlayerId[] {
  const s = moments[i]!;
  const next = moments[i + 1] ?? Infinity;
  return replay.events.filter((e): e is Extract<ReplayEvent, { type: 'death' }> => e.type === 'death' && e.t >= s && e.t < next).map((e) => e.id);
}

/** Geschoss-Position zur Zeit t (60 Hz, linear interpoliert) */
function sampleProjectile(pts: number[], t0: number, t: number) {
  const n = pts.length / 2;
  if (t < t0 || n === 0) return null;
  const f = (t - t0) * 60;
  const i = Math.floor(f);
  if (i >= n - 1) return i === n - 1 && f - i < 0.5 ? { x: pts[(n - 1) * 2]!, y: pts[(n - 1) * 2 + 1]!, angle: 0 } : null;
  const a = f - i;
  const x0 = pts[i * 2]!;
  const y0 = pts[i * 2 + 1]!;
  const x1 = pts[i * 2 + 2]!;
  const y1 = pts[i * 2 + 3]!;
  return { x: x0 + (x1 - x0) * a, y: y0 + (y1 - y0) * a, angle: Math.atan2(y1 - y0, x1 - x0) };
}

function leadProjectile(replay: ShotReplay, t: number) {
  for (let i = replay.projectiles.length - 1; i >= 0; i--) {
    const p = replay.projectiles[i]!;
    const s = sampleProjectile(p.pts, p.t0, t);
    if (s) return s;
  }
  return null;
}

/** Positionen der Charaktere während der Wiedergabe */
export function fightersAt(pub: WurfPublicState, replay: ShotReplay | null, t: number): Record<PlayerId, Fighter> {
  if (!replay || t >= replay.duration) return pub.fighters;
  const out: Record<PlayerId, Fighter> = {};
  for (const [id, f] of Object.entries(replay.before)) {
    if (!pub.fighters[id]) continue;
    const tr = replay.tracks.find((x) => x.id === id);
    let x = f.x;
    let y = f.y;
    if (tr && t >= tr.t0) {
      const n = tr.pts.length / 2;
      const fr = (t - tr.t0) * 30;
      const i = Math.min(n - 1, Math.floor(fr));
      x = tr.pts[i * 2]!;
      y = tr.pts[i * 2 + 1]!;
      if (i < n - 1) {
        const nx = tr.pts[i * 2 + 2]!;
        const ny = tr.pts[i * 2 + 3]!;
        const a = fr - i;
        // Teleport/Schattenschritt nicht verwischen
        if (Math.hypot(nx - x, ny - y) < 60) {
          x += (nx - x) * a;
          y += (ny - y) * a;
        }
      }
    }
    const died = replay.events.some((e) => e.type === 'death' && e.id === id && e.t <= t);
    const froze = replay.events.some((e) => e.type === 'freeze' && e.id === id && e.t <= t);
    out[id] = { ...f, x, y, alive: f.alive && !died, frozen: f.frozen || froze };
  }
  return out;
}

/** Leben während der Wiedergabe */
export function hpAt(pub: WurfPublicState, replay: ShotReplay | null, t: number): Record<PlayerId, number> {
  const out: Record<PlayerId, number> = {};
  if (!replay || t >= replay.duration) {
    for (const [id, f] of Object.entries(pub.fighters)) out[id] = f.hp;
    return out;
  }
  for (const [id, f] of Object.entries(replay.before)) out[id] = f.hp;
  for (const e of replay.events) {
    if (e.t > t) break;
    if (e.type === 'hit') out[e.id] = Math.max(0, (out[e.id] ?? 0) - e.dmg);
    if (e.type === 'heal') out[e.id] = (out[e.id] ?? 0) + e.amount;
  }
  return out;
}
