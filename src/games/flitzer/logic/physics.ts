/**
 * 2D-Fahrphysik eines gezeichneten Karts.
 *
 * Der Wagenkasten ist ein starrer Körper. Die Räder sind Kreise, die über weiche Federn auf die oberste
 * Fläche darunter drücken (Boden oder Plattform); längs dazu wirken Antrieb, Rollwiderstand und Grip-Grenze.
 * Der Umriss der Zeichnung prallt hart ab. Dazu: Bodenbeläge, Becken (Auftrieb, Lava), Geysire, Wind und
 * gekaufte Teile (Rotor, Spoiler, Schwimmer, Spikes, Feder- und schwere Reifen).
 */
import { PHYS } from '../game-config';
import type { KartSpec } from './kart';
import { groundY, mechStrength, poolAt, surfaceAt, type Terrain } from './terrain';
import { MATERIALS, WORLDS } from './worlds';

export interface KartBody {
  x: number;
  y: number;
  /** Winkel (rad), gegen den Uhrzeigersinn, 0 = waagrecht nach rechts */
  a: number;
  vx: number;
  vy: number;
  w: number;
  wheelRot: [number, number];
  groundedWheels: number;
  airMs: number;
  crashMs: number;
  /** verbleibende Nitro-Zeit */
  nitroMs: number;
  /** Rotor-Energie 0…1 */
  rotorE: number;
  rotorOn: boolean;
  inLiquid: boolean;
  padMs: number;
  geyserMs: number;
  /** Fallschirm offen */
  chuteOn: boolean;
  /** Abklingzeit der Sprungfeder */
  pogoMs: number;
  /** steht auf dem Podest – keine Physik mehr */
  frozen: boolean;
}

export interface KartInput {
  gas: boolean;
  back: boolean;
}

export interface StepEvents {
  landed: number | null;
  splash: number | null;
  burned: boolean;
  pad: boolean;
  geyser: boolean;
}

/** Anteil des Antriebs, der die Nase hebt (1 = physikalisch voll) */
const WHEELIE = 0.25;
/** Obergrenze je Kontakt, damit nichts explodiert */
const MAX_FORCE = 40000;

const TIRES = {
  normal: { k: 1, d: 1, hard: 1, grip: 1 },
  spring: { k: 0.85, d: 0.5, hard: 0.6, grip: 1.15 },
  heavy: { k: 1.6, d: 2.1, hard: 1.2, grip: 1.25 },
} as const;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Kart aufrecht über den Boden stellen */
export function spawnBody(spec: KartSpec, t: Terrain, x: number): KartBody {
  const low = lowestPoint(spec);
  const ground = Math.max(groundY(t, x - 60), groundY(t, x), groundY(t, x + 60));
  return { x, y: ground - low + 4, a: 0, vx: 0, vy: 0, w: 0, wheelRot: [0, 0], groundedWheels: 0, airMs: 0, crashMs: 0, nitroMs: 0, rotorE: 1, rotorOn: false, inLiquid: false, padMs: 0, geyserMs: 0, chuteOn: false, pogoMs: 0, frozen: false };
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Sprungfeder: Stoss nach „oben“ (vom Kart aus), am Ort der Feder – vorne hebt die Nase. true = gesprungen */
export function pogoJump(b: KartBody, spec: KartSpec, t: Terrain): boolean {
  if (!spec.pogo || b.frozen || b.pogoMs > 0 || b.groundedWheels === 0) return false;
  const J = 900 * Math.sqrt(WORLDS[t.world].gravity);
  const c = Math.cos(b.a);
  const s = Math.sin(b.a);
  b.vx += -s * J + c * 120;
  b.vy = Math.max(b.vy, 0) + c * J;
  b.w += clamp((spec.pogo[0] * J * 0.12) / spec.inertia, -3.2, 3.2);
  b.pogoMs = 2500;
  return true;
}

/** tiefster Punkt (lokal, relativ zum Schwerpunkt) */
export function lowestPoint(spec: KartSpec): number {
  return Math.min(...spec.wheels.map((w) => w.y - w.r), ...spec.hull.map((h) => h[1]));
}

export function stepKart(b: KartBody, spec: KartSpec, input: KartInput, t: Terrain, dt: number, simMs = 0): StepEvents {
  const ev: StepEvents = { landed: null, splash: null, burned: false, pad: false, geyser: false };
  if (b.frozen) return ev;
  const world = WORLDS[t.world];
  const g = PHYS.gravity * world.gravity;
  const c = Math.cos(b.a);
  const s = Math.sin(b.a);
  let ax = 0;
  let ay = -g;
  let torque = 0;
  let alpha = 0;
  let grounded = 0;
  let bodyHit = false;
  let onBoost = false;
  const nitro = b.nitroMs > 0;
  b.padMs = Math.max(0, b.padMs - dt * 1000);
  b.geyserMs = Math.max(0, b.geyserMs - dt * 1000);
  b.pogoMs = Math.max(0, b.pogoMs - dt * 1000);
  const turbo = spec.turbo ? 1.18 : 1;

  // ---- Räder
  for (let i = 0; i < spec.wheels.length; i++) {
    const wh = spec.wheels[i]!;
    const tire = TIRES[wh.tire];
    const wx = b.x + wh.x * c - wh.y * s;
    const wy = b.y + wh.x * s + wh.y * c;
    const surf = surfaceAt(t, wx, wy, wh.r * 0.45);
    const sl = surf.slope;
    const nl = Math.sqrt(1 + sl * sl);
    const nx = -sl / nl;
    const ny = 1 / nl;
    const gap = (wy - surf.h) * ny;
    // schwere Reifen ziehen das Kart an die Strecke
    if (wh.tire === 'heavy' && gap < wh.r * 2.2 && surf.mat !== 'pad') ay -= 380;
    const pen = Math.min(wh.r * 1.2, wh.r - gap);
    if (pen <= 0) {
      // in der Luft drehen die Räder mit dem Gas
      b.wheelRot[i as 0 | 1] -= (input.gas ? 28 : input.back ? -14 : 0) * dt;
      continue;
    }
    grounded++;
    const mat = MATERIALS[surf.mat];
    const cloud = surf.mat === 'cloud';
    const rx = wx - nx * wh.r - b.x;
    const ry = wy - ny * wh.r - b.y;
    const vcx = b.vx - b.w * ry;
    const vcy = b.vy + b.w * rx;
    const vn = vcx * nx + vcy * ny;
    const k = PHYS.wheelK * tire.k * (cloud ? 0.65 : 1);
    const dmp = PHYS.wheelD * tire.d * (cloud ? 0.35 : 1);
    let fn = k * pen - dmp * vn;
    if (pen > wh.r * 0.55) fn += PHYS.wheelHardK * tire.hard * (pen - wh.r * 0.55);
    fn = clamp(fn, 0, MAX_FORCE);
    const tx = ny;
    const ty = -nx;
    const vt = vcx * tx + vcy * ty;
    let matGrip = mat.grip;
    if (spec.spikes && matGrip < 0.9) matGrip = 0.9;
    const grip = PHYS.grip * world.grip * matGrip * tire.grip * fn;
    let ft: number;
    // Wheelie-Kontrolle: steigt die Nase gegenüber dem Hang zu hoch, wird der Antrieb gedrosselt
    const rel = b.a - Math.atan(sl);
    const tame = (x: number) => clamp(1 - (x - 0.22) / 0.3, 0.05, 1);
    const boost = surf.mat === 'boost';
    if (boost) onBoost = true;
    if (input.gas) {
      const target = PHYS.maxSpeed * (nitro ? PHYS.nitroSpeed : 1) * (boost ? 1.4 : 1) * turbo;
      ft = clamp(PHYS.driveGain * (target - vt), -PHYS.drive, PHYS.drive * (nitro ? 1.4 : 1) * (spec.turbo ? 1.3 : 1) * tame(rel));
    } else if (input.back) {
      ft = clamp(PHYS.driveGain * (-PHYS.reverseSpeed - vt), -PHYS.drive * 1.3 * tame(-rel), PHYS.drive);
    } else ft = -vt * PHYS.rolling;
    const rolling = spec.spikes ? mat.rolling * 0.6 : mat.rolling;
    if (rolling) ft -= vt * rolling;
    ft = clamp(ft, -grip, grip);
    // Turbo-Streifen schieben unabhängig vom Grip
    if (boost && vt < PHYS.maxSpeed * 1.5) ft += 1100;
    ax += nx * fn + tx * ft;
    ay += ny * fn + ty * ft;
    // Normalkraft am Kontaktpunkt; Antrieb greift näher am Schwerpunkt an (weniger Überschläge)
    torque += rx * (ny * fn) - ry * (nx * fn) + WHEELIE * (rx * (ty * ft) - ry * (tx * ft));
    b.wheelRot[i as 0 | 1] -= (vt / wh.r) * dt;
    // Trampolin
    if (surf.mat === 'pad' && b.padMs <= 0) {
      b.padMs = 450;
      b.vy = Math.max(b.vy, 1050 * Math.sqrt(world.gravity)) * (wh.tire === 'heavy' ? 0.75 : 1);
      b.vx += 80;
      ev.pad = true;
    }
  }

  // ---- Karosserie
  for (const [hx, hy] of spec.hull) {
    const px = b.x + hx * c - hy * s;
    const py = b.y + hx * s + hy * c;
    const surf = surfaceAt(t, px, py, 14);
    if (py >= surf.h) continue;
    const sl = surf.slope;
    const nl = Math.sqrt(1 + sl * sl);
    const nx = -sl / nl;
    const ny = 1 / nl;
    const pen = Math.min(40, (surf.h - py) * ny);
    bodyHit = true;
    const rx = px - b.x;
    const ry = py - b.y;
    const vcx = b.vx - b.w * ry;
    const vcy = b.vy + b.w * rx;
    const vn = vcx * nx + vcy * ny;
    const fn = clamp(PHYS.bodyK * pen - PHYS.bodyD * vn, 0, MAX_FORCE);
    const tx = ny;
    const ty = -nx;
    const vt = vcx * tx + vcy * ty;
    const ft = clamp(-vt * 10, -PHYS.bodyFriction * fn, PHYS.bodyFriction * fn);
    const fx = nx * fn + tx * ft;
    const fy = ny * fn + ty * ft;
    ax += fx;
    ay += fy;
    torque += rx * fy - ry * fx;
  }

  // ---- Luftsteuerung, Rotor, Spoiler
  const airborne = grounded === 0;
  b.rotorOn = false;
  if (spec.rotor) {
    if (airborne && input.gas && b.rotorE > 0) {
      b.rotorOn = true;
      b.rotorE = Math.max(0, b.rotorE - dt / 4.5);
      if (b.vy < 300) ay += g * 0.82;
      ax += c * 220;
    } else if (!airborne) b.rotorE = Math.min(1, b.rotorE + dt / 3);
  }
  if (airborne) {
    const tilt = b.rotorOn ? 0.45 : 1;
    alpha += (input.gas ? PHYS.airTorque : input.back ? -PHYS.airTorque : 0) * tilt;
    // sanftes Aufrichten in der Luft, damit Sprünge meist auf den Rädern enden
    alpha -= Math.sin(b.a) * PHYS.airLevel * (spec.spoiler ? 2.5 : 1) * (b.rotorOn ? 2 : 1);
  } else if (spec.spoiler) {
    const v2 = b.vx * b.vx + b.vy * b.vy;
    ay -= Math.min(1100, v2 * 0.0022);
  }
  // Fallschirm: öffnet beim tiefen Fallen, bremst den Sturz und richtet aus
  b.chuteOn = !!spec.chute && airborne && !b.rotorOn && !b.inLiquid && (b.chuteOn ? b.vy < -60 : b.vy < -420 && b.airMs > 250);
  if (b.chuteOn) {
    if (b.vy < -230) ay += Math.min(g * 5, (-230 - b.vy) * 14);
    b.vx *= 1 - 0.35 * dt;
    alpha -= Math.sin(b.a) * PHYS.airLevel * 3;
  }
  // Überrollbügel: liegt das Kart auf Dach oder Seite, stemmt es sich zurück auf die Räder
  if (spec.rollbar) {
    const rel = wrapAngle(b.a - Math.atan(surfaceAt(t, b.x, b.y, 20).slope));
    if (Math.abs(rel) > 0.9 && (bodyHit || grounded < 2) && Math.hypot(b.vx, b.vy) < 500) {
      alpha += (rel > 0 ? -1 : 1) * 22;
      if (bodyHit) ay += g * 0.7;
    }
  }
  if (nitro) {
    ax += c * PHYS.nitroPush;
    ay += s * PHYS.nitroPush;
    b.nitroMs = Math.max(0, b.nitroMs - dt * 1000);
  }

  // ---- Becken: Auftrieb, Widerstand, Lava
  const pool = poolAt(t, b.x);
  let inLiquid = false;
  if (pool && pool.kind !== 'pit') {
    const depth = clamp((pool.level - (b.y - 18)) / 55, 0, 1);
    if (pool.kind === 'lava' && !spec.shield) {
      if (b.y < pool.level + 4) ev.burned = true;
    } else if (depth > 0) {
      inLiquid = true;
      // mit Hitzeschild ist Lava nur zäh
      // mit Hitzeschild surft man auf der Lava
      const floaty = spec.float || pool.kind === 'lava';
      const thick = pool.kind === 'choc' ? 1.7 : pool.kind === 'lava' ? 0.5 : 1.1;
      // ohne Schwimmer sinkt man und fährt am Grund; mit Schwimmer treibt man oben
      ay += g * (floaty ? 2.5 : 0.55) * depth;
      const drag = 1 - Math.min(0.5, thick * (floaty ? 0.55 : 1) * dt * depth);
      b.vx *= drag;
      b.vy *= drag;
      b.w *= 1 - Math.min(0.5, 3 * dt * depth);
      if (floaty && input.gas) ax += (pool.kind === 'lava' ? 650 : 420) * depth;
      if (floaty) alpha -= Math.sin(b.a) * 6 * depth;
    }
  }
  if (inLiquid && !b.inLiquid) ev.splash = Math.abs(b.vy) + Math.abs(b.vx) * 0.3;
  b.inLiquid = inLiquid;

  // ---- Geysire und Wind
  for (const m of t.mechs) {
    if (b.x < m.x1 - 25 || b.x > m.x2 + 25) continue;
    const str = mechStrength(m, simMs);
    if (m.kind === 'geyser') {
      if (str > 0 && b.y < groundY(t, b.x) + 700) {
        if (b.vy < 950) ay += m.power;
        if (b.geyserMs <= 0) {
          ev.geyser = true;
          b.geyserMs = 1200;
        }
      }
    } else ax += m.power * str * (airborne ? 1.4 : 1);
  }

  // ---- Integration
  b.vx += ax * dt;
  b.vy += ay * dt;
  b.w += (torque / spec.inertia + alpha) * dt;
  b.w *= 1 - PHYS.angularDamping * dt;
  b.w = clamp(b.w, -12, 12);
  const v = Math.hypot(b.vx, b.vy);
  const vmax = onBoost ? 2800 : 2500;
  if (v > vmax) {
    b.vx *= vmax / v;
    b.vy *= vmax / v;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.a += b.w * dt;
  if (b.a > Math.PI) b.a -= Math.PI * 2;
  if (b.a < -Math.PI) b.a += Math.PI * 2;
  if (b.x < 40) {
    b.x = 40;
    b.vx = Math.max(0, b.vx);
  }

  // ---- Landung und Überschlag
  if (grounded > 0) {
    if (b.airMs > 280) {
      ev.landed = Math.abs(b.vy);
      // Federreifen fangen die Landung ab
      if (spec.wheels.some((w) => w.tire === 'spring')) b.w *= 0.4;
    }
    b.airMs = 0;
  } else b.airMs += dt * 1000;
  b.groundedWheels = grounded;
  const upsideDown = Math.cos(b.a) < -0.25;
  // auf der Seite liegen bleiben zählt auch
  const under = surfaceAt(t, b.x, b.y, 20);
  const onSide = Math.abs(b.a - Math.atan(under.slope)) > 1.25 && bodyHit && Math.hypot(b.vx, b.vy) < 60;
  const crashing = ((upsideDown && (bodyHit || grounded === 0)) || onSide) && Math.hypot(b.vx, b.vy) < 260;
  // kopfüber im Wasser treiben zählt auch (etwas langsamer)
  if (crashing || (upsideDown && inLiquid)) b.crashMs += dt * 1000 * (inLiquid ? 0.6 : 1) * (spec.rollbar ? 0.4 : 1);
  else b.crashMs = Math.max(0, b.crashMs - dt * 2000);
  return ev;
}
