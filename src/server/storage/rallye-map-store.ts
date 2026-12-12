/** Gespeicherte Strecken für die Mini-Rallye – privat pro Besitzer im Online-Modus, sonst geteilt. */
import { randomUUID } from 'node:crypto';
import { analyze, rallyeMapSchema, type RallyeMap } from '../../games/rallye/map';
import type { DocumentStore } from './document-store';
import type { Owner } from './word-list-store';

const COLLECTION = 'rallye-maps';
const MAX_PER_OWNER = 60;
const MAX_TOTAL = 20_000;

export interface RallyeMapSummary {
  id: string;
  name: string;
  theme: string;
  w: number;
  h: number;
  updatedAt: number;
}

type Stored = RallyeMap & { id: string; owner?: string; createdAt: number; updatedAt: number };

export class RallyeMapError extends Error {}

export class RallyeMapStore {
  private maps = new Map<string, Stored>();

  constructor(private readonly store: DocumentStore) {}

  async load() {
    for (const m of await this.store.loadAll<Stored>(COLLECTION)) this.maps.set(m.id, m);
  }

  private visible(m: Stored, owner: Owner) {
    return owner === null || m.owner === owner;
  }

  list(owner: Owner): (RallyeMapSummary & { map: RallyeMap })[] {
    return [...this.maps.values()]
      .filter((m) => this.visible(m, owner))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((m) => ({ id: m.id, name: m.name, theme: m.theme, w: m.w, h: m.h, updatedAt: m.updatedAt, map: this.get(m.id)! }));
  }

  /** für die Spiel-Engine (ohne Besitzerprüfung – die ID ist geheim) */
  get(id: string): RallyeMap | undefined {
    const m = this.maps.get(id);
    if (!m) return undefined;
    const { owner: _o, createdAt: _c, updatedAt: _u, ...rest } = m;
    return rest;
  }

  private clean(raw: unknown): RallyeMap {
    const r = rallyeMapSchema.safeParse(raw);
    if (!r.success) throw new RallyeMapError('Ungültige Strecke.');
    const m = r.data;
    const name = m.name.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!name) throw new RallyeMapError('Bitte gib der Strecke einen Namen.');
    if (!analyze(m).ok) throw new RallyeMapError(analyze(m).errors[0] ?? 'Strecke ist noch nicht fahrbar.');
    return { ...m, name };
  }

  async save(raw: unknown, owner: Owner, id?: string): Promise<RallyeMap> {
    const m = this.clean(raw);
    const now = Date.now();
    if (id) {
      const old = this.maps.get(id);
      if (!old || !this.visible(old, owner)) throw new RallyeMapError('Strecke nicht gefunden.');
      const next: Stored = { ...m, id, owner: old.owner, createdAt: old.createdAt, updatedAt: now };
      if (!next.owner) delete next.owner;
      this.maps.set(id, next);
      await this.store.put(COLLECTION, next);
      return this.get(id)!;
    }
    if (owner !== null && [...this.maps.values()].filter((x) => x.owner === owner).length >= MAX_PER_OWNER) throw new RallyeMapError(`Maximal ${MAX_PER_OWNER} Strecken pro Gerät.`);
    if (this.maps.size >= MAX_TOTAL) throw new RallyeMapError('Speicher voll.');
    const next: Stored = { ...m, id: `c:${randomUUID()}`, createdAt: now, updatedAt: now, ...(owner ? { owner } : {}) };
    this.maps.set(next.id, next);
    await this.store.put(COLLECTION, next);
    return this.get(next.id)!;
  }

  async remove(id: string, owner: Owner) {
    const m = this.maps.get(id);
    if (!m || !this.visible(m, owner)) throw new RallyeMapError('Strecke nicht gefunden.');
    this.maps.delete(id);
    await this.store.remove(COLLECTION, id);
  }
}
