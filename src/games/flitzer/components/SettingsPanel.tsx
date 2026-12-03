import { Segmented, SettingRow, Stepper } from '../../../components/ui/Controls';
import type { SettingsPanelProps } from '../../game-types';
import type { FlitzerSettings } from '../game-config';

export function FlitzerSettingsPanel({ settings, onChange, disabled }: SettingsPanelProps<FlitzerSettings>) {
  const set = (patch: Partial<FlitzerSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="flex flex-col">
      <SettingRow label="Rennen" hint="Jedes Rennen auf einer neuen Strecke">
        <Stepper value={settings.races} min={1} max={5} onChange={(races) => set({ races })} disabled={disabled} />
      </SettingRow>
      <SettingRow label="Streckenlänge">
        <Segmented
          layoutId="flitzer-length"
          value={settings.length}
          onChange={(length) => set({ length })}
          disabled={disabled}
          options={[
            { value: 'kurz', label: 'Kurz' },
            { value: 'mittel', label: 'Mittel' },
            { value: 'lang', label: 'Lang' },
          ]}
        />
      </SettingRow>
      <SettingRow label="Zeit zum Malen" hint="Wer nicht fertig wird, fährt die halbe Zeichnung oder das Standard-Kart">
        <Stepper value={settings.buildSeconds} min={30} max={180} step={15} onChange={(buildSeconds) => set({ buildSeconds })} disabled={disabled} format={(v) => `${v} s`} />
      </SettingRow>
    </div>
  );
}
