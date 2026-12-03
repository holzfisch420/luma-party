import { motion } from 'framer-motion';
import { Check, Tv } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { haptics } from '../../../../app/haptics';
import { useSecondsLeft } from '../../../../app/session/hooks';
import { PlayerAvatar } from '../../../../components/lobby/PlayerAvatar';
import type { PlayerViewProps } from '../../../game-types';
import type { WessenPrivateState, WessenPublicState } from '../../types';
import { COLORS } from '../shared';

type Props = PlayerViewProps<WessenPublicState, WessenPrivateState>;

/** Handy: auf die Person tippen, der das Foto gehört */
export function WessenController({ room, me, state, sendAction }: Props) {
  const pub = state.public;
  const priv = state.private;
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const own = !!priv?.ownPhoto;
  const vote = priv?.vote ?? null;
  const reveal = pub.phase === 'reveal' ? pub.reveal : null;
  const gained = reveal?.gained[me.id] ?? 0;
  const candidates = pub.candidates.filter((id) => id !== me.id).map((id) => room.players.find((p) => p.id === id)).filter((p) => !!p);

  // kurzes Brummen bei der Auflösung
  const lastReveal = useRef<number | null>(null);
  useEffect(() => {
    if (!reveal || lastReveal.current === pub.round) return;
    lastReveal.current = pub.round;
    if (reveal.votes[me.id]) haptics.play(reveal.votes[me.id] === reveal.ownerId ? 'success' : 'error');
  }, [reveal, pub.round, me.id]);

  const owner = reveal ? room.players.find((p) => p.id === reveal.ownerId) : null;

  return (
    <div className="fixed inset-0 flex touch-manipulation flex-col overflow-hidden text-[#fee2e2] safe-pt" style={{ background: `radial-gradient(ellipse at 50% 0%, #6b0f0f, ${COLORS.bg} 70%)` }}>
      <header className="flex items-center justify-between px-5 pt-14 text-sm font-black">
        <span className="rounded-full bg-white/10 px-3 py-1">
          Foto {pub.round}/{pub.totalRounds}
        </span>
        <span className="rounded-full bg-[#b91c1c] px-3 py-1 tabular-nums">{pub.scores[me.id] ?? 0} Pkt.</span>
      </header>

      <main className="flex min-h-0 flex-1 flex-col justify-center px-5 pb-8">
        {pub.phase === 'intro' && (
          <Center>
            <Tv className="size-14 opacity-80" />
            <div className="mt-3 text-3xl font-black">Schau zum Fernseher!</div>
            <div className="mt-1 font-bold text-white/70">Das nächste Foto wird entwickelt …</div>
          </Center>
        )}

        {pub.phase === 'guess' && own && (
          <Center>
            <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} className="grid size-28 place-items-center rounded-full bg-[#b91c1c] text-6xl">
              😐
            </motion.div>
            <div className="mt-4 text-3xl font-black">Dein Foto!</div>
            <div className="mt-1 font-bold text-white/70">Pokerface – für jede Person, die falsch tippt, bekommst du Punkte.</div>
          </Center>
        )}

        {pub.phase === 'guess' && !own && (
          <div className="flex min-h-0 flex-col">
            <div className="mb-3 text-center text-xl font-black">
              {vote ? 'Getippt – mal sehen …' : 'Wessen Foto ist das?'} <span className="tabular-nums text-white/60">· {secs}s</span>
            </div>
            <div className="grid min-h-0 grid-cols-2 gap-3 overflow-y-auto pb-2">
              {candidates.map((p) => {
                const picked = vote === p.id;
                return (
                  <motion.button
                    key={p.id}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    disabled={!!vote}
                    onClick={() => {
                      haptics.play('light');
                      sendAction('vote', { target: p.id });
                    }}
                    className="relative flex flex-col items-center gap-2 rounded-3xl border-2 px-2 py-4 transition"
                    style={{
                      background: picked ? '#b91c1c' : 'rgba(255,255,255,0.06)',
                      borderColor: picked ? '#fecaca' : 'rgba(254,202,202,0.25)',
                      opacity: vote && !picked ? 0.4 : 1,
                    }}
                  >
                    <span className="size-16">
                      <PlayerAvatar name={p.name} color={p.avatarColor} avatar={p.avatar} size="fill" dimmed={!p.isConnected} />
                    </span>
                    <span className="max-w-full truncate text-lg font-black">{p.name}</span>
                    {picked && (
                      <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-white text-[#b91c1c]">
                        <Check className="size-5" strokeWidth={4} />
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {reveal && (
          <Center>
            {own ? (
              <>
                <div className="text-6xl">📸</div>
                <div className="mt-3 text-3xl font-black">{gained ? `${gained / 25} getäuscht!` : 'Alle haben dich erkannt'}</div>
                <div className="mt-1 text-xl font-black" style={{ color: COLORS.amber }}>
                  +{gained} Punkte
                </div>
              </>
            ) : reveal.votes[me.id] === reveal.ownerId ? (
              <>
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="grid size-24 place-items-center rounded-full" style={{ background: COLORS.amber }}>
                  <Check className="size-14 text-[#7f1d1d]" strokeWidth={4} />
                </motion.div>
                <div className="mt-3 text-3xl font-black">Richtig!</div>
                <div className="mt-1 text-xl font-black" style={{ color: COLORS.amber }}>
                  +{gained} Punkte
                </div>
              </>
            ) : (
              <>
                <div className="text-6xl">{reveal.votes[me.id] ? '🙈' : '⏰'}</div>
                <div className="mt-3 text-3xl font-black">{reveal.votes[me.id] ? 'Daneben!' : 'Zu spät!'}</div>
                <div className="mt-1 font-bold text-white/70">Es war das Foto von {owner?.name ?? '?'}.</div>
              </>
            )}
          </Center>
        )}
      </main>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col items-center text-center">{children}</div>;
}
