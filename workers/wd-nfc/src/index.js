/* wd-nfc — Cloudflare Worker for Warren's 100% Free NFC Studio & Talking Tags (/nfc/).
   - SQLite-backed Durable Object (NfcStore) for tags + chunked binary audio.
   - Workers AI (@cf/openai/whisper) for automatic voice transcription.
   - Public zero-login /t/<id> pages and Range-206 /a/<id> audio streaming for instant tap playback on any iPhone or Android.
   - Open /api/* management endpoints: anyone using NFC Studio can read, record, edit, and delete (no key). */

import { allowedOrigin, json as libJson } from "../../lib/http.js";

const WHISPER_MODEL = "@cf/openai/whisper";
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const CHUNK_SIZE = 256 * 1024;
const MAX_TAGS = 300;
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const MAX_LABELS = 12;
const GENERIC_TITLES = new Set(["untitled", "untitled talking tag", "untitled tag", "untitled nfc tag", "talking tag", "nfc tag"]);
const TAG_TYPES = new Set(["voice", "redirect", "note", "vcard", "wifi"]);
const ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ";

function corsHeaders(origin) {
  const h = new Headers(libJson(null, 204, origin).headers);
  if (origin) h.set("Access-Control-Allow-Headers", "Authorization,Content-Type,Accept,X-Assistant-Key");
  return h;
}

function json(data, status, origin) {
  const res = libJson(data, status, origin);
  res.headers.set("X-Content-Type-Options", "nosniff");
  if (origin) res.headers.set("Access-Control-Allow-Headers", "Authorization,Content-Type,Accept,X-Assistant-Key");
  return res;
}

function decodeHeader(value) {
  try { return decodeURIComponent(value || ""); } catch { return null; }
}

function str(v, max = 400) {
  return typeof v === "string" ? v.replace(/\r/g, "").slice(0, max) : "";
}

function validId(id) {
  return typeof id === "string" && /^[0-9A-Za-z_-]{6,24}$/.test(id);
}

function createId(len = 8) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < len; i++) out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  return out;
}

function escHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHttpUrl(u) {
  const s = str(u, 2000).trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return "";
}

function sanitizeMime(mime) {
  const m = String(mime || "").split(";")[0].trim().toLowerCase();
  if (/^audio\/[a-z0-9.+-]{1,40}$/.test(m)) return m;
  if (m === "video/webm") return "audio/webm";
  if (m === "video/mp4") return "audio/mp4";
  return "audio/webm";
}

function cleanPayload(type, raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  if (type === "redirect") {
    return {
      targetUrl: safeHttpUrl(p.targetUrl || p.url || ""),
      description: str(p.description, 400).trim(),
    };
  }
  if (type === "note") {
    return {
      body: str(p.body || p.text || "", 4000).trim(),
      linkUrl: safeHttpUrl(p.linkUrl || ""),
      linkLabel: str(p.linkLabel, 80).trim(),
      accent: str(p.accent, 20).trim() || "teal",
    };
  }
  if (type === "vcard") {
    return {
      fullName: str(p.fullName || p.name || "", 160).trim(),
      phone: str(p.phone, 60).trim(),
      email: str(p.email, 160).trim(),
      org: str(p.org || p.company || "", 160).trim(),
      role: str(p.role || p.jobTitle || "", 160).trim(),
      website: safeHttpUrl(p.website || ""),
      note: str(p.note, 500).trim(),
    };
  }
  if (type === "wifi") {
    const sec = ["WPA", "WEP", "nopass"].includes(p.security) ? p.security : "WPA";
    return {
      ssid: str(p.ssid, 100).trim(),
      password: str(p.password, 128),
      security: sec,
      hidden: Boolean(p.hidden),
      note: str(p.note, 300).trim(),
    };
  }
  return {
    speakerNote: str(p.speakerNote || p.note || "", 500).trim(),
    durationSec: Number.isFinite(Number(p.durationSec)) ? Math.max(0, Math.min(600, Math.round(Number(p.durationSec) * 10) / 10)) : 0,
  };
}

function cleanLabels(raw) {
  let arr = raw;
  if (typeof arr === "string") {
    try { arr = JSON.parse(arr); } catch { arr = arr.split(","); }
  }
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    if (typeof item !== "string") continue;
    const v = item.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 30).trim();
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
    if (out.length >= MAX_LABELS) break;
  }
  return out;
}

function parseStoredLabels(v) {
  try { return cleanLabels(JSON.parse(v || "[]")); } catch { return []; }
}

// A title counts as "no name" when blank or one of the old auto-filled placeholders.
function hasRealTitle(title) {
  const t = String(title || "").trim();
  return Boolean(t) && !GENERIC_TITLES.has(t.toLowerCase());
}

function sniffImageMime(b) {
  if (!b || b.length < 12) return "";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "image/gif";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]).toLowerCase();
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1", "heif"].includes(brand)) return "image/heic";
  }
  return "";
}

function rowToTag(row, baseOrigin) {
  let payload = {};
  try { payload = JSON.parse(row.payload || "{}"); } catch {}
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    payload,
    transcript: row.transcript || "",
    audioMime: row.audio_mime || "",
    audioBytes: Number(row.audio_bytes || 0),
    audioVersion: Number(row.audio_version || 0),
    scanCount: Number(row.scan_count || 0),
    lastScannedAt: row.last_scanned_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    shortUrl: baseOrigin + "/t/" + row.id,
    audioUrl: row.audio_bytes > 0 ? baseOrigin + "/a/" + row.id + "?v=" + Number(row.audio_version || 0) : "",
    labels: parseStoredLabels(row.labels),
    hasTitle: hasRealTitle(row.title),
    photoMime: row.photo_mime || "",
    photoBytes: Number(row.photo_bytes || 0),
    photoVersion: Number(row.photo_version || 0),
    photoUrl: Number(row.photo_bytes || 0) > 0 ? baseOrigin + "/t/" + row.id + "/photo?v=" + Number(row.photo_version || 0) : "",
  };
}

function parseRange(rangeHeader, total) {
  if (!rangeHeader || !rangeHeader.startsWith("bytes=")) return null;
  const spec = rangeHeader.slice(6).split(",")[0].trim();
  const dash = spec.indexOf("-");
  if (dash < 0) return null;
  const startStr = spec.slice(0, dash).trim();
  const endStr = spec.slice(dash + 1).trim();
  let start, end;
  if (startStr === "") {
    const suffix = parseInt(endStr, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return "invalid";
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = parseInt(startStr, 10);
    end = endStr === "" ? total - 1 : parseInt(endStr, 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
      return "invalid";
    }
    if (end >= total) end = total - 1;
  }
  return { start, end };
}

function buildVcardText(tag) {
  const p = tag.payload || {};
  const esc = (v) => String(v || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "FN:" + esc(p.fullName || tag.title || "Contact"),
  ];
  if (p.org) lines.push("ORG:" + esc(p.org));
  if (p.role) lines.push("TITLE:" + esc(p.role));
  if (p.phone) lines.push("TEL;TYPE=CELL:" + esc(p.phone));
  if (p.email) lines.push("EMAIL;TYPE=INTERNET:" + esc(p.email));
  if (p.website) lines.push("URL:" + esc(p.website));
  if (p.note) lines.push("NOTE:" + esc(p.note));
  lines.push("END:VCARD");
  return lines.join("\r\n") + "\r\n";
}

const STUDIO_ORIGIN = "https://warrendaisey.com";
const BLANK_NOTE_PLACEHOLDER = "Dynamic NFC tag — edit anytime in NFC Studio.";

function studioRecordUrl(id) {
  return STUDIO_ORIGIN + "/nfc/?record=" + encodeURIComponent(id);
}

// A tag is "blank" when whoever taps it would see nothing useful yet, so the
// whoever taps it can be offered a big Record / Assign button instead.
function isBlankTag(tag) {
  const p = tag.payload || {};
  const has = (v) => typeof v === "string" && v.trim() !== "";
  switch (tag.type) {
    case "voice":
      return !(tag.audioBytes > 0) && !(tag.photoBytes > 0);
    case "redirect":
      return !has(p.targetUrl);
    case "note": {
      const body = has(p.body) ? p.body.trim() : "";
      return (!body || body === BLANK_NOTE_PLACEHOLDER) && !has(p.linkUrl);
    }
    case "vcard":
      return !(has(p.fullName) || has(p.phone) || has(p.email) || has(p.website));
    case "wifi":
      return !has(p.ssid);
    default:
      return false;
  }
}

function renderPublicPage(tag, baseOrigin) {
  const named = hasRealTitle(tag.title);
  const rawTitle = named ? String(tag.title).trim() : "";
  const title = escHtml(rawTitle || "NFC Tag");
  const labelsHtml = Array.isArray(tag.labels) && tag.labels.length
    ? '<div class="label-pills" aria-label="Tags">' + tag.labels.map((l) => '<span class="label-pill">' + escHtml(l) + '</span>').join("") + '</div>'
    : "";
  const photoHtml = tag.photoBytes > 0
    ? '<figure class="tag-photo"><img src="' + escHtml(baseOrigin + "/t/" + tag.id + "/photo?v=" + Number(tag.photoVersion || 0)) + '" alt="' + escHtml(rawTitle ? "Photo of " + rawTitle : "Photo") + '" decoding="async"></figure>'
    : "";
  const updated = tag.updatedAt ? new Date(tag.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  const parts = [];
  parts.push('<!DOCTYPE html><html lang="en"><head>');
  parts.push('<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
  parts.push('<meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="#0f172a"><link rel="icon" href="/favicon.svg" type="image/svg+xml">');
  parts.push('<title>' + title + ' · NFC Tag</title>');
  parts.push('<style>');
  parts.push(':root{--bg:#0b1120;--card:#131c31;--card-2:#1b2742;--text:#f8fafc;--muted:#94a3b8;--accent:#38bdf8;--accent-2:#22c55e;--border:rgba(148,163,184,0.22);}');
  parts.push('@media(prefers-color-scheme:light){:root{--bg:#f1f5f9;--card:#ffffff;--card-2:#f8fafc;--text:#0f172a;--muted:#475569;--accent:#0284c7;--accent-2:#16a34a;--border:rgba(15,23,42,0.12);}}');
  parts.push('*{box-sizing:border-box;}html,body{margin:0;padding:0;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;}');
  parts.push('body{min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(20px,env(safe-area-inset-top)) 16px max(24px,env(safe-area-inset-bottom));}');
  parts.push('main{width:100%;max-width:520px;background:var(--card);border:1px solid var(--border);border-radius:24px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,0.25);}');
  parts.push('.badge{display:inline-flex;align-items:center;gap:6px;font-size:0.8rem;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:var(--accent);background:rgba(56,189,248,0.14);padding:6px 12px;border-radius:999px;margin-bottom:12px;}');
  parts.push('h1{margin:0 0 8px;font-size:clamp(1.6rem,5vw,2.1rem);line-height:1.2;letter-spacing:-0.02em;}');
  parts.push('.sub{margin:0 0 20px;color:var(--muted);font-size:0.95rem;}');
  parts.push('.big-btn{width:100%;min-height:76px;border:0;border-radius:18px;background:var(--accent);color:#fff;font-size:1.35rem;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:12px;text-decoration:none;padding:14px 20px;transition:transform 0.1s ease;}');
  parts.push('.big-btn:active{transform:scale(0.98);}.big-btn.secondary{background:var(--card-2);color:var(--text);border:1px solid var(--border);min-height:56px;font-size:1.05rem;font-weight:700;}.big-btn.green{background:var(--accent-2);}');
  parts.push('.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;}.row>*{flex:1 1 140px;}');
  parts.push('.panel{margin-top:18px;padding:18px;border-radius:16px;background:var(--card-2);border:1px solid var(--border);}');
  parts.push('.panel-label{font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:var(--muted);margin:0 0 8px;}');
  parts.push('.transcript{margin:0;font-size:1.25rem;line-height:1.55;white-space:pre-wrap;word-break:break-word;}');
  parts.push('.progress-wrap{margin-top:16px;}input[type=range]{width:100%;accent-color:var(--accent);height:28px;cursor:pointer;}');
  parts.push('.time-row{display:flex;justify-content:space-between;font-variant-numeric:tabular-nums;font-size:0.9rem;color:var(--muted);}');
  parts.push('.speed-row{display:flex;gap:8px;margin-top:12px;}.chip{border:1px solid var(--border);background:var(--card-2);color:var(--text);border-radius:999px;padding:8px 14px;font-weight:700;font-size:0.9rem;cursor:pointer;}.chip.active{background:var(--accent);color:#fff;border-color:transparent;}');
  parts.push('.kv{display:grid;gap:10px;}.kv-item{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;background:var(--card-2);border:1px solid var(--border);border-radius:14px;}.kv-k{font-size:0.85rem;color:var(--muted);font-weight:600;}.kv-v{font-size:1.05rem;font-weight:700;word-break:break-all;text-align:right;}');
  parts.push('footer{margin-top:18px;text-align:center;font-size:0.82rem;color:var(--muted);}.status{min-height:1.4em;margin-top:10px;font-size:0.95rem;color:var(--muted);text-align:center;}');
  parts.push('.setup-emoji{font-size:3.2rem;line-height:1;text-align:center;margin:4px 0 12px;}.setup-card{text-align:center;}.setup-card h1{margin-bottom:10px;}.setup-card .sub{margin-bottom:22px;font-size:1.02rem;line-height:1.5;}.setup-btn{min-height:92px;font-size:clamp(1.25rem,5.2vw,1.55rem);background:linear-gradient(135deg,#0ea5e9,#4f46e5);box-shadow:0 14px 30px rgba(79,70,229,0.35);border-radius:22px;}.setup-hint{margin:16px 0 0;color:var(--muted);font-size:0.9rem;line-height:1.5;}.setup-id{display:inline-block;margin-top:14px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:0.82rem;color:var(--muted);background:var(--card-2);border:1px dashed var(--border);border-radius:10px;padding:5px 10px;}.edit-footer{width:100%;max-width:520px;margin-top:28px;padding-top:18px;border-top:1px solid var(--border);display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;font-size:0.82rem;color:var(--muted);}.edit-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:10px 26px;border-radius:999px;border:1px solid var(--border);background:transparent;color:var(--muted);font-size:0.95rem;font-weight:700;text-decoration:none;}.edit-btn:hover,.edit-btn:focus-visible{color:var(--text);border-color:var(--muted);}.edit-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 18px;}.collection-link{color:var(--muted);font-size:0.88rem;font-weight:600;text-decoration:underline;text-underline-offset:3px;padding:8px 4px;}.collection-link:hover,.collection-link:focus-visible{color:var(--text);}');
  parts.push('.tag-photo{margin:4px 0 18px;border-radius:18px;overflow:hidden;background:var(--card-2);border:1px solid var(--border);}.tag-photo img{display:block;width:100%;height:auto;max-height:72vh;object-fit:contain;margin:0 auto;}');
  parts.push('.label-pills{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px;}.label-pill{display:inline-flex;align-items:center;font-size:0.82rem;font-weight:700;padding:5px 11px;border-radius:999px;background:var(--card-2);border:1px solid var(--border);color:var(--text);}');
  parts.push('.sub-first{margin-top:2px;}');
  parts.push('</style></head><body><main role="main">');

  const blank = isBlankTag(tag);
  const recordUrl = studioRecordUrl(tag.id);
  if (blank) {
    const typeLabel = tag.type === "voice" ? "🔊 Talking Tag" : tag.type === "note" ? "📝 Info Card" : tag.type === "redirect" ? "🔗 Dynamic Link" : tag.type === "vcard" ? "👤 Contact Card" : tag.type === "wifi" ? "📶 Wi-Fi Share" : "NFC Tag";
    parts.push('<div class="setup-card">');
    parts.push('<div class="setup-emoji" aria-hidden="true">✨</div>');
    parts.push('<div class="badge" aria-hidden="true">' + typeLabel + ' · Ready to set up</div>');
    parts.push('<h1>This tag is ready to be set up</h1>');
    parts.push('<p class="sub">' + (named ? title : "This tag") + ' doesn’t have anything on it yet. Record a voice message, or assign a link, note, contact, or Wi-Fi — the sticker never needs rewriting.</p>');
    parts.push('<a class="big-btn setup-btn" id="record-assign-btn" href="' + escHtml(recordUrl) + '">🎙️ Record / Assign This Tag</a>');
    parts.push('<p class="setup-hint">Opens NFC Studio — no app or login needed.</p>');
    parts.push('<span class="setup-id">Tag ID: ' + escHtml(tag.id) + '</span>');
    parts.push('</div>');
  } else if (tag.type === "voice") {
    const audioSrc = tag.audioBytes > 0 ? baseOrigin + "/a/" + tag.id + "?v=" + tag.audioVersion : "";
    const noteText = tag.payload && tag.payload.speakerNote ? escHtml(tag.payload.speakerNote) : (updated ? "Talking Tag · Updated " + escHtml(updated) : "Talking Tag");
    if (photoHtml) parts.push(photoHtml);
    if (named) parts.push('<h1>' + title + '</h1>');
    if (labelsHtml) parts.push(labelsHtml);
    parts.push('<div class="badge" aria-hidden="true">🔊 Talking Tag</div>');
    parts.push('<p class="sub">' + noteText + '</p>');
    if (audioSrc) {
      parts.push('<audio id="player" preload="metadata" playsinline src="' + escHtml(audioSrc) + '"></audio>');
      parts.push('<button id="play-btn" class="big-btn" type="button" aria-label="Play voice message">▶ Play Voice Message</button>');
      parts.push('<div class="progress-wrap"><input id="seek" type="range" min="0" max="1000" value="0" aria-label="Playback position"><div class="time-row"><span id="t-cur">0:00</span><span id="t-dur">0:00</span></div></div>');
      parts.push('<div class="speed-row" role="group" aria-label="Playback speed"><button class="chip" data-rate="0.85" type="button">0.85×</button><button class="chip active" data-rate="1" type="button">1×</button><button class="chip" data-rate="1.25" type="button">1.25×</button><button class="chip" data-rate="1.5" type="button">1.5×</button></div>');
      parts.push('<p id="status" class="status" role="status" aria-live="polite">Tap Play to listen.</p>');
      parts.push('<script>(function(){var a=document.getElementById("player"),b=document.getElementById("play-btn"),s=document.getElementById("seek"),c=document.getElementById("t-cur"),d=document.getElementById("t-dur"),st=document.getElementById("status");function f(x){if(!isFinite(x)||x<0)return"0:00";var m=Math.floor(x/60),r=Math.floor(x%60);return m+":"+(r<10?"0":"")+r;}function ui(){if(a.paused){b.textContent=a.ended?"↻ Replay Voice Message":"▶ Play Voice Message";b.setAttribute("aria-label",a.ended?"Replay voice message":"Play voice message");}else{b.textContent="⏸ Pause";b.setAttribute("aria-label","Pause voice message");}}b.addEventListener("click",function(){if(a.paused){if(a.ended)a.currentTime=0;a.play().then(function(){st.textContent="Playing…";ui();}).catch(function(){st.textContent="Tap again to start audio.";});}else{a.pause();st.textContent="Paused.";ui();}});a.addEventListener("loadedmetadata",function(){d.textContent=f(a.duration);});a.addEventListener("timeupdate",function(){c.textContent=f(a.currentTime);if(isFinite(a.duration)&&a.duration>0){s.value=String(Math.round((a.currentTime/a.duration)*1000));d.textContent=f(a.duration);}});a.addEventListener("ended",function(){st.textContent="Finished. Tap Replay to hear it again.";ui();});a.addEventListener("error",function(){st.textContent="Audio could not load on this device.";});s.addEventListener("input",function(){if(isFinite(a.duration)&&a.duration>0)a.currentTime=(Number(s.value)/1000)*a.duration;});document.querySelectorAll(".chip[data-rate]").forEach(function(ch){ch.addEventListener("click",function(){a.playbackRate=Number(ch.dataset.rate)||1;document.querySelectorAll(".chip[data-rate]").forEach(function(x){x.classList.remove("active");});ch.classList.add("active");});});})();</script>');
    } else {
      parts.push('<p class="status">No audio has been recorded for this tag yet.</p>');
    }
    if (tag.transcript) {
      parts.push('<section class="panel" aria-label="Transcript"><p class="panel-label">Transcript</p><p class="transcript">' + escHtml(tag.transcript) + '</p></section>');
    } else {
      parts.push('<section class="panel" aria-label="Transcript"><p class="panel-label">Transcript</p><p class="transcript" style="color:var(--muted);font-size:1rem;">No transcript available for this recording.</p></section>');
    }
  } else if (tag.type === "note") {
    const p = tag.payload || {};
    if (photoHtml) parts.push(photoHtml);
    if (named) parts.push('<h1>' + title + '</h1>');
    if (labelsHtml) parts.push(labelsHtml);
    parts.push('<div class="badge" aria-hidden="true">📝 Info Card</div>');
    parts.push('<p class="sub">Updated ' + escHtml(updated || "recently") + '</p>');
    parts.push('<section class="panel"><p class="transcript" id="note-body">' + escHtml(p.body || "") + '</p></section>');
    parts.push('<div class="row"><button id="speak-btn" class="big-btn secondary" type="button">🔊 Read Aloud</button>');
    if (p.linkUrl) parts.push('<a class="big-btn" style="min-height:56px;font-size:1.05rem;" href="' + escHtml(p.linkUrl) + '" rel="noopener noreferrer">' + escHtml(p.linkLabel || "Open Link") + ' ↗</a>');
    parts.push('</div><script>(function(){var b=document.getElementById("speak-btn");if(!("speechSynthesis" in window)){b.style.display="none";return;}b.addEventListener("click",function(){if(speechSynthesis.speaking){speechSynthesis.cancel();b.textContent="🔊 Read Aloud";return;}var u=new SpeechSynthesisUtterance(document.getElementById("note-body").textContent||"");u.onend=function(){b.textContent="🔊 Read Aloud";};b.textContent="⏹ Stop Reading";speechSynthesis.speak(u);});})();</script>');
  } else if (tag.type === "vcard") {
    const p = tag.payload || {};
    const name = escHtml(p.fullName || tag.title || "Contact");
    const sub = [p.role, p.org].filter(Boolean).map(escHtml).join(" · ");
    if (photoHtml) parts.push(photoHtml);
    parts.push('<h1>' + name + '</h1>');
    if (labelsHtml) parts.push(labelsHtml);
    parts.push('<div class="badge" aria-hidden="true">👤 Contact Card</div>');
    parts.push('<p class="sub">' + (sub || "Tap below to save this contact.") + '</p>');
    parts.push('<a class="big-btn green" href="' + escHtml(baseOrigin) + '/t/' + tag.id + '/vcard">＋ Save Contact (.vcf)</a>');
    parts.push('<div class="row">');
    if (p.phone) parts.push('<a class="big-btn secondary" href="tel:' + escHtml(p.phone) + '">📞 Call</a>');
    if (p.email) parts.push('<a class="big-btn secondary" href="mailto:' + escHtml(p.email) + '">✉ Email</a>');
    if (p.website) parts.push('<a class="big-btn secondary" href="' + escHtml(p.website) + '" rel="noopener noreferrer">🌐 Website</a>');
    parts.push('</div><div class="kv" style="margin-top:16px;">');
    if (p.phone) parts.push('<div class="kv-item"><span class="kv-k">Phone</span><span class="kv-v">' + escHtml(p.phone) + '</span></div>');
    if (p.email) parts.push('<div class="kv-item"><span class="kv-k">Email</span><span class="kv-v">' + escHtml(p.email) + '</span></div>');
    if (p.note) parts.push('<div class="kv-item"><span class="kv-k">Note</span><span class="kv-v" style="font-weight:500;">' + escHtml(p.note) + '</span></div>');
    parts.push('</div>');
  } else if (tag.type === "wifi") {
    const p = tag.payload || {};
    if (photoHtml) parts.push(photoHtml);
    parts.push('<h1>' + escHtml(p.ssid || tag.title || "Wi-Fi Network") + '</h1>');
    if (labelsHtml) parts.push(labelsHtml);
    parts.push('<div class="badge" aria-hidden="true">📶 Wi-Fi Share</div>');
    parts.push('<p class="sub">' + (p.security === "nopass" ? "Open Network" : escHtml(p.security || "WPA/WPA2")) + (p.note ? " · " + escHtml(p.note) : "") + '</p>');
    parts.push('<div class="kv"><div class="kv-item"><span class="kv-k">Network (SSID)</span><span class="kv-v">' + escHtml(p.ssid || "") + '</span></div>');
    if (p.security !== "nopass") {
      parts.push('<div class="kv-item"><span class="kv-k">Password</span><span class="kv-v" id="wifi-pass" data-pw="' + escHtml(p.password || "") + '">••••••••</span></div></div>');
      parts.push('<div class="row" style="margin-top:16px;"><button id="copy-pw" class="big-btn" style="min-height:60px;font-size:1.1rem;" type="button">📋 Copy Password</button><button id="toggle-pw" class="big-btn secondary" type="button">👁 Show</button></div><p id="wifi-status" class="status" role="status" aria-live="polite"></p>');
      parts.push('<script>(function(){var e=document.getElementById("wifi-pass"),pw=e?e.getAttribute("data-pw")||"":"",sh=false;document.getElementById("toggle-pw").addEventListener("click",function(ev){sh=!sh;e.textContent=sh?pw:"••••••••";ev.target.textContent=sh?"🙈 Hide":"👁 Show";});document.getElementById("copy-pw").addEventListener("click",function(){if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(pw).then(function(){document.getElementById("wifi-status").textContent="Password copied! Open Settings → Wi-Fi and paste.";}).catch(function(){sh=true;e.textContent=pw;document.getElementById("wifi-status").textContent="Couldn’t copy. Password is shown above — tap and hold to copy.";});}else{sh=true;e.textContent=pw;document.getElementById("wifi-status").textContent="Password shown above — tap and hold to copy.";}});})();</script>');
    } else {
      parts.push('</div>');
    }
  } else if (tag.type === "redirect") {
    const p = tag.payload || {};
    if (photoHtml) parts.push(photoHtml);
    if (named) parts.push('<h1>' + title + '</h1>');
    if (labelsHtml) parts.push(labelsHtml);
    parts.push('<div class="badge" aria-hidden="true">🔗 Dynamic Link</div>');
    parts.push('<p class="sub">' + (p.description ? escHtml(p.description) : "This NFC tag redirects to:") + '</p>');
    parts.push('<div class="panel"><p class="transcript" style="font-size:1rem;">' + escHtml(p.targetUrl || "No destination URL set yet.") + '</p></div>');
    if (p.targetUrl) parts.push('<div class="row" style="margin-top:16px;"><a class="big-btn" href="' + escHtml(p.targetUrl) + '" rel="noopener noreferrer">Open Destination ↗</a></div>');
  }

  if (blank) {
    parts.push('</main><footer>Powered by NFC Studio · No app required</footer></body></html>');
  } else {
    parts.push('</main><footer class="edit-footer"><div class="edit-actions"><a class="edit-btn" id="edit-btn" href="' + escHtml(recordUrl) + '">✏️ Edit</a><a class="collection-link" id="collection-link" href="' + STUDIO_ORIGIN + '/collection/">View Full Collection</a></div><span>Powered by NFC Studio · No app required</span></footer></body></html>');
  }
  return parts.join("");
}

export class NfcStore {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sql = state.storage.sql;
    this.ready = false;
  }

  init() {
    if (this.ready) return;
    this.sql.exec("CREATE TABLE IF NOT EXISTS tags (id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT NOT NULL, payload TEXT NOT NULL, transcript TEXT NOT NULL DEFAULT '', audio_mime TEXT NOT NULL DEFAULT '', audio_bytes INTEGER NOT NULL DEFAULT 0, audio_version INTEGER NOT NULL DEFAULT 0, scan_count INTEGER NOT NULL DEFAULT 0, last_scanned_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);");
    this.sql.exec("CREATE TABLE IF NOT EXISTS audio_chunks (tag_id TEXT NOT NULL, chunk_index INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (tag_id, chunk_index));");
    this.sql.exec("CREATE TABLE IF NOT EXISTS photo_chunks (tag_id TEXT NOT NULL, chunk_index INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (tag_id, chunk_index));");
    // Backwards-compatible migration: add optional name/labels/photo columns without touching existing rows.
    const cols = new Set([...this.sql.exec("PRAGMA table_info(tags)")].map((c) => c.name));
    if (!cols.has("labels")) this.sql.exec("ALTER TABLE tags ADD COLUMN labels TEXT NOT NULL DEFAULT '[]'");
    if (!cols.has("photo_mime")) this.sql.exec("ALTER TABLE tags ADD COLUMN photo_mime TEXT NOT NULL DEFAULT ''");
    if (!cols.has("photo_bytes")) this.sql.exec("ALTER TABLE tags ADD COLUMN photo_bytes INTEGER NOT NULL DEFAULT 0");
    if (!cols.has("photo_version")) this.sql.exec("ALTER TABLE tags ADD COLUMN photo_version INTEGER NOT NULL DEFAULT 0");
    this.ready = true;
  }

  getRow(id) {
    const rows = [...this.sql.exec("SELECT * FROM tags WHERE id = ?", id)];
    return rows.length ? rows[0] : null;
  }

  async fetch(request) {
    this.init();
    const url = new URL(request.url);
    const p = url.pathname;
    const baseOrigin = url.searchParams.get("origin") || "https://wd-nfc.wtdaisey.workers.dev";

    if (p === "/tags" && request.method === "GET") {
      const rows = [...this.sql.exec("SELECT * FROM tags ORDER BY updated_at DESC LIMIT ?", MAX_TAGS)];
      return Response.json({ tags: rows.map((r) => rowToTag(r, baseOrigin)) });
    }

    if (p === "/tags" && request.method === "POST") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") return Response.json({ error: "Invalid JSON." }, { status: 400 });
      const countRow = [...this.sql.exec("SELECT COUNT(*) AS c FROM tags")][0];
      if (Number(countRow.c) >= MAX_TAGS) {
        return Response.json({ error: "Tag limit reached (" + MAX_TAGS + "). Delete an old tag first." }, { status: 400 });
      }
      const type = TAG_TYPES.has(body.type) ? body.type : "voice";
      // Names are optional: store an empty title rather than an "Untitled …" placeholder.
      const title = str(body.title, 120).trim();
      const labels = cleanLabels(body.labels !== undefined ? body.labels : body.tags);
      const payload = cleanPayload(type, body.payload);
      if (type === "redirect" && !payload.targetUrl) {
        return Response.json({ error: "Please enter a valid http:// or https:// destination URL." }, { status: 400 });
      }
      let id = validId(body.id) ? body.id : createId(8);
      if (this.getRow(id)) id = createId(8);
      const now = new Date().toISOString();
      const transcript = str(body.transcript, 4000).trim();
      this.sql.exec(
        "INSERT INTO tags (id, type, title, payload, transcript, labels, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        id, type, title, JSON.stringify(payload), transcript, JSON.stringify(labels), now, now
      );
      return Response.json({ ok: true, tag: rowToTag(this.getRow(id), baseOrigin) }, { status: 201 });
    }

    const tagMatch = /^\/tags\/([0-9A-Za-z_-]{6,24})$/.exec(p);
    if (tagMatch) {
      const id = tagMatch[1];
      const existing = this.getRow(id);
      if (!existing) return Response.json({ error: "Tag not found." }, { status: 404 });

      if (request.method === "GET") return Response.json({ tag: rowToTag(existing, baseOrigin) });

      if (request.method === "PATCH") {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") return Response.json({ error: "Invalid JSON." }, { status: 400 });
        const nextType = body.type && TAG_TYPES.has(body.type) ? body.type : existing.type;
        const nextTitle = body.title !== undefined ? str(body.title, 120).trim() : existing.title;
        const labelsIn = body.labels !== undefined ? body.labels : body.tags;
        const nextLabels = labelsIn !== undefined ? cleanLabels(labelsIn) : parseStoredLabels(existing.labels);
        let curPayload = {};
        try { curPayload = JSON.parse(existing.payload || "{}"); } catch {}
        const nextPayload = body.payload !== undefined
          ? cleanPayload(nextType, nextType === existing.type ? Object.assign({}, curPayload, body.payload) : body.payload)
          : cleanPayload(nextType, curPayload);
        if (nextType === "redirect" && !nextPayload.targetUrl) {
          return Response.json({ error: "Please enter a valid http:// or https:// destination URL." }, { status: 400 });
        }
        const nextTranscript = body.transcript !== undefined ? str(body.transcript, 4000).trim() : existing.transcript;
        const now = new Date().toISOString();
        this.sql.exec(
          "UPDATE tags SET type = ?, title = ?, payload = ?, transcript = ?, labels = ?, updated_at = ? WHERE id = ?",
          nextType, nextTitle, JSON.stringify(nextPayload), nextTranscript, JSON.stringify(nextLabels), now, id
        );
        return Response.json({ ok: true, tag: rowToTag(this.getRow(id), baseOrigin) });
      }

      if (request.method === "DELETE") {
        this.sql.exec("DELETE FROM audio_chunks WHERE tag_id = ?", id);
        this.sql.exec("DELETE FROM photo_chunks WHERE tag_id = ?", id);
        this.sql.exec("DELETE FROM tags WHERE id = ?", id);
        return Response.json({ ok: true, deleted: id });
      }
    }

    const audioMatch = /^\/tags\/([0-9A-Za-z_-]{6,24})\/audio$/.exec(p);
    if (audioMatch && request.method === "PUT") {
      const id = audioMatch[1];
      const existing = this.getRow(id);
      if (!existing) return Response.json({ error: "Tag not found." }, { status: 404 });
      const mime = sanitizeMime(request.headers.get("X-Audio-Mime") || request.headers.get("Content-Type"));
      const decodedTranscript = decodeHeader(request.headers.get("X-Transcript") || "");
      if (decodedTranscript === null) return Response.json({ error: "Invalid transcript." }, { status: 400 });
      const transcript = str(decodedTranscript, 4000).trim();
      const durationSec = Number(request.headers.get("X-Duration-Sec") || "0");
      const buf = new Uint8Array(await request.arrayBuffer());
      if (buf.length < 64) return Response.json({ error: "Audio recording was empty." }, { status: 400 });
      if (buf.length > MAX_AUDIO_BYTES) return Response.json({ error: "Audio exceeds 4 MB limit." }, { status: 413 });

      this.sql.exec("BEGIN");
      try {
        this.sql.exec("DELETE FROM audio_chunks WHERE tag_id = ?", id);
        let idx = 0;
        for (let off = 0; off < buf.length; off += CHUNK_SIZE) {
          const slice = buf.subarray(off, Math.min(off + CHUNK_SIZE, buf.length));
          this.sql.exec("INSERT INTO audio_chunks (tag_id, chunk_index, data) VALUES (?, ?, ?)", id, idx++, slice);
        }
        this.sql.exec("COMMIT");
      } catch (err) {
        try { this.sql.exec("ROLLBACK"); } catch {}
        throw err;
      }
      let curPayload = {};
      try { curPayload = JSON.parse(existing.payload || "{}"); } catch {}
      if (Number.isFinite(durationSec) && durationSec > 0) curPayload.durationSec = Math.round(durationSec * 10) / 10;
      const now = new Date().toISOString();
      const nextVer = Number(existing.audio_version || 0) + 1;
      const finalTranscript = transcript || existing.transcript || "";
      this.sql.exec(
        "UPDATE tags SET type = 'voice', payload = ?, transcript = ?, audio_mime = ?, audio_bytes = ?, audio_version = ?, updated_at = ? WHERE id = ?",
        JSON.stringify(curPayload), finalTranscript, mime, buf.length, nextVer, now, id
      );
      return Response.json({ ok: true, tag: rowToTag(this.getRow(id), baseOrigin) });
    }

    const photoMatch = /^\/photos\/([0-9A-Za-z_-]{6,24})$/.exec(p);
    if (photoMatch) {
      const id = photoMatch[1];
      const existing = this.getRow(id);
      if (request.method === "PUT") {
        if (!existing) return Response.json({ error: "Tag not found." }, { status: 404 });
        const buf = new Uint8Array(await request.arrayBuffer());
        if (buf.length > MAX_PHOTO_BYTES) return Response.json({ error: "Photo exceeds 3 MB limit." }, { status: 413 });
        const mime = sniffImageMime(buf);
        if (!mime) return Response.json({ error: "That file doesn't look like a photo (JPEG, PNG, WebP, GIF, or HEIC)." }, { status: 400 });
        this.sql.exec("BEGIN");
        try {
          this.sql.exec("DELETE FROM photo_chunks WHERE tag_id = ?", id);
          let idx = 0;
          for (let off = 0; off < buf.length; off += CHUNK_SIZE) {
            this.sql.exec("INSERT INTO photo_chunks (tag_id, chunk_index, data) VALUES (?, ?, ?)", id, idx++, buf.subarray(off, Math.min(off + CHUNK_SIZE, buf.length)));
          }
          this.sql.exec("COMMIT");
        } catch (err) {
          try { this.sql.exec("ROLLBACK"); } catch {}
          throw err;
        }
        const now = new Date().toISOString();
        this.sql.exec("UPDATE tags SET photo_mime = ?, photo_bytes = ?, photo_version = ?, updated_at = ? WHERE id = ?", mime, buf.length, Number(existing.photo_version || 0) + 1, now, id);
        return Response.json({ ok: true, tag: rowToTag(this.getRow(id), baseOrigin) });
      }
      if (request.method === "DELETE") {
        if (!existing) return Response.json({ error: "Tag not found." }, { status: 404 });
        this.sql.exec("DELETE FROM photo_chunks WHERE tag_id = ?", id);
        this.sql.exec("UPDATE tags SET photo_mime = '', photo_bytes = 0, photo_version = ?, updated_at = ? WHERE id = ?", Number(existing.photo_version || 0) + 1, new Date().toISOString(), id);
        return Response.json({ ok: true, tag: rowToTag(this.getRow(id), baseOrigin) });
      }
      if (request.method === "GET" || request.method === "HEAD") {
        if (!existing || !Number(existing.photo_bytes || 0)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*", "X-Content-Type-Options": "nosniff" } });
        const total = Number(existing.photo_bytes);
        const versioned = url.searchParams.has("v");
        const headers = {
          "Content-Type": existing.photo_mime || "image/jpeg",
          "Content-Length": String(total),
          "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300",
          "Access-Control-Allow-Origin": "*",
          "X-Content-Type-Options": "nosniff",
          "X-Robots-Tag": "noindex, nofollow",
          "ETag": '"p-' + id + "-" + Number(existing.photo_version || 0) + '"',
        };
        if (request.method === "HEAD") return new Response(null, { status: 200, headers });
        const rows = [...this.sql.exec("SELECT data FROM photo_chunks WHERE tag_id = ? ORDER BY chunk_index ASC", id)];
        const full = new Uint8Array(total);
        let pos = 0;
        for (const r of rows) {
          const chunk = r.data instanceof Uint8Array ? r.data : new Uint8Array(r.data);
          full.set(chunk, pos);
          pos += chunk.length;
        }
        return new Response(full, { status: 200, headers });
      }
    }

    const publicScanMatch = /^\/scan\/([0-9A-Za-z_-]{6,24})$/.exec(p);
    if (publicScanMatch && request.method === "POST") {
      const id = publicScanMatch[1];
      const existing = this.getRow(id);
      if (!existing) return Response.json({ error: "Not found" }, { status: 404 });
      const countScan = url.searchParams.get("count") !== "0";
      if (countScan) {
        const now = new Date().toISOString();
        this.sql.exec("UPDATE tags SET scan_count = scan_count + 1, last_scanned_at = ? WHERE id = ?", now, id);
      }
      return Response.json({ tag: rowToTag(this.getRow(id), baseOrigin) });
    }

    const audioReadMatch = /^\/audio\/([0-9A-Za-z_-]{6,24})$/.exec(p);
    if (audioReadMatch && (request.method === "GET" || request.method === "HEAD")) {
      const id = audioReadMatch[1];
      const existing = this.getRow(id);
      if (!existing || !existing.audio_bytes) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*", "X-Content-Type-Options": "nosniff" } });
      const total = Number(existing.audio_bytes);
      const mime = existing.audio_mime || "audio/webm";
      const rangeHeader = request.headers.get("Range");

      const baseHeaders = {
        "Content-Type": mime,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Expose-Headers": "Content-Range, Content-Length, Accept-Ranges",
        "X-Content-Type-Options": "nosniff",
      };

      if (request.method === "HEAD") {
        baseHeaders["Content-Length"] = String(total);
        return new Response(null, { status: 200, headers: baseHeaders });
      }

      const rows = [...this.sql.exec("SELECT data FROM audio_chunks WHERE tag_id = ? ORDER BY chunk_index ASC", id)];
      const full = new Uint8Array(total);
      let pos = 0;
      for (const r of rows) {
        const chunk = r.data instanceof Uint8Array ? r.data : new Uint8Array(r.data);
        full.set(chunk, pos);
        pos += chunk.length;
      }

      if (rangeHeader) {
        const parsed = parseRange(rangeHeader, total);
        if (parsed === "invalid") {
          return new Response(null, {
            status: 416,
            headers: Object.assign({}, baseHeaders, { "Content-Range": "bytes */" + total }),
          });
        }
        if (parsed) {
          const slice = full.subarray(parsed.start, parsed.end + 1);
          return new Response(slice, {
            status: 206,
            headers: Object.assign({}, baseHeaders, {
              "Content-Range": "bytes " + parsed.start + "-" + parsed.end + "/" + total,
              "Content-Length": String(slice.length),
            }),
          });
        }
      }

      baseHeaders["Content-Length"] = String(total);
      return new Response(full, { status: 200, headers: baseHeaders });
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  }
}

async function transcribeWithWhisper(env, bytes) {
  if (!env.AI || !bytes || bytes.length < 100 || bytes.length > 3 * 1024 * 1024) {
    return { text: "", status: "skipped" };
  }
  try {
    const res = await env.AI.run(WHISPER_MODEL, { audio: Array.from(bytes) });
    const text = str(res && res.text, 4000).trim();
    return { text, status: text ? "ok" : "empty" };
  } catch (e) {
    return { text: "", status: "error", error: String(e && e.message || e) };
  }
}

export default {
  async fetch(request, env) {
    let origin = "";
    try {
    const url = new URL(request.url);
    const p = url.pathname;
    const baseOrigin = url.origin;

        if ((p === "/favicon.ico" || p === "/favicon.svg") && request.method === "GET") {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#0ea5e9"/><circle cx="24" cy="32" r="5" fill="#fff"/><path d="M33 23a13 13 0 0 1 0 18" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M41 16a23 23 0 0 1 0 32" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>';
      return new Response(svg, { status: 200, headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
    }

    if (p === "/health" && request.method === "GET") {
      return json({ ok: true, service: "wd-nfc", version: "1.0.0" }, 200, allowedOrigin(request, env));
    }

    const stub = env.NFC ? env.NFC.get(env.NFC.idFromName("studio")) : null;
    if (!stub && (p.startsWith("/a/") || p.startsWith("/p/") || p.startsWith("/t/"))) {
      return new Response("NFC storage is not bound.", { status: 503, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    }

    const pubAudio = /^\/a\/([0-9A-Za-z_-]{6,24})$/.exec(p);
    if (pubAudio && (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS")) {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET,HEAD,OPTIONS",
            "Access-Control-Allow-Headers": "Range",
          },
        });
      }
      const headers = new Headers();
      if (request.headers.get("Range")) headers.set("Range", request.headers.get("Range"));
      return stub.fetch("https://nfc/audio/" + pubAudio[1], { method: request.method, headers });
    }

    const pubPhoto = /^\/(?:t|p)\/([0-9A-Za-z_-]{6,24})\/photo$/.exec(p) || /^\/p\/([0-9A-Za-z_-]{6,24})$/.exec(p);
    if (pubPhoto && (request.method === "GET" || request.method === "HEAD")) {
      const q = url.searchParams.has("v") ? "?v=" + encodeURIComponent(url.searchParams.get("v")) : "";
      return stub.fetch("https://nfc/photos/" + pubPhoto[1] + q, { method: request.method });
    }

    const pubVcard = /^\/t\/([0-9A-Za-z_-]{6,24})\/vcard$/.exec(p);
    if (pubVcard && request.method === "GET") {
      const res = await stub.fetch("https://nfc/scan/" + pubVcard[1] + "?count=0&origin=" + encodeURIComponent(baseOrigin), { method: "POST" });
      if (!res.ok) return new Response("Contact not found", { status: 404 });
      const { tag } = await res.json();
      const vcf = buildVcardText(tag);
      const slug = (tag.payload && tag.payload.fullName || tag.title || "contact").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "contact";
      return new Response(vcf, {
        status: 200,
        headers: {
          "Content-Type": "text/vcard; charset=utf-8",
          "Content-Disposition": "attachment; filename=\"" + slug + ".vcf\"",
          "Cache-Control": "no-store",
        },
      });
    }

    const pubTag = /^\/t\/([0-9A-Za-z_-]{6,24})\/?$/.exec(p);
    if (pubTag && request.method === "GET") {
      const preview = url.searchParams.get("preview") === "1";
      const res = await stub.fetch(
        "https://nfc/scan/" + pubTag[1] + "?count=" + (preview ? "0" : "1") + "&origin=" + encodeURIComponent(baseOrigin),
        { method: "POST" }
      );
      if (!res.ok) {
        return new Response(
          '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tag Not Found</title></head><body style="font-family:system-ui,sans-serif;background:#0b1120;color:#f8fafc;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center;"><div><h1>Tag not found</h1><p style="color:#94a3b8;">This NFC tag may have been deleted or not set up yet.</p></div></body></html>',
          { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
        );
      }
      const { tag } = await res.json();
      if (tag.type === "redirect" && !preview && tag.payload && tag.payload.targetUrl) {
        return new Response(null, {
          status: 302,
          headers: { Location: tag.payload.targetUrl, "Cache-Control": "no-store" },
        });
      }
      const html = renderPublicPage(tag, baseOrigin);
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    }

    // Open API: no owner key required. A cached client may still send
    // Authorization or X-Assistant-Key; those headers are ignored.
    origin = allowedOrigin(request, env);
    if (request.method === "OPTIONS") {
      if (!origin) return new Response(null, { status: 403, headers: { "X-Content-Type-Options": "nosniff" } });
      const headers = corsHeaders(origin);
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(null, { status: 204, headers });
    }
    if (!origin && request.headers.get("Origin")) {
      return json({ error: "This origin can’t call the worker." }, 403, "");
    }
    if (!stub) return json({ error: "NFC storage is not bound." }, 503, origin);

    try {
      if (p === "/api/tags" && request.method === "GET") {
        const res = await stub.fetch("https://nfc/tags?origin=" + encodeURIComponent(baseOrigin));
        const data = await res.json().catch(() => null);
        if (!data || typeof data !== "object") return json({ error: "The tag store returned an unreadable response." }, 502, origin);
        return json(data, res.status, origin);
      }

      if (p === "/api/tags" && request.method === "POST") {
        const res = await stub.fetch("https://nfc/tags?origin=" + encodeURIComponent(baseOrigin), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: await request.text(),
        });
        const data = await res.json().catch(() => null);
        if (!data || typeof data !== "object") return json({ error: "The tag store returned an unreadable response." }, 502, origin);
        return json(data, res.status, origin);
      }

      const apiTag = /^\/api\/tags\/([0-9A-Za-z_-]{6,24})$/.exec(p);
      if (apiTag && (request.method === "GET" || request.method === "PATCH" || request.method === "DELETE")) {
        const res = await stub.fetch("https://nfc/tags/" + apiTag[1] + "?origin=" + encodeURIComponent(baseOrigin), {
          method: request.method,
          headers: request.method === "PATCH" ? { "Content-Type": "application/json" } : undefined,
          body: request.method === "PATCH" ? await request.text() : undefined,
        });
        const data = await res.json().catch(() => null);
        if (!data || typeof data !== "object") return json({ error: "The tag store returned an unreadable response." }, 502, origin);
        return json(data, res.status, origin);
      }

      const apiPhoto = /^\/api\/tags\/([0-9A-Za-z_-]{6,24})\/photo$/.exec(p);
      if (apiPhoto && (request.method === "POST" || request.method === "PUT" || request.method === "DELETE")) {
        const init = { method: request.method === "DELETE" ? "DELETE" : "PUT" };
        if (request.method !== "DELETE") {
          const len = Number(request.headers.get("Content-Length") || "0");
          if (len > MAX_PHOTO_BYTES) return json({ error: "Photo exceeds 3 MB limit." }, 413, origin);
          init.body = await request.arrayBuffer();
          if (init.body.byteLength > MAX_PHOTO_BYTES) return json({ error: "Photo exceeds 3 MB limit." }, 413, origin);
          init.headers = { "Content-Type": "application/octet-stream" };
        }
        const res = await stub.fetch("https://nfc/photos/" + apiPhoto[1] + "?origin=" + encodeURIComponent(baseOrigin), init);
        const data = await res.json().catch(() => null);
        if (!data || typeof data !== "object") return json({ error: "The tag store returned an unreadable response." }, 502, origin);
        return json(data, res.status, origin);
      }

      const apiAudio = /^\/api\/tags\/([0-9A-Za-z_-]{6,24})\/audio$/.exec(p);
      if (apiAudio && request.method === "POST") {
        const id = apiAudio[1];
        const ct = (request.headers.get("Content-Type") || "").toLowerCase();
        let bytes;
        let mime = "audio/webm";
        let manualTranscript = "";
        let durationSec = 0;

        if (ct.includes("application/json")) {
          const body = await request.json().catch(() => null);
          const b64 = body && typeof body.audioBase64 === "string" ? body.audioBase64 : "";
          if (!b64) return json({ error: "Missing audioBase64." }, 400, origin);
          const match = /^data:([^;]+);base64,/.exec(b64);
          mime = sanitizeMime(body.mimeType || (match && match[1]) || "audio/webm");
          const cleanB64 = b64.replace(/^data:[^;]+;base64,/, "");
          let bin;
          try { bin = atob(cleanB64); } catch { return json({ error: "That audio wasn’t valid base64." }, 400, origin); }
          bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          manualTranscript = str(body.transcript, 4000).trim();
          durationSec = Number(body.durationSec || 0);
        } else {
          mime = sanitizeMime(ct || "audio/webm");
          bytes = new Uint8Array(await request.arrayBuffer());
          durationSec = Number(url.searchParams.get("duration") || "0");
        }

        if (!bytes || bytes.length < 64) return json({ error: "Audio clip was too short." }, 400, origin);
        if (bytes.length > MAX_AUDIO_BYTES) return json({ error: "Audio clip exceeds 4 MB limit." }, 413, origin);

        let transcript = manualTranscript;
        let transcriptStatus = manualTranscript ? "manual" : "skipped";
        if (!transcript) {
          const w = await transcribeWithWhisper(env, bytes);
          transcript = w.text;
          transcriptStatus = w.status;
        }

        const res = await stub.fetch("https://nfc/tags/" + id + "/audio?origin=" + encodeURIComponent(baseOrigin), {
          method: "PUT",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-Audio-Mime": mime,
            "X-Transcript": encodeURIComponent(transcript),
            "X-Duration-Sec": String(Number.isFinite(durationSec) ? durationSec : 0),
          },
          body: bytes,
        });
        const data = await res.json().catch(() => null);
        if (!data || typeof data !== "object") return json({ error: "The tag store returned an unreadable response." }, 502, origin);
        data.transcriptStatus = transcriptStatus;
        return json(data, res.status, origin);
      }

      return json({ error: "Not found." }, 404, origin);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 500, origin);
    }
    } catch (e) {
      const badUrl = e instanceof URIError || /invalid url|uri malformed/i.test(String(e && e.message || ""));
      return json({ error: badUrl ? "That address isn’t valid." : "The NFC worker failed." }, badUrl ? 400 : 500, origin || allowedOrigin(request, env));
    }
  },
};
