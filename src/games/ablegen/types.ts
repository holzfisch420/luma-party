import { z } from 'zod';
import type { PlayerId } from '../../shared/types/room';
import type { LastAction } from './core';

export const ablegeSettingsSchema = z.object({
  rounds: z.number().int().min(1).max(7),
  /** Sekunden pro Zug, 0 = ohne Zeitlimit */
  turnSeconds: z.number().int().min(0).max(120),
  /** Strafkarten dürfen gestapelt werden */
  stacking: z.boolean(),
  handSize: z.number().int().min(4).max(12),
});
export type AblegeSettings = z.infer<typeof ablegeSettingsSchema>;

export interface AblegePublic<C> {
  phase: 'play' | 'roundEnd' | 'over';
  round: number;
  rounds: number;
  order: PlayerId[];
  turn: PlayerId | null;
  dir: 1 | -1;
  counts: Record<PlayerId, number>;
  /** die obersten Karten des Ablagestapels (älteste zuerst) */
  pile: C[];
  drawPileCount: number;
  wish: string | null;
  pendingDraw: number;
  /** die Person am Zug hat schon gezogen */
  hasDrawn: boolean;
  called: PlayerId[];
  finalCalled: PlayerId[];
  catchable: { id: PlayerId; until: number } | null;
  last: LastAction<C> | null;
  scores: Record<PlayerId, number>;
  roundWinner: PlayerId | null;
  /** Kartenpunkte in den Händen am Rundenende */
  roundPoints: Record<PlayerId, number> | null;
  turnEndsAt: number | null;
  phaseEndsAt: number | null;
  /** Karten am Rundenende offen zeigen */
  reveal: Record<PlayerId, C[]> | null;
}

export interface AblegePrivate<C> {
  hand: C[];
  playable: string[];
}

export const ABLEGE_ACTIONS = ['play', 'draw', 'pass', 'call', 'final', 'catch'] as const;
