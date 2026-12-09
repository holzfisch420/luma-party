import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { Check, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { haptics } from '../../app/haptics';
import { emitWithAck, getSocket } from '../../app/session/socket';
import { photoUrl, type PendingPhoto } from '../../shared/photos';
import type { RoomSnapshot } from '../../shared/types/room';

/**
 * Spielleitung: geteilte Fotos freigeben, bevor sie in Foto-Spielen auftauchen.
 * Wischen wie bei einer Dating-App – rechts behalten, links löschen.
 */
export function PhotoModeration({ room }: { room: RoomSnapshot }) {
  const [open, setOpen] = useState(false);
  if (!room.photoPending && !open) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          haptics.play('light');
          setOpen(true);
        }}
        className="flex w-full items-center gap-3 rounded-[28px] bg-gradient-to-r from-rose-500 to-orange-400 p-4 text-left text-white shadow-[0_18px_40px_-18px_rgba(244,63,94,0.9)] active:scale-[0.98]"
      >
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/20">
          <ShieldCheck className="size-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-lg font-black leading-tight">
            {room.photoPending} {room.photoPending === 1 ? 'Foto wartet' : 'Fotos warten'} auf dich
          </div>
          <div className="text-xs font-bold text-white/85">Du bist Spielleitung: kurz durchwischen, erst dann wird damit gespielt.</div>
        </div>
        <span className="rounded-full bg-white px-3 py-1.5 text-sm font-black text-rose-600">Prüfen</span>
      </button>
      <AnimatePresence>{open && <ModerationDeck room={room} onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}

function ModerationDeck({ room, onClose }: { room: RoomSnapshot; onClose: () => void }) {
  const [deck, setDeck] = useState<PendingPhoto[] | null>(null);
  const [done, setDone] = useState({ ok: 0, no: 0 });

  const load = useCallback(() => {
    emitWithAck<PendingPhoto[]>('photo:pending')
      .then(setDeck)
      .catch(() => setDeck([]));
  }, []);
  useEffect(load, [load]);
  // neue Fotos kommen dazu, während das Deck leer ist
  useEffect(() => {
    if (deck && deck.length === 0 && room.photoPending > 0) load();
  }, [room.photoPending, deck, load]);

  const decide = (p: PendingPhoto, ok: boolean) => {
    haptics.play(ok ? 'success' : 'medium');
    getSocket().emit('photo:moderate', { id: p.id, ok });
    setDone((d) => (ok ? { ...d, ok: d.ok + 1 } : { ...d, no: d.no + 1 }));
    setDeck((d) => (d ? d.filter((x) => x.id !== p.id) : d));
  };

  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.name ?? '?';
  const top = deck?.[0];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex flex-col bg-slate-950 font-sans text-white safe-pt safe-pb" style={{ touchAction: 'none' }}>
      <div className="flex items-center gap-3 px-4 py-3">
        <ShieldCheck className="size-6 text-rose-400" />
        <div className="flex-1">
          <div className="text-lg font-black">Fotos freigeben</div>
          <div className="text-xs font-bold text-white/60">
            ✓ {done.ok} behalten · ✗ {done.no} gelöscht{deck ? ` · noch ${deck.length}` : ''}
          </div>
        </div>
        <button type="button" onClick={onClose} className="rounded-full bg-white/10 px-4 py-2 text-sm font-black">
          Fertig
        </button>
      </div>

      <div className="relative mx-4 min-h-0 flex-1">
        {deck === null ? (
          <div className="grid size-full place-items-center text-white/60">Lädt …</div>
        ) : !top ? (
          <div className="grid size-full place-items-center text-center">
            <div>
              <div className="text-6xl">🎉</div>
              <div className="mt-3 text-2xl font-black">Alles geprüft!</div>
              <button type="button" onClick={onClose} className="mt-6 rounded-2xl bg-white px-6 py-3 font-black text-slate-900">
                Zurück
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* nächste Karte dahinter */}
            {deck[1] && (
              <div className="absolute inset-0 scale-95 overflow-hidden rounded-[28px] bg-slate-800 opacity-60">
                <img src={photoUrl(room.code, deck[1].id)} alt="" className="size-full object-cover" />
              </div>
            )}
            <AnimatePresence>
              <SwipeCard key={top.id} photo={top} url={photoUrl(room.code, top.id)} owner={nameOf(top.ownerId)} onDecide={(ok) => decide(top, ok)} />
            </AnimatePresence>
          </>
        )}
      </div>

      {top && (
        <div className="flex items-center justify-center gap-10 py-5">
          <button type="button" aria-label="Löschen" onClick={() => decide(top, false)} className="grid size-20 place-items-center rounded-full border-4 border-rose-500 bg-slate-900 text-rose-500 shadow-xl active:scale-90">
            <X className="size-10" strokeWidth={3} />
          </button>
          <button type="button" aria-label="Behalten" onClick={() => decide(top, true)} className="grid size-20 place-items-center rounded-full border-4 border-emerald-400 bg-slate-900 text-emerald-400 shadow-xl active:scale-90">
            <Check className="size-10" strokeWidth={3} />
          </button>
        </div>
      )}
    </motion.div>
  );
}

function SwipeCard({ photo, url, owner, onDecide }: { photo: PendingPhoto; url: string; owner: string; onDecide: (ok: boolean) => void }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-14, 14]);
  const yes = useTransform(x, [30, 140], [0, 1]);
  const no = useTransform(x, [-140, -30], [1, 0]);
  const [exitX, setExitX] = useState(0);

  const onEnd = (_: unknown, info: PanInfo) => {
    const v = info.offset.x + info.velocity.x * 0.2;
    if (v > 120) {
      setExitX(600);
      onDecide(true);
    } else if (v < -120) {
      setExitX(-600);
      onDecide(false);
    }
  };

  return (
    <motion.div
      drag="x"
      dragSnapToOrigin
      onDragEnd={onEnd}
      style={{ x, rotate }}
      initial={{ scale: 0.95, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ x: exitX || 0, opacity: 0, transition: { duration: 0.25 } }}
      className="absolute inset-0 cursor-grab overflow-hidden rounded-[28px] bg-slate-800 shadow-2xl"
    >
      <img src={url} alt="" draggable={false} className="pointer-events-none size-full object-cover" />
      <motion.div style={{ opacity: yes }} className="absolute left-5 top-6 -rotate-12 rounded-xl border-4 border-emerald-400 px-3 py-1 text-3xl font-black text-emerald-400">
        BEHALTEN
      </motion.div>
      <motion.div style={{ opacity: no }} className="absolute right-5 top-6 rotate-12 rounded-xl border-4 border-rose-500 px-3 py-1 text-3xl font-black text-rose-500">
        WEG
      </motion.div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-5 pt-16">
        <div className="text-2xl font-black">von {owner}</div>
        {photo.caption && <div className="text-base font-bold text-white/80">„{photo.caption}“</div>}
      </div>
    </motion.div>
  );
}
