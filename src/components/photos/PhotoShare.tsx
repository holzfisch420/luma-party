import { AnimatePresence, motion } from 'framer-motion';
import { Camera, ImagePlus, Loader2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { downscalePhoto } from '../../app/photos/downscale';
import { emitWithAck, getSocket } from '../../app/session/socket';
import { haptics } from '../../app/haptics';
import { PHOTO_CAPTION_MAX, PHOTO_MAX_PER_PLAYER, photoUrl, type MyPhoto } from '../../shared/photos';
import type { RoomSnapshot } from '../../shared/types/room';

/**
 * Handy: Fotos aus der Galerie teilen (für „Was ist das?“ und „Wessen Foto?“).
 * Jedes Bild wird vor dem Hochladen verkleinert; optional mit kurzer Beschreibung.
 */
export function PhotoShare({ room, highlight = false }: { room: RoomSnapshot; highlight?: boolean }) {
  const [photos, setPhotos] = useState<MyPhoto[]>([]);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    emitWithAck<MyPhoto[]>('photo:mine')
      .then(setPhotos)
      .catch(() => {});
  }, []);
  // Freigabe durch die Spielleitung ändert die Zahlen im Raum → eigene Liste nachladen
  const approvedTotal = Object.values(room.photoCounts ?? {}).reduce((a, b) => a + b, 0);
  useEffect(refresh, [refresh, room.code, approvedTotal, room.photoPending]);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const list = [...files].slice(0, Math.max(0, PHOTO_MAX_PER_PLAYER - photos.length));
    if (!list.length) return setError(`Du hast schon ${PHOTO_MAX_PER_PLAYER} Fotos geteilt.`);
    setBusy({ done: 0, total: list.length });
    for (let i = 0; i < list.length; i++) {
      try {
        const blob = await downscalePhoto(list[i]!);
        const { id } = await emitWithAck<{ id: string }>('photo:add', { data: await blob.arrayBuffer() });
        setPhotos((p) => [...p, { id, caption: '', approved: false }]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Ein Foto konnte nicht geteilt werden.');
      }
      setBusy({ done: i + 1, total: list.length });
    }
    setBusy(null);
    haptics.play('success');
    if (input.current) input.current.value = '';
  };

  const remove = (id: string) => {
    setPhotos((p) => p.filter((x) => x.id !== id));
    getSocket().emit('photo:remove', { id });
  };
  const caption = (id: string, text: string) => setPhotos((p) => p.map((x) => (x.id === id ? { ...x, caption: text } : x)));
  const saveCaption = (id: string, text: string) => getSocket().emit('photo:caption', { id, caption: text });

  const total = Object.values(room.photoCounts ?? {}).reduce((a, b) => a + b, 0);

  return (
    <div className={`rounded-[28px] p-4 ${highlight ? 'bg-gradient-to-br from-fuchsia-600 to-violet-700 text-white shadow-[0_18px_40px_-18px_rgba(109,40,217,0.8)]' : 'home-panel'}`}>
      <div className="flex items-center gap-3">
        <div className={`grid size-11 shrink-0 place-items-center rounded-2xl ${highlight ? 'bg-white/20' : 'bg-fuchsia-100 text-fuchsia-600'}`}>
          <Camera className="size-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-lg font-black leading-tight">Fotos für Foto-Spiele</div>
          <div className={`text-xs font-bold ${highlight ? 'text-white/75' : 'text-home-muted'}`}>
            Du: {photos.length} · freigegeben: {total}
            {room.photoPending > 0 && ` · ${room.photoPending} warten`}
          </div>
        </div>
      </div>
      <p className={`mt-2 text-sm font-bold ${highlight ? 'text-white/85' : 'text-home-muted'}`}>
        Teile ein paar Bilder aus deiner Galerie. Sie werden verkleinert, nur in diesem Raum gezeigt und gelöscht, wenn du gehst. Die Spielleitung gibt jedes Foto kurz frei. Mit Beschreibung kommen sie auch in „Was ist das?“.
      </p>

      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void pick(e.target.files)} />
      <button
        type="button"
        disabled={!!busy}
        onClick={() => input.current?.click()}
        className={`mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-base font-black shadow active:scale-[0.98] disabled:opacity-70 ${highlight ? 'bg-white text-violet-700' : 'bg-fuchsia-600 text-white'}`}
      >
        {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
        {busy ? `Wird geteilt … ${busy.done}/${busy.total}` : 'Fotos aus der Galerie wählen'}
      </button>
      {error && <p className={`mt-2 text-sm font-bold ${highlight ? 'text-amber-200' : 'text-rose-500'}`}>{error}</p>}

      {photos.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          <AnimatePresence initial={false}>
            {photos.map((p) => (
              <motion.div key={p.id} layout initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} className="flex flex-col gap-1">
                <div className="relative aspect-square overflow-hidden rounded-xl bg-black/10">
                  <img src={photoUrl(room.code, p.id)} alt="" className="size-full object-cover" loading="lazy" />
                  {!p.approved && (
                    <span className="absolute inset-x-1 bottom-1 rounded-md bg-black/65 px-1 py-0.5 text-center text-[10px] font-black text-amber-200">⏳ wartet auf Freigabe</span>
                  )}
                  <button
                    type="button"
                    aria-label="Foto löschen"
                    onClick={() => remove(p.id)}
                    className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/60 text-white"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <input
                  value={p.caption}
                  maxLength={PHOTO_CAPTION_MAX}
                  placeholder="Was ist drauf?"
                  onChange={(e) => caption(p.id, e.target.value)}
                  onBlur={(e) => saveCaption(p.id, e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  className={`w-full rounded-lg px-2 py-1 text-xs font-bold outline-none ${highlight ? 'bg-white/20 text-white placeholder:text-white/60' : 'border border-home-line bg-white'}`}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
