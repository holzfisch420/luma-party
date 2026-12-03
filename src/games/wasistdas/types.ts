import type { PlayerId } from '../../shared/types/room';
import type { AnswerMode, Category, RevealMode } from './game-config';

export type WasPhase = 'intro' | 'guess' | 'reveal';

/** emoji = vom Gerät gezeichnet, poster = Film-Cover (hochkant), photo = Foto aus der Galerie (quadratisch zugeschnitten) */
export type PictureKind = 'emoji' | 'poster' | 'photo';

/** Ein Bild: als Emoji, Cover-Bild oder Foto der Mitspielenden */
export interface Picture {
  id: string;
  kind: PictureKind;
  /** Emoji-Zeichen oder Bild-Adresse */
  src: string;
  answer: string;
  aliases: string[];
  category: Category;
  /** Foto aus der Galerie: wem es gehört (rät in dieser Runde nicht mit) */
  ownerId?: PlayerId;
}

/** öffentliche Sicht auf das aktuelle Bild – ohne Antwort */
export interface PublicPicture {
  kind: PictureKind;
  src: string;
  /** steuert Zufallselemente der Enthüllung (Zoompunkt, Kachelreihenfolge …) */
  seed: number;
  category: Category;
}

export interface WasReveal {
  answer: string;
  /** Foto aus der Galerie: von wem */
  ownerId: PlayerId | null;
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
  /** Foto der Mitspielenden: diese Person rät nicht mit (wird erst bei der Auflösung gezeigt) */
  photoOwner: PlayerId | null;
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
  /** das aktuelle Bild ist das eigene Foto */
  ownPhoto: boolean;
}

/** kurzes Ereignis für den Fernseher: falscher Tipp fliegt über den Bildschirm */
export interface WrongGuessEvent {
  playerId: PlayerId;
  text: string;
}
