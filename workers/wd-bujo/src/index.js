/* wd-bujo — Cloudflare Worker for Warren's interactive voice-driven Bullet Journal (/bujo/).
   Uses SQLite-backed Durable Object (BujoStore) for multi-device page sync, binary photo/video storage
   with HTTP Range 206 streaming, custom sticker library, Workers AI (@cf/meta/llama-3.3-70b-instruct-fp8-fast)
   for single- and multi-page spread generation, and Workers AI (@cf/openai/whisper) for audio transcription. */

import { allowedOrigin, authorize, guard, json as libJson, preflight } from "../../lib/http.js";
import { extractJson } from "../../lib/jsontext.js";
import { NotesStore, handleNotesInStore, isNotesPath, forwardNotes } from "./notes.js";

function json(data, status, origin) {
  const res = libJson(data, status, origin);
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Cache-Control", "no-store");
  return res;
}

function withNosniff(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(response.body, { status: response.status, headers });
}

function safeDecode(value) {
  try { return decodeURIComponent(value); }
  catch { return null; }
}

function tooLarge(request, maxBytes) {
  const len = Number(request.headers.get("Content-Length") || 0);
  return Number.isFinite(len) && len > maxBytes;
}

async function readJsonObject(request, maxBytes) {
  if (tooLarge(request, maxBytes)) {
    const err = new Error("That request is too large.");
    err.status = 413;
    throw err;
  }
  const text = await request.text();
  if (text.length > maxBytes) {
    const err = new Error("That request is too large.");
    err.status = 413;
    throw err;
  }
  let parsed;
  try { parsed = JSON.parse(text); }
  catch {
    const err = new Error("Send valid JSON.");
    err.status = 400;
    throw err;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    const err = new Error("Send a JSON object.");
    err.status = 400;
    throw err;
  }
  return parsed;
}

function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(message);
      err.status = 504;
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const TEXT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const WHISPER_MODEL = "@cf/openai/whisper";
const MAX_PAGES = 250;
const MAX_MEDIA_BYTES = 22 * 1024 * 1024; // 22 MB cap (UI warns at 20 MB)
const MAX_STICKER_BYTES = 2 * 1024 * 1024; // 2 MB cap for custom stickers
const MAX_SYNC_BYTES = 12 * 1024 * 1024;
const MAX_GENERATE_BYTES = 64 * 1024;
const MAX_TRANSCRIBE_BYTES = 12 * 1024 * 1024;
const AI_TIMEOUT_MS = 25000;
const CHUNK_SIZE = 512 * 1024; // 512 KB SQLite BLOB chunks

const THEMES = new Set(["cream", "matcha", "lavender", "kraft", "peach", "midnight"]);
const WASHIS = new Set(["coral", "mint", "sunshine", "lilac", "sky", "rose"]);
const MOODS = new Set(["happy", "calm", "focused", "energized", "tired", "stressed", ""]);
const SIGNIFIERS = new Set(["task", "done", "migrated", "event", "note"]);
const CUSTOM_SECTION_TYPES = new Set([
  "monthly-cal",
  "one-line-day",
  "mini-habits",
  "horiz-habits",
  "weekly-day",
  "wishlist",
  "routine",
  "goals-actions",
  "numbered-list",
  "music-list",
  "quotes-wall",
]);
const TEXT_FONTS = new Set([
  "caveat",
  "dancing",
  "pacifico",
  "patrick",
  "shadows",
  "indie",
  "homemade",
  "satisfy",
  "kalam",
  "sacramento",
]);
const MEDIA_FRAMES = new Set(["tape", "polaroid", "clean"]);
const TEXT_ALIGNS = new Set(["left", "center", "right"]);

function str(v, max = 400) {
  return typeof v === "string" ? v.replace(/\r/g, "").slice(0, max) : "";
}

function todayET() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

function pageOrder(a, b) {
  const ac = Number(a && a.createdAt) || 0;
  const bc = Number(b && b.createdAt) || 0;
  if (ac !== bc) return ac - bc;
  return String((a && a.id) || "").localeCompare(String((b && b.id) || ""));
}

function uid(prefix = "id") {
  return prefix + "_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function clamp(n, lo, hi, d) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
}

function sanitizeJsonValue(val, depth = 0) {
  if (depth > 6 || val === null || val === undefined) return val === null ? null : undefined;
  if (typeof val === "string") return str(val, 2000);
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "boolean") return val;
  if (Array.isArray(val)) {
    return val.slice(0, 120).map((item) => sanitizeJsonValue(item, depth + 1)).filter((x) => x !== undefined);
  }
  if (typeof val === "object") {
    const out = {};
    const keys = Object.keys(val).slice(0, 60);
    for (const k of keys) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      const v = sanitizeJsonValue(val[k], depth + 1);
      if (v !== undefined) out[str(k, 60)] = v;
    }
    return out;
  }
  return undefined;
}

function cleanSection(raw) {
  if (!raw || typeof raw !== "object") return null;
  const rawType = typeof raw.type === "string" ? raw.type : "";
  const id = str(raw.id, 60) || uid("sec");
  const washi = WASHIS.has(raw.washi) ? raw.washi : "coral";

  // Preserve all 11 physical bullet-journal layout section types losslessly
  if (CUSTOM_SECTION_TYPES.has(rawType)) {
    const cleaned = sanitizeJsonValue(raw, 0) || {};
    cleaned.id = id;
    cleaned.type = rawType;
    if (cleaned.title !== undefined) cleaned.title = str(cleaned.title, 120);
    if (cleaned.washi !== undefined) cleaned.washi = washi;
    return cleaned;
  }

  const type = ["tasks", "habits", "schedule", "gratitude", "notes"].includes(rawType) ? rawType : "tasks";
  const title = str(raw.title, 100) || (
    type === "tasks" ? "Tasks" :
    type === "habits" ? "Habit Tracker" :
    type === "schedule" ? "Time Blocks" :
    type === "gratitude" ? "Gratitude & Wins" : "Notes"
  );

  if (type === "tasks") {
    const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, 80).map((it) => {
      if (typeof it === "string") return { id: uid("it"), signifier: "task", text: str(it, 300) };
      if (!it || typeof it !== "object") return null;
      return {
        id: str(it.id, 60) || uid("it"),
        signifier: SIGNIFIERS.has(it.signifier) ? it.signifier : "task",
        text: str(it.text, 300),
      };
    }).filter((x) => x && x.text.trim());
    return { id, type, title, washi, items };
  }

  if (type === "habits") {
    const days = (Array.isArray(raw.days) && raw.days.length ? raw.days : ["M", "T", "W", "T", "F", "S", "S"])
      .slice(0, 14).map((d) => str(String(d), 6) || "•");
    const palette = ["#7ec8a4", "#f4a582", "#b39ddb", "#7ab8f5", "#f6c967", "#f29cb8"];
    const habits = (Array.isArray(raw.habits) ? raw.habits : []).slice(0, 20).map((hb, idx) => {
      if (typeof hb === "string") {
        return { id: uid("hb"), name: str(hb, 80), color: palette[idx % palette.length], checks: days.map(() => false) };
      }
      if (!hb || typeof hb !== "object") return null;
      const checks = days.map((_, i) => Boolean(Array.isArray(hb.checks) && hb.checks[i]));
      return {
        id: str(hb.id, 60) || uid("hb"),
        name: str(hb.name, 80) || "Habit",
        color: /^#[0-9a-fA-F]{3,8}$/.test(hb.color || "") ? hb.color : palette[idx % palette.length],
        checks,
      };
    }).filter(Boolean);
    return { id, type, title, washi, days, habits };
  }

  if (type === "schedule") {
    const blocks = (Array.isArray(raw.blocks) ? raw.blocks : []).slice(0, 40).map((bl) => {
      if (!bl || typeof bl !== "object") return null;
      return {
        id: str(bl.id, 60) || uid("bl"),
        time: str(bl.time, 30),
        text: str(bl.text, 240),
        color: /^#[0-9a-fA-F]{3,8}$/.test(bl.color || "") ? bl.color : "",
      };
    }).filter((x) => x && (x.time || x.text));
    return { id, type, title, washi, blocks };
  }

  if (type === "gratitude") {
    const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, 30).map((it) => {
      if (typeof it === "string") return { id: uid("gr"), text: str(it, 260) };
      if (!it || typeof it !== "object") return null;
      return { id: str(it.id, 60) || uid("gr"), text: str(it.text, 260) };
    }).filter((x) => x && x.text.trim());
    return { id, type, title, washi, items };
  }

  return { id, type: "notes", title, washi, text: str(raw.text, 8000) };
}

function cleanSticker(raw) {
  if (!raw || typeof raw !== "object") return null;
  const emoji = str(raw.emoji, 24);
  const svgKey = str(raw.svgKey, 48);
  const customId = str(raw.customId, 64);
  if (!emoji && !svgKey && !customId) return null;
  const out = {
    id: str(raw.id, 60) || uid("stk"),
    emoji,
    svgKey,
    x: clamp(raw.x, 0.02, 0.98, 0.85),
    y: clamp(raw.y, 0.02, 0.98, 0.12),
    rot: clamp(raw.rot, -180, 180, 0),
    scale: clamp(raw.scale, 0.35, 3.0, 1),
  };
  if (customId) out.customId = customId;
  return out;
}

function cleanMediaItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const mediaId = str(raw.mediaId, 64);
  if (!mediaId) return null;
  const kind = raw.kind === "video" ? "video" : "image";
  const mime = str(raw.mime, 80) || (kind === "video" ? "video/mp4" : "image/jpeg");
  const frame = MEDIA_FRAMES.has(raw.frame) ? raw.frame : (kind === "video" ? "clean" : "tape");
  return {
    id: str(raw.id, 60) || uid("pm"),
    mediaId,
    kind,
    mime,
    frame,
    caption: str(raw.caption, 140),
    x: clamp(raw.x, 0.05, 0.95, 0.5),
    y: clamp(raw.y, 0.05, 0.95, 0.45),
    w: clamp(raw.w, 0.16, 0.94, kind === "video" ? 0.58 : 0.46),
    rot: clamp(raw.rot, -180, 180, 0),
  };
}

function cleanTextBox(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    id: str(raw.id, 60) || uid("tb"),
    text: str(raw.text, 2000),
    font: TEXT_FONTS.has(raw.font) ? raw.font : "caveat",
    size: clamp(raw.size, 14, 68, 26),
    color: /^#[0-9a-fA-F]{3,8}$/.test(raw.color || "") ? raw.color : "#2a211a",
    align: TEXT_ALIGNS.has(raw.align) ? raw.align : "left",
    x: clamp(raw.x, 0.05, 0.95, 0.5),
    y: clamp(raw.y, 0.05, 0.95, 0.35),
    w: clamp(raw.w, 0.18, 0.94, 0.52),
    rot: clamp(raw.rot, -180, 180, 0),
  };
}

function cleanStroke(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.points) || raw.points.length < 1) return null;
  const tool = ["pen", "highlighter", "eraser"].includes(raw.tool) ? raw.tool : "pen";
  const color = /^#[0-9a-fA-F]{3,8}$/.test(raw.color || "") ? raw.color : "#2d2621";
  const width = Math.min(48, Math.max(1, Number(raw.width) || 3));
  const points = raw.points.slice(0, 1200).map((pt) => {
    if (!Array.isArray(pt) || pt.length < 2) return null;
    const x = Number(pt[0]), y = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000];
  }).filter(Boolean);
  if (!points.length) return null;
  return { id: str(raw.id, 60) || uid("str"), tool, color, width, points };
}

function cleanPage(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = str(raw.id, 60) || uid("pg");
  const now = Date.now();
  const createdAt = Number.isFinite(Number(raw.createdAt)) && Number(raw.createdAt) > 0 ? Number(raw.createdAt) : now;
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) > 0 ? Number(raw.updatedAt) : now;
  const sections = (Array.isArray(raw.sections) ? raw.sections : []).slice(0, 24).map(cleanSection).filter(Boolean);
  const stickers = (Array.isArray(raw.stickers) ? raw.stickers : []).slice(0, 80).map(cleanSticker).filter(Boolean);
  const media = (Array.isArray(raw.media) ? raw.media : []).slice(0, 30).map(cleanMediaItem).filter(Boolean);
  const textBoxes = (Array.isArray(raw.textBoxes) ? raw.textBoxes : []).slice(0, 50).map(cleanTextBox).filter(Boolean);
  const strokes = (Array.isArray(raw.strokes) ? raw.strokes : []).slice(0, 400).map(cleanStroke).filter(Boolean);
  const energy = Number.isFinite(Number(raw.energy)) ? Math.min(5, Math.max(0, Math.round(Number(raw.energy)))) : 0;
  const bodyFont = TEXT_FONTS.has(raw.bodyFont) ? raw.bodyFont : "";

  const out = {
    id,
    title: str(raw.title, 120) || "Untitled Spread",
    subtitle: str(raw.subtitle, 200),
    date: str(raw.date, 20) || todayET(),
    theme: THEMES.has(raw.theme) ? raw.theme : "cream",
    washiColor: WASHIS.has(raw.washiColor) ? raw.washiColor : "coral",
    mood: MOODS.has(raw.mood) ? raw.mood : "",
    energy,
    sections,
    stickers,
    media,
    textBoxes,
    strokes,
    createdAt,
    updatedAt,
  };
  if (raw.bottomWashi) out.bottomWashi = true;
  if (bodyFont) out.bodyFont = bodyFont;
  return out;
}

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function authorizeMediaRead(request, env) {
  const headerAuth = authorize(request, env);
  if (headerAuth.ok) return headerAuth;
  const expected = String(env.ASSISTANT_KEY_SHA256 || "").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(expected)) return headerAuth;
  const url = new URL(request.url);
  const k = (url.searchParams.get("k") || "").trim().toLowerCase();
  if (/^[0-9a-f]{64}$/.test(k) && timingSafeEqual(k, expected)) return { ok: true };
  return headerAuth;
}

function mediaCorsHeaders(origin) {
  const headers = {
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET,HEAD,POST,DELETE,OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Authorization,Content-Type,Accept,Range,X-Filename,X-Media-Kind,X-Sticker-Name";
    headers["Access-Control-Expose-Headers"] = "Accept-Ranges,Content-Range,Content-Length,Content-Type";
    headers.Vary = "Origin";
  }
  return headers;
}

function parseByteRange(rangeHeader, totalSize) {
  if (!rangeHeader || typeof rangeHeader !== "string") return null;
  const m = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!m) return { invalid: true };
  let start, end;
  if (m[1] === "" && m[2] === "") return { invalid: true };
  if (m[1] === "") {
    const suffix = parseInt(m[2], 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = parseInt(m[1], 10);
    end = m[2] === "" ? totalSize - 1 : parseInt(m[2], 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
      return { invalid: true };
    }
    end = Math.min(end, totalSize - 1);
  }
  return { start, end };
}

export class BujoStore {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.st = state.storage;
    this.sql = state.storage.sql;
    this.initSql();
  }

  initSql() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS media_meta (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        filename TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS media_chunks (
        media_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        data BLOB NOT NULL,
        PRIMARY KEY (media_id, seq)
      );
      CREATE TABLE IF NOT EXISTS custom_stickers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        data BLOB NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);
  }

  async readAll() {
    const [pageMap, delMap] = await Promise.all([
      this.st.list({ prefix: "page:" }),
      this.st.list({ prefix: "del:" }),
    ]);
    const pages = [...pageMap.values()].sort(pageOrder);
    const deleted = {};
    for (const [k, v] of delMap.entries()) {
      deleted[k.slice(4)] = Number(v) || 0;
    }
    return { pages, deleted, serverTime: Date.now() };
  }

  async sync(payload) {
    const incomingPages = Array.isArray(payload.pages) ? payload.pages.slice(0, MAX_PAGES) : [];
    const incomingDel = payload.deleted && typeof payload.deleted === "object" ? payload.deleted : {};

    const [pageMap, delMap] = await Promise.all([
      this.st.list({ prefix: "page:" }),
      this.st.list({ prefix: "del:" }),
    ]);

    const pagesById = new Map();
    for (const p of pageMap.values()) {
      if (p && p.id) pagesById.set(p.id, p);
    }
    const deletedById = new Map();
    for (const [k, v] of delMap.entries()) {
      deletedById.set(k.slice(4), Number(v) || 0);
    }

    const writes = [];
    const deletes = [];

    for (const [id, tsRaw] of Object.entries(incomingDel)) {
      if (typeof id !== "string" || !id || id.length > 60) continue;
      const ts = Number(tsRaw) || 0;
      if (ts <= 0) continue;
      const prevDel = deletedById.get(id) || 0;
      if (ts > prevDel) {
        deletedById.set(id, ts);
        writes.push(this.st.put("del:" + id, ts));
      }
      const existing = pagesById.get(id);
      if (existing && (existing.updatedAt || 0) <= deletedById.get(id)) {
        pagesById.delete(id);
        deletes.push(this.st.delete("page:" + id));
      }
    }

    for (const raw of incomingPages) {
      const cleaned = cleanPage(raw);
      if (!cleaned) continue;
      const delTs = deletedById.get(cleaned.id) || 0;
      if (delTs >= cleaned.updatedAt) continue;
      const existing = pagesById.get(cleaned.id);
      if (!existing || cleaned.updatedAt > (existing.updatedAt || 0)) {
        pagesById.set(cleaned.id, cleaned);
        writes.push(this.st.put("page:" + cleaned.id, cleaned));
      }
    }

    await Promise.all([...writes, ...deletes]);

    const sorted = [...pagesById.values()].sort(pageOrder);
    if (sorted.length > MAX_PAGES) {
      const extra = sorted.splice(0, sorted.length - MAX_PAGES);
      await Promise.all(extra.map((p) => this.st.delete("page:" + p.id)));
    }

    const deleted = {};
    for (const [k, v] of deletedById.entries()) deleted[k] = v;
    return { pages: sorted, deleted, serverTime: Date.now() };
  }

  async saveMedia(request) {
    if (tooLarge(request, MAX_MEDIA_BYTES)) {
      return { error: "Media file is too large — keep videos under 20 MB.", status: 413 };
    }
    const rawMime = (request.headers.get("Content-Type") || "application/octet-stream").split(";")[0].trim().toLowerCase();
    const kindHeader = (request.headers.get("X-Media-Kind") || "").trim().toLowerCase();
    const kind = kindHeader === "video" || rawMime.startsWith("video/") ? "video" : "image";
    const mime = (rawMime.startsWith("image/") || rawMime.startsWith("video/"))
      ? rawMime
      : (kind === "video" ? "video/mp4" : "image/jpeg");
    const filename = str(request.headers.get("X-Filename") || (kind === "video" ? "clip.mp4" : "photo.jpg"), 120);

    const buf = await request.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (!bytes.byteLength) {
      return { error: "Empty media upload.", status: 400 };
    }
    if (bytes.byteLength > MAX_MEDIA_BYTES) {
      return { error: "Media file is too large — keep videos under 20 MB.", status: 413 };
    }

    const id = uid("med");
    const now = Date.now();
    this.sql.exec(
      "INSERT INTO media_meta (id, kind, mime, size, filename, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      id, kind, mime, bytes.byteLength, filename, now
    );
    let seq = 0;
    for (let offset = 0; offset < bytes.byteLength; offset += CHUNK_SIZE) {
      const slice = bytes.subarray(offset, Math.min(bytes.byteLength, offset + CHUNK_SIZE));
      this.sql.exec(
        "INSERT INTO media_chunks (media_id, seq, data) VALUES (?, ?, ?)",
        id, seq, slice
      );
      seq++;
    }

    return { ok: true, id, kind, mime, size: bytes.byteLength, filename, createdAt: now, url: "/api/media/" + id };
  }

  readMediaResponse(id, method, rangeHeader) {
    const metaRows = this.sql.exec(
      "SELECT id, kind, mime, size, filename, created_at FROM media_meta WHERE id = ?",
      id
    ).toArray();
    if (!metaRows.length) {
      return new Response(JSON.stringify({ error: "Media not found." }), {
        status: 404,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
    const meta = metaRows[0];
    const totalSize = Number(meta.size) || 0;
    const baseHeaders = {
      "Content-Type": meta.mime || "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    };

    if (rangeHeader) {
      const parsed = parseByteRange(rangeHeader, totalSize);
      if (!parsed || parsed.invalid) {
        return new Response(null, {
          status: 416,
          headers: { ...baseHeaders, "Content-Range": "bytes */" + totalSize },
        });
      }
      const { start, end } = parsed;
      const sliceLen = end - start + 1;
      const headers = {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${totalSize}`,
        "Content-Length": String(sliceLen),
      };
      if (method === "HEAD") {
        return new Response(null, { status: 206, headers });
      }
      const firstSeq = Math.floor(start / CHUNK_SIZE);
      const lastSeq = Math.floor(end / CHUNK_SIZE);
      const rows = this.sql.exec(
        "SELECT seq, data FROM media_chunks WHERE media_id = ? AND seq >= ? AND seq <= ? ORDER BY seq ASC",
        id, firstSeq, lastSeq
      ).toArray();

      const out = new Uint8Array(sliceLen);
      let writePos = 0;
      for (const row of rows) {
        const chunk = row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data);
        const chunkStart = Number(row.seq) * CHUNK_SIZE;
        const from = Math.max(0, start - chunkStart);
        const to = Math.min(chunk.byteLength, end - chunkStart + 1);
        if (to > from) {
          out.set(chunk.subarray(from, to), writePos);
          writePos += (to - from);
        }
      }
      return new Response(out, { status: 206, headers });
    }

    const headers = {
      ...baseHeaders,
      "Content-Length": String(totalSize),
    };
    if (method === "HEAD") {
      return new Response(null, { status: 200, headers });
    }
    const rows = this.sql.exec(
      "SELECT data FROM media_chunks WHERE media_id = ? ORDER BY seq ASC",
      id
    ).toArray();
    const out = new Uint8Array(totalSize);
    let offset = 0;
    for (const row of rows) {
      const chunk = row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data);
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new Response(out, { status: 200, headers });
  }

  deleteMedia(id) {
    this.sql.exec("DELETE FROM media_chunks WHERE media_id = ?", id);
    this.sql.exec("DELETE FROM media_meta WHERE id = ?", id);
    return { ok: true, id };
  }

  listCustomStickers() {
    const rows = this.sql.exec(
      "SELECT id, name, mime, size, created_at FROM custom_stickers ORDER BY created_at DESC LIMIT 100"
    ).toArray();
    return {
      ok: true,
      stickers: rows.map((r) => ({
        id: r.id,
        name: r.name,
        mime: r.mime,
        size: Number(r.size) || 0,
        createdAt: Number(r.created_at) || 0,
        url: "/api/stickers/" + r.id,
      })),
    };
  }

  async saveCustomSticker(request) {
    if (tooLarge(request, MAX_STICKER_BYTES)) {
      return { error: "Sticker image is too large (max 2 MB).", status: 413 };
    }
    const rawMime = (request.headers.get("Content-Type") || "image/png").split(";")[0].trim().toLowerCase();
    const mime = rawMime.startsWith("image/") ? rawMime : "image/png";
    const name = str(request.headers.get("X-Sticker-Name") || "My Sticker", 60) || "My Sticker";
    const buf = await request.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (!bytes.byteLength) return { error: "Empty sticker image.", status: 400 };
    if (bytes.byteLength > MAX_STICKER_BYTES) {
      return { error: "Sticker image is too large (max 2 MB).", status: 413 };
    }
    const id = uid("cstk");
    const now = Date.now();
    this.sql.exec(
      "INSERT INTO custom_stickers (id, name, mime, size, data, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      id, name, mime, bytes.byteLength, bytes, now
    );
    return {
      ok: true,
      sticker: { id, name, mime, size: bytes.byteLength, createdAt: now, url: "/api/stickers/" + id },
    };
  }

  readCustomStickerResponse(id) {
    const rows = this.sql.exec(
      "SELECT mime, size, data FROM custom_stickers WHERE id = ?",
      id
    ).toArray();
    if (!rows.length) {
      return new Response(JSON.stringify({ error: "Sticker not found." }), {
        status: 404,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
    const row = rows[0];
    const bytes = row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data);
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": row.mime || "image/png",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  deleteCustomSticker(id) {
    this.sql.exec("DELETE FROM custom_stickers WHERE id = ?", id);
    return { ok: true, id };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const reply = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
    try {
      if (url.pathname === "/notes" || url.pathname.startsWith("/notes/")) {
        if (!this.notesStore) this.notesStore = new NotesStore(this.state);
        return handleNotesInStore(this.notesStore, request);
      }
      if (url.pathname === "/state" && request.method === "GET") {
        return reply(await this.readAll());
      }
      if (url.pathname === "/sync" && request.method === "POST") {
        let body;
        try { body = await readJsonObject(request, MAX_SYNC_BYTES); }
        catch (err) { return reply({ error: (err && err.message) || "Send JSON to sync." }, (err && err.status) || 400); }
        return reply(await this.sync(body));
      }
      if (url.pathname === "/media" && request.method === "POST") {
        const res = await this.saveMedia(request);
        if (res.error) return reply({ error: res.error }, res.status || 400);
        return reply(res, 200);
      }
      if (url.pathname.startsWith("/media/")) {
        const decoded = safeDecode(url.pathname.slice(7));
        if (decoded == null) return reply({ error: "That media id isn’t valid." }, 400);
        const id = str(decoded, 64);
        if (!id) return reply({ error: "Missing media id." }, 400);
        if (request.method === "GET" || request.method === "HEAD") {
          return this.readMediaResponse(id, request.method, request.headers.get("Range"));
        }
        if (request.method === "DELETE") {
          return reply(this.deleteMedia(id));
        }
      }
      if (url.pathname === "/stickers" && request.method === "GET") {
        return reply(this.listCustomStickers());
      }
      if (url.pathname === "/stickers" && request.method === "POST") {
        const res = await this.saveCustomSticker(request);
        if (res.error) return reply({ error: res.error }, res.status || 400);
        return reply(res, 200);
      }
      if (url.pathname.startsWith("/stickers/")) {
        const decoded = safeDecode(url.pathname.slice(10));
        if (decoded == null) return reply({ error: "That sticker id isn’t valid." }, 400);
        const id = str(decoded, 64);
        if (!id) return reply({ error: "Missing sticker id." }, 400);
        if (request.method === "GET" || request.method === "HEAD") {
          return this.readCustomStickerResponse(id);
        }
        if (request.method === "DELETE") {
          return reply(this.deleteCustomSticker(id));
        }
      }
      return reply({ error: "Not found." }, 404);
    } catch (err) {
      return reply({ error: (err && err.message) || "Store error." }, 500);
    }
  }
}

async function generateSpread(env, body) {
  const prompt = str(body.prompt, 2000).trim();
  if (!prompt) {
    const err = new Error("Tell me what kind of bullet journal page you want.");
    err.status = 400;
    throw err;
  }
  const date = str(body.date, 20) || todayET();
  const preferredTheme = THEMES.has(body.theme) ? body.theme : "";
  const mode = body.mode === "append" ? "append" : "new";

  const singlePageSchema = `{
  "title": "Short playful hand-lettered spread title (3-6 words)",
  "subtitle": "Short upbeat tagline or vibe (under 60 chars)",
  "date": "${date}",
  "theme": "cream" | "matcha" | "lavender" | "kraft" | "peach" | "midnight",
  "washiColor": "coral" | "mint" | "sunshine" | "lilac" | "sky" | "rose",
  "mood": "happy" | "calm" | "focused" | "energized" | "tired" | "stressed" | "",
  "energy": 0..5,
  "stickers": [
    { "svgKey": "sparkle", "x": 0.88, "y": 0.06, "rot": 12, "scale": 1.0 },
    { "svgKey": "coffee", "x": 0.08, "y": 0.08, "rot": -10, "scale": 1.0 }
  ],
  "sections": [
    {
      "type": "tasks",
      "title": "Section Title",
      "washi": "coral" | "mint" | "sunshine" | "lilac" | "sky" | "rose",
      "items": [
        { "signifier": "task" | "done" | "migrated" | "event" | "note", "text": "Actionable item" }
      ]
    },
    {
      "type": "schedule",
      "title": "Time Blocks",
      "washi": "sky",
      "blocks": [
        { "time": "9:00 AM", "text": "Activity" }
      ]
    },
    {
      "type": "habits",
      "title": "Habit Tracker",
      "washi": "mint",
      "days": ["M", "T", "W", "T", "F", "S", "S"],
      "habits": [
        { "name": "Water 8x", "color": "#7ec8a4", "checks": [false, false, false, false, false, false, false] }
      ]
    },
    {
      "type": "gratitude",
      "title": "Gratitude & Wins",
      "washi": "sunshine",
      "items": ["Something good"]
    },
    {
      "type": "notes",
      "title": "Brain Dump",
      "washi": "lilac",
      "text": "Short helpful notes or prompts"
    }
  ]
}`;

  const systemPrompt = mode === "append"
    ? `You are a creative, warm, fun bullet journal designer.
The user is adding sections to an existing spread titled "${str(body.existingTitle, 80)}".
Return STRICT JSON (no markdown, no commentary) for one object matching:
${singlePageSchema}
Generate 1-2 new sections that complement the existing page.`
    : `You are a creative, warm, fun bullet journal designer.
Turn the user's spoken or typed note into a delightful, structured, ready-to-use interactive bullet journal spread (or cohesive multi-page set!) in STRICT JSON (no markdown, no commentary).

DECIDE HOW MANY PAGES TO CREATE:
- If the user asks for a single spread (e.g., today's daily log, a grocery list, one habit tracker), return 1 page in "pages".
- If the user's request naturally calls for MULTIPLE pages (for example: "plan April with a monthly calendar, habit tracker, and 4 weekly spreads", "vacation planner with itinerary, packing list, and budget", "semester tracker with goals, book list, and weekly routine", or anything naming 2+ distinct pages/days/topics), generate 2 to 6 cohesive, distinct pages in order inside the "pages" array!

Return ONE JSON object matching this exact schema:
{
  "pages": [
    ${singlePageSchema}
  ]
}

Rules:
- Always wrap the result in { "pages": [ ... ] } with 1 to 6 pages.
- Each page should have 2 to 4 sections that genuinely fit that page's purpose. Don't force empty sections.
- Use authentic bullet journal signifiers: "task" for to-dos, "event" for appointments/scheduled things, "note" for reminders/ideas, "done" only if the user said they already finished it.
- Available cute svgKey stickers: "sparkle", "coffee", "plant", "sun", "heart", "star", "book", "moon", "bow", "flower", "rainbow", "cloud", "todo", "yay", "goal", "flag", "matcha", "strawberry", "butterfly", "lightbulb". Pick 2-3 fitting stickers near corners/margins (x near 0.07-0.14 or 0.85-0.93, y near 0.05-0.22).
- Give multi-page spreads a cohesive color palette (matching theme and complementary washiColor across pages).
- If the user mentions times/appointments/itineraries, include a "schedule" section.
- If the user mentions habits/routines/streaks/water/gym/reading, include a "habits" section.
- Keep it joyful, clear, practical, and faithful to everything the user said.
${preferredTheme ? "Use theme: \"" + preferredTheme + "\"." : ""}`;

  const aiRes = await withTimeout(env.AI.run(TEXT_MODEL, {
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt },
    ],
    max_tokens: mode === "append" ? 1600 : 4096,
    temperature: 0.65,
  }), AI_TIMEOUT_MS, "The journal writer took too long.");

  const text = typeof aiRes === "string" ? aiRes : (aiRes && (aiRes.response || aiRes.text || JSON.stringify(aiRes))) || "";
  const parsed = extractJson(text);

  let rawPages = [];
  if (parsed && Array.isArray(parsed.pages) && parsed.pages.length) {
    rawPages = parsed.pages.slice(0, 6);
  } else if (Array.isArray(parsed) && parsed.length) {
    rawPages = parsed.slice(0, 6);
  } else if (parsed && typeof parsed === "object") {
    rawPages = [parsed];
  }

  const baseNow = Date.now();
  const pages = rawPages.map((rp, idx) => {
    // Assign descending updatedAt by 10ms per page so Page 1 stays first when sorted newest-first
    const ts = baseNow - idx * 10;
    const pg = cleanPage({
      ...rp,
      id: uid("pg"),
      date: rp && rp.date ? rp.date : date,
      theme: preferredTheme || (rp && rp.theme) || "cream",
      createdAt: ts,
      updatedAt: ts,
    });
    if (pg && !pg.sections.length) {
      pg.sections.push(cleanSection({
        type: "tasks",
        title: "Notes",
        washi: "coral",
        items: [{ signifier: "task", text: prompt.slice(0, 200) }],
      }));
    }
    return pg;
  }).filter(Boolean);

  if (!pages.length) {
    const fallback = cleanPage({
      id: uid("pg"),
      title: "Journal Page",
      date,
      theme: preferredTheme || "cream",
      sections: [cleanSection({
        type: "tasks",
        title: "Today's Notes",
        washi: "coral",
        items: [{ signifier: "task", text: prompt.slice(0, 200) }],
      })],
      createdAt: baseNow,
      updatedAt: baseNow,
    });
    pages.push(fallback);
  }

  return { page: pages[0], pages };
}

async function transcribeAudio(env, request) {
  const ct = (request.headers.get("Content-Type") || "").toLowerCase();
  let bytes;
  if (tooLarge(request, MAX_TRANSCRIBE_BYTES)) {
    const err = new Error("That audio clip is too large.");
    err.status = 413;
    throw err;
  }
  if (ct.includes("application/json")) {
    const body = await readJsonObject(request, MAX_TRANSCRIBE_BYTES);
    const b64 = body && typeof body.audioBase64 === "string" ? body.audioBase64 : "";
    if (!b64) {
      const err = new Error("Missing audioBase64.");
      err.status = 400;
      throw err;
    }
    const cleanB64 = b64.replace(/^data:[^;]+;base64,/, "");
    const bin = atob(cleanB64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else {
    const buf = await request.arrayBuffer();
    bytes = new Uint8Array(buf);
  }
  if (bytes && bytes.byteLength > MAX_TRANSCRIBE_BYTES) {
    const err = new Error("That audio clip is too large.");
    err.status = 413;
    throw err;
  }
  if (!bytes || bytes.length < 100) {
    const err = new Error("Audio clip was too short.");
    err.status = 400;
    throw err;
  }
  const result = await withTimeout(env.AI.run(WHISPER_MODEL, { audio: [...bytes] }), AI_TIMEOUT_MS, "Transcription took too long.");
  const text = str(result && result.text, 2000).trim();
  return { text };
}

export default {
  async fetch(request, env) {
    let origin = "";
    try {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "wd-bujo", version: "2.0.0" }, 200, allowedOrigin(request, env));
    }

    const reqOrigin = allowedOrigin(request, env);
    origin = reqOrigin;
    if (request.method === "OPTIONS") {
      const p = preflight(request, env);
      const h = new Headers(p.headers);
      h.set("Access-Control-Allow-Headers", "Authorization,Content-Type,Accept,Range,X-Filename,X-Media-Kind,X-Sticker-Name");
      h.set("Access-Control-Expose-Headers", "Accept-Ranges,Content-Range,Content-Length,Content-Type");
      h.set("X-Content-Type-Options", "nosniff");
      return new Response(null, { status: p.status, headers: h });
    }

    // Binary GET/HEAD for media & custom stickers (supports ?k=<sha256> for native <img> and <video> tags)
    if (
      (request.method === "GET" || request.method === "HEAD") &&
      (url.pathname.startsWith("/api/media/") || url.pathname.startsWith("/api/stickers/"))
    ) {
      if (!reqOrigin && request.headers.get("Origin")) {
        return json({ error: "This origin can’t call the worker." }, 403, "");
      }
      const decodedMedia = safeDecode(url.pathname.replace(/^\/api\/(?:media|stickers)\//, ""));
      if (decodedMedia == null) return json({ error: "That id isn’t valid." }, 400, reqOrigin);
      const auth = authorizeMediaRead(request, env);
      if (!auth.ok) return json({ error: auth.error }, auth.status, reqOrigin);
      try {
        const stub = env.BUJO.get(env.BUJO.idFromName("notebook"));
        const doPath = url.pathname.replace(/^\/api/, "");
        const fwdHeaders = new Headers();
        const range = request.headers.get("Range");
        if (range) fwdHeaders.set("Range", range);
        const res = await stub.fetch("https://bujo" + doPath, {
          method: request.method,
          headers: fwdHeaders,
        });
        const outHeaders = new Headers(res.headers);
        const cors = mediaCorsHeaders(reqOrigin);
        for (const [k, v] of Object.entries(cors)) {
          if (!outHeaders.has(k) || k.startsWith("Access-Control-")) outHeaders.set(k, v);
        }
        return new Response(request.method === "HEAD" ? null : res.body, {
          status: res.status,
          headers: outHeaders,
        });
      } catch (err) {
        return json({ error: (err && err.message) || "Media read error." }, 500, reqOrigin);
      }
    }

    const g = guard(request, env);
    if (g.response) return withNosniff(g.response);
    origin = g.origin;

    try {
      if (isNotesPath(url.pathname)) {
        const res = await forwardNotes(request, env, url);
        let data;
        try { data = await res.json(); } catch { data = { error: "Something went wrong." }; }
        return json(data, res.status, origin);
      }

      const stub = env.BUJO.get(env.BUJO.idFromName("notebook"));

      if (url.pathname === "/api/state" && request.method === "GET") {
        const res = await stub.fetch("https://bujo/state");
        return json(await res.json(), res.status, origin);
      }

      if (url.pathname === "/api/sync" && request.method === "POST") {
        const body = await readJsonObject(request, MAX_SYNC_BYTES);
        const res = await stub.fetch("https://bujo/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        return json(await res.json(), res.status, origin);
      }

      if (url.pathname === "/api/generate" && request.method === "POST") {
        const body = await readJsonObject(request, MAX_GENERATE_BYTES);
        const out = await generateSpread(env, body);
        return json({ ok: true, page: out.page, pages: out.pages }, 200, origin);
      }

      if (url.pathname === "/api/transcribe" && request.method === "POST") {
        const out = await transcribeAudio(env, request);
        return json({ ok: true, ...out }, 200, origin);
      }

      if (url.pathname === "/api/media" && request.method === "POST") {
        if (tooLarge(request, MAX_MEDIA_BYTES)) return json({ error: "Media file is too large — keep videos under 20 MB." }, 413, origin);
        const fwdHeaders = new Headers();
        for (const hName of ["Content-Type", "X-Filename", "X-Media-Kind"]) {
          const v = request.headers.get(hName);
          if (v) fwdHeaders.set(hName, v);
        }
        const res = await stub.fetch("https://bujo/media", {
          method: "POST",
          headers: fwdHeaders,
          body: request.body,
        });
        return json(await res.json(), res.status, origin);
      }

      if (url.pathname.startsWith("/api/media/") && request.method === "DELETE") {
        if (safeDecode(url.pathname.slice("/api/media/".length)) == null) return json({ error: "That media id isn’t valid." }, 400, origin);
        const doPath = url.pathname.replace(/^\/api/, "");
        const res = await stub.fetch("https://bujo" + doPath, { method: "DELETE" });
        return json(await res.json(), res.status, origin);
      }

      if (url.pathname === "/api/stickers" && request.method === "GET") {
        const res = await stub.fetch("https://bujo/stickers");
        return json(await res.json(), res.status, origin);
      }

      if (url.pathname === "/api/stickers" && request.method === "POST") {
        if (tooLarge(request, MAX_STICKER_BYTES)) return json({ error: "Sticker image is too large (max 2 MB)." }, 413, origin);
        const fwdHeaders = new Headers();
        for (const hName of ["Content-Type", "X-Sticker-Name"]) {
          const v = request.headers.get(hName);
          if (v) fwdHeaders.set(hName, v);
        }
        const res = await stub.fetch("https://bujo/stickers", {
          method: "POST",
          headers: fwdHeaders,
          body: request.body,
        });
        return json(await res.json(), res.status, origin);
      }

      if (url.pathname.startsWith("/api/stickers/") && request.method === "DELETE") {
        if (safeDecode(url.pathname.slice("/api/stickers/".length)) == null) return json({ error: "That sticker id isn’t valid." }, 400, origin);
        const doPath = url.pathname.replace(/^\/api/, "");
        const res = await stub.fetch("https://bujo" + doPath, { method: "DELETE" });
        return json(await res.json(), res.status, origin);
      }

      return json({ error: "Not found." }, 404, origin);
    } catch (err) {
      const status = (err && err.status) || 500;
      return json({ error: (err && err.message) || "Something went wrong." }, status, origin);
    }
    } catch (err) {
      const badUrl = err instanceof URIError || /URI malformed|invalid url/i.test(String(err && err.message || ""));
      return json({ error: badUrl ? "That address isn’t valid." : "Something went wrong." }, badUrl ? 400 : 500, origin || allowedOrigin(request, env));
    }
  },
};
