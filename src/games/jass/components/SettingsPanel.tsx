import { Segmented, SettingRow, Toggle } from '../../../components/ui/Controls';
import type { SettingsPanelProps } from '../../game-types';
import type { JassSettings } from '../types';

export function JassSettingsPanel({ settings, onChange, disabled }: SettingsPanelProps<JassSettings>) {
  const set = (p: Partial<JassSettings>) => onChange({ ...settings, ...p });
  return (
    <div className="flex flex-col">
      <SettingRow label="Gespielt wird bis" hint="Das erste Team, das die Punkte erreicht, gewinnt">
        <Segmented
          layoutId="jass-target"
          value={settings.target}
          options={[
            { value: 500, label: '500' },
            { value: 1000, label: '1000' },
            { value: 1500, label: '1500' },
            { value: 2500, label: '2500' },
          ]}
          onChange={(target) => set({ target })}
          disabled={disabled}
        />
      </SettingRow>
      <SettingRow label="Teams" hint="Leere Plätze übernehmen Computer-Jasser">
        <Segmented
          layoutId="jass-teams"
          value={settings.teams}
          options={[
            { value: 'mixed', label: 'Gegeneinander' },
            { value: 'together', label: 'Zusammen' },
            { value: 'random', label: 'Zufall' },
          ]}
          onChange={(teams) => set({ teams })}
          disabled={disabled}
        />
      </SettingRow>
      <SettingRow label="Zeit pro Zug" hint="Danach spielt der Computer für dich">
        <Segmented
          layoutId="jass-time"
          value={settings.turnSeconds}
          options={[
            { value: 20, label: '20 s' },
            { value: 40, label: '40 s' },
            { value: 90, label: '90 s' },
            { value: 0, label: 'Ohne' },
          ]}
          onChange={(turnSeconds) => set({ turnSeconds })}
          disabled={disabled}
        />
      </SettingRow>
      <SettingRow label="Weis zählen" hint="Folgen und Vierlinge werden automatisch gewiesen">
        <Toggle checked={settings.weis} onChange={(weis) => set({ weis })} disabled={disabled} />
      </SettingRow>
      <SettingRow label="Multiplikatoren" hint="Schilten/Eicheln zählen doppelt, Obenabe/Undenufe dreifach">
        <Toggle checked={settings.multipliers} onChange={(multipliers) => set({ multipliers })} disabled={disabled} />
      </SettingRow>
    </div>
  );
}
