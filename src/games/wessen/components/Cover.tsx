import type { CoverProps } from '../../game-types';

/** Kachel: zwei Polaroids an der Leine im Rotlicht, das vordere „entwickelt“ sich beim Fokus */
export function WessenCover({ focused }: CoverProps) {
  return (
    <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" className="size-full" role="img" aria-label="Wessen Foto?">
      <defs>
        <radialGradient id="wes-bg" cx="50%" cy="0%" r="95%">
          <stop offset="0" stopColor="#991b1b" />
          <stop offset="0.55" stopColor="#3b0a0a" />
          <stop offset="1" stopColor="#140404" />
        </radialGradient>
        <linearGradient id="wes-pic" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="0.62" stopColor="#bae6fd" />
          <stop offset="0.63" stopColor="#fcd34d" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill="url(#wes-bg)" />
      <path d="M-5 40 Q100 62 205 40" stroke="#a8a29e" strokeWidth="2" fill="none" />
      {/* hinteres Polaroid */}
      <g transform="rotate(-9 58 98)">
        <rect x="22" y="52" width="72" height="88" rx="3" fill="#e7e2d6" />
        <rect x="28" y="58" width="60" height="60" fill="#44403c" />
        <circle cx="58" cy="84" r="14" fill="#78716c" />
        <rect x="52" y="44" width="10" height="20" rx="2" fill="#a87440" />
      </g>
      {/* vorderes Polaroid */}
      <g transform="rotate(6 128 110)">
        <rect x="86" y="56" width="84" height="104" rx="3" fill="#f6f1e7" />
        <rect x="93" y="63" width="70" height="70" fill="url(#wes-pic)" />
        <circle cx="146" cy="80" r="8" fill="#fde047" />
        <path d="M93 133 L112 108 L126 122 L140 104 L163 133 Z" fill="#15803d" />
        <rect x="93" y="63" width="70" height="70" fill="#d6d3c4" opacity={focused ? 0 : 0.82} style={{ transition: 'opacity 0.8s' }} />
        <text x="128" y="151" textAnchor="middle" fontFamily="Caveat, cursive" fontSize="15" fill="#2b1d14">
          von … ?
        </text>
        <rect x="123" y="47" width="10" height="20" rx="2" fill="#c08a52" />
      </g>
    </svg>
  );
}
