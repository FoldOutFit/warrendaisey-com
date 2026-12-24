import { allowedOrigin, guard, json as libJson } from "../../lib/http.js";

function json(data, status, origin) {
  const res = libJson(data, status, origin);
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}
import { extractJson } from "../../lib/jsontext.js";
import { parseFeed } from "../../lib/rss.js";
import { knownUrls, mergeFeed } from "./merge.js";
import seed from "../../../ai/seed.json" with { type: "json" };
import catalog from "../../../ai/catalog.json" with { type: "json" };

const FEEDS = [
  { name: "TechCrunch", url: "https://techcrunch.com/category/artificial-intelligence/feed/" },
  { name: "The Verge", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml" },
  { name: "OpenAI", url: "https://openai.com/news/rss.xml" },
  { name: "Google AI", url: "https://blog.google/innovation-and-ai/technology/ai/rss/" },
  { name: "DeepMind", url: "https://deepmind.google/blog/rss.xml" },
  { name: "Simon Willison", url: "https://simonwillison.net/atom/everything/" }
];

const MODEL = "@cf/meta/llama-3.2-3b-instruct";
const FALLBACK = "@cf/meta/llama-3.1-8b-instruct-fast";
const COOLDOWN_MS = 6 * 60 * 60 * 1000;

function freshEnough(item) {
  const ms = Date.parse(item.date || "");
  if (!Number.isFinite(ms)) return true;
  return Date.now() - ms < 14 * 24 * 60 * 60 * 1000;
}

async function gather(skip) {
  const found = [];
  const errors = [];
  await Promise.all(FEEDS.map(async (feed) => {
    try {
      const res = await fetch(feed.url, {
        headers: { "User-Agent": "wd-ai-news/1.0 (https://warrendaisey.com)" },
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) {
        errors.push(feed.name + " " + res.status);
        return;
      }
      const xml = await res.text();
      for (const item of parseFeed(xml, feed.name)) {
        if (!freshEnough(item) || skip.has(item.url)) continue;
        found.push(item);
      }
    } catch (err) {
      errors.push(feed.name + " failed");
    }
  }));
  found.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return { items: found.slice(0, 24), errors };
}

function fileItem(raw, sourceItem) {
  const category = raw.category === "tool" ? "tools" : raw.category;
  if (!["new", "major", "tools", "research"].includes(category)) return null;
  return {
    bucket: category,
    item: {
      id: sourceItem.url,
      title: sourceItem.title,
      summary: String(raw.summary || sourceItem.summary || "").slice(0, 600),
      source: sourceItem.source,
      url: sourceItem.url,
      date: (sourceItem.date || "").slice(0, 10),
      why: String(raw.why || "").slice(0, 240),
      domain: String(raw.domain || "").slice(0, 40)
    }
  };
}

async function classify(env, items) {
  const packed = items.map((item, index) => ({
    n: index,
    title: item.title,
    source: item.source,
    date: item.date,
    summary: item.summary.slice(0, 280)
  }));
  const system = [
    "File each AI news item. Return a JSON array only.",
    "Each element is {n, category, summary, why, domain}.",
    "category is one of new, major, tool, research, skip.",
    "new = a model or product that newly launched.",
    "major = a massive change to an AI people already use, such as a new flagship or a new default model. Minor features, price tests, and access rollouts are skip.",
    "tool = a standout app that does something a normal chatbot does not. Prefer tools across coding, image, voice, music, 3D, games, agents, productivity, and research, not only video.",
    "A tool counts when it is different: video written as React code, a long video cut into posts, a voice agent, a song, an editable 3D scene, a paper reader that cites, a coding agent in the repo.",
    "research = a notable paper, open-weight release, or safety result.",
    "skip = opinion, funding, hiring, small product tweaks, or anything uncertain.",
    "domain is one short word: Coding, Image, Voice, Music, 3D, Video, Games, Agents, Productivity, Research, Social, or Models.",
    "summary is two short sentences: what it does, then what it does that a normal chatbot does not.",
    "why is one sentence on why it is different. Stay inside the facts of that item.",
    "Do not invent prices, dates, scores, or features. If the item does not say a price, leave price out."
  ].join(" ");
  let last = "Workers AI did not classify the feed.";
  for (const model of [MODEL, FALLBACK]) {
    try {
      const result = await env.AI.run(model, {
        messages: [
          { role: "system", content: system },
          { role: "user", content: JSON.stringify(packed) }
        ],
        max_tokens: 1800,
        temperature: 0
      });
      const reply = result.response || result.result || "";
      const rows = extractJson(reply);
      const list = Array.isArray(rows) ? rows : [];
      const grouped = { new: [], major: [], tools: [], research: [] };
      for (const row of list) {
        const item = items[row.n];
        const filed = item ? fileItem(row, item) : null;
        if (filed) grouped[filed.bucket].push(filed.item);
      }
      return grouped;
    } catch (err) {
      last = err.message || last;
    }
  }
  throw new Error(last);
}

async function current(env) {
  if (!env.NEWS) return seed;
  const saved = await env.NEWS.get("feed", "json");
  return saved && saved.categories ? saved : seed;
}

async function refresh(env) {
  if (!env.NEWS) throw new Error("Create the NEWS KV namespace and set its id in wrangler.jsonc.");
  if (!env.AI) throw new Error("Workers AI is not bound on wd-ai-news.");
  const meta = await env.NEWS.get("meta", "json") || {};
  const previousAt = Date.parse(meta.updated_at || 0);
  if (Number.isFinite(previousAt) && Date.now() - previousAt < COOLDOWN_MS) {
    return { skipped: true, feed: await current(env) };
  }
  const previous = await current(env);
  const { items, errors } = await gather(knownUrls(previous));
  const additions = items.length ? await classify(env, items) : { new: [], major: [], tools: [], research: [] };
  const feed = mergeFeed(previous, additions, new Date().toISOString());
  await env.NEWS.put("feed", JSON.stringify(feed));
  await env.NEWS.put("meta", JSON.stringify({
    updated_at: feed.updated_at,
    considered: items.length,
    errors
  }));
  return { skipped: false, feed, considered: items.length, errors };
}

function replyText(result) {
  if (!result) return "";
  if (typeof result === "string") return result;
  const reply = result.response || result.result || result.text || "";
  return typeof reply === "string" ? reply : JSON.stringify(reply);
}

async function modelText(env, system, user) {
  if (!env.AI) throw new Error("Workers AI is not bound on wd-ai-news.");
  let last = "Workers AI did not answer.";
  for (const model of ["@cf/meta/llama-3.2-3b-instruct", "@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.2-3b-instruct"]) {
    try {
      const result = await env.AI.run(model, {
        messages: [
          { role: "system", content: system },
          { role: "user", content: user }
        ],
        max_tokens: 700,
        temperature: 0.2
      });
      const text = replyText(result).trim();
      if (text) return text;
    } catch (err) {
      last = err.message || last;
    }
  }
  throw new Error(last);
}

async function chat(env, request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 20000) return { error: "That question is too long.", status: 413 };
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "Ask a short question.", status: 400 };
  const question = typeof input.question === "string" ? input.question.trim() : "";
  if (question.length < 2 || question.length > 500) return { error: "Ask a short question.", status: 400 };
  const feed = await current(env);
  const lines = [];
  for (const key of Object.keys(feed.categories || {})) {
    for (const item of (feed.categories[key] || []).slice(0, 6)) {
      lines.push(key + ": " + item.title + " — " + item.summary);
    }
  }
  for (const tool of catalog.tools || []) {
    lines.push("tool " + tool.name + " [" + tool.features.join(", ") + "]: " + tool.summary +
      (tool.different ? " Different: " + tool.different : "") +
      " Price: " + (tool.price || "not listed") + " " + (tool.price_note || ""));
  }
  const answer = await modelText(env, [
    "You answer Warren’s questions about the AI notes below.",
    "Use only those notes. Prefer what a tool does that a normal chatbot does not.",
    "If a price is not in the notes, say you don’t have it.",
    "Do not invent prices, dates, or features. Plain sentences. Two short paragraphs at most."
  ].join(" "), "Notes:\n" + lines.join("\n").slice(0, 14000) + "\n\nQuestion: " + question);
  return { answer };
}

export default {
  async fetch(request, env) {
    let origin = allowedOrigin(request, env);
    try {
      const url = new URL(request.url);
      if (url.pathname === "/health") return json({ ok: true, service: "wd-ai-news" }, 200, origin);
      const gated = guard(request, env);
      if (gated.response) {
        const res = gated.response;
        res.headers.set("X-Content-Type-Options", "nosniff");
        return res;
      }
      origin = gated.origin;
      if (url.pathname === "/api/feed" && request.method === "GET") {
        const feed = await current(env);
        return json(feed, 200, origin);
      }
      if (url.pathname === "/api/chat" && request.method === "POST") {
        const result = await chat(env, request);
        return json(result, result.status || 200, origin);
      }
      if (url.pathname === "/api/refresh" && request.method === "POST") {
        const result = await refresh(env);
        return json({ ok: true, skipped: result.skipped, updated_at: result.feed.updated_at, considered: result.considered || 0, errors: result.errors || [] }, 200, origin);
      }
      return json({ error: "Not found." }, 404, origin);
    } catch (err) {
      const badUrl = err instanceof URIError || /invalid url|uri malformed/i.test(String(err && err.message || ""));
      return json({ error: badUrl ? "That address isn’t valid." : (err.message || "The news worker failed.") }, badUrl ? 400 : 502, origin);
    }
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(refresh(env).catch((err) => console.log(err && err.message ? err.message : "refresh failed")));
  }
};
