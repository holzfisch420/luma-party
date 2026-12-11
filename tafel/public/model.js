// Gemeinsame Datenlogik – läuft identisch im Browser (sofortige Anzeige) und auf dem Server (Wahrheit).
// Jede Änderung ist eine "Op" { type, ...daten, by, at }. apply(state, op) verändert den Zustand.

export const COLORS = ['#ffb000', '#ff4d2e', '#2ee6a6', '#4da3ff', '#c77dff', '#ff6fb5', '#e8e8e0', '#9be22e'];

export function emptyState() {
  return { rev: 0, people: [], todos: [], duties: [], checks: {}, events: [], log: [] };
}

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const optDate = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const optTime = (v) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : '');
const isId = (v) => typeof v === 'string' && /^[\w-]{4,64}$/.test(v);

/** ISO-Kalenderwoche als Schlüssel, z. B. "2026-W50". */
export function weekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

function personName(state, id) {
  return state.people.find((p) => p.id === id)?.name || 'Jemand';
}

function addLog(state, op, text) {
  state.log.unshift({ id: `${op.at}-${Math.random().toString(36).slice(2, 7)}`, at: op.at, by: op.by, text });
  if (state.log.length > 150) state.log.length = 150;
}

/** Wendet eine Op an. Gibt true zurück, wenn sich etwas geändert hat. */
export function apply(state, op) {
  if (!op || typeof op.type !== 'string') return false;
  const at = typeof op.at === 'number' ? op.at : Date.now();
  op.at = at;
  const who = personName(state, op.by);

  switch (op.type) {
    case 'person.upsert': {
      if (!isId(op.id)) return false;
      const name = str(op.name, 24);
      if (!name) return false;
      const color = COLORS.includes(op.color) ? op.color : COLORS[0];
      const existing = state.people.find((p) => p.id === op.id);
      if (existing) {
        if (existing.name === name && existing.color === color) return false;
        Object.assign(existing, { name, color });
      } else {
        state.people.push({ id: op.id, name, color, since: at });
        addLog(state, op, `${name} ist eingestiegen`);
      }
      return true;
    }
    case 'person.remove': {
      const p = state.people.find((x) => x.id === op.id);
      if (!p) return false;
      state.people = state.people.filter((x) => x.id !== op.id);
      addLog(state, op, `${who} hat ${p.name} von der Tafel genommen`);
      return true;
    }

    case 'todo.add': {
      if (!isId(op.id) || state.todos.some((t) => t.id === op.id)) return false;
      const title = str(op.title, 140);
      if (!title) return false;
      state.todos.push({
        id: op.id, title, note: str(op.note, 1000), assignee: isId(op.assignee) ? op.assignee : '',
        due: optDate(op.due), urgent: !!op.urgent, done: false, doneBy: '', doneAt: 0,
        createdBy: op.by || '', createdAt: at, updatedAt: at,
      });
      addLog(state, op, `${who} hat „${title}“ eingetragen`);
      return true;
    }
    case 'todo.update': {
      const t = state.todos.find((x) => x.id === op.id);
      if (!t) return false;
      if ('title' in op) { const v = str(op.title, 140); if (v) t.title = v; }
      if ('note' in op) t.note = str(op.note, 1000);
      if ('assignee' in op) t.assignee = isId(op.assignee) ? op.assignee : '';
      if ('due' in op) t.due = optDate(op.due);
      if ('urgent' in op) t.urgent = !!op.urgent;
      t.updatedAt = at;
      addLog(state, op, `${who} hat „${t.title}“ bearbeitet`);
      return true;
    }
    case 'todo.toggle': {
      const t = state.todos.find((x) => x.id === op.id);
      if (!t) return false;
      const done = typeof op.done === 'boolean' ? op.done : !t.done;
      if (t.done === done) return false;
      t.done = done; t.doneBy = done ? op.by || '' : ''; t.doneAt = done ? at : 0; t.updatedAt = at;
      addLog(state, op, done ? `${who} hat „${t.title}“ erledigt` : `${who} hat „${t.title}“ wieder geöffnet`);
      return true;
    }
    case 'todo.delete': {
      const t = state.todos.find((x) => x.id === op.id);
      if (!t) return false;
      state.todos = state.todos.filter((x) => x.id !== op.id);
      addLog(state, op, `${who} hat „${t.title}“ gelöscht`);
      return true;
    }
    case 'todo.clearDone': {
      const n = state.todos.filter((t) => t.done).length;
      if (!n) return false;
      state.todos = state.todos.filter((t) => !t.done);
      addLog(state, op, `${who} hat ${n} erledigte Einträge abgeräumt`);
      return true;
    }

    case 'duty.add': {
      if (!isId(op.id) || state.duties.some((d) => d.id === op.id)) return false;
      const title = str(op.title, 80);
      if (!title) return false;
      const times = Math.min(7, Math.max(1, parseInt(op.times, 10) || 1));
      state.duties.push({ id: op.id, title, times, createdAt: at });
      addLog(state, op, `${who} hat die Wochenpflicht „${title}“ angelegt`);
      return true;
    }
    case 'duty.update': {
      const d = state.duties.find((x) => x.id === op.id);
      if (!d) return false;
      if ('title' in op) { const v = str(op.title, 80); if (v) d.title = v; }
      if ('times' in op) d.times = Math.min(7, Math.max(1, parseInt(op.times, 10) || 1));
      return true;
    }
    case 'duty.delete': {
      const d = state.duties.find((x) => x.id === op.id);
      if (!d) return false;
      state.duties = state.duties.filter((x) => x.id !== op.id);
      addLog(state, op, `${who} hat die Wochenpflicht „${d.title}“ entfernt`);
      return true;
    }
    // Stempel setzen/entfernen: checks[week][dutyId][personId] = Anzahl Stempel
    case 'check.set': {
      if (!/^\d{4}-W\d{2}$/.test(op.week || '')) return false;
      const d = state.duties.find((x) => x.id === op.duty);
      if (!d || !state.people.some((p) => p.id === op.person)) return false;
      const count = Math.min(d.times, Math.max(0, parseInt(op.count, 10) || 0));
      const wk = (state.checks[op.week] ||= {});
      const row = (wk[op.duty] ||= {});
      const before = row[op.person] || 0;
      if (before === count) return false;
      if (count) row[op.person] = count; else delete row[op.person];
      if (count > before) {
        const target = op.person === op.by ? '' : ` für ${personName(state, op.person)}`;
        addLog(state, op, `${who} hat „${d.title}“ gestempelt${target}${d.times > 1 ? ` (${count}/${d.times})` : ''}`);
      }
      // alte Wochen begrenzen (ca. 1 Jahr)
      const keys = Object.keys(state.checks).sort();
      while (keys.length > 60) delete state.checks[keys.shift()];
      return true;
    }

    case 'event.add': {
      if (!isId(op.id) || state.events.some((e) => e.id === op.id)) return false;
      const title = str(op.title, 120);
      const date = optDate(op.date);
      if (!title || !date) return false;
      state.events.push({ id: op.id, title, date, time: optTime(op.time), note: str(op.note, 600), createdBy: op.by || '', createdAt: at });
      addLog(state, op, `${who} hat den Termin „${title}“ eingetragen`);
      return true;
    }
    case 'event.update': {
      const e = state.events.find((x) => x.id === op.id);
      if (!e) return false;
      if ('title' in op) { const v = str(op.title, 120); if (v) e.title = v; }
      if ('date' in op) { const v = optDate(op.date); if (v) e.date = v; }
      if ('time' in op) e.time = optTime(op.time);
      if ('note' in op) e.note = str(op.note, 600);
      addLog(state, op, `${who} hat den Termin „${e.title}“ geändert`);
      return true;
    }
    case 'event.delete': {
      const e = state.events.find((x) => x.id === op.id);
      if (!e) return false;
      state.events = state.events.filter((x) => x.id !== op.id);
      addLog(state, op, `${who} hat den Termin „${e.title}“ gestrichen`);
      return true;
    }
  }
  return false;
}
