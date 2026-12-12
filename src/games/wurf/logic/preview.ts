/**
 * Zielhilfe für den Fernseher – passt sich an Waffe, Charakter und Modus an:
 *  - Wurf: Anfang der Flugbahn mit der Physik der Waffe, stoppt am Gelände (mit Einschlag-Markierung),
 *    das Stachel-Trio zeigt seine drei Äste, der Bumerang seine Kurve.
 *  - Fähigkeit: die ganze Bewegung, genau wie sie der Server rechnet, inklusive Landepunkt.
 */
import type { PlayerId } from '../../../shared/types/room';
import { WEAPONS, type MoveKind, type WeaponKind } from '../characters';
import { launchVelocity, PHYS } from '../game-config';
import type { Fighter } from '../types';
import { handPos, simulateShot } from './sim';
import type { Terrain } from './terrain';

/** Einschlag-Radius (für den Kreis der Zielhilfe), 0 = kein Krater */
export const BLAST: Record<WeaponKind, number> = {
  arrow: 0,
  bomb: 62,
  triple: 0,
  grenade: 58,
  boomerang: 0,
  anvil: 36,
  drill: 52,
  cluster: 36,
  star: 0,
  bat: 0,
  flare: 0,
  rocket: 54,
  ball: 0,
  icicle: 0,
};

/** wie viel länger/kürzer die Vorschau je Waffe ist */
const LEN: Partial<Record<WeaponKind, number>> = { rocket: 1.5, boomerang: 1.7, anvil: 0.85, bat: 1.15, triple: 1.1 };

export interface ThrowGuide {
  pts: number[];
  /** Ast-Bahnen (Stachel-Trio) */
  branches: number[][];
  /** Einschlag im Gelände innerhalb der Vorschau */
  hit: { x: number; y: number } | null;
}

export function throwGuide(terrain: Terrain | null, origin: { x: number; y: number }, weapon: WeaponKind, angle: number, power: number, seconds: number): ThrowGuide {
  const w = WEAPONS[weapon];
  const out: ThrowGuide = { pts: [], branches: [], hit: null };
  const total = seconds * (LEN[weapon] ?? 1);
  const v = launchVelocity(angle, power, w.speed);
  const ax = weapon === 'boomerang' ? -Math.sign(v.vx || 1) * 750 : 0;
  const run = (x: number, y: number, vx: number, vy: number, g: number, from: number, into: number[], splitAtApex: boolean) => {
    const dt = 1 / 60;
    for (let t = from; t < total; t += dt) {
      const wasUp = vy < 0;
      vx += ax * dt;
      vy += PHYS.gravity * g * dt;
      x += vx * dt;
      y += vy * dt;
      into.push(x, y);
      if (terrain?.solid(x, y)) {
        out.hit = { x, y };
        return;
      }
      if (splitAtApex && wasUp && vy >= 0) {
        for (const da of [-0.2, 0, 0.2]) {
          const c = Math.cos(da);
          const s = Math.sin(da);
          const br: number[] = [];
          out.branches.push(br);
          run(x, y, vx * c - vy * s, vx * s + vy * c, 1, t + dt, br, false);
        }
        return;
      }
    }
  };
  run(origin.x, origin.y, v.vx, v.vy, w.gravity, 0, out.pts, weapon === 'triple');
  return out;
}

export interface MoveGuide {
  /** Weg der Person (Füße) */
  pts: number[];
  /** Seil/Haken-Weg */
  hook: number[];
  end: { x: number; y: number };
  /** würde ins Wasser fallen */
  dies: boolean;
}

/** rechnet die Fähigkeit wie der Server – auf einer Kopie des Geländes, nur mit der Person selbst */
export function moveGuide(terrain: Terrain, id: PlayerId, f: Fighter, move: MoveKind, weapon: WeaponKind, angle: number, power: number, water: number): MoveGuide {
  const res = simulateShot({ terrain: terrain.clone(), fighters: { [id]: { ...f, hp: 999 } }, water, shooter: id, weapon, angle, power, seed: 1, move });
  const tr = res.tracks.find((x) => x.id === id);
  const g = res.fighters[id]!;
  return {
    pts: tr ? tr.pts : [f.x, f.y],
    hook: res.projectiles.find((p) => p.kind === 'hook')?.pts ?? [],
    end: { x: g.x, y: g.y },
    dies: !g.alive,
  };
}

export { handPos };
