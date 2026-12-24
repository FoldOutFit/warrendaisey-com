/* Watchlist — Warren's private TV / movie / franchise / YouTube tracker.
   Unlocks with the same key file as the other private apps (/private/gate.js) and talks to the wd-watch worker. */
(function () {
  "use strict";
  var ENDPOINT = "https://wd-watch.wtdaisey.workers.dev";
  var CACHE_KEY = "wd-watch-cache-v1";
  var PUSH_KEY = "wd-watch-push";
  var S = { items: {}, folders: [], prefs: { notify: true, episodes: true, releases: true }, alerts: [], upcoming: [], devices: 0, lastCheck: 0,
    tab: "home", lib: { kind: "all", folder: "", state: "all" }, shows: {}, add: { q: "", kind: "all", results: null, busy: false, photos: [], ytImport: null }, wlCache: {}, wlBusy: {}, loaded: false, loadError: "" };
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* ---------- tiny DOM helper ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "text") el.textContent = v;
      else if (k === "cls") el.className = v;
      else if (k === "on") for (var e in v) el.addEventListener(e, v[e]);
      else if (k === "style") el.style.cssText = v;
      else if (k === "html") el.innerHTML = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el) {
    for (var i = 1; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
      else el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    }
    return el;
  }
  function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); return el; }

  /* ---------- api ---------- */
  function api(path, opts) {
    if (window.WdApi && WdApi.ENDPOINTS) WdApi.ENDPOINTS.watch = ENDPOINT;
    return WdApi.request("watch", path, opts || {}).then(function (res) {
      if (!res.ok) { var e = new Error((res.json && res.json.error) || ("Request failed (" + res.status + ")")); e.status = res.status; throw e; }
      return res.json;
    });
  }

  /* ---------- dates ---------- */
  function today(off) {
    var base = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    if (!off) return base;
    var bits = base.split("-");
    var dt = new Date(Date.UTC(Number(bits[0]), Number(bits[1]) - 1, Number(bits[2]) + Number(off), 12, 0, 0));
    return dt.toISOString().slice(0, 10);
  }
  function ymdOk(iso) {
    var day = String(iso || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
    var d = new Date(day + "T12:00:00");
    if (isNaN(d.getTime())) return "";
    var check = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    return check === day ? day : "";
  }
  function fmtDate(iso, long) {
    if (!iso) return "";
    if (String(iso).length === 4 && /^\d{4}$/.test(iso)) return iso;
    if (String(iso).length === 7 && /^\d{4}-\d{2}$/.test(iso)) {
      var monthDate = new Date(iso + "-15T12:00:00");
      return isNaN(monthDate.getTime()) ? "" : monthDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    }
    var day = ymdOk(iso);
    if (!day) return "";
    var t = today(), d = new Date(day + "T12:00:00");
    if (day === t) return "Today";
    if (day === today(1)) return "Tomorrow";
    if (day === today(-1)) return "Yesterday";
    var diff = (d - new Date(t + "T12:00:00")) / 864e5;
    if (diff > 0 && diff < 7 && !long) return d.toLocaleDateString("en-US", { weekday: "long" });
    var o = { month: "short", day: "numeric" };
    if (d.getFullYear() !== new Date().getFullYear()) o.year = "numeric";
    if (long) o.weekday = "short";
    return d.toLocaleDateString("en-US", o);
  }
  function fmtTime(at) {
    if (!at) return "";
    var d = new Date(at);
    return isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  function ago(ms) {
    if (!ms) return "never";
    var m = Math.round((Date.now() - ms) / 60000);
    if (m < 1) return "just now"; if (m < 60) return m + " min ago";
    var hh = Math.round(m / 60); if (hh < 24) return hh + " hr ago";
    return Math.round(hh / 24) + " days ago";
  }
  function epCode(e) { return "S" + e.s + " E" + e.n; }
  function aired(e) { if (e.at) return Date.parse(e.at) <= Date.now(); return !!e.date && e.date <= today(); }

  /* ---------- toast ---------- */
  var toastTimer = 0;
  function toast(text, action, fn) {
    var t = $("#w-toast");
    clear(t); t.hidden = false;
    add(t, h("span", { text: text }), action ? h("button", { text: action, on: { click: function () { t.hidden = true; fn(); } } }) : null);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, action ? 7000 : 3800);
  }

  /* ---------- state + saving ---------- */
  function persist() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ items: S.items, folders: S.folders, prefs: S.prefs, alerts: S.alerts, upcoming: S.upcoming, devices: S.devices, lastCheck: S.lastCheck })); } catch (e) {}
  }
  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (c) {
        S.items = {};
        if (c.items && typeof c.items === "object" && !Array.isArray(c.items)) {
          Object.keys(c.items).forEach(function (key) {
            var item = c.items[key];
            if (item && typeof item === "object" && item.id) S.items[item.id] = item;
          });
        }
        S.folders = Array.isArray(c.folders) ? c.folders.filter(function (f) { return f && typeof f === "object" && f.id; }) : [];
        S.prefs = c.prefs && typeof c.prefs === "object" && !Array.isArray(c.prefs) ? c.prefs : S.prefs;
        S.alerts = Array.isArray(c.alerts) ? c.alerts.filter(function (a) { return a && typeof a === "object"; }) : [];
        S.upcoming = Array.isArray(c.upcoming) ? c.upcoming.filter(function (u) { return u && typeof u === "object"; }) : [];
        S.devices = c.devices || 0; S.lastCheck = c.lastCheck || 0;
      }
    } catch (e) {}
  }
  function asRecords(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(function (row) { return row && typeof row === "object"; });
  }
  function applyState(st) {
    st = st && typeof st === "object" ? st : {};
    var map = {};
    asRecords(st.items).forEach(function (it) {
      if (!it.id) return;
      var local = S.items[it.id];
      if (local && pending[it.id]) map[it.id] = local; else map[it.id] = it;
    });
    Object.keys(pending).forEach(function (id) { if (S.items[id] && !map[id]) map[id] = S.items[id]; });
    S.items = map;
    S.folders = asRecords(st.folders).filter(function (f) { return f.id; });
    S.prefs = st.prefs && typeof st.prefs === "object" ? st.prefs : S.prefs;
    S.alerts = asRecords(st.alerts);
    S.upcoming = asRecords(st.upcoming);
    S.devices = st.devices || 0; S.lastCheck = st.lastCheck || 0; S.loaded = true; S.loadError = "";
    persist();
  }
  function refresh() {
    return api("/api/state").then(function (st) { applyState(st); render(); }).catch(function (e) {
      S.loadError = e.message || "Couldn’t refresh Watchlist.";
      render();
      toast(S.loadError, "Retry", refresh);
    });
  }
  var pending = {}, saveTimer = 0;
  function save(it, quiet) {
    it.syncedAt = Date.now();
    S.items[it.id] = it; pending[it.id] = true; persist();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, quiet ? 900 : 250);
  }
  function flush() {
    var ids = Object.keys(pending); if (!ids.length) return;
    var items = ids.map(function (id) { return S.items[id]; }).filter(Boolean);
    pending = {};
    api("/api/item", { method: "PUT", body: { items: items } }).catch(function (e) {
      items.forEach(function (it) { pending[it.id] = true; });
      toast("Couldn’t save: " + e.message, "Retry", flush);
    });
  }
  var checkTimer = 0;
  function checkSoon() {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(function () {
      api("/api/check", { method: "POST" }).then(refresh).catch(function (e) {
        toast((e && e.message) || "Couldn’t check for new episodes.", "Retry", checkSoon);
      });
    }, 2500);
  }
  function list(kind) { return Object.keys(S.items).map(function (k) { return S.items[k]; }).filter(function (i) { return i && typeof i === "object" && (!kind || i.kind === kind); }).sort(function (a, b) { return (b.added || 0) - (a.added || 0); }); }
  function has(id) { return !!S.items[id]; }

  function addItem(card, source, opts) {
    opts = opts || {};
    if (S.items[card.id]) { if (!opts.silent) toast(card.title + " is already on your list."); return S.items[card.id]; }
    var it = {};
    ["id", "kind", "title", "year", "image", "wiki", "url", "desc", "tagline", "network", "status", "channel", "channelUrl", "length", "tvmazeId", "qid", "ytId", "release", "watchLinks", "watchLinksAt"].forEach(function (k) { if (card[k] != null && card[k] !== "") it[k] = card[k]; });
    it.added = Date.now(); it.source = source || "search"; it.folders = opts.folders || (S.lib.folder ? [S.lib.folder] : []); it.notify = true;
    if (it.kind === "show") it.watchedEps = [];
    if (it.kind === "youtube" && (!it.watchLinks || !it.watchLinks.length)) { it.watchLinks = itemWatchLinks(it); it.watchLinksAt = Date.now(); }
    save(it);
    if ((it.kind === "movie" || it.kind === "show") && (!it.watchLinks || !it.watchLinks.length)) fetchWatchLinks(it);
    if (it.kind !== "youtube") checkSoon();
    if (!opts.silent) toast("Added " + it.title, "Undo", function () { removeItem(it.id, true); });
    render();
    return it;
  }
  function removeItem(id, quiet) {
    var it = S.items[id]; if (!it) return;
    delete S.items[id]; delete pending[id]; persist();
    api("/api/item?id=" + encodeURIComponent(id), { method: "DELETE" }).catch(function (e) {
      S.items[id] = it;
      persist();
      render();
      toast("Couldn’t remove " + (it.title || "that title") + ": " + e.message, "Retry", function () { removeItem(id, quiet); });
    });
    if (!quiet) toast("Removed " + it.title, "Undo", function () { save(it); render(); });
    render();
  }

  /* ---------- shows (episodes) ---------- */
  function getShow(it) {
    var c = S.shows[it.tvmazeId];
    if (c && Date.now() - c.at < 6 * 3600e3) return Promise.resolve(c.data);
    if (c && c.p) return c.p;
    var p = api("/api/show?id=" + it.tvmazeId).then(function (r) { S.shows[it.tvmazeId] = { at: Date.now(), data: r.show }; return r.show; });
    S.shows[it.tvmazeId] = { at: 0, p: p, data: c && c.data };
    p.catch(function () { delete S.shows[it.tvmazeId]; });
    return p;
  }
  function showStats(it, show) {
    var eps = (show && show.episodes) || [];
    var w = {}; (it.watchedEps || []).forEach(function (id) { w[id] = 1; });
    var airedEps = eps.filter(aired);
    var done = airedEps.filter(function (e) { return w[e.id]; }).length;
    var next = null;
    for (var i = 0; i < airedEps.length; i++) if (!w[airedEps[i].id]) { next = airedEps[i]; break; }
    return { total: airedEps.length, done: done, next: next, all: eps.length, watched: w };
  }
  function syncShowMeta(it, show) {
    var st = showStats(it, show);
    var nu = st.next ? { id: st.next.id, s: st.next.s, n: st.next.n, name: st.next.name, date: st.next.date } : null;
    var changed = it.aired !== st.total || JSON.stringify(it.nextUp || null) !== JSON.stringify(nu) || (show.next && JSON.stringify(it.next || null) !== JSON.stringify(show.next));
    it.aired = st.total; it.nextUp = nu; it.doneCount = st.done;
    if (show.next) it.next = show.next;
    if (show.prev) it.prev = show.prev;
    if (!it.image && show.image) it.image = show.image;
    if (changed) save(it, true);
    return st;
  }
  function setEpisodes(it, show, ids, on) {
    var set = {}; (it.watchedEps || []).forEach(function (id) { set[id] = 1; });
    ids.forEach(function (id) { if (on) set[id] = 1; else delete set[id]; });
    it.watchedEps = Object.keys(set).map(Number);
    syncShowMeta(it, show);
    save(it);
  }
  function epOrder(a, b) { return a.s - b.s || a.n - b.n; }
  function markUpTo(it, show, ep) {
    var before = (it.watchedEps || []).slice();
    var ids = show.episodes.filter(function (e) { return aired(e) && epOrder(e, ep) <= 0; }).map(function (e) { return e.id; });
    setEpisodes(it, show, ids, true);
    toast("Marked everything up to " + epCode(ep) + " watched", "Undo", function () { it.watchedEps = before; syncShowMeta(it, show); save(it); rerenderSheet(); render(); });
  }
  function quickCheck(it) {
    if (it.kind === "show") {
      return getShow(it).then(function (show) {
        var st = showStats(it, show);
        if (!st.next) { toast("You’re all caught up on " + it.title + "."); return; }
        var ep = st.next;
        setEpisodes(it, show, [ep.id], true);
        toast("Watched " + it.title + " " + epCode(ep), "Undo", function () { setEpisodes(it, show, [ep.id], false); render(); });
        render();
      }).catch(function (e) { toast(e.message); });
    }
    it.watched = !it.watched; it.watchedAt = it.watched ? Date.now() : undefined;
    save(it); render();
    if (it.watched) toast("Marked " + it.title + " watched", "Undo", function () { it.watched = false; save(it); render(); });
    return Promise.resolve();
  }

  /* ---------- visuals ---------- */
  function hue(s) { var x = 0; for (var i = 0; i < (s || "").length; i++) x = (x * 31 + s.charCodeAt(i)) % 360; return x; }
  function safeImage(url) {
    var value = String(url || "").trim();
    return /^https?:\/\//i.test(value) ? value : "";
  }
  function safeUrl(url) {
    var value = String(url || "").trim();
    return /^https?:\/\//i.test(value) ? value : "";
  }
  function ph(title, cls) {
    var hh = hue(title);
    return h("div", { cls: cls || "ph", style: "--h1:hsl(" + hh + " 55% 32%);--h2:hsl(" + ((hh + 50) % 360) + " 70% 45%)", text: title || "?" });
  }
  function art(it, cls) {
    var src = safeImage(it && it.image);
    if (src) {
      var img = h("img", { src: src, alt: "", loading: "lazy", referrerpolicy: "no-referrer", cls: cls || "" });
      img.addEventListener("error", function () { var p = ph(it.title, cls ? "ph " + cls : "ph"); if (img.parentNode) img.parentNode.replaceChild(p, img); });
      return img;
    }
    return ph(it.title, cls ? "ph " + cls : "ph");
  }
  function kindLabel(k) { return { show: "Show", movie: "Movie", company: "Following", youtube: "YouTube" }[k] || k; }
  function subLine(it) {
    if (it.kind === "show") {
      if (it.nextUp) return "Next: " + epCode(it.nextUp);
      if (it.aired && it.doneCount >= it.aired) return it.next ? "Caught up · new " + fmtDate(it.next.date) : "Caught up";
      return [it.year, it.network].filter(Boolean).join(" · ");
    }
    if (it.kind === "movie") return it.watched ? "Watched" : ymdOk(it.release) && it.release > today() ? "Out " + fmtDate(it.release) : (it.year || "Movie");
    if (it.kind === "youtube") return it.channel || "YouTube";
    if (it.kind === "company") { var n = (it.works || []).filter(function (w) { return w.date && w.date >= today(); }).length; return n ? n + " coming up" : (it.desc || "Following"); }
    return "";
  }
  function isNew(it) { return it.kind === "show" && it.prev && it.prev.date >= today(-7) && (it.watchedEps || []).indexOf(it.prev.id) < 0 && (it.watchedEps || []).length > 0; }

  /* ---------- Where to watch links ---------- */
  function wlKey(it) { return (it.kind || "") + ":" + norm(it.title || "") + ":" + (it.year || ""); }
  function itemWatchLinks(it) {
    if (!it || it.kind === "company") return [];
    if (it.kind === "youtube") {
      var u = safeUrl(it.url) || (it.ytId ? "https://www.youtube.com/watch?v=" + it.ytId : "https://www.youtube.com/results?search_query=" + encodeURIComponent(it.title || ""));
      return [{ name: "YouTube", slug: "youtube", url: u, type: "stream" }];
    }
    if (Array.isArray(it.watchLinks) && it.watchLinks.length) return it.watchLinks;
    var cached = S.wlCache[wlKey(it)];
    return Array.isArray(cached) ? cached : [];
  }
  function watchPills(it, max) {
    var links = itemWatchLinks(it);
    if (!links.length) return null;
    var cap = max || 2;
    var row = h("div", { cls: "wl-row" });
    links.slice(0, cap).forEach(function (l) {
      var href = safeUrl(l.url);
      if (!href) return;
      add(row, h("a", {
        cls: "wl-pill",
        href: href,
        target: "_blank",
        rel: "noopener",
        "data-p": l.slug || "other",
        title: "Watch " + it.title + " on " + l.name,
        text: "▶ " + l.name,
        on: { click: function (ev) { ev.stopPropagation(); } }
      }));
    });
    if (links.length > cap) add(row, h("span", { cls: "wl-more", text: "+" + (links.length - cap) }));
    return row;
  }
  function fetchWatchLinks(it, fresh) {
    if (!it || (it.kind !== "movie" && it.kind !== "show")) return Promise.resolve(itemWatchLinks(it));
    var k = wlKey(it);
    if (!fresh && S.wlBusy[k]) return S.wlBusy[k];
    var qs = "kind=" + encodeURIComponent(it.kind) + "&title=" + encodeURIComponent(it.title || "") +
      (it.year ? "&year=" + encodeURIComponent(it.year) : "") +
      (it.network ? "&network=" + encodeURIComponent(it.network) : "") +
      (fresh ? "&fresh=1" : "");
    var p = api("/api/watch-links?" + qs).then(function (r) {
      var links = (r && Array.isArray(r.links)) ? r.links : [];
      S.wlCache[k] = links;
      if (links.length) {
        it.watchLinks = links;
        it.watchLinksAt = Date.now();
        if (S.items[it.id]) { S.items[it.id].watchLinks = links; S.items[it.id].watchLinksAt = it.watchLinksAt; save(S.items[it.id], true); }
      }
      delete S.wlBusy[k];
      if (sheetId === it.id || (preview && wlKey(preview) === k)) rerenderSheet();
      render();
      return links;
    }).catch(function (e) {
      delete S.wlBusy[k];
      toast((e && e.message) || "Couldn’t load where to watch.", "Retry", function () { fetchWatchLinks(it, true); });
      return [];
    });
    S.wlBusy[k] = p;
    return p;
  }
  function warmWatchLinks() {
    var now = Date.now(), staleMs = 14 * 864e5;
    list("youtube").forEach(function (y) {
      if (!y.watchLinks || !y.watchLinks.length) { y.watchLinks = itemWatchLinks(y); y.watchLinksAt = now; save(y, true); }
    });
    var need = list().filter(function (i) {
      return (i.kind === "movie" || i.kind === "show") && (!i.watchLinks || !i.watchLinks.length || !i.watchLinksAt || now - i.watchLinksAt > staleMs);
    }).slice(0, 30);
    if (!need.length) return;
    var idx = 0;
    (function nextBatch() {
      if (idx >= need.length) return;
      var chunk = need.slice(idx, idx + 6);
      idx += 6;
      var payload = chunk.map(function (i) { return { id: i.id, kind: i.kind, title: i.title, year: i.year || "", network: i.network || "" }; });
      api("/api/watch-links", { method: "POST", body: { items: payload } }).then(function (r) {
        var res = (r && r.results) || {};
        var changed = false;
        chunk.forEach(function (i) {
          var got = res[i.id];
          if (got && Array.isArray(got.links) && got.links.length) {
            S.wlCache[wlKey(i)] = got.links;
            if (S.items[i.id]) {
              S.items[i.id].watchLinks = got.links;
              S.items[i.id].watchLinksAt = Date.now();
              save(S.items[i.id], true);
              changed = true;
            }
          }
        });
        if (changed) { render(); if (sheetId) rerenderSheet(); }
      }).catch(function (e) {
        toast((e && e.message) || "Couldn’t load where-to-watch links.", "Retry", warmWatchLinks);
      }).then(function () { setTimeout(nextBatch, 250); });
    })();
  }
  function watchLinksSection(it) {
    if (!it || it.kind === "company") return null;
    var links = itemWatchLinks(it);
    var k = wlKey(it);
    var loading = !links.length && (it.kind === "movie" || it.kind === "show");
    if (loading && !S.wlBusy[k]) fetchWatchLinks(it, false);
    var secEl = h("div", { cls: "wl-sec" });
    var head = h("div", { cls: "wl-sec-h" }, h("b", { text: "Where to watch" }),
      it.kind !== "youtube" ? h("button", { cls: "btn sm ghost", style: "min-height:28px;padding:4px 9px;font-size:.75rem", text: "↻ Refresh", on: { click: function () { fetchWatchLinks(it, true); } } }) : null);
    add(secEl, head);
    if (loading) {
      add(secEl, h("p", { cls: "note", style: "margin:2px 0" }, h("span", { cls: "spin" }), "  Finding streaming links…"));
    } else if (!links.length) {
      add(secEl, h("p", { cls: "note", style: "margin:2px 0" }, "No streaming links found yet."));
    } else {
      var btns = h("div", { cls: "wl-btns" });
      links.forEach(function (l) {
        var href = safeUrl(l.url);
        if (!href) return;
        var typeLab = l.type === "rent" ? "Rent" : l.type === "buy" ? "Buy" : l.type === "free" ? "Free" : l.type === "cinema" ? "Theaters" : l.type === "search" ? "Search" : "";
        add(btns, h("a", {
          cls: "wl-btn",
          href: href,
          target: "_blank",
          rel: "noopener",
          "data-p": l.slug || "other"
        }, h("span", { text: (l.type === "search" ? "🔎 " : "▶ Watch on ") + l.name }), typeLab ? h("span", { cls: "wl-type", text: typeLab }) : null));
      });
      add(secEl, btns);
    }
    return secEl;
  }

  function card(it) {
    var done = it.kind === "show" ? (it.aired && it.doneCount >= it.aired) : !!it.watched;
    var c = h("div", { cls: "pc" + (it.kind === "youtube" ? " yt" : "") + (done && it.kind !== "show" ? " done" : "") });
    var a = h("div", { cls: "art" + (it.kind === "company" && it.image ? " logo" : "") }, h("button", { cls: "hit", "aria-label": it.title, on: { click: function () { openItem(it.id); } } }, art(it)));
    if (it.kind === "company") add(a, h("span", { cls: "badge", text: "FOLLOWING" }));
    else if (isNew(it)) add(a, h("span", { cls: "badge new", text: "NEW EPISODE" }));
    else if (it.kind === "movie" && it.release && it.release > today()) add(a, h("span", { cls: "badge", text: fmtDate(it.release).toUpperCase() }));
    if (it.kind === "show" && it.aired) add(a, h("div", { cls: "bar" }, h("i", { style: "width:" + Math.round(100 * (it.doneCount || 0) / it.aired) + "%" })));
    if (it.kind !== "company") add(a, h("button", { cls: "check" + (done ? " on" : ""), "aria-label": it.kind === "show" ? "Mark next episode of " + it.title + " watched" : (done ? "Mark unwatched" : "Mark watched"), text: "✓",
      on: { click: function (ev) { ev.stopPropagation(); quickCheck(it); } } }));
    add(c, a);
    add(c, h("div", { cls: "t", text: it.title }), h("div", { cls: "s", text: subLine(it) }), watchPills(it, 2));
    return c;
  }

  /* ---------- shell ---------- */
  var TABS = [["home", "🏠", "Home"], ["upcoming", "🗓️", "Upcoming"], ["library", "🎬", "My list"], ["add", "➕", "Add"], ["alerts", "🔔", "Alerts"]];
  function shell() {
    var root = $("#watch");
    clear(root); root.hidden = false;
    var nav = h("nav", { cls: "w-tabs", "aria-label": "Sections" }, h("div", { cls: "w-brand" }, h("img", { src: "icon-192.png", alt: "" }), "Watchlist"));
    TABS.forEach(function (t) {
      add(nav, h("button", { "data-tab": t[0], on: { click: function () { go(t[0]); } } }, h("span", { cls: "ti", text: t[1] }), h("span", { text: t[2] })));
    });
    add(root, h("div", { cls: "w-shell" }, nav, h("main", { cls: "w-main", id: "w-view" })));
  }
  function go(tab, keep) {
    S.tab = tab;
    if (!keep) window.scrollTo(0, 0);
    var hash = tab === "home" ? "" : "#" + tab;
    if (sheetId) closeSheet(true);
    if (location.hash !== hash) history.replaceState(null, "", location.pathname + location.search + hash);
    render();
    if (tab === "alerts" && unread()) setTimeout(function () { S.alerts.forEach(function (a) { a.read = true; }); persist(); api("/api/alerts/read", { method: "POST" }).catch(function () {}); }, 2500);
  }
  function unread() { return S.alerts.filter(function (a) { return !a.read; }).length; }
  function render() {
    var v = $("#w-view"); if (!v) return;
    document.querySelectorAll(".w-tabs button[data-tab]").forEach(function (b) {
      b.classList.toggle("on", b.dataset.tab === S.tab);
      var d = b.querySelector(".dot"); if (d) d.remove();
      if (b.dataset.tab === "alerts" && unread()) b.appendChild(h("span", { cls: "dot", text: String(Math.min(99, unread())) }));
    });
    var y = window.scrollY;
    clear(v);
    ({ home: viewHome, upcoming: viewUpcoming, library: viewLibrary, add: viewAdd, alerts: viewAlerts }[S.tab] || viewHome)(v);
    window.scrollTo(0, y);
  }
  function top(title, sub, right) {
    return h("header", { cls: "w-top" }, h("h1", null, title, sub ? h("small", { text: sub }) : null), right || null);
  }
  function sec(title, more, moreFn) {
    return h("div", { cls: "sec-h" }, h("h2", { text: title }), more ? h("button", { text: more, on: { click: moreFn } }) : null);
  }

  /* ---------- Home: everything I'm interested in ---------- */
  function viewHome(v) {
    var all = list();
    var hour = new Date().getHours();
    add(v, top(hour < 12 ? "Good morning, Warren" : hour < 18 ? "Good afternoon, Warren" : "Good evening, Warren", "Everything you’re into, in one place",
      h("button", { cls: "icon", "aria-label": "Alerts", on: { click: function () { go("alerts"); } } }, "🔔", unread() ? h("span", { cls: "dot", text: String(unread()) }) : null)));
    var shows = list("show"), movies = list("movie"), comps = list("company"), yts = list("youtube");
    var hero = h("section", { cls: "hero" },
      h("h2", { text: all.length ? "Your watchlist" : "Let’s build your watchlist" }),
      h("p", { text: all.length ? (upNext().length ? upNext().length + (upNext().length === 1 ? " show has" : " shows have") + " an episode waiting · " : "") + soon().length + (soon().length === 1 ? " thing" : " things") + " coming up" : "Search for shows, movies and studios, or add from a photo." }),
      h("div", { cls: "stats" },
        stat(shows.length, "Shows", "show"), stat(movies.length, "Movies", "movie"), stat(comps.length, "Following", "company"), stat(yts.length, "YouTube", "youtube")),
      h("div", { cls: "hero-acts" }, ytQuickImportBtn()));
    if (S.loadError && !all.length) {
      add(v, h("section", { cls: "hero" },
        h("h2", { text: "Couldn’t load Watchlist" }),
        h("p", { text: S.loadError }),
        h("div", { cls: "hero-acts" }, h("button", { cls: "btn primary", text: "Retry", on: { click: function () { refresh(); } } }))));
      return;
    }
    add(v, hero);
    if (!all.length) {
      add(v, h("div", { cls: "sec" }, h("div", { cls: "drop" },
        h("button", { cls: "tile", on: { click: function () { go("add"); setTimeout(function () { var i = $("#w-q"); if (i) i.focus(); }, 50); } } }, h("span", { cls: "big", text: "🔎" }), h("b", { text: "Search" }), h("span", { text: "Shows, movies, Marvel, Pixar, A24…" })),
        photoTile())));
      return;
    }
    var nx = upNext();
    if (nx.length) {
      add(v, h("section", { cls: "sec" }, sec("Up next", nx.length > 4 ? "See all" : null, function () { S.lib = { kind: "show", folder: "", state: "unwatched" }; go("library"); }),
        h("div", { cls: "row wide" }, nx.slice(0, 10).map(upNextCard))));
    }
    var news = S.alerts.filter(function (a) { return !a.read; }).slice(0, 4);
    if (news.length) add(v, h("section", { cls: "sec" }, sec("New for you", "All alerts", function () { go("alerts"); }), h("div", { cls: "list" }, news.map(alertRow))));
    var sn = soon();
    if (sn.length) add(v, h("section", { cls: "sec" }, sec("Coming up", "Calendar", function () { go("upcoming"); }), h("div", { cls: "row" }, sn.slice(0, 12).map(upCard))));
    var tw = movies.filter(function (m) { return !m.watched; });
    if (tw.length) add(v, h("section", { cls: "sec" }, sec("Movies to watch", "All", function () { S.lib = { kind: "movie", folder: "", state: "unwatched" }; go("library"); }), h("div", { cls: "row" }, tw.slice(0, 14).map(card))));
    var sh = shows.filter(function (s) { return nx.indexOf(s) < 0; });
    if (sh.length) add(v, h("section", { cls: "sec" }, sec("Your shows", "All", function () { S.lib = { kind: "show", folder: "", state: "all" }; go("library"); }), h("div", { cls: "row" }, sh.slice(0, 14).map(card))));
    var yw = yts.filter(function (m) { return !m.watched; });
    if (yw.length) add(v, h("section", { cls: "sec" }, sec("YouTube to watch", "All", function () { S.lib = { kind: "youtube", folder: "", state: "unwatched" }; go("library"); }), h("div", { cls: "row wide" }, yw.slice(0, 12).map(card))));
    if (comps.length) add(v, h("section", { cls: "sec" }, sec("Studios & franchises you follow"), h("div", { cls: "row" }, comps.map(card))));
    add(v, h("section", { cls: "sec" }, sec("Folders", "+ New folder", newFolder), folderTiles()));
  }
  function stat(n, label, kind) { return h("button", { on: { click: function () { S.lib = { kind: kind, folder: "", state: "all" }; go("library"); } } }, h("b", { text: String(n) }), h("span", { text: label })); }
  function upNext() {
    return list("show").filter(function (s) { return s.nextUp && ((s.watchedEps || []).length > 0 || isNew(s)); })
      .sort(function (a, b) { return (isNew(b) ? 1 : 0) - (isNew(a) ? 1 : 0) || (b.prev && b.prev.date || "").localeCompare(a.prev && a.prev.date || ""); });
  }
  function upNextCard(it) {
    var n = it.nextUp;
    return h("div", { cls: "nx" },
      h("button", { style: "padding:0;border:0;background:none", "aria-label": it.title, on: { click: function () { openItem(it.id); } } }, safeImage(it.image) ? h("img", { src: safeImage(it.image), alt: "", loading: "lazy" }) : ph(it.title)),
      h("div", { style: "min-width:0" },
        h("b", { text: it.title }),
        h("div", { cls: "s", text: epCode(n) + (n.name ? " · " + n.name : "") }),
        h("div", { cls: "s", text: (it.aired ? (it.doneCount || 0) + " of " + it.aired + " watched" : "") + (isNew(it) ? " · new episode" : "") }),
        watchPills(it, 2),
        h("div", { cls: "acts" },
          h("button", { cls: "btn sm ok", text: "✓ Watched", on: { click: function () { quickCheck(it); } } }),
          h("button", { cls: "btn sm ghost", text: "Episodes", on: { click: function () { openItem(it.id); } } }))));
  }
  function soon() {
    var t = today();
    var map = {};
    (S.upcoming || []).forEach(function (u) { if (ymdOk(u.date) && u.date >= t) map[u.itemId + "|" + u.title + "|" + u.date] = u; });
    list("show").forEach(function (s) { if (s.next && ymdOk(s.next.date) && s.next.date >= t) { var u = { date: s.next.date, at: s.next.at, itemId: s.id, title: s.title, sub: epCode(s.next) + (s.next.name ? " · " + s.next.name : ""), kind: "episode", image: s.image }; map[u.itemId + "|" + u.title + "|" + u.date] = u; } });
    list("movie").forEach(function (m) { if (ymdOk(m.release) && m.release >= t) { var u = { date: m.release, itemId: m.id, title: m.title, sub: "Movie release", kind: "movie", image: m.image }; map[u.itemId + "|" + u.title + "|" + u.date] = u; } });
    return Object.keys(map).map(function (k) { return map[k]; }).filter(function (u) { return S.items[u.itemId]; }).sort(function (a, b) { return a.date.localeCompare(b.date) || (a.at || "").localeCompare(b.at || ""); });
  }
  function upCard(u) {
    var c = h("div", { cls: "pc" });
    var a = h("button", { cls: "art", style: "width:100%;padding:0;border:0;display:block", on: { click: function () { openUp(u); } } }, art({ image: u.image, title: u.title }), h("span", { cls: "badge" + (u.date === today() ? " new" : ""), text: fmtDate(u.date).toUpperCase() }));
    return add(c, a, h("div", { cls: "t", text: u.title }), h("div", { cls: "s", text: u.sub }));
  }
  function folderTiles() {
    var wrap = h("div", { cls: "folders" });
    S.folders.forEach(function (f) {
      var its = list().filter(function (i) { return (i.folders || []).indexOf(f.id) >= 0; });
      add(wrap, h("button", { cls: "fold", on: { click: function () { S.lib = { kind: "all", folder: f.id, state: "all" }; go("library"); } } },
        h("span", { cls: "e", text: f.emoji || "📁" }), h("div", null, h("b", { text: f.name }), h("span", { text: its.length + (its.length === 1 ? " title" : " titles") })),
        h("span", { cls: "stack" }, its.filter(function (i) { return safeImage(i.image); }).slice(0, 3).map(function (i) { return h("img", { src: safeImage(i.image), alt: "", loading: "lazy" }); }))));
    });
    add(wrap, h("button", { cls: "fold", style: "border-style:dashed", on: { click: newFolder } }, h("span", { cls: "e", text: "＋" }), h("div", null, h("b", { text: "New folder" }), h("span", { text: "e.g. Date night, Kids" }))));
    return wrap;
  }

  /* ---------- Upcoming ---------- */
  function viewUpcoming(v) {
    add(v, top("Upcoming", "New episodes and releases from everything you follow",
      h("button", { cls: "icon", "aria-label": "Check now", title: "Check now", on: { click: function (ev) { checkNow(ev.currentTarget); } } }, "↻")));
    var items = soon();
    if (!items.length) {
      add(v, h("div", { cls: "empty" }, h("b", { text: "Nothing scheduled yet" }), list().length ? "When a show you follow gets a new episode date, or a studio you follow announces a release, it lands here." : "Add some shows, movies or studios first."));
      return;
    }
    var groups = [], cur = null;
    items.forEach(function (u) {
      var label = groupLabel(u.date);
      if (!cur || cur.label !== label) { cur = { label: label, items: [] }; groups.push(cur); }
      cur.items.push(u);
    });
    groups.forEach(function (g) {
      add(v, h("div", { cls: "day-h", text: g.label }), h("div", { cls: "list" }, g.items.map(function (u) {
        var onList = u.kind !== "work" || workOnList(u);
        return h("div", { cls: "li" },
          h("button", { style: "padding:0;border:0;background:none", on: { click: function () { openUp(u); } } }, art({ image: u.image, title: u.title })),
          h("button", { style: "min-width:0;padding:0;border:0;background:none;text-align:left;color:inherit", on: { click: function () { openUp(u); } } },
            h("span", { cls: "k", text: u.kind === "episode" ? "New episode" : u.kind === "movie" ? "Movie" : "From a studio you follow" }), h("b", { text: u.title }), h("div", { cls: "s", text: u.sub })),
          h("div", { cls: "when" }, h("div", { text: fmtDate(u.date, true) }), u.at ? h("div", { text: fmtTime(u.at) }) : null,
            u.kind === "work" && !onList ? h("button", { cls: "btn sm ghost", style: "margin-top:6px", text: "+ List", on: { click: function () { addWork({ qid: u.qid, title: u.title, date: u.date, image: u.image, article: u.article, tv: /series/.test(u.sub) }); } } }) : null));
      })));
    });
  }
  function workOnList(u) {
    if (!u) return false;
    if (u.qid && (has("movie:" + u.qid) || has("show:" + u.qid))) return true;
    var t = norm(u.title);
    return list().some(function (i) { return (i.kind === "movie" || i.kind === "show") && norm(i.title) === t; });
  }
  function openUp(u) {
    if (u.kind === "work" && u.qid) openCard(workCard({ qid: u.qid, title: u.title, date: u.date, image: u.image, article: u.article, tv: / series/.test(u.sub) }));
    else openItem(u.itemId);
  }
  function groupLabel(d) {
    var t = today();
    if (d === t) return "Today"; if (d === today(1)) return "Tomorrow";
    if (d <= today(7)) return "This week"; if (d <= today(31)) return "This month";
    return new Date(d.slice(0, 7) + "-15T12:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }
  function checkNow(btn) {
    if (btn) { btn.disabled = true; btn.textContent = "…"; }
    flush();
    return api("/api/check", { method: "POST" }).then(function (r) { return refresh().then(function () { toast(r.newAlerts ? r.newAlerts + " new update" + (r.newAlerts > 1 ? "s" : "") : "Checked. Nothing new right now."); }); })
      .catch(function (e) { toast(e.message); }).then(function () { if (btn) { btn.disabled = false; btn.textContent = "↻"; } });
  }

  /* ---------- Library + folders ---------- */
  function viewLibrary(v) {
    var L = S.lib;
    var folder = S.folders.filter(function (f) { return f.id === L.folder; })[0];
    var inFolder = folder ? list().filter(function (i) { return (i.folders || []).indexOf(folder.id) >= 0; }).length : list().length;
    add(v, top(folder ? (folder.emoji ? folder.emoji + " " : "") + folder.name : "My list", inFolder + (inFolder === 1 ? " title" : " titles"),
      h("button", { cls: "icon", "aria-label": "Add", on: { click: function () { go("add"); } } }, "＋")));
    var kinds = [["all", "All"], ["show", "Shows"], ["movie", "Movies"], ["youtube", "YouTube"], ["company", "Following"]];
    add(v, h("div", { cls: "chips" }, kinds.map(function (k) { return h("button", { cls: "chip" + (L.kind === k[0] ? " on" : ""), text: k[1], on: { click: function () { L.kind = k[0]; render(); } } }); }),
      h("span", { style: "width:6px;flex:none" }),
      [["all", "Any"], ["unwatched", "To watch"], ["watched", "Watched"]].map(function (k) { return h("button", { cls: "chip" + (L.state === k[0] ? " on" : ""), text: k[1], on: { click: function () { L.state = k[0]; render(); } } }); })));
    add(v, h("div", { cls: "chips" }, h("button", { cls: "chip" + (!L.folder ? " on" : ""), text: "📚 Everything", on: { click: function () { L.folder = ""; render(); } } }),
      S.folders.map(function (f) { return h("button", { cls: "chip" + (L.folder === f.id ? " on" : ""), text: (f.emoji || "📁") + " " + f.name, on: { click: function () { L.folder = f.id; render(); } } }); }),
      h("button", { cls: "chip add", text: "+ Folder", on: { click: newFolder } })));
    if (folder) add(v, h("div", { style: "display:flex;gap:8px;margin:2px 0 10px" },
      h("button", { cls: "btn sm ghost", text: "Rename", on: { click: function () { editFolder(folder); } } }),
      h("button", { cls: "btn sm danger", text: "Delete folder", on: { click: function () { deleteFolder(folder); } } })));
    var items = list().filter(function (i) {
      if (L.kind !== "all" && i.kind !== L.kind) return false;
      if (L.folder && (i.folders || []).indexOf(L.folder) < 0) return false;
      var done = i.kind === "show" ? (i.aired && i.doneCount >= i.aired) : i.kind === "company" ? false : !!i.watched;
      if (L.state === "watched" && !done) return false;
      if (L.state === "unwatched" && (done || i.kind === "company")) return false;
      return true;
    });
    if (!items.length) { add(v, h("div", { cls: "empty" }, h("b", { text: folder ? "This folder is empty" : "Nothing here yet" }), folder ? "Open any title and tap this folder’s name to put it here. A title can be in as many folders as you like." : "Try another filter, or add something.")); return; }
    var yt = items.filter(function (i) { return i.kind === "youtube"; }), rest = items.filter(function (i) { return i.kind !== "youtube"; });
    if (rest.length) add(v, h("div", { cls: "grid" }, rest.map(card)));
    if (yt.length) add(v, h("div", { cls: "sec" }, rest.length ? sec("YouTube") : null, h("div", { cls: "grid", style: "grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr))" }, yt.map(card))));
  }
  var EMOJI = ["👨‍👩‍👧", "💛", "💑", "🍿", "🧒", "🎉", "😱", "😂", "🏈", "🌙", "✈️", "📁"];
  function folderDialog(title, f, done) {
    var emo = (f && f.emoji) || "🍿";
    var input = h("input", { value: (f && f.name) || "", placeholder: "Watch with family", maxlength: "120" });
    var row = h("div", { cls: "emojis" });
    EMOJI.forEach(function (e) { add(row, h("button", { type: "button", cls: e === emo ? "on" : "", text: e, on: { click: function () { emo = e; row.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b.textContent === e); }); } } })); });
    var dlg = h("div", { cls: "dialog" });
    var close = function () { dlg.remove(); };
    add(dlg, h("form", { on: { submit: function (ev) { ev.preventDefault(); var n = input.value.trim(); if (!n) return; close(); done(n, emo); } } },
      h("h3", { text: title }), input, row,
      h("div", { cls: "row2" }, h("button", { type: "button", cls: "btn ghost", text: "Cancel", on: { click: close } }), h("button", { type: "submit", cls: "btn primary", text: "Save" }))));
    dlg.addEventListener("click", function (ev) { if (ev.target === dlg) close(); });
    document.body.appendChild(dlg); setTimeout(function () { input.focus(); }, 30);
  }
  function saveFolders() { persist(); api("/api/folders", { method: "PUT", body: { folders: S.folders } }).catch(function (e) { toast(e.message); }); }
  function newFolder(cb) {
    folderDialog("New folder", null, function (name, emoji) {
      var f = { id: "f" + Date.now().toString(36), name: name, emoji: emoji };
      S.folders.push(f); saveFolders(); toast("Folder “" + name + "” added");
      if (typeof cb === "function") cb(f); else render();
    });
  }
  function editFolder(f) { folderDialog("Rename folder", f, function (name, emoji) { f.name = name; f.emoji = emoji; saveFolders(); render(); }); }
  function deleteFolder(f) {
    if (!confirm("Delete the folder “" + f.name + "”? The titles stay on your list.")) return;
    S.folders = S.folders.filter(function (x) { return x.id !== f.id; });
    list().forEach(function (i) { if ((i.folders || []).indexOf(f.id) >= 0) { i.folders = i.folders.filter(function (x) { return x !== f.id; }); save(i, true); } });
    S.lib.folder = ""; saveFolders(); render();
  }

  /* ---------- Add: search, photos, YouTube ---------- */
  function photoTile() {
    var input = h("input", { type: "file", accept: "image/*", multiple: true, "aria-label": "Add from photos", on: { change: function () { var files = [].slice.call(input.files || []); input.value = ""; if (files.length) { if (S.tab !== "add") go("add"); handlePhotos(files, "auto"); } } } });
    return h("label", null, h("span", { cls: "big", text: "📸" }), h("b", { text: "Add from photos" }), h("span", { text: "Posters, screenshots or your TV screen. Pick several at once." }), input);
  }
  function viewAdd(v) {
    var A = S.add;
    add(v, top("Add", "Search, snap a photo, or paste a YouTube link"));
    var q = h("input", { id: "w-q", type: "search", placeholder: "Search or paste a link", value: A.q, autocomplete: "off", enterkeyhint: "search" });
    var form = h("form", { cls: "searchbox", on: { submit: function (ev) { ev.preventDefault(); A.q = q.value.trim(); runSearch(); q.blur(); } } }, h("span", { text: "🔎" }), q, h("button", { cls: "btn sm primary", type: "submit", text: "Search" }));
    add(v, form);
    add(v, h("div", { cls: "chips", style: "margin-top:10px" }, [["all", "Everything"], ["show", "TV shows"], ["movie", "Movies"], ["company", "Studios & franchises"], ["youtube", "YouTube"]].map(function (k) {
      return h("button", { cls: "chip" + (A.kind === k[0] ? " on" : ""), text: k[1], on: { click: function () { A.kind = k[0]; A.q = q.value.trim(); if (A.q) runSearch(); else render(); } } });
    })));
    var dz = h("div", { cls: "drop drop-3" }, ytPhotoTile(), photoTile(), ytTile());
    ["dragenter", "dragover"].forEach(function (e) { dz.addEventListener(e, function (ev) { ev.preventDefault(); dz.classList.add("dragging"); }); });
    ["dragleave", "drop"].forEach(function (e) { dz.addEventListener(e, function () { dz.classList.remove("dragging"); }); });
    dz.addEventListener("drop", function (ev) { ev.preventDefault(); var f = [].slice.call(ev.dataTransfer.files || []).filter(function (x) { return /^image\//.test(x.type); }); if (f.length) handlePhotos(f, "auto"); });
    add(v, dz);
    if (A.ytImport) add(v, renderYtImport(A.ytImport));
    if (A.photos.length) add(v, h("section", { cls: "sec", id: "w-photos" }, sec("From your photos", "Clear", function () { A.photos = []; render(); }), A.photos.map(photoResult)));
    var box = h("section", { id: "w-results" });
    add(v, box);
    renderResults(box);
  }
  function ytTile() {
    return h("button", { cls: "tile", on: { click: ytDialog } }, h("span", { cls: "big", text: "▶️" }), h("b", { text: "Find a YouTube video" }), h("span", { text: "Thumbnail photo + its title, or paste the link" }));
  }
  function ytDialog() {
    var file = null;
    var t = h("input", { placeholder: "Video title, or paste the link", maxlength: "300" });
    var fi = h("input", { type: "file", accept: "image/*", style: "position:absolute;inset:0;opacity:0", on: { change: function () { file = fi.files[0] || null; lab.querySelector("b").textContent = file ? "📎 " + file.name : "Add the thumbnail (optional)"; } } });
    var lab = h("label", { cls: "btn ghost", style: "position:relative;width:100%;margin-top:10px;overflow:hidden" }, h("b", { text: "Add the thumbnail (optional)" }), fi);
    var dlg = h("div", { cls: "dialog" });
    var close = function () { dlg.remove(); };
    add(dlg, h("form", { on: { submit: function (ev) {
      ev.preventDefault(); var title = t.value.trim(); if (!title && !file) return; close();
      if (S.tab !== "add") go("add");
      if (file) handlePhotos([file], "youtube", title); else ytFind(title);
    } } }, h("h3", { text: "Find a YouTube video" }), h("p", { cls: "note", text: "Type the title the way it shows on the thumbnail. A photo of the thumbnail helps when the title is short." }), t, lab,
      h("div", { cls: "row2" }, h("button", { type: "button", cls: "btn ghost", text: "Cancel", on: { click: close } }), h("button", { type: "submit", cls: "btn primary", text: "Find it" }))));
    dlg.addEventListener("click", function (ev) { if (ev.target === dlg) close(); });
    document.body.appendChild(dlg); setTimeout(function () { t.focus(); }, 30);
  }
  function ytFind(title) {
    var A = S.add;
    A.q = title; A.kind = "youtube"; A.busy = true; A.results = null; render();
    api("/api/youtube", { method: "POST", body: { q: title } }).then(function (r) {
      A.busy = false; A.results = { videos: r.results || [], fallback: r.fallback, shows: [], movies: [], companies: [] };
      if (r.best) { var it = addItem(r.best, "youtube-search", { silent: true }); toast("Saved “" + it.title + "”", "Undo", function () { removeItem(it.id, true); }); }
      else if (!r.results || !r.results.length) toast("Couldn’t find it automatically. Try the YouTube search link.");
      render();
    }).catch(function (e) { A.busy = false; render(); toast(e.message); });
  }
  var searchSeq = 0;
  function runSearch() {
    var A = S.add, seq = ++searchSeq;
    if (!A.q) { A.results = null; render(); return; }
    A.busy = true; render();
    var p = A.kind === "youtube" ? api("/api/youtube", { method: "POST", body: { q: A.q } }).then(function (r) { return { videos: r.results || [], fallback: r.fallback, shows: [], movies: [], companies: [] }; })
      : api("/api/search?kind=" + A.kind + "&q=" + encodeURIComponent(A.q));
    p.then(function (r) {
      if (seq !== searchSeq) return;
      A.busy = false; A.results = r; render();
      var first = document.querySelector(".result-group");
      if (first) first.scrollIntoView({ block: "start", behavior: "smooth" });
    })
      .catch(function (e) { if (seq !== searchSeq) return; A.busy = false; render(); toast(e.message); });
  }
  function renderResults(box) {
    var A = S.add, r = A.results;
    if (A.busy) { add(box, h("p", { cls: "note", style: "margin:18px 4px" }, h("span", { cls: "spin" }), "  Searching…")); return; }
    if (!r) {
      add(box, h("div", { cls: "sec" }, sec("Ideas"), h("div", { cls: "chips" }, ["Marvel Cinematic Universe", "Pixar", "A24", "Severance", "The Bear", "Dune: Part Three"].map(function (s) {
        return h("button", { cls: "chip", text: s, on: { click: function () { A.q = s; A.kind = /Marvel|Pixar|A24/.test(s) ? "company" : "all"; runSearch(); } } });
      }))));
      return;
    }
    var any = false;
    [["shows", "TV shows"], ["movies", "Movies"], ["companies", "Studios, franchises & networks"], ["videos", "YouTube"]].forEach(function (g) {
      var arr = r[g[0]] || []; if (!arr.length) return; any = true;
      add(box, h("div", { cls: "result-group" }, h("h3", { text: g[1] }), h("div", { cls: "list" }, arr.map(resultRow))));
    });
    if (A.kind === "youtube" && safeUrl(r.fallback)) add(box, h("p", { cls: "note", style: "margin-top:12px" }, "Not the right one? ", h("a", { href: safeUrl(r.fallback), target: "_blank", rel: "noopener", text: "Search YouTube for “" + A.q + "”" })));
    if (!any) add(box, h("div", { cls: "empty", style: "margin-top:16px" }, h("b", { text: "No matches" }), "Try a shorter name, or pick a different type above."));
  }
  function resultRow(c) {
    var on = has(c.id);
    var sub = c.kind === "show" ? [c.year, c.network, c.status === "Ended" ? "Ended" : ""].filter(Boolean).join(" · ") :
      c.kind === "movie" ? [c.year, c.tagline && c.tagline.replace(/^\d{4}\s*/, "")].filter(Boolean).join(" · ") :
      c.kind === "youtube" ? [c.channel, c.length, c.published].filter(Boolean).join(" · ") : c.desc;
    return h("div", { cls: "sr" + (c.kind === "youtube" ? " yt" : c.kind === "company" ? " co" : "") },
      c.kind === "company" && !c.image ? ph(c.title) : art(c, c.kind === "company" ? "logo" : ""),
      h("button", { cls: "main", on: { click: function () { openCard(c); } } }, h("b", { text: c.title }), h("div", { cls: "s", text: sub || "" })),
      on ? h("button", { cls: "btn sm ok", text: "✓ Added", on: { click: function () { openItem(c.id); } } })
        : h("button", { cls: "btn sm primary", text: c.kind === "company" ? "Follow" : "+ Add", on: { click: function () { addItem(c, "search"); } } }));
  }

  /* photos → AI → auto-add */
  function shrink(file, max, quality) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var sc = Math.min(1, (max || 1024) / Math.max(img.naturalWidth, img.naturalHeight));
        var cv = document.createElement("canvas"); cv.width = Math.round(img.naturalWidth * sc); cv.height = Math.round(img.naturalHeight * sc);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        resolve(cv.toDataURL("image/jpeg", quality || 0.82));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file isn’t a photo this browser can open (HEIC from Files can fail; try from Photos).")); };
      img.src = url;
    });
  }

  /* ---------- Multi-YouTube Photo Import ---------- */
  function ytPhotoTile() {
    var input = h("input", {
      type: "file", accept: "image/*", "aria-label": "Import YouTube from Photo",
      on: { change: function () { var f = input.files && input.files[0]; input.value = ""; if (f) startYtPhotoImport(f); } }
    });
    return h("label", { cls: "tile-yt-multi" },
      h("span", { cls: "big", text: "📺" }),
      h("b", { text: "Import YouTube from Photo" }),
      h("span", { text: "Send a photo or screenshot with multiple YouTube videos to add them all at once (or paste)" }),
      input);
  }
  function ytQuickImportBtn() {
    var input = h("input", {
      type: "file", accept: "image/*", "aria-label": "Import YouTube from Photo",
      on: { change: function () { var f = input.files && input.files[0]; input.value = ""; if (f) startYtPhotoImport(f); } }
    });
    return h("label", { cls: "btn sm primary" }, "📺 Import YouTube from Photo", input);
  }
  /* Clean up multi-YouTube photo import results (the import worker can return
     banner text read off a thumbnail as its own "video", and can attach a
     look-alike YouTube video as a "direct" link). Runs in the app so the list
     Warren reviews matches the photo. */
  function ytNorm(t) {
    return String(t || "").toLowerCase().normalize("NFKD").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function ytWords(t) { return ytNorm(t).split(" ").filter(Boolean); }
  function ytStem(w) { return w.length > 3 && w.charAt(w.length - 1) === "s" ? w.slice(0, -1) : w; }
  function ytAllCaps(t) { var L = String(t || "").replace(/[^A-Za-z]/g, ""); return L.length >= 3 && L === L.toUpperCase(); }
  function ytSecs(d) { return String(d || "").split(":").reduce(function (a, x) { return a * 60 + (Number(x) || 0); }, 0); }
  function ytHash(s) { var h1 = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 0x01000193); } return (h1 >>> 0).toString(36) + s.length.toString(36); }
  function cleanYtImportVideos(list) {
    var vids = (list || []).filter(function (v) { return v && (v.title || v.extractedTitle); });
    var photoTitle = function (v) { return v.extractedTitle || v.title || ""; };
    // 1) thumbnail banner text extracted as a separate video
    var kept = vids.filter(function (v, i) {
      var t = photoTitle(v);
      var w = ytWords(t);
      if (w.length > 3 || vids.length < 2) return true;
      var others = vids.filter(function (o, j) { return j !== i && ytWords(photoTitle(o)).length > w.length; });
      if (!others.length) return true;
      var nt = ytNorm(t);
      if (others.some(function (o) { return ytNorm(photoTitle(o)).indexOf(nt) !== -1; })) return false;
      var stems = w.map(ytStem);
      if (w.length >= 2 && others.some(function (o) {
        var ow = ytWords(photoTitle(o)).map(ytStem);
        return stems.every(function (x) { return ow.indexOf(x) !== -1; });
      })) return false;
      // short banner text: drop when it is ALL CAPS, or when it shares the thumbnail length stamp
      if (!v.resolved && ytAllCaps(t)) return false;
      if (ytAllCaps(t) && v.length && others.some(function (o) { return o.length === v.length; })) return false;
      if (ytAllCaps(t) && !v.resolved) return false;
      if (ytAllCaps(t)) {
        // resolved look-alike for banner text (e.g. a compilation) — not a real listed video
        var got = ytWords(v.title).map(ytStem);
        var overlap = stems.filter(function (x) { return got.indexOf(x) !== -1; }).length / stems.length;
        if (overlap < 1 || ytWords(v.title).length > w.length + 2) return false;
      }
      return true;
    });
    // 2) a "direct" match must actually be the video whose title was read from the photo
    kept = kept.map(function (v) {
      if (!v.resolved || !v.extractedTitle) return v;
      var want = ytNorm(v.extractedTitle), got = ytNorm(v.title);
      var ww = ytWords(v.extractedTitle).map(ytStem), gw = ytWords(v.title).map(ytStem);
      var overlap = ww.filter(function (x) { return gw.indexOf(x) !== -1; }).length / Math.max(1, ww.length);
      var contained = got === want || got.indexOf(want) !== -1 || want.indexOf(got) !== -1;
      if ((contained && overlap >= 0.6) || overlap >= 0.99) return v;
      var q = v.extractedTitle;
      var url = "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
      return Object.assign({}, v, {
        id: "yt:s:" + ytHash(want),
        ytId: "",
        title: v.extractedTitle,
        channel: "",
        channelUrl: "",
        image: "",
        url: url,
        resolved: false,
        watchLinks: [{ name: "YouTube", slug: "youtube", url: url, type: "stream" }]
      });
    });
    var seen = {};
    return kept.filter(function (v) { var k = v.resolved ? v.id : "t:" + ytNorm(v.title); if (seen[k]) return false; seen[k] = true; return true; });
  }

  function startYtPhotoImport(file) {
    if (S.tab !== "add") go("add");
    var job = { status: "wait", thumb: "", videos: [], selected: {}, error: "", addedCount: 0, note: "" };
    S.add.ytImport = job;
    render();
    shrink(file, 1440, 0.86).then(function (dataUrl) {
      job.thumb = dataUrl;
      render();
      return api("/api/import-youtube-photo", { method: "POST", body: { image: dataUrl } });
    }).then(function (res) {
      if (S.add.ytImport !== job) return;
      job.status = "done";
      job.videos = cleanYtImportVideos(Array.isArray(res.videos) ? res.videos : []);
      job.note = res.note || "";
      job.selected = {};
      job.videos.forEach(function (v) { if (!has(v.id)) job.selected[v.id] = true; });
      render();
      if (job.videos.length) toast("Found " + job.videos.length + " YouTube " + (job.videos.length === 1 ? "video" : "videos") + " in your photo");
    }).catch(function (e) {
      if (S.add.ytImport !== job) return;
      job.status = "err";
      job.error = (e && e.message) || "Couldn’t read YouTube videos from that photo.";
      render();
      toast(job.error);
    });
  }
  function addSelectedYtImport(job) {
    var toAdd = job.videos.filter(function (v) { return job.selected[v.id] && !has(v.id); });
    if (!toAdd.length) { toast("No new videos selected."); return; }
    toAdd.forEach(function (v) {
      addItem(v, "youtube-photo", { silent: true });
      job.selected[v.id] = false;
    });
    job.addedCount = (job.addedCount || 0) + toAdd.length;
    flush();
    toast("Added " + toAdd.length + " YouTube " + (toAdd.length === 1 ? "video" : "videos") + " to your list");
    render();
  }
  function renderYtImport(job) {
    var wrap = h("section", { cls: "sec", id: "w-yt-import" },
      sec("Import YouTube from Photo", "Clear", function () { S.add.ytImport = null; render(); }));
    var box = h("div", { cls: "yt-import" });
    var head = h("div", { cls: "yt-import-head" },
      job.thumb ? h("img", { cls: "yt-import-thumb", src: job.thumb, alt: "" }) : null,
      h("div", { cls: "yt-import-meta" },
        job.status === "wait"
          ? [h("b", null, h("span", { cls: "spin" }), "  Reading YouTube videos from your photo…"), h("div", { cls: "s", text: "Finding every video title and resolving YouTube links" })]
          : job.status === "err"
            ? [h("b", { style: "color:var(--danger)", text: "Couldn’t read that photo" }), h("div", { cls: "s", text: job.error })]
            : [h("b", { text: job.videos.length ? "Found " + job.videos.length + " YouTube " + (job.videos.length === 1 ? "video" : "videos") : "No YouTube videos found" }),
               h("div", { cls: "s", text: job.videos.length ? "Uncheck any you don’t want, then tap Add all." : (job.note || "Try a clearer photo or closer crop of the YouTube list.") })]));
    add(box, head);

    if (job.status === "done" && job.videos.length) {
      var selCount = job.videos.filter(function (v) { return job.selected[v.id] && !has(v.id); }).length;
      var newCount = job.videos.filter(function (v) { return !has(v.id); }).length;
      var bar = h("div", { cls: "yt-import-bar" },
        h("div", { cls: "left" },
          h("button", {
            cls: "btn primary",
            id: "w-yt-add-all",
            disabled: selCount === 0,
            text: selCount ? "+ Add all (" + selCount + ")" : (newCount === 0 ? "✓ All added" : "Select videos to add"),
            on: { click: function () { addSelectedYtImport(job); } }
          }),
          newCount > 1 ? h("button", {
            cls: "btn sm ghost",
            text: selCount === newCount ? "Select none" : "Select all",
            on: { click: function () {
              var on = selCount !== newCount;
              job.videos.forEach(function (v) { if (!has(v.id)) job.selected[v.id] = on; });
              render();
            } }
          }) : null));
      add(box, bar);

      var listEl = h("div", { cls: "yt-import-list" });
      job.videos.forEach(function (v) {
        var already = has(v.id);
        var checked = !already && !!job.selected[v.id];
        var cb = h("input", {
          type: "checkbox",
          cls: "yt-imp-cb",
          checked: checked,
          disabled: already,
          "aria-label": "Select " + v.title,
          on: { change: function () { job.selected[v.id] = cb.checked; render(); } }
        });
        var thumbEl = safeImage(v.image) ? h("img", { cls: "yt-imp-img", src: safeImage(v.image), alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : ph(v.title);
        var metaBits = [v.channel, v.length].filter(Boolean).join(" · ");
        var row = h("div", { cls: "yt-imp-row" + (already ? " saved" : "") },
          cb,
          thumbEl,
          h("div", { cls: "yt-imp-info" },
            h("b", { text: v.title }),
            h("div", { cls: "s" },
              metaBits ? h("span", { text: metaBits }) : null,
              already ? h("span", { cls: "yt-imp-tag ok", text: "✓ On your list" })
                : h("span", { cls: "yt-imp-tag", text: v.resolved ? "Direct YouTube link" : "YouTube search link" }))),
          safeUrl(v.url) ? h("a", { cls: "btn sm ghost yt-imp-link", href: safeUrl(v.url), target: "_blank", rel: "noopener", text: "▶ YouTube" }) : null);
        add(listEl, row);
      });
      add(box, listEl);
    }
    add(wrap, box);
    return wrap;
  }

  function handlePhotos(files, mode, hint) {
    var A = S.add;
    var jobs = files.slice(0, 20).map(function (f) { return { file: f, mode: mode, hint: hint || "", status: "wait", thumb: "", added: null, res: null, error: "" }; });
    A.photos = jobs.concat(A.photos).slice(0, 30);
    render();
    var chain = Promise.resolve();
    jobs.forEach(function (j) { chain = chain.then(function () { return runPhoto(j); }); });
    chain.then(function () {
      var n = jobs.filter(function (j) { return j.added; }).length;
      if (jobs.length > 1) toast("Added " + n + " of " + jobs.length + " from your photos");
    });
  }
  function runPhoto(j) {
    j.status = "wait"; j.error = ""; renderPhotos();
    var p = j.data ? Promise.resolve(j.data) : shrink(j.file, 1024);
    return p.then(function (data) {
      j.data = data; j.thumb = data; renderPhotos();
      return api("/api/identify", { method: "POST", body: { image: data, hint: j.hint, mode: j.mode } });
    }).then(function (r) {
      j.res = r;
      if (r.best) {
        var existed = has(r.best.id);
        var it = addItem(r.best, "photo", { silent: true });
        j.added = it.id; j.existed = existed; j.status = "ok";
        if (S.add.photos.length === 1 || j === S.add.photos[0]) toast((existed ? "Already on your list: " : "Added ") + it.title, existed ? null : "Undo", function () { undoPhoto(j); });
      } else { j.status = "none"; }
      renderPhotos();
    }).catch(function (e) { j.status = "err"; j.error = e.message; renderPhotos(); });
  }
  function undoPhoto(j) { if (j.added && !j.existed) removeItem(j.added, true); j.added = null; j.status = "none"; renderPhotos(); }
  function choosePhoto(j, c) {
    if (j.added && !j.existed && j.added !== c.id) removeItem(j.added, true);
    var existed = has(c.id);
    var it = addItem(c, "photo", { silent: true }); j.added = it.id; j.existed = existed; j.status = "ok";
    if (j.res) j.res.best = c;
    toast("Added " + it.title); renderPhotos();
  }
  function renderPhotos() {
    if (S.tab !== "add") return;
    var sec0 = $("#w-photos");
    if (!sec0) { render(); return; }
    var head = sec0.firstChild; clear(sec0); add(sec0, head, S.add.photos.map(photoResult));
  }
  function photoResult(j) {
    var r = j.res || {}, best = r.best, reading = r.reading || {};
    var right = h("div", { style: "min-width:0" });
    if (j.status === "wait") add(right, h("div", { cls: "st wait" }, h("span", { cls: "spin" }), "  Looking at the photo…"), h("div", { cls: "s", text: j.file ? j.file.name : "" }));
    else if (j.status === "err") add(right, h("div", { cls: "st err", text: "Couldn’t read it" }), h("div", { cls: "s", text: j.error }), h("div", { cls: "acts" }, h("button", { cls: "btn sm ghost", text: "Try again", on: { click: function () { runPhoto(j); } } })));
    else if (j.status === "ok" && best) {
      var it = S.items[j.added] || best;
      add(right, h("div", { cls: "st ok", text: j.existed ? "✓ Already on your list" : "✓ Added to your list" }),
        h("b", { text: it.title }), h("div", { cls: "s", text: [kindLabel(best.kind), best.year || best.channel].filter(Boolean).join(" · ") + (reading.title && reading.title.toLowerCase() !== (best.title || "").toLowerCase() ? " · read “" + reading.title + "”" : "") }),
        h("div", { cls: "acts" },
          h("button", { cls: "btn sm ghost", text: "Open", on: { click: function () { openItem(it.id); } } }),
          !j.existed ? h("button", { cls: "btn sm ghost", text: "Undo", on: { click: function () { undoPhoto(j); } } }) : null,
          safeUrl(best.url) ? h("a", { cls: "btn sm ghost", href: safeUrl(best.url), target: "_blank", rel: "noopener", text: best.kind === "youtube" ? "▶ Watch" : "Info" }) : null));
    } else {
      add(right, h("div", { cls: "st wait", text: j.added === null && r.best ? "Undone" : "Not sure what this is" }),
        h("div", { cls: "s", text: r.note || (reading.title ? "I read “" + reading.title + "” but couldn’t match it." : "Type the name and I’ll find it.") }));
    }
    var alts = (r.alternatives || []).filter(function (c) { return !best || c.id !== best.id; }).slice(0, 4);
    if (j.status !== "wait" && alts.length) add(right, h("div", { cls: "note", style: "margin-top:8px", text: "Not it? Pick one:" }), h("div", { cls: "alts" }, alts.map(function (c) { return h("button", { text: c.title + (c.year ? " (" + c.year + ")" : "") + " · " + kindLabel(c.kind), on: { click: function () { choosePhoto(j, c); } } }); })));
    if (j.status !== "wait") {
      var inp = h("input", { placeholder: j.mode === "youtube" ? "Video title" : "Type the name", value: j.hint || "" });
      add(right, h("form", { cls: "retry", on: { submit: function (ev) { ev.preventDefault(); j.hint = inp.value.trim(); if (j.added && !j.existed) removeItem(j.added, true); j.added = null; runPhoto(j); } } }, inp, h("button", { cls: "btn sm", type: "submit", text: "Find" })));
      if (safeUrl(r.fallback) && j.mode === "youtube" && !best) add(right, h("a", { cls: "note", href: safeUrl(r.fallback), target: "_blank", rel: "noopener", text: "Search YouTube instead" }));
    }
    return h("div", { cls: "photo-res" }, j.thumb ? h("img", { src: j.thumb, alt: "Your photo" }) : h("div", { cls: "ph", style: "width:84px;height:112px;border-radius:10px;background:var(--card-2)" }), right);
  }

  /* ---------- Alerts + notifications ---------- */
  function alertRow(a) {
    var it = S.items[a.itemId] || {};
    return h("button", { cls: "li" + (a.read ? "" : " unread"), on: { click: function () { openItem(a.itemId); } } },
      art({ image: a.image || it.image, title: it.title || a.title }),
      h("div", { style: "min-width:0" }, h("span", { cls: "k", text: a.type === "episode" ? "New episode" : a.type === "release" ? "Out today" : "New from a studio" }), h("b", { text: a.title }), h("div", { cls: "s", text: a.body })),
      h("div", { cls: "when", text: ago(a.at) }));
  }
  function pushState() { try { return localStorage.getItem(PUSH_KEY) === "on"; } catch (e) { return false; } }
  function viewAlerts(v) {
    add(v, top("Alerts", "Last checked " + ago(S.lastCheck) + " · checks every 2 hours",
      h("button", { cls: "icon", "aria-label": "Check now", title: "Check now", on: { click: function (ev) { checkNow(ev.currentTarget); } } }, "↻")));
    var on = pushState() && S.devices > 0;
    var note = window.WdPush ? WdPush.readyNote() : "";
    var pushBtn = h("button", { cls: "sw" + (on ? " on" : ""), "aria-label": "Notifications on this device", on: { click: function () { togglePush(pushBtn); } } });
    add(v, h("section", { cls: "sec" }, sec("Notifications"),
      h("div", { cls: "toggle" }, h("div", null, h("b", { text: "Push notifications on this device" }), h("span", { text: note || (on ? "On. " + S.devices + " device" + (S.devices === 1 ? "" : "s") + " signed up." : "Get a ping when a new episode drops or a studio you follow announces something.") })), pushBtn),
      prefToggle("episodes", "New episodes", "For the shows on your list"),
      prefToggle("releases", "New releases", "Movies on your list coming out, and new titles from studios you follow"),
      on ? h("button", { cls: "btn sm ghost", style: "margin-top:4px", text: "Send a test notification", on: { click: function () { api("/api/push/test", { method: "POST" }).then(function (r) { toast(r.sent ? "Sent. It should pop up in a moment." : (r.error || "No device got it.")); }).catch(function (e) { toast(e.message); }); } } }) : null,
      h("p", { cls: "note", text: "Turn alerts off for a single title from its page (the bell)." })));
    add(v, h("section", { cls: "sec" }, sec("Recent", S.alerts.length ? "Clear" : null, function () { S.alerts = []; persist(); api("/api/alerts", { method: "DELETE" }).catch(function () {}); render(); }),
      S.alerts.length ? h("div", { cls: "list" }, S.alerts.map(alertRow)) : h("div", { cls: "empty" }, h("b", { text: "No alerts yet" }), "New episodes and releases from what you follow show up here.")));
  }
  function prefToggle(key, title, sub) {
    var b = h("button", { cls: "sw" + (S.prefs[key] !== false ? " on" : ""), "aria-label": title, on: { click: function () { S.prefs[key] = S.prefs[key] === false; b.classList.toggle("on", S.prefs[key] !== false); persist(); api("/api/prefs", { method: "PUT", body: { prefs: S.prefs } }).catch(function (e) { toast(e.message); }); } } });
    return h("div", { cls: "toggle" }, h("div", null, h("b", { text: title }), h("span", { text: sub })), b);
  }
  function togglePush(btn) {
    if (!window.WdPush) { toast("Notifications didn’t load."); return; }
    var on = pushState() && S.devices > 0;
    btn.disabled = true;
    (on ? WdPush.disable("watch") : WdPush.toggle("watch", { enabled: true })).then(function (state) {
      try { localStorage.setItem(PUSH_KEY, state ? "on" : "off"); } catch (e) {}
      toast(state ? "Notifications are on for this device." : "Notifications are off for this device.");
      return refresh();
    }).catch(function (e) { toast(e.message); }).then(function () { btn.disabled = false; render(); });
  }

  /* ---------- detail sheet (saved items and previews of anything you tap) ---------- */
  var sheetId = null, preview = null, sheetStack = [];
  var sheetReturnFocus = null;
  var sheetReturnLabel = "";
  function mountSheet() {
    var bg = $(".sheet-bg") || document.body.appendChild(h("div", { cls: "sheet-bg", on: { click: function () { closeSheet(); } } }));
    var sh = $(".sheet") || document.body.appendChild(h("div", { cls: "sheet", role: "dialog", "aria-modal": "true" }));
    rerenderSheet();
    sh.scrollTop = 0;
    document.documentElement.style.overflow = "hidden";
    requestAnimationFrame(function () { bg.classList.add("in"); sh.classList.add("in"); });
  }
  function pushCurrent() { if (sheetId) sheetStack.push({ id: sheetId, preview: preview }); }
  function openItem(id, nested) {
    var it = S.items[id];
    if (!it) { toast("That title isn’t on your list anymore."); return; }
    if (nested) pushCurrent(); else { sheetStack = []; sheetReturnFocus = document.activeElement; sheetReturnLabel = (document.activeElement && document.activeElement.getAttribute("aria-label")) || ""; }
    sheetId = id; preview = null;
    if (location.hash !== "#item=" + encodeURIComponent(id)) history.pushState({ sheet: id }, "", "#item=" + encodeURIComponent(id));
    mountSheet();
  }
  function openCard(card, nested) {
    if (!card) return;
    if (card.kind === "youtube" && !has(card.id) && card.url && !card.title) { window.open(card.url, "_blank", "noopener"); return; }
    var saved = savedFor(card);
    if (saved) { openItem(saved.id, nested); return; }
    if (nested) pushCurrent(); else { sheetStack = []; sheetReturnFocus = document.activeElement; sheetReturnLabel = (document.activeElement && document.activeElement.getAttribute("aria-label")) || card.title || ""; }
    preview = card; sheetId = card.id;
    if (!/^#(item|view)=/.test(location.hash)) history.pushState({ sheet: card.id }, "", "#view=" + encodeURIComponent(card.id));
    mountSheet();
  }
  function sheetBack() {
    var prev = sheetStack.pop(); if (!prev) { closeSheet(); return; }
    sheetId = prev.id; preview = prev.preview;
    if (!preview && !S.items[sheetId]) { closeSheet(); return; }
    rerenderSheet(); var sh = $(".sheet"); if (sh) sh.scrollTop = 0;
  }
  function closeSheet(fromPop) {
    sheetId = null; preview = null; sheetStack = [];
    var bg = $(".sheet-bg"), sh = $(".sheet");
    if (bg) bg.classList.remove("in"); if (sh) sh.classList.remove("in");
    document.documentElement.style.overflow = "";
    setTimeout(function () { if (!sheetId) { if (bg) bg.remove(); if (sh) sh.remove(); } }, 260);
    if (fromPop !== true && /^#(item|view)=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search + (S.tab === "home" ? "" : "#" + S.tab));
    render();
    var back = sheetReturnFocus && document.contains(sheetReturnFocus) ? sheetReturnFocus : (sheetReturnLabel ? document.querySelector('[aria-label="' + sheetReturnLabel.replace(/"/g, "") + '"]') : null);
    sheetReturnFocus = null;
    sheetReturnLabel = "";
    if (back && typeof back.focus === "function") { try { back.focus(); } catch (e) {} }
  }
  function savedFor(c) {
    if (!c) return null;
    if (S.items[c.id]) return S.items[c.id];
    if (c.qid && S.items["movie:" + c.qid]) return S.items["movie:" + c.qid];
    if (c.tvmazeId && S.items["show:" + c.tvmazeId]) return S.items["show:" + c.tvmazeId];
    if (c.kind === "show" || c.tv) { var t = norm(c.title); return list("show").filter(function (s) { return norm(s.title) === t; })[0] || null; }
    return null;
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function isDone(it) { return !!it && (it.kind === "show" ? !!(it.aired && it.doneCount >= it.aired) : !!it.watched); }
  function addFromCard(c, source) {
    if (c.kind === "show" && !c.tvmazeId) return addWork({ qid: c.qid, title: c.title, date: c.release || c.year || "", image: c.image, tv: true });
    var card = {}; for (var k in c) if (["tier", "reason", "extra", "date"].indexOf(k) < 0) card[k] = c[k];
    if (c.kind === "movie" && c.date && c.date.length === 10 && !card.release) card.release = c.date;
    addItem(card, source || "watch-first");
    return Promise.resolve();
  }
  function rerenderSheet() {
    var sh = $(".sheet"); if (!sh || !sheetId) return;
    var saved = S.items[sheetId] || (preview ? savedFor(preview) : null);
    if (saved && preview) { sheetId = saved.id; preview = null; }
    var it = saved || preview; if (!it) { closeSheet(); return; }
    var isPreview = !saved;
    var st = sh.scrollTop; clear(sh);
    var hero = h("div", { cls: "sh-hero" + (it.kind === "youtube" ? " yt" : "") },
      h("div", { cls: "bgimg", style: safeImage(it.image) ? "background-image:url('" + safeImage(it.image).replace(/'/g, "%27").replace(/\\/g, "") + "')" : "background:linear-gradient(150deg,hsl(" + hue(it.title) + " 55% 30%),#111)" }),
      h("div", { cls: "in" }, it.kind === "company" ? (safeImage(it.image) ? art(it, "poster logo") : ph(it.title, "ph poster")) : art(it, "poster"),
        h("div", null, h("div", { cls: "k", style: "font-size:.72rem;font-weight:800;letter-spacing:.08em;color:var(--accent-2);text-transform:uppercase", text: kindLabel(it.kind) + (isPreview ? " · not on your list" : "") }), h("h2", { text: it.title }),
          h("div", { cls: "s", text: metaLine(it) }))));
    add(sh, sheetStack.length ? h("button", { cls: "sh-back", "aria-label": "Back", text: "‹ Back", on: { click: sheetBack } }) : null,
      h("button", { cls: "sh-close", "aria-label": "Close", text: "✕", on: { click: function () { closeSheet(); } } }), hero);
    var body = h("div", { cls: "sh-body" });
    add(sh, body);
    var actions = h("div", { cls: "acts-row" });
    if (isPreview) {
      add(actions, h("button", { cls: "btn primary", text: it.kind === "company" ? "Follow" : "+ Add to my list", on: { click: function (ev) { ev.currentTarget.disabled = true; addFromCard(it, "preview").then(function () { rerenderSheet(); }); } } }));
    } else if (it.kind === "movie" || it.kind === "youtube") add(actions, h("button", { cls: "btn " + (it.watched ? "ok" : "primary"), text: it.watched ? "✓ Watched" : "Mark watched", on: { click: function () { quickCheck(it).then(rerenderSheet); } } }));
    if (it.kind === "youtube") add(actions, h("a", { cls: "btn", href: safeUrl(it.url) || (it.ytId ? "https://www.youtube.com/watch?v=" + it.ytId : "https://www.youtube.com/results?search_query=" + encodeURIComponent(it.title || "")), target: "_blank", rel: "noopener", text: "▶ Watch on YouTube" }));
    else if (safeUrl(it.url)) add(actions, h("a", { cls: "btn ghost", href: safeUrl(it.url), target: "_blank", rel: "noopener", text: /tvmaze/.test(it.url) ? "TVmaze" : /wikidata/.test(it.url) ? "Wikidata" : "Wikipedia" }));
    if (!isPreview && it.kind !== "youtube") add(actions, h("button", { cls: "btn ghost", "aria-pressed": it.notify !== false ? "true" : "false", text: it.notify !== false ? "🔔 Alerts on" : "🔕 Alerts off", on: { click: function () { it.notify = it.notify === false; save(it); rerenderSheet(); toast(it.notify ? "You’ll get alerts for " + it.title : "No alerts for " + it.title); } } }));
    add(body, actions);
    add(body, watchLinksSection(it));
    if (it.desc) add(body, h("p", { cls: "desc", text: it.desc }));
    if ((it.kind === "movie" && it.qid) || (it.kind === "show" && (it.tvmazeId || it.qid))) { var wf = h("div", { cls: "sec wf" }); add(body, wf); watchFirst(it, wf); }
    if (!isPreview) {
      add(body, h("div", { cls: "sec" }, sec("Folders"), h("div", { cls: "fchips" },
        S.folders.map(function (f) {
          var inF = (it.folders || []).indexOf(f.id) >= 0;
          return h("button", { cls: "chip" + (inF ? " on" : ""), text: (inF ? "✓ " : "") + (f.emoji || "📁") + " " + f.name, on: { click: function () {
            it.folders = inF ? it.folders.filter(function (x) { return x !== f.id; }) : (it.folders || []).concat(f.id); save(it); rerenderSheet();
          } } });
        }),
        h("button", { cls: "chip add", text: "+ New folder", on: { click: function () { newFolder(function (f) { it.folders = (it.folders || []).concat(f.id); save(it); rerenderSheet(); }); } } }))));
    }
    var slot = h("div");
    add(body, slot);
    if (it.kind === "show" && !isPreview) showBody(it, slot);
    if (it.kind === "company") companyBody(it, slot, isPreview);
    if (it.kind === "movie" && it.qid && !it.release) api("/api/movie?qid=" + it.qid).then(function (r) { if (r.movie && (r.movie.release || r.movie.minutes)) { it.release = r.movie.release; it.minutes = r.movie.minutes; if (!isPreview) save(it, true); if (sheetId === it.id) rerenderSheet(); } }).catch(function () {});
    if (!isPreview) add(body, h("div", { style: "margin-top:26px" }, h("button", { cls: "btn danger", text: it.kind === "company" ? "Unfollow" : "Remove from my list", on: { click: function () { closeSheet(); removeItem(it.id); } } })));
    sh.scrollTop = st;
  }

  /* ---------- Watch first ---------- */
  var TIERS = [["essential", "Essential", "Watch these or you’ll miss the main story."], ["recommended", "Recommended", "Adds a lot of context and characters."], ["optional", "Optional", "Small connections, nice to have."]];
  S.pre = {};
  function preKey(it) { return it.qid ? "qid=" + it.qid : "tvmaze=" + it.tvmazeId; }
  function loadPre(it, fresh) {
    var key = preKey(it), c = S.pre[key];
    if (c && !fresh) return c.p || Promise.resolve(c.data);
    var url = "/api/prereqs?" + key + "&title=" + encodeURIComponent(it.title || "") + (fresh ? "&fresh=1" : "");
    var p = api(url).then(function (d) { S.pre[key] = { data: d }; return d; });
    S.pre[key] = { p: p };
    p.catch(function () { delete S.pre[key]; });
    return p;
  }
  function watchFirst(it, box) {
    var key = preKey(it), c = S.pre[key];
    add(box, sec("Watch first"));
    var slot = h("div"); add(box, slot);
    if (!(c && c.data)) add(slot, h("p", { cls: "note" }, h("span", { cls: "spin" }), "  Working out what to watch first… The first look at a title can take about 15 seconds."));
    loadPre(it).then(function (d) {
      if (sheetId !== it.id && !(preview && preview.id === it.id)) return;
      clear(slot); renderPre(it, d, slot);
    }).catch(function (e) {
      clear(slot); add(slot, h("p", { cls: "note", text: "Couldn’t work this out right now: " + e.message + " " }), h("button", { cls: "btn sm ghost", text: "Try again", on: { click: function () { clear(box); watchFirst(it, box); } } }));
    });
  }
  function renderPre(it, d, slot) {
    var tiers = d.tiers || {};
    var all = [].concat(tiers.essential || [], tiers.recommended || [], tiers.optional || []);
    if (d.unknown) { add(slot, h("div", { cls: "wf-none" }, d.note || "Not enough information to work this out.")); return; }
    if (!all.length) {
      add(slot, h("div", { cls: "wf-none" }, h("b", { text: "🎬 No homework" }), h("span", { text: it.kind === "show" ? "This show stands on its own. Start with episode one." : "This one stands on its own. Nothing to watch first." })));
      return;
    }
    var ess = tiers.essential || [];
    var essDone = ess.filter(function (e) { return isDone(savedFor(e)); }).length;
    var missing = ess.filter(function (e) { return !savedFor(e); });
    var head = h("div", { cls: "wf-head" });
    if (ess.length) add(head, h("div", { cls: "wf-prog" },
      h("div", { cls: "top" }, h("b", { text: essDone + " of " + ess.length + (ess.length === 1 ? " essential" : " essentials") + " watched" }), h("span", { cls: "note", text: all.length + (all.length === 1 ? " title" : " titles") + " in all" })),
      h("div", { cls: "bar" }, h("i", { style: "width:" + Math.round(100 * essDone / ess.length) + "%" }))));
    if (missing.length) add(head, h("button", { cls: "btn sm primary", text: "+ Add all " + missing.length + " essential" + (missing.length > 1 ? "s" : ""), on: { click: function (ev) {
      ev.currentTarget.disabled = true;
      var chain = Promise.resolve();
      missing.forEach(function (e) { chain = chain.then(function () { return addFromCard(e, "watch-first"); }); });
      chain.then(function () { toast("Added " + missing.length + " essential" + (missing.length > 1 ? "s" : "") + " to your list"); rerenderSheet(); });
    } } }));
    add(slot, head);
    var n = 0;
    TIERS.forEach(function (t) {
      var arr = tiers[t[0]] || []; if (!arr.length) return;
      add(slot, h("div", { cls: "wf-tier " + t[0] }, h("span", { cls: "wf-badge", text: t[1] }), h("span", { cls: "note", text: t[2] })));
      add(slot, h("div", { cls: "list" }, arr.map(function (e) { n += 1; return preRow(e, n); })));
    });
    add(slot, h("p", { cls: "note", style: "margin-top:10px" }, "In watch order within each group. Ranked by AI from Wikidata links" + (d.at ? ", " + fmtDate(new Date(d.at).toLocaleDateString("en-CA")).toLowerCase().replace(/^today$/, "today") : "") + ". ",
      h("button", { cls: "link", text: "Refresh", on: { click: function () { var box = slot.parentNode; clear(box); loadPre(it, true).catch(function () {}); watchFirst(it, box); } } })));
  }
  function preRow(e, n) {
    var saved = savedFor(e), done = isDone(saved);
    var right;
    if (saved) {
      right = h("button", { cls: "wf-check" + (done ? " on" : ""), "aria-label": (done ? "Watched: " : "Mark watched: ") + e.title, text: "✓", on: { click: function (ev) {
        ev.stopPropagation();
        if (saved.kind === "show") {
          getShow(saved).then(function (show) {
            var airedEps = show.episodes.filter(aired);
            if (done) setEpisodes(saved, show, show.episodes.map(function (x) { return x.id; }), false);
            else if (airedEps.length) setEpisodes(saved, show, airedEps.map(function (x) { return x.id; }), true);
            toast(done ? "Marked " + saved.title + " unwatched" : "Marked all of " + saved.title + " watched"); rerenderSheet(); render();
          }).catch(function (er) { toast(er.message); });
        } else { quickCheck(saved).then(function () { rerenderSheet(); }); }
      } } });
    } else {
      right = h("button", { cls: "btn sm ghost", text: "+ Add", on: { click: function (ev) { ev.stopPropagation(); ev.currentTarget.disabled = true; addFromCard(e, "watch-first").then(function () { rerenderSheet(); }); } } });
    }
    return h("div", { cls: "li wf-row" + (done ? " done" : "") },
      h("button", { cls: "wf-art", "aria-label": e.title, on: { click: function () { openCard(e, true); } } }, art({ image: e.image, title: e.title }), h("span", { cls: "wf-n", text: String(n) })),
      h("button", { cls: "wf-main", on: { click: function () { openCard(e, true); } } },
        h("span", { cls: "k", text: (e.kind === "show" ? "Series" : "Movie") + (e.year ? " · " + e.year : "") + (saved ? (done ? " · watched" : " · on your list") : "") }),
        h("b", { text: e.title }), h("div", { cls: "s wf-why", text: e.reason || "" })),
      right);
  }
  function metaLine(it) {
    if (it.kind === "show") return [it.year, it.network, it.status].filter(Boolean).join(" · ");
    if (it.kind === "movie") return [it.release ? (it.release > today() ? "Out " : "") + fmtDate(it.release, true) : it.year, it.minutes ? Math.floor(it.minutes / 60) + "h " + (it.minutes % 60) + "m" : ""].filter(Boolean).join(" · ");
    if (it.kind === "youtube") return [it.channel, it.length].filter(Boolean).join(" · ");
    return it.desc || "";
  }
  function showBody(it, slot) {
    var c = S.shows[it.tvmazeId];
    if (!(c && c.data)) add(slot, h("p", { cls: "note" }, h("span", { cls: "spin" }), "  Loading episodes…"));
    getShow(it).then(function (show) {
      if (sheetId !== it.id) return;
      syncShowMeta(it, show);
      clear(slot);
      var stt = showStats(it, show);
      var pct = stt.total ? Math.round(100 * stt.done / stt.total) : 0;
      var prog = h("div", { cls: "progress" },
        h("div", { cls: "top" }, h("b", { text: stt.done + " of " + stt.total + " episodes watched" }), h("span", { cls: "note", text: pct + "%" })),
        h("div", { cls: "bar" }, h("i", { style: "width:" + pct + "%" })));
      if (stt.next) add(prog, h("div", { cls: "nextep" }, h("div", { style: "min-width:0" }, h("div", { cls: "note", text: "Up next" }), h("b", { text: epCode(stt.next) + (stt.next.name ? " · " + stt.next.name : "") })),
        h("button", { cls: "btn sm ok", text: "✓ Watched", on: { click: function () { setEpisodes(it, show, [stt.next.id], true); rerenderSheet(); render(); } } })));
      else if (stt.total) add(prog, h("p", { cls: "note", style: "margin:10px 0 0", text: show.next ? "All caught up. Next episode " + fmtDate(show.next.date, true) + (show.next.at ? " at " + fmtTime(show.next.at) : "") + "." : "All caught up." }));
      if (show.next && stt.next) add(prog, h("p", { cls: "note", style: "margin:8px 0 0", text: "New episode " + epCode(show.next) + " airs " + fmtDate(show.next.date, true) + (show.next.at ? " at " + fmtTime(show.next.at) : "") + "." }));
      add(slot, prog);
      add(slot, h("p", { cls: "note", text: "Tap a circle to mark one episode. “Up to here” marks that episode and everything before it." }));
      var seasons = {};
      show.episodes.forEach(function (e) { (seasons[e.s] = seasons[e.s] || []).push(e); });
      var nextSeason = stt.next ? stt.next.s : null;
      Object.keys(seasons).map(Number).sort(function (a, b) { return a - b; }).forEach(function (sn) {
        var eps = seasons[sn];
        var airedEps = eps.filter(aired), doneN = airedEps.filter(function (e) { return stt.watched[e.id]; }).length;
        var d = h("details", { cls: "season" });
        if (sn === nextSeason || (!nextSeason && sn === Math.max.apply(null, Object.keys(seasons).map(Number)))) d.open = true;
        add(d, h("summary", null, "Season " + sn, h("span", { cls: "cnt", text: doneN + "/" + airedEps.length + (eps.length > airedEps.length ? " · " + (eps.length - airedEps.length) + " upcoming" : "") })));
        add(d, h("div", { cls: "sact" },
          airedEps.length && doneN < airedEps.length ? h("button", { cls: "btn sm ghost", text: "✓ Mark season watched", on: { click: function () { var last = airedEps[airedEps.length - 1]; markUpTo(it, show, last); rerenderSheet(); render(); } } }) : null,
          doneN ? h("button", { cls: "btn sm ghost", text: "Unmark season", on: { click: function () { setEpisodes(it, show, eps.map(function (e) { return e.id; }), false); rerenderSheet(); render(); } } }) : null));
        eps.forEach(function (e) {
          var on = !!stt.watched[e.id], fut = !aired(e);
          add(d, h("div", { cls: "ep" + (on ? " on" : "") + (fut ? " future" : "") + (stt.next && stt.next.id === e.id ? " next" : "") },
            h("button", { cls: "cb", "aria-label": (on ? "Unmark " : "Mark ") + epCode(e), "aria-pressed": on ? "true" : "false", disabled: fut, text: "✓", on: { click: function () { setEpisodes(it, show, [e.id], !on); rerenderSheet(); render(); } } }),
            h("div", { style: "min-width:0" }, h("b", { text: e.n + ". " + (e.name || "Episode " + e.n) }), h("div", { cls: "s", text: (fut ? "Airs " : "") + fmtDate(e.date, true) + (fut && e.at ? " · " + fmtTime(e.at) : "") + (e.rt ? " · " + e.rt + " min" : "") })),
            !fut && !on ? h("button", { cls: "upto", text: "✓ Up to here", on: { click: function () { markUpTo(it, show, e); rerenderSheet(); render(); } } }) : h("span")));
        });
        add(slot, d);
      });
    }).catch(function (e) { clear(slot); add(slot, h("p", { cls: "note", text: "Couldn’t load episodes: " + e.message })); });
  }
  function companyBody(it, slot, isPreview) {
    add(slot, h("p", { cls: "note" }, h("span", { cls: "spin" }), "  Loading releases…"));
    api("/api/company?qid=" + it.qid).then(function (r) {
      if (sheetId !== it.id) return;
      var works = r.works || [];
      it.works = works.filter(function (w) { return !w.date || w.date >= today(-365); }).slice(0, 40); if (!isPreview) save(it, true);
      clear(slot);
      var t = today();
      var soonW = works.filter(function (w) { return w.date && w.date >= t; }).reverse();
      var recent = works.filter(function (w) { return w.date && w.date < t && w.date >= today(-730); });
      var older = works.filter(function (w) { return !w.date || w.date < today(-730); });
      if (!works.length) add(slot, h("div", { cls: "empty" }, h("b", { text: "No films or series found" }), "Wikidata doesn’t link any titles to this one. Try following the studio or the franchise instead (for Marvel, “Marvel Studios” or “Marvel Cinematic Universe”)."));
      if (soonW.length) add(slot, h("div", { cls: "sec" }, sec("Coming soon"), h("div", { cls: "list" }, soonW.map(workRow))));
      if (recent.length) add(slot, h("div", { cls: "sec" }, sec("Recently released"), h("div", { cls: "list" }, recent.map(workRow))));
      if (older.length) {
        var d = h("details", { cls: "season" }, h("summary", null, "Earlier", h("span", { cls: "cnt", text: older.length + " titles" })), h("div", { cls: "list", style: "padding:0 10px 10px" }, older.slice(0, 80).map(workRow)));
        add(slot, d);
      }
      add(slot, h("p", { cls: "note", style: "margin-top:12px", text: "From Wikidata. You’ll get an alert when a new title is added here and on release day." }));
    }).catch(function (e) { clear(slot); add(slot, h("p", { cls: "note", text: "Couldn’t load releases: " + e.message })); });
  }
  function workId(w) { return "movie:" + w.qid; }
  function workCard(w) {
    var url = w.article ? "https://en.wikipedia.org/wiki/" + encodeURIComponent(w.article.replace(/ /g, "_")) : "https://www.wikidata.org/wiki/" + w.qid;
    if (w.tv) return { kind: "show", id: "wd:" + w.qid, qid: w.qid, title: w.title, year: (w.date || "").slice(0, 4), image: w.image || "", url: url, tagline: w.tagline || "" };
    return { kind: "movie", id: workId(w), qid: w.qid, title: w.title, year: (w.date || "").slice(0, 4), image: w.image || "", release: w.date && w.date.length === 10 ? w.date : "", tagline: w.tagline || "", url: url };
  }
  function workRow(w) {
    var on = has(workId(w)) || list("show").some(function (s) { return s.title.toLowerCase() === w.title.toLowerCase(); });
    return h("div", { cls: "li" }, h("button", { style: "padding:0;border:0;background:none", on: { click: function () { openCard(workCard(w), true); } } }, art({ image: w.image, title: w.title })),
      h("button", { style: "min-width:0;padding:0;border:0;background:none;text-align:left;color:inherit", on: { click: function () { openCard(workCard(w), true); } } }, h("span", { cls: "k", text: w.tv ? "Series" : "Movie" }), h("b", { text: w.title }), h("div", { cls: "s", text: w.date ? (w.date >= today() ? "Coming " : "") + fmtDate(w.date, true) : "Date not announced" })),
      on ? h("span", { cls: "note", text: "✓ On list" }) : h("button", { cls: "btn sm ghost", text: "+ Add", on: { click: function (ev) { ev.currentTarget.disabled = true; addWork(w).then(rerenderSheet); } } }));
  }
  function addWork(w) {
    if (w.tv) {
      return api("/api/search?kind=show&q=" + encodeURIComponent(w.title)).then(function (r) {
        var best = (r.shows || []).filter(function (s) { return s.title.toLowerCase() === w.title.toLowerCase(); })[0] || (r.shows || [])[0];
        if (best) addItem(best, "company"); else toast("Couldn’t find " + w.title + " on TVmaze.");
      }).catch(function (e) { toast(e.message); });
    }
    addItem({ kind: "movie", id: workId(w), qid: w.qid, title: w.title, year: (w.date || "").slice(0, 4), image: w.image || "", release: w.date && w.date.length === 10 ? w.date : "", tagline: w.tagline || "",
      url: w.article ? "https://en.wikipedia.org/wiki/" + encodeURIComponent(w.article.replace(/ /g, "_")) : "https://www.wikidata.org/wiki/" + w.qid }, "company");
    return Promise.resolve();
  }

  /* ---------- background refresh of show progress ---------- */
  function warmShows() {
    var shows = list("show").filter(function (s) { return !S.shows[s.tvmazeId]; }).slice(0, 25);
    var i = 0;
    (function next() {
      if (i >= shows.length) { render(); return; }
      var s = shows[i++];
      getShow(s).then(function (show) { syncShowMeta(s, show); }).catch(function () {}).then(function () { setTimeout(next, 150); });
    })();
  }

  function fromHash() {
    var m = location.hash.match(/^#item=(.+)$/);
    if (m) { var id = decodeURIComponent(m[1]); if (S.items[id]) openItem(id); return; }
    var t = location.hash.replace("#", "");
    if (TABS.some(function (x) { return x[0] === t; })) { S.tab = t; render(); }
  }
  window.addEventListener("popstate", function () { if (sheetId && !/^#(item|view)=/.test(location.hash)) closeSheet(true); else if (!sheetId) fromHash(); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var dialog = document.querySelector(".dialog");
    if (dialog) { dialog.remove(); return; }
    if (sheetId) closeSheet();
  });
  document.addEventListener("paste", function (e) {
    if (S.tab !== "add") return;
    var items = (e.clipboardData && e.clipboardData.items) || [];
    for (var i = 0; i < items.length; i++) {
      if (/^image\//.test(items[i].type)) {
        var f = items[i].getAsFile();
        if (!f) continue;
        e.preventDefault();
        if (S.add.ytImport) startYtPhotoImport(f);
        else handlePhotos([f], "auto");
        return;
      }
    }
  });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && S.loaded) refresh(); else flush(); });

  function start() {
    loadCache();
    shell();
    var t = location.hash.replace("#", "");
    if (TABS.some(function (x) { return x[0] === t; })) S.tab = t;
    render();
    refresh().then(function () { fromHash(); warmShows(); warmWatchLinks(); });
  }
  function bindKeyboardInset() {
    if (!window.visualViewport) return;
    function sync() {
      var kb = Math.max(0, window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop);
      document.documentElement.style.setProperty("--kb", kb + "px");
    }
    window.visualViewport.addEventListener("resize", sync);
    window.visualViewport.addEventListener("scroll", sync);
    sync();
  }
  function boot() {
    bindKeyboardInset();
    WdGate.open({ title: "Watchlist", kicker: "private", onReady: function (ctx) { WdApi.setSecret(ctx.secret); start(); } });
  }
  boot();
})();
