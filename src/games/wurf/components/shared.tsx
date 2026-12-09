import { useEffect, useRef } from 'react';
import { PlayerAvatar } from '../../../components/lobby/PlayerAvatar';
import type { RoomSnapshot } from '../../../shared/types/room';
import { getCharacter } from '../characters';
import { drawFighter } from './fighter-render';

export function nameOf(room: RoomSnapshot, id: string | null | undefined) {
  return room.players.find((p) => p.id === id)?.name ?? '?';
}

export function Avatar({ room, id, size = 'md' }: { room: RoomSnapshot; id: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' }) {
  const p = room.players.find((x) => x.id === id);
  return <PlayerAvatar name={p?.name ?? '?'} color={p?.avatarColor ?? '#219ebc'} avatar={p?.avatar} size={size} dimmed={p ? !p.isConnected : true} />;
}

/** Charakter-Porträt (Canvas). „animate“ lässt ihn atmen und mit der Waffe zielen. */
export function Portrait({ charId, className = '', animate = false, facing = 1 }: { charId: string; className?: string; animate?: boolean; facing?: 1 | -1 }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const ch = getCharacter(charId);
    let raf = 0;
    const draw = () => {
      const t = performance.now() / 1000;
      const w = c.width;
      const h = c.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const s = Math.min(w / 70, h / 92);
      ctx.setTransform(s, 0, 0, s, w / 2, h - 6 * s);
      const aim = animate ? (facing > 0 ? 0.5 + Math.sin(t * 1.6) * 0.35 : Math.PI - 0.5 - Math.sin(t * 1.6) * 0.35) : facing > 0 ? 0.45 : Math.PI - 0.45;
      drawFighter(ctx, ch, { aim, facing, time: animate ? t : 0 });
      if (animate) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [charId, animate, facing]);
  return <canvas ref={ref} width={180} height={220} className={className} />;
}
