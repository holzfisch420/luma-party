import { SettingRow, Stepper } from '../../../components/ui/Controls';
import type { SettingsPanelProps } from '../../game-types';
import type { WessenSettings } from '../game-config';

export function WessenSettingsPanel({ settings, onChange, disabled }: SettingsPanelProps<WessenSettings>) {
  const set = (patch: Partial<WessenSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="flex flex-col">
      <SettingRow label="Fotos" hint="Höchstens so viele Runden (falls genug Fotos geteilt sind)">
        <Stepper value={settings.rounds} min={3} max={30} onChange={(rounds) => set({ rounds })} disabled={disabled} />
      </SettingRow>
      <SettingRow label="Zeit pro Foto" hint="So lange darf getippt werden">
        <Stepper value={settings.seconds} min={8} max={30} step={1} onChange={(seconds) => set({ seconds })} disabled={disabled} format={(v) => `${v} s`} />
      </SettingRow>
    </div>
  );
}
