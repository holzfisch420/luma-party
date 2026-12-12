/**
 * Effekt-Ebene für den Fernseher: Funken, Konfetti, Schockwellen, Emoji-Regen, Blitz und Wackeln.
 * Koordinaten in Anteilen des Bildschirms (0..1), damit die Spiele nicht in Pixeln denken müssen.
 *
 *   const fx = useRef<FxApi>(null);
 *   <FxCanvas ref={fx} />
 *   fx.current?.burst(0.5, 0.5, { colors: ['#f00'] });
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

type Kind = 'spark' | 'confetti' | 'emoji' | 'ring' | 'flash' | 'star' | 'smoke';

interface P {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  drag: number;
  life: number;
  max: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  text?: string;
}

export interface BurstOpts {
  colors?: string[];
  count?: number;
  /** Geschwindigkeit in Bildschirmhöhen pro Sekunde */
  speed?: number;
  size?: number;
  kind?: 'spark' | 'confetti' | 'star' | 'smoke';
  gravity?: number;
  /** Richtung (Bogenmaß) und Streuung; ohne Angabe rundum */
  angle?: number;
  spread?: number;
}

export interface FxApi {
  burst(x: number, y: number, opts?: BurstOpts): void;
  /** Schockwelle */
  ring(x: number, y: number, color?: string, size?: number): void;
  /** Bildschirm aufblitzen lassen */
  flash(color?: string, strength?: number): void;
  /** Bildschirm wackeln (Pixel) */
  shake(px: number): void;
  /** Konfetti von oben */
  confettiRain(seconds?: number, colors?: string[]): void;
  /** Emojis von oben oder aus einem Punkt */
  emojiRain(emoji: string | string[], count?: number): void;
  emojiBurst(x: number, y: number, emoji: string | string[], count?: number): void;
  /** Feuerwerk: mehrere Raketen nacheinander */
  fireworks(count?: number, colors?: string[]): void;
}

const DEF = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#c77dff', '#ffffff'];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]!;

export const FxCanvas = forwardRef<FxApi, { className?: string; shakeTarget?: React.RefObject<HTMLElement | null> }>(function FxCanvas({ className, shakeTarget }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const parts = useRef<P[]>([]);
  const flashState = useRef<{ color: string; a: number }>({ color: '#fff', a: 0 });
  const shakeAmt = useRef(0);
  const pending = useRef<{ at: number; fn: () => void }[]>([]);

  const add = (p: Partial<P> & { x: number; y: number }) => {
    if (parts.current.length > 1600) return;
    parts.current.push({ kind: 'spark', vx: 0, vy: 0, g: 0, drag: 0, life: 1, max: 1, size: 6, color: '#fff', rot: 0, vr: 0, ...p } as P);
  };

  const api: FxApi = {
    burst(x, y, o = {}) {
      const n = o.count ?? 40;
      const colors = o.colors ?? DEF;
      for (let i = 0; i < n; i++) {
        const a = o.angle !== undefined ? o.angle + (Math.random() - 0.5) * (o.spread ?? 1) : Math.random() * Math.PI * 2;
        const s = (o.speed ?? 0.9) * (0.35 + Math.random() * 0.8);
        const kind = o.kind ?? 'spark';
        const life = kind === 'smoke' ? 1.2 : kind === 'confetti' ? 2.2 + Math.random() : 0.6 + Math.random() * 0.6;
        add({ kind, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: o.gravity ?? (kind === 'confetti' ? 0.9 : kind === 'smoke' ? -0.1 : 0.6), drag: kind === 'confetti' ? 1.6 : 0.8, life, max: life, size: (o.size ?? 1) * (kind === 'smoke' ? 30 : kind === 'star' ? 14 : 7) * (0.6 + Math.random() * 0.7), color: pick(colors), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 });
      }
    },
    ring(x, y, color = '#ffffff', size = 0.45) {
      add({ kind: 'ring', x, y, life: 0.7, max: 0.7, size, color });
    },
    flash(color = '#ffffff', strength = 0.7) {
      flashState.current = { color, a: strength };
    },
    shake(px) {
      shakeAmt.current = Math.min(40, shakeAmt.current + px);
    },
    confettiRain(seconds = 3, colors = DEF) {
      const n = Math.round(seconds * 70);
      const now = performance.now();
      for (let i = 0; i < n; i++)
        pending.current.push({
          at: now + (i / n) * seconds * 1000,
          fn: () => add({ kind: 'confetti', x: Math.random(), y: -0.05, vx: (Math.random() - 0.5) * 0.2, vy: 0.15 + Math.random() * 0.2, g: 0.25, drag: 0.6, life: 5, max: 5, size: 7 + Math.random() * 6, color: pick(colors), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12 }),
        });
    },
    emojiRain(emoji, count = 30) {
      const list = Array.isArray(emoji) ? emoji : [emoji];
      const now = performance.now();
      for (let i = 0; i < count; i++)
        pending.current.push({ at: now + i * 70, fn: () => add({ kind: 'emoji', text: pick(list), x: Math.random(), y: -0.08, vx: (Math.random() - 0.5) * 0.1, vy: 0.2 + Math.random() * 0.25, g: 0.5, drag: 0.2, life: 4, max: 4, size: 40 + Math.random() * 40, rot: Math.random() - 0.5, vr: (Math.random() - 0.5) * 4 }) });
    },
    emojiBurst(x, y, emoji, count = 14) {
      const list = Array.isArray(emoji) ? emoji : [emoji];
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
        const s = 0.5 + Math.random() * 0.7;
        add({ kind: 'emoji', text: pick(list), x, y, vx: Math.cos(a) * s * 0.6, vy: Math.sin(a) * s, g: 1.4, drag: 0.4, life: 1.8, max: 1.8, size: 36 + Math.random() * 30, rot: 0, vr: (Math.random() - 0.5) * 8 });
      }
    },
    fireworks(count = 6, colors = DEF) {
      const now = performance.now();
      for (let i = 0; i < count; i++) {
        const x = 0.15 + Math.random() * 0.7;
        const y = 0.15 + Math.random() * 0.35;
        const c = pick(colors);
        pending.current.push({
          at: now + i * 380,
          fn: () => {
            api.burst(x, y, { colors: [c, '#ffffff'], count: 70, speed: 0.7, gravity: 0.35 });
            api.ring(x, y, c, 0.25);
          },
        });
      }
    },
  };
  useImperativeHandle(ref, () => api);

  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    let last = performance.now();
    const loop = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.round(c.clientWidth * dpr);
      const H = Math.round(c.clientHeight * dpr);
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
      // verzögerte Effekte
      if (pending.current.length) {
        const due = pending.current.filter((p) => p.at <= now);
        if (due.length) {
          pending.current = pending.current.filter((p) => p.at > now);
          due.forEach((d) => d.fn());
        }
      }
      ctx.clearRect(0, 0, W, H);
      // Wackeln auf das Ziel-Element
      shakeAmt.current = Math.max(0, shakeAmt.current - dt * 60);
      const el = shakeTarget?.current;
      if (el) el.style.transform = shakeAmt.current > 0.5 ? `translate(${(Math.random() - 0.5) * shakeAmt.current}px, ${(Math.random() - 0.5) * shakeAmt.current}px)` : '';
      const ps = parts.current;
      for (const p of ps) {
        p.life -= dt;
        p.vx *= 1 - Math.min(1, p.drag * dt);
        p.vy *= 1 - Math.min(1, p.drag * dt);
        p.vy += p.g * dt;
        p.x += p.vx * dt * (H / W);
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        const a = Math.max(0, Math.min(1, p.life / p.max));
        const x = p.x * W;
        const y = p.y * H;
        const s = p.size * dpr;
        switch (p.kind) {
          case 'ring': {
            const r = (1 - a) * p.size * H;
            ctx.strokeStyle = p.color;
            ctx.globalAlpha = a;
            ctx.lineWidth = 14 * a * dpr + 2;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.stroke();
            break;
          }
          case 'confetti':
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(p.rot);
            ctx.globalAlpha = Math.min(1, a * 3);
            ctx.fillStyle = p.color;
            ctx.fillRect(-s, -s * 0.4 * Math.abs(Math.cos(p.rot * 1.7)), s * 2, s * 0.8 * Math.abs(Math.cos(p.rot * 1.7)) + 1);
            ctx.restore();
            break;
          case 'emoji':
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(p.rot);
            ctx.globalAlpha = Math.min(1, a * 3);
            ctx.font = `${s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.text ?? '✨', 0, 0);
            ctx.restore();
            break;
          case 'star': {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(p.rot);
            ctx.globalAlpha = a;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            for (let i = 0; i < 10; i++) {
              const r = i % 2 ? s * 0.4 : s;
              ctx.lineTo(Math.cos((i / 10) * Math.PI * 2) * r, Math.sin((i / 10) * Math.PI * 2) * r);
            }
            ctx.fill();
            ctx.restore();
            break;
          }
          case 'smoke':
            ctx.globalAlpha = a * 0.35;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(x, y, s * (1.8 - a), 0, Math.PI * 2);
            ctx.fill();
            break;
          default:
            ctx.globalAlpha = a;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(x, y, s * (0.4 + a * 0.6), 0, Math.PI * 2);
            ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      parts.current = ps.filter((p) => p.life > 0 && p.y < 1.3);
      const f = flashState.current;
      if (f.a > 0.01) {
        ctx.globalAlpha = f.a;
        ctx.fillStyle = f.color;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
        f.a *= Math.exp(-dt * 6);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      if (shakeTarget?.current) shakeTarget.current.style.transform = '';
    };
  }, [shakeTarget]);

  return <canvas ref={canvas} className={className ?? 'pointer-events-none absolute inset-0 z-30 size-full'} />;
});
