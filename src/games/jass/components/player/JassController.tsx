/**
 * Jass – Handy: eigene neun Karten (erlaubte leuchten, antippen = wählen, nochmal = ausspielen),
 * Trumpf wählen oder schieben, Punktestand.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { Tv } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { haptics } from '../../../../app/haptics';
import { useSecondsLeft } from '../../../../app/session/hooks';
import type { PlayerViewProps } from '../../../game-types';
import { JassCardView } from '../../../tschau/components/JassCards';
import { isTrumpMode, MODE_NAME, MODES, type Mode } from '../../core';
import type { JassPrivate, JassPublic } from '../../types';
import { ModeIcon, TEAM_BG, TEAM_COLOR } from '../ModeIcon';

export function JassController({ state, sendAction }: PlayerViewProps<JassPublic, JassPrivate>) {
  const pub = state.public;
  const priv = state.private;
  const [sel, setSel] = useState<string | null>(null);
  const secs = useSecondsLeft(pub.turnEndsAt);
  const seat = priv?.seat ?? -1;
  const myTurn = pub.phase === 'play' && pub.turn === seat;
  const myChoice = pub.phase === 'choose' && pub.chooser === seat;
  const legal = new Set(priv?.legal ?? []);
  const was = useRef(false);
  useEffect(() => {
    const act = myTurn || myChoice;
    if (act && !was.current) haptics.play('double');
    was.current = act;
    if (!myTurn) setSel(null);
  }, [myTurn, myChoice]);

  if (!priv) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white" style={{ background: TEAM_BG }}>
        <Tv className="size-14 text-[#f2c230]" />
        <div className="text-2xl font-black">Schau zum Fernseher</div>
        <div className="text-white/60">Am Tisch sitzen schon vier – du schaust zu.</div>
      </div>
    );
  }

  const myTeam = seat % 2;
  const partner = pub.seats[(seat + 2) % 4]?.name ?? '?';
  const play = (id: string) => {
    if (!myTurn || !legal.has(id)) {
      haptics.play('error');
      return;
    }
    if (sel !== id) {
      haptics.play('light');
      setSel(id);
      return;
    }
    haptics.play('medium');
    sendAction('play', { cardId: id });
    setSel(null);
  };
  const choose = (m: Mode) => {
    haptics.play('heavy');
    sendAction('choose', { mode: m });
  };

  const actorName = pub.phase === 'choose' ? pub.seats[pub.chooser]?.name : pub.turn !== null ? pub.seats[pub.turn]?.name : null;
  let status = '';
  if (pub.phase === 'choose') status = myChoice ? (pub.pushed ? `${pub.seats[pub.declarer]?.name} hat geschoben – du wählst!` : 'Du sagst an!') : `${actorName} wählt Trumpf …`;
  else if (pub.phase === 'play') status = myTurn ? 'Du bist dran!' : `${actorName} ist dran`;
  else if (pub.phase === 'trick') status = `Stich für ${pub.trickWinner !== null ? pub.seats[pub.trickWinner]?.name : '…'}`;
  else if (pub.phase === 'handEnd') status = 'Runde vorbei – schau zum Fernseher';
  else status = pub.winner === myTeam ? 'Gewonnen! 🎉' : 'Verloren – nächstes Mal!';

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden text-white" style={{ background: TEAM_BG }}>
      {/* Kopf */}
      <div className="flex items-center justify-between gap-2 px-4 pt-[max(env(safe-area-inset-top),0.8rem)]">
        <div className="font-bangers text-3xl tracking-wider text-[#f2c230]">JASS</div>
        <div className="flex gap-2 text-sm font-black">
          {[0, 1].map((t) => (
            <span key={t} className="rounded-full px-3 py-1" style={{ background: t === myTeam ? `${TEAM_COLOR[t]}` : 'rgba(0,0,0,.35)', color: t === myTeam ? '#1b1b2f' : TEAM_COLOR[t] }}>
              {t === myTeam ? 'Ihr' : 'Die'} {pub.totals[t]}
            </span>
          ))}
        </div>
      </div>
      <div className="px-4 text-sm font-bold text-white/60">mit {partner} · bis {pub.target}</div>

      {/* Trumpf + Status */}
      <div className="mt-3 flex items-center gap-3 px-4">
        {pub.mode ? (
          <div className="flex items-center gap-2 rounded-2xl bg-black/30 px-3 py-2 font-black">
            <ModeIcon mode={pub.mode} size="2.2rem" />
            <span>{isTrumpMode(pub.mode) ? `Trumpf ${MODE_NAME[pub.mode]}` : MODE_NAME[pub.mode]}</span>
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className={`truncate text-2xl font-black ${myTurn || myChoice ? 'text-[#f2c230]' : ''}`}>{status}</div>
          {(myTurn || myChoice) && pub.turnEndsAt && <div className="text-sm font-bold text-white/60">noch {secs}s</div>}
        </div>
      </div>

      {/* Mitte: Trumpfwahl oder Stich */}
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-2">
        <AnimatePresence mode="wait">
          {myChoice ? (
            <motion.div key="choose" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} className="grid w-full grid-cols-3 gap-2.5">
              {MODES.map((m) => (
                <button key={m} onClick={() => choose(m)} className="flex flex-col items-center gap-0.5 rounded-2xl py-2 font-black active:scale-95" style={{ background: 'rgba(255,255,255,0.12)' }}>
                  <ModeIcon mode={m} size="2.2rem" />
                  <span className="text-sm">{MODE_NAME[m]}</span>
                </button>
              ))}
              {priv.canPush && (
                <button onClick={() => { haptics.play('medium'); sendAction('push'); }} className="col-span-3 rounded-2xl bg-white py-3 text-lg font-black text-[#14593f] active:scale-95">
                  👉 Schieben zu {partner}
                </button>
              )}
            </motion.div>
          ) : (
            <motion.div key="trick" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center justify-center">
              {pub.trick.map((p, k) => (
                <div key={p.card.id} style={{ marginLeft: k ? '-1.2rem' : 0, transform: `rotate(${(k - 1.5) * 6}deg)` }} className="flex flex-col items-center gap-1">
                  <JassCardView card={p.card} w="4.6rem" />
                  <span className="max-w-[4.6rem] truncate text-xs font-bold" style={{ color: TEAM_COLOR[p.seat % 2] }}>
                    {pub.seats[p.seat]?.name}
                  </span>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Hand */}
      <div className="px-2 pb-[max(env(safe-area-inset-bottom),0.8rem)]">
        {myTurn && <div className="mb-1 text-center text-sm font-bold text-white/70">{sel ? 'Nochmal tippen zum Ausspielen' : 'Karte antippen'}</div>}
        <div className="flex flex-col items-center gap-1">
          {[priv.hand.slice(0, Math.ceil(priv.hand.length / 2)), priv.hand.slice(Math.ceil(priv.hand.length / 2))].map((row, r) => (
            <div key={r} className="flex justify-center">
              {row.map((c, k) => {
                const ok = myTurn && legal.has(c.id);
                const s = sel === c.id;
                return (
                  <motion.button key={c.id} data-card layout onClick={() => play(c.id)} animate={{ y: s ? -16 : ok ? -5 : 0, scale: s ? 1.1 : 1, rotate: (k - (row.length - 1) / 2) * 3 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }} style={{ marginLeft: k ? '-2.2vw' : 0, zIndex: s ? 10 : k, filter: s ? 'drop-shadow(0 0 12px #f2c230)' : undefined }}>
                    <JassCardView card={c} w="19vw" dim={myTurn && !ok} />
                  </motion.button>
                );
              })}
            </div>
          ))}
        </div>
        {myTurn && sel && (
          <button onClick={() => play(sel)} className="mt-2 w-full rounded-2xl bg-[#f2c230] py-3 text-xl font-black text-[#1b1b2f] active:scale-95">
            Ausspielen
          </button>
        )}
      </div>
    </div>
  );
}
