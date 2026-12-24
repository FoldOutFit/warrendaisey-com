import { guard, json as libJson } from "../../lib/http.js";
import { isSubscription, sendPush, vapidFromEnv } from "../../lib/webpush.js";
import { prereqs } from "./prereqs.js";
import { findWatchLinks } from "./providers.js";
import { tvSearch, tvShow, tvLite, tvUpdatedSince, movieSearch, movieDetail, companySearch, companyWorks, ytId, ytOembed, ytSearch, ytSearchLink, similarity, norm, strip } from "./sources.js";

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

const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const AI_TIMEOUT_MS = 25000;

/* wd-watch: Warren's private watchlist (shows, movies, companies/franchises, YouTube).
   Unlock: Authorization: Bearer <sha256 of the assistant key> (ASSISTANT_KEY_SHA256 secret), same as the other private apps.
   State lives in one Durable Object. Its alarm (every 2 hours) checks for new episodes and releases and sends Web Push.
   No cron trigger: the account is at its free cron limit. Secrets: ASSISTANT_KEY_SHA256, VAPID_PRIVATE_KEY (never committed). */

const VISION_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
const VISION_FALLBACK = "@cf/mistralai/mistral-small-3.1-24b-instruct";
const WATCH_TTL = 7 * 864e5;
const ALARM_MS = 2 * 60 * 60 * 1000;
const hits = { identify: [], search: [] };
function limited(name, max) {
  const log = hits[name]; const now = Date.now();
  while (log.length && now - log[0] > 3600e3) log.shift();
  if (log.length >= max) return true;
  log.push(now); return false;
}
function todayET(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 864e5);
  return d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

export default {
  async fetch(request, env) {
    let origin = "";
    try {
      const url = new URL(request.url);
      if (url.pathname === "/" || url.pathname === "/health") {
        return json({ ok: true, app: "wd-watch" }, 200, "");
      }
      const g = guard(request, env);
      if (g.response) return withNosniff(g.response);
      origin = g.origin;
      const out = await route(request, env, url);
      if (out instanceof Response) {
        const parsed = await out.json().catch(() => null);
        if (!parsed || typeof parsed !== "object") return json({ error: "The watchlist store returned an unreadable reply." }, 502, origin);
        return json(parsed, out.status, origin);
      }
      return json(out, 200, origin);
    } catch (err) {
      const badUrl = err instanceof URIError || /URI malformed|invalid url/i.test(String(err && err.message || ""));
      const status = badUrl ? 400 : (err && err.status && err.status < 600 ? (err.status >= 500 ? 502 : err.status) : 500);
      return json({ error: badUrl ? "That address isn’t valid." : ((err && err.message) || "Something went wrong.") }, status, origin);
    }
  }
};

function store(env) { return env.WATCH.get(env.WATCH.idFromName("warren")); }
function bad(msg, status = 400) { const e = new Error(msg); e.status = status; return e; }
async function body(request, maxBytes = MAX_JSON_BYTES) {
  const len = Number(request.headers.get("Content-Length") || 0);
  if (Number.isFinite(len) && len > maxBytes) throw bad("That request is too large.", 413);
  const text = await request.text();
  if (text.length > maxBytes) throw bad("That request is too large.", 413);
  if (!text) throw bad("Send a JSON object.");
  let parsed;
  try { parsed = JSON.parse(text); }
  catch { throw bad("Send valid JSON."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw bad("Send a JSON object.");
  return parsed;
}

async function route(request, env, url) {
  const p = url.pathname, m = request.method;
  if (p === "/api/search" && m === "GET") {
    if (limited("search", 600)) throw bad("Too many searches this hour.", 429);
    return search(url.searchParams.get("q") || "", url.searchParams.get("kind") || "all");
  }
  if (p === "/api/show" && m === "GET") return { show: await tvShow(url.searchParams.get("id")) };
  if (p === "/api/movie" && m === "GET") return { movie: await movieDetail(url.searchParams.get("qid") || "") };
  if (p === "/api/company" && m === "GET") return { works: await companyWorks(url.searchParams.get("qid") || "") };
  if (p === "/api/prereqs" && m === "GET") return watchFirst(env, url.searchParams);
  if (p === "/api/youtube" && m === "POST") return youtube((await body(request)).q || "");
  if (p === "/api/identify" && m === "POST") {
    if (limited("identify", 80)) throw bad("That’s a lot of photos for one hour. Try again a bit later.", 429);
    return identify(env, await body(request, MAX_PHOTO_BYTES));
  }
  if (p === "/api/import-youtube-photo" && m === "POST") {
    if (limited("identify", 80)) throw bad("That’s a lot of photos for one hour. Try again a bit later.", 429);
    return importYoutubePhoto(env, await body(request, MAX_PHOTO_BYTES));
  }
  if (p === "/api/watch-links" && m === "GET") {
    return watchLinksOne(env, {
      kind: url.searchParams.get("kind") || "",
      title: url.searchParams.get("title") || "",
      year: url.searchParams.get("year") || "",
      network: url.searchParams.get("network") || "",
      url: url.searchParams.get("url") || "",
      ytId: url.searchParams.get("ytId") || "",
      fresh: url.searchParams.get("fresh") === "1"
    });
  }
  if (p === "/api/watch-links" && m === "POST") {
    return watchLinksBatch(env, await body(request));
  }
  if (p === "/api/push/key" && m === "GET") {
    const v = vapidFromEnv(env);
    if (!v) throw bad("Notifications aren’t set up on the worker yet.", 503);
    return { publicKey: v.publicKey };
  }
  // everything else is state, held by the Durable Object
  if (p.startsWith("/api/")) {
    let raw;
    if (m !== "GET" && m !== "HEAD") {
      const text = await request.text();
      if (text.length > MAX_JSON_BYTES) throw bad("That request is too large.", 413);
      if (!text) raw = "{}";
      else {
        let parsed;
        try { parsed = JSON.parse(text); }
        catch { throw bad("Send valid JSON."); }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw bad("Send a JSON object.");
        raw = JSON.stringify(parsed);
      }
    }
    const inner = new Request("https://do" + p.slice(4) + url.search, { method: m, headers: { "Content-Type": "application/json" }, body: raw });
    return store(env).fetch(inner);
  }
  throw bad("Not found.", 404);
}

const PRE_TTL = 7 * 864e5;
const preHits = [];
async function watchFirst(env, sp) {
  const qid = /^Q\d+$/.test(sp.get("qid") || "") ? sp.get("qid") : "";
  const tvmazeId = Number(sp.get("tvmaze")) || 0;
  if (!qid && !tvmazeId) throw bad("Which title?");
  const key = "pre:v1:" + (qid || "tvm:" + tvmazeId);
  const st = store(env);
  if (sp.get("fresh") !== "1") {
    const hit = await (await st.fetch(new Request("https://do/cache?key=" + encodeURIComponent(key)))).json().catch(() => null);
    if (hit && hit.value && Date.now() - hit.at < PRE_TTL) return { ...hit.value, cached: true };
  }
  const now = Date.now();
  while (preHits.length && now - preHits[0] > 3600e3) preHits.shift();
  if (preHits.length >= 40) throw bad("Lots of lookups this hour. Try again in a bit.", 429);
  preHits.push(now);
  const value = await prereqs(env, { qid, tvmazeId, imdb: sp.get("imdb") || "", title: (sp.get("title") || "").slice(0, 200), debug: sp.get("debug") === "1" });
  if (!value.unknown) {
    await st.fetch(new Request("https://do/cache", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, value }) }));
    if (!qid && value.target && value.target.qid) await st.fetch(new Request("https://do/cache", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: "pre:v1:" + value.target.qid, value }) }));
  }
  return value;
}

async function settle(promise) { try { return await promise; } catch (e) { return { error: e.message || String(e) }; } }

async function search(q, kind) {
  q = String(q).trim().slice(0, 120);
  if (!q) return { shows: [], movies: [], companies: [], videos: [] };
  const id = ytId(q);
  if (id) {
    const v = await settle(ytOembed(id));
    if (!v.error || id !== q) return { shows: [], movies: [], companies: [], videos: v.error ? [] : [v] };
  }
  const want = (k) => kind === "all" || kind === k;
  const [shows, movies, companies, videos] = await Promise.all([
    want("show") ? settle(tvSearch(q)) : [], want("movie") ? settle(movieSearch(q)) : [],
    want("company") ? settle(companySearch(q)) : [], kind === "youtube" ? settle(ytSearch(q)) : []
  ]);
  const arr = (x) => (Array.isArray(x) ? x : []);
  return { shows: arr(shows), movies: arr(movies), companies: arr(companies), videos: arr(videos).slice(0, 8), fallback: ytSearchLink(q) };
}

async function youtube(q) {
  q = String(q || "").trim().slice(0, 300);
  if (!q) throw bad("Paste a YouTube link or type the video’s title.");
  const id = ytId(q);
  if (id) {
    const v = await settle(ytOembed(id));
    if (!v.error) return { best: v, results: [v] };
    return { best: null, results: [], fallback: "https://www.youtube.com/watch?v=" + id, note: "YouTube didn’t confirm that link." };
  }
  const results = await settle(ytSearch(q));
  const list = Array.isArray(results) ? results : [];
  const ranked = rankVideos(list, q, "");
  return { best: ranked[0] || null, results: ranked.slice(0, 6), fallback: ytSearchLink(q) };
}

function rankVideos(list, title, channel) {
  return list.map((v, i) => ({ v, s: similarity(v.title, title) + (channel ? 0.35 * similarity(v.channel, channel) : 0) - i * 0.03 }))
    .sort((a, b) => b.s - a.s).map((x) => ({ ...x.v, score: Math.round(x.s * 100) / 100 }));
}

/* -------------------- photo identification -------------------- */
const ASK = "This image is a photo or screenshot of a TV show, a movie (poster, title card, streaming app page, or a TV screen) or a YouTube video thumbnail. Answer in exactly these five lines and nothing else:\n" +
  "TYPE: tv, movie, youtube or unknown\nTITLE: the title of the show, movie or video. Copy any title text exactly as printed\nYEAR: the year if it is shown, otherwise leave blank\nCHANNEL: the YouTube channel or creator name if shown, otherwise blank\nTEXT: other words you can read in the image";

async function vision(env, dataUrl) {
  const run = env.AI.run.bind(env.AI);
  const call = async (payload) => {
    try { return await withTimeout(run(VISION_MODEL, payload), AI_TIMEOUT_MS, "The photo reader took too long."); }
    catch (err) {
      if (/agree|license|5016/i.test(String(err && err.message))) { await withTimeout(run(VISION_MODEL, { prompt: "agree" }), AI_TIMEOUT_MS, "The photo reader took too long."); return withTimeout(run(VISION_MODEL, payload), AI_TIMEOUT_MS, "The photo reader took too long."); }
      throw err;
    }
  };
  let res;
  try {
    res = await call({ messages: [{ role: "user", content: [{ type: "text", text: ASK }, { type: "image_url", image_url: { url: dataUrl } }] }], max_tokens: 220, temperature: 0.1 });
  } catch (e) {
    const bin = atob(dataUrl.replace(/^data:image\/\w+;base64,/, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    res = await call({ prompt: ASK, image: Array.from(bytes), max_tokens: 220, temperature: 0.1 });
  }
  const text = typeof res === "string" ? res : (res && (res.response || res.description || (res.result && res.result.response))) || "";
  return parseReading(String(text));
}
function parseReading(text) {
  const line = (k) => { const m = text.match(new RegExp("^\\W*" + k + "\\W*:\\s*(.*)$", "im")); return m ? m[1].replace(/\*+/g, "").replace(/^["'“”]+|["'“”.]+$/g, "").trim() : ""; };
  let type = line("TYPE").toLowerCase();
  type = /you ?tube/.test(type) ? "youtube" : /tv|show|series/.test(type) ? "tv" : /movie|film/.test(type) ? "movie" : "unknown";
  let title = line("TITLE");
  if (/^(unknown|none|n\/a|not (shown|visible)|blank)$/i.test(title)) title = "";
  const year = (line("YEAR").match(/\b(19|20)\d\d\b/) || [""])[0];
  let channel = line("CHANNEL"); if (/^(unknown|none|n\/a|blank|not shown)/i.test(channel)) channel = "";
  return { type, title: title.slice(0, 140), year, channel: channel.slice(0, 80), text: line("TEXT").slice(0, 240), raw: text.slice(0, 600) };
}

function rankTitles(list, title, year, kindBonus) {
  return list.map((c, i) => ({ c, s: similarity(c.title, title) + (year && c.year === year ? 0.2 : 0) + (kindBonus || 0) - i * 0.04 }));
}

async function identify(env, input) {
  const image = String(input.image || "");
  const hint = String(input.hint || "").trim().slice(0, 200);
  const mode = input.mode === "youtube" ? "youtube" : "auto";
  if (!image && !hint) throw bad("Send a photo or a name.");
  if (image && (!/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > 2_800_000)) throw bad("That photo is too large or not an image. Try a smaller one.");
  let reading = { type: mode === "youtube" ? "youtube" : "unknown", title: "", year: "", channel: "", text: "" };
  if (image) {
    try { reading = await vision(env, image); }
    catch (e) { reading.error = "The photo reader didn’t answer (" + (e.message || "error") + ")."; }
    if (mode === "youtube") reading.type = "youtube";
  }
  const linkId = ytId(hint);
  if (linkId) {
    const v = await settle(ytOembed(linkId));
    return { reading, best: v.error ? null : v, alternatives: [], kind: "youtube" };
  }
  const name = hint || reading.title;
  if (!name) return { reading, best: null, alternatives: [], note: "I couldn’t read a title in that photo. Type the name and I’ll find it." };

  if (reading.type === "youtube") {
    const list = await settle(ytSearch([name, reading.channel].filter(Boolean).join(" ")));
    const ranked = rankVideos(Array.isArray(list) ? list : [], name, reading.channel);
    return { reading, best: ranked[0] || null, alternatives: ranked.slice(1, 6), kind: "youtube", fallback: ytSearchLink(name) };
  }
  const [shows, movies] = await Promise.all([settle(tvSearch(name)), settle(movieSearch(name))]);
  const sh = Array.isArray(shows) ? shows : [], mv = Array.isArray(movies) ? movies : [];
  const all = [
    ...rankTitles(sh, name, reading.year, reading.type === "tv" ? 0.3 : reading.type === "movie" ? -0.1 : 0),
    ...rankTitles(mv, name, reading.year, reading.type === "movie" ? 0.3 : reading.type === "tv" ? -0.1 : 0)
  ].sort((a, b) => b.s - a.s);
  const best = all[0] && all[0].s >= 0.45 ? { ...all[0].c, score: Math.round(all[0].s * 100) / 100 } : null;
  const alternatives = all.slice(best ? 1 : 0, 7).map((x) => ({ ...x.c, score: Math.round(x.s * 100) / 100 }));
  return { reading, best, alternatives, kind: best ? best.kind : "" };
}


/* -------------------- where-to-watch links -------------------- */
async function watchLinksOne(env, q) {
  const kind = String(q.kind || "").trim();
  const title = String(q.title || "").trim().slice(0, 160);
  const year = String(q.year || "").trim().slice(0, 10);
  if (kind === "youtube") {
    const res = await findWatchLinks(env, q);
    return { ...res, cached: false };
  }
  if (!title || (kind !== "movie" && kind !== "show")) return { source: "none", links: [] };
  const key = "watch:v1:" + kind + ":" + norm(title) + (year ? ":" + year : "");
  const st = store(env);
  if (!q.fresh) {
    const hit = await (await st.fetch(new Request("https://do/cache?key=" + encodeURIComponent(key)))).json().catch(() => null);
    if (hit && hit.value && Array.isArray(hit.value.links) && hit.value.links.length && Date.now() - hit.at < WATCH_TTL) {
      return { ...hit.value, cached: true };
    }
  }
  const value = await findWatchLinks(env, { kind, title, year, network: q.network || "", url: q.url || "", ytId: q.ytId || "" });
  if (value && Array.isArray(value.links) && value.links.length) {
    await st.fetch(new Request("https://do/cache", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value })
    }));
  }
  return value;
}

async function watchLinksBatch(env, input) {
  const list = Array.isArray(input && input.items) ? input.items.slice(0, 10) : [];
  const results = {};
  for (let i = 0; i < list.length; i += 4) {
    const chunk = list.slice(i, i + 4);
    await Promise.all(chunk.map(async (it) => {
      if (!it || !it.id) return;
      try {
        results[it.id] = await watchLinksOne(env, it);
      } catch (e) {
        results[it.id] = { source: "error", links: [] };
      }
    }));
  }
  return { results };
}

/* -------------------- multi-YouTube photo import -------------------- */
const YT_MULTI_ASK = "You are reading a photo or screenshot showing one or more YouTube videos (for example a YouTube feed, Watch Later list, playlist, search results, TV screen, or desktop browser grid).\n" +
  "Extract EVERY distinct YouTube video visible in the image, in reading order (top to bottom, left to right).\n" +
  "Return ONLY a valid JSON array of objects, with no markdown fences and no extra text:\n" +
  '[{"title":"exact video title","channel":"channel name if visible or empty string","duration":"video length like 12:34 if visible or empty string"}]\n' +
  "Rules:\n" +
  "- Include EVERY video visible, not just the first one.\n" +
  "- Each video row/card is ONE entry. Use the video’s main title printed below or beside the thumbnail — NEVER create a separate entry for big banner text drawn inside the thumbnail graphic.\n" +
  "- Copy each video title accurately as printed. Do not put view counts, upload dates, or durations inside the title.\n" +
  "- Ignore UI navigation labels (Home, Shorts, Subscriptions, Watch Later, Library, Search) and Sponsored/Ad items.\n" +
  "- If no YouTube videos are visible, return [].";

function shortHash(s) {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(36) + s.length.toString(36);
}

function parseYoutubeList(text) {
  const cleaned = String(text || "").replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  let arr = null;
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start >= 0 && end > start) {
    try { arr = JSON.parse(cleaned.slice(start, end + 1)); } catch (e) {}
  }
  if (!Array.isArray(arr)) {
    // Recover complete JSON objects even if truncated
    const objs = cleaned.match(/\{[^{}]*"title"\s*:\s*"[^"]+"[^{}]*\}/g);
    if (objs && objs.length) {
      arr = [];
      for (const o of objs) { try { arr.push(JSON.parse(o)); } catch (e) {} }
    }
  }
  if (!Array.isArray(arr)) return [];
  const IGNORE = /^(home|shorts|subscriptions|library|you|history|watch later|liked videos|youtube|search|explore|trending|sponsored|ad)$/i;
  const seen = new Set();
  const out = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== "object") continue;
    const title = String(raw.title || "").replace(/\s+/g, " ").trim().slice(0, 180);
    if (!title || title.length < 2 || IGNORE.test(title)) continue;
    const key = norm(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    let channel = String(raw.channel || "").replace(/\s+/g, " ").trim().slice(0, 100);
    if (/^(unknown|none|n\/a|not visible|empty)$/i.test(channel)) channel = "";
    let duration = String(raw.duration || raw.length || "").trim().slice(0, 20);
    if (!/^\d{1,2}:\d{2}(:\d{2})?$/.test(duration)) duration = "";
    out.push({ title, channel, duration });
    if (out.length >= 25) break;
  }
  // Remove thumbnail-overlay duplicates (short title with no channel that is contained in a longer extracted title)
  const filtered = out.filter((item, i) => {
    if (item.channel) return true;
    const nk = norm(item.title);
    if (nk.split(" ").length > 3) return true;
    return !out.some((other, j) => j !== i && norm(other.title).length > nk.length && norm(other.title).includes(nk));
  });
  return filtered.length ? filtered : out;
}

async function runVisionMulti(env, dataUrl, model) {
  const run = env.AI.run.bind(env.AI);
  const call = async (payload) => {
    try { return await withTimeout(run(model, payload), AI_TIMEOUT_MS, "The photo reader took too long."); }
    catch (err) {
      if (/agree|license|5016/i.test(String(err && err.message))) { await withTimeout(run(model, { prompt: "agree" }), AI_TIMEOUT_MS, "The photo reader took too long."); return withTimeout(run(model, payload), AI_TIMEOUT_MS, "The photo reader took too long."); }
      throw err;
    }
  };
  let res;
  try {
    res = await call({
      messages: [{ role: "user", content: [{ type: "text", text: YT_MULTI_ASK }, { type: "image_url", image_url: { url: dataUrl } }] }],
      max_tokens: 1200,
      temperature: 0.1
    });
  } catch (e) {
    const bin = atob(dataUrl.replace(/^data:image\/\w+;base64,/, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    res = await call({ prompt: YT_MULTI_ASK, image: Array.from(bytes), max_tokens: 1200, temperature: 0.1 });
  }
  const text = typeof res === "string" ? res : (res && (res.response || res.description || (res.result && res.result.response))) || "";
  return String(text);
}

async function importYoutubePhoto(env, input) {
  const image = String((input && input.image) || "");
  if (!image) throw bad("Send a photo or screenshot showing YouTube videos.");
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > 3_600_000) {
    throw bad("That photo is too large or not an image. Try a smaller one.");
  }
  let rawText = "";
  let modelUsed = VISION_MODEL;
  let extracted = [];
  try {
    rawText = await runVisionMulti(env, image, VISION_MODEL);
    extracted = parseYoutubeList(rawText);
  } catch (e) {
    rawText = "";
  }
  if (!extracted.length) {
    try {
      modelUsed = VISION_FALLBACK;
      rawText = await runVisionMulti(env, image, VISION_FALLBACK);
      extracted = parseYoutubeList(rawText);
    } catch (e) {
      if (!extracted.length) throw bad("Couldn’t read YouTube videos from that photo (" + (e.message || "vision error") + ").", 502);
    }
  }
  if (!extracted.length) {
    return { videos: [], count: 0, model: modelUsed, note: "No YouTube videos were detected in that photo." };
  }

  // Resolve each extracted video against YouTube search in parallel batches of 6
  const videos = [];
  for (let i = 0; i < extracted.length; i += 6) {
    const batch = extracted.slice(i, i + 6);
    const resolved = await Promise.all(batch.map(async (v) => {
      const q = [v.title, v.channel].filter(Boolean).join(" ");
      const searchUrl = ytSearchLink(q);
      try {
        const list = await settle(ytSearch(q));
        const ranked = rankVideos(Array.isArray(list) ? list : [], v.title, v.channel);
        const top = ranked[0];
        if (top && top.score >= 0.42) {
          return {
            ...top,
            channel: top.channel || v.channel,
            length: top.length || v.duration,
            resolved: true,
            extractedTitle: v.title,
            watchLinks: [{ name: "YouTube", slug: "youtube", url: top.url, type: "stream" }]
          };
        }
      } catch (e) {}
      const fallbackId = "yt:s:" + shortHash(norm(q || v.title));
      return {
        kind: "youtube",
        id: fallbackId,
        title: v.title,
        channel: v.channel || "",
        channelUrl: "",
        length: v.duration || "",
        image: "",
        url: searchUrl,
        resolved: false,
        extractedTitle: v.title,
        watchLinks: [{ name: "YouTube", slug: "youtube", url: searchUrl, type: "stream" }]
      };
    }));
    videos.push(...resolved);
  }
  // Deduplicate by resolved id
  const seenIds = new Set();
  const unique = videos.filter((v) => (seenIds.has(v.id) ? false : (seenIds.add(v.id), true)));
  return { videos: unique, count: unique.length, model: modelUsed };
}

/* ==================== Durable Object: all of Warren’s list ==================== */
const DEFAULT_FOLDERS = [
  { id: "family", name: "Watch with family", emoji: "👨‍👩‍👧" },
  { id: "husband", name: "Watch with husband", emoji: "💛" }
];
const KINDS = ["show", "movie", "company", "youtube"];
function clean(v, max) { return typeof v === "string" ? v.slice(0, max || 400) : ""; }
function cleanItem(it) {
  if (!it || !KINDS.includes(it.kind) || typeof it.id !== "string" || it.id.length > 80) return null;
  const out = {
    id: it.id, kind: it.kind, title: clean(it.title, 200), year: clean(it.year, 10), image: /^https?:\/\//i.test(it.image || "") ? clean(it.image, 600) : "", url: /^https?:\/\//i.test(it.url || "") ? clean(it.url, 600) : "",
    desc: clean(it.desc, 500), tagline: clean(it.tagline, 200), network: clean(it.network, 80), status: clean(it.status, 40),
    channel: clean(it.channel, 120), channelUrl: /^https?:\/\//i.test(it.channelUrl || "") ? clean(it.channelUrl, 300) : "", length: clean(it.length, 20),
    tvmazeId: Number(it.tvmazeId) || undefined, qid: /^Q\d+$/.test(it.qid || "") ? it.qid : undefined, ytId: /^[\w-]{11}$/.test(it.ytId || "") ? it.ytId : undefined,
    added: Number(it.added) || Date.now(), source: clean(it.source, 20),
    watched: !!it.watched, watchedAt: Number(it.watchedAt) || undefined,
    watchedEps: Array.isArray(it.watchedEps) ? it.watchedEps.filter((n) => Number.isInteger(n)).slice(0, 5000) : undefined,
    folders: Array.isArray(it.folders) ? it.folders.filter((f) => typeof f === "string").slice(0, 30) : [],
    notify: it.notify !== false, release: clean(it.release, 10), minutes: Number(it.minutes) || undefined,
    next: it.next || undefined, prev: it.prev || undefined, aired: Number(it.aired) || undefined, doneCount: Number.isFinite(Number(it.doneCount)) ? Number(it.doneCount) : undefined, nextUp: it.nextUp || null,
    lastEpId: it.lastEpId, lastChecked: it.lastChecked, releaseAlerted: it.releaseAlerted, favorite: !!it.favorite,
    works: Array.isArray(it.works) ? it.works.slice(0, 40) : undefined,
    watchLinks: Array.isArray(it.watchLinks) ? it.watchLinks.filter((l) => l && typeof l.name === "string" && typeof l.url === "string" && /^https?:\/\//i.test(l.url)).slice(0, 8)
      .map((l) => ({ name: clean(l.name, 40), slug: clean(l.slug, 24), url: clean(l.url, 600), type: clean(l.type, 16) || "stream" })) : undefined,
    watchLinksAt: Number(it.watchLinksAt) || undefined,
    syncedAt: Number(it.syncedAt) || undefined
  };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

export class WatchStore {
  constructor(state, env) { this.state = state; this.env = env; this.st = state.storage; }

  async items() { const m = await this.st.list({ prefix: "item:" }); return [...m.values()]; }
  async getItem(id) { return this.st.get("item:" + id); }
  async putItem(it) { await this.st.put("item:" + it.id, it); }
  async meta(key, dflt) { const v = await this.st.get(key); return v === undefined ? dflt : v; }

  async ensureAlarm() {
    const at = await this.st.getAlarm();
    if (!at || at < Date.now() - 60e3) await this.st.setAlarm(Date.now() + (at ? 5e3 : 60e3));
  }

  async fetch(request) {
    const url = new URL(request.url); const p = url.pathname, m = request.method;
    const reply = (data, status) => new Response(JSON.stringify(data), { status: status || 200, headers: { "Content-Type": "application/json" } });
    try {
      await this.ensureAlarm();
      let b = {};
      if (m !== "GET") {
        const text = await request.text();
        if (text.length > MAX_JSON_BYTES) return reply({ error: "That request is too large." }, 413);
        if (text) {
          try { b = JSON.parse(text); }
          catch { return reply({ error: "Send valid JSON." }, 400); }
          if (!b || typeof b !== "object" || Array.isArray(b)) return reply({ error: "Send a JSON object." }, 400);
        }
      }
      if (p === "/state" && m === "GET") return reply(await this.stateOut());
      if (p === "/item" && m === "PUT") {
        const list = Array.isArray(b.items) ? b.items : [b.item];
        const saved = [];
        for (const raw of list.slice(0, 50)) {
          const it = cleanItem(raw); if (!it) continue;
          const old = await this.getItem(it.id);
          if (old) {
            for (const k of ["lastEpId", "lastChecked", "releaseAlerted", "works", "release", "minutes", "next", "prev", "status", "image", "network", "watchLinks", "watchLinksAt"]) if ((it[k] === undefined || it[k] === "") && old[k] !== undefined) it[k] = old[k];
            if (old.next && it.next && old.lastChecked && (!it.next.id || it.next.id !== old.next.id) && (old.lastChecked > (raw.syncedAt || it.syncedAt || 0))) it.next = old.next;
            it.added = old.added || it.added;
          }
          await this.putItem(it); saved.push(it);
        }
        if (!saved.length) return reply({ error: "Nothing to save." }, 400);
        return reply({ ok: true, items: saved });
      }
      if (p === "/item" && m === "DELETE") {
        const id = url.searchParams.get("id") || b.id || "";
        await this.st.delete("item:" + id);
        const up = await this.meta("upcoming", []); await this.st.put("upcoming", up.filter((u) => u.itemId !== id));
        return reply({ ok: true });
      }
      if (p === "/folders" && m === "PUT") {
        const f = (Array.isArray(b.folders) ? b.folders : []).filter((x) => x && typeof x.id === "string" && typeof x.name === "string").slice(0, 40)
          .map((x) => ({ id: x.id.slice(0, 40), name: x.name.slice(0, 60), emoji: clean(x.emoji, 16) }));
        await this.st.put("folders", f); return reply({ ok: true, folders: f });
      }
      if (p === "/prefs" && m === "PUT") { const prefs = { notify: b.prefs && b.prefs.notify !== false, episodes: !(b.prefs && b.prefs.episodes === false), releases: !(b.prefs && b.prefs.releases === false) }; await this.st.put("prefs", prefs); return reply({ ok: true, prefs }); }
      if (p === "/cache" && m === "GET") { const k = url.searchParams.get("key") || ""; return reply(k.startsWith("pre:") || k.startsWith("watch:") ? (await this.st.get("cache:" + k)) || {} : {}); }
      if (p === "/cache" && m === "PUT") { if (typeof b.key === "string" && (b.key.startsWith("pre:") || b.key.startsWith("watch:")) && b.value) await this.st.put("cache:" + b.key, { at: Date.now(), value: b.value }); return reply({ ok: true }); }
      if (p === "/alerts" && m === "DELETE") { await this.st.put("alerts", []); return reply({ ok: true }); }
      if (p === "/alerts/read" && m === "POST") { const a = await this.meta("alerts", []); a.forEach((x) => { x.read = true; }); await this.st.put("alerts", a); return reply({ ok: true }); }
      if (p === "/push" && m === "POST") {
        if (!isSubscription(b.subscription)) return reply({ error: "That is not a push subscription." }, 400);
        const subs = (await this.meta("push-subs", [])).filter((s) => s.endpoint !== b.subscription.endpoint);
        subs.push({ endpoint: b.subscription.endpoint, keys: b.subscription.keys, added: Date.now(), label: clean(b.label, 60) });
        await this.st.put("push-subs", subs.slice(-10)); return reply({ ok: true, devices: subs.length });
      }
      if (p === "/push" && m === "DELETE") { const subs = (await this.meta("push-subs", [])).filter((s) => s.endpoint !== b.endpoint); await this.st.put("push-subs", subs); return reply({ ok: true, devices: subs.length }); }
      if (p === "/push/test" && m === "POST") { const r = await this.push([{ title: "Watchlist notifications are on", body: "You’ll get new episodes and releases here.", url: "/watch/" }], true); return reply(r); }
      if (p === "/check" && m === "POST") { const r = await this.check(true); return reply(r); }
      return reply({ error: "Not found." }, 404);
    } catch (err) {
      return reply({ error: (err && err.message) || "Store error." }, 500);
    }
  }

  async stateOut() {
    const [items, folders, prefs, alerts, upcoming, subs, meta] = await Promise.all([
      this.items(), this.meta("folders", DEFAULT_FOLDERS), this.meta("prefs", { notify: true, episodes: true, releases: true }),
      this.meta("alerts", []), this.meta("upcoming", []), this.meta("push-subs", []), this.meta("meta", {})
    ]);
    return { items, folders, prefs, alerts: alerts.slice(0, 80), upcoming, devices: subs.length, lastCheck: meta.lastCheck || 0, nextCheck: await this.st.getAlarm() };
  }

  async alarm() {
    try { await this.check(false); }
    finally { await this.st.setAlarm(Date.now() + ALARM_MS); }
  }

  async check(manual) {
    const now = Date.now(), today = todayET();
    const items = await this.items();
    const alerts = [];
    const add = (it, type, title, body, date) => alerts.push({ id: it.id + ":" + type + ":" + (date || today), itemId: it.id, type, title, body, at: now, image: it.image || "", notify: it.notify !== false });
    let budget = 40; // subrequests left for this run (free plan allows 50)
    let updated = {};
    const shows = items.filter((i) => i.kind === "show" && i.tvmazeId);
    if (shows.length) { try { updated = await tvUpdatedSince("day"); budget -= 1; } catch (e) { updated = {}; } }
    const stale = (it) => !it.lastChecked || (updated[it.tvmazeId] && updated[it.tvmazeId] * 1000 > it.lastChecked) || (it.next && Date.parse(it.next.at || it.next.date) < now) || now - it.lastChecked > 3 * 864e5 || manual;
    for (const it of shows.filter(stale).sort((a, b) => (a.lastChecked || 0) - (b.lastChecked || 0))) {
      if (budget <= 12) break;
      budget -= 1;
      try {
        const s = await tvLite(it.tvmazeId);
        it.next = s.next; it.status = s.status || it.status; if (!it.image && s.image) it.image = s.image;
        if (s.prev) {
          if (it.lastEpId === undefined) it.lastEpId = s.prev.id;
          else if (s.prev.id !== it.lastEpId) {
            const aired = Date.parse(s.prev.at || s.prev.date);
            if (aired > now - 7 * 864e5) add(it, "episode", "New episode: " + it.title, "S" + s.prev.s + " E" + s.prev.n + (s.prev.name ? " · " + s.prev.name : "") + " is out.", s.prev.date);
            it.lastEpId = s.prev.id;
          }
          it.prev = s.prev;
        } else if (it.lastEpId === undefined) it.lastEpId = null;
        it.lastChecked = now;
        await this.putItem(it);
      } catch (e) { /* try again next run */ }
    }
    for (const it of items.filter((i) => i.kind === "movie")) {
      if (it.qid && !it.release && budget > 8 && (!it.lastChecked || now - it.lastChecked > 7 * 864e5 || manual)) {
        budget -= 1;
        try { const d = await movieDetail(it.qid); if (d) { it.release = d.release; it.minutes = d.minutes || it.minutes; } it.lastChecked = now; await this.putItem(it); } catch (e) {}
      }
      if (it.release === today && !it.releaseAlerted) { add(it, "release", "Out today: " + it.title, "The movie on your list comes out today.", today); it.releaseAlerted = true; await this.putItem(it); }
    }
    const companies = items.filter((i) => i.kind === "company" && i.qid).sort((a, b) => (a.lastChecked || 0) - (b.lastChecked || 0));
    for (const it of companies) {
      if (budget <= 3) break;
      if (!manual && it.lastChecked && now - it.lastChecked < 12 * 3600e3) continue;
      budget -= 2;
      try {
        const works = await companyWorks(it.qid);
        const known = new Set(await this.meta("known:" + it.qid, []));
        const first = known.size === 0;
        const recentCut = todayET(-120);
        let n = 0;
        for (const w of works) {
          if (!known.has(w.qid) && !first && (!w.date || w.date >= recentCut) && n < 5) {
            add(it, "new-work", "New from " + it.title + ": " + w.title, w.date ? (w.date > today ? "Coming " + w.date : "Released " + w.date) : "Just announced.", w.qid); n += 1;
          }
          if (w.date === today) add(it, "release", "Out today from " + it.title, w.title + (w.tv ? " (series)" : "") + " comes out today.", w.qid);
          known.add(w.qid);
        }
        await this.st.put("known:" + it.qid, [...known].slice(-3000));
        it.works = works.filter((w) => w.date >= todayET(-365) || !w.date).slice(0, 40);
        it.lastChecked = now;
        await this.putItem(it);
      } catch (e) {}
    }
    // upcoming feed
    const all = await this.items();
    const up = [];
    const horizon = todayET(400);
    for (const it of all) {
      if (it.kind === "show" && it.next && it.next.date >= today) up.push({ date: it.next.date, at: it.next.at, itemId: it.id, title: it.title, sub: "S" + it.next.s + " E" + it.next.n + (it.next.name ? " · " + it.next.name : ""), kind: "episode", image: it.image });
      if (it.kind === "movie" && it.release && it.release >= today && it.release <= horizon) up.push({ date: it.release, itemId: it.id, title: it.title, sub: "In theaters / streaming", kind: "movie", image: it.image });
      if (it.kind === "company") for (const w of it.works || []) if (w.date && w.date >= today) up.push({ date: w.date, itemId: it.id, title: w.title, sub: "From " + it.title + (w.tv ? " · series" : ""), kind: "work", image: w.image || "", qid: w.qid, article: w.article || "" });
    }
    up.sort((a, b) => a.date.localeCompare(b.date));
    await this.st.put("upcoming", up.slice(0, 150));
    // alerts log (dedup)
    const log = await this.meta("alerts", []);
    const seen = new Set(log.map((a) => a.id));
    const fresh = alerts.filter((a) => !seen.has(a.id));
    if (fresh.length) await this.st.put("alerts", fresh.concat(log).slice(0, 200));
    const meta = await this.meta("meta", {}); meta.lastCheck = now; await this.st.put("meta", meta);
    let pushed = null;
    const prefs = await this.meta("prefs", { notify: true, episodes: true, releases: true });
    const toPush = fresh.filter((a) => a.notify && (a.type === "episode" ? prefs.episodes !== false : prefs.releases !== false));
    if (prefs.notify !== false && toPush.length) pushed = await this.push(toPush.map((a) => ({ title: a.title, body: a.body, url: "/watch/#item=" + encodeURIComponent(a.itemId), tag: a.id })));
    return { ok: true, checked: { shows: shows.length, companies: companies.length }, newAlerts: fresh.length, pushed, upcoming: up.length };
  }

  async push(messages, test) {
    const vapid = vapidFromEnv(this.env);
    if (!vapid) return { error: "Notifications aren’t set up on the worker yet." };
    let subs = await this.meta("push-subs", []);
    if (!subs.length) return { ok: true, sent: 0, devices: 0 };
    const list = messages.length > 3 ? [{ title: messages.length + " updates on your watchlist", body: messages.slice(0, 4).map((x) => x.title).join(" · "), url: "/watch/#alerts", tag: "watch-batch" }] : messages;
    let sent = 0; const keep = [];
    for (const s of subs) {
      let gone = false;
      for (const msg of list) {
        try {
          const res = await sendPush(s, JSON.stringify(msg), vapid);
          await res.body?.cancel();
          if (res.status === 404 || res.status === 410) { gone = true; break; }
          if (res.ok) sent += 1;
        } catch (e) {}
      }
      if (!gone) keep.push(s);
    }
    if (keep.length !== subs.length) await this.st.put("push-subs", keep);
    return { ok: true, sent, devices: keep.length };
  }
}
