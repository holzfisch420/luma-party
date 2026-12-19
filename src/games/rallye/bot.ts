/**
 * Mini-Rallye – einfacher Computerfahrer (Tests und Demo auf dem Titelbildschirm).
 * Zielt auf das nächste Feld mit etwas mehr Fortschritt und bremst vor engen Kurven.
 */
import { idx, inside } from './map';
import { DT, type SimCar, type Track } from './physics';

/** Bot: lenkt auf das Feld in Reichweite mit dem grössten Fortschritt, bremst in engen Kurven, setzt bei Wandkontakt zurück */
const stuck = new WeakMap<SimCar, { t: number; rev: number; cool: number; best: number; since: number; slow: number }>();
export function botInput(c: SimCar, t: Track, lane = 0) {
  const m = t.map;
  const L = t.an.lapLen;
  const isT = (x: number, y: number, set: string) => inside(m, x, y) && set.includes(m.tiles[idx(m, x, y)]!) && m.objs[idx(m, x, y)] === '.';
  const isMain = (x: number, y: number) => isT(x, y, 'rbSsji');
  // Ziel: das Feld, dessen Fortschritt ein Stück voraus liegt und das am nächsten ist
  const speed0 = Math.hypot(c.vx, c.vy);
  const cx = Math.floor(c.x);
  const cy = Math.floor(c.y);
  const pick = (want: number, R: number): [number, number] => {
    let bs = Infinity;
    let r: [number, number] = [c.x, c.y];
    for (let oy = -R; oy <= R; oy++)
      for (let ox = -R; ox <= R; ox++) {
        const x = cx + ox;
        const y = cy + oy;
        if (!isMain(x, y)) continue;
        let g = t.an.field[idx(m, x, y)]! - c.prog;
        if (g < -L / 2) g += L;
        if (g > L / 2) g -= L;
        // Felder hinter uns nur als Notlösung (z. B. neben der Strecke)
        // Ränder meiden (auf breiten Strassen lieber in der Mitte)
        const edge = isMain(x + 1, y) && isMain(x - 1, y) && isMain(x, y + 1) && isMain(x, y - 1) ? 0 : 0.5;
        const sc = Math.abs(g - want) + 0.35 * Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) + (g < 0.5 ? 40 : 0) + edge;
        if (sc < bs) {
          bs = sc;
          r = [x + 0.5, y + 0.5];
        }
      }
    return r;
  };
  let [tx, ty] = pick(1.6 + speed0 * 0.2, 3);
  // eigene Spur: Ziel etwas seitlich versetzen (Computerfahrer fahren nicht alle dieselbe Linie)
  if (lane) {
    const dx = tx - c.x;
    const dy = ty - c.y;
    const d = Math.hypot(dx, dy) || 1;
    tx += (-dy / d) * lane;
    ty += (dx / d) * lane;
  }
  const [fx2, fy2] = pick(4.5, 5);
  let dFar = Math.atan2(fy2 - c.y, fx2 - c.x) - c.a;
  while (dFar > Math.PI) dFar -= 2 * Math.PI;
  while (dFar < -Math.PI) dFar += 2 * Math.PI;
  let d = Math.atan2(ty - c.y, tx - c.x) - c.a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const speed = Math.hypot(c.vx, c.vy);
  const st = stuck.get(c) ?? { t: 0, rev: 0, cool: 0, best: -Infinity, since: 0, slow: 0 };
  stuck.set(c, st);
  // kein Fortschritt (z. B. Kreisen um ein Ziel in einer Ecke): kurz langsam fahren, dann klappt die Kurve
  const total = c.lap * L + c.prog;
  if (total > st.best + 1 || c.sinkT > 0 || c.airT > 0) {
    st.best = Math.max(total, st.best);
    st.since = 0;
  } else st.since += DT;
  if (st.since > 2) {
    st.slow = 1;
    st.since = 0;
    st.best = total;
  }
  if (st.slow > 0) {
    st.slow -= DT;
    if (speed > 1.3) {
      c.left = c.right = true;
      return;
    }
  }
  st.cool -= DT;
  st.t = speed < 0.6 && c.sinkT === 0 && st.cool <= 0 ? st.t + DT : 0;
  if (st.t > 0.5) {
    st.rev = 0.5;
    st.cool = 1.5;
    st.t = 0;
  }
  if (st.rev > 0) {
    st.rev -= DT;
    c.left = c.right = true;
    return;
  }
  // Ziel liegt innerhalb des Wendekreises: erst bremsen, sonst kreist das Auto ums Ziel
  const dist = Math.hypot(tx - c.x, ty - c.y);
  const unreachable = dist < 2 * (speed / 4.8) * Math.sin(Math.min(Math.PI / 2, Math.abs(d))) && speed > 2.5;
  if (unreachable || (Math.abs(d) > 1.1 && speed > 3) || (Math.abs(d) > 0.45 && speed > 6) || (Math.abs(dFar) > 0.8 && speed > 3.6)) {
    c.left = c.right = true;
    return;
  }
  c.left = d < -0.12;
  c.right = d > 0.12;
}
