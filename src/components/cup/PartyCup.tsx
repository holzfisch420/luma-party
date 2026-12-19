/**
 * Party-Pokal: Gesamtwertung des Abends über alle Spiele.
 * - CupCeremony: große Siegerehrung am Fernseher (Balken überholen sich, Krone, Feuerwerk)
 * - CupChip: kleiner Hinweis am Fernseher nach jedem Spiel (Wer führt? Wer ist aufgestiegen?)
 * - CupCard: eigene Platzierung auf dem Handy (+ Steuerung für die Spielleitung)
 */
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Crown, Flame, RotateCcw, Trophy, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { playSfx } from '../../app/audio/sfx';
import { haptics } from '../../app/haptics';
import { getSocket } from '../../app/session/socket';
import { getGameMeta } from '../../games/game-catalog';
import { cupTitle, type CupEntry, type CupState } from '../../shared/cup';
import type { RoomSnapshot } from '../../shared/types/room';
import { FxCanvas, type FxApi } from '../fx/FxCanvas';
import { PlayerAvatar } from '../lobby/PlayerAvatar';

const GOLD = '#f5c542';
const MEDAL = ['#f5c542', '#c9d3de', '#e0a272'];

export const showCup = (open: boolean) => getSocket().emit('room:showCup', { open });

/** Reihenfolge vor dem letzten Spiel (für das Überhol-Schauspiel) */
function previousOrder(cup: CupState): CupEntry[] {
  return [...cup.entries].sort((a, b) => (a.prevRank ?? 99) - (b.prevRank ?? 99) || b.points - b.delta - (a.points - a.delta) || a.name.localeCompare(b.name));
}

function RankArrow({ e, big }: { e: CupEntry; big?: boolean }) {
  const cls = big ? 'size-[1.6vw]' : 'size-3.5';
  if (e.prevRank === null) return <span className={`rounded-full bg-cyan px-1.5 font-black uppercase text-white ${big ? 'text-[0.8vw]' : 'text-[9px]'}`}>neu</span>;
  if (e.prevRank > e.rank) return <ArrowUp className={`${cls} text-[#3fbf5a]`} strokeWidth={3.5} />;
  if (e.prevRank < e.rank) return <ArrowDown className={`${cls} text-[#f0474f]`} strokeWidth={3.5} />;
  return <span className={`${big ? 'text-[1vw]' : 'text-xs'} font-black text-white/40`}>–</span>;
}

/** große Siegerehrung am Fernseher */
export function CupCeremony({ room }: { room: RoomSnapshot }) {
  return <AnimatePresence>{room.cupOpen && room.cup.games > 0 && <Ceremony key={room.cup.games} cup={room.cup} />}</AnimatePresence>;
}

function Ceremony({ cup }: { cup: CupState }) {
  const fx = useRef<FxApi>(null);
  const [revealed, setRevealed] = useState(false);
  const before = useMemo(() => previousOrder(cup), [cup]);
  const rows = (revealed ? cup.entries : before).slice(0, 8);
  const max = Math.max(1, ...cup.entries.map((e) => e.points));
  const leader = cup.entries[0];
  const leaders = cup.entries.filter((e) => e.rank === 1);
  const lastRound = cup.rounds[cup.rounds.length - 1];

  useEffect(() => {
    playSfx('drumroll', { vol: 0.8 });
    const a = setTimeout(() => {
      setRevealed(true);
      playSfx('whoosh-big', { vol: 0.7 });
      playSfx('points', { vol: 0.6, delay: 0.2 });
    }, 2200);
    const b = setTimeout(() => {
      playSfx('fanfare');
      playSfx('cheer', { vol: 0.7, delay: 0.3 });
      fx.current?.fireworks(6, [GOLD, '#ffffff', '#ff7eb6', '#7be0f5']);
      fx.current?.confettiRain(4, [GOLD, '#fff3c4', '#ffffff', '#e0a272']);
    }, 3300);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.45 }}
      className="fixed inset-0 z-[90] flex flex-col items-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_0%,#3a2a6e_0%,#160f33_55%,#0a0718_100%)] text-white"
      data-testid="cup-ceremony"
    >
      {/* drehende Lichtstrahlen hinter dem Pokal */}
      <motion.div
        className="pointer-events-none absolute left-1/2 top-[14vh] size-[150vmax] -translate-x-1/2 -translate-y-1/2 opacity-40"
        style={{ background: `repeating-conic-gradient(from 0deg, ${GOLD}33 0deg 8deg, transparent 8deg 24deg)`, maskImage: 'radial-gradient(circle, black 0%, transparent 55%)', WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 55%)' }}
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 40, ease: 'linear' }}
      />
      {/* funkelnde Sterne */}
      {Array.from({ length: 26 }).map((_, i) => (
        <motion.span
          key={i}
          className="pointer-events-none absolute size-1 rounded-full bg-white"
          style={{ left: `${(i * 41) % 100}%`, top: `${(i * 23) % 100}%` }}
          animate={{ opacity: [0.1, 0.9, 0.1], scale: [0.6, 1.4, 0.6] }}
          transition={{ repeat: Infinity, duration: 2 + (i % 5) * 0.6, delay: (i % 7) * 0.3 }}
        />
      ))}

      <FxCanvas ref={fx} className="pointer-events-none absolute inset-0 z-20 size-full" />

      <div className="relative z-10 flex w-full max-w-[min(92vw,1500px)] flex-1 flex-col items-center px-[3vw] pb-[3vh] pt-[3vh]">
        {/* Pokal */}
        <motion.div initial={{ y: -80, scale: 0.4, rotate: -20 }} animate={{ y: 0, scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 12 }} className="relative">
          <motion.div className="absolute inset-0 rounded-full blur-3xl" style={{ background: GOLD }} animate={{ opacity: [0.35, 0.7, 0.35] }} transition={{ repeat: Infinity, duration: 2.2 }} />
          <motion.div animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}>
            <Trophy className="relative size-[min(13vh,9vw)] fill-[#f5c542] text-[#a87a0c] drop-shadow-[0_8px_0_rgba(0,0,0,0.35)]" strokeWidth={1.6} />
          </motion.div>
        </motion.div>
        <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="mt-[1vh] bg-gradient-to-b from-[#fff3c4] to-[#f5c542] bg-clip-text text-[min(7vh,5vw)] font-black leading-none tracking-tight text-transparent drop-shadow-[0_4px_0_rgba(0,0,0,0.35)]">
          Party-Pokal
        </motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }} className="mt-[0.8vh] text-[min(2.4vh,1.5vw)] font-black uppercase tracking-[0.25em] text-white/60">
          Gesamtwertung nach {cup.games} {cup.games === 1 ? 'Spiel' : 'Spielen'}
          {lastRound && ` · zuletzt ${getGameMeta(lastRound.gameId)?.name ?? 'Spiel'}`}
        </motion.p>

        {/* Rangliste mit Balken – erst der alte Stand, dann wird überholt */}
        <LayoutGroup>
          <div className="mt-[2.5vh] flex w-full flex-1 flex-col justify-center gap-[1.1vh]">
            {rows.map((e) => {
              const pts = revealed ? e.points : e.points - e.delta;
              const place = revealed ? e.rank : (e.prevRank ?? cup.entries.length);
              const top = revealed && e.rank === 1;
              return (
                <motion.div
                  key={e.key}
                  layout
                  transition={{ layout: { type: 'spring', stiffness: 120, damping: 18 } }}
                  className={`relative flex items-center gap-[1.2vw] rounded-[1.6vh] px-[1.2vw] py-[0.9vh] ${top ? 'bg-gradient-to-r from-[#f5c542]/30 to-white/5 ring-2 ring-[#f5c542]/80' : 'bg-white/[0.07]'}`}
                  style={{ minHeight: 'min(7.4vh, 5vw)' }}
                >
                  <div className="grid size-[min(5vh,3.2vw)] shrink-0 place-items-center rounded-full text-[min(2.8vh,1.8vw)] font-black text-[#1a1235]" style={{ background: MEDAL[place - 1] ?? 'rgba(255,255,255,0.75)' }}>
                    {place}
                  </div>
                  <div className="relative shrink-0">
                    {top && (
                      <motion.div initial={{ y: -30, opacity: 0, rotate: -30 }} animate={{ y: 0, opacity: 1, rotate: -14 }} transition={{ delay: 1.1, type: 'spring' }} className="absolute -left-[0.6vw] -top-[2.2vh] z-10">
                        <Crown className="size-[min(4vh,2.6vw)] fill-[#f5c542] text-[#a87a0c] drop-shadow" />
                      </motion.div>
                    )}
                    <PlayerAvatar name={e.name} color={e.avatarColor} avatar={e.avatar} size="md" />
                  </div>
                  <div className="w-[16vw] min-w-0 shrink-0">
                    <div className="truncate text-[min(3vh,1.9vw)] font-black leading-tight">{e.name}</div>
                    <div className="flex items-center gap-1.5 truncate text-[min(1.8vh,1.1vw)] font-bold text-white/55">
                      {e.streak >= 2 && <Flame className="size-[min(2vh,1.2vw)] text-[#ff8a1f]" />}
                      {revealed ? cupTitle(e, cup) : e.prevRank === null ? 'neu dabei' : `${e.games - (e.delta > 0 ? 1 : 0)} Spiele bisher`}
                    </div>
                  </div>
                  {/* Balken */}
                  <div className="relative h-[min(3.4vh,2.2vw)] flex-1 overflow-hidden rounded-full bg-black/30">
                    <motion.div
                      className="absolute inset-y-0 left-0 rounded-full"
                      style={{ background: `linear-gradient(90deg, ${e.avatarColor}, color-mix(in srgb, ${e.avatarColor} 55%, #fff))`, boxShadow: `0 0 18px ${e.avatarColor}88` }}
                      initial={{ width: `${((e.points - e.delta) / max) * 100}%` }}
                      animate={{ width: `${Math.max(2, (pts / max) * 100)}%` }}
                      transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
                    />
                  </div>
                  <div className="w-[6vw] shrink-0 text-right text-[min(3.6vh,2.3vw)] font-black tabular-nums" style={{ color: top ? GOLD : undefined }}>
                    {pts}
                  </div>
                  <div className="flex w-[6vw] shrink-0 items-center justify-end gap-[0.4vw]">
                    <AnimatePresence>
                      {revealed && e.delta > 0 && (
                        <motion.span initial={{ scale: 0, y: 10 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }} className="rounded-full bg-[#3fbf5a] px-[0.6vw] py-[0.2vh] text-[min(2.2vh,1.4vw)] font-black text-white">
                          +{e.delta}
                        </motion.span>
                      )}
                    </AnimatePresence>
                    {revealed && <RankArrow e={e} big />}
                  </div>
                </motion.div>
              );
            })}
            {cup.entries.length > rows.length && <div className="text-center text-[min(2vh,1.2vw)] font-bold text-white/45">+ {cup.entries.length - rows.length} weitere</div>}
          </div>
        </LayoutGroup>

        <AnimatePresence>
          {revealed && leader && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} className="mt-[2vh] rounded-full bg-[#f5c542] px-[2vw] py-[1vh] text-[min(2.8vh,1.8vw)] font-black text-[#1a1235] shadow-[0_0_40px_rgba(245,197,66,0.6)]">
              {leaders.length > 1 ? `${leaders.map((l) => l.name).join(' & ')} teilen sich die Führung!` : `${leader.name} führt mit ${leader.points} Punkten!`}
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mt-[1.4vh] text-[min(1.8vh,1.1vw)] font-bold text-white/40">Punkte je Spiel: 10 · 7 · 5 · 4 · 3 · 2 · 1 – schließen mit Esc oder per Handy</div>
      </div>
      <button onClick={() => showCup(false)} className="absolute right-[2vw] top-[2vh] z-30 grid size-[min(6vh,4vw)] place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20" aria-label="Pokal schließen">
        <X className="size-1/2" />
      </button>
      <EscClose />
    </motion.div>
  );
}

function EscClose() {
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' || ev.key === 'Backspace') {
        ev.preventDefault();
        ev.stopPropagation();
        showCup(false);
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, []);
  return null;
}

/** kleiner Hinweis am Fernseher: nach einem Spiel (Platzwechsel) oder im Home-Menü (wer führt) */
export function CupChip({ room, where }: { room: RoomSnapshot; where: 'results' | 'home' }) {
  const cup = room.cup;
  const [show, setShow] = useState(where === 'home');
  useEffect(() => {
    if (where !== 'results') return;
    setShow(false);
    const t = setTimeout(() => setShow(true), 1800);
    return () => clearTimeout(t);
  }, [where, cup.games]);
  if (cup.games === 0 || room.cupOpen) return null;
  const leaders = cup.entries.filter((e) => e.rank === 1);
  const climber = [...cup.entries].filter((e) => e.prevRank !== null && e.prevRank > e.rank).sort((a, b) => b.prevRank! - b.rank - (a.prevRank! - a.rank))[0];
  return (
    <AnimatePresence>
      {show && (
        <motion.button
          key="chip"
          initial={{ x: 60, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 60, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          onClick={() => showCup(true)}
          className={`fixed z-[65] flex items-center gap-3 rounded-full bg-[#1a1235]/90 py-2 pl-2 pr-5 text-left text-white shadow-[0_10px_30px_rgba(26,18,53,0.5)] ring-2 ring-[#f5c542]/70 backdrop-blur transition hover:scale-[1.03] ${where === 'results' ? 'right-6 top-6' : 'bottom-4 right-4'}`}
          data-testid="cup-chip"
        >
          <span className="grid size-11 place-items-center rounded-full bg-gradient-to-b from-[#fff3c4] to-[#f5c542]">
            <Trophy className="size-6 fill-[#f5c542] text-[#a87a0c]" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-[11px] font-black uppercase tracking-[0.18em] text-[#f5c542]">Party-Pokal · {cup.games} {cup.games === 1 ? 'Spiel' : 'Spiele'}</span>
            <span className="text-base font-black">
              {leaders.length > 1 ? `${leaders.map((l) => l.name).join(' & ')} vorne` : `${leaders[0]?.name} führt (${leaders[0]?.points})`}
              {where === 'results' && climber && <span className="font-bold text-[#3fbf5a]"> · {climber.name} ▲{climber.prevRank! - climber.rank}</span>}
            </span>
          </span>
          <div className="ml-1 flex -space-x-2">
            {cup.entries.slice(0, 3).map((e) => (
              <PlayerAvatar key={e.key} name={e.name} color={e.avatarColor} avatar={e.avatar} size="sm" />
            ))}
          </div>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/** Handy: eigener Pokal-Platz + (Spielleitung) Pokal am Fernseher zeigen / neuer Abend */
export function CupCard({ room, meName, canControl, tone = 'light' }: { room: RoomSnapshot; meName: string; canControl: boolean; tone?: 'light' | 'dark' }) {
  const cup = room.cup;
  const [confirm, setConfirm] = useState(false);
  const [open, setOpen] = useState(false);
  const me = cup.entries.find((e) => e.key === meName.trim().toLowerCase());
  useEffect(() => {
    if (me && me.delta > 0 && me.prevRank !== null && me.prevRank > me.rank) haptics.play('success');
  }, [cup.games]); // eslint-disable-line react-hooks/exhaustive-deps
  if (cup.games === 0) return null;
  const dark = tone === 'dark';
  return (
    <div className={`w-full rounded-[26px] p-3 shadow-[0_14px_30px_-16px_rgba(26,18,53,0.8)] ${dark ? 'bg-[#1a1235] text-white' : 'bg-gradient-to-br from-[#1a1235] to-[#3a2a6e] text-white'}`} data-testid="cup-card">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 text-left">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-[#fff3c4] to-[#f5c542]">
          <Trophy className="size-7 fill-[#f5c542] text-[#a87a0c]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-black uppercase tracking-[0.16em] text-[#f5c542]">Party-Pokal · {cup.games} {cup.games === 1 ? 'Spiel' : 'Spiele'}</span>
          {me ? (
            <span className="flex items-center gap-2 text-xl font-black">
              {me.rank}. Platz · {me.points} P.
              {me.delta > 0 && <span className="rounded-full bg-[#3fbf5a] px-2 text-sm">+{me.delta}</span>}
              <RankArrow e={me} />
            </span>
          ) : (
            <span className="block text-lg font-black">Noch keine Punkte</span>
          )}
        </span>
        <span className="text-sm font-black text-white/50">{open ? '▲' : '▼'}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-3 flex flex-col gap-1">
              {cup.entries.map((e) => (
                <div key={e.key} className={`flex items-center gap-2 rounded-xl px-2 py-1.5 ${e === me ? 'bg-white/15' : ''}`}>
                  <span className="w-6 text-center font-black tabular-nums text-white/60">{e.rank}.</span>
                  <PlayerAvatar name={e.name} color={e.avatarColor} avatar={e.avatar} size="xs" />
                  <span className="flex-1 truncate font-extrabold">{e.name}</span>
                  {e.rank === 1 && <Crown className="size-4 fill-[#f5c542] text-[#f5c542]" />}
                  <span className="w-10 text-right font-black tabular-nums">{e.points}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {canControl && (
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => {
              haptics.play('medium');
              showCup(!room.cupOpen);
            }}
            className="flex-1 rounded-2xl bg-[#f5c542] px-3 py-2.5 font-black text-[#1a1235] active:scale-95"
          >
            {room.cupOpen ? 'Siegerehrung schließen' : '🏆 Siegerehrung am TV'}
          </button>
          <button
            onClick={() => {
              if (!confirm) return setConfirm(true);
              haptics.play('heavy');
              getSocket().emit('room:resetCup');
              setConfirm(false);
            }}
            onBlur={() => setConfirm(false)}
            className={`flex items-center gap-1.5 rounded-2xl px-3 py-2.5 text-sm font-black active:scale-95 ${confirm ? 'bg-[#f0474f] text-white' : 'bg-white/10 text-white/80'}`}
            aria-label="Pokal zurücksetzen"
          >
            <RotateCcw className="size-4" /> {confirm ? 'Sicher?' : 'Neu'}
          </button>
        </div>
      )}
    </div>
  );
}

/** Handy: solange die Siegerehrung läuft, zeigt das Handy den Hinweis „Schau zum Fernseher“ */
export function CupPhoneOverlay({ room, meName, canControl }: { room: RoomSnapshot; meName: string; canControl: boolean }) {
  if (!room.cupOpen) return null;
  const me = room.cup.entries.find((e) => e.key === meName.trim().toLowerCase());
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[85] flex flex-col items-center justify-center gap-5 bg-[radial-gradient(ellipse_at_50%_0%,#3a2a6e_0%,#160f33_60%,#0a0718_100%)] p-6 text-center text-white">
      <motion.div animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 2.6 }}>
        <Trophy className="size-24 fill-[#f5c542] text-[#a87a0c] drop-shadow-[0_0_30px_rgba(245,197,66,0.6)]" strokeWidth={1.6} />
      </motion.div>
      <div>
        <div className="text-sm font-black uppercase tracking-[0.2em] text-[#f5c542]">Siegerehrung</div>
        <div className="mt-1 text-3xl font-black">Schau zum Fernseher!</div>
      </div>
      {me && (
        <div className="rounded-3xl bg-white/10 px-6 py-4">
          <div className="text-5xl font-black" style={{ color: MEDAL[me.rank - 1] ?? '#fff' }}>
            {me.rank}. Platz
          </div>
          <div className="mt-1 font-bold text-white/70">
            {me.points} Pokalpunkte · {me.wins}× Sieg
          </div>
        </div>
      )}
      {canControl && (
        <button onClick={() => showCup(false)} className="rounded-2xl bg-[#f5c542] px-6 py-3 text-lg font-black text-[#1a1235] active:scale-95">
          Siegerehrung schließen
        </button>
      )}
    </motion.div>
  );
}
