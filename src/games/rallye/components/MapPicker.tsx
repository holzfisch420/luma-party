import { Check, Pencil, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getSocket } from '../../../app/session/socket';
import type { MenuViewProps } from '../../game-types';
import { BUILTIN_IDS, BUILTIN_MAPS } from '../builtins';
import type { RallyeSettings } from '../game-config';
import { analyze, emptyMap, getTheme, type RallyeMap } from '../map';
import { savedMaps, type SavedMap } from './map-api';
import { MapThumb } from './MapThumb';

/** Strecken-Auswahl mit Vorschaubildern (eingebaut, eigene, Entwurf) */
export function MapPicker({ settings, onChange, disabled }: MenuViewProps<RallyeSettings>) {
  const [mine, setMine] = useState<SavedMap[]>(savedMaps.get() ?? []);
  const [extra, setExtra] = useState<Record<string, RallyeMap | null>>({});
  useEffect(() => {
    const off = savedMaps.subscribe(setMine);
    void savedMaps.refresh();
    return () => void off();
  }, []);
  // gewählte Strecken, die nicht mir gehören (z. B. vom Handy gespeichert), nachladen
  useEffect(() => {
    for (const id of settings.maps) {
      if (id.startsWith('c:') && !mine.some((m) => m.id === id) && !(id in extra)) {
        void savedMaps.one(id).then((m) => setExtra((e) => ({ ...e, [id]: m })));
      }
    }
  }, [settings.maps, mine, extra]);

  const all = settings.maps.length === 0;
  const isOn = (id: string) => (all ? id.startsWith('b:') : settings.maps.includes(id));
  const toggle = (id: string) => {
    const current = all ? [...BUILTIN_IDS] : [...settings.maps];
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    if (!next.length) return;
    const onlyAllBuiltins = next.length === BUILTIN_IDS.length && BUILTIN_IDS.every((b) => next.includes(b));
    onChange({ ...settings, maps: onlyAllBuiltins ? [] : next });
  };
  const draftOk = settings.draft ? analyze(settings.draft).ok : false;
  const openEditor = (map?: RallyeMap) => {
    if (map) onChange({ ...settings, draft: map });
    getSocket().emit('room:menuView', { view: 'editor' });
  };

  const foreign = settings.maps.filter((id) => id.startsWith('c:') && !mine.some((m) => m.id === id)).map((id) => ({ id, map: extra[id] }));
  const count = all ? BUILTIN_IDS.length : settings.maps.length;

  const Card = ({ id, map, label, sub, edit }: { id: string; map: RallyeMap; label: string; sub: string; edit?: () => void }) => {
    const on = isOn(id);
    return (
      <div className={`relative overflow-hidden rounded-2xl border-2 bg-white transition ${on ? 'border-[#2b9348] shadow-[0_6px_0_#2b934833]' : 'border-home-line opacity-75'}`}>
        <button disabled={disabled} onClick={() => toggle(id)} className="block w-full text-left disabled:cursor-default" aria-pressed={on}>
          <MapThumb map={map} />
          <div className="px-2.5 py-1.5">
            <div className="truncate text-sm font-black">{label}</div>
            <div className="truncate text-[11px] font-bold text-home-muted">{sub}</div>
          </div>
        </button>
        <span className={`absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full border-2 border-white shadow ${on ? 'bg-[#2b9348] text-white' : 'bg-white/80 text-transparent'}`}>
          <Check className="size-4" strokeWidth={3.5} />
        </span>
        {edit && (
          <button disabled={disabled} onClick={edit} className="absolute left-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-white/90 text-home-text shadow disabled:opacity-40" aria-label="Bearbeiten">
            <Pencil className="size-3.5" />
          </button>
        )}
      </div>
    );
  };
  const sub = (m: RallyeMap) => `${getTheme(m.theme).emoji} ${getTheme(m.theme).name} · ${m.laps} Rd.`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="text-[15px] font-extrabold">
          {count} {count === 1 ? 'Strecke' : 'Strecken'} gewählt
        </div>
        <button disabled={disabled} onClick={() => onChange({ ...settings, maps: [] })} className="rounded-full border border-home-line px-3 py-1 text-xs font-black disabled:opacity-40">
          Alle eingebauten
        </button>
        <button disabled={disabled} onClick={() => openEditor(settings.draft ?? emptyMap('M', 'gras'))} className="ml-auto flex items-center gap-1.5 rounded-full bg-[#2b9348] px-4 py-2 text-sm font-black text-white shadow disabled:opacity-40">
          <Plus className="size-4" strokeWidth={3} /> Strecke bauen
        </button>
      </div>

      {(settings.draft || mine.length > 0 || foreign.length > 0) && (
        <section>
          <div className="mb-2 text-xs font-black uppercase tracking-widest text-home-muted">Eigene Strecken</div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {settings.draft && draftOk && !(settings.draft.id && mine.some((m) => m.id === settings.draft!.id)) && <Card id="draft" map={settings.draft} label={`✏️ ${settings.draft.name || 'Entwurf'}`} sub="Entwurf (ungespeichert)" edit={() => openEditor()} />}
            {mine.map((m) => (
              <Card key={m.id} id={m.id} map={m.map} label={m.name} sub={sub(m.map)} edit={() => openEditor(m.map)} />
            ))}
            {foreign.map((f) => (f.map ? <Card key={f.id} id={f.id} map={f.map} label={f.map.name} sub={sub(f.map)} /> : null))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-2 text-xs font-black uppercase tracking-widest text-home-muted">Eingebaute Strecken</div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {BUILTIN_MAPS.map((m) => (
            <Card key={m.id} id={m.id!} map={m} label={m.name} sub={sub(m)} edit={() => openEditor({ ...m, id: undefined, name: `${m.name} (Kopie)` })} />
          ))}
        </div>
      </section>
      <p className="text-xs font-bold text-home-muted">Antippen wählt an/ab. Der Stift öffnet die Strecke im Editor – eingebaute Strecken werden dabei als Kopie geöffnet.</p>
    </div>
  );
}
