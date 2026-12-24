/* Trip swipe for Warren (/travelW) and Sari (/travelS).
   Same deck. Choices are stored separately.
   Each swipe is written to this phone (localStorage) and to MantleDB.
   The key below only writes the wd-trip-swipe-k7m3 namespace (these two lists).
   Read either list with no key:
     curl -sS https://mantledb.sh/v2/wd-trip-swipe-k7m3/W
     curl -sS https://mantledb.sh/v2/wd-trip-swipe-k7m3/S
   Each item is {id, name, location, decision: "yes"|"no"|"skip", timestamp}.
   Left is a pass ("no"). Right is a want ("yes"). The Skip button records "skip"
   and does not count as yes or no. */
(function () {
  var REMOTE_NS = "wd-trip-swipe-k7m3";
  var REMOTE_KEY = "8e7d6898686f9d70638a5f6ccf76a6f40f451356e3ffe26d7c1ce0b21a7daa33";
  var REMOTE = "https://mantledb.sh/v2/" + REMOTE_NS;
  var THRESHOLD = 88;

  var path = (location.pathname || "").toLowerCase();
  var WHO = path.indexOf("travels") !== -1
    ? { key: "S", name: "Sari" }
    : { key: "W", name: "Warren" };
  var STORE_KEY = "wd-travel-swipe-" + WHO.key;

  var $ = function (id) { return document.getElementById(id); };
  var stackEl = $("stack"), progressEl = $("progress"), barEl = $("bar"), syncEl = $("sync");
  var undoBtn = $("undo-btn"), undoFab = $("undo-fab"), resetBtn = $("reset-btn");
  var btnLeft = $("btn-left"), btnRight = $("btn-right"), btnSkip = $("btn-skip");
  var tabSwipe = $("tab-swipe"), tabResults = $("tab-results");
  var resultsEl = $("results"), resultsInner = $("results-inner"), deckEl = $("deck");
  var filtersEl = $("filters"), whoLabel = $("who-label");

  var DECK = [];
  var BY_ID = {};
  var PLACES = [];
  var state = { generation: 0, items: {}, history: [] };
  var placeFilter = "all";
  var view = "swipe";
  var busy = false;
  var drag = null;
  var madePublic = false;

  whoLabel.textContent = WHO.name + "’s trip";
  document.title = WHO.name + "’s trip | Warren Daisey";

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function safeHttp(value) {
    var raw = String(value == null ? "" : value).trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return "";
    return raw;
  }
  function readUrl() { return REMOTE + "/" + WHO.key; }

  function emptyState() { return { generation: 0, items: {}, history: [] }; }
  function loadLocal() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (!raw || typeof raw !== "object") return emptyState();
      return {
        generation: raw.generation || 0,
        items: raw.items && typeof raw.items === "object" && !Array.isArray(raw.items) ? raw.items : {},
        history: Array.isArray(raw.history) ? raw.history : []
      };
    } catch (e) { return emptyState(); }
  }
  function saveLocal() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function isChoice(rec) {
    return rec && (rec.decision === "yes" || rec.decision === "no" || rec.decision === "skip");
  }

  function merge(local, remote) {
    local = local || emptyState();
    if (!remote || typeof remote !== "object") return local;
    var lg = local.generation || 0;
    var rg = remote.generation || 0;
    if (rg > lg) return { generation: rg, items: remote.items || {}, history: local.history || [] };
    if (lg > rg) return local;
    var items = Object.assign({}, remote.items || {});
    Object.keys(local.items || {}).forEach(function (id) {
      var rec = local.items[id];
      var other = items[id];
      if (!other || String(rec.timestamp || "") >= String(other.timestamp || "")) items[id] = rec;
    });
    return { generation: lg, items: items, history: local.history || [] };
  }

  function setSync(text, bad) {
    syncEl.textContent = text;
    syncEl.classList.toggle("bad", !!bad);
  }

  function remoteGet() {
    return fetch(readUrl(), { cache: "no-store" }).then(function (res) {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    });
  }
  function authHeaders() {
    return { "Content-Type": "application/json", "X-Mantle-Key": REMOTE_KEY };
  }
  function markPublic() {
    if (madePublic) return Promise.resolve();
    return fetch("https://mantledb.sh/v2/visibility/" + REMOTE_NS + "/" + WHO.key, {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify({ public_read: true })
    }).then(function () { madePublic = true; }).catch(function () {});
  }
  function postFull() {
    var body = {
      person: WHO.key,
      generation: state.generation || 0,
      updated: new Date().toISOString(),
      items: state.items || {}
    };
    return fetch(readUrl(), { method: "POST", headers: authHeaders(), body: JSON.stringify(body) })
      .then(function (res) { if (!res.ok) throw new Error(String(res.status)); return markPublic(); });
  }
  function patchItems(partialItems, updated) {
    return fetch(readUrl(), {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ updated: updated || new Date().toISOString(), items: partialItems })
    }).then(function (res) {
      if (res.status === 404) return postFull();
      if (!res.ok) throw new Error(String(res.status));
      return markPublic();
    });
  }

  function filteredDeck() {
    return DECK.filter(function (a) { return placeFilter === "all" || a.place === placeFilter; });
  }
  function remaining() {
    return filteredDeck().filter(function (a) { return !isChoice(state.items[a.id]); });
  }
  function decidedCount(list) {
    return list.filter(function (a) { return isChoice(state.items[a.id]); }).length;
  }

  function updateProgress() {
    var n = decidedCount(DECK);
    var label = n + " / " + DECK.length;
    if (placeFilter !== "all") {
      var subset = filteredDeck();
      label += " · " + placeFilter;
      progressEl.textContent = decidedCount(subset) + " / " + subset.length + " here";
    } else {
      progressEl.textContent = label;
    }
    barEl.style.width = (DECK.length ? (n / DECK.length) * 100 : 0) + "%";
    var canUndo = state.history.length > 0;
    undoBtn.disabled = !canUndo;
    undoFab.disabled = !canUndo;
    var has = remaining().length > 0 && view === "swipe";
    btnLeft.disabled = !has;
    btnRight.disabled = !has;
    if (btnSkip) btnSkip.disabled = !has;
  }

  function showView(next) {
    view = next;
    var isR = next === "results";
    document.body.classList.toggle("is-results", isR);
    resultsEl.hidden = !isR;
    deckEl.style.display = isR ? "none" : "";
    tabSwipe.setAttribute("aria-selected", String(!isR));
    tabResults.setAttribute("aria-selected", String(isR));
    if (isR) renderResults(); else renderStack();
    updateProgress();
  }

  function cardHTML(a, pos) {
    var cls = pos === 0 ? "card top" : pos === 1 ? "card behind" : "card behind2";
    var image = safeHttp(a.image);
    var creditHref = safeHttp(a.creditUrl || a.image);
    var img = image
      ? '<img class="photo" src="' + escapeHtml(image) + '" alt="" draggable="false">'
      : '<div class="photo-fallback" aria-hidden="true">' + escapeHtml((a.name || "?").trim().charAt(0) || "?") + "</div>";
    var credit = a.credit
      ? '<p class="credit">' + (creditHref ? '<a href="' + escapeHtml(creditHref) + '" target="_blank" rel="noopener">' + escapeHtml(a.credit) + "</a>" : escapeHtml(a.credit)) + "</p>"
      : "";
    return (
      '<article class="' + cls + '" data-id="' + escapeHtml(a.id) + '">' +
        '<div class="stamp left">Pass</div><div class="stamp right">Want</div>' +
        '<div class="photo-wrap">' + img + "</div>" +
        '<div class="body">' +
          '<p class="eyebrow">' + escapeHtml(a.place) + " · " + escapeHtml(a.when || "") + "</p>" +
          "<h1>" + escapeHtml(a.name) + "</h1>" +
          (a.meta ? '<p class="meta">' + escapeHtml(a.meta) + "</p>" : "") +
          '<p class="desc">' + escapeHtml(a.desc) + "</p>" +
          credit +
        "</div></article>"
    );
  }

  function renderStack() {
    var left = remaining();
    if (!left.length) {
      var allDone = decidedCount(DECK) === DECK.length && DECK.length;
      if (allDone) {
        stackEl.innerHTML =
          '<div class="done"><p class="eyebrow">' + escapeHtml(WHO.name) + '</p><h2>That’s the whole trip.</h2>' +
          "<p>Every activity is a yes, a no, or a skip. Open Results, or undo if you want a card back.</p>" +
          '<button type="button" id="to-results">View results</button></div>';
      } else if (placeFilter !== "all") {
        stackEl.innerHTML =
          '<div class="done"><p class="eyebrow">' + escapeHtml(placeFilter) + '</p><h2>That’s this stop.</h2>' +
          "<p>You’ve gone through " + escapeHtml(placeFilter) + ". The other places are still in the deck.</p>" +
          '<button type="button" id="clear-filter">Show every place</button></div>';
      } else {
        stackEl.innerHTML = '<div class="done"><h2>Nothing in the deck.</h2></div>';
      }
      var to = $("to-results");
      if (to) to.addEventListener("click", function () { showView("results"); });
      var clr = $("clear-filter");
      if (clr) clr.addEventListener("click", function () { setFilter("all"); });
      return;
    }
    stackEl.innerHTML = left.slice(0, 3).map(function (a, i) { return cardHTML(a, i); }).reverse().join("");
    var top = stackEl.querySelector(".card.top");
    if (top) bindCard(top);
    var img = top && top.querySelector("img.photo");
    if (img) img.addEventListener("error", function () {
      var ph = document.createElement("div");
      ph.className = "photo-fallback";
      ph.textContent = "?";
      img.replaceWith(ph);
    });
  }

  function bindCard(card) {
    var link = card.querySelector(".credit a");
    if (link) link.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    card.addEventListener("pointerdown", function (e) {
      if (busy) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, dy: 0 };
      card.classList.add("dragging");
      try { card.setPointerCapture(e.pointerId); } catch (err) {}
    });
    card.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dx = e.clientX - drag.x;
      drag.dy = e.clientY - drag.y;
      card.style.transform = "translate(" + drag.dx + "px," + drag.dy + "px) rotate(" + (drag.dx / 18) + "deg)";
      card.style.setProperty("--stamp", String(Math.min(1, Math.abs(drag.dx) / THRESHOLD)));
      card.classList.toggle("intent-left", drag.dx < -20);
      card.classList.toggle("intent-right", drag.dx > 20);
      e.preventDefault();
    });
    card.addEventListener("pointerup", onUp);
    card.addEventListener("pointercancel", onUp);
    function onUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = drag.dx;
      var vx = dx / Math.max(16, performance.now() - drag.t);
      drag = null;
      card.classList.remove("dragging");
      if (dx > THRESHOLD || (vx > 0.55 && dx > 20)) decide("yes", card);
      else if (dx < -THRESHOLD || (vx < -0.55 && dx < -20)) decide("no", card);
      else {
        card.style.transform = "";
        card.style.removeProperty("--stamp");
        card.classList.remove("intent-left", "intent-right");
      }
    }
  }

  function decide(decision, card) {
    if (busy) return;
    var id = (card && card.getAttribute("data-id")) || (remaining()[0] || {}).id;
    var activity = BY_ID[id];
    if (!activity) return;
    busy = true;
    if (card && decision !== "skip") {
      var dir = decision === "yes" ? 1 : -1;
      card.classList.add("fly", decision === "yes" ? "intent-right" : "intent-left");
      card.style.setProperty("--stamp", "1");
      card.style.transform = "translate(" + (dir * 130) + "vw,-8vh) rotate(" + (dir * 28) + "deg)";
    } else if (card) {
      card.classList.add("fly");
      card.style.transform = "translateY(-50vh) scale(.92)";
    }
    var wait = card && !matchMedia("(prefers-reduced-motion: reduce)").matches ? 380 : 0;
    setTimeout(function () {
      var rec = {
        id: activity.id,
        name: activity.name,
        location: activity.place,
        decision: decision,
        timestamp: new Date().toISOString()
      };
      state.items[id] = rec;
      state.history.push({ id: id, decision: decision, timestamp: rec.timestamp });
      saveLocal();
      setSync("Saving…");
      patchItems((function () { var o = {}; o[id] = rec; return o; })(), rec.timestamp).then(function () {
        setSync("Saved");
      }).catch(function () {
        state.pending = true;
        saveLocal();
        setSync("On this phone — will retry", true);
      });
      busy = false;
      if (!remaining().length && decidedCount(DECK) === DECK.length) showView("results");
      else renderStack();
      updateProgress();
    }, wait);
  }

  function undo() {
    if (busy || !state.history.length) return;
    var last = state.history.pop();
    var cur = state.items[last.id];
    if (cur && cur.timestamp === last.timestamp) {
      var tomb = {
        id: cur.id, name: cur.name, location: cur.location,
        decision: null, timestamp: new Date().toISOString()
      };
      state.items[last.id] = tomb;
      setSync("Saving…");
      patchItems((function () { var o = {}; o[last.id] = tomb; return o; })(), tomb.timestamp).then(function () {
        setSync("Saved");
      }).catch(function () { setSync("On this phone — will retry", true); });
    }
    saveLocal();
    if (view === "results") showView("swipe"); else renderStack();
    updateProgress();
  }

  function flip(id) {
    var rec = state.items[id];
    if (!rec || (rec.decision !== "yes" && rec.decision !== "no")) return;
    rec = {
      id: rec.id, name: rec.name, location: rec.location,
      decision: rec.decision === "yes" ? "no" : "yes",
      timestamp: new Date().toISOString()
    };
    state.items[id] = rec;
    saveLocal();
    patchItems((function () { var o = {}; o[id] = rec; return o; })(), rec.timestamp).catch(function () {
      setSync("On this phone — will retry", true);
    });
    renderResults();
    updateProgress();
  }

  function resetAll() {
    if (!confirm("Clear all of " + WHO.name + "’s choices and start this list over?")) return;
    remoteGet().catch(function () { return null; }).then(function (remote) {
      var g = Math.max((state.generation || 0) + 1, ((remote && remote.generation) || 0) + 1);
      state = { generation: g, items: {}, history: [] };
      saveLocal();
      setSync("Saving…");
      return postFull();
    }).then(function () {
      setSync("Saved");
      showView("swipe");
    }).catch(function () {
      setSync("On this phone — will retry", true);
      showView("swipe");
    });
  }

  function setFilter(place) {
    placeFilter = place;
    Array.prototype.forEach.call(filtersEl.querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-place") === place));
    });
    if (view === "swipe") renderStack();
    updateProgress();
  }

  function renderFilters() {
    var html = '<button type="button" data-place="all" aria-pressed="true">All</button>';
    PLACES.forEach(function (p) {
      html += '<button type="button" data-place="' + escapeHtml(p) + '">' + escapeHtml(p) + "</button>";
    });
    filtersEl.innerHTML = html;
  }

  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      var prev = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(function () { btn.textContent = prev; }, 1400);
    };
    var fallback = function () {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta); done();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else fallback();
  }

  function records(decision) {
    var list = [];
    DECK.forEach(function (a) {
      var rec = state.items[a.id];
      if (rec && rec.decision === decision) list.push(rec);
    });
    return list;
  }
  function exportJson() {
    return JSON.stringify(records("yes").concat(records("no")).concat(records("skip")), null, 2);
  }

  function renderResults() {
    var pending = DECK.length - decidedCount(DECK);
    var banner = pending
      ? decidedCount(DECK) + " of " + DECK.length + " sorted — " + pending + " still in the deck"
      : "All " + DECK.length + " activities are sorted";
    var curl = "curl -sS " + readUrl();
    resultsInner.innerHTML =
      '<p class="status-banner">' + escapeHtml(WHO.name) + " · " + escapeHtml(banner) + "</p>" +
      '<div class="fetch-box"><p>Anyone can read this list. ' + escapeHtml(WHO.name) + "’s saved choices:</p><pre>" + escapeHtml(curl) + "</pre></div>" +
      '<div class="list-actions" style="justify-content:center;margin:0 0 1rem">' +
        '<button type="button" class="copy-btn" data-act="copy-json">Copy JSON</button>' +
        '<button type="button" class="ghost-btn" data-act="copy-yes">Copy wants</button>' +
      "</div>" +
      listBlock("yes", "Want to do", records("yes")) +
      listBlock("no", "Pass", records("no")) +
      listBlock("skip", "Skipped", records("skip"));
  }

  function listBlock(decision, title, rows) {
    var byPlace = {};
    rows.forEach(function (rec) {
      var p = rec.location || "Trip";
      (byPlace[p] = byPlace[p] || []).push(rec);
    });
    var places = PLACES.filter(function (p) { return byPlace[p]; });
    Object.keys(byPlace).forEach(function (p) { if (places.indexOf(p) === -1) places.push(p); });
    var body = rows.length ? places.map(function (p) {
      return '<p class="place-label">' + escapeHtml(p) + "</p>" + byPlace[p].map(function (rec) {
        var a = BY_ID[rec.id] || {};
        return '<div class="row">' +
          (safeHttp(a.image) ? '<img src="' + escapeHtml(safeHttp(a.image)) + '" alt="">' : "") +
          '<div class="t"><b>' + escapeHtml(rec.name) + "</b><span>" + escapeHtml(rec.location) + " · " + escapeHtml(rec.decision) + "</span></div>" +
          (decision === "skip" ? "" : '<button type="button" class="flip" data-flip="' + escapeHtml(rec.id) + '">' +
            (decision === "yes" ? "Pass instead" : "Want instead") + "</button>") + "</div>";
      }).join("");
    }).join("") : '<p class="empty">Nothing in this list yet.</p>';
    var klass = decision === "yes" ? "want-list" : decision === "no" ? "pass-list" : "skipped-list";
    return '<section class="list-block ' + klass + '">' +
      '<div class="list-head"><h2>' + title + '</h2><span class="count">' + rows.length + "</span></div>" +
      body + "</section>";
  }

  resultsInner.addEventListener("click", function (e) {
    var btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.act === "copy-json") copyText(exportJson(), btn);
    else if (btn.dataset.act === "copy-yes") {
      copyText(records("yes").map(function (r) { return r.name + " — " + r.location; }).join("\n"), btn);
    } else if (btn.dataset.flip) flip(btn.dataset.flip);
  });

  filtersEl.addEventListener("click", function (e) {
    var btn = e.target.closest("button");
    if (!btn) return;
    setFilter(btn.getAttribute("data-place"));
  });
  tabSwipe.addEventListener("click", function () { showView("swipe"); });
  tabResults.addEventListener("click", function () { showView("results"); });
  btnLeft.addEventListener("click", function () { var c = stackEl.querySelector(".card.top"); if (c) decide("no", c); });
  btnRight.addEventListener("click", function () { var c = stackEl.querySelector(".card.top"); if (c) decide("yes", c); });
  if (btnSkip) btnSkip.addEventListener("click", function () { var c = stackEl.querySelector(".card.top"); if (c) decide("skip", c); });
  undoBtn.addEventListener("click", undo);
  undoFab.addEventListener("click", undo);
  resetBtn.addEventListener("click", resetAll);
  document.addEventListener("keydown", function (e) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    var c = stackEl.querySelector(".card.top");
    if (e.key === "ArrowLeft" && view === "swipe") { e.preventDefault(); if (c) decide("no", c); }
    else if (e.key === "ArrowRight" && view === "swipe") { e.preventDefault(); if (c) decide("yes", c); }
    else if ((e.key === "z" || e.key === "Z") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); undo(); }
    else if (e.key === "Backspace" && view === "swipe") { e.preventDefault(); undo(); }
  });
  window.addEventListener("online", flushPending);

  function flushPending() {
    var newer = {};
    var any = false;
    Object.keys(state.items || {}).forEach(function (id) {
      var rec = state.items[id];
      if (rec) { newer[id] = rec; any = true; }
    });
    if (!any) return;
    patchItems(newer).then(function () { setSync("Saved"); }).catch(function () { setSync("On this phone — will retry", true); });
  }

  function start(data) {
    DECK = (data && Array.isArray(data.activities) ? data.activities : []).filter(function (a) { return a && a.id; });
    PLACES = [];
    DECK.forEach(function (a) {
      BY_ID[a.id] = a;
      if (a.place && PLACES.indexOf(a.place) === -1) PLACES.push(a.place);
    });
    renderFilters();
    var local = loadLocal();
    remoteGet().then(function (remote) {
      state = merge(local, remote);
      var remoteItems = (remote && remote.items) || {};
      var newer = {};
      var need = false;
      Object.keys(state.items).forEach(function (id) {
        var rec = state.items[id];
        var other = remoteItems[id];
        if (!other || String(rec.timestamp || "") > String(other.timestamp || "")) {
          newer[id] = rec;
          need = true;
        }
      });
      saveLocal();
      var write = !remote ? postFull() : (need ? patchItems(newer) : markPublic());
      return write.then(function () { setSync("Saved"); }).catch(function () { setSync("On this phone — will retry", true); });
    }).catch(function () {
      state = local;
      setSync("On this phone — will retry", true);
    }).then(function () {
      var openResults = /(?:\?|&)results\b/.test(location.search) || location.hash === "#results";
      if (openResults || (remaining().length === 0 && decidedCount(DECK))) showView("results");
      else showView("swipe");
    });
  }

  fetch("/travel/deck.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error("deck"); return r.json(); })
    .then(start)
    .catch(function () {
      stackEl.innerHTML = '<div class="done"><h2>Couldn’t load the trip.</h2><p>Check your connection, then try again.</p><p><button type="button" id="deck-retry">Try again</button></p></div>';
      var retry = document.getElementById("deck-retry");
      if (retry) retry.addEventListener("click", function () { location.reload(); });
    });
})();
