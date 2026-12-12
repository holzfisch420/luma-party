import { motion } from 'framer-motion';
import type { CoverProps } from '../../game-types';
import { PROST_BG } from './shared';

export function ProstCover({ focused }: CoverProps) {
  return (
    <div className="relative grid size-full place-items-center overflow-hidden" style={{ background: PROST_BG, containerType: 'size' }}>
      <div className="absolute inset-0" style={{ background: 'conic-gradient(from 200deg at 50% -10%, transparent 0 20deg, #ff4d6d55 26deg, transparent 34deg, transparent 60deg, #4cc9f055 66deg, transparent 74deg)' }} />
      <div className="relative flex items-end" style={{ fontSize: '30cqw' }}>
        <motion.span animate={{ rotate: focused ? 22 : 8, x: focused ? '6%' : 0 }} className="inline-block origin-bottom">🍺</motion.span>
        <motion.span animate={{ rotate: focused ? -22 : -8, x: focused ? '-6%' : 0 }} className="inline-block origin-bottom">🍺</motion.span>
      </div>
      {focused && <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.4, 1] }} className="absolute top-[22%] text-[14cqw]">✨</motion.div>}
    </div>
  );
}
