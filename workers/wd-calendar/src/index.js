import { allowedOrigin, guard, json } from "../../lib/http.js";
import { deletePush, notifyAll, savePush } from "../../lib/pushstore.js";
import { vapidFromEnv } from "../../lib/webpush.js";
import { handleAuthed, handlePublic } from "./booking.js";

const EVENT_COLORS = {
  "1": "#7986cb", "2": "#33b679", "3": "#8e24aa", "4": "#e67c73", "5": "#f6bf26",
  "6": "#f4511e", "7": "#039be5", "8": "#616161", "9": "#3f51b5", "10": "#0b8043", "11": "#d50000"
};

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

function meetLink(item) {
  if (typeof item.hangoutLink === "string" && item.hangoutLink.startsWith("https://")) return item.hangoutLink;
  const points = item.conferenceData?.entryPoints || [];
  const video = points.find((point) => point.entryPointType === "video" && typeof point.uri === "string" && point.uri.startsWith("https://"));
  return video ? video.uri : "";
}

function mapEvent(item, calendar) {
  const start = item.start?.dateTime || item.start?.date || "";
  const end = item.end?.dateTime || item.end?.date || "";
  const colorId = /^([1-9]|10|11)$/.test(String(item.colorId || "")) ? String(item.colorId) : "";
  const guests = (item.attendees || []).slice(0, 20).map((person) => ({
    email: String(person.email || "").slice(0, 120),
    name: String(person.displayName || "").slice(0, 80),
    status: person.responseStatus || "needsAction",
    optional: Boolean(person.optional),
    organizer: Boolean(person.organizer),
    self: Boolean(person.self)
  })).filter((person) => person.email);
  const popup = (item.reminders?.overrides || []).find((rule) => rule.method === "popup");
  return {
    id: item.id,
    calendarId: calendar.id,
    calendarName: calendar.summary || "Calendar",
    color: colorId ? EVENT_COLORS[colorId] : cleanColor(calendar.backgroundColor),
    colorId,
    title: item.summary || "",
    location: item.location || "",
    description: item.description || "",
    start,
    end,
    allDay: Boolean(item.start?.date && !item.start?.dateTime),
    htmlLink: typeof item.htmlLink === "string" && item.htmlLink.startsWith("https://") ? item.htmlLink : "",
    status: item.status || "confirmed",
    guests,
    meet: meetLink(item),
    recurringEventId: item.recurringEventId || "",
    recurrence: Array.isArray(item.recurrence) ? String(item.recurrence[0] || "") : "",
    reminderMinutes: Number.isFinite(popup?.minutes) ? popup.minutes : null
  };
}

async function listEvents(env, start, end, q, includeHidden = true) {
  const list = await google(env, "/users/me/calendarList?minAccessRole=reader&maxResults=20");
  const calendars = (list.data.items || []).filter((item) => includeHidden || item.selected !== false).slice(0, 12);
  if (!calendars.length) calendars.push({ id: "primary", summary: "Calendar", backgroundColor: "#c4553a" });
  const query = q ? "&q=" + encodeURIComponent(String(q).slice(0, 200)) : "";
  const batches = await Promise.all(calendars.map(async (calendar) => {
    const path = "/calendars/" + encodeURIComponent(calendar.id) + "/events?singleEvents=true&orderBy=startTime&maxResults=250&conferenceDataVersion=1" +
      "&timeMin=" + encodeURIComponent(start) + "&timeMax=" + encodeURIComponent(end) + query;
    const res = await google(env, path);
    return (res.data.items || [])
      .filter((item) => item.status !== "cancelled")
      .map((item) => mapEvent(item, calendar));
  }));
  const events = batches.flat().sort((a, b) => String(a.start).localeCompare(String(b.start)));
  return {
    events,
    calendars: calendars.map((item) => ({
      id: item.id,
      name: item.summary || "Calendar",
      color: cleanColor(item.backgroundColor),
      primary: item.primary === true,
      hidden: item.selected === false,
      accessRole: item.accessRole || ""
    }))
  };
}

function readWindow(url) {
  const start = url.searchParams.get("start") || "";
  const end = url.searchParams.get("end") || "";
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { error: "Pick a valid start and end." };
  }
  const cap = url.searchParams.get("q") ? 400 * 24 * 60 * 60 * 1000 : MAX_SPAN_MS;
  if (endMs - startMs > cap) return { error: "That range is too long." };
  return { start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString(), q: (url.searchParams.get("q") || "").trim() };
}

export function eventBody(input, fallbackCalendar) {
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
  const body = {
    summary: title,
    location: String(input.location || "").slice(0, 500),
    description: String(input.description || "").slice(0, 8000),
    start: googleStart,
    end: googleEnd
  };
  if (Array.isArray(input.guests)) {
    body.attendees = input.guests.slice(0, 20).map((person) => {
      const email = String(person.email || person || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
      return { email, displayName: String(person.name || "").slice(0, 80), optional: Boolean(person.optional) };
    }).filter(Boolean);
  }
  const rule = String(input.recurrence || "");
  if (rule && /^RRULE:FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/.test(rule) && rule.length < 200) body.recurrence = [rule];
  if (EVENT_COLORS[String(input.colorId || "")]) body.colorId = String(input.colorId);
  const reminder = Number(input.reminderMinutes);
  if (Number.isFinite(reminder) && reminder >= 0 && reminder <= 40320) {
    body.reminders = { useDefault: false, overrides: [{ method: "popup", minutes: Math.round(reminder) }] };
  }
  if (input.meet === true) {
    body.conferenceData = {
      createRequest: {
        requestId: crypto.randomUUID(),
        conferenceSolutionKey: { type: "hangoutsMeet" }
      }
    };
  }
  const series = input.scope === "series" ? String(input.recurringEventId || "") : "";
  return {
    calendarId,
    id: series || (input.id ? String(input.id) : ""),
    sendUpdates: input.sendInvites === true ? "all" : "none",
    meet: input.meet === true,
    body
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "wd-calendar" }, 200, allowedOrigin(request, env));
    if (url.pathname.startsWith("/book/")) {
      const pub = await handlePublic(request, env, url);
      if (pub) return pub;
    }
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
      const booked = await handleAuthed(request, env, url, origin, google);
      if (booked) return booked;
      if (url.pathname === "/api/events" && request.method === "GET") {
        const window = readWindow(url);
        if (window.error) return json({ error: window.error }, 400, origin);
        const data = await listEvents(env, window.start, window.end, window.q);
        return json({ synced_at: new Date().toISOString(), ...data }, 200, origin);
      }
      if (url.pathname === "/api/events" && (request.method === "POST" || request.method === "PATCH" || request.method === "DELETE")) {
        const input = await request.json().catch(() => null);
        const parsed = eventBody(input);
        if (parsed.error) return json({ error: parsed.error }, 400, origin);
        const calendar = encodeURIComponent(parsed.calendarId);
        const query = "?sendUpdates=" + parsed.sendUpdates + (parsed.meet ? "&conferenceDataVersion=1" : "");
        if (request.method === "POST") {
          const created = await google(env, "/calendars/" + calendar + "/events" + query, { method: "POST", body: parsed.body });
          return json({ ok: true, id: created.data.id }, 200, origin);
        }
        if (!parsed.id || parsed.id.length > 1024) return json({ error: "Missing event id." }, 400, origin);
        const id = encodeURIComponent(parsed.id);
        if (request.method === "DELETE") {
          await google(env, "/calendars/" + calendar + "/events/" + id + query, { method: "DELETE" });
          return json({ ok: true }, 200, origin);
        }
        const updated = await google(env, "/calendars/" + calendar + "/events/" + id + query, { method: "PATCH", body: parsed.body });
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
  const data = await listEvents(env, new Date(now).toISOString(), new Date(now + 2 * 60 * 60 * 1000).toISOString(), "", false);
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
