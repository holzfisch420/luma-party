/** REST-API für gespeicherte Mini-Rallye-Strecken. */
import { Router, type Request, type Response } from 'express';
import type { TokenService } from '../accounts/tokens';
import { RateLimiter } from '../security/rate-limit';
import { RallyeMapError, type RallyeMapStore } from '../storage/rallye-map-store';
import type { Owner } from '../storage/word-list-store';
import { bearerToken } from './auth';

const OWNER_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

export function createRallyeMapRouter(store: RallyeMapStore, opts: { publicMode: boolean; tokens: TokenService }): Router {
  const r = Router();
  const limiter = new RateLimiter(120, 60_000);
  const wrap = (fn: (req: Request, res: Response, owner: Owner) => Promise<unknown>) => async (req: Request, res: Response) => {
    if (!limiter.take(req.ip ?? 'unknown')) {
      res.status(429).json({ error: 'Zu viele Anfragen – bitte kurz warten.' });
      return;
    }
    let owner: Owner = null;
    if (opts.publicMode) {
      const accountId = opts.tokens.verify(bearerToken(req));
      const device = String(req.headers['x-luma-owner'] ?? '');
      if (accountId) owner = `acc:${accountId}`;
      else if (OWNER_PATTERN.test(device)) owner = device;
      else {
        res.status(400).json({ error: 'Gerätekennung fehlt.' });
        return;
      }
    }
    try {
      const result = await fn(req, res, owner);
      if (!res.headersSent) res.json(result ?? { ok: true });
    } catch (err) {
      if (err instanceof RallyeMapError) res.status(400).json({ error: err.message });
      else {
        console.error('[rallye-maps] Fehler:', err);
        res.status(500).json({ error: 'Serverfehler.' });
      }
    }
  };
  const id = (req: Request) => String(req.params.id ?? '');
  r.get('/', wrap(async (_q, _s, owner) => ({ maps: store.list(owner) })));
  // einzelne Strecke per (nicht erratbarer) ID – damit der Fernseher Strecken vom Handy anzeigen kann
  r.get(
    '/:id',
    wrap(async (req, res) => {
      const m = store.get(id(req));
      if (!m) {
        res.status(404).json({ error: 'Strecke nicht gefunden.' });
        return;
      }
      return { map: m };
    }),
  );
  r.post('/', wrap(async (req, _s, owner) => ({ map: await store.save(req.body?.map, owner) })));
  r.put('/:id', wrap(async (req, _s, owner) => ({ map: await store.save(req.body?.map, owner, id(req)) })));
  r.delete(
    '/:id',
    wrap(async (req, _s, owner) => {
      await store.remove(id(req), owner);
      return { ok: true };
    }),
  );
  return r;
}
