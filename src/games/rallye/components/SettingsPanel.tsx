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
      <SettingRow label="Modus" hint="K.O.: Immer wenn die Spitze eine Runde schafft, fliegt das letzte Auto raus">
        <Segmented
          layoutId="rallye-mode"
          value={settings.mode}
          options={[
            { value: 'race', label: '🏁 Rennen' },
            { value: 'ko', label: '💥 K.O.' },
          ]}
          onChange={(mode) => set({ mode })}
          disabled={disabled}
        />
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
      <SettingRow label="Extras" hint="Kisten auf der Strecke: Nitro, Ölfleck, Zielrakete, Schild, Schockwelle">
        <Toggle checked={settings.items} onChange={(items) => set({ items })} disabled={disabled} label="Extras" />
      </SettingRow>
      <SettingRow label="Computerfahrer" hint="Füllen das Feld auf (bis 8 Autos) – zählen nicht für die Punkte">
        <Stepper value={settings.cpus} min={0} max={7} onChange={(cpus) => set({ cpus })} disabled={disabled} />
      </SettingRow>
      {settings.cpus > 0 && (
        <SettingRow label="Stärke" hint="Wie schnell die Computerfahrer sind">
          <Segmented
            layoutId="rallye-cpu"
            value={settings.cpuLevel}
            options={[
              { value: 'easy', label: 'Gemütlich' },
              { value: 'normal', label: 'Flott' },
              { value: 'hard', label: 'Profi' },
            ]}
            onChange={(cpuLevel) => set({ cpuLevel })}
            disabled={disabled}
          />
        </SettingRow>
      )}
    </div>
  );
}
