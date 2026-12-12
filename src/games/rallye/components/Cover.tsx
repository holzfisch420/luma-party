import type { CoverProps } from '../../game-types';

/** Kachel: Strecke von oben mit Kurve, Randsteinen, Wasser und drei Autos */
export function RallyeCover({ focused }: CoverProps) {
  const car = (x: number, y: number, r: number, c: string) => (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <rect x="-11" y="-6.5" width="22" height="13" rx="4.5" fill="rgba(0,0,0,0.25)" transform="translate(2 3)" />
      <rect x="-11" y="-6.5" width="22" height="13" rx="4.5" fill={c} stroke="rgba(0,0,0,0.4)" strokeWidth="1" />
      <rect x="1.5" y="-5" width="5" height="10" rx="2" fill="#1b2a41" />
      <rect x="-8" y="-4.5" width="3" height="9" rx="1.5" fill="#1b2a41" />
    </g>
  );
  return (
    <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" className="size-full" role="img" aria-label="Mini-Rallye">
      <defs>
        <pattern id="ry-grass" width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="20" height="20" fill="#7ccf52" />
          <rect width="10" height="10" fill="#72c449" />
          <rect x="10" y="10" width="10" height="10" fill="#72c449" />
        </pattern>
        <pattern id="ry-curb" width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="#fff" />
          <rect width="5" height="10" fill="#e63946" />
        </pattern>
      </defs>
      <rect width="200" height="200" fill="url(#ry-grass)" />
      <rect x="118" y="118" width="60" height="50" rx="18" fill="#2f8fdc" />
      <path d="M135 140 q6 -5 12 0 t12 0" stroke="#fff" strokeOpacity="0.6" strokeWidth="2.5" fill="none" />
      {/* Strecke */}
      <path d="M-10 150 H80 a40 40 0 0 0 40 -40 V40 a20 20 0 0 1 20 -20 H210" fill="none" stroke="url(#ry-curb)" strokeWidth="50" />
      <path d="M-10 150 H80 a40 40 0 0 0 40 -40 V40 a20 20 0 0 1 20 -20 H210" fill="none" stroke="#4a4e5a" strokeWidth="40" />
      <path d="M-10 150 H80 a40 40 0 0 0 40 -40 V40 a20 20 0 0 1 20 -20 H210" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="8 8" />
      {/* Start */}
      <g transform="translate(40 130)">
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <rect x="0" y={i * 8} width="5" height="4" fill={i % 2 ? '#111' : '#fff'} />
            <rect x="0" y={i * 8 + 4} width="5" height="4" fill={i % 2 ? '#fff' : '#111'} />
            <rect x="5" y={i * 8} width="5" height="4" fill={i % 2 ? '#fff' : '#111'} />
            <rect x="5" y={i * 8 + 4} width="5" height="4" fill={i % 2 ? '#111' : '#fff'} />
          </g>
        ))}
      </g>
      {/* Deko */}
      <circle cx="30" cy="40" r="14" fill="#2d8a34" />
      <circle cx="40" cy="34" r="11" fill="#45b549" />
      <circle cx="170" cy="70" r="9" fill="#9aa0a6" />
      <circle cx="60" cy="90" r="6" fill="#ff70a6" />
      <circle cx="66" cy="96" r="5" fill="#ffd23f" />
      {car(focused ? 100 : 86, 150, 0, '#ef233c')}
      {car(120, focused ? 70 : 82, -90, '#3a86ff')}
      {car(focused ? 172 : 162, 20, 0, '#ffbe0b')}
      {/* Booster-Pfeile */}
      <path d="M150 14 l6 6 l-6 6 M158 14 l6 6 l-6 6" stroke="#ff9f1c" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={focused ? 1 : 0.6} />
    </svg>
  );
}
