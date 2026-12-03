import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCountUp, useLastSeconds, usePhaseSfx } from '../../../../app/audio/hooks';
import { playSfx, preloadSfx } from '../../../../app/audio/sfx';
import { useSession } from '../../../../app/session/session-store';
import { useSecondsLeft } from '../../../../app/session/hooks';
import { PlayerAvatar } from '../../../../components/lobby/PlayerAvatar';
import type { HostViewProps } from '../../../game-types';
import { TIMING } from '../../game-config';
import type { WessenPublicState } from '../../types';
import { COLORS, Darkroom, Polaroid } from '../shared';

preloadSfx(['whoosh', 'mystery', 'blip', 'success', 'aww', 'points', 'clock-tick', 'drumroll']);

/** Entwicklungsgrad des Sofortbilds aus der Serverzeit */
function useDevelop(startsAt: number, active: boolean): number {
  const offset = useSession((s) => s.clockOffset);
  const calc = () => Math.min(1, Math.max(0, (Date.now() + offset - startsAt) / (TIMING.developSeconds * 1000)));
  const [d, setD] = useState(calc);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const loop = () => {
      const v = calc();
      setD(v);
      if (v < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [startsAt, offset, active]);
  return active ? d : calc();
}

/** Fernseher: das Foto hängt an der Leine und entwickelt sich; unten alle Mitspielenden */
export function WessenHostView({ room, state }: HostViewProps<WessenPublicState>) {
  const pub = state.public;
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const guessing = pub.phase === 'guess';
  const develop = useDevelop(pub.guessStartsAt, guessing);
  const shown = pub.phase === 'intro' ? 0 : pub.phase === 'reveal' ? 1 : develop;
  const reveal = pub.phase === 'reveal' ? pub.reveal : null;
  const players = room.players.filter((p) => pub.candidates.includes(p.id) || p.id in pub.scores);
  const owner = reveal ? room.players.find((p) => p.id === reveal.ownerId) : null;
  const voters = players.filter((p) => p.isConnected).length - 1;

  useCountUp(pub.voted.length, () => playSfx('blip', { vol: 0.5, vary: 0.1 }));
  usePhaseSfx(pub.phase, pub.round, {
    intro: () => playSfx('whoosh', { vol: 0.6 }),
    guess: () => playSfx('mystery', { vol: 0.5 }),
    reveal: () => {
      const right = reveal ? Object.values(reveal.votes).filter((v) => v === reveal.ownerId).length : 0;
      playSfx(right > 0 ? 'success' : 'aww', { vol: 0.7 });
    },
  });
  useLastSeconds(pub.phaseEndsAt, 5, () => playSfx('clock-tick', { vol: 0.5 }), guessing);

  const correct = reveal ? Object.entries(reveal.votes).filter(([, t]) => t === reveal.ownerId).map(([v]) => v) : [];
  const fooled = reveal ? Object.keys(reveal.votes).length - correct.length : 0;

  return (
    <Darkroom>
      {/* Kopf */}
      <header className="relative z-10 flex items-start justify-between px-[4vw] pt-[3vh]">
        <div>
          <div className="font-hand text-[min(5vw,9vh)] font-bold leading-none text-[#fecaca]" style={{ textShadow: '0 0 24px rgba(239,68,68,0.7)' }}>
            Wessen Foto?
          </div>
          <div className="mt-[0.6vh] text-[min(1.3vw,2.4vh)] font-black uppercase tracking-[0.3em] text-[#fca5a5]/70">
            Abzug {pub.round} von {pub.totalRounds}
          </div>
        </div>
        {guessing && (
          <motion.div
            key={secs <= 5 ? 'eilig' : 'ruhig'}
            initial={{ scale: 1.3 }}
            animate={{ scale: 1 }}
            className="mr-[5vw] mt-[2vh] grid size-[min(7vw,12vh)] place-items-center rounded-full border-4 text-[min(2.6vw,4.6vh)] font-black tabular-nums"
            style={{ borderColor: secs <= 5 ? COLORS.glow : '#fca5a5', color: secs <= 5 ? COLORS.glow : '#fee2e2', boxShadow: `0 0 30px ${secs <= 5 ? COLORS.glow : 'rgba(239,68,68,0.35)'}` }}
          >
            {secs}
          </motion.div>
        )}
      </header>

      {/* Leine mit Foto */}
      <div className="absolute inset-x-0 top-[15vh] h-[0.4vh] bg-gradient-to-r from-transparent via-[#a8a29e] to-transparent opacity-70" />
      <main className="absolute inset-x-0 top-[13vh] flex justify-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={pub.round}
            initial={{ y: '-60vh', rotate: -12 }}
            animate={{ y: 0, rotate: [8, -5, 3, -1.5, 0] }}
            exit={{ x: '80vw', rotate: 25, opacity: 0 }}
            transition={{ y: { type: 'spring', stiffness: 90, damping: 14 }, rotate: { duration: 2.4 }, x: { duration: 0.5 } }}
            style={{ transformOrigin: '50% 0%' }}
          >
            <motion.div animate={{ rotate: [-1.2, 1.2, -1.2] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }} style={{ transformOrigin: '50% 0%' }}>
              <Polaroid
                src={pub.photo.url}
                develop={shown}
                width="min(54vh, 34vw)"
                caption={
                  owner ? (
                    <motion.span initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.5 }}>
                      von {owner.name} ♥
                    </motion.span>
                  ) : (
                    <span className="opacity-50">von … ?</span>
                  )
                }
              />
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Seitenhinweise */}
      <AnimatePresence>
        {guessing && (
          <motion.div initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="absolute left-[5vw] top-[40vh] max-w-[22vw] font-hand text-[min(2.6vw,4.6vh)] leading-tight text-[#fecaca]">
            Wer hat das auf dem Handy?
            <div className="mt-[1vh] font-sans text-[min(1.3vw,2.4vh)] font-black text-[#fca5a5]/80">
              {pub.voted.length} von {Math.max(1, voters)} haben getippt
            </div>
          </motion.div>
        )}
        {reveal && (
          <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="absolute right-[5vw] top-[38vh] max-w-[24vw] text-right font-hand text-[min(2.8vw,5vh)] leading-tight text-[#fecaca]">
            {correct.length === 0 ? 'Niemand hat’s erkannt!' : correct.length === Object.keys(reveal.votes).length ? 'Alle lagen richtig!' : `${correct.length} lagen richtig`}
            {fooled > 0 && owner && <div className="mt-[1vh] font-sans text-[min(1.3vw,2.4vh)] font-black text-[#fde68a]">{owner.name} hat {fooled} getäuscht · +{reveal.gained[owner.id] ?? 0}</div>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mitspielende */}
      <footer className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-end justify-center gap-[1.8vw] px-[3vw] pb-[2.5vh]">
        {players.map((p) => {
          const voted = pub.voted.includes(p.id);
          const isOwner = reveal?.ownerId === p.id;
          const pickedBy = reveal ? Object.entries(reveal.votes).filter(([, t]) => t === p.id).map(([v]) => v) : [];
          const gained = reveal?.gained[p.id];
          return (
            <motion.div layout key={p.id} className="relative flex flex-col items-center">
              {/* wer auf diese Person getippt hat */}
              <div className="mb-[0.6vh] flex h-[min(3.2vh,2vw)] -space-x-[0.6vw]">
                <AnimatePresence>
                  {pickedBy.map((v, i) => {
                    const vp = room.players.find((x) => x.id === v);
                    return vp ? (
                      <motion.span key={v} initial={{ y: -40, opacity: 0, scale: 0.4 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ delay: 0.25 + i * 0.12 }} className="size-[min(3.2vh,2vw)]">
                        <PlayerAvatar name={vp.name} color={vp.avatarColor} avatar={vp.avatar} size="fill" />
                      </motion.span>
                    ) : null;
                  })}
                </AnimatePresence>
              </div>
              <motion.div
                animate={isOwner ? { scale: [1, 1.18, 1.1] } : { scale: 1 }}
                className="relative rounded-full"
                style={{ width: 'min(8vh, 5vw)', height: 'min(8vh, 5vw)', boxShadow: isOwner ? `0 0 0 4px ${COLORS.amber}, 0 0 36px ${COLORS.amber}` : 'none' }}
              >
                <PlayerAvatar name={p.name} color={p.avatarColor} avatar={p.avatar} size="fill" dimmed={!p.isConnected} />
                <AnimatePresence>
                  {guessing && voted && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute -right-2 -top-2 grid size-[45%] place-items-center rounded-full border-2 border-white bg-[#86efac] text-[#14532d]">
                      <Check className="size-[65%]" strokeWidth={4} />
                    </motion.span>
                  )}
                  {isOwner && (
                    <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} className="absolute -right-3 -top-3 text-[min(2vw,3.6vh)]">
                      📸
                    </motion.span>
                  )}
                </AnimatePresence>
                <AnimatePresence>
                  {gained ? (
                    <motion.span initial={{ y: 0, opacity: 0 }} animate={{ y: -40, opacity: 1 }} transition={{ delay: 0.6 }} className="absolute left-1/2 top-0 -translate-x-1/2 text-[min(1.6vw,2.8vh)] font-black" style={{ color: COLORS.amber }}>
                      +{gained}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </motion.div>
              <div className="mt-1 max-w-[10vw] truncate text-[min(1.2vw,2.2vh)] font-black">{p.name}</div>
              <div className="text-[min(1.1vw,2vh)] font-bold tabular-nums text-[#fca5a5]/70">{pub.scores[p.id] ?? 0}</div>
            </motion.div>
          );
        })}
      </footer>
    </Darkroom>
  );
}
