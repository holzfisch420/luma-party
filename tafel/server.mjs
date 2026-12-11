// Tafel – Server: liefert die Web-App aus und verteilt Änderungen in Echtzeit per WebSocket.
// Speicher: PostgreSQL (DATABASE_URL) oder JSON-Datei (TAFEL_DATA_DIR, Standard ./data).
// Accounts: TAFEL_ACCOUNTS = "Name:Passwort,Name2:Passwort2,…" (geheime Umgebungsvariable, nicht im Repo).
// Bilder (Pot) liegen in PostgreSQL (Tabelle tafel_images) bzw. im Datenordner unter images/.

// Wochen und Uhrzeiten nach Schweizer Zeit rechnen (Render-Server laufen in UTC).
process.env.TZ ||= 'Europe/Zurich';

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { apply, emptyState, weekKey, COLORS } from './public/model.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3100;
const ACCOUNTS_RAW = (process.env.TAFEL_ACCOUNTS || '').trim();
const BOARD = (process.env.TAFEL_BOARD || 'main').trim();
const MAX_UPLOAD = 6 * 1024 * 1024;

// ---------- Accounts ----------
// Passwörter werden nur gehasht im Speicher gehalten; Login gibt ein signiertes Token zurück.
const ACCOUNTS = ACCOUNTS_RAW.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map((entry) => {
  const i = entry.search(/[:/]/);
  const name = entry.slice(0, i).trim(); const pass = entry.slice(i + 1).trim();
  if (i < 1 || !pass || !/^[\p{L}\d._-]{1,24}$/u.test(name)) { console.error(`Account ungültig: "${name || entry.slice(0, 3)}…"`); return null; }
  const salt = crypto.randomBytes(16);
  return { id: `acc-${name.toLowerCase()}`, name, salt, hash: crypto.scryptSync(pass, salt, 32) };
}).filter(Boolean);
const SECRET = crypto.createHash('sha256').update(`tafel:${process.env.TAFEL_SECRET || ACCOUNTS_RAW}`).digest();
const accountById = (id) => ACCOUNTS.find((a) => a.id === id);

function checkLogin(user, pass) {
  const acc = ACCOUNTS.find((a) => a.name.toLowerCase() === String(user || '').trim().toLowerCase());
  const salt = acc?.salt || crypto.randomBytes(16);
  const h = crypto.scryptSync(String(pass || ''), salt, 32); // auch bei unbekanntem Namen rechnen (gleiche Dauer)
  return acc && crypto.timingSafeEqual(h, acc.hash) ? acc : null;
}
function sign(payload) { return crypto.createHmac('sha256', SECRET).update(payload).digest('base64url'); }
function makeToken(id) { const p = `${id}.${Date.now().toString(36)}`; return `${Buffer.from(p).toString('base64url')}.${sign(p)}`; }
function verifyToken(token) {
  if (typeof token !== 'string' || token.length > 300) return null;
  const [b, sig] = token.split('.');
  if (!b || !sig) return null;
  const p = Buffer.from(b, 'base64url').toString();
  const good = Buffer.from(sign(p)); const given = Buffer.from(sig);
  if (good.length !== given.length || !crypto.timingSafeEqual(good, given)) return null;
  return accountById(p.slice(0, p.lastIndexOf('.'))) || null;
}

// einfacher Schutz gegen Passwort-Raten: max. 10 Fehlversuche pro IP in 10 Minuten
const fails = new Map();
function tooManyFails(ip) {
  const now = Date.now(); const f = fails.get(ip);
  if (!f || now - f.since > 600000) return false;
  return f.n >= 10;
}
function noteFail(ip) {
  const now = Date.now(); const f = fails.get(ip);
  if (!f || now - f.since > 600000) fails.set(ip, { n: 1, since: now }); else f.n++;
  if (fails.size > 5000) fails.clear();
}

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
syncPeopleWithAccounts();

// Personen = Accounts. Alte Personen werden entfernt; wer gleich heisst wie ein Account,
// wird übernommen (Bilder, Likes, Stempel usw. gehören danach dem Account).
function syncPeopleWithAccounts() {
  const old = state.people || [];
  const remap = new Map();
  for (const p of old) {
    const acc = ACCOUNTS.find((a) => a.name.toLowerCase() === String(p.name || '').trim().toLowerCase());
    if (acc && p.id !== acc.id) remap.set(p.id, acc.id);
  }
  if (remap.size) {
    let json = JSON.stringify(state);
    for (const [from, to] of remap) json = json.split(`"${from}"`).join(`"${to}"`);
    state = JSON.parse(json);
    for (const img of state.pot || []) {
      img.likes = [...new Set(img.likes || [])].filter((x) => x !== img.by);
    }
  }
  const before = (state.people || []).map((p) => p.id);
  state.people = ACCOUNTS.map((a, i) => {
    const prev = (state.people || []).find((p) => p.id === a.id);
    return { id: a.id, name: a.name, color: prev?.color || COLORS[i % COLORS.length], since: prev?.since || Date.now() };
  });
  const ids = new Set(state.people.map((p) => p.id));
  for (const wk of Object.values(state.checks || {})) {
    for (const duty of Object.values(wk)) for (const pid of Object.keys(duty)) if (!ids.has(pid)) delete duty[pid];
  }
  const changed = remap.size || before.length !== ids.size || before.some((id) => !ids.has(id));
  if (changed) {
    state.rev = (state.rev || 0) + 1;
    console.log(`Personen an Accounts angepasst (${before.length} → ${ids.size}, übernommen: ${remap.size})`);
  }
  return changed;
}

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
  if (url.pathname === '/api/login' && req.method === 'POST') return handleLogin(req, res);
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
async function handleLogin(req, res) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (tooManyFails(ip)) return jsonReply(res, 429, { error: 'Zu viele Versuche – warte ein paar Minuten.' });
  let body = '';
  try { for await (const c of req) { body += c; if (body.length > 2000) return jsonReply(res, 413, { error: 'Zu gross' }); } } catch { return; }
  let data; try { data = JSON.parse(body); } catch { return jsonReply(res, 400, { error: 'Ungültige Daten' }); }
  const acc = checkLogin(data.user, data.pass);
  if (!acc) { noteFail(ip); return jsonReply(res, 401, { error: 'Benutzername oder Passwort stimmt nicht.' }); }
  jsonReply(res, 200, { token: makeToken(acc.id), id: acc.id, name: acc.name });
}

async function handleUpload(req, res) {
  const h = req.headers;
  const acc = verifyToken(String(h['x-tafel-token'] || ''));
  if (!acc) return jsonReply(res, 403, { error: 'Nicht angemeldet' });
  const by = acc.id;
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
      const acc = verifyToken(msg.token);
      if (!acc) return send(ws, { t: 'denied' });
      ws.authed = true;
      ws.personId = acc.id;
      return send(ws, { t: 'state', state, me: { id: acc.id, name: acc.name } });
    }
    if (!ws.authed) return;
    if (msg.t === 'op' && msg.op) {
      const op = { ...msg.op, by: ws.personId, at: Date.now() }; // Serverzeit und angemeldete Person zählen
      const blocked = op.type === 'pot.add' || op.type === 'person.remove' || // Bilder nur über den Upload, Personen = Accounts
        (op.type === 'person.upsert' && op.id !== ws.personId);
      if (op.type === 'person.upsert') op.name = accountById(ws.personId)?.name; // Name ist fix, nur die Farbe ist wählbar
      if (blocked) { send(ws, { t: 'ack', cid: msg.cid }); return; }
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

flush(); // angepasste Personenliste sofort sichern
server.listen(PORT, () => {
  console.log(`Tafel läuft auf http://localhost:${PORT}  ·  Speicher: ${store.name}  ·  Accounts: ${ACCOUNTS.length}`);
  if (!ACCOUNTS.length) console.warn('Achtung: TAFEL_ACCOUNTS ist leer – niemand kann sich anmelden.');
});
