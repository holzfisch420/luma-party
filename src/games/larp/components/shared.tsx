import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { PlayerAvatar } from '../../../components/lobby/PlayerAvatar';
import { useSession } from '../../../app/session/session-store';
import type { RoomSnapshot } from '../../../shared/types/room';

export const LETTERS = 'ABCDEFGHIJKLMNOP';

/** Farben: Nachtlila, Neonpink, Pappkronen-Gold */
export const LARP = {
  night: '#12061f',
  purple: '#7b2cbf',
  pink: '#ff4fd8',
  gold: '#ffd60a',
  cardboard: '#d9a55b',
  cyan: '#4cc9f0',
} as const;

export function nameOf(room: RoomSnapshot, id: string | null | undefined) {
  return room.players.find((p) => p.id === id)?.name ?? '?';
}

export function Avatar({ room, id, size = 'md' }: { room: RoomSnapshot; id: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' }) {
  const p = room.players.find((x) => x.id === id);
  return <PlayerAvatar name={p?.name ?? '?'} color={p?.avatarColor ?? LARP.pink} avatar={p?.avatar} size={size} dimmed={p ? !p.isConnected : true} />;
}

/** Aura hübsch: 1500 → „1.500“ */
export function aura(n: number) {
  return n.toLocaleString('de-DE');
}

/** Frage mit leuchtender Lücke, optional mit eingesetzter Antwort */
export function Question({ text, fill, className = '' }: { text: string; fill?: string; className?: string }) {
  const [a, b = ''] = text.split('___');
  return (
    <span className={className}>
      {a}
      <span className={`mx-1 inline-block -rotate-1 rounded-lg px-3 ${fill ? 'bg-[#ffd60a] text-[#2a0f45]' : 'bg-[#ff4fd8] tracking-[0.2em] text-white shadow-[0_0_24px_#ff4fd8aa]'}`}>{fill ?? '____'}</span>
      {b}
    </span>
  );
}

/** Sekunden seit einem Zeitpunkt der Server-Uhr, ~10× pro Sekunde aktualisiert */
export function useElapsed(since: number | null | undefined) {
  const offset = useSession((s) => s.clockOffset);
  const calc = () => (since ? (Date.now() + offset - since) / 1000 : 0);
  const [t, setT] = useState(calc);
  useEffect(() => {
    if (!since) return;
    setT(calc());
    const id = setInterval(() => setT(calc()), 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [since, offset]);
  return t;
}

export type MeisterMood = 'talk' | 'smug' | 'shock' | 'hype';

/**
 * Meister Larp: Kapuzenumhang, Pappkrone mit Klebeband, Schaumstoffschwert, Sonnenbrille.
 * „talk“ bewegt den Mund, „hype“ reckt das Schwert, „shock“ macht große Augen.
 */
export function MeisterLarp({ mood = 'smug', className = '' }: { mood?: MeisterMood; className?: string }) {
  const talking = mood === 'talk' || mood === 'hype';
  return (
    <svg viewBox="0 0 220 260" className={className} role="img" aria-label="Meister Larp">
      <defs>
        <linearGradient id="ml-cloak" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a189a" />
          <stop offset="1" stopColor="#240046" />
        </linearGradient>
        <linearGradient id="ml-crown" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2c879" />
          <stop offset="1" stopColor="#c98f3e" />
        </linearGradient>
        <linearGradient id="ml-blade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#bde0fe" />
          <stop offset="1" stopColor="#8ecae6" />
        </linearGradient>
      </defs>
      {/* Schaumstoffschwert (hinter dem Körper) */}
      <motion.g
        style={{ originX: '170px', originY: '200px' }}
        animate={mood === 'hype' ? { rotate: [-25, -40, -25] } : { rotate: [0, -4, 0] }}
        transition={{ duration: mood === 'hype' ? 0.5 : 2.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        <rect x="163" y="60" width="16" height="130" rx="8" fill="url(#ml-blade)" stroke="#1d3557" strokeWidth="3" />
        <path d="M163 70 q8 -18 16 0" fill="#bde0fe" stroke="#1d3557" strokeWidth="3" />
        <rect x="150" y="186" width="42" height="10" rx="5" fill="#adb5bd" stroke="#1d3557" strokeWidth="3" />
        <rect x="164" y="194" width="14" height="30" rx="3" fill="#6c757d" stroke="#1d3557" strokeWidth="3" />
        <path d="M164 202 h14 M164 210 h14 M164 218 h14" stroke="#adb5bd" strokeWidth="2.5" />
      </motion.g>
      {/* Umhang/Körper */}
      <path d="M40 258 q6 -110 70 -122 q64 12 70 122 z" fill="url(#ml-cloak)" stroke="#10002b" strokeWidth="4" />
      <path d="M110 140 l-16 118 M110 140 l16 118" stroke="#ffd60a" strokeWidth="3" opacity="0.7" />
      <circle cx="110" cy="150" r="7" fill="#ffd60a" stroke="#7a5c00" strokeWidth="2" />
      {/* Arm mit Schwert */}
      <path d="M150 200 q14 -6 22 -2" stroke="#3c096c" strokeWidth="16" strokeLinecap="round" fill="none" />
      <circle cx="171" cy="202" r="9" fill="#ffcfa3" stroke="#10002b" strokeWidth="3" />
      {/* Kapuze */}
      <path d="M52 132 q-4 -86 58 -98 q62 12 58 98 q-26 18 -58 18 q-32 0 -58 -18 z" fill="#3c096c" stroke="#10002b" strokeWidth="4" />
      {/* Gesicht */}
      <ellipse cx="110" cy="104" rx="38" ry="40" fill="#ffcfa3" stroke="#10002b" strokeWidth="3.5" />
      {/* Sonnenbrille */}
      {mood === 'shock' ? (
        <g>
          <circle cx="94" cy="98" r="11" fill="#fff" stroke="#10002b" strokeWidth="3" />
          <circle cx="126" cy="98" r="11" fill="#fff" stroke="#10002b" strokeWidth="3" />
          <circle cx="94" cy="98" r="4" fill="#10002b" />
          <circle cx="126" cy="98" r="4" fill="#10002b" />
        </g>
      ) : (
        <g>
          <path d="M76 92 h68" stroke="#10002b" strokeWidth="4" />
          <path d="M78 92 h28 q-2 16 -14 16 q-12 0 -14 -16 z M114 92 h28 q-2 16 -14 16 q-12 0 -14 -16 z" fill="#10002b" />
          <path d="M84 96 l8 -3 M120 96 l8 -3" stroke="#ff4fd8" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
      {/* Mund */}
      {talking ? (
        <motion.ellipse cx="110" cy="124" rx="11" fill="#6a040f" stroke="#10002b" strokeWidth="3" animate={{ ry: [2, 8, 3, 7, 2] }} transition={{ duration: 0.45, repeat: Infinity }} />
      ) : mood === 'shock' ? (
        <ellipse cx="110" cy="126" rx="8" ry="10" fill="#6a040f" stroke="#10002b" strokeWidth="3" />
      ) : (
        <path d="M96 122 q16 10 28 -4" stroke="#10002b" strokeWidth="4" strokeLinecap="round" fill="none" />
      )}
      {/* Spitzbart */}
      <path d="M100 136 q10 18 20 0 q-10 6 -20 0 z" fill="#7f5539" stroke="#10002b" strokeWidth="2.5" />
      {/* Pappkrone mit Klebeband */}
      <motion.g animate={{ rotate: [-6, -3, -6] }} transition={{ duration: 3, repeat: Infinity }} style={{ originX: '110px', originY: '60px' }}>
        <path d="M70 66 l4 -34 l14 18 l10 -26 l12 24 l12 -24 l10 26 l14 -18 l4 34 z" fill="url(#ml-crown)" stroke="#7a4f12" strokeWidth="3.5" strokeLinejoin="round" />
        <rect x="74" y="54" width="72" height="12" fill="#c98f3e" stroke="#7a4f12" strokeWidth="2.5" />
        <rect x="102" y="40" width="20" height="9" fill="#e9ecef" opacity="0.85" transform="rotate(12 112 44)" />
        <circle cx="88" cy="60" r="3.5" fill="#ff4fd8" />
        <circle cx="110" cy="60" r="3.5" fill="#4cc9f0" />
        <circle cx="132" cy="60" r="3.5" fill="#80ffdb" />
      </motion.g>
    </svg>
  );
}

/** Ringlicht hinter Meister Larp – wie beim Streamen */
export function RingLight({ className = '' }: { className?: string }) {
  return (
    <div className={`pointer-events-none rounded-full ${className}`} style={{ boxShadow: '0 0 0 14px #fff8, 0 0 60px 18px #ff4fd8aa, inset 0 0 50px #fff6' }} />
  );
}
