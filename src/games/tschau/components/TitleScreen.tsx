import type { TitleScreenProps } from '../../game-types';
import { AblegeTitle } from '../../ablegen/components/AblegeTitle';
import type { JassCard } from '../rules';
import { tschauTheme } from './theme';

const SAMPLE: JassCard[] = [{ id: 's1', suit: 'rosen', rank: 'A' }, { id: 's2', suit: 'schellen', rank: 'U' }, { id: 's3', suit: 'eicheln', rank: '7' }, { id: 's4', suit: 'schilten', rank: 'K' }, { id: 's5', suit: 'rosen', rank: '10' }, { id: 's6', suit: 'eicheln', rank: 'O' }, { id: 's7', suit: 'schellen', rank: '9' }, { id: 's8', suit: 'schilten', rank: '8' }];

export function TschauTitleScreen(props: TitleScreenProps) {
  return <AblegeTitle {...props} theme={tschauTheme} sample={SAMPLE} />;
}
