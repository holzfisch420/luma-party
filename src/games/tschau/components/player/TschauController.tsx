import type { PlayerViewProps } from '../../../game-types';
import { AblegePhone } from '../../../ablegen/components/AblegePhone';
import type { AblegePrivate, AblegePublic } from '../../../ablegen/types';
import type { JassCard } from '../../rules';
import { tschauTheme } from '../theme';

export function TschauController(props: PlayerViewProps<AblegePublic<JassCard>, AblegePrivate<JassCard>>) {
  return <AblegePhone {...props} theme={tschauTheme} />;
}
