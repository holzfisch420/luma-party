import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { haptics } from '../../../../app/haptics';
import { useSecondsLeft } from '../../../../app/session/hooks';
import { useSession } from '../../../../app/session/session-store';
import type { PlayerViewProps } from '../../../game-types';
import { CAR_COLORS, CAR_NAMES, ITEM_INFO } from '../../game-config';
import type { ItemKind, RallyePrivate, RallyePublic } from '../../types';

const ROLL: ItemKind[] = ['nitro', 'oil', 'rocket', 'shield', 'shock'];

/** Extra-Knopf mit Auswürfel-Animation */
function ItemButton({ item, rollUntil, onUse }: { item: ItemKind | null; rollUntil: number | null; onUse: () => void }) {
  const offset = useSession((s) => s.clockOffset);
  const [, tick] = useState(0);
  const rolling = rollUntil !== null && rollUntil > Date.now() + offset;
  useEffect(() => {
    if (!rolling) return;
    const id = setInterval(() => tick((n) => n + 1), 70);
    return () => clearInterval(id);
  }, [rolling]);
  const shown = rolling ? ROLL[Math.floor(Date.now() / 70) % ROLL.length]! : item;
  const info = shown ? ITEM_INFO[shown] : null;
  const ready = !!item && !rolling;
  return (
    <button
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (ready) onUse();
      }}
      className="pointer-events-auto relative grid size-28 place-items-center rounded-full border-4 shadow-2xl transition-transform active:scale-90"
      style={{
        background: info ? `radial-gradient(circle at 35% 30%, #ffffff55, ${info.color})` : 'rgba(20,22,32,0.92)',
        borderColor: ready ? '#ffffff' : 'rgba(255,255,255,0.18)',
        boxShadow: ready ? `0 0 40px ${info!.color}, 0 0 0 6px rgba(0,0,0,0.35)` : '0 0 0 6px rgba(0,0,0,0.35)',
      }}
      aria-label={info ? `Extra einsetzen: ${info.name}` : 'Kein Extra'}
    >
      {info ? (
        <motion.span key={rolling ? 'roll' : shown} initial={{ scale: rolling ? 1 : 1.8 }} animate={{ scale: 1 }} className="text-5xl drop-shadow">
          {info.emoji}
        </motion.span>
      ) : (
        <span className="text-4xl font-black text-white/25">?</span>
      )}
      {ready && <span className="absolute -bottom-7 whitespace-nowrap rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-black">{info!.name} · tippen</span>}
      {ready && <motion.span className="absolute inset-0 rounded-full border-4 border-white" animate={{ scale: [1, 1.35], opacity: [0.8, 0] }} transition={{ repeat: Infinity, duration: 0.9 }} />}
    </button>
  );
}

/**
 * Handy-Steuerung: linke Hälfte = links, rechte Hälfte = rechts, beide zusammen = bremsen / rückwärts.
 * Gas gibt das Auto von selbst. Mehrere Finger gleichzeitig werden unterstützt.
 */
export function RallyeController({ state, sendAction }: PlayerViewProps<RallyePublic, RallyePrivate>) {
  const pub = state.public;
  const priv = state.private;
  const slot = priv?.slot ?? 0;
  const color = CAR_COLORS[slot % CAR_COLORS.length]!;
  const pointers = useRef(new Map<number, 'l' | 'r'>());
  const keys = useRef({ l: false, r: false });
  const [held, setHeld] = useState({ l: false, r: false });
  const sent = useRef({ l: false, r: false, at: 0 });
  const secs = useSecondsLeft(pub.phase === 'countdown' ? pub.phaseEndsAt : null);

  const push = useCallback(
    (force = false) => {
      const ps = [...pointers.current.values()];
      const l = ps.includes('l') || keys.current.l;
      const r = ps.includes('r') || keys.current.r;
      setHeld((h) => (h.l === l && h.r === r ? h : { l, r }));
      const s = sent.current;
      if (!force && s.l === l && s.r === r) return;
      sendAction('input', { l, r });
      sent.current = { l, r, at: performance.now() };
    },
    [sendAction],
  );

  // Lebenszeichen, falls ein Paket verloren geht
  useEffect(() => {
    const id = setInterval(() => {
      if (performance.now() - sent.current.at > 400) push(true);
    }, 400);
    return () => clearInterval(id);
  }, [push]);

  // Tastatur (zum Testen am Computer)
  useEffect(() => {
    const set = (e: KeyboardEvent, on: boolean) => {
      if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') && on) {
        sendAction('item');
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.current.l = on;
      else if (e.key === 'ArrowRight' || e.key === 'd') keys.current.r = on;
      else if (e.key === 'ArrowDown' || e.key === 's') keys.current.l = keys.current.r = on;
      else return;
      push();
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [push, sendAction]);

  // Haptik bei Rundenwechsel und Ziel
  const lastLap = useRef(priv?.lap ?? 1);
  useEffect(() => {
    if (!priv) return;
    if (priv.lap > lastLap.current) haptics.play('success');
    lastLap.current = priv.lap;
  }, [priv?.lap]);
  useEffect(() => {
    if (priv?.finished) haptics.play('success');
  }, [priv?.finished]);
  // Haptik bei Extras
  const lastItem = useRef<ItemKind | null>(null);
  useEffect(() => {
    if (priv?.item && !lastItem.current) haptics.play('double');
    lastItem.current = priv?.item ?? null;
  }, [priv?.item]);
  useEffect(() => {
    if (priv?.spin) haptics.play('error');
  }, [priv?.spin]);
  useEffect(() => {
    if (priv?.out) haptics.play('heavy');
    if (priv?.danger) haptics.play('double');
  }, [priv?.out, priv?.danger]);
  const useItem = useCallback(() => {
    sendAction('item');
    haptics.play('heavy');
  }, [sendAction]);
  // nach oben wischen = Extra einsetzen
  const swipe = useRef(new Map<number, { y: number; at: number; done: boolean }>());

  useEffect(() => {
    if (pub.phase === 'race') haptics.play('heavy');
    if (pub.phase === 'countdown' && secs > 0) haptics.play('light');
  }, [pub.phase, secs]);

  const side = (e: React.PointerEvent<HTMLDivElement>): 'l' | 'r' => {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientX - rect.left < rect.width / 2 ? 'l' : 'r';
  };
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* egal */
    }
    pointers.current.set(e.pointerId, side(e));
    swipe.current.set(e.pointerId, { y: e.clientY, at: performance.now(), done: false });
    haptics.play('light');
    push();
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    const sw = swipe.current.get(e.pointerId);
    if (sw && !sw.done && sw.y - e.clientY > 70 && performance.now() - sw.at < 500) {
      sw.done = true;
      if (priv?.item) useItem();
    }
    const s = side(e);
    if (pointers.current.get(e.pointerId) !== s) {
      pointers.current.set(e.pointerId, s);
      push();
    }
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    swipe.current.delete(e.pointerId);
    push();
  };

  if (!priv || !priv.inRace) {
    return (
      <div className="grid h-dvh place-items-center bg-[#11131c] p-6 text-center font-sans text-white">
        <div>
          <div className="text-5xl">🏁</div>
          <div className="mt-3 text-2xl font-black">Du schaust zu</div>
          <p className="mt-2 font-bold text-white/60">Beim nächsten Rennen fährst du mit.</p>
        </div>
      </div>
    );
  }

  const braking = held.l && held.r;
  const me = pub.racers.find((r) => r.slot === slot);
  const status =
    pub.phase === 'intro'
      ? 'Gleich geht’s los'
      : pub.phase === 'countdown'
        ? secs > 0
          ? `${secs} …`
          : 'LOS!'
        : pub.phase === 'results'
          ? me?.finished || me?.out
            ? `Platz ${me.place} · +${me.gained} Punkte`
            : 'Rennen vorbei'
          : priv.out
            ? `💥 K.O. – Platz ${priv.place}`
            : priv.finished
              ? pub.mode === 'ko'
                ? '🏆 Letzte/r übrig!'
                : `Im Ziel! Platz ${priv.place}`
              : pub.mode === 'ko'
                ? `Platz ${priv.place}/${priv.racers}${priv.danger ? ' · LETZTE/R!' : ''}`
                : `Platz ${priv.place}/${priv.racers} · Runde ${priv.lap}/${priv.laps}`;

  return (
    <div className="relative flex h-dvh select-none flex-col overflow-hidden bg-[#11131c] font-sans text-white" style={{ touchAction: 'none' }}>
      {/* Kopf */}
      <div className={`px-4 pb-2 pt-[max(2.4rem,env(safe-area-inset-top))] ${priv.danger ? 'animate-pulse' : ''}`} style={{ background: `linear-gradient(180deg, ${priv.danger ? '#ff2e2e' : color}${priv.danger ? 'cc' : '55'}, transparent)` }}>
        <div className="flex items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl shadow-lg" style={{ background: color }}>
            <svg viewBox="-30 -18 60 36" className="w-9">
              <rect x="-24" y="-13" width="48" height="26" rx="9" fill="#fff" fillOpacity="0.25" />
              <rect x="3" y="-10" width="10" height="20" rx="4" fill="#1b2a41" />
            </svg>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-black uppercase tracking-widest text-white/60">Auto {CAR_NAMES[slot % 8]}</div>
            <motion.div key={status} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-lg font-black leading-tight">
              {status}
            </motion.div>
          </div>
          <button
            onClick={() => {
              sendAction('respawn');
              haptics.play('medium');
            }}
            disabled={pub.phase !== 'race' || priv.finished}
            className="flex shrink-0 flex-col items-center rounded-xl bg-white/12 px-3 py-1.5 text-[10px] font-black active:scale-95 disabled:opacity-30"
            aria-label="Zurück auf die Strecke"
          >
            <RotateCcw className="size-5" /> Zurück
          </button>
        </div>
      </div>

      {/* Steuerflächen */}
      <div className="relative flex flex-1 gap-2 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp} onContextMenu={(e) => e.preventDefault()}>
        {(['l', 'r'] as const).map((k) => {
          const on = held[k];
          const Icon = k === 'l' ? ChevronLeft : ChevronRight;
          return (
            <div key={k} data-side={k} className="relative flex flex-1 flex-col items-center justify-center rounded-[1.6rem] transition-colors" style={{ background: on ? (braking ? '#ff4d6d' : color) : 'rgba(255,255,255,0.07)', boxShadow: on ? `0 0 40px ${braking ? '#ff4d6d' : color}88 inset` : 'none' }}>
              <motion.div animate={{ scale: on ? 0.88 : 1, x: on ? (k === 'l' ? -8 : 8) : 0 }}>
                <Icon className="size-28" strokeWidth={3} />
              </motion.div>
              <div className="mt-1 text-lg font-black uppercase tracking-widest text-white/70">{k === 'l' ? 'Links' : 'Rechts'}</div>
            </div>
          );
        })}
        <div className="pointer-events-none absolute inset-x-0 bottom-6 text-center text-sm font-black text-white/45">{braking ? 'BREMSE' : priv.items ? 'Beide = bremsen · nach oben wischen = Extra' : 'Beide zusammen = bremsen / rückwärts'}</div>
        {priv.items && (
          <div className="pointer-events-none absolute inset-x-0 top-[18%] flex justify-center">
            <ItemButton item={priv.item} rollUntil={priv.itemRollUntil} onUse={useItem} />
          </div>
        )}
        {priv.out && pub.phase === 'race' && (
          <div className="pointer-events-none absolute inset-2 grid place-items-center rounded-[1.6rem] bg-[#0b0c12]/95 text-center">
            <div>
              <div className="text-7xl">💥</div>
              <div className="mt-2 text-3xl font-black">Rausgeflogen!</div>
              <div className="mt-1 font-bold text-white/60">Schau zum Fernseher – Platz {priv.place}</div>
            </div>
          </div>
        )}
        {priv.spin && (
          <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1, rotate: [0, 360] }} transition={{ rotate: { repeat: Infinity, duration: 0.6, ease: 'linear' } }} className="pointer-events-none absolute left-1/2 top-1/2 -ml-10 -mt-10 text-[80px]">
            💫
          </motion.div>
        )}
      </div>
    </div>
  );
}
