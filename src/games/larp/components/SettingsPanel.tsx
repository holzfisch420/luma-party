import { Chip, SectionTitle, SettingRow, Stepper, Toggle } from '../../../components/ui/Controls';
import type { SettingsPanelProps } from '../../game-types';
import { CATEGORY_LABELS, FACTS, type FactCategory } from '../facts';
import { CATEGORIES, type LarpSettings } from '../game-config';

/** Themen + Stimme – auch im Startbildschirm */
export function LarpQuickSettings({ settings, onChange, disabled }: SettingsPanelProps<LarpSettings>) {
  const set = (patch: Partial<LarpSettings>) => onChange({ ...settings, ...patch });
  const toggle = (c: FactCategory) => {
    const next = settings.categories.includes(c) ? settings.categories.filter((x) => x !== c) : [...settings.categories, c];
    if (next.length) set({ categories: next });
  };
  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="mb-2 text-[15px] font-extrabold">Themen der Fakten</div>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Chip key={c} active={settings.categories.includes(c)} disabled={disabled} onClick={() => toggle(c)}>
              {CATEGORY_LABELS[c].emoji} {CATEGORY_LABELS[c].label} <span className="opacity-60">{FACTS.filter((f) => f.cat === c).length}</span>
            </Chip>
          ))}
        </div>
      </div>
      <SettingRow label="Meister Larp spricht" hint="Ansagen über die Stimme des Fernsehers">
        <Toggle checked={settings.voice} onChange={(voice) => set({ voice })} disabled={disabled} label="Meister Larp spricht" />
      </SettingRow>
    </div>
  );
}

export function LarpSettingsPanel(props: SettingsPanelProps<LarpSettings>) {
  const { settings, onChange, disabled } = props;
  const set = (patch: Partial<LarpSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="divide-y divide-home-line/70">
      <div className="pb-2">
        <SectionTitle>Spielablauf</SectionTitle>
        <SettingRow label="Fragen pro Runde" hint="Runde 1 (×1) und Runde 2 (×2) – das Finale (×3) hat immer eine">
          <Stepper value={settings.perRound} min={1} max={5} onChange={(perRound) => set({ perRound })} disabled={disabled} />
        </SettingRow>
        <SettingRow label="Zeit zum Larpen">
          <Stepper value={settings.writeSeconds} min={30} max={120} step={15} onChange={(writeSeconds) => set({ writeSeconds })} disabled={disabled} format={(v) => `${v} s`} />
        </SettingRow>
      </div>
      <div className="pt-3">
        <LarpQuickSettings {...props} />
      </div>
    </div>
  );
}
