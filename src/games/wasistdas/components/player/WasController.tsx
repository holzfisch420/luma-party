import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { Check, Send, Tv } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { haptics } from '../../../../app/haptics';
import { useSecondsLeft } from '../../../../app/session/hooks';
import type { PlayerViewProps } from '../../../game-types';
import { GUESS_MAX } from '../../game-config';
import type { WasPrivateState, WasPublicState } from '../../types';
import { CHOICE_COLORS, COLORS, modeLabel } from '../shared';

type Props = PlayerViewProps<WasPublicState, WasPrivateState>;

/** Handy: Tipp eintippen oder eine von vier Antworten wählen */
export function WasController({ me, state, sendAction }: Props) {
  const pub = state.public;
  const priv = state.private;
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const solved = !!priv?.solved;
  const own = !!priv?.ownPhoto;
  const gained = pub.reveal?.gained[me.id] ?? 0;
  const myScore = pub.scores[me.id] ?? 0;

  return (
    <div className="fixed inset-0 flex touch-manipulation flex-col overflow-hidden text-white safe-pt" style={{ background: `radial-gradient(ellipse at 50% 0%, #3b1d7a, ${COLORS.bg} 75%)` }}>
      <header className="flex items-center justify-between px-5 pt-14 text-sm font-black">
        <span className="rounded-full bg-white/10 px-3 py-1">
          Runde {pub.round}/{pub.totalRounds} · {modeLabel(pub.mode)}
        </span>
        <span className="rounded-full px-3 py-1 tabular-nums" style={{ background: COLORS.violet }}>
          {myScore} Pkt.
        </span>
      </header>

      <main className="flex min-h-0 flex-1 flex-col justify-center px-5 pb-8">
        {pub.phase === 'intro' && (
          <Center>
            <Tv className="size-14 opacity-80" />
            <div className="mt-3 text-3xl font-black">Schau zum Fernseher!</div>
            <div className="mt-1 font-bold text-white/70">Gleich taucht das Bild auf …</div>
          </Center>
        )}

        {pub.phase === 'guess' && own && (
          <Center>
            <motion.div initial={{ scale: 0, rotate: 20 }} animate={{ scale: 1, rotate: 0 }} className="grid size-28 place-items-center rounded-full text-6xl" style={{ background: COLORS.neon }}>
              📸
            </motion.div>
            <div className="mt-4 text-3xl font-black">Das ist dein Foto!</div>
            <div className="mt-1 font-bold text-white/70">Die anderen raten gerade, was drauf ist – feuer sie an.</div>
          </Center>
        )}

        {pub.phase === 'guess' && solved && (
          <Center>
            <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} className="grid size-28 place-items-center rounded-full" style={{ background: COLORS.gold }}>
              <Check className="size-16 text-[#1b1033]" strokeWidth={4} />
            </motion.div>
            <div className="mt-4 text-3xl font-black">Richtig!</div>
            <div className="mt-1 font-bold text-white/70">
              {pub.solved[0] === me.id ? 'Du warst die/der Schnellste! ' : ''}Warte auf die anderen …
            </div>
          </Center>
        )}

        {pub.phase === 'guess' && !solved && !own && pub.answerMode === 'tippen' && <GuessInput priv={priv} secs={secs} round={pub.round} send={(text) => sendAction('guess', { text })} />}

        {pub.phase === 'guess' && pub.answerMode === 'auswahl' && pub.choices && !solved && !own && (
          <div className="flex flex-col gap-3">
            <div className="mb-1 text-center text-lg font-black">Was ist das? · {secs}s</div>
            {pub.choices.map((c, i) => {
              const picked = priv?.picked === c;
              const locked = !!priv?.picked;
              return (
                <button
                  key={c}
                  disabled={locked}
                  onClick={() => {
                    haptics.play('medium');
                    sendAction('pick', { choice: c });
                  }}
                  className="flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 text-left text-xl font-black shadow-lg transition active:scale-[0.97]"
                  style={{ background: CHOICE_COLORS[i], opacity: locked && !picked ? 0.35 : 1, outline: picked ? '4px solid white' : 'none' }}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-black/25 text-base">{'ABCD'[i]}</span>
                  <span className="line-clamp-2">{c}</span>
                </button>
              );
            })}
            {priv?.picked && <div className="mt-2 text-center font-bold text-white/70">Getippt – mal sehen …</div>}
          </div>
        )}

        {pub.phase === 'reveal' && pub.reveal && (
          <Center>
            <div className="text-sm font-black uppercase tracking-[0.2em] text-white/60">Es war</div>
            <div className="mt-1 text-4xl font-black leading-tight" style={{ color: COLORS.gold }}>
              {pub.reveal.answer}
            </div>
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 }} className="mt-6 rounded-full px-6 py-2 text-2xl font-black" style={{ background: gained ? '#22c55e' : 'rgba(255,255,255,0.12)' }}>
              {gained ? `+${gained} Punkte` : 'Diesmal nicht'}
            </motion.div>
          </Center>
        )}
      </main>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col items-center text-center">{children}</div>;
}

function GuessInput({ priv, secs, round, send }: { priv: WasPrivateState | null; secs: number; round: number; send: (text: string) => void }) {
  const [text, setText] = useState('');
  const [cooldown, setCooldown] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const shake = useAnimationControls();
  useEffect(() => setText(''), [round]);

  // falscher Tipp: wackeln
  const wrong = priv?.lastWrong;
  useEffect(() => {
    if (!wrong) return;
    haptics.play('error');
    void shake.start({ x: [0, -12, 12, -8, 8, 0], transition: { duration: 0.35 } });
  }, [wrong, shake]);

  const submit = () => {
    const t = text.trim();
    if (!t || cooldown) return;
    send(t);
    setText('');
    setCooldown(true);
    setTimeout(() => setCooldown(false), 1200);
    input.current?.focus();
  };

  return (
    <div className="flex flex-col">
      <div className="text-center text-3xl font-black">Was ist das?</div>
      <div className="mt-1 text-center font-bold text-white/60">Noch {secs} Sekunden · so oft raten, wie du willst</div>
      <motion.form
        animate={shake}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="mt-6 flex gap-2"
      >
        <input
          ref={input}
          autoFocus
          value={text}
          maxLength={GUESS_MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder="Dein Tipp …"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="send"
          className="min-w-0 flex-1 rounded-2xl border-2 border-white/20 bg-white/10 px-4 py-4 text-xl font-black text-white placeholder:text-white/40 focus:border-pink-400 focus:outline-none"
        />
        <button type="submit" disabled={!text.trim() || cooldown} className="grid w-16 place-items-center rounded-2xl text-[#1b1033] transition active:scale-95 disabled:opacity-40" style={{ background: COLORS.gold }} aria-label="Tipp abschicken">
          <Send className="size-6" />
        </button>
      </motion.form>
      <AnimatePresence mode="wait">
        {wrong && (
          <motion.div key={wrong} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mt-4 text-center text-lg font-black" style={{ color: priv?.close ? COLORS.gold : '#fb7185' }}>
            {priv?.close ? `„${wrong}“ – ganz knapp daneben!` : `„${wrong}“ ist es nicht`}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
