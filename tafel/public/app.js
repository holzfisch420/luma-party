import { apply, emptyState, weekKey, COLORS, POT_GOAL, POT_BONUS, POT_FIRST, POT_TAGS, potWeek, potTotal, potBestOf, potLikesRank } from './model.js';

// ---------- Hilfen ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const clone = (o) => JSON.parse(JSON.stringify(o));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const DOW = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MON_SHORT = ['JAN', 'FEB', 'MÄR', 'APR', 'MAI', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEZ'];
const today = () => ymd(new Date());
const dayDiff = (s) => Math.round((parseYmd(s) - parseYmd(today())) / 86400000);
const monday = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const initial = (name) => (name || '?').trim().charAt(0).toUpperCase();
const vibrate = (ms = 12) => navigator.vibrate?.(ms);

function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.floor(s / 3600)} Std.`;
  const d = new Date(ts);
  return `am ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
}
function hm(ts) { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

// ---------- Zustand ----------
const LS = window.localStorage;
const load = (k, f) => { try { return JSON.parse(LS.getItem(k)) ?? f; } catch { return f; } };
let me = load('tafel.me', null);
// Farben aus dem ersten (dunklen) Design auf die neue Palette umstellen
const OLD_COLORS = ['#ffb000', '#ff4d2e', '#2ee6a6', '#4da3ff', '#c77dff', '#ff6fb5', '#e8e8e0', '#9be22e'];
if (me && !COLORS.includes(me.color)) { me.color = COLORS[Math.max(0, OLD_COLORS.indexOf(me.color))]; LS.setItem('tafel.me', JSON.stringify(me)); }
let pin = LS.getItem('tafel.pin') || '';
let serverState = load('tafel.cache', null);
let pending = load('tafel.pending', []);
let S = emptyState();

const ui = {
  tab: LS.getItem('tafel.tab') || 'todos',
  filter: 'open',
  weekOffset: 0,
  weekPerson: null,
  calMonth: (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })(),
  calSel: today(),
  freshSlot: '',
  potOffset: 0,
  potRank: 'week',
  potMode: 'week',
  bestOffset: 0,
  candTag: 'story',
  uploading: 0,
  freshImg: new Set(),
  sheetOpen: false,
};

function recompute() {
  S = Object.assign(emptyState(), clone(serverState || {}));
  for (const p of pending) apply(S, clone(p.op));
}
const person = (id) => S.people.find((p) => p.id === id);
const nameOf = (id) => person(id)?.name || 'Jemand';
const colorOf = (id) => person(id)?.color || '#b9b3d6';

function dispatch(op) {
  if (!me) return;
  op.by = me.id;
  op.at = Date.now();
  const cid = uid();
  pending.push({ cid, op });
  LS.setItem('tafel.pending', JSON.stringify(pending));
  sendOp({ cid, op });
  recompute();
  render();
}

// ---------- Verbindung ----------
let ws = null;
let connected = false;
let retry = 0;
let retryTimer = null;
let pongTimer = null;

function setLive(mode) {
  const el = $('#live');
  el.className = `live ${mode}`;
  el.querySelector('span').textContent = mode === 'on' ? 'LIVE' : mode === 'off' ? 'OFFLINE' : 'VERBINDE';
}

function connect() {
  clearTimeout(retryTimer);
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  setLive('wait');
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => { retry = 0; ws.send(JSON.stringify({ t: 'hello', pin })); };
  ws.onmessage = (ev) => {
    let msg; try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.t === 'denied') { connected = false; showGate(true); return; }
    if (msg.t === 'pong') { clearTimeout(pongTimer); return; }
    if (msg.t === 'ack') {
      pending = pending.filter((p) => p.cid !== msg.cid);
      LS.setItem('tafel.pending', JSON.stringify(pending));
      return;
    }
    if (msg.t === 'state') {
      const first = !connected;
      connected = true;
      setLive('on');
      serverState = msg.state;
      LS.setItem('tafel.cache', JSON.stringify(serverState));
      if (first) {
        if (pin) LS.setItem('tafel.pin', pin);
        for (const p of pending) ws.send(JSON.stringify({ t: 'op', ...p }));
        if (!me) showGate(false); else { hideGate(); ensureMe(); }
      }
      recompute();
      render();
    }
  };
  ws.onclose = () => {
    connected = false;
    setLive('off');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, Math.min(15000, 600 * 2 ** retry++));
  };
  ws.onerror = () => ws.close();
}
function sendOp(p) { if (connected && ws?.readyState === 1) ws.send(JSON.stringify({ t: 'op', ...p })); }

function ensureMe() {
  const p = serverState?.people?.find((x) => x.id === me.id);
  if (!p || p.name !== me.name || p.color !== me.color) dispatch({ type: 'person.upsert', id: me.id, name: me.name, color: me.color });
}

// iPhone: nach dem Entsperren ist die Verbindung oft tot, ohne es zu merken → prüfen.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (!ws || ws.readyState > 1) { retry = 0; connect(); return; }
  if (ws.readyState === 1) {
    ws.send(JSON.stringify({ t: 'ping' }));
    clearTimeout(pongTimer);
    pongTimer = setTimeout(() => { try { ws.close(); } catch {} retry = 0; connect(); }, 3500);
  }
  tickClock(true);
  render();
});
window.addEventListener('online', () => { retry = 0; connect(); });

// ---------- Einstieg ----------
let gateColor = me?.color || COLORS[Math.floor(Math.random() * COLORS.length)];
function showGate(needPin) {
  const gate = $('#gate');
  gate.hidden = false;
  $('#pinField').hidden = !needPin;
  const err = $('#gateError');
  if (needPin && pin) { err.hidden = false; err.textContent = 'Zugangscode stimmt nicht.'; } else err.hidden = true;
  if (me) $('#gateForm').name.value = me.name;
  $('#gateColors').innerHTML = COLORS.map((c) => `<button type="button" data-c="${c}" style="--c:${c}" class="${c === gateColor ? 'on' : ''}" aria-label="Farbe"></button>`).join('');
  const d = new Date();
  $('#gateDate').textContent = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}
function hideGate() { $('#gate').hidden = true; }
$('#gateColors').addEventListener('click', (e) => {
  const b = e.target.closest('[data-c]'); if (!b) return;
  gateColor = b.dataset.c;
  [...$('#gateColors').children].forEach((x) => x.classList.toggle('on', x === b));
});
$('#gateForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const name = f.name.value.trim();
  if (!$('#pinField').hidden) {
    pin = f.pin.value.trim();
    if (!name) return;
    me = { id: me?.id || uid(), name, color: gateColor };
    LS.setItem('tafel.me', JSON.stringify(me));
    try { ws?.close(); } catch {}
    retry = 0; connect();
    return;
  }
  if (!name) return;
  me = { id: me?.id || uid(), name, color: gateColor };
  LS.setItem('tafel.me', JSON.stringify(me));
  hideGate();
  ensureMe();
  vibrate(20);
});

// ---------- Uhr ----------
let lastClock = '';
function tickClock(force) {
  const d = new Date();
  const s = `${pad(d.getHours())}${pad(d.getMinutes())}`;
  if (s === lastClock && !force) return;
  const el = $('#clock');
  if (!el.children.length || force) {
    el.innerHTML = `<span class="flap">${s[0]}</span><span class="flap">${s[1]}</span><span class="sep">:</span><span class="flap">${s[2]}</span><span class="flap">${s[3]}</span>`;
  } else {
    const flaps = el.querySelectorAll('.flap');
    [...s].forEach((ch, i) => {
      if (flaps[i].textContent !== ch) {
        flaps[i].classList.remove('flip'); void flaps[i].offsetWidth; flaps[i].classList.add('flip');
        setTimeout(() => { flaps[i].textContent = ch; }, 190);
      }
    });
  }
  if (lastClock && s.slice(0, 2) === '00' && lastClock.slice(0, 2) === '23') render();
  lastClock = s;
  const wk = weekKey(d).split('-W')[1];
  $('#weekLabel').textContent = `KW ${wk} · ${DOW[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
}
setInterval(tickClock, 1000);

// ---------- Toast ----------
let toastTimer;
function toast(text, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">Rückgängig</button>' : ''}`;
  t.classList.add('show');
  if (undo) t.querySelector('button').onclick = () => { undo(); t.classList.remove('show'); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), undo ? 5000 : 2200);
}

// ---------- Tabs ----------
function setTab(tab) {
  ui.tab = tab;
  LS.setItem('tafel.tab', tab);
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  document.querySelectorAll('.view').forEach((v) => { v.hidden = v.dataset.view !== tab; });
  window.scrollTo({ top: 0 });
  render();
}
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });

// ---------- Aufgaben ----------
function dueInfo(t) {
  if (!t.due) return { big: '—', small: 'offen', cls: 'none' };
  const n = dayDiff(t.due);
  const d = parseYmd(t.due);
  const small = `${DOW[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
  let big = small.slice(3);
  if (n === 0) big = 'Heute'; else if (n === 1) big = 'Morgen'; else if (n === -1) big = 'Gestern';
  else if (n > 1 && n < 7) big = DOW[d.getDay()];
  return { big, small: n >= -1 && n <= 1 ? small : n > 1 && n < 7 ? small.slice(3) : `${n < 0 ? 'seit ' + -n + ' Tagen' : 'in ' + n + ' Tagen'}`, cls: !t.done && n < 0 ? 'late' : '' };
}
function sortTodos(list) {
  const rank = (t) => (t.urgent ? 0 : 1);
  return list.sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.done) return b.doneAt - a.doneAt;
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.due !== b.due) return !a.due ? 1 : !b.due ? -1 : a.due < b.due ? -1 : 1;
    return a.createdAt - b.createdAt;
  });
}
const FILTERS = [
  ['open', 'Offen', (t) => !t.done],
  ['mine', 'Meine', (t) => !t.done && t.assignee === me?.id],
  ['urgent', 'Eilig', (t) => !t.done && (t.urgent || (t.due && dayDiff(t.due) < 0))],
  ['done', 'Erledigt', (t) => t.done],
];

const seenRows = new Set();
let boardPrimed = false;
function renderTodos() {
  $('#todoFilters').innerHTML = FILTERS.map(([k, label, fn]) =>
    `<button class="chip ${ui.filter === k ? 'on' : ''}" data-filter="${k}">${label}<em>${S.todos.filter(fn).length}</em></button>`).join('');
  const fn = FILTERS.find((f) => f[0] === ui.filter)[2];
  const list = sortTodos(S.todos.filter(fn));
  const board = $('#todoBoard');
  if (!list.length) {
    const msgs = {
      open: ['Alles erledigt! 🎉', 'Nichts offen. Oben einfach was Neues eintippen.'],
      mine: ['Chill-Modus 😎', 'Dir ist gerade nichts zugeteilt.'],
      urgent: ['Alles easy 🌈', 'Nichts Eiliges, nichts zu spät.'],
      done: ['Noch nichts abgehakt', 'Erledigte Aufgaben landen hier. ✅'],
    }[ui.filter];
    board.innerHTML = `<div class="board"><div class="empty"><strong>${msgs[0]}</strong>${msgs[1]}</div></div>`;
    return;
  }
  const rows = list.map((t) => {
    const key = `${t.id}:${t.updatedAt}`;
    const isNew = boardPrimed && !seenRows.has(key);
    seenRows.add(key);
    const d = dueInfo(t);
    const a = person(t.assignee);
    let pill = '<span class="pill">offen</span>';
    if (t.done) pill = '<span class="pill ok">erledigt ✓</span>';
    else if (t.urgent) pill = '<span class="pill urgent">eilig 🔥</span>';
    else if (d.cls === 'late') pill = '<span class="pill late">zu spät ⏰</span>';
    const meta = t.done ? `✓ ${esc(nameOf(t.doneBy))} · ${ago(t.doneAt)}` : `${t.note ? '✎ ' + esc(t.note.slice(0, 40)) + (t.note.length > 40 ? '…' : '') + ' · ' : ''}von ${esc(nameOf(t.createdBy))}`;
    return `<div class="row ${t.done ? 'done' : ''} ${isNew ? 'new' : ''}" data-id="${t.id}" style="--assignee:${a ? a.color : 'transparent'}">
      <button class="check" data-act="toggle" aria-label="${t.done ? 'Wieder öffnen' : 'Erledigt'}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></button>
      <div class="due ${d.cls}">${d.big}<small>${d.small}</small></div>
      <button class="dest" data-act="edit"><div class="dest-title">${esc(t.title)}</div><div class="dest-meta">${meta}</div></button>
      <div class="status">${a ? `<span class="gleis" style="--c:${a.color}">${esc(initial(a.name))}</span>` : '<span class="gleis all">alle</span>'}${pill}</div>
    </div>`;
  }).join('');
  boardPrimed = true;
  board.innerHTML = `<div class="board"><div class="board-head"><span>✓</span><span>FÄLLIG</span><span>ZIEL</span><span>GLEIS</span></div>${rows}</div>
    ${ui.filter === 'done' ? `<div class="done-bar"><span class="label">${list.length} erledigt</span><button class="link danger" data-act="clearDone">Erledigte abräumen</button></div>` : ''}`;
}

$('#todoFilters').addEventListener('click', (e) => { const b = e.target.closest('[data-filter]'); if (b) { ui.filter = b.dataset.filter; render(); } });
$('#todoBoard').addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'clearDone') {
    const done = S.todos.filter((t) => t.done);
    if (confirm(`${done.length} erledigte Aufgaben endgültig entfernen?`)) dispatch({ type: 'todo.clearDone' });
    return;
  }
  const row = e.target.closest('.row'); if (!row) return;
  const t = S.todos.find((x) => x.id === row.dataset.id); if (!t) return;
  if (act === 'toggle') {
    dispatch({ type: 'todo.toggle', id: t.id, done: !t.done });
    vibrate(t.done ? 10 : 25);
    if (!t.done) toast(`„${t.title}“ erledigt`, () => dispatch({ type: 'todo.toggle', id: t.id, done: false }));
  }
  if (act === 'edit') openTodoSheet(t);
});

$('#quickAdd').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#quickInput');
  const title = input.value.trim();
  if (!title) { openTodoSheet(null); return; }
  // Kurzbefehle: "!" = eilig, "@Name" = zuteilen, "heute"/"morgen" am Ende = Datum
  let t = title; let urgent = false; let assignee = ''; let due = '';
  if (/(^|\s)!(\s|$)/.test(t) || t.endsWith('!')) { urgent = true; t = t.replace(/(^|\s)!+(?=\s|$)/g, ' ').replace(/!+$/, ''); }
  const at = t.match(/@(\S+)/);
  if (at) { const p = S.people.find((x) => x.name.toLowerCase().startsWith(at[1].toLowerCase())); if (p) { assignee = p.id; t = t.replace(at[0], ''); } }
  const dm = t.match(/\s(heute|morgen)\s*$/i);
  if (dm) { due = ymd(addDays(new Date(), dm[1].toLowerCase() === 'morgen' ? 1 : 0)); t = t.slice(0, dm.index); }
  t = t.replace(/\s+/g, ' ').trim() || title;
  dispatch({ type: 'todo.add', id: uid(), title: t, urgent, assignee, due });
  input.value = '';
  if (ui.filter === 'done') ui.filter = 'open';
  vibrate(15);
  render();
});
$('#quickMore').addEventListener('click', () => openTodoSheet(null, $('#quickInput').value.trim()));

// ---------- Bottom Sheet ----------
function openSheet(html, mount) {
  ui.sheetOpen = true;
  $('#sheetBody').innerHTML = html;
  $('#sheet').hidden = false; $('#sheetBackdrop').hidden = false;
  document.body.style.overflow = 'hidden';
  mount?.($('#sheetBody'));
}
function closeSheet() {
  ui.sheetOpen = false;
  $('#sheet').hidden = true; $('#sheetBackdrop').hidden = true;
  document.body.style.overflow = '';
  render();
}
$('#sheetBackdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.sheetOpen) closeSheet(); });

function pickPeople(selected, allowAll = true) {
  return `<div class="pick" data-pick="assignee">${allowAll ? `<button type="button" data-v="" class="${!selected ? 'on' : ''}">Alle</button>` : ''}${S.people.map((p) =>
    `<button type="button" data-v="${p.id}" class="${selected === p.id ? 'on' : ''}"><i style="--c:${p.color}"></i>${esc(p.name)}${p.id === me?.id ? ' (ich)' : ''}</button>`).join('')}</div>`;
}
function bindPick(root, name, onPick) {
  const el = root.querySelector(`[data-pick="${name}"]`);
  el?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    [...el.children].forEach((x) => x.classList.toggle('on', x === b));
    onPick(b.dataset.v);
  });
}

function openTodoSheet(t, presetTitle = '') {
  const v = t ? { ...t } : { title: presetTitle, note: '', assignee: '', due: '', urgent: false };
  const quick = [['Heute', 0], ['Morgen', 1], ['Freitag', ((5 - new Date().getDay() + 7) % 7) || 7], ['Nächste Woche', 7]];
  openSheet(`<form id="todoForm" autocomplete="off">
    <h2>${t ? 'Aufgabe bearbeiten' : 'Neue Aufgabe'}</h2>
    ${t ? `<p class="meta-line">Eingetragen von ${esc(nameOf(t.createdBy))} · ${ago(t.createdAt)}${t.done ? ` · erledigt von ${esc(nameOf(t.doneBy))}` : ''}</p>` : ''}
    <label class="field"><span>Ziel</span><input name="title" maxlength="140" required value="${esc(v.title)}" placeholder="Was muss passieren?"></label>
    <label class="field"><span>Notiz</span><textarea name="note" maxlength="1000" placeholder="Details, Links, Mengen …">${esc(v.note)}</textarea></label>
    <div class="field"><span>Gleis · wer kümmert sich?</span>${pickPeople(v.assignee)}</div>
    <div class="field"><span>Fällig</span>
      <div class="pick" data-pick="due">${quick.map(([l, n]) => `<button type="button" data-v="${ymd(addDays(new Date(), n))}">${l}</button>`).join('')}<button type="button" data-v="">Ohne</button></div>
      <input type="date" name="due" value="${esc(v.due)}">
    </div>
    <button type="button" class="toggle ${v.urgent ? 'on' : ''}" id="urgentToggle"><span>Eilig – ganz oben anzeigen</span><span class="sw"></span></button>
    <div class="actions">
      ${t ? '<button type="button" class="btn btn-danger" id="delTodo">Löschen</button>' : '<button type="button" class="btn btn-ghost" data-close>Abbrechen</button>'}
      <button type="submit" class="btn btn-amber grow">${t ? 'Speichern' : 'Eintragen'}</button>
    </div>
  </form>`, (root) => {
    const f = root.querySelector('form');
    if (!t) setTimeout(() => f.title.focus(), 280);
    bindPick(root, 'assignee', (val) => { v.assignee = val; });
    bindPick(root, 'due', (val) => { f.due.value = val; });
    root.querySelector('#urgentToggle').onclick = (e) => { v.urgent = !v.urgent; e.currentTarget.classList.toggle('on', v.urgent); };
    root.querySelector('[data-close]')?.addEventListener('click', closeSheet);
    root.querySelector('#delTodo')?.addEventListener('click', () => {
      const snapshot = clone(t);
      dispatch({ type: 'todo.delete', id: t.id });
      closeSheet();
      toast('Aufgabe gelöscht', () => {
        dispatch({ type: 'todo.add', ...snapshot });
        if (snapshot.done) dispatch({ type: 'todo.toggle', id: snapshot.id, done: true });
      });
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = { title: f.title.value, note: f.note.value, assignee: v.assignee, due: f.due.value, urgent: v.urgent };
      if (!data.title.trim()) return;
      if (t) dispatch({ type: 'todo.update', id: t.id, ...data });
      else { dispatch({ type: 'todo.add', id: uid(), ...data }); $('#quickInput').value = ''; ui.filter = 'open'; }
      closeSheet();
    });
  });
}

// ---------- Woche / Stempelkarte ----------
function weekInfo(offset) {
  const mon = addDays(monday(new Date()), offset * 7);
  const sun = addDays(mon, 6);
  const key = weekKey(mon);
  const range = mon.getMonth() === sun.getMonth()
    ? `${mon.getDate()}.–${sun.getDate()}. ${MON_SHORT[sun.getMonth()]}`
    : `${mon.getDate()}. ${MON_SHORT[mon.getMonth()]} – ${sun.getDate()}. ${MON_SHORT[sun.getMonth()]}`;
  return { key, num: key.split('-W')[1], range, mon, sun };
}
function progress(week, pid) {
  const wk = S.checks[week] || {};
  let done = 0; let total = 0; const missing = [];
  for (const d of S.duties) {
    const c = Math.min(d.times, wk[d.id]?.[pid] || 0);
    done += c; total += d.times;
    if (c < d.times) missing.push(d.times > 1 ? `${d.title} (${c}/${d.times})` : d.title);
  }
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0, missing };
}

function renderWeek() {
  const w = weekInfo(ui.weekOffset);
  const pid = person(ui.weekPerson) ? ui.weekPerson : me?.id;
  const p = person(pid) || me;
  const head = `<div class="weeknav">
      <button data-week="-1" aria-label="Vorige Woche">‹</button>
      <div class="weeknav-mid"><b>KW ${w.num}</b><span class="${ui.weekOffset === 0 ? 'now' : ''}">${ui.weekOffset === 0 ? 'DIESE WOCHE · ' : ''}${w.range}</span></div>
      <button data-week="1" aria-label="Nächste Woche">›</button>
    </div>`;
  if (!S.duties.length) {
    $('#weekView').innerHTML = `${head}<div class="board"><div class="empty"><strong>Noch leer ✍️</strong>Legt fest, was jede Person pro Woche erledigt haben muss –<br>z. B. „Stunden eintragen“, „Küche aufräumen“, „Wochenbericht“.<br><br><button class="btn btn-amber" data-act="duties">Wochenpflichten festlegen</button></div></div>`;
    return;
  }
  const wk = S.checks[w.key] || {};
  const pr = progress(w.key, pid);
  const duties = S.duties.map((d, di) => {
    const c = Math.min(d.times, wk[d.id]?.[pid] || 0);
    const slots = Array.from({ length: d.times }, (_, i) => {
      const on = i < c;
      const fresh = on && ui.freshSlot === `${w.key}:${d.id}:${pid}:${i}`;
      const r = ((di * 7 + i * 13) % 30) - 18;
      return `<button class="slot ${on ? 'on' : ''} ${fresh ? 'fresh' : ''}" data-duty="${d.id}" data-i="${i}" aria-label="${esc(d.title)} ${i + 1}">${on ? `<span class="ink" style="--r:${r}deg;--sticker:${p?.color || '#7c5cff'}">✓</span>` : ''}</button>`;
    }).join('');
    return `<div class="duty"><div class="duty-name">${esc(d.title)}<small>${d.times > 1 ? `${d.times}× pro Woche · ${c}/${d.times}` : '1× pro Woche'}</small></div><div class="slots">${slots}</div></div>`;
  }).join('');
  const team = S.people.map((x) => {
    const q = progress(w.key, x.id);
    return `<button class="mate ${x.id === pid ? 'sel' : ''}" data-person="${x.id}">
      <span class="avatar sm" style="--c:${x.color}">${esc(initial(x.name))}</span>
      <span><span class="mate-name">${esc(x.name)}${x.id === me?.id ? ' · ich' : ''}</span><div class="bar" style="--c:${x.color}"><i style="width:${q.pct}%"></i></div>
      <div class="mate-miss">${q.missing.length ? 'Fehlt: ' + esc(q.missing.join(', ')) : 'Alles gestempelt ✓'}</div></span>
      <span class="mate-pct">${q.pct}%</span></button>`;
  }).join('');
  $('#weekView').innerHTML = `${head}
    <div class="card ${pr.total && pr.done === pr.total ? 'complete' : ''}">
      <div class="card-head">
        <div><div class="card-title">Stempelkarte</div><div class="card-sub">KW ${w.num} · ${w.range}</div>
        <div class="card-who" style="margin-top:8px"><span class="avatar sm" style="--c:${p?.color}">${esc(initial(p?.name))}</span>${esc(p?.name)}${pid !== me?.id ? ' · du stempelst mit' : ''}</div></div>
        <div class="card-score">${pr.done}/${pr.total}<small>GESTEMPELT</small></div>
      </div>
      ${duties}
    </div>
    <div class="h-sec" style="margin-top:28px">Team <small>Antippen = Karte ansehen</small></div>
    <div class="team">${team}</div>
    <div class="done-bar"><span class="label">${S.duties.length} Wochenpflichten</span><button class="link" data-act="duties">Pflichten bearbeiten</button></div>`;
  ui.freshSlot = '';
}

$('#weekView').addEventListener('click', (e) => {
  const nav = e.target.closest('[data-week]');
  if (nav) { ui.weekOffset += Number(nav.dataset.week); render(); return; }
  if (e.target.closest('[data-act="duties"]')) { openDutiesSheet(); return; }
  const m = e.target.closest('[data-person]');
  if (m) { ui.weekPerson = m.dataset.person; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const s = e.target.closest('.slot');
  if (s) {
    const w = weekInfo(ui.weekOffset);
    const pid = person(ui.weekPerson) ? ui.weekPerson : me.id;
    const c = (S.checks[w.key] || {})[s.dataset.duty]?.[pid] || 0;
    const i = Number(s.dataset.i);
    const next = i < c ? i : i + 1;
    if (next > c) { ui.freshSlot = `${w.key}:${s.dataset.duty}:${pid}:${next - 1}`; vibrate([10, 30, 20]); } else vibrate(8);
    dispatch({ type: 'check.set', week: w.key, duty: s.dataset.duty, person: pid, count: next });
  }
});

function openDutiesSheet() {
  const draw = () => S.duties.map((d) => `<div class="duty-edit" data-id="${d.id}">
      <input value="${esc(d.title)}" maxlength="80" data-f="title" aria-label="Pflicht">
      <input type="number" min="1" max="7" value="${d.times}" data-f="times" aria-label="Mal pro Woche" inputmode="numeric">
      <button type="button" class="x" aria-label="Entfernen">×</button></div>`).join('') || '<p class="meta-line">Noch keine Pflichten.</p>';
  openSheet(`<h2>Wochenpflichten</h2>
    <p class="meta-line">Gilt für alle in der Crew. Zahl = wie oft pro Woche.</p>
    <div id="dutyList">${draw()}</div>
    <form id="dutyAdd" class="duty-edit" style="margin-top:14px" autocomplete="off">
      <input name="title" maxlength="80" placeholder="Neue Pflicht, z. B. Stunden eintragen">
      <input name="times" type="number" min="1" max="7" value="1" inputmode="numeric" aria-label="Mal pro Woche">
      <button class="btn btn-amber" style="padding:0" aria-label="Hinzufügen">+</button>
    </form>
    <div class="actions" style="margin-top:14px"><button type="button" class="btn btn-amber btn-block" data-close>Fertig</button></div>`, (root) => {
    const list = root.querySelector('#dutyList');
    root.querySelector('[data-close]').onclick = closeSheet;
    list.addEventListener('change', (e) => {
      const row = e.target.closest('.duty-edit');
      dispatch({ type: 'duty.update', id: row.dataset.id, [e.target.dataset.f]: e.target.value });
    });
    list.addEventListener('click', (e) => {
      if (!e.target.closest('.x')) return;
      const row = e.target.closest('.duty-edit');
      const d = S.duties.find((x) => x.id === row.dataset.id);
      if (d && confirm(`„${d.title}“ entfernen?`)) { dispatch({ type: 'duty.delete', id: d.id }); list.innerHTML = draw(); }
    });
    root.querySelector('#dutyAdd').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      if (!f.title.value.trim()) return;
      dispatch({ type: 'duty.add', id: uid(), title: f.title.value, times: f.times.value });
      f.title.value = ''; f.times.value = 1;
      list.innerHTML = draw();
      f.title.focus();
    });
  });
}

// ---------- Fahrplan / Kalender ----------
function renderCal() {
  const m = ui.calMonth;
  const start = monday(m);
  const days = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i >= 35 && d.getMonth() !== m.getMonth()) break;
    days.push(d);
  }
  const evBy = {}; const tdBy = {};
  for (const e of S.events) (evBy[e.date] ||= []).push(e);
  for (const t of S.todos) if (t.due && !t.done) (tdBy[t.due] ||= []).push(t);
  const t0 = today();
  const cells = days.map((d) => {
    const k = ymd(d);
    const ev = evBy[k] || []; const td = tdBy[k] || [];
    const cls = [d.getMonth() !== m.getMonth() && 'out', k === t0 && 'today', k === ui.calSel && 'sel', (d.getDay() === 0 || d.getDay() === 6) && 'weekend'].filter(Boolean).join(' ');
    return `<button class="day ${cls}" data-day="${k}">${d.getDate()}
      ${ev.length ? `<span class="ticks">${ev.slice(0, 3).map(() => '<i class="tick"></i>').join('')}</span>` : ''}
      ${td.length ? `<span class="dots">${td.slice(0, 3).map(() => '<i class="dot"></i>').join('')}</span>` : ''}</button>`;
  }).join('');

  const sel = parseYmd(ui.calSel);
  const items = [
    ...(evBy[ui.calSel] || []).sort((a, b) => (a.time || '99').localeCompare(b.time || '99')).map((e) =>
      `<button class="slot-row" data-event="${e.id}"><span class="slot-time">${e.time || 'ganzt.'}</span><span><div class="slot-title">${esc(e.title)}</div>${e.note ? `<div class="slot-note">${esc(e.note)}</div>` : ''}</span><span class="label">${esc(initial(nameOf(e.createdBy)))}</span></button>`),
    ...(tdBy[ui.calSel] || []).map((t) =>
      `<button class="slot-row" data-todo="${t.id}"><span class="slot-time task">TO-DO</span><span><div class="slot-title">${esc(t.title)}</div><div class="slot-note">${t.assignee ? esc(nameOf(t.assignee)) : 'Alle'}</div></span>${t.assignee ? `<span class="gleis" style="--c:${colorOf(t.assignee)}">${esc(initial(nameOf(t.assignee)))}</span>` : '<span class="gleis all">alle</span>'}</button>`),
  ].join('');

  const upcoming = S.events.filter((e) => e.date >= t0).sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99'))).slice(0, 6);
  const upHtml = upcoming.map((e) => {
    const d = parseYmd(e.date); const n = dayDiff(e.date);
    const when = n === 0 ? 'Heute' : n === 1 ? 'Morgen' : `${DOW[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
    return `<button class="slot-row" data-event="${e.id}"><span class="slot-time">${e.time || '—'}</span><span><div class="slot-title">${esc(e.title)}</div><div class="slot-note">${when}</div></span><span class="label">${n > 1 ? `in ${n} T.` : ''}</span></button>`;
  }).join('');

  $('#calView').innerHTML = `<div class="cal-head"><b>${MONTHS[m.getMonth()]}<small>${m.getFullYear()}</small></b>
      <div class="nav"><button data-month="-1" aria-label="Voriger Monat">‹</button><button data-month="0">Heute</button><button data-month="1" aria-label="Nächster Monat">›</button></div></div>
    <div class="grid7">${['MO', 'DI', 'MI', 'DO', 'FR', 'SA', 'SO'].map((d) => `<div class="dow">${d}</div>`).join('')}${cells}</div>
    <div class="agenda">
      <div class="agenda-head"><b>${DOW[sel.getDay()]} ${sel.getDate()}. ${MONTHS[sel.getMonth()]}</b><button class="link" data-act="addEvent">+ Termin</button></div>
      ${items || '<div class="board"><div class="empty" style="padding:22px">Nichts los an diesem Tag 🌤️</div></div>'}
    </div>
    ${upHtml ? `<div class="upcoming"><div class="h-sec">Nächste Termine</div>${upHtml}</div>` : ''}`;
}

$('#calView').addEventListener('click', (e) => {
  const mo = e.target.closest('[data-month]');
  if (mo) {
    const n = Number(mo.dataset.month);
    if (n === 0) { const d = new Date(); ui.calMonth = new Date(d.getFullYear(), d.getMonth(), 1); ui.calSel = today(); }
    else ui.calMonth = new Date(ui.calMonth.getFullYear(), ui.calMonth.getMonth() + n, 1);
    render(); return;
  }
  const day = e.target.closest('[data-day]');
  if (day) {
    if (ui.calSel === day.dataset.day) { openEventSheet(null, day.dataset.day); return; }
    ui.calSel = day.dataset.day;
    const d = parseYmd(ui.calSel);
    if (d.getMonth() !== ui.calMonth.getMonth()) ui.calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
    render(); return;
  }
  if (e.target.closest('[data-act="addEvent"]')) { openEventSheet(null, ui.calSel); return; }
  const ev = e.target.closest('[data-event]');
  if (ev) { const x = S.events.find((y) => y.id === ev.dataset.event); if (x) openEventSheet(x); return; }
  const td = e.target.closest('[data-todo]');
  if (td) { const x = S.todos.find((y) => y.id === td.dataset.todo); if (x) openTodoSheet(x); }
});

function openEventSheet(ev, date) {
  openSheet(`<form autocomplete="off">
    <h2>${ev ? 'Termin bearbeiten' : 'Neuer Termin'}</h2>
    ${ev ? `<p class="meta-line">Eingetragen von ${esc(nameOf(ev.createdBy))} · ${ago(ev.createdAt)}</p>` : ''}
    <label class="field"><span>Was</span><input name="title" maxlength="120" required value="${esc(ev?.title || '')}" placeholder="z. B. Team-Meeting"></label>
    <div class="two">
      <label class="field"><span>Datum</span><input type="date" name="date" required value="${esc(ev?.date || date)}"></label>
      <label class="field"><span>Uhrzeit</span><input type="time" name="time" value="${esc(ev?.time || '')}"></label>
    </div>
    <label class="field"><span>Notiz</span><textarea name="note" maxlength="600" placeholder="Ort, Link, mitbringen …">${esc(ev?.note || '')}</textarea></label>
    <div class="actions">
      ${ev ? '<button type="button" class="btn btn-danger" id="delEv">Streichen</button>' : '<button type="button" class="btn btn-ghost" data-close>Abbrechen</button>'}
      <button type="submit" class="btn btn-amber grow">${ev ? 'Speichern' : 'Eintragen'}</button>
    </div></form>`, (root) => {
    const f = root.querySelector('form');
    if (!ev) setTimeout(() => f.title.focus(), 280);
    root.querySelector('[data-close]')?.addEventListener('click', closeSheet);
    root.querySelector('#delEv')?.addEventListener('click', () => {
      const snap = clone(ev);
      dispatch({ type: 'event.delete', id: ev.id }); closeSheet();
      toast('Termin gestrichen', () => dispatch({ type: 'event.add', ...snap }));
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = { title: f.title.value, date: f.date.value, time: f.time.value, note: f.note.value };
      if (!data.title.trim() || !data.date) return;
      if (ev) dispatch({ type: 'event.update', id: ev.id, ...data });
      else dispatch({ type: 'event.add', id: uid(), ...data });
      ui.calSel = data.date;
      const d = parseYmd(data.date); ui.calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
      closeSheet();
    });
  });
}

// ---------- Crew ----------
function renderCrew() {
  if (!me) return;
  const wk = weekKey(new Date());
  const monTs = monday(new Date()).getTime();
  const mineOpen = S.todos.filter((t) => !t.done && t.assignee === me.id).length;
  const doneWeek = S.todos.filter((t) => t.done && t.doneBy === me.id && t.doneAt >= monTs).length;
  const pr = progress(wk, me.id);
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

  const groups = [];
  for (const l of S.log.slice(0, 60)) {
    const d = new Date(l.at); const k = ymd(d);
    const n = dayDiff(k);
    const label = n === 0 ? 'Heute' : n === -1 ? 'Gestern' : `${DOW[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
    if (!groups.length || groups.at(-1).k !== k) groups.push({ k, label, items: [] });
    groups.at(-1).items.push(l);
  }
  $('#crewView').innerHTML = `
    <div class="me-card">
      <span class="avatar" style="--c:${me.color}">${esc(initial(me.name))}</span>
      <div><div class="label">Das bist du 👋</div><div class="me-name">${esc(me.name)}</div></div>
      <button class="link" data-act="profile">Ändern</button>
    </div>
    <div class="stats">
      <div class="stat"><b>${mineOpen}</b><span>für mich offen</span></div>
      <div class="stat"><b>${doneWeek}</b><span>erledigt (Woche)</span></div>
      <div class="stat"><b>${pr.pct}%</b><span>Stempelkarte</span></div>
    </div>
    <div class="h-sec" style="margin-top:26px">Crew <small>${S.people.length} AN BORD</small></div>
    <div class="people">${S.people.map((p) => `<span class="person"><span class="avatar" style="--c:${p.color}">${esc(initial(p.name))}</span><span class="person-name">${esc(p.name)}</span></span>`).join('')}</div>
    <div class="done-bar"><button class="link" data-act="invite">Kolleg:innen einladen</button><button class="link" data-act="manage">Crew verwalten</button></div>
    ${isIOS && !standalone ? '<div class="hint"><b>Aufs iPhone holen:</b> In Safari unten auf <b>Teilen</b> tippen → <b>„Zum Home-Bildschirm“</b>. Dann startet die Tafel wie eine App, ohne Adressleiste.</div>' : ''}
    <div class="h-sec" style="margin-top:26px">Was so lief <small>Verlauf</small></div>
    <div class="log">${groups.map((g) => `<div class="log-day">${g.label}</div>${g.items.map((l) =>
      `<div class="log-item"><time>${hm(l.at)}</time><i style="--c:${colorOf(l.by)}"></i><span>${esc(l.text)}</span></div>`).join('')}`).join('') || '<div class="empty">Noch keine Durchsagen.</div>'}</div>`;
}

$('#crewView').addEventListener('click', async (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'profile') openProfileSheet();
  if (act === 'manage') openManageSheet();
  if (act === 'invite') {
    const data = { title: 'Tafel', text: 'Unsere gemeinsame Team-Tafel – öffnen und auf den Home-Bildschirm legen:', url: location.origin };
    if (navigator.share) { try { await navigator.share(data); } catch {} }
    else { try { await navigator.clipboard.writeText(location.origin); toast('Link kopiert'); } catch { prompt('Link kopieren:', location.origin); } }
  }
});

function openProfileSheet() {
  let color = me.color;
  openSheet(`<form autocomplete="off"><h2>Dein Profil</h2>
    <label class="field"><span>Name</span><input name="name" maxlength="24" required value="${esc(me.name)}"></label>
    <div class="field"><span>Farbe</span><div class="swatches">${COLORS.map((c) => `<button type="button" data-c="${c}" style="--c:${c}" class="${c === color ? 'on' : ''}" aria-label="Farbe"></button>`).join('')}</div></div>
    <div class="actions"><button type="button" class="btn btn-ghost" data-close>Abbrechen</button><button class="btn btn-amber grow">Speichern</button></div></form>`, (root) => {
    const f = root.querySelector('form');
    const sw = root.querySelector('.swatches');
    sw.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; [...sw.children].forEach((x) => x.classList.toggle('on', x === b)); });
    root.querySelector('[data-close]').onclick = closeSheet;
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!f.name.value.trim()) return;
      me = { ...me, name: f.name.value.trim().slice(0, 24), color };
      LS.setItem('tafel.me', JSON.stringify(me));
      dispatch({ type: 'person.upsert', id: me.id, name: me.name, color: me.color });
      closeSheet();
    });
  });
}

function openManageSheet() {
  const draw = () => S.people.map((p) => `<div class="duty-edit" style="grid-template-columns:30px 1fr 44px" data-id="${p.id}">
    <span class="avatar sm" style="--c:${p.color}">${esc(initial(p.name))}</span><span class="person-name">${esc(p.name)}${p.id === me.id ? ' (ich)' : ''}</span>
    ${p.id === me.id ? '<span></span>' : '<button type="button" class="x" aria-label="Entfernen">×</button>'}</div>`).join('');
  openSheet(`<h2>Crew verwalten</h2><p class="meta-line">Wer nicht mehr dabei ist, kann von der Tafel genommen werden. Öffnet die Person die App wieder, steigt sie automatisch neu ein.</p>
    <div id="crewList">${draw()}</div>
    <div class="actions" style="margin-top:14px"><button type="button" class="btn btn-amber btn-block" data-close>Fertig</button></div>`, (root) => {
    root.querySelector('[data-close]').onclick = closeSheet;
    root.querySelector('#crewList').addEventListener('click', (e) => {
      if (!e.target.closest('.x')) return;
      const id = e.target.closest('[data-id]').dataset.id;
      if (confirm(`${nameOf(id)} von der Tafel nehmen?`)) { dispatch({ type: 'person.remove', id }); root.querySelector('#crewList').innerHTML = draw(); }
    });
  });
}

// ---------- Pot: Bilder ----------
const imgUrl = (id, thumb) => `/api/pot/${id}${thumb ? '/thumb' : ''}.jpg`;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Bild konnte nicht gelesen werden')); };
    img.src = url;
  });
}
function toJpeg(img, max, quality) {
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  return new Promise((resolve) => c.toBlob((b) => resolve({ blob: b, w, h }), 'image/jpeg', quality));
}
async function uploadFile(file) {
  const { img, url } = await loadImage(file);
  try {
    const full = await toJpeg(img, 1600, 0.78);   // ca. 150–300 KB
    const thumb = await toJpeg(img, 360, 0.66);   // ca. 15–25 KB
    const res = await fetch('/api/pot', {
      method: 'POST',
      headers: { 'x-tafel-pin': pin, 'x-tafel-person': me.id, 'x-thumb-len': String(thumb.blob.size), 'x-w': String(full.w), 'x-h': String(full.h), 'content-type': 'application/octet-stream' },
      body: new Blob([thumb.blob, full.blob]),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Fehler ${res.status}`);
    ui.freshImg.add(data.id);
    return data.id;
  } finally { URL.revokeObjectURL(url); }
}
$('#potFile').addEventListener('change', async (e) => {
  const files = [...e.target.files].filter((f) => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name));
  e.target.value = '';
  if (!files.length) return;
  if (!connected) { toast('Offline – Bilder gehen nur mit Verbindung'); return; }
  ui.uploading += files.length; render();
  let ok = 0;
  for (const f of files) {
    try { await uploadFile(f); ok++; vibrate([10, 40, 20]); } catch (err) { toast(err.message); }
    ui.uploading--; render();
  }
  if (ok) toast(ok === 1 ? 'Bild ist im Pot 🎯' : `${ok} Bilder sind im Pot 🎯`);
});

const MONTHS_UI = MONTHS;
function tileHtml(x, extraCls = '', rankNo = 0) {
  const likes = (x.likes || []).length;
  const tags = (x.tags || []).map((t) => POT_TAGS.find((p) => p.id === t)?.emoji).filter(Boolean).join('');
  const liked = (x.likes || []).includes(me?.id);
  return `<button class="tile ${extraCls}" data-img="${x.id}"><img src="${imgUrl(x.id, true)}" alt="" loading="lazy">
    <i class="tile-who" style="--c:${colorOf(x.by)}">${esc(initial(nameOf(x.by)))}</i>
    ${rankNo ? `<b class="tile-rank r${rankNo}">${rankNo}</b>` : ''}
    ${tags ? `<span class="tile-tags">${tags}</span>` : ''}
    ${likes || (x.comments || []).length ? `<span class="tile-likes ${liked ? 'mine' : ''}">${likes ? `❤️ ${likes}` : ''}${(x.comments || []).length ? ` 💬 ${(x.comments || []).length}` : ''}</span>` : ''}</button>`;
}
function monthInfo(offset) {
  const d = new Date(); const m = new Date(d.getFullYear(), d.getMonth() + offset, 1);
  return { key: `${m.getFullYear()}-${pad(m.getMonth() + 1)}`, label: `${MONTHS_UI[m.getMonth()]} ${m.getFullYear()}`, now: offset === 0,
    daysLeft: Math.round((new Date(m.getFullYear(), m.getMonth() + 1, 1) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000) };
}
function likesRankHtml(month) {
  return potLikesRank(S, month).map((r, i) => {
    const p = person(r.id); if (!p) return '';
    return `<div class="rank r${i + 1}"><span class="rank-no">${i + 1}</span><span class="avatar sm" style="--c:${p.color}">${esc(initial(p.name))}</span>
      <span><div class="rank-name">${esc(p.name)}</div><div class="rank-sub">${r.images} Bilder${r.top ? ` · bestes Bild ❤️ ${r.top}` : ''}</div></span>
      <span class="rank-pts">❤️ ${r.likes}<small>LIKES</small></span></div>`;
  }).join('');
}

function renderPot() {
  if (!me) return;
  const seg = `<div class="seg">
    <button class="${ui.potMode === 'week' ? 'on' : ''}" data-mode="week">📷 Woche</button>
    <button class="${ui.potMode === 'best' ? 'on' : ''}" data-mode="best">🏆 Best of</button>
    <button class="${ui.potMode === 'cand' ? 'on' : ''}" data-mode="cand">🏷️ Kandidaten</button></div>`;
  let body = '';
  if (ui.potMode === 'best') body = renderBestOf();
  else if (ui.potMode === 'cand') body = renderCandidates();
  else body = renderPotWeek();
  $('#potView').innerHTML = seg + body;
}

function renderPotWeek() {
  const w = weekInfo(ui.potOffset);
  const isNow = ui.potOffset === 0;
  const pot = S.pot || [];
  const mine = pot.filter((x) => x.by === me.id && x.week === w.key).sort((a, b) => a.at - b.at);
  const weekRank = potWeek(S, w.key);
  const myRank = weekRank.findIndex((r) => r.id === me.id) + 1;
  const myRow = weekRank.find((r) => r.id === me.id);
  const frames = [];
  for (let i = 0; i < POT_GOAL; i++) {
    const img = mine[i];
    if (img) frames.push(`<button class="frame ${ui.freshImg.has(img.id) ? 'new' : ''}" data-img="${img.id}"><img src="${imgUrl(img.id, true)}" alt="" loading="lazy"></button>`);
    else if (isNow && i - mine.length < ui.uploading) frames.push('<div class="frame up"></div>');
    else frames.push(`<button class="frame empty ${isNow ? 'can' : ''}" ${isNow ? 'data-act="pick"' : 'disabled'}>${isNow ? '+' : '·'}</button>`);
  }
  ui.freshImg.clear();
  const extra = mine.length > POT_GOAL ? `<p class="pot-rules">+ ${mine.length - POT_GOAL} weitere Bilder (zählen für die Galerie, nicht für Punkte)</p>` : '';
  const status = myRow?.full ? (myRow.first ? 'Erste:r! 👑' : 'Woche voll ✓') : isNow ? `noch ${POT_GOAL - mine.length}` : 'nicht voll';

  let rankHtml;
  if (ui.potRank === 'likes') rankHtml = likesRankHtml(null);
  else if (ui.potRank === 'week') {
    rankHtml = weekRank.map((r, i) => {
      const p = person(r.id); if (!p) return '';
      const pips = Array.from({ length: POT_GOAL }, (_, k) => `<i class="pip ${k < r.count ? 'on' : ''}" style="--c:${p.color}"></i>`).join('');
      return `<div class="rank r${i + 1}"><span class="rank-no">${i + 1}</span><span class="avatar sm" style="--c:${p.color}">${esc(initial(p.name))}</span>
        <span><div class="rank-name">${esc(p.name)}${r.first ? '<span class="crown">👑</span>' : ''}</div><div class="rank-sub">${pips}<span style="margin-left:6px">${r.count}/${POT_GOAL}</span></div></span>
        <span class="rank-pts">${r.points}<small>PUNKTE</small></span></div>`;
    }).join('');
  } else {
    rankHtml = potTotal(S).map((r, i) => {
      const p = person(r.id); if (!p) return '';
      return `<div class="rank r${i + 1}"><span class="rank-no">${i + 1}</span><span class="avatar sm" style="--c:${p.color}">${esc(initial(p.name))}</span>
        <span><div class="rank-name">${esc(p.name)}</div><div class="rank-sub">${r.images} Bilder · ${r.fullWeeks} volle Woche${r.fullWeeks === 1 ? '' : 'n'}${r.wins ? ` · ${r.wins}× 👑` : ''}</div></span>
        <span class="rank-pts">${r.points}<small>PUNKTE</small></span></div>`;
    }).join('');
  }
  const all = pot.filter((x) => x.week === w.key).sort((a, b) => b.at - a.at);
  return `<div class="weeknav">
      <button data-potweek="-1" aria-label="Vorige Woche">‹</button>
      <div class="weeknav-mid"><b>KW ${w.num}</b><span class="${isNow ? 'now' : ''}">${isNow ? 'DIESE WOCHE · ' : ''}${w.range}</span></div>
      <button data-potweek="1" aria-label="Nächste Woche" ${isNow ? 'disabled style="opacity:.3"' : ''}>›</button>
    </div>
    <div class="pot-hero">
      <div class="pot-top"><div class="pot-count">${Math.min(mine.length, POT_GOAL)}/${POT_GOAL}<small>MEINE BILDER</small></div>
        <div class="pot-status">${myRank ? `Platz ${myRank}` : ''}<b>${status}</b></div></div>
      <div class="film">${frames.join('')}</div>
      ${extra}
      ${isNow ? `<button class="btn btn-amber pot-btn" data-act="pick">${ui.uploading ? `Lädt hoch … (${ui.uploading})` : '📷 Bild in den Pot werfen'}</button>` : ''}
      <p class="pot-rules">Jede:r wirft pro Woche ${POT_GOAL} Bilder in den Pot. 1 Punkt pro Bild (max. ${POT_GOAL}), +${POT_BONUS} für eine volle Woche, +${POT_FIRST} 👑 für die erste Person, die voll ist.</p>
    </div>
    <div class="chips" style="margin-top:22px">
      <button class="chip ${ui.potRank === 'week' ? 'on' : ''}" data-rank="week">Rangliste KW ${w.num}</button>
      <button class="chip ${ui.potRank === 'total' ? 'on' : ''}" data-rank="total">Gesamt</button>
      <button class="chip ${ui.potRank === 'likes' ? 'on' : ''}" data-rank="likes">❤️ Meiste Likes</button>
    </div>
    <div class="board">${rankHtml || '<div class="empty">Noch niemand an Bord.</div>'}</div>
    <div class="h-sec" style="margin-top:26px">Im Pot <small>${all.length} BILDER · Doppeltippen = ❤️</small></div>
    ${all.length ? `<div class="gallery">${all.map((x) => tileHtml(x)).join('')}</div>` : '<div class="empty"><strong>Leerer Pot</strong>Diese Woche hat noch niemand ein Bild eingeworfen.</div>'}`;
}

function renderBestOf() {
  const m = monthInfo(ui.bestOffset);
  const best = potBestOf(S, m.key);
  const [a, b, c, ...rest] = best;
  const podium = a ? `<div class="podium">
      ${tileHtml(a, 'p1', 1)}
      ${b || c ? `<div class="podium-row">${b ? tileHtml(b, 'p2', 2) : ''}${c ? tileHtml(c, 'p3', 3) : ''}</div>` : ''}
    </div>
    ${rest.length ? `<div class="gallery" style="margin-top:8px">${rest.map((x, i) => tileHtml(x, '', i + 4)).join('')}</div>` : ''}` :
    `<div class="empty"><strong>Noch keine Likes ❤️</strong>${m.now ? 'Liked Bilder im Pot – am Monatsende steht hier die Rangliste.' : 'In diesem Monat wurde nichts geliked.'}</div>`;
  return `<div class="weeknav">
      <button data-bestmonth="-1" aria-label="Voriger Monat">‹</button>
      <div class="weeknav-mid"><b>${m.label}</b><span class="${m.now ? 'now' : ''}">${m.now ? `ZWISCHENSTAND · NOCH ${m.daysLeft} TAG${m.daysLeft === 1 ? '' : 'E'}` : 'ENDSTAND 🏁'}</span></div>
      <button data-bestmonth="1" aria-label="Nächster Monat" ${m.now ? 'disabled style="opacity:.3"' : ''}>›</button>
    </div>
    <div class="best-head">🏆 Best of ${esc(m.label.split(' ')[0])} <small>${best.length} gelikte Bilder · nach Likes</small></div>
    ${podium}
    <div class="h-sec" style="margin-top:26px">❤️ Meiste Likes <small>${esc(m.label)}</small></div>
    <div class="board">${likesRankHtml(m.key)}</div>`;
}

function renderCandidates() {
  const pot = S.pot || [];
  const chips = POT_TAGS.map((t) => `<button class="chip ${ui.candTag === t.id ? 'on' : ''}" data-cand="${t.id}">${t.emoji} ${t.short}<em>${pot.filter((x) => (x.tags || []).includes(t.id)).length}</em></button>`).join('');
  const tag = POT_TAGS.find((t) => t.id === ui.candTag) || POT_TAGS[0];
  const list = pot.filter((x) => (x.tags || []).includes(tag.id)).sort((a, b) => (b.likes || []).length - (a.likes || []).length || b.at - a.at);
  return `<div class="chips">${chips}</div>
    <div class="best-head">${tag.emoji} ${tag.label}en <small>${list.length} Bilder · meiste Likes zuerst</small></div>
    ${list.length ? `<div class="gallery">${list.map((x) => tileHtml(x)).join('')}</div>` :
      `<div class="empty"><strong>Noch keine ${tag.short}-Kandidaten</strong>Öffne ein Bild im Pot und tippe auf „${tag.emoji} ${tag.short}“.</div>`}`;
}

let lastTileTap = { id: '', t: 0 };
$('#potView').addEventListener('click', (e) => {
  const md = e.target.closest('[data-mode]');
  if (md) { ui.potMode = md.dataset.mode; render(); return; }
  const nav = e.target.closest('[data-potweek]');
  if (nav) { ui.potOffset = Math.min(0, ui.potOffset + Number(nav.dataset.potweek)); render(); return; }
  const bm = e.target.closest('[data-bestmonth]');
  if (bm) { ui.bestOffset = Math.min(0, ui.bestOffset + Number(bm.dataset.bestmonth)); render(); return; }
  const cd = e.target.closest('[data-cand]');
  if (cd) { ui.candTag = cd.dataset.cand; render(); return; }
  const rk = e.target.closest('[data-rank]');
  if (rk) { ui.potRank = rk.dataset.rank; render(); return; }
  if (e.target.closest('[data-act="pick"]')) { $('#potFile').click(); return; }
  const im = e.target.closest('[data-img]');
  if (!im) return;
  // Doppeltippen auf eine Kachel = Like
  const now = Date.now();
  if (lastTileTap.id === im.dataset.img && now - lastTileTap.t < 350) {
    clearTimeout(lastTileTap.timer);
    lastTileTap = { id: '', t: 0 };
    likeImage(im.dataset.img, true, im);
    return;
  }
  const scope = im.closest('.film, .gallery, .podium') ? $('#potView') : null;
  const ids = [...(scope || document).querySelectorAll('#potView [data-img]')]
    .filter((x) => !!x.closest('.film') === !!im.closest('.film')).map((x) => x.dataset.img);
  lastTileTap = { id: im.dataset.img, t: now, timer: setTimeout(() => openViewer(ids, im.dataset.img), 300) };
});

function likeImage(id, forceOn, anchor) {
  const x = (S.pot || []).find((y) => y.id === id);
  if (!x) return;
  if (x.by === me.id) { toast('Eigene Bilder kann man nicht liken 😉'); return; }
  const on = forceOn ? true : !(x.likes || []).includes(me.id);
  if (on && (x.likes || []).includes(me.id) && forceOn) { heartBurst(anchor); return; }
  dispatch({ type: 'pot.like', id, on });
  if (on) { heartBurst(anchor); vibrate([10, 30, 10]); } else vibrate(8);
}
function heartBurst(anchor) {
  const el = anchor || $('#viewerStage');
  if (!el) return;
  const h = document.createElement('span');
  h.className = 'burst'; h.textContent = '❤️';
  el.appendChild(h);
  setTimeout(() => h.remove(), 800);
}

// ---------- Vollbild-Betrachter ----------
let viewerList = []; let viewerIdx = 0; let viewerShownId = '';
const blobCache = new Map(); // id → Promise<Blob>
function fetchFull(id) {
  if (!blobCache.has(id)) blobCache.set(id, fetch(imgUrl(id, false)).then((r) => { if (!r.ok) throw new Error('Laden fehlgeschlagen'); return r.blob(); }));
  if (blobCache.size > 12) blobCache.delete(blobCache.keys().next().value);
  return blobCache.get(id);
}
function openViewer(list, id) {
  viewerList = list; viewerIdx = Math.max(0, list.indexOf(id));
  $('#viewer').hidden = false; document.body.style.overflow = 'hidden';
  viewerShownId = '';
  updateViewer();
}
function viewerImg() { return (S.pot || []).find((y) => y.id === viewerList[viewerIdx]); }
function updateViewer() {
  if ($('#viewer').hidden) return;
  const x = viewerImg();
  if (!x) { closeViewer(); return; }
  if (viewerShownId !== x.id) {
    viewerShownId = x.id;
    $('#viewerImg').src = imgUrl(x.id, false);
    $('#commentInput').value = '';
    fetchFull(x.id).catch(() => {});
    $('#viewerPanel').scrollTop = 0;
  }
  const d = new Date(x.at);
  const likes = x.likes || [];
  const liked = likes.includes(me.id);
  const own = x.by === me.id;
  $('#viewerCount').textContent = `${viewerIdx + 1} / ${viewerList.length}`;
  $('#viewerInfo').innerHTML = `
    <div class="vi-head">
      <span class="avatar sm" style="--c:${colorOf(x.by)}">${esc(initial(nameOf(x.by)))}</span>
      <span class="grow"><div class="rank-name">${esc(nameOf(x.by))}</div><div class="rank-sub">${DOW[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}. · ${hm(x.at)}</div></span>
      <button class="like-btn ${liked ? 'on' : ''} ${own ? 'own' : ''}" data-vact="like" aria-label="Gefällt mir"><span>${liked ? '❤️' : '🤍'}</span>${likes.length}</button>
      <button class="icon-btn" data-vact="save" aria-label="Bild sichern">⬇️</button>
      ${own ? '<button class="icon-btn danger" data-vact="del" aria-label="Löschen">🗑️</button>' : ''}
    </div>
    ${likes.length ? `<div class="liked-by">❤️ von ${likes.map((id) => esc(nameOf(id))).join(', ')}</div>` : ''}
    <div class="tag-row">${POT_TAGS.map((t) => `<button class="tag ${(x.tags || []).includes(t.id) ? 'on' : ''}" data-tag="${t.id}">${t.emoji} ${t.short}</button>`).join('')}</div>`;
  const cs = x.comments || [];
  $('#viewerComments').innerHTML = cs.length ? cs.map((c) => `<div class="comment">
      <span class="avatar xs" style="--c:${colorOf(c.by)}">${esc(initial(nameOf(c.by)))}</span>
      <div class="grow"><b>${esc(nameOf(c.by))}</b> ${esc(c.text)}<div class="comment-meta">${ago(c.at)}${c.by === me.id ? ` · <button data-uncomment="${c.id}">löschen</button>` : ''}</div></div></div>`).join('')
    : '<div class="comment-empty">Noch keine Kommentare – sag was dazu! 💬</div>';
  $('#viewer .prev').hidden = viewerIdx <= 0;
  $('#viewer .next').hidden = viewerIdx >= viewerList.length - 1;
}
function closeViewer() { $('#viewer').hidden = true; $('#viewerImg').removeAttribute('src'); viewerShownId = ''; document.body.style.overflow = ''; render(); }
function stepViewer(n) { viewerIdx = Math.min(viewerList.length - 1, Math.max(0, viewerIdx + n)); updateViewer(); }

async function saveImage(x) {
  const name = `tafel-${nameOf(x.by).toLowerCase().replace(/[^a-z0-9äöü]+/g, '-')}-${ymd(new Date(x.at))}.jpg`;
  let blob;
  try { blob = await fetchFull(x.id); } catch { toast('Bild konnte nicht geladen werden'); return; }
  const file = new File([blob], name, { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (err) {
      if (err?.name === 'AbortError') return;
      if (err?.name === 'NotAllowedError') { toast('Nochmals auf ⬇️ tippen'); return; }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('Bild gespeichert ⬇️');
}

$('#viewer').addEventListener('click', (e) => {
  const nav = e.target.closest('[data-v]');
  if (nav) { stepViewer(Number(nav.dataset.v)); return; }
  const x = viewerImg(); if (!x) return;
  const tg = e.target.closest('[data-tag]');
  if (tg) { dispatch({ type: 'pot.tag', id: x.id, tag: tg.dataset.tag, on: !(x.tags || []).includes(tg.dataset.tag) }); vibrate(10); return; }
  const un = e.target.closest('[data-uncomment]');
  if (un) { dispatch({ type: 'pot.uncomment', id: x.id, cid: un.dataset.uncomment }); return; }
  const act = e.target.closest('[data-vact]')?.dataset.vact;
  if (act === 'close') { closeViewer(); return; }
  if (act === 'like') { likeImage(x.id, false, $('#viewerStage')); return; }
  if (act === 'save') { saveImage(x); return; }
  if (act === 'del' && confirm('Bild aus dem Pot nehmen? Likes und Kommentare gehen mit.')) {
    dispatch({ type: 'pot.delete', id: x.id });
    viewerList.splice(viewerIdx, 1);
    if (!viewerList.length) closeViewer(); else { viewerIdx = Math.min(viewerIdx, viewerList.length - 1); updateViewer(); }
  }
});
// Doppeltippen aufs Bild = Like
let lastImgTap = 0;
$('#viewerStage').addEventListener('click', (e) => {
  if (e.target.closest('[data-v]')) return;
  const now = Date.now();
  if (now - lastImgTap < 320) { const x = viewerImg(); if (x) likeImage(x.id, true, $('#viewerStage')); lastImgTap = 0; } else lastImgTap = now;
});
$('#commentForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const x = viewerImg(); const input = $('#commentInput');
  const text = input.value.trim();
  if (!x || !text) return;
  dispatch({ type: 'pot.comment', id: x.id, cid: uid(), text });
  input.value = '';
  setTimeout(() => { const c = $('#viewerComments'); c.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 50);
});
let touchX = null;
$('#viewerStage').addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
$('#viewerStage').addEventListener('touchend', (e) => {
  if (touchX == null) return;
  const dx = e.changedTouches[0].clientX - touchX; touchX = null;
  if (Math.abs(dx) > 50) stepViewer(dx < 0 ? 1 : -1);
});
document.addEventListener('keydown', (e) => {
  if ($('#viewer').hidden || document.activeElement === $('#commentInput')) return;
  if (e.key === 'Escape') closeViewer();
  if (e.key === 'ArrowRight') stepViewer(1);
  if (e.key === 'ArrowLeft') stepViewer(-1);
});

// ---------- Laufschrift & Badges ----------
let lastTicker = '';
function renderTicker() {
  const t0 = today();
  const parts = [];
  const late = S.todos.filter((t) => !t.done && t.due && t.due < t0).length;
  if (late) parts.push(`<b>●</b> ${late} Aufgabe${late > 1 ? 'n' : ''} verspätet`);
  for (const e of S.events.filter((x) => x.date === t0).sort((a, b) => (a.time || '').localeCompare(b.time || ''))) parts.push(`Heute ${e.time || ''} · ${esc(e.title)}`);
  for (const l of S.log.slice(0, 8)) parts.push(`${hm(l.at)} ${esc(l.text)}`);
  if (!parts.length) parts.push('Willkommen an der Tafel', 'Aufgaben eintragen, abhaken, stempeln – alle sehen es sofort');
  const html = parts.map((p) => `<span>✦ ${p}</span>`).join('');
  if (html === lastTicker) return;
  lastTicker = html;
  const tr = $('#ticker');
  tr.innerHTML = html;
  tr.style.setProperty('--ticker-dur', `${Math.max(18, tr.textContent.length * 0.16)}s`);
}

function renderBadges() {
  if (!me) return;
  const mine = S.todos.filter((t) => !t.done && (t.assignee === me.id) && (t.urgent || (t.due && t.due <= today()))).length;
  $('#badgeTodos').textContent = mine || '';
  const w = weekKey(new Date());
  const missing = progress(w, me.id).missing.length;
  const dow = new Date().getDay();
  // Erinnerung an offene Wochenpflichten ab Donnerstag
  $('#badgeWeek').textContent = S.duties.length && missing && (dow >= 4 || dow === 0) ? missing : '';
  const potMissing = Math.max(0, POT_GOAL - (S.pot || []).filter((x) => x.by === me.id && x.week === w).length);
  $('#badgePot').textContent = potMissing && (dow >= 4 || dow === 0) ? potMissing : '';
}

// ---------- Rendern ----------
function render() {
  updateViewer();
  renderTicker();
  renderBadges();
  if (ui.sheetOpen) return; // offenes Formular nicht unter den Fingern umbauen
  if (ui.tab === 'todos') renderTodos();
  else if (ui.tab === 'week') renderWeek();
  else if (ui.tab === 'cal') renderCal();
  else if (ui.tab === 'crew') renderCrew();
  else if (ui.tab === 'pot') renderPot();
}

// ---------- Start ----------
recompute();
tickClock(true);
setTab(ui.tab);
if (!me) showGate(false);
connect();
