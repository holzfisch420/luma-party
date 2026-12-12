/**
 * Gemeinsamer Kern für Ablegespiele (Farbblitz, Tschau Sepp):
 * Austeilen, Reihenfolge und Richtung, Ziehstapel, Strafkarten-Stapeln, Aussetzen, Wunschfarbe,
 * „Letzte!“/„Tschau!“-Ruf mit Erwischen-Fenster, optional „Sepp!“ vor der letzten Karte, Runden und Punkte.
 * Reine Logik ohne Server – die Engine (engine.ts) ruft sie auf, die Tests prüfen sie direkt.
 */
import type { PlayerId } from '../../shared/types/room';

export interface CardBase {
  id: string;
}

export interface CardEffect {
  /** nächste Person muss so viele ziehen (stapelbar) */
  draw?: number;
  skip?: boolean;
  reverse?: boolean;
  /** dieselbe Person spielt nochmal */
  again?: boolean;
  /** alle Hände wandern einen Platz weiter */
  swapAll?: boolean;
  /** Wunschfarbe wählen */
  wish?: boolean;
}

export interface TableView<C> {
  top: C;
  wish: string | null;
  pendingDraw: number;
}

export interface Ruleset<C extends CardBase> {
  /** Karten für so viele Personen (ggf. mehrere Spiele) */
  makeDeck(players: number): C[];
  /** darf als erste Karte aufgedeckt werden */
  starter(c: C): boolean;
  canPlay(card: C, t: TableView<C>): boolean;
  effect(card: C): CardEffect;
  points(card: C): number;
  /** gültige Wunschwerte */
  wishes: readonly string[];
  /** „Sepp!“ muss vor der letzten Karte angesagt werden */
  finalCall: boolean;
}

export interface AblegeOptions {
  handSize: number;
  stacking: boolean;
}

export type PlayKind = 'play' | 'draw' | 'penalty' | 'catch' | 'call' | 'final' | 'pass' | 'swap' | 'timeout' | 'start' | 'win';

export interface LastAction<C> {
  seq: number;
  kind: PlayKind;
  by: PlayerId;
  card?: C;
  /** gezogene Karten (Anzahl) */
  n?: number;
  /** wer erwischt / wer übersprungen */
  target?: PlayerId;
  effect?: CardEffect;
  wish?: string | null;
  reason?: 'forgot-last' | 'forgot-final';
}

export interface Table<C extends CardBase> {
  order: PlayerId[];
  hands: Record<PlayerId, C[]>;
  drawPile: C[];
  discard: C[];
  turn: number;
  dir: 1 | -1;
  wish: string | null;
  pendingDraw: number;
  /** in diesem Zug schon eine Karte gezogen (nur diese darf noch gespielt werden) */
  drawn: string | null;
  called: Set<PlayerId>;
  finalCalled: Set<PlayerId>;
  catchable: { id: PlayerId; until: number } | null;
  winner: PlayerId | null;
  last: LastAction<C> | null;
  seq: number;
}

export function shuffle<T>(a: T[], rand: () => number = Math.random): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [b[i], b[j]] = [b[j]!, b[i]!];
  }
  return b;
}

export const CATCH_MS = 4000;

export function deal<C extends CardBase>(rules: Ruleset<C>, order: PlayerId[], opts: AblegeOptions, rand: () => number = Math.random, startAt = 0): Table<C> {
  const pile = shuffle(rules.makeDeck(order.length), rand);
  const hands: Record<PlayerId, C[]> = {};
  for (const id of order) hands[id] = pile.splice(0, opts.handSize);
  let si = pile.findIndex((c) => rules.starter(c));
  if (si < 0) si = 0;
  const [top] = pile.splice(si, 1);
  return {
    order: [...order],
    hands,
    drawPile: pile,
    discard: [top!],
    turn: startAt % order.length,
    dir: 1,
    wish: null,
    pendingDraw: 0,
    drawn: null,
    called: new Set(),
    finalCalled: new Set(),
    catchable: null,
    winner: null,
    last: { seq: 1, kind: 'start', by: order[0]!, card: top },
    seq: 1,
  };
}

export const top = <C extends CardBase>(t: Table<C>) => t.discard[t.discard.length - 1]!;
export const current = <C extends CardBase>(t: Table<C>) => t.order[t.turn]!;
const view = <C extends CardBase>(t: Table<C>): TableView<C> => ({ top: top(t), wish: t.wish, pendingDraw: t.pendingDraw });

/** welche Karten diese Person jetzt spielen darf */
export function playable<C extends CardBase>(rules: Ruleset<C>, t: Table<C>, id: PlayerId): string[] {
  if (t.winner || current(t) !== id) return [];
  const hand = t.hands[id] ?? [];
  return hand.filter((c) => (!t.drawn || c.id === t.drawn) && rules.canPlay(c, view(t))).map((c) => c.id);
}

function step<C extends CardBase>(t: Table<C>, n = 1) {
  const len = t.order.length;
  t.turn = (((t.turn + t.dir * n) % len) + len) % len;
  t.drawn = null;
}

/** Karten vom Stapel nehmen (mischt den Ablagestapel nach, wenn nötig) */
export function drawCards<C extends CardBase>(t: Table<C>, id: PlayerId, n: number, rand: () => number = Math.random): C[] {
  const got: C[] = [];
  for (let i = 0; i < n; i++) {
    if (!t.drawPile.length) {
      const keep = t.discard.pop()!;
      t.drawPile = shuffle(t.discard, rand);
      t.discard = [keep];
      if (!t.drawPile.length) break;
    }
    got.push(t.drawPile.pop()!);
  }
  t.hands[id] = [...(t.hands[id] ?? []), ...got];
  if (t.hands[id]!.length > 1) {
    t.called.delete(id);
    t.finalCalled.delete(id);
  }
  return got;
}

function act<C extends CardBase>(t: Table<C>, a: Omit<LastAction<C>, 'seq'>) {
  t.seq++;
  t.last = { ...a, seq: t.seq };
}

export type Result = { ok: true } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

/** Karte spielen */
export function play<C extends CardBase>(rules: Ruleset<C>, t: Table<C>, opts: AblegeOptions, id: PlayerId, cardId: string, wish: string | null, now: number, rand: () => number = Math.random): Result {
  if (t.winner) return fail('Die Runde ist vorbei.');
  if (current(t) !== id) return fail('Du bist nicht dran.');
  if (!playable(rules, t, id).includes(cardId)) return fail('Diese Karte passt nicht.');
  const hand = t.hands[id]!;
  const card = hand.find((c) => c.id === cardId)!;
  const eff = rules.effect(card);
  if (eff.wish && (!wish || !rules.wishes.includes(wish))) return fail('Bitte eine Farbe wünschen.');
  t.hands[id] = hand.filter((c) => c.id !== cardId);
  t.discard.push(card);
  t.wish = eff.wish ? wish : null;
  t.catchable = null;
  const left = t.hands[id]!.length;

  // letzte Karte
  if (left === 0) {
    if (rules.finalCall && !t.finalCalled.has(id)) {
      // „Sepp“ vergessen: Karte liegt, aber zwei Strafkarten statt Sieg
      act(t, { kind: 'play', by: id, card, effect: eff, wish: t.wish });
      drawCards(t, id, 2, rand);
      act(t, { kind: 'penalty', by: id, card, n: 2, reason: 'forgot-final' });
      applyEffect(t, opts, eff, card);
      return { ok: true };
    }
    t.winner = id;
    act(t, { kind: 'win', by: id, card, effect: eff, wish: t.wish });
    return { ok: true };
  }
  if (left === 1 && !t.called.has(id)) t.catchable = { id, until: now + CATCH_MS };
  if (left > 1) t.finalCalled.delete(id);
  act(t, { kind: 'play', by: id, card, effect: eff, wish: t.wish, target: undefined });
  applyEffect(t, opts, eff, card);
  return { ok: true };
}

function applyEffect<C extends CardBase>(t: Table<C>, opts: AblegeOptions, eff: CardEffect, _card: C) {
  if (eff.swapAll) {
    const hs = t.order.map((p) => t.hands[p]!);
    t.order.forEach((p, i) => {
      const from = (((i - t.dir) % t.order.length) + t.order.length) % t.order.length;
      t.hands[p] = hs[from]!;
    });
    t.called.clear();
    t.finalCalled.clear();
    t.catchable = null;
  }
  if (eff.reverse) {
    t.dir = (t.dir * -1) as 1 | -1;
    // zu zweit wirkt „Kehrt“ wie Aussetzen
    if (t.order.length === 2) return step(t, 2);
  }
  if (eff.again) {
    t.drawn = null;
    return;
  }
  if (eff.draw) {
    t.pendingDraw += eff.draw;
    if (!opts.stacking) {
      step(t, 1);
      const victim = current(t);
      drawCards(t, victim, t.pendingDraw);
      t.last = { ...t.last!, target: victim, n: t.pendingDraw };
      t.pendingDraw = 0;
      return step(t, 1);
    }
    return step(t, 1);
  }
  if (eff.skip) {
    const skipped = t.order[(((t.turn + t.dir) % t.order.length) + t.order.length) % t.order.length]!;
    t.last = { ...t.last!, target: skipped };
    return step(t, 2);
  }
  step(t, 1);
}

/** ziehen: bei Strafstapel alle, sonst eine Karte (die man danach noch spielen darf) */
export function draw<C extends CardBase>(rules: Ruleset<C>, t: Table<C>, id: PlayerId, rand: () => number = Math.random, kind: PlayKind = 'draw'): Result & { drawn?: C[]; autoPassed?: boolean } {
  if (t.winner) return fail('Die Runde ist vorbei.');
  if (current(t) !== id) return fail('Du bist nicht dran.');
  if (t.pendingDraw > 0) {
    const n = t.pendingDraw;
    t.pendingDraw = 0;
    const got = drawCards(t, id, n, rand);
    act(t, { kind: kind === 'timeout' ? 'timeout' : 'draw', by: id, n: got.length });
    step(t, 1);
    return { ok: true, drawn: got, autoPassed: true };
  }
  if (t.drawn) return fail('Du hast schon gezogen.');
  const got = drawCards(t, id, 1, rand);
  act(t, { kind: kind === 'timeout' ? 'timeout' : 'draw', by: id, n: got.length });
  const c = got[0];
  if (kind !== 'timeout' && c && rules.canPlay(c, view(t))) {
    t.drawn = c.id;
    return { ok: true, drawn: got };
  }
  step(t, 1);
  return { ok: true, drawn: got, autoPassed: true };
}

/** nach dem Ziehen nicht spielen */
export function pass<C extends CardBase>(t: Table<C>, id: PlayerId): Result {
  if (current(t) !== id || !t.drawn) return fail('Erst ziehen.');
  act(t, { kind: 'pass', by: id });
  step(t, 1);
  return { ok: true };
}

/** „Letzte!“ / „Tschau!“ – geht mit höchstens zwei Karten, rettet auch im Erwischen-Fenster */
export function callLast<C extends CardBase>(t: Table<C>, id: PlayerId): Result {
  const n = t.hands[id]?.length ?? 0;
  if (n > 2 || n === 0) return fail('Erst mit zwei Karten ansagen.');
  if (t.called.has(id)) return { ok: true };
  t.called.add(id);
  if (t.catchable?.id === id) t.catchable = null;
  act(t, { kind: 'call', by: id });
  return { ok: true };
}

/** „Sepp!“ – vor der letzten Karte */
export function callFinal<C extends CardBase>(t: Table<C>, id: PlayerId): Result {
  const n = t.hands[id]?.length ?? 0;
  if (n !== 1) return fail('Sepp sagst du mit der letzten Karte.');
  if (t.finalCalled.has(id)) return { ok: true };
  t.finalCalled.add(id);
  if (t.catchable?.id === id) {
    t.catchable = null;
    t.called.add(id);
  }
  act(t, { kind: 'final', by: id });
  return { ok: true };
}

/** jemanden erwischen, der nicht angesagt hat: zwei Strafkarten */
export function catchPlayer<C extends CardBase>(t: Table<C>, by: PlayerId, target: PlayerId, now: number, rand: () => number = Math.random): Result {
  const c = t.catchable;
  if (!c || c.id !== target || by === target) return fail('Zu spät!');
  if (now > c.until) {
    t.catchable = null;
    return fail('Zu spät!');
  }
  t.catchable = null;
  drawCards(t, target, 2, rand);
  act(t, { kind: 'catch', by, target, n: 2, reason: 'forgot-last' });
  return { ok: true };
}

/** Person verlässt das Spiel: Karten unter den Stapel, Reihenfolge anpassen */
export function removePlayer<C extends CardBase>(t: Table<C>, id: PlayerId) {
  const i = t.order.indexOf(id);
  if (i < 0) return;
  const len = t.order.length;
  const wasTurn = t.turn === i;
  // wer danach dran ist: bisherige Person, oder die nächste, falls die gehende dran war
  const keep = wasTurn ? t.order[(((i + t.dir) % len) + len) % len]! : t.order[t.turn]!;
  t.drawPile.unshift(...(t.hands[id] ?? []));
  delete t.hands[id];
  t.order.splice(i, 1);
  t.called.delete(id);
  t.finalCalled.delete(id);
  if (t.catchable?.id === id) t.catchable = null;
  if (!t.order.length) return;
  t.turn = Math.max(0, t.order.indexOf(keep));
  if (wasTurn) {
    t.drawn = null;
    t.pendingDraw = 0;
  }
  if (t.order.length === 1) t.winner = t.order[0]!;
}

/** Punkte, die die Siegerin der Runde von allen anderen bekommt */
export function roundPoints<C extends CardBase>(rules: Ruleset<C>, t: Table<C>): Record<PlayerId, number> {
  const out: Record<PlayerId, number> = {};
  for (const id of t.order) out[id] = (t.hands[id] ?? []).reduce((s, c) => s + rules.points(c), 0);
  return out;
}
