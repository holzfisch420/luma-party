import { Chip, SectionTitle, Segmented, SettingRow, Stepper } from '../../../components/ui/Controls';
import type { SettingsPanelProps } from '../../game-types';
import { useSession } from '../../../app/session/session-store';
import { CATEGORIES, CATEGORY_LABELS, REVEAL_LABELS, REVEAL_MODES, type WasSettings } from '../game-config';

/** Kategorien und Art der Enthüllung */
export function WasQuickSettings({ settings, onChange, disabled }: SettingsPanelProps<WasSettings>) {
  const set = (patch: Partial<WasSettings>) => onChange({ ...settings, ...patch });
  const photoCount = useSession((s) => Object.values(s.room?.photoCounts ?? {}).reduce((a, b) => a + b, 0));
  const toggle = (c: (typeof CATEGORIES)[number]) =>
    set({ categories: settings.categories.includes(c) ? settings.categories.filter((x) => x !== c) : [...settings.categories, c] });
  return (
    <div className="flex flex-col gap-4">
      <div>
        <SectionTitle>Kategorien</SectionTitle>
        <div className="mt-2 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Chip key={c} active={settings.categories.includes(c)} onClick={() => toggle(c)} disabled={disabled}>
              {CATEGORY_LABELS[c].icon} {CATEGORY_LABELS[c].label}
              {c === 'fotos' && ` (${photoCount})`}
            </Chip>
          ))}
        </div>
        {settings.categories.includes('fotos') && (
          <p className="mt-2 text-sm font-bold text-home-muted">📸 Eure Fotos: auf dem Handy Fotos teilen und dazuschreiben, was drauf ist – nur beschriftete Fotos kommen vor.</p>
        )}
        {settings.categories.length === 0 && <p className="mt-2 text-sm font-bold text-rose-500">Mindestens eine Kategorie wählen.</p>}
      </div>
      <div>
        <SectionTitle>Enthüllung</SectionTitle>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(['mix', ...REVEAL_MODES] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={disabled}
              onClick={() => set({ reveal: m })}
              className={`rounded-2xl border-2 px-3 py-2 text-left transition ${settings.reveal === m ? 'border-cyan bg-cyan/10' : 'border-home-line bg-white'} ${disabled ? 'opacity-50' : ''}`}
            >
              <div className="text-sm font-black">{REVEAL_LABELS[m].label}</div>
              <div className="text-xs font-bold text-home-muted">{REVEAL_LABELS[m].hint}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Runden, Zeit, Antwortart */
export function WasSettingsPanel({ settings, onChange, disabled }: SettingsPanelProps<WasSettings>) {
  const set = (patch: Partial<WasSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="flex flex-col">
      <SettingRow label="Antworten" hint={settings.answer === 'tippen' ? 'Frei eintippen – Tippfehler werden verziehen' : 'Vier Antworten, nur ein Versuch'}>
        <Segmented
          layoutId="was-answer"
          value={settings.answer}
          options={[
            { value: 'tippen', label: 'Tippen' },
            { value: 'auswahl', label: 'Auswahl' },
          ]}
          onChange={(answer) => set({ answer })}
          disabled={disabled}
        />
      </SettingRow>
      <SettingRow label="Bilder" hint="So viele Runden werden gespielt">
        <Stepper value={settings.rounds} min={3} max={30} onChange={(rounds) => set({ rounds })} disabled={disabled} />
      </SettingRow>
      <SettingRow label="Zeit pro Bild" hint="So lange dauert es, bis das Bild ganz klar ist">
        <Stepper value={settings.seconds} min={10} max={60} step={5} onChange={(seconds) => set({ seconds })} disabled={disabled} format={(v) => `${v} s`} />
      </SettingRow>
    </div>
  );
}
