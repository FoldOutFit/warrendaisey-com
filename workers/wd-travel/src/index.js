import { guard, json } from "../../lib/http.js";
import { extractJson } from "../../lib/jsontext.js";
import { SYSTEM, fallbackParse, normalizeTrip } from "./parse.js";

const TEXT_MODELS = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.2-3b-instruct"];
const hits = [];

function limited() {
  const now = Date.now();
  while (hits.length && now - hits[0] > 60 * 60 * 1000) hits.shift();
  if (hits.length >= 20) return true;
  hits.push(now);
  return false;
}

async function ask(env, model, text, jsonMode) {
  const payload = {
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: text }
    ],
    max_tokens: 1800,
    temperature: 0.1
  };
  if (jsonMode) payload.response_format = { type: "json_object" };
  const result = await env.AI.run(model, payload);
  const reply = result.response || result.result || result.text || result;
  return normalizeTrip(extractJson(reply));
}

async function complete(env, text) {
  let last = "Workers AI did not answer.";
  for (const model of TEXT_MODELS) {
    for (const jsonMode of [true, false]) {
      try {
        const trip = await ask(env, model, text, jsonMode);
        if (trip.items.length || trip.stops.length) return { trip, source: "model" };
        last = "The model returned no flights, stays, or places.";
      } catch (err) {
        last = err.message || last;
      }
    }
  }
  const fallback = fallbackParse(text);
  if (fallback && (fallback.items.length || fallback.stops.length)) return { trip: fallback, source: "fallback" };
  throw new Error(last);
}

export default {
  async fetch(request, env) {
    const gate = guard(request, env);
    if (gate.response) return gate.response;
    const origin = gate.origin;
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({ ok: true, ai: !!env.AI }, 200, origin);
    }
    if (url.pathname !== "/api/parse" || request.method !== "POST") {
      return json({ error: "Not found." }, 404, origin);
    }
    if (!env.AI) return json({ error: "Workers AI is not bound on wd-travel." }, 503, origin);
    const input = await request.json().catch(() => null);
    const text = input && typeof input.text === "string" ? input.text.trim() : "";
    if (text.length < 20) return json({ error: "Paste a confirmation or a longer message." }, 400, origin);
    if (text.length > 24000) return json({ error: "That text is too long to parse." }, 400, origin);
    if (limited()) return json({ error: "Import limit for this hour. Try again later." }, 429, origin);
    try {
      const parsed = await complete(env, text);
      return json({ ok: true, source: parsed.source, trip: parsed.trip }, 200, origin);
    } catch (err) {
      return json({ error: err.message || "Couldn’t read that itinerary." }, 502, origin);
    }
  }
};
