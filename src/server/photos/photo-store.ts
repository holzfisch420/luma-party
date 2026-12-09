/**
 * Fotos eines Raums – nur im Arbeitsspeicher, verschwinden mit dem Raum bzw. wenn die Person geht.
 */
import { randomBytes } from 'node:crypto';
import { cleanCaption, PHOTO_MAX_BYTES, PHOTO_MAX_PER_PLAYER, PHOTO_MAX_PER_ROOM, type MyPhoto } from '../../shared/photos';
import type { PlayerId } from '../../shared/types/room';

export interface StoredPhoto {
  id: string;
  ownerId: PlayerId;
  caption: string;
  mime: string;
  data: Buffer;
  addedAt: number;
  /** von der Spielleitung freigegeben (eigene Fotos der Spielleitung sind es automatisch) */
  approved: boolean;
}

export class PhotoError extends Error {}

/** erkennt JPEG, PNG und WebP an den ersten Bytes – alles andere wird abgelehnt */
export function sniffImage(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export function toBuffer(raw: unknown): Buffer | null {
  if (Buffer.isBuffer(raw)) return raw;
  if (raw instanceof ArrayBuffer) return Buffer.from(raw);
  if (ArrayBuffer.isView(raw)) return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
  return null;
}

export class PhotoStore {
  private photos = new Map<string, StoredPhoto>();

  add(ownerId: PlayerId, raw: unknown, caption: unknown, approved = false): StoredPhoto {
    const data = toBuffer(raw);
    if (!data || data.length === 0) throw new PhotoError('Das Foto ist leer.');
    if (data.length > PHOTO_MAX_BYTES) throw new PhotoError('Das Foto ist zu groß.');
    const mime = sniffImage(data);
    if (!mime) throw new PhotoError('Das ist kein unterstütztes Bild.');
    if (this.byOwner(ownerId).length >= PHOTO_MAX_PER_PLAYER) throw new PhotoError(`Höchstens ${PHOTO_MAX_PER_PLAYER} Fotos pro Person.`);
    if (this.photos.size >= PHOTO_MAX_PER_ROOM) throw new PhotoError('Der Raum hat schon genug Fotos.');
    const photo: StoredPhoto = { id: randomBytes(12).toString('base64url'), ownerId, caption: cleanCaption(caption), mime, data, addedAt: Date.now(), approved };
    this.photos.set(photo.id, photo);
    return photo;
  }

  get(id: string): StoredPhoto | undefined {
    return this.photos.get(id);
  }

  setCaption(ownerId: PlayerId, id: string, caption: unknown): void {
    const p = this.photos.get(id);
    if (!p || p.ownerId !== ownerId) throw new PhotoError('Foto nicht gefunden.');
    p.caption = cleanCaption(caption);
  }

  remove(ownerId: PlayerId, id: string): void {
    const p = this.photos.get(id);
    if (p && p.ownerId === ownerId) this.photos.delete(id);
  }

  removeOwner(ownerId: PlayerId): void {
    for (const p of this.byOwner(ownerId)) this.photos.delete(p.id);
  }

  byOwner(ownerId: PlayerId): StoredPhoto[] {
    return [...this.photos.values()].filter((p) => p.ownerId === ownerId);
  }

  /** freigegeben? Ohne Spielleitung (niemand verbunden) gilt alles als freigegeben. */
  isApproved(p: StoredPhoto, moderatorId: PlayerId | null): boolean {
    return p.approved || moderatorId === null || p.ownerId === moderatorId;
  }

  mine(ownerId: PlayerId, moderatorId: PlayerId | null): MyPhoto[] {
    return this.byOwner(ownerId).map((p) => ({ id: p.id, caption: p.caption, approved: this.isApproved(p, moderatorId) }));
  }

  /** freigegebene Fotos je Person */
  counts(moderatorId: PlayerId | null): Record<PlayerId, number> {
    const out: Record<PlayerId, number> = {};
    for (const p of this.photos.values()) if (this.isApproved(p, moderatorId)) out[p.ownerId] = (out[p.ownerId] ?? 0) + 1;
    return out;
  }

  /** nur freigegebene Fotos, älteste zuerst */
  list(moderatorId: PlayerId | null): StoredPhoto[] {
    return [...this.photos.values()].filter((p) => this.isApproved(p, moderatorId)).sort((a, b) => a.addedAt - b.addedAt);
  }

  /** wartet auf Freigabe, älteste zuerst */
  pending(moderatorId: PlayerId | null): StoredPhoto[] {
    return [...this.photos.values()].filter((p) => !this.isApproved(p, moderatorId)).sort((a, b) => a.addedAt - b.addedAt);
  }

  /** Spielleitung entscheidet: behalten oder löschen */
  moderate(id: string, ok: boolean): void {
    const p = this.photos.get(id);
    if (!p) return;
    if (ok) p.approved = true;
    else this.photos.delete(id);
  }

  clear(): void {
    this.photos.clear();
  }
}
