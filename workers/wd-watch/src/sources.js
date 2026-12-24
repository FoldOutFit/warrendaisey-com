/* Free, keyless data sources for the watchlist.
   TV: TVmaze. Movies: English Wikipedia (Infobox film search) + Wikidata.
   Companies / franchises: Wikidata SPARQL. YouTube: oEmbed + the public results page. */
const UA = "wd-watch/1.0 (private watchlist; https://warrendaisey.com)";
const TVMAZE = "https://api.tvmaze.com";

async function getJson(url, init = {}, ms = 12000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal, headers: { "User-Agent": UA, Accept: "application/json", ...(init.headers || {}) } });
    if (!res.ok) { await res.body?.cancel(); const e = new Error("HTTP " + res.status + " from " + new URL(url).host); e.status = res.status; throw e; }
    return await res.json();
  } finally { clearTimeout(timer); }
}

export function strip(html, max = 320) {
  const t = String(html || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : t;
}
function https(u) { return u ? String(u).replace(/^http:/, "https:") : ""; }

/* ---------------- TV (TVmaze) ---------------- */
export function showCard(s) {
  return {
    kind: "show", id: "show:" + s.id, tvmazeId: s.id, title: s.name,
    year: s.premiered ? s.premiered.slice(0, 4) : "",
    image: https(s.image && (s.image.medium || s.image.original)),
    desc: strip(s.summary), status: s.status || "",
    network: (s.network && s.network.name) || (s.webChannel && s.webChannel.name) || "",
    genres: s.genres || [], url: s.url || ""
  };
}
export async function tvSearch(q) {
  const list = await getJson(TVMAZE + "/search/shows?q=" + encodeURIComponent(q));
  return list.slice(0, 8).map((r) => showCard(r.show));
}
export function epCard(e) {
  return { id: e.id, s: e.season, n: e.number, name: e.name || "", date: e.airdate || "", at: e.airstamp || "", rt: e.runtime || 0, img: https(e.image && e.image.medium), sum: strip(e.summary, 220) };
}
export async function tvShow(id) {
  const s = await getJson(TVMAZE + "/shows/" + Number(id) + "?embed[]=episodes&embed[]=nextepisode&embed[]=previousepisode");
  const emb = s._embedded || {};
  const eps = (emb.episodes || []).filter((e) => e.number != null).map(epCard);
  return { ...showCard(s), episodes: eps, next: emb.nextepisode ? epCard(emb.nextepisode) : null, prev: emb.previousepisode ? epCard(emb.previousepisode) : null };
}
export async function tvLite(id) {
  const s = await getJson(TVMAZE + "/shows/" + Number(id) + "?embed[]=nextepisode&embed[]=previousepisode");
  const emb = s._embedded || {};
  return { ...showCard(s), next: emb.nextepisode ? epCard(emb.nextepisode) : null, prev: emb.previousepisode ? epCard(emb.previousepisode) : null };
}
export async function tvUpdatedSince(period) {
  return getJson(TVMAZE + "/updates/shows?since=" + (period || "day"));
}

/* ---------------- Movies (Wikipedia + Wikidata) ---------------- */
const WP = "https://en.wikipedia.org/w/api.php";
function wpPages(data) {
  const pages = (data && data.query && data.query.pages) || {};
  return Object.values(pages).sort((a, b) => (a.index || 0) - (b.index || 0));
}
function movieFromPage(p) {
  const desc = p.description || "";
  const m = (p.title.match(/\((\d{4}) (?:[\w ]+ )?film\)/) || [])[1] ? [p.title.match(/\((\d{4}) (?:[\w ]+ )?film\)/)[1]] : desc.match(/\b(18|19|20)\d\d\b/) || String(p.extract || "").slice(0, 160).match(/\b(18|19|20)\d\d\b/);
  return {
    kind: "movie", id: "movie:" + (p.pageprops && p.pageprops.wikibase_item || "wp" + p.pageid),
    qid: (p.pageprops && p.pageprops.wikibase_item) || "", title: p.title.replace(/ \((\d{4} )?([\w ]+ )?film\)$/i, ""),
    year: m ? m[0] : "", image: p.thumbnail ? p.thumbnail.source : "", desc: strip(p.extract || desc, 320), tagline: desc,
    url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(p.title.replace(/ /g, "_"))
  };
}
export async function movieSearch(q) {
  const params = new URLSearchParams({
    action: "query", format: "json", formatversion: "1", generator: "search", gsrsearch: q + " hastemplate:Infobox_film", gsrlimit: "8",
    prop: "pageimages|description|pageprops|extracts", piprop: "thumbnail", pithumbsize: "400", pilicense: "any", ppprop: "wikibase_item",
    exintro: "1", explaintext: "1", exsentences: "2", exlimit: "8", origin: "*"
  });
  const data = await getJson(WP + "?" + params);
  return wpPages(data).map(movieFromPage);
}
export async function wpImages(titles) {
  const out = {};
  for (let i = 0; i < titles.length; i += 45) {
    const chunk = titles.slice(i, i + 45);
    const params = new URLSearchParams({ action: "query", format: "json", formatversion: "1", titles: chunk.join("|"), prop: "pageimages|description", piprop: "thumbnail", pithumbsize: "400", pilicense: "any", pilimit: "50", redirects: "1", origin: "*" });
    const data = await getJson(WP + "?" + params);
    const norm = {};
    for (const n of (data.query && data.query.normalized) || []) norm[n.to] = n.from;
    for (const n of (data.query && data.query.redirects) || []) norm[n.to] = norm[n.from] || n.from;
    for (const p of wpPages(data)) {
      const key = norm[p.title] || p.title;
      out[key] = { image: p.thumbnail ? p.thumbnail.source : "", tagline: p.description || "" };
    }
  }
  return out;
}
function claimTime(claims, prop) {
  const all = ((claims && claims[prop]) || []).filter((c) => c.mainsnak && c.mainsnak.datavalue && c.rank !== "deprecated");
  const us = all.filter((c) => ((c.qualifiers && c.qualifiers.P291) || []).some((q) => q.datavalue && q.datavalue.value && q.datavalue.value.id === "Q30"));
  const vals = (us.length ? us : all).map((c) => c.mainsnak.datavalue.value).map((v) => ({ t: String(v.time || "").replace(/^\+/, ""), p: v.precision || 11 }));
  vals.sort((a, b) => a.t.localeCompare(b.t));
  const v = vals[0];
  if (!v) return "";
  return v.p >= 11 ? v.t.slice(0, 10) : v.p === 10 ? v.t.slice(0, 7) : v.t.slice(0, 4);
}
export async function movieDetail(qid) {
  const data = await getJson("https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims|sitelinks|labels&languages=en&sitefilter=enwiki&ids=" + encodeURIComponent(qid));
  const ent = data.entities && data.entities[qid];
  if (!ent) return null;
  const release = claimTime(ent.claims, "P577");
  const dur = ent.claims && ent.claims.P2047 && ent.claims.P2047[0] && ent.claims.P2047[0].mainsnak.datavalue;
  return { qid, release, minutes: dur ? Math.round(Number(dur.value.amount)) : 0, wiki: ent.sitelinks && ent.sitelinks.enwiki ? ent.sitelinks.enwiki.title : "" };
}

/* ---------------- Companies / franchises (Wikidata) ---------------- */
export async function companySearch(q) {
  const data = await getJson("https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&uselang=en&type=item&limit=10&search=" + encodeURIComponent(q));
  const good = /compan|studio|franchise|universe|network|publisher|production|film series|label|channel|broadcast|streaming|distribut|entertainment|animation|media|conglomerate|imprint|brand|television series|series of/i;
  const list = (data.search || []).filter((r) => good.test(r.description || "") && !/episode|video game|song|album|human|given name|family name|Wikimedia|\bfilm\b(?! series)/i.test(r.description || ""))
    .slice(0, 7).map((r) => ({ kind: "company", id: "company:" + r.id, qid: r.id, title: r.label, desc: r.description || "", url: "https://www.wikidata.org/wiki/" + r.id }));
  if (!list.length) return list;
  try {
    const ents = await getJson("https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&sitefilter=enwiki&ids=" + list.map((c) => c.qid).join("|"));
    const titles = {};
    for (const c of list) { const e = ents.entities && ents.entities[c.qid]; const t = e && e.sitelinks && e.sitelinks.enwiki && e.sitelinks.enwiki.title; if (t) titles[c.qid] = t; }
    const imgs = await wpImages(Object.values(titles));
    for (const c of list) { const m = titles[c.qid] && imgs[titles[c.qid]]; if (m && m.image) c.image = m.image; if (titles[c.qid]) c.wiki = titles[c.qid]; }
  } catch (e) { /* logos are optional */ }
  return list;
}
const WORK_TYPES = "wd:Q11424 wd:Q5398426 wd:Q506240 wd:Q202866 wd:Q1259759 wd:Q581714 wd:Q93204 wd:Q229390 wd:Q117467246 wd:Q24869 wd:Q15416";
export async function companyWorks(qid) {
  if (!/^Q\d+$/.test(qid)) throw new Error("Bad company id.");
  const query = 'SELECT ?w (SAMPLE(?l) AS ?label) (MIN(?d) AS ?date) (MIN(?dus) AS ?dateUS) (SAMPLE(?t) AS ?type) (SAMPLE(?art) AS ?article) WHERE {' +
    ' VALUES ?c { wd:' + qid + ' } { ?w wdt:P272 ?c } UNION { ?w wdt:P179 ?c } UNION { ?w wdt:P1434 ?c } UNION { ?w wdt:P750 ?c } UNION { ?w wdt:P361 ?c } UNION { ?w wdt:P449 ?c }' +
    ' VALUES ?t { ' + WORK_TYPES + ' } ?w wdt:P31 ?t .' +
    ' OPTIONAL { ?w wdt:P577 ?d } OPTIONAL { ?w p:P577 ?ps . ?ps ps:P577 ?dus ; pq:P291 wd:Q30 ; wikibase:rank ?rk . FILTER(?rk != wikibase:DeprecatedRank) } OPTIONAL { ?w rdfs:label ?l FILTER(LANG(?l) = "en" || LANG(?l) = "mul") }' +
    ' OPTIONAL { ?art schema:about ?w ; schema:isPartOf <https://en.wikipedia.org/> }' +
    '} GROUP BY ?w ORDER BY DESC(?date) LIMIT 120';
  const data = await getJson("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(query), { headers: { Accept: "application/sparql-results+json" } }, 25000);
  const tvTypes = ["Q5398426", "Q1259759", "Q581714", "Q117467246", "Q15416"];
  const works = [];
  for (const b of data.results.bindings) {
    const wq = b.w.value.split("/").pop();
    const label = b.label ? b.label.value : "";
    if (!label || /^Q\d+$/.test(label)) continue;
    const type = (b.type && b.type.value.split("/").pop()) || "";
    let article = "";
    if (b.article) {
      try { article = decodeURIComponent(b.article.value.split("/wiki/").pop()).replace(/_/g, " "); }
      catch { article = ""; }
    }
    works.push({ qid: wq, title: label, date: b.dateUS ? b.dateUS.value.slice(0, 10) : b.date ? b.date.value.slice(0, 10) : "", tv: tvTypes.includes(type), article });
  }
  const seen = new Set();
  const uniq = works.filter((w) => (seen.has(w.qid) ? false : seen.add(w.qid)));
  uniq.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  // posters for the newest 45 (one Wikipedia call)
  const withArt = uniq.filter((w) => w.article).slice(0, 45);
  if (withArt.length) {
    try {
      const imgs = await wpImages(withArt.map((w) => w.article));
      for (const w of withArt) { const m = imgs[w.article]; if (m) { w.image = m.image; w.tagline = m.tagline; } }
    } catch (e) { /* posters are optional */ }
  }
  return uniq;
}

/* ---------------- YouTube ---------------- */
export function ytId(text) {
  const s = String(text || "").trim();
  const m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})/i);
  if (m) return m[1];
  return /^[\w-]{11}$/.test(s) && /[\d_-]|.[A-Z]/.test(s) && /[a-z]/.test(s) ? s : "";
}
export async function ytOembed(id) {
  const data = await getJson("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id));
  return ytCard({ id, title: data.title, channel: data.author_name, channelUrl: data.author_url });
}
export function ytCard(v) {
  return { kind: "youtube", id: "yt:" + v.id, ytId: v.id, title: v.title || "", channel: v.channel || "", channelUrl: v.channelUrl || "", length: v.length || "", published: v.published || "", views: v.views || "", image: "https://i.ytimg.com/vi/" + v.id + "/hqdefault.jpg", url: "https://www.youtube.com/watch?v=" + v.id };
}
function runsText(x) { return !x ? "" : x.simpleText || (x.runs || []).map((r) => r.text).join(""); }
function collectVideos(node, out, depth) {
  if (!node || typeof node !== "object" || out.length >= 12 || depth > 40) return;
  if (Array.isArray(node)) { for (const n of node) collectVideos(n, out, depth + 1); return; }
  const vr = node.videoRenderer;
  if (vr && vr.videoId) {
    out.push(ytCard({ id: vr.videoId, title: runsText(vr.title), channel: runsText(vr.ownerText || vr.longBylineText), length: runsText(vr.lengthText), published: runsText(vr.publishedTimeText), views: runsText(vr.shortViewCountText || vr.viewCountText),
      channelUrl: (vr.ownerText && vr.ownerText.runs && vr.ownerText.runs[0] && vr.ownerText.runs[0].navigationEndpoint && vr.ownerText.runs[0].navigationEndpoint.commandMetadata && ("https://www.youtube.com" + vr.ownerText.runs[0].navigationEndpoint.commandMetadata.webCommandMetadata.url)) || "" }));
    return;
  }
  for (const k in node) if (k !== "videoRenderer") collectVideos(node[k], out, depth + 1);
}
export async function ytSearch(q) {
  const url = "https://www.youtube.com/results?hl=en&gl=US&search_query=" + encodeURIComponent(q);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  let res;
  try {
    res = await fetch(url, { signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36", "Accept-Language": "en-US,en;q=0.9", Cookie: "CONSENT=YES+cb; SOCS=CAI" } });
  } finally { clearTimeout(timer); }
  if (!res.ok) throw new Error("YouTube search failed (" + res.status + ").");
  const html = await res.text();
  const at = html.indexOf("ytInitialData");
  if (at < 0) return [];
  const start = html.indexOf("{", at);
  const end = html.indexOf(";<\/script>", start);
  if (start < 0 || end < 0) return [];
  let data;
  try { data = JSON.parse(html.slice(start, end)); } catch (e) { return []; }
  const out = [];
  collectVideos(data, out, 0);
  return out;
}
export function ytSearchLink(q) { return "https://www.youtube.com/results?search_query=" + encodeURIComponent(q); }

/* ---------------- matching ---------------- */
export function norm(s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim(); }
export function similarity(a, b) {
  const A = norm(a), B = norm(b);
  if (!A || !B) return 0;
  if (A === B) return 1;
  const ta = new Set(A.split(" ")), tb = new Set(B.split(" "));
  let common = 0;
  for (const t of ta) if (tb.has(t)) common += 1;
  const dice = (2 * common) / (ta.size + tb.size);
  const contains = A.includes(B) || B.includes(A) ? 0.25 : 0;
  return Math.min(1, dice + contains);
}
