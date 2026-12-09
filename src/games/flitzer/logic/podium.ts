/**
 * Siegerpodest hinter der Ziellinie: Plätze 1–3 auf den Stufen, alle anderen rundherum.
 */
import type { KartSpec } from './kart';
import { lowestPoint } from './physics';
import { groundY, type Terrain } from './terrain';

export const PODIUM_STEPS = [
  { dx: 0, h: 120, w: 170 },
  { dx: -175, h: 80, w: 170 },
  { dx: 175, h: 50, w: 170 },
] as const;

/** Stelle für Platz (1-basiert) */
export function podiumSpot(t: Terrain, place: number): { x: number; top: number } {
  const step = PODIUM_STEPS[place - 1];
  if (step) {
    const x = t.podiumX + step.dx;
    return { x, top: groundY(t, t.podiumX) + step.h };
  }
  // rundherum: abwechselnd links und rechts, immer weiter aussen
  const j = place - 4;
  const side = j % 2 === 0 ? -1 : 1;
  const x = t.podiumX + side * (330 + Math.floor(j / 2) * 160);
  return { x, top: groundY(t, x) };
}

export function podiumPose(t: Terrain, place: number, spec: KartSpec) {
  const s = podiumSpot(t, place);
  return { x: s.x, y: s.top - lowestPoint(spec) + 1 };
}
