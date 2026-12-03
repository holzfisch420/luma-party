import { describe, expect, it } from 'vitest';
import { DEFAULT_WAS_SETTINGS, parseWasSettings } from '../src/games/wasistdas/game-config';
import { WasEngine, wasServerModule } from '../src/games/wasistdas/game-engine';
import { allPictures, buildDeck, checkGuess, makeChoices, photoPictures, pointsFor } from '../src/games/wasistdas/logic';
import type { GameContext, GamePhoto, GamePlayer } from '../src/server/game-engine/types';

function setup(n = 3, overrides = {}, photos: GamePhoto[] = []) {
  let now = 1_000_000;
  const timers: { at: number; fn: () => void; dead: boolean }[] = [];
  let ended: any = null;
  const events: { name: string; payload: any }[] = [];
  const players: GamePlayer[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatarColor: '#fff', isConnected: true, joinedAt: i, avatar: null }));
  const ctx: GameContext = {
    roomCode: 'TEST',
    gameId: 'wasistdas',
    services: {} as any,
    getPlayers: () => players,
    getPlayer: (id) => players.find((p) => p.id === id),
    getPhotos: () => photos,
    publishState: () => {},
    emit: (name, payload) => events.push({ name, payload }),
    notify: () => {},
    setTimer: (ms, fn) => {
      const t = { at: now + ms, fn, dead: false };
      timers.push(t);
      return { cancel: () => (t.dead = true) };
    },
    now: () => now,
    endGame: (r) => (ended = r),
    log: () => {},
  };
  const engine = new WasEngine(ctx, parseWasSettings({ ...DEFAULT_WAS_SETTINGS, rounds: 3, seconds: 20, ...overrides }));
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const next = timers.filter((t) => !t.dead && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = next.at;
      next.dead = true;
      next.fn();
    }
    now = end;
  };
  /** Antwort der aktuellen Runde – nur für Tests */
  const answer = () => (engine as any).current.answer as string;
  return { engine, advance, players, events, answer, pub: () => engine.getPublicState(), priv: (id: string) => engine.getPrivateState(id)!, ended: () => ended };
}

describe('Was ist das? – Logik', () => {
  it('hat genug Bilder je Kategorie, ohne doppelte Antworten', () => {
    const all = allPictures(['tiere', 'essen', 'dinge', 'natur', 'fahrzeuge', 'freizeit']);
    expect(all.length).toBeGreaterThanOrEqual(150);
    const keys = all.map((p) => p.answer.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
    // Filme kommen aus dem Couch-Match-Katalog mit Cover
    const films = allPictures(['filme']);
    expect(films.length).toBeGreaterThan(100);
    expect(films.every((f) => f.kind === 'poster' && f.src.startsWith('https://image.tmdb.org/'))).toBe(true);
  });

  it('erkennt richtige Antworten: Gross/klein, Umlaute, Tippfehler, andere Namen', () => {
    const giraffe = allPictures(['tiere']).find((p) => p.answer === 'Giraffe')!;
    expect(checkGuess('giraffe', giraffe)).toBe('correct');
    expect(checkGuess('Girafe', giraffe)).toBe('correct'); // ein Tippfehler
    expect(checkGuess('Elefant', giraffe)).toBe('wrong');
    const karotte = allPictures(['essen']).find((p) => p.answer === 'Karotte')!;
    expect(checkGuess('Rüebli', karotte)).toBe('correct');
    expect(checkGuess('rueebli', karotte)).toBe('correct');
    expect(checkGuess('Karo', karotte)).toBe('close');
    expect(checkGuess('', karotte)).toBe('wrong');
    // bei Filmen reicht der Haupttitel
    const film = { id: 'x', kind: 'poster' as const, src: '', answer: 'Der Herr der Ringe: Die Gefährten', aliases: [], category: 'filme' as const };
    expect(checkGuess('Herr der Ringe', film)).toBe('correct');
    expect(checkGuess('die gefährten', film)).toBe('correct');
  });

  it('Punkte: schneller = mehr, Mindestpunkte, Bonus für die erste Person', () => {
    expect(pointsFor(0, 20_000, false)).toBe(100);
    expect(pointsFor(20_000, 20_000, false)).toBe(10);
    expect(pointsFor(10_000, 20_000, false)).toBe(55);
    expect(pointsFor(0, 20_000, true)).toBe(125);
    expect(pointsFor(99_000, 20_000, false)).toBe(10);
  });

  it('Stapel: so viele Bilder wie Runden, keine doppelten; Auswahl hat 4 verschiedene Antworten inkl. der richtigen', () => {
    const deck = buildDeck({ ...DEFAULT_WAS_SETTINGS, rounds: 20 });
    expect(deck).toHaveLength(20);
    expect(new Set(deck.map((d) => d.id)).size).toBe(20);
    const choices = makeChoices(deck[0]!, allPictures(DEFAULT_WAS_SETTINGS.categories));
    expect(choices).toHaveLength(4);
    expect(new Set(choices).size).toBe(4);
    expect(choices).toContain(deck[0]!.answer);
  });

  it('Einstellungen: ohne Kategorie kann man nicht starten', () => {
    const players = [{ id: 'a', name: 'A', avatarColor: '#fff', isConnected: true, joinedAt: 0, avatar: null }];
    expect(wasServerModule.canStart!(players, { ...DEFAULT_WAS_SETTINGS, categories: [] }, {} as any)).toMatch(/Kategorie/);
    expect(wasServerModule.canStart!(players, DEFAULT_WAS_SETTINGS, {} as any)).toBeNull();
  });
});

describe('Was ist das? – Ablauf', () => {
  it('Tippen: Intro → raten → falsche Tipps fliegen zum TV, richtige geben Punkte, alle richtig → Auflösung', () => {
    const s = setup(3);
    s.engine.start();
    expect(s.pub().phase).toBe('intro');
    expect(s.pub().choices).toBeNull();
    // während des Intros zählt nichts
    s.engine.handleAction('p0', 'guess', { text: s.answer() });
    expect(s.pub().solved).toEqual([]);
    s.advance(3_000);
    expect(s.pub().phase).toBe('guess');
    // Antwort steht nicht im öffentlichen Zustand
    expect(JSON.stringify(s.pub())).not.toContain(`"${s.answer()}"`);
    s.engine.handleAction('p1', 'guess', { text: 'Quatschwort' });
    expect(s.events.some((e) => e.name === 'wrong' && e.payload.text === 'Quatschwort')).toBe(true);
    expect(s.priv('p1').lastWrong).toBe('Quatschwort');
    // Abklingzeit: sofort nochmal raten geht nicht
    s.engine.handleAction('p1', 'guess', { text: s.answer() });
    expect(s.pub().solved).toEqual([]);
    s.advance(2_000);
    s.engine.handleAction('p0', 'guess', { text: s.answer() });
    s.advance(1_000);
    s.engine.handleAction('p1', 'guess', { text: s.answer().toUpperCase() });
    expect(s.pub().solved).toEqual(['p0', 'p1']);
    expect(s.pub().scores.p0).toBeGreaterThan(s.pub().scores.p1!); // schneller + Bonus
    s.engine.handleAction('p2', 'guess', { text: s.answer() });
    expect(s.pub().phase).toBe('reveal');
    expect(s.pub().reveal!.answer).toBe(s.answer());
  });

  it('Auswahl: ein Tipp pro Runde, falsch = 0 Punkte; Zeit um → Auflösung; nach allen Runden Ende', () => {
    const s = setup(2, { answer: 'auswahl' });
    s.engine.start();
    s.advance(3_000);
    const choices = s.pub().choices!;
    expect(choices).toHaveLength(4);
    const wrong = choices.find((c) => c !== s.answer())!;
    s.engine.handleAction('p0', 'pick', { choice: wrong });
    s.engine.handleAction('p0', 'pick', { choice: s.answer() }); // zweiter Versuch zählt nicht
    expect(s.priv('p0').picked).toBe(wrong);
    expect(s.pub().answered).toEqual(['p0']);
    s.advance(20_000);
    expect(s.pub().phase).toBe('reveal');
    expect(s.pub().scores.p0).toBe(0);
    // alle Runden durchlaufen
    s.advance(3 * 40_000);
    expect(s.ended()).not.toBeNull();
    expect(s.ended().scores).toHaveProperty('p1');
  });

  it('Modus Mix wechselt die Enthüllung; fester Modus bleibt', () => {
    const fixed = setup(1, { reveal: 'pixel' });
    fixed.engine.start();
    expect(fixed.pub().mode).toBe('pixel');
    const mix = setup(1, { reveal: 'mix', rounds: 6 });
    mix.engine.start();
    const modes = new Set<string>();
    for (let i = 0; i < 6; i++) {
      modes.add(mix.pub().mode);
      mix.advance(40_000);
    }
    expect(modes.size).toBeGreaterThan(2);
  });

  it('Person geht → Runde endet trotzdem, wenn alle Übrigen es haben', () => {
    const s = setup(2);
    s.engine.start();
    s.advance(3_000);
    s.engine.handleAction('p0', 'guess', { text: s.answer() });
    s.players[1]!.isConnected = false;
    s.engine.onPlayerDisconnected!(s.players[1]!);
    expect(s.pub().phase).toBe('reveal');
  });
});

describe('Was ist das? – Fotos der Mitspielenden', () => {
  const photos: GamePhoto[] = [
    { id: 'a', ownerId: 'p0', caption: 'Mein Hund Bello', url: '/api/photos/TEST/a' },
    { id: 'b', ownerId: 'p1', caption: '', url: '/api/photos/TEST/b' },
  ];

  it('nur beschriftete Fotos werden zu Bildern, Beschreibung ist die Lösung', () => {
    const pics = photoPictures(photos);
    expect(pics).toHaveLength(1);
    expect(pics[0]).toMatchObject({ kind: 'photo', src: '/api/photos/TEST/a', answer: 'Mein Hund Bello', ownerId: 'p0', category: 'fotos' });
    expect(checkGuess('Hund Bello', pics[0]!)).toBe('correct');
  });

  it('wer das Foto geteilt hat, rät nicht mit; Auflösung nennt die Person', () => {
    const t = setup(3, { categories: ['fotos'], rounds: 3, reveal: 'blur' }, photos);
    t.engine.start();
    expect(t.pub().totalRounds).toBe(1);
    t.advance(3000);
    expect(t.pub().picture).toMatchObject({ kind: 'photo', src: '/api/photos/TEST/a' });
    expect(t.pub().photoOwner).toBe('p0');
    expect(t.priv('p0').ownPhoto).toBe(true);
    expect(t.priv('p1').ownPhoto).toBe(false);
    // eigenes Foto: Tipps zählen nicht
    t.engine.handleAction('p0', 'guess', { text: 'Hund Bello' });
    expect(t.pub().solved).toEqual([]);
    t.engine.handleAction('p1', 'guess', { text: 'hund bello' });
    t.engine.handleAction('p2', 'guess', { text: 'Bello' });
    t.advance(1300);
    t.engine.handleAction('p2', 'guess', { text: 'mein hund bello' });
    // alle anderen haben es → Auflösung, obwohl p0 nicht geraten hat
    expect(t.pub().phase).toBe('reveal');
    expect(t.pub().reveal).toMatchObject({ answer: 'Mein Hund Bello', ownerId: 'p0' });
    expect(t.pub().scores.p0).toBe(0);
  });

  it('nur Fotos gewählt, aber keine beschrifteten → Start mit Hinweis verhindert', () => {
    const players = [{ id: 'p0', name: 'A', avatarColor: '#fff', isConnected: true, joinedAt: 0, avatar: null }];
    const settings = parseWasSettings({ categories: ['fotos'] });
    expect(wasServerModule.canStart!(players, settings, {} as any, [photos[1]!])).toMatch(/Fotos/);
    expect(wasServerModule.canStart!(players, settings, {} as any, photos)).toBeNull();
    // gemischt mit anderen Kategorien geht es auch ohne Fotos
    expect(wasServerModule.canStart!(players, parseWasSettings({ categories: ['tiere', 'fotos'] }), {} as any, [])).toBeNull();
  });
});
