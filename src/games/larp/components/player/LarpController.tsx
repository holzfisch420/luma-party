import { AnimatePresence, motion } from 'framer-motion';
import { Check, FastForward, Pencil, Send, Sparkles, Tv } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { haptics } from '../../../../app/haptics';
import { useSecondsLeft } from '../../../../app/session/hooks';
import type { PlayerViewProps } from '../../../game-types';
import { ANSWER_MAX, ROUNDS, TIMING } from '../../game-config';
import type { LarpPrivateState, LarpPublicState } from '../../types';
import { aura, Avatar, LETTERS, MeisterLarp, nameOf, Question, useElapsed } from '../shared';

type Props = PlayerViewProps<LarpPublicState, LarpPrivateState>;

/** Handy: Larp schreiben (oder einflüstern lassen), Wahrheit wählen, Ws verteilen, Aura sehen. */
export function LarpController({ room, me, state, sendAction }: Props) {
  const pub = state.public;
  const priv = state.private;
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const info = ROUNDS[Math.min(pub.round, ROUNDS.length - 1)]!;

  return (
    <div className="fixed inset-0 overflow-y-auto bg-gradient-to-b from-[#240046] via-[#3c096c] to-[#12061f] text-white">
      <div className="flex min-h-full flex-col gap-4 px-4 pb-6 safe-pt safe-pb">
        <header className="flex items-center justify-between pt-3">
          <span className="font-bangers text-3xl tracking-wide [text-shadow:3px_3px_0_#ff4fd8]">LARPMAXXER</span>
          <span className="flex items-center gap-2 text-sm font-black">
            <span className="text-[#ffd60a]">{aura(pub.scores[me.id] ?? 0)} Aura</span>
            {(pub.phase === 'write' || pub.phase === 'vote') && pub.phaseEndsAt && <span className={`rounded-full px-2.5 py-0.5 tabular-nums ${secs <= 10 ? 'bg-[#ff0050]' : 'bg-black/30'}`}>{secs}s</span>}
          </span>
        </header>

        {pub.question && (pub.phase === 'write' || pub.phase === 'vote') && (
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3">
            <div className="mb-1 text-xs font-black uppercase tracking-[0.2em] text-[#ff4fd8]">
              {info.name} · ×{pub.mult} Aura
            </div>
            <div className="text-xl font-black leading-snug">
              <Question text={pub.question.text} />
            </div>
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div key={`${pub.round}-${pub.q}-${pub.phase}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex flex-1 flex-col gap-4">
            {pub.phase === 'write' && <Write priv={priv} submitted={pub.submitted.length} sendAction={sendAction} />}
            {pub.phase === 'vote' && <Vote room={room} pub={pub} priv={priv} me={me.id} sendAction={sendAction} />}
            {pub.phase === 'reveal' && <Result room={room} me={me.id} pub={pub} />}
            {(pub.phase === 'intro' || pub.phase === 'board' || pub.phase === 'finale') && <WatchTv pub={pub} me={me.id} sendAction={sendAction} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function WatchTv({ pub, me, sendAction }: { pub: LarpPublicState; me: string; sendAction: Props['sendAction'] }) {
  const canSkip = pub.phase === 'intro' || pub.phase === 'board';
  const skipped = pub.skip.includes(me);
  const won = pub.phase === 'finale' && pub.winners.includes(me);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
      <MeisterLarp mood={won ? 'hype' : 'talk'} className="h-48" />
      <div className="flex items-center gap-2 text-2xl font-black">
        <Tv className="size-6 text-[#ffd60a]" /> {won ? 'Du bist der Larpmaxxer! 👑' : 'Schau zum Fernseher!'}
      </div>
      {canSkip && (
        <button
          disabled={skipped}
          onClick={() => {
            haptics.play('light');
            sendAction('skip');
          }}
          className="flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-base font-black disabled:opacity-50"
        >
          <FastForward className="size-5" /> {skipped ? 'Warte auf die anderen …' : 'Überspringen'}
        </button>
      )}
    </div>
  );
}

function Write({ priv, submitted, sendAction }: { priv: LarpPrivateState | null; submitted: number; sendAction: Props['sendAction'] }) {
  const [text, setText] = useState(priv?.myAnswer ?? '');
  const [editing, setEditing] = useState(!priv?.myAnswer);
  const sent = !!priv?.myAnswer && !editing;
  // Meister Larp flüstert ein → ins Feld übernehmen
  const lastSuggestion = useRef(priv?.suggestion ?? null);
  useEffect(() => {
    if (priv?.suggestion && priv.suggestion !== lastSuggestion.current) {
      setText(priv.suggestion);
      haptics.play('success');
    }
    lastSuggestion.current = priv?.suggestion ?? null;
  }, [priv?.suggestion]);
  // abgelehnt (zu wahr)? Dann bleibt man im Bearbeiten-Modus
  useEffect(() => {
    if (priv?.myAnswer) setEditing(false);
  }, [priv?.myAnswer]);

  if (sent)
    return (
      <div className="flex flex-col items-center gap-4 pt-2">
        <div className="w-full rounded-2xl border-2 border-[#80ffdb] bg-[#80ffdb]/10 px-5 py-5 text-center text-3xl font-black">{priv!.myAnswer}</div>
        <div className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-black">
          <Check className="size-4 text-[#80ffdb]" strokeWidth={3} /> Gelarpt – warte auf die anderen ({submitted})
        </div>
        <button onClick={() => setEditing(true)} className="flex items-center gap-1.5 text-sm font-black underline">
          <Pencil className="size-4" /> Ändern
        </button>
      </div>
    );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        haptics.play('light');
        sendAction('answer', { text: text.trim() });
        // gleiche Antwort nochmal abgeschickt: zurück zur Ansicht (eine neue setzt der Server)
        if (priv?.myAnswer) setEditing(false);
      }}
    >
      <p className="rounded-xl bg-black/25 px-4 py-2 text-center text-base font-bold">Larp eine Antwort, die echt klingt – aber falsch ist!</p>
      <div className="rounded-2xl bg-white px-4 pb-2 pt-3 text-[#2a0f45]">
        <textarea
          autoFocus
          value={text}
          maxLength={ANSWER_MAX}
          onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
          rows={2}
          placeholder="Dein Larp …"
          className="w-full resize-none bg-transparent text-center text-3xl font-black leading-tight outline-none placeholder:text-[#2a0f45]/30"
          style={{ outline: 'none', boxShadow: 'none' }}
        />
        <div className="text-right text-xs font-bold opacity-50">
          {text.length}/{ANSWER_MAX}
        </div>
      </div>
      <button type="submit" disabled={!text.trim()} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#ff4fd8] text-xl font-black text-white shadow-[0_5px_0_#a3168a] transition active:translate-y-1 active:shadow-[0_2px_0_#a3168a] disabled:opacity-50">
        <Send className="size-5" /> Larpen!
      </button>
      {!priv?.suggestion ? (
        <button
          type="button"
          onClick={() => {
            haptics.play('medium');
            sendAction('suggest');
          }}
          className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#ffd60a] px-4 py-3 text-base font-black text-[#ffd60a]"
        >
          <Sparkles className="size-5" /> Larp für mich (Meister Larp flüstert)
        </button>
      ) : (
        <p className="text-center text-sm font-bold text-white/70">Meister Larp hat dir etwas eingeflüstert – nur einmal pro Frage.</p>
      )}
    </form>
  );
}

function Vote({ room, pub, priv, me, sendAction }: { room: Props['room']; pub: LarpPublicState; priv: LarpPrivateState | null; me: string; sendAction: Props['sendAction'] }) {
  const canVote = me in pub.scores && pub.options.some((o) => !priv?.ownOptionIds.includes(o.id));
  if (!canVote)
    return (
      <div className="flex flex-col items-center gap-3 pt-4 text-center">
        <div className="text-2xl font-black">Die anderen wählen …</div>
        <div className="flex flex-wrap justify-center gap-1.5">
          {pub.voted.map((id) => (
            <Avatar key={id} room={room} id={id} size="sm" />
          ))}
        </div>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-xl bg-black/25 px-4 py-2 text-center text-sm font-bold">Tippe auf die Wahrheit. 💜 = W für einen guten Larp (+100 Aura für die Person).</p>
      {pub.options.map((o, i) => {
        const own = priv?.ownOptionIds.includes(o.id);
        const active = priv?.myVote === o.id;
        const w = priv?.myWs.includes(o.id);
        return (
          <div key={o.id} className={`flex items-stretch gap-2 ${own ? 'opacity-50' : ''}`}>
            <button
              disabled={own}
              onClick={() => {
                haptics.play('medium');
                sendAction('vote', { optionId: o.id });
              }}
              className={`flex flex-1 items-center gap-3 rounded-2xl px-4 py-3 text-left transition ${active ? 'bg-[#ffd60a] text-[#2a0f45]' : 'bg-white/10'}`}
            >
              <span className={`grid size-9 shrink-0 place-items-center rounded-xl font-bangers text-xl ${active ? 'bg-[#2a0f45] text-[#ffd60a]' : 'bg-[#ffd60a] text-[#2a0f45]'}`}>{LETTERS[i]}</span>
              <span className="flex-1 text-xl font-black leading-tight">{o.text}</span>
              {own && <span className="text-xs font-black">dein Larp</span>}
              {active && <Check className="size-6" strokeWidth={3} />}
            </button>
            {!own && (
              <button
                aria-label={w ? 'W zurücknehmen' : 'W geben'}
                onClick={() => {
                  haptics.play('tick');
                  sendAction('w', { optionId: o.id });
                }}
                className={`grid w-14 place-items-center rounded-2xl text-2xl font-black transition ${w ? 'bg-[#ff4fd8]' : 'bg-white/10 grayscale'}`}
              >
                💜
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Result({ room, me, pub }: { room: Props['room']; me: string; pub: LarpPublicState }) {
  const r = pub.reveal;
  const t = useElapsed(r?.startedAt);
  if (!r) return null;
  const gained = r.gained[me] ?? 0;
  const mine = [...r.steps, ...r.ignored].find((e) => e.authors.includes(me));
  // erst zeigen, wenn der Fernseher die Wahrheit aufdeckt – sonst verrät das Handy die Lösung
  if (t < TIMING.revealIntro + (r.steps.length - 1) * TIMING.revealStep + 1.4)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <MeisterLarp mood="talk" className="h-40" />
        <div className="flex items-center gap-2 text-2xl font-black">
          <Tv className="size-6 text-[#ffd60a]" /> Schau zum Fernseher!
        </div>
        <p className="font-bold text-white/70">Meister Larp deckt auf, wer hier larpt …</p>
      </div>
    );
  return (
    <div className="flex flex-col items-center gap-4 pt-2 text-center">
      <MeisterLarp mood={gained < 0 ? 'shock' : 'smug'} className="h-32" />
      <div className="text-sm font-black uppercase tracking-[0.2em] text-white/70">Schau zum Fernseher für die Auflösung!</div>
      <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.3, type: 'spring' }} className={`rounded-full px-6 py-2 text-2xl font-black shadow ${gained > 0 ? 'bg-[#80ffdb] text-[#0b3d2e]' : gained < 0 ? 'bg-[#ff6b6b]' : 'bg-white/10'}`}>
        {gained ? `${gained > 0 ? '+' : ''}${aura(gained)} Aura` : 'Keine Aura diesmal'}
      </motion.div>
      {mine && mine.kind === 'lie' && (
        <div className="rounded-2xl bg-white/10 px-4 py-2 text-sm font-black">
          Dein Larp „{mine.text}“: {mine.voters.length ? `reingelegt: ${mine.voters.map((v) => nameOf(room, v)).join(', ')}` : 'niemand hat’s geglaubt'}
          {mine.ws > 0 && ` · ${mine.ws}× W 💜`}
        </div>
      )}
    </div>
  );
}
