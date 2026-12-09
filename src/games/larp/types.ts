import type { PlayerId } from '../../shared/types/room';
import type { FactCategory } from './facts';

export type LarpPhase = 'intro' | 'write' | 'vote' | 'reveal' | 'board' | 'finale';

export type CutsceneKind = 'welcome' | 'round' | 'finale';

export interface LarpOption {
  id: string;
  text: string;
}

export interface RevealEntry extends LarpOption {
  kind: 'lie' | 'house' | 'truth';
  authors: PlayerId[];
  voters: PlayerId[];
  ws: number;
}

export interface LarpReveal {
  /** in Reihenfolge: enttarnte Larps (wenigste Stimmen zuerst), dann die Wahrheit */
  steps: RevealEntry[];
  /** Larps, auf die niemand hereingefallen ist */
  ignored: RevealEntry[];
  why: string;
  gained: Record<PlayerId, number>;
  /** Startzeit (Server-Zeit) für die Animation */
  startedAt: number;
}

export interface LarpPublicState {
  phase: LarpPhase;
  cutscene: CutsceneKind | null;
  /** 0-basiert: 0, 1, 2 (= Finale) */
  round: number;
  /** Frage innerhalb der Runde (1-basiert) */
  q: number;
  qInRound: number;
  mult: number;
  question: { text: string; cat: FactCategory } | null;
  phaseEndsAt: number | null;
  submitted: PlayerId[];
  voted: PlayerId[];
  options: LarpOption[];
  reveal: LarpReveal | null;
  scores: Record<PlayerId, number>;
  /** wer die Cutscene überspringen will */
  skip: PlayerId[];
  voice: boolean;
  /** Siegerin/Sieger beim Finale */
  winners: PlayerId[];
}

export interface LarpPrivateState {
  myAnswer: string | null;
  myVote: string | null;
  myWs: string[];
  ownOptionIds: string[];
  /** von Meister Larp eingeflüsterter Larp */
  suggestion: string | null;
}
