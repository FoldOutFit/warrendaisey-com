/* Turns The Morning Newspaper's notes into the AI News app's daily edition shape.
   Inputs (all optional, per date):
     <notes>/YYYY-MM-DD-research.md   sections "AI NEWS" and "ONE COOL THING / TRY THIS WITH AI"
     <notes>/body-YYYY-MM-DD.html     printed boxes "Artificial Intelligence", "AI Briefs", "Try This With AI"
   Output edition (see ai/README.md):
     { date, lead, stories[], quick[], briefs, try, origin }
   Nothing here invents facts: every field is copied from the notes, and a
   parenthetical like "(headline level only)" becomes a caveat badge. */

const MONTHS = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
const DATE_RE = new RegExp("\\b(?:" + MONTHS + ")[a-z]*\\.? \\d{1,2}(?:[–-]\\d{1,2})?(?:, 20\\d\\d)?", "i");
const URL_RE = /https?:\/\/[^\s<>"')\];]+/g;
const CAVEAT_RE = /headline[- ]level|headline and search summary|summary[- ]level|search[- ]summary|search snippet|not retrieved|not fully fetched|unverified|unconfirmed|single-source|secondary|company claims|vendor-reported|per search summary|check details|confirm on page/i;

export function decode(s) {
  return String(s || "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&rsquo;/g, "’").replace(/&lsquo;/g, "‘")
    .replace(/&ldquo;/g, "“").replace(/&rdquo;/g, "”").replace(/&mdash;/g, "—").replace(/&ndash;/g, "–")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function plain(md) {
  return String(md || "")
    .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1").replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ").trim();
}

function trimUrl(u) { return u.replace(/[).,;:]+$/, ""); }
function urlsIn(text) { return (String(text).match(URL_RE) || []).map(trimUrl); }
function hostName(u) {
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; }
}

/* A source credit like "The Verge, Oct 30 https://…" or "Sources: OpenAI https://… ; TechCrunch https://…" */
export function parseSources(credit) {
  const out = [];
  for (let seg of String(credit || "").split(/\s*;\s*/)) {
    seg = seg.trim();
    if (!seg) continue;
    const urls = urlsIn(seg);
    let label = seg.replace(URL_RE, "").replace(/\(\s*(?:headline )?(?:via )?\s*\)/gi, "");
    label = label.replace(/\([^)]*\)/g, " ").replace(/^\s*(?:Sources?|Also)\s*:\s*/i, "").replace(/\s+/g, " ").trim();
    const date = (label.match(DATE_RE) || [""])[0];
    let name = label.replace(/^[-–—\s]+/, "");
    name = name.split(/\s*,\s*/)[0].replace(/["“”].*$/, "").replace(DATE_RE, "").replace(/[\s:–—-]+$/, "").trim();
    if (!name && urls[0]) name = hostName(urls[0]);
    if (!name && !urls.length) continue;
    if (!urls.length && (name.length > 45 || /^[a-z]/.test(name) || /[—]|\)/.test(name))) continue;
    out.push({ name: name.slice(0, 80), ...(date ? { date } : {}), ...(urls[0] ? { url: urls[0] } : {}) });
    for (const extra of urls.slice(1)) out.push({ name: hostName(extra), url: extra });
  }
  return dedupeSources(out);
}

function cleanName(n) {
  return String(n || "")
    .replace(/^(?:also covered by|via)\s+/i, "").replace(/\s+via$/i, "").replace(/\s+\(.*$/, "")
    .replace(/[\s.:*)(-]+$/, "").replace(/^[\s*)(-]+/, "").trim();
}

function dedupeSources(list) {
  list = list.map((x) => ({ ...x, name: cleanName(x.name) })).map((x) => (!/[A-Za-z0-9]/.test(x.name) || /^(?:also|via)$/i.test(x.name) ? { ...x, name: x.url ? hostName(x.url) : "" } : x))
    .filter((x) => x.name && (x.url || x.name.split(/\s+/).length <= 5));
  const seen = new Set();
  return list.filter((s) => {
    const key = (s.url || "") + "|" + s.name;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function caveatFrom(note) {
  const text = plain(note);
  if (!text) return null;
  let label = "Check details";
  if (/headline[- ]level|headline and search summary|headline via/i.test(text)) label = "Headline level only";
  else if (/summary[- ]level|search[- ]summary|search snippet|per search summary|not fully fetched|not retrieved/i.test(text)) label = "Summary level only";
  else if (/unverified|unconfirmed|single-source|secondary/i.test(text)) label = "Unverified or secondary";
  else if (/company claims|vendor-reported/i.test(text)) label = "Company claims";
  return { label, note: text.replace(/^\(|\)$/g, "").slice(0, 240) };
}

/* Pull "(…headline level only…)" style notes out of a text; returns [textWithout, caveat|null, creditPieces[]].
   A note like "(Press Enterprise, Oct. 13; headline and search summary only)" keeps its source name as a credit. */
function takeCaveat(text) {
  const notes = [];
  const credits = [];
  let rest = text.replace(/\(([^()]*(?:\([^()]*\))?[^()]*)\)/g, (m, inner) => {
    if (!CAVEAT_RE.test(inner)) return m;
    for (const part of inner.split(/\s*;\s*/)) {
      const t = part.trim();
      if (!t) continue;
      if ((CAVEAT_RE.test(t) && !/^https?:/i.test(t)) || /^[a-z]/.test(t)) notes.push(t);
      else credits.push(t);
    }
    return " ";
  });
  rest = rest.replace(/\*\s*\*/g, " ").replace(/\s+/g, " ").replace(/\s+([.,;:])/g, "$1").trim();
  return [rest, notes.length ? caveatFrom(notes.join("; ")) : null, credits];
}

const ABBR = /(?:\b(?:U\.S|U\.K|U\.N|E\.U|vs|Inc|Corp|Co|Ltd|St|Dr|Mr|Ms|Mrs|Jr|Sr|No|Gov|Sen|Rep|Oct|Nov|Dec|Jan|Feb|Aug|Sept|Mon|Tue|Wed|Thu|Fri|Sat|Sun|approx|a\.m|p\.m|e\.g|i\.e)\.)$/;
export function paragraphs(text, max = 330) {
  const t = String(text || "").trim();
  if (!t) return [];
  if (t.length < max + 60) return [t];
  const sentences = [];
  let buf = "";
  for (const piece of t.split(/(?<=[.!?”"])\s+(?=[A-Z“"(])/)) {
    buf = buf ? buf + " " + piece : piece;
    if (ABBR.test(buf)) continue;
    sentences.push(buf);
    buf = "";
  }
  if (buf) sentences.push(buf);
  const out = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && (cur + " " + s).length > max) { out.push(cur); cur = s; }
    else cur = cur ? cur + " " + s : s;
  }
  if (cur) out.push(cur);
  return out;
}

/* Split "headline body… — credit" where the credit is the last " — " tail that carries a URL or a source-ish name. */
function splitCredit(rest) {
  let m = rest.match(/\bSources?:\s*(.*)$/s);
  if (m) return [rest.slice(0, m.index).trim(), m[1].trim()];
  const idx = rest.lastIndexOf(" — ");
  if (idx > 20) {
    const tail = rest.slice(idx + 3).trim();
    if (tail.length < 420 && (URL_RE.test(tail) || /^[A-Z“"][^.]{0,200}$/.test(tail))) {
      URL_RE.lastIndex = 0;
      return [rest.slice(0, idx).trim(), tail];
    }
    URL_RE.lastIndex = 0;
  }
  const bare = rest.match(/\s(https?:\/\/\S+(?:\s*;\s*\S.*)?)$/);
  if (bare) return [rest.slice(0, bare.index).trim(), bare[1].trim()];
  return [rest.trim(), ""];
}

function section(md, headingRe) {
  const parts = md.split(/^## /m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf("\n");
    const head = part.slice(0, nl >= 0 ? nl : part.length);
    if (headingRe.test(head)) return { head, body: nl >= 0 ? part.slice(nl + 1).replace(/\n---\s*$/, "") : "" };
  }
  return null;
}

function stripLabel(headline) {
  return headline.replace(/^\s*(?:LEAD|BRIEF|SECURITY(?: BRIEF| NOTE)?|PRE-LAW ANGLE)\s*[—:-]\s*/i, "").replace(/[\s:]+$/, "").trim();
}

function itemFrom(headline, rest) {
  const [noCav, cav, extraCredits] = takeCaveat(rest);
  let [bodyRaw, credit] = splitCredit(noCav);
  if (!credit) {
    bodyRaw = bodyRaw.replace(/\*+/g, "");
    const lead = bodyRaw.match(/^\s*\(([A-Z][^()]{2,160})\)\s*[—:-]?\s*/);
    const tail = bodyRaw.match(/\s*\(([A-Z][^()]{2,220})\)\s*\.?\s*$/);
    if (lead) { credit = lead[1]; bodyRaw = bodyRaw.slice(lead[0].length); }
    else if (tail && !/\bangle\b|\bties to\b/i.test(tail[1])) { credit = tail[1]; bodyRaw = bodyRaw.slice(0, tail.index).trim(); }
  }
  const body = plain(bodyRaw).replace(/^[\s;—:-]+/, "");
  const sources = parseSources([credit].concat(extraCredits).filter(Boolean).join(" ; "));
  const loose = urlsIn(rest).filter((u) => !sources.some((s) => s.url === u));
  for (const u of loose) sources.push({ name: hostName(u), url: u });
  const sameLink = /\bsame\b[^.;)]{0,24}\blink\b|\blink above\b/i.test(rest);
  let head = plain(headline).replace(/:$/, "");
  let text = body;
  if (/,$/.test(head) && text) {
    const m = text.match(/^((?:[^.;(]|\.(?=\d)){3,160})(.*)$/s);
    if (m) {
      head = head.replace(/,$/, "") + ", " + m[1].trim();
      text = m[2].replace(/^[\s.;]+/, "");
      const paren = text.match(/^(\([^()]{3,120}\))\s*(.*)$/s);
      if (paren) { head += " " + paren[1]; text = paren[2].replace(/^[\s.;]+/, ""); }
    }
  }
  head = head.replace(/,$/, "");
  text = text.replace(/\s*[—-]+\s*same\b[^.]{0,40}\blink[^.]{0,20}\.?\s*$/i, "").replace(/\s*\(?\bsame\b[^.()]{0,30}\blink[^.()]{0,20}\)?\.?\s*$/i, "");
  return { headline: head, body: paragraphs(sentenceCase(text)), sources: dedupeSources(sources), ...(sameLink ? { sameLink: true } : {}), ...(cav ? { caveat: cav } : {}) };
}

function sentenceCase(t) { return t ? t[0].toUpperCase() + t.slice(1) : t; }

function splitTop(text) {
  const out = [];
  let depth = 0, cur = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    if (c === ")") depth = Math.max(0, depth - 1);
    if (c === ";" && depth === 0 && /\s[A-Z0-9*“"]/.test(text.slice(i + 1, i + 3))) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map((t) => t.trim()).filter(Boolean);
}

function quickItems(text, tag) {
  const out = [];
  for (const seg of splitTop(plain(text).replace(/^[A-Za-z ]*:\s(?=[A-Z])/, ""))) {
    const [noCav, cav, extraCredits] = takeCaveat(seg);
    let body = noCav, credit = "";
    const tail = body.match(/\s*\(([A-Z][^()]{2,260})\)\s*\.?\s*$/);
    if (tail && !/\bangle\b/i.test(tail[1]) && (!tail[1].includes(";") || /https?:/.test(tail[1]))) { credit = tail[1]; body = body.slice(0, tail.index); }
    else [body, credit] = splitCredit(noCav);
    const sources = parseSources([credit].concat(extraCredits).filter(Boolean).join(" ; "));
    const t = plain(body).replace(/[.\s]+$/, "");
    if (t) out.push({ tag, text: t + ".", ...(sources.length ? { sources } : {}), ...(cav ? { caveat: cav } : {}) });
  }
  return out;
}

function parseAiFormatA(body) {
  const lead = [];
  const stories = [];
  const quick = [];
  const bullets = [];
  for (const raw of body.split("\n")) {
    if (/^- /.test(raw)) bullets.push(raw);
    else if (/^\s+\S/.test(raw) && bullets.length) bullets[bullets.length - 1] += " " + raw.trim();
  }
  for (const line of bullets) {
    const m = line.match(/^- (.*)$/);
    if (!m) continue;
    const text = m[1].trim();
    if (/^(?:\*\*)?(?:Security (?:brief|note)|Pre-law angle)\b/i.test(text) && !/^\*\*(?:LEAD|Brief)/i.test(text)) {
      const t = plain(text).replace(/^(?:Security (?:brief|note)|Pre-law angle)\s*[:—-]\s*/i, "");
      const it = itemFrom("", t);
      quick.push({ tag: /security/i.test(text.slice(0, 20)) ? "Security" : "Note", text: it.body.join(" "), ...(it.sources.length ? { sources: it.sources } : {}), ...(it.caveat ? { caveat: it.caveat } : {}) });
      continue;
    }
    if (/^(?:Also|Briefs?)\s*:/i.test(plain(text).slice(0, 12))) {
      quick.push(...quickItems(text.replace(/^(?:Also|Briefs?)\s*:\s*/i, ""), "Also"));
      continue;
    }
    const b = text.match(/^\*\*(.+?)\*\*\s*(.*)$/s);
    if (!b) {
      const it = itemFrom("", text);
      quick.push({ tag: "Also", text: it.body.join(" "), ...(it.sources.length ? { sources: it.sources } : {}) });
      continue;
    }
    const headRaw = b[1];
    const isLead = /^LEAD\b/i.test(headRaw);
    const isBrief = /^Brief\b/i.test(headRaw);
    let mainRaw = b[2].replace(/^[—-]\s*/, "");
    let alsoQuick = [];
    const alsoAt = mainRaw.search(/\bAlso:\s/);
    if (alsoAt > 0) {
      alsoQuick = quickItems(mainRaw.slice(alsoAt).replace(/^Also:\s*/, ""), "Also");
      mainRaw = mainRaw.slice(0, alsoAt);
    }
    const it = itemFrom(stripLabel(headRaw), mainRaw);
    if (alsoQuick.length) {
      const tailSrc = alsoQuick[alsoQuick.length - 1].sources;
      if (!it.sources.length && !it.sameLink && tailSrc) it.sources = tailSrc.map((x) => ({ ...x }));
      quick.push(...alsoQuick);
    }
    if (isBrief) it.tag = "Brief";
    if (isLead && !lead.length) lead.push(it);
    else stories.push(it);
  }
  return { lead: lead[0] || null, stories, quick };
}

function parseAiFormatB(body) {
  const lines = body.split("\n");
  let lead = null;
  const stories = [];
  const quick = [];
  const li = lines.findIndex((l) => /^###\s*LEAD\b/i.test(l));
  let i = li;
  if (li >= 0) {
    const headline = lines[li].replace(/^###\s*LEAD\s*[:—-]\s*/i, "").trim();
    let deck = "";
    const paras = [];
    const srcLines = [];
    let inSources = false;
    for (i = li + 1; i < lines.length && !/^###\s/.test(lines[i]); i++) {
      const l = lines[i].trim();
      if (!l) continue;
      if (/^Sources?:\s*$/i.test(l)) { inSources = true; continue; }
      if (inSources) { if (/^- /.test(l)) srcLines.push(l.slice(2)); continue; }
      const d = l.match(/^\*\*Suggested deck:\*\*\s*(.*)$/i);
      if (d) { deck = plain(d[1]); continue; }
      if (/^\*\*Suggested headline/i.test(l)) continue;
      paras.push(l.replace(/^- /, ""));
    }
    const text = plain(paras.join(" "));
    const [clean, cav] = takeCaveat(text);
    const sources = dedupeSources(srcLines.flatMap((s) => {
      const url = urlsIn(s)[0];
      const label = s.replace(URL_RE, "").replace(/:\s*$/, "").trim();
      const date = (label.match(DATE_RE) || [""])[0];
      const name = label.split(/\s*,\s*/)[0].replace(/["“”].*$/, "").trim();
      return [{ name: name || hostName(url || ""), ...(date ? { date } : {}), ...(url ? { url } : {}) }];
    }));
    lead = { headline: plain(headline), ...(deck ? { deck } : {}), body: paragraphs(clean, 380), sources, ...(cav ? { caveat: cav } : {}) };
  }
  const bi = lines.findIndex((l) => /^###\s*BRIEFS/i.test(l));
  const rest = bi >= 0 ? lines.slice(bi + 1) : lines.slice(Math.max(i, 0));
  let cur = null;
  for (const l of rest) {
    const m = l.match(/^\*\*(\d+)\.\s+(.+?)\*\*\s*(.*)$/);
    if (m) { const it = itemFrom(m[2], m[3]); it.tag = "Brief"; stories.push(it); cur = it; continue; }
    const sb = l.match(/^-\s+(.*)$/);
    if (sb && cur) {
      const t = sb[1];
      const url = urlsIn(t)[0];
      if (url) {
        const label = t.replace(URL_RE, "").replace(/[:\s]+$/, "").trim();
        const date = (label.match(DATE_RE) || [""])[0];
        const name = label.split(/\s*,\s*/)[0].replace(/["“”].*$/, "").trim();
        cur.sources.push({ name: name || hostName(url), ...(date ? { date } : {}), url });
      } else if (/same\b[^.]{0,20}\b(?:url|link)/i.test(t)) cur.sameLink = true;
      continue;
    }
    const alt = l.match(/^\*Alternate brief:\*\s*(.*)$/i);
    if (alt) quick.push(...quickItems(alt[1], "Also"));
  }
  return { lead, stories, quick };
}

function parseTry(sec) {
  if (!sec) return null;
  const headMatch = sec.head.match(/:\s*(.+)$/);
  const lines = sec.body.split("\n").map((l) => l.trim()).filter(Boolean);
  let headline = headMatch ? plain(headMatch[1]) : "";
  const paras = [];
  const steps = [];
  const srcLines = [];
  const cav = [];
  let alt = "";
  let mode = "";
  for (const l of lines) {
    if (/^Sources?:\s*$/i.test(l)) { mode = "src"; continue; }
    if (/^Caveats?:\s*$/i.test(l)) { mode = "cav"; continue; }
    if (/^How to do it:?\s*$/i.test(l)) { mode = "steps"; continue; }
    if (mode === "src") { if (/^- /.test(l)) srcLines.push(l.slice(2)); continue; }
    if (mode === "cav") { if (/^- /.test(l)) cav.push(plain(l.slice(2))); continue; }
    if (mode === "steps" && /^\d+\.\s/.test(l)) { steps.push(plain(l.replace(/^\d+\.\s*/, ""))); continue; }
    if (/^\*?(?:Alt|Alternative|Backup idea|Alternate)[^:]*:\*?/i.test(l)) { alt = plain(l.replace(/^\*?(?:Alt|Alternative|Backup idea|Alternate)[^:]*:\*?\s*/i, "")); continue; }
    if (/^\(Alternative/i.test(l)) { alt = plain(l.replace(/^\(|\)$/g, "")); continue; }
    if (/^\*\*(?:Headline idea|Suggested headline):\*\*/i.test(l)) { if (!headline) headline = plain(l.replace(/^\*\*[^:]+:\*\*\s*/, "")); continue; }
    if (/^\*\*(?:Tool|What it is)/i.test(l) && mode === "steps") continue;
    const why = l.match(/^\*\*Why (?:now|today):\*\*\s*(.*)$/i);
    if (why) { paras.push(plain(why[1])); continue; }
    if (/^\*\*Tool:\*\*/i.test(l)) { paras.unshift(plain(l)); continue; }
    if (/^\d+\.\s/.test(l)) { steps.push(plain(l.replace(/^\d+\.\s*/, ""))); continue; }
    if (!headline) {
      const b = l.match(/^\*\*(.+?)\*\*\s*(.*)$/s);
      if (b) { headline = plain(b[1]).replace(/:$/, ""); const [rest, credit] = splitCredit(b[2]); if (rest) paras.push(plain(rest)); if (credit) srcLines.push(credit); continue; }
    }
    if (mode === "") paras.push(l);
  }
  if (!headline) return null;
  const joined = paras.join("\n");
  const first = [];
  const creditBits = [];
  for (const p of paras) {
    const [t, credit] = splitCredit(p);
    if (credit && /https?:\/\//.test(credit)) { first.push(t); creditBits.push(credit); } else first.push(plain(p));
  }
  void joined;
  const textAll = first.join(" ");
  const [clean, c1] = takeCaveat(textAll);
  const tryCredit = creditBits.join(" ; ");
  const srcCav = [];
  const srcClean = srcLines.map((sl) => {
    const [t, c, extra] = takeCaveat(sl);
    if (c) srcCav.push(c.note || "");
    return [t].concat(extra.filter((x) => /https?:|^[A-Z]/.test(x))).join(" ");
  });
  const sources = dedupeSources(parseSources(tryCredit).concat(srcClean.flatMap((x) => parseSources(x))));
  const caveat = c1 || (srcCav.length ? caveatFrom(srcCav.join("; ")) : null) || (cav.length ? caveatFrom(cav.join(" ")) : null);
  const cavNotes = cav.length ? cav : [];
  return {
    headline,
    body: paragraphs(clean.replace(/\s+—\s*$/, ""), 380),
    ...(steps.length ? { steps } : {}),
    ...(alt ? { alt } : {}),
    sources,
    ...(caveat ? { caveat: cavNotes.length && !c1 ? { label: "Check details", note: cavNotes.join(" ").slice(0, 300) } : caveat } : {})
  };
}

export function parseResearch(md) {
  const ai = section(md, /AI NEWS/i);
  const tr = section(md, /TRY THIS WITH AI|ONE COOL (?:THING|AI USE)/i);
  let lead = null, stories = [], quick = [];
  if (ai) {
    const parsed = /^###\s*LEAD/im.test(ai.body) ? parseAiFormatB(ai.body) : parseAiFormatA(ai.body);
    lead = parsed.lead; stories = parsed.stories; quick = parsed.quick;
  }
  return { lead, stories, quick, try: parseTry(tr) };
}

/* ---- printed pages ---- */
function between(html, startRe, endRe) {
  const m = startRe.exec(html);
  if (!m) return "";
  const from = m.index + m[0].length;
  const rest = html.slice(from);
  const e = endRe ? endRe.exec(rest) : null;
  return e ? rest.slice(0, e.index) : rest;
}
function textOf(html) { return plain(decode(String(html).replace(/<[^>]+>/g, " "))); }
function paraTexts(html) { return [...String(html).matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/g)].map((m) => textOf(m[1])).filter(Boolean); }
function creditOf(html) {
  const m = html.match(/<div class="credit">([\s\S]*?)<\/div>/);
  return m ? textOf(m[1]).replace(/^Sources?:\s*/i, "") : "";
}

export function parsePrint(html) {
  const out = { lead: null, briefs: null, try: null };
  const leadHtml = between(html, /<div class="kicker">Artificial Intelligence<\/div>/, /<td class="brief">|<div class="a3-secondary">/);
  if (leadHtml) {
    const h = leadHtml.match(/<h2 class="hed-[^"]*">([\s\S]*?)<\/h2>/);
    const deck = leadHtml.match(/<p class="deck[^"]*">([\s\S]*?)<\/p>/);
    const bodyHtml = leadHtml.replace(/<p class="deck[^"]*">[\s\S]*?<\/p>/, "");
    const credit = creditOf(leadHtml);
    out.lead = { headline: h ? textOf(h[1]) : "", deck: deck ? textOf(deck[1]) : "", body: paraTexts(bodyHtml), sources: parseSources(credit) };
  }
  const tryHtml = between(html, /<div class="kicker">Try This With AI<\/div>/, /<div class="block-label">|<\/td>/);
  if (tryHtml) {
    const h = tryHtml.match(/<h2 class="hed-brief">([\s\S]*?)<\/h2>/);
    out.try = { headline: h ? textOf(h[1]) : "", body: paraTexts(tryHtml), sources: parseSources(creditOf(tryHtml)) };
  }
  const briefsHtml = between(html, /<div class="kicker">AI Briefs<\/div>/, /<div class="a3-secondary">|<\/div>\s*<div class="a3-/);
  if (briefsHtml) {
    const h = briefsHtml.match(/<h2 class="hed-brief">([\s\S]*?)<\/h2>/);
    const items = [...briefsHtml.matchAll(/<td class="(?:l|m|r) body">([\s\S]*?)<\/td>/g)].map((m) => {
      const cell = m[1];
      const label = (cell.match(/<strong>([\s\S]*?)<\/strong>/) || [])[1];
      const credit = (cell.match(/<span class="credit">([\s\S]*?)<\/span>/) || [])[1];
      const textHtml = cell.replace(/<strong>[\s\S]*?<\/strong>/, "").replace(/<span class="credit">[\s\S]*?<\/span>/, "");
      return { label: textOf(label || "").replace(/[.:]+$/, ""), text: textOf(textHtml), credit: textOf(credit || "") };
    }).filter((x) => x.text);
    out.briefs = { headline: h ? textOf(h[1]) : "", items };
  }
  return out;
}

/* ---- merge one date ---- */
export function buildEdition(date, research, printed) {
  const r = research || { lead: null, stories: [], quick: [], try: null };
  const p = printed || { lead: null, briefs: null, try: null };
  let lead = r.lead;
  if (!lead && p.lead && p.lead.headline) {
    lead = { headline: p.lead.headline, ...(p.lead.deck ? { deck: p.lead.deck } : {}), body: p.lead.body, sources: p.lead.sources };
  } else if (lead && p.lead && p.lead.headline) {
    lead.printed = p.lead.headline;
    if (!lead.deck && p.lead.deck) lead.deck = p.lead.deck;
  }
  let tryThis = r.try;
  if (p.try && p.try.headline) {
    tryThis = {
      ...(tryThis || {}),
      headline: p.try.headline,
      body: p.try.body,
      sources: (tryThis && tryThis.sources && tryThis.sources.length) ? tryThis.sources : p.try.sources,
      ...(tryThis && tryThis.caveat ? { caveat: tryThis.caveat } : {})
    };
  }
  const briefs = p.briefs && p.briefs.items.length ? p.briefs : null;
  const edition = {
    date,
    lead: lead || null,
    stories: r.stories || [],
    quick: (r.quick || []).slice().sort((a, b) => (b.tag === "Security") - (a.tag === "Security")),
    briefs,
    try: tryThis || null,
    origin: research && printed ? "notes+print" : research ? "notes" : "print"
  };
  inheritLinks(edition);
  return edition;
}

/* "same link as brief 1" in the notes: reuse the nearest earlier item's links (the notes say they are the same page). */
function inheritLinks(edition) {
  const items = [edition.lead, ...edition.stories, ...edition.quick].filter(Boolean);
  let lastWithUrl = null;
  for (const it of items) {
    const hasUrl = (it.sources || []).some((x) => x.url);
    if (it.sameLink && !hasUrl && lastWithUrl) {
      const named = it.sources || [];
      const inherited = lastWithUrl.sources.filter((x) => x.url);
      it.sources = dedupeSources(named.length ? named.map((n, i) => (i === 0 && !n.url && inherited[0] ? { ...n, url: inherited[0].url } : n)) : inherited);
    }
    delete it.sameLink;
    if ((it.sources || []).some((x) => x.url)) lastWithUrl = it;
  }
}
