import type { CoverProps } from '../../game-types';

/** Kachel: verschwommenes Bild in einem Neon-Rahmen, beim Fokus wird es scharf */
export function WasCover({ focused }: CoverProps) {
  return (
    <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" className="size-full" role="img" aria-label="Was ist das?">
      <defs>
        <radialGradient id="wid-bg" cx="50%" cy="30%" r="80%">
          <stop offset="0" stopColor="#6d28d9" />
          <stop offset="1" stopColor="#1d1b4b" />
        </radialGradient>
        <linearGradient id="wid-frame" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f472b6" />
          <stop offset="0.5" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
        <filter id="wid-blur">
          <feGaussianBlur stdDeviation={focused ? 0 : 7} />
        </filter>
        <clipPath id="wid-clip">
          <rect x="46" y="46" width="108" height="108" rx="20" />
        </clipPath>
      </defs>
      <rect width="200" height="200" fill="url(#wid-bg)" />
      <rect x="38" y="38" width="124" height="124" rx="26" fill="url(#wid-frame)" />
      <rect x="46" y="46" width="108" height="108" rx="20" fill="#f4f0ff" />
      <g clipPath="url(#wid-clip)">
        <text x="100" y="106" textAnchor="middle" dominantBaseline="middle" fontSize="78" filter="url(#wid-blur)">
          🦒
        </text>
      </g>
      <text x="166" y="48" textAnchor="middle" fontSize="44" fontWeight="900" fill="#facc15" fontFamily="Nunito, sans-serif" style={{ filter: 'drop-shadow(0 0 6px #f472b6)' }}>
        ?
      </text>
    </svg>
  );
}
