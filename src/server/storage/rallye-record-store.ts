/** Rundenrekorde der Mini-Rallye – pro Strecken-Inhalt (Änderungen an einer Strecke beginnen von vorn). */
import type { DocumentStore } from './document-store';

const COLLECTION = 'rallye-records';
const MAX = 50_000;

export interface RallyeRecord {
  ms: number;
  name: string;
}
type Stored = RallyeRecord & { id: string; at: number };

export class RallyeRecordStore {
  private recs = new Map<string, Stored>();
  constructor(private readonly store: DocumentStore) {}

  async load() {
    for (const r of await this.store.loadAll<Stored>(COLLECTION)) this.recs.set(r.id, r);
  }

  get(key: string): RallyeRecord | undefined {
    const r = this.recs.get(key);
    return r ? { ms: r.ms, name: r.name } : undefined;
  }

  /** neuen Rekord eintragen, wenn er besser ist; gibt true zurück, wenn er gilt */
  submit(key: string, ms: number, name: string): boolean {
    if (!key || !Number.isFinite(ms) || ms < 500) return false;
    const old = this.recs.get(key);
    if (old && old.ms <= ms) return false;
    if (!old && this.recs.size >= MAX) return false;
    const next: Stored = { id: key, ms: Math.round(ms), name: name.slice(0, 24), at: Date.now() };
    this.recs.set(key, next);
    void this.store.put(COLLECTION, next).catch(() => {});
    return true;
  }
}
