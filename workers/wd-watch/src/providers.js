/* Free "Where to Watch" US streaming/rent/buy provider lookup.
   Primary: JustWatch public GraphQL API (returns exact clickable provider URLs).
   Fallback: TVmaze network mapping + Cloudflare Workers AI (llama-3.3-70b-instruct-fp8-fast) with direct provider search URLs. */

import { similarity, ytSearchLink } from "./sources.js";

const JW_URL = "https://apis.justwatch.com/graphql";
const AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const JW_QUERY = `query GetSuggestedTitles($country: Country!, $language: Language!, $first: Int!, $filter: TitleFilter) {
  popularTitles(country: $country, first: $first, filter: $filter) {
    edges {
      node {
        id
        objectType
        content(country: $country, language: $language) {
          title
          originalReleaseYear
          fullPath
        }
        offers(country: $country, platform: WEB) {
          monetizationType
          presentationType
          standardWebURL
          package {
            clearName
            shortName
            technicalName
          }
        }
      }
    }
  }
}`;

const PROVIDER_MAP = [
  { match: /disney\s*(plus|\+)/i, name: "Disney+", slug: "disney", search: (q) => "https://www.disneyplus.com/search?q=" + encodeURIComponent(q), rank: 10 },
  { match: /netflix/i, name: "Netflix", slug: "netflix", search: (q) => "https://www.netflix.com/search?q=" + encodeURIComponent(q), rank: 11 },
  { match: /hulu/i, name: "Hulu", slug: "hulu", search: (q) => "https://www.hulu.com/search?q=" + encodeURIComponent(q), rank: 12 },
  { match: /\b(hbo\s*max|max|hbo)\b/i, name: "Max", slug: "max", search: (q) => "https://play.max.com/search?q=" + encodeURIComponent(q), rank: 13 },
  { match: /apple\s*tv\s*(\+|plus)/i, name: "Apple TV+", slug: "apple", search: (q) => "https://tv.apple.com/search?term=" + encodeURIComponent(q), rank: 14 },
  { match: /apple\s*tv/i, name: "Apple TV", slug: "apple", search: (q) => "https://tv.apple.com/search?term=" + encodeURIComponent(q), rank: 15 },
  { match: /amazon\s*prime|prime\s*video/i, name: "Prime Video", slug: "prime", search: (q) => "https://www.amazon.com/s?k=" + encodeURIComponent(q) + "&i=instant-video", rank: 16 },
  { match: /amazon\s*video/i, name: "Prime Video", slug: "prime", search: (q) => "https://www.amazon.com/s?k=" + encodeURIComponent(q) + "&i=instant-video", rank: 24 },
  { match: /peacock/i, name: "Peacock", slug: "peacock", search: (q) => "https://www.peacocktv.com/watch/search?q=" + encodeURIComponent(q), rank: 17 },
  { match: /paramount/i, name: "Paramount+", slug: "paramount", search: (q) => "https://www.paramountplus.com/search/?q=" + encodeURIComponent(q), rank: 18 },
  { match: /crunchyroll/i, name: "Crunchyroll", slug: "crunchyroll", search: (q) => "https://www.crunchyroll.com/search?q=" + encodeURIComponent(q), rank: 19 },
  { match: /youtube\s*tv/i, name: "YouTube TV", slug: "youtube", search: (q) => "https://tv.youtube.com/search/" + encodeURIComponent(q), rank: 25 },
  { match: /youtube/i, name: "YouTube", slug: "youtube", search: (q) => ytSearchLink(q), rank: 20 },
  { match: /fandango\s*at\s*home|vudu/i, name: "Fandango at Home", slug: "fandango", search: (q) => "https://athome.fandango.com/content/browse/search?searchString=" + encodeURIComponent(q), rank: 28 },
  { match: /tubi/i, name: "Tubi", slug: "tubi", search: (q) => "https://tubitv.com/search/" + encodeURIComponent(q), rank: 22 },
  { match: /pluto/i, name: "Pluto TV", slug: "pluto", search: (q) => "https://pluto.tv/search/details/movies/" + encodeURIComponent(q), rank: 23 },
  { match: /roku/i, name: "Roku Channel", slug: "roku", search: (q) => "https://therokuchannel.roku.com/search/" + encodeURIComponent(q), rank: 26 },
  { match: /starz/i, name: "Starz", slug: "starz", search: (q) => "https://www.starz.com/us/en/search?q=" + encodeURIComponent(q), rank: 27 },
  { match: /amc/i, name: "AMC+", slug: "amc", search: (q) => "https://www.amcplus.com/search?q=" + encodeURIComponent(q), rank: 29 },
  { match: /mgm/i, name: "MGM+", slug: "mgm", search: (q) => "https://www.mgmplus.com/search?q=" + encodeURIComponent(q), rank: 30 },
  { match: /espn/i, name: "ESPN+", slug: "espn", search: (q) => "https://www.espn.com/search/_/q/" + encodeURIComponent(q), rank: 31 },
  { match: /discovery/i, name: "Discovery+", slug: "discovery", search: (q) => "https://www.discoveryplus.com/search?q=" + encodeURIComponent(q), rank: 32 },
  { match: /kanopy/i, name: "Kanopy", slug: "kanopy", search: (q) => "https://www.kanopy.com/en/product/search?query=" + encodeURIComponent(q), rank: 35 },
  { match: /hoopla/i, name: "Hoopla", slug: "hoopla", search: (q) => "https://www.hoopladigital.com/search?q=" + encodeURIComponent(q), rank: 36 }
];

const NETWORK_TO_PROVIDER = [
  { match: /disney/i, provider: "Disney+" },
  { match: /netflix/i, provider: "Netflix" },
  { match: /hulu|^fx$|fxx/i, provider: "Hulu" },
  { match: /hbo|max|adult swim|cartoon network/i, provider: "Max" },
  { match: /apple/i, provider: "Apple TV+" },
  { match: /amazon|prime/i, provider: "Prime Video" },
  { match: /nbc|peacock|bravo|usa network|syfy/i, provider: "Peacock" },
  { match: /cbs|paramount|showtime|comedy central|nickelodeon|mtv/i, provider: "Paramount+" },
  { match: /crunchyroll/i, provider: "Crunchyroll" },
  { match: /abc|freeform/i, provider: "Hulu" },
  { match: /amc/i, provider: "AMC+" },
  { match: /starz/i, provider: "Starz" },
  { match: /youtube/i, provider: "YouTube" }
];

function matchProvider(rawName, monetizationType) {
  const clean = String(rawName || "").trim();
  if (!clean) return null;
  for (const p of PROVIDER_MAP) {
    if (p.match.test(clean)) {
      let name = p.name;
      if (name === "Apple TV" && monetizationType === "FLATRATE") name = "Apple TV+";
      return { name, slug: p.slug, search: p.search, rank: p.rank };
    }
  }
  const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "other";
  return { name: clean.slice(0, 40), slug, search: (q) => "https://www.justwatch.com/us/search?q=" + encodeURIComponent(q), rank: 50 };
}

function offerType(mt) {
  if (mt === "FLATRATE") return "stream";
  if (mt === "FREE" || mt === "ADS") return "free";
  if (mt === "RENT") return "rent";
  if (mt === "BUY") return "buy";
  if (mt === "CINEMA") return "cinema";
  return "other";
}

const TYPE_PRIORITY = { stream: 1, free: 2, rent: 3, buy: 4, cinema: 5, other: 6 };

function validWebUrl(u) {
  if (typeof u !== "string" || !/^https?:\/\//i.test(u)) return "";
  if (/^https?:\/\/(www\.)?justwatch\.com\/?$/i.test(u.trim())) return "";
  return u.trim().slice(0, 600);
}

async function queryJustWatch(title, kind, year) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(JW_URL, {
      method: "POST",
      signal: ctl.signal,
      headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (compatible; wd-watch/1.0)" },
      body: JSON.stringify({
        operationName: "GetSuggestedTitles",
        variables: { country: "US", language: "en", first: 6, filter: { searchQuery: title } },
        query: JW_QUERY
      })
    });
    if (!res.ok) { await res.body?.cancel(); return null; }
    const data = await res.json();
    const edges = (data && data.data && data.data.popularTitles && data.data.popularTitles.edges) || [];
    if (!edges.length) return null;

    const wantType = kind === "show" ? "SHOW" : kind === "movie" ? "MOVIE" : "";
    const yr = Number(year) || 0;
    let best = null, bestScore = -1;
    for (let i = 0; i < edges.length; i++) {
      const node = edges[i] && edges[i].node;
      const c = node && node.content;
      if (!node || !c || !c.title) continue;
      let sc = similarity(c.title, title) - i * 0.03;
      if (wantType && node.objectType === wantType) sc += 0.35;
      else if (wantType && node.objectType && node.objectType !== wantType) sc -= 0.25;
      if (yr && c.originalReleaseYear) {
        const diff = Math.abs(Number(c.originalReleaseYear) - yr);
        if (diff === 0) sc += 0.25;
        else if (diff === 1) sc += 0.1;
      }
      if (sc > bestScore) { bestScore = sc; best = node; }
    }
    if (!best || bestScore < 0.45) return null;

    const offers = Array.isArray(best.offers) ? best.offers : [];
    const byName = new Map();
    const cinemaOffers = [];

    for (const o of offers) {
      const rawName = (o.package && o.package.clearName) || "";
      if (!rawName) continue;
      // Skip physical discs & retail stores
      if (/dvd|blu-?ray|4k uhd|barnes|walmart|target|best buy|gruv/i.test(rawName)) continue;
      if (o.standardWebURL && /\/(dvd|blu-?ray)-/i.test(o.standardWebURL)) continue;
      // Skip third-party channel bundles if they are secondary add-ons, unless no direct offer exists
      const isBundle = /(amazon|apple tv|roku|youtube)\s*(prime\s*)?channel/i.test(rawName);
      const mt = o.monetizationType || "";
      const type = offerType(mt);
      if (type === "other") continue;

      const info = matchProvider(rawName, mt);
      if (!info) continue;
      const url = validWebUrl(o.standardWebURL) || info.search(title);

      if (type === "cinema") {
        cinemaOffers.push({ name: info.name, slug: info.slug, url, type: "cinema", rank: info.rank, isBundle });
        continue;
      }

      const prev = byName.get(info.name);
      const candidate = { name: info.name, slug: info.slug, url, type, rank: info.rank, isBundle };
      if (!prev) {
        byName.set(info.name, candidate);
      } else {
        const prevP = TYPE_PRIORITY[prev.type] * 10 + (prev.isBundle ? 1 : 0);
        const curP = TYPE_PRIORITY[candidate.type] * 10 + (candidate.isBundle ? 1 : 0);
        if (curP < prevP) byName.set(info.name, candidate);
      }
    }

    let list = [...byName.values()];
    if (!list.length && cinemaOffers.length) list = cinemaOffers.slice(0, 2);
    list.sort((a, b) => (TYPE_PRIORITY[a.type] - TYPE_PRIORITY[b.type]) || (a.rank - b.rank));

    const streams = list.filter((x) => x.type === "stream" || x.type === "free");
    const paid = list.filter((x) => x.type === "rent" || x.type === "buy" || x.type === "cinema");
    const chosen = streams.length
      ? streams.slice(0, 4).concat(paid.slice(0, Math.max(0, 6 - Math.min(4, streams.length))))
      : paid.slice(0, 5);

    const jwPath = best.content && best.content.fullPath ? "https://www.justwatch.com" + best.content.fullPath : "";
    return {
      source: "justwatch",
      justwatchUrl: jwPath,
      links: chosen.map(({ name, slug, url, type }) => ({ name, slug, url, type }))
    };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function aiFallbackProviders(env, title, kind, year) {
  if (!env || !env.AI) return [];
  try {
    const prompt = "List the 1 to 3 primary US streaming platforms where someone can watch the " +
      (kind === "show" ? "TV show" : "movie") + ' "' + title + '"' + (year ? " (" + year + ")" : "") +
      ". Choose ONLY from: Disney+, Netflix, Hulu, Max, Prime Video, Apple TV+, Peacock, Paramount+, Crunchyroll, YouTube, Tubi, Starz, AMC+. " +
      "Return ONLY a JSON array of strings like [\"Disney+\"] with no other text. If unsure, return [].";
    const res = await Promise.race([
      env.AI.run(AI_MODEL, {
        messages: [{ role: "user", content: prompt }],
        max_tokens: 80,
        temperature: 0.05
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("The provider lookup took too long.")), 20000))
    ]);
    const text = typeof res === "string" ? res : (res && (res.response || (res.result && res.result.response))) || "";
    const m = String(text).match(/\[[\s\S]*?\]/);
    if (!m) return [];
    const arr = JSON.parse(m[0]);
    if (!Array.isArray(arr)) return [];
    const out = [], seen = new Set();
    for (const raw of arr.slice(0, 3)) {
      const info = matchProvider(String(raw || ""), "FLATRATE");
      if (!info || seen.has(info.name)) continue;
      seen.add(info.name);
      out.push({ name: info.name, slug: info.slug, url: info.search(title), type: "stream" });
    }
    return out;
  } catch (e) {
    return [];
  }
}

export async function findWatchLinks(env, { kind, title, year, network, url, ytId }) {
  const cleanTitle = String(title || "").trim().slice(0, 160);
  if (kind === "youtube") {
    const ytUrl = ytId ? "https://www.youtube.com/watch?v=" + ytId : (validWebUrl(url) || ytSearchLink(cleanTitle));
    return {
      source: "youtube",
      links: [{ name: "YouTube", slug: "youtube", url: ytUrl, type: "stream" }]
    };
  }
  if (!cleanTitle || kind === "company") return { source: "none", links: [] };

  const jw = await queryJustWatch(cleanTitle, kind, year);
  if (jw && jw.links && jw.links.length) return jw;

  // Fallback 1: TVmaze network -> streaming service search URL
  const links = [], seen = new Set();
  if (network) {
    for (const rule of NETWORK_TO_PROVIDER) {
      if (rule.match.test(network)) {
        const info = matchProvider(rule.provider, "FLATRATE");
        if (info && !seen.has(info.name)) {
          seen.add(info.name);
          links.push({ name: info.name, slug: info.slug, url: info.search(cleanTitle), type: "stream" });
        }
        break;
      }
    }
  }

  // Fallback 2: Workers AI knowledge + direct service search URLs
  if (!links.length) {
    const aiLinks = await aiFallbackProviders(env, cleanTitle, kind, year);
    for (const l of aiLinks) {
      if (!seen.has(l.name)) { seen.add(l.name); links.push(l); }
    }
  }

  // Final safety net: always give a clickable JustWatch US search link
  if (!links.length) {
    links.push({
      name: "Find where to watch",
      slug: "justwatch",
      url: "https://www.justwatch.com/us/search?q=" + encodeURIComponent(cleanTitle),
      type: "search"
    });
  }

  return { source: links.length ? "fallback" : "none", links };
}
