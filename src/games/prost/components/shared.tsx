import type { RoomSnapshot } from '../../../shared/types/room';

export const PROST_BG = 'radial-gradient(ellipse at 50% 30%, #7209b7 0%, #3a0ca3 45%, #10002b 100%)';
const RANK = ['', '', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'];

/** einfache Spielkarte für „Höher oder Tiefer“ (2–14) */
export function HiloCard({ value, w, back }: { value: number | null; w: string; back?: boolean }) {
  const red = (value ?? 0) % 2 === 0;
  const suit = value === null ? '' : ['♠', '♥', '♣', '♦'][value % 4]!;
  const col = suit === '♥' || suit === '♦' ? '#e63946' : '#1b1b2f';
  void red;
  return (
    <div className="relative grid select-none place-items-center font-black" style={{ width: w, height: `calc(${w} * 1.45)`, borderRadius: `calc(${w} * 0.09)`, background: back ? 'repeating-linear-gradient(45deg,#7209b7 0 8%,#560bad 8% 16%)' : 'linear-gradient(160deg,#ffffff,#f1f1f6)', border: `calc(${w} * 0.04) solid #fff`, boxShadow: `0 calc(${w} * 0.05) calc(${w} * 0.12) rgba(0,0,0,.5)` }}>
      {back || value === null ? (
        <span style={{ fontSize: `calc(${w} * 0.5)`, color: '#ffd166' }}>?</span>
      ) : (
        <>
          <span className="absolute" style={{ left: `calc(${w} * 0.08)`, top: `calc(${w} * 0.05)`, fontSize: `calc(${w} * 0.2)`, color: col }}>
            {RANK[value]}
          </span>
          <span style={{ fontSize: `calc(${w} * 0.5)`, color: col, lineHeight: 1 }}>{RANK[value]}</span>
          <span className="absolute" style={{ right: `calc(${w} * 0.08)`, bottom: `calc(${w} * 0.05)`, fontSize: `calc(${w} * 0.24)`, color: col }}>
            {suit}
          </span>
        </>
      )}
    </div>
  );
}

export const pname = (room: RoomSnapshot, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? '?';
export const pl = (room: RoomSnapshot, id: string | null | undefined) => room.players.find((p) => p.id === id);
