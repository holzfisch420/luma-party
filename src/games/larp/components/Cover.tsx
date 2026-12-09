import type { CoverProps } from '../../game-types';

/** Kachel: Meister Larp mit Pappkrone vor Ringlicht, Neon-Schriftzug */
export function LarpCover({ focused }: CoverProps) {
  return (
    <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" className="size-full" role="img" aria-label="Larpmaxxer">
      <defs>
        <radialGradient id="lm-bg" cx="50%" cy="35%" r="75%">
          <stop offset="0" stopColor="#9d4edd" />
          <stop offset="0.6" stopColor="#3c096c" />
          <stop offset="1" stopColor="#10002b" />
        </radialGradient>
        <filter id="lm-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <rect width="200" height="200" fill="url(#lm-bg)" />
      {/* Ringlicht */}
      <circle cx="100" cy="84" r="58" fill="none" stroke="#ff4fd8" strokeWidth="10" filter="url(#lm-glow)" opacity="0.9" />
      <circle cx="100" cy="84" r="58" fill="none" stroke="#fff" strokeWidth="5" opacity="0.85" />
      {/* Schwert */}
      <g transform={`rotate(${focused ? -28 : -14} 150 150)`}>
        <rect x="144" y="40" width="12" height="100" rx="6" fill="#bde0fe" stroke="#1d3557" strokeWidth="2.5" />
        <rect x="134" y="138" width="32" height="8" rx="4" fill="#adb5bd" stroke="#1d3557" strokeWidth="2.5" />
        <rect x="145" y="144" width="10" height="20" rx="2" fill="#6c757d" stroke="#1d3557" strokeWidth="2.5" />
      </g>
      {/* Umhang + Kapuze */}
      <path d="M48 200 q4 -66 52 -76 q48 10 52 76 z" fill="#5a189a" stroke="#10002b" strokeWidth="3" />
      <path d="M62 120 q-4 -64 38 -72 q42 8 38 72 q-18 12 -38 12 q-20 0 -38 -12 z" fill="#3c096c" stroke="#10002b" strokeWidth="3" />
      <ellipse cx="100" cy="98" rx="26" ry="28" fill="#ffcfa3" stroke="#10002b" strokeWidth="2.5" />
      <path d="M78 92 h44" stroke="#10002b" strokeWidth="3" />
      <path d="M80 92 h18 q-1 11 -9 11 q-8 0 -9 -11 z M102 92 h18 q-1 11 -9 11 q-8 0 -9 -11 z" fill="#10002b" />
      <path d="M90 112 q10 7 20 -3" stroke="#10002b" strokeWidth="3" strokeLinecap="round" fill="none" />
      {/* Pappkrone */}
      <g transform="rotate(-7 100 64)">
        <path d="M72 70 l3 -24 l10 12 l8 -18 l7 16 l7 -16 l8 18 l10 -12 l3 24 z" fill="#e9b765" stroke="#7a4f12" strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="95" y="50" width="14" height="6" fill="#e9ecef" opacity="0.85" transform="rotate(12 102 53)" />
      </g>
      {/* Schriftzug */}
      <g transform="rotate(-5 100 176)">
        <rect x="18" y="160" width="164" height="30" rx="8" fill="#ffd60a" stroke="#10002b" strokeWidth="3" />
        <text x="100" y="183" textAnchor="middle" fontSize="22" fontWeight="900" fill="#2a0f45" fontFamily="Bangers, Impact, sans-serif" letterSpacing="1.5">
          LARPMAXXER
        </text>
      </g>
      <g fontFamily="Nunito, sans-serif" fontWeight="900" fontSize="10">
        <rect x="8" y="14" width="56" height="17" rx="8.5" fill="#ffffff22" />
        <text x="36" y="26" textAnchor="middle" fill="#fff">+1000 Aura</text>
        <rect x="140" y="16" width="34" height="15" rx="4" fill="#ff0050" />
        <text x="157" y="27" textAnchor="middle" fill="#fff">LIVE</text>
      </g>
    </svg>
  );
}
