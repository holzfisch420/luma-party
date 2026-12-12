/**
 * Fernseher für Ablegespiele: Spieltisch mit Ablagestapel in der Mitte, Plätze im Kreis,
 * Richtungsring, Zugzeit – und viele Effekte bei jeder Aktionskarte.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLastSeconds } from '../../../app/audio/hooks';
import { playSfx, preloadSfx } from '../../../app/audio/sfx';
import { useSecondsLeft } from '../../../app/session/hooks';
import { FxCanvas, type FxApi } from '../../../components/fx/FxCanvas';
import { PlayerAvatar } from '../../../components/lobby/PlayerAvatar';
import type { RoomSnapshot } from '../../../shared/types/room';
import type { CardBase, LastAction } from '../core';
import type { AblegePublic } from '../types';
import type { AblegeTheme } from './theme';

preloadSfx(['swish', 'thunk-1', 'whoosh', 'whoosh-big', 'explosion-small', 'explosion', 'siren', 'pop', 'clang', 'fanfare', 'cheer', 'boing', 'laser', 'clock-tick', 'aww', 'horn', 'larp-impact', 'crash', 'bonk']);

const RX = 40;
const RY = 35;
const CY = 53;

/** Platz i von n im Kreis (in vw/vh), oben beginnend im Uhrzeigersinn */
export function seatPos(i: number, n: number) {
  const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
  return { x: 50 + Math.cos(a) * RX, y: CY + Math.sin(a) * RY, a };
}

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
};

interface Popup {
  id: number;
  text: string;
  color: string;
  x: number;
  y: number;
  big?: boolean;
  rot?: number;
}

export function AblegeHost<C extends CardBase>({ room, pub, theme }: { room: RoomSnapshot; pub: AblegePublic<C>; theme: AblegeTheme<C> }) {
  const fx = useRef<FxApi>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [spin, setSpin] = useState(0);
  const seen = useRef(0);
  const n = pub.order.length;
  const idx = (id: string | undefined | null) => (id ? pub.order.indexOf(id) : -1);
  const seat = (id: string | undefined | null) => {
    const i = idx(id);
    return i < 0 ? { x: 50, y: 50, a: 0 } : seatPos(i, n);
  };
  const name = (id: string | undefined | null) => room.players.find((p) => p.id === id)?.name ?? '?';
  const topCard = pub.pile[pub.pile.length - 1];
  const wishInfo = pub.wish ? theme.wishes.find((w) => w.id === pub.wish) : null;
  const tint = wishInfo?.color ?? (topCard ? theme.colorOf(topCard) : null) ?? theme.accent;
  const secs = useSecondsLeft(pub.turnEndsAt);
  useLastSeconds(pub.turnEndsAt, 5, () => playSfx('clock-tick', { vol: 0.45 }), pub.phase === 'play');

  const pop = (p: Omit<Popup, 'id'>, ms = 1800) => {
    const id = Math.random();
    setPopups((l) => [...l.slice(-5), { ...p, id }]);
    setTimeout(() => setPopups((l) => l.filter((x) => x.id !== id)), ms);
  };

  // Effekte für jede neue Aktion
  useEffect(() => {
    const l = pub.last as LastAction<C> | null;
    if (!l || l.seq <= seen.current) return;
    const first = seen.current === 0;
    seen.current = l.seq;
    if (first && l.kind !== 'start') return;
    const f = fx.current;
    const s = seat(l.by);
    const sx = s.x / 100;
    const sy = s.y / 100;
    const color = (l.card && theme.colorOf(l.card)) ?? theme.accent;
    switch (l.kind) {
      case 'start':
        playSfx('swish', { vol: 0.7 });
        f?.ring(0.5, CY / 100, '#ffffff', 0.35);
        break;
      case 'play':
      case 'win': {
        playSfx('swish', { vol: 0.8, vary: 0.15 });
        playSfx('thunk-1', { vol: 0.5, delay: 0.25 });
        f?.burst(0.5, CY / 100, { colors: [color, '#ffffff'], count: 18, speed: 0.5 });
        const e = l.effect ?? {};
        const big = l.card ? theme.effectText(l.card, e) : null;
        if (e.draw) {
          playSfx(e.draw >= 4 ? 'explosion' : 'explosion-small', { vol: 0.8, delay: 0.2 });
          if (e.draw >= 4) playSfx('siren', { vol: 0.5, delay: 0.3 });
          f?.flash('#ff2045', 0.35);
          f?.shake(e.draw >= 4 ? 30 : 16);
          f?.burst(0.5, CY / 100, { colors: ['#ff2045', '#ffd166', '#ffffff'], count: 90, speed: 1.3, kind: 'star' });
          f?.ring(0.5, CY / 100, '#ff2045', 0.6);
          if (pub.pendingDraw > e.draw) pop({ text: `+${pub.pendingDraw} GESTAPELT!`, color: '#ffd166', x: 50, y: 33, big: true, rot: -4 }, 2200);
        }
        if (e.skip && l.target) {
          const t = seat(l.target);
          playSfx('boing', { vol: 0.8, delay: 0.2 });
          playSfx('bonk', { vol: 0.6, delay: 0.35 });
          f?.emojiBurst(t.x / 100, t.y / 100, ['⛔', '💤'], 10);
          pop({ text: 'AUSGESETZT!', color: '#ff4d6d', x: t.x, y: t.y - 6, rot: -10 }, 2000);
        }
        if (e.reverse) {
          playSfx('whoosh-big', { vol: 0.8 });
          setSpin((v) => v + (pub.dir === 1 ? 720 : -720));
          f?.ring(0.5, CY / 100, color, 0.9);
        }
        if (e.again) {
          playSfx('laser', { vol: 0.6 });
          pop({ text: 'NOCHMAL!', color: '#ffd166', x: s.x, y: s.y - 8, rot: 6 });
        }
        if (e.wish && l.wish) {
          const w = theme.wishes.find((x) => x.id === l.wish);
          if (w) {
            playSfx('laser', { vol: 0.7, delay: 0.15 });
            playSfx('larp-impact', { vol: 0.6, delay: 0.2 });
            f?.flash(w.color, 0.45);
            f?.ring(0.5, CY / 100, w.color, 0.8);
            f?.ring(0.5, CY / 100, '#ffffff', 0.5);
            f?.burst(0.5, CY / 100, { colors: [w.color, '#ffffff'], count: 140, speed: 1.6, kind: 'confetti' });
            pop({ text: `${w.name.toUpperCase()}!`, color: w.color, x: 50, y: 78, big: true }, 2200);
          }
        }
        if (e.swapAll) {
          playSfx('whoosh-big', { vol: 0.9 });
          playSfx('crash', { vol: 0.5, delay: 0.3 });
          f?.shake(20);
          pub.order.forEach((_, i) => {
            const p = seatPos(i, n);
            f?.emojiBurst(p.x / 100, p.y / 100, ['🌀', '🃏'], 6);
          });
          setSpin((v) => v + 1080 * pub.dir);
        }
        if (big) pop({ text: big, color, x: 50, y: 30, big: true, rot: (hash(l.card!.id) % 12) - 6 }, 1600);
        if (l.kind === 'win') {
          playSfx('fanfare', { vol: 0.9, delay: 0.3 });
          playSfx('cheer', { vol: 0.7, delay: 0.8 });
          f?.fireworks(10);
          f?.confettiRain(4);
          f?.flash('#ffffff', 0.6);
        }
        break;
      }
      case 'draw':
      case 'timeout':
        playSfx('swish', { vol: 0.5, vary: 0.2 });
        if ((l.n ?? 0) >= 2) {
          playSfx('aww', { vol: 0.5 });
          pop({ text: `+${l.n} 😩`, color: '#ff4d6d', x: s.x, y: s.y - 7, big: (l.n ?? 0) >= 4 });
          f?.emojiBurst(sx, sy, '🃏', Math.min(12, (l.n ?? 0) * 2));
        }
        if (l.kind === 'timeout') pop({ text: 'ZEIT UM!', color: '#ffffff', x: s.x, y: s.y + 7 }, 1400);
        break;
      case 'pass':
        pop({ text: 'weiter', color: '#ffffff', x: s.x, y: s.y - 7 }, 1000);
        break;
      case 'call':
        playSfx('horn', { vol: 0.7 });
        playSfx('pop', { vol: 0.6 });
        f?.emojiBurst(sx, sy, ['📣', '🔥'], 10);
        f?.ring(sx, sy, theme.accent, 0.15);
        pop({ text: theme.callLabel, color: theme.accent, x: s.x, y: s.y - 9, big: true, rot: -8 }, 2200);
        break;
      case 'final':
        playSfx('horn', { vol: 0.8 });
        f?.emojiBurst(sx, sy, ['🎺', '✨'], 12);
        pop({ text: theme.finalLabel ?? '!', color: '#ffd166', x: s.x, y: s.y - 9, big: true, rot: 8 }, 2200);
        break;
      case 'catch': {
        const t = seat(l.target);
        playSfx('clang', { vol: 0.9 });
        playSfx('larp-impact', { vol: 0.7, delay: 0.1 });
        f?.shake(26);
        f?.flash('#ffffff', 0.5);
        f?.burst(t.x / 100, t.y / 100, { colors: ['#ffd166', '#ff4d6d', '#ffffff'], count: 80, speed: 1.1, kind: 'star' });
        f?.emojiBurst(t.x / 100, t.y / 100, ['🚨', '👮', '😱'], 12);
        pop({ text: 'ERWISCHT!', color: '#ffd166', x: t.x, y: t.y - 10, big: true, rot: -12 }, 2400);
        pop({ text: `${name(l.by)} erwischt ${name(l.target)}: +2`, color: '#ffffff', x: 50, y: 88 }, 2600);
        break;
      }
      case 'penalty':
        playSfx('aww', { vol: 0.7 });
        playSfx('crash', { vol: 0.6 });
        f?.shake(20);
        f?.emojiBurst(sx, sy, ['🤦', '🃏'], 12);
        pop({ text: l.reason === 'forgot-final' ? `${theme.finalLabel ?? ''} VERGESSEN! +2` : '+2 STRAFE', color: '#ff4d6d', x: 50, y: 33, big: true, rot: -5 }, 2600);
        break;
      default:
        break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pub.last?.seq]);

  // Rundenende
  useEffect(() => {
    if (pub.phase === 'over') {
      fx.current?.fireworks(16);
      setTimeout(() => fx.current?.confettiRain(5), 1500);
    }
  }, [pub.phase]);

  const pile = pub.pile;
  const ringDir = pub.dir;

  return (
    <div className="relative h-dvh w-full overflow-hidden text-white" style={{ background: theme.background }}>
      {/* Tönung in der aktuellen Farbe */}
      <motion.div className="absolute inset-0" animate={{ background: `radial-gradient(ellipse at 50% ${CY}%, ${tint}55, transparent 62%)` }} transition={{ duration: 0.6 }} />
      <div ref={shakeRef} className="absolute inset-0">
        {/* Titel */}
        <div className={`absolute left-[2.5vw] top-[2.5vh] ${theme.titleClass}`}>{theme.title}</div>
        <div className="absolute right-[max(2vw,9rem)] top-[3vh] rounded-full bg-black/35 px-4 py-1.5 text-xl font-black">
          Runde {pub.round}/{pub.rounds}
        </div>

        {/* Richtungsring */}
        <motion.div
          className="absolute left-1/2 top-[53%] size-[46vh] -translate-x-1/2 -translate-y-1/2"
          animate={{ rotate: spin }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        >
          <motion.svg viewBox="-100 -100 200 200" className="size-full opacity-40" animate={{ rotate: ringDir * 360 }} transition={{ repeat: Infinity, duration: 14, ease: 'linear' }}>
            <circle r="88" fill="none" stroke={tint} strokeWidth="5" strokeDasharray="30 16" />
            {[0, 1, 2, 3].map((i) => (
              <g key={i} transform={`rotate(${i * 90}) translate(0 -88) ${ringDir === 1 ? '' : 'scale(-1 1)'}`}>
                <path d="M-10 -10 L10 0 L-10 10 Z" fill={tint} />
              </g>
            ))}
          </motion.svg>
        </motion.div>

        {/* Ziehstapel */}
        <div className="absolute left-[38%] top-[53%] -translate-x-1/2 -translate-y-1/2">
          <div className="relative">
            {[3, 2, 1, 0].map((k) => (
              <div key={k} className="absolute" style={{ left: k * 3, top: -k * 3 }}>
                <theme.Back w="9vh" />
              </div>
            ))}
            <div className="invisible">
              <theme.Back w="9vh" />
            </div>
            <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/40 px-3 text-sm font-black">{pub.drawPileCount} Karten</div>
          </div>
        </div>

        {/* Ablagestapel */}
        <div className="absolute left-1/2 top-[53%] -translate-x-1/2 -translate-y-1/2">
          <div className="relative" style={{ width: '15vh', height: '22.5vh' }}>
            <AnimatePresence initial={false}>
              {pile.map((c, i) => {
                const h = hash(c.id);
                const isTop = i === pile.length - 1;
                const from = isTop && pub.last?.card && (pub.last.card as CardBase).id === c.id ? seat(pub.last.by) : null;
                return (
                  <motion.div
                    key={c.id}
                    className="absolute inset-0"
                    initial={from ? { x: `${(from.x - 50) * 1}vw`, y: `${(from.y - CY) * 1}vh`, scale: 0.5, rotate: (h % 40) - 200, opacity: 0.4 } : false}
                    animate={{ x: (h % 14) - 7, y: ((h >> 3) % 10) - 5, scale: 1, rotate: (h % 30) - 15, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 160, damping: 17 }}
                    style={{ zIndex: i }}
                  >
                    <theme.Card card={c} w="15vh" />
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
          {/* Strafstapel */}
          <AnimatePresence>
            {pub.pendingDraw > 0 && (
              <motion.div
                key="pending"
                initial={{ scale: 3, opacity: 0 }}
                animate={{ scale: [1, 1.15, 1], opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ scale: { repeat: Infinity, duration: 0.8 } }}
                className="absolute -right-[9vh] -top-[4vh] z-50 grid size-[9vh] place-items-center rounded-full border-4 border-white bg-[#e63946] text-[4vh] font-black shadow-[0_0_30px_#e63946]"
              >
                +{pub.pendingDraw}
              </motion.div>
            )}
          </AnimatePresence>
          {wishInfo && (
            <motion.div key={pub.wish} initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -bottom-[7vh] left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-4 py-1 text-xl font-black" style={{ background: wishInfo.color }}>
              {wishInfo.icon} Wunsch: {wishInfo.name}
            </motion.div>
          )}
        </div>

        {/* Plätze */}
        {pub.order.map((id, i) => {
          const p = room.players.find((x) => x.id === id);
          const s = seatPos(i, n);
          const active = pub.turn === id;
          const count = pub.counts[id] ?? 0;
          const called = pub.called.includes(id);
          const catchable = pub.catchable?.id === id;
          return (
            <div key={id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${s.x}vw`, top: `${s.y}vh` }}>
              <motion.div animate={{ scale: active ? 1.12 : 1 }} className={`relative flex flex-col items-center rounded-3xl px-3 pb-2 pt-2 ${active ? 'bg-white/20 shadow-[0_0_40px_rgba(255,255,255,0.35)]' : 'bg-black/30'}`}>
                {/* Kartenfächer */}
                <div className="relative mb-1 h-[6.5vh] w-[13vh]">
                  {Array.from({ length: Math.min(count, 12) }).map((_, k, arr) => {
                    const m = arr.length;
                    const rot = (k - (m - 1) / 2) * (m > 6 ? 7 : 10);
                    return (
                      <motion.div key={k} layout className="absolute left-1/2 top-0 origin-bottom" style={{ marginLeft: '-2vh' }} animate={{ rotate: rot, y: Math.abs(rot) * 0.06 }}>
                        <theme.Back w="4vh" />
                      </motion.div>
                    );
                  })}
                </div>
                <div className="relative">
                  <PlayerAvatar name={p?.name ?? '?'} color={p?.avatarColor ?? '#888'} avatar={p?.avatar} size="lg" dimmed={!p?.isConnected} />
                  {active && pub.turnEndsAt && (
                    <span className={`absolute -right-3 -top-2 grid size-8 place-items-center rounded-full text-sm font-black ${secs <= 5 ? 'bg-[#e63946]' : 'bg-black/70'}`}>{secs}</span>
                  )}
                </div>
                <div className={`mt-1 max-w-[16vw] truncate text-lg font-black ${active ? 'text-[#ffd166]' : ''}`}>{p?.name ?? '?'}</div>
                <div className="flex items-center gap-2 text-sm font-black text-white/80">
                  <span>{count} {count === 1 ? 'Karte' : 'Karten'}</span>
                  <span className="text-[#ffd166]">{pub.scores[id] ?? 0} P.</span>
                </div>
                {called && count <= 2 && (
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -left-4 -top-3 rotate-[-12deg] rounded-xl px-2 py-0.5 text-sm font-black text-[#1b1b2f]" style={{ background: theme.accent }}>
                    {theme.callLabel}
                  </motion.span>
                )}
                {catchable && (
                  <motion.span animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 0.5 }} className="absolute -right-6 -top-4 rounded-xl bg-[#e63946] px-2 py-1 text-sm font-black">
                    🚨 nicht angesagt!
                  </motion.span>
                )}
              </motion.div>
            </div>
          );
        })}
      </div>

      {/* Ansagen */}
      <div className="pointer-events-none absolute inset-0 z-40">
        <AnimatePresence>
          {popups.map((p) => (
            <motion.div
              key={p.id}
              initial={{ scale: 3, opacity: 0, rotate: (p.rot ?? 0) * 3 }}
              animate={{ scale: 1, opacity: 1, rotate: p.rot ?? 0 }}
              exit={{ scale: 0.6, opacity: 0, y: -30 }}
              transition={{ type: 'spring', stiffness: 400, damping: 15 }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-bangers tracking-wide ${p.big ? 'text-[8vh]' : 'text-[4vh]'}`}
              style={{ left: `${p.x}vw`, top: `${p.y}vh`, color: p.color, textShadow: '0.06em 0.06em 0 #1b1b2f, -0.03em -0.03em 0 #1b1b2f, 0 0 30px rgba(0,0,0,0.5)' }}
            >
              {p.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Rundenende */}
      <AnimatePresence>{pub.phase !== 'play' && pub.roundWinner && <RoundEnd room={room} pub={pub} theme={theme} />}</AnimatePresence>

      <FxCanvas ref={fx} shakeTarget={shakeRef} className="pointer-events-none absolute inset-0 z-[45] size-full" />
    </div>
  );
}

function RoundEnd<C extends CardBase>({ room, pub, theme }: { room: RoomSnapshot; pub: AblegePublic<C>; theme: AblegeTheme<C> }) {
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const name = (id: string) => room.players.find((p) => p.id === id)?.name ?? '?';
  const rows = useMemo(() => [...pub.order].sort((a, b) => (pub.scores[b] ?? 0) - (pub.scores[a] ?? 0)), [pub.order, pub.scores]);
  const w = pub.roundWinner!;
  const gain = Object.entries(pub.roundPoints ?? {}).reduce((s, [id, p]) => (id === w ? s : s + p), 0);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-[44] flex flex-col items-center justify-center bg-black/65 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.3, rotate: -10 }} animate={{ scale: 1, rotate: -2 }} transition={{ type: 'spring', stiffness: 200, damping: 11 }} className="font-bangers text-[9vh] tracking-wide text-[#ffd166] [text-shadow:0.06em_0.06em_0_#1b1b2f]">
        {name(w)} legt ab!
      </motion.div>
      <div className="mb-4 text-2xl font-black">
        +{gain} Punkte aus den Karten der anderen {pub.phase === 'roundEnd' ? `· nächste Runde in ${secs}s` : '· Endstand'}
      </div>
      <div className="flex w-[min(90vw,1100px)] flex-col gap-2">
        {rows.map((id, i) => (
          <motion.div key={id} initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2 + i * 0.08 }} className={`flex items-center gap-4 rounded-2xl px-4 py-2 ${id === w ? 'bg-[#ffd166]/25 ring-2 ring-[#ffd166]' : 'bg-white/10'}`}>
            <span className="w-8 text-2xl font-black text-white/60">{i + 1}.</span>
            <span className="w-[14vw] truncate text-2xl font-black">{name(id)}</span>
            <div className="flex flex-1 gap-1 overflow-hidden">
              {(pub.reveal?.[id] ?? []).slice(0, 14).map((c) => (
                <theme.Card key={c.id} card={c} w="4.2vh" />
              ))}
            </div>
            <span className="text-lg font-bold text-white/60">{id === w ? '' : `${pub.roundPoints?.[id] ?? 0} in der Hand`}</span>
            <span className="w-28 text-right text-3xl font-black text-[#ffd166]">{pub.scores[id] ?? 0}</span>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
