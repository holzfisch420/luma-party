/**
 * Jass – Fernseher: Jassteppich mit vier Plätzen, Stich in der Mitte, Kreidetafel, Trumpf-Anzeige
 * und viele Effekte (Trumpf-Ansage, Schieben, Buur/Nell, Stöck, Weis, Match).
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useLastSeconds } from '../../../../app/audio/hooks';
import { playSfx, preloadSfx } from '../../../../app/audio/sfx';
import { useSecondsLeft } from '../../../../app/session/hooks';
import { FxCanvas, type FxApi } from '../../../../components/fx/FxCanvas';
import { PlayerAvatar } from '../../../../components/lobby/PlayerAvatar';
import type { HostViewProps } from '../../../game-types';
import { JassBack, JassCardView } from '../../../tschau/components/JassCards';
import { SUIT_HEX } from '../../../tschau/components/theme';
import { isTrump, isTrumpMode, MODE_NAME, type JassCard, type Mode } from '../../core';
import type { JassPublic } from '../../types';
import { ModeIcon, TEAM_BG, TEAM_COLOR } from '../ModeIcon';

preloadSfx(['swish', 'thunk-1', 'whoosh', 'whoosh-big', 'larp-impact', 'larp-braam', 'fanfare', 'cheer', 'horn', 'pop', 'clang', 'drumroll', 'applause', 'clock-tick', 'points', 'laser', 'boing']);

/** Platzpositionen (vw / vh): unten, rechts, oben, links */
const SEAT = [
  { x: 50, y: 84 },
  { x: 86, y: 50 },
  { x: 50, y: 15 },
  { x: 14, y: 50 },
];
const CX = 50;
const CY = 49;
const trickPos = (seat: number) => ({ x: CX + (SEAT[seat]!.x - CX) * 0.2, y: CY + (SEAT[seat]!.y - CY) * 0.3 });
const modeColor = (m: Mode | null) => (!m ? '#f2c230' : isTrumpMode(m) ? SUIT_HEX[m] : m === 'obe' ? '#3a86ff' : '#8338ec');

interface Popup {
  id: number;
  text: string;
  color: string;
  x: number;
  y: number;
  big?: boolean;
  rot?: number;
}

export function JassHostView({ room, state }: HostViewProps<JassPublic>) {
  const pub = state.public;
  const fx = useRef<FxApi>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [slam, setSlam] = useState<{ mode: Mode; key: number } | null>(null);
  const [weisShow, setWeisShow] = useState(false);
  const [sweep, setSweep] = useState<{ plays: JassPublic['trick']; to: number; key: number } | null>(null);
  const seen = useRef(0);
  const secs = useSecondsLeft(pub.turnEndsAt);
  const phaseSecs = useSecondsLeft(pub.phaseEndsAt);
  useLastSeconds(pub.turnEndsAt, 5, () => playSfx('clock-tick', { vol: 0.4 }), pub.phase === 'play' || pub.phase === 'choose');

  const pop = (p: Omit<Popup, 'id'>, ms = 1800) => {
    const id = Math.random();
    setPopups((l) => [...l.slice(-5), { ...p, id }]);
    setTimeout(() => setPopups((l) => l.filter((x) => x.id !== id)), ms);
  };

  useEffect(() => {
    const e = pub.event;
    if (!e || e.seq <= seen.current) return;
    const first = seen.current === 0;
    seen.current = e.seq;
    if (first && e.kind !== 'deal') return;
    const f = fx.current;
    const s = e.seat !== undefined ? SEAT[e.seat]! : { x: 50, y: 50 };
    switch (e.kind) {
      case 'deal':
        playSfx('whoosh', { vol: 0.6 });
        for (let i = 0; i < 6; i++) playSfx('swish', { vol: 0.35, delay: 0.1 + i * 0.12, vary: 0.2 });
        break;
      case 'push':
        playSfx('whoosh-big', { vol: 0.8 });
        playSfx('boing', { vol: 0.5, delay: 0.2 });
        pop({ text: 'GSCHOBE!', color: '#ffffff', x: s.x, y: s.y - 10, big: true, rot: -8 }, 2200);
        f?.emojiBurst(s.x / 100, s.y / 100, ['👉', '🤷'], 8);
        break;
      case 'mode': {
        const m = e.mode!;
        const c = modeColor(m);
        setSlam({ mode: m, key: e.seq });
        playSfx('larp-braam', { vol: 0.6 });
        playSfx('larp-impact', { vol: 0.8, delay: 0.45 });
        setTimeout(() => {
          f?.flash(c, 0.5);
          f?.shake(22);
          f?.ring(0.5, CY / 100, c, 0.9);
          f?.ring(0.5, CY / 100, '#ffffff', 0.55);
          f?.burst(0.5, CY / 100, { colors: [c, '#ffffff', '#f2c230'], count: 160, speed: 1.6, kind: 'confetti' });
        }, 450);
        break;
      }
      case 'play': {
        const card = e.card!;
        const t = trickPos(e.seat!);
        playSfx('swish', { vol: 0.7, vary: 0.2 });
        playSfx('thunk-1', { vol: 0.5, delay: 0.22 });
        if (pub.mode && isTrump(card, pub.mode) && (card.rank === 'U' || card.rank === '9')) {
          const buur = card.rank === 'U';
          setTimeout(() => {
            playSfx('laser', { vol: 0.7 });
            playSfx('larp-impact', { vol: 0.6 });
            f?.flash(modeColor(pub.mode), 0.35);
            f?.shake(buur ? 18 : 10);
            f?.burst(t.x / 100, t.y / 100, { colors: ['#f2c230', '#ffffff', modeColor(pub.mode)], count: buur ? 90 : 55, speed: 1.1, kind: 'star' });
            pop({ text: buur ? 'BUUR! ⚡' : 'NELL! ✨', color: '#f2c230', x: t.x, y: t.y - 14, big: true, rot: buur ? -10 : 8 }, 1800);
          }, 250);
        } else {
          setTimeout(() => f?.burst(t.x / 100, t.y / 100, { colors: ['#ffffff', modeColor(pub.mode)], count: 10, speed: 0.4 }), 230);
        }
        break;
      }
      case 'trick': {
        const w = e.seat!;
        const ws = SEAT[w]!;
        if (pub.lastTrick) setSweep({ plays: pub.lastTrick.plays, to: w, key: e.seq });
        playSfx('whoosh', { vol: 0.6 });
        const pts = e.points ?? 0;
        if (pts >= 25) {
          playSfx('points', { vol: 0.7, delay: 0.3 });
          f?.burst(ws.x / 100, ws.y / 100, { colors: ['#f2c230', '#fff3b0'], count: 50, speed: 0.9, kind: 'star' });
        }
        pop({ text: `+${pts}`, color: TEAM_COLOR[w % 2], x: ws.x, y: ws.y + (w === 0 ? -16 : 12), big: pts >= 25 }, 1500);
        break;
      }
      case 'stoeck':
        playSfx('horn', { vol: 0.8 });
        playSfx('pop', { vol: 0.6, delay: 0.1 });
        f?.emojiBurst(s.x / 100, s.y / 100, ['👑', '💂', '✨'], 14);
        pop({ text: 'STÖCK! +20', color: '#f2c230', x: s.x, y: s.y - 12, big: true, rot: 6 }, 2400);
        break;
      case 'weis':
        setWeisShow(true);
        setTimeout(() => setWeisShow(false), 4200);
        playSfx('fanfare', { vol: 0.7 });
        f?.confettiRain(1.5, [TEAM_COLOR[e.team ?? 0], '#ffffff']);
        break;
      case 'match':
        playSfx('fanfare', { vol: 1 });
        playSfx('cheer', { vol: 0.9, delay: 0.5 });
        playSfx('applause', { vol: 0.6, delay: 1 });
        f?.flash('#ffffff', 0.7);
        f?.shake(30);
        f?.fireworks(14, [TEAM_COLOR[e.team ?? 0], '#ffffff', '#f2c230']);
        f?.confettiRain(4);
        break;
      case 'hand':
        playSfx('drumroll', { vol: 0.5 });
        playSfx('clang', { vol: 0.6, delay: 1.2 });
        break;
      case 'over':
        playSfx('fanfare', { vol: 1 });
        playSfx('cheer', { vol: 0.9, delay: 0.4 });
        f?.fireworks(20, [TEAM_COLOR[e.team ?? 0], '#ffffff']);
        setTimeout(() => f?.confettiRain(5), 1200);
        break;
      case 'timeout':
        pop({ text: 'ZEIT UM – Computer hilft', color: '#ffffff', x: s.x, y: s.y + (e.seat === 0 ? -14 : 10) }, 1800);
        break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pub.event?.seq]);

  const player = (id: string) => room.players.find((p) => p.id === id);
  const teamNames = (t: number) => pub.seats.filter((_, i) => i % 2 === t).map((s) => s.name).join(' & ');
  const actor = pub.phase === 'choose' ? pub.chooser : pub.turn;

  return (
    <div ref={shakeRef} className="relative h-dvh w-full overflow-hidden text-white" style={{ background: '#2a1a10' }}>
      {/* Holztisch + Jassteppich */}
      <div className="absolute inset-0" style={{ background: 'repeating-linear-gradient(90deg,#3b2414 0 6vw,#341f11 6vw 12vw)' }} />
      <div className="absolute left-[24vw] right-[24vw] top-[22vh] bottom-[22vh] rounded-[3vw] shadow-[0_2vh_6vh_rgba(0,0,0,0.6),inset_0_0_6vh_rgba(0,0,0,0.5)]" style={{ background: TEAM_BG }}>
        <div className="absolute inset-[1.6vh] rounded-[2.4vw] border-[0.5vh] border-dashed" style={{ borderColor: `${modeColor(pub.mode)}88` }} />
        {pub.mode && (
          <div className="absolute inset-0 grid place-items-center opacity-[0.13]">
            <ModeIcon mode={pub.mode} size="30vh" />
          </div>
        )}
      </div>

      {/* Trumpf-Anzeige */}
      <div className="absolute left-[2vw] top-[2.5vh] flex items-center gap-3">
        <div className="font-bangers text-[5vh] tracking-wider text-[#f2c230] [text-shadow:0.06em_0.06em_0_#7a1f1f]">JASS</div>
        <AnimatePresence>
          {pub.mode && (
            <motion.div key={pub.mode + pub.handNo} initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 1.1, type: 'spring', stiffness: 260, damping: 14 }} className="flex items-center gap-2 rounded-2xl px-4 py-2 text-[2.6vh] font-black shadow-lg" style={{ background: `${modeColor(pub.mode)}`, color: '#fff', textShadow: '0 2px 4px rgba(0,0,0,.5)' }}>
              <ModeIcon mode={pub.mode} size="4.4vh" />
              {isTrumpMode(pub.mode) ? `Trumpf ${MODE_NAME[pub.mode]}` : MODE_NAME[pub.mode]}
              {pub.mult > 1 && <span className="rounded-lg bg-black/30 px-2">×{pub.mult}</span>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Kreidetafel */}
      <div className="absolute right-[max(2vw,9rem)] top-[2vh] w-[22vw] rounded-xl border-[0.6vh] border-[#8d5524] bg-[#1e2b24] p-3 font-black shadow-xl" style={{ fontFamily: 'inherit' }}>
        {[0, 1].map((t) => (
          <div key={t} className="mb-1.5 last:mb-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[1.8vh]" style={{ color: TEAM_COLOR[t] }}>
                {teamNames(t)}
              </span>
              <span className="text-[3vh] tabular-nums">{pub.totals[t]}</span>
            </div>
            <div className="mt-0.5 h-[0.8vh] overflow-hidden rounded-full bg-white/10">
              <motion.div className="h-full rounded-full" style={{ background: TEAM_COLOR[t] }} animate={{ width: `${Math.min(100, (pub.totals[t]! / pub.target) * 100)}%` }} />
            </div>
            {(pub.phase === 'play' || pub.phase === 'trick') && (
              <div className="text-[1.5vh] text-white/55">
                diese Runde: {pub.handPts[t]}
                {pub.bonus[t]! > 0 && ` + ${pub.bonus[t]} Wys/Stöck`} · {pub.tricks[t]} Stiche
              </div>
            )}
          </div>
        ))}
        <div className="mt-1 text-center text-[1.4vh] text-white/45">bis {pub.target} Punkte</div>
      </div>

      {/* Plätze */}
      {pub.seats.map((s, i) => {
        const pos = SEAT[i]!;
        const p = player(s.id);
        const active = actor === i && (pub.phase === 'play' || pub.phase === 'choose');
        const horizontal = i === 0 || i === 2;
        return (
          <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos.x}vw`, top: `${pos.y}vh` }}>
            <motion.div animate={{ scale: active ? 1.08 : 1 }} className={`relative flex items-center gap-3 rounded-3xl px-4 py-2.5 ${horizontal ? 'flex-row' : 'flex-col'}`} style={{ background: active ? `${TEAM_COLOR[i % 2]}33` : 'rgba(0,0,0,0.35)', boxShadow: active ? `0 0 0 0.5vh ${TEAM_COLOR[i % 2]}, 0 0 5vh ${TEAM_COLOR[i % 2]}88` : `0 0 0 0.3vh ${TEAM_COLOR[i % 2]}55` }}>
              {s.bot ? (
                <div className="grid size-[9vh] place-items-center rounded-full bg-white/15 text-[5vh]">🤖</div>
              ) : (
                <PlayerAvatar name={s.name} color={p?.avatarColor ?? '#888'} avatar={p?.avatar} size="lg" dimmed={!p?.isConnected} />
              )}
              <div className={horizontal ? '' : 'text-center'}>
                <div className="text-[2.4vh] font-black" style={{ color: TEAM_COLOR[i % 2] }}>
                  {s.name}
                </div>
                <div className="flex items-center gap-1 text-[1.6vh] font-bold text-white/60">
                  {pub.declarer === i && <span className="rounded bg-white/20 px-1.5 text-white">Ansage</span>}
                  {pub.counts[i]} Karten
                </div>
              </div>
              {/* Kartenrücken */}
              <div className={`absolute flex ${i === 0 ? '-top-[7vh] left-1/2 -translate-x-1/2' : i === 2 ? '-bottom-[7vh] left-1/2 -translate-x-1/2' : i === 1 ? 'right-full mr-3 top-1/2 -translate-y-1/2' : 'left-full ml-3 top-1/2 -translate-y-1/2'}`}>
                {Array.from({ length: pub.counts[i] ?? 0 }).map((_, k) => (
                  <div key={k} style={{ marginLeft: k ? '-3.4vh' : 0, transform: `rotate(${(k - (pub.counts[i]! - 1) / 2) * 5}deg)` }}>
                    <JassBack w="4.6vh" />
                  </div>
                ))}
              </div>
              {active && pub.turnEndsAt && (
                <div className="absolute -right-3 -top-3 grid size-[5vh] place-items-center rounded-full bg-black/70 text-[2.2vh] font-black tabular-nums" style={{ color: secs <= 5 ? '#ff4d6d' : '#fff' }}>
                  {secs}
                </div>
              )}
              {pub.phase === 'choose' && pub.chooser === i && (
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className={`absolute z-20 whitespace-nowrap rounded-2xl bg-white px-4 py-2 text-[2.2vh] font-black text-[#14593f] shadow-xl ${i === 0 ? '-top-[14vh]' : '-bottom-[8vh]'} left-1/2 -translate-x-1/2`}>
                  <motion.span animate={{ opacity: [1, 0.4, 1] }} transition={{ repeat: Infinity, duration: 1.2 }}>
                    wählt Trumpf …{pub.pushed && ' (geschoben)'}
                  </motion.span>
                </motion.div>
              )}
            </motion.div>
          </div>
        );
      })}

      {/* Stich */}
      <AnimatePresence>
        {pub.trick.map((pl) => {
          const t = trickPos(pl.seat);
          const from = SEAT[pl.seat]!;
          const win = pub.trickWinner === pl.seat;
          return (
            <motion.div
              key={pl.card.id}
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
              initial={{ left: `${from.x}vw`, top: `${from.y}vh`, rotate: -30 + pl.seat * 20, scale: 0.6 }}
              animate={{ left: `${t.x}vw`, top: `${t.y}vh`, rotate: (pl.seat - 1.5) * 6, scale: win ? 1.15 : 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 20 }}
            >
              <div style={{ filter: win ? 'drop-shadow(0 0 2.4vh #f2c230)' : undefined }}>
                <JassCardView card={pl.card} w="11vh" />
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* Stich wandert zum Gewinner */}
      <AnimatePresence>
        {sweep &&
          sweep.plays.map((pl, k) => {
            const t = trickPos(pl.seat);
            const to = SEAT[sweep.to]!;
            return (
              <motion.div
                key={`${sweep.key}-${pl.card.id}`}
                className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                initial={{ left: `${t.x}vw`, top: `${t.y}vh`, scale: 1, opacity: 1 }}
                animate={{ left: `${to.x}vw`, top: `${to.y}vh`, scale: 0.3, opacity: 0, rotate: 180 }}
                transition={{ duration: 0.55, delay: k * 0.04, ease: 'easeIn' }}
                onAnimationComplete={() => k === sweep.plays.length - 1 && setSweep(null)}
              >
                <JassCardView card={pl.card} w="11vh" />
              </motion.div>
            );
          })}
      </AnimatePresence>

      {/* Austeil-Animation */}
      <AnimatePresence>
        {pub.phase === 'choose' && !pub.pushed && (
          <motion.div key={`deal${pub.handNo}`} className="pointer-events-none absolute inset-0" exit={{ opacity: 0 }}>
            {Array.from({ length: 12 }).map((_, k) => {
              const to = SEAT[k % 4]!;
              return (
                <motion.div key={k} className="absolute -translate-x-1/2 -translate-y-1/2" initial={{ left: `${CX}vw`, top: `${CY}vh`, opacity: 1, rotate: 0 }} animate={{ left: `${to.x}vw`, top: `${to.y}vh`, opacity: 0, rotate: 360 }} transition={{ duration: 0.5, delay: k * 0.07 }}>
                  <JassBack w="7vh" />
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Trumpf-Slam */}
      <AnimatePresence>
        {slam && (
          <motion.div key={slam.key} className="pointer-events-none absolute inset-0 z-40 grid place-items-center" initial={{ opacity: 1 }} animate={{ opacity: [1, 1, 0] }} transition={{ duration: 2.2, times: [0, 0.75, 1] }} onAnimationComplete={() => setSlam(null)}>
            <motion.div initial={{ scale: 6, rotate: -40, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ duration: 0.45, ease: 'easeIn' }} className="flex flex-col items-center gap-2">
              <div className="rounded-full p-6" style={{ background: `radial-gradient(circle, ${modeColor(slam.mode)}cc, transparent 70%)` }}>
                <ModeIcon mode={slam.mode} size="26vh" />
              </div>
              <div className="font-bangers text-[11vh] leading-none tracking-wider" style={{ color: '#fff', textShadow: `0.05em 0.05em 0 ${modeColor(slam.mode)}, 0.1em 0.1em 0 #000` }}>
                {isTrumpMode(slam.mode) ? `${MODE_NAME[slam.mode].toUpperCase()} TRUMPF!` : `${MODE_NAME[slam.mode].toUpperCase()}!`}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Weis */}
      <AnimatePresence>
        {weisShow && pub.weis && (
          <motion.div initial={{ y: '-120%' }} animate={{ y: 0 }} exit={{ y: '-120%' }} transition={{ type: 'spring', stiffness: 200, damping: 18 }} className="absolute left-1/2 top-[18vh] z-30 -translate-x-1/2 rounded-3xl border-4 bg-[#0b2a1d]/95 px-6 py-4 shadow-2xl" style={{ borderColor: TEAM_COLOR[pub.weis.team] }}>
            <div className="mb-2 text-center font-bangers text-[5vh] tracking-wider" style={{ color: TEAM_COLOR[pub.weis.team] }}>
              WYS! +{pub.weis.list.reduce((a, w) => a + w.points, 0)}
            </div>
            <div className="flex flex-col gap-2">
              {pub.weis.list.map((w, k) => (
                <div key={k} className="flex items-center gap-3">
                  <span className="w-[12vw] truncate text-[2vh] font-black">{pub.seats[w.seat]?.name}</span>
                  <div className="flex">
                    {w.cards.map((c, j) => (
                      <motion.div key={c.id} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 + k * 0.3 + j * 0.08 }} style={{ marginLeft: j ? '-2vh' : 0 }}>
                        <JassCardView card={c} w="6vh" />
                      </motion.div>
                    ))}
                  </div>
                  <span className="text-[2.6vh] font-black text-[#f2c230]">{w.points}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Handende */}
      <AnimatePresence>
        {(pub.phase === 'handEnd' || pub.phase === 'over') && pub.handResult && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-30 grid place-items-center bg-black/60 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.6, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 16 }} className="w-[62vw] rounded-[3vh] border-[0.8vh] border-[#8d5524] bg-[#1e2b24] p-[4vh] text-center shadow-2xl">
              {pub.phase === 'over' && pub.winner !== null ? (
                <>
                  <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.2 }} className="font-bangers text-[10vh] leading-none tracking-wider" style={{ color: TEAM_COLOR[pub.winner] }}>
                    SIEG!
                  </motion.div>
                  <div className="mt-2 text-[4vh] font-black">{teamNames(pub.winner)}</div>
                  <div className="mt-1 text-[3vh] font-bold text-white/70">
                    {pub.totals[pub.winner]} : {pub.totals[1 - pub.winner]}
                  </div>
                </>
              ) : (
                <>
                  {pub.handResult.match !== null ? (
                    <motion.div initial={{ scale: 4, rotate: -20 }} animate={{ scale: 1, rotate: -4 }} className="font-bangers text-[11vh] leading-none tracking-wider" style={{ color: TEAM_COLOR[pub.handResult.match], textShadow: '0.06em 0.06em 0 #000' }}>
                      MATCH!
                    </motion.div>
                  ) : (
                    <div className="font-bangers text-[6vh] tracking-wider text-[#f2c230]">RUNDE {pub.handNo} VORBEI</div>
                  )}
                  <div className="mt-[3vh] grid grid-cols-2 gap-[3vw]">
                    {[0, 1].map((t) => (
                      <div key={t} className="rounded-2xl bg-black/30 p-[2vh]">
                        <div className="truncate text-[2.4vh] font-black" style={{ color: TEAM_COLOR[t] }}>
                          {teamNames(t)}
                        </div>
                        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.6 + t * 0.3, type: 'spring' }} className="text-[7vh] font-black tabular-nums">
                          +{pub.handResult!.gained[t]}
                        </motion.div>
                        <div className="text-[1.8vh] font-bold text-white/60">
                          {pub.tricks[t]} Stiche{pub.bonus[t]! > 0 && ` · ${pub.bonus[t]} Wys/Stöck`}
                          {pub.handResult!.mult > 1 && ` · ×${pub.handResult!.mult}`}
                        </div>
                        <div className="mt-2 text-[3vh] font-black">Total {pub.totals[t]}</div>
                      </div>
                    ))}
                  </div>
                  {pub.winner !== null && <div className="mt-[2vh] text-[3vh] font-black text-[#f2c230]">{teamNames(pub.winner)} haben {pub.target} erreicht!</div>}
                  <div className="mt-[2vh] text-[2vh] font-bold text-white/50">weiter in {phaseSecs}s</div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sprechblasen */}
      <AnimatePresence>
        {popups.map((p) => (
          <motion.div key={p.id} className="pointer-events-none absolute z-50 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-bangers tracking-wider" style={{ left: `${p.x}vw`, top: `${p.y}vh`, color: p.color, fontSize: p.big ? '8vh' : '4.4vh', textShadow: '0.06em 0.06em 0 #000, -0.03em -0.03em 0 #000' }} initial={{ scale: 0, rotate: (p.rot ?? 0) - 20, opacity: 0 }} animate={{ scale: 1, rotate: p.rot ?? 0, opacity: 1 }} exit={{ scale: 1.4, opacity: 0, y: -30 }} transition={{ type: 'spring', stiffness: 380, damping: 14 }}>
            {p.text}
          </motion.div>
        ))}
      </AnimatePresence>

      <FxCanvas ref={fx} shakeTarget={shakeRef} className="pointer-events-none absolute inset-0 z-[45] size-full" />
    </div>
  );
}

export type { JassCard };
