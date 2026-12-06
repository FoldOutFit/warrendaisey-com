import { allowedOrigin, guard, json } from "../../lib/http.js";
import { deletePush, notifyAll, savePush } from "../../lib/pushstore.js";
import { vapidFromEnv } from "../../lib/webpush.js";

const MAX_SPAN_MS = 62 * 24 * 60 * 60 * 1000;
let tokenCache = { value: "", exp: 0 };

function missingGoogle(env) {
  return !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_REFRESH_TOKEN;
}

async function accessToken(env) {
  if (tokenCache.value && tokenCache.exp > Date.now() + 60_000) return tokenCache.value;
  const body = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    refresh_token: env.GOOGLE_REFRESH_TOKEN,
    grant_type: "refresh_token"
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error_description || data.error || "Google refused the refresh token.");
    err.code = data.error || "token";
    err.status = res.status;
    throw err;
  }
  tokenCache = { value: data.access_token, exp: Date.now() + (data.expires_in || 3600) * 1000 };
  return tokenCache.value;
}

async function google(env, path, options) {
  const token = await accessToken(env);
  const res = await fetch("https://www.googleapis.com/calendar/v3" + path, {
    method: options?.method || "GET",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
      ...(options?.body ? { "Content-Type": "application/json" } : {})
    },
    body: options?.body ? JSON.stringify(options.body) : undefined
  });
  if (res.status === 204) return { ok: true, status: 204, data: {} };
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data.error?.message || "Google Calendar returned an error.";
    const err = new Error(message);
    err.status = res.status;
    if (/insufficient/i.test(message) || data.error?.status === "PERMISSION_DENIED") err.code = "scope";
    throw err;
  }
  return { ok: true, status: res.status, data };
}

function googleError(err, origin) {
  if (err.code === "invalid_grant") {
    return json({ error: "The Google refresh token was rejected. Re-consent the calendar scope and set a new GOOGLE_REFRESH_TOKEN on wd-calendar only." }, 502, origin);
  }
  if (err.code === "scope" || err.status === 403) {
    return json({ error: "This Google token can’t read the calendar. Add the calendar scope and re-consent, then put the new refresh token on wd-calendar." }, 502, origin);
  }
  return json({ error: err.message || "Google Calendar is unavailable." }, err.status && err.status < 500 ? 400 : 502, origin);
}

function cleanColor(value) {
  return /^#[0-9a-fA-F]{6}$/.test(value || "") ? value : "#c4553a";
}

function mapEvent(item, calendar) {
  const start = item.start?.dateTime || item.start?.date || "";
  const end = item.end?.dateTime || item.end?.date || "";
  return {
    id: item.id,
    calendarId: calendar.id,
    calendarName: calendar.summary || "Calendar",
    color: cleanColor(calendar.backgroundColor),
    title: item.summary || "",
    location: item.location || "",
    description: item.description || "",
    start,
    end,
    allDay: Boolean(item.start?.date && !item.start?.dateTime),
    htmlLink: typeof item.htmlLink === "string" && item.htmlLink.startsWith("https://") ? item.htmlLink : "",
    status: item.status || "confirmed"
  };
}

async function listEvents(env, start, end) {
  const list = await google(env, "/users/me/calendarList?minAccessRole=reader&maxResults=20");
  const calendars = (list.data.items || []).filter((item) => item.selected !== false).slice(0, 8);
  if (!calendars.length) calendars.push({ id: "primary", summary: "Calendar", backgroundColor: "#c4553a" });
  const batches = await Promise.all(calendars.map(async (calendar) => {
    const path = "/calendars/" + encodeURIComponent(calendar.id) + "/events?singleEvents=true&orderBy=startTime&maxResults=250" +
      "&timeMin=" + encodeURIComponent(start) + "&timeMax=" + encodeURIComponent(end);
    const res = await google(env, path);
    return (res.data.items || [])
      .filter((item) => item.status !== "cancelled")
      .map((item) => mapEvent(item, calendar));
  }));
  const events = batches.flat().sort((a, b) => String(a.start).localeCompare(String(b.start)));
  return { events, calendars: calendars.map((item) => ({ id: item.id, name: item.summary || "Calendar", color: cleanColor(item.backgroundColor) })) };
}

function readWindow(url) {
  const start = url.searchParams.get("start") || "";
  const end = url.searchParams.get("end") || "";
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { error: "Pick a valid start and end." };
  }
  if (endMs - startMs > MAX_SPAN_MS) return { error: "That range is too long." };
  return { start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString() };
}

function eventBody(input, fallbackCalendar) {
  if (!input || typeof input !== "object") return { error: "Missing event." };
  const title = String(input.title || "").trim();
  if (!title || title.length > 300) return { error: "Add a title under 300 characters." };
  const allDay = Boolean(input.allDay);
  const start = String(input.start || "");
  const end = String(input.end || "");
  const zone = String(input.timeZone || "UTC");
  if (!/^[\w/+.-]{1,64}$/.test(zone)) return { error: "Unknown time zone." };
  let googleStart;
  let googleEnd;
  if (allDay) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return { error: "All-day events need dates." };
    googleStart = { date: start };
    googleEnd = { date: end };
  } else {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(end)) {
      return { error: "Timed events need a start and end." };
    }
    googleStart = { dateTime: start, timeZone: zone };
    googleEnd = { dateTime: end, timeZone: zone };
  }
  const calendarId = String(input.calendarId || fallbackCalendar || "primary");
  if (calendarId.length > 240) return { error: "Unknown calendar." };
  return {
    calendarId,
    id: input.id ? String(input.id) : "",
    body: {
      summary: title,
      location: String(input.location || "").slice(0, 500),
      description: String(input.description || "").slice(0, 8000),
      start: googleStart,
      end: googleEnd
    }
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "wd-calendar" }, 200, allowedOrigin(request, env));
    const gated = guard(request, env);
    if (gated.response) return gated.response;
    const origin = gated.origin;
    if (url.pathname === "/api/push/key" && request.method === "GET") {
      const vapid = vapidFromEnv(env);
      if (!vapid) return json({ error: "Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT." }, 503, origin);
      return json({ publicKey: vapid.publicKey }, 200, origin);
    }
    if (url.pathname === "/api/push" && (request.method === "POST" || request.method === "DELETE")) {
      if (!env.PUSH) return json({ error: "Set the PUSH KV namespace id on wd-calendar." }, 503, origin);
      const body = await request.json().catch(() => ({}));
      if (request.method === "DELETE") {
        await deletePush(env.PUSH, body.endpoint || "");
        return json({ ok: true }, 200, origin);
      }
      const saved = await savePush(env.PUSH, body.subscription, { enabled: true, leadMinutes: 15 });
      if (saved.error) return json(saved, 400, origin);
      return json({ ok: true }, 200, origin);
    }
    if (missingGoogle(env)) {
      return json({ error: "wd-calendar needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN." }, 503, origin);
    }
    try {
      if (url.pathname === "/api/events" && request.method === "GET") {
        const window = readWindow(url);
        if (window.error) return json({ error: window.error }, 400, origin);
        const data = await listEvents(env, window.start, window.end);
        return json({ synced_at: new Date().toISOString(), ...data }, 200, origin);
      }
      if (url.pathname === "/api/events" && (request.method === "POST" || request.method === "PATCH" || request.method === "DELETE")) {
        const input = await request.json().catch(() => null);
        const parsed = eventBody(input);
        if (parsed.error) return json({ error: parsed.error }, 400, origin);
        const calendar = encodeURIComponent(parsed.calendarId);
        if (request.method === "POST") {
          const created = await google(env, "/calendars/" + calendar + "/events", { method: "POST", body: parsed.body });
          return json({ ok: true, id: created.data.id }, 200, origin);
        }
        if (!parsed.id || parsed.id.length > 1024) return json({ error: "Missing event id." }, 400, origin);
        const id = encodeURIComponent(parsed.id);
        if (request.method === "DELETE") {
          await google(env, "/calendars/" + calendar + "/events/" + id, { method: "DELETE" });
          return json({ ok: true }, 200, origin);
        }
        const updated = await google(env, "/calendars/" + calendar + "/events/" + id, { method: "PATCH", body: parsed.body });
        return json({ ok: true, id: updated.data.id }, 200, origin);
      }
      return json({ error: "Not found." }, 404, origin);
    } catch (err) {
      return googleError(err, origin);
    }
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(remind(env).catch(() => {}));
  }
};

async function remind(env) {
  if (!env.PUSH || missingGoogle(env) || !vapidFromEnv(env)) return;
  const now = Date.now();
  const data = await listEvents(env, new Date(now).toISOString(), new Date(now + 2 * 60 * 60 * 1000).toISOString());
  const sent = await env.PUSH.get("sent", "json") || {};
  for (const event of data.events) {
    if (event.allDay) continue;
    const start = Date.parse(event.start);
    if (!Number.isFinite(start)) continue;
    const lead = start - now;
    if (lead < 0 || lead > 20 * 60 * 1000) continue;
    const key = event.calendarId + ":" + event.id + ":" + event.start;
    if (sent[key]) continue;
    await notifyAll(env.PUSH, env, {
      title: event.title || "Calendar",
      body: "Starting soon" + (event.location ? " · " + event.location : ""),
      url: "/calendar/",
      tag: "cal"
    });
    sent[key] = now;
  }
  const fresh = {};
  for (const key of Object.keys(sent)) {
    if (now - sent[key] < 7 * 24 * 60 * 60 * 1000) fresh[key] = sent[key];
  }
  await env.PUSH.put("sent", JSON.stringify(fresh));
}
