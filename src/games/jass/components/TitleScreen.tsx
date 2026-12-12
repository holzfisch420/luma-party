import type { TitleScreenProps } from '../../game-types';
import { AblegeTitle } from '../../ablegen/components/AblegeTitle';
import type { JassCard } from '../core';
import { jassTitleTheme } from './theme';

const SAMPLE: JassCard[] = [
  { id: 's1', suit: 'rosen', rank: 'U' },
  { id: 's2', suit: 'rosen', rank: '9' },
  { id: 's3', suit: 'eicheln', rank: 'A' },
  { id: 's4', suit: 'schellen', rank: 'K' },
  { id: 's5', suit: 'schellen', rank: 'O' },
  { id: 's6', suit: 'schilten', rank: '10' },
  { id: 's7', suit: 'eicheln', rank: '6' },
  { id: 's8', suit: 'schilten', rank: 'A' },
];

export function JassTitleScreen(props: TitleScreenProps) {
  return <AblegeTitle {...props} theme={jassTitleTheme} sample={SAMPLE} />;
}
