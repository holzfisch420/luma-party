/**
 * Deterministische Simulation eines Wurfs: Geschosse, Explosionen, Löcher, Rückstoß, Stürze, Ertrinken.
 * Läuft komplett auf dem Server in einem Rutsch und liefert eine Wiedergabe für den Fernseher.
 */
import type { PlayerId } from '../../../shared/types/room';
import { WEAPONS, type WeaponKind } from '../characters';
import { launchVelocity, PHYS, WORLD } from '../game-config';
import type { Fighter, ProjKind, ReplayEvent, ReplayProjectile, ReplayTrack } from '../types';
import { rng, type Terrain } from './terrain';

export interface SimInput {
  terrain: Terrain;
  fighters: Record<PlayerId, Fighter>;
  water: number;
  shooter: PlayerId;
  weapon: WeaponKind;
  angle: number;
  power: number;
  seed: number;
}

export interface SimResult {
  fighters: Record<PlayerId, Fighter>;
  /** neue Löcher [x, y, r, …] in Reihenfolge */
  holes: number[];
  projectiles: ReplayProjectile[];
  events: ReplayEvent[];
  tracks: ReplayTrack[];
  duration: number;
  /** wer wen erledigt hat */
  kills: { killer: PlayerId; victim: PlayerId }[];
}

/** Wurfhand der Person (Weltkoordinaten) */
export function handPos(f: Fighter) {
  return { x: f.x + f.facing * 6, y: f.y - PHYS.handY };
}

/** Flugbahn ohne Kollisionen – für die Zielhilfe */
export function previewPath(origin: { x: number; y: number }, weapon: WeaponKind, angle: number, power: number, seconds: number): number[] {
  const w = WEAPONS[weapon];
  let { vx, vy } = launchVelocity(angle, power, w.speed);
  let x = origin.x;
  let y = origin.y;
  const out: number[] = [];
  const dt = 1 / 60;
  const ax = weapon === 'boomerang' ? -Math.sign(vx || 1) * 750 : 0;
  for (let t = 0; t < seconds; t += dt) {
    vx += ax * dt;
    vy += PHYS.gravity * w.gravity * dt;
    x += vx * dt;
    y += vy * dt;
    out.push(x, y);
  }
  return out;
}

interface Proj {
  kind: ProjKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  g: number;
  t0: number;
  age: number;
  rec: ReplayProjectile;
  alive: boolean;
  bounces: number;
  hit: Set<PlayerId>;
  drilling: number;
  split: boolean;
}

interface Body {
  id: PlayerId;
  f: Fighter;
  vx: number;
  vy: number;
  moving: boolean;
  track: ReplayTrack | null;
}

export function simulateShot(input: SimInput): SimResult {
  const { terrain } = input;
  const rand = rng(input.seed);
  const fighters: Record<PlayerId, Fighter> = {};
  for (const [id, f] of Object.entries(input.fighters)) fighters[id] = { ...f };
  const bodies: Body[] = Object.entries(fighters).map(([id, f]) => ({ id, f, vx: 0, vy: 0, moving: false, track: null }));
  const shooter = fighters[input.shooter]!;
  const events: ReplayEvent[] = [];
  const holes: number[] = [];
  const projectiles: ReplayProjectile[] = [];
  const tracks: ReplayTrack[] = [];
  const kills: { killer: PlayerId; victim: PlayerId }[] = [];
  const pending: Proj[] = [];
  const active: Proj[] = [];
  let t = 0;
  const water = input.water;
  const dt = PHYS.dt;
  const r1 = (v: number) => Math.round(v);

  // ------------------------------------------------------------------ Hilfen
  const spawn = (kind: ProjKind, x: number, y: number, vx: number, vy: number, delay = 0, g = 1, ax = 0) => {
    const rec: ReplayProjectile = { kind, t0: +(t + delay).toFixed(3), pts: [] };
    projectiles.push(rec);
    const p: Proj = { kind, x, y, vx, vy, ax, g, t0: t + delay, age: 0, rec, alive: true, bounces: 0, hit: new Set(), drilling: 0, split: false };
    if (delay > 0) pending.push(p);
    else active.push(p);
    return p;
  };
  const carve = (x: number, y: number, r: number) => {
    if (terrain.carve(x, y, r)) {
      holes.push(r1(x), r1(y), r1(r));
      events.push({ t, type: 'carve', x: r1(x), y: r1(y), r: r1(r) });
    }
  };
  const kill = (b: Body, cause: 'hp' | 'water', by: PlayerId | null) => {
    if (!b.f.alive) return;
    b.f.alive = false;
    b.f.hp = 0;
    b.moving = false;
    events.push({ t, type: 'death', id: b.id, cause });
    if (by && by !== b.id) kills.push({ killer: by, victim: b.id });
  };
  const damage = (b: Body, amount: number, head: boolean, x: number, y: number) => {
    if (!b.f.alive || amount <= 0) return 0;
    const dmg = Math.round(amount);
    b.f.hp = Math.max(0, b.f.hp - dmg);
    events.push({ t, type: 'hit', id: b.id, dmg, head, x: r1(x), y: r1(y) });
    if (b.f.hp <= 0) kill(b, 'hp', input.shooter);
    return dmg;
  };
  const push = (b: Body, vx: number, vy: number) => {
    if (!b.f.alive) return;
    b.vx = vx;
    b.vy = vy;
    b.moving = true;
    startTrack(b);
  };
  const startTrack = (b: Body) => {
    if (!b.track) {
      b.track = { id: b.id, t0: +t.toFixed(3), pts: [] };
      tracks.push(b.track);
    }
  };
  const explode = (x: number, y: number, r: number, dmg: number) => {
    events.push({ t, type: 'explode', x: r1(x), y: r1(y), r });
    carve(x, y, r);
    for (const b of bodies) {
      if (!b.f.alive) continue;
      const bx = b.f.x;
      const by = b.f.y - PHYS.bodyY;
      const d = Math.hypot(bx - x, by - y);
      const reach = r + PHYS.bodyR + 6;
      if (d >= reach) continue;
      const k = 1 - d / reach;
      damage(b, dmg * (0.35 + 0.65 * k), false, bx, by);
      const nx = d < 1 ? 0 : (bx - x) / d;
      const ny = d < 1 ? -1 : (by - y) / d;
      const sp = 160 + 420 * k;
      push(b, nx * sp, Math.min(-120, ny * sp - 180 * k));
    }
  };
  /** trifft das Geschoss eine Person? Gibt Person und ob Kopf zurück */
  const hitTest = (p: Proj): { b: Body; head: boolean } | null => {
    for (const b of bodies) {
      if (!b.f.alive || p.hit.has(b.id)) continue;
      if (b.id === input.shooter && (p.age < 0.3 || p.kind === 'boomerang')) continue;
      const hx = b.f.x;
      const hy = b.f.y - PHYS.headY;
      if (Math.hypot(p.x - hx, p.y - hy) < PHYS.headR + 5) return { b, head: true };
      if (Math.hypot(p.x - b.f.x, p.y - (b.f.y - PHYS.bodyY)) < PHYS.bodyR + 5) return { b, head: false };
    }
    return null;
  };
  const sharp = (b: Body, p: Proj, body: number, head: number, isHead: boolean) => {
    const dealt = damage(b, isHead ? head : body, isHead, p.x, p.y);
    push(b, Math.sign(p.vx || 1) * 140, -140);
    return dealt;
  };
  const bounce = (p: Proj, restitution: number) => {
    // zurück aus dem Gelände und an der Normalen spiegeln
    p.x -= p.vx * dt;
    p.y -= p.vy * dt;
    const n = terrain.normal(p.x, p.y);
    const dot = p.vx * n.nx + p.vy * n.ny;
    p.vx = (p.vx - 2 * dot * n.nx) * restitution;
    p.vy = (p.vy - 2 * dot * n.ny) * restitution;
    p.bounces++;
    events.push({ t, type: 'bounce', x: r1(p.x), y: r1(p.y) });
  };
  const teleportShooter = (x: number, y: number) => {
    const b = bodies.find((bb) => bb.id === input.shooter)!;
    if (!b.f.alive) return;
    // nach oben schieben, bis Platz ist
    let yy = y;
    for (let i = 0; i < 20 && terrain.solid(x, yy - 2); i++) yy -= 4;
    startTrack(b);
    b.f.x = x;
    b.f.y = yy;
    b.vx = 0;
    b.vy = 0;
    b.moving = true;
    events.push({ t, type: 'teleport', id: b.id });
  };

  // ------------------------------------------------------------------ Abwurf
  const w = WEAPONS[input.weapon];
  const hand = handPos(shooter);
  const v0 = launchVelocity(input.angle, input.power, w.speed);
  spawn(input.weapon, hand.x, hand.y, v0.vx, v0.vy, 0, w.gravity, input.weapon === 'boomerang' ? -Math.sign(v0.vx || 1) * 750 : 0);

  // ------------------------------------------------------------------ Geschoss trifft
  const impact = (p: Proj, target: { b: Body; head: boolean } | null) => {
    p.alive = false;
    const x = p.x;
    const y = p.y;
    switch (p.kind) {
      case 'arrow':
        if (target) sharp(target.b, p, 32, 58, target.head);
        break;
      case 'spike':
        if (target) sharp(target.b, p, 17, 28, target.head);
        break;
      case 'icicle':
        if (target) {
          sharp(target.b, p, 20, 32, target.head);
          if (target.b.f.alive) {
            target.b.f.frozen = true;
            events.push({ t, type: 'freeze', id: target.b.id });
          }
        }
        break;
      case 'bat':
        if (target) {
          const dealt = sharp(target.b, p, 28, 44, target.head);
          const me = bodies.find((b) => b.id === input.shooter)!;
          if (dealt && me.f.alive) {
            const heal = Math.min(dealt, 200 - me.f.hp);
            me.f.hp += heal;
            events.push({ t, type: 'heal', id: me.id, amount: heal });
          }
        }
        break;
      case 'star':
        if (target) {
          sharp(target.b, p, 24, 40, target.head);
          teleportShooter(target.b.f.x - Math.sign(p.vx || 1) * 34, target.b.f.y);
        } else teleportShooter(x, y);
        break;
      case 'bomb':
        explode(x, y, 62, 46);
        break;
      case 'rocket':
        explode(x, y, 54, 40);
        break;
      case 'bomblet':
        explode(x, y, 30, 18);
        break;
      case 'airbomb':
        explode(x, y, 46, 30);
        break;
      case 'anvil':
        if (target) damage(target.b, 52, target.head, x, y);
        explode(x, y, 36, 22);
        break;
      case 'drill':
        explode(x, y, 52, 40);
        break;
      case 'grenade':
        explode(x, y, 58, 44);
        break;
      case 'cluster':
        explode(x, y, 36, 24);
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i - 2) * 0.42 + (rand() - 0.5) * 0.2;
          const sp = 260 + rand() * 160;
          spawn('bomblet', x, y - 6, Math.cos(a) * sp, Math.sin(a) * sp, 0, 1);
        }
        break;
      case 'flare':
        events.push({ t, type: 'flare', x: r1(x), y: r1(y) });
        [-80, 0, 80].forEach((dx, i) => spawn('airbomb', x + dx, -40, 0, 380, 0.7 + i * 0.22, 1));
        break;
      default:
        break;
    }
  };

  // ------------------------------------------------------------------ Schleife
  let step = 0;
  let quietSince: number | null = null;
  while (t < PHYS.maxSimSeconds) {
    // verzögerte Geschosse starten
    for (let i = pending.length - 1; i >= 0; i--)
      if (pending[i]!.t0 <= t + 1e-9) {
        active.push(pending[i]!);
        pending.splice(i, 1);
      }

    for (const p of active) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.drilling > 0) {
        // Bohrer: geradeaus durchs Gelände
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.drilling -= dt;
        if (step % 3 === 0) carve(p.x, p.y, 13);
        const tgt = hitTest(p);
        if (tgt || p.drilling <= 0) impact(p, tgt);
      } else {
        p.vx += p.ax * dt;
        p.vy += PHYS.gravity * p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // Stachel-Trio teilt sich am höchsten Punkt
        if (p.kind === 'triple' && !p.split && p.vy > 0) {
          p.split = true;
          p.alive = false;
          for (const da of [-0.2, 0, 0.2]) {
            const c = Math.cos(da);
            const s = Math.sin(da);
            spawn('spike', p.x, p.y, p.vx * c - p.vy * s, p.vx * s + p.vy * c, 0, 1);
          }
          continue;
        }
        const tgt = hitTest(p);
        if (tgt) {
          if (p.kind === 'ball' || p.kind === 'boomerang') {
            p.hit.add(tgt.b.id);
            sharp(tgt.b, p, p.kind === 'ball' ? 18 : 26, p.kind === 'ball' ? 26 : 38, tgt.head);
            if (p.kind === 'ball') {
              p.vx = -p.vx * 0.7;
              p.vy = -Math.abs(p.vy) * 0.6;
            }
          } else if (p.kind === 'grenade') {
            p.vx = -p.vx * 0.4;
            p.vy = -Math.abs(p.vy) * 0.3;
          } else {
            impact(p, tgt);
          }
        } else if (terrain.solid(p.x, p.y)) {
          if (p.kind === 'grenade') bounce(p, 0.5);
          else if (p.kind === 'ball') {
            bounce(p, 0.82);
            p.hit.clear();
            if (p.bounces >= 6) p.alive = false;
          } else if (p.kind === 'drill') {
            const sp = Math.hypot(p.vx, p.vy) || 1;
            p.vx = (p.vx / sp) * 380;
            p.vy = (p.vy / sp) * 380;
            p.drilling = 0.5;
          } else impact(p, null);
        }
        if (p.alive && p.kind === 'grenade' && p.age >= 2.4) impact(p, null);
        if (p.alive && p.kind === 'boomerang' && p.age > 0.7) {
          // zurück bei der werfenden Person?
          const s = -Math.sign(p.ax);
          const back = p.vx * s < 0 && (p.x - shooter.x) * s <= 12;
          if (back || p.age > 4.5) p.alive = false;
        }
      }
      if (!p.alive) continue;
      if (p.y > water) {
        p.alive = false;
        events.push({ t, type: 'splash', x: r1(p.x), y: r1(water) });
      } else if (p.x < -300 || p.x > WORLD.w + 300 || p.age > 9) {
        p.alive = false;
      }
    }
    // Aufzeichnung der Geschosse (60 Hz)
    if (step % 2 === 0) for (const p of active) if (p.alive || p.rec.pts.length === 0) p.rec.pts.push(r1(p.x), r1(p.y));

    // ---------------------------------------------------------------- Körper
    for (const b of bodies) {
      if (!b.f.alive) continue;
      if (!b.moving) {
        const f = b.f;
        if (!terrain.solid(f.x, f.y + 2) && !terrain.solid(f.x - 6, f.y + 2) && !terrain.solid(f.x + 6, f.y + 2)) {
          b.moving = true;
          b.vx = 0;
          b.vy = 0;
          startTrack(b);
        } else continue;
      }
      b.vy += PHYS.gravity * dt;
      const nx = b.f.x + b.vx * dt;
      const ny = b.f.y + b.vy * dt;
      // Wand?
      if (terrain.solid(nx, ny - PHYS.bodyY) && !terrain.solid(b.f.x, b.f.y - PHYS.bodyY)) {
        b.vx = -b.vx * 0.3;
      } else b.f.x = nx;
      if (b.vy < 0 && terrain.solid(b.f.x, ny - PHYS.headY - 8)) b.vy = 0;
      else b.f.y = ny;
      if (b.vy >= 0 && terrain.solid(b.f.x, b.f.y)) {
        // auf den Boden stellen
        let lift = 0;
        while (terrain.solid(b.f.x, b.f.y - 1) && lift < 24) {
          b.f.y -= 2;
          lift += 2;
        }
        const fall = b.vy;
        b.vx *= 0.2;
        if (Math.abs(b.vx) < 30) {
          b.moving = false;
          b.vx = 0;
          b.vy = 0;
          const dmg = fall > PHYS.fallSafe ? Math.round((fall - PHYS.fallSafe) / 18) : 0;
          events.push({ t, type: 'land', id: b.id, dmg });
          if (dmg) damage(b, dmg, false, b.f.x, b.f.y);
        } else b.vy = 0;
      }
      if (b.f.y > water) {
        events.push({ t, type: 'splash', x: r1(b.f.x), y: r1(water) });
        kill(b, 'water', input.shooter);
      }
    }
    if (step % 4 === 0) for (const b of bodies) if (b.track) b.track.pts.push(r1(b.f.x), r1(b.f.y));

    // fertig, wenn alles ruht
    const busy = pending.length > 0 || active.some((p) => p.alive) || bodies.some((b) => b.moving && b.f.alive);
    if (!busy) {
      quietSince ??= t;
      if (t - quietSince > 0.05) break;
    } else quietSince = null;
    t += dt;
    step++;
  }
  // letzte Position in jede Spur
  for (const b of bodies) if (b.track) b.track.pts.push(r1(b.f.x), r1(b.f.y));
  for (const f of Object.values(fighters)) {
    f.x = Math.round(f.x);
    f.y = Math.round(f.y);
  }
  return { fighters, holes, projectiles, events, tracks, duration: +(t + 0.9).toFixed(2), kills };
}
