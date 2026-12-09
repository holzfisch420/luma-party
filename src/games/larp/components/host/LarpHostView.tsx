import { AnimatePresence, motion } from 'framer-motion';
import { Check, Smartphone } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useCountUp, useLastSeconds, usePhaseSfx } from '../../../../app/audio/hooks';
import { duckMusic, useMusic } from '../../../../app/audio/music';
import { playSfx, preloadSfx } from '../../../../app/audio/sfx';
import { useSecondsLeft } from '../../../../app/session/hooks';
import type { RoomSnapshot } from '../../../../shared/types/room';
import type { HostViewProps } from '../../../game-types';
import { CATEGORY_LABELS } from '../../facts';
import { AURA, ROUNDS, TIMING } from '../../game-config';
import type { LarpPublicState, LarpReveal, RevealEntry } from '../../types';
import { aura, Avatar, LETTERS, MeisterLarp, nameOf, Question, useElapsed, type MeisterMood } from '../shared';
import { Cutscene, cutsceneLine } from './Cutscene';

preloadSfx(['larp-braam', 'larp-riser', 'larp-impact', 'larp-bell', 'whoosh', 'stamp', 'cheer', 'aww', 'ui-tap', 'clock-tick', 'pop', 'fanfare', 'applause', 'points']);

/** Meister Larp spricht (Systemstimme), Musik wird dabei leiser */
function useSpeak(enabled: boolean) {
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  return (text: string) => {
    if (!enabled || !text) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = 1.02;
      u.pitch = 0.75;
      const voice = synth.getVoices().find((v) => v.lang.startsWith('de'));
      if (voice) u.voice = voice;
      duckMusic(Math.min(14, 1.5 + text.length / 13), 0.3);
      synth.speak(u);
    } catch {
      /* keine Sprachausgabe */
    }
  };
}

/** „___“ vorlesbar machen */
const spoken = (q: string) => q.replace('___', 'piep');

/** Fernseher: Cutscenes, Frage, Abstimmung, dramatische Auflösung und Rangliste – moderiert von Meister Larp. */
export function LarpHostView({ room, state }: HostViewProps<LarpPublicState>) {
  const pub = state.public;
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const speak = useSpeak(pub.voice);
  const finale = pub.round >= 2 || pub.phase === 'finale';
  useMusic(finale ? 'larp-finale' : 'larp', pub.phase === 'reveal' ? 0.55 : 0.85);
  const revealT = useElapsed(pub.phase === 'reveal' ? pub.reveal?.startedAt : null);
  const truthShown = !!pub.reveal && revealT >= TIMING.revealIntro + (pub.reveal.steps.length - 1) * TIMING.revealStep + 1.4;
  // Punktestand erst nach der Wahrheit aktualisieren – sonst verrät die Fußzeile die Lösung
  const shownScores = { ...pub.scores };
  if (pub.phase === 'reveal' && pub.reveal && !truthShown) for (const [id, n] of Object.entries(pub.reveal.gained)) shownScores[id] = (shownScores[id] ?? 0) - n;
  const activeCount = room.players.filter((p) => p.isConnected && p.id in pub.scores).length;

  usePhaseSfx(pub.phase, `${pub.round}-${pub.q}-${pub.cutscene}`, {
    intro: () => {
      playSfx('larp-riser', { vol: 0.8 });
      playSfx('larp-braam', { vol: 0.9, delay: 1.2 });
    },
    write: () => playSfx('larp-bell', { vol: 0.8 }),
    vote: () => playSfx('larp-braam', { vol: 0.6 }),
    board: () => playSfx('points', { vol: 0.7 }),
    finale: () => {
      playSfx('larp-impact', { vol: 1 });
      playSfx('fanfare', { vol: 0.8, delay: 1.2 });
      playSfx('applause', { vol: 0.7, delay: 2.4 });
    },
  });
  useCountUp(pub.submitted.length, () => playSfx('pop', { vol: 0.6, vary: 0.15 }));
  useCountUp(pub.voted.length, () => playSfx('ui-tap', { vol: 0.6 }));
  useLastSeconds(pub.phaseEndsAt, 5, () => playSfx('clock-tick', { vol: 0.5 }), pub.phase === 'write' || pub.phase === 'vote');

  // Ansagen
  const said = useRef('');
  useEffect(() => {
    const key = `${pub.phase}-${pub.round}-${pub.q}-${pub.cutscene}`;
    if (said.current === key) return;
    said.current = key;
    if ((pub.phase === 'intro' || pub.phase === 'finale') && pub.cutscene) speak(cutsceneLine(pub.cutscene, pub.round, pub.winners.map((w) => nameOf(room, w))));
    else if (pub.phase === 'write' && pub.question) speak(spoken(pub.question.text));
    else if (pub.phase === 'vote') speak('Findet die Wahrheit!');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pub.phase, pub.round, pub.q, pub.cutscene]);

  if ((pub.phase === 'intro' || pub.phase === 'finale') && pub.cutscene)
    return <Cutscene key={`${pub.cutscene}-${pub.round}`} room={room} kind={pub.cutscene} round={pub.round} winners={pub.winners} skip={pub.skip.length} activeCount={activeCount} />;

  const info = ROUNDS[Math.min(pub.round, ROUNDS.length - 1)]!;
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[#12061f] text-white">
      <Backdrop />
      <header className="relative z-10 flex items-center justify-between gap-6 pl-[3vw] pr-[max(3vw,12rem)] pt-5">
        <div className="font-bangers text-5xl tracking-wide text-white [text-shadow:4px_4px_0_#ff4fd8,-2px_-2px_0_#4cc9f0]">LARPMAXXER</div>
        <div className="flex items-center gap-3">
          <span className="rounded-full border-2 border-[#ffd60a] bg-[#ffd60a]/10 px-4 py-1.5 text-lg font-black text-[#ffd60a]">
            {info.name} · {info.title} · ×{pub.mult}
          </span>
          {pub.phase !== 'board' && pub.phase !== 'reveal' && (
            <span className="rounded-full bg-white/10 px-4 py-1.5 text-lg font-black">
              Frage {pub.q}/{pub.qInRound}
            </span>
          )}
          {(pub.phase === 'write' || pub.phase === 'vote') && pub.phaseEndsAt && (
            <span className={`grid size-14 place-items-center rounded-full text-2xl font-black shadow-lg ${secs <= 10 ? 'bg-[#ff0050]' : 'bg-[#7b2cbf]'}`}>{secs}</span>
          )}
        </div>
      </header>

      {pub.question && pub.phase !== 'board' && (
        <motion.div key={`${pub.round}-${pub.q}`} initial={{ y: -40, opacity: 0, rotate: -2 }} animate={{ y: 0, opacity: 1, rotate: 0 }} className="relative z-10 mx-auto mt-4 w-[min(84vw,80rem)] rounded-3xl border-2 border-white/15 bg-white/[0.07] px-10 py-6 backdrop-blur">
          <div className="mb-2 text-sm font-black uppercase tracking-[0.3em] text-[#ff4fd8]">
            {CATEGORY_LABELS[pub.question.cat].emoji} {CATEGORY_LABELS[pub.question.cat].label} · wahrer Fakt
          </div>
          <div className="text-[clamp(1.8rem,3vw,3.2rem)] font-black leading-tight">
            <Question text={pub.question.text} fill={pub.phase === 'reveal' && truthShown ? pub.reveal?.steps.at(-1)?.text : undefined} />
          </div>
        </motion.div>
      )}

      <main className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-[4vw] pb-4 pt-4">
        <AnimatePresence mode="wait">
          <motion.div key={`${pub.round}-${pub.q}-${pub.phase}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="w-full">
            {pub.phase === 'write' && <WritePhase room={room} pub={pub} />}
            {pub.phase === 'vote' && <VotePhase room={room} pub={pub} />}
            {pub.phase === 'reveal' && pub.reveal && <RevealPhase room={room} pub={pub} r={pub.reveal} t={revealT} speak={speak} />}
            {pub.phase === 'board' && <Board room={room} pub={pub} />}
          </motion.div>
        </AnimatePresence>
      </main>

      <MeisterCorner pub={pub} room={room} />

      <footer className="relative z-10 flex items-center justify-between gap-4 bg-black/40 px-[3vw] py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {Object.entries(shownScores)
            .filter(([id]) => room.players.some((p) => p.id === id))
            .sort((a, b) => b[1] - a[1])
            .map(([id, score]) => (
              <span key={id} className="flex items-center gap-2 rounded-full bg-white/10 py-0.5 pl-0.5 pr-3 text-base font-black">
                <Avatar room={room} id={id} size="xs" /> {nameOf(room, id)} <span className="text-[#ffd60a]">{aura(score)}</span>
              </span>
            ))}
        </div>
        <span className="flex shrink-0 items-center gap-2 text-sm font-bold text-white/70">
          <Smartphone className="size-4" /> Code <span className="tracking-[0.2em] text-[#ffd60a]">{room.code}</span>
        </span>
      </footer>
    </div>
  );
}

/** Synthwave-Boden mit Burg-Silhouette */
function Backdrop() {
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,#7b2cbf88,transparent_60%)]" />
      <svg className="absolute bottom-[38%] left-0 w-full opacity-40" viewBox="0 0 1000 120" preserveAspectRatio="none">
        <path d="M0 120 V80 h60 v-20 h20 v20 h30 v-50 h12 v-12 h12 v12 h12 v50 h80 v-30 h20 v30 h200 v-60 h14 v-14 h14 v14 h14 v60 h120 v-24 h20 v24 h140 v-40 h16 v40 h120 V120 z" fill="#2a0f45" />
      </svg>
      <div
        className="absolute inset-x-0 bottom-0 h-[38%] opacity-50"
        style={{
          background: 'linear-gradient(#ff4fd8 2px, transparent 2px) 0 0 / 100% 40px, linear-gradient(90deg, #ff4fd8 2px, transparent 2px) 0 0 / 80px 100%',
          transform: 'perspective(400px) rotateX(55deg)',
          transformOrigin: 'top',
          maskImage: 'linear-gradient(transparent, black 40%)',
        }}
      />
    </div>
  );
}

/** kleiner Meister Larp unten rechts mit Sprechblase */
function MeisterCorner({ pub, room }: { pub: LarpPublicState; room: RoomSnapshot }) {
  let text = '';
  let mood: MeisterMood = 'smug';
  if (pub.phase === 'write') {
    text = 'Larpt eine Antwort, die echt klingt! Keine Idee? „Larp für mich“ auf dem Handy.';
    mood = 'talk';
  } else if (pub.phase === 'vote') {
    text = 'Eine davon ist wahr. Und vielleicht ist eine von mir. 😏 Gute Larps kriegen ein W!';
  } else if (pub.phase === 'board') {
    const leader = Object.entries(pub.scores).sort((a, b) => b[1] - a[1])[0];
    text = leader ? `${nameOf(room, leader[0])} farmt Aura wie ein Bauer im Jahr 1347.` : '';
    mood = 'hype';
  }
  if (!text) return null;
  return (
    <motion.div key={pub.phase} initial={{ x: 200, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="pointer-events-none absolute bottom-14 right-4 z-20 flex items-end gap-2">
      <div className="mb-24 max-w-xs rounded-2xl rounded-br-none bg-white px-4 py-2.5 text-lg font-black leading-snug text-[#2a0f45] shadow-xl">{text}</div>
      <MeisterLarp mood={mood} className="h-48" />
    </motion.div>
  );
}

function WritePhase({ room, pub }: { room: RoomSnapshot; pub: LarpPublicState }) {
  const players = room.players.filter((p) => p.id in pub.scores && (p.isConnected || pub.submitted.includes(p.id)));
  return (
    <div className="flex flex-wrap justify-center gap-5 pr-[16rem]">
      {players.map((p, i) => {
        const done = pub.submitted.includes(p.id);
        return (
          <motion.div
            key={p.id}
            animate={done ? { scale: [1, 1.15, 1], rotate: 0 } : { rotate: [-2, 2, -2] }}
            transition={done ? { duration: 0.4 } : { duration: 1.6 + (i % 3) * 0.3, repeat: Infinity }}
            className={`flex w-40 flex-col items-center gap-2 rounded-3xl border-2 px-3 pb-3 pt-4 ${done ? 'border-[#80ffdb] bg-[#80ffdb]/15' : 'border-white/15 bg-white/5'}`}
          >
            <Avatar room={room} id={p.id} size="lg" />
            <span className="max-w-full truncate text-xl font-black">{p.name}</span>
            <span className={`flex items-center gap-1 text-sm font-black ${done ? 'text-[#80ffdb]' : 'text-white/50'}`}>
              {done ? (
                <>
                  <Check className="size-4" strokeWidth={3} /> gelarpt
                </>
              ) : (
                'larpt …'
              )}
            </span>
          </motion.div>
        );
      })}
    </div>
  );
}

function VotePhase({ room, pub }: { room: RoomSnapshot; pub: LarpPublicState }) {
  const cols = pub.options.length > 6 ? 'grid-cols-3' : 'grid-cols-2';
  return (
    <div className="flex flex-col items-center gap-5 pr-[16rem]">
      <div className={`grid w-full max-w-6xl gap-4 ${cols}`}>
        {pub.options.map((o, i) => (
          <motion.div key={o.id} initial={{ scale: 0.5, opacity: 0, rotate: i % 2 ? 4 : -4 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ delay: i * 0.09, type: 'spring', stiffness: 260, damping: 16 }} className="flex items-center gap-4 rounded-2xl border-2 border-white/15 bg-gradient-to-r from-[#3c096c] to-[#5a189a] px-5 py-4 shadow-lg">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#ffd60a] font-bangers text-3xl text-[#2a0f45]">{LETTERS[i]}</span>
            <span className="text-[clamp(1.3rem,2.1vw,2.3rem)] font-black leading-tight">{o.text}</span>
          </motion.div>
        ))}
      </div>
      <div className="flex items-center gap-2 text-lg font-bold text-white/80">
        {pub.voted.map((id) => (
          <Avatar key={id} room={room} id={id} size="sm" />
        ))}
        <span className="ml-1">{pub.voted.length ? 'haben gewählt' : 'Wählt auf dem Handy!'}</span>
      </div>
    </div>
  );
}

/** Auflösung als Zeitleiste ab reveal.startedAt: enttarnte Larps nacheinander, am Schluss die Wahrheit */
function RevealPhase({ room, pub, r, t, speak }: { room: RoomSnapshot; pub: LarpPublicState; r: LarpReveal; t: number; speak: (t: string) => void }) {
  const lies = r.steps.length - 1;
  const idx = t < TIMING.revealIntro ? -1 : Math.min(lies, Math.floor((t - TIMING.revealIntro) / TIMING.revealStep));
  const local = idx < 0 ? 0 : t - TIMING.revealIntro - idx * TIMING.revealStep;
  const entry = idx >= 0 ? r.steps[idx]! : null;

  // Geräusche und Ansagen je Schritt
  const played = useRef(-2);
  useEffect(() => {
    if (played.current === idx || !entry) return;
    played.current = idx;
    const names = entry.authors.map((a) => nameOf(room, a)).join(' und ');
    if (entry.kind === 'truth') {
      playSfx('larp-riser', { vol: 0.8 });
      playSfx('larp-impact', { vol: 1, delay: 1.4 });
      playSfx(entry.voters.length ? 'cheer' : 'aww', { vol: 0.7, delay: 1.6 });
      speak(`Die Wahrheit: ${entry.text}!`);
    } else {
      playSfx('whoosh', { vol: 0.7 });
      if (entry.kind === 'house') {
        playSfx('larp-braam', { vol: 0.9, delay: 1.4 });
        speak(`${entry.text}. Das war ich! Meister Larp! Minus Aura!`);
      } else {
        playSfx('stamp', { vol: 0.9, delay: 1.4 });
        speak(`${entry.text}. Gelarpt von ${names}!`);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  if (!entry)
    return (
      <div className="flex flex-col items-center gap-4 pr-[16rem]">
        <motion.div initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-bangers text-[8vw] leading-none text-white [text-shadow:6px_6px_0_#ff4fd8]">
          WER LARPT HIER?
        </motion.div>
        {lies === 0 && <div className="text-2xl font-black text-white/70">Niemand ist auf einen Larp reingefallen …</div>}
      </div>
    );

  const mult = pub.mult;
  return (
    <div className="flex flex-col items-center gap-5">
      <AnimatePresence mode="wait">
        <motion.div key={entry.id} initial={{ x: 300, opacity: 0, rotate: 6 }} animate={{ x: 0, opacity: 1, rotate: 0 }} exit={{ x: -300, opacity: 0, rotate: -6 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }} className="relative w-[min(70vw,60rem)]">
          <div className={`rounded-3xl border-4 px-10 py-8 text-center shadow-2xl ${entry.kind === 'truth' && local > 1.4 ? 'border-[#80ffdb] bg-[#0b3d2e]' : 'border-white/20 bg-[#3c096c]'}`}>
            <div className="text-[clamp(2rem,4vw,4.5rem)] font-black leading-tight">{entry.text}</div>
            {/* wer hat's geglaubt */}
            {local > 0.7 && (
              <div className="mt-5 flex min-h-12 flex-wrap items-center justify-center gap-2">
                {entry.voters.length === 0 ? (
                  <span className="text-xl font-bold text-white/60">Niemand hat's geglaubt</span>
                ) : (
                  entry.voters.map((v, i) => (
                    <motion.span key={v} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.12 }} className="flex items-center gap-2 rounded-full bg-black/30 py-0.5 pl-0.5 pr-3 text-lg font-black">
                      <Avatar room={room} id={v} size="sm" /> {nameOf(room, v)}
                    </motion.span>
                  ))
                )}
              </div>
            )}
            {entry.kind === 'truth' && local > 1.6 && (
              <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto mt-5 max-w-4xl text-xl font-bold leading-snug text-white/85">
                🤓 {r.why}
              </motion.p>
            )}
          </div>
          {local > 1.4 && <Stamp entry={entry} room={room} mult={mult} />}
        </motion.div>
      </AnimatePresence>

      {entry.kind === 'truth' && local > 2.4 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-3">
          <div className="flex flex-wrap justify-center gap-2">
            {Object.entries(r.gained)
              .filter(([, n]) => n !== 0)
              .sort((a, b) => b[1] - a[1])
              .map(([id, n]) => (
                <span key={id} className={`flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-3 text-lg font-black shadow ${n >= 0 ? 'bg-[#80ffdb] text-[#0b3d2e]' : 'bg-[#ff6b6b] text-white'}`}>
                  <Avatar room={room} id={id} size="xs" /> {nameOf(room, id)} {n >= 0 ? '+' : ''}
                  {aura(n)} Aura
                </span>
              ))}
          </div>
          {r.ignored.length > 0 && (
            <div className="text-base font-bold text-white/60">
              Niemand glaubte: {r.ignored.map((e) => `„${e.text}“ (${e.kind === 'house' ? 'Meister Larp' : e.authors.map((a) => nameOf(room, a)).join(' & ')}${e.ws ? `, ${e.ws}× W` : ''})`).join(' · ')}
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}

/** Stempel auf der Karte: wer gelarpt hat bzw. die Wahrheit */
function Stamp({ entry, room, mult }: { entry: RevealEntry; room: RoomSnapshot; mult: number }) {
  const base = 'absolute -right-8 -top-10 rounded-2xl border-[6px] px-5 py-2 font-bangers leading-none tracking-wide shadow-xl';
  if (entry.kind === 'truth')
    return (
      <motion.div initial={{ scale: 4, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: -10 }} transition={{ type: 'spring', stiffness: 380, damping: 12 }} className={`${base} border-[#80ffdb] bg-[#0b3d2e] text-6xl text-[#80ffdb]`}>
        WAHRHEIT ✅
      </motion.div>
    );
  if (entry.kind === 'house')
    return (
      <motion.div initial={{ scale: 4, opacity: 0, rotate: 40 }} animate={{ scale: 1, opacity: 1, rotate: 8 }} transition={{ type: 'spring', stiffness: 380, damping: 12 }} className={`${base} flex items-center gap-3 border-[#ffd60a] bg-[#2a0f45] text-4xl text-[#ffd60a]`}>
        <MeisterLarp mood="smug" className="h-20" />
        <span>
          VON MEISTER LARP GELARPT
          <span className="block text-3xl text-[#ff6b6b]">{aura(AURA.house * mult)} Aura</span>
        </span>
      </motion.div>
    );
  return (
    <motion.div initial={{ scale: 4, opacity: 0, rotate: 40 }} animate={{ scale: 1, opacity: 1, rotate: 8 }} transition={{ type: 'spring', stiffness: 380, damping: 12 }} className={`${base} border-[#ff4fd8] bg-[#3c096c] text-4xl text-[#ff4fd8]`}>
      <span className="flex items-center gap-2">
        GELARPT VON
        {entry.authors.map((a) => (
          <Avatar key={a} room={room} id={a} size="sm" />
        ))}
      </span>
      <span className="block text-3xl text-white">{entry.authors.map((a) => nameOf(room, a)).join(' & ')}</span>
      {entry.ws > 0 && <span className="block text-2xl text-[#80ffdb]">+{entry.ws} W 💜</span>}
    </motion.div>
  );
}

function Board({ room, pub }: { room: RoomSnapshot; pub: LarpPublicState }) {
  const rows = Object.entries(pub.scores)
    .filter(([id]) => room.players.some((p) => p.id === id))
    .sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(([, s]) => Math.abs(s)));
  const next = ROUNDS[pub.round + 1];
  return (
    <div className="mx-auto flex w-[min(70vw,56rem)] flex-col gap-3 pr-[12rem]">
      <div className="mb-2 text-center font-bangers text-6xl tracking-wide [text-shadow:4px_4px_0_#ff4fd8]">AURA-RANKING</div>
      {rows.map(([id, s], i) => (
        <motion.div key={id} initial={{ x: -200, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.12 }} className="flex items-center gap-3">
          <span className="w-10 text-right font-bangers text-4xl text-[#ffd60a]">{i + 1}</span>
          <Avatar room={room} id={id} size="md" />
          <div className="relative h-12 flex-1 overflow-hidden rounded-xl bg-white/10">
            <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(4, (Math.max(0, s) / max) * 100)}%` }} transition={{ delay: 0.3 + i * 0.12, duration: 0.8 }} className={`h-full ${i === 0 ? 'bg-gradient-to-r from-[#ffd60a] to-[#ff4fd8]' : 'bg-gradient-to-r from-[#7b2cbf] to-[#ff4fd8]'}`} />
            <span className="absolute inset-y-0 left-4 flex items-center text-xl font-black">{nameOf(room, id)}</span>
            <span className="absolute inset-y-0 right-4 flex items-center text-xl font-black">{aura(s)}</span>
          </div>
        </motion.div>
      ))}
      {next && <div className="mt-3 text-center text-xl font-black text-white/70">Als Nächstes: {next.name} – {next.title} (×{next.mult})</div>}
    </div>
  );
}
