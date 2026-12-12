/**
 * Schweizer Jasskarten (Schellen, Rosen, Schilten, Eicheln) – eigene, schlichte Zeichnung.
 * Auch vom Jass-Spiel benutzt.
 */
import type { JassCard, Rank, Suit } from '../rules';

const L = (w: string, k: number) => `calc(${w} * ${k})`;

export function SuitIcon({ suit, size }: { suit: Suit; size: string }) {
  const s = { width: size, height: size };
  switch (suit) {
    case 'schellen':
      return (
        <svg viewBox="-12 -12 24 24" style={s}>
          <circle r="9.5" fill="#f2c230" stroke="#5a3b05" strokeWidth="1.4" />
          <path d="M-9.3 -1.5 H9.3 M-9.3 1.8 H9.3" stroke="#c0392b" strokeWidth="2.2" />
          <circle cy="5.2" r="1.6" fill="#5a3b05" />
          <path d="M0 5.2 V9" stroke="#5a3b05" strokeWidth="1.2" />
          <circle cx="-3" cy="-5" r="2" fill="#fff6c8" opacity="0.8" />
        </svg>
      );
    case 'rosen':
      return (
        <svg viewBox="-12 -12 24 24" style={s}>
          {[0, 1, 2, 3, 4].map((i) => (
            <ellipse key={i} cx="0" cy="-5.6" rx="4.6" ry="5.6" fill="#d6293e" stroke="#6b0f1a" strokeWidth="1" transform={`rotate(${i * 72})`} />
          ))}
          <circle r="4" fill="#fff4e0" stroke="#6b0f1a" strokeWidth="0.8" />
          <circle r="1.8" fill="#f2c230" />
        </svg>
      );
    case 'schilten':
      return (
        <svg viewBox="-12 -12 24 24" style={s}>
          <path d="M-9 -10 H9 V1 C9 6 4 9 0 11 C-4 9 -9 6 -9 1 Z" fill="#f2c230" stroke="#3b2a05" strokeWidth="1.4" />
          <path d="M-9 -4 H9 V2 H-9 Z" fill="#c0392b" />
          <path d="M-2 -10 H2 V10 H-2 Z" fill="#1b1b2f" opacity="0.85" />
        </svg>
      );
    case 'eicheln':
      return (
        <svg viewBox="-12 -12 24 24" style={s}>
          <ellipse cx="0" cy="3.5" rx="6" ry="7.5" fill="#c98a3c" stroke="#4a2c0a" strokeWidth="1.3" />
          <path d="M-7.5 -1.5 C-7.5 -8 7.5 -8 7.5 -1.5 Z" fill="#6b8e23" stroke="#2f3f0a" strokeWidth="1.3" />
          <path d="M-5 -3 H5 M-6 -1.5 H6" stroke="#2f3f0a" strokeWidth="0.7" />
          <path d="M0 -7.5 V-11" stroke="#4a2c0a" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="-2.2" cy="3" rx="1.4" ry="3" fill="#f0c58a" opacity="0.6" />
        </svg>
      );
  }
}

const PIPS: Record<string, [number, number][]> = {
  '6': [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  '7': [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  '8': [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]],
  '9': [[-1, -1], [1, -1], [-1, -0.33], [1, -0.33], [0, 0], [-1, 0.33], [1, 0.33], [-1, 1], [1, 1]],
};

const FACE: Partial<Record<Rank, { label: string; deco: string }>> = {
  U: { label: 'UNDER', deco: '🧑‍🌾' },
  O: { label: 'OBER', deco: '💂' },
  K: { label: 'KÖNIG', deco: '👑' },
};

export function JassCardView({ card, w, dim }: { card: JassCard; w: string; dim?: boolean }) {
  const { suit, rank } = card;
  const pips = PIPS[rank];
  const face = FACE[rank];
  return (
    <div
      className="relative select-none overflow-hidden font-black leading-none text-[#2b1d0e]"
      style={{
        width: w,
        height: L(w, 1.55),
        borderRadius: L(w, 0.08),
        background: 'linear-gradient(160deg,#fffaf0,#f3e6c8)',
        border: `${L(w, 0.025)} solid #3b2a12`,
        boxShadow: `0 ${L(w, 0.03)} ${L(w, 0.08)} rgba(0,0,0,0.45), inset 0 0 0 ${L(w, 0.035)} #fffaf0, inset 0 0 0 ${L(w, 0.045)} #b8892d`,
        filter: dim ? 'brightness(0.55) saturate(0.5)' : undefined,
      }}
    >
      <div className="absolute flex flex-col items-center" style={{ left: L(w, 0.07), top: L(w, 0.07), gap: L(w, 0.02) }}>
        <span style={{ fontSize: L(w, 0.17) }}>{rank}</span>
        <SuitIcon suit={suit} size={L(w, 0.14)} />
      </div>
      <div className="absolute flex rotate-180 flex-col items-center" style={{ right: L(w, 0.07), bottom: L(w, 0.07), gap: L(w, 0.02) }}>
        <span style={{ fontSize: L(w, 0.17) }}>{rank}</span>
        <SuitIcon suit={suit} size={L(w, 0.14)} />
      </div>
      <div className="absolute inset-0 grid place-items-center">
        {pips ? (
          <div className="relative" style={{ width: L(w, 0.5), height: L(w, 0.9) }}>
            {pips.map(([x, y], i) => (
              <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${50 + x * 42}%`, top: `${50 + y * 42}%` }}>
                <SuitIcon suit={suit} size={L(w, 0.24)} />
              </div>
            ))}
          </div>
        ) : rank === '10' ? (
          <div className="flex flex-col items-center" style={{ gap: L(w, 0.04) }}>
            <svg viewBox="0 0 30 40" style={{ width: L(w, 0.5) }}>
              <path d="M5 2 V38" stroke="#5a3b05" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M6 4 H27 L22 12 L27 20 H6 Z" fill="#c0392b" stroke="#5a1212" strokeWidth="1.2" />
              <circle cx="5" cy="2.5" r="2" fill="#f2c230" />
            </svg>
            <SuitIcon suit={suit} size={L(w, 0.26)} />
          </div>
        ) : face ? (
          <div className="flex flex-col items-center" style={{ gap: L(w, 0.03) }}>
            <span style={{ fontSize: L(w, 0.36) }}>{face.deco}</span>
            <SuitIcon suit={suit} size={L(w, 0.32)} />
            <span className="rounded-sm bg-[#7a1f1f] text-[#fff4d6]" style={{ fontSize: L(w, 0.1), padding: `${L(w, 0.015)} ${L(w, 0.05)}` }}>
              {face.label}
            </span>
          </div>
        ) : (
          <div className="grid place-items-center rounded-full" style={{ width: L(w, 0.74), height: L(w, 0.74), background: 'radial-gradient(circle,#fff8e1,#f1d48a)', border: `${L(w, 0.02)} solid #b8892d` }}>
            <SuitIcon suit={suit} size={L(w, 0.5)} />
          </div>
        )}
      </div>
    </div>
  );
}

export function JassBack({ w }: { w: string }) {
  return (
    <div
      className="relative select-none overflow-hidden"
      style={{
        width: w,
        height: L(w, 1.55),
        borderRadius: L(w, 0.08),
        background: 'repeating-linear-gradient(45deg,#7a1f1f 0 6%,#a83232 6% 12%)',
        border: `${L(w, 0.04)} solid #fffaf0`,
        boxShadow: `0 ${L(w, 0.03)} ${L(w, 0.08)} rgba(0,0,0,0.45)`,
      }}
    >
      <div className="absolute inset-[18%] grid place-items-center rounded-full bg-[#fffaf0]/90">
        <svg viewBox="-10 -10 20 20" style={{ width: '70%' }}>
          <path d="M-3 -8 H3 V-3 H8 V3 H3 V8 H-3 V3 H-8 V-3 H-3 Z" fill="#d52b1e" />
        </svg>
      </div>
    </div>
  );
}
