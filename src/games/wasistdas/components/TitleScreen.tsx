import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { BlockedHint, controlLine } from '../../../components/game-menu/primitives';
import type { TitleScreenProps } from '../../game-types';
import type { RevealMode } from '../game-config';
import { CHOICE_COLORS, COLORS, modeLabel, MysteryPicture } from './shared';

const DEMO: { src: string; mode: RevealMode }[] = [
  { src: '🦒', mode: 'blur' },
  { src: '🍕', mode: 'pixel' },
  { src: '🚁', mode: 'zoom' },
  { src: '🌵', mode: 'silhouette' },
  { src: '🎸', mode: 'tiles' },
  { src: '🐙', mode: 'spotlight' },
];

/** Quizshow: Neon-Titel, ein Bild enthüllt sich in Dauerschleife, Knöpfe als Antwortbalken A–D */
export function WasTitleScreen({ room, items, focus, setFocus, activate, blocked }: TitleScreenProps) {
  const [i, setI] = useState(0);
  const [p, setP] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      // rAF-Zeit kann minimal vor dem Start liegen → nie negativ werden lassen
      const dt = Math.max(0, t - start);
      setP(Math.min(1, (dt % 3600) / 2800));
      setI(Math.floor(dt / 3600) % DEMO.length);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const demo = DEMO[i]!;

  return (
    <div className="absolute inset-0 overflow-hidden text-white" style={{ background: `radial-gradient(ellipse at 30% 40%, #3b1d7a, ${COLORS.bg} 70%)` }}>
      {/* Scheinwerfer, die über die Bühne schwenken */}
      {[0, 1].map((k) => (
        <motion.div
          key={k}
          className="pointer-events-none absolute top-[-20vh] h-[150vh] w-[22vw] origin-top blur-2xl"
          style={{ left: k ? '68%' : '8%', background: `linear-gradient(to bottom, ${k ? 'rgba(34,211,238,0.28)' : 'rgba(244,114,182,0.3)'}, transparent 70%)` }}
          animate={{ rotate: k ? [14, -10, 14] : [-14, 10, -14] }}
          transition={{ duration: 7 + k, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}
      {/* Fragezeichen schweben herum */}
      {Array.from({ length: 14 }, (_, k) => (
        <motion.span
          key={k}
          className="pointer-events-none absolute select-none font-black"
          style={{ left: `${(k * 41) % 96}%`, top: `${(k * 67) % 92}%`, fontSize: `${2 + (k % 4)}vw`, color: k % 3 ? 'rgba(250,204,21,0.12)' : 'rgba(244,114,182,0.14)' }}
          animate={{ y: [0, -24, 0], rotate: [0, k % 2 ? 12 : -12, 0] }}
          transition={{ duration: 5 + (k % 4), repeat: Infinity, ease: 'easeInOut' }}
        >
          ?
        </motion.span>
      ))}

      <div className="relative flex h-full items-center justify-center gap-[6vw] px-[6vw]">
        {/* links: Titel + Knöpfe */}
        <div className="flex w-[42vw] flex-col">
          <motion.h1
            initial={{ opacity: 0, y: -30 }}
            animate={{ opacity: [0, 1, 0.6, 1], y: 0 }}
            transition={{ duration: 1.1, times: [0, 0.4, 0.55, 1] }}
            className="font-black italic leading-[0.9] tracking-tight"
            style={{ fontSize: 'min(8vw, 14vh)', textShadow: `0 0 20px ${COLORS.neon}, 0 0 60px ${COLORS.violet}` }}
          >
            Was ist
            <br />
            das<span style={{ color: COLORS.gold, textShadow: `0 0 24px ${COLORS.gold}` }}>?</span>
          </motion.h1>
          <p className="mt-[2vh] text-[min(1.6vw,2.8vh)] font-bold text-white/70">Erkennst du es, bevor es scharf ist?</p>

          <div className="mt-[4vh] flex flex-col gap-[1.4vh]">
            {items.map((it, k) => {
              const f = focus === k;
              const start = it.action.kind === 'start';
              const color = it.action.kind === 'back' ? '#475569' : CHOICE_COLORS[k % 4]!;
              return (
                <motion.button
                  key={it.id}
                  onMouseEnter={() => setFocus(k)}
                  onClick={() => activate(k)}
                  initial={{ x: -60, opacity: 0 }}
                  animate={{ x: f ? 18 : 0, opacity: start && blocked ? 0.5 : 1, scale: f ? 1.04 : 1 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 22, delay: f ? 0 : 0.05 * k }}
                  className="flex items-center gap-[1vw] rounded-[1.8vh] px-[1.2vw] text-left font-black"
                  style={{
                    background: f ? color : 'rgba(255,255,255,0.07)',
                    border: `3px solid ${f ? '#fff' : color}`,
                    boxShadow: f ? `0 0 32px ${color}` : 'none',
                    paddingBlock: start ? '1.8vh' : '1.1vh',
                    fontSize: start ? 'min(2.4vw, 4.4vh)' : 'min(1.7vw, 3vh)',
                  }}
                >
                  <span className="grid size-[1.6em] shrink-0 place-items-center rounded-full text-[0.7em]" style={{ background: f ? 'rgba(0,0,0,0.25)' : color }}>
                    {it.action.kind === 'back' ? '←' : 'ABCD'[k % 4]}
                  </span>
                  {it.label}
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* rechts: Bild enthüllt sich */}
        <div className="flex flex-col items-center gap-[2vh]">
          <motion.div
            key={i}
            initial={{ scale: 0.6, rotate: -10, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 15 }}
            className="rounded-[3.6vh] p-[0.9vh] shadow-[0_0_90px_-10px_rgba(244,114,182,0.7)]"
            style={{ background: `linear-gradient(135deg, ${COLORS.neon}, ${COLORS.violet}, ${COLORS.cyan})` }}
          >
            <MysteryPicture picture={{ kind: 'emoji', src: demo.src, seed: 4242 + i * 97, category: 'tiere' }} mode={demo.mode} progress={p} size="min(50vh, 34vw)" />
          </motion.div>
          <span className="rounded-full px-5 py-1.5 text-[min(1.4vw,2.6vh)] font-black" style={{ background: COLORS.violet }}>
            {modeLabel(demo.mode)}
          </span>
        </div>
      </div>

      <div className="absolute bottom-[3vh] left-0 right-0 flex flex-col items-center gap-2">
        <BlockedHint blocked={blocked} />
        <span className="text-lg font-bold text-white/45">{controlLine(room)}</span>
      </div>
    </div>
  );
}
