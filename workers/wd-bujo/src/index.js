/* wd-bujo — Cloudflare Worker for Warren's interactive voice-driven Bullet Journal (/bujo/).
   Uses SQLite-backed Durable Object (BujoStore) for multi-device page sync,
   Workers AI (@cf/meta/llama-3.3-70b-instruct-fp8-fast) for voice/text -> structured BuJo pages,
   and Workers AI (@cf/openai/whisper) for audio transcription fallback. */

import { guard, json } from "../../lib/http.js";
import { extractJson } from "../../lib/jsontext.js";

const TEXT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const WHISPER_MODEL = "@cf/openai/whisper";
const MAX_PAGES = 250;
const THEMES = new Set(["cream", "matcha", "lavender", "peach", "midnight"]);
const WASHIS = new Set(["coral", "mint", "sunshine", "lilac", "sky", "rose"]);
const MOODS = new Set(["happy", "calm", "focused", "energized", "tired", "stressed", ""]);
const SIGNIFIERS = new Set(["task", "done", "migrated", "event", "note"]);

function str(v, max = 400) {
  return typeof v === "string" ? v.replace(/\r/g, "").slice(0, max) : "";
}

function uid(prefix = "id") {
  return prefix + "_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function cleanSection(raw) {
  if (!raw || typeof raw !== "object") return null;
  const type = ["tasks", "habits", "schedule", "gratitude", "notes"].includes(raw.type) ? raw.type : "tasks";
  const id = str(raw.id, 60) || uid("sec");
  const title = str(raw.title, 100) || (
    type === "tasks" ? "Tasks" :
    type === "habits" ? "Habit Tracker" :
    type === "schedule" ? "Time Blocks" :
    type === "gratitude" ? "Gratitude & Wins" : "Notes"
  );
  const washi = WASHIS.has(raw.washi) ? raw.washi : "coral";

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
  const svgKey = str(raw.svgKey, 32);
  if (!emoji && !svgKey) return null;
  const clamp = (n, lo, hi, d) => {
    const v = Number(n);
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  };
  return {
    id: str(raw.id, 60) || uid("stk"),
    emoji,
    svgKey,
    x: clamp(raw.x, 0.02, 0.96, 0.85),
    y: clamp(raw.y, 0.02, 0.96, 0.12),
    rot: clamp(raw.rot, -180, 180, 0),
    scale: clamp(raw.scale, 0.5, 2.2, 1),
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
  const stickers = (Array.isArray(raw.stickers) ? raw.stickers : []).slice(0, 40).map(cleanSticker).filter(Boolean);
  const strokes = (Array.isArray(raw.strokes) ? raw.strokes : []).slice(0, 400).map(cleanStroke).filter(Boolean);
  const energy = Number.isFinite(Number(raw.energy)) ? Math.min(5, Math.max(0, Math.round(Number(raw.energy)))) : 0;

  return {
    id,
    title: str(raw.title, 120) || "Untitled Spread",
    subtitle: str(raw.subtitle, 200),
    date: str(raw.date, 20) || new Date().toISOString().slice(0, 10),
    theme: THEMES.has(raw.theme) ? raw.theme : "cream",
    washiColor: WASHIS.has(raw.washiColor) ? raw.washiColor : "coral",
    mood: MOODS.has(raw.mood) ? raw.mood : "",
    energy,
    sections,
    stickers,
    strokes,
    createdAt,
    updatedAt,
  };
}

export class BujoStore {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.st = state.storage;
  }

  async readAll() {
    const [pageMap, delMap] = await Promise.all([
      this.st.list({ prefix: "page:" }),
      this.st.list({ prefix: "del:" }),
    ]);
    const pages = [...pageMap.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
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

    // Trim oldest pages if over MAX_PAGES
    const sorted = [...pagesById.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (sorted.length > MAX_PAGES) {
      const extra = sorted.splice(MAX_PAGES);
      await Promise.all(extra.map((p) => this.st.delete("page:" + p.id)));
    }

    const deleted = {};
    for (const [k, v] of deletedById.entries()) deleted[k] = v;
    return { pages: sorted, deleted, serverTime: Date.now() };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const reply = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
    try {
      if (url.pathname === "/state" && request.method === "GET") {
        return reply(await this.readAll());
      }
      if (url.pathname === "/sync" && request.method === "POST") {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") return reply({ error: "Send JSON to sync." }, 400);
        return reply(await this.sync(body));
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
  const date = str(body.date, 20) || new Date().toISOString().slice(0, 10);
  const preferredTheme = THEMES.has(body.theme) ? body.theme : "";
  const mode = body.mode === "append" ? "append" : "new";

  const systemPrompt = `You are a creative, warm, fun bullet journal designer.
Turn the user's spoken or typed note into a delightful, structured, ready-to-use interactive bullet journal spread in STRICT JSON (no markdown, no commentary).

Return one JSON object matching this schema:
{
  "title": "Short playful hand-lettered spread title (3-6 words)",
  "subtitle": "Short upbeat tagline or vibe (under 60 chars)",
  "date": "${date}",
  "theme": "cream" | "matcha" | "lavender" | "peach" | "midnight",
  "washiColor": "coral" | "mint" | "sunshine" | "lilac" | "sky" | "rose",
  "mood": "happy" | "calm" | "focused" | "energized" | "tired" | "stressed" | "",
  "energy": 0..5,
  "stickers": [
    { "emoji": "✨", "x": 0.88, "y": 0.06, "rot": 12, "scale": 1.1 },
    { "emoji": "☕", "x": 0.07, "y": 0.08, "rot": -10, "scale": 1.0 }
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
}

Rules:
- Include 2 to 4 sections that genuinely fit what the user asked for. Don't force empty sections.
- Use authentic bullet journal signifiers: "task" for to-dos, "event" for appointments/scheduled things, "note" for reminders/ideas, "done" only if the user said they already finished it.
- Pick 2-3 fun, fitting stickers placed near the margins/corners (x near 0.06-0.14 or 0.84-0.93, y near 0.05-0.25) so they don't cover text.
- If the user mentions times/appointments, include a "schedule" section.
- If the user mentions habits/routines/streaks/water/gym/reading, include a "habits" section.
- Keep it joyful, clear, and faithful to everything the user said.
${preferredTheme ? "Use theme: \"" + preferredTheme + "\"." : ""}
${mode === "append" ? "The user is adding sections to an existing spread titled \"" + str(body.existingTitle, 80) + "\". Generate 1-2 new sections that complement it." : ""}`;

  const aiRes = await env.AI.run(TEXT_MODEL, {
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt },
    ],
    max_tokens: 1600,
    temperature: 0.65,
  });

  const text = typeof aiRes === "string" ? aiRes : (aiRes && (aiRes.response || aiRes.text || JSON.stringify(aiRes))) || "";
  const parsed = extractJson(text);
  const page = cleanPage({
    ...parsed,
    id: uid("pg"),
    date: parsed && parsed.date ? parsed.date : date,
    theme: preferredTheme || (parsed && parsed.theme) || "cream",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  if (!page.sections.length) {
    page.sections.push(cleanSection({
      type: "tasks",
      title: "Today's Notes",
      washi: "coral",
      items: [{ signifier: "task", text: prompt.slice(0, 200) }],
    }));
  }
  return page;
}

async function transcribeAudio(env, request) {
  const ct = (request.headers.get("Content-Type") || "").toLowerCase();
  let bytes;
  if (ct.includes("application/json")) {
    const body = await request.json().catch(() => null);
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
  if (!bytes || bytes.length < 100) {
    const err = new Error("Audio clip was too short.");
    err.status = 400;
    throw err;
  }
  if (bytes.length > 6 * 1024 * 1024) {
    const err = new Error("Audio clip is too large (max 6 MB).");
    err.status = 413;
    throw err;
  }
  const result = await env.AI.run(WHISPER_MODEL, { audio: [...bytes] });
  const text = str(result && result.text, 2000).trim();
  return { text };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "wd-bujo", version: "1.0.0" }, 200, request.headers.get("Origin") || "*");
    }

    const g = guard(request, env);
    if (g.response) return g.response;
    const { origin } = g;

    try {
      if (url.pathname === "/api/state" && request.method === "GET") {
        const stub = env.BUJO.get(env.BUJO.idFromName("notebook"));
        const res = await stub.fetch("https://bujo/state");
        return json(await res.json(), res.status, origin);
      }

      if (url.pathname === "/api/sync" && request.method === "POST") {
        const stub = env.BUJO.get(env.BUJO.idFromName("notebook"));
        const res = await stub.fetch("https://bujo/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: await request.text(),
        });
        return json(await res.json(), res.status, origin);
      }

      if (url.pathname === "/api/generate" && request.method === "POST") {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") return json({ error: "Send JSON." }, 400, origin);
        const page = await generateSpread(env, body);
        return json({ ok: true, page }, 200, origin);
      }

      if (url.pathname === "/api/transcribe" && request.method === "POST") {
        const out = await transcribeAudio(env, request);
        return json({ ok: true, ...out }, 200, origin);
      }

      return json({ error: "Not found." }, 404, origin);
    } catch (err) {
      const status = (err && err.status) || 500;
      return json({ error: (err && err.message) || "Something went wrong." }, status, origin);
    }
  },
};
