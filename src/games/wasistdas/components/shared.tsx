import { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../../../app/session/session-store';
import { REVEAL_LABELS, type RevealMode } from '../game-config';
import type { PublicPicture } from '../types';

export const COLORS = { bg: '#140f2e', panel: '#221a4a', neon: '#f472b6', gold: '#facc15', violet: '#8b5cf6', cyan: '#22d3ee' };
export const CHOICE_COLORS = ['#f43f5e', '#3b82f6', '#f59e0b', '#10b981'];

export function modeLabel(mode: RevealMode): string {
  return REVEAL_LABELS[mode].label;
}

/** Fortschritt der Enthüllung 0 … 1 aus Serverzeit (flüssig per requestAnimationFrame) */
export function useRevealProgress(startsAt: number, endsAt: number, active: boolean): number {
  const offset = useSession((s) => s.clockOffset);
  const calc = () => Math.min(1, Math.max(0, (Date.now() + offset - startsAt) / Math.max(1, endsAt - startsAt)));
  const [p, setP] = useState(calc);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      if (t - last > 33) {
        last = t;
        setP(calc());
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [startsAt, endsAt, offset, active]);
  return active ? p : calc();
}

/** kleiner, stabiler Zufallsgenerator aus dem Runden-Seed */
function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const ease = (x: number) => x * x;

/** Das Bild in der gewählten Enthüllung. `progress` 0 = kaum erkennbar, 1 = vollständig. */
export function MysteryPicture({ picture, mode, progress, size }: { picture: PublicPicture; mode: RevealMode; progress: number; size: string }) {
  // Cover und Fotos sind echte Bilder (Fotos quadratisch zugeschnitten)
  const poster = picture.kind !== 'emoji';
  const p = progress;
  const r = useMemo(() => rng(picture.seed + 7), [picture.seed]);
  const focus = useMemo(() => ({ x: 20 + r() * 60, y: 20 + r() * 60 }), [r]);
  const box = { width: picture.kind === 'poster' ? `calc(${size} * 0.68)` : size, height: size };

  let filter = '';
  let transform = '';
  if (mode === 'blur') filter = `blur(${(Math.pow(1 - p, 1.4) * (poster ? 34 : 60)).toFixed(1)}px)`;
  if (mode === 'zoom') transform = `scale(${(1 + ease(1 - p) * (poster ? 9 : 12)).toFixed(3)})`;
  if (mode === 'silhouette') {
    const light = Math.max(0, (p - 0.65) / 0.35);
    filter = poster ? `grayscale(1) contrast(${(6 - light * 5).toFixed(2)}) brightness(${(0.5 + light * 0.5).toFixed(2)}) blur(${((1 - light) * 3).toFixed(1)}px)` : `brightness(${light.toFixed(2)})`;
  }

  const content = poster ? (
    <img src={picture.src} alt="" draggable={false} className="size-full select-none object-cover" style={{ filter, transform, transformOrigin: `${focus.x}% ${focus.y}%` }} />
  ) : (
    <div className="grid size-full select-none place-items-center leading-none" style={{ fontSize: `calc(${size} * 0.78)`, filter, transform, transformOrigin: `${focus.x}% ${focus.y}%` }}>
      {picture.src}
    </div>
  );

  return (
    <div className="relative overflow-hidden rounded-[3vh]" style={{ ...box, background: poster ? '#000' : 'radial-gradient(circle at 50% 40%, #fff, #e9e3ff)' }}>
      {mode === 'pixel' && p < 0.97 ? <Pixelated picture={picture} progress={p} /> : content}
      {mode === 'tiles' && p < 1 && <Tiles seed={picture.seed} progress={p} />}
      {mode === 'spotlight' && p < 1 && <Spotlight seed={picture.seed} progress={p} />}
    </div>
  );
}

/** Pixel: klein zeichnen, gross ohne Glättung hochskalieren */
function Pixelated({ picture, progress }: { picture: PublicPicture; progress: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const img = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    if (picture.kind === 'emoji') return;
    const i = new Image();
    i.onload = () => setLoaded((n) => n + 1);
    i.src = picture.src;
    img.current = i;
  }, [picture.src, picture.kind]);
  const blocks = Math.round(5 + ease(progress) * 55);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const W = 480;
    const H = picture.kind === 'poster' ? 706 : 480;
    const photo = picture.kind === 'photo';
    c.width = W;
    c.height = H;
    const bw = blocks;
    const bh = Math.max(1, Math.round((blocks * H) / W));
    const small = document.createElement('canvas');
    small.width = bw;
    small.height = bh;
    const s = small.getContext('2d')!;
    if (picture.kind !== 'emoji') {
      const im = img.current;
      if (im?.complete && im.naturalWidth) {
        if (photo) {
          // wie object-cover: mittig quadratisch zuschneiden
          const side = Math.min(im.naturalWidth, im.naturalHeight);
          s.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, bw, bh);
        } else s.drawImage(im, 0, 0, bw, bh);
      }
    } else {
      s.fillStyle = '#f4f0ff';
      s.fillRect(0, 0, bw, bh);
      s.textAlign = 'center';
      s.textBaseline = 'middle';
      s.font = `${bh * 0.8}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      s.fillText(picture.src, bw / 2, bh / 2 + bh * 0.05);
    }
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, W, H);
  }, [blocks, picture.src, picture.kind, loaded]);
  return <canvas ref={ref} className="size-full" style={{ imageRendering: 'pixelated' }} />;
}

/** Kacheln: decken sich in zufälliger Reihenfolge auf */
function Tiles({ seed, progress }: { seed: number; progress: number }) {
  const N = 6;
  const order = useMemo(() => {
    const r = rng(seed + 3);
    const ids = Array.from({ length: N * N }, (_, i) => i);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    }
    const rank: number[] = [];
    ids.forEach((id, k) => (rank[id] = k));
    return rank;
  }, [seed]);
  // die letzten Kacheln fallen erst ganz am Schluss
  const open = Math.floor(Math.pow(progress, 1.3) * N * N);
  return (
    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${N}, 1fr)` }}>
      {order.map((rank, i) => (
        <div
          key={i}
          className="border border-white/10 transition-all duration-500"
          style={{
            background: `linear-gradient(135deg, ${i % 2 ? '#6d28d9' : '#7c3aed'}, ${(i + Math.floor(i / N)) % 2 ? '#db2777' : '#be185d'})`,
            opacity: rank < open ? 0 : 1,
            transform: rank < open ? 'scale(0.6) rotate(12deg)' : 'none',
          }}
        />
      ))}
    </div>
  );
}

/** Taschenlampe: Lichtkegel wandert umher und wird grösser */
function Spotlight({ seed, progress }: { seed: number; progress: number }) {
  const r = rng(seed + 11);
  const a = 1 + Math.floor(r() * 3);
  const b = 2 + Math.floor(r() * 3);
  const t = progress * 9 + r() * 6;
  const x = 50 + Math.sin(t * a) * 32 * (1 - progress);
  const y = 50 + Math.cos(t * b) * 32 * (1 - progress);
  const rad = 13 + ease(progress) * 75;
  const mask = `radial-gradient(circle at ${x}% ${y}%, transparent ${rad}%, black ${rad + 6}%)`;
  return <div className="absolute inset-0 bg-[#05030f]" style={{ WebkitMaskImage: mask, maskImage: mask }} />;
}
