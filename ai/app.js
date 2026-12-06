(function () {
  var TABS = [
    ["new", "New this week"],
    ["major", "Major updates"],
    ["leaders", "Top AIs"],
    ["tools", "Cool tools"],
    ["research", "Research"],
    ["features", "By feature"],
    ["chat", "Ask"]
  ];
  var tab = "new";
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
    var date = value ? new Date(value) : null;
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
    var list = feed && feed.categories && feed.categories[tab] ? feed.categories[tab] : [];
    list = list.filter(function (item) { return hit(item.title + " " + item.summary + " " + item.source); });
    if (!list.length) return '<p class="status">Nothing matches.</p>';
    return list.map(function (item) {
      var href = safeUrl(item.url);
      return '<article class="card story"><h2>' + esc(item.title) + "</h2>" +
        '<p class="meta">' + esc([item.source, when(item.date)].filter(Boolean).join(" · ")) + "</p>" +
        "<p>" + esc(item.summary) + "</p>" +
        (item.why ? '<p class="why">' + esc(item.why) + "</p>" : "") +
        (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">Source</a>' : "") +
        "</article>";
    }).join("");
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
      return '<article class="card tool"><h2>' + esc(tool.name) + "</h2><p>" + esc(tool.summary) + "</p>" +
        (tool.price ? '<p class="price">' + esc(tool.price) + "</p>" : "") +
        (tool.price_note ? '<p class="price-note">' + esc(tool.price_note) + "</p>" : "") +
        (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">Pricing source</a>' : "") +
        "</article>";
    }).join("") || '<p class="status">Nothing in this feature matches.</p>';
    return '<div class="seg" style="margin:0.4rem 0 0.8rem">' + chips + "</div>" +
      (current ? "<p>" + esc(current.blurb) + "</p>" : "") +
      '<p class="price-note">Prices checked ' + esc(catalog.as_of) + ". If a number wasn’t on the source, it isn’t here.</p>" + cards;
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
    var body = tab === "features" ? features() : tab === "chat" ? chatView() : stories();
    mount.innerHTML =
      '<div class="app"><header class="top"><div><h1>AI news</h1><p>' + esc(message) + '</p></div>' +
      '<button type="button" class="text-btn" id="lock">Lock</button></header>' +
      '<input class="search" id="find" type="search" placeholder="Search" value="' + esc(query) + '" aria-label="Search">' +
      '<div class="tabs"><div class="seg" role="tablist">' + TABS.map(function (pair) {
        return '<button type="button" data-tab="' + pair[0] + '" aria-pressed="' + (tab === pair[0] ? "true" : "false") + '">' + pair[1] + "</button>";
      }).join("") + "</div></div>" +
      (tab === "chat" ? "" : '<button type="button" class="text-btn" id="refresh"' + (refreshing ? " disabled" : "") + ">" + (refreshing ? "Updating…" : "Update now") + "</button>") +
      body + "</div>";
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    var find = document.getElementById("find");
    find.addEventListener("input", function () {
      query = find.value;
      if (tab === "chat") return;
      var pos = find.selectionStart;
      render();
      var again = document.getElementById("find");
      if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) {} }
    });
    mount.querySelectorAll("[data-tab]").forEach(function (node) {
      node.addEventListener("click", function () { tab = node.dataset.tab; render(); });
    });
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
  function loadCatalog() { return fetch("catalog.json", { cache: "no-store" }).then(function (res) { return res.json(); }); }
  function load() {
    return Promise.all([
      WdApi.request("news", "/api/feed").then(function (res) {
        if (res.ok && res.json && res.json.categories) return res.json;
        return loadSeed();
      }).catch(loadSeed),
      loadCatalog()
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
      Promise.all([loadSeed(), loadCatalog()]).then(function (pair) {
        feed = pair[0]; catalog = pair[1];
        message = "Preview. The real page still asks for the key.";
        render();
      });
      return;
    }
    WdGate.open({
      title: "AI news",
      kicker: "private",
      onReady: function (ctx) { WdApi.setSecret(ctx.secret); return load(); }
    });
  }
  boot();
})();
