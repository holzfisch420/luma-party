import { Chip, Segmented, SettingRow, Stepper } from '../../../components/ui/Controls';
import type { SettingsPanelProps } from '../../game-types';
import { PROST_KINDS, PROST_KIND_INFO, type ProstSettings } from '../types';

export function ProstSettingsPanel({ settings, onChange, disabled }: SettingsPanelProps<ProstSettings>) {
  const set = (p: Partial<ProstSettings>) => onChange({ ...settings, ...p });
  return (
    <div className="flex flex-col">
      <SettingRow label="Runden">
        <Stepper value={settings.rounds} min={5} max={60} step={5} onChange={(rounds) => set({ rounds })} disabled={disabled} />
      </SettingRow>
      <SettingRow label="Intensität" hint="Wie viele Schlucke pro „Trinken!“">
        <Segmented
          layoutId="prost-intensity"
          value={settings.intensity}
          options={[
            { value: 1, label: 'Schlückchen' },
            { value: 2, label: 'Schluck' },
            { value: 3, label: 'Kampftrinken' },
          ]}
          onChange={(intensity) => set({ intensity })}
          disabled={disabled}
        />
      </SettingRow>
      <SettingRow label="Spiele" hint="Mindestens eines muss an sein">
        <div className="flex flex-wrap gap-2">
          {PROST_KINDS.map((k) => {
            const on = settings.kinds.includes(k);
            return (
              <Chip
                key={k}
                active={on}
                disabled={disabled}
                onClick={() => {
                  const next = on ? settings.kinds.filter((x) => x !== k) : [...settings.kinds, k];
                  if (next.length) set({ kinds: next });
                }}
              >
                {PROST_KIND_INFO[k].emoji} {PROST_KIND_INFO[k].name}
              </Chip>
            );
          })}
        </div>
      </SettingRow>
      <p className="px-1 pt-2 text-sm text-home-muted">Trinkt verantwortungsvoll – Wasser, Saft oder Sirup zählen genauso. 💧</p>
    </div>
  );
}
