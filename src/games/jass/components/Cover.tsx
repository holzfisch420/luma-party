import type { CoverProps } from '../../game-types';
import { JassCardView } from '../../tschau/components/JassCards';
import type { JassCard } from '../core';
import { TEAM_BG } from './ModeIcon';

const CARDS: JassCard[] = [
  { id: 'a', suit: 'eicheln', rank: '9' },
  { id: 'b', suit: 'rosen', rank: 'U' },
  { id: 'c', suit: 'schellen', rank: 'A' },
  { id: 'd', suit: 'schilten', rank: 'K' },
];

export function JassCover({ focused }: CoverProps) {
  return (
    <div className="relative grid size-full place-items-center overflow-hidden" style={{ background: TEAM_BG, containerType: 'size' }}>
      <div className="absolute inset-[7%] rounded-[8%] border-[1.2cqw] border-dashed border-[#f2c230]/40" />
      {CARDS.map((c, i) => (
        <div key={c.id} className="absolute transition-transform duration-500" style={{ transform: `rotate(${(i - 1.5) * (focused ? 20 : 12)}deg) translateY(${focused ? -5 : 0}%)`, transformOrigin: '50% 130%' }}>
          <JassCardView card={c} w="30cqw" />
        </div>
      ))}
    </div>
  );
}
