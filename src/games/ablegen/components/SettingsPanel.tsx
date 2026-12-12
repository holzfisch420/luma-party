import { Segmented, SettingRow, Stepper, Toggle } from '../../../components/ui/Controls';
import type { SettingsPanelProps } from '../../game-types';
import type { AblegeSettings } from '../types';

/** Einstellungen für Farbblitz und Tschau Sepp */
export function AblegeSettingsPanel({ settings, onChange, disabled, stackLabel }: SettingsPanelProps<AblegeSettings> & { stackLabel: string }) {
  const set = (p: Partial<AblegeSettings>) => onChange({ ...settings, ...p });
  return (
    <div className="flex flex-col">
      <SettingRow label="Runden" hint="Wer ablegt, bekommt die Punkte aus den Karten der anderen">
        <Stepper value={settings.rounds} min={1} max={7} onChange={(rounds) => set({ rounds })} disabled={disabled} />
      </SettingRow>
      <SettingRow label="Karten zu Beginn">
        <Stepper value={settings.handSize} min={4} max={12} onChange={(handSize) => set({ handSize })} disabled={disabled} />
      </SettingRow>
      <SettingRow label="Zeit pro Zug" hint="Wer zu lange braucht, zieht automatisch">
        <Segmented
          layoutId={`ablege-time-${stackLabel}`}
          value={settings.turnSeconds}
          options={[
            { value: 20, label: '20 s' },
            { value: 30, label: '30 s' },
            { value: 60, label: '60 s' },
            { value: 0, label: 'Ohne' },
          ]}
          onChange={(turnSeconds) => set({ turnSeconds })}
          disabled={disabled}
        />
      </SettingRow>
      <SettingRow label="Strafkarten stapeln" hint={stackLabel}>
        <Toggle checked={settings.stacking} onChange={(stacking) => set({ stacking })} disabled={disabled} />
      </SettingRow>
    </div>
  );
}
