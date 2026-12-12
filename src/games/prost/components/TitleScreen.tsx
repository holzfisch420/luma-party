import { motion } from 'framer-motion';
import { BlockedHint, controlLine } from '../../../components/game-menu/primitives';
import type { TitleScreenProps } from '../../game-types';
import { PROST_KINDS, PROST_KIND_INFO } from '../types';
import { PROST_BG } from './shared';

/** Titelbildschirm: Disco-Licht, anstossende Gläser, Knöpfe als Bierdeckel */
export function ProstTitleScreen({ meta, room, items, focus, setFocus, activate, blocked }: TitleScreenProps) {
  return (
    <div className="absolute inset-0 overflow-hidden text-white" style={{ background: PROST_BG }}>
      {[0, 1, 2].map((i) => (
        <motion.div key={i} className="pointer-events-none absolute left-1/2 top-[-30vh] h-[140vh] w-[140vh] -translate-x-1/2 opacity-30" style={{ background: `conic-gradient(from 0deg, transparent 0 20deg, ${['#ff4d6d', '#4cc9f0', '#ffd166'][i]} 26deg, transparent 34deg, transparent 360deg)`, transformOrigin: '50% 0%' }} animate={{ rotate: [i * 40 - 50, i * 40 + 50, i * 40 - 50] }} transition={{ repeat: Infinity, duration: 5 + i * 1.3, ease: 'easeInOut' }} />
      ))}
      <div className="absolute left-[6vw] top-[22vh] flex items-end text-[24vh] leading-none">
        <motion.span className="inline-block origin-bottom" animate={{ rotate: [10, 26, 10] }} transition={{ repeat: Infinity, duration: 1.4 }}>🍺</motion.span>
        <motion.span className="inline-block origin-bottom" animate={{ rotate: [-10, -26, -10] }} transition={{ repeat: Infinity, duration: 1.4 }}>🍺</motion.span>
      </div>
      <div className="absolute bottom-[8vh] left-[5vw] grid w-[38vw] grid-cols-3 gap-2">
        {PROST_KINDS.map((k, i) => (
          <motion.div key={k} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 + i * 0.08 }} className="rounded-2xl px-2 py-2 text-center text-[1.6vh] font-black text-[#10002b]" style={{ background: PROST_KIND_INFO[k].color }}>
            <div className="text-[3.4vh]">{PROST_KIND_INFO[k].emoji}</div>
            {PROST_KIND_INFO[k].name}
          </motion.div>
        ))}
      </div>
      <div className="absolute right-[5vw] top-[9vh] w-[48vw] text-center">
        <motion.h1 initial={{ scale: 0.3, rotate: -12 }} animate={{ scale: 1, rotate: -4 }} transition={{ type: 'spring', stiffness: 220, damping: 10 }} className="font-bangers text-[17vh] leading-none tracking-wider text-[#ffd166] [text-shadow:0.05em_0.05em_0_#f72585,0.1em_0.1em_0_#10002b]">
          {meta.name.toUpperCase()}
        </motion.h1>
        <p className="mt-2 text-[2.6vh] font-bold text-white/85">{meta.tagline}</p>
      </div>
      <div className="absolute bottom-[14vh] right-[5vw] flex w-[48vw] items-center justify-center gap-[1.6vw]">
        {items.map((it, i) => {
          const f = focus === i;
          const start = it.action.kind === 'start';
          return (
            <motion.button key={it.id} onMouseEnter={() => setFocus(i)} onClick={() => activate(i)} animate={{ scale: f ? 1.15 : 1, rotate: f ? 0 : (i - 1) * 6, y: f ? -16 : 0 }} transition={{ type: 'spring', stiffness: 320, damping: 15 }} className={`flex flex-col items-center justify-center gap-1 rounded-full border-[0.5vh] border-dashed font-black shadow-[0_1.4vh_2vh_rgba(0,0,0,0.5)] ${start && blocked ? 'opacity-60' : ''}`} style={{ width: start ? '15vw' : '11vw', height: start ? '15vw' : '11vw', background: f ? '#ffd166' : '#f2e3c6', color: '#5a2a00', borderColor: '#b07a3c', fontSize: start ? '2.2vw' : '1.4vw' }}>
              {it.icon && <it.icon style={{ width: start ? '4vw' : '2.6vw', height: start ? '4vw' : '2.6vw' }} />}
              {it.label}
            </motion.button>
          );
        })}
      </div>
      <div className="absolute bottom-[4vh] right-[5vw] flex items-center gap-3">
        <BlockedHint blocked={blocked} />
        <span className="text-lg font-bold text-white/60">{controlLine(room)}</span>
      </div>
    </div>
  );
}
