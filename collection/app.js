/* The NFC Collection — public gallery of saved NFC tags. Read-only, no login. */
(function () {
  "use strict";
  var API = "https://wd-nfc.wtdaisey.workers.dev";
  var BLANK_NOTE = "Dynamic NFC tag — edit anytime in NFC Studio.";
  var GENERIC = /^(untitled( talking tag| tag| nfc tag)?|talking tag|nfc tag)$/i;
  var PRIORITY = ["photo", "ornament", "object"];

  var state = { items: [], filter: "", query: "", sort: "newest", loaded: false };
  var players = [];

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "cls") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "on") Object.keys(v).forEach(function (ev) { n.addEventListener(ev, v[ev]); });
      else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c == null) return; n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function str(v) { return typeof v === "string" ? v.trim() : ""; }
  function safeUrl(u) {
    u = str(u);
    if (!u) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u;
    return /^https?:\/\//i.test(u) ? u : "";
  }
  function fmt(x) { if (!isFinite(x) || x < 0) return "0:00"; var m = Math.floor(x / 60), r = Math.floor(x % 60); return m + ":" + (r < 10 ? "0" : "") + r; }

  // Same "blank" rule the tag pages use: nothing a visitor could see yet.
  function isBlank(t) {
    var p = t.payload || {};
    switch (t.type) {
      case "voice": return !(t.audioBytes > 0) && !(t.photoBytes > 0);
      case "redirect": return !str(p.targetUrl);
      case "note": return (!str(p.body) || str(p.body) === BLANK_NOTE) && !str(p.linkUrl);
      case "vcard": return !(str(p.fullName) || str(p.phone) || str(p.email) || str(p.website));
      case "wifi": return !str(p.ssid);
      default: return false;
    }
  }
  function realName(t) {
    var n = str(t.title);
    if (t.type === "vcard" && !n) n = str((t.payload || {}).fullName);
    if (t.type === "wifi" && (!n || GENERIC.test(n))) n = str((t.payload || {}).ssid);
    if (!n || GENERIC.test(n)) return "";
    // Auto-numbered batch placeholders like "Tag 07" are not real names.
    if (/^tag\s*\d+$/i.test(n)) return "";
    return n;
  }
  var TYPE_FALLBACK = { voice: "Voice Memory", redirect: "Link", note: "Info Card", vcard: "Contact Card", wifi: "Wi-Fi Share" };

  function photoUrl(t) { return t.photoBytes > 0 ? API + "/t/" + encodeURIComponent(t.id) + "/photo?v=" + Number(t.photoVersion || 0) : ""; }
  function audioUrl(t) { return t.audioBytes > 0 ? API + "/a/" + encodeURIComponent(t.id) + "?v=" + Number(t.audioVersion || 0) : ""; }
  function pageUrl(t) { return API + "/t/" + encodeURIComponent(t.id); }
  function labelsOf(t) { return Array.isArray(t.labels) ? t.labels.filter(function (l) { return str(l); }) : []; }

  function searchText(t) {
    var p = t.payload || {};
    return [realName(t), t.transcript, labelsOf(t).join(" "), p.body, p.targetUrl, p.linkUrl, p.description, p.fullName, p.org, p.role, p.ssid, TYPE_FALLBACK[t.type]]
      .map(function (x) { return typeof x === "string" ? x : ""; }).join(" \n ").toLowerCase();
  }

  /* ---------- Audio (one at a time) ---------- */
  function makePlayer(t) {
    var audio = el("audio", { preload: "metadata", playsinline: true, src: audioUrl(t) });
    var btn = el("button", { cls: "play", type: "button", "aria-label": "Play " + (realName(t) || "voice memory"), text: "▶" });
    var seek = el("input", { type: "range", min: "0", max: "1000", value: "0", "aria-label": "Playback position" });
    var cur = el("span", { text: "0:00" });
    var dur = el("span", { text: t.payload && t.payload.durationSec ? fmt(Number(t.payload.durationSec)) : "0:00" });
    var wrap = el("div", { cls: "player" }, [btn, el("div", { cls: "ptrack" }, [seek, el("div", { cls: "times" }, [cur, dur])]), audio]);
    players.push(audio);
    function ui() {
      btn.textContent = audio.paused ? "▶" : "❚❚";
      btn.setAttribute("aria-label", (audio.paused ? "Play " : "Pause ") + (realName(t) || "voice memory"));
      cur.textContent = fmt(audio.currentTime);
      if (isFinite(audio.duration) && audio.duration > 0) {
        dur.textContent = fmt(audio.duration);
        seek.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
      }
    }
    btn.addEventListener("click", function () {
      if (audio.paused) {
        players.forEach(function (a) { if (a !== audio && !a.paused) a.pause(); });
        var pr = audio.play();
        if (pr && pr.catch) pr.catch(function () {
          btn.textContent = "▶";
          cur.textContent = "Tap play again";
        });
      } else audio.pause();
    });
    seek.addEventListener("input", function () {
      if (isFinite(audio.duration) && audio.duration > 0) audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
    });
    ["play", "pause", "timeupdate", "loadedmetadata", "ended", "durationchange"].forEach(function (ev) { audio.addEventListener(ev, ui); });
    audio.addEventListener("error", function () { btn.disabled = true; cur.textContent = "Audio unavailable"; });
    return wrap;
  }

  /* ---------- Lightbox ---------- */
  var lightboxItems = [];
  var lightboxAt = 0;
  function photoItems() {
    return visible().filter(function (t) { return !!photoUrl(t); }).map(function (t) {
      return { src: photoUrl(t), caption: realName(t) };
    });
  }
  function showLightboxAt(index) {
    if (!lightboxItems.length) return;
    lightboxAt = (index + lightboxItems.length) % lightboxItems.length;
    var item = lightboxItems[lightboxAt];
    $("lb-img").src = item.src;
    $("lb-img").alt = item.caption ? "Photo of " + item.caption : "Photo";
    $("lb-caption").textContent = item.caption || "";
    var many = lightboxItems.length > 1;
    $("lb-prev").hidden = !many;
    $("lb-next").hidden = !many;
  }
  function openLightbox(src, caption) {
    var d = $("lightbox");
    lightboxItems = photoItems();
    var index = 0;
    for (var i = 0; i < lightboxItems.length; i++) if (lightboxItems[i].src === src) { index = i; break; }
    if (!lightboxItems.length) lightboxItems = [{ src: src, caption: caption || "" }];
    showLightboxAt(index);
    if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
  }
  function closeLightbox() {
    var d = $("lightbox");
    if (typeof d.close === "function" && d.open) d.close(); else d.removeAttribute("open");
  }

  /* ---------- Cards ---------- */
  function card(t) {
    var name = realName(t);
    var p = t.payload || {};
    var kids = [];
    var ph = photoUrl(t);
    if (ph) {
      kids.push(el("button", { cls: "photo-btn", type: "button", "aria-label": "View full-size photo" + (name ? " of " + name : ""), on: { click: function () { openLightbox(ph, name); } } },
        [el("img", { src: ph, alt: name ? "Photo of " + name : "Saved photo", loading: "lazy", decoding: "async" })]));
    }
    var body = [];
    if (name) body.push(el("h2", { text: name }));
    else body.push(el("h2", { cls: "subtle", text: TYPE_FALLBACK[t.type] || "Memory" }));
    var labels = labelsOf(t);
    if (labels.length) body.push(el("div", { cls: "pills", "aria-label": "Tags" }, labels.map(function (l) { return el("span", { cls: "pill", text: l }); })));

    if (t.type === "voice") {
      if (audioUrl(t)) body.push(makePlayer(t));
      if (str(t.transcript)) {
        body.push(el("details", { cls: "transcript" }, [el("summary", { text: "Read the transcript" }), el("p", { text: "“" + str(t.transcript) + "”" })]));
      }
    } else if (t.type === "note") {
      body.push(el("span", { cls: "type-badge", text: "📝 Info Card" }));
      if (str(p.body) && str(p.body) !== BLANK_NOTE) body.push(el("p", { cls: "note-body", text: str(p.body) }));
      var lu = safeUrl(p.linkUrl);
      if (lu) body.push(el("a", { cls: "btn-link", href: lu, target: "_blank", rel: "noopener noreferrer", text: (str(p.linkLabel) || "Open Link") + " ↗" }));
    } else if (t.type === "redirect") {
      var tu = safeUrl(p.targetUrl);
      body.push(el("span", { cls: "type-badge", text: "🔗 Link" }));
      if (str(p.description)) body.push(el("p", { cls: "note-body", text: str(p.description) }));
      if (tu) {
        body.push(el("a", { cls: "text-link", href: tu, target: "_blank", rel: "noopener noreferrer", text: str(p.targetUrl) }));
        body.push(el("a", { cls: "btn-link", href: tu, target: "_blank", rel: "noopener noreferrer", text: "Open Link ↗" }));
      }
    } else if (t.type === "vcard") {
      body.push(el("span", { cls: "type-badge", text: "👤 Contact Card" }));
      var sub = [str(p.role), str(p.org)].filter(Boolean).join(" · ");
      if (sub) body.push(el("p", { cls: "note-body", text: sub }));
      var kv = el("dl", { cls: "kv" });
      [["Phone", p.phone], ["Email", p.email]].forEach(function (r) { if (str(r[1])) kv.appendChild(el("div", {}, [el("dt", { text: r[0] }), el("dd", { text: str(r[1]) })])); });
      if (kv.children.length) body.push(kv);
      var acts = el("div", { cls: "pills" });
      acts.appendChild(el("a", { cls: "btn-link", href: API + "/t/" + encodeURIComponent(t.id) + "/vcard", text: "＋ Save Contact" }));
      if (str(p.phone)) acts.appendChild(el("a", { cls: "btn-link", href: "tel:" + str(p.phone), text: "📞 Call" }));
      if (str(p.email)) acts.appendChild(el("a", { cls: "btn-link", href: "mailto:" + str(p.email), text: "✉ Email" }));
      body.push(acts);
    } else if (t.type === "wifi") {
      body.push(el("span", { cls: "type-badge", text: "📶 Wi-Fi Share" }));
      var w = el("dl", { cls: "kv" }, [el("div", {}, [el("dt", { text: "Network" }), el("dd", { text: str(p.ssid) })])]);
      w.appendChild(el("div", {}, [el("dt", { text: "Security" }), el("dd", { text: p.security === "nopass" ? "Open" : (str(p.security) || "WPA/WPA2") })]));
      body.push(w);
      body.push(el("a", { cls: "btn-link", href: pageUrl(t), target: "_blank", rel: "noopener noreferrer", text: "See Wi-Fi details ↗" }));
    }

    var when = t.updatedAt ? new Date(t.updatedAt) : null;
    body.push(el("div", { cls: "card-foot" }, [
      el("span", { text: when && !isNaN(when) ? when.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "" }),
      el("a", { href: pageUrl(t), target: "_blank", rel: "noopener noreferrer", text: "Open tag page ↗" })
    ]));
    kids.push(el("div", { cls: "card-body" }, body));
    return el("article", { cls: "card", "data-id": t.id }, kids);
  }

  /* ---------- Filters ---------- */
  function labelCounts() {
    var map = {};
    state.items.forEach(function (t) {
      var seen = {};
      labelsOf(t).forEach(function (l) {
        var k = str(l).toLowerCase();
        if (seen[k]) return; seen[k] = 1;
        if (!map[k]) map[k] = { label: str(l), n: 0 };
        map[k].n++;
      });
    });
    var keys = Object.keys(map);
    keys.sort(function (a, b) {
      var pa = PRIORITY.indexOf(a), pb = PRIORITY.indexOf(b);
      if (pa !== -1 || pb !== -1) return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
      return map[b].n - map[a].n || a.localeCompare(b);
    });
    return keys.map(function (k) { return { key: k, label: map[k].label, n: map[k].n }; });
  }

  function renderFilters() {
    var box = $("filters");
    box.textContent = "";
    var all = [{ key: "", label: "All", n: state.items.length }].concat(labelCounts());
    all.forEach(function (f) {
      var active = state.filter === f.key;
      box.appendChild(el("button", { type: "button", cls: active ? "active" : "", "aria-pressed": active ? "true" : "false", "data-filter": f.key, on: { click: function () { state.filter = f.key; renderFilters(); renderGrid(); } } },
        [f.label, el("span", { cls: "n", text: String(f.n) })]));
    });
    if (state.filter && !all.some(function (f) { return f.key === state.filter; })) { state.filter = ""; renderFilters(); }
  }

  function visible() {
    var q = state.query.trim().toLowerCase();
    var terms = q ? q.split(/\s+/) : [];
    var list = state.items.filter(function (t) {
      if (state.filter && !labelsOf(t).some(function (l) { return str(l).toLowerCase() === state.filter; })) return false;
      if (terms.length) { var s = searchText(t); if (!terms.every(function (w) { return s.indexOf(w) !== -1; })) return false; }
      return true;
    });
    list.sort(function (a, b) {
      if (state.sort === "az") {
        var an = realName(a) || "\uffff", bn = realName(b) || "\uffff";
        return an.localeCompare(bn, undefined, { sensitivity: "base" }) || String(b.updatedAt).localeCompare(String(a.updatedAt));
      }
      var c = String(a.updatedAt || "").localeCompare(String(b.updatedAt || ""));
      return state.sort === "oldest" ? c : -c;
    });
    return list;
  }

  function renderGrid() {
    var grid = $("grid");
    players.forEach(function (a) {
      if (!a.paused) a.pause();
      a.removeAttribute("src");
      try { a.load(); } catch (e) {}
    });
    players = [];
    grid.textContent = "";
    var list = visible();
    list.forEach(function (t) { grid.appendChild(card(t)); });
    var total = state.items.length;
    var filtered = state.filter || state.query.trim();
    var noun = total === 1 ? "memory" : "memories";
    $("count").textContent = filtered
      ? list.length + " of " + total + " " + noun + " in the collection"
      : total + " " + noun + " in the collection";
    var empty = $("empty");
    if (state.loaded && list.length === 0) {
      empty.hidden = false;
      empty.textContent = "";
      empty.appendChild(el("h2", { text: total === 0 ? "The collection is just getting started" : "No memories match" }));
      empty.appendChild(el("p", { text: total === 0 ? "Saved recordings will appear here once a tag has something on it." : "Try a different tag or search word." }));
      if (total > 0) empty.appendChild(el("button", { type: "button", text: "Show everything", on: { click: function () { state.filter = ""; state.query = ""; $("search").value = ""; renderFilters(); renderGrid(); } } }));
    } else empty.hidden = true;
  }

  var loadSeq = 0;
  function load() {
    var seq = ++loadSeq;
    return fetch(API + "/api/tags", { headers: { Accept: "application/json" }, cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) {
        if (seq !== loadSeq) return;
        var tags = Array.isArray(d) ? d : (d && Array.isArray(d.tags) ? d.tags : []);
        state.items = tags.filter(function (t) { return t && t.id && !isBlank(t); });
        state.loaded = true;
        renderFilters();
        renderGrid();
      })
      .catch(function (err) {
        if (seq !== loadSeq) return;
        state.loaded = true;
        $("count").textContent = "The collection couldn’t be loaded right now.";
        var empty = $("empty");
        empty.hidden = false;
        empty.textContent = "";
        empty.appendChild(el("h2", { text: "Couldn’t load the collection" }));
        empty.appendChild(el("p", { text: (err && err.message) ? ("Please check your connection and try again. " + err.message) : "Please check your connection and try again." }));
        empty.appendChild(el("button", { type: "button", text: "Try again", on: { click: function () { empty.hidden = true; load(); } } }));
      });
  }

  $("search").addEventListener("input", function (e) { state.query = e.target.value; renderGrid(); });
  Array.prototype.forEach.call(document.querySelectorAll(".sort button"), function (b) {
    b.addEventListener("click", function () {
      state.sort = b.getAttribute("data-sort");
      Array.prototype.forEach.call(document.querySelectorAll(".sort button"), function (o) {
        var on = o === b; o.classList.toggle("active", on); o.setAttribute("aria-pressed", on ? "true" : "false");
      });
      renderGrid();
    });
  });
  $("lb-close").addEventListener("click", closeLightbox);
  $("lb-prev").addEventListener("click", function () { showLightboxAt(lightboxAt - 1); });
  $("lb-next").addEventListener("click", function () { showLightboxAt(lightboxAt + 1); });
  $("lightbox").addEventListener("click", function (e) { if (e.target === $("lightbox")) closeLightbox(); });
  document.addEventListener("keydown", function (e) {
    if (!$("lightbox").open) return;
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") showLightboxAt(lightboxAt - 1);
    else if (e.key === "ArrowRight") showLightboxAt(lightboxAt + 1);
  });

  load();
  document.addEventListener("visibilitychange", function () { if (!document.hidden && state.loaded) load(); });
})();
