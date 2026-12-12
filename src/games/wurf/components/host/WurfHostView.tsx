import { AnimatePresence, motion } from 'framer-motion';
import { Check, Smartphone, Waves } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useCountUp, useLastSeconds, usePhaseSfx } from '../../../../app/audio/hooks';
import { playSfx, preloadSfx, type SfxKey } from '../../../../app/audio/sfx';
import { useGameEvent, useSecondsLeft } from '../../../../app/session/hooks';
import { useSession } from '../../../../app/session/session-store';
import type { RoomSnapshot } from '../../../../shared/types/room';
import type { HostViewProps } from '../../../game-types';
import { CHARACTERS, getCharacter, MOVES, WEAPONS, type MoveKind } from '../../characters';
import { SHAPE_NAMES, THEME_NAMES } from '../../logic/terrain';
import { WURF_EVENTS, type AimEvent, type ReplayEvent, type ShotReplay, type WurfPublicState } from '../../types';
import { Avatar, nameOf, Portrait } from '../shared';
import { ArenaRenderer } from './arena';

preloadSfx(['explosion', 'explosion-small', 'bonk', 'thunk-1', 'thunk-2', 'clang', 'splash', 'boing', 'aww', 'glass-break', 'laser', 'whistle', 'whoosh', 'swish', 'ui-select', 'ui-confirm', 'clock-tick', 'fanfare', 'cheer', 'start', 'siren', 'larp-impact', 'larp-braam', 'heartbeat', 'ghost', 'cork', 'pop', 'slide-down', 'whoosh-big', 'wind', 'horn', 'crash', 'thunk-3']);

/** Geräusch beim Start einer Fähigkeit */
const MOVE_SFX: Record<MoveKind, SfxKey[]> = {
  grapple: ['swish'],
  rocketjump: ['explosion-small'],
  tumble: ['wind'],
  umbrella: ['pop', 'wind'],
  boomride: ['whoosh'],
  stomp: ['whoosh-big'],
  tunnel: ['crash'],
  cannon: ['cork', 'explosion-small'],
  blink: ['laser'],
  batflight: ['ghost'],
  parachute: ['horn', 'wind'],
  jetpack: ['whoosh-big'],
  superbounce: ['boing'],
  iceslide: ['slide-down'],
};

const LAUNCH: Partial<Record<string, SfxKey>> = { arrow: 'swish', icicle: 'swish', star: 'swish', rocket: 'whoosh', flare: 'whoosh' };

function eventSound(e: ReplayEvent) {
  switch (e.type) {
    case 'explode':
      playSfx(e.r >= 45 ? 'explosion' : 'explosion-small', { vol: e.r >= 45 ? 0.9 : 0.6, vary: 0.1 });
      break;
    case 'hit':
      playSfx(e.head ? 'clang' : e.dmg >= 30 ? 'thunk-2' : 'bonk', { vol: 0.8, vary: 0.12 });
      break;
    case 'splash':
      playSfx('splash', { vol: 0.7, vary: 0.1 });
      break;
    case 'bounce':
      playSfx('boing', { vol: 0.35, vary: 0.2 });
      break;
    case 'death':
      playSfx('larp-impact', { vol: 1 });
      playSfx('larp-braam', { vol: 0.8, delay: 0.1 });
      playSfx('aww', { vol: 0.5, delay: 1.4 });
      break;
    case 'fx':
      if (e.fx === 'quake') playSfx('thunk-3', { vol: 0.9 });
      else if (e.fx === 'confetti') playSfx('pop', { vol: 0.7 });
      break;
    case 'freeze':
      playSfx('glass-break', { vol: 0.6 });
      break;
    case 'teleport':
      playSfx('laser', { vol: 0.6 });
      break;
    case 'flare':
      playSfx('whistle', { vol: 0.6 });
      break;
    case 'land':
      if (e.dmg) playSfx('thunk-1', { vol: 0.6 });
      break;
    default:
      break;
  }
}

/** Fernseher: Charakterauswahl, dann die Arena mit Würfen, Explosionen und Rangliste. */
export function WurfHostView({ room, state }: HostViewProps<WurfPublicState>) {
  const pub = state.public;
  usePhaseSfx(pub.phase, `${pub.round}-${pub.turn}-${pub.replay?.id}`, {
    intro: () => playSfx('start', { vol: 0.8 }),
    aim: () => playSfx('ui-select', { vol: 0.6 }),
    roundEnd: () => {
      playSfx('fanfare', { vol: 0.8 });
      playSfx('cheer', { vol: 0.5, delay: 0.5 });
    },
  });
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#023047] font-sans text-white">
      {pub.phase === 'select' ? <SelectScreen room={room} pub={pub} /> : <Arena room={room} pub={pub} />}
    </div>
  );
}

// ------------------------------------------------------------------ Auswahl

function SelectScreen({ room, pub }: { room: RoomSnapshot; pub: WurfPublicState }) {
  const secs = useSecondsLeft(pub.phaseEndsAt);
  useCountUp(Object.keys(pub.picks).length, () => playSfx('ui-select', { vol: 0.6 }));
  useCountUp(pub.ready.length, () => playSfx('ui-confirm', { vol: 0.7 }));
  const players = room.players.filter((p) => p.id in pub.scores);
  return (
    <div className="absolute inset-0 flex flex-col bg-[radial-gradient(ellipse_at_top,#219ebc,#023047_70%)] px-[3vw] pb-4 pt-5">
      <header className="flex items-center justify-between pr-[10rem]">
        <div>
          <div className="font-bangers text-6xl tracking-wide [text-shadow:4px_4px_0_#fb8500]">WÄHLE DEINEN KÄMPFER</div>
          <div className="text-lg font-bold text-white/70">Auf dem Handy antippen und „Bereit“ drücken</div>
        </div>
        <span className={`grid size-16 place-items-center rounded-full text-3xl font-black shadow-lg ${secs <= 10 ? 'bg-[#e63946]' : 'bg-[#fb8500]'}`}>{secs}</span>
      </header>
      <div className="mt-4 grid flex-1 grid-cols-7 grid-rows-2 gap-3">
        {CHARACTERS.map((c, i) => {
          const by = players.filter((p) => pub.picks[p.id] === c.id);
          const picked = by.length > 0;
          const w = WEAPONS[c.weapon];
          return (
            <motion.div
              key={c.id}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1, scale: picked ? 1.04 : 1 }}
              transition={{ delay: i * 0.03 }}
              className={`relative flex min-h-0 flex-col items-center overflow-hidden rounded-2xl border-[3px] px-2 pb-2 pt-1 ${picked ? 'border-[#ffb703] bg-[#ffb703]/20 shadow-[0_0_30px_#ffb70366]' : 'border-white/15 bg-white/5'}`}
            >
              <Portrait charId={c.id} animate={picked} facing={i % 7 < 4 ? 1 : -1} className="min-h-0 w-full flex-1 object-contain" />
              <div className="w-full truncate text-center text-[1.05vw] font-black leading-tight">{c.name}</div>
              <div className="w-full truncate text-center text-[0.8vw] font-bold text-white/60">
                {w.icon} {w.name}
              </div>
              <div className="w-full truncate text-center text-[0.75vw] font-bold text-[#8ecae6]">
                {MOVES[c.move].icon} {MOVES[c.move].name}
              </div>
              {picked && (
                <div className="absolute left-1.5 top-1.5 flex flex-wrap gap-1">
                  {by.map((p) => (
                    <span key={p.id} className="relative">
                      <Avatar room={room} id={p.id} size="xs" />
                      {pub.ready.includes(p.id) && (
                        <span className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full bg-[#06d6a0]">
                          <Check className="size-3" strokeWidth={4} />
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
      <footer className="mt-3 flex flex-wrap items-center gap-2.5">
        {players.map((p) => {
          const c = pub.picks[p.id] ? getCharacter(pub.picks[p.id]) : null;
          const ready = pub.ready.includes(p.id);
          return (
            <span key={p.id} className={`flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-3 text-base font-black ${ready ? 'bg-[#06d6a0] text-[#023047]' : 'bg-white/10'}`}>
              <Avatar room={room} id={p.id} size="xs" /> {p.name}
              <span className="opacity-70">{c ? `· ${c.name}` : '· wählt …'}</span>
              {ready && <Check className="size-4" strokeWidth={3} />}
            </span>
          );
        })}
        <span className="ml-auto flex items-center gap-2 text-sm font-bold text-white/70">
          <Smartphone className="size-4" /> Code <span className="tracking-[0.2em] text-[#ffb703]">{room.code}</span>
        </span>
      </footer>
    </div>
  );
}

// ------------------------------------------------------------------ Arena

function Arena({ room, pub }: { room: RoomSnapshot; pub: WurfPublicState }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pubRef = useRef(pub);
  pubRef.current = pub;
  const aimRef = useRef<AimEvent | null>(null);
  const offset = useSession((s) => s.clockOffset);
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const namesRef = useRef<Record<string, { name: string; color: string }>>({});
  namesRef.current = Object.fromEntries(room.players.map((p) => [p.id, { name: p.name, color: p.avatarColor }]));
  const secs = useSecondsLeft(pub.phaseEndsAt);

  useGameEvent<AimEvent>(WURF_EVENTS.aim, (e) => {
    aimRef.current = e;
  });
  useEffect(() => {
    aimRef.current = null;
  }, [pub.turn, pub.phase]);
  useLastSeconds(pub.phaseEndsAt, 5, () => playSfx('clock-tick', { vol: 0.5 }), pub.phase === 'aim');

  // Abwurf-Geräusch
  const lastShot = useRef(-1);
  useEffect(() => {
    const r = pub.replay;
    if (pub.phase === 'shot' && r && r.id !== lastShot.current) {
      lastShot.current = r.id;
      if (r.move) MOVE_SFX[r.move.kind].forEach((k, i) => playSfx(k, { vol: 0.7, delay: 0.05 + i * 0.25 }));
      else playSfx(LAUNCH[r.weapon] ?? 'whoosh', { vol: 0.7, delay: 0.15 });
    }
  }, [pub.phase, pub.replay]);

  useEffect(() => {
    const c = canvasRef.current!;
    const ctx = c.getContext('2d')!;
    const arena = new ArenaRenderer(
      (e: ReplayEvent, _r: ShotReplay) => eventSound(e),
      () => playSfx('heartbeat', { vol: 0.9 }),
    );
    let raf = 0;
    const loop = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(c.clientWidth * dpr);
      const h = Math.round(c.clientHeight * dpr);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      arena.render(ctx, w, h, { pub: pubRef.current, aim: aimRef.current, serverNow: Date.now() + offsetRef.current, names: namesRef.current });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const turnChar = pub.turn ? getCharacter(pub.picks[pub.turn]) : null;
  const scores = Object.entries(pub.scores)
    .filter(([id]) => room.players.some((p) => p.id === id))
    .sort((a, b) => b[1] - a[1]);
  return (
    <>
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      {/* Kopfzeile */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 pl-[2vw] pr-[max(2vw,10rem)] pt-3">
        <div className="flex flex-col gap-1">
          <span className="w-fit rounded-full bg-black/45 px-4 py-1.5 font-bangers text-3xl tracking-wide">
            WURFGEWITTER <span className="text-[#ffb703]">· Runde {pub.round}/{pub.rounds}</span>
          </span>
          {pub.map && (
            <span className="w-fit rounded-full bg-black/35 px-3 py-0.5 text-sm font-bold text-white/85">
              {SHAPE_NAMES[pub.map.shape]} · {THEME_NAMES[pub.map.theme]}
            </span>
          )}
          {pub.rising && (
            <motion.span animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.2 }} className="flex w-fit items-center gap-1.5 rounded-full bg-[#e63946] px-3 py-1 text-sm font-black">
              <Waves className="size-4" /> {pub.map?.theme === 'vulkan' ? 'Die Lava steigt!' : 'Das Wasser steigt!'}
            </motion.span>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {scores.map(([id, s]) => {
            const f = pub.fighters[id];
            return (
              <span key={id} className={`flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-3 text-base font-black ${pub.turn === id ? 'bg-[#ffb703] text-[#023047]' : 'bg-black/45'} ${f && !f.alive ? 'opacity-50' : ''}`}>
                <Avatar room={room} id={id} size="xs" /> {nameOf(room, id)} <span className={pub.turn === id ? '' : 'text-[#ffb703]'}>{s}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Zug-Banner */}
      <AnimatePresence>
        {pub.phase === 'aim' && pub.turn && turnChar && (
          <motion.div key={`turn-${pub.turn}-${pub.phaseEndsAt}`} initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 120, opacity: 0 }} className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-3xl border-2 border-white/20 bg-black/55 py-2 pl-2 pr-6 backdrop-blur">
            <Portrait charId={turnChar.id} animate className="h-20 w-16" />
            <div>
              <div className="text-2xl font-black">
                <span className="text-[#ffb703]">{nameOf(room, pub.turn)}</span> ist dran
              </div>
              <div className="text-base font-bold text-white/75">
                {turnChar.name} · {WEAPONS[turnChar.weapon].icon} {WEAPONS[turnChar.weapon].name} – {WEAPONS[turnChar.weapon].desc}
              </div>
              <div className={`text-sm font-bold ${pub.moveUsed.includes(pub.turn) ? 'text-white/40 line-through' : 'text-[#8ecae6]'}`}>
                {MOVES[turnChar.move].icon} {MOVES[turnChar.move].name} – {pub.moveUsed.includes(pub.turn) ? 'verbraucht' : MOVES[turnChar.move].desc}
              </div>
            </div>
            <span className={`ml-2 grid size-14 place-items-center rounded-full text-2xl font-black ${secs <= 5 ? 'bg-[#e63946]' : 'bg-[#fb8500]'}`}>{secs}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Runden-Intro */}
      <AnimatePresence>
        {pub.phase === 'intro' && pub.map && (
          <motion.div key={`intro-${pub.round}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 grid place-items-center bg-black/30">
            <motion.div initial={{ scale: 3, rotate: -8 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }} className="text-center">
              <div className="font-bangers text-[9vw] leading-none [text-shadow:6px_6px_0_#fb8500,0_0_40px_#000]">RUNDE {pub.round}</div>
              <div className="mt-2 text-4xl font-black [text-shadow:0_3px_10px_#000]">
                {SHAPE_NAMES[pub.map.shape]} · {THEME_NAMES[pub.map.theme]}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rundenende */}
      <AnimatePresence>{pub.phase === 'roundEnd' && <RoundEnd room={room} pub={pub} />}</AnimatePresence>
    </>
  );
}

function RoundEnd({ room, pub }: { room: RoomSnapshot; pub: WurfPublicState }) {
  const w = pub.roundWinner;
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 600);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center bg-black/55 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.5, y: 60 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 16 }} className="flex flex-col items-center gap-3 text-center">
        {w ? (
          <>
            <Portrait charId={pub.picks[w] ?? 'pia'} animate className="h-56 w-44" />
            <div className="font-bangers text-7xl tracking-wide [text-shadow:5px_5px_0_#fb8500]">{nameOf(room, w)} gewinnt die Runde!</div>
            <div className="text-2xl font-black text-white/80">
              „{getCharacter(pub.picks[w]).taunt}“ · +3 Punkte
            </div>
          </>
        ) : (
          <div className="font-bangers text-7xl tracking-wide [text-shadow:5px_5px_0_#fb8500]">Alle erledigt – Unentschieden!</div>
        )}
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {Object.entries(pub.scores)
            .filter(([id]) => room.players.some((p) => p.id === id))
            .sort((a, b) => b[1] - a[1])
            .map(([id, s], i) => (
              <span key={id} className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-4 text-xl font-black ${i === 0 ? 'bg-[#ffb703] text-[#023047]' : 'bg-white/15'}`}>
                <Avatar room={room} id={id} size="sm" /> {nameOf(room, id)} · {s} <span className="text-sm opacity-70">({pub.kills[id] ?? 0} 💀)</span>
              </span>
            ))}
        </div>
        <div className="text-lg font-bold text-white/60">{pub.round < pub.rounds ? 'Nächste Runde kommt gleich …' : 'Das war die letzte Runde!'}</div>
      </motion.div>
    </motion.div>
  );
}
