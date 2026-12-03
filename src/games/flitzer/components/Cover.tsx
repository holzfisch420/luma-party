import type { CoverProps } from '../../game-types';

/** Kachel: ein gekritzeltes Kart springt über einen Hügel, dahinter die Zielflagge */
export function FlitzerCover({ focused }: CoverProps) {
  return (
    <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" className="size-full" role="img" aria-label="Hügelflitzer">
      <defs>
        <linearGradient id="flz-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0ea5e9" />
          <stop offset="1" stopColor="#bae6fd" />
        </linearGradient>
        <pattern id="flz-check" width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill="#fff" />
          <rect width="4" height="4" fill="#111827" />
          <rect x="4" y="4" width="4" height="4" fill="#111827" />
        </pattern>
      </defs>
      <rect width="200" height="200" fill="url(#flz-sky)" />
      <circle cx="160" cy="38" r="16" fill="#fef9c3" />
      <path d="M0 140 Q40 110 80 130 T160 120 T200 115 V200 H0 Z" fill="#15803d" opacity="0.45" />
      <path d="M0 168 Q50 120 100 150 Q140 172 200 140 V200 H0 Z" fill="#92400e" />
      <path d="M0 168 Q50 120 100 150 Q140 172 200 140" stroke="#22c55e" strokeWidth="7" fill="none" strokeLinejoin="round" />
      {/* Zielflagge */}
      <line x1="176" y1="142" x2="176" y2="92" stroke="#e5e7eb" strokeWidth="3" />
      <rect x="176" y="92" width="22" height="15" fill="url(#flz-check)" />
      {/* Kart im Sprung */}
      <g style={{ transition: 'transform 0.5s cubic-bezier(.3,1.6,.5,1)', transform: focused ? 'translate(4px,-14px) rotate(-8deg)' : 'none', transformOrigin: '82px 104px' }}>
        <path d="M48 112 L50 96 L72 92 L84 74 L108 74 L118 92 L130 96 L130 112 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" />
        <path d="M88 80 L104 80 L110 92 L86 92 Z" fill="#7dd3fc" stroke="#0f172a" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="62" cy="116" r="11" fill="#111827" />
        <circle cx="62" cy="116" r="5" fill="#facc15" />
        <circle cx="116" cy="116" r="11" fill="#111827" />
        <circle cx="116" cy="116" r="5" fill="#facc15" />
        {focused && <path d="M46 102 Q24 96 8 104 Q24 108 46 108 Z" fill="#fb923c" opacity="0.9" />}
      </g>
      <text x="100" y="190" textAnchor="middle" fontFamily="Nunito, sans-serif" fontWeight="900" fontSize="17" fill="#fff" stroke="#0f172a" strokeWidth="4" paintOrder="stroke">
        Hügelflitzer
      </text>
    </svg>
  );
}
