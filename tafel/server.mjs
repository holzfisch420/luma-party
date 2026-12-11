// Tafel – Server: liefert die Web-App aus und verteilt Änderungen in Echtzeit per WebSocket.
// Speicher: PostgreSQL (DATABASE_URL) oder JSON-Datei (TAFEL_DATA_DIR, Standard ./data).
// Optional: TAFEL_PIN – Zugangscode, den alle beim ersten Öffnen eingeben müssen.

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { apply, emptyState } from './public/model.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3100;
const PIN = (process.env.TAFEL_PIN || '').trim();
const BOARD = (process.env.TAFEL_BOARD || 'main').trim();

// ---------- Speicher ----------
function fileStore() {
  const dir = process.env.TAFEL_DATA_DIR || path.join(ROOT, 'data');
  const file = path.join(dir, `${BOARD}.json`);
  return {
    name: `Datei ${file}`,
    async load() {
      try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return null; }
    },
    async save(state) {
      await fs.mkdir(dir, { recursive: true });
      const tmp = `${file}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(state));
      await fs.rename(tmp, file);
    },
  };
}

async function pgStore(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false },
    max: 3,
  });
  await pool.query('CREATE TABLE IF NOT EXISTS tafel_boards (id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  return {
    name: 'PostgreSQL',
    async load() {
      const r = await pool.query('SELECT data FROM tafel_boards WHERE id = $1', [BOARD]);
      return r.rows[0]?.data || null;
    },
    async save(state) {
      await pool.query(
        'INSERT INTO tafel_boards (id, data, updated_at) VALUES ($1, $2, now()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()',
        [BOARD, JSON.stringify(state)],
      );
    },
  };
}

const store = process.env.DATABASE_URL ? await pgStore(process.env.DATABASE_URL) : fileStore();
let state = Object.assign(emptyState(), (await store.load()) || {});

let saveTimer = null;
let saving = Promise.resolve();
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 400);
}
function flush() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const snapshot = JSON.parse(JSON.stringify(state));
  saving = saving.then(() => store.save(snapshot)).catch((e) => console.error('Speichern fehlgeschlagen:', e.message));
  return saving;
}

// ---------- HTTP ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, rev: state.rev }));
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || !path.extname(rel)) rel = '/index.html';
  const file = path.join(PUBLIC, path.normalize(rel));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  try {
    const body = await fs.readFile(file);
    const ext = path.extname(file);
    res.writeHead(200, {
      'content-type': TYPES[ext] || 'application/octet-stream',
      'cache-control': ext === '.woff2' || ext === '.png' ? 'public, max-age=604800' : 'no-cache',
      'x-content-type-options': 'nosniff',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Nicht gefunden');
  }
});

// ---------- Echtzeit ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
const pinOk = (pin) => !PIN || (typeof pin === 'string' && pin.length === PIN.length &&
  crypto.timingSafeEqual(Buffer.from(pin), Buffer.from(PIN)));

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast() {
  const msg = JSON.stringify({ t: 'state', state });
  for (const c of wss.clients) if (c.readyState === 1 && c.authed) c.send(msg);
}

wss.on('connection', (ws) => {
  ws.authed = false;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.t === 'hello') {
      if (!pinOk(msg.pin)) return send(ws, { t: 'denied', needPin: true });
      ws.authed = true;
      return send(ws, { t: 'state', state });
    }
    if (!ws.authed) return;
    if (msg.t === 'op' && msg.op) {
      const op = { ...msg.op, at: Date.now() }; // Serverzeit zählt
      const changed = apply(state, op);
      send(ws, { t: 'ack', cid: msg.cid });
      if (changed) { state.rev++; scheduleSave(); broadcast(); }
    }
    if (msg.t === 'ping') send(ws, { t: 'pong' });
  });
});

// tote Verbindungen (z. B. gesperrtes iPhone) aufräumen
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);

async function shutdown() {
  if (saveTimer) await flush(); else await saving;
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
  console.log(`Tafel läuft auf http://localhost:${PORT}  ·  Speicher: ${store.name}${PIN ? '  ·  mit Zugangscode' : ''}`);
});
