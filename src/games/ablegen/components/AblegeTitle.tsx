import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { playSfx } from '../../../app/audio/sfx';
import { BlockedHint, controlLine } from '../../../components/game-menu/primitives';
import type { TitleScreenProps } from '../../game-types';
import type { CardBase } from '../core';
import type { AblegeTheme } from './theme';

/** Titelbildschirm: Kartenfächer, der sich bei jedem Fokuswechsel neu mischt; Knöpfe sind Karten */
export function AblegeTitle<C extends CardBase>({ meta, room, items, focus, setFocus, activate, blocked, theme, sample }: TitleScreenProps & { theme: AblegeTheme<C>; sample: C[] }) {
  const [order, setOrder] = useState(sample);
  useEffect(() => {
    setOrder((o) => [...o.slice(1), o[0]!]);
    playSfx('swish', { vol: 0.4, vary: 0.2 });
  }, [focus]);
  return (
    <div className="absolute inset-0 overflow-hidden text-white" style={{ background: theme.background }}>
      <motion.div className="absolute inset-0" animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 4 }} style={{ background: `radial-gradient(circle at 30% 60%, ${theme.accent}44, transparent 55%)` }} />
      {/* Fächer */}
      <div className="absolute bottom-[10vh] left-[22vw] h-[60vh] w-0">
        {order.slice(0, 7).map((c, i, a) => {
          const rot = (i - (a.length - 1) / 2) * 13;
          return (
            <motion.div key={c.id} className="absolute bottom-0 origin-bottom" style={{ left: '-9vh' }} animate={{ rotate: rot, y: Math.abs(rot) * 0.5 }} transition={{ type: 'spring', stiffness: 160, damping: 15 }}>
              <motion.div animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 2.4, delay: i * 0.2 }}>
                <theme.Card card={c} w="18vh" />
              </motion.div>
            </motion.div>
          );
        })}
      </div>
      <div className="absolute right-[5vw] top-[9vh] w-[46vw] text-center">
        <motion.h1 initial={{ scale: 0.4, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: -3, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 12 }} className={`${theme.titleClass} !text-[8.5vw] leading-none`}>
          {meta.name.toUpperCase()}
        </motion.h1>
        <p className="mt-3 text-[2vw] font-bold text-white/85">{meta.tagline}</p>
      </div>
      <div className="absolute bottom-[14vh] right-[5vw] flex w-[46vw] items-end justify-center gap-[1.6vw]">
        {items.map((it, i) => {
          const f = focus === i;
          const start = it.action.kind === 'start';
          return (
            <motion.button
              key={it.id}
              onMouseEnter={() => setFocus(i)}
              onClick={() => activate(i)}
              animate={{ y: f ? -24 : 0, rotate: f ? 0 : (i - 1) * 4, scale: f ? 1.1 : 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 16 }}
              className={`flex flex-col items-center justify-center gap-2 rounded-[1.4vw] border-[0.35vw] border-white font-black shadow-[0_1.4vh_2vh_rgba(0,0,0,0.5)] ${start && blocked ? 'opacity-60' : ''}`}
              style={{ width: start ? '13vw' : '10vw', height: start ? '19vw' : '14.5vw', background: f ? theme.accent : 'rgba(255,255,255,0.12)', color: f ? '#1b1b2f' : '#fff', fontSize: start ? '2vw' : '1.4vw' }}
            >
              {it.icon && <it.icon style={{ width: start ? '4vw' : '3vw', height: start ? '4vw' : '3vw' }} />}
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
