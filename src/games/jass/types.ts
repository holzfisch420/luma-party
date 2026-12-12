import { z } from 'zod';
import type { JassCard, Mode, Play, Weis } from './core';

export const jassSettingsSchema = z.object({
  /** Punkte zum Sieg */
  target: z.number().int().min(300).max(5000),
  /** Sekunden pro Zug, 0 = ohne Zeitlimit */
  turnSeconds: z.number().int().min(0).max(120),
  /** Schilten/Eicheln ×2, Obenabe/Undenufe ×3 */
  multipliers: z.boolean(),
  /** wie die Teams gebildet werden */
  teams: z.enum(['mixed', 'together', 'random']),
  /** Weis zählen */
  weis: z.boolean(),
});
export type JassSettings = z.infer<typeof jassSettingsSchema>;

export interface JassSeat {
  id: string;
  name: string;
  bot: boolean;
}

export type JassEventKind = 'deal' | 'push' | 'mode' | 'play' | 'trick' | 'stoeck' | 'weis' | 'match' | 'hand' | 'over' | 'timeout';

export interface JassEvent {
  seq: number;
  kind: JassEventKind;
  seat?: number;
  team?: number;
  points?: number;
  mode?: Mode;
  card?: JassCard;
}

export interface JassPublic {
  phase: 'choose' | 'play' | 'trick' | 'handEnd' | 'over';
  seats: JassSeat[];
  totals: [number, number];
  target: number;
  handNo: number;
  declarer: number;
  chooser: number;
  pushed: boolean;
  mode: Mode | null;
  mult: number;
  turn: number | null;
  trick: Play[];
  /** Gewinner des gerade gezeigten Stichs (Phase „trick“) */
  trickWinner: number | null;
  lastTrick: { plays: Play[]; winner: number; points: number } | null;
  tricks: [number, number];
  /** Kartenpunkte dieser Hand (ohne Multiplikator) */
  handPts: [number, number];
  /** Weis + Stöck dieser Hand (ohne Multiplikator) */
  bonus: [number, number];
  counts: number[];
  weis: { team: number; list: Weis[] } | null;
  event: JassEvent | null;
  turnEndsAt: number | null;
  phaseEndsAt: number | null;
  handResult: { gained: [number, number]; match: number | null; mult: number } | null;
  winner: number | null;
}

export interface JassPrivate {
  seat: number;
  hand: JassCard[];
  legal: string[];
  canPush: boolean;
}
