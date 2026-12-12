/**
 * Prost! – Handy: abstimmen, ehrlich sein, schnell tippen, raten, antworten, Bombe weitergeben.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { haptics } from '../../../../app/haptics';
import { useSecondsLeft } from '../../../../app/session/hooks';
import { useSession } from '../../../../app/session/session-store';
import { PlayerAvatar } from '../../../../components/lobby/PlayerAvatar';
import type { PlayerViewProps } from '../../../game-types';
import { PROST_KIND_INFO, type ProstPrivate, type ProstPublic } from '../../types';
import { HiloCard, pl, pname, PROST_BG } from '../shared';

const Big = ({ children, color, onClick, disabled }: { children: React.ReactNode; color: string; onClick: () => void; disabled?: boolean }) => (
  <motion.button whileTap={{ scale: 0.93 }} disabled={disabled} onClick={onClick} className="w-full rounded-3xl py-6 text-2xl font-black shadow-lg disabled:opacity-40" style={{ background: color, color: '#10002b' }}>
    {children}
  </motion.button>
);

export function ProstController({ room, me, state, sendAction }: PlayerViewProps<ProstPublic, ProstPrivate>) {
  const pub = state.public;
  const choice = state.private?.choice ?? null;
  const info = PROST_KIND_INFO[pub.kind];
  const secs = useSecondsLeft(pub.endsAt);
  const offset = useSession((s) => s.clockOffset);
  const [green, setGreen] = useState(false);
  const greenAt = useRef(0);
  const myDrink = pub.reveal?.drinks.filter((d) => d.id === me.id).reduce((s, d) => s + d.sips, 0) ?? 0;

  useEffect(() => {
    setGreen(false);
    if (pub.kind !== 'fast' || pub.phase !== 'action' || !pub.goAt) return;
    const t = setTimeout(() => {
      greenAt.current = performance.now();
      setGreen(true);
      haptics.play('heavy');
    }, Math.max(0, pub.goAt - (Date.now() + offset)));
    return () => clearTimeout(t);
  }, [pub.goAt, pub.kind, pub.phase, offset]);

  useEffect(() => {
    if (pub.phase === 'reveal') haptics.play(myDrink ? 'error' : 'success');
    if (pub.phase === 'intro') haptics.play('light');
  }, [pub.phase, pub.seq, myDrink]);

  const holder = pub.kind === 'bomb' && pub.target === me.id && pub.phase === 'action';
  useEffect(() => {
    if (holder) haptics.play('heavy');
  }, [holder, pub.passes]);

  const choose = (value: string) => {
    haptics.play('medium');
    sendAction('choose', { value });
  };

  let body: React.ReactNode = null;
  if (pub.phase === 'intro') {
    body = (
      <motion.div key="intro" initial={{ scale: 0.5, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} className="flex flex-col items-center gap-3 text-center">
        <div className="text-7xl">{info.emoji}</div>
        <div className="text-3xl font-black">{info.name}</div>
        <div className="text-lg font-bold text-white/70">{info.how}</div>
      </motion.div>
    );
  } else if (pub.phase === 'action') {
    if (pub.kind === 'vote') {
      body = (
        <div className="flex w-full flex-col gap-3">
          <div className="text-center text-xl font-black">{pub.prompt}</div>
          <div className="grid grid-cols-3 gap-2">
            {pub.players.map((id) => {
              const p = pl(room, id);
              const sel = choice === id;
              return (
                <motion.button key={id} whileTap={{ scale: 0.92 }} onClick={() => choose(id)} className="flex flex-col items-center gap-1 rounded-2xl py-2" style={{ background: sel ? '#ff4d6d' : 'rgba(255,255,255,0.1)' }}>
                  <PlayerAvatar name={p?.name ?? '?'} color={p?.avatarColor ?? '#888'} avatar={p?.avatar} size="sm" />
                  <span className="max-w-full truncate px-1 text-sm font-black">{p?.name ?? '?'}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
      );
    } else if (pub.kind === 'never') {
      body = (
        <div className="flex w-full flex-col gap-4">
          <div className="text-center text-2xl font-black">{pub.prompt}</div>
          <Big color={choice === 'yes' ? '#ffd166' : '#fff'} onClick={() => choose('yes')}>
            🙋 Hab ich schon
          </Big>
          <Big color={choice === 'no' ? '#06d6a0' : '#fff'} onClick={() => choose('no')}>
            😇 Noch nie
          </Big>
        </div>
      );
    } else if (pub.kind === 'fast') {
      body = choice ? (
        <div className="text-center text-3xl font-black">Gedrückt! ✋</div>
      ) : (
        <motion.button
          onPointerDown={() => {
            if (green) sendAction('tap', { rt: performance.now() - greenAt.current });
            else sendAction('tap', { early: true });
            haptics.play(green ? 'success' : 'error');
          }}
          className="grid aspect-square w-full place-items-center rounded-full border-8 border-white text-4xl font-black shadow-2xl"
          animate={{ backgroundColor: green ? '#06d6a0' : '#e63946' }}
          transition={{ duration: 0.08 }}
        >
          {green ? 'TIPP!' : 'warten …'}
        </motion.button>
      );
    } else if (pub.kind === 'hilo') {
      body = (
        <div className="flex w-full flex-col items-center gap-4">
          <HiloCard value={pub.card} w="34vw" />
          <div className="grid w-full grid-cols-2 gap-3">
            <Big color={choice === 'higher' ? '#4cc9f0' : '#fff'} onClick={() => choose('higher')}>
              ⬆️ Höher
            </Big>
            <Big color={choice === 'lower' ? '#4cc9f0' : '#fff'} onClick={() => choose('lower')}>
              ⬇️ Tiefer
            </Big>
          </div>
        </div>
      );
    } else if (pub.kind === 'truth') {
      body =
        pub.target === me.id ? (
          <div className="flex w-full flex-col gap-4">
            <div className="text-center text-2xl font-black">{pub.prompt}</div>
            {choice === 'answer' ? (
              <div className="text-center text-xl font-black text-[#ffd166]">🎤 Erzähl! Alle hören zu.</div>
            ) : (
              <>
                <Big color="#06d6a0" onClick={() => choose('answer')}>
                  🎤 Ich antworte
                </Big>
                <Big color="#ffd166" onClick={() => choose('drink')}>
                  🍺 Ich trinke doppelt
                </Big>
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <PlayerAvatar name={pname(room, pub.target)} color={pl(room, pub.target)?.avatarColor ?? '#888'} avatar={pl(room, pub.target)?.avatar} size="lg" />
            <div className="text-2xl font-black">{pname(room, pub.target)} ist dran</div>
            <div className="text-lg font-bold text-white/70">{pub.prompt}</div>
          </div>
        );
    } else if (pub.kind === 'bomb') {
      body = holder ? (
        <div className="flex w-full flex-col items-center gap-4">
          <div className="text-lg font-bold text-white/70">Nenn etwas aus</div>
          <div className="text-center text-3xl font-black text-[#ffd166]">{pub.prompt}</div>
          <motion.button
            animate={{ scale: [1, 1.06, 1] }}
            transition={{ repeat: Infinity, duration: 0.45 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => {
              haptics.play('medium');
              sendAction('pass');
            }}
            className="grid aspect-square w-[80%] place-items-center rounded-full border-8 border-white bg-[#e63946] text-3xl font-black shadow-[0_0_60px_#e63946]"
          >
            💣
            <br />
            WEITER!
          </motion.button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="text-6xl">💣</div>
          <div className="text-2xl font-black">{pname(room, pub.target)} hat die Bombe</div>
          <div className="text-lg font-bold text-white/70">Kategorie: {pub.prompt}</div>
        </div>
      );
    }
  } else if (pub.phase === 'reveal') {
    body = myDrink ? (
      <motion.div key="drink" initial={{ scale: 3 }} animate={{ scale: 1, rotate: [0, -6, 6, 0] }} className="flex flex-col items-center gap-2 text-center">
        <div className="text-8xl">🍺</div>
        <div className="font-bangers text-6xl tracking-wider text-[#ffd166]">TRINK!</div>
        <div className="text-3xl font-black">
          {myDrink} Schluck{myDrink > 1 ? 'e' : ''}
        </div>
      </motion.div>
    ) : (
      <motion.div key="safe" initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="flex flex-col items-center gap-2 text-center">
        <div className="text-7xl">😎</div>
        <div className="text-3xl font-black text-[#06d6a0]">Glück gehabt!</div>
      </motion.div>
    );
  } else {
    body = (
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="text-7xl">🍻</div>
        <div className="text-3xl font-black">Prost!</div>
        <div className="text-lg font-bold text-white/70">Du hattest {pub.sips[me.id] ?? 0} Schlucke.</div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden text-white" style={{ background: PROST_BG }}>
      <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.8rem)]">
        <div className="font-bangers text-3xl tracking-wider text-[#ffd166]">PROST!</div>
        <div className="rounded-full bg-black/35 px-3 py-1 text-sm font-black">
          🍺 {pub.sips[me.id] ?? 0} · Runde {pub.round}/{pub.rounds}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-4">
        <AnimatePresence mode="wait">
          <motion.div key={`${pub.phase}${pub.seq}`} className="flex w-full flex-col items-center" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {body}
          </motion.div>
        </AnimatePresence>
      </div>
      {pub.phase === 'action' && pub.endsAt && pub.kind !== 'fast' && <div className="pb-[max(env(safe-area-inset-bottom),1rem)] text-center text-lg font-black text-white/60">noch {secs}s</div>}
    </div>
  );
}
