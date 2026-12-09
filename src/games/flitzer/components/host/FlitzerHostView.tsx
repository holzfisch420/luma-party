import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCountdown, useGameEvent, useSecondsLeft } from '../../../../app/session/hooks';
import { PlayerAvatar } from '../../../../components/lobby/PlayerAvatar';
import type { HostViewProps } from '../../../game-types';
import { CANVAS, PHYS } from '../../game-config';
import { buildKartSpec } from '../../logic/kart';
import { buildTerrain } from '../../logic/terrain';
import { WORLDS } from '../../logic/worlds';
import { FLITZER_EVENTS, KART_FLAG, type FlitzerFrame, type FlitzerPublicState, type KartDrawing, type KartEvent } from '../../types';
import { drawKartPreview } from '../kart-render';
import { RaceRenderer, type RenderKart } from './race-renderer';
import { EngineHum, flitzerSounds } from './sounds';

export function formatTime(ms: number | null | undefined) {
  if (ms == null || ms < 0) return '–';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const c = Math.floor((ms % 1000) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

/** Fernseher: Werkstatt (Live-Vorschau der Zeichnungen), Rennen, Ergebnisse. */
export function FlitzerHostView({ room, state }: HostViewProps<FlitzerPublicState>) {
  const pub = state.public;
  const [drawings, setDrawings] = useState<Record<string, KartDrawing>>({});
  useGameEvent<KartEvent>(FLITZER_EVENTS.kart, (e) => setDrawings((d) => ({ ...d, [e.playerId]: e.drawing })));

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-sky-300 font-sans text-white">
      {pub.phase === 'build' ? <Workshop room={room} pub={pub} drawings={drawings} /> : <Race room={room} pub={pub} drawings={drawings} />}
      <AnimatePresence>{pub.phase === 'results' && pub.results && <Results key={`r${pub.race}`} room={room} pub={pub} drawings={drawings} />}</AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------ Werkstatt

function KartCanvas({ drawing, color, className, spin = false }: { drawing: KartDrawing | undefined; color: string; className?: string; spin?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    const draw = () => {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, CANVAS.w, CANVAS.h);
      if (drawing) drawKartPreview(ctx, drawing, color, spin ? performance.now() / 160 : 0);
      if (spin) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [drawing, color, spin]);
  return <canvas ref={ref} width={CANVAS.w * 2} height={CANVAS.h * 2} className={className} />;
}

function Workshop({ room, pub, drawings }: { room: HostViewProps['room']; pub: FlitzerPublicState; drawings: Record<string, KartDrawing> }) {
  const secs = useSecondsLeft(pub.phaseEndsAt);
  const players = room.players;
  const allReady = players.filter((p) => p.isConnected).every((p) => pub.ready.includes(p.id));
  const cols = players.length <= 2 ? 2 : players.length <= 4 ? 2 : players.length <= 6 ? 3 : 4;
  const world = WORLDS[pub.track.world];
  const first = pub.race === 0;
  return (
    <div className="absolute inset-0 flex flex-col" style={{ background: 'linear-gradient(#1e293b, #0f172a)' }}>
      {/* Werkbank-Muster */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(45deg, #fff 0 2px, transparent 2px 22px)' }} />
      <header className="relative flex items-end justify-between px-[4vw] pt-[3vh]">
        <div>
          <p className="text-[1.6vw] font-black uppercase tracking-[0.3em] text-orange-400">
            Werkstatt · Rennen {pub.race + 1} von {pub.races}
          </p>
          <h1 className="text-[4vw] font-black leading-none">{first ? 'Malt eure Karts!' : 'Umbauen und Teile kaufen!'}</h1>
          <p className="mt-2 text-[1.5vw] font-bold text-white/70">
            {first ? 'Zeichnen, zwei Achsen setzen, dann mit dem Budget Teile kaufen.' : 'Neues Budget – wer hinten liegt, bekommt mehr. Die Zeichnung bleibt.'}
          </p>
        </div>
        {/* nächste Welt */}
        <motion.div
          key={world.id}
          initial={{ scale: 0.6, opacity: 0, rotate: -6 }}
          animate={{ scale: 1, opacity: 1, rotate: -2 }}
          transition={{ type: 'spring', stiffness: 160, damping: 12 }}
          className="mx-[2vw] flex max-w-[30vw] items-center gap-[1vw] rounded-[1.5vw] px-[1.4vw] py-[1vh] shadow-2xl"
          style={{ background: `linear-gradient(135deg, ${world.colors.sky[0]}, ${world.colors.sky[1]} 60%, ${world.colors.top})` }}
        >
          <span className="text-[4vw] leading-none">{world.emoji}</span>
          <div className="min-w-0">
            <div className="text-[1vw] font-black uppercase tracking-widest text-white/80">Nächste Strecke</div>
            <div className="text-[2vw] font-black leading-tight" style={{ textShadow: '0 2px 6px rgba(0,0,0,0.4)' }}>
              {world.name}
            </div>
            <div className="text-[1vw] font-bold leading-snug text-white/90" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>
              {world.blurb}
            </div>
          </div>
        </motion.div>
        <div className="text-right">
          <motion.div key={allReady ? 'go' : secs} initial={{ scale: 1.2 }} animate={{ scale: 1 }} className={`text-[6vw] font-black tabular-nums leading-none ${secs <= 10 ? 'text-orange-400' : ''}`}>
            {allReady ? 'Los!' : secs}
          </motion.div>
          <p className="text-[1.3vw] font-bold text-white/60">
            {pub.ready.length} / {players.filter((p) => p.isConnected).length} fertig
          </p>
        </div>
      </header>
      <div className="relative grid min-h-0 flex-1 content-center gap-[2vw] px-[4vw] pb-[4vh]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {players.map((p, i) => {
          const ready = pub.ready.includes(p.id);
          return (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: p.isConnected ? 1 : 0.4, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="relative overflow-hidden rounded-[1.5vw] border-4 bg-white/95 shadow-2xl"
              style={{ borderColor: ready ? '#22c55e' : 'rgba(255,255,255,0.2)' }}
            >
              {/* Millimeterpapier */}
              <div className="absolute inset-0 opacity-40" style={{ backgroundImage: 'linear-gradient(#bfdbfe 1px, transparent 1px), linear-gradient(90deg, #bfdbfe 1px, transparent 1px)', backgroundSize: '20px 20px' }} />
              <KartCanvas drawing={drawings[p.id]} color={p.avatarColor} spin={ready} className="relative aspect-[8/5] w-full" />
              {!drawings[p.id] && (
                <div className="absolute inset-0 grid place-items-center text-[1.6vw] font-black text-slate-400">
                  <motion.span animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.6 }}>
                    ✏️ zeichnet …
                  </motion.span>
                </div>
              )}
              <div className="relative flex items-center gap-2 px-3 py-2" style={{ background: p.avatarColor }}>
                <div className="size-[2.4vw] shrink-0">
                  <PlayerAvatar name={p.name} color={p.avatarColor} avatar={p.avatar} size="fill" />
                </div>
                <span className="min-w-0 flex-1 truncate text-[1.5vw] font-black">{p.name}</span>
                {ready && (
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="rounded-full bg-white px-3 py-0.5 text-[1.1vw] font-black text-green-600">
                    ✓ bereit
                  </motion.span>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Rennen

function Race({ room, pub, drawings }: { room: HostViewProps['room']; pub: FlitzerPublicState; drawings: Record<string, KartDrawing> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<RaceRenderer | null>(null);
  const humRef = useRef<EngineHum | null>(null);
  const [toasts, setToasts] = useState<{ id: number; text: string; color: string }[]>([]);
  const terrain = useMemo(() => buildTerrain(pub.track.seed, pub.track.length, pub.track.world, PHYS.checkpointEvery), [pub.track.seed, pub.track.length, pub.track.world]);
  const countdown = useCountdown(pub.phase === 'countdown' ? pub.phaseEndsAt : null, 100);

  const karts: RenderKart[] = useMemo(
    () =>
      pub.racers.flatMap((id, slot) => {
        const d = drawings[id];
        const p = room.players.find((x) => x.id === id);
        if (!d || d.axles.length !== 2) return [];
        return [{ slot, name: p?.name ?? '?', color: p?.avatarColor ?? '#f97316', drawing: d, spec: buildKartSpec(d) }];
      }),
    [pub.racers, drawings, room.players],
  );

  // Renderer pro Strecke
  useEffect(() => {
    rendererRef.current = new RaceRenderer(terrain, karts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terrain]);
  useEffect(() => {
    if (rendererRef.current) rendererRef.current.karts = karts;
  }, [karts]);

  // Zeichenschleife
  useEffect(() => {
    const c = canvasRef.current!;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    const loop = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = c.clientWidth;
      const H = c.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rendererRef.current?.draw(ctx, W, H);
      // Motor: das schnellste Kart mit Gas bestimmt das Brummen
      const r = rendererRef.current;
      if (r && humRef.current) {
        let rpm = 0;
        let load = false;
        let boost = false;
        for (const p of r.poses.values()) {
          if (p.flags & KART_FLAG.finished) continue;
          rpm = Math.max(rpm, Math.min(1, Math.abs(p.vx) / 900));
          if (p.flags & (KART_FLAG.gas | KART_FLAG.back)) load = true;
          if (p.flags & KART_FLAG.nitro) boost = true;
        }
        humRef.current.set(rpm, load, boost);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Motorgeräusch nur während Countdown und Rennen
  useEffect(() => {
    if (pub.phase !== 'countdown' && pub.phase !== 'race') return;
    const hum = new EngineHum();
    hum.start();
    humRef.current = hum;
    return () => {
      hum.stop();
      humRef.current = null;
    };
  }, [pub.phase === 'countdown' || pub.phase === 'race']); // eslint-disable-line react-hooks/exhaustive-deps

  // Countdown-Piepser
  const cdSec = Math.ceil(countdown / 1000);
  const lastBeep = useRef(-1);
  useEffect(() => {
    if (pub.phase !== 'countdown') return;
    if (cdSec !== lastBeep.current && cdSec >= 1 && cdSec <= 3) {
      lastBeep.current = cdSec;
      flitzerSounds.beep(false);
    }
  }, [cdSec, pub.phase]);
  useEffect(() => {
    if (pub.phase === 'race') flitzerSounds.beep(true);
  }, [pub.phase]);

  const nameOfSlot = (s: number) => {
    const id = pub.racers[s];
    const p = room.players.find((x) => x.id === id);
    return { name: p?.name ?? '?', color: p?.avatarColor ?? '#f97316' };
  };
  const toast = (text: string, color: string) => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, color }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  };

  useGameEvent<FlitzerFrame>(FLITZER_EVENTS.frame, (f) => {
    const r = rendererRef.current;
    if (!r) return;
    r.pushFrame(f);
    for (const fx of f.fx) {
      const who = nameOfSlot(fx.s);
      if (fx.t === 'nitro') {
        flitzerSounds.nitro();
        toast(`🔥 ${who.name} zündet den Nitro!`, who.color);
      } else if (fx.t === 'land') {
        flitzerSounds.land(fx.v);
        r.puff(fx.s, Math.min(24, 6 + Math.round(fx.v / 60)));
      } else if (fx.t === 'crash') {
        flitzerSounds.crash();
        r.puff(fx.s, 18, 'rgba(120,120,120,0.7)');
        toast(`💥 ${who.name} hat sich überschlagen!`, who.color);
      } else if (fx.t === 'respawn') flitzerSounds.respawn();
      else if (fx.t === 'cp') flitzerSounds.checkpoint();
      else if (fx.t === 'finish') {
        flitzerSounds.finish(fx.place);
        toast(`🏁 ${who.name} ist im Ziel – Platz ${fx.place}!`, who.color);
        // Landung auf dem Podest mit Konfetti
        if (fx.place <= 3) setTimeout(() => {
          rendererRef.current?.confetti(fx.place);
          flitzerSounds.podium();
        }, 1600);
      } else if (fx.t === 'splash') {
        flitzerSounds.splash(fx.v);
        r.splash(fx.s, fx.v);
      } else if (fx.t === 'burn') {
        flitzerSounds.burn();
        r.burn(fx.s);
        toast(`🔥 ${who.name} ist in die Lava gefahren!`, who.color);
      } else if (fx.t === 'pad') flitzerSounds.pad();
      else if (fx.t === 'jump') {
        flitzerSounds.pad();
        r.puff(fx.s, 12, 'rgba(255,255,255,0.75)');
      }
      else if (fx.t === 'geyser') {
        flitzerSounds.geyser();
        toast(`💨 ${who.name} fliegt mit dem Geysir!`, who.color);
      }
    }
  });

  return (
    <div className="absolute inset-0">
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      {/* Rennen-Nummer */}
      <div className="absolute left-[2vw] top-[2.5vh] rounded-full bg-slate-900/60 px-4 py-1.5 text-[1.3vw] font-black backdrop-blur">
        Rennen {pub.race} / {pub.races}
      </div>
      <Standings room={room} pub={pub} />
      {/* Meldungen */}
      <div className="absolute bottom-[3vh] left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, y: 20, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} className="rounded-full px-5 py-2 text-[1.5vw] font-black shadow-xl" style={{ background: t.color }}>
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {pub.phase === 'countdown' && (
          <motion.div key={cdSec} initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center">
            <span className="text-[16vw] font-black text-white" style={{ WebkitTextStroke: '0.6vw #0f172a', paintOrder: 'stroke' }}>
              {cdSec > 3 ? 'Bereit?' : cdSec || 'LOS!'}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Standings({ room, pub }: { room: HostViewProps['room']; pub: FlitzerPublicState }) {
  // Reihenfolge: Ziel-Einläufe zuerst, Rest nach Startplatz (genaue Plätze stehen auf den Handys)
  const rows = [...pub.finished, ...pub.racers.filter((id) => !pub.finished.includes(id))];
  return (
    <div className="absolute right-[1.5vw] top-[12vh] flex w-[15vw] flex-col gap-1.5">
      {rows.map((id) => {
        const p = room.players.find((x) => x.id === id);
        if (!p) return null;
        const fin = pub.finished.indexOf(id);
        return (
          <motion.div layout key={id} className="flex items-center gap-2 rounded-full bg-slate-900/60 py-1 pl-1 pr-3 backdrop-blur">
            <div className="size-[2vw] shrink-0">
              <PlayerAvatar name={p.name} color={p.avatarColor} avatar={p.avatar} size="fill" />
            </div>
            <span className="min-w-0 flex-1 truncate text-[1.1vw] font-black">{p.name}</span>
            {fin >= 0 ? <span className="text-[1.1vw] font-black text-yellow-300">#{fin + 1}</span> : pub.nitroUsed.includes(id) ? <span className="text-[1vw] opacity-50">🔥</span> : <span className="text-[1vw]">🔥</span>}
          </motion.div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ Ergebnisse

function Results({ room, pub, drawings }: { room: HostViewProps['room']; pub: FlitzerPublicState; drawings: Record<string, KartDrawing> }) {
  const results = pub.results ?? [];
  const last = pub.race >= pub.races;
  const total = [...room.players].sort((a, b) => (pub.points[b.id] ?? 0) - (pub.points[a.id] ?? 0));
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex flex-col bg-slate-950/85 px-[5vw] py-[5vh] backdrop-blur-md">
      <h2 className="text-center text-[3.4vw] font-black">{last ? 'Endstand' : `Ergebnis Rennen ${pub.race}`}</h2>
      <div className="mt-[3vh] grid min-h-0 flex-1 grid-cols-[3fr_2fr] gap-[3vw]">
        <div className="flex flex-col gap-[1.2vh]">
          {results.map((r, i) => {
            const p = room.players.find((x) => x.id === r.playerId);
            if (!p) return null;
            return (
              <motion.div key={r.playerId} initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.15 * i }} className="flex items-center gap-[1.2vw] rounded-[1vw] px-[1vw] py-[0.6vh]" style={{ background: i === 0 ? 'rgba(250,204,21,0.25)' : 'rgba(255,255,255,0.08)' }}>
                <span className="w-[3vw] text-center text-[2.4vw] font-black">{['🥇', '🥈', '🥉'][i] ?? `${r.place}.`}</span>
                <div className="w-[10vw] shrink-0">
                  <KartCanvas drawing={drawings[r.playerId]} color={p.avatarColor} className="aspect-[8/5] w-full" />
                </div>
                <span className="min-w-0 flex-1 truncate text-[1.8vw] font-black" style={{ color: p.avatarColor }}>
                  {p.name}
                </span>
                <span className="text-[1.5vw] font-bold tabular-nums text-white/80">{r.timeMs != null ? formatTime(r.timeMs) : `${Math.round(r.progress * 100)} %`}</span>
                <span className="w-[5vw] text-right text-[1.6vw] font-black text-green-400">+{r.gained}</span>
              </motion.div>
            );
          })}
        </div>
        <div className="rounded-[1.5vw] bg-white/5 p-[1.5vw]">
          <p className="mb-[1.5vh] text-[1.4vw] font-black uppercase tracking-widest text-white/60">Gesamtpunkte</p>
          {total.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 py-[0.6vh]">
              <span className="w-[2vw] text-[1.4vw] font-black text-white/50">{i + 1}.</span>
              <div className="size-[2.4vw] shrink-0">
                <PlayerAvatar name={p.name} color={p.avatarColor} avatar={p.avatar} size="fill" />
              </div>
              <span className="min-w-0 flex-1 truncate text-[1.5vw] font-black">{p.name}</span>
              <span className="text-[1.6vw] font-black tabular-nums">{pub.points[p.id] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-[2vh] text-center text-[1.3vw] font-bold text-white/60">{last ? 'Gleich geht’s zurück zum Titelbildschirm …' : 'Gleich geht’s zurück in die Werkstatt – neues Budget, neue Welt!'}</p>
    </motion.div>
  );
}
