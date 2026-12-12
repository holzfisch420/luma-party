import type { TitleScreenProps } from '../../game-types';
import { AblegeTitle } from '../../ablegen/components/AblegeTitle';
import type { FbCard } from '../rules';
import { farbblitzTheme } from './theme';

const SAMPLE: FbCard[] = [{ id: 's1', color: 'r', value: '7' }, { id: 's2', color: 'b', value: 'rev' }, { id: 's3', color: null, value: 'plus4' }, { id: 's4', color: 'g', value: 'skip' }, { id: 's5', color: 'y', value: '3' }, { id: 's6', color: 'r', value: 'swirl' }, { id: 's7', color: null, value: 'wild' }, { id: 's8', color: 'b', value: 'plus2' }];

export function FarbblitzTitleScreen(props: TitleScreenProps) {
  return <AblegeTitle {...props} theme={farbblitzTheme} sample={SAMPLE} />;
}
