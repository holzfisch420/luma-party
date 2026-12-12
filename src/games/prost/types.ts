import { z } from 'zod';

export const PROST_KINDS = ['vote', 'never', 'fast', 'hilo', 'truth', 'bomb'] as const;
export type ProstKind = (typeof PROST_KINDS)[number];

export const PROST_KIND_INFO: Record<ProstKind, { name: string; emoji: string; color: string; how: string }> = {
  vote: { name: 'Wer würde eher …', emoji: '👉', color: '#ff4d6d', how: 'Wählt auf dem Handy – wer die meisten Stimmen hat, trinkt.' },
  never: { name: 'Ich hab noch nie …', emoji: '🙊', color: '#c77dff', how: 'Ehrlich sein! Wer es schon gemacht hat, trinkt.' },
  fast: { name: 'Schnellster Finger', emoji: '⚡', color: '#ffd166', how: 'Tippen, sobald es grün wird. Langsamste und Zu-früh-Tipper trinken.' },
  hilo: { name: 'Höher oder Tiefer', emoji: '🃏', color: '#4cc9f0', how: 'Kommt eine höhere oder tiefere Karte? Wer falsch liegt, trinkt.' },
  truth: { name: 'Wahrheit oder Schluck', emoji: '🤫', color: '#06d6a0', how: 'Eine Person antwortet ehrlich – oder trinkt doppelt.' },
  bomb: { name: 'Kategorie-Bombe', emoji: '💣', color: '#ff9f1c', how: 'Begriff sagen, dann weitergeben! Wer die Bombe hält, wenn sie platzt, trinkt doppelt.' },
};

export const prostSettingsSchema = z.object({
  rounds: z.number().int().min(5).max(60),
  /** Schlucke pro „trinken“ */
  intensity: z.number().int().min(1).max(3),
  kinds: z.array(z.enum(PROST_KINDS)).min(1),
});
export type ProstSettings = z.infer<typeof prostSettingsSchema>;

export interface ProstDrink {
  id: string;
  sips: number;
  reason: string;
}

export interface ProstPublic {
  phase: 'intro' | 'action' | 'reveal' | 'over';
  round: number;
  rounds: number;
  kind: ProstKind;
  prompt: string;
  players: string[];
  /** wer schon geantwortet hat */
  answered: string[];
  /** Wahrheit: wer dran ist · Bombe: wer sie hält */
  target: string | null;
  /** Höher/Tiefer: aktuelle Karte (2–14) und nach dem Aufdecken die nächste */
  card: number | null;
  nextCard: number | null;
  /** Schnellster Finger: ab wann gedrückt werden darf (null = noch geheim) */
  goAt: number | null;
  /** Bombe: wie oft schon weitergegeben */
  passes: number;
  endsAt: number | null;
  reveal: {
    drinks: ProstDrink[];
    votes?: Record<string, string>;
    choices?: Record<string, string>;
    times?: Record<string, number | 'early' | null>;
    note?: string;
  } | null;
  sips: Record<string, number>;
  intensity: number;
  seq: number;
}

export interface ProstPrivate {
  choice: string | null;
}
