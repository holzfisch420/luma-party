import type { PlayerViewProps } from '../../../game-types';
import { AblegePhone } from '../../../ablegen/components/AblegePhone';
import type { AblegePrivate, AblegePublic } from '../../../ablegen/types';
import type { FbCard } from '../../rules';
import { farbblitzTheme } from '../theme';

export function FarbblitzController(props: PlayerViewProps<AblegePublic<FbCard>, AblegePrivate<FbCard>>) {
  return <AblegePhone {...props} theme={farbblitzTheme} />;
}
