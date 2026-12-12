import type { ReactNode } from 'react';
import type { CardBase, CardEffect } from '../core';

/** Aussehen eines Ablegespiels – Karten, Farben, Rufe */
export interface AblegeTheme<C extends CardBase> {
  title: string;
  /** Hintergrund des Fernsehers (CSS), bekommt die aktuelle Farbe als Tönung */
  background: string;
  titleClass: string;
  accent: string;
  /** Kartenvorderseite; w = Breite als CSS-Länge */
  Card: (p: { card: C; w: string; dim?: boolean }) => ReactNode;
  Back: (p: { w: string }) => ReactNode;
  /** Farbe der Karte (für Effekte) – null bei Joker */
  colorOf: (c: C) => string | null;
  /** muss beim Ausspielen eine Farbe gewünscht werden? */
  needsWish: (c: C) => boolean;
  /** Wunschfarben zur Auswahl */
  wishes: { id: string; name: string; color: string; icon: ReactNode }[];
  /** Ruf mit zwei Karten */
  callLabel: string;
  /** Ruf vor der letzten Karte (nur Tschau Sepp) */
  finalLabel?: string;
  /** großer Text bei Aktionskarten */
  effectText: (c: C, e: CardEffect) => string | null;
  /** kurze Kartenbeschreibung für die Ansage */
  cardName: (c: C) => string;
  /** Regel-Spickzettel für das Handy */
  cheat: string[];
}
