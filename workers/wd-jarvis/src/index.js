import { allowedOrigin, guard, json as libJson } from "../../lib/http.js";

function json(data, status, origin) {
  const res = libJson(data, status, origin);
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}

async function readObject(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 200000) return { tooLarge: true };
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  return body;
}
import { deletePush, notifyAll, savePush } from "../../lib/pushstore.js";
import { vapidFromEnv } from "../../lib/webpush.js";

function cleanTask(input, previous) {
  const title = String(input.title || previous?.title || "").trim();
  if (!title || title.length > 200) return { error: "Add a short title." };
  const due = input.due === undefined ? (previous?.due || "") : String(input.due || "");
  if (due && Number.isNaN(Date.parse(due))) return { error: "That due date isn’t valid." };
  return {
    id: previous?.id || crypto.randomUUID(),
    title,
    notes: String(input.notes === undefined ? previous?.notes || "" : input.notes).slice(0, 2000),
    due,
    done: input.done === undefined ? !!previous?.done : !!input.done,
    created: previous?.created || new Date().toISOString()
  };
}

async function readTasks(env) {
  const list = await env.JARVIS.get("tasks", "json");
  return Array.isArray(list) ? list : [];
}

async function writeTasks(env, list) {
  await env.JARVIS.put("tasks", JSON.stringify(list.slice(0, 200)));
}

function replyText(result) {
  if (!result) return "";
  if (typeof result === "string") return result;
  const reply = result.response || result.result || "";
  return typeof reply === "string" ? reply : "";
}

async function summarize(env, tasks, events) {
  const open = tasks.filter((task) => !task.done);
  const lines = open.map((task) => "- " + task.title + (task.due ? " due " + task.due : ""));
  const meetings = (events || []).slice(0, 12).map((event) => "- " + (event.title || "Event") + " " + (event.start || ""));
  const fallback = (open.length ? open.map((task) => task.title).join(". ") : "Nothing is waiting on the list.") +
    (meetings.length ? " Calendar: " + meetings.join(" ") : "");
  if (!env.AI) return fallback;
  try {
    const result = await env.AI.run("@cf/meta/llama-3.2-3b-instruct", {
      messages: [
        { role: "system", content: "Write a short briefing of what Warren should do. Use only the tasks and events given. Plain sentences. No more than 90 words." },
        { role: "user", content: "Tasks:\n" + (lines.join("\n") || "none") + "\n\nCalendar:\n" + (meetings.join("\n") || "none") }
      ],
      max_tokens: 220,
      temperature: 0.3
    });
    return replyText(result).trim() || fallback;
  } catch (err) {
    return fallback;
  }
}

async function pushApi(request, env, origin) {
  if (!env.JARVIS) return json({ error: "Set the JARVIS KV namespace id." }, 503, origin);
  const url = new URL(request.url);
  const vapid = vapidFromEnv(env);
  if (url.pathname === "/api/push/key" && request.method === "GET") {
    if (!vapid) return json({ error: "Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT." }, 503, origin);
    return json({ publicKey: vapid.publicKey }, 200, origin);
  }
  if (url.pathname === "/api/push" && request.method === "POST") {
    const body = await readObject(request);
    if (body && body.tooLarge) return json({ error: "That request is too large." }, 413, origin);
    if (!body) return json({ error: "Send the push subscription as JSON." }, 400, origin);
    const saved = await savePush(env.JARVIS, body.subscription, body.prefs);
    if (saved.error) return json(saved, 400, origin);
    return json({ ok: true }, 200, origin);
  }
  if (url.pathname === "/api/push" && request.method === "DELETE") {
    const body = await readObject(request);
    if (body && body.tooLarge) return json({ error: "That request is too large." }, 413, origin);
    if (!body) return json({ error: "Send the push endpoint as JSON." }, 400, origin);
    await deletePush(env.JARVIS, body.endpoint || "");
    return json({ ok: true }, 200, origin);
  }
  return null;
}

async function remind(env) {
  if (!env.JARVIS) return;
  const tasks = await readTasks(env);
  const now = Date.now();
  const marks = await env.JARVIS.get("marks", "json") || {};
  for (const task of tasks) {
    if (task.done || !task.due) continue;
    const due = Date.parse(task.due);
    if (!Number.isFinite(due)) continue;
    const lead = due - now;
    if (lead < -5 * 60 * 1000 || lead > 20 * 60 * 1000) continue;
    const key = "due:" + task.id + ":" + task.due;
    if (marks[key]) continue;
    await notifyAll(env.JARVIS, env, { title: "Due", body: task.title, url: "/jarvis/", tag: task.id }, (item) => item.prefs && item.prefs.due !== false);
    marks[key] = now;
  }
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(now)).map((part) => [part.type, part.value]));
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  const day = parts.year + "-" + parts.month + "-" + parts.day;
  if (hour === 8 && minute < 15 && marks.morning !== day) {
    const summary = await summarize(env, tasks, []);
    await notifyAll(env.JARVIS, env, { title: "This morning", body: summary.slice(0, 180), url: "/jarvis/", tag: "morning" }, (item) => item.prefs && item.prefs.morning);
    marks.morning = day;
  }
  await env.JARVIS.put("marks", JSON.stringify(marks));
}

export default {
  async fetch(request, env) {
    let origin = allowedOrigin(request, env);
    try {
      const url = new URL(request.url);
      if (url.pathname === "/health") return json({ ok: true, service: "wd-jarvis" }, 200, origin);
      const gated = guard(request, env);
      if (gated.response) {
        const res = gated.response;
        res.headers.set("X-Content-Type-Options", "nosniff");
        return res;
      }
      origin = gated.origin;
      if (!env.JARVIS) return json({ error: "Set the JARVIS KV namespace id in wrangler.jsonc." }, 503, origin);
      const pushed = await pushApi(request, env, origin);
      if (pushed) return pushed;
      if (url.pathname === "/api/tasks" && request.method === "GET") {
        return json({ tasks: await readTasks(env) }, 200, origin);
      }
      if (url.pathname === "/api/tasks" && request.method === "POST") {
        const body = await readObject(request);
        if (body && body.tooLarge) return json({ error: "That request is too large." }, 413, origin);
        if (!body) return json({ error: "Send the task as JSON." }, 400, origin);
        const task = cleanTask(body);
        if (task.error) return json(task, 400, origin);
        const list = await readTasks(env);
        list.unshift(task);
        await writeTasks(env, list);
        return json({ task }, 200, origin);
      }
      if (url.pathname === "/api/tasks" && request.method === "PATCH") {
        const body = await readObject(request);
        if (body && body.tooLarge) return json({ error: "That request is too large." }, 413, origin);
        if (!body) return json({ error: "Send the task as JSON." }, 400, origin);
        const list = await readTasks(env);
        const index = list.findIndex((task) => task.id === body.id);
        if (index < 0) return json({ error: "That task is gone." }, 404, origin);
        const task = cleanTask(body, list[index]);
        if (task.error) return json(task, 400, origin);
        list[index] = task;
        await writeTasks(env, list);
        return json({ task }, 200, origin);
      }
      if (url.pathname === "/api/tasks" && request.method === "DELETE") {
        const body = await readObject(request);
        if (body && body.tooLarge) return json({ error: "That request is too large." }, 413, origin);
        if (!body) return json({ error: "Send the task id as JSON." }, 400, origin);
        await writeTasks(env, (await readTasks(env)).filter((task) => task.id !== body.id));
        return json({ ok: true }, 200, origin);
      }
      if (url.pathname === "/api/summary" && request.method === "POST") {
        const body = await readObject(request);
        if (body && body.tooLarge) return json({ error: "That request is too large." }, 413, origin);
        if (!body) return json({ error: "Send the summary request as JSON." }, 400, origin);
        const events = Array.isArray(body.events) ? body.events : [];
        const summary = await summarize(env, await readTasks(env), events);
        return json({ summary }, 200, origin);
      }
      return json({ error: "Not found." }, 404, origin);
    } catch (err) {
      const badUrl = err instanceof URIError || /invalid url|uri malformed/i.test(String(err && err.message || ""));
      return json({ error: badUrl ? "That address isn’t valid." : (err.message || "Jarvis failed.") }, badUrl ? 400 : 502, origin);
    }
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(remind(env).catch(() => {}));
  }
};
