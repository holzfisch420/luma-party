import type { SettingsPanelProps } from '../../game-types';
import { AblegeSettingsPanel } from '../../ablegen/components/SettingsPanel';
import type { TschauSettings } from '../game-config';

export function TschauSettingsPanel(props: SettingsPanelProps<TschauSettings>) {
  return <AblegeSettingsPanel {...props} stackLabel="7 auf 7 – wer keine 7 hat, zieht alle Karten" />;
}
