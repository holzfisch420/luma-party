/**
 * Fotos aus der Galerie der Mitspielenden (für Foto-Spiele).
 * Das Handy verkleinert jedes Bild vor dem Hochladen; der Server hält sie nur im Speicher des Raums.
 */

/** längste Kante nach dem Verkleinern auf dem Handy */
export const PHOTO_MAX_EDGE = 640;
/** JPEG-Qualität beim Verkleinern (wird bei Bedarf weiter gesenkt) */
export const PHOTO_QUALITY = 0.62;
/** harte Obergrenze pro Foto auf dem Server */
export const PHOTO_MAX_BYTES = 220 * 1024;
export const PHOTO_MAX_PER_PLAYER = 30;
export const PHOTO_MAX_PER_ROOM = 240;
export const PHOTO_CAPTION_MAX = 40;

/** Spiele, die Fotos der Mitspielenden verwenden */
export const PHOTO_GAME_IDS = ['wasistdas', 'wessen'] as const;

export interface MyPhoto {
  id: string;
  caption: string;
  /** von der Spielleitung freigegeben */
  approved: boolean;
}

/** Foto, das auf die Freigabe durch die Spielleitung wartet */
export interface PendingPhoto {
  id: string;
  ownerId: string;
  caption: string;
}

export function photoUrl(roomCode: string, id: string): string {
  return `/api/photos/${encodeURIComponent(roomCode)}/${encodeURIComponent(id)}`;
}

export function cleanCaption(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PHOTO_CAPTION_MAX);
}
