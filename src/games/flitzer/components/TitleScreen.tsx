import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { BlockedHint, controlLine } from '../../../components/game-menu/primitives';
import type { TitleScreenProps } from '../../game-types';
import { CANVAS } from '../game-config';
import { DEFAULT_DRAWING } from '../logic/kart';
import { drawKartPreview } from './kart-render';

/** Hügelkette als SVG-Pfad (Breite 1000, Höhe 300) */
function hillPath(seed: number, base: number, amp: number) {
  let d = `M0 300 L0 ${base}`;
  for (let x = 0; x <= 1000; x += 20) {
    const y = base - amp * (Math.sin(x / (90 + seed * 13) + seed) * 0.6 + Math.sin(x / (37 + seed * 7)) * 0.25);
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return `${d} L1000 300 Z`;
}

/** ein Kart hüpft über die Hügel (Canvas, Endlosschleife) */
function BouncingKart() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    const loop = (t: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      const s = c.width / CANVAS.w;
      const hop = Math.abs(Math.sin(t / 380));
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.translate(CANVAS.w / 2, CANVAS.h * 0.62 - hop * 40);
      ctx.rotate(-0.12 * Math.cos(t / 380));
      ctx.translate(-CANVAS.w / 2, -CANVAS.h * 0.62);
      drawKartPreview(ctx, DEFAULT_DRAWING, '#f97316', t / 90);
      // Auspuffwölkchen
      for (let i = 0; i < 4; i++) {
        const p = ((t / 600 + i / 4) % 1);
        ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - p)})`;
        ctx.beginPath();
        ctx.arc(60 - p * 90, 150 - p * 30, 8 + p * 16, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} width={CANVAS.w * 2} height={CANVAS.h * 2} className="w-[min(30vw,52vh)]" />;
}

/** Hügellandschaft mit springendem Kritzel-Kart; Menü als Holzschilder an Pfosten */
export function FlitzerTitleScreen({ room, items, focus, setFocus, activate, blocked }: TitleScreenProps) {
  return (
    <div className="relative h-dvh w-full overflow-hidden font-sans text-white" style={{ background: 'linear-gradient(#0284c7, #38bdf8 45%, #e0f2fe)' }}>
      {/* Sonne und Wolken */}
      <div className="absolute right-[10vw] top-[8vh] size-[14vh] rounded-full bg-[#fef9c3] shadow-[0_0_80px_#fde68a]" />
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="absolute h-[6vh] w-[14vw] rounded-full bg-white/80 blur-[2px]"
          style={{ top: `${10 + i * 9}vh` }}
          initial={{ x: `${-20 + i * 40}vw` }}
          animate={{ x: ['-20vw', '110vw'] }}
          transition={{ duration: 40 + i * 12, repeat: Infinity, ease: 'linear', delay: -i * 14 }}
        />
      ))}
      <svg viewBox="0 0 1000 300" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[62vh] w-full">
        <path d={hillPath(1, 120, 40)} fill="#166534" opacity="0.45" />
        <path d={hillPath(2, 170, 35)} fill="#15803d" opacity="0.7" />
        <path d={hillPath(3, 225, 28)} fill="#92400e" />
        <path d={hillPath(3, 225, 28).replace(/ L1000 300 Z$/, '').replace(/^M0 300 L/, 'M')} fill="none" stroke="#22c55e" strokeWidth="9" strokeLinejoin="round" />
      </svg>

      {/* Titel */}
      <div className="absolute left-[6vw] top-[9vh]">
        <motion.h1
          initial={{ y: -60, rotate: -6, opacity: 0 }}
          animate={{ y: 0, rotate: -3, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 120, damping: 10 }}
          className="font-black italic leading-[0.85]"
          style={{ fontSize: 'min(8.5vw, 15vh)', WebkitTextStroke: 'min(0.5vw, 0.9vh) #0f172a', paintOrder: 'stroke', textShadow: '0 1vh 0 #0f172a' }}
        >
          Hügel<span className="text-orange-400">flitzer</span>
        </motion.h1>
        <p className="mt-[2.5vh] max-w-[42vw] text-[min(1.8vw,3.2vh)] font-black text-slate-900/80">Mal dein Kart auf dem Handy – und ab über Stock und Stein!</p>
      </div>

      <div className="absolute right-[8vw] top-[22vh]">
        <BouncingKart />
      </div>

      {/* Menü: Schilder an Pfosten */}
      <div className="absolute bottom-[12vh] left-0 right-0 flex items-end justify-center gap-[3vw]">
        {items.map((it, i) => {
          const f = focus === i;
          const start = it.action.kind === 'start';
          const Icon = it.action.kind === 'back' ? ArrowLeft : it.icon;
          return (
            <motion.button
              key={it.id}
              onMouseEnter={() => setFocus(i)}
              onClick={() => activate(i)}
              initial={{ y: 200 }}
              animate={{ y: f ? -18 : 0, rotate: f ? [0, -4, 3, 0] : ((i * 5) % 5) - 2, opacity: start && blocked ? 0.6 : 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 14, delay: f ? 0 : 0.15 + 0.08 * i }}
              style={{ transformOrigin: '50% 100%' }}
              className="flex flex-col items-center"
            >
              <div
                className="flex items-center gap-[1vw] rounded-[1vw] border-[0.5vh] px-[1.6vw] py-[1.6vh] font-black shadow-[0_1vh_0_#451a03]"
                style={{
                  fontSize: start ? 'min(2.4vw,4.2vh)' : 'min(1.8vw,3.2vh)',
                  background: f ? (start ? '#f97316' : '#fbbf24') : 'repeating-linear-gradient(0deg,#b45309 0 1.4vh,#a16207 1.4vh 2.8vh)',
                  borderColor: f ? '#fff' : '#451a03',
                  color: f ? '#1c1917' : '#fff7ed',
                  boxShadow: f ? '0 0 40px rgba(251,191,36,0.8), 0 1vh 0 #451a03' : undefined,
                }}
              >
                {Icon && <Icon className="size-[1.2em]" strokeWidth={3} />}
                {it.label}
              </div>
              <div className="h-[7vh] w-[1vw] bg-[#78350f]" />
            </motion.button>
          );
        })}
      </div>

      <div className="absolute bottom-[3vh] left-0 right-0 flex flex-col items-center gap-2">
        <BlockedHint blocked={blocked} />
        <span className="text-lg font-bold text-white/70">{controlLine(room)}</span>
      </div>
    </div>
  );
}
