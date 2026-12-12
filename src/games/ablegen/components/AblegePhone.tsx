/**
 * Handy für Ablegespiele: eigene Karten (spielbare leuchten), Ziehen/Weiter, Ansage-Knöpfe,
 * großer „Erwischt!“-Knopf, Wunschfarbe wählen.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { Tv } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { haptics } from '../../../app/haptics';
import { useSecondsLeft } from '../../../app/session/hooks';
import type { PlayerViewProps } from '../../game-types';
import type { CardBase } from '../core';
import type { AblegePrivate, AblegePublic } from '../types';
import type { AblegeTheme } from './theme';

export function AblegePhone<C extends CardBase>({ room, me, state, sendAction, theme }: PlayerViewProps<AblegePublic<C>, AblegePrivate<C>> & { theme: AblegeTheme<C> }) {
  const pub = state.public;
  const priv = state.private;
  const [sel, setSel] = useState<string | null>(null);
  const [wishFor, setWishFor] = useState<string | null>(null);
  const myTurn = pub.phase === 'play' && pub.turn === me.id;
  const secs = useSecondsLeft(pub.turnEndsAt);
  const name = (id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? '?';
  const hand = priv?.hand ?? [];
  const playable = new Set(priv?.playable ?? []);
  const topCard = pub.pile[pub.pile.length - 1];
  const wishInfo = pub.wish ? theme.wishes.find((w) => w.id === pub.wish) : null;
  const catchable = pub.catchable && pub.catchable.id !== me.id ? pub.catchable : null;
  const iAmCatchable = pub.catchable?.id === me.id;

  // Haptik
  const was = useRef(false);
  useEffect(() => {
    if (myTurn && !was.current) haptics.play('double');
    was.current = myTurn;
    if (!myTurn) setSel(null);
  }, [myTurn]);
  useEffect(() => {
    if (catchable) haptics.play('heavy');
  }, [catchable?.id, catchable?.until]);
  useEffect(() => {
    if (sel && !hand.some((c) => c.id === sel)) setSel(null);
  }, [hand, sel]);

  const playCard = (c: C) => {
    if (!myTurn || !playable.has(c.id)) {
      haptics.play('error');
      return;
    }
    if (theme.needsWish(c)) {
      setWishFor(c.id);
      return;
    }
    haptics.play('medium');
    sendAction('play', { cardId: c.id });
    setSel(null);
  };

  if (!priv) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white" style={{ background: theme.background }}>
        <div className={theme.titleClass}>{theme.title}</div>
        <div className="text-xl font-black">Du schaust diese Runde zu</div>
        <div className="flex items-center gap-2 font-bold text-white/75">
          <Tv className="size-5" /> Schau zum Fernseher
        </div>
      </div>
    );
  }

  const count = hand.length;
  const canCall = count === 2 || (count === 1 && iAmCatchable);
  const called = pub.called.includes(me.id);
  const finalCalled = pub.finalCalled.includes(me.id);
  const overlap = count > 7 ? Math.min(62, 8 + (count - 7) * 6) : 8;

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden text-white" style={{ background: theme.background }}>
      <header className="flex items-center justify-between px-4 pt-3 safe-pt">
        <span className={`${theme.titleClass} !text-2xl`}>{theme.title}</span>
        <span className="rounded-full bg-black/30 px-3 py-0.5 text-sm font-black">
          {pub.scores[me.id] ?? 0} P. · Runde {pub.round}/{pub.rounds}
        </span>
      </header>

      {/* Tisch */}
      <div className="mt-2 flex items-center justify-center gap-4 px-4">
        {topCard && <theme.Card card={topCard} w="22vw" />}
        <div className="min-w-0 flex-1">
          {pub.phase !== 'play' ? (
            <div className="text-xl font-black">{pub.roundWinner === me.id ? 'Du legst ab! 🎉' : `${name(pub.roundWinner)} legt ab!`}</div>
          ) : myTurn ? (
            <div className="text-2xl font-black text-[#ffd166]">Du bist dran!</div>
          ) : (
            <div className="text-xl font-black">{name(pub.turn)} ist dran …</div>
          )}
          {wishInfo && (
            <div className="mt-1 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-sm font-black" style={{ background: wishInfo.color }}>
              {wishInfo.icon} Wunsch: {wishInfo.name}
            </div>
          )}
          {pub.pendingDraw > 0 && <div className="mt-1 text-lg font-black text-[#ff8fa3]">Strafstapel: +{pub.pendingDraw}</div>}
          {myTurn && pub.turnEndsAt && <div className={`text-sm font-bold ${secs <= 5 ? 'text-[#ff8fa3]' : 'text-white/70'}`}>noch {secs}s</div>}
        </div>
      </div>

      {/* Erwischen */}
      <AnimatePresence>
        {catchable && (
          <motion.button
            initial={{ scale: 0 }}
            animate={{ scale: [1, 1.06, 1] }}
            exit={{ scale: 0 }}
            transition={{ scale: { repeat: Infinity, duration: 0.5 } }}
            onClick={() => {
              haptics.play('heavy');
              sendAction('catch', { target: catchable.id });
            }}
            className="mx-4 mt-3 rounded-3xl border-4 border-white bg-[#e63946] py-4 text-2xl font-black shadow-[0_0_30px_#e63946]"
          >
            🚨 {name(catchable.id)} erwischen!
          </motion.button>
        )}
      </AnimatePresence>

      {/* Ansagen */}
      <div className="mt-3 flex gap-2 px-4">
        <button
          disabled={!canCall || called}
          onClick={() => {
            haptics.play('heavy');
            sendAction('call');
          }}
          className={`flex-1 rounded-2xl py-3 text-xl font-black transition active:scale-95 disabled:opacity-35 ${canCall && !called ? 'animate-pulse text-[#1b1b2f] shadow-[0_0_24px_rgba(255,255,255,0.5)]' : 'bg-white/10'}`}
          style={canCall && !called ? { background: theme.accent } : undefined}
        >
          📣 {called ? `${theme.callLabel} ✓` : theme.callLabel}
        </button>
        {theme.finalLabel && (
          <button
            disabled={count !== 1 || finalCalled}
            onClick={() => {
              haptics.play('heavy');
              sendAction('final');
            }}
            className={`flex-1 rounded-2xl py-3 text-xl font-black transition active:scale-95 disabled:opacity-35 ${count === 1 && !finalCalled ? 'animate-pulse bg-[#ffd166] text-[#1b1b2f]' : 'bg-white/10'}`}
          >
            🎺 {finalCalled ? `${theme.finalLabel} ✓` : theme.finalLabel}
          </button>
        )}
      </div>

      {/* Hand */}
      <div className="relative mt-auto">
        <div className="flex items-end overflow-x-auto px-4 pb-3 pt-10 [scrollbar-width:none]">
          {hand.map((c, i) => {
            const ok = myTurn && playable.has(c.id);
            const active = sel === c.id;
            return (
              <motion.button
                key={c.id}
                layout
                initial={{ y: 80, opacity: 0 }}
                animate={{ y: active ? -34 : ok ? -12 : 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 26 }}
                onClick={() => {
                  if (!ok) {
                    haptics.play('error');
                    return;
                  }
                  if (active) playCard(c);
                  else {
                    haptics.play('light');
                    setSel(c.id);
                  }
                }}
                className={`relative shrink-0 rounded-[3vw] ${ok ? 'drop-shadow-[0_0_10px_rgba(255,255,255,0.75)]' : ''}`}
                style={{ marginLeft: i ? `-${overlap / 4.5}vw` : 0, zIndex: i }}
              >
                <theme.Card card={c} w="30vw" dim={myTurn && !ok} />
              </motion.button>
            );
          })}
        </div>
        <div className="flex gap-2 px-4 pb-5 safe-pb">
          {myTurn && sel ? (
            <button onClick={() => playCard(hand.find((c) => c.id === sel)!)} className="flex-1 rounded-2xl bg-white py-4 text-xl font-black text-[#1b1b2f] shadow-lg active:scale-95">
              Ausspielen
            </button>
          ) : null}
          {myTurn && !pub.hasDrawn && (
            <button
              onClick={() => {
                haptics.play('medium');
                sendAction('draw');
              }}
              className={`flex-1 rounded-2xl py-4 text-xl font-black shadow-lg active:scale-95 ${pub.pendingDraw ? 'bg-[#e63946]' : 'bg-black/35'}`}
            >
              {pub.pendingDraw ? `${pub.pendingDraw} ziehen` : 'Ziehen'}
            </button>
          )}
          {myTurn && pub.hasDrawn && (
            <button
              onClick={() => {
                haptics.play('light');
                sendAction('pass');
              }}
              className="flex-1 rounded-2xl bg-black/35 py-4 text-xl font-black shadow-lg active:scale-95"
            >
              Weiter
            </button>
          )}
          {!myTurn && <div className="flex-1 py-3 text-center text-sm font-bold text-white/70">{count} Karten · Tippen = auswählen, nochmal tippen = ausspielen</div>}
        </div>
      </div>

      {/* Wunschfarbe */}
      <AnimatePresence>
        {wishFor && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/75 p-6">
            <div className="text-2xl font-black">Welche Farbe wünschst du dir?</div>
            <div className="grid w-full grid-cols-2 gap-3">
              {theme.wishes.map((w) => (
                <button
                  key={w.id}
                  onClick={() => {
                    haptics.play('success');
                    sendAction('play', { cardId: wishFor, wish: w.id });
                    setWishFor(null);
                    setSel(null);
                  }}
                  className="flex flex-col items-center gap-1 rounded-3xl py-6 text-xl font-black shadow-lg active:scale-95"
                  style={{ background: w.color }}
                >
                  <span className="text-4xl">{w.icon}</span>
                  {w.name}
                </button>
              ))}
            </div>
            <button onClick={() => setWishFor(null)} className="text-base font-bold text-white/70 underline">
              Abbrechen
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

