import { useEffect, useRef } from 'react';
import type { RallyeMap } from '../map';
import { renderThumb } from '../render';

const cache = new Map<string, HTMLCanvasElement>();
const keyOf = (m: RallyeMap) => `${m.theme}|${m.w}x${m.h}|${m.tiles}|${m.objs}|${m.rot}`;

/** Vorschaubild einer Strecke (zwischengespeichert) */
export function MapThumb({ map, className = '' }: { map: RallyeMap; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = keyOf(map);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let img = cache.get(key);
    if (!img) {
      img = renderThumb(map, 320);
      if (cache.size > 60) cache.delete(cache.keys().next().value!);
      cache.set(key, img);
    }
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d')!.drawImage(img, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <canvas ref={ref} className={`block h-auto w-full ${className}`} style={{ aspectRatio: `${map.w} / ${map.h}` }} />;
}
