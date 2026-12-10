const KEYS = ["new", "major", "tools", "research"];

function empty() {
  return { updated_at: "", source: "empty", categories: { new: [], major: [], leaders: [], tools: [], research: [] } };
}

function cleanItem(item) {
  if (!item || typeof item.url !== "string" || !/^https:\/\//.test(item.url)) return null;
  if (typeof item.title !== "string" || !item.title.trim()) return null;
  return {
    id: String(item.id || item.url).slice(0, 180),
    title: item.title.trim().slice(0, 180),
    summary: String(item.summary || "").trim().slice(0, 600),
    source: String(item.source || "").slice(0, 80),
    url: item.url,
    date: String(item.date || "").slice(0, 40),
    why: String(item.why || "").slice(0, 240),
    domain: String(item.domain || "").slice(0, 40),
    price: String(item.price || "").slice(0, 240)
  };
}

export function mergeFeed(previous, additions, nowIso) {
  const base = previous && previous.categories ? previous : empty();
  const next = { updated_at: nowIso, source: "cron", categories: {} };
  for (const key of KEYS) {
    const seen = new Set();
    const combined = []
      .concat((additions && additions[key]) || [])
      .concat(base.categories[key] || []);
    next.categories[key] = [];
    for (const raw of combined) {
      const item = cleanItem(raw);
      if (!item || seen.has(item.url)) continue;
      seen.add(item.url);
      next.categories[key].push(item);
      if (next.categories[key].length >= 30) break;
    }
  }
  const leaders = (base.categories.leaders || []).length
    ? base.categories.leaders
    : ((additions && additions.leaders) || []);
  next.categories.leaders = leaders.map(cleanItem).filter(Boolean).slice(0, 12);
  return next;
}

export function knownUrls(feed) {
  const urls = new Set();
  const categories = (feed && feed.categories) || {};
  for (const key of Object.keys(categories)) {
    for (const item of categories[key] || []) {
      if (item && item.url) urls.add(item.url);
    }
  }
  return urls;
}
