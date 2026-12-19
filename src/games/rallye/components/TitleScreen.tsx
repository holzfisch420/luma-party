import { motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { playSfx } from '../../../app/audio/sfx';
import { BlockedHint, controlLine } from '../../../components/game-menu/primitives';
import type { TitleScreenProps } from '../../game-types';
import { botInput } from '../bot';
import { getBuiltin } from '../builtins';
import { CAR_COLORS } from '../game-config';
import { airHeight, newCar, stepCar, Track, type SimCar } from '../physics';
import { drawAnimated, drawCar, drawMap } from '../render';

/** Demo-Rennen von oben als Hintergrund, Menü als Startnummern-Schilder */
export function RallyeTitleScreen({ meta, room, items, focus, setFocus, activate, blocked }: TitleScreenProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    const map = getBuiltin('b:schanzen')!;
    const track = new Track(map);
    const cars: SimCar[] = track.an.grid.slice(0, 5).map((g) => {
      const car = newCar(g.x, g.y, g.a, map);
      car.prog = track.prog(g.x, g.y);
      return car;
    });
    let layer: HTMLCanvasElement | null = null;
    let cs = 0;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const draw = (now: number) => {
      const W = (c.width = c.clientWidth);
      const H = (c.height = c.clientHeight);
      const s = Math.max(W / map.w, H / map.h);
      if (!W || !H) {
        raf = requestAnimationFrame(draw);
        return;
      }
      if (s !== cs || !layer) {
        cs = s;
        layer = document.createElement('canvas');
        layer.width = Math.ceil(map.w * s);
        layer.height = Math.ceil(map.h * s);
        const g = layer.getContext('2d')!;
        g.scale(s, s);
        drawMap(g, map);
      }
      acc = Math.min(acc + (now - last) / 1000, 0.2);
      last = now;
      while (acc >= 1 / 60) {
        acc -= 1 / 60;
        for (const car of cars) {
          botInput(car, track);
          stepCar(car, track, true, () => {});
        }
      }
      ctx.save();
      ctx.translate((W - map.w * s) / 2, (H - map.h * s) / 2);
      ctx.drawImage(layer, 0, 0);
      ctx.scale(s, s);
      drawAnimated(ctx, map, now / 1000, 0.4);
      [...cars.keys()].sort((a, b) => airHeight(cars[a]!) - airHeight(cars[b]!)).forEach((i) => {
        const car = cars[i]!;
        drawCar(ctx, car.x, car.y, car.a, CAR_COLORS[i]!, { boost: car.boostT > 0, scale: 1.3, t: now / 1000, z: airHeight(car) });
      });
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => {
    playSfx('count-go', { vol: 0.3 });
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#74c4f5] text-white">
      <canvas ref={ref} className="absolute inset-0 size-full" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/25 to-transparent" />
      <div className="absolute left-[5vw] top-[7vh]">
        <motion.h1 initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }} className="font-bangers text-[9vw] leading-[0.9] tracking-wide [text-shadow:0.4vw_0.4vw_0_#e63946,0.8vw_0.8vw_0_#1b1d29]">
          {meta.name}
        </motion.h1>
        <div className="mt-[1vh] inline-block -rotate-2 rounded-lg bg-[#ffd166] px-[1vw] py-[0.4vh] text-[1.8vw] font-black text-[#1b1d29]">Schanzen · Extras · eigene Strecken</div>
      </div>
      <div className="absolute bottom-[9vh] left-[5vw] flex flex-col gap-[1vh]">
        {items.map((it, i) => {
          const f = focus === i;
          const start = it.action.kind === 'start';
          return (
            <motion.button
              key={it.id}
              onMouseEnter={() => setFocus(i)}
              onClick={() => activate(i)}
              animate={{ x: f ? '1.6vw' : 0, scale: f ? 1.04 : 1 }}
              className={`flex items-center gap-[1.2vw] rounded-[1.4vw] border-[0.3vw] px-[1.4vw] py-[0.8vh] text-left font-black ${start ? 'text-[2.3vw]' : 'text-[1.6vw]'} ${start && blocked ? 'opacity-50' : ''}`}
              style={{ background: f ? '#ffffff' : 'rgba(255,255,255,0.14)', color: f ? '#1b1d29' : '#fff', borderColor: f ? '#e63946' : 'rgba(255,255,255,0.35)', boxShadow: f ? '0 1vh 0 #1b1d2955' : 'none' }}
            >
              <span className="grid size-[2.8vw] place-items-center rounded-full text-[1.3vw] font-black text-white" style={{ background: CAR_COLORS[i % 8] }}>
                {i + 1}
              </span>
              {it.label}
            </motion.button>
          );
        })}
      </div>
      <div className="absolute bottom-[3vh] left-[5vw] flex items-center gap-4">
        <BlockedHint blocked={blocked} />
        <span className="text-lg font-bold text-white/70">{controlLine(room)}</span>
      </div>
    </div>
  );
}
