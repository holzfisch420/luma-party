/**
 * Schieber-Jass – reine Spiellogik (ohne Server/React), damit sie gut testbar ist.
 * 4 Plätze, Teams 0+2 gegen 1+3. Trumpf (vier Farben), Obenabe, Undenufe; Schieben zum Partner.
 * Bedienen, Buur-Ausnahme, kein Untertrumpfen, Stöck, automatischer Weis, Match (+100), letzter Stich (+5).
 */
import { RANKS, SUITS, type JassCard, type Rank, type Suit } from '../tschau/rules';

export type { JassCard, Rank, Suit };
export type Mode = Suit | 'obe' | 'unde';
export const MODES: Mode[] = ['schellen', 'rosen', 'schilten', 'eicheln', 'obe', 'unde'];
export const MODE_NAME: Record<Mode, string> = { schellen: 'Schellen', rosen: 'Rosen', schilten: 'Schilten', eicheln: 'Eicheln', obe: 'Obenabe', unde: 'Undenufe' };
/** übliche Multiplikatoren (wenn eingeschaltet) */
export const MODE_MULT: Record<Mode, number> = { schellen: 1, rosen: 1, schilten: 2, eicheln: 2, obe: 3, unde: 3 };

export const isTrumpMode = (m: Mode): m is Suit => m !== 'obe' && m !== 'unde';
export const isTrump = (c: JassCard, m: Mode) => isTrumpMode(m) && c.suit === m;

const SEQ_ORDER: Rank[] = ['6', '7', '8', '9', '10', 'U', 'O', 'K', 'A'];
const TRUMP_ORDER: Rank[] = ['6', '7', '8', '10', 'O', 'K', 'A', '9', 'U'];

/** Stärke einer Karte innerhalb ihrer Farbe (höher = stärker) */
export function strength(c: JassCard, m: Mode): number {
  if (isTrump(c, m)) return 100 + TRUMP_ORDER.indexOf(c.rank);
  const i = SEQ_ORDER.indexOf(c.rank);
  return m === 'unde' ? 8 - i : i;
}

export function cardPoints(c: JassCard, m: Mode): number {
  if (isTrump(c, m)) {
    if (c.rank === 'U') return 20;
    if (c.rank === '9') return 14;
  }
  switch (c.rank) {
    case 'A':
      return m === 'unde' ? 0 : 11;
    case '6':
      return m === 'unde' ? 11 : 0;
    case '8':
      return m === 'obe' || m === 'unde' ? 8 : 0;
    case 'K':
      return 4;
    case 'O':
      return 3;
    case 'U':
      return 2;
    case '10':
      return 10;
    default:
      return 0;
  }
}

export interface Play {
  seat: number;
  card: JassCard;
}

/** Wer gewinnt den Stich? (Index in `trick`) */
export function trickWinner(trick: Play[], m: Mode): number {
  const lead = trick[0]!.card.suit;
  let best = 0;
  for (let i = 1; i < trick.length; i++) {
    const c = trick[i]!.card;
    const b = trick[best]!.card;
    const ct = isTrump(c, m);
    const bt = isTrump(b, m);
    if (ct && !bt) best = i;
    else if (ct && bt && strength(c, m) > strength(b, m)) best = i;
    else if (!ct && !bt && c.suit === lead && strength(c, m) > strength(b, m)) best = i;
  }
  return best;
}

/** erlaubte Karten aus `hand` für den aktuellen Stich */
export function legalCards(hand: JassCard[], trick: Play[], m: Mode): JassCard[] {
  if (trick.length === 0) return hand;
  const lead = trick[0]!.card.suit;
  const follow = hand.filter((c) => c.suit === lead);
  const trumps = hand.filter((c) => isTrump(c, m));
  const onlyTrumps = trumps.length === hand.length;
  // höchster bisher gespielter Trumpf (für „nicht untertrumpfen“)
  const playedTrumps = trick.filter((p) => isTrump(p.card, m)).map((p) => strength(p.card, m));
  const topTrump = playedTrumps.length ? Math.max(...playedTrumps) : -1;
  const undertrump = (c: JassCard) => isTrump(c, m) && lead !== c.suit && topTrump >= 0 && strength(c, m) < topTrump;

  if (isTrumpMode(m) && lead === m) {
    // Trumpf angespielt: bedienen – ausser man hat nur noch den Buur
    const nonBuur = follow.filter((c) => c.rank !== 'U');
    if (nonBuur.length === 0) return hand;
    return follow;
  }
  let allowed: JassCard[];
  if (follow.length > 0) {
    // bedienen oder (in Trumpfspielen) stechen
    allowed = isTrumpMode(m) ? [...follow, ...trumps] : follow;
  } else {
    allowed = hand;
  }
  if (!onlyTrumps) allowed = allowed.filter((c) => !undertrump(c));
  return allowed.length ? allowed : hand;
}

export function shuffle<T>(a: T[], rnd: () => number = Math.random): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}

export function makeDeck(): JassCard[] {
  const out: JassCard[] = [];
  let n = 0;
  for (const suit of SUITS) for (const rank of RANKS) out.push({ id: `c${n++}`, suit, rank });
  return out;
}

export function deal(rnd: () => number = Math.random): JassCard[][] {
  const d = shuffle(makeDeck(), rnd);
  return [0, 1, 2, 3].map((s) => sortHand(d.slice(s * 9, s * 9 + 9)));
}

const SUIT_SORT: Record<Suit, number> = { rosen: 0, eicheln: 1, schellen: 2, schilten: 3 };
export function sortHand(h: JassCard[], m?: Mode): JassCard[] {
  return [...h].sort((a, b) => {
    const ta = m && isTrump(a, m) ? -1 : SUIT_SORT[a.suit];
    const tb = m && isTrump(b, m) ? -1 : SUIT_SORT[b.suit];
    if (ta !== tb) return ta - tb;
    return (m ? strength(b, m) : SEQ_ORDER.indexOf(b.rank)) - (m ? strength(a, m) : SEQ_ORDER.indexOf(a.rank));
  });
}

// ---------- Weis ----------
export interface Weis {
  seat: number;
  kind: 'seq' | 'four';
  cards: JassCard[];
  points: number;
  /** Rang zum Vergleich gleich hoher Weise */
  top: number;
  trump: boolean;
}

const SEQ_POINTS = [0, 0, 0, 20, 50, 100, 150, 200, 250, 300];

/** alle Weise einer Hand (Folgen ab 3 Karten, Vierlinge U/9/A/K/O/10); eine Karte zählt nur einmal pro Art */
export function findWeis(hand: JassCard[], seat: number, m: Mode): Weis[] {
  const out: Weis[] = [];
  for (const suit of SUITS) {
    const idx = hand.filter((c) => c.suit === suit).map((c) => SEQ_ORDER.indexOf(c.rank)).sort((a, b) => a - b);
    let start = 0;
    for (let i = 1; i <= idx.length; i++) {
      if (i === idx.length || idx[i] !== idx[i - 1]! + 1) {
        const len = i - start;
        if (len >= 3) {
          const ranks = idx.slice(start, i).map((k) => SEQ_ORDER[k]!);
          out.push({ seat, kind: 'seq', cards: ranks.map((r) => hand.find((c) => c.suit === suit && c.rank === r)!), points: SEQ_POINTS[len]!, top: m === 'unde' ? 8 - idx[start]! : idx[i - 1]!, trump: isTrump({ id: '', suit, rank: '6' }, m) });
        }
        start = i;
      }
    }
  }
  const FOUR: Partial<Record<Rank, number>> = { U: 200, '9': 150, A: 100, K: 100, O: 100, '10': 100 };
  for (const r of RANKS) {
    const pts = FOUR[r];
    if (!pts) continue;
    const cs = hand.filter((c) => c.rank === r);
    if (cs.length === 4) out.push({ seat, kind: 'four', cards: cs, points: pts, top: 20 + SEQ_ORDER.indexOf(r), trump: false });
  }
  return out;
}

/** Welches Team darf weisen? Bester Einzelweis entscheidet; bei Gleichstand Trumpf, dann Spielreihenfolge ab `first`. */
export function weisWinner(all: Weis[], first: number): number | null {
  if (!all.length) return null;
  const order = (s: number) => (s - first + 4) % 4;
  const best = [...all].sort((a, b) => b.points - a.points || b.top - a.top || Number(b.trump) - Number(a.trump) || order(a.seat) - order(b.seat))[0]!;
  return best.seat % 2;
}

/** hat die Hand König und Ober im Trumpf? */
export function hasStoeck(hand: JassCard[], m: Mode): boolean {
  return isTrumpMode(m) && hand.some((c) => c.suit === m && c.rank === 'K') && hand.some((c) => c.suit === m && c.rank === 'O');
}

// ---------- einfacher Computer-Gegner ----------

/** Bewertung, wie gut eine Hand für einen Modus ist */
export function modeScore(hand: JassCard[], m: Mode): number {
  let s = 0;
  for (const c of hand) {
    if (isTrump(c, m)) s += c.rank === 'U' ? 28 : c.rank === '9' ? 22 : 10 + strength(c, m) - 100;
    else {
      const st = strength(c, m);
      if (st === 8) s += 14;
      else if (st === 7) s += hand.some((x) => x.suit === c.suit && strength(x, m) === 8) ? 9 : 3;
      else if (st >= 6) s += 1;
    }
  }
  if (isTrumpMode(m)) s += hand.filter((c) => isTrump(c, m)).length * 4;
  return s;
}

export function botChooseMode(hand: JassCard[], canPush: boolean): Mode | 'push' {
  let best: Mode = 'rosen';
  let bs = -1;
  for (const m of MODES) {
    const s = modeScore(hand, m);
    if (s > bs) {
      bs = s;
      best = m;
    }
  }
  if (canPush && bs < 62) return 'push';
  return best;
}

/** Karte für einen Computer-Spieler wählen */
export function botPlay(hand: JassCard[], trick: Play[], m: Mode, seat: number): JassCard {
  const legal = legalCards(hand, trick, m);
  const cheap = (a: JassCard, b: JassCard) => cardPoints(a, m) - cardPoints(b, m) || strength(a, m) - strength(b, m);
  if (trick.length === 0) {
    // Anspielen: hohe sichere Karte (Ass / Buur) sonst die kleinste
    const tops = legal.filter((c) => (isTrump(c, m) && c.rank === 'U') || (!isTrump(c, m) && strength(c, m) === 8));
    if (tops.length) return tops[0]!;
    return [...legal].sort(cheap)[0]!;
  }
  const w = trickWinner(trick, m);
  const partnerWins = trick[w]!.seat % 2 === seat % 2;
  const wins = (c: JassCard) => trickWinner([...trick, { seat, card: c }], m) === trick.length;
  if (partnerWins) {
    // dem Partner Punkte zuspielen („schmieren“), aber keinen Trumpf verschwenden
    const smear = legal.filter((c) => !isTrump(c, m)).sort((a, b) => cardPoints(b, m) - cardPoints(a, m));
    if (smear.length && (trick.length === 3 || strength(trick[w]!.card, m) >= 7)) return smear[0]!;
    return [...legal].sort(cheap)[0]!;
  }
  const winning = legal.filter(wins).sort(cheap);
  const pts = trick.reduce((s, p) => s + cardPoints(p.card, m), 0);
  if (winning.length && (pts >= 10 || trick.length === 3 || !isTrump(winning[0]!, m))) return winning[0]!;
  return [...legal].sort(cheap)[0]!;
}
