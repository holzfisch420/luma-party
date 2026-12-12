import type { CoverProps } from '../../game-types';
import type { FbCard } from '../rules';
import { farbblitzTheme } from './theme';

const CARDS: FbCard[] = [{ id: 's1', color: 'r', value: '7' }, { id: 's2', color: 'b', value: 'rev' }, { id: 's3', color: null, value: 'plus4' }, { id: 's4', color: 'g', value: 'skip' }, { id: 's5', color: 'y', value: '3' }, { id: 's6', color: 'r', value: 'swirl' }, { id: 's7', color: null, value: 'wild' }, { id: 's8', color: 'b', value: 'plus2' }].slice(0, 3) as FbCard[];

export function FarbblitzCover({ focused }: CoverProps) {
  const T = farbblitzTheme;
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
