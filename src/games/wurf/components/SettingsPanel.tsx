import { SectionTitle, Segmented, SettingRow, Stepper, Toggle } from '../../../components/ui/Controls';
import type { SettingsPanelProps } from '../../game-types';
import { AIM_HELP, type AimHelp, type WurfSettings } from '../game-config';

const AIM_LABELS: Record<AimHelp, string> = { kurz: 'Kurz', lang: 'Lang', aus: 'Aus' };

/** Runden + Zielhilfe – auch im Startbildschirm */
export function WurfQuickSettings({ settings, onChange, disabled }: SettingsPanelProps<WurfSettings>) {
  const set = (patch: Partial<WurfSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="flex flex-col gap-1">
      <SettingRow label="Runden" hint="Jede Runde auf einer neuen Karte">
        <Stepper value={settings.rounds} min={1} max={5} onChange={(rounds) => set({ rounds })} disabled={disabled} />
      </SettingRow>
      <SettingRow label="Zielhilfe" hint="Wie viel der Flugbahn der Fernseher als Punkte zeigt">
        <Segmented value={settings.aimHelp} options={AIM_HELP.map((v) => ({ value: v, label: AIM_LABELS[v] }))} onChange={(aimHelp) => set({ aimHelp })} disabled={disabled} layoutId="wurf-aimhelp" />
      </SettingRow>
    </div>
  );
}

export function WurfSettingsPanel(props: SettingsPanelProps<WurfSettings>) {
  const { settings, onChange, disabled } = props;
  const set = (patch: Partial<WurfSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="divide-y divide-home-line/70">
      <div className="pb-2">
        <SectionTitle>Spielablauf</SectionTitle>
        <WurfQuickSettings {...props} />
        <SettingRow label="Zeit zum Zielen">
          <Stepper value={settings.aimSeconds} min={8} max={30} step={1} onChange={(aimSeconds) => set({ aimSeconds })} disabled={disabled} format={(v) => `${v} s`} />
        </SettingRow>
        <SettingRow label="Lebenspunkte">
          <Stepper value={settings.hp} min={50} max={200} step={25} onChange={(hp) => set({ hp })} disabled={disabled} />
        </SettingRow>
        <SettingRow label="Wasser steigt" hint="Nach einer Weile steigt das Wasser – keine endlosen Runden">
          <Toggle checked={settings.suddenDeath} onChange={(suddenDeath) => set({ suddenDeath })} disabled={disabled} label="Wasser steigt" />
        </SettingRow>
      </div>
    </div>
  );
}
