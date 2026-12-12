import { motion } from 'framer-motion';
import { Check, Heart, Tv } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { haptics } from '../../../../app/haptics';
import { useSecondsLeft } from '../../../../app/session/hooks';
import type { PlayerViewProps } from '../../../game-types';
import { CHARACTERS, getCharacter, MOVES, WEAPONS } from '../../characters';
import type { AimMode, WurfPublicState } from '../../types';
import { nameOf, Portrait } from '../shared';

type Props = PlayerViewProps<WurfPublicState, null>;

/** Handy: Charakter wählen, dann mit dem Joystick zielen und loslassen zum Werfen. */
export function WurfController({ room, me, state, sendAction }: Props) {
  const pub = state.public;
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const myTurn = pub.phase === 'aim' && pub.turn === me.id;
  const f = pub.fighters[me.id];
  const charId = pub.picks[me.id];

  // Haptik, wenn man dran ist
  const was = useRef(false);
  useEffect(() => {
    if (myTurn && !was.current) haptics.play('double');
    was.current = myTurn;
  }, [myTurn]);

  if (pub.phase === 'select') return <Select pub={pub} me={me.id} secs={secs} sendAction={sendAction} />;

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-gradient-to-b from-[#219ebc] to-[#023047] text-white">
      <header className="flex items-center justify-between px-4 pt-3 safe-pt">
        <span className="font-bangers text-2xl tracking-wide [text-shadow:3px_3px_0_#fb8500]">WURFGEWITTER</span>
        <span className="flex items-center gap-2 text-sm font-black">
          {f && (
            <span className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 ${f.alive ? 'bg-black/30' : 'bg-[#e63946]'}`}>
              <Heart className="size-4 fill-current text-[#ef476f]" /> {f.alive ? f.hp : 'raus'}
            </span>
          )}
          <span className="text-[#ffb703]">{pub.scores[me.id] ?? 0} P.</span>
        </span>
      </header>
      {myTurn && charId ? (
        <Joystick key={`${pub.round}-${pub.phaseEndsAt}`} charId={charId} secs={secs} moveUsed={pub.moveUsed.includes(me.id)} sendAction={sendAction} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          {charId && <Portrait charId={charId} animate={pub.phase === 'aim' || pub.phase === 'shot'} className="h-44 w-36" />}
          {pub.phase === 'roundEnd' ? (
            <div className="text-3xl font-black">{pub.roundWinner === me.id ? 'Du gewinnst die Runde! 🏆' : pub.roundWinner ? `${nameOf(room, pub.roundWinner)} gewinnt die Runde` : 'Unentschieden!'}</div>
          ) : !f ? (
            <div className="text-2xl font-black">Du schaust diese Runde zu</div>
          ) : !f.alive ? (
            <div className="text-2xl font-black">Du bist raus – schau zu, wer gewinnt!</div>
          ) : f.frozen ? (
            <div className="text-2xl font-black">🧊 Eingefroren – du setzt einmal aus</div>
          ) : pub.phase === 'aim' && pub.turn ? (
            <div className="text-2xl font-black">{nameOf(room, pub.turn)} zielt …</div>
          ) : pub.phase === 'intro' ? (
            <div className="text-2xl font-black">Runde {pub.round} beginnt!</div>
          ) : null}
          <div className="flex items-center gap-2 text-base font-bold text-white/75">
            <Tv className="size-5 text-[#ffb703]" /> Schau zum Fernseher
          </div>
        </div>
      )}
    </div>
  );
}

function Select({ pub, me, secs, sendAction }: { pub: WurfPublicState; me: string; secs: number; sendAction: Props['sendAction'] }) {
  const mine = pub.picks[me];
  const ready = pub.ready.includes(me);
  return (
    <div className="fixed inset-0 flex flex-col bg-gradient-to-b from-[#219ebc] to-[#023047] text-white">
      <header className="flex items-center justify-between px-4 pb-2 pt-3 safe-pt">
        <span className="font-bangers text-2xl tracking-wide [text-shadow:3px_3px_0_#fb8500]">Wähle deinen Kämpfer</span>
        <span className={`rounded-full px-2.5 py-0.5 text-sm font-black tabular-nums ${secs <= 10 ? 'bg-[#e63946]' : 'bg-black/30'}`}>{secs}s</span>
      </header>
      <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2.5 overflow-y-auto px-3 pb-3">
        {CHARACTERS.map((c) => {
          const active = mine === c.id;
          const w = WEAPONS[c.weapon];
          return (
            <button
              key={c.id}
              disabled={ready}
              onClick={() => {
                haptics.play('light');
                sendAction('pick', { charId: c.id });
              }}
              className={`flex flex-col items-center rounded-2xl border-[3px] px-2 pb-2 pt-1 text-center transition ${active ? 'border-[#ffb703] bg-[#ffb703]/25' : 'border-white/10 bg-white/10'} disabled:opacity-60`}
            >
              <Portrait charId={c.id} animate={active} className="h-24 w-20" />
              <span className="text-sm font-black leading-tight">{c.name}</span>
              <span className="text-[11px] font-bold text-white/70">
                {w.icon} {w.name}
              </span>
              <span className="text-[11px] font-bold text-[#8ecae6]">
                {MOVES[c.move].icon} {MOVES[c.move].name}
              </span>
              {active && (
                <span className="mt-1 text-[11px] font-bold leading-snug text-white/85">
                  {w.desc}
                  <br />
                  <span className="text-[#8ecae6]">{MOVES[c.move].desc}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="px-4 pb-4 pt-2 safe-pb">
        <button
          disabled={!mine}
          onClick={() => {
            haptics.play(ready ? 'light' : 'success');
            sendAction('ready', { ready: !ready });
          }}
          className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl text-xl font-black shadow-[0_5px_0_rgba(0,0,0,0.3)] transition active:translate-y-1 disabled:opacity-50 ${ready ? 'bg-[#06d6a0] text-[#023047]' : 'bg-[#fb8500]'}`}
        >
          {ready ? (
            <>
              <Check className="size-6" strokeWidth={3} /> Bereit – tippen zum Ändern
            </>
          ) : mine ? (
            `Bereit mit ${getCharacter(mine).name}!`
          ) : (
            'Erst jemanden wählen'
          )}
        </button>
      </div>
    </div>
  );
}

/** Joystick: Richtung = Wurfrichtung, Abstand = Stärke. Loslassen wirft, zurück in die Mitte bricht ab. */
function Joystick({ charId, secs, moveUsed, sendAction }: { charId: string; secs: number; moveUsed: boolean; sendAction: Props['sendAction'] }) {
  const [mode, setMode] = useState<AimMode>('throw');
  const m = MOVES[getCharacter(charId).move];
  const isMove = mode === 'move' && !moveUsed;
  const pad = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const lastSent = useRef(0);
  const full = useRef(false);
  const w = WEAPONS[getCharacter(charId).weapon];
  const R = 120;

  const vec = (k: { x: number; y: number } | null) => {
    if (!k) return null;
    const d = Math.hypot(k.x, k.y);
    return { angle: Math.atan2(-k.y, k.x), power: Math.min(1, d / R) };
  };
  const v = vec(knob);

  const move = (e: React.PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    let x = e.clientX - (r.left + r.width / 2);
    let y = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(x, y);
    if (d > R) {
      x = (x / d) * R;
      y = (y / d) * R;
    }
    setKnob({ x, y });
    const a = vec({ x, y })!;
    if (a.power >= 0.999 && !full.current) haptics.play('tick');
    full.current = a.power >= 0.999;
    const now = performance.now();
    if (now - lastSent.current > 60) {
      lastSent.current = now;
      sendAction('aim', { ...a, mode: isMove ? 'move' : 'throw' });
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-between px-4 pb-6 pt-2 safe-pb">
      <div className="text-center">
        <div className="text-2xl font-black">Du bist dran!</div>
        <div className="text-sm font-bold text-white/80">
          noch <span className={secs <= 5 ? 'text-[#ffb703]' : ''}>{secs}s</span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-2xl bg-black/30 p-1.5">
          <button
            onClick={() => {
              haptics.play('light');
              setMode('throw');
              sendAction('aim', { angle: 0, power: 0, mode: 'throw' });
            }}
            className={`rounded-xl px-3 py-2 text-sm font-black transition ${!isMove ? 'bg-[#fb8500] shadow' : 'text-white/75'}`}
          >
            {w.icon} {w.name}
          </button>
          <button
            disabled={moveUsed}
            onClick={() => {
              haptics.play('light');
              setMode('move');
              sendAction('aim', { angle: 0, power: 0, mode: 'move' });
            }}
            className={`rounded-xl px-3 py-2 text-sm font-black transition disabled:opacity-40 ${isMove ? 'bg-[#219ebc] shadow' : 'text-white/75'}`}
          >
            {m.icon} {moveUsed ? 'verbraucht' : m.name}
          </button>
        </div>
        <p className="mt-1 max-w-xs text-xs font-bold text-white/70">{isMove ? `${m.desc} – danach darfst du noch werfen.` : w.desc}</p>
      </div>
      <div
        ref={pad}
        className="relative grid size-[300px] touch-none select-none place-items-center rounded-full border-4 border-white/25 bg-black/25"
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          haptics.play('light');
          move(e);
        }}
        onPointerMove={(e) => knob && move(e)}
        onPointerUp={() => {
          const a = v;
          setKnob(null);
          if (a && a.power >= 0.15) {
            haptics.play('heavy');
            sendAction('fire', { ...a, mode: isMove ? 'move' : 'throw' });
            if (isMove) setMode('throw');
          } else sendAction('aim', { angle: a?.angle ?? 0, power: 0, mode: isMove ? 'move' : 'throw' });
        }}
        onPointerCancel={() => setKnob(null)}
      >
        {/* Ringe für die Stärke */}
        {[0.33, 0.66, 1].map((s) => (
          <span key={s} className="pointer-events-none absolute rounded-full border-2 border-dashed border-white/15" style={{ width: R * 2 * s, height: R * 2 * s }} />
        ))}
        <span className="pointer-events-none absolute size-[30%] rounded-full border-2 border-white/10 bg-white/5" />
        {/* Richtungspfeil */}
        {v && v.power > 0.05 && (
          <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" viewBox="-150 -150 300 300">
            <line x1="0" y1="0" x2={knob!.x} y2={knob!.y} stroke={v.power >= 0.15 ? (isMove ? '#8ecae6' : '#ffb703') : '#ffffff55'} strokeWidth="8" strokeLinecap="round" />
          </svg>
        )}
        <motion.span
          className={`pointer-events-none absolute grid size-24 place-items-center rounded-full border-4 border-white text-3xl ${isMove ? 'bg-[#219ebc]' : 'bg-[#fb8500]'} shadow-[0_8px_20px_rgba(0,0,0,0.4)]`}
          animate={{ x: knob?.x ?? 0, y: knob?.y ?? 0, scale: knob ? 1.05 : 1 }}
          transition={{ type: 'tween', duration: 0.03 }}
        >
          {isMove ? m.icon : w.icon}
        </motion.span>
      </div>
      <div className="w-full max-w-xs text-center">
        <div className="mb-1 flex justify-between text-xs font-black text-white/70">
          <span>Stärke</span>
          <span>{v ? Math.round(v.power * 100) : 0}%</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-black/30">
          <div className={`h-full rounded-full ${v && v.power >= 0.999 ? 'bg-[#e63946]' : 'bg-[#ffb703]'}`} style={{ width: `${(v?.power ?? 0) * 100}%` }} />
        </div>
        <p className="mt-2 text-sm font-bold text-white/75">{knob ? (v && v.power >= 0.15 ? (isMove ? `Loslassen: ${m.name}!` : 'Loslassen zum Werfen!') : 'Zurück in der Mitte = abbrechen') : isMove ? 'Ziehen: Richtung & Weite der Bewegung' : 'Ziehen: Richtung = Wurf, weiter = stärker'}</p>
      </div>
    </div>
  );
}
