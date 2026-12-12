import type { HostViewProps } from '../../../game-types';
import { AblegeHost } from '../../../ablegen/components/AblegeHost';
import type { AblegePublic } from '../../../ablegen/types';
import type { FbCard } from '../../rules';
import { farbblitzTheme } from '../theme';

export function FarbblitzHostView({ room, state }: HostViewProps<AblegePublic<FbCard>>) {
  return <AblegeHost room={room} pub={state.public} theme={farbblitzTheme} />;
}
