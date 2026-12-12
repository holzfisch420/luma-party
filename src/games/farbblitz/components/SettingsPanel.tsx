import type { SettingsPanelProps } from '../../game-types';
import { AblegeSettingsPanel } from '../../ablegen/components/SettingsPanel';
import type { FarbblitzSettings } from '../game-config';

export function FarbblitzSettingsPanel(props: SettingsPanelProps<FarbblitzSettings>) {
  return <AblegeSettingsPanel {...props} stackLabel="+2 auf +2 und +4 auf alles – wer nicht kontern kann, zieht den ganzen Stapel" />;
}
