(function () {
  var TABS = [
    ["new", "New this week", "Launches from the last few days. The daily update adds anything newer than this saved list."],
    ["major", "Major updates", "Only a new flagship or a new default model. Small feature notes stay out."],
    ["leaders", "Top AIs", "Grok, Claude, Gemini, ChatGPT, and Perplexity. This list changes for a massive update, not a minor one."],
    ["tools", "Cool tools", "Tools that do something a normal chatbot does not, across more than video."],
    ["research", "Research", "Papers and lab results, separate from product releases."],
    ["features", "By feature", "The same tools, grouped by what they are actually for, with the price that was on the page."],
    ["chat", "Ask", "Answers stay inside this page’s list. If the worker is down, the error stays on screen."]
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
  var chatError = false;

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
  function tabMeta() {
    for (var i = 0; i < TABS.length; i++) if (TABS[i][0] === tab) return TABS[i];
    return TABS[0];
  }
  function linkRow(items) {
    var html = items.filter(function (item) { return item && item.href; }).map(function (item) {
      return '<a href="' + esc(item.href) + '" target="_blank" rel="noopener noreferrer">' + esc(item.label) + "</a>";
    }).join("");
    return html ? '<div class="links">' + html + "</div>" : "";
  }
  function stories() {
    var list = feed && feed.categories && feed.categories[tab] ? feed.categories[tab] : [];
    list = list.filter(function (item) {
      return item && hit([item.title, item.summary, item.why, item.source, item.domain, item.price].join(" "));
    });
    if (!list.length) return '<p class="status">Nothing matches.</p>';
    return list.map(function (item) {
      var href = safeUrl(item.url);
      var meta = [item.source, when(item.date)].filter(Boolean).join(" · ");
      return '<article class="card story">' +
        (item.domain ? '<p class="kicker">' + esc(item.domain) + "</p>" : "") +
        "<h2>" + esc(item.title) + "</h2>" +
        '<p class="summary">' + esc(item.summary) + "</p>" +
        (item.why ? '<p class="why">' + esc(item.why) + "</p>" : "") +
        (item.price ? '<p class="price">' + esc(item.price) + "</p>" : "") +
        (meta ? '<p class="meta">' + esc(meta) + "</p>" : "") +
        linkRow([{ href: href, label: "Read source" }]) +
        "</article>";
    }).join("");
  }
  function features() {
    if (!catalog || !Array.isArray(catalog.categories) || !Array.isArray(catalog.tools)) return '<p class="status bad">The feature list didn’t load.</p><button type="button" class="text-btn" id="retry-catalog">Retry</button>';
    var chips = catalog.categories.filter(function (cat) { return cat && cat.id; }).map(function (cat) {
      return '<button type="button" data-feature="' + esc(cat.id) + '" aria-pressed="' + (feature === cat.id ? "true" : "false") + '">' + esc(cat.title) + "</button>";
    }).join("");
    var current = catalog.categories.filter(function (cat) { return cat && cat.id === feature; })[0];
    var tools = catalog.tools.filter(function (tool) {
      return tool && Array.isArray(tool.features) && tool.features.indexOf(feature) !== -1 && hit([tool.name, tool.summary, tool.different, tool.price, tool.price_note].join(" "));
    });
    var cards = tools.map(function (tool) {
      var home = safeUrl(tool.url);
      var pricing = safeUrl(tool.source);
      var links = [{ href: home, label: "Open " + tool.name }];
      if (pricing && pricing !== home) links.push({ href: pricing, label: "Pricing" });
      return '<article class="card tool"><h2>' + esc(tool.name) + "</h2>" +
        '<p class="summary">' + esc(tool.summary) + "</p>" +
        (tool.different ? '<p class="why">' + esc(tool.different) + "</p>" : "") +
        (tool.price ? '<p class="price">' + esc(tool.price) + "</p>" : '<p class="price-note">No price was on the source.</p>') +
        (tool.price_note ? '<p class="price-note">' + esc(tool.price_note) + "</p>" : "") +
        linkRow(links) +
        "</article>";
    }).join("") || '<p class="status">Nothing in this feature matches.</p>';
    return '<div class="seg feature-row" style="margin:0 0 0.8rem">' + chips + "</div>" +
      (current ? '<p class="lede">' + esc(current.blurb) + "</p>" : "") +
      '<p class="price-note">Prices checked ' + esc(catalog.as_of) + ". A number is here only when it was on the linked page.</p>" +
      cards;
  }
  function chatView() {
    var log = chat.map(function (item) {
      return '<div class="bubble' + (item.role === "user" ? " me" : "") + '">' + esc(item.content) + "</div>";
    }).join("") || '<p class="status">Ask about a tool, a price, or what is different about it. Answers stay inside this page’s list.</p>';
    var retry = chatError ? '<button type="button" class="text-btn" id="retry-ask">Retry</button>' : "";
    return '<div class="chat-log">' + log + "</div>" + retry +
      '<form class="askbar" id="chat-form"><input id="chat-q" type="text" maxlength="500" enterkeyhint="send" placeholder="What turns a long video into clips?" aria-label="Question">' +
      '<button class="btn" type="submit"' + (asking ? " disabled" : "") + ">" + (asking ? "…" : "Ask") + "</button></form>";
  }
  function render() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    var meta = tabMeta();
    var body = tab === "features" ? features() : tab === "chat" ? chatView() : stories();
    mount.innerHTML =
      '<div class="app"><header class="top"><div><p class="kicker">Private</p><h1>AI News</h1>' +
      '<p class="status' + (bad ? " bad" : "") + '" id="note" role="' + (bad ? "alert" : "status") + '">' + esc(message) + "</p></div>" +
      '<button type="button" class="text-btn" id="lock">Lock</button></header>' +
      '<input class="search" id="find" type="search" placeholder="Search tools, prices, names" value="' + esc(query) + '" aria-label="Search">' +
      '<div class="tabs"><div class="seg" role="tablist">' + TABS.map(function (pair) {
        return '<button type="button" role="tab" data-tab="' + pair[0] + '" aria-pressed="' + (tab === pair[0] ? "true" : "false") + '">' + pair[1] + "</button>";
      }).join("") + "</div></div>" +
      '<p class="lede">' + esc(meta[2]) + "</p>" +
      (tab === "chat" ? "" : '<button type="button" class="text-btn" id="refresh"' + (refreshing ? " disabled" : "") + ">" +
        (refreshing ? "Updating…" : (bad ? "Try update again" : "Update now")) + "</button>") +
      (bad && !feed ? '<button type="button" class="text-btn" id="retry-load">Retry</button>' : "") +
      body + "</div>";
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    mount.querySelectorAll('.tabs .seg, .feature-row').forEach(function (row) {
      var active = row.querySelector('[aria-pressed="true"]');
      if (!active || row.scrollWidth <= row.clientWidth + 1) return;
      var outer = row.getBoundingClientRect();
      var inner = active.getBoundingClientRect();
      if (inner.left < outer.left + 4 || inner.right > outer.right - 4) {
        row.scrollLeft += inner.left - outer.left - (row.clientWidth - inner.width) / 2;
      }
    });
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
    var retryAsk = document.getElementById("retry-ask");
    if (retryAsk) retryAsk.addEventListener("click", function () {
      var last = "";
      for (var i = chat.length - 1; i >= 0; i--) if (chat[i].role === "user") { last = chat[i].content; break; }
      if (last) ask(last, true);
    });
    var retryCatalog = document.getElementById("retry-catalog");
    if (retryCatalog) retryCatalog.addEventListener("click", function () {
      loadCatalog().then(function (data) { catalog = data; bad = false; render(); }, function () {
        message = "The feature list didn’t load.";
        bad = true;
        render();
      });
    });
    var retryLoad = document.getElementById("retry-load");
    if (retryLoad) retryLoad.addEventListener("click", function () {
      message = "Loading…";
      bad = false;
      render();
      load();
    });
    fitAskbar();
  }
  var askbarWired = false;
  function fitAskbar() {
    var bar = document.querySelector(".askbar");
    if (!bar || !window.visualViewport) return;
    var apply = function () {
      var node = document.querySelector(".askbar");
      if (!node) return;
      var inset = Math.max(0, window.innerHeight - visualViewport.height - visualViewport.offsetTop);
      node.style.paddingBottom = "calc(0.45rem + var(--safe-b) + " + inset + "px)";
    };
    if (!askbarWired) {
      askbarWired = true;
      visualViewport.addEventListener("resize", apply);
      visualViewport.addEventListener("scroll", apply);
    }
    apply();
  }
  function ask(text, isRetry) {
    if (!text || asking) return;
    if (isRetry && chat.length && chat[chat.length - 1].role === "assistant") chat.pop();
    if (!isRetry) chat.push({ role: "user", content: text });
    asking = true;
    chatError = false;
    render();
    var timed = false;
    var timer = window.setTimeout(function () {
      timed = true;
      asking = false;
      chatError = true;
      chat.push({ role: "assistant", content: "The news worker took too long to answer." });
      render();
    }, 25000);
    WdApi.request("news", "/api/chat", { method: "POST", body: { question: text } }).then(function (res) {
      if (timed) return;
      window.clearTimeout(timer);
      asking = false;
      var answer = res.json && (res.json.answer || res.json.error);
      if (!res.ok || !answer) {
        chatError = true;
        chat.push({ role: "assistant", content: answer || "The news worker didn’t answer." });
      } else {
        chatError = false;
        chat.push({ role: "assistant", content: answer });
      }
      render();
    }, function () {
      if (timed) return;
      window.clearTimeout(timer);
      asking = false;
      chatError = true;
      chat.push({ role: "assistant", content: "Couldn’t reach the news worker." });
      render();
    });
  }
  function loadSeed() {
    return fetch("seed.json", { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("The saved list didn’t load.");
      return res.json();
    });
  }
  function loadCatalog() {
    return fetch("catalog.json", { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("The feature list didn’t load.");
      return res.json();
    });
  }
  function combine(remote, seed) {
    var base = JSON.parse(JSON.stringify(seed));
    if (!remote || !remote.categories) return base;
    var cutoff = Date.parse(seed.updated_at || "") || 0;
    ["new", "major", "tools", "research"].forEach(function (key) {
      var seen = {};
      (base.categories[key] || []).forEach(function (item) {
        if (item && item.url) seen[item.url] = 1;
      });
      var extra = [];
      (remote.categories[key] || []).forEach(function (item) {
        if (!item || !item.url || seen[item.url]) return;
        var ms = Date.parse(item.date || "");
        if (!isFinite(ms) || ms <= cutoff) return;
        seen[item.url] = 1;
        extra.push(item);
      });
      base.categories[key] = extra.concat(base.categories[key] || []);
    });
    base.categories.leaders = (seed.categories && seed.categories.leaders) || [];
    if (remote.updated_at && remote.source && remote.source !== "seed") base.updated_at = remote.updated_at;
    return base;
  }
  function load() {
    var feedJob = WdApi.request("news", "/api/feed").then(function (res) {
      if (res.ok && res.json && res.json.categories) return { remote: res.json, error: "" };
      return { remote: null, error: (res.json && res.json.error) || "The daily update didn’t answer." };
    }).catch(function () {
      return { remote: null, error: "Couldn’t reach the news worker." };
    });
    return Promise.all([feedJob, loadSeed()]).then(function (pair) {
      var remote = pair[0].remote;
      var error = pair[0].error;
      feed = combine(remote, pair[1]);
      if (error) {
        message = error + " Showing the saved list.";
        bad = true;
      } else if (remote && remote.source && remote.source !== "seed") {
        message = "Updated " + (when(remote.updated_at) || "recently") + ". Saved notes from " + when(pair[1].updated_at) + " are included.";
        bad = false;
      } else {
        message = "Saved list, checked " + when(pair[1].updated_at) + ".";
        bad = false;
      }
      render();
      return loadCatalog().then(function (data) {
        catalog = data;
        if (tab === "features") render();
      }, function () {
        catalog = null;
        if (tab === "features") render();
      });
    }, function (err) {
      message = (err && err.message) || "The list didn’t load.";
      bad = true;
      render();
    });
  }
  function refresh() {
    refreshing = true;
    bad = false;
    message = "Checking for a new update…";
    render();
    WdApi.request("news", "/api/refresh", { method: "POST", body: {} }).then(function (res) {
      refreshing = false;
      if (!res.ok) {
        message = (res.json && res.json.error) || "Couldn’t update.";
        bad = true;
        render();
        return;
      }
      if (res.json && res.json.skipped) {
        message = "A refresh already ran in the last 6 hours.";
        bad = false;
        render();
        return;
      }
      return load();
    }, function () {
      refreshing = false;
      message = "Couldn’t reach the news worker.";
      bad = true;
      render();
    });
  }
  function preview() {
    var host = location.hostname;
    return (host === "localhost" || host === "127.0.0.1") && new URLSearchParams(location.search).get("preview") === "1";
  }
  function boot() {
    if (preview()) {
      Promise.all([loadSeed(), loadCatalog()]).then(function (pair) {
        feed = pair[0];
        catalog = pair[1];
        message = "Preview. The real page still asks for the key.";
        bad = false;
        render();
      }, function (err) {
        message = (err && err.message) || "The preview didn’t load.";
        bad = true;
        render();
      });
      return;
    }
    WdGate.open({
      title: "AI News",
      kicker: "private",
      onReady: function (ctx) { WdApi.setSecret(ctx.secret); return load(); }
    });
  }
  boot();
})();
