/**
 * 2D-Fahrphysik eines gezeichneten Karts auf der Hügelstrecke.
 *
 * Der Wagenkasten ist ein starrer Körper. Die Räder sind Kreise, die über weiche Federn auf den Boden
 * drücken (das ist die Federung); längs zum Boden wirken Antrieb, Rollwiderstand und Grip-Grenze.
 * Der Umriss der Zeichnung prallt hart vom Boden ab. In der Luft kippt Gas die Nase hoch, Rückwärts runter.
 */
import { PHYS } from '../game-config';
import type { KartSpec } from './kart';
import { groundSlope, groundY, inMud, type Terrain } from './terrain';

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
}

export interface KartInput {
  gas: boolean;
  back: boolean;
}

export interface StepEvents {
  landed: number | null;
}

/** Anteil des Antriebs, der die Nase hebt (1 = physikalisch voll) */
const WHEELIE = 0.25;
/** Obergrenze je Kontakt, damit nichts explodiert */
const MAX_FORCE = 40000;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Kart aufrecht über den Boden stellen */
export function spawnBody(spec: KartSpec, t: Terrain, x: number): KartBody {
  const low = Math.min(...spec.wheels.map((w) => w.y - w.r), ...spec.hull.map((h) => h[1]));
  const ground = Math.max(groundY(t, x - 60), groundY(t, x), groundY(t, x + 60));
  return { x, y: ground - low + 4, a: 0, vx: 0, vy: 0, w: 0, wheelRot: [0, 0], groundedWheels: 0, airMs: 0, crashMs: 0, nitroMs: 0 };
}

export function stepKart(b: KartBody, spec: KartSpec, input: KartInput, t: Terrain, dt: number): StepEvents {
  const c = Math.cos(b.a);
  const s = Math.sin(b.a);
  let ax = 0;
  let ay = -PHYS.gravity;
  let torque = 0;
  let alpha = 0;
  let grounded = 0;
  let bodyHit = false;
  const nitro = b.nitroMs > 0;

  // ---- Räder
  for (let i = 0; i < spec.wheels.length; i++) {
    const wh = spec.wheels[i]!;
    const wx = b.x + wh.x * c - wh.y * s;
    const wy = b.y + wh.x * s + wh.y * c;
    const sl = groundSlope(t, wx);
    const nl = Math.sqrt(1 + sl * sl);
    const nx = -sl / nl;
    const ny = 1 / nl;
    const gap = (wy - groundY(t, wx)) * ny;
    const pen = Math.min(wh.r * 1.2, wh.r - gap);
    if (pen <= 0) {
      // in der Luft drehen die Räder mit dem Gas
      b.wheelRot[i as 0 | 1] -= (input.gas ? 28 : input.back ? -14 : 0) * dt;
      continue;
    }
    grounded++;
    const rx = wx - nx * wh.r - b.x;
    const ry = wy - ny * wh.r - b.y;
    const vcx = b.vx - b.w * ry;
    const vcy = b.vy + b.w * rx;
    const vn = vcx * nx + vcy * ny;
    let fn = PHYS.wheelK * pen - PHYS.wheelD * vn;
    if (pen > wh.r * 0.55) fn += PHYS.wheelHardK * (pen - wh.r * 0.55);
    fn = clamp(fn, 0, MAX_FORCE);
    const tx = ny;
    const ty = -nx;
    const vt = vcx * tx + vcy * ty;
    const mud = inMud(t, wx);
    const grip = (mud ? PHYS.mudGrip : PHYS.grip) * fn;
    let ft: number;
    // Wheelie-Kontrolle: steigt die Nase gegenüber dem Hang zu hoch, wird der Antrieb gedrosselt
    const rel = b.a - Math.atan(sl);
    const tame = (x: number) => clamp(1 - (x - 0.22) / 0.3, 0.05, 1);
    if (input.gas) {
      const target = PHYS.maxSpeed * (nitro ? PHYS.nitroSpeed : 1);
      ft = clamp(PHYS.driveGain * (target - vt), -PHYS.drive, PHYS.drive * (nitro ? 1.4 : 1) * tame(rel));
    } else if (input.back) {
      ft = clamp(PHYS.driveGain * (-PHYS.reverseSpeed - vt), -PHYS.drive * 1.3 * tame(-rel), PHYS.drive);
    } else ft = -vt * PHYS.rolling;
    if (mud) ft -= vt * PHYS.mudRolling;
    ft = clamp(ft, -grip, grip);
    ax += nx * fn + tx * ft;
    ay += ny * fn + ty * ft;
    // Normalkraft am Kontaktpunkt; Antrieb greift näher am Schwerpunkt an (weniger Überschläge)
    torque += rx * (ny * fn) - ry * (nx * fn) + WHEELIE * (rx * (ty * ft) - ry * (tx * ft));
    b.wheelRot[i as 0 | 1] -= (vt / wh.r) * dt;
  }

  // ---- Karosserie
  for (const [hx, hy] of spec.hull) {
    const px = b.x + hx * c - hy * s;
    const py = b.y + hx * s + hy * c;
    const g = groundY(t, px);
    if (py >= g) continue;
    const sl = groundSlope(t, px);
    const nl = Math.sqrt(1 + sl * sl);
    const nx = -sl / nl;
    const ny = 1 / nl;
    const pen = Math.min(40, (g - py) * ny);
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

  // ---- Luftsteuerung und Nitro
  if (grounded === 0) {
    alpha += input.gas ? PHYS.airTorque : input.back ? -PHYS.airTorque : 0;
    // sanftes Aufrichten in der Luft, damit Sprünge meist auf den Rädern enden
    alpha -= Math.sin(b.a) * PHYS.airLevel;
  }
  if (nitro) {
    ax += c * PHYS.nitroPush;
    ay += s * PHYS.nitroPush;
    b.nitroMs = Math.max(0, b.nitroMs - dt * 1000);
  }

  // ---- Integration
  b.vx += ax * dt;
  b.vy += ay * dt;
  b.w += (torque / spec.inertia + alpha) * dt;
  b.w *= 1 - PHYS.angularDamping * dt;
  b.w = clamp(b.w, -12, 12);
  const v = Math.hypot(b.vx, b.vy);
  if (v > 2500) {
    b.vx *= 2500 / v;
    b.vy *= 2500 / v;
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
  let landed: number | null = null;
  if (grounded > 0) {
    if (b.airMs > 280) landed = Math.abs(b.vy);
    b.airMs = 0;
  } else b.airMs += dt * 1000;
  b.groundedWheels = grounded;
  const upsideDown = Math.cos(b.a) < -0.25;
  // auf der Seite liegen bleiben zählt auch
  const onSide = Math.abs(b.a - Math.atan(groundSlope(t, b.x))) > 1.25 && bodyHit && Math.hypot(b.vx, b.vy) < 60;
  if (((upsideDown && (bodyHit || grounded === 0)) || onSide) && Math.hypot(b.vx, b.vy) < 260) b.crashMs += dt * 1000;
  else b.crashMs = Math.max(0, b.crashMs - dt * 2000);
  return { landed };
}
