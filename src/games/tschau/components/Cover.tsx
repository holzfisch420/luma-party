import type { CoverProps } from '../../game-types';
import type { JassCard } from '../rules';
import { tschauTheme } from './theme';

const CARDS: JassCard[] = [{ id: 's1', suit: 'rosen', rank: 'A' }, { id: 's2', suit: 'schellen', rank: 'U' }, { id: 's3', suit: 'eicheln', rank: '7' }, { id: 's4', suit: 'schilten', rank: 'K' }, { id: 's5', suit: 'rosen', rank: '10' }, { id: 's6', suit: 'eicheln', rank: 'O' }, { id: 's7', suit: 'schellen', rank: '9' }, { id: 's8', suit: 'schilten', rank: '8' }].slice(0, 3) as JassCard[];

export function TschauCover({ focused }: CoverProps) {
  const T = tschauTheme;
  return (
    <div className="relative grid size-full place-items-center overflow-hidden" style={{ background: T.background, containerType: "size" }}>
      {CARDS.map((c, i) => (
        <div key={c.id} className="absolute transition-transform duration-500" style={{ transform: `rotate(${(i - 1) * (focused ? 22 : 14)}deg) translateY(${focused ? -4 : 0}%)`, transformOrigin: '50% 120%' }}>
          <T.Card card={c} w="34cqw" />
        </div>
      ))}
    </div>
  );
}
