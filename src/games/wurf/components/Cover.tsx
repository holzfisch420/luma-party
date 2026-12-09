import type { CoverProps } from '../../game-types';

/** Kachel: zwei Hügel, Bombe im Bogen mit Punktebahn, Explosion */
export function WurfCover({ focused }: CoverProps) {
  const dots = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return { x: 42 + t * 110, y: 118 - Math.sin(t * Math.PI) * 78, r: 4 - t * 1.8 };
  });
  return (
    <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" className="size-full" role="img" aria-label="Wurfgewitter">
      <defs>
        <linearGradient id="wg-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff9e5e" />
          <stop offset="0.6" stopColor="#ffd29d" />
          <stop offset="1" stopColor="#8ecae6" />
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill="url(#wg-sky)" />
      <circle cx="160" cy="40" r="20" fill="#fff3c4" opacity="0.85" />
      <path d="M0 140 Q 40 115 80 140 L 80 200 L 0 200 Z" fill="#6ab04c" stroke="#3e8e41" strokeWidth="3" />
      <path d="M120 150 Q 160 125 200 145 L 200 200 L 120 200 Z" fill="#6ab04c" stroke="#3e8e41" strokeWidth="3" />
      {/* Krater */}
      <circle cx="160" cy="146" r="14" fill="url(#wg-sky)" />
      <rect y="180" width="200" height="20" fill="#1e88c8" />
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#fff" opacity={1 - i * 0.08} />
      ))}
      {/* Explosion */}
      <g transform={`translate(160 140) scale(${focused ? 1.15 : 1})`}>
        <path d="M0 -26 L7 -10 L24 -14 L13 0 L26 12 L8 10 L4 26 L-5 11 L-22 18 L-12 2 L-26 -10 L-8 -9 Z" fill="#ffd166" stroke="#fb8500" strokeWidth="3" strokeLinejoin="round" />
        <circle r="7" fill="#fff3c4" />
      </g>
      {/* Bombe */}
      <g transform="translate(110 46) rotate(-20)">
        <circle r="13" fill="#212529" stroke="#000" strokeWidth="2" />
        <circle cx="-4" cy="-4" r="3.5" fill="#fff" opacity="0.5" />
        <path d="M8 -9 q6 -8 12 -5" stroke="#d4a373" strokeWidth="3" fill="none" />
        <circle cx="20" cy="-14" r="3.5" fill="#ffd60a" />
      </g>
      {/* Werferin (Kopf + Kapuze) */}
      <g transform="translate(40 128)">
        <ellipse cx="0" cy="-12" rx="11" ry="11" fill="#2d6a4f" stroke="#1b1b2f" strokeWidth="2.5" />
        <circle cx="0" cy="-30" r="10" fill="#f2c9a0" stroke="#1b1b2f" strokeWidth="2.5" />
        <path d="M-11 -24 q-2 -20 14 -18 q8 2 8 8 q-8 -5 -16 1 z" fill="#2d6a4f" stroke="#1b1b2f" strokeWidth="2" />
        <circle cx="4" cy="-31" r="1.6" fill="#1b1b2f" />
        <path d="M2 -18 l14 -12" stroke="#1b1b2f" strokeWidth="6" strokeLinecap="round" />
      </g>
      <text x="100" y="26" textAnchor="middle" fontSize="20" fontFamily="Bangers, Impact, sans-serif" fill="#fff3c4" stroke="#023047" strokeWidth="1.5" letterSpacing="1">
        WURFGEWITTER
      </text>
    </svg>
  );
}
