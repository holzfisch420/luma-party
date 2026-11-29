import type { PlayerId } from '../../shared/types/room';
import type { AnswerMode, Category, RevealMode } from './game-config';

export type WasPhase = 'intro' | 'guess' | 'reveal';

/** Ein Bild: als Emoji (vom Gerät gezeichnet) oder als Cover-Bild */
export interface Picture {
  id: string;
  kind: 'emoji' | 'poster';
  /** Emoji-Zeichen oder Bild-Adresse */
  src: string;
  answer: string;
  aliases: string[];
  category: Category;
}

/** öffentliche Sicht auf das aktuelle Bild – ohne Antwort */
export interface PublicPicture {
  kind: 'emoji' | 'poster';
  src: string;
  /** steuert Zufallselemente der Enthüllung (Zoompunkt, Kachelreihenfolge …) */
  seed: number;
  category: Category;
}

export interface WasReveal {
  answer: string;
  /** Punkte dieser Runde */
  gained: Record<PlayerId, number>;
}

export interface WasPublicState {
  phase: WasPhase;
  round: number;
  totalRounds: number;
  mode: RevealMode;
  answerMode: AnswerMode;
  picture: PublicPicture;
  /** Beginn und Ende der Ratezeit (Serverzeit) – daraus berechnen die Geräte den Fortschritt */
  guessStartsAt: number;
  phaseEndsAt: number;
  /** Auswahlmodus: vier Antworten */
  choices: string[] | null;
  /** wer es schon hat – in der Reihenfolge */
  solved: PlayerId[];
  /** wer im Auswahlmodus schon getippt hat */
  answered: PlayerId[];
  reveal: WasReveal | null;
  scores: Record<PlayerId, number>;
}

export interface WasPrivateState {
  solved: boolean;
  /** Auswahlmodus: eigene Wahl */
  picked: string | null;
  /** letzter falscher Tipp (Tippmodus) */
  lastWrong: string | null;
  /** knapp daneben? */
  close: boolean;
}

/** kurzes Ereignis für den Fernseher: falscher Tipp fliegt über den Bildschirm */
export interface WrongGuessEvent {
  playerId: PlayerId;
  text: string;
}
