import { motion } from 'framer-motion';
import { BlockedHint, controlLine } from '../../../components/game-menu/primitives';
import type { TitleScreenProps } from '../../game-types';
import { CHARACTERS } from '../characters';
import { Portrait } from './shared';

/** Arena bei Sonnenuntergang: Charaktere auf Hügeln, eine Bombe fliegt im Bogen, Knöpfe als Holzschilder */
export function WurfTitleScreen({ room, items, focus, setFocus, activate, blocked }: TitleScreenProps) {
  const cast = [CHARACTERS[0]!, CHARACTERS[1]!, CHARACTERS[9]!, CHARACTERS[11]!];
  return (
    <div className="absolute inset-0 overflow-hidden bg-[linear-gradient(#ff9e5e,#ffd29d_45%,#8ecae6)] text-white">
      {/* Sonne + Hügel */}
      <div className="absolute left-[8vw] top-[10vh] size-[18vw] rounded-full bg-[#fff3c4] opacity-80 blur-[2px]" />
      <svg className="absolute inset-x-0 bottom-0 h-[48vh] w-full" viewBox="0 0 1600 480" preserveAspectRatio="none">
        <path d="M0 200 Q 200 120 400 190 T 800 170 T 1200 200 T 1600 150 V480 H0 Z" fill="#7fbf7a" />
        <path d="M0 300 Q 250 230 520 300 Q 700 350 900 280 Q 1150 200 1600 290 V480 H0 Z" fill="#6ab04c" />
        <path d="M0 300 Q 250 230 520 300 Q 700 350 900 280 Q 1150 200 1600 290" stroke="#3e8e41" strokeWidth="10" fill="none" />
        <rect y="430" width="1600" height="50" fill="#1e88c8" opacity="0.9" />
      </svg>
      {/* Kämpfer auf den Hügeln */}
      {cast.map((c, i) => (
        <motion.div
          key={c.id}
          initial={{ y: 200, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 + i * 0.15, type: 'spring', stiffness: 160, damping: 14 }}
          className="absolute"
          style={{ left: `${[5, 21, 38, 55][i]}%`, bottom: `${[30, 27, 26, 31][i]}vh` }}
        >
          <Portrait charId={c.id} animate facing={i < 2 ? 1 : -1} className="h-[20vh] w-[16vh]" />
        </motion.div>
      ))}
      {/* fliegende Bombe mit Punktebahn */}
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1600 900" preserveAspectRatio="none">
        {Array.from({ length: 14 }, (_, i) => {
          const t = i / 13;
          const x = 260 + t * 700;
          const y = 520 - Math.sin(t * Math.PI) * 330;
          return <circle key={i} cx={x} cy={y} r={7 - t * 3} fill="#fff" opacity={1 - t * 0.6} />;
        })}
      </svg>
      <motion.div className="absolute text-[5vw]" initial={{ left: '16%', top: '57%' }} animate={{ left: ['16%', '38%', '60%'], top: ['57%', '18%', '57%'], rotate: [0, 360, 720] }} transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 1, ease: 'linear' }}>
        💣
      </motion.div>

      {/* Logo */}
      <motion.h1
        initial={{ scale: 3, opacity: 0, rotate: -10 }}
        animate={{ scale: 1, opacity: 1, rotate: -4 }}
        transition={{ type: 'spring', stiffness: 170, damping: 12 }}
        className="absolute left-[5vw] top-[4vh] font-bangers text-[8vw] leading-none tracking-wide text-[#fff3c4] [text-shadow:6px_6px_0_#fb8500,10px_10px_0_#023047]"
      >
        WURFGEWITTER
      </motion.h1>
      <p className="absolute left-[6vw] top-[19vh] text-[1.6vw] font-black text-[#023047]">Zielen. Loslassen. Krawumm! – 14 Kämpfer, zerstörbare Arenen</p>

      {/* Knöpfe als Holzschilder */}
      <div className="absolute right-[4vw] top-[6vh] flex w-[24vw] flex-col gap-[2vh]">
        {items.map((it, i) => {
          const f = focus === i;
          const start = it.action.kind === 'start';
          const Icon = it.icon;
          return (
            <motion.button
              key={it.id}
              onMouseEnter={() => setFocus(i)}
              onClick={() => activate(i)}
              initial={{ y: -300, rotate: 8 }}
              animate={{ y: 0, rotate: f ? 0 : i % 2 ? 2 : -2, scale: f ? 1.08 : 1, x: f ? -14 : 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 15, delay: f ? 0 : 0.2 + i * 0.08 }}
              className={`flex items-center gap-3 rounded-xl border-[4px] px-[1.6vw] py-[1.6vh] text-left font-black shadow-[0_8px_0_rgba(0,0,0,0.3)] ${
                f ? 'border-[#ffb703] bg-[#fb8500] text-white' : 'border-[#6b4226] bg-[#a0673b] text-[#fff3c4]'
              } ${start && blocked ? 'opacity-60' : ''}`}
            >
              {Icon && <Icon className={start ? 'size-[2.6vw]' : 'size-[2vw]'} />}
              <span className={start ? 'font-bangers text-[3vw] tracking-wide' : 'text-[1.7vw]'}>{it.label}</span>
            </motion.button>
          );
        })}
        <div className="mt-1 flex flex-col items-start gap-2">
          <BlockedHint blocked={blocked} />
          <span className="rounded-full bg-black/40 px-3 py-1 text-base font-bold text-white/85">{controlLine(room)}</span>
        </div>
      </div>
    </div>
  );
}
