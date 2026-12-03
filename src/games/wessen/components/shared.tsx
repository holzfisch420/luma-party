import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

/** Dunkelkammer: Rotlicht, Wäscheleine, Polaroids */
export const COLORS = { bg: '#140404', red: '#dc2626', glow: '#ef4444', paper: '#f6f1e7', ink: '#2b1d14', amber: '#fde68a', line: '#a8a29e' };

/** Hintergrund mit Rotlicht-Lampe oben und leichtem Flackern */
export function Darkroom({ children, lamp = true }: { children: ReactNode; lamp?: boolean }) {
  return (
    <div className="absolute inset-0 overflow-hidden text-[#fde2e2]" style={{ background: `radial-gradient(ellipse at 50% -10%, #6b0f0f 0%, #2a0707 38%, ${COLORS.bg} 75%)` }}>
      {lamp && (
        <motion.div
          className="pointer-events-none absolute left-1/2 top-[-18vh] h-[60vh] w-[70vw] -translate-x-1/2 rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(239,68,68,0.45), transparent 65%)' }}
          animate={{ opacity: [0.85, 1, 0.8, 1] }}
          transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      {/* Filmkorn */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.09] mix-blend-overlay"
        style={{ backgroundImage: 'repeating-radial-gradient(circle at 17% 32%, #fff 0 1px, transparent 1px 3px), repeating-radial-gradient(circle at 73% 61%, #fff 0 1px, transparent 1px 4px)' }}
      />
      {children}
    </div>
  );
}

/** Wäscheklammer aus Holz */
export function Clothespin({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 20 46" className={className} style={style} aria-hidden>
      <rect x="2" y="0" width="16" height="46" rx="3" fill="#c08a52" />
      <rect x="2" y="0" width="7.5" height="46" rx="3" fill="#a87440" />
      <rect x="1" y="17" width="18" height="6" rx="1.5" fill="#94a3b8" />
    </svg>
  );
}

/**
 * Polaroid mit Foto. `develop` 0…1: 0 = frisch belichtet (fast weiss/milchig), 1 = fertig entwickelt.
 * `caption` erscheint handschriftlich im unteren Rand.
 */
export function Polaroid({
  src,
  develop = 1,
  caption,
  width,
  rotate = 0,
  pin = true,
  children,
}: {
  src?: string;
  children?: ReactNode;
  develop?: number;
  caption?: ReactNode;
  width: string;
  rotate?: number;
  pin?: boolean;
}) {
  const d = Math.max(0, Math.min(1, develop));
  const filter = `sepia(${(1 - d) * 0.9}) brightness(${1 + (1 - d) * 1.6}) contrast(${0.5 + d * 0.5}) saturate(${0.2 + d * 0.8})`;
  return (
    <div className="relative" style={{ width, transform: `rotate(${rotate}deg)` }}>
      {pin && <Clothespin className="absolute left-1/2 top-[-6%] z-10 w-[9%] -translate-x-1/2" />}
      <div className="rounded-[3px] p-[5%] pb-[19%] shadow-[0_18px_40px_rgba(0,0,0,0.6)]" style={{ background: COLORS.paper }}>
        <div className="relative aspect-square overflow-hidden bg-[#1c1917]">
          {src ? (
            <img src={src} alt="" draggable={false} className="size-full select-none object-cover" style={{ filter }} />
          ) : (
            <div className="size-full" style={{ filter }}>
              {children}
            </div>
          )}
          {/* milchige Schicht der Sofortbildchemie */}
          <div className="pointer-events-none absolute inset-0" style={{ background: '#d6d3c4', opacity: Math.max(0, 0.9 - d * 1.1) }} />
        </div>
        <div className="absolute inset-x-[5%] bottom-0 flex h-[19%] items-center justify-center font-hand leading-none" style={{ color: COLORS.ink, fontSize: `calc(${width} * 0.085)` }}>
          {caption}
        </div>
      </div>
    </div>
  );
}
