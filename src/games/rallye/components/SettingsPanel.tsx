import { Segmented, SettingRow, Stepper, Toggle } from '../../../components/ui/Controls';
import type { SettingsPanelProps } from '../../game-types';
import type { RallyeSettings } from '../game-config';

export function RallyeSettingsPanel({ settings, onChange, disabled }: SettingsPanelProps<RallyeSettings>) {
  const set = (p: Partial<RallyeSettings>) => onChange({ ...settings, ...p });
  return (
    <div className="flex flex-col">
      <SettingRow label="Rennen" hint="So viele Strecken werden nacheinander gefahren">
        <Stepper value={settings.races} min={1} max={8} onChange={(races) => set({ races })} disabled={disabled} />
      </SettingRow>
      <SettingRow label="Reihenfolge" hint="Wie die gewählten Strecken drankommen">
        <Segmented
          layoutId="rallye-order"
          value={settings.order}
          options={[
            { value: 'rotation', label: 'Der Reihe nach' },
            { value: 'random', label: 'Zufällig' },
          ]}
          onChange={(order) => set({ order })}
          disabled={disabled}
        />
      </SettingRow>
      <SettingRow label="Autos stossen sich" hint="Aus: Autos fahren durcheinander hindurch">
        <Toggle checked={settings.collisions} onChange={(collisions) => set({ collisions })} disabled={disabled} label="Autos stossen sich" />
      </SettingRow>
    </div>
  );
}
