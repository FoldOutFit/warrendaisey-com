/* Pull a recipe out of a public video link without a new API key.
   YouTube: the description, plus the public frame images i.ytimg.com already hosts.
   TikTok: the caption and cover image baked into the page. The video file itself is blocked.
   Instagram: the caption stays behind a login, so this says so instead of pretending. */

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const VISUAL = /dough|knead|sauce|simmer|batter|mix|fold|brown|fry|bake|roast|whisk|reduce|thicken|glaze|melt|toast|sear|chop|slice|dice|zest|toss|stir|pour|spread/;

export function parseVideoUrl(input) {
  let url;
  try { url = new URL(String(input || "").trim()); }
  catch { return { error: "Paste a full YouTube, TikTok, or Instagram link." }; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { error: "Paste a full YouTube, TikTok, or Instagram link." };
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtu.be" || host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
    const id = youtubeId(url);
    if (!id) return { error: "That YouTube link doesn’t point at a video." };
    return { platform: "youtube", id, canonical: "https://www.youtube.com/shorts/" + id };
  }
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    return { platform: "tiktok", id: "", canonical: url.toString() };
  }
  if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    const reel = url.pathname.match(/\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/);
    if (!reel) return { error: "Paste the link to a Reel or a post, not the Instagram home page." };
    return { platform: "instagram", id: reel[1], canonical: "https://www.instagram.com/reel/" + reel[1] + "/" };
  }
  return { error: "Paste a YouTube, TikTok, or Instagram link." };
}

function youtubeId(url) {
  if (url.hostname.replace(/^www\./, "") === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0] || "";
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
  }
  const v = url.searchParams.get("v") || "";
  if (/^[A-Za-z0-9_-]{11}$/.test(v)) return v;
  const parts = url.pathname.split("/").filter(Boolean);
  const slot = parts.findIndex((part) => part === "shorts" || part === "embed" || part === "live" || part === "v");
  const id = slot >= 0 ? parts[slot + 1] || "" : "";
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
}

export function youtubeDescription(html) {
  const direct = readJsonString(html, "shortDescription");
  if (direct.length > 40) return direct;
  const at = html.indexOf('"attributedDescriptionBodyText"');
  if (at < 0) return direct;
  const content = readJsonString(html.slice(at, at + 20000), "content");
  return content.length > direct.length ? content : direct;
}

export function readJsonString(html, key) {
  const marker = '"' + key + '":"';
  const start = html.indexOf(marker);
  if (start < 0) return "";
  let i = start + marker.length;
  let out = "";
  while (i < html.length) {
    const ch = html[i];
    if (ch === "\\") {
      const next = html[i + 1];
      if (next === "n") out += "\n";
      else if (next === "t") out += "\t";
      else if (next === "u" && /^[0-9a-fA-F]{4}/.test(html.slice(i + 2, i + 6))) {
        out += String.fromCharCode(parseInt(html.slice(i + 2, i + 6), 16));
        i += 6;
        continue;
      } else out += next || "";
      i += 2;
      continue;
    }
    if (ch === '"') break;
    out += ch;
    i++;
  }
  return out;
}

function extractObject(html, marker) {
  const start = html.indexOf(marker);
  if (start < 0) return null;
  const i = start + marker.length;
  if (html[i] !== "{") return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let j = i; j < html.length && j < i + 800000; j++) {
    const ch = html[j];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(html.slice(i, j + 1)); } catch { return null; }
      }
    }
  }
  return null;
}

async function getText(url) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", Accept: "text/html" },
    signal: AbortSignal.timeout(10000)
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, url: res.url, text };
}

async function frameOk(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) return false;
  const buf = await res.arrayBuffer();
  return buf.byteLength > 8000;
}

export function assignFrames(steps, frames) {
  const list = (Array.isArray(steps) ? steps : []).map((step) => {
    if (typeof step === "string") return { text: step, image: null };
    return { text: step && step.text || "", image: step && step.image || null };
  }).filter((step) => step.text);
  const pictures = (Array.isArray(frames) ? frames : []).filter((frame) => frame && frame.url);
  const visual = [];
  list.forEach((step, index) => { if (VISUAL.test(step.text)) visual.push(index); });
  const targets = visual.length ? visual : list.map((_, index) => index);
  pictures.forEach((frame, n) => {
    if (!list.length) return;
    const index = targets[Math.min(n, targets.length - 1)];
    if (!list[index].image) list[index].image = { source: "video", url: frame.url, credit: frame.credit || "", license: "", page: frame.page || "" };
  });
  return list.map((step) => step.image ? step : step.text);
}

async function youtube(parsed) {
  const page = await getText("https://www.youtube.com/watch?v=" + parsed.id + "&hl=en");
  if (!page.ok || page.text.length < 1000) {
    const error = new Error("YouTube didn’t return that video. Try the share link again.");
    error.status = 502;
    throw error;
  }
  const description = youtubeDescription(page.text);
  let oembed = {};
  try {
    const res = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(parsed.canonical), { headers: { "User-Agent": UA } });
    if (res.ok) oembed = await res.json().catch(() => ({}));
  } catch { /* the watch page title still stands */ }
  const frames = [];
  for (const name of ["sd1", "sd2", "sd3"]) {
    const url = "https://i.ytimg.com/vi/" + parsed.id + "/" + name + ".jpg";
    if (await frameOk(url)) frames.push({ url, credit: oembed.author_name || "", page: parsed.canonical });
  }
  const thumb = oembed.thumbnail_url || "https://i.ytimg.com/vi/" + parsed.id + "/hqdefault.jpg";
  const limits = [];
  if (!description || description.length < 40) limits.push("YouTube didn’t include a description, so there may be nothing to turn into a recipe.");
  limits.push(frames.length
    ? "These are a few moments YouTube publishes from the video, matched to steps that look visual. They are not a frame of every second."
    : "YouTube didn’t publish extra frames for this video. The thumbnail is saved with the recipe.");
  return {
    platform: "youtube",
    text: [oembed.title || "", description].filter(Boolean).join("\n\n"),
    title: oembed.title || readJsonString(page.text, "title"),
    source: {
      title: oembed.title || "",
      author: oembed.author_name || "",
      authorUrl: oembed.author_url || "",
      url: parsed.canonical,
      thumbnail: thumb
    },
    frames,
    limits
  };
}

async function tiktok(parsed) {
  let pageUrl = parsed.canonical;
  const first = await getText(pageUrl);
  pageUrl = first.url || pageUrl;
  const again = pageUrl === first.url ? first : await getText(pageUrl);
  const item = extractObject(again.text, '"itemStruct":');
  const desc = item && typeof item.desc === "string" ? item.desc : "";
  const author = item && item.author && (item.author.nickname || item.author.uniqueId) || "";
  const authorId = item && item.author && item.author.uniqueId || "";
  const cover = item && item.video && (item.video.originCover || item.video.cover) || "";
  if (!desc) {
    const error = new Error("TikTok didn’t include a caption for that video. The app can only read the caption, not the picture track.");
    error.status = 422;
    throw error;
  }
  let thumbnail = "";
  if (typeof cover === "string" && cover.startsWith("https://")) {
    thumbnail = await inlineImage(cover.replace(/\\u002F/g, "/"));
  }
  return {
    platform: "tiktok",
    text: desc,
    title: desc.split("\n")[0].slice(0, 120),
    source: {
      title: desc.split("\n")[0].slice(0, 120),
      author,
      authorUrl: authorId ? "https://www.tiktok.com/@" + authorId : pageUrl,
      url: pageUrl,
      thumbnail
    },
    frames: [],
    limits: ["TikTok doesn’t hand over the video file, so there is no frame for each step. The cover photo is saved with the recipe when TikTok included one."]
  };
}

async function inlineImage(url) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "image/jpeg,image/*" } });
    if (!res.ok) return url;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length || bytes.length > 180000) return url;
    const type = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
    if (!/^image\/(?:jpeg|png|webp)$/.test(type)) return url;
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return "data:" + type + ";base64," + btoa(bin);
  } catch {
    return url;
  }
}

function instagram(parsed) {
  const error = new Error("Instagram doesn’t share the caption or the video without a login. Paste the caption into the form, or use a YouTube or TikTok link.");
  error.status = 422;
  error.platform = parsed.platform;
  return error;
}

export async function fetchVideo(input) {
  const parsed = parseVideoUrl(input);
  if (parsed.error) {
    const error = new Error(parsed.error);
    error.status = 400;
    throw error;
  }
  if (parsed.platform === "instagram") throw instagram(parsed);
  if (parsed.platform === "youtube") return youtube(parsed);
  return tiktok(parsed);
}
