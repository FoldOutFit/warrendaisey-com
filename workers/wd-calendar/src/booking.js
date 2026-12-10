import { json } from "../../lib/http.js";
import { buildSlots, cleanHours, defaultHours, stillOpen, wallStamp } from "./slots.js";

const HOLD_MS = 48 * 60 * 60 * 1000;

function id() {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function esc(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

async function ipHash(request) {
  const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("x-forwarded-for") || "local";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("wd-cal-book|" + ip));
  return [...new Uint8Array(digest)].slice(0, 8).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function limited(env, request, bucket, max) {
  if (!env.BOOK) return false;
  const hour = Math.floor(Date.now() / 3600000);
  const key = "rate:" + bucket + ":" + await ipHash(request) + ":" + hour;
  const count = Number(await env.BOOK.get(key)) || 0;
  if (count >= max) return true;
  await env.BOOK.put(key, String(count + 1), { expirationTtl: 7200 });
  return false;
}

async function busy(env, calendarIds, start, end) {
  const items = calendarIds.filter(Boolean).slice(0, 12).map((id) => ({ id }));
  if (!items.length) items.push({ id: "primary" });
  const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + await accessFrom(env),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      timeMin: start,
      timeMax: end,
      timeZone: "America/New_York",
      items
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error?.message || "Google couldn’t read free/busy.");
    error.status = res.status;
    throw error;
  }
  const blocks = [];
  Object.values(data.calendars || {}).forEach((calendar) => {
    (calendar.busy || []).forEach((block) => {
      if (block.start && block.end) blocks.push({ start: block.start, end: block.end });
    });
  });
  return blocks;
}

let tokenCache = null;
async function accessFrom(env) {
  if (tokenCache && tokenCache.exp > Date.now() + 60000) return tokenCache.value;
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
  if (!res.ok) throw new Error(data.error_description || "Google refused the refresh token.");
  tokenCache = { value: data.access_token, exp: Date.now() + (data.expires_in || 3600) * 1000 };
  return tokenCache.value;
}

function needBook(env, origin) {
  if (!env.BOOK) return json({ error: "Create a BOOK KV namespace and bind it on wd-calendar before scheduling links will save." }, 503, origin || "");
  return null;
}

async function readLink(env, linkId) {
  if (!/^[A-Za-z0-9_-]{8,24}$/.test(linkId)) return null;
  return env.BOOK.get("link:" + linkId, "json");
}

export async function previewAvailability(env, input) {
  const horizonDays = Number(input.horizonDays) || 14;
  const now = new Date();
  const until = new Date(now.getTime() + (Math.min(60, Math.max(1, horizonDays)) + 1) * 86400000);
  const calendarIds = Array.isArray(input.calendarIds) ? input.calendarIds.map(String).slice(0, 12) : ["primary"];
  const blocks = await busy(env, calendarIds, now.toISOString(), until.toISOString());
  return buildSlots({
    now,
    durationMin: input.durationMin,
    bufferMin: input.bufferMin,
    noticeMin: input.noticeMin,
    horizonDays,
    workingHours: input.workingHours,
    busy: blocks
  });
}

function cleanLink(input, existing) {
  const kind = input.kind === "once" ? "once" : "recurring";
  const title = String(input.title || "Meeting").trim().slice(0, 80);
  if (title.length < 2) return { error: "Name the meeting." };
  const slots = Array.isArray(input.slots) ? input.slots.slice(0, 30).filter((slot) => slot && slot.start && slot.end) : [];
  if (kind === "once" && slots.length < 1) return { error: "Pick at least one open slot." };
  return {
    id: existing?.id || id(),
    kind,
    title,
    note: String(input.note || "").trim().slice(0, 400),
    durationMin: Number(input.durationMin) || 30,
    bufferMin: Number(input.bufferMin) || 0,
    noticeMin: Number(input.noticeMin) || 120,
    horizonDays: Number(input.horizonDays) || 14,
    workingHours: cleanHours(input.workingHours || defaultHours()),
    calendarIds: Array.isArray(input.calendarIds) ? input.calendarIds.map(String).slice(0, 12) : ["primary"],
    calendarId: String(input.calendarId || "primary").slice(0, 240),
    meet: Boolean(input.meet),
    slots: kind === "once" ? slots.map((slot) => ({ start: String(slot.start), end: String(slot.end) })) : [],
    active: input.active !== false,
    createdAt: existing?.createdAt || new Date().toISOString()
  };
}

async function offered(env, link) {
  if (!link.active) return [];
  const now = new Date();
  const until = new Date(now.getTime() + (Math.min(60, link.horizonDays || 14) + 1) * 86400000);
  const blocks = await busy(env, link.calendarIds || [link.calendarId], now.toISOString(), until.toISOString());
  let slots = link.kind === "once"
    ? stillOpen(link.slots, blocks, link.bufferMin, now)
    : buildSlots({ ...link, now, busy: blocks }).slots;
  const open = [];
  for (const slot of slots) {
    const hold = await env.BOOK.get("hold:" + link.id + ":" + slot.start, "json");
    if (hold && hold.until > Date.now()) continue;
    open.push(slot);
  }
  return open;
}

function page(link, slots, message, bad) {
  const buttons = slots.map((slot) => {
    const when = new Date(slot.start).toLocaleString("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
    return '<button type="button" class="slot" data-start="' + esc(slot.start) + '" data-end="' + esc(slot.end) + '">' + esc(when) + " ET</button>";
  }).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>${esc(link.title)}</title>
<style>
:root{color-scheme:light dark;--bg:#f4f0e8;--ink:#1b1916;--card:#fffdf8;--line:#e3d8cb;--muted:#5f584e}
@media (prefers-color-scheme:dark){:root{--bg:#10141c;--ink:#f3f1ea;--card:#171c26;--line:#2d3444;--muted:#b7b2a8}}
body{margin:0;font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:var(--bg);color:var(--ink)}
main{max-width:40rem;margin:0 auto;padding:calc(1.2rem + env(safe-area-inset-top)) calc(1rem + env(safe-area-inset-right)) calc(2rem + env(safe-area-inset-bottom)) calc(1rem + env(safe-area-inset-left))}
h1{font-size:clamp(1.6rem,6vw,2.1rem);letter-spacing:-.03em;margin:0 0 .4rem}
p{color:var(--muted)}
.slots{display:grid;grid-template-columns:1fr;gap:.5rem}
@media (min-width:52rem){.slots{grid-template-columns:1fr 1fr}}
button,input,textarea{font:inherit;color:inherit}
.slot,.go{min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--card);padding:.6rem .8rem;text-align:left}
.slot.on{outline:2px solid var(--ink)}
label{display:block;margin-top:.8rem;font-size:.85rem;color:var(--muted)}
input,textarea{width:100%;box-sizing:border-box;margin-top:.3rem;min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--card);padding:.6rem .7rem}
.trap{position:absolute;left:-9999px}
.go{background:#1e3a5f;color:#f7f4ee;border:0;width:100%;margin-top:1rem;font-weight:650}
.bad{color:#8e322c}
</style></head><body><main>
<h1>${esc(link.title)}</h1>
<p>${esc(link.note || "Pick a time. Warren approves it before it is added to his calendar. No invite is sent until he accepts.")}</p>
<p class="${bad ? "bad" : ""}" id="msg">${esc(message || "")}</p>
<div class="slots" id="slots">${buttons || "<p>No open times right now.</p>"}</div>
<form id="ask" hidden>
<label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
<label>Email<input name="email" type="email" required maxlength="120" autocomplete="email"></label>
<label>Note<textarea name="note" maxlength="500"></textarea></label>
<label class="trap">Company<input name="company" tabindex="-1" autocomplete="off"></label>
<button class="go" type="submit">Request this time</button>
</form>
<script>
(function(){
  var picked=null;
  document.querySelectorAll(".slot").forEach(function(btn){
    btn.addEventListener("click",function(){
      picked={start:btn.dataset.start,end:btn.dataset.end};
      document.querySelectorAll(".slot").forEach(function(node){node.classList.toggle("on",node===btn);});
      document.getElementById("ask").hidden=false;
    });
  });
  document.getElementById("ask").addEventListener("submit",function(ev){
    ev.preventDefault();
    if(!picked) return;
    var data=new FormData(ev.target);
    var msg=document.getElementById("msg");
    msg.textContent="Sending the request…";
    fetch(location.pathname+"/request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      start:picked.start,end:picked.end,name:data.get("name"),email:data.get("email"),note:data.get("note"),company:data.get("company")
    })}).then(function(res){return res.json().then(function(body){return {ok:res.ok,body:body};});}).then(function(res){
      msg.className=res.ok?"":"bad";
      msg.textContent=res.ok?"Request sent. It is not on Warren’s calendar until he approves it here, and no email has been sent.":(res.body.error||"That time is no longer open.");
      if(res.ok) ev.target.hidden=true;
    }).catch(function(){msg.className="bad";msg.textContent="Couldn’t send that. Try again.";});
  });
})();
</script></main></body></html>`;
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

export async function handlePublic(request, env, url) {
  const match = /^\/book\/([A-Za-z0-9_-]{8,24})(\/request)?$/.exec(url.pathname);
  if (!match) return null;
  if (!env.BOOK) return new Response("Scheduling isn’t turned on yet.", { status: 503, headers: { "Cache-Control": "no-store" } });
  const link = await readLink(env, match[1]);
  if (!link || !link.active) return new Response("This link isn’t active.", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (request.method === "GET" && !match[2]) {
    if (await limited(env, request, "read", 60)) return new Response("Too many requests. Try again later.", { status: 429 });
    try {
      const slots = await offered(env, link);
      return page(link, slots, "", false);
    } catch (err) {
      return page(link, [], "Times couldn’t be loaded. Try again shortly.", true);
    }
  }
  if (request.method === "POST" && match[2]) {
    if (await limited(env, request, "write", 8)) return json({ error: "Too many requests. Try again in an hour." }, 429, "");
    const input = await request.json().catch(() => ({}));
    if (input.company) return json({ ok: true }, 200, "");
    const name = String(input.name || "").trim();
    const email = String(input.email || "").trim().toLowerCase();
    const note = String(input.note || "").trim().slice(0, 500);
    if (name.length < 2 || name.length > 80) return json({ error: "Add your name." }, 400, "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return json({ error: "Add a real email." }, 400, "");
    let slots = [];
    try { slots = await offered(env, link); }
    catch (err) { return json({ error: "Times couldn’t be checked. Try again." }, 502, ""); }
    const slot = slots.find((item) => item.start === input.start && item.end === input.end);
    if (!slot) return json({ error: "That time isn’t open." }, 409, "");
    const booking = {
      id: id(),
      linkId: link.id,
      title: link.title,
      start: slot.start,
      end: slot.end,
      name, email, note,
      status: "pending",
      createdAt: new Date().toISOString()
    };
    await env.BOOK.put("book:" + booking.id, JSON.stringify(booking));
    await env.BOOK.put("hold:" + link.id + ":" + slot.start, JSON.stringify({ id: booking.id, until: Date.now() + HOLD_MS }), { expirationTtl: Math.ceil(HOLD_MS / 1000) });
    const index = await env.BOOK.get("books", "json") || [];
    index.unshift(booking.id);
    await env.BOOK.put("books", JSON.stringify(index.slice(0, 100)));
    return json({ ok: true, status: "pending" }, 200, "");
  }
  return json({ error: "Not found." }, 404, "");
}

export async function handleAuthed(request, env, url, origin, google) {
  if (url.pathname === "/api/availability" && request.method === "POST") {
    const input = await request.json().catch(() => ({}));
    try {
      return json(await previewAvailability(env, input), 200, origin);
    } catch (err) {
      return json({ error: err.message || "Couldn’t read free/busy." }, err.status && err.status < 500 ? 400 : 502, origin);
    }
  }
  if (!url.pathname.startsWith("/api/links") && !url.pathname.startsWith("/api/bookings")) return null;
  const missing = needBook(env, origin);
  if (missing) return missing;
  if (url.pathname === "/api/links" && request.method === "GET") {
    const ids = await env.BOOK.get("links", "json") || [];
    const links = [];
    for (const linkId of ids.slice(0, 30)) {
      const link = await env.BOOK.get("link:" + linkId, "json");
      if (link) links.push({ ...link, url: new URL("/book/" + link.id, request.url).href });
    }
    return json({ links }, 200, origin);
  }
  if (url.pathname === "/api/links" && request.method === "POST") {
    const input = await request.json().catch(() => ({}));
    const link = cleanLink(input);
    if (link.error) return json({ error: link.error }, 400, origin);
    const ids = await env.BOOK.get("links", "json") || [];
    if (ids.length >= 30) return json({ error: "You already have 30 links. Delete one first." }, 400, origin);
    await env.BOOK.put("link:" + link.id, JSON.stringify(link));
    ids.unshift(link.id);
    await env.BOOK.put("links", JSON.stringify(ids));
    return json({ link, url: new URL("/book/" + link.id, request.url).href }, 200, origin);
  }
  const linkMatch = /^\/api\/links\/([A-Za-z0-9_-]{8,24})$/.exec(url.pathname);
  if (linkMatch && request.method === "DELETE") {
    const ids = (await env.BOOK.get("links", "json") || []).filter((item) => item !== linkMatch[1]);
    await env.BOOK.put("links", JSON.stringify(ids));
    const current = await env.BOOK.get("link:" + linkMatch[1], "json");
    if (current) await env.BOOK.put("link:" + linkMatch[1], JSON.stringify({ ...current, active: false }));
    return json({ ok: true }, 200, origin);
  }
  if (url.pathname === "/api/bookings" && request.method === "GET") {
    const ids = await env.BOOK.get("books", "json") || [];
    const bookings = [];
    for (const bookingId of ids.slice(0, 50)) {
      const booking = await env.BOOK.get("book:" + bookingId, "json");
      if (booking) bookings.push(booking);
    }
    return json({ bookings }, 200, origin);
  }
  const bookMatch = /^\/api\/bookings\/([A-Za-z0-9_-]{8,24})\/(approve|decline)$/.exec(url.pathname);
  if (bookMatch && request.method === "POST") {
    const booking = await env.BOOK.get("book:" + bookMatch[1], "json");
    if (!booking || booking.status !== "pending") return json({ error: "That request isn’t waiting." }, 404, origin);
    const link = await readLink(env, booking.linkId);
    if (bookMatch[2] === "decline") {
      booking.status = "declined";
      await env.BOOK.put("book:" + booking.id, JSON.stringify(booking));
      await env.BOOK.delete("hold:" + booking.linkId + ":" + booking.start);
      return json({ ok: true }, 200, origin);
    }
    const input = await request.json().catch(() => ({}));
    const send = input.sendInvites === true ? "all" : "none";
    const start = new Date(booking.start);
    const end = new Date(booking.end);
    const body = {
      summary: (link && link.title) || booking.title || "Meeting",
      description: booking.name + " <" + booking.email + ">" + (booking.note ? "\n" + booking.note : "") + "\nApproved from a scheduling link.",
      start: { dateTime: wallStamp(start), timeZone: "America/New_York" },
      end: { dateTime: wallStamp(end), timeZone: "America/New_York" },
      attendees: [{ email: booking.email, displayName: booking.name }]
    };
    if (link && link.meet) {
      body.conferenceData = {
        createRequest: {
          requestId: booking.id,
          conferenceSolutionKey: { type: "hangoutsMeet" }
        }
      };
    }
    const calendar = encodeURIComponent((link && link.calendarId) || "primary");
    const created = await google(env, "/calendars/" + calendar + "/events?sendUpdates=" + send + (link && link.meet ? "&conferenceDataVersion=1" : ""), { method: "POST", body });
    booking.status = "approved";
    booking.eventId = created.data.id || "";
    await env.BOOK.put("book:" + booking.id, JSON.stringify(booking));
    await env.BOOK.delete("hold:" + booking.linkId + ":" + booking.start);
    return json({ ok: true, id: booking.eventId, emailed: send === "all" }, 200, origin);
  }
  return null;
}
