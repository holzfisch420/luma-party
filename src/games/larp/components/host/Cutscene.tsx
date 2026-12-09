import { AnimatePresence, motion } from 'framer-motion';
import { Heart, MessageCircle, Share2, Bookmark } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { RoomSnapshot } from '../../../../shared/types/room';
import { ROUNDS } from '../../game-config';
import type { CutsceneKind } from '../../types';
import { Avatar, LARP, MeisterLarp, nameOf, RingLight } from '../shared';

/** Kommentare, die während der Cutscene durchrauschen */
const COMMENTS = [
  '+1000 Aura 🔥',
  'bro is larping 💀',
  'no cap, das glaub ich',
  'Meister Larp diff',
  'Pappkrone > echte Krone 👑',
  'Aura-Farming 📈',
  'er larpt seit 1347',
  'W Larp',
  'ich glaub ALLES 😭',
  'real?? 🤨',
  'Larpmaxxing erreicht',
  'Mittelalter-Core 🗡️',
  'sigma Ritter',
  'das Schwert ist aus Schaumstoff 💀',
  'Main-Character-Energy',
  'L Larp ehrlich',
  'Lore-Drop incoming',
  'POV: du glaubst ihm',
  'wer hat ihm die Krone gegeben',
  'Kuhglocke goes hard 🔔',
];
const HANDLES = ['@burgfräulein99', '@sir.scrollalot', '@aura.farmer', '@pappkrone', '@ritter_rizz', '@lute.boy', '@nocap.knight', '@schaumschwert'];

export function cutsceneLine(kind: CutsceneKind, round: number, winners: string[]): string {
  if (kind === 'welcome')
    return 'Seid gegrüßt, edle Larper! Ich bin Meister Larp, Großmeister der Pappkrone. Ich zeige euch wahre Fakten mit einer Lücke. Ihr larpt eine Antwort, die echt klingt. Wer die Wahrheit findet, farmt Aura. Wer andere reinlegt, farmt Aura. Und wer auf meine Larps reinfällt, verliert Aura. No cap.';
  if (kind === 'round')
    return round >= 2
      ? 'Das Finale! Der Endboss-Larp. Eine einzige Frage, dreifache Aura. Wer jetzt nicht larpt, larpt nie.'
      : 'Runde zwei: Doppelte Aura! Ab jetzt wird nicht mehr gelarpt. Ab jetzt wird gelarpmaxxt.';
  const names = winners.length > 1 ? `${winners.slice(0, -1).join(', ')} und ${winners.at(-1)}` : (winners[0] ?? 'Niemand');
  return winners.length > 1
    ? `Unentschieden! ${names} sind die ultimativen Larpmaxxer. Aura: unermesslich. Alle anderen: bro hat nur gelarpt.`
    : `${names} ist der ultimative Larpmaxxer! Aura: unermesslich. Alle anderen: bro hat nur gelarpt.`;
}

/** Wort-für-Wort-Untertitel wie bei TikTok: kurze Häppchen, aktuelles Wort gelb */
function Captions({ text, startedAt }: { text: string; startedAt: number }) {
  const words = useMemo(() => text.split(/\s+/), [text]);
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    const id = setInterval(() => setI(Math.min(words.length - 1, Math.floor((Date.now() - startedAt) / 380))), 60);
    return () => clearInterval(id);
  }, [words, startedAt]);
  const chunk = Math.floor(i / 4) * 4;
  return (
    <div className="flex min-h-[5.5em] flex-wrap content-start justify-center gap-x-[0.3em] px-4 text-center font-bangers text-[3.1vh] leading-[1.15] tracking-wide text-white [text-shadow:0_3px_0_#000,0_0_12px_#000]">
      {words.slice(chunk, chunk + 4).map((w, k) => (
        <motion.span key={`${chunk}-${k}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: chunk + k === i ? 1.15 : 1, opacity: chunk + k <= i ? 1 : 0.35 }} className={chunk + k === i ? 'text-[#ffd60a]' : ''}>
          {w}
        </motion.span>
      ))}
    </div>
  );
}

/** Kommentarspalte: neue Kommentare schieben sich von unten rein */
function CommentFeed() {
  const [items, setItems] = useState<{ id: number; text: string; who: string }[]>([]);
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      n++;
      setItems((xs) => [...xs.slice(-3), { id: n, text: COMMENTS[(n * 7) % COMMENTS.length]!, who: HANDLES[(n * 3) % HANDLES.length]! }]);
    }, 900);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex h-[19vh] flex-col justify-end gap-1 overflow-hidden px-3">
      <AnimatePresence initial={false} mode="popLayout">
        {items.map((c) => (
          <motion.div key={c.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-fit max-w-full rounded-2xl bg-black/35 px-3 py-1 text-[1.6vh] font-bold leading-tight text-white">
            <span className="text-white/60">{c.who}</span> {c.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function SideCounter({ icon, start }: { icon: React.ReactNode; start: number }) {
  const [n, setN] = useState(start);
  useEffect(() => {
    const id = setInterval(() => setN((x) => x + Math.floor(Math.random() * 900 + 100)), 400);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex flex-col items-center gap-0.5 text-white">
      <div className="grid size-[5vh] place-items-center rounded-full bg-black/30">{icon}</div>
      <span className="text-[1.4vh] font-black">{n >= 1000 ? `${(n / 1000).toFixed(1)}K` : n}</span>
    </div>
  );
}

/** Konfetti aus Pappkronen-Schnipseln */
function Confetti() {
  const bits = useMemo(() => Array.from({ length: 60 }, (_, i) => ({ i, x: Math.random() * 100, d: Math.random() * 2, c: [LARP.gold, LARP.pink, LARP.cyan, '#80ffdb', LARP.cardboard][i % 5]! })), []);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {bits.map((b) => (
        <motion.span
          key={b.i}
          className="absolute top-0 h-3 w-2 rounded-sm"
          style={{ left: `${b.x}%`, background: b.c }}
          initial={{ y: -40, rotate: 0 }}
          animate={{ y: '110vh', rotate: 720 }}
          transition={{ duration: 3 + b.d, delay: b.d, repeat: Infinity, ease: 'linear' }}
        />
      ))}
    </div>
  );
}

/**
 * Cutscene im Hochformat-Video-Look: Meister Larp „streamt“ vor dem Ringlicht,
 * Untertitel Wort für Wort, Kommentare rauschen, links/rechts die großen Titel.
 */
export function Cutscene({ room, kind, round, winners, skip, activeCount }: { room: RoomSnapshot; kind: CutsceneKind; round: number; winners: string[]; skip: number; activeCount: number }) {
  const line = cutsceneLine(
    kind,
    round,
    winners.map((w) => nameOf(room, w)),
  );
  const [startedAt] = useState(() => Date.now());
  const info = ROUNDS[Math.min(round, ROUNDS.length - 1)]!;
  const left = kind === 'welcome' ? 'Willkommen' : kind === 'finale' ? 'Krönung' : info.name;
  const right = kind === 'welcome' ? 'Runde 1 · ×1 Aura' : kind === 'finale' ? 'Ultimativer Larpmaxxer' : `${info.title} · ×${info.mult} Aura`;
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0b0414]">
      {/* Neonnebel im Hintergrund */}
      <motion.div className="absolute -left-1/4 top-0 size-[70vw] rounded-full bg-[#7b2cbf] opacity-40 blur-[120px]" animate={{ x: [0, 80, 0], y: [0, 40, 0] }} transition={{ duration: 8, repeat: Infinity }} />
      <motion.div className="absolute -right-1/4 bottom-0 size-[60vw] rounded-full bg-[#ff4fd8] opacity-30 blur-[120px]" animate={{ x: [0, -60, 0] }} transition={{ duration: 7, repeat: Infinity }} />
      {kind === 'finale' && <Confetti />}

      {/* große Titel links und rechts */}
      <div className="absolute inset-y-0 left-0 flex w-[calc(50%-27vh)] flex-col items-center justify-center gap-4 px-6 text-center">
        <motion.div initial={{ x: -300, opacity: 0, skewX: -20 }} animate={{ x: 0, opacity: 1, skewX: -8 }} transition={{ type: 'spring', stiffness: 160, damping: 14, delay: 0.4 }} className="max-w-full break-words font-bangers text-[min(7vw,calc((50vw-27vh)/6))] leading-none text-white [text-shadow:6px_6px_0_#ff4fd8,-3px_-3px_0_#4cc9f0]">
          {left}
        </motion.div>
        {kind === 'welcome' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} className="font-mystery text-[2vw] font-bold text-[#ffd60a]">
            Larpmaxxer
          </motion.div>
        )}
      </div>
      <div className="absolute inset-y-0 right-0 flex w-[calc(50%-27vh)] flex-col items-center justify-center gap-4 px-6 text-center">
        <motion.div initial={{ x: 300, opacity: 0, rotate: 8 }} animate={{ x: 0, opacity: 1, rotate: 3 }} transition={{ type: 'spring', stiffness: 160, damping: 14, delay: 0.8 }} className="rounded-2xl border-4 border-[#ffd60a] bg-[#ffd60a]/10 px-6 py-4 font-bangers text-[3.4vw] leading-none text-[#ffd60a] shadow-[0_0_40px_#ffd60a66]">
          {right}
        </motion.div>
        {kind === 'welcome' && (
          <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }} className="space-y-2 text-left text-[1.4vw] font-black text-white/90">
            <li>✅ Wahrheit gefunden: <span className="text-[#80ffdb]">+1000</span></li>
            <li>🎭 Wer auf dich reinfällt: <span className="text-[#80ffdb]">+500</span></li>
            <li>👑 Meister-Larp geglaubt: <span className="text-[#ff6b6b]">−500</span></li>
            <li>💜 W für deinen Larp: <span className="text-[#80ffdb]">+100</span></li>
          </motion.ul>
        )}
      </div>

      {/* das „Video“ */}
      <motion.div
        initial={{ scale: 0.6, opacity: 0, rotate: -6 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 140, damping: 15 }}
        className="absolute left-1/2 top-1/2 h-[94vh] w-[53vh] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[3.2vh] border-[0.8vh] border-black bg-gradient-to-b from-[#3c096c] via-[#5a189a] to-[#240046] shadow-[0_30px_80px_#000c]"
      >
        {/* Kopfzeile */}
        <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-4 pt-4">
          <span className="rounded-md bg-[#ff0050] px-2 py-0.5 text-[1.5vh] font-black text-white">LIVE</span>
          <span className="rounded-md bg-black/40 px-2 py-0.5 text-[1.5vh] font-black text-white">👁 {(12.4 + round * 7.3).toFixed(1)}K</span>
          <span className="ml-auto text-[1.7vh] font-black text-white">@meister.larp ✔</span>
        </div>
        {/* Meister Larp vor dem Ringlicht – leichter Kamerazoom */}
        <motion.div className={`absolute inset-x-0 flex justify-center ${kind === 'finale' ? 'top-[31vh]' : 'top-[9vh]'}`} animate={{ scale: [1, 1.06, 1], rotate: [0, 0.8, 0] }} transition={{ duration: 3.6, repeat: Infinity }}>
          {kind !== 'finale' && <RingLight className="absolute top-[2vh] size-[36vh]" />}
          <MeisterLarp mood={kind === 'finale' ? 'hype' : 'talk'} className={`relative ${kind === 'finale' ? 'h-[22vh]' : 'h-[42vh]'}`} />
        </motion.div>
        {/* Krönung: Sieger mit Pappkrone */}
        {kind === 'finale' && (
          <div className="absolute inset-x-0 top-[10vh] flex justify-center gap-4">
            {winners.map((w, i) => (
              <motion.div key={w} initial={{ y: 400, scale: 0 }} animate={{ y: 0, scale: 1 }} transition={{ delay: 1.2 + i * 0.3, type: 'spring', stiffness: 180, damping: 12 }} className="relative flex flex-col items-center">
                <motion.span initial={{ y: -300, rotate: -40 }} animate={{ y: 0, rotate: -8 }} transition={{ delay: 2.4 + i * 0.3, type: 'spring', stiffness: 200, damping: 10 }} className="absolute -top-[6vh] z-10 text-[8vh]">
                  👑
                </motion.span>
                <div className="rounded-full bg-[#ffd60a] p-2 shadow-[0_0_60px_#ffd60acc]">
                  <Avatar room={room} id={w} size="xl" />
                </div>
                <span className="mt-2 rounded-full bg-black/60 px-4 py-1 font-bangers text-[3vh] text-[#ffd60a]">{nameOf(room, w)}</span>
              </motion.div>
            ))}
          </div>
        )}
        {/* rechte Leiste wie in der App */}
        <div className="absolute bottom-[26vh] right-3 z-10 flex flex-col gap-3">
          <SideCounter icon={<Heart className="size-[2.6vh] fill-[#ff0050] text-[#ff0050]" />} start={48200} />
          <SideCounter icon={<MessageCircle className="size-[2.6vh]" />} start={3100} />
          <SideCounter icon={<Bookmark className="size-[2.6vh]" />} start={900} />
          <SideCounter icon={<Share2 className="size-[2.6vh]" />} start={1200} />
        </div>
        {/* unten: Untertitel und Kommentare */}
        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent pb-4 pt-10">
          <Captions text={line} startedAt={startedAt} />
          <CommentFeed />
          <div className="px-4 text-[1.5vh] font-bold text-white/80">♫ Mittelalter-Phonk – Meister Larp (Original-Sound)</div>
        </div>
      </motion.div>

      {skip > 0 && kind !== 'finale' && (
        <div className="absolute bottom-4 right-6 rounded-full bg-white/10 px-4 py-1.5 text-lg font-black text-white/80">
          Überspringen: {skip}/{Math.max(1, Math.ceil(activeCount / 2))}
        </div>
      )}
    </div>
  );
}
