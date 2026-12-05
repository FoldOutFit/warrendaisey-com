function strip(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block, name) {
  const match = block.match(new RegExp("<" + name + "[^>]*>([\\s\\S]*?)</" + name + ">", "i"));
  return match ? strip(match[1]) : "";
}

function linkOf(block) {
  const href = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (href) return href[1].trim();
  const text = block.match(/<link>([^<]+)<\/link>/i);
  return text ? text[1].trim() : "";
}

function dateOf(block) {
  const raw = tag(block, "pubDate") || tag(block, "updated") || tag(block, "published") || tag(block, "dc:date");
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
}

export function parseFeed(xml, sourceName) {
  const text = String(xml || "");
  const parts = text.split(/<item\b|<entry\b/i).slice(1);
  const items = [];
  for (const part of parts) {
    const block = part.split(/<\/item>|<\/entry>/i)[0];
    const title = tag(block, "title");
    const url = linkOf(block);
    if (!title || !/^https?:\/\//i.test(url)) continue;
    const summary = tag(block, "description") || tag(block, "summary") || tag(block, "content");
    items.push({
      title: title.slice(0, 200),
      url,
      date: dateOf(block),
      summary: summary.slice(0, 600),
      source: sourceName
    });
  }
  return items;
}
