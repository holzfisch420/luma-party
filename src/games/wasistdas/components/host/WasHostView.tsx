import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCountUp, useLastSeconds, usePhaseSfx } from '../../../../app/audio/hooks';
import { playSfx, preloadSfx } from '../../../../app/audio/sfx';
import { useGameEvent, useSecondsLeft } from '../../../../app/session/hooks';
import { PlayerAvatar } from '../../../../components/lobby/PlayerAvatar';
import type { HostViewProps } from '../../../game-types';
import { CATEGORY_LABELS } from '../../game-config';
import type { WasPublicState, WrongGuessEvent } from '../../types';
import { CHOICE_COLORS, COLORS, modeLabel, MysteryPicture, useRevealProgress } from '../shared';

preloadSfx(['question', 'points', 'boing', 'reveal', 'clock-tick', 'swish', 'fail']);

interface Bubble extends WrongGuessEvent {
  key: number;
  x: number;
}

/** Fernseher: grosses Bild in der Mitte, Spieler unten, falsche Tipps steigen als Blasen auf */
export function WasHostView({ room, state }: HostViewProps<WasPublicState>) {
  const pub = state.public;
  const guessing = pub.phase === 'guess';
  const progress = useRevealProgress(pub.guessStartsAt, guessing ? pub.phaseEndsAt : pub.guessStartsAt + 1, guessing);
  const shown = pub.phase === 'reveal' ? 1 : pub.phase === 'intro' ? 0 : progress;
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const players = room.players.filter((p) => p.id in pub.scores);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);

  useGameEvent<WrongGuessEvent>('wrong', (e) => {
    const b = { ...e, key: Date.now() + Math.random(), x: 8 + Math.random() * 84 };
    setBubbles((list) => [...list.slice(-14), b]);
    playSfx('boing', { vol: 0.35, vary: 0.2 });
    setTimeout(() => setBubbles((list) => list.filter((x) => x.key !== b.key)), 4200);
  });
  useEffect(() => setBubbles([]), [pub.round]);

  usePhaseSfx(pub.phase, pub.round, {
    intro: () => playSfx('swish', { vol: 0.6 }),
    guess: () => playSfx('question', { vol: 0.5 }),
    reveal: () => (pub.solved.length > 0 ? playSfx('reveal', { vol: 0.7 }) : playSfx('fail', { vol: 0.5 })),
  });
  useCountUp(pub.solved.length, () => playSfx('points', { vol: 0.7 }));
  useLastSeconds(pub.phaseEndsAt, 5, () => playSfx('clock-tick', { vol: 0.5 }), guessing);

  const ranked = [...players].sort((a, b) => (pub.scores[b.id] ?? 0) - (pub.scores[a.id] ?? 0));

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden text-white" style={{ background: `radial-gradient(ellipse at 50% 35%, #3b1d7a 0%, ${COLORS.bg} 70%)` }}>
      {/* Bühnenlichter */}
      <div className="pointer-events-none absolute -left-[10vw] top-0 h-[120vh] w-[30vw] rotate-[18deg] bg-gradient-to-b from-pink-500/25 to-transparent blur-2xl" />
      <div className="pointer-events-none absolute -right-[10vw] top-0 h-[120vh] w-[30vw] -rotate-[18deg] bg-gradient-to-b from-cyan-400/20 to-transparent blur-2xl" />

      {/* Kopf */}
      <header className="relative z-10 flex items-center justify-between px-[3vw] pt-[2.5vh]">
        <div className="flex items-center gap-4">
          <div className="font-black italic leading-none tracking-tight" style={{ fontSize: 'min(4.2vw, 7vh)', textShadow: `0 0 24px ${COLORS.neon}` }}>
            Was ist das<span style={{ color: COLORS.gold }}>?</span>
          </div>
          <span className="rounded-full bg-white/10 px-4 py-1.5 text-[min(1.3vw,2.4vh)] font-black uppercase tracking-[0.15em]">
            Runde {pub.round}/{pub.totalRounds}
          </span>
          <span className="rounded-full px-4 py-1.5 text-[min(1.3vw,2.4vh)] font-black" style={{ background: COLORS.violet }}>
            {CATEGORY_LABELS[pub.picture.category].icon} {modeLabel(pub.mode)}
          </span>
        </div>
        {guessing && (
          <div className="mr-[5vw] mt-[2vh]">
            <TimerRing secs={secs} progress={1 - progress} />
          </div>
        )}
      </header>

      {/* Bild + Auswahl */}
      <main className="relative z-10 flex min-h-0 flex-1 items-center justify-center gap-[4vw] px-[3vw]">
        <motion.div
          key={pub.round}
          initial={{ scale: 0.4, rotate: -8, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 180, damping: 16 }}
          className="relative rounded-[3.6vh] p-[0.9vh] shadow-[0_0_80px_-10px_rgba(244,114,182,0.6)]"
          style={{ background: `linear-gradient(135deg, ${COLORS.neon}, ${COLORS.violet}, ${COLORS.cyan})` }}
        >
          <MysteryPicture picture={pub.picture} mode={pub.mode} progress={shown} size="min(60vh, 42vw)" />
          {pub.phase === 'intro' && (
            <div className="absolute inset-[0.9vh] grid place-items-center rounded-[3vh] bg-[#140f2e]">
              <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.25, 1] }} transition={{ duration: 0.6 }} className="text-center">
                <div className="text-[min(18vh,12vw)] font-black leading-none" style={{ color: COLORS.gold }}>
                  ?
                </div>
                <div className="mt-2 text-[min(2.4vw,4vh)] font-black">{CATEGORY_LABELS[pub.picture.category].label}</div>
              </motion.div>
            </div>
          )}
        </motion.div>

        {pub.choices && (
          <div className="flex w-[30vw] flex-col gap-[1.8vh]">
            {pub.choices.map((c, i) => {
              const right = pub.reveal?.answer === c;
              const dim = pub.reveal && !right;
              return (
                <motion.div
                  key={c}
                  initial={{ x: 60, opacity: 0 }}
                  animate={{ x: 0, opacity: dim ? 0.3 : 1, scale: right ? 1.06 : 1 }}
                  transition={{ delay: 0.1 * i }}
                  className="flex items-center gap-4 rounded-[2vh] px-[1.4vw] py-[1.8vh] text-[min(2vw,3.6vh)] font-black shadow-lg"
                  style={{ background: CHOICE_COLORS[i] }}
                >
                  <span className="grid size-[1.6em] shrink-0 place-items-center rounded-full bg-black/25 text-[0.8em]">{'ABCD'[i]}</span>
                  <span className="line-clamp-2 leading-tight" style={{ fontSize: c.length > 24 ? '0.75em' : undefined }}>{c}</span>
                  {right && <Check className="ml-auto size-[1.2em] shrink-0" strokeWidth={4} />}
                </motion.div>
              );
            })}
            {guessing && (
              <div className="text-center text-[min(1.3vw,2.4vh)] font-bold text-white/60">
                {pub.answered.length} von {players.length} haben getippt
              </div>
            )}
          </div>
        )}

        {/* Auflösung */}
        <AnimatePresence>
          {pub.phase === 'reveal' && pub.reveal && (
            <motion.div
              initial={{ y: 80, opacity: 0, scale: 0.7 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 15 }}
              className="absolute bottom-[1vh] left-1/2 z-20 -translate-x-1/2 rounded-[2.4vh] px-[3vw] py-[1.6vh] text-center shadow-2xl"
              style={{ background: COLORS.gold, color: '#1b1033' }}
            >
              <div className="text-[min(1.2vw,2.2vh)] font-black uppercase tracking-[0.25em] opacity-70">Es war</div>
              <div className="max-w-[80vw] truncate text-[min(4vw,7vh)] font-black leading-tight">{pub.reveal.answer}</div>
              {pub.reveal.ownerId && (
                <div className="mt-[0.4vh] text-[min(1.5vw,2.7vh)] font-black opacity-80">📸 Foto von {room.players.find((p) => p.id === pub.reveal!.ownerId)?.name ?? '?'}</div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Spieler */}
      <footer className="relative z-10 flex flex-wrap items-end justify-center gap-[1.6vw] px-[3vw] pb-[2.5vh] pt-[1vh]">
        {ranked.map((p) => {
          const pos = pub.solved.indexOf(p.id);
          const gained = pub.reveal?.gained[p.id];
          return (
            <motion.div layout key={p.id} className="relative flex flex-col items-center">
              <div className="relative" style={{ width: 'min(8vh, 5vw)', height: 'min(8vh, 5vw)' }}>
                <PlayerAvatar name={p.name} color={p.avatarColor} avatar={p.avatar} size="fill" dimmed={!p.isConnected} />
                <AnimatePresence>
                  {pos >= 0 && (
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                      className="absolute -right-2 -top-2 grid size-[45%] place-items-center rounded-full border-2 border-white text-[min(1.3vw,2.2vh)] font-black text-[#1b1033]"
                      style={{ background: pos === 0 ? COLORS.gold : '#86efac' }}
                    >
                      {pos === 0 ? '1.' : <Check className="size-[65%]" strokeWidth={4} />}
                    </motion.span>
                  )}
                </AnimatePresence>
                <AnimatePresence>
                  {gained ? (
                    <motion.span initial={{ y: 0, opacity: 0 }} animate={{ y: -34, opacity: 1 }} className="absolute left-1/2 top-0 -translate-x-1/2 text-[min(1.6vw,2.8vh)] font-black" style={{ color: COLORS.gold }}>
                      +{gained}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </div>
              <div className="mt-1 max-w-[10vw] truncate text-[min(1.2vw,2.2vh)] font-black">{p.name}</div>
              <div className="text-[min(1.1vw,2vh)] font-bold text-white/60 tabular-nums">{pub.scores[p.id] ?? 0}</div>
            </motion.div>
          );
        })}
      </footer>

      {/* falsche Tipps steigen auf */}
      <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
        <AnimatePresence>
          {bubbles.map((b) => {
            const p = room.players.find((x) => x.id === b.playerId);
            return (
              <motion.div
                key={b.key}
                initial={{ y: '95vh', opacity: 0, scale: 0.5 }}
                animate={{ y: '8vh', opacity: [0, 1, 1, 0], scale: 1, rotate: [0, -4, 4, 0] }}
                transition={{ duration: 4, ease: 'easeOut' }}
                className="absolute flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[min(1.5vw,2.6vh)] font-black text-[#1b1033] shadow-xl"
                style={{ left: `${b.x}%` }}
              >
                {p && (
                  <span className="size-[1.6em]">
                    <PlayerAvatar name={p.name} color={p.avatarColor} avatar={p.avatar} size="fill" />
                  </span>
                )}
                <span className="line-through decoration-rose-500 decoration-[3px]">{b.text}</span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}

function TimerRing({ secs, progress }: { secs: number; progress: number }) {
  const R = 26;
  const C = 2 * Math.PI * R;
  return (
    <div className="relative" style={{ width: 'min(9vh, 6vw)', height: 'min(9vh, 6vw)' }}>
      <svg viewBox="0 0 60 60" className="size-full -rotate-90">
        <circle cx="30" cy="30" r={R} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="6" />
        <circle cx="30" cy="30" r={R} fill="none" stroke={secs <= 5 ? '#f43f5e' : COLORS.gold} strokeWidth="6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-[min(2.6vw,4.4vh)] font-black tabular-nums">{secs}</div>
    </div>
  );
}
