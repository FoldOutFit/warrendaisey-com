/* Pinned Notes — Warren's pinned notes list (/notes/).
   Unlocks with the same key file as the other private apps (/private/gate.js) and
   syncs with the /api/notes routes on https://wd-bujo.wtdaisey.workers.dev. */
(function () {
  "use strict";

  var ENDPOINT = "https://wd-bujo.wtdaisey.workers.dev";
  var CACHE_KEY = "wd-notes-cache-v1";
  var DRAFTS_KEY = "wd-notes-drafts-v1";
  var SPLIT_QUERY = "(min-width: 760px)";
  var SAVE_DELAY = 800;

  var S = {
    notes: [],
    selected: null,
    query: "",
    reorder: false,
    loaded: false,
    loadError: "",
    drafts: {},      // id -> { title, body, updatedAt }
    saving: {},      // id -> true while a save is in flight
    saveState: "",   // "", "saving", "saved", "error"
    saveError: "",
    view: "list",    // phone: "list" | "editor"
    creating: false
  };
  var saveTimers = {};
  var unlockedSecret = "";

  /* ---------- tiny DOM helper (text only, never innerHTML) ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "text") el.textContent = v;
      else if (k === "cls") el.className = v;
      else if (k === "on") for (var e in v) el.addEventListener(e, v[e]);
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
  function isSplit() { return !!(window.matchMedia && window.matchMedia(SPLIT_QUERY).matches); }

  /* ---------- storage helpers ---------- */
  function readJson(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function saveCache() { writeJson(CACHE_KEY, { notes: S.notes, at: Date.now() }); }
  function saveDrafts() { writeJson(DRAFTS_KEY, S.drafts); }

  /* ---------- api (same bearer scheme as /bujo/) ---------- */
  function apiSecret() {
    if (unlockedSecret) return unlockedSecret;
    try { var tab = sessionStorage.getItem("wd-assistant-tab-secret"); if (tab) return tab; } catch (e) {}
    try {
      if (window.AssistantCrypto && typeof AssistantCrypto.readDevice === "function") return AssistantCrypto.readDevice() || "";
    } catch (e) {}
    return "";
  }
  function sha256Hex(value) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)).then(function (buf) {
      var view = new Uint8Array(buf), hex = "";
      for (var i = 0; i < view.length; i++) { var p = view[i].toString(16); hex += p.length === 1 ? "0" + p : p; }
      return hex;
    });
  }
  function api(path, opts) {
    opts = opts || {};
    var secret = apiSecret();
    var ready = secret ? sha256Hex(secret) : Promise.resolve("");
    return ready.then(function (bearer) {
      var headers = { Accept: "application/json" };
      if (bearer) headers.Authorization = "Bearer " + bearer;
      var req = { method: opts.method || "GET", headers: headers, mode: "cors", credentials: "omit", cache: "no-store", keepalive: !!opts.keepalive };
      if (opts.body !== undefined) { headers["Content-Type"] = "application/json"; req.body = JSON.stringify(opts.body); }
      return fetch(ENDPOINT + path, req);
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var msg = r.status === 401 ? "Your unlock key didn\u2019t work. Lock the app and unlock it again." : ((data && data.error) || ("Request failed (" + r.status + ")"));
          var err = new Error(msg); err.status = r.status; throw err;
        }
        return data;
      });
    }, function () {
      var err = new Error(navigator.onLine === false ? "You\u2019re offline." : "Couldn\u2019t reach the notes server.");
      err.offline = true;
      throw err;
    });
  }

  /* ---------- notes helpers ---------- */
  function byId(id) { for (var i = 0; i < S.notes.length; i++) if (S.notes[i].id === id) return S.notes[i]; return null; }
  function indexOf(id) { for (var i = 0; i < S.notes.length; i++) if (S.notes[i].id === id) return i; return -1; }
  function view(note) {
    var d = S.drafts[note.id];
    return { title: d ? d.title : note.title, body: d ? d.body : note.body };
  }
  function displayName(note) {
    var v = view(note);
    var t = (v.title || "").trim();
    if (t) return t;
    var first = (v.body || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean)[0] || "";
    return first || "New Note";
  }
  function isUntitled(note) { return !(view(note).title || "").trim(); }
  function previewText(note) {
    var v = view(note);
    var lines = (v.body || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    if (isUntitled(note)) lines.shift();
    return lines.join("  ").slice(0, 160) || "No additional text";
  }
  function fmtDate(ms) {
    if (!ms) return "";
    var d = new Date(ms);
    var now = new Date();
    var sameDay = d.toDateString() === now.toDateString();
    try {
      if (sameDay) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString([], { month: "short", day: "numeric" });
      return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
    } catch (e) { return ""; }
  }
  function fmtFull(ms) {
    if (!ms) return "";
    try { return new Date(ms).toLocaleString([], { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; }
  }
  function filtered() {
    var q = S.query.trim().toLowerCase();
    if (!q) return S.notes.slice();
    return S.notes.filter(function (n) {
      var v = view(n);
      return (v.title || "").toLowerCase().indexOf(q) !== -1 || (v.body || "").toLowerCase().indexOf(q) !== -1;
    });
  }

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById("notes-toast");
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  }

  /* ---------- rendering ---------- */
  var root, shell, listPane, editorPane;
  var refs = {};

  function buildShell() {
    root = document.getElementById("notes");
    clear(root);
    shell = h("div", { cls: "n-shell view-list" });
    listPane = h("section", { cls: "n-list-pane", "aria-label": "Pinned notes" });
    editorPane = h("section", { cls: "n-editor-pane", "aria-label": "Note editor" });
    shell.appendChild(listPane);
    shell.appendChild(editorPane);
    root.appendChild(shell);
    root.hidden = false;
    buildList();
    renderEditor();
  }

  function buildList() {
    clear(listPane);
    refs.count = h("p", { cls: "n-count" });
    refs.reorderBtn = h("button", { type: "button", cls: "n-icon-btn", "aria-pressed": S.reorder ? "true" : "false", "aria-label": "Reorder notes", title: "Reorder notes",
      on: { click: function () { S.reorder = !S.reorder; refs.reorderBtn.setAttribute("aria-pressed", S.reorder ? "true" : "false"); renderList(); } } }, "\u21C5");
    refs.lockBtn = h("button", { type: "button", cls: "n-icon-btn", "aria-label": "Lock notes", title: "Lock",
      on: { click: function () { flushAll().then(function () { if (window.WdGate && WdGate.lock) WdGate.lock(); }); } } }, "\uD83D\uDD12");
    refs.newBtn = h("button", { type: "button", cls: "n-new", on: { click: createNote } }, h("span", { cls: "n-plus", "aria-hidden": "true" }, "+"), "New Note");
    refs.search = h("input", { type: "search", placeholder: "Search notes", "aria-label": "Search notes", autocomplete: "off", enterkeyhint: "search" });
    refs.search.value = S.query;
    refs.search.addEventListener("input", function () { S.query = refs.search.value; renderList(); });
    refs.banner = h("div", { cls: "n-banner", role: "alert", hidden: true });
    refs.list = h("ul", { cls: "n-list" });
    listPane.appendChild(h("header", { cls: "n-head" },
      h("div", { cls: "n-head-row" }, h("h1", { cls: "n-title" }, "Pinned Notes"), refs.reorderBtn, refs.lockBtn, refs.newBtn),
      refs.count,
      h("div", { cls: "n-search" }, refs.search)
    ));
    listPane.appendChild(refs.banner);
    listPane.appendChild(refs.list);
    renderList();
  }

  function renderBanner() {
    if (!refs.banner) return;
    clear(refs.banner);
    if (S.loadError) {
      refs.banner.hidden = false;
      refs.banner.appendChild(h("span", {}, S.loadError));
      refs.banner.appendChild(h("button", { type: "button", on: { click: load } }, "Retry"));
    } else refs.banner.hidden = true;
  }

  function renderList() {
    if (!refs.list) return;
    renderBanner();
    var items = filtered();
    var total = S.notes.length;
    refs.count.textContent = !S.loaded && !total ? "Loading\u2026" :
      (S.query.trim() ? items.length + " of " + total + (total === 1 ? " note" : " notes") : total + (total === 1 ? " pinned note" : " pinned notes"));
    clear(refs.list);
    if (!items.length) {
      var empty = h("li", { cls: "n-empty" });
      if (!S.loaded && !S.loadError) empty.appendChild(h("span", {}, "Loading your notes\u2026"));
      else if (S.query.trim()) { empty.appendChild(h("strong", {}, "No matches")); empty.appendChild(h("span", {}, "Nothing matches \u201C" + S.query.trim() + "\u201D.")); }
      else { empty.appendChild(h("strong", {}, "No pinned notes yet")); empty.appendChild(h("span", {}, "Tap + New Note to add one.")); }
      refs.list.appendChild(empty);
      return;
    }
    items.forEach(function (note) {
      var idx = indexOf(note.id);
      var name = displayName(note);
      var openBtn = h("button", { type: "button", cls: "n-open", on: { click: function () { selectNote(note.id); } } },
        h("span", { cls: "n-name" + (isUntitled(note) && !(view(note).body || "").trim() ? " is-untitled" : "") }, name),
        h("span", { cls: "n-preview" }, previewText(note)),
        h("span", { cls: "n-meta" }, h("span", {}, fmtDate(note.updatedAt)), S.drafts[note.id] ? h("span", { cls: "n-dirty-dot" }, "\u2022 Not saved yet") : null)
      );
      var card = h("div", { cls: "n-card" }, openBtn);
      if (S.reorder) {
        card.appendChild(h("div", { cls: "n-reorder" },
          h("button", { type: "button", "aria-label": "Move " + name + " up", title: "Move up", disabled: idx <= 0, on: { click: function () { moveNote(note.id, "up"); } } }, "\u2191"),
          h("button", { type: "button", "aria-label": "Move " + name + " to top", title: "Pin to top", disabled: idx <= 0, on: { click: function () { moveNote(note.id, "top"); } } }, "\u21A5"),
          h("button", { type: "button", "aria-label": "Move " + name + " down", title: "Move down", disabled: idx >= S.notes.length - 1, on: { click: function () { moveNote(note.id, "down"); } } }, "\u2193")
        ));
      }
      refs.list.appendChild(h("li", { cls: "n-item" + (note.id === S.selected ? " is-active" : ""), "data-id": note.id }, card));
    });
  }

  function setStatus() {
    if (!refs.status) return;
    var id = S.selected;
    var text = "", cls = "n-status";
    if (id && S.drafts[id] && S.saveState !== "saving") {
      if (S.saveState === "error") { text = "Not saved \u2014 " + (S.saveError || "will retry"); cls += " is-error"; }
      else text = "Editing\u2026";
    } else if (S.saveState === "saving") text = "Saving\u2026";
    else if (S.saveState === "saved") { text = "Saved"; cls += " is-saved"; }
    refs.status.textContent = text;
    refs.status.className = cls;
  }

  function autoGrow(el) { el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }

  function renderEditor() {
    clear(editorPane);
    refs.status = null;
    var note = S.selected ? byId(S.selected) : null;
    if (!note) {
      editorPane.appendChild(h("div", { cls: "n-ed-empty" }, h("p", {}, S.notes.length ? "Select a note to read or edit it." : "Tap + New Note to write your first note.")));
      updateView();
      return;
    }
    var v = view(note);
    refs.status = h("span", { cls: "n-status", role: "status", "aria-live": "polite" });
    var back = h("button", { type: "button", cls: "n-back", "aria-label": "Back to notes", on: { click: function () { flush(note.id); S.view = "list"; updateView(); renderList(); } } }, "\u2039", " Notes");
    var saveBtn = h("button", { type: "button", cls: "n-text-btn", on: { click: function () { flush(note.id); } } }, "Save");
    var delBtn = h("button", { type: "button", cls: "n-text-btn n-danger", on: { click: function () { confirmDelete(note.id); } } }, "Delete");
    editorPane.appendChild(h("div", { cls: "n-ed-bar" }, back, refs.status, h("div", { cls: "n-ed-actions" }, saveBtn, delBtn)));

    refs.title = h("textarea", { cls: "n-ed-title", rows: "1", placeholder: "Title", "aria-label": "Note title", maxlength: "500", spellcheck: "true" });
    refs.title.value = v.title || "";
    refs.date = h("p", { cls: "n-ed-date" }, fmtFull(note.updatedAt));
    refs.body = h("textarea", { cls: "n-ed-body", placeholder: "Start writing\u2026", "aria-label": "Note body", spellcheck: "true" });
    refs.body.value = v.body || "";

    function tool(label, aria, fn) { return h("button", { type: "button", "aria-label": aria, title: aria, on: { click: fn } }, label); }
    var tools = h("div", { cls: "n-tools", role: "toolbar", "aria-label": "Formatting" },
      tool("\u2022 List", "Bullet list", function () { togglePrefix("bullet"); }),
      tool("\u2610 Checklist", "Checklist item", function () { togglePrefix("check"); }),
      tool("1. Numbered", "Numbered list", function () { togglePrefix("number"); }),
      tool("\u2611 Toggle", "Check or uncheck item", function () { toggleCheck(); })
    );

    refs.title.addEventListener("input", function () { autoGrow(refs.title); onEdit(note.id); });
    refs.title.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); refs.body.focus(); } });
    refs.body.addEventListener("input", function () { onEdit(note.id); });
    refs.body.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) continueList(e);
    });
    refs.title.addEventListener("blur", function () { flush(note.id); });
    refs.body.addEventListener("blur", function () { flush(note.id); });

    editorPane.appendChild(h("div", { cls: "n-ed-scroll" }, refs.title, refs.date, tools, refs.body));
    setStatus();
    updateView();
    requestAnimationFrame(function () { if (refs.title) autoGrow(refs.title); });
  }

  function updateView() {
    if (!shell) return;
    var showEditor = S.view === "editor" && S.selected && byId(S.selected);
    shell.className = "n-shell " + (showEditor ? "view-editor" : "view-list");
  }

  /* ---------- editing & saving ---------- */
  function onEdit(id) {
    var note = byId(id);
    if (!note) return;
    var title = refs.title.value, body = refs.body.value;
    if (title === note.title && body === note.body) delete S.drafts[id];
    else S.drafts[id] = { title: title, body: body, at: Date.now() };
    saveDrafts();
    S.saveState = "";
    setStatus();
    renderListMetaOnly();
    clearTimeout(saveTimers[id]);
    if (S.drafts[id]) saveTimers[id] = setTimeout(function () { flush(id); }, SAVE_DELAY);
  }

  function renderListMetaOnly() {
    // Keep list titles/previews in sync while typing without rebuilding focus.
    renderList();
  }

  function flush(id, keepalive) {
    clearTimeout(saveTimers[id]);
    var draft = S.drafts[id];
    var note = byId(id);
    if (!draft || !note) return Promise.resolve(true);
    if (S.saving[id]) return S.saving[id];
    var sent = { title: draft.title, body: draft.body };
    S.saveState = "saving"; setStatus();
    var p = api("/api/notes/" + encodeURIComponent(id), { method: "PUT", body: sent, keepalive: keepalive }).then(function (res) {
      var saved = res.note;
      var cur = byId(id);
      if (cur && saved) { cur.title = saved.title; cur.body = saved.body; cur.updatedAt = saved.updatedAt; }
      var d = S.drafts[id];
      var more = d && (d.title !== sent.title || d.body !== sent.body);
      if (d && !more) delete S.drafts[id];
      saveDrafts(); saveCache();
      S.saving[id] = null;
      S.saveState = more ? "" : "saved"; S.saveError = "";
      if (refs.date && S.selected === id && cur) refs.date.textContent = fmtFull(cur.updatedAt);
      setStatus(); renderList();
      if (more) return flush(id);
      return true;
    }, function (err) {
      S.saving[id] = null;
      S.saveState = "error";
      S.saveError = err && err.message ? err.message : "couldn\u2019t save";
      setStatus(); renderList();
      return false;
    });
    S.saving[id] = p;
    return p;
  }

  function flushAll(keepalive) {
    var ids = Object.keys(S.drafts);
    return Promise.all(ids.map(function (id) { return flush(id, keepalive); }));
  }

  function retryFailed() {
    if (Object.keys(S.drafts).length) flushAll();
  }

  /* ---------- list formatting helpers ---------- */
  function lineBounds(text, pos) {
    var start = text.lastIndexOf("\n", pos - 1) + 1;
    var end = text.indexOf("\n", pos);
    if (end === -1) end = text.length;
    return [start, end];
  }
  var PREFIX_RE = /^(\s*)(\u2610 |\u2611 |\u2022 |\- |\d+\. )/;
  function togglePrefix(kind) {
    var ta = refs.body; if (!ta) return;
    var text = ta.value, a = Math.min(ta.selectionStart, ta.selectionEnd), b = Math.max(ta.selectionStart, ta.selectionEnd);
    var start = lineBounds(text, a)[0], end = lineBounds(text, b)[1];
    var lines = text.slice(start, end).split("\n");
    var n = 1;
    var out = lines.map(function (line) {
      var m = line.match(PREFIX_RE);
      var indent = m ? m[1] : (line.match(/^\s*/) || [""])[0];
      var rest = m ? line.slice(m[0].length) : line.slice(indent.length);
      var prefix = kind === "bullet" ? "\u2022 " : kind === "check" ? "\u2610 " : (n++) + ". ";
      if (m && ((kind === "bullet" && (m[2] === "\u2022 " || m[2] === "- ")) || (kind === "check" && (m[2] === "\u2610 " || m[2] === "\u2611 ")) || (kind === "number" && /^\d+\. $/.test(m[2])))) return indent + rest;
      return indent + prefix + rest;
    }).join("\n");
    ta.value = text.slice(0, start) + out + text.slice(end);
    ta.selectionStart = ta.selectionEnd = start + out.length;
    ta.focus();
    onEdit(S.selected);
  }
  function toggleCheck() {
    var ta = refs.body; if (!ta) return;
    var text = ta.value, pos = ta.selectionStart;
    var b = lineBounds(text, pos), line = text.slice(b[0], b[1]);
    var next;
    if (/^(\s*)\u2610 /.test(line)) next = line.replace("\u2610 ", "\u2611 ");
    else if (/^(\s*)\u2611 /.test(line)) next = line.replace("\u2611 ", "\u2610 ");
    else next = line.replace(/^(\s*)/, "$1\u2610 ");
    ta.value = text.slice(0, b[0]) + next + text.slice(b[1]);
    ta.selectionStart = ta.selectionEnd = pos + (next.length - line.length);
    ta.focus();
    onEdit(S.selected);
  }
  function continueList(e) {
    var ta = refs.body;
    if (ta.selectionStart !== ta.selectionEnd) return;
    var text = ta.value, pos = ta.selectionStart;
    var b = lineBounds(text, pos), line = text.slice(b[0], pos);
    var m = line.match(PREFIX_RE);
    if (!m) return;
    e.preventDefault();
    if (line.trim() === m[2].trim()) {
      // Empty list item: end the list.
      ta.value = text.slice(0, b[0]) + text.slice(pos);
      ta.selectionStart = ta.selectionEnd = b[0];
    } else {
      var prefix = m[2];
      if (prefix === "\u2611 ") prefix = "\u2610 ";
      var num = prefix.match(/^(\d+)\. $/);
      if (num) prefix = (Number(num[1]) + 1) + ". ";
      var ins = "\n" + m[1] + prefix;
      ta.value = text.slice(0, pos) + ins + text.slice(pos);
      ta.selectionStart = ta.selectionEnd = pos + ins.length;
    }
    onEdit(S.selected);
  }

  /* ---------- actions ---------- */
  function selectNote(id) {
    if (S.selected && S.selected !== id) flush(S.selected);
    S.selected = id;
    S.view = "editor";
    S.saveState = S.drafts[id] ? (S.saveState === "error" ? "error" : "") : "";
    renderEditor();
    renderList();
  }

  function createNote() {
    if (S.creating) return;
    S.creating = true;
    refs.newBtn.disabled = true;
    flush(S.selected);
    api("/api/notes", { method: "POST", body: { title: "", body: "" } }).then(function (res) {
      var note = res.note;
      S.notes = [note].concat(S.notes.filter(function (n) { return n.id !== note.id; }));
      saveCache();
      S.query = ""; if (refs.search) refs.search.value = "";
      selectNote(note.id);
      if (refs.title) refs.title.focus();
    }, function (err) {
      toast(err.message || "Couldn\u2019t add a note.");
    }).then(function () { S.creating = false; refs.newBtn.disabled = false; });
  }

  function moveNote(id, move) {
    var before = S.notes.slice();
    var i = indexOf(id);
    if (i < 0) return;
    var arr = S.notes.slice();
    arr.splice(i, 1);
    var target = move === "up" ? i - 1 : move === "down" ? i + 1 : 0;
    target = Math.max(0, Math.min(arr.length, target));
    arr.splice(target, 0, byId(id));
    S.notes = arr;
    renderList();
    api("/api/notes/reorder", { method: "POST", body: { id: id, move: move } }).then(function (res) {
      if (Array.isArray(res.notes)) { S.notes = mergeServer(res.notes); saveCache(); renderList(); }
    }, function (err) {
      S.notes = before; renderList();
      toast("Couldn\u2019t reorder: " + (err.message || "try again"));
    });
  }

  function mergeServer(list) {
    // Server order wins; keep local fields.
    return list.slice();
  }

  function confirmDelete(id) {
    var note = byId(id);
    if (!note) return;
    var name = displayName(note);
    var cancel = h("button", { type: "button" }, "Cancel");
    var del = h("button", { type: "button", cls: "n-delete-confirm" }, "Delete");
    var dialog = h("div", { cls: "n-modal", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "n-del-title" },
      h("h2", { id: "n-del-title" }, "Delete this note?"),
      h("p", {}, "\u201C" + name + "\u201D will be permanently deleted."),
      h("div", { cls: "n-modal-actions" }, cancel, del));
    var bg = h("div", { cls: "n-modal-bg" }, dialog);
    function close() { if (bg.parentNode) bg.parentNode.removeChild(bg); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    cancel.addEventListener("click", close);
    bg.addEventListener("click", function (e) { if (e.target === bg) close(); });
    document.addEventListener("keydown", onKey);
    del.addEventListener("click", function () {
      del.disabled = true;
      clearTimeout(saveTimers[id]);
      api("/api/notes/" + encodeURIComponent(id), { method: "DELETE" }).then(function () {
        delete S.drafts[id]; saveDrafts();
        S.notes = S.notes.filter(function (n) { return n.id !== id; });
        saveCache();
        close();
        if (S.selected === id) {
          S.selected = isSplit() && S.notes.length ? S.notes[0].id : null;
          S.view = "list";
        }
        renderEditor(); renderList();
        toast("Note deleted");
      }, function (err) {
        del.disabled = false;
        if (err.status === 404) { close(); S.notes = S.notes.filter(function (n) { return n.id !== id; }); renderEditor(); renderList(); return; }
        toast("Couldn\u2019t delete: " + (err.message || "try again"));
      });
    });
    document.body.appendChild(bg);
    cancel.focus();
  }

  /* ---------- loading ---------- */
  function load() {
    S.loadError = "";
    renderBanner();
    return api("/api/notes").then(function (res) {
      S.notes = Array.isArray(res.notes) ? res.notes : [];
      S.loaded = true;
      // Drop drafts for notes that no longer exist; drop drafts identical to the server copy.
      Object.keys(S.drafts).forEach(function (id) {
        var n = byId(id);
        if (!n || (S.drafts[id].title === n.title && S.drafts[id].body === n.body)) delete S.drafts[id];
      });
      saveDrafts(); saveCache();
      if (S.selected && !byId(S.selected)) S.selected = null;
      if (!S.selected && isSplit() && S.notes.length) S.selected = S.notes[0].id;
      renderList(); renderEditor();
      if (Object.keys(S.drafts).length) flushAll();
    }, function (err) {
      S.loaded = true;
      S.loadError = (err.message || "Couldn\u2019t load notes.") + (S.notes.length ? " Showing the last saved copy." : "");
      renderList();
    });
  }

  function start() {
    var cached = readJson(CACHE_KEY, null);
    if (cached && Array.isArray(cached.notes)) S.notes = cached.notes;
    var drafts = readJson(DRAFTS_KEY, {});
    S.drafts = drafts && typeof drafts === "object" && !Array.isArray(drafts) ? drafts : {};
    var gate = document.getElementById("app");
    if (gate) gate.hidden = true;
    buildShell();
    load();
  }

  window.addEventListener("online", function () { retryFailed(); if (S.loadError) load(); });
  window.addEventListener("pagehide", function () { flushAll(true); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flushAll(true); });
  if (window.matchMedia) {
    var mq = window.matchMedia(SPLIT_QUERY);
    var onChange = function () {
      if (!shell) return;
      if (isSplit() && !S.selected && S.notes.length) { S.selected = S.notes[0].id; renderEditor(); }
      else if (isSplit()) renderEditor();
      updateView();
    };
    if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (window.WdGate && typeof WdGate.open === "function") {
      WdGate.open({
        title: "Pinned Notes",
        kicker: "private",
        onReady: function (ctx) {
          if (window.WdApi) WdApi.setSecret(ctx.secret);
          unlockedSecret = (ctx && ctx.secret) || "";
          start();
        }
      });
    }
    // No gate script means no unlock: stay locked rather than showing notes.
  });
})();
