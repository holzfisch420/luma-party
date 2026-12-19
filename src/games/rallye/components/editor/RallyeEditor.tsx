/**
 * Strecken-Editor: Raster antippen oder darüber wischen, gleiche Teile verbinden sich von selbst.
 * Läuft als Vollbild auf dem Handy der Spielleitung (oder auf dem Fernseher mit Maus).
 * Der Entwurf wird laufend in den Einstellungen gespeichert und erscheint so live auf dem anderen Gerät.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Brush, Check, Eraser, Flag, FolderOpen, PaintBucket, Redo2, RotateCw, Save, Settings2, Trash2, Undo2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { playSfx } from '../../../../app/audio/sfx';
import { haptics } from '../../../../app/haptics';
import { getSocket } from '../../../../app/session/socket';
import { useMenuActions } from '../../../../components/game-menu/useMenuActions';
import { useToast } from '../../../../components/ui/Toast';
import type { MenuViewProps } from '../../../game-types';
import { BUILTIN_MAPS } from '../../builtins';
import type { RallyeSettings } from '../../game-config';
import { analyze, BLOCK_COLORS, BLOCK_NAMES, DIRS, emptyMap, getTheme, idx, inside, OBJ_DEFS, objAt, resizeMap, rotAt, SIZES, THEMES, tileAt, TILE_INFO, withCell, type RallyeMap, type SizeId } from '../../map';
import { drawAnimated, drawMap } from '../../render';
import { mapApi, savedMaps, type SavedMap } from '../map-api';
import { MapThumb } from '../MapThumb';

type Cat = 'track' | 'blocks' | 'stands' | 'deco';
type Mode = 'paint' | 'erase' | 'fill' | 'rotate';

const CATS: { id: Cat; label: string }[] = [
  { id: 'track', label: 'Strecke' },
  { id: 'blocks', label: 'Blöcke' },
  { id: 'stands', label: 'Tribüne' },
  { id: 'deco', label: 'Deko' },
];
const TRACK_ITEMS = ['r', 'c', 's', 'w', 'b', 'j', 'i', 'S'] as const;
const DECO = OBJ_DEFS.filter((d) => d.kind === 'deco');
const ROTATABLE = new Set(['b', 'S', 'T', 'j']);
/** Teile, die wie Strasse in Fahrtrichtung gezeigt werden */
const ON_ROAD = new Set(['S', 'b', 'j', 'i']);
const DIR_ICONS = [ArrowUp, ArrowRight, ArrowDown, ArrowLeft];

const itemName = (cat: Cat, ch: string) => (cat === 'track' ? TILE_INFO[ch as keyof typeof TILE_INFO]?.name : OBJ_DEFS.find((d) => d.char === ch)?.name) ?? ch;
const sizeOf = (m: RallyeMap): SizeId | null => (Object.entries(SIZES).find(([, [w, h]]) => w === m.w && h === m.h)?.[0] as SizeId) ?? null;
const same = (a: RallyeMap | null | undefined, b: RallyeMap | null | undefined) => !!a && !!b && a.tiles === b.tiles && a.objs === b.objs && a.rot === b.rot && a.theme === b.theme && a.name === b.name && a.laps === b.laps && a.w === b.w && a.id === b.id;

/** kleines Bild eines Bauteils im aktuellen Thema */
function ItemIcon({ cat, ch, theme, rot }: { cat: Cat; ch: string; theme: string; rot: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const px = 96;
    c.width = c.height = px;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, px, px);
    ctx.scale(px / 3, px / 3);
    // 3×3-Mini-Karte mit dem Teil in der Mitte (Strecke: ganze Zeile, damit es verbunden aussieht)
    let m = emptyMap('S', theme);
    m = { ...m, w: 3, h: 3, tiles: '.........', objs: '.........', rot: String(rot).repeat(9) };
    if (cat === 'track') {
      const horiz = ON_ROAD.has(ch) && ch !== 'i' ? rot % 2 === 1 : true;
      for (let k = 0; k < 3; k++) m = withCell(m, horiz ? k : 1, horiz ? 1 : k, { tile: ON_ROAD.has(ch) ? 'r' : ch });
      m = withCell(m, 1, 1, { tile: ch, rot });
    } else m = withCell(m, 1, 1, { obj: ch, rot });
    drawMap(ctx, m);
    drawAnimated(ctx, m, 0.35);
  }, [cat, ch, theme, rot]);
  return <canvas ref={ref} className="size-full rounded-xl" />;
}

export function RallyeEditor(props: MenuViewProps<RallyeSettings>) {
  return createPortal(<Editor {...props} />, document.body);
}

function Editor({ room, gameId, settings, onChange, disabled, device }: MenuViewProps<RallyeSettings>) {
  const toast = useToast();
  const { run } = useMenuActions(room, gameId);
  const [map, setMap] = useState<RallyeMap>(() => settings.draft ?? emptyMap('M', 'gras'));
  const [undo, setUndo] = useState<RallyeMap[]>([]);
  const [redo, setRedo] = useState<RallyeMap[]>([]);
  const [cat, setCat] = useState<Cat>('track');
  const [item, setItem] = useState<Record<Cat, string>>({ track: 'r', blocks: '0', stands: 'T', deco: 'B' });
  const [rot, setRot] = useState(1);
  const [mode, setMode] = useState<Mode>('paint');
  const [sheet, setSheet] = useState<null | 'map' | 'open'>(null);
  const [saving, setSaving] = useState(false);
  const [mine, setMine] = useState<SavedMap[]>(savedMaps.get() ?? []);
  const [wide, setWide] = useState(() => window.innerWidth > window.innerHeight && window.innerWidth > 700);
  const lastSent = useRef<RallyeMap | null>(settings.draft);
  const lastEdit = useRef(0);
  const an = useMemo(() => analyze(map), [map]);
  const th = getTheme(map.theme);

  useEffect(() => {
    const off = savedMaps.subscribe(setMine);
    void savedMaps.refresh();
    const onResize = () => setWide(window.innerWidth > window.innerHeight && window.innerWidth > 700);
    window.addEventListener('resize', onResize);
    return () => {
      off();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // Entwurf gedrosselt in die Einstellungen schreiben (→ live auf dem anderen Gerät)
  useEffect(() => {
    if (disabled || same(map, lastSent.current)) return;
    const id = setTimeout(() => {
      lastSent.current = map;
      onChange({ ...settings, draft: map });
    }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  // Änderungen vom anderen Gerät übernehmen, wenn hier gerade niemand baut
  useEffect(() => {
    const d = settings.draft;
    if (!d || same(d, lastSent.current) || same(d, map)) return;
    if (Date.now() - lastEdit.current < 1500) return;
    lastSent.current = d;
    setMap(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.draft]);

  const commit = (next: RallyeMap, before: RallyeMap = map) => {
    if (same(next, before)) return;
    setUndo((u) => [...u.slice(-59), before]);
    setRedo([]);
    lastEdit.current = Date.now();
    setMap(next);
  };
  const doUndo = () => {
    const prev = undo[undo.length - 1];
    if (!prev) return;
    setUndo((u) => u.slice(0, -1));
    setRedo((r) => [...r, map]);
    lastEdit.current = Date.now();
    setMap(prev);
    playSfx('swish', { vol: 0.3 });
  };
  const doRedo = () => {
    const next = redo[redo.length - 1];
    if (!next) return;
    setRedo((r) => r.slice(0, -1));
    setUndo((u) => [...u, map]);
    lastEdit.current = Date.now();
    setMap(next);
    playSfx('swish', { vol: 0.3, rate: 1.2 });
  };

  // ------------------------------------------------------------ Werkzeuge
  const stroke = useRef<{ start: RallyeMap; cur: RallyeMap; eraseObj: boolean; last: [number, number] | null } | null>(null);

  const applyCell = (m: RallyeMap, x: number, y: number, eraseObj: boolean): RallyeMap => {
    if (!inside(m, x, y)) return m;
    const ch = item[cat];
    if (mode === 'erase') return eraseObj ? withCell(m, x, y, { obj: '.' }) : withCell(m, x, y, { tile: '.', obj: '.' });
    if (cat === 'track') {
      if (ch === 'S' || ch === 'b' || ch === 'j') return withCell(m, x, y, { tile: ch, rot, obj: '.' });
      if (ch === 'i') return withCell(m, x, y, { tile: ch, obj: '.' });
      return withCell(m, x, y, { tile: ch });
    }
    return withCell(m, x, y, { obj: ch, rot });
  };

  const fill = (m: RallyeMap, x: number, y: number): RallyeMap => {
    const isObj = cat !== 'track';
    const target = isObj ? objAt(m, x, y) : tileAt(m, x, y);
    const ch = mode === 'erase' ? '.' : item[cat];
    if (target === ch) return m;
    let tiles = m.tiles.split('');
    let objs = m.objs.split('');
    let rots = m.rot.split('');
    const seen = new Set<number>();
    const stack: [number, number][] = [[x, y]];
    while (stack.length && seen.size < 2000) {
      const [cx, cy] = stack.pop()!;
      if (!inside(m, cx, cy)) continue;
      const i = idx(m, cx, cy);
      if (seen.has(i)) continue;
      if ((isObj ? objs[i] : tiles[i]) !== target) continue;
      // Objekte nur auf demselben Untergrund füllen
      if (isObj && tiles[i] !== tileAt(m, x, y)) continue;
      seen.add(i);
      if (isObj) objs[i] = ch;
      else tiles[i] = ch;
      if (ROTATABLE.has(ch)) rots[i] = String(rot);
      for (const [dx, dy] of DIRS) stack.push([cx + dx, cy + dy]);
    }
    if (ch === 'S') return m; // Startlinie nicht flächig füllen
    return { ...m, tiles: tiles.join(''), objs: objs.join(''), rot: rots.join('') };
  };

  const rotateAt = (m: RallyeMap, x: number, y: number): RallyeMap => {
    const t = tileAt(m, x, y);
    const o = objAt(m, x, y);
    if (!ROTATABLE.has(t) && !ROTATABLE.has(o)) return m;
    const r = (rotAt(m, x, y) + 1) % 4;
    if (t === 'S') {
      // ganze Startlinie mitdrehen
      let n = m;
      for (let i = 0; i < m.tiles.length; i++) if (m.tiles[i] === 'S') n = withCell(n, i % m.w, Math.floor(i / m.w), { rot: r });
      return n;
    }
    return withCell(m, x, y, { rot: r });
  };

  const onCellDown = (x: number, y: number) => {
    if (disabled || !inside(map, x, y)) return;
    haptics.play('tick');
    if (mode === 'fill') {
      commit(fill(map, x, y));
      playSfx('bubble-2', { vol: 0.35 });
      return;
    }
    if (mode === 'rotate') {
      const n = rotateAt(map, x, y);
      if (n !== map) playSfx('swish', { vol: 0.35, rate: 1.4 });
      commit(n);
      return;
    }
    let start = map;
    // nur eine Startlinie: beim Setzen die alte entfernen
    if (mode === 'paint' && cat === 'track' && item.track === 'S') start = { ...start, tiles: start.tiles.replace(/S/g, 'r') };
    const eraseObj = mode === 'erase' && objAt(map, x, y) !== '.';
    const cur = applyCell(start, x, y, eraseObj);
    stroke.current = { start: map, cur, eraseObj, last: [x, y] };
    setMap(cur);
    playSfx('bubble-1', { vol: 0.25, vary: 0.2 });
  };
  const onCellMove = (x: number, y: number) => {
    const s = stroke.current;
    if (!s || !s.last) return;
    const [lx, ly] = s.last;
    if (lx === x && ly === y) return;
    // Lücken bei schnellem Wischen füllen
    let cur = s.cur;
    const n = Math.max(Math.abs(x - lx), Math.abs(y - ly));
    for (let k = 1; k <= n; k++) cur = applyCell(cur, Math.round(lx + ((x - lx) * k) / n), Math.round(ly + ((y - ly) * k) / n), s.eraseObj);
    s.cur = cur;
    s.last = [x, y];
    setMap(cur);
    haptics.play('tick');
  };
  const onCellUp = () => {
    const s = stroke.current;
    stroke.current = null;
    if (s) commit(s.cur, s.start);
  };

  // ------------------------------------------------------------ Speichern & Co.
  const save = async () => {
    if (!an.ok) {
      toast(an.errors[0] ?? 'Strecke ist noch nicht fahrbar.', 'error');
      playSfx('fail', { vol: 0.4 });
      return;
    }
    setSaving(true);
    try {
      const saved = await mapApi.save(map);
      lastSent.current = saved;
      setMap(saved);
      const maps = settings.maps.includes(saved.id!) ? settings.maps : [...settings.maps.filter((m) => m !== 'draft'), saved.id!];
      onChange({ ...settings, draft: saved, maps });
      void savedMaps.refresh();
      toast(`„${saved.name}“ gespeichert und ausgewählt`, 'success');
      playSfx('success', { vol: 0.5 });
      haptics.play('success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };
  const testDrive = () => {
    if (!an.ok) {
      toast(an.errors[0] ?? 'Strecke ist noch nicht fahrbar.', 'error');
      return;
    }
    lastSent.current = map;
    void run({ kind: 'start', patch: { draft: map, maps: ['draft'], races: 1 } });
  };
  const close = () => getSocket().emit('room:menuView', { view: 'tracks' });
  const load = (m: RallyeMap) => {
    commit(m);
    setSheet(null);
    playSfx('whoosh', { vol: 0.4 });
  };

  const palette: string[] = cat === 'track' ? [...TRACK_ITEMS] : cat === 'blocks' ? BLOCK_COLORS.map((_, i) => String(i)) : cat === 'stands' ? ['T'] : DECO.map((d) => d.char);
  const curItem = item[cat];
  const needsRot = mode === 'paint' && ROTATABLE.has(curItem) && (cat === 'track' || cat === 'stands');

  // ------------------------------------------------------------ Oberfläche
  const ToolBtn = ({ m, icon: Icon, label }: { m: Mode; icon: typeof Brush; label: string }) => (
    <button onClick={() => setMode(m)} className={`flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10px] font-black ${mode === m ? 'bg-white text-[#1b1d29]' : 'text-white/75'}`} aria-pressed={mode === m}>
      <Icon className="size-5" />
      {label}
    </button>
  );

  const tools = (
    <div className="flex items-center gap-1 rounded-2xl bg-white/10 p-1">
      <ToolBtn m="paint" icon={Brush} label="Malen" />
      <ToolBtn m="erase" icon={Eraser} label="Radieren" />
      <ToolBtn m="fill" icon={PaintBucket} label="Füllen" />
      <ToolBtn m="rotate" icon={RotateCw} label="Drehen" />
    </div>
  );

  const paletteEl = (
    <div className={`flex flex-col gap-2 ${wide ? '' : ''}`}>
      <div className="flex gap-1 rounded-2xl bg-white/10 p-1">
        {CATS.map((c) => (
          <button
            key={c.id}
            onClick={() => {
              setCat(c.id);
              if (mode === 'rotate' || mode === 'erase') setMode('paint');
            }}
            className={`flex-1 rounded-xl py-1.5 text-xs font-black ${cat === c.id ? 'bg-[#ffd166] text-[#1b1d29]' : 'text-white/75'}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className={wide ? 'grid grid-cols-4 gap-1.5' : 'flex gap-1.5 overflow-x-auto pb-1'}>
        {palette.map((ch) => {
          const on = curItem === ch && mode !== 'erase' && mode !== 'rotate';
          return (
            <button
              key={ch}
              onClick={() => {
                setItem((it) => ({ ...it, [cat]: ch }));
                if (mode === 'erase' || mode === 'rotate') setMode('paint');
                haptics.play('light');
              }}
              className={`relative shrink-0 overflow-hidden rounded-2xl border-[3px] ${wide ? '' : 'w-[17vw] max-w-20'} ${on ? 'border-[#ffd166]' : 'border-transparent'}`}
              title={cat === 'blocks' ? `Block ${BLOCK_NAMES[Number(ch)]}` : itemName(cat, ch)}
            >
              <div className="aspect-square">
                <ItemIcon cat={cat} ch={ch} theme={map.theme} rot={ROTATABLE.has(ch) ? rot : 0} />
              </div>
              <div className="truncate bg-black/55 px-1 py-0.5 text-center text-[10px] font-black">{cat === 'blocks' ? BLOCK_NAMES[Number(ch)] : itemName(cat, ch)}</div>
            </button>
          );
        })}
      </div>
      {/* Richtung – Platz bleibt immer reserviert, damit die Karte beim Umschalten nicht springt */}
      <div className={`flex items-center gap-2 transition-opacity ${needsRot ? '' : 'pointer-events-none opacity-25'}`} aria-hidden={!needsRot}>
        <span className="text-xs font-black text-white/70">Richtung:</span>
        {DIR_ICONS.map((Icon, r) => (
          <button key={r} onClick={() => setRot(r)} disabled={!needsRot} className={`grid size-9 place-items-center rounded-xl ${rot === r && needsRot ? 'bg-[#ffd166] text-[#1b1d29]' : 'bg-white/10'}`} aria-label={`Richtung ${['hoch', 'rechts', 'runter', 'links'][r]}`}>
            <Icon className="size-5" strokeWidth={3} />
          </button>
        ))}
        {!needsRot && <span className="text-[10px] font-bold text-white/60">nur für Start, Booster, Schanze, Tribüne</span>}
      </div>
    </div>
  );

  const status = (
    <div className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-black shadow-lg ${an.ok ? 'bg-[#2b9348] text-white' : 'bg-[#fff3cd] text-[#7a4b00]'}`}>
      {an.ok ? <Check className="size-4" strokeWidth={3} /> : <Flag className="size-4" />}
      <span className="line-clamp-2">{an.ok ? `Fahrbereit · ${Math.round(an.lapLen)} Felder pro Runde` : an.errors[0]}</span>
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[80] flex flex-col bg-[#1b1d29] font-sans text-white" style={{ touchAction: 'none' }}>
      {/* Kopfzeile */}
      <div className="flex items-center gap-2 px-3 pb-2 pt-[max(0.6rem,env(safe-area-inset-top))]">
        <button onClick={close} className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10" aria-label="Editor schliessen">
          <X className="size-5" />
        </button>
        <button onClick={() => setSheet('map')} className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-white/10 px-3 py-1.5 text-left">
          <span className="text-xl">{th.emoji}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-black">{map.name || 'Ohne Namen'}</span>
            <span className="block truncate text-[10px] font-bold text-white/60">
              {th.name} · {map.laps} Runden · {map.w}×{map.h}
            </span>
          </span>
          <Settings2 className="ml-auto size-4 shrink-0 text-white/60" />
        </button>
        <button onClick={doUndo} disabled={!undo.length} className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 disabled:opacity-30" aria-label="Rückgängig">
          <Undo2 className="size-5" />
        </button>
        <button onClick={doRedo} disabled={!redo.length} className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 disabled:opacity-30" aria-label="Wiederholen">
          <Redo2 className="size-5" />
        </button>
        <button onClick={() => setSheet('open')} className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10" aria-label="Öffnen">
          <FolderOpen className="size-5" />
        </button>
        <button onClick={save} disabled={saving || disabled} className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-black disabled:opacity-50 ${an.ok ? 'bg-[#2b9348]' : 'bg-white/15'}`}>
          <Save className="size-4" /> {wide ? 'Speichern' : ''}
        </button>
      </div>

      <div className={`flex min-h-0 flex-1 ${wide ? 'flex-row gap-3 px-3 pb-3' : 'flex-col'}`}>
        <div className="relative min-h-0 flex-1">
          <EditorCanvas map={map} onDown={onCellDown} onMove={onCellMove} onUp={onCellUp} />
          <div className="pointer-events-none absolute inset-x-2 top-1 flex justify-center">{status}</div>
        </div>
        <div className={`${wide ? 'flex w-[min(34vw,380px)] flex-col gap-3 overflow-y-auto' : 'flex flex-col gap-2 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2'}`}>
          <div className="flex items-center justify-between gap-2">
            {tools}
            <button onClick={testDrive} disabled={!an.ok || disabled} className="flex flex-col items-center gap-0.5 rounded-2xl bg-[#ff9f1c] px-3 py-1.5 text-[10px] font-black text-[#1b1d29] disabled:opacity-40">
              <Flag className="size-5" />
              Testfahrt
            </button>
          </div>
          {paletteEl}
          {wide && (
            <p className="text-xs font-bold leading-relaxed text-white/55">
              Tipp: Über das Raster wischen malt ganze Strassen. Gleiche Teile verbinden sich automatisch. Start/Ziel, Booster und Schanzen zeigen in die gewählte Richtung – mit „Drehen“ lassen sie sich nachträglich drehen. Schanzen brauchen dahinter eine Lücke (Wasser, Lava, Abgrund) von höchstens 4 Feldern und dann wieder Strecke.
            </p>
          )}
        </div>
      </div>

      {/* Blätter */}
      <AnimatePresence>
        {sheet && (
          <motion.div className="absolute inset-0 z-10 flex items-end justify-center bg-black/50 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet(null)}>
            <motion.div
              initial={{ y: 60 }}
              animate={{ y: 0 }}
              exit={{ y: 60 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-t-[28px] bg-[#252838] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-[28px]"
            >
              {sheet === 'map' ? (
                <MapSheet map={map} onChange={(m) => commit(m)} onDone={() => setSheet(null)} />
              ) : (
                <OpenSheet
                  mine={mine}
                  onLoad={load}
                  onDelete={async (m) => {
                    if (!confirm(`„${m.name}“ wirklich löschen?`)) return;
                    try {
                      await mapApi.remove(m.id);
                      onChange({ ...settings, maps: settings.maps.filter((x) => x !== m.id) });
                      void savedMaps.refresh();
                      if (map.id === m.id) setMap({ ...map, id: undefined });
                      toast('Strecke gelöscht', 'info');
                    } catch (e) {
                      toast((e as Error).message, 'error');
                    }
                  }}
                />
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {device === 'host' && <span className="sr-only">Editor auf dem Fernseher</span>}
    </motion.div>
  );
}

/** Name, Welt, Grösse, Runden */
function MapSheet({ map, onChange, onDone }: { map: RallyeMap; onChange: (m: RallyeMap) => void; onDone: () => void }) {
  const [name, setName] = useState(map.name);
  const size = sizeOf(map);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="text-lg font-black">Strecke</div>
        <button onClick={onDone} className="rounded-full bg-[#ffd166] px-4 py-1.5 text-sm font-black text-[#1b1d29]">
          Fertig
        </button>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-black uppercase tracking-widest text-white/60">Name</span>
        <input
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name !== map.name && onChange({ ...map, name: name.slice(0, 40) })}
          className="rounded-xl bg-white/10 px-3 py-2.5 text-base font-black outline-none ring-[#ffd166] focus:ring-2"
          placeholder="Meine Strecke"
        />
      </label>
      <div>
        <div className="mb-1.5 text-xs font-black uppercase tracking-widest text-white/60">Welt</div>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map((t) => (
            <button key={t.id} onClick={() => onChange({ ...map, theme: t.id })} className={`flex items-center gap-2 rounded-xl px-2 py-2 text-left text-xs font-black ${map.theme === t.id ? 'ring-2 ring-[#ffd166]' : ''}`} style={{ background: `linear-gradient(135deg, ${t.a}, ${t.outside})`, color: t.ground === 'void' && t.id === 'weltall' ? '#fff' : t.id === 'nacht' || t.id === 'lava' ? '#fff' : '#1b1d29' }}>
              <span className="text-lg">{t.emoji}</span>
              <span className="leading-tight">{t.name}</span>
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] font-bold text-white/55">
          {getTheme(map.theme).ground === 'void' ? 'Neben der Strecke ist nichts – wer runterfährt, fällt.' : getTheme(map.theme).ground === 'lava' ? 'Neben der Strecke ist Lava – man versinkt.' : getTheme(map.theme).ground === 'ice' ? 'Neben der Strecke ist es rutschig.' : getTheme(map.theme).ground === 'firm' ? 'Neben der Strecke kann man fast normal fahren.' : 'Neben der Strecke wird man langsamer.'}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="mb-1.5 text-xs font-black uppercase tracking-widest text-white/60">Grösse</div>
          <div className="flex gap-1.5">
            {(Object.keys(SIZES) as SizeId[]).map((s) => (
              <button key={s} onClick={() => onChange(resizeMap(map, SIZES[s][0], SIZES[s][1]))} className={`flex-1 rounded-xl py-2 text-sm font-black ${size === s ? 'bg-[#ffd166] text-[#1b1d29]' : 'bg-white/10'}`}>
                {s}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-xs font-black uppercase tracking-widest text-white/60">Runden</div>
          <div className="flex items-center gap-2">
            <button onClick={() => onChange({ ...map, laps: Math.max(1, map.laps - 1) })} className="grid size-10 place-items-center rounded-xl bg-white/10 text-xl font-black">
              −
            </button>
            <span className="w-8 text-center text-xl font-black tabular-nums">{map.laps}</span>
            <button onClick={() => onChange({ ...map, laps: Math.min(9, map.laps + 1) })} className="grid size-10 place-items-center rounded-xl bg-white/10 text-xl font-black">
              +
            </button>
          </div>
        </div>
      </div>
      <button
        onClick={() => {
          if (confirm('Alles auf dem Raster löschen?')) onChange({ ...emptyMap(size ?? 'M', map.theme), name: map.name, laps: map.laps, id: map.id });
        }}
        className="flex items-center justify-center gap-2 rounded-xl bg-[#ff4d6d]/20 py-2.5 text-sm font-black text-[#ff8fa3]"
      >
        <Trash2 className="size-4" /> Raster leeren
      </button>
    </div>
  );
}

/** neue Strecke, Vorlage oder eigene Strecke öffnen */
function OpenSheet({ mine, onLoad, onDelete }: { mine: SavedMap[]; onLoad: (m: RallyeMap) => void; onDelete: (m: SavedMap) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="text-lg font-black">Strecke öffnen</div>
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(SIZES) as SizeId[]).map((s) => (
          <button key={s} onClick={() => onLoad(emptyMap(s, 'gras'))} className="rounded-xl bg-white/10 py-3 text-sm font-black">
            Leer {s}
            <span className="block text-[10px] text-white/55">
              {SIZES[s][0]}×{SIZES[s][1]}
            </span>
          </button>
        ))}
      </div>
      {mine.length > 0 && (
        <div>
          <div className="mb-1.5 text-xs font-black uppercase tracking-widest text-white/60">Meine Strecken</div>
          <div className="grid grid-cols-2 gap-2">
            {mine.map((m) => (
              <div key={m.id} className="relative overflow-hidden rounded-xl bg-white/5">
                <button onClick={() => onLoad(m.map)} className="block w-full text-left">
                  <MapThumb map={m.map} />
                  <div className="truncate px-2 py-1 text-xs font-black">{m.name}</div>
                </button>
                <button onClick={() => onDelete(m)} className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/60" aria-label="Löschen">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div>
        <div className="mb-1.5 text-xs font-black uppercase tracking-widest text-white/60">Vorlagen</div>
        <div className="grid grid-cols-2 gap-2">
          {BUILTIN_MAPS.map((m) => (
            <button key={m.id} onClick={() => onLoad({ ...m, id: undefined, name: `${m.name} (Kopie)` })} className="overflow-hidden rounded-xl bg-white/5 text-left">
              <MapThumb map={m} />
              <div className="truncate px-2 py-1 text-xs font-black">{m.name}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Raster-Ansicht; auf hochkant gehaltenen Handys wird die Karte gedreht, damit sie gross genug ist */
function EditorCanvas({ map, onDown, onMove, onUp }: { map: RallyeMap; onDown: (x: number, y: number) => void; onMove: (x: number, y: number) => void; onUp: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<[number, number] | null>(null);
  const down = useRef<number | null>(null);

  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = (c: number, r: number) => Math.floor(Math.min((box.w - 8) / c, (box.h - 8) / r));
  const rotated = fit(map.h, map.w) > fit(map.w, map.h) + 1;
  const cols = rotated ? map.h : map.w;
  const rows = rotated ? map.w : map.h;
  const cs = Math.max(4, fit(cols, rows));
  const W = cols * cs;
  const H = rows * cs;

  useEffect(() => {
    const c = canvas.current;
    if (!c || !cs || !W) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (rotated) {
      ctx.translate(W, 0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.scale(cs, cs);
    drawMap(ctx, map, { grid: true });
    drawAnimated(ctx, map, 0.35);
    // Startrichtung deutlich zeigen
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] !== 'S') continue;
      const x = i % map.w;
      const y = Math.floor(i / map.w);
      const [dx, dy] = DIRS[Number(map.rot[i])]!;
      ctx.save();
      ctx.translate(x + 0.5 + dx * 0.75, y + 0.5 + dy * 0.75);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = 'rgba(255,209,102,0.95)';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 0.04;
      ctx.beginPath();
      ctx.moveTo(0.22, 0);
      ctx.lineTo(-0.12, -0.18);
      ctx.lineTo(-0.12, 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (hover) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 0.08;
      ctx.strokeRect(hover[0] + 0.04, hover[1] + 0.04, 0.92, 0.92);
    }
  }, [map, cs, W, H, rotated, hover]);

  const cellOf = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    if (rotated) return [Math.floor(sy / cs), Math.floor((W - sx) / cs)];
    return [Math.floor(sx / cs), Math.floor(sy / cs)];
  };

  return (
    <div ref={wrap} className="absolute inset-0 grid place-items-center">
      <canvas
        ref={canvas}
        data-editor-canvas
        style={{ width: W, height: H, touchAction: 'none' }}
        className="rounded-lg shadow-[0_10px_40px_rgba(0,0,0,0.5)]"
        onPointerDown={(e) => {
          if (down.current !== null) return; // zweiter Finger ignorieren
          down.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          const [x, y] = cellOf(e);
          onDown(x, y);
        }}
        onPointerMove={(e) => {
          const [x, y] = cellOf(e);
          if (e.pointerType === 'mouse') setHover(inside(map, x, y) ? [x, y] : null);
          if (down.current === e.pointerId) onMove(x, y);
        }}
        onPointerUp={(e) => {
          if (down.current !== e.pointerId) return;
          down.current = null;
          onUp();
        }}
        onPointerCancel={() => {
          down.current = null;
          onUp();
        }}
        onPointerLeave={() => setHover(null)}
      />
    </div>
  );
}
