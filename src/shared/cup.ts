/**
 * Party-Pokal: Gesamtwertung des ganzen Abends über alle Spiele eines Raums.
 * Nach jedem beendeten Spiel gibt es Pokalpunkte nach Platz (geteilte Plätze = gleiche Punkte).
 */
import type { AvatarConfig } from './avatar';
import type { GameResults } from './types/game';

/** Pokalpunkte für Platz 1, 2, 3 … – danach 1 Punkt fürs Mitspielen */
export const CUP_POINTS = [10, 7, 5, 4, 3, 2] as const;
export const CUP_MIN_POINTS = 1;

export interface CupEntry {
  /** Schlüssel = Name in Kleinbuchstaben (wer neu beitritt, behält seine Punkte) */
  key: string;
  playerId: string;
  name: string;
  avatarColor: string;
  avatar: AvatarConfig | null;
  points: number;
  wins: number;
  /** Plätze 1–3 */
  podiums: number;
  games: number;
  /** Siege in Folge (aktuell) */
  streak: number;
  rank: number;
  /** Platz vor dem letzten Spiel (null = neu dabei) */
  prevRank: number | null;
  /** Punkte aus dem letzten Spiel (0 = nicht mitgespielt) */
  delta: number;
}

export interface CupRound {
  gameId: string;
  winners: string[];
  at: number;
}

export interface CupState {
  games: number;
  entries: CupEntry[];
  rounds: CupRound[];
}

export const emptyCup = (): CupState => ({ games: 0, entries: [], rounds: [] });

export const cupKey = (name: string) => name.trim().toLowerCase();

export function cupPointsFor(rank: number): number {
  return CUP_POINTS[rank - 1] ?? CUP_MIN_POINTS;
}

/** zählt eine Partie in den Pokal (gibt einen neuen Zustand zurück, ändert nichts) – null = zählt nicht */
export function applyCup(cup: CupState, results: GameResults): CupState | null {
  // Solo-Runden und abgebrochene Partien (niemand hat Punkte) zählen nicht
  const only = results.participants ? new Set(results.participants) : null;
  const ranked = only ? results.entries.filter((r) => only.has(r.playerId)) : results.entries;
  if (ranked.length < 2 || results.winnerIds.length === 0) return null;
  const prevRank = new Map(cup.entries.map((e) => [e.key, e.rank]));
  const byKey = new Map(cup.entries.map((e) => [e.key, { ...e, delta: 0 }]));
  const winners = new Set(results.winnerIds);
  const played = new Set<string>();
  for (const r of ranked) {
    const key = cupKey(r.name);
    if (played.has(key)) continue;
    played.add(key);
    const e: CupEntry = byKey.get(key) ?? { key, playerId: r.playerId, name: r.name, avatarColor: r.avatarColor, avatar: r.avatar ?? null, points: 0, wins: 0, podiums: 0, games: 0, streak: 0, rank: 0, prevRank: null, delta: 0 };
    const win = winners.has(r.playerId);
    // Platz unter den Mitspielenden (Zuschauende zählen nicht mit)
    const place = 1 + ranked.filter((o) => o.score > r.score).length;
    const pts = cupPointsFor(place);
    Object.assign(e, {
      playerId: r.playerId,
      name: r.name,
      avatarColor: r.avatarColor,
      avatar: r.avatar ?? e.avatar,
      points: e.points + pts,
      delta: pts,
      games: e.games + 1,
      wins: e.wins + (win ? 1 : 0),
      podiums: e.podiums + (place <= 3 ? 1 : 0),
      streak: win ? e.streak + 1 : 0,
    });
    byKey.set(key, e);
  }
  // wer nicht mitgespielt hat, verliert seine Siegesserie nicht – aber bekommt auch nichts
  const entries = [...byKey.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || b.podiums - a.podiums || a.name.localeCompare(b.name));
  entries.forEach((e, i) => {
    const prev = entries[i - 1];
    e.rank = prev && prev.points === e.points && prev.wins === e.wins && prev.podiums === e.podiums ? prev.rank : i + 1;
    e.prevRank = prevRank.get(e.key) ?? null;
  });
  const winnerNames = results.entries.filter((r) => winners.has(r.playerId)).map((r) => r.name);
  return {
    games: cup.games + 1,
    entries,
    rounds: [...cup.rounds, { gameId: results.gameId, winners: winnerNames, at: results.finishedAt }].slice(-30),
  };
}

/** Name für den Titel des Abends anhand der Bilanz */
export function cupTitle(e: CupEntry, cup: CupState): string {
  if (e.rank === 1 && cup.games >= 2) return 'Champion des Abends';
  if (e.streak >= 3) return `${e.streak} Siege in Serie`;
  if (e.prevRank !== null && e.prevRank - e.rank >= 2) return 'Aufsteiger';
  if (e.wins >= 2) return `${e.wins}× Sieg`;
  if (e.podiums >= 2) return 'Stammgast auf dem Podest';
  return `${e.games} ${e.games === 1 ? 'Spiel' : 'Spiele'}`;
}
