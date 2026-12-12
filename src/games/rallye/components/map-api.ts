/** Gespeicherte Strecken laden/speichern (REST) */
import { ownerHeaders } from '../../../components/word-manager/word-api';
import type { RallyeMap } from '../map';

export interface SavedMap {
  id: string;
  name: string;
  theme: string;
  w: number;
  h: number;
  updatedAt: number;
  map: RallyeMap;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/rallye-maps${path}`, {
    method,
    headers: { ...ownerHeaders(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new Error(data.error ?? 'Speichern hat nicht geklappt.');
  return data;
}

export const mapApi = {
  list: () => call<{ maps: SavedMap[] }>('GET', '/').then((r) => r.maps),
  save: (map: RallyeMap) => (map.id?.startsWith('c:') ? call<{ map: RallyeMap }>('PUT', `/${encodeURIComponent(map.id)}`, { map }) : call<{ map: RallyeMap }>('POST', '/', { map: { ...map, id: undefined } })).then((r) => r.map),
  get: (id: string) => call<{ map: RallyeMap }>('GET', `/${encodeURIComponent(id)}`).then((r) => r.map),
  remove: (id: string) => call<{ ok: boolean }>('DELETE', `/${encodeURIComponent(id)}`),
};

/** kleiner geteilter Zwischenspeicher, damit Auswahl und Editor dieselbe Liste sehen */
let cache: SavedMap[] | null = null;
const listeners = new Set<(m: SavedMap[]) => void>();
const byId = new Map<string, RallyeMap | null>();
export const savedMaps = {
  get: () => cache,
  /** Strecke per ID (auch fremde, z. B. vom Handy gespeichert) */
  async one(id: string): Promise<RallyeMap | null> {
    const own = cache?.find((m) => m.id === id);
    if (own) return own.map;
    if (byId.has(id)) return byId.get(id)!;
    const m = await mapApi.get(id).catch(() => null);
    byId.set(id, m);
    return m;
  },
  async refresh() {
    try {
      cache = await mapApi.list();
    } catch {
      cache = cache ?? [];
    }
    for (const l of listeners) l(cache);
    return cache;
  },
  subscribe(fn: (m: SavedMap[]) => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
