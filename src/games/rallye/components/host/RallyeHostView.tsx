import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { playSfx } from '../../../../app/audio/sfx';
import { useCountdown, useGameEvent } from '../../../../app/session/hooks';
import { useSession } from '../../../../app/session/session-store';
import { FxCanvas, type FxApi } from '../../../../components/fx/FxCanvas';
import type { HostViewProps } from '../../../game-types';
import { CAR_COLORS, ITEM_INFO } from '../../game-config';
import { getTheme } from '../../map';
import { RALLYE_FRAME, type RallyeFrame, type RallyePublic, type RallyeRacer } from '../../types';
import { RallyeScene } from './scene';

export function fmtTime(ms: number | null | undefined) {
  if (ms == null || ms < 0) return '–';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const c = Math.floor((ms % 1000) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

/** Fernseher: ganze Strecke von oben, Rangliste, Startampel, Ergebnisse */
export function RallyeHostView({ room, state }: HostViewProps<RallyePublic>) {
  const pub = state.public;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<RallyeScene | null>(null);
  const fx = useRef<FxApi>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const offset = useSession((s) => s.clockOffset);
  const theme = getTheme(pub.map.theme);
  const nameOf = (id: string) => pub.racers.find((r) => r.playerId === id)?.name ?? room.players.find((p) => p.id === id)?.name ?? '?';
  const bySlot = (s: number): RallyeRacer | undefined => pub.racers.find((x) => x.slot === s);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [banner, setBanner] = useState<{ id: number; title: string; sub: string; color: string } | null>(null);

  useEffect(() => {
    const scene = new RallyeScene(canvasRef.current!);
    sceneRef.current = scene;
    return () => scene.destroy();
  }, []);

  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;
    s.offset = offset;
    s.setMap(pub.map);
    s.names = new Map(pub.racers.map((r) => [r.slot, nameOf(r.playerId)]));
    s.onFx = (f) => {
      if (f.t === 'finish') {
        const r = pub.racers.find((x) => x.slot === f.s);
        const c = s.latest.get(f.s);
        if (c) {
          const p = s.toScreen(c.x, c.y);
          fx.current?.burst(p.x, p.y, { kind: 'confetti', count: 70, colors: [CAR_COLORS[f.s % 8]!, '#ffd166', '#ffffff'] });
        }
        if (f.place === 1) fx.current?.confettiRain(2.5);
        if (r) setToast({ id: Date.now(), text: `${nameOf(r.playerId)} im Ziel – Platz ${f.place}!`, color: CAR_COLORS[f.s % 8]! });
      }
      if (f.t === 'lap') {
        const r = pub.racers.find((x) => x.slot === f.s);
        if (r && r.lap + 1 === pub.laps) setToast({ id: Date.now(), text: `${nameOf(r.playerId)}: letzte Runde!`, color: CAR_COLORS[f.s % 8]! });
      }
      if (f.t === 'hit' && f.by !== null && f.by !== f.s) {
        const a = bySlot(f.by);
        const b = bySlot(f.s);
        if (a && b) setToast({ id: Date.now(), text: `💥 ${nameOf(a.playerId)} erwischt ${nameOf(b.playerId)}!`, color: CAR_COLORS[f.by % 8]! });
      }
      if (f.t === 'block') {
        const b = bySlot(f.s);
        if (b) setToast({ id: Date.now(), text: `🛡️ ${nameOf(b.playerId)} blockt ab!`, color: '#00bbf9' });
      }
      if (f.t === 'shock') {
        const c = s.latest.get(f.s);
        if (c) {
          const p = s.toScreen(c.x, c.y);
          fx.current?.ring(p.x, p.y, '#ffd23f', 0.3);
        }
        fx.current?.flash('#ffd23f', 0.18);
      }
      if (f.t === 'boom') fx.current?.flash('#ff7b00', 0.12);
      if (f.t === 'ko') {
        const r = bySlot(f.s);
        fx.current?.flash('#ff2e00', 0.35);
        if (r) setBanner({ id: Date.now(), title: 'K.O.!', sub: `${nameOf(r.playerId)} fliegt raus`, color: CAR_COLORS[f.s % 8]! });
      }
      if (f.t === 'record') {
        const r = bySlot(f.s);
        if (r) setBanner({ id: Date.now(), title: 'NEUER REKORD!', sub: `${nameOf(r.playerId)} · ${fmtTime(f.ms)}`, color: CAR_COLORS[f.s % 8]! });
        fx.current?.fireworks(4);
      }
    };
  });

  useGameEvent<RallyeFrame>(RALLYE_FRAME, (f) => sceneRef.current?.pushFrame(f));

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), 2600);
    return () => clearTimeout(id);
  }, [banner]);

  // Countdown-Ampel
  const remaining = useCountdown(pub.phase === 'countdown' ? pub.phaseEndsAt : null, 100);
  const secs = Math.ceil(remaining / 1000);
  useEffect(() => {
    if (pub.phase === 'countdown' && secs > 0 && secs <= 3) playSfx('count-tick', { vol: 0.5 });
    if (pub.phase === 'race') {
      playSfx('count-go', { vol: 0.6 });
      fx.current?.flash('#2fdc5f', 0.25);
    }
    if (pub.phase === 'results') playSfx('drumroll', { vol: 0.35 });
  }, [secs, pub.phase]);
  useEffect(() => {
    if (pub.phase === 'intro') playSfx('whoosh-big', { vol: 0.4 });
  }, [pub.phase, pub.race]);

  // Rennzeit
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  const raceMs = pub.raceStartAt ? now + offset - pub.raceStartAt : 0;
  const grace = pub.finishDeadline ? Math.max(0, Math.ceil((pub.finishDeadline - now - offset) / 1000)) : null;
  const ranking = pub.racers.filter((r) => r.inRace).sort((a, b) => a.place - b.place);
  const leaderLap = ranking[0]?.lap ?? 1;
  const lastAlive = [...ranking].reverse().find((r) => !r.out && !r.finished);
  const total = [...pub.racers].sort((a, b) => b.points - a.points);
  const dark = theme.ground === 'void' || theme.id === 'nacht' || theme.id === 'lava';

  return (
    <div ref={shakeRef} className="relative h-dvh overflow-hidden font-sans text-white" style={{ background: theme.outside }}>
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      <FxCanvas ref={fx} shakeTarget={shakeRef} className="pointer-events-none absolute inset-0 z-40 size-full" />

      {/* Kopfzeile */}
      <div className="absolute inset-x-0 top-0 z-20 flex h-[8.5vh] items-center justify-between px-[2vw]">
        <div className={`flex items-center gap-3 rounded-2xl px-4 py-1.5 ${dark ? 'bg-white/10' : 'bg-black/35'} backdrop-blur`}>
          <span className="text-[3.2vh]">{theme.emoji}</span>
          <div>
            <div className="text-[2.6vh] font-black leading-tight">{pub.map.name}</div>
            <div className="text-[1.6vh] font-bold text-white/75">
              Rennen {pub.race}/{pub.totalRaces} · {theme.name}
            </div>
          </div>
        </div>
      </div>

      {/* Mitte oben: Runde & Zeit */}
      {pub.phase === 'race' && (
        <div className={`absolute left-1/2 top-[1.2vh] z-20 flex -translate-x-1/2 items-center gap-4 rounded-2xl px-5 py-1.5 font-black ${dark ? 'bg-white/10' : 'bg-black/35'} backdrop-blur`}>
          {pub.mode === 'ko' ? (
            <span className="text-[3.4vh]">
              💥 K.O. · noch {ranking.filter((r) => !r.out).length}
            </span>
          ) : (
            <span className="text-[3.4vh]">
              Runde {Math.min(leaderLap, pub.laps)}/{pub.laps}
            </span>
          )}
          <span className="text-[2.6vh] tabular-nums text-white/80">{fmtTime(raceMs)}</span>
          {grace !== null && <span className="rounded-lg bg-[#ff4d6d] px-2 text-[2.6vh]">Ziel schliesst in {grace}</span>}
          {pub.record && grace === null && (
            <span className="text-[1.9vh] text-[#ffd166]">
              ⏱ Rekord {fmtTime(pub.record.ms)} <span className="text-white/70">{pub.record.name}</span>
            </span>
          )}
        </div>
      )}

      {/* Rangliste */}
      {(pub.phase === 'race' || pub.phase === 'countdown') && (
        <div className="absolute left-[1.2vw] top-[10vh] z-20 flex flex-col gap-[0.6vh]">
          {ranking.map((r) => (
            <motion.div
              layout
              key={r.playerId}
              animate={pub.mode === 'ko' && pub.phase === 'race' && r === lastAlive ? { backgroundColor: ['rgba(0,0,0,0.55)', 'rgba(255,46,46,0.85)'] } : { backgroundColor: 'rgba(0,0,0,0.55)' }}
              transition={{ repeat: r === lastAlive ? Infinity : 0, repeatType: 'reverse', duration: 0.45 }}
              className={`flex items-center gap-2 rounded-xl py-[0.5vh] pl-2 pr-3 text-[2vh] font-black backdrop-blur ${r.out ? 'opacity-45 line-through' : ''}`}
            >
              <span className="w-[2.4vh] text-center tabular-nums">{r.finished ? '🏁' : r.out ? '💥' : r.place}</span>
              <span className="h-[2.2vh] w-[0.8vh] rounded-full" style={{ background: CAR_COLORS[r.slot % 8] }} />
              <span className="max-w-[10vw] truncate">{nameOf(r.playerId)}</span>
              <span className="ml-1 text-[1.5vh] text-white/60">{r.finished ? fmtTime(r.finishMs) : `R${r.lap}`}</span>
              {pub.items && (
                <span className="grid size-[2.6vh] place-items-center rounded-md text-[1.7vh]" style={{ background: r.item ? ITEM_INFO[r.item].color : 'rgba(255,255,255,0.08)' }}>
                  {r.item ? ITEM_INFO[r.item].emoji : ''}
                </span>
              )}
            </motion.div>
          ))}
        </div>
      )}

      {/* Intro: Strecke vorstellen */}
      <AnimatePresence>
        {pub.phase === 'intro' && (
          <motion.div key={`intro-${pub.race}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-30 grid place-items-center bg-black/35">
            <motion.div initial={{ scale: 0.6, rotate: -6, y: 40 }} animate={{ scale: 1, rotate: -2, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }} className="rounded-[3vh] bg-[#11131c]/90 px-[5vw] py-[4vh] text-center shadow-2xl ring-4 ring-white/20">
              <div className="text-[2.4vh] font-black uppercase tracking-[0.4em] text-[#ffd166]">
                Rennen {pub.race} von {pub.totalRaces}
              </div>
              <div className="mt-2 font-bangers text-[9vh] leading-none tracking-wide" style={{ textShadow: `0.6vh 0.6vh 0 ${theme.road}` }}>
                {theme.emoji} {pub.map.name}
              </div>
              <div className="mt-3 text-[2.6vh] font-bold text-white/80">
                {pub.mode === 'ko' ? 'K.O.-Rennen – wer bei der Runde der Spitze Letzte/r ist, fliegt raus' : `${pub.laps} Runden`} · {theme.name}
                {theme.ground === 'void' ? ' · Nicht runterfallen!' : theme.ground === 'lava' ? ' · Lava ist heiss!' : theme.ground === 'ice' ? ' · Rutschig!' : ''}
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-2 text-[1.9vh] font-black">
                {pub.map.tiles.includes('j') && <span className="rounded-full bg-[#ffd23f] px-3 py-0.5 text-black">🛫 Sprungschanzen</span>}
                {pub.items && pub.map.tiles.includes('i') && <span className="rounded-full bg-[#c77dff] px-3 py-0.5">❓ Extra-Kisten</span>}
                <span className="rounded-full bg-white/12 px-3 py-0.5">⏱ Rekord: {pub.record ? `${fmtTime(pub.record.ms)} von ${pub.record.name}` : 'noch keiner – hol ihn dir!'}</span>
              </div>
              <div className="mt-4 flex justify-center gap-2">
                {pub.racers
                  .filter((r) => r.inRace)
                  .map((r, i) => (
                    <motion.span key={r.playerId} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 + i * 0.12 }} className="rounded-full px-3 py-1 text-[2vh] font-black" style={{ background: CAR_COLORS[r.slot % 8] }}>
                      {nameOf(r.playerId)}
                    </motion.span>
                  ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Startampel */}
      <AnimatePresence>
        {pub.phase === 'countdown' && (
          <motion.div key="lights" initial={{ y: -120 }} animate={{ y: 0 }} exit={{ y: -120, opacity: 0 }} className="absolute left-1/2 top-[0.8vh] z-30 flex -translate-x-1/2 gap-[1vh] rounded-[2vh] bg-black/80 p-[1vh] shadow-2xl">
            {[3, 2, 1].map((k) => (
              <span key={k} className="size-[5.4vh] rounded-full border-4 border-black/60 transition-all" style={{ background: secs <= k ? '#ff2e2e' : '#3a1414', boxShadow: secs <= k ? '0 0 30px #ff2e2e' : 'none' }} />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {pub.phase === 'race' && raceMs < 1200 && (
          <motion.div key="go" initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} className="pointer-events-none absolute inset-0 z-30 grid place-items-center font-bangers text-[24vh] text-[#2fdc5f] [text-shadow:0_1vh_0_rgba(0,0,0,0.5)]">
            LOS!
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hinweis-Zeile */}
      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} className="absolute bottom-[3vh] left-1/2 z-30 -translate-x-1/2 rounded-2xl px-6 py-2 text-[3vh] font-black shadow-xl" style={{ background: toast.color }}>
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* grosses Banner (Rekord) */}
      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} initial={{ scale: 0.3, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: -3 }} exit={{ scale: 1.6, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="pointer-events-none absolute inset-x-0 top-[26vh] z-30 text-center">
            <div className="font-bangers text-[13vh] leading-none tracking-wide text-[#ffd166] [text-shadow:0_0.8vh_0_rgba(0,0,0,0.55)]">{banner.title}</div>
            <div className="mx-auto mt-2 inline-block rounded-2xl px-5 py-1 text-[3.4vh] font-black shadow-xl" style={{ background: banner.color }}>
              {banner.sub}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ergebnisse */}
      <AnimatePresence>
        {pub.phase === 'results' && (
          <motion.div key={`res-${pub.race}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-30 grid place-items-center bg-black/55 backdrop-blur-sm">
            <div className="w-[min(70vw,900px)] rounded-[3vh] bg-[#11131c]/95 p-[3vh] shadow-2xl ring-4 ring-white/15">
              <div className="mb-[2vh] text-center font-bangers text-[6vh] tracking-wide text-[#ffd166]">{pub.race >= pub.totalRaces ? 'Endstand' : `Ergebnis Rennen ${pub.race}`}</div>
              {pub.race >= pub.totalRaces && <Podium top={total.slice(0, 3)} nameOf={nameOf} onShow={() => fx.current?.fireworks(8)} />}
              <div className="flex flex-col gap-[0.8vh]">
                {(pub.race >= pub.totalRaces ? total.slice(3) : ranking).map((r, j) => {
                  const i = pub.race >= pub.totalRaces ? j + 3 : j;
                  return (
                  <motion.div key={r.playerId} initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.25 + i * 0.12 }} className="flex items-center gap-3 rounded-2xl bg-white/8 px-4 py-[0.9vh] text-[2.8vh] font-black" style={{ background: i === 0 ? 'linear-gradient(90deg,rgba(255,209,102,0.35),rgba(255,255,255,0.05))' : 'rgba(255,255,255,0.06)' }}>
                    <span className="w-[4vh] text-center">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}</span>
                    <span className="h-[3vh] w-[1vh] rounded-full" style={{ background: CAR_COLORS[r.slot % 8] }} />
                    <span className="flex-1 truncate">{nameOf(r.playerId)}</span>
                    <span className="text-[2vh] text-white/60">{r.finished ? (pub.mode === 'ko' ? 'überlebt!' : fmtTime(r.finishMs)) : r.out ? '💥 K.O.' : 'nicht im Ziel'}</span>
                    {r.bestLapMs != null && <span className="text-[1.7vh] text-white/50">⏱ {fmtTime(r.bestLapMs)}</span>}
                    <span className="w-[8vh] text-right text-[#06d6a0]">+{r.gained}</span>
                    <span className="w-[8vh] text-right tabular-nums">{r.points}</span>
                  </motion.div>
                  );
                })}
              </div>
              <div className="mt-[1.6vh] text-center text-[1.8vh] font-bold text-white/50">{pub.race >= pub.totalRaces ? 'Gleich gibt es die Siegerehrung …' : 'Nächste Strecke wird geladen …'}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Siegerpodest am Ende: Platz 2, 1, 3 fahren hoch */
function Podium({ top, nameOf, onShow }: { top: RallyeRacer[]; nameOf: (id: string) => string; onShow: () => void }) {
  useEffect(() => {
    const id = setTimeout(onShow, 1300);
    playSfx('fanfare', { vol: 0.55 });
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const order = [1, 0, 2].filter((i) => top[i]);
  const H = ['17vh', '12vh', '8vh'];
  const medal = ['🥇', '🥈', '🥉'];
  return (
    <div className="mb-[2vh] flex items-end justify-center gap-[1.5vw]">
      {order.map((i) => {
        const r = top[i]!;
        const color = CAR_COLORS[r.slot % 8]!;
        const delay = i === 0 ? 0.9 : i === 1 ? 0.5 : 0.2;
        return (
          <div key={r.playerId} className="flex w-[13vw] flex-col items-center">
            <motion.div initial={{ y: -60, opacity: 0, scale: 0.5 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ delay: delay + 0.35, type: 'spring', stiffness: 260, damping: 12 }} className="relative mb-[0.6vh] flex flex-col items-center">
              {i === 0 && (
                <motion.span animate={{ rotate: [-8, 8] }} transition={{ repeat: Infinity, repeatType: 'reverse', duration: 0.6 }} className="text-[4.5vh] leading-none">
                  👑
                </motion.span>
              )}
              <svg viewBox="-30 -18 60 36" className="w-[7vh] -rotate-90 drop-shadow-lg">
                <rect x="-22" y="-17" width="10" height="6" rx="2" fill="#16161d" />
                <rect x="-22" y="11" width="10" height="6" rx="2" fill="#16161d" />
                <rect x="10" y="-17" width="10" height="6" rx="2" fill="#16161d" />
                <rect x="10" y="11" width="10" height="6" rx="2" fill="#16161d" />
                <rect x="-24" y="-13" width="48" height="26" rx="9" fill={color} stroke="rgba(0,0,0,0.45)" strokeWidth="2" />
                <rect x="3" y="-10" width="10" height="20" rx="4" fill="#1b2a41" />
                <rect x="-17" y="-9" width="6" height="18" rx="3" fill="#1b2a41" />
                <rect x="-10" y="-2.5" width="12" height="5" fill="#ffffff" fillOpacity="0.35" />
              </svg>
              <span className="mt-[0.4vh] max-w-[13vw] truncate text-[2.3vh] font-black">{nameOf(r.playerId)}</span>
              <span className="text-[1.8vh] font-black text-[#06d6a0]">{r.points} Punkte</span>
            </motion.div>
            <motion.div initial={{ height: 0 }} animate={{ height: H[i] }} transition={{ delay, type: 'spring', stiffness: 120, damping: 16 }} className="flex w-full items-start justify-center overflow-hidden rounded-t-[1.4vh] pt-[1vh] text-[4.5vh] shadow-inner" style={{ background: `linear-gradient(180deg, ${color}, ${color}99)` }}>
              {medal[i]}
            </motion.div>
          </div>
        );
      })}
    </div>
  );
}
