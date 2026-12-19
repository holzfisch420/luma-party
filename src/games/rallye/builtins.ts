/**
 * Mini-Rallye – eingebaute Strecken, mit einem kleinen Baukasten erzeugt (Rundkurs aus Geraden).
 */
import { emptyMap, idx, inside, SIZES, type RallyeMap, type SizeId } from './map';

class Builder {
  m: RallyeMap;
  constructor(id: string, name: string, theme: string, size: SizeId, laps = 3) {
    this.m = { ...emptyMap(size, theme), id, name, laps };
  }
  private set(layer: 'tiles' | 'objs' | 'rot', x: number, y: number, c: string) {
    if (!inside(this.m, x, y)) return;
    const i = idx(this.m, x, y);
    this.m[layer] = this.m[layer].slice(0, i) + c + this.m[layer].slice(i + 1);
  }
  fill(tile: string, x0: number, y0: number, x1: number, y1: number) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set('tiles', x, y, tile);
    return this;
  }
  /** geschlossener Rundkurs aus achsenparallelen Geraden (Punkte = obere linke Ecke des Bandes) */
  path(pts: [number, number][], w = 2, tile = 'r') {
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[(i + 1) % pts.length]!;
      this.fill(tile, Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx) + w - 1, Math.max(ay, by) + w - 1);
    }
    return this;
  }
  start(x: number, y: number, rot: number) {
    this.set('tiles', x, y, 'S');
    this.set('rot', x, y, String(rot));
    return this;
  }
  boost(x: number, y: number, rot: number) {
    this.set('tiles', x, y, 'b');
    this.set('rot', x, y, String(rot));
    return this;
  }
  /** Sprungschanzen (ganze Reihe) */
  ramp(rot: number, ...cells: [number, number][]) {
    for (const [x, y] of cells) {
      this.set('tiles', x, y, 'j');
      this.set('rot', x, y, String(rot));
    }
    return this;
  }
  /** Extra-Kisten */
  items(...cells: [number, number][]) {
    for (const [x, y] of cells) this.set('tiles', x, y, 'i');
    return this;
  }
  obj(c: string, ...cells: [number, number][]) {
    for (const [x, y] of cells) this.set('objs', x, y, c);
    return this;
  }
  objRect(c: string, x0: number, y0: number, x1: number, y1: number, rot = 0) {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        this.set('objs', x, y, c);
        this.set('rot', x, y, String(rot));
      }
    return this;
  }
  /** Deko an freien Bodenfeldern verstreuen */
  scatter(chars: string, n: number, seed: number) {
    let s = seed;
    const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let k = 0; k < n * 6 && n > 0; k++) {
      const x = Math.floor(rnd() * this.m.w);
      const y = Math.floor(rnd() * this.m.h);
      const i = idx(this.m, x, y);
      if (this.m.tiles[i] !== '.' || this.m.objs[i] !== '.') continue;
      // nicht direkt an die Strecke
      let near = false;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (inside(this.m, x + ox, y + oy) && this.m.tiles[idx(this.m, x + ox, y + oy)] !== '.') near = true;
      if (near && rnd() < 0.8) continue;
      this.set('objs', x, y, chars[Math.floor(rnd() * chars.length)]!);
      n--;
    }
    return this;
  }
  done(): RallyeMap {
    return this.m;
  }
}

export const BUILTIN_MAPS: RallyeMap[] = [
  new Builder('b:ring', 'Grüner Ring', 'gras', 'M')
    .path([[2, 1], [22, 1], [22, 11], [2, 11]])
    .fill('c', 1, 0, 3, 0).fill('c', 22, 0, 24, 0).fill('c', 1, 13, 3, 13).fill('c', 22, 13, 24, 13)
    .start(12, 11, 3)
    .boost(12, 1, 1)
    .objRect('T', 6, 3, 19, 3, 0)
    .fill('w', 9, 6, 13, 8).fill('s', 16, 7, 19, 9)
    .obj('A', [5, 6], [6, 9], [20, 6]).obj('B', [8, 9], [14, 6], [17, 5]).obj('Z', [10, 10], [15, 10], [7, 7])
    .scatter('ABZR', 16, 3)
    .items([17, 1], [17, 2], [6, 11], [6, 12])
    .done(),
  new Builder('b:duenen', 'Dünen-Zickzack', 'wueste', 'M')
    .path([[1, 1], [23, 1], [23, 12], [16, 12], [16, 6], [9, 6], [9, 12], [1, 12]])
    .start(6, 1, 1)
    .fill('s', 4, 4, 6, 9).fill('s', 19, 4, 21, 9)
    .fill('w', 11, 10, 14, 12).obj('P', [10, 9], [15, 9])
    .boost(15, 6, 3).boost(14, 1, 1)
    .obj('K', [3, 5], [20, 3], [12, 3], [7, 10], [18, 10])
    .obj('R', [5, 3], [13, 4])
    .scatter('KRK', 14, 7)
    .items([19, 1], [19, 2], [5, 12], [5, 13])
    .done(),
  new Builder('b:eiskanal', 'Eiskanal', 'eis', 'M')
    .path([[1, 1], [10, 1], [10, 6], [14, 6], [14, 1], [23, 1], [23, 12], [1, 12]])
    .start(6, 12, 3)
    .fill('c', 0, 0, 0, 2).fill('c', 25, 11, 25, 13)
    .boost(17, 12, 3)
    .objRect('5', 4, 4, 7, 9).objRect('8', 17, 4, 20, 9)
    .obj('M', [12, 2], [12, 10], [3, 10])
    .obj('G', [11, 9], [13, 9])
    .scatter('MGAB', 10, 11)
    .items([12, 12], [12, 13])
    .done(),
  new Builder('b:sterne', 'Sternenring', 'weltall', 'M')
    .path([[1, 1], [23, 1], [23, 12], [13, 12], [13, 7], [10, 7], [10, 12], [1, 12]])
    .start(6, 1, 1)
    .boost(11, 1, 1).boost(23, 4, 2).boost(8, 12, 3)
    .fill('c', 1, 3, 1, 4).fill('c', 24, 9, 24, 10)
    .obj('X', [6, 6], [18, 6], [12, 3])
    .obj('G', [4, 9], [20, 9])
    .scatter('XG', 8, 5)
    .items([17, 1], [17, 2], [4, 12], [4, 13])
    .done(),
  new Builder('b:wolken', 'Wolkenpfad', 'wolken', 'S')
    .path([[1, 1], [17, 1], [17, 9], [1, 9]])
    .start(8, 9, 3)
    .boost(7, 1, 1).boost(17, 3, 2).boost(1, 7, 0)
    .objRect('8', 5, 4, 14, 6)
    .objRect('T', 5, 3, 14, 3, 0)
    .items([4, 9], [4, 10])
    .done(),
  new Builder('b:lava', 'Lavafluss', 'lava', 'M')
    .path([[1, 1], [23, 1], [23, 12], [18, 12], [18, 7], [6, 7], [6, 12], [1, 12]])
    .start(12, 1, 1)
    .fill('c', 6, 9, 7, 9).fill('c', 18, 9, 19, 9)
    .boost(16, 7, 3)
    .obj('R', [4, 4], [20, 4], [12, 4], [11, 11], [13, 11])
    .obj('F', [9, 4], [15, 4])
    .scatter('RF', 6, 9)
    .items([19, 1], [19, 2])
    .done(),
  new Builder('b:strand', 'Strandpromenade', 'strand', 'L')
    .path([[1, 1], [29, 1], [29, 15], [20, 15], [20, 9], [11, 9], [11, 15], [1, 15]])
    .start(14, 1, 1)
    .fill('w', 13, 12, 18, 17)
    .fill('s', 4, 4, 8, 12).fill('s', 23, 4, 27, 12)
    .boost(27, 15, 3).boost(29, 5, 2)
    .objRect('T', 10, 3, 20, 3, 0)
    .obj('P', [3, 3], [9, 5], [22, 5], [27, 3], [12, 11], [19, 11], [5, 13], [26, 13])
    .obj('F', [15, 6], [16, 6]).obj('Y', [3, 7], [27, 8])
    .scatter('PZ', 10, 13)
    .items([22, 1], [22, 2], [6, 15], [6, 16])
    .done(),
  new Builder('b:herbst', 'Herbstrunde', 'herbst', 'S')
    .path([[1, 1], [17, 1], [17, 9], [11, 9], [11, 5], [6, 5], [6, 9], [1, 9]])
    .start(6, 1, 1)
    .obj('L', [14, 5], [14, 6], [14, 7])
    .obj('A', [4, 5], [8, 4], [4, 7])
    .obj('B', [9, 8], [13, 3])
    .fill('s', 3, 3, 5, 3)
    .scatter('ABZ', 8, 17)
    .items([12, 1], [12, 2])
    .done(),
  new Builder('b:neon', 'Neon-City', 'nacht', 'M')
    .path([[1, 1], [10, 1], [10, 5], [14, 5], [14, 1], [23, 1], [23, 12], [1, 12]])
    .start(17, 12, 3)
    .boost(8, 12, 3).boost(1, 8, 0)
    .objRect('6', 4, 4, 7, 9).objRect('7', 17, 4, 20, 9).objRect('1', 11, 8, 13, 9)
    .obj('Q', [3, 3], [8, 3], [16, 3], [21, 3], [9, 10], [15, 10])
    .obj('H', [12, 3], [12, 0])
    .items([12, 12], [12, 13], [5, 1], [5, 2])
    .done(),
  new Builder('b:kurz', 'Kurzer Sprint', 'gras', 'S')
    .path([[1, 2], [16, 2], [16, 8], [1, 8]], 3)
    .start(8, 8, 3)
    .fill('c', 0, 1, 2, 1).fill('c', 17, 1, 19, 1).fill('c', 0, 11, 2, 11).fill('c', 17, 11, 19, 11)
    .obj('Y', [5, 5], [14, 5]).obj('H', [7, 6], [9, 6], [11, 6])
    .scatter('ABZ', 8, 21)
    .items([8, 2], [8, 3], [8, 4])
    .done(),
  new Builder('b:schanzen', 'Schanzen-Himmel', 'wolken', 'M')
    .path([[1, 1], [23, 1], [23, 12], [1, 12]])
    .start(14, 12, 3)
    .fill('.', 10, 1, 11, 2).ramp(1, [9, 1], [9, 2])
    .fill('.', 23, 6, 24, 7).ramp(2, [23, 5], [24, 5])
    .fill('.', 1, 6, 2, 7).ramp(0, [1, 8], [2, 8])
    .items([8, 12], [8, 13], [19, 1], [19, 2])
    .boost(20, 12, 3)
    .objRect('5', 8, 6, 16, 7)
    .objRect('T', 8, 5, 16, 5, 0)
    .done(),
  new Builder('b:krater', 'Kraterspringen', 'lava', 'L')
    .path([[1, 1], [29, 1], [29, 8], [15, 8], [15, 15], [1, 15]])
    .start(6, 1, 1)
    .fill('.', 13, 1, 14, 2).ramp(1, [12, 1], [12, 2])
    .fill('.', 21, 8, 22, 9).ramp(3, [23, 8], [23, 9])
    .fill('.', 1, 7, 2, 8).ramp(0, [1, 9], [2, 9])
    .items([20, 1], [20, 2], [8, 15], [8, 16], [15, 12], [16, 12])
    .boost(11, 15, 3)
    .obj('R', [5, 5], [10, 11], [25, 4], [20, 12], [27, 13]).obj('F', [8, 4], [18, 5])
    .scatter('RF', 8, 23)
    .done(),
];

export const BUILTIN_IDS = BUILTIN_MAPS.map((m) => m.id!);
export const getBuiltin = (id: string) => BUILTIN_MAPS.find((m) => m.id === id);
export { SIZES };
