(function () {
  var TABS = [
    ["edition", "Today"],
    ["archive", "Archive"],
    ["feed", "Feed"],
    ["features", "By feature"],
    ["chat", "Ask"]
  ];
  var FEED_TABS = [
    ["new", "New this week"],
    ["major", "Major updates"],
    ["leaders", "Top AIs"],
    ["tools", "Cool tools"],
    ["research", "Research"]
  ];
  var tab = "edition";
  var feedTab = "new";
  var secret = "";
  var editions = null;
  var editionError = "";
  var current = "";
  var feed = null;
  var catalog = null;
  var query = "";
  var feature = "social";
  var message = "Loading…";
  var bad = false;
  var refreshing = false;
  var chat = [];
  var asking = false;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function when(value) {
    if (!value) return "";
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
    var date = match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : new Date(value);
    if (!date || isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  function safeUrl(value) {
    try {
      var url = new URL(value);
      if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    } catch (e) {}
    return "";
  }
  function hit(text) {
    if (!query.trim()) return true;
    return String(text || "").toLowerCase().indexOf(query.trim().toLowerCase()) !== -1;
  }
  function stories() {
    var list = feed && feed.categories && feed.categories[feedTab] ? feed.categories[feedTab] : [];
    list = list.filter(function (item) { return hit(item.title + " " + item.summary + " " + item.source); });
    if (!list.length) return '<p class="status">Nothing matches.</p>';
    return list.map(function (item, i) {
      var href = safeUrl(item.url);
      var date = when(item.date);
      return '<article class="card story' + (i === 0 && !query.trim() ? " lead" : "") + '"><h2>' + esc(item.title) + "</h2>" +
        '<p class="meta">' +
          (date ? "<time datetime=\"" + esc(item.date) + '">' + esc(date) + "</time>" : "") +
          (date && item.source ? '<span class="dot" aria-hidden="true">·</span>' : "") +
          (item.source ? '<span class="source">' + esc(item.source) + "</span>" : "") +
        "</p>" +
        '<p class="summary">' + esc(item.summary) + "</p>" +
        (item.why ? '<p class="why">' + esc(item.why) + "</p>" : "") +
        (href ? '<a class="more" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">Source</a>' : "") +
        "</article>";
    }).join("");
  }

  function longDate(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
    if (!match) return String(value || "");
    var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  }
  function shortDate(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
    if (!match) return String(value || "");
    var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }
  function monthName(value) {
    var match = /^(\d{4})-(\d{2})-/.exec(String(value));
    if (!match) return "";
    return new Date(Number(match[1]), Number(match[2]) - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }
  function dates() { return editions ? Object.keys(editions).sort().reverse() : []; }
  function paras(list, cls) {
    return (list || []).map(function (text) { return '<p class="' + (cls || "copy") + '">' + esc(text) + "</p>"; }).join("");
  }
  function chips(list) {
    list = list || [];
    if (!list.length) return "";
    return '<div class="sources" aria-label="Sources">' + list.map(function (src) {
      var href = safeUrl(src.url);
      var label = '<span class="chip-name">' + esc(src.name) + "</span>" + (src.date ? '<span class="chip-date">' + esc(src.date.replace(/,?\s*20\d\d$/, "")) + "</span>" : "");
      return href
        ? '<a class="chip" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + label + '<span class="chip-go" aria-hidden="true">↗</span></a>'
        : '<span class="chip plain">' + label + "</span>";
    }).join("") + "</div>";
  }
  function caveat(item) {
    if (!item || !item.caveat) return "";
    return '<p class="caveat"><span class="badge">' + esc(item.caveat.label || "Check this") + "</span>" +
      (item.caveat.note ? '<span class="note">' + esc(item.caveat.note) + "</span>" : "") + "</p>";
  }
  function leadCard(item) {
    return '<article class="card ed-lead"><div class="lead-head"><p class="kicker"><span class="tag lead-tag">Lead</span></p>' +
      "<h2>" + esc(item.headline) + "</h2>" +
      (item.deck ? '<p class="deck">' + esc(item.deck) + "</p>" : "") +
      (item.printed ? '<p class="printed">In print: ' + esc(item.printed) + "</p>" : "") +
      '</div><div class="lead-body">' + paras(item.body) + caveat(item) + chips(item.sources) + "</div></article>";
  }
  function storyCard(item) {
    return '<article class="card ed-story"><h3>' + esc(item.headline) + "</h3>" + paras(item.body) + caveat(item) + chips(item.sources) + "</article>";
  }
  function quickPanel(list) {
    if (!list || !list.length) return "";
    var hasSecurity = list.some(function (x) { return x.tag === "Security"; });
    return '<section class="card ed-quick" aria-labelledby="quick-h"><h3 id="quick-h" class="panel-title">' + (hasSecurity ? "Security &amp; quick hits" : "Quick hits") + "</h3><ul>" +
      list.map(function (x) {
        return '<li><span class="tag ' + (x.tag === "Security" ? "sec" : "also") + '">' + esc(x.tag === "Also" ? "Quick" : x.tag) + "</span>" +
          '<div><p class="copy">' + esc(x.text) + "</p>" + caveat(x) + chips(x.sources) + "</div></li>";
      }).join("") + "</ul></section>";
  }
  function briefsStrip(b) {
    if (!b || !b.items || !b.items.length) return "";
    return '<section class="card ed-briefs" aria-labelledby="briefs-h"><p class="kicker"><span class="tag brief-tag">AI Briefs</span></p><h3 id="briefs-h" class="panel-title">' + esc(b.headline) + "</h3><div class=\"brief-grid\">" +
      b.items.map(function (it) {
        return '<div class="brief"><p class="label">' + esc(it.label) + '</p><p class="copy">' + esc(it.text) + "</p>" +
          (it.credit ? '<p class="credit">' + esc(it.credit) + "</p>" : "") + "</div>";
      }).join("") + "</div></section>";
  }
  function trySection(t) {
    if (!t) return "";
    return '<section class="card ed-try" aria-labelledby="try-h"><p class="kicker"><span class="tag try-tag">Try this with AI</span></p><h3 id="try-h" class="panel-title">' + esc(t.headline) + "</h3>" +
      paras(t.body) +
      (t.steps && t.steps.length ? '<details class="steps"><summary>How to do it</summary><ol>' + t.steps.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol></details>" : "") +
      (t.alt ? '<p class="alt"><strong>Backup idea:</strong> ' + esc(t.alt) + "</p>" : "") +
      caveat(t) + chips(t.sources) + "</section>";
  }
  function dayNav(list, date) {
    var i = list.indexOf(date);
    var older = i >= 0 && i < list.length - 1 ? list[i + 1] : "";
    var newer = i > 0 ? list[i - 1] : "";
    return '<nav class="daynav" aria-label="Editions">' +
      '<button type="button" class="step" data-date="' + esc(older) + '"' + (older ? "" : " disabled") + ' aria-label="Older edition">‹<span> ' + (older ? esc(shortDate(older)) : "") + "</span></button>" +
      '<div class="dayname"><h2>' + esc(longDate(date)) + "</h2>" +
      '<p>' + (i === 0 ? '<span class="tag latest">Latest</span>' : '<button type="button" class="text-btn" data-date="' + esc(list[0]) + '">Jump to latest</button>') +
      '<button type="button" class="text-btn" data-tab="archive">All days</button></p></div>' +
      '<button type="button" class="step next" data-date="' + esc(newer) + '"' + (newer ? "" : " disabled") + ' aria-label="Newer edition"><span>' + (newer ? esc(shortDate(newer)) + " " : "") + "</span>›</button></nav>";
  }
  function edition() {
    if (editionError) return '<p class="status bad">' + esc(editionError) + '</p><p><button type="button" class="btn" id="retry-ed">Try again</button></p>';
    if (!editions) return '<p class="status">Loading the editions…</p>';
    var list = dates();
    if (!list.length) return '<p class="status">No editions yet.</p>';
    if (!editions[current]) current = list[0];
    var ed = editions[current];
    var out = dayNav(list, current);
    out += '<div class="ed">';
    if (ed.lead) out += '<div class="ed-a-lead">' + leadCard(ed.lead) + "</div>";
    if (ed.stories && ed.stories.length) {
      out += '<div class="ed-a-stories"><h3 class="section-label">Also in the news</h3><div class="story-grid">' + ed.stories.map(storyCard).join("") + "</div></div>";
    }
    if (ed.quick && ed.quick.length) out += '<div class="ed-a-quick">' + quickPanel(ed.quick) + "</div>";
    if (ed.briefs) out += '<div class="ed-a-briefs">' + briefsStrip(ed.briefs) + "</div>";
    if (ed.try) out += '<div class="ed-a-try">' + trySection(ed.try) + "</div>";
    if (!ed.lead && !ed.briefs && !ed.try) out += '<p class="status">This day has no AI items.</p>';
    return out + "</div>";
  }
  function archive() {
    if (editionError) return '<p class="status bad">' + esc(editionError) + "</p>";
    if (!editions) return '<p class="status">Loading the editions…</p>';
    var list = dates();
    if (!list.length) return '<p class="status">No editions yet.</p>';
    var out = '<div class="archive">';
    var month = "";
    list.forEach(function (date) {
      var ed = editions[date];
      var m = monthName(date);
      if (m !== month) { month = m; out += '<h3 class="month">' + esc(m) + "</h3>"; }
      var bits = [];
      var n = (ed.stories ? ed.stories.length : 0) + (ed.lead ? 1 : 0);
      if (n) bits.push(n + (n === 1 ? " story" : " stories"));
      if (ed.briefs) bits.push("briefs");
      if (ed.try) bits.push("try this");
      out += '<button type="button" class="day" data-open="' + esc(date) + '"><span class="when">' + esc(shortDate(date)) + "</span>" +
        '<span class="what"><strong>' + esc(ed.lead ? (ed.lead.printed || ed.lead.headline) : "No lead story") + "</strong>" +
        '<span class="bits">' + esc(bits.join(" · ")) + (ed.try ? " · " + esc(ed.try.headline) : "") + "</span></span><span class=\"go\" aria-hidden=\"true\">›</span></button>";
    });
    return out + "</div>";
  }
  function searchEditions() {
    if (!editions) return '<p class="status">Loading the editions…</p>';
    var q = query.trim().toLowerCase();
    var results = [];
    dates().forEach(function (date) {
      var ed = editions[date];
      function add(kind, head, text) {
        var hay = (head + " " + text).toLowerCase();
        if (hay.indexOf(q) === -1) return;
        results.push({ date: date, kind: kind, head: head, text: text });
      }
      if (ed.lead) add("Lead", ed.lead.headline, (ed.lead.body || []).join(" "));
      (ed.stories || []).forEach(function (x) { add("Story", x.headline, (x.body || []).join(" ")); });
      (ed.quick || []).forEach(function (x) { add(x.tag === "Security" ? "Security" : "Quick hit", x.text, ""); });
      if (ed.briefs) ed.briefs.items.forEach(function (x) { add("Brief · " + x.label, x.text, x.credit || ""); });
      if (ed.try) add("Try this", ed.try.headline, (ed.try.body || []).join(" "));
    });
    if (!results.length) return '<p class="status">No day in the archive mentions that.</p>';
    return '<div class="archive results"><p class="count">' + results.length + (results.length === 1 ? " match" : " matches") + " across " + dates().length + " editions</p>" +
      results.slice(0, 60).map(function (r) {
        var at = r.text.toLowerCase().indexOf(q);
        var snippet = "";
        if (r.text) {
          if (at > 80) {
            var from = r.text.indexOf(" ", at - 60) + 1;
            snippet = "… " + r.text.slice(from, at + 120);
          } else snippet = r.text.slice(0, 160);
          if (snippet.length >= 120 && r.text.length > snippet.length) snippet = snippet.replace(/\s+\S*$/, "") + " …";
        }
        return '<button type="button" class="day hit" data-open="' + esc(r.date) + '"><span class="when">' + esc(shortDate(r.date)) + "</span>" +
          '<span class="what"><span class="tag kind">' + esc(r.kind) + "</span><strong>" + esc(r.head) + "</strong>" +
          (snippet ? '<span class="bits">' + esc(snippet) + "</span>" : "") + '</span><span class="go" aria-hidden="true">›</span></button>';
      }).join("") + (results.length > 60 ? '<p class="count">Showing the first 60. Narrow the search to see the rest.</p>' : "") + "</div>";
  }
  function feedView() {
    var chipsHtml = FEED_TABS.map(function (pair) {
      return '<button type="button" data-feed="' + pair[0] + '" aria-pressed="' + (feedTab === pair[0] ? "true" : "false") + '">' + pair[1] + "</button>";
    }).join("");
    return '<div class="feature-head"><div class="seg feature-seg" role="tablist" aria-label="Feed">' + chipsHtml + "</div>" +
      '<p class="price-note">Automatic list from public AI news sites, sorted by a small AI. The Today tab is the checked edition.</p></div>' + stories();
  }
  function features() {
    if (!catalog) return '<p class="status">The feature list didn’t load.</p>';
    var chips = catalog.categories.map(function (cat) {
      return '<button type="button" data-feature="' + esc(cat.id) + '" aria-pressed="' + (feature === cat.id ? "true" : "false") + '">' + esc(cat.title) + "</button>";
    }).join("");
    var current = catalog.categories.filter(function (cat) { return cat.id === feature; })[0];
    var tools = catalog.tools.filter(function (tool) {
      return tool.features.indexOf(feature) !== -1 && hit(tool.name + " " + tool.summary + " " + tool.price);
    });
    var cards = tools.map(function (tool) {
      var href = safeUrl(tool.url);
      return '<article class="card tool"><h2>' + esc(tool.name) + "</h2><p class=\"summary\">" + esc(tool.summary) + "</p>" +
        (tool.price ? '<p class="price">' + esc(tool.price) + "</p>" : "") +
        (tool.price_note ? '<p class="price-note">' + esc(tool.price_note) + "</p>" : "") +
        (href ? '<a class="more" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">Pricing source</a>' : "") +
        "</article>";
    }).join("") || '<p class="status">Nothing in this feature matches.</p>';
    return '<div class="feature-head"><div class="seg feature-seg" role="tablist" aria-label="Features">' + chips + "</div>" +
      (current ? '<p class="blurb">' + esc(current.blurb) + "</p>" : "") +
      '<p class="price-note">Prices checked ' + esc(when(catalog.as_of) || catalog.as_of) + ". If a number wasn’t on the source, it isn’t here.</p></div>" + cards;
  }
  function chatView() {
    var log = chat.map(function (item) {
      return '<div class="bubble' + (item.role === "user" ? " me" : "") + '">' + esc(item.content) + "</div>";
    }).join("") || '<p class="status">Ask about a tool, a price, or what shipped this week. Answers stay inside this page’s list.</p>';
    return '<div class="chat-log">' + log + "</div>" +
      '<form class="askbar" id="chat-form"><input id="chat-q" type="text" maxlength="500" placeholder="What’s good for a long animated video?" aria-label="Question">' +
      '<button class="btn" type="submit"' + (asking ? " disabled" : "") + ">" + (asking ? "…" : "Ask") + "</button></form>";
  }
  function render() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    var searching = query.trim() && (tab === "edition" || tab === "archive");
    var body = searching ? searchEditions() : tab === "edition" ? edition() : tab === "archive" ? archive() : tab === "feed" ? feedView() : tab === "features" ? features() : chatView();
    var note = tab === "edition" || tab === "archive" ? (editions ? dates().length + " editions · checked daily" : message) : message;
    mount.innerHTML =
      '<div class="app"><div class="chrome"><header class="top"><div class="brand"><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M9.4 13.6c.2-1.4 1.2-2.5 2.6-2.8 1.4-.2 2.5.6 3.1 1.8.2 1.4-.6 2.6-1.8 3.2-1.4.3-2.6-.5-3.2-1.7Z" fill="#9ad7ff"/><path d="M16.6 6.8 17.5 9l2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9Z" fill="#d8c6ff"/><path d="M17.4 16.2 17.9 17.4 19.1 17.9 17.9 18.4 17.4 19.6 16.9 18.4 15.7 17.9 16.9 17.4Z" fill="#d8c6ff"/></svg></span><h1>AI news</h1></div>' +
      '<button type="button" class="text-btn" id="lock">Lock</button>' +
      '<p class="eyebrow' + (bad ? " status bad" : "") + '"><span>' + esc(note) + "</span>" +
      (tab === "chat" ? "" : '<button type="button" class="text-btn" id="refresh"' + (refreshing ? " disabled" : "") + ">" + (refreshing ? "Updating…" : "Update now") + "</button>") +
      "</p></header>" +
      (tab === "chat" ? "" : '<div class="find-wrap"><input class="search" id="find" type="search" placeholder="' + (tab === "features" ? "Search tools" : tab === "feed" ? "Search the feed" : "Search every day") + '" value="' + esc(query) + '" aria-label="Search"></div>') +
      '<div class="tabs"><div class="seg" role="tablist">' + TABS.map(function (pair) {
        return '<button type="button" data-tab="' + pair[0] + '" aria-pressed="' + (tab === pair[0] ? "true" : "false") + '">' + pair[1] + "</button>";
      }).join("") + "</div></div></div>" +
      '<div class="feed">' + body + "</div></div>";
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    mount.querySelectorAll(".tabs [aria-pressed='true'], .feature-seg [aria-pressed='true']").forEach(function (node) {
      var scroller = node.closest(".tabs, .feature-seg");
      if (!scroller) return;
      var nr = node.getBoundingClientRect();
      var sr = scroller.getBoundingClientRect();
      scroller.scrollLeft += (nr.left + nr.right) / 2 - (sr.left + sr.right) / 2;
    });
    var find = document.getElementById("find");
    if (find) find.addEventListener("input", function () {
      query = find.value;
      if (tab === "chat") return;
      var pos = find.selectionStart;
      render();
      var again = document.getElementById("find");
      if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) {} }
    });
    mount.querySelectorAll("[data-tab]").forEach(function (node) {
      node.addEventListener("click", function () { tab = node.dataset.tab; if (tab === "archive" || tab === "edition") query = ""; render(); window.scrollTo(0, 0); });
    });
    mount.querySelectorAll("[data-date]").forEach(function (node) {
      node.addEventListener("click", function () { if (node.dataset.date) { current = node.dataset.date; render(); window.scrollTo(0, 0); } });
    });
    mount.querySelectorAll("[data-open]").forEach(function (node) {
      node.addEventListener("click", function () { current = node.dataset.open; tab = "edition"; query = ""; render(); window.scrollTo(0, 0); });
    });
    mount.querySelectorAll("[data-feed]").forEach(function (node) {
      node.addEventListener("click", function () { feedTab = node.dataset.feed; render(); });
    });
    var retry = document.getElementById("retry-ed");
    if (retry) retry.addEventListener("click", function () { editionError = ""; loadEditions().then(render); });
    mount.querySelectorAll("[data-feature]").forEach(function (node) {
      node.addEventListener("click", function () { feature = node.dataset.feature; render(); });
    });
    var refreshBtn = document.getElementById("refresh");
    if (refreshBtn) refreshBtn.addEventListener("click", refresh);
    var form = document.getElementById("chat-form");
    if (form) form.addEventListener("submit", function (event) {
      event.preventDefault();
      ask(document.getElementById("chat-q").value.trim());
    });
  }
  function ask(text) {
    if (!text || asking) return;
    chat.push({ role: "user", content: text });
    asking = true;
    render();
    WdApi.request("news", "/api/chat", { method: "POST", body: { question: text } }).then(function (res) {
      asking = false;
      chat.push({ role: "assistant", content: (res.json && (res.json.answer || res.json.error)) || "No answer." });
      render();
    }, function () {
      asking = false;
      chat.push({ role: "assistant", content: "The news worker isn’t reachable yet." });
      render();
    });
  }
  function loadSeed() { return fetch("seed.json", { cache: "no-store" }).then(function (res) { return res.json(); }); }
  function loadEditions() {
    var src = preview() ? "preview-editions.json" : "editions.enc.json";
    return fetch(src + "?v=" + Date.now(), { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("The editions file couldn’t be downloaded.");
      return res.json();
    }).then(function (file) {
      if (file && file.editions) return file;
      if (!secret) throw new Error("This device’s key isn’t available. Lock and unlock again.");
      return window.AssistantCrypto.unlock(file, secret).then(function (out) { return out.data; }, function () {
        throw new Error("This key didn’t open the editions.");
      });
    }).then(function (data) {
      editions = data.editions || {};
      editionError = "";
      var list = dates();
      if (!editions[current]) current = list[0] || "";
    }, function (err) {
      editionError = (err && err.message) || "The editions couldn’t be opened.";
    });
  }
  function loadCatalog() { return fetch("catalog.json", { cache: "no-store" }).then(function (res) { return res.json(); }); }
  function load() {
    return Promise.all([
      WdApi.request("news", "/api/feed").then(function (res) {
        if (res.ok && res.json && res.json.categories) return res.json;
        return loadSeed();
      }).catch(loadSeed),
      loadCatalog(),
      loadEditions()
    ]).then(function (pair) {
      feed = pair[0];
      catalog = pair[1];
      message = feed && feed.source === "seed" ? "Starter list until the daily update replaces it." : "Updated " + when(feed && feed.updated_at);
      bad = false;
      render();
    });
  }
  function refresh() {
    refreshing = true;
    render();
    WdApi.request("news", "/api/refresh", { method: "POST", body: {} }).then(function () {
      refreshing = false;
      return load();
    }, function () { refreshing = false; message = "Couldn’t update."; bad = true; render(); });
  }
  function preview() {
    var host = location.hostname;
    return (host === "localhost" || host === "127.0.0.1") && new URLSearchParams(location.search).get("preview") === "1";
  }
  function boot() {
    if (preview()) {
      Promise.all([loadSeed(), loadCatalog(), loadEditions()]).then(function (pair) {
        feed = pair[0]; catalog = pair[1];
        message = "Preview. The real page still asks for the key.";
        render();
      });
      return;
    }
    WdGate.open({
      title: "AI news",
      kicker: "private",
      onReady: function (ctx) { secret = ctx.secret || ""; WdApi.setSecret(ctx.secret); return load(); }
    });
  }
  boot();
})();
