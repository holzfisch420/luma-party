/**
 * Prost! – Fernseher: Disco-Licht, Bierblasen, Rundenkarte, Schluck-Tabelle und viele Effekte.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useLastSeconds } from '../../../../app/audio/hooks';
import { playSfx, preloadSfx } from '../../../../app/audio/sfx';
import { useSecondsLeft } from '../../../../app/session/hooks';
import { useSession } from '../../../../app/session/session-store';
import { FxCanvas, type FxApi } from '../../../../components/fx/FxCanvas';
import { PlayerAvatar } from '../../../../components/lobby/PlayerAvatar';
import type { HostViewProps } from '../../../game-types';
import { PROST_KIND_INFO, type ProstPublic } from '../../types';
import { HiloCard, pl, pname, PROST_BG } from '../shared';

preloadSfx(['whoosh-big', 'drumroll', 'cork', 'bubble-1', 'bubble-2', 'explosion', 'clock-tick', 'fanfare', 'cheer', 'buzzer', 'pop', 'reveal', 'stamp', 'success', 'fail', 'count-go', 'splash']);

export function ProstHostView({ room, state }: HostViewProps<ProstPublic>) {
  const pub = state.public;
  const info = PROST_KIND_INFO[pub.kind];
  const fx = useRef<FxApi>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const secs = useSecondsLeft(pub.endsAt);
  const offset = useSession((s) => s.clockOffset);
  const [green, setGreen] = useState(false);
  useLastSeconds(pub.endsAt, 5, () => playSfx('clock-tick', { vol: 0.4 }), pub.phase === 'action' && pub.kind !== 'fast' && pub.kind !== 'bomb');

  // Phasen-Effekte
  useEffect(() => {
    const f = fx.current;
    if (pub.phase === 'intro') {
      playSfx('whoosh-big', { vol: 0.7 });
      playSfx('drumroll', { vol: 0.45, delay: 0.3 });
      setGreen(false);
    }
    if (pub.phase === 'reveal' && pub.reveal) {
      const drinks = pub.reveal.drinks;
      if (pub.kind === 'bomb') {
        playSfx('explosion', { vol: 1 });
        f?.flash('#ff9f1c', 0.8);
        f?.shake(40);
        f?.burst(0.5, 0.45, { colors: ['#ff9f1c', '#ffd166', '#ff4d6d', '#333'], count: 200, speed: 2, kind: 'spark' });
        f?.burst(0.5, 0.45, { colors: ['#555', '#888'], count: 40, speed: 0.6, kind: 'smoke' });
      } else if (pub.kind === 'hilo') {
        playSfx('reveal', { vol: 0.7 });
      } else playSfx('stamp', { vol: 0.7 });
      setTimeout(() => {
        if (drinks.length) {
          playSfx('cork', { vol: 0.8 });
          playSfx('bubble-1', { vol: 0.6, delay: 0.2 });
          playSfx('bubble-2', { vol: 0.6, delay: 0.45 });
          f?.emojiRain(['🍺', '🍻', '🥂', '🍷'], 26 + drinks.length * 4);
        } else {
          playSfx('success', { vol: 0.7 });
          f?.confettiRain(2);
        }
      }, 900);
    }
    if (pub.phase === 'over') {
      playSfx('fanfare', { vol: 1 });
      playSfx('cheer', { vol: 0.8, delay: 0.4 });
      f?.fireworks(16);
      f?.emojiRain(['🍻', '🍺', '🎉'], 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pub.phase, pub.seq]);

  // Schnellster Finger: grün werden
  useEffect(() => {
    if (pub.kind !== 'fast' || pub.phase !== 'action' || !pub.goAt) return;
    const ms = pub.goAt - (Date.now() + offset);
    const t = setTimeout(() => {
      setGreen(true);
      playSfx('count-go', { vol: 0.9 });
      fx.current?.flash('#06d6a0', 0.5);
      fx.current?.ring(0.5, 0.5, '#06d6a0', 0.7);
    }, Math.max(0, ms));
    return () => clearTimeout(t);
  }, [pub.goAt, pub.kind, pub.phase, offset]);

  // Bombe: Ticken, das schneller wird
  const bombStart = useRef(0);
  useEffect(() => {
    if (pub.kind !== 'bomb' || pub.phase !== 'action') return;
    bombStart.current = Date.now();
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const el = (Date.now() - bombStart.current) / 1000;
      playSfx('clock-tick', { vol: 0.5, rate: 1 + Math.min(0.8, el / 30) });
      t = setTimeout(tick, Math.max(160, 700 - el * 28));
    };
    tick();
    return () => clearTimeout(t);
  }, [pub.kind, pub.phase, pub.seq]);
  useEffect(() => {
    if (pub.kind === 'bomb' && pub.phase === 'action' && pub.passes > 0) playSfx('pop', { vol: 0.6, vary: 0.2 });
  }, [pub.passes, pub.kind, pub.phase]);

  // Antworten
  const answeredN = pub.answered.length;
  useEffect(() => {
    if (answeredN > 0 && pub.phase === 'action') playSfx('bubble-1', { vol: 0.4, vary: 0.3 });
  }, [answeredN, pub.phase]);

  const ranking = [...pub.players].sort((a, b) => (pub.sips[b] ?? 0) - (pub.sips[a] ?? 0));
  const maxSips = Math.max(1, ...Object.values(pub.sips));
  const drinkers = new Set(pub.reveal?.drinks.map((d) => d.id));

  return (
    <div ref={shakeRef} className="relative h-dvh w-full overflow-hidden text-white" style={{ background: PROST_BG }}>
      {/* Disco-Lichtkegel */}
      {[0, 1, 2].map((i) => (
        <motion.div key={i} className="pointer-events-none absolute left-1/2 top-[-30vh] h-[140vh] w-[140vh] -translate-x-1/2 opacity-25" style={{ background: `conic-gradient(from 0deg, transparent 0 20deg, ${['#ff4d6d', '#4cc9f0', '#ffd166'][i]} 26deg, transparent 34deg, transparent 360deg)`, transformOrigin: '50% 0%' }} animate={{ rotate: [i * 40 - 40, i * 40 + 40, i * 40 - 40] }} transition={{ repeat: Infinity, duration: 6 + i * 1.7, ease: 'easeInOut' }} />
      ))}
      {/* Bierblasen */}
      {Array.from({ length: 18 }).map((_, i) => (
        <motion.div key={i} className="pointer-events-none absolute rounded-full border-2 border-white/30" style={{ left: `${(i * 53) % 100}vw`, width: `${1 + (i % 4)}vh`, height: `${1 + (i % 4)}vh` }} initial={{ top: '105vh' }} animate={{ top: '-5vh' }} transition={{ repeat: Infinity, duration: 7 + (i % 5) * 2, delay: i * 0.6, ease: 'linear' }} />
      ))}

      {/* Kopf */}
      <div className="absolute left-[2.5vw] top-[2.5vh] font-bangers text-[6vh] tracking-wider text-[#ffd166] [text-shadow:0.06em_0.06em_0_#f72585]">PROST!</div>
      <div className="absolute left-[2.5vw] top-[11vh] rounded-full bg-black/35 px-4 py-1 text-[2vh] font-black">
        Runde {pub.round}/{pub.rounds} · {['', 'Schlückchen', 'Schluck', 'Kampftrinken'][pub.intensity]}
      </div>

      {/* Schluck-Tabelle */}
      <div className="absolute bottom-[3vh] right-[2vw] top-[12vh] flex w-[19vw] flex-col gap-[0.8vh] overflow-hidden">
        <div className="text-center text-[2vh] font-black text-white/70">🍺 Schlucke</div>
        {ranking.map((id) => {
          const p = pl(room, id);
          const n = pub.sips[id] ?? 0;
          return (
            <motion.div layout key={id} className="flex items-center gap-2 rounded-2xl bg-black/30 px-2 py-1" animate={{ scale: drinkers.has(id) && pub.phase === 'reveal' ? 1.05 : 1, backgroundColor: drinkers.has(id) && pub.phase === 'reveal' ? 'rgba(255,209,102,0.3)' : 'rgba(0,0,0,0.3)' }}>
              <PlayerAvatar name={p?.name ?? '?'} color={p?.avatarColor ?? '#888'} avatar={p?.avatar} size="sm" dimmed={!p?.isConnected} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[1.8vh] font-black">{p?.name ?? '?'}</div>
                <div className="h-[0.9vh] overflow-hidden rounded-full bg-white/10">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-[#f9a620] to-[#ffd166]" animate={{ width: `${(n / maxSips) * 100}%` }} />
                </div>
              </div>
              <div className="w-[3vw] text-right text-[2.4vh] font-black tabular-nums">{n}</div>
            </motion.div>
          );
        })}
      </div>

      {/* Bühne */}
      <div className="absolute bottom-[4vh] left-[3vw] right-[23vw] top-[17vh] grid place-items-center">
        <AnimatePresence mode="wait">
          {pub.phase === 'intro' && (
            <motion.div key={`intro${pub.seq}`} initial={{ rotateY: 90, scale: 0.4 }} animate={{ rotateY: 0, scale: 1 }} exit={{ scale: 1.6, opacity: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }} className="flex w-[52vw] flex-col items-center gap-[2vh] rounded-[4vh] border-[0.8vh] border-white p-[5vh] text-center shadow-[0_3vh_8vh_rgba(0,0,0,0.6)]" style={{ background: info.color }}>
              <motion.div animate={{ rotate: [0, -12, 12, 0], scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 1.2 }} className="text-[16vh] leading-none">
                {info.emoji}
              </motion.div>
              <div className="font-bangers text-[9vh] leading-none tracking-wider text-white [text-shadow:0.05em_0.05em_0_#10002b]">{info.name}</div>
              <div className="text-[2.8vh] font-bold text-[#10002b]">{info.how}</div>
            </motion.div>
          )}

          {pub.phase === 'action' && (
            <motion.div key={`act${pub.seq}`} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex w-full flex-col items-center gap-[3vh] text-center">
              <div className="flex items-center gap-3 rounded-full px-5 py-1.5 text-[2.4vh] font-black text-[#10002b]" style={{ background: info.color }}>
                {info.emoji} {info.name}
              </div>
              {pub.kind === 'fast' ? (
                <motion.div className="grid size-[44vh] place-items-center rounded-full border-[1vh] border-white text-[9vh] font-black shadow-2xl" animate={{ backgroundColor: green ? '#06d6a0' : '#e63946', scale: green ? [1, 1.1, 1] : 1 }} transition={{ duration: 0.25 }}>
                  {green ? 'JETZT!' : 'WARTEN…'}
                </motion.div>
              ) : pub.kind === 'hilo' ? (
                <div className="flex items-center gap-[5vw]">
                  <HiloCard value={pub.card} w="22vh" />
                  <div className="text-[6vh] font-black">→</div>
                  <motion.div animate={{ rotate: [-3, 3, -3] }} transition={{ repeat: Infinity, duration: 1.5 }}>
                    <HiloCard value={null} w="22vh" back />
                  </motion.div>
                </div>
              ) : pub.kind === 'bomb' ? (
                <>
                  <div className="text-[3vh] font-bold text-white/70">Nennt reihum …</div>
                  <div className="font-bangers text-[11vh] leading-none tracking-wider text-[#ffd166] [text-shadow:0.05em_0.05em_0_#f72585]">{pub.prompt}</div>
                  <div className="flex items-center gap-[3vw]">
                    <motion.div className="text-[18vh] leading-none" animate={{ rotate: [-8, 8, -8], scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 0.5 }}>
                      💣
                    </motion.div>
                    <AnimatePresence mode="popLayout">
                      <motion.div key={pub.target ?? ''} initial={{ x: 200, opacity: 0, rotate: 20 }} animate={{ x: 0, opacity: 1, rotate: 0 }} exit={{ x: -200, opacity: 0 }} className="flex flex-col items-center gap-2">
                        <PlayerAvatar name={pname(room, pub.target)} color={pl(room, pub.target)?.avatarColor ?? '#888'} avatar={pl(room, pub.target)?.avatar} size="xl" />
                        <div className="text-[4vh] font-black">{pname(room, pub.target)}</div>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                  <div className="text-[2.2vh] font-bold text-white/60">{pub.passes}× weitergegeben</div>
                </>
              ) : pub.kind === 'truth' ? (
                <>
                  <div className="flex items-center gap-4">
                    <PlayerAvatar name={pname(room, pub.target)} color={pl(room, pub.target)?.avatarColor ?? '#888'} avatar={pl(room, pub.target)?.avatar} size="xl" />
                    <div className="text-left text-[5vh] font-black">{pname(room, pub.target)}</div>
                  </div>
                  <div className="max-w-[54vw] text-[5vh] font-black leading-tight">{pub.prompt}</div>
                  <div className="text-[3vh] font-bold text-[#ffd166]">{pub.answered.length ? '🎤 Antwort läuft – alle zuhören!' : 'Antworten oder doppelt trinken?'}</div>
                </>
              ) : (
                <div className="max-w-[56vw] text-[5.6vh] font-black leading-tight [text-wrap:balance]">{pub.prompt}</div>
              )}
              {pub.kind !== 'bomb' && pub.kind !== 'truth' && (
                <div className="flex flex-wrap justify-center gap-2">
                  {pub.players.map((id) => {
                    const p = pl(room, id);
                    const done = pub.answered.includes(id);
                    return (
                      <motion.div key={id} animate={{ scale: done ? [1.3, 1] : 1, opacity: done ? 1 : 0.45 }} className="relative">
                        <PlayerAvatar name={p?.name ?? '?'} color={p?.avatarColor ?? '#888'} avatar={p?.avatar} size="md" />
                        {done && <div className="absolute -right-1 -top-1 grid size-[3vh] place-items-center rounded-full bg-[#06d6a0] text-[1.8vh] font-black">✓</div>}
                      </motion.div>
                    );
                  })}
                </div>
              )}
              {pub.endsAt && pub.kind !== 'fast' && <div className="text-[3vh] font-black tabular-nums text-white/70">{secs}s</div>}
            </motion.div>
          )}

          {pub.phase === 'reveal' && pub.reveal && (
            <motion.div key={`rev${pub.seq}`} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex w-full flex-col items-center gap-[2.4vh] text-center">
              {pub.kind === 'vote' && pub.reveal.votes && (
                <div className="flex items-end gap-[2vw]">
                  {Object.entries(
                    Object.values(pub.reveal.votes).reduce<Record<string, number>>((a, v) => ((a[v] = (a[v] ?? 0) + 1), a), {}),
                  )
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 5)
                    .map(([id, n], i) => (
                      <div key={id} className="flex flex-col items-center gap-1">
                        <PlayerAvatar name={pname(room, id)} color={pl(room, id)?.avatarColor ?? '#888'} avatar={pl(room, id)?.avatar} size="md" />
                        <motion.div initial={{ height: 0 }} animate={{ height: `${n * 6}vh` }} transition={{ delay: 0.2 + i * 0.15 }} className="w-[7vw] rounded-t-xl bg-[#ff4d6d]" />
                        <div className="text-[2.6vh] font-black">{n}</div>
                      </div>
                    ))}
                </div>
              )}
              {pub.kind === 'hilo' && (
                <div className="flex items-center gap-[5vw]">
                  <HiloCard value={pub.card} w="18vh" />
                  <motion.div initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ duration: 0.6 }}>
                    <HiloCard value={pub.nextCard} w="18vh" />
                  </motion.div>
                  <div className="text-[6vh] font-black">{pub.nextCard! > pub.card! ? '⬆️ HÖHER' : pub.nextCard! < pub.card! ? '⬇️ TIEFER' : '🟰 GLEICH'}</div>
                </div>
              )}
              {pub.kind === 'fast' && pub.reveal.times && (
                <div className="flex flex-wrap justify-center gap-3">
                  {Object.entries(pub.reveal.times)
                    .sort((a, b) => (typeof a[1] === 'number' ? a[1] : 99999) - (typeof b[1] === 'number' ? b[1] : 99999))
                    .map(([id, t], i) => (
                      <motion.div key={id} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.12 }} className="flex items-center gap-2 rounded-2xl bg-black/35 px-3 py-2">
                        {i === 0 && typeof t === 'number' && <span className="text-[3vh]">👑</span>}
                        <span className="text-[2.4vh] font-black">{pname(room, id)}</span>
                        <span className="text-[2.4vh] font-black text-[#ffd166]">{t === 'early' ? 'zu früh!' : t === null ? '💤' : `${t} ms`}</span>
                      </motion.div>
                    ))}
                </div>
              )}
              {pub.kind === 'bomb' && <div className="font-bangers text-[14vh] leading-none tracking-wider text-[#ff9f1c] [text-shadow:0.05em_0.05em_0_#10002b]">BUMM!</div>}
              {pub.reveal.note && <div className="text-[3vh] font-black text-[#ffd166]">{pub.reveal.note}</div>}
              {pub.reveal.drinks.length ? (
                <>
                  <motion.div initial={{ scale: 3, rotate: -15 }} animate={{ scale: 1, rotate: -4 }} transition={{ delay: 0.8, type: 'spring', stiffness: 260, damping: 12 }} className="font-bangers text-[10vh] leading-none tracking-wider text-[#ffd166] [text-shadow:0.05em_0.05em_0_#f72585,0.1em_0.1em_0_#10002b]">
                    TRINKEN! 🍻
                  </motion.div>
                  <div className="flex max-w-[60vw] flex-wrap justify-center gap-3">
                    {pub.reveal.drinks.map((d, i) => (
                      <motion.div key={d.id + i} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 1 + i * 0.12 }} className="flex items-center gap-2 rounded-2xl bg-black/40 px-3 py-2">
                        <PlayerAvatar name={pname(room, d.id)} color={pl(room, d.id)?.avatarColor ?? '#888'} avatar={pl(room, d.id)?.avatar} size="sm" />
                        <div className="text-left">
                          <div className="text-[2.4vh] font-black">{pname(room, d.id)}</div>
                          <div className="text-[1.6vh] font-bold text-white/60">{d.reason}</div>
                        </div>
                        <div className="text-[3vh] font-black text-[#ffd166]">🍺×{d.sips}</div>
                      </motion.div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="font-bangers text-[9vh] tracking-wider text-[#06d6a0]">NIEMAND TRINKT!</div>
              )}
            </motion.div>
          )}

          {pub.phase === 'over' && (
            <motion.div key="over" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center gap-[3vh] text-center">
              <div className="font-bangers text-[10vh] leading-none tracking-wider text-[#ffd166] [text-shadow:0.05em_0.05em_0_#f72585]">DURSTIGSTE KEHLE</div>
              {ranking[0] && (
                <>
                  <motion.div animate={{ rotate: [-5, 5, -5] }} transition={{ repeat: Infinity, duration: 1 }}>
                    <PlayerAvatar name={pname(room, ranking[0])} color={pl(room, ranking[0])?.avatarColor ?? '#888'} avatar={pl(room, ranking[0])?.avatar} size="xl" />
                  </motion.div>
                  <div className="text-[5vh] font-black">
                    {pname(room, ranking[0])} · {pub.sips[ranking[0]]} Schlucke
                  </div>
                </>
              )}
              <div className="text-[2.6vh] font-bold text-white/60">Danke fürs Mitspielen – trinkt Wasser zwischendurch! 💧</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <FxCanvas ref={fx} shakeTarget={shakeRef} className="pointer-events-none absolute inset-0 z-[45] size-full" />
    </div>
  );
}
