import type { PlayerId } from '../../shared/types/room';

export type WessenPhase = 'intro' | 'guess' | 'reveal';

export interface WessenReveal {
  ownerId: PlayerId;
  /** wer auf wen getippt hat */
  votes: Record<PlayerId, PlayerId>;
  gained: Record<PlayerId, number>;
}

export interface WessenPublicState {
  phase: WessenPhase;
  round: number;
  totalRounds: number;
  photo: { url: string; seed: number };
  guessStartsAt: number;
  phaseEndsAt: number;
  /** wer zur Auswahl steht (alle, die zu Rundenbeginn dabei sind) */
  candidates: PlayerId[];
  /** wer schon getippt hat */
  voted: PlayerId[];
  reveal: WessenReveal | null;
  scores: Record<PlayerId, number>;
}

export interface WessenPrivateState {
  vote: PlayerId | null;
  /** das gezeigte Foto ist das eigene */
  ownPhoto: boolean;
}
