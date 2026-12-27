/* Pinned Notes API (/api/notes) hosted on the wd-bujo worker.
   Notes live in their own Durable Object instance (the existing BujoStore class, named "pinned-notes"),
   completely separate from the bullet journal's "notebook" instance, in a dedicated
   pinned_notes table. All routes require the same assistant-key bearer as the other private apps. */

const MAX_TITLE = 500;
const MAX_BODY = 400000;
const MAX_APPLE_ID = 300;
const MAX_IMPORT = 1000;
const MAX_WRITE_BYTES = 2 * 1024 * 1024;
const MAX_IMPORT_BYTES = 16 * 1024 * 1024;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function cleanText(v, max, field) {
  if (v == null) return "";
  if (typeof v !== "string") throw httpError(400, field + " must be text.");
  const s = v.replace(/\r\n?/g, "\n");
  if (s.length > max) throw httpError(413, field + " is too long (max " + max + " characters).");
  return s;
}

function cleanAppleId(v) {
  if (v == null || v === "") return null;
  if (typeof v !== "string" && typeof v !== "number") throw httpError(400, "appleId must be text.");
  const s = String(v).trim();
  if (!s) return null;
  if (s.length > MAX_APPLE_ID) throw httpError(400, "appleId is too long.");
  return s;
}

function cleanTime(v) {
  if (v == null || v === "") return null;
  let t = typeof v === "number" ? v : Date.parse(String(v));
  if (!Number.isFinite(t)) return null;
  if (t < 1e11) t = t * 1000; // seconds -> ms
  return Math.round(t);
}

function newId() {
  return "n_" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
}

function rowToNote(r) {
  return {
    id: r.id,
    appleId: r.apple_id || null,
    title: r.title || "",
    body: r.body || "",
    order: Number(r.sort_order) || 0,
    pinned: true,
    source: r.source || "app",
    createdAt: Number(r.created_at) || 0,
    updatedAt: Number(r.updated_at) || 0,
  };
}

export class NotesStore {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS pinned_notes (
        id TEXT PRIMARY KEY,
        apple_id TEXT,
        title TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        source TEXT NOT NULL DEFAULT 'app',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS pinned_notes_apple ON pinned_notes(apple_id) WHERE apple_id IS NOT NULL;
    `);
  }

  list() {
    return this.sql.exec("SELECT * FROM pinned_notes ORDER BY sort_order ASC, updated_at DESC, id ASC").toArray().map(rowToNote);
  }

  get(id) {
    const rows = this.sql.exec("SELECT * FROM pinned_notes WHERE id = ?", id).toArray();
    return rows.length ? rowToNote(rows[0]) : null;
  }

  byApple(appleId) {
    const rows = this.sql.exec("SELECT * FROM pinned_notes WHERE apple_id = ?", appleId).toArray();
    return rows.length ? rowToNote(rows[0]) : null;
  }

  minOrder() {
    const r = this.sql.exec("SELECT MIN(sort_order) AS m FROM pinned_notes").toArray()[0];
    return r && r.m != null ? Number(r.m) : 1;
  }

  maxOrder() {
    const r = this.sql.exec("SELECT MAX(sort_order) AS m FROM pinned_notes").toArray()[0];
    return r && r.m != null ? Number(r.m) : 0;
  }

  insert({ appleId = null, title = "", body = "", source = "app", createdAt, updatedAt, atEnd = false }) {
    const now = Date.now();
    const id = newId();
    const order = atEnd ? this.maxOrder() + 1 : this.minOrder() - 1;
    this.sql.exec(
      "INSERT INTO pinned_notes (id, apple_id, title, body, sort_order, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      id, appleId, title, body, order, source, createdAt || now, updatedAt || now
    );
    return this.get(id);
  }

  create(input) {
    const appleId = cleanAppleId(input.appleId);
    if (appleId && this.byApple(appleId)) throw httpError(409, "A note with that appleId already exists. Use PUT or /api/notes/import.");
    return this.insert({
      appleId,
      title: cleanText(input.title, MAX_TITLE, "Title"),
      body: cleanText(input.body, MAX_BODY, "Body"),
      source: appleId ? "apple" : "app",
      atEnd: input.position === "bottom",
    });
  }

  update(id, input) {
    const cur = this.get(id);
    if (!cur) return null;
    const title = input.title !== undefined ? cleanText(input.title, MAX_TITLE, "Title") : cur.title;
    const body = input.body !== undefined ? cleanText(input.body, MAX_BODY, "Body") : cur.body;
    let appleId = cur.appleId;
    if (input.appleId !== undefined) {
      appleId = cleanAppleId(input.appleId);
      if (appleId) {
        const other = this.byApple(appleId);
        if (other && other.id !== id) throw httpError(409, "Another note already has that appleId.");
      }
    }
    const changed = title !== cur.title || body !== cur.body;
    const updatedAt = changed ? Date.now() : cur.updatedAt;
    this.sql.exec("UPDATE pinned_notes SET title = ?, body = ?, apple_id = ?, updated_at = ? WHERE id = ?", title, body, appleId, updatedAt, id);
    if (input.order !== undefined && Number.isFinite(Number(input.order))) {
      this.moveTo(id, Math.round(Number(input.order)));
    }
    return this.get(id);
  }

  remove(id) {
    const cur = this.get(id);
    if (!cur) return false;
    this.sql.exec("DELETE FROM pinned_notes WHERE id = ?", id);
    return true;
  }

  orderedIds() {
    return this.sql.exec("SELECT id FROM pinned_notes ORDER BY sort_order ASC, updated_at DESC, id ASC").toArray().map((r) => r.id);
  }

  writeOrder(ids) {
    ids.forEach((id, i) => this.sql.exec("UPDATE pinned_notes SET sort_order = ? WHERE id = ?", i + 1, id));
  }

  moveTo(id, index) {
    const ids = this.orderedIds().filter((x) => x !== id);
    const at = Math.max(0, Math.min(ids.length, index));
    ids.splice(at, 0, id);
    this.writeOrder(ids);
  }

  reorder(input) {
    const current = this.orderedIds();
    if (typeof input.id === "string" && input.move) {
      if (!current.includes(input.id)) throw httpError(404, "That note wasn’t found.");
      const i = current.indexOf(input.id);
      let target = i;
      if (input.move === "up") target = i - 1;
      else if (input.move === "down") target = i + 1;
      else if (input.move === "top") target = 0;
      else if (input.move === "bottom") target = current.length - 1;
      else throw httpError(400, "move must be up, down, top, or bottom.");
      this.moveTo(input.id, target);
      return this.list();
    }
    if (!Array.isArray(input.ids)) throw httpError(400, "Send ids as a list, or id plus move.");
    const wanted = [];
    for (const raw of input.ids) {
      const id = String(raw);
      if (current.includes(id) && !wanted.includes(id)) wanted.push(id);
    }
    // Notes not mentioned keep their relative order after the listed ones.
    const rest = current.filter((id) => !wanted.includes(id));
    this.writeOrder(wanted.concat(rest));
    return this.list();
  }

  importNotes(input) {
    const items = Array.isArray(input) ? input : input.notes;
    if (!Array.isArray(items)) throw httpError(400, "Send notes as a list.");
    if (items.length > MAX_IMPORT) throw httpError(413, "Import at most " + MAX_IMPORT + " notes at a time.");
    const overwrite = !(input && input.overwrite === false);
    const result = { created: 0, updated: 0, unchanged: 0, skipped: 0, ids: [] };
    // Keep the incoming order: appended notes go to the bottom in the order given.
    items.forEach((raw) => {
      if (!raw || typeof raw !== "object") { result.skipped++; return; }
      const appleId = cleanAppleId(raw.appleId != null ? raw.appleId : raw.apple_id);
      const title = cleanText(raw.title != null ? raw.title : raw.name, MAX_TITLE, "Title");
      const body = cleanText(raw.body != null ? raw.body : raw.text, MAX_BODY, "Body");
      const updatedAt = cleanTime(raw.updatedAt != null ? raw.updatedAt : raw.modified);
      const createdAt = cleanTime(raw.createdAt != null ? raw.createdAt : raw.created);
      let existing = appleId ? this.byApple(appleId) : null;
      if (!existing && !appleId && typeof raw.id === "string") existing = this.get(raw.id);
      if (existing) {
        if (!overwrite || (existing.title === title && existing.body === body)) {
          result.unchanged++;
          result.ids.push(existing.id);
          return;
        }
        this.sql.exec("UPDATE pinned_notes SET title = ?, body = ?, updated_at = ? WHERE id = ?", title, body, updatedAt || Date.now(), existing.id);
        result.updated++;
        result.ids.push(existing.id);
        return;
      }
      if (!title.trim() && !body.trim()) { result.skipped++; return; }
      const note = this.insert({ appleId, title, body, source: appleId ? "apple" : "import", createdAt, updatedAt, atEnd: true });
      result.created++;
      result.ids.push(note.id);
    });
    return result;
  }
}

async function readJson(request, maxBytes) {
  const len = Number(request.headers.get("Content-Length") || 0);
  if (Number.isFinite(len) && len > maxBytes) throw httpError(413, "That request is too large.");
  const text = await request.text();
  if (text.length > maxBytes) throw httpError(413, "That request is too large.");
  if (!text.trim()) return {};
  let parsed;
  try { parsed = JSON.parse(text); }
  catch { throw httpError(400, "Send valid JSON."); }
  if (Array.isArray(parsed)) return { notes: parsed };
  if (!parsed || typeof parsed !== "object") throw httpError(400, "Send a JSON object.");
  return parsed;
}

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

/** Runs inside the Durable Object. */
export async function handleNotesInStore(store, request) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/notes/, "") || "/";
  const method = request.method;
  try {
    if (path === "/" && method === "GET") return reply({ ok: true, notes: store.list() });
    if (path === "/" && method === "POST") {
      const body = await readJson(request, MAX_WRITE_BYTES);
      return reply({ ok: true, note: store.create(body) }, 201);
    }
    if (path === "/import" && method === "POST") {
      const body = await readJson(request, MAX_IMPORT_BYTES);
      const result = store.importNotes(body);
      return reply({ ok: true, ...result, notes: store.list() });
    }
    if (path === "/reorder" && (method === "POST" || method === "PUT")) {
      const body = await readJson(request, MAX_WRITE_BYTES);
      return reply({ ok: true, notes: store.reorder(body) });
    }
    const m = path.match(/^\/([^/]+)$/);
    if (m) {
      let id;
      try { id = decodeURIComponent(m[1]); } catch { throw httpError(400, "That note id isn’t valid."); }
      if (method === "GET") {
        const note = store.get(id);
        return note ? reply({ ok: true, note }) : reply({ error: "That note wasn’t found." }, 404);
      }
      if (method === "PUT" || method === "PATCH") {
        const body = await readJson(request, MAX_WRITE_BYTES);
        const note = store.update(id, body);
        return note ? reply({ ok: true, note }) : reply({ error: "That note wasn’t found." }, 404);
      }
      if (method === "DELETE") {
        return store.remove(id) ? reply({ ok: true, id }) : reply({ error: "That note wasn’t found." }, 404);
      }
      return reply({ error: "Method not allowed." }, 405);
    }
    return reply({ error: "Not found." }, 404);
  } catch (err) {
    return reply({ error: (err && err.message) || "Something went wrong." }, (err && err.status) || 500);
  }
}

export function isNotesPath(pathname) {
  return pathname === "/api/notes" || pathname.startsWith("/api/notes/");
}

/** Runs in the worker after the shared origin + bearer guard has passed. */
export async function forwardNotes(request, env, url) {
  const stub = env.BUJO.get(env.BUJO.idFromName("pinned-notes"));
  const doPath = "/notes" + (url.pathname.slice("/api/notes".length) || "/");
  const init = { method: request.method, headers: { "Content-Type": "application/json" } };
  if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "DELETE") init.body = await request.text();
  return stub.fetch("https://pinned-notes" + doPath + url.search, init);
}
