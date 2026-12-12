import type { HostViewProps } from '../../../game-types';
import { AblegeHost } from '../../../ablegen/components/AblegeHost';
import type { AblegePublic } from '../../../ablegen/types';
import type { JassCard } from '../../rules';
import { tschauTheme } from '../theme';

export function TschauHostView({ room, state }: HostViewProps<AblegePublic<JassCard>>) {
  return <AblegeHost room={room} pub={state.public} theme={tschauTheme} />;
}
