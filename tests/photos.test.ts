import { describe, expect, it } from 'vitest';
import { PhotoError, PhotoStore, sniffImage } from '../src/server/photos/photo-store';
import { PHOTO_MAX_BYTES, PHOTO_MAX_PER_PLAYER } from '../src/shared/photos';

const jpeg = (size = 100) => {
  const b = Buffer.alloc(size, 1);
  b[0] = 0xff;
  b[1] = 0xd8;
  b[2] = 0xff;
  return b;
};

describe('Foto-Speicher', () => {
  it('erkennt Bildformate an den ersten Bytes', () => {
    expect(sniffImage(jpeg())).toBe('image/jpeg');
    expect(sniffImage(Buffer.from('<svg></svg>'))).toBeNull();
  });

  it('speichert Fotos mit Beschreibung, zählt je Person und räumt auf', () => {
    const s = new PhotoStore();
    const a = s.add('p1', jpeg(), '  Mein   Hund ');
    s.add('p1', new Uint8Array(jpeg()).buffer, '');
    s.add('p2', jpeg(), 'Strand');
    expect(a.caption).toBe('Mein Hund');
    expect(s.counts(null)).toEqual({ p1: 2, p2: 1 });
    s.setCaption('p1', a.id, 'Bello');
    expect(s.mine('p1', null)[0]).toEqual({ id: a.id, caption: 'Bello', approved: true });
    // fremde Fotos lassen sich nicht ändern oder löschen
    expect(() => s.setCaption('p2', a.id, 'x')).toThrow(PhotoError);
    s.remove('p2', a.id);
    expect(s.get(a.id)).toBeDefined();
    s.removeOwner('p1');
    expect(s.counts(null)).toEqual({ p2: 1 });
  });

  it('Spielleitung gibt Fotos frei: nur freigegebene zählen und kommen ins Spiel', () => {
    const s = new PhotoStore();
    const own = s.add('lead', jpeg(), 'meins', true);
    const a = s.add('p1', jpeg(), 'Katze');
    const b = s.add('p2', jpeg(), 'Schrott');
    expect(s.counts('lead')).toEqual({ lead: 1 });
    expect(s.pending('lead').map((p) => p.id)).toEqual([a.id, b.id]);
    expect(s.mine('p1', 'lead')[0]!.approved).toBe(false);
    s.moderate(a.id, true);
    s.moderate(b.id, false);
    expect(s.get(b.id)).toBeUndefined();
    expect(s.list('lead').map((p) => p.id)).toEqual([own.id, a.id]);
    expect(s.pending('lead')).toEqual([]);
    // eigene Fotos der (neuen) Spielleitung brauchen keine Freigabe
    const c = s.add('p2', jpeg(), '');
    expect(s.pending('p2')).toEqual([]);
    expect(s.pending('lead').map((p) => p.id)).toEqual([c.id]);
  });

  it('lehnt zu große, falsche und zu viele Fotos ab', () => {
    const s = new PhotoStore();
    expect(() => s.add('p1', jpeg(PHOTO_MAX_BYTES + 1), '')).toThrow(/groß/);
    expect(() => s.add('p1', Buffer.from('hallo welt'), '')).toThrow(/kein unterstütztes/);
    expect(() => s.add('p1', 'text', '')).toThrow(/leer/);
    for (let i = 0; i < PHOTO_MAX_PER_PLAYER; i++) s.add('p1', jpeg(), '');
    expect(() => s.add('p1', jpeg(), '')).toThrow(/Höchstens/);
  });
});
