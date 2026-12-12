/**
 * Farbblitz-Karten: kräftige Farbe, weiße Raute in der Mitte, Blitz-Rücken.
 */
import { FB_COLOR_HEX, type FbCard, type FbValue } from '../rules';

const L = (w: string, k: number) => `calc(${w} * ${k})`;

function Symbol({ v, w, color }: { v: FbValue; w: string; color: string }) {
  const size = L(w, 0.42);
  switch (v) {
    case 'skip':
      return (
        <svg viewBox="-12 -12 24 24" style={{ width: size, height: size }}>
          <circle r="9" fill="none" stroke={color} strokeWidth="3.2" />
          <line x1="-6.5" y1="6.5" x2="6.5" y2="-6.5" stroke={color} strokeWidth="3.2" />
        </svg>
      );
    case 'rev':
      return (
        <svg viewBox="-12 -12 24 24" style={{ width: size, height: size }}>
          <path d="M-8 -3 L6 -3 M2 -8 L7 -3 L2 2" fill="none" stroke={color} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8 4 L-6 4 M-2 -1 L-7 4 L-2 9" fill="none" stroke={color} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'swirl':
      return (
        <svg viewBox="-12 -12 24 24" style={{ width: size, height: size }}>
          <path d="M0 0 C2 -2 4 0 3 2 C1 5 -4 4 -5 0 C-6 -5 0 -8 4 -6 C8 -4 9 2 7 6" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'plus2':
      return <span style={{ color, fontSize: L(w, 0.36) }}>+2</span>;
    case 'plus4':
      return <span style={{ color: '#fff', fontSize: L(w, 0.36) }}>+4</span>;
    case 'wild':
      return (
        <svg viewBox="-12 -12 24 24" style={{ width: size, height: size }}>
          <path d="M0 -10 L10 0 L0 0 Z" fill={FB_COLOR_HEX.r} />
          <path d="M10 0 L0 10 L0 0 Z" fill={FB_COLOR_HEX.b} />
          <path d="M0 10 L-10 0 L0 0 Z" fill={FB_COLOR_HEX.g} />
          <path d="M-10 0 L0 -10 L0 0 Z" fill={FB_COLOR_HEX.y} />
        </svg>
      );
    default:
      return <span style={{ color, fontSize: L(w, 0.46) }}>{v}</span>;
  }
}

const corner = (v: FbValue) => ({ skip: '⊘', rev: '⇄', plus2: '+2', plus4: '+4', wild: '★', swirl: '@' })[v as 'skip'] ?? v;

export function FbCardView({ card, w, dim }: { card: FbCard; w: string; dim?: boolean }) {
  const wild = card.color === null;
  const color = wild ? '#1b1b2f' : FB_COLOR_HEX[card.color!];
  return (
    <div
      className="relative select-none overflow-hidden font-black leading-none"
      style={{
        width: w,
        height: L(w, 1.5),
        borderRadius: L(w, 0.12),
        background: wild ? 'conic-gradient(from 45deg,#ff3b5c,#ffc21a,#17c964,#2f7bff,#ff3b5c)' : color,
        border: `${L(w, 0.045)} solid #fff`,
        boxShadow: `0 ${L(w, 0.03)} ${L(w, 0.08)} rgba(0,0,0,0.45), inset 0 0 0 ${L(w, 0.015)} rgba(0,0,0,0.25)`,
        filter: dim ? 'brightness(0.55) saturate(0.6)' : undefined,
      }}
    >
      {/* Glanz */}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.35), transparent 40%, transparent 70%, rgba(0,0,0,0.18))' }} />
      {/* Blitz-Muster */}
      <svg viewBox="0 0 20 30" className="absolute inset-0 size-full opacity-15" preserveAspectRatio="none">
        <path d="M12 0 L4 16 L10 16 L6 30 L17 11 L11 11 L15 0 Z" fill="#fff" />
      </svg>
      {/* Raute */}
      <div className="absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center" style={{ width: L(w, 0.78), height: L(w, 0.78) }}>
        <div className="absolute inset-0 rotate-45 rounded-[18%]" style={{ background: wild ? '#1b1b2f' : '#fff', boxShadow: `inset 0 0 0 ${L(w, 0.02)} rgba(0,0,0,0.15)` }} />
        <div className="relative grid place-items-center" style={{ textShadow: wild ? 'none' : '0.04em 0.04em 0 rgba(0,0,0,0.25)' }}>
          <Symbol v={card.value} w={w} color={color} />
        </div>
      </div>
      <span className="absolute text-white" style={{ left: L(w, 0.08), top: L(w, 0.06), fontSize: L(w, 0.19), textShadow: '0.06em 0.06em 0 rgba(0,0,0,0.35)' }}>
        {corner(card.value)}
      </span>
      <span className="absolute rotate-180 text-white" style={{ right: L(w, 0.08), bottom: L(w, 0.06), fontSize: L(w, 0.19), textShadow: '0.06em 0.06em 0 rgba(0,0,0,0.35)' }}>
        {corner(card.value)}
      </span>
    </div>
  );
}

export function FbBack({ w }: { w: string }) {
  return (
    <div
      className="relative grid select-none place-items-center overflow-hidden"
      style={{ width: w, height: L(w, 1.5), borderRadius: L(w, 0.12), background: 'radial-gradient(circle at 50% 40%, #3a2a8f, #120a3a)', border: `${L(w, 0.045)} solid #fff`, boxShadow: `0 ${L(w, 0.03)} ${L(w, 0.08)} rgba(0,0,0,0.45)` }}
    >
      <svg viewBox="0 0 20 30" style={{ width: L(w, 0.6) }}>
        <path d="M12 1 L4 16 L10 16 L6 29 L17 11 L11 11 L15 1 Z" fill="#ffc21a" stroke="#ff3b5c" strokeWidth="1" />
      </svg>
    </div>
  );
}
