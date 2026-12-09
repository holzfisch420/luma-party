import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BlockedHint, controlLine } from '../../../components/game-menu/primitives';
import type { TitleScreenProps } from '../../game-types';
import { COLORS, Darkroom, Polaroid } from './shared';

/** Motive für die Deko-Bilder an der Leine (gezeichnet, keine echten Fotos) */
const SCENES = [
  { bg: 'linear-gradient(#fb923c, #f43f5e 55%, #1e3a8a 56%, #1e40af)', emoji: '🌅' },
  { bg: 'linear-gradient(#a5f3fc, #67e8f9 60%, #fde68a 61%, #fbbf24)', emoji: '🏖️' },
  { bg: 'linear-gradient(#e9d5ff, #c4b5fd)', emoji: '🐈' },
  { bg: 'linear-gradient(#bbf7d0, #4ade80 62%, #166534 63%, #14532d)', emoji: '⛺' },
  { bg: 'linear-gradient(#fecdd3, #fda4af)', emoji: '🎂' },
  { bg: 'linear-gradient(#1e293b, #0f172a)', emoji: '🎆' },
];

/** Dunkelkammer: Bilder hängen zum Trocknen, die Menüpunkte sind Sofortbilder an einer zweiten Leine */
export function WessenTitleScreen({ room, items, focus, setFocus, activate, blocked }: TitleScreenProps) {
  // ein Deko-Bild nach dem anderen entwickelt sich
  const [dev, setDev] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      setDev(Math.max(0, t - start) / 2600);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const developing = Math.floor(dev) % SCENES.length;

  const counts = Object.entries(room.photoCounts ?? {}).filter(([id, n]) => n > 0 && room.players.some((p) => p.id === id));
  const photos = counts.reduce((a, [, n]) => a + n, 0);

  return (
    <Darkroom>
      {/* obere Leine mit trocknenden Bildern */}
      <div className="absolute inset-x-0 top-[6vh] h-[0.35vh] bg-gradient-to-r from-transparent via-[#a8a29e] to-transparent opacity-60" />
      <div className="absolute inset-x-[4vw] top-[5vh] flex justify-between">
        {SCENES.map((s, i) => (
          <motion.div
            key={i}
            initial={{ y: -200 }}
            animate={{ y: 0, rotate: [-(2 + (i % 3)), 2 + (i % 3), -(2 + (i % 3))] }}
            transition={{ y: { delay: 0.1 * i, type: 'spring', stiffness: 80, damping: 12 }, rotate: { duration: 5 + i * 0.7, repeat: Infinity, ease: 'easeInOut' } }}
            style={{ transformOrigin: '50% 0%' }}
          >
            <Polaroid width="min(11vw, 19vh)" develop={i === developing ? dev % 1 : i < developing ? 1 : 0.15} rotate={((i * 7) % 9) - 4}>
              <div className="grid size-full place-items-center text-[min(5vw,8.5vh)]" style={{ background: s.bg }}>
                {s.emoji}
              </div>
            </Polaroid>
          </motion.div>
        ))}
      </div>

      <div className="absolute inset-x-[6vw] top-[38vh] flex items-start justify-between gap-[4vw]">
        {/* Titel */}
        <div className="max-w-[40vw]">
          <motion.h1
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: [0, 1, 0.75, 1], scale: 1 }}
            transition={{ duration: 1.4, times: [0, 0.5, 0.7, 1] }}
            className="font-hand font-bold leading-[0.85] text-[#fee2e2]"
            style={{ fontSize: 'min(9vw, 16vh)', textShadow: `0 0 28px ${COLORS.glow}, 0 0 80px #991b1b` }}
          >
            Wessen
            <br />
            Foto?
          </motion.h1>
          <p className="mt-[2vh] text-[min(1.7vw,3vh)] font-bold text-[#fecaca]/80">Wer hat das bloss auf dem Handy?</p>
          <div className="mt-[2vh] inline-flex items-center gap-2 rounded-full border border-[#fca5a5]/40 bg-black/30 px-4 py-1.5 text-[min(1.4vw,2.5vh)] font-black text-[#fde68a]">
            📸 {photos} {photos === 1 ? 'Foto' : 'Fotos'} von {counts.length} {counts.length === 1 ? 'Person' : 'Personen'} freigegeben
          </div>
          {room.photoPending > 0 && (
            <div className="ml-2 mt-[2vh] inline-flex items-center gap-2 rounded-full bg-amber-400/90 px-4 py-1.5 text-[min(1.4vw,2.5vh)] font-black text-[#3b0a0a]">
              ⏳ {room.photoPending} warten auf Freigabe
            </div>
          )}
        </div>

        {/* Menü als Sofortbilder */}
        <div className="relative flex gap-[2vw] pt-[2vh]">
          <div className="absolute inset-x-[-2vw] top-[1.2vh] h-[0.35vh] bg-[#a8a29e]/60" />
          {items.map((it, i) => {
            const f = focus === i;
            const start = it.action.kind === 'start';
            const Icon = it.action.kind === 'back' ? ArrowLeft : it.icon;
            return (
              <motion.button
                key={it.id}
                onMouseEnter={() => setFocus(i)}
                onClick={() => activate(i)}
                initial={{ y: -80, opacity: 0 }}
                animate={{ y: f ? 12 : 0, opacity: start && blocked ? 0.6 : 1, scale: f ? 1.12 : 1, rotate: f ? [0, -3, 2, 0] : ((i * 5) % 7) - 3 }}
                transition={{ type: 'spring', stiffness: 260, damping: 15, delay: f ? 0 : 0.3 + 0.08 * i }}
                style={{ transformOrigin: '50% 0%' }}
                className="relative"
              >
                <Polaroid width={start ? 'min(13vw, 23vh)' : 'min(10vw, 18vh)'} develop={f ? 1 : 0.3} caption={<span className="font-bold">{it.label}</span>}>
                  <div className="grid size-full place-items-center" style={{ background: start ? 'linear-gradient(135deg,#ef4444,#7f1d1d)' : 'linear-gradient(135deg,#57534e,#1c1917)' }}>
                    {Icon && <Icon className="size-[45%] text-white" strokeWidth={2.4} />}
                  </div>
                </Polaroid>
                {f && <div className="pointer-events-none absolute inset-0 -z-10 rounded-lg blur-2xl" style={{ background: 'rgba(239,68,68,0.55)' }} />}
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="absolute bottom-[3vh] left-0 right-0 flex flex-col items-center gap-2">
        <BlockedHint blocked={blocked} />
        <span className="text-lg font-bold text-[#fecaca]/50">{controlLine(room)}</span>
      </div>
    </Darkroom>
  );
}
