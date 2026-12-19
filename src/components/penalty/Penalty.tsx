/**
 * Verlierer-Strafe: Die Spielleitung legt fest, was der letzte Platz tun muss (z. B. „1 Bier“).
 * Am Ende jedes Spiels wird die Strafe groß auf Fernseher und Handys enthüllt.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { Siren } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { playSfx } from '../../app/audio/sfx';
import { haptics } from '../../app/haptics';
import { getSocket } from '../../app/session/socket';
import type { GameResults } from '../../shared/types/game';
import type { RoomSnapshot } from '../../shared/types/room';
import { PlayerAvatar } from '../lobby/PlayerAvatar';

export const PENALTY_PRESETS = ['1 Bier', '2 Schlücke', '1 Shot', 'Nächste Runde zahlen', '10 Liegestütze', 'Ein Lied singen'];

/** passendes Emoji zur Strafe */
export function penaltyEmoji(text: string): string {
  const t = text.toLowerCase();
  if (/bier|stange|pint/.test(t)) return '🍺';
  if (/shot|kurz|schnaps|tequila|vodka|wodka/.test(t)) return '🥃';
  if (/wein|prosecco|sekt|cüpli/.test(t)) return '🍷';
  if (/schluck|trink|ex/.test(t)) return '🍻';
  if (/zahl|runde|geld|chf|fr\./.test(t)) return '💸';
  if (/liegest|kniebeug|sport|hampel/.test(t)) return '💪';
  if (/sing|lied|tanz/.test(t)) return '🎤';
  return '😈';
}

/** wer hat verloren (letzter Platz, nur wenn nicht alle gleich) */
export function penaltyLosers(results: GameResults): string[] {
  // Zuschauende (z. B. beim Schach-Duell) bekommen keine Strafe
  const only = results.participants ? new Set(results.participants) : null;
  const entries = only ? results.entries.filter((e) => only.has(e.playerId)) : results.entries;
  if (entries.length < 2) return [];
  const worst = Math.max(...entries.map((e) => e.rank));
  if (worst <= Math.min(...entries.map((e) => e.rank))) return [];
  return entries.filter((e) => e.rank === worst).map((e) => e.playerId);
}

/** Eingabe am Handy der Spielleitung (andere sehen nur, was gilt) */
export function PenaltyEditor({ room, canEdit }: { room: RoomSnapshot; canEdit: boolean }) {
  const [draft, setDraft] = useState(room.penalty);
  useEffect(() => setDraft(room.penalty), [room.penalty]);
  const set = (text: string) => {
    haptics.play('light');
    getSocket().emit('room:setPenalty', { text });
  };
  if (!canEdit) {
    if (!room.penalty) return null;
    return (
      <div className="flex items-center gap-3 rounded-[24px] bg-[#7a1020] px-4 py-3 text-white shadow-[0_14px_30px_-16px_rgba(122,16,32,0.9)]">
        <span className="text-3xl">{penaltyEmoji(room.penalty)}</span>
        <div className="min-w-0">
          <div className="text-[11px] font-black uppercase tracking-[0.16em] text-white/70">Strafe für den letzten Platz</div>
          <div className="truncate text-xl font-black">{room.penalty}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-[28px] bg-gradient-to-br from-[#7a1020] to-[#b3261e] p-4 text-white shadow-[0_18px_40px_-18px_rgba(122,16,32,0.9)]">
      <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-white/75">
        <Siren className="size-4" /> Strafe für den letzten Platz
      </div>
      <p className="mt-1 text-sm font-bold text-white/80">Gilt für alle Spiele – am Ende wird sie groß am Fernseher verkündet.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {PENALTY_PRESETS.map((p) => (
          <button key={p} onClick={() => set(p)} className={`rounded-full px-3 py-1.5 text-sm font-black transition active:scale-95 ${room.penalty === p ? 'bg-white text-[#b3261e]' : 'bg-white/15'}`}>
            {penaltyEmoji(p)} {p}
          </button>
        ))}
        <button onClick={() => set('')} className={`rounded-full px-3 py-1.5 text-sm font-black transition active:scale-95 ${!room.penalty ? 'bg-white text-[#b3261e]' : 'bg-white/15'}`}>
          Keine Strafe
        </button>
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          set(draft);
        }}
      >
        <input
          value={draft}
          maxLength={60}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Eigene Strafe, z. B. „1 Bier“"
          aria-label="Eigene Strafe"
          className="min-w-0 flex-1 rounded-2xl bg-white/95 px-4 py-3 text-base font-bold text-[#3b0a12] placeholder:text-[#3b0a12]/40"
        />
        <button type="submit" className="rounded-2xl bg-[#ffd166] px-4 font-black text-[#3b0a12] active:scale-95">
          OK
        </button>
      </form>
    </div>
  );
}

/** große Enthüllung am Spielende – Fernseher (ganzer Bildschirm) und Handy */
export function PenaltyReveal({ room, results, device, meId }: { room: RoomSnapshot; results: GameResults; device: 'host' | 'player'; meId?: string }) {
  const losers = useMemo(() => penaltyLosers(results), [results]);
  const [stage, setStage] = useState<'wait' | 'show' | 'banner'>('wait');
  const active = !!room.penalty && losers.length > 0;
  const mine = !!meId && losers.includes(meId);
  useEffect(() => {
    setStage('wait');
    if (!active) return;
    const a = setTimeout(() => {
      setStage('show');
      if (device === 'host') {
        playSfx('siren', { vol: 0.7 });
        playSfx('larp-impact', { vol: 0.9, delay: 0.5 });
        playSfx('horn', { vol: 0.6, delay: 1.2 });
      } else if (mine) haptics.play('error');
    }, 2600);
    const b = setTimeout(() => setStage('banner'), 2600 + 7500);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [active, results.finishedAt, device, mine]);
  if (!active) return null;
  const emoji = penaltyEmoji(room.penalty);
  const people = losers.map((id) => room.players.find((p) => p.id === id) ?? null).filter(Boolean);
  const names = losers.map((id) => results.entries.find((e) => e.playerId === id)?.name ?? '?');

  return (
    <AnimatePresence>
      {stage === 'show' && (
        <motion.div
          key="show"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          onClick={() => setStage('banner')}
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-[#1a0207]/90 text-white backdrop-blur-sm"
        >
          {/* Blaulicht-Strahlen */}
          <motion.div
            className="absolute left-1/2 top-1/2 size-[260vmax] -translate-x-1/2 -translate-y-1/2"
            style={{ background: 'conic-gradient(from 0deg, rgba(255,40,60,0.35) 0 12%, transparent 12% 50%, rgba(60,120,255,0.3) 50% 62%, transparent 62% 100%)' }}
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 1.6, ease: 'linear' }}
          />
          <motion.div className="absolute inset-0" animate={{ backgroundColor: ['rgba(255,0,40,0.0)', 'rgba(255,0,40,0.25)', 'rgba(255,0,40,0.0)'] }} transition={{ repeat: Infinity, duration: 0.6 }} />
          {/* Emoji-Regen */}
          {Array.from({ length: device === 'host' ? 36 : 16 }).map((_, i) => (
            <motion.span
              key={i}
              className="pointer-events-none absolute top-0 select-none"
              style={{ left: `${(i * 37) % 100}%`, fontSize: device === 'host' ? `${3 + (i % 4)}vw` : `${1.6 + (i % 3) * 0.6}rem` }}
              initial={{ y: '-15vh', rotate: 0 }}
              animate={{ y: '115vh', rotate: (i % 2 ? 1 : -1) * 540 }}
              transition={{ duration: 2.4 + (i % 5) * 0.5, delay: (i % 9) * 0.25, repeat: Infinity, ease: 'easeIn' }}
            >
              {emoji}
            </motion.span>
          ))}
          <motion.div
            initial={{ scale: 4, rotate: -12, opacity: 0 }}
            animate={{ scale: 1, rotate: -4, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 12 }}
            className={`relative font-bangers tracking-wide text-[#ffd166] [text-shadow:0.06em_0.06em_0_#7a1020,0_0_40px_rgba(255,80,80,0.8)] ${device === 'host' ? 'text-[11vw] leading-none' : 'text-7xl'}`}
          >
            STRAFE!
          </motion.div>
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }} className="relative mt-4 flex flex-wrap items-center justify-center gap-6">
            {people.map((p) => (
              <motion.div key={p!.id} animate={{ rotate: [-6, 6, -6] }} transition={{ repeat: Infinity, duration: 0.35 }}>
                <PlayerAvatar name={p!.name} color={p!.avatarColor} avatar={p!.avatar} size="xl" />
              </motion.div>
            ))}
          </motion.div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className={`relative mt-3 text-center font-black ${device === 'host' ? 'text-[3vw]' : 'text-2xl'}`}>
            {mine ? 'Du bist dran!' : `${names.join(' & ')} ${names.length > 1 ? 'sind' : 'ist'} dran!`}
          </motion.div>
          <motion.div
            initial={{ scale: 0, rotate: 10 }}
            animate={{ scale: [0, 1.25, 1], rotate: 0 }}
            transition={{ delay: 1.2, duration: 0.6 }}
            className={`relative mt-5 rounded-[2vw] border-4 border-white bg-[#e63946] px-[3vw] py-[1.2vw] text-center font-black shadow-[0_0_60px_rgba(230,57,70,0.8)] ${device === 'host' ? 'text-[5vw]' : 'px-6 py-3 text-4xl'}`}
          >
            {emoji} {room.penalty}
          </motion.div>
        </motion.div>
      )}
      {stage === 'banner' && (
        <motion.button
          key="banner"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          onClick={() => setStage('show')}
          className={`fixed z-[70] flex items-center gap-3 rounded-full bg-[#b3261e] font-black text-white shadow-[0_10px_30px_rgba(179,38,30,0.6)] ${device === 'host' ? 'bottom-6 left-6 px-6 py-3 text-2xl' : 'bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 text-base'}`}
        >
          <span className={device === 'host' ? 'text-4xl' : 'text-2xl'}>{emoji}</span>
          <span>
            {names.join(' & ')}: {room.penalty}
          </span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/** kleiner Hinweis am Fernseher (Startbildschirm), welche Strafe gilt */
export function PenaltyBadge({ room }: { room: RoomSnapshot }) {
  if (!room.penalty) return null;
  return (
    <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="pointer-events-none fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-full bg-[#b3261e] py-1.5 pl-2 pr-4 text-base font-black text-white shadow-lg">
      <span className="text-2xl">{penaltyEmoji(room.penalty)}</span> Letzter Platz: {room.penalty}
    </motion.div>
  );
}
