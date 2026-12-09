import { motion } from 'framer-motion';
import { BlockedHint, controlLine } from '../../../components/game-menu/primitives';
import type { TitleScreenProps } from '../../game-types';
import { MeisterLarp, RingLight } from './shared';

const FLOATERS = ['+1000 Aura 🔥', 'bro is larping 💀', 'no cap', 'W Larp 💜', 'Pappkrone 👑', 'real?? 🤨', 'Aura-Farming 📈', 'sigma Ritter 🗡️'];

/** Neon-Stream: Meister Larp vor dem Ringlicht, Knöpfe als leuchtende Kommentarblasen */
export function LarpTitleScreen({ room, items, focus, setFocus, activate, blocked }: TitleScreenProps) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0b0414] text-white">
      <motion.div className="absolute -left-40 -top-40 size-[60vw] rounded-full bg-[#7b2cbf] opacity-50 blur-[140px]" animate={{ x: [0, 60, 0] }} transition={{ duration: 9, repeat: Infinity }} />
      <motion.div className="absolute -bottom-40 right-0 size-[50vw] rounded-full bg-[#ff4fd8] opacity-30 blur-[140px]" animate={{ y: [0, -50, 0] }} transition={{ duration: 7, repeat: Infinity }} />
      {/* schwebende Kommentare */}
      {FLOATERS.map((f, i) => (
        <motion.span
          key={f}
          className="absolute rounded-full bg-white/10 px-4 py-1.5 text-[1.3vw] font-black text-white/70"
          style={{ left: `${4 + ((i * 13) % 40)}%` }}
          initial={{ y: '105vh' }}
          animate={{ y: '-10vh' }}
          transition={{ duration: 11 + (i % 3) * 2, delay: i * 1.4, repeat: Infinity, ease: 'linear' }}
        >
          {f}
        </motion.span>
      ))}

      {/* Logo + Meister */}
      <div className="absolute left-[6vw] top-[8vh] flex w-[46vw] flex-col items-center">
        <motion.h1
          initial={{ scale: 3, opacity: 0, rotate: -12 }}
          animate={{ scale: 1, opacity: 1, rotate: -4 }}
          transition={{ type: 'spring', stiffness: 160, damping: 12 }}
          className="font-bangers text-[8.4vw] leading-none tracking-wide [text-shadow:7px_7px_0_#ff4fd8,-4px_-4px_0_#4cc9f0]"
        >
          LARPMAXXER
        </motion.h1>
        <p className="mt-2 font-mystery text-[1.7vw] font-bold text-[#ffd60a]">Larp so hart, dass alle es glauben.</p>
        <div className="relative mt-[3vh] flex justify-center">
          <RingLight className="absolute top-[2vh] size-[34vh]" />
          <MeisterLarp mood="talk" className="relative h-[44vh]" />
          <span className="absolute -right-[19vw] top-[26vh] rotate-6 rounded-2xl rounded-bl-none bg-white px-4 py-2 text-[1.3vw] font-black text-[#2a0f45] shadow-xl">Ich bin Meister Larp. Glaub mir alles. 😏</span>
        </div>
      </div>

      {/* Knöpfe */}
      <div className="absolute right-[7vw] top-1/2 flex w-[30vw] -translate-y-1/2 flex-col gap-[2.4vh]">
        {items.map((it, i) => {
          const f = focus === i;
          const start = it.action.kind === 'start';
          const Icon = it.icon;
          return (
            <motion.button
              key={it.id}
              onMouseEnter={() => setFocus(i)}
              onClick={() => activate(i)}
              initial={{ x: 300, opacity: 0 }}
              animate={{ x: f ? -20 : 0, opacity: 1, scale: f ? 1.08 : 1, rotate: f ? -2 : 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 18, delay: f ? 0 : 0.3 + i * 0.08 }}
              className={`flex items-center gap-4 rounded-[2vw] border-[3px] px-[2vw] py-[2vh] text-left font-black ${
                f ? 'border-[#ffd60a] bg-[#ffd60a] text-[#2a0f45] shadow-[0_0_50px_#ffd60a88]' : 'border-white/20 bg-white/10 text-white'
              } ${start && blocked ? 'opacity-60' : ''}`}
            >
              {Icon && <Icon className={start ? "size-[3vw]" : "size-[2.2vw]"} />}
              <span className={start ? 'font-bangers text-[3.4vw] tracking-wide' : 'text-[1.9vw]'}>{it.label}</span>
            </motion.button>
          );
        })}
        <div className="mt-2 flex flex-col items-start gap-2">
          <BlockedHint blocked={blocked} />
          <span className="rounded-full bg-black/40 px-3 py-1 text-lg font-bold text-white/70">{controlLine(room)}</span>
        </div>
      </div>
    </div>
  );
}
