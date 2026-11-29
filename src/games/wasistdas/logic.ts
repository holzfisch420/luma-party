/**
 * „Was ist das?“ – reine Logik: Bilder sammeln, Tipps prüfen, Punkte, Auswahlantworten.
 * Nur serverseitig genutzt (der Film-Katalog ist gross).
 */
import { MEDIA } from '../kino/data/catalog';
import { POSTER_PATHS } from '../kino/data/posters';
import { levenshtein, normalizeGuess } from '../montagsmaler/logic/word-utils';
import { POINTS, type Category, type WasSettings } from './game-config';
import { EMOJI_ITEMS } from './data/items';
import type { Picture } from './types';

const IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';

let filmCache: Picture[] | null = null;
function filmPictures(): Picture[] {
  filmCache ??= MEDIA.filter((m) => POSTER_PATHS[m.id]).map((m) => ({
    id: m.id,
    kind: 'poster' as const,
    src: `${IMAGE_BASE}${POSTER_PATHS[m.id]}`,
    answer: m.title,
    aliases: [],
    category: 'filme' as const,
  }));
  return filmCache;
}

/** alle Bilder der gewählten Kategorien */
export function allPictures(categories: readonly Category[]): Picture[] {
  return categories.flatMap((c): Picture[] => {
    if (c === 'filme') return filmPictures();
    return EMOJI_ITEMS[c].map(([src, answer, aliases], i) => ({
      id: `${c}-${i}`,
      kind: 'emoji',
      src,
      answer,
      aliases: aliases ? aliases.split('|') : [],
      category: c,
    }));
  });
}

export function shuffle<T>(list: readonly T[], rnd = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Bilder für eine Partie – Kategorien abwechselnd gemischt, keine Wiederholung */
export function buildDeck(settings: Pick<WasSettings, 'rounds' | 'categories'>, rnd = Math.random): Picture[] {
  const pools = settings.categories.map((c) => shuffle(allPictures([c]), rnd)).filter((p) => p.length);
  const deck: Picture[] = [];
  let i = 0;
  while (deck.length < settings.rounds && pools.some((p) => p.length)) {
    const pool = pools[i++ % pools.length]!;
    const next = pool.pop();
    if (next) deck.push(next);
  }
  return shuffle(deck, rnd);
}

const ARTICLES = /^(der|die|das|the|ein|eine|a|an|le|la)\s+/i;
const norm = (s: string) => normalizeGuess(s.trim().replace(ARTICLES, ''));

/** alle Schreibweisen, die als richtig gelten */
function accepted(p: Picture): string[] {
  const names = [p.answer, ...p.aliases];
  if (p.kind === 'poster') {
    // Haupt- und Untertitel einzeln („Der Herr der Ringe: Die Gefährten“)
    for (const part of p.answer.split(/\s*[:–—]\s*|\s+-\s+/)) if (norm(part).length >= 4) names.push(part);
  }
  return [...new Set(names.map(norm).filter(Boolean))];
}

export type GuessCheck = 'correct' | 'close' | 'wrong';

/** Tipp prüfen: kleine Tippfehler zählen als richtig, angefangene Wörter als „knapp“ */
export function checkGuess(guess: string, p: Picture): GuessCheck {
  const g = norm(guess);
  if (!g) return 'wrong';
  let close = false;
  for (const a of accepted(p)) {
    if (g === a) return 'correct';
    const tol = a.length >= 8 ? 2 : a.length >= 4 ? 1 : 0;
    if (tol && Math.abs(g.length - a.length) <= tol && levenshtein(g, a) <= tol) return 'correct';
    if (g.length >= 3 && (a.startsWith(g) || g.startsWith(a)) && g.length * 2 >= a.length) close = true;
    else if (a.length >= 5 && levenshtein(g, a) <= tol + 1) close = true;
  }
  return close ? 'close' : 'wrong';
}

/** Punkte nach Zeit: sofort 100, am Ende 10; die erste Person bekommt einen Bonus */
export function pointsFor(elapsedMs: number, totalMs: number, first: boolean): number {
  const f = Math.min(1, Math.max(0, elapsedMs / totalMs));
  return Math.round(POINTS.max - (POINTS.max - POINTS.min) * f) + (first ? POINTS.firstBonus : 0);
}

/** vier Antworten: die richtige plus drei aus derselben Kategorie (sonst aus allen) */
export function makeChoices(p: Picture, pool: Picture[], rnd = Math.random): string[] {
  const right = p.answer;
  const key = (s: string) => s.toLowerCase();
  const same = shuffle(pool.filter((x) => x.category === p.category && key(x.answer) !== key(right)), rnd);
  const other = shuffle(pool.filter((x) => x.category !== p.category), rnd);
  const picks: string[] = [];
  for (const x of [...same, ...other]) {
    if (picks.length >= 3) break;
    if (!picks.some((a) => key(a) === key(x.answer)) && key(x.answer) !== key(right)) picks.push(x.answer);
  }
  return shuffle([right, ...picks], rnd);
}
