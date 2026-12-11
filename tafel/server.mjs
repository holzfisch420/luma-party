// Tafel – Server: liefert die Web-App aus und verteilt Änderungen in Echtzeit per WebSocket.
// Speicher: PostgreSQL (DATABASE_URL) oder JSON-Datei (TAFEL_DATA_DIR, Standard ./data).
// Optional: TAFEL_PIN – Zugangscode, den alle beim ersten Öffnen eingeben müssen.
// Bilder (Pot) liegen in PostgreSQL (Tabelle tafel_images) bzw. im Datenordner unter images/.

// Wochen und Uhrzeiten nach Schweizer Zeit rechnen (Render-Server laufen in UTC).
process.env.TZ ||= 'Europe/Zurich';

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { apply, emptyState, weekKey } from './public/model.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3100;
const PIN = (process.env.TAFEL_PIN || '').trim();
const BOARD = (process.env.TAFEL_BOARD || 'main').trim();
const MAX_UPLOAD = 6 * 1024 * 1024;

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
    async putImage(id, full, thumb) {
      const d = path.join(dir, 'images');
      await fs.mkdir(d, { recursive: true });
      await fs.writeFile(path.join(d, `${id}.jpg`), full);
      await fs.writeFile(path.join(d, `${id}.thumb.jpg`), thumb);
    },
    async getImage(id, thumb) {
      try { return await fs.readFile(path.join(dir, 'images', `${id}${thumb ? '.thumb' : ''}.jpg`)); } catch { return null; }
    },
    async delImage(id) {
      for (const f of [`${id}.jpg`, `${id}.thumb.jpg`]) await fs.rm(path.join(dir, 'images', f), { force: true });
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
  await pool.query('CREATE TABLE IF NOT EXISTS tafel_images (id TEXT PRIMARY KEY, board TEXT NOT NULL, full_jpg BYTEA NOT NULL, thumb_jpg BYTEA NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())');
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
    async putImage(id, full, thumb) {
      await pool.query('INSERT INTO tafel_images (id, board, full_jpg, thumb_jpg) VALUES ($1, $2, $3, $4)', [id, BOARD, full, thumb]);
    },
    async getImage(id, thumb) {
      const r = await pool.query(`SELECT ${thumb ? 'thumb_jpg' : 'full_jpg'} AS b FROM tafel_images WHERE id = $1 AND board = $2`, [id, BOARD]);
      return r.rows[0]?.b || null;
    },
    async delImage(id) {
      await pool.query('DELETE FROM tafel_images WHERE id = $1 AND board = $2', [id, BOARD]);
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
  if (url.pathname === '/api/pot' && req.method === 'POST') return handleUpload(req, res);
  const m = url.pathname.match(/^\/api\/pot\/([\w-]{8,64})(\/thumb)?\.jpg$/);
  if (m && req.method === 'GET') {
    const img = (state.pot || []).some((x) => x.id === m[1]) ? await store.getImage(m[1], !!m[2]) : null;
    if (!img) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' });
    return res.end(img);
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

// ---------- Bilder hochladen (Pot) ----------
// Body: Vorschaubild + Vollbild direkt hintereinander (beide JPEG), Länge des Vorschaubilds im Header.
function jsonReply(res, code, obj) {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(obj));
}
async function handleUpload(req, res) {
  const h = req.headers;
  if (!pinOk(String(h['x-tafel-pin'] || ''))) return jsonReply(res, 403, { error: 'Zugangscode fehlt' });
  const by = String(h['x-tafel-person'] || '');
  if (!state.people.some((p) => p.id === by)) return jsonReply(res, 403, { error: 'Unbekannte Person' });
  const chunks = []; let size = 0;
  try {
    for await (const c of req) {
      size += c.length;
      if (size > MAX_UPLOAD) return jsonReply(res, 413, { error: 'Bild zu groß' });
      chunks.push(c);
    }
  } catch { return; }
  const body = Buffer.concat(chunks);
  const tl = parseInt(h['x-thumb-len'], 10);
  if (!(tl > 0 && tl < body.length)) return jsonReply(res, 400, { error: 'Ungültige Daten' });
  const thumb = body.subarray(0, tl); const full = body.subarray(tl);
  const isJpeg = (b) => b[0] === 0xff && b[1] === 0xd8;
  if (!isJpeg(thumb) || !isJpeg(full)) return jsonReply(res, 415, { error: 'Nur JPEG' });
  const id = crypto.randomUUID();
  try { await store.putImage(id, full, thumb); } catch (e) {
    console.error('Bild speichern fehlgeschlagen:', e.message);
    return jsonReply(res, 500, { error: 'Speichern fehlgeschlagen' });
  }
  let caption = '';
  try { caption = decodeURIComponent(String(h['x-caption'] || '')); } catch {}
  const op = { type: 'pot.add', id, by, week: weekKey(new Date()), w: Number(h['x-w']) || 0, h: Number(h['x-h']) || 0, caption, at: Date.now() };
  if (apply(state, op)) { state.rev++; scheduleSave(); broadcast(); }
  jsonReply(res, 200, { id });
}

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
      if (op.type === 'pot.add') { send(ws, { t: 'ack', cid: msg.cid }); return; } // nur über den Upload
      const changed = apply(state, op);
      if (changed && op.type === 'pot.delete') store.delImage(op.id).catch((e) => console.error('Bild löschen:', e.message));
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
