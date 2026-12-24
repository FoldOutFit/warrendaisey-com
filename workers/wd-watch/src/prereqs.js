/* "Watch first": what to watch before a movie or show, ranked by necessity.
   Candidates come only from Wikidata relations (sequels, series, shared universe, franchise, spin-off source),
   scored by structure + shared cast/characters. A Workers AI model then ranks and explains them. It may add
   well-known prerequisites, but only ones that resolve to a real title (Wikipedia film page or TVmaze show). */
import { movieSearch, tvSearch, wpImages, similarity, norm } from "./sources.js";

const UA = "wd-watch/1.0 (private watchlist; https://warrendaisey.com)";
const RANK_MODELS = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct-fast"];
const TYPES = "wd:Q11424 wd:Q5398426 wd:Q506240 wd:Q202866 wd:Q1259759 wd:Q581714 wd:Q93204 wd:Q229390 wd:Q117467246 wd:Q15416";
const TV_TYPES = ["Q5398426", "Q1259759", "Q581714", "Q117467246", "Q15416"];
const SKIP_TYPES = ["Q24862", "Q24856", "Q21191270"]; // short films, film series, single episodes

async function sparql(query, tries = 2) {
  let last;
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 25000);
    try {
      const res = await fetch("https://query.wikidata.org/sparql", {
        method: "POST", signal: ctl.signal,
        headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
        body: "query=" + encodeURIComponent(query)
      });
      if (res.ok) return (await res.json()).results.bindings;
      last = new Error("Wikidata answered " + res.status); await res.body?.cancel();
    } catch (e) { last = e; } finally { clearTimeout(timer); }
    await new Promise((r) => setTimeout(r, 1200));
  }
  throw last || new Error("Wikidata didn’t answer.");
}
const qidOf = (b, k) => (b[k] ? b[k].value.split("/").pop() : "");

export async function qidForShow(tvmazeId, imdb) {
  if (!imdb) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 12000);
      try {
        const r = await fetch("https://api.tvmaze.com/shows/" + Number(tvmazeId), { signal: ctl.signal, headers: { "User-Agent": UA } });
        if (r.ok) { const j = await r.json(); imdb = (j.externals && j.externals.imdb) || ""; }
        else await r.body?.cancel();
      } finally { clearTimeout(timer); }
    } catch (e) {}
  }
  const parts = ['{ ?t wdt:P8600 "' + Number(tvmazeId) + '" }'];
  if (/^tt\d+$/.test(imdb || "")) parts.push('{ ?t wdt:P345 "' + imdb + '" }');
  const rows = await sparql("SELECT ?t WHERE { " + parts.join(" UNION ") + " } LIMIT 1");
  return rows[0] ? qidOf(rows[0], "t") : "";
}

async function candidates(t) {
  const rows = await sparql('SELECT ?w ?how ?s WHERE { hint:Query hint:optimizer "None" . VALUES ?t { wd:' + t + ' }' +
    ' { ?t wdt:P179 ?s . ?w wdt:P179 ?s . BIND("series" AS ?how) }' +
    ' UNION { ?t wdt:P1434 ?s . ?w wdt:P1434 ?s . BIND("universe" AS ?how) }' +
    ' UNION { ?t wdt:P8345 ?s . ?w wdt:P8345 ?s . BIND("franchise" AS ?how) }' +
    ' UNION { ?t wdt:P155 ?w . BIND("prequel" AS ?how) } UNION { ?w wdt:P156 ?t . BIND("prequel" AS ?how) }' +
    ' UNION { ?t wdt:P155/wdt:P155 ?w . BIND("prequel2" AS ?how) }' +
    ' UNION { ?t wdt:P144 ?w . BIND("basedon" AS ?how) }' +
    ' UNION { ?w wdt:P4969 ?t . BIND("basedon" AS ?how) }' +
    ' FILTER(?w != ?t) ?w wdt:P31 ?ty . VALUES ?ty { ' + TYPES + ' } }');
  const map = new Map(), seriesSize = {};
  for (const b of rows) {
    const w = qidOf(b, "w"), how = b.how.value, s = qidOf(b, "s");
    if (!map.has(w)) map.set(w, { qid: w, how: new Set(), series: new Set() });
    const c = map.get(w); c.how.add(how);
    if (how === "series" && s) { c.series.add(s); seriesSize[s] = (seriesSize[s] || 0) + 1; }
  }
  for (const c of map.values()) {
    const sizes = [...c.series].map((s) => seriesSize[s]);
    c.narrow = sizes.some((n) => n <= 12);
  }
  return [...map.values()];
}

async function details(t, ids) {
  const values = [t].concat(ids).map((q) => "wd:" + q).join(" ");
  const [info, overlap, tcast] = await Promise.all([
    sparql('SELECT ?w (SAMPLE(?l) AS ?label) (MIN(?d) AS ?date) (MIN(?dus) AS ?dateUS) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?ty), "entity/"); separator=",") AS ?types) (SAMPLE(?art) AS ?article) (SAMPLE(?ds) AS ?desc) (SAMPLE(?tvm) AS ?tvmaze) WHERE {' +
      ' VALUES ?w { ' + values + ' } ?w wdt:P31 ?ty .' +
      ' OPTIONAL { ?w wdt:P577|wdt:P580 ?d } OPTIONAL { ?w p:P577 ?ps . ?ps ps:P577 ?dus ; pq:P291 wd:Q30 ; wikibase:rank ?rk . FILTER(?rk != wikibase:DeprecatedRank) }' +
      ' OPTIONAL { ?w rdfs:label ?l FILTER(LANG(?l) = "en" || LANG(?l) = "mul") }' +
      ' OPTIONAL { ?w schema:description ?ds FILTER(LANG(?ds) = "en") }' +
      ' OPTIONAL { ?w wdt:P8600 ?tvm }' +
      ' OPTIONAL { ?art schema:about ?w ; schema:isPartOf <https://en.wikipedia.org/> } } GROUP BY ?w'),
    ids.length ? sparql('SELECT ?w ?k (COUNT(DISTINCT ?x) AS ?n) (GROUP_CONCAT(DISTINCT ?xl; separator="|") AS ?names) WHERE { VALUES ?w { ' + ids.map((q) => "wd:" + q).join(" ") + ' }' +
      ' { ?w wdt:P161 ?x . wd:' + t + ' wdt:P161 ?x . BIND("cast" AS ?k) } UNION { ?w wdt:P674 ?x . wd:' + t + ' wdt:P674 ?x . BIND("chars" AS ?k) }' +
      ' OPTIONAL { ?x rdfs:label ?xl FILTER(LANG(?xl) = "en") } } GROUP BY ?w ?k').catch(() => []) : [],
    sparql('SELECT (GROUP_CONCAT(DISTINCT ?xl; separator="|") AS ?names) WHERE { { wd:' + t + ' wdt:P161 ?x } UNION { wd:' + t + ' wdt:P674 ?x } ?x rdfs:label ?xl FILTER(LANG(?xl) = "en") }').catch(() => [])
  ]);
  const out = {};
  for (const b of info) {
    const q = qidOf(b, "w");
    const types = (b.types ? b.types.value : "").split(",");
    out[q] = {
      qid: q, title: b.label ? b.label.value : "", date: (b.dateUS || b.date) ? (b.dateUS || b.date).value.slice(0, 10) : "",
      tv: types.some((x) => TV_TYPES.includes(x)), skip: types.every((x) => SKIP_TYPES.includes(x)) || types.includes("Q21191270"),
      article: (() => { if (!b.article) return ""; try { return decodeURIComponent(b.article.value.split("/wiki/").pop()).replace(/_/g, " "); } catch { return ""; } })(),
      desc: b.desc ? b.desc.value : "", tvmazeId: b.tvmaze ? Number(b.tvmaze.value) || 0 : 0, cast: 0, chars: 0
    };
  }
  for (const b of overlap) {
    const q = qidOf(b, "w"); if (!out[q]) continue;
    out[q][b.k.value] = Number(b.n.value) || 0;
    out[q][b.k.value + "Names"] = (b.names ? b.names.value : "").split("|").filter(Boolean).slice(0, 4);
  }
  if (out[t]) out[t].castNames = (tcast[0] && tcast[0].names ? tcast[0].names.value : "").split("|").filter(Boolean).slice(0, 30);
  return out;
}

function score(c) {
  let s = 0;
  if (c.how.has("prequel")) s += 60; else if (c.how.has("prequel2")) s += 45;
  if (c.how.has("basedon")) s += 50;
  if (c.narrow) s += 30;
  if (c.how.has("series") && !c.narrow) s += 6;
  if (c.how.has("universe")) s += 6;
  if (c.how.has("franchise")) s += 8;
  s += Math.min(40, c.cast * 3) + Math.min(30, c.chars * 5);
  if (c.tv && (c.cast || c.chars)) s += 8;
  return s;
}
function signals(c) {
  const out = [];
  if (c.how.has("prequel")) out.push("direct predecessor"); else if (c.how.has("prequel2")) out.push("two entries earlier");
  if (c.how.has("basedon")) out.push("the target is a spin-off of / based on it");
  if (c.narrow) out.push("same core series");
  else if (c.how.has("series") || c.how.has("universe")) out.push("same shared universe");
  if (c.how.has("franchise")) out.push("same franchise");
  if (c.chars && (c.charsNames || []).length) out.push("shared characters: " + c.charsNames.join(", ") + (c.chars > 4 ? " +" + (c.chars - 4) : ""));
  if (c.cast && (c.castNames || []).length) out.push("shared cast: " + c.castNames.join(", ") + (c.cast > 4 ? " +" + (c.cast - 4) : ""));
  return out.join(", ");
}

function aiText(res) {
  if (!res) return "";
  if (typeof res === "string") return res;
  if (typeof res.response === "string") return res.response;
  if (res.response && typeof res.response === "object") return JSON.stringify(res.response);
  const ch = res.choices && res.choices[0];
  if (ch && ch.message && ch.message.content) return ch.message.content;
  return "";
}
function parseJson(text) {
  const s = String(text || "");
  try { return JSON.parse(s); } catch (e) {}
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) {} }
  return null;
}
const SCHEMA = { type: "object", properties: {
  standalone: { type: "boolean" },
  picks: { type: "array", items: { type: "object", properties: { n: { type: "integer" }, tier: { type: "string", enum: ["essential", "recommended", "optional", "skip"] }, reason: { type: "string" } }, required: ["n", "tier", "reason"] } },
  extra: { type: "array", items: { type: "object", properties: { title: { type: "string" }, year: { type: "integer" }, kind: { type: "string", enum: ["movie", "show"] }, tier: { type: "string", enum: ["essential", "recommended", "optional"] }, reason: { type: "string" } }, required: ["title", "year", "kind", "tier", "reason"] } }
}, required: ["standalone", "picks", "extra"] };

async function rank(env, target, list) {
  const lines = list.map((c, i) => (i + 1) + ". " + c.title + " (" + (c.date ? c.date.slice(0, 4) : "?") + ", " + (c.tv ? "TV series" : "film") + ")" + (c.sig ? " [" + c.sig + "]" : ""));
  const sys = "You are a film and TV expert. Someone is about to watch a title and wants to know what to watch first so they fully understand the story. Be accurate: only use what you actually know about these titles and how their stories connect. Never invent titles.";
  const user = "Title: " + target.title + " (" + (target.date ? target.date.slice(0, 4) : "?") + ", " + (target.tv ? "TV series" : "film") + ")" + (target.desc ? " — " + target.desc : "") + (target.castNames && target.castNames.length ? "\nIts cast and characters include: " + target.castNames.join(", ") + "." : "") + "\n\n" +
    (lines.length ? "Candidates (all released before it):\n" + lines.join("\n") + "\n\n" : "No connected titles were found in the database.\n\n") +
    "Give a pick for EVERY candidate number above (use skip for ones that do not matter), with a tier:\n- essential: you will be lost or miss the main payoff without it (direct story predecessors, the films that set up its main characters and stakes). Keep this to the truly necessary ones, usually 2 to 8.\n- recommended: adds a lot of context, characters or emotional weight.\n- optional: small connections or nice to have.\n- skip: not needed.\n" +
    "Each reason is one specific sentence of 8 to 18 words naming the concrete story link: which characters, team or events carry over into the title (e.g. \"Thanos wipes out half of all life, the event everything here builds on\" or \"Introduces the Fantastic Four, who join the fight here\"). Never start with the title itself. Do not mention databases, signals or shared cast.\n" +
    "Use the cast list to spot characters who return from earlier films or shows, including other studios' films (actors reprising old roles), and add those titles as extras when they are not listed.\n" +
    "You may add up to 4 extra well-known prerequisites that are missing from the list, only if you are certain, with their exact official title and release year, kind movie or show. Nothing released after the title.\n" +
    "Set standalone to true only if nothing needs to be watched first.\nReply with JSON only: {\"standalone\":false,\"picks\":[{\"n\":1,\"tier\":\"essential\",\"reason\":\"...\"}],\"extra\":[{\"title\":\"...\",\"year\":2019,\"kind\":\"movie\",\"tier\":\"recommended\",\"reason\":\"...\"}]}";
  let lastErr, lastRaw = "";
  for (const model of RANK_MODELS) {
    for (const withSchema of [false, true]) {
      try {
        const payload = { messages: [{ role: "system", content: sys }, { role: "user", content: user }], max_tokens: 2200, temperature: 0.2 };
        if (withSchema) payload.response_format = { type: "json_schema", json_schema: SCHEMA };
        const raw = aiText(await Promise.race([
          env.AI.run(model, payload),
          new Promise((_, reject) => setTimeout(() => reject(new Error("The ranking model took too long.")), 25000))
        ]));
        const out = parseJson(raw);
        if (out && Array.isArray(out.picks) && (out.picks.length >= Math.min(1, list.length) || out.standalone)) return { ...out, model, schema: withSchema, raw: user.slice(0, 6000) + "\n----\n" + raw.slice(0, 3000) };
        lastErr = new Error("Ranking came back incomplete."); lastRaw = raw;
      } catch (e) { lastErr = e; }
    }
  }
  throw lastErr || new Error("The ranking model didn’t answer.");
}

async function resolveExtra(x, target) {
  const year = Number(x.year) || 0;
  const pick = (list) => list.map((c) => ({ c, s: similarity(c.title, x.title) })).filter((r) => r.s >= 0.85 && (!year || !r.c.year || Math.abs(Number(r.c.year) - year) <= 1))
    .sort((a, b) => b.s - a.s)[0];
  const first = x.kind === "show" ? tvSearch : movieSearch, second = x.kind === "show" ? movieSearch : tvSearch;
  let hit = pick(await first(x.title).catch(() => []));
  if (!hit) hit = pick(await second(x.title).catch(() => []));
  if (!hit) return null;
  const c = hit.c;
  if (target.date && c.year && Number(c.year) > Number(target.date.slice(0, 4))) return null;
  return c;
}

function monthsBefore(a, b) {
  if (!a || !b) return 999;
  const da = Date.parse(a.length === 4 ? a + "-07-01" : a), db = Date.parse(b.length === 4 ? b + "-07-01" : b);
  return (db - da) / (30.4 * 864e5);
}
const RANKS = { essential: 3, recommended: 2, optional: 1, skip: 0 };
function floorTier(c, tDate) {
  const m = monthsBefore(c.date, tDate);
  if (c.how.has("prequel") || c.how.has("basedon")) return "essential";
  if (c.narrow && (c.cast >= 4 || c.chars >= 3)) return "essential";
  if (c.narrow && m <= 24 && (c.cast >= 1 || c.chars >= 1)) return "essential";
  if (c.how.has("prequel2") || c.narrow) return "recommended";
  if (m <= 36 && (c.cast >= 4 || c.chars >= 2)) return "recommended";
  if (m <= 48 && (c.cast >= 2 || c.chars >= 1)) return "optional";
  return "skip";
}
function ruleReason(c) {
  if (c.how.has("prequel")) return "The direct predecessor; the story picks up from here.";
  if (c.how.has("basedon")) return "The original this one spins off from.";
  const names = (c.charsNames && c.charsNames.length ? c.charsNames : c.castNames || []).slice(0, 3);
  if (names.length) { const t = "Brings back " + (names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0]); return /[.!?]$/.test(t) ? t : t + "."; }
  if (c.narrow) return "An earlier chapter of the same series.";
  return "Set in the same universe.";
}

/* Keep an AI-suggested extra only if Wikidata links it to the target: shared cast or characters,
   or the same series, universe or franchise. */
async function connected(t, list) {
  const real = list.filter(Boolean);
  if (!real.length) return list;
  try {
    const tvm = real.filter((c) => !c.qid && c.tvmazeId).map((c) => '"' + Number(c.tvmazeId) + '"');
    if (tvm.length) {
      const rows = await sparql("SELECT ?w ?tvm WHERE { VALUES ?tvm { " + tvm.join(" ") + " } ?w wdt:P8600 ?tvm }");
      for (const b of rows) { const c = real.find((x) => String(x.tvmazeId) === b.tvm.value); if (c) c.wdq = qidOf(b, "w"); }
    }
    const ids = [...new Set(real.map((c) => c.qid || c.wdq).filter(Boolean))];
    if (!ids.length) return list.map(() => null);
    const rows = await sparql("SELECT DISTINCT ?w WHERE { VALUES ?w { " + ids.map((q) => "wd:" + q).join(" ") + " } " +
      "{ ?w wdt:P161 ?x . wd:" + t + " wdt:P161 ?x } UNION { ?w wdt:P674 ?x . wd:" + t + " wdt:P674 ?x } UNION { ?w wdt:P179|wdt:P1434|wdt:P8345 ?x . wd:" + t + " wdt:P179|wdt:P1434|wdt:P8345 ?x } }");
    const ok = new Set(rows.map((b) => qidOf(b, "w")));
    return list.map((c) => (c && ok.has(c.qid || c.wdq) ? c : null));
  } catch (e) { return list.map(() => null); }
}

export async function prereqs(env, input) {
  let t = input.qid;
  if (!t && input.tvmazeId) t = await qidForShow(input.tvmazeId, input.imdb);
  if (!t || !/^Q\d+$/.test(t)) return { target: { title: input.title || "" }, standalone: false, unknown: true, tiers: { essential: [], recommended: [], optional: [] }, note: "This title isn’t on Wikidata yet, so I can’t work out what comes before it." };
  const cands = await candidates(t);
  const info = await details(t, cands.slice(0, 160).map((c) => c.qid));
  const target = info[t] || { qid: t, title: input.title || "", date: "" };
  if (!target.title) target.title = input.title || "";
  const tDate = target.date || "9999";
  let list = cands.map((c) => ({ ...c, ...(info[c.qid] || {}) }))
    .filter((c) => c.title && !/^Q\d+$/.test(c.title) && !c.skip && (!c.date || c.date < tDate) && (c.date || c.how.has("prequel") || c.how.has("basedon")));
  list.forEach((c) => { c.score = score(c); c.sig = signals(c); });
  list.sort((a, b) => b.score - a.score || (b.date || "").localeCompare(a.date || ""));
  const seenT = new Set();
  list = list.filter((c) => { const k = norm(c.title).replace(/\b(the|a)\b/g, "").replace(/\s+/g, " ").trim(); if (seenT.has(k)) return false; seenT.add(k); return !/\(.*\)/.test(c.title) || c.how.has("prequel"); });
  list = list.slice(0, 36);
  let ranked = null, source = "rules";
  try { ranked = await rank(env, target, list); source = "ai"; } catch (e) { ranked = null; }
  const tiers = { essential: [], recommended: [], optional: [] };
  const used = new Set();
  const tidy = (reason, title) => {
    let r = String(reason || "").trim();
    const tl = String(title || "");
    if (tl && r.toLowerCase().startsWith(tl.toLowerCase()) && /^[\s:,–-]/.test(r.slice(tl.length))) { r = r.slice(tl.length).replace(/^[\s:,–-]+/, ""); r = r.charAt(0).toUpperCase() + r.slice(1); }
    if (r && !/[.!?]$/.test(r)) r += ".";
    return r;
  };
  const entry = (c, tier, reason) => ({
    id: c.tvmazeId && c.tv ? "show:" + c.tvmazeId : "movie:" + c.qid, kind: c.tv ? "show" : "movie", qid: c.qid, tvmazeId: c.tv ? c.tvmazeId || undefined : undefined,
    title: c.title, year: c.date ? c.date.slice(0, 4) : (c.year || ""), date: c.date || "", article: c.article || "", image: c.image || "", reason: tidy(reason, c.title).slice(0, 170), tier
  });
  if (ranked) {
    const ai = {};
    for (const p of ranked.picks || []) { const c = list[(Number(p.n) || 0) - 1]; if (c && !ai[c.qid] && RANKS[p.tier] != null) ai[c.qid] = p; }
    const tDateS = target.date || "";
    const picked = [];
    list.forEach((c) => {
      const p = ai[c.qid], fl = floorTier(c, tDateS);
      const aiTier = p ? p.tier : "skip";
      const tier = RANKS[aiTier] >= RANKS[fl] ? aiTier : fl;
      if (tier === "skip") return;
      let reason = p && p.tier !== "skip" && p.reason && !/no (direct )?link/i.test(p.reason) ? p.reason : ruleReason(c);
      picked.push({ c, tier, reason, w: RANKS[tier] * 1000 + (p ? RANKS[aiTier] * 100 : 0) + c.score });
    });
    picked.sort((a, b) => b.w - a.w);
    const caps = { essential: 8, recommended: 10, optional: 12 };
    for (const x of picked) {
      if (tiers[x.tier].length >= caps[x.tier]) continue;
      used.add(x.c.qid); tiers[x.tier].push(entry(x.c, x.tier, x.reason));
    }
    const extras = /70b/.test(ranked.model || "") ? (ranked.extra || []).slice(0, 4).filter((x) => x && x.title && tiers[x.tier]) : [];
    let resolved = await Promise.all(extras.map((x) => resolveExtra(x, target).catch(() => null)));
    resolved = await connected(t, resolved);
    resolved.forEach((c, i) => {
      if (!c) return;
      const x = extras[i];
      const dupe = Object.values(tiers).flat().some((e) => (c.qid && e.qid === c.qid) || norm(e.title) === norm(c.title) || e.id === c.id) || (c.qid && c.qid === t);
      if (dupe) return;
      tiers[x.tier].push({ id: c.id, kind: c.kind, qid: c.qid || undefined, tvmazeId: c.tvmazeId || undefined, title: c.title, year: c.year || String(x.year || ""), date: "", article: "", image: c.image || "", reason: tidy(x.reason, c.title).slice(0, 170), tier: x.tier, extra: true });
    });
  } else {
    list.forEach((c, i) => {
      const fl = floorTier(c, target.date || "");
      if (fl !== "skip" && tiers[fl].length < 8) tiers[fl].push(entry(c, fl, ruleReason(c)));
    });
  }
  // posters (one Wikipedia call)
  const need = Object.values(tiers).flat().filter((e) => !e.image && e.article);
  if (need.length) {
    try { const imgs = await wpImages(need.map((e) => e.article)); need.forEach((e) => { const m = imgs[e.article]; if (m && m.image) e.image = m.image; }); } catch (e) {}
  }
  for (const k of Object.keys(tiers)) {
    tiers[k].forEach((e) => { if (!e.url) e.url = e.article ? "https://en.wikipedia.org/wiki/" + encodeURIComponent(e.article.replace(/ /g, "_")) : e.kind === "show" && e.tvmazeId ? "https://www.tvmaze.com/shows/" + e.tvmazeId : e.qid ? "https://www.wikidata.org/wiki/" + e.qid : ""; delete e.article; });
    tiers[k].sort((a, b) => (a.date || a.year || "9999").localeCompare(b.date || b.year || "9999"));
  }
  const total = tiers.essential.length + tiers.recommended.length + tiers.optional.length;
  return { target: { qid: t, title: target.title, year: target.date ? target.date.slice(0, 4) : "" }, standalone: total === 0, tiers, source, model: ranked ? ranked.model : "", debug: input.debug && ranked ? ranked.raw : undefined, candidates: list.length, at: Date.now() };
}
