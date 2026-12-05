(function () {
  var TABS = [
    ["new", "New this week"],
    ["major", "Major updates"],
    ["leaders", "Top AIs"],
    ["tools", "Cool tools"],
    ["research", "Research"]
  ];
  var tab = "new";
  var feed = null;
  var message = "Loading…";
  var bad = false;
  var refreshing = false;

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
  function stories() {
    var list = feed && feed.categories && feed.categories[tab] ? feed.categories[tab] : [];
    if (!list.length) return '<p class="status">Nothing in this tab yet.</p>';
    return list.map(function (item) {
      var href = safeUrl(item.url);
      return '<article class="card story"><h2>' + esc(item.title) + "</h2>" +
        '<p class="meta">' + esc([item.source, when(item.date)].filter(Boolean).join(" · ")) + "</p>" +
        "<p>" + esc(item.summary) + "</p>" +
        (item.why ? '<p class="why">' + esc(item.why) + "</p>" : "") +
        (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">Read the source</a>' : "") +
        "</article>";
    }).join("");
  }
  function render() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    var updated = feed && feed.updated_at ? "Updated " + when(feed.updated_at) : "";
    var source = feed && feed.source === "seed" ? "Showing the built-in list until the worker has run." : updated;
    mount.innerHTML =
      '<div class="app"><header class="top"><div><h1>AI news</h1><p>' + esc(source || "A short list, not a firehose") + '</p></div>' +
      '<button type="button" class="text-btn" id="lock">Lock</button></header>' +
      '<div class="tabs"><div class="seg" role="tablist">' + TABS.map(function (pair) {
        return '<button type="button" data-tab="' + pair[0] + '" aria-pressed="' + (tab === pair[0] ? "true" : "false") + '">' + pair[1] + "</button>";
      }).join("") + "</div></div>" +
      '<div class="row"><button type="button" class="text-btn" id="refresh"' + (refreshing ? " disabled" : "") + ">" +
      (refreshing ? "Updating…" : "Update now") + "</button></div>" +
      '<p class="status' + (bad ? " bad" : "") + '" role="status">' + esc(message) + "</p>" +
      stories() + "</div>";
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    mount.querySelectorAll("[data-tab]").forEach(function (node) {
      node.addEventListener("click", function () { tab = node.dataset.tab; render(); });
    });
    document.getElementById("refresh").addEventListener("click", refresh);
  }
  function apply(next, note, isBad) {
    feed = next;
    message = note || "";
    bad = !!isBad;
    render();
  }
  function loadSeed() {
    return fetch("seed.json", { cache: "no-store" }).then(function (res) { return res.json(); });
  }
  function offlineNote(res) {
    if (res && res.status === 401) return "The saved key doesn’t match the news worker yet. Showing the Dec. 5 starter list.";
    if (res && res.json && res.json.error) return res.json.error;
    return "Live updates start after the news worker is deployed. This is the Dec. 5, 2026 starter list.";
  }
  function load() {
    return WdApi.request("news", "/api/feed").then(function (res) {
      if (res.ok && res.json && res.json.categories) {
        apply(res.json, res.json.source === "seed" ? "The worker is up and still serving the starter list." : "", false);
        return;
      }
      return loadSeed().then(function (data) { apply(data, offlineNote(res), true); });
    }).catch(function () {
      return loadSeed().then(function (data) {
        apply(data, offlineNote(null), true);
      }, function () {
        apply({ categories: {} }, "Couldn’t load the news list.", true);
      });
    });
  }
  function refresh() {
    refreshing = true;
    render();
    WdApi.request("news", "/api/refresh", { method: "POST", body: {} }).then(function (res) {
      refreshing = false;
      if (!res.ok) {
        message = (res.json && res.json.error) || "Update didn’t run.";
        bad = true;
        render();
        return;
      }
      if (res.json.skipped) message = "Already updated in the last few hours.";
      return load();
    }, function () {
      refreshing = false;
      message = "The news worker isn’t reachable yet.";
      bad = true;
      render();
    });
  }
  function preview() {
    var host = location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return false;
    return new URLSearchParams(location.search).get("preview") === "1";
  }
  function boot() {
    if (preview()) {
      loadSeed().then(function (data) {
        apply(data, "Preview on this computer. The real page still asks for the key.", false);
      });
      return;
    }
    WdGate.open({
      title: "AI news",
      kicker: "private",
      onReady: function (ctx) {
        WdApi.setSecret(ctx.secret);
        return load();
      }
    });
  }
  boot();
})();
