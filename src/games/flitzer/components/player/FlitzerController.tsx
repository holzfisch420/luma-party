import { motion } from 'framer-motion';
import { Check, Eraser, Pencil, RotateCcw, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { haptics } from '../../../../app/haptics';
import { useGameEvent, useSecondsLeft } from '../../../../app/session/hooks';
import type { PlayerViewProps } from '../../../game-types';
import { CANVAS, DRAW_COLORS, DRAW_LIMITS, type WheelSize } from '../../game-config';
import type { FlitzerPrivateState, FlitzerPublicState, KartDrawing, Stroke } from '../../types';
import { drawKartPreview, drawStrokes, drawWheel, wheelRadiusPx } from '../kart-render';

const WIDTHS = [5, 11];

/** Handy: Kart zeichnen, Achsen setzen; im Rennen Pedale, Nitro und Zurücksetzen. */
export function FlitzerController({ me, state, sendAction }: PlayerViewProps<FlitzerPublicState, FlitzerPrivateState>) {
  const pub = state.public;
  const priv = state.private;
  if (pub.phase === 'build') {
    if (priv?.ready) return <ReadyView me={me} pub={pub} drawing={priv.drawing} onEdit={() => sendAction('unready')} />;
    return <Workshop me={me} pub={pub} initial={priv?.drawing ?? null} sendAction={sendAction} />;
  }
  const racing = pub.racers.includes(me.id);
  if (!racing) return <Info title="Zuschauen" text="Du fährst dieses Rennen nicht mit. Schau zum Fernseher!" />;
  if (pub.phase === 'results') {
    const r = pub.results?.find((x) => x.playerId === me.id);
    return <Info title={r ? `Platz ${r.place}` : 'Rennen vorbei'} text={r ? `+${r.gained} Punkte · insgesamt ${pub.points[me.id] ?? 0}` : ''} big={r?.place === 1 ? '🏆' : '🏁'} />;
  }
  return <Pedals me={me} pub={pub} priv={priv} sendAction={sendAction} />;
}

function Info({ title, text, big }: { title: string; text: string; big?: string }) {
  return (
    <div className="fixed inset-0 grid place-items-center bg-gradient-to-b from-sky-500 to-green-700 p-6 text-center font-sans text-white safe-pt safe-pb">
      <div>
        {big && (
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-7xl">
            {big}
          </motion.div>
        )}
        <h1 className="mt-2 text-4xl font-black">{title}</h1>
        <p className="mt-2 text-lg font-bold opacity-80">{text}</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Werkstatt

type Step = 'draw' | 'axles';

function Workshop({ me, pub, initial, sendAction }: { me: PlayerViewProps['me']; pub: FlitzerPublicState; initial: KartDrawing | null; sendAction: PlayerViewProps['sendAction'] }) {
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const [strokes, setStrokes] = useState<Stroke[]>(() => initial?.strokes ?? []);
  const [axles, setAxles] = useState<[number, number][]>(() => initial?.axles ?? []);
  const [wheel, setWheel] = useState<WheelSize>(initial?.wheel ?? 'm');
  const [color, setColor] = useState(DRAW_COLORS[4]!);
  const [width, setWidth] = useState(WIDTHS[1]!);
  const [step, setStep] = useState<Step>(initial?.axles.length === 2 ? 'axles' : 'draw');
  const [eraser, setEraser] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef<Stroke | null>(null);
  const dragAxle = useRef<number | null>(null);
  const points = strokes.reduce((a, s) => a + s.p.length / 2, 0);
  const drawing: KartDrawing = { strokes, axles, wheel };

  // ---- Zeichnen auf die Leinwand
  const redraw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const s = c.width / CANVAS.w;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, CANVAS.w, CANVAS.h);
    // Boden-Hilfslinie
    ctx.strokeStyle = 'rgba(22,163,74,0.35)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 225);
    ctx.lineTo(CANVAS.w, 225);
    ctx.stroke();
    ctx.setLineDash([]);
    const all = live.current ? [...strokes, live.current] : strokes;
    if (step === 'axles') {
      const r = wheelRadiusPx({ strokes, axles, wheel });
      for (const [x, y] of axles) drawWheel(ctx, x, y, r, 0, me.avatarColor);
      drawStrokes(ctx, all);
      for (const [x, y] of axles) {
        ctx.fillStyle = '#f97316';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      drawStrokes(ctx, all, false);
      // Achsen schwach andeuten
      for (const [x, y] of axles) {
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, wheelRadiusPx({ strokes, axles, wheel }), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, [strokes, axles, wheel, step, me.avatarColor]);
  useEffect(redraw, [redraw]);

  // Vorschau an den Fernseher (gedrosselt)
  const lastSent = useRef('');
  useEffect(() => {
    const id = setInterval(() => {
      if (!strokes.length) return;
      const key = `${strokes.length}:${points}:${axles.join(',')}:${wheel}`;
      if (key === lastSent.current) return;
      lastSent.current = key;
      sendAction('draw', { drawing: { strokes, axles, wheel } });
    }, 1200);
    return () => clearInterval(id);
  }, [strokes, axles, wheel, points, sendAction]);

  const toCanvas = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * CANVAS.w;
    const y = ((e.clientY - r.top) / r.height) * CANVAS.h;
    return [Math.max(0, Math.min(CANVAS.w, x)), Math.max(0, Math.min(CANVAS.h, y))] as const;
  };

  const eraseAt = (x: number, y: number) => {
    setStrokes((ss) => ss.filter((s) => !s.p.some((_, i) => i % 2 === 0 && Math.hypot(s.p[i]! - x, s.p[i + 1]! - y) < 14)));
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const [x, y] = toCanvas(e);
    if (step === 'axles') {
      // vorhandene Achse greifen, sonst neue setzen (höchstens zwei)
      const near = axles.findIndex(([ax, ay]) => Math.hypot(ax - x, ay - y) < 30);
      if (near >= 0) dragAxle.current = near;
      else if (axles.length < 2) {
        setAxles((a) => [...a, [x, y]]);
        dragAxle.current = axles.length;
        haptics.play('light');
      } else {
        // die nähere der beiden versetzen
        const i = Math.hypot(axles[0]![0] - x, axles[0]![1] - y) < Math.hypot(axles[1]![0] - x, axles[1]![1] - y) ? 0 : 1;
        setAxles((a) => a.map((p, j) => (j === i ? [x, y] : p)));
        dragAxle.current = i;
        haptics.play('light');
      }
      return;
    }
    if (eraser) {
      eraseAt(x, y);
      return;
    }
    if (strokes.length >= DRAW_LIMITS.strokes || points >= DRAW_LIMITS.points) {
      haptics.play('error');
      return;
    }
    live.current = { c: color, w: width, p: [Math.round(x), Math.round(y)] };
    redraw();
  };
  const onMove = (e: React.PointerEvent) => {
    const [x, y] = toCanvas(e);
    if (step === 'axles') {
      const i = dragAxle.current;
      if (i !== null) setAxles((a) => a.map((p, j) => (j === i ? [x, y] : p)));
      return;
    }
    if (eraser && e.buttons) {
      eraseAt(x, y);
      return;
    }
    const s = live.current;
    if (!s) return;
    const lx = s.p[s.p.length - 2]!;
    const ly = s.p[s.p.length - 1]!;
    if (Math.hypot(x - lx, y - ly) < 4) return;
    if (points + s.p.length / 2 >= DRAW_LIMITS.points) return;
    s.p.push(Math.round(x), Math.round(y));
    redraw();
  };
  const onUp = () => {
    dragAxle.current = null;
    const s = live.current;
    live.current = null;
    if (s) setStrokes((ss) => [...ss, s]);
  };

  const finish = () => {
    if (!strokes.length || axles.length !== 2) return;
    haptics.play('success');
    sendAction('ready', { drawing });
  };

  return (
    <div className="fixed inset-0 flex select-none flex-col overflow-hidden bg-slate-900 font-sans text-white safe-pt safe-pb" style={{ touchAction: 'none' }}>
      <div className="flex items-center gap-2 px-3 py-2">
        <span className="text-lg font-black">{step === 'draw' ? '1 · Kart malen' : '2 · Achsen setzen'}</span>
        <span className="flex-1" />
        <span className={`rounded-full px-3 py-1 text-sm font-black tabular-nums ${secs <= 10 ? 'bg-orange-500' : 'bg-white/10'}`}>{secs}s</span>
      </div>
      <p className="px-3 pb-2 text-sm font-bold text-white/70">
        {step === 'draw' ? 'Von der Seite, Nase nach rechts →. Räder nicht malen, die kommen gleich.' : 'Tippe zweimal: hinten und vorne. Punkte lassen sich verschieben.'}
      </p>
      <div className="relative mx-2 overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="pointer-events-none absolute inset-0 opacity-50" style={{ backgroundImage: 'linear-gradient(#dbeafe 1px, transparent 1px), linear-gradient(90deg, #dbeafe 1px, transparent 1px)', backgroundSize: '5% 8%' }} />
        <canvas
          ref={canvasRef}
          width={CANVAS.w * 2}
          height={CANVAS.h * 2}
          className="relative block aspect-[8/5] w-full"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        />
        <span className="pointer-events-none absolute right-2 top-1 text-xs font-black text-slate-400">vorne →</span>
      </div>

      {step === 'draw' ? (
        <div className="flex flex-1 flex-col gap-3 p-3">
          <div className="flex flex-wrap justify-center gap-2">
            {DRAW_COLORS.map((c) => (
              <button
                key={c}
                aria-label={`Farbe ${c}`}
                onClick={() => {
                  setColor(c);
                  setEraser(false);
                }}
                className="size-9 rounded-full border-4 transition-transform"
                style={{ background: c, borderColor: !eraser && color === c ? '#fff' : 'rgba(255,255,255,0.15)', transform: !eraser && color === c ? 'scale(1.15)' : undefined }}
              />
            ))}
          </div>
          <div className="flex justify-center gap-2">
            {WIDTHS.map((w) => (
              <button key={w} onClick={() => { setWidth(w); setEraser(false); }} className={`grid size-12 place-items-center rounded-xl ${!eraser && width === w ? 'bg-white text-slate-900' : 'bg-white/10'}`} aria-label={`Stift ${w}`}>
                <span className="rounded-full bg-current" style={{ width: w + 2, height: w + 2 }} />
              </button>
            ))}
            <button onClick={() => setEraser((v) => !v)} className={`grid size-12 place-items-center rounded-xl ${eraser ? 'bg-white text-slate-900' : 'bg-white/10'}`} aria-label="Radierer">
              <Eraser className="size-6" />
            </button>
            <button onClick={() => setStrokes((s) => s.slice(0, -1))} disabled={!strokes.length} className="grid size-12 place-items-center rounded-xl bg-white/10 disabled:opacity-30" aria-label="Rückgängig">
              <Undo2 className="size-6" />
            </button>
            <button onClick={() => { setStrokes([]); setAxles([]); }} disabled={!strokes.length} className="grid h-12 place-items-center rounded-xl bg-white/10 px-3 text-sm font-black disabled:opacity-30">
              Neu
            </button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-orange-400" style={{ width: `${Math.min(100, (points / DRAW_LIMITS.points) * 100)}%` }} />
          </div>
          <span className="flex-1" />
          <button
            onClick={() => {
              haptics.play('medium');
              setStep('axles');
            }}
            disabled={!strokes.length}
            className="rounded-2xl bg-orange-500 py-4 text-xl font-black shadow-lg disabled:opacity-40"
          >
            Weiter: Räder setzen →
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3 p-3">
          <div className="flex items-center justify-center gap-2">
            <span className="text-sm font-black text-white/70">Räder:</span>
            {(['s', 'm', 'l'] as const).map((w) => (
              <button key={w} onClick={() => setWheel(w)} className={`h-12 w-16 rounded-xl text-lg font-black ${wheel === w ? 'bg-white text-slate-900' : 'bg-white/10'}`}>
                {w.toUpperCase()}
              </button>
            ))}
          </div>
          <p className="text-center text-sm font-bold text-white/60">Kleine Räder: wendig. Grosse Räder: rollen leichter über Steine.</p>
          <span className="flex-1" />
          <div className="flex gap-2">
            <button onClick={() => setStep('draw')} className="flex items-center gap-1 rounded-2xl bg-white/10 px-4 py-4 text-lg font-black">
              <Pencil className="size-5" /> Malen
            </button>
            <button onClick={finish} disabled={axles.length !== 2} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-green-500 py-4 text-xl font-black shadow-lg disabled:opacity-40">
              <Check className="size-6" /> {axles.length === 2 ? 'Fertig!' : `Noch ${2 - axles.length} Achse${axles.length === 1 ? '' : 'n'}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ReadyView({ me, pub, drawing, onEdit }: { me: PlayerViewProps['me']; pub: FlitzerPublicState; drawing: KartDrawing | null; onEdit: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !drawing) return;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    const draw = () => {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, CANVAS.w, CANVAS.h);
      drawKartPreview(ctx, drawing, me.avatarColor, performance.now() / 150);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [drawing, me.avatarColor]);
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-gradient-to-b from-sky-500 to-green-700 p-6 text-center font-sans text-white safe-pt safe-pb">
      <motion.canvas ref={ref} width={CANVAS.w * 2} height={CANVAS.h * 2} className="aspect-[8/5] w-full max-w-md" animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 0.6 }} />
      <h1 className="text-3xl font-black">Kart ist fertig!</h1>
      <p className="font-bold opacity-80">Warte auf die anderen … ({pub.ready.length} bereit)</p>
      <button onClick={onEdit} className="rounded-2xl bg-white/20 px-6 py-3 text-lg font-black">
        Doch noch ändern
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ Rennen

function Pedals({ me, pub, priv, sendAction }: { me: PlayerViewProps['me']; pub: FlitzerPublicState; priv: FlitzerPrivateState | null; sendAction: PlayerViewProps['sendAction'] }) {
  const input = useRef({ g: false, b: false });
  const [pressed, setPressed] = useState({ g: false, b: false });
  const [pos, setPos] = useState<{ place: number | null; progress: number; of: number }>({ place: priv?.place ?? null, progress: priv?.progress ?? 0, of: pub.racers.length });
  const [resetAt, setResetAt] = useState(0);
  const finished = pub.finished.includes(me.id);
  const nitro = priv?.nitro ?? (pub.nitroUsed.includes(me.id) ? 'weg' : 'bereit');
  const countdown = pub.phase === 'countdown';
  useGameEvent<{ place: number; progress: number; of: number }>('pos', setPos);

  const send = useCallback(() => sendAction('input', { g: input.current.g, b: input.current.b }), [sendAction]);
  // Lebenszeichen, falls ein Paket verloren geht
  useEffect(() => {
    const id = setInterval(send, 400);
    return () => clearInterval(id);
  }, [send]);
  // beim Verlassen alles loslassen
  useEffect(() => () => sendAction('input', { g: false, b: false }), [sendAction]);

  const press = (k: 'g' | 'b', down: boolean) => {
    if (input.current[k] === down) return;
    input.current[k] = down;
    setPressed({ ...input.current });
    if (down) haptics.play(k === 'g' ? 'medium' : 'light');
    send();
  };

  const fireNitro = () => {
    if (nitro !== 'bereit' || countdown || finished) return;
    haptics.play('heavy');
    sendAction('nitro');
  };

  if (finished) {
    const place = pub.finished.indexOf(me.id) + 1;
    return <Info title={`Im Ziel – Platz ${place}!`} text="Schau zum Fernseher, wer noch kommt." big={place === 1 ? '🏆' : '🏁'} />;
  }

  const pedal = (k: 'g' | 'b', label: string, bg: string, cls: string) => (
    <button
      className={`relative flex flex-col items-center justify-end overflow-hidden rounded-3xl pb-6 text-2xl font-black shadow-xl transition-transform ${cls}`}
      style={{ background: bg, transform: pressed[k] ? 'scale(0.96)' : undefined, filter: pressed[k] ? 'brightness(1.25)' : undefined }}
      onPointerDown={(e) => {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        press(k, true);
      }}
      onPointerUp={() => press(k, false)}
      onPointerCancel={() => press(k, false)}
      onPointerLeave={() => press(k, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Riffelung wie ein Pedal */}
      <div className="absolute inset-4 bottom-16 rounded-2xl opacity-30" style={{ backgroundImage: 'repeating-linear-gradient(0deg, #000 0 6px, transparent 6px 16px)' }} />
      <span className="relative">{label}</span>
    </button>
  );

  return (
    <div className="fixed inset-0 flex select-none flex-col overflow-hidden bg-[#13202b] font-sans text-white safe-pt safe-pb" style={{ touchAction: 'none' }}>
      <div className="flex items-center gap-2 px-3 py-2">
        <span className="size-4 rounded-full" style={{ background: me.avatarColor }} />
        <span className="text-xl font-black">{countdown ? 'Gleich geht’s los …' : pos.place ? `Platz ${pos.place} / ${pos.of}` : 'Los!'}</span>
        <span className="flex-1" />
        <button
          onClick={() => {
            if (Date.now() - resetAt < 3000 || countdown) return;
            setResetAt(Date.now());
            haptics.play('double');
            sendAction('reset');
          }}
          className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-black"
          aria-label="Kart zurücksetzen"
        >
          <RotateCcw className="size-4" /> Aufstellen
        </button>
      </div>
      <div className="mx-3 h-3 overflow-hidden rounded-full bg-white/10">
        <motion.div className="h-full rounded-full" style={{ background: me.avatarColor }} animate={{ width: `${Math.round(pos.progress * 100)}%` }} transition={{ duration: 0.5 }} />
      </div>
      <motion.button
        animate={{ scale: nitro === 'aktiv' ? [1, 1.04, 1] : 1, opacity: nitro === 'weg' ? 0.4 : 1 }}
        transition={nitro === 'aktiv' ? { repeat: Infinity, duration: 0.3 } : undefined}
        onPointerDown={fireNitro}
        disabled={nitro !== 'bereit'}
        className="mx-2 mt-2 rounded-3xl border-4 border-white/80 py-4 text-2xl font-black shadow-xl"
        style={{ background: nitro === 'bereit' ? 'linear-gradient(90deg, #fde047, #f97316 50%, #dc2626)' : nitro === 'aktiv' ? 'linear-gradient(90deg, #fff7ed, #fb923c)' : '#475569', color: nitro === 'aktiv' ? '#7c2d12' : '#fff' }}
      >
        {nitro === 'bereit' ? '🔥 NITRO (einmal)' : nitro === 'aktiv' ? '🔥 BOOST! 🔥' : 'Nitro verbraucht'}
      </motion.button>
      <div className="relative flex min-h-0 flex-1 gap-2 p-2">
        {pedal('b', '◀ ZURÜCK', 'linear-gradient(#64748b, #334155)', 'flex-1')}
        {pedal('g', 'GAS ▶', 'linear-gradient(#22c55e, #15803d)', 'flex-[1.4]')}
      </div>
      <p className="pb-2 text-center text-xs font-bold text-white/50">In der Luft: Gas kippt nach hinten, Zurück nach vorne.</p>
    </div>
  );
}
