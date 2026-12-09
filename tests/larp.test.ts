import { describe, expect, it } from 'vitest';
import { normalizeGuess } from '../src/games/montagsmaler/logic/word-utils';
import { FACTS, factsFor } from '../src/games/larp/facts';
import { AURA, parseLarpSettings, revealSeconds, TIMING } from '../src/games/larp/game-config';
import { isTooTrue, LarpEngine } from '../src/games/larp/game-engine';
import type { GameContext, GamePlayer } from '../src/server/game-engine/types';

describe('Larpmaxxer – Fakten', () => {
  it('jeder Fakt hat genau eine Lücke, eindeutige Kennung und drei passende Köder', () => {
    const ids = new Set<string>();
    for (const f of FACTS) {
      expect(f.q.split('___').length - 1, f.id).toBe(1);
      expect(ids.has(f.id), f.id).toBe(false);
      ids.add(f.id);
      expect(f.lies).toHaveLength(3);
      // kein Köder ist versehentlich die Wahrheit, und keine zwei Köder sind gleich
      for (const l of f.lies) expect(isTooTrue(f, l), `${f.id}: ${l}`).toBe(false);
      expect(new Set(f.lies.map(normalizeGuess)).size, f.id).toBe(3);
      expect(f.why.length).toBeGreaterThan(10);
    }
    expect(FACTS.length).toBeGreaterThanOrEqual(60);
    expect(factsFor(['mittelalter']).every((f) => f.cat === 'mittelalter')).toBe(true);
  });

  it('ältere gespeicherte Einstellungen bekommen das neue Thema „Absurd & Kurios“', () => {
    const old = parseLarpSettings({ categories: ['tiere', 'geschichte', 'mittelalter', 'popkultur', 'welt'] });
    expect(old.categories).toContain('kurios');
    expect(parseLarpSettings({ categories: ['tiere'] }).categories).toEqual(['tiere']);
    // nach der Umstellung bleibt eine bewusste Abwahl erhalten
    expect(parseLarpSettings({ categories: ['tiere', 'geschichte', 'mittelalter', 'popkultur', 'welt'], catsVersion: 2 }).categories).not.toContain('kurios');
    expect(factsFor(['kurios']).length).toBeGreaterThanOrEqual(20);
  });

  it('erkennt Antworten, die (fast) die Wahrheit sind', () => {
    const f = { a: 'Kaninchen', alts: ['Hasen'] };
    expect(isTooTrue(f, 'kaninchen')).toBe(true);
    expect(isTooTrue(f, 'Kaninchn')).toBe(true);
    expect(isTooTrue(f, 'ein paar wilde Kaninchen!')).toBe(true);
    expect(isTooTrue(f, 'Hasen')).toBe(true);
    expect(isTooTrue(f, 'Gänse')).toBe(false);
    // kurze Wahrheiten nur exakt
    expect(isTooTrue({ a: '38' }, '138 Tage')).toBe(false);
    expect(isTooTrue({ a: '38' }, '38')).toBe(true);
  });
});

function setup(n: number, overrides = {}) {
  let now = 1_000_000;
  const timers: { at: number; fn: () => void; dead: boolean }[] = [];
  let ended: any = null;
  const notices: { to: string; msg: string }[] = [];
  const players: GamePlayer[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatarColor: '#fff', isConnected: true, joinedAt: i, avatar: null }));
  const ctx: GameContext = {
    roomCode: 'T',
    gameId: 'larpmaxxer',
    services: {} as any,
    getPlayers: () => players,
    getPlayer: (id) => players.find((p) => p.id === id),
    publishState: () => {},
    emit: () => {},
    notify: (to, _k, msg) => notices.push({ to: String(to), msg }),
    setTimer: (ms, fn) => {
      const t = { at: now + ms, fn, dead: false };
      timers.push(t);
      return { cancel: () => (t.dead = true) };
    },
    now: () => now,
    endGame: (r) => (ended = r),
    log: () => {},
  };
  const engine = new LarpEngine(ctx, parseLarpSettings({ perRound: 1, ...overrides }));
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
  return { engine, advance, players, notices, pub: () => engine.getPublicState(), priv: (id: string) => engine.getPrivateState(id), ended: () => ended };
}

/** die Wahrheit der aktuellen Frage */
const truthOf = (text: string) => FACTS.find((f) => f.q === text)!;

describe('Larpmaxxer – Ablauf', () => {
  it('Intro → Larpen → Abstimmen → Auflösung mit Aura', () => {
    const t = setup(3);
    t.engine.start();
    expect(t.pub().phase).toBe('intro');
    expect(t.pub().cutscene).toBe('welcome');
    expect(t.pub().question).toBeNull();
    t.advance(TIMING.welcomeSeconds * 1000);
    expect(t.pub().phase).toBe('write');
    const fact = truthOf(t.pub().question!.text);
    // die Wahrheit wird abgelehnt
    t.engine.handleAction('p0', 'answer', { text: fact.a });
    expect(t.priv('p0').myAnswer).toBeNull();
    expect(t.notices.some((n) => n.to === 'p0')).toBe(true);
    // Meister Larp flüstert einen Larp ein – nie zweimal denselben
    t.engine.handleAction('p1', 'suggest', {});
    t.engine.handleAction('p2', 'suggest', {});
    const s1 = t.priv('p1').suggestion!;
    const s2 = t.priv('p2').suggestion!;
    expect(fact.lies).toContain(s1);
    expect(s1).not.toBe(s2);
    t.engine.handleAction('p0', 'answer', { text: 'zzz Larp A' });
    t.engine.handleAction('p1', 'answer', { text: 'zzz Larp B' });
    t.engine.handleAction('p2', 'answer', { text: 'zzz Larp B' }); // gleich wie p1 → zusammengelegt
    expect(t.pub().phase).toBe('vote');
    const opts = t.pub().options;
    // Wahrheit + 2 Larps + Meister-Larps bis mindestens 4
    expect(opts.length).toBeGreaterThanOrEqual(4);
    expect(opts.some((o) => o.text === fact.a)).toBe(true);
    const idOf = (txt: string) => opts.find((o) => o.text === txt)!.id;
    // eigene Antwort darf man nicht wählen
    t.engine.handleAction('p0', 'vote', { optionId: idOf('zzz Larp A') });
    expect(t.priv('p0').myVote).toBeNull();
    // W für einen guten Larp
    t.engine.handleAction('p0', 'w', { optionId: idOf('zzz Larp B') });
    // W auf die Wahrheit wird angenommen (sonst wüsste das Handy, welche Antwort wahr ist), bringt aber nichts
    t.engine.handleAction('p1', 'w', { optionId: idOf(fact.a) });
    expect(t.priv('p1').myWs).toEqual([idOf(fact.a)]);
    t.engine.handleAction('p0', 'vote', { optionId: idOf(fact.a) });
    t.engine.handleAction('p1', 'vote', { optionId: idOf('zzz Larp A') });
    const house = opts.find((o) => ![fact.a, 'zzz Larp A', 'zzz Larp B'].includes(o.text))!;
    t.engine.handleAction('p2', 'vote', { optionId: house.id });
    expect(t.pub().phase).toBe('reveal');
    const r = t.pub().reveal!;
    expect(r.steps.at(-1)!.kind).toBe('truth');
    expect(r.steps.map((s) => s.kind)).toContain('house');
    expect(r.gained.p0).toBe(AURA.truth + AURA.fooled);
    expect(r.gained.p1).toBe(AURA.w);
    expect(r.gained.p2).toBe(AURA.house + AURA.w);
    expect(t.pub().scores.p2).toBe(AURA.house + AURA.w);
  });

  it('drei Runden mit steigendem Multiplikator, Rangliste, Krönung, Ende', () => {
    const t = setup(2, { perRound: 2 });
    t.engine.start();
    t.advance(TIMING.welcomeSeconds * 1000);
    const seen: number[] = [];
    let questions = 0;
    for (let guard = 0; guard < 40 && !t.ended(); guard++) {
      const p = t.pub();
      if (p.phase === 'write') {
        questions++;
        seen.push(p.mult);
        t.engine.handleAction('p0', 'answer', { text: `qqq larp ${questions} a` });
        t.engine.handleAction('p1', 'answer', { text: `qqq larp ${questions} b` });
        const truth = t.pub().options.find((o) => o.text === truthOf(p.question!.text).a)!;
        t.engine.handleAction('p0', 'vote', { optionId: truth.id });
        t.engine.handleAction('p1', 'vote', { optionId: truth.id });
        expect(t.pub().phase).toBe('reveal');
        t.advance(revealSeconds(t.pub().reveal!.steps.length - 1) * 1000);
      } else if (p.phase === 'board') {
        t.advance(TIMING.boardSeconds * 1000);
      } else if (p.phase === 'intro') {
        expect(p.cutscene).toBe('round');
        t.advance(TIMING.roundSeconds * 1000);
      } else if (p.phase === 'finale') {
        expect(p.winners.sort()).toEqual(['p0', 'p1']);
        t.advance(TIMING.finaleSeconds * 1000);
      } else t.advance(1000);
    }
    expect(seen).toEqual([1, 1, 2, 2, 3]);
    expect(t.ended()).not.toBeNull();
    expect(t.ended().scores.p0).toBe(AURA.truth * (1 + 1 + 2 + 2 + 3));
  });

  it('Cutscenes lassen sich überspringen, wenn die Hälfte will', () => {
    const t = setup(4);
    t.engine.start();
    t.engine.handleAction('p0', 'skip', {});
    expect(t.pub().phase).toBe('intro');
    t.engine.handleAction('p1', 'skip', {});
    expect(t.pub().phase).toBe('write');
    // im Schreiben nicht
    t.engine.handleAction('p2', 'skip', {});
    t.engine.handleAction('p3', 'skip', {});
    expect(t.pub().phase).toBe('write');
  });

  it('läuft ohne Antworten weiter und endet, wenn zu wenige übrig sind', () => {
    const t = setup(3);
    t.engine.start();
    t.advance(TIMING.welcomeSeconds * 1000);
    t.advance(60_000);
    // niemand hat geschrieben: Wahrheit + Meister-Larps
    expect(t.pub().phase).toBe('vote');
    expect(t.pub().options.length).toBeGreaterThanOrEqual(4);
    t.players[1]!.isConnected = false;
    t.engine.onPlayerLeft(t.players[1]!);
    t.players[2]!.isConnected = false;
    t.engine.onPlayerLeft(t.players[2]!);
    expect(t.ended()).not.toBeNull();
  });
});
