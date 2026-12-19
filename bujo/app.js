/* Bullet Journal (/bujo/) — Warren's voice-driven, interactive, writable dot-grid bullet journal.
   Unlocks with /private/gate.js (WdGate) and syncs with https://wd-bujo.wtdaisey.workers.dev. */
(function () {
  "use strict";

  var ENDPOINT = "https://wd-bujo.wtdaisey.workers.dev";
  var STORAGE_KEY = "wd-bujo-state-v1";

  var THEMES = [
    { id: "cream", label: "Cream Classic", dot: "#fdf8ef", ring: "#e06d53" },
    { id: "matcha", label: "Matcha", dot: "#eef5e8", ring: "#529c73" },
    { id: "lavender", label: "Lavender", dot: "#f3ecf9", ring: "#8b6cc1" },
    { id: "peach", label: "Peach", dot: "#fdece3", ring: "#e56b55" },
    { id: "midnight", label: "Dark Ink", dot: "#1f1e29", ring: "#f38b72" }
  ];

  var WASHIS = ["coral", "mint", "sunshine", "lilac", "sky", "rose"];

  var MOODS = [
    { id: "happy", emoji: "😊", label: "Happy" },
    { id: "calm", emoji: "🌿", label: "Calm" },
    { id: "focused", emoji: "🎯", label: "Focused" },
    { id: "energized", emoji: "⚡", label: "Energized" },
    { id: "tired", emoji: "😴", label: "Tired" },
    { id: "stressed", emoji: "🌧️", label: "Stressed" }
  ];

  var SIG_ORDER = ["task", "done", "migrated", "event", "note"];
  var SIG_GLYPH = { task: "•", done: "×", migrated: ">", event: "○", note: "—" };
  var SIG_TITLE = { task: "Task (click to mark done)", done: "Done (click to migrate)", migrated: "Migrated (click for event)", event: "Event (click for note)", note: "Note (click for task)" };

  var INK_COLORS = [
    { hex: "#2c241e", name: "Charcoal Ink" },
    { hex: "#6f4e37", name: "Espresso" },
    { hex: "#e06d53", name: "Terracotta" },
    { hex: "#529c73", name: "Sage" },
    { hex: "#4b8fd9", name: "Sky Blue" },
    { hex: "#8b6cc1", name: "Lavender" },
    { hex: "#f4b942", name: "Sunshine" },
    { hex: "#e06c9f", name: "Rose" }
  ];

  var SVG_DOODLES = {
    sparkle: '<svg viewBox="0 0 64 64"><path d="M32 4 L37 25 L58 32 L37 39 L32 60 L27 39 L6 32 L27 25 Z" fill="#f6c967" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><circle cx="52" cy="14" r="3.5" fill="#e06d53"/><circle cx="13" cy="50" r="2.8" fill="#6eb898"/></svg>',
    coffee: '<svg viewBox="0 0 64 64"><path d="M14 24 H44 V42 C44 50 38 55 29 55 C20 55 14 50 14 42 Z" fill="#f4a582" stroke="#2c241e" stroke-width="2.5"/><path d="M44 28 H50 C54 28 56 31 56 35 C56 39 54 42 50 42 H44" fill="none" stroke="#2c241e" stroke-width="2.5"/><path d="M22 18 C22 13 26 13 26 8 M32 18 C32 13 36 13 36 8" fill="none" stroke="#76675a" stroke-width="2.5" stroke-linecap="round"/></svg>',
    plant: '<svg viewBox="0 0 64 64"><path d="M22 40 H42 L39 56 H25 Z" fill="#e06d53" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><path d="M32 40 V18" stroke="#2c241e" stroke-width="2.5" stroke-linecap="round"/><path d="M32 30 C20 30 14 22 16 14 C24 14 31 20 32 30 Z" fill="#7ec8a4" stroke="#2c241e" stroke-width="2.3"/><path d="M32 25 C44 25 50 17 48 9 C40 9 33 15 32 25 Z" fill="#9cd8b8" stroke="#2c241e" stroke-width="2.3"/></svg>',
    sun: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="14" fill="#fbd570" stroke="#2c241e" stroke-width="2.5"/><g stroke="#e89b54" stroke-width="3" stroke-linecap="round"><line x1="32" y1="6" x2="32" y2="12"/><line x1="32" y1="52" x2="32" y2="58"/><line x1="6" y1="32" x2="12" y2="32"/><line x1="52" y1="32" x2="58" y2="32"/><line x1="14" y1="14" x2="18" y2="18"/><line x1="46" y1="46" x2="50" y2="50"/><line x1="50" y1="14" x2="46" y2="18"/><line x1="18" y1="46" x2="14" y2="50"/></g></svg>',
    tape: '<svg viewBox="0 0 80 32"><rect x="4" y="6" width="72" height="20" rx="2" fill="#f49f8a" opacity="0.88" stroke="#2c241e" stroke-width="1.8" transform="rotate(-3 40 16)"/><line x1="16" y1="7" x2="12" y2="25" stroke="#fff" stroke-width="3" opacity="0.5"/><line x1="32" y1="6" x2="28" y2="24" stroke="#fff" stroke-width="3" opacity="0.5"/><line x1="48" y1="6" x2="44" y2="24" stroke="#fff" stroke-width="3" opacity="0.5"/><line x1="64" y1="5" x2="60" y2="23" stroke="#fff" stroke-width="3" opacity="0.5"/></svg>',
    star: '<svg viewBox="0 0 64 64"><path d="M32 7 L39 23 L57 25 L43 37 L47 55 L32 45 L17 55 L21 37 L7 25 L25 23 Z" fill="#b39ddb" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/></svg>'
  };

  var EMOJI_STICKERS = ["✨", "☀️", "☕", "🌿", "⭐", "💛", "🎯", "📚", "🏋️", "🎨", "🌸", "🔥", "🎉", "🌙", "💧", "🍓", "🎵", "✈️", "💡", "🦋", "📌", "🏆", "🫶", "🌈"];

  var S = {
    pages: [],
    deleted: {},
    activeId: "",
    mode: "interact", // "interact" | "draw"
    tool: "pen",      // "pen" | "highlighter" | "eraser"
    inkColor: "#2c241e",
    inkWidth: 3,      // 2 (Fine) | 4 (Med) | 8 (Bold)
    promptText: "",
    genMode: "new",   // "new" | "append"
    generating: false,
    listening: false,
    recording: false,
    stickerTrayOpen: false,
    selectedStickerId: "",
    sidebarOpen: false,
    syncState: "synced", // "synced" | "syncing" | "offline"
    redoByPage: {}
  };

  var recognition = null;
  var mediaRecorder = null;
  var audioChunks = [];
  var syncTimer = 0;
  var toastTimer = 0;
  var resizeObserver = null;

  /* ---------- helpers ---------- */
  function uid(p) {
    return (p || "id") + "_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }
  function todayIso() {
    return new Date().toLocaleDateString("en-CA");
  }
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v == null || v === false) continue;
        if (k === "text") el.textContent = v;
        else if (k === "cls") el.className = v;
        else if (k === "style") el.style.cssText = v;
        else if (k === "html") el.innerHTML = v;
        else if (k === "value") el.value = v;
        else if (k === "on") { for (var e in v) el.addEventListener(e, v[e]); }
        else el.setAttribute(k, v === true ? "" : String(v));
      }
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

  function toast(msg) {
    var el = document.getElementById("bujo-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3200);
  }

  function api(path, opts) {
    if (window.WdApi && WdApi.ENDPOINTS) WdApi.ENDPOINTS.bujo = ENDPOINT;
    return WdApi.request("bujo", path, opts || {}).then(function (res) {
      if (!res.ok) {
        var err = new Error((res.json && res.json.error) || ("Request failed (" + res.status + ")"));
        err.status = res.status;
        throw err;
      }
      return res.json;
    });
  }

  function activePage() {
    for (var i = 0; i < S.pages.length; i++) {
      if (S.pages[i].id === S.activeId) return S.pages[i];
    }
    return S.pages[0] || null;
  }

  function touchPage(pg) {
    if (!pg) return;
    pg.updatedAt = Date.now();
    saveLocal();
    scheduleSync();
  }

  /* ---------- Starter Templates ---------- */
  // Fixed id so every new browser/device creates the SAME starter page and
  // syncing merges them into one instead of piling up duplicate welcome pages.
  var WELCOME_ID = "pg_welcome";
  function makeWelcomePage() {
    var now = Date.now();
    return {
      id: WELCOME_ID,
      title: "Welcome to Your Bullet Journal",
      subtitle: "Speak to create spreads, tap to check off, or switch to Write mode to doodle ✨",
      date: todayIso(),
      theme: "cream",
      washiColor: "coral",
      mood: "happy",
      energy: 4,
      sections: [
        {
          id: uid("sec"),
          type: "tasks",
          title: "Today's Tasks",
          washi: "coral",
          items: [
            { id: uid("it"), signifier: "task", text: "Tap Speak above and describe your day or week" },
            { id: uid("it"), signifier: "task", text: "Click any bullet icon to cycle • task, × done, > migrated, ○ event, — note" },
            { id: uid("it"), signifier: "event", text: "Switch to Write / Draw mode to sketch right on the dot grid" },
            { id: uid("it"), signifier: "done", text: "Opened my new interactive Bullet Journal" }
          ]
        },
        {
          id: uid("sec"),
          type: "gratitude",
          title: "Gratitude & Wins",
          washi: "sunshine",
          items: [
            { id: uid("gr"), text: "Fresh notebook pages with zero clutter" },
            { id: uid("gr"), text: "Good coffee and clear headspace" }
          ]
        },
        {
          id: uid("sec"),
          type: "habits",
          title: "Habit Tracker",
          washi: "mint",
          days: ["M", "T", "W", "T", "F", "S", "S"],
          habits: [
            { id: uid("hb"), name: "Hydrate (8 glasses)", color: "#6eb898", checks: [true, true, false, false, false, false, false] },
            { id: uid("hb"), name: "Move / Workout", color: "#f4a582", checks: [true, false, true, false, false, false, false] },
            { id: uid("hb"), name: "Read 15 min", color: "#b39ddb", checks: [false, true, true, false, false, false, false] }
          ]
        },
        {
          id: uid("sec"),
          type: "notes",
          title: "Quick Brain Dump",
          washi: "lilac",
          text: "Jot down ideas, books to read, gift ideas, or doodle right over the dots..."
        }
      ],
      stickers: [
        { id: uid("stk"), emoji: "", svgKey: "sparkle", x: 0.91, y: 0.08, rot: 10, scale: 1 },
        { id: uid("stk"), emoji: "☕", svgKey: "", x: 0.84, y: 0.12, rot: -9, scale: 1 }
      ],
      strokes: [],
      createdAt: now,
      updatedAt: now
    };
  }

  function makeTemplate(kind) {
    var now = Date.now();
    var d = todayIso();
    if (kind === "daily") {
      return {
        id: uid("pg"), title: "Daily Spread", subtitle: "One joyful step at a time", date: d, theme: "cream", washiColor: "coral", mood: "focused", energy: 4,
        sections: [
          { id: uid("sec"), type: "tasks", title: "Top Priorities", washi: "coral", items: [{ id: uid("it"), signifier: "task", text: "Most important thing today" }, { id: uid("it"), signifier: "task", text: "Second priority" }, { id: uid("it"), signifier: "note", text: "Remember to take breaks" }] },
          { id: uid("sec"), type: "schedule", title: "Time Blocks", washi: "sky", blocks: [{ id: uid("bl"), time: "9:00 AM", text: "Morning kickoff" }, { id: uid("bl"), time: "12:30 PM", text: "Lunch & reset" }, { id: uid("bl"), time: "4:00 PM", text: "Wrap-up & review" }] },
          { id: uid("sec"), type: "gratitude", title: "Little Wins", washi: "sunshine", items: [{ id: uid("gr"), text: "Something I'm looking forward to today" }] }
        ],
        stickers: [{ id: uid("stk"), emoji: "", svgKey: "sun", x: 0.9, y: 0.08, rot: 6, scale: 1 }],
        strokes: [], createdAt: now, updatedAt: now
      };
    }
    if (kind === "weekly") {
      return {
        id: uid("pg"), title: "Weekly Overview", subtitle: "Big picture & momentum", date: d, theme: "matcha", washiColor: "mint", mood: "energized", energy: 4,
        sections: [
          { id: uid("sec"), type: "tasks", title: "This Week's Goals", washi: "mint", items: [{ id: uid("it"), signifier: "task", text: "Goal #1" }, { id: uid("it"), signifier: "task", text: "Goal #2" }, { id: uid("it"), signifier: "event", text: "Key event or deadline" }] },
          { id: uid("sec"), type: "habits", title: "Weekly Habits", washi: "sky", days: ["M", "T", "W", "T", "F", "S", "S"], habits: [{ id: uid("hb"), name: "Water", color: "#7ab8f5", checks: [false, false, false, false, false, false, false] }, { id: uid("hb"), name: "Exercise", color: "#6eb898", checks: [false, false, false, false, false, false, false] }, { id: uid("hb"), name: "Sleep 8h", color: "#b39ddb", checks: [false, false, false, false, false, false, false] }] },
          { id: uid("sec"), type: "notes", title: "Notes for Next Week", washi: "sunshine", text: "" }
        ],
        stickers: [{ id: uid("stk"), emoji: "", svgKey: "plant", x: 0.9, y: 0.09, rot: -5, scale: 1 }],
        strokes: [], createdAt: now, updatedAt: now
      };
    }
    if (kind === "habits") {
      return {
        id: uid("pg"), title: "Habit Tracker", subtitle: "Don't break the chain!", date: d, theme: "peach", washiColor: "sunshine", mood: "energized", energy: 5,
        sections: [
          { id: uid("sec"), type: "habits", title: "Daily Rituals", washi: "coral", days: ["M", "T", "W", "T", "F", "S", "S"], habits: [
            { id: uid("hb"), name: "Morning sunlight", color: "#f6c967", checks: [false, false, false, false, false, false, false] },
            { id: uid("hb"), name: "Drink 8 glasses", color: "#7ab8f5", checks: [false, false, false, false, false, false, false] },
            { id: uid("hb"), name: "Workout / Walk", color: "#f4a582", checks: [false, false, false, false, false, false, false] },
            { id: uid("hb"), name: "Read 20 pages", color: "#b39ddb", checks: [false, false, false, false, false, false, false] },
            { id: uid("hb"), name: "No late scrolling", color: "#6eb898", checks: [false, false, false, false, false, false, false] }
          ] },
          { id: uid("sec"), type: "notes", title: "Reflection", washi: "mint", text: "What made habits effortless this week?" }
        ],
        stickers: [{ id: uid("stk"), emoji: "🔥", svgKey: "", x: 0.9, y: 0.08, rot: 12, scale: 1 }],
        strokes: [], createdAt: now, updatedAt: now
      };
    }
    if (kind === "gratitude") {
      return {
        id: uid("pg"), title: "Mood & Gratitude", subtitle: "Noticing the good stuff", date: d, theme: "lavender", washiColor: "lilac", mood: "calm", energy: 3,
        sections: [
          { id: uid("sec"), type: "gratitude", title: "3 Good Things", washi: "lilac", items: [{ id: uid("gr"), text: "First good moment..." }, { id: uid("gr"), text: "Second good moment..." }, { id: uid("gr"), text: "Third good moment..." }] },
          { id: uid("sec"), type: "notes", title: "Journal Entry", washi: "rose", text: "How am I feeling right now, and what do I need?" }
        ],
        stickers: [{ id: uid("stk"), emoji: "", svgKey: "star", x: 0.9, y: 0.08, rot: -10, scale: 1 }],
        strokes: [], createdAt: now, updatedAt: now
      };
    }
    if (kind === "braindump") {
      return {
        id: uid("pg"), title: "Brain Dump", subtitle: "Get everything out of your head and onto paper", date: d, theme: "cream", washiColor: "sky", mood: "focused", energy: 3,
        sections: [
          { id: uid("sec"), type: "notes", title: "Freeform Thoughts", washi: "sky", text: "" },
          { id: uid("sec"), type: "tasks", title: "Action Items Pulled Out", washi: "coral", items: [{ id: uid("it"), signifier: "task", text: "First next step" }] }
        ],
        stickers: [{ id: uid("stk"), emoji: "💡", svgKey: "", x: 0.9, y: 0.08, rot: 8, scale: 1 }],
        strokes: [], createdAt: now, updatedAt: now
      };
    }
    return {
      id: uid("pg"), title: "Blank Dot-Grid", subtitle: "Write, sketch, or add blocks anywhere", date: d, theme: "cream", washiColor: "mint", mood: "", energy: 0,
      sections: [], stickers: [], strokes: [], createdAt: now, updatedAt: now
    };
  }

  /* ---------- Persistence & Sync ---------- */
  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        pages: S.pages,
        deleted: S.deleted,
        activeId: S.activeId
      }));
    } catch (e) {}
  }

  function loadLocal() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      if (data && Array.isArray(data.pages)) {
        S.pages = data.pages;
        S.deleted = data.deleted && typeof data.deleted === "object" ? data.deleted : {};
        S.activeId = data.activeId || (S.pages[0] && S.pages[0].id) || "";
        return true;
      }
    } catch (e) {}
    return false;
  }

  function mergeServerState(server) {
    if (!server || !Array.isArray(server.pages)) return;
    var byId = {};
    var del = Object.assign({}, S.deleted, server.deleted || {});
    S.pages.forEach(function (p) { byId[p.id] = p; });
    server.pages.forEach(function (p) {
      if (!p || !p.id) return;
      var delTs = del[p.id] || 0;
      if (delTs >= (p.updatedAt || 0)) return;
      var local = byId[p.id];
      if (!local || (p.updatedAt || 0) >= (local.updatedAt || 0)) {
        byId[p.id] = p;
      }
    });
    Object.keys(del).forEach(function (id) {
      if (byId[id] && (byId[id].updatedAt || 0) <= del[id]) delete byId[id];
    });
    S.deleted = del;
    S.pages = Object.keys(byId).map(function (k) { return byId[k]; }).sort(function (a, b) {
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    if (!S.pages.length) {
      var w = makeWelcomePage();
      S.pages = [w];
      S.activeId = w.id;
    } else if (!byId[S.activeId]) {
      S.activeId = S.pages[0].id;
    }
    if (collapseLegacyWelcomes()) {
      // Push the deletions so other devices drop the duplicates too.
      clearTimeout(syncTimer);
      syncTimer = setTimeout(syncNow, 1200);
    }
    saveLocal();
  }

  // Older versions gave each fresh browser its own random-id welcome page, which
  // piled up as duplicates after sync. Drop untouched legacy welcome copies when
  // another welcome page exists; edited copies (drawn on or changed) are kept.
  function collapseLegacyWelcomes() {
    var welcomes = S.pages.filter(function (p) { return p && p.title === "Welcome to Your Bullet Journal"; });
    if (welcomes.length < 2) return false;
    var starterItems = ["Tap Speak above and describe your day or week", "Opened my new interactive Bullet Journal"];
    function untouched(p) {
      if (p.id === WELCOME_ID) return false;
      if (p.strokes && p.strokes.length) return false;
      var txt = JSON.stringify(p.sections || []);
      return starterItems.every(function (t) { return txt.indexOf(t) !== -1; });
    }
    var drop = welcomes.filter(untouched);
    if (drop.length === welcomes.length) drop = drop.slice(1);
    if (!drop.length) return false;
    var now = Date.now();
    drop.forEach(function (p) { S.deleted[p.id] = Math.max(now, (p.updatedAt || 0) + 1); });
    S.pages = S.pages.filter(function (p) { return drop.indexOf(p) === -1; });
    if (!S.pages.some(function (p) { return p.id === S.activeId; })) S.activeId = S.pages[0] ? S.pages[0].id : "";
    return true;
  }

  function scheduleSync() {
    S.syncState = "syncing";
    updateSyncBadge();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, 900);
  }

  function syncNow() {
    S.syncState = "syncing";
    updateSyncBadge();
    return api("/api/sync", {
      method: "POST",
      body: { pages: S.pages, deleted: S.deleted }
    }).then(function (res) {
      mergeServerState(res);
      S.syncState = "synced";
      updateSyncBadge();
      renderSidebar();
    }).catch(function () {
      S.syncState = "offline";
      updateSyncBadge();
    });
  }

  function updateSyncBadge() {
    var dot = document.querySelector(".sync-dot");
    var txt = document.querySelector(".sync-txt");
    if (dot) dot.className = "sync-dot " + (S.syncState === "synced" ? "" : S.syncState);
    if (txt) txt.textContent = S.syncState === "syncing" ? "Syncing…" : S.syncState === "offline" ? "Saved locally" : "Synced";
  }

  /* ---------- Voice Input (Web Speech API + Whisper fallback) ---------- */
  function toggleSpeak() {
    if (S.listening) { stopSpeech(); return; }
    if (S.recording) { stopAudioRecord(); return; }

    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      startSpeech(SR);
    } else {
      startAudioRecord();
    }
  }

  function startSpeech(SR) {
    try {
      recognition = new SR();
      recognition.lang = "en-US";
      recognition.interimResults = true;
      recognition.continuous = true;
      var baseText = S.promptText ? S.promptText.trim() + " " : "";
      S.listening = true;
      renderVoiceStudio();

      recognition.onresult = function (ev) {
        var finalStr = "", interimStr = "";
        for (var i = 0; i < ev.results.length; i++) {
          var t = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) finalStr += t + " ";
          else interimStr += t;
        }
        S.promptText = (baseText + finalStr + interimStr).trim();
        var inp = document.getElementById("bj-prompt");
        if (inp) inp.value = S.promptText;
      };
      recognition.onerror = function (ev) {
        S.listening = false;
        renderVoiceStudio();
        if (ev && (ev.error === "service-not-allowed" || ev.error === "network")) {
          toast("Browser speech unavailable — trying audio recording…");
          startAudioRecord();
        } else if (ev && ev.error !== "aborted") {
          toast("Mic error: " + ev.error);
        }
      };
      recognition.onend = function () {
        if (S.listening) {
          S.listening = false;
          renderVoiceStudio();
        }
      };
      recognition.start();
    } catch (e) {
      S.listening = false;
      startAudioRecord();
    }
  }

  function stopSpeech() {
    S.listening = false;
    try { if (recognition) recognition.stop(); } catch (e) {}
    recognition = null;
    renderVoiceStudio();
  }

  function startAudioRecord() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast("Mic isn't available here — type your journal prompt instead!");
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      audioChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      S.recording = true;
      renderVoiceStudio();
      mediaRecorder.ondataavailable = function (e) { if (e.data && e.data.size > 0) audioChunks.push(e.data); };
      mediaRecorder.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || "audio/webm" });
        S.recording = false;
        renderVoiceStudio();
        transcribeBlob(blob);
      };
      mediaRecorder.start();
      toast("Recording… tap Stop when done.");
    }).catch(function () {
      toast("Microphone permission denied — type your prompt instead.");
    });
  }

  function stopAudioRecord() {
    try { if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop(); } catch (e) {}
  }

  function transcribeBlob(blob) {
    toast("Transcribing your voice…");
    var reader = new FileReader();
    reader.onloadend = function () {
      api("/api/transcribe", { method: "POST", body: { audioBase64: reader.result } }).then(function (res) {
        if (res && res.text) {
          S.promptText = (S.promptText ? S.promptText + " " : "") + res.text;
          var inp = document.getElementById("bj-prompt");
          if (inp) inp.value = S.promptText;
          toast("Transcribed! Ready to generate.");
        } else {
          toast("Couldn't catch any words — try again.");
        }
      }).catch(function (err) {
        toast(err.message || "Transcription failed.");
      });
    };
    reader.readAsDataURL(blob);
  }

  /* ---------- AI Spread Generation ---------- */
  function runGenerate() {
    if (S.listening) stopSpeech();
    if (S.recording) { stopAudioRecord(); return; }
    var prompt = S.promptText.trim();
    if (!prompt) {
      toast("Speak or type what you want on your bullet journal page!");
      var inp = document.getElementById("bj-prompt");
      if (inp) inp.focus();
      return;
    }
    var cur = activePage();
    S.generating = true;
    renderVoiceStudio();

    api("/api/generate", {
      method: "POST",
      body: {
        prompt: prompt,
        date: todayIso(),
        theme: cur ? cur.theme : "cream",
        mode: S.genMode,
        existingTitle: cur ? cur.title : ""
      }
    }).then(function (res) {
      S.generating = false;
      var gen = res && res.page;
      if (!gen) throw new Error("No page returned.");
      if (S.genMode === "append" && cur) {
        (gen.sections || []).forEach(function (sec) { cur.sections.push(sec); });
        (gen.stickers || []).forEach(function (stk) { cur.stickers.push(stk); });
        touchPage(cur);
        toast("Added new blocks to “" + cur.title + "” ✨");
      } else {
        S.pages.unshift(gen);
        S.activeId = gen.id;
        saveLocal();
        scheduleSync();
        toast("Created “" + gen.title + "” ✨");
      }
      S.promptText = "";
      render();
    }).catch(function (err) {
      S.generating = false;
      renderVoiceStudio();
      toast(err.message || "Couldn't generate spread right now.");
    });
  }

  /* ---------- Page Operations ---------- */
  function createFromTemplate(kind) {
    var pg = makeTemplate(kind);
    S.pages.unshift(pg);
    S.activeId = pg.id;
    S.sidebarOpen = false;
    saveLocal();
    scheduleSync();
    render();
    toast("Created " + pg.title);
  }

  function deletePage(id) {
    if (S.pages.length <= 1) {
      toast("Keep at least one page in your notebook!");
      return;
    }
    S.pages = S.pages.filter(function (p) { return p.id !== id; });
    S.deleted[id] = Date.now();
    if (S.activeId === id) S.activeId = S.pages[0].id;
    saveLocal();
    scheduleSync();
    render();
    toast("Page removed.");
  }

  function addSectionToPage(type) {
    var pg = activePage();
    if (!pg) return;
    var washi = WASHIS[pg.sections.length % WASHIS.length];
    var sec;
    if (type === "tasks") sec = { id: uid("sec"), type: "tasks", title: "Tasks", washi: washi, items: [{ id: uid("it"), signifier: "task", text: "New task" }] };
    else if (type === "habits") sec = { id: uid("sec"), type: "habits", title: "Habit Tracker", washi: washi, days: ["M", "T", "W", "T", "F", "S", "S"], habits: [{ id: uid("hb"), name: "New habit", color: "#6eb898", checks: [false, false, false, false, false, false, false] }] };
    else if (type === "schedule") sec = { id: uid("sec"), type: "schedule", title: "Time Blocks", washi: washi, blocks: [{ id: uid("bl"), time: "9:00 AM", text: "Morning focus" }] };
    else if (type === "gratitude") sec = { id: uid("sec"), type: "gratitude", title: "Gratitude & Wins", washi: washi, items: [{ id: uid("gr"), text: "Something good today" }] };
    else sec = { id: uid("sec"), type: "notes", title: "Notes", washi: washi, text: "" };
    pg.sections.push(sec);
    touchPage(pg);
    renderPage();
  }

  /* ---------- Freehand Canvas Drawing ---------- */
  function setupCanvas(canvas, sheet, pg) {
    var ctx = canvas.getContext("2d");
    var drawing = false;
    var activeStroke = null;

    function syncSize() {
      var rect = sheet.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      var w = Math.max(1, Math.round(rect.width));
      var h = Math.max(1, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      redraw();
    }

    function drawOneStroke(st, w, h) {
      if (!st || !st.points || !st.points.length) return;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (st.tool === "highlighter") {
        ctx.globalAlpha = 0.34;
        ctx.strokeStyle = st.color;
        ctx.lineWidth = Math.max(14, (st.width || 4) * 3.8);
      } else {
        ctx.globalAlpha = 0.96;
        ctx.strokeStyle = st.color;
        ctx.lineWidth = st.width || 3;
      }
      var pts = st.points;
      if (pts.length === 1) {
        ctx.fillStyle = st.color;
        ctx.beginPath();
        ctx.arc(pts[0][0] * w, pts[0][1] * h, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
      for (var i = 1; i < pts.length - 1; i++) {
        var mx = ((pts[i][0] + pts[i + 1][0]) / 2) * w;
        var my = ((pts[i][1] + pts[i + 1][1]) / 2) * h;
        ctx.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, mx, my);
      }
      var last = pts[pts.length - 1];
      ctx.lineTo(last[0] * w, last[1] * h);
      ctx.stroke();
      ctx.restore();
    }

    function redraw() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      var w = canvas.width / dpr;
      var h = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      var list = pg.strokes || [];
      for (var i = 0; i < list.length; i++) drawOneStroke(list[i], w, h);
      if (activeStroke) drawOneStroke(activeStroke, w, h);
    }

    function normPoint(ev) {
      var rect = canvas.getBoundingClientRect();
      var nx = (ev.clientX - rect.left) / Math.max(1, rect.width);
      var ny = (ev.clientY - rect.top) / Math.max(1, rect.height);
      return [Math.round(Math.min(1, Math.max(0, nx)) * 10000) / 10000, Math.round(Math.min(1, Math.max(0, ny)) * 10000) / 10000];
    }

    function eraseNear(nx, ny) {
      var rect = canvas.getBoundingClientRect();
      var px = nx * rect.width, py = ny * rect.height;
      var radius = 18;
      var before = (pg.strokes || []).length;
      pg.strokes = (pg.strokes || []).filter(function (st) {
        for (var i = 0; i < st.points.length; i++) {
          var dx = st.points[i][0] * rect.width - px;
          var dy = st.points[i][1] * rect.height - py;
          if (dx * dx + dy * dy <= radius * radius) return false;
        }
        return true;
      });
      if (pg.strokes.length !== before) {
        redraw();
        touchPage(pg);
      }
    }

    canvas.addEventListener("pointerdown", function (ev) {
      if (S.mode !== "draw") return;
      ev.preventDefault();
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      var pt = normPoint(ev);
      if (S.tool === "eraser") {
        drawing = true;
        eraseNear(pt[0], pt[1]);
        return;
      }
      drawing = true;
      var color = S.inkColor;
      if (pg.theme === "midnight" && color === "#2c241e") color = "#f4eee4";
      activeStroke = { id: uid("str"), tool: S.tool, color: color, width: S.inkWidth, points: [pt] };
      redraw();
    });

    canvas.addEventListener("pointermove", function (ev) {
      if (!drawing || S.mode !== "draw") return;
      ev.preventDefault();
      var pt = normPoint(ev);
      if (S.tool === "eraser") {
        eraseNear(pt[0], pt[1]);
        return;
      }
      if (activeStroke) {
        activeStroke.points.push(pt);
        redraw();
      }
    });

    function finishStroke() {
      if (!drawing) return;
      drawing = false;
      if (activeStroke && activeStroke.points.length) {
        pg.strokes = pg.strokes || [];
        pg.strokes.push(activeStroke);
        S.redoByPage[pg.id] = [];
        activeStroke = null;
        redraw();
        touchPage(pg);
        renderToolDock();
      }
    }

    canvas.addEventListener("pointerup", finishStroke);
    canvas.addEventListener("pointercancel", finishStroke);

    if (resizeObserver) resizeObserver.disconnect();
    if (window.ResizeObserver) {
      resizeObserver = new ResizeObserver(function () { syncSize(); });
      resizeObserver.observe(sheet);
    }
    requestAnimationFrame(syncSize);
    canvas._redraw = redraw;
  }

  /* ---------- Render Functions ---------- */
  function render() {
    var root = document.getElementById("bujo");
    var pg = activePage();
    var theme = (pg && pg.theme) || "cream";
    clear(root);

    var shell = h("div", { cls: "bujo-root", "data-theme": theme },
      h("div", { cls: "sb-backdrop" + (S.sidebarOpen ? " open" : ""), on: { click: function () { S.sidebarOpen = false; render(); } } }),
      h("aside", { cls: "bujo-sidebar" + (S.sidebarOpen ? " open" : ""), id: "bj-sidebar" }),
      h("main", { cls: "bujo-main" },
        h("div", { cls: "mobile-topbar" },
          h("button", { cls: "icon-btn", "aria-label": "Open notebook pages", on: { click: function () { S.sidebarOpen = true; render(); } } }, "☰ Pages"),
          h("span", { style: "font-family:var(--bj-font-hand);font-size:24px;font-weight:700" }, "Bullet Journal"),
          h("button", { cls: "icon-btn", on: { click: function () { createFromTemplate("daily"); } } }, "+ New")
        ),
        h("section", { cls: "voice-studio", id: "bj-voice" }),
        h("section", { cls: "tool-dock", id: "bj-dock" }),
        h("div", { id: "bj-sticker-slot", style: "width:100%;max-width:880px" }),
        h("div", { cls: "notebook-stage", id: "bj-stage" })
      )
    );

    root.appendChild(shell);
    renderSidebar();
    renderVoiceStudio();
    renderToolDock();
    renderStickerTray();
    renderPage();
  }

  function renderSidebar() {
    var sb = document.getElementById("bj-sidebar");
    if (!sb) return;
    clear(sb);
    add(sb,
      h("div", { cls: "sb-brand" },
        h("div", { cls: "sb-brand-left" },
          h("img", { cls: "sb-logo", src: "favicon.svg", alt: "" }),
          h("div", null,
            h("div", { cls: "sb-title", text: "Bullet Journal" }),
            h("div", { cls: "sb-sub" }, h("span", { cls: "sync-dot" }), h("span", { cls: "sync-txt", text: "Synced" }))
          )
        ),
        h("button", { cls: "sb-close-mobile", "aria-label": "Close pages", text: "✕", on: { click: function () { S.sidebarOpen = false; render(); } } })
      ),
      h("button", { cls: "sb-new-btn", on: { click: function () { createFromTemplate("daily"); } } }, "✨ New Spread"),
      h("div", { cls: "sb-pages" }, S.pages.map(function (pg) {
        var active = pg.id === S.activeId;
        return h("div", { cls: "sb-page" + (active ? " active" : ""), role: "button", tabindex: "0", on: { click: function () { S.activeId = pg.id; S.selectedStickerId = ""; S.sidebarOpen = false; saveLocal(); render(); } } },
          h("span", { cls: "sb-swatch t-" + (pg.theme || "cream") }),
          h("div", { cls: "sb-page-info" },
            h("div", { cls: "sb-page-title", text: pg.title || "Untitled" }),
            h("div", { cls: "sb-page-meta", text: (pg.date || "") + (pg.strokes && pg.strokes.length ? " · ✏️" : "") })
          ),
          h("button", { cls: "sb-page-del", title: "Delete page", "aria-label": "Delete page", text: "✕", on: { click: function (ev) { ev.stopPropagation(); deletePage(pg.id); } } })
        );
      })),
      h("div", { cls: "sb-footer" },
        h("span", { text: S.pages.length + (S.pages.length === 1 ? " page" : " pages") }),
        h("button", { cls: "pill-toggle", text: "↻ Sync", on: { click: function () { syncNow().then(function () { toast("Notebook synced."); }); } } })
      )
    );
    updateSyncBadge();
  }

  function renderVoiceStudio() {
    var box = document.getElementById("bj-voice");
    if (!box) return;
    clear(box);

    var busy = S.listening || S.recording;
    var micLabel = S.listening ? "⏹ Stop Listening" : S.recording ? "⏹ Stop Recording" : "🎙️ Speak";

    var inp = h("input", {
      id: "bj-prompt",
      cls: "voice-input",
      type: "text",
      value: S.promptText,
      placeholder: "Speak or type… e.g. 'Plan my Sunday: brunch at 11, study bio, gym, plus a water & reading habit tracker'",
      on: {
        input: function (ev) { S.promptText = ev.target.value; },
        keydown: function (ev) { if (ev.key === "Enter") { ev.preventDefault(); runGenerate(); } }
      }
    });

    add(box,
      h("div", { cls: "voice-row" },
        h("button", { cls: "mic-btn" + (busy ? " listening" : ""), type: "button", on: { click: toggleSpeak } }, micLabel),
        h("div", { cls: "voice-input-wrap" },
          inp,
          h("button", { cls: "gen-btn", type: "button", disabled: S.generating, on: { click: runGenerate } }, S.generating ? "✨ Designing…" : "✨ Generate")
        )
      ),
      h("div", { cls: "voice-meta-row" },
        h("div", { cls: "tpl-chips" },
          [
            ["daily", "☀️ Daily"],
            ["weekly", "📅 Weekly"],
            ["habits", "✅ Habits"],
            ["gratitude", "💛 Gratitude"],
            ["braindump", "🧠 Brain Dump"],
            ["blank", "📓 Blank Grid"]
          ].map(function (t) {
            return h("button", { cls: "tpl-chip", type: "button", text: t[1], on: { click: function () { createFromTemplate(t[0]); } } });
          })
        ),
        h("div", { cls: "voice-mode-pills" },
          h("button", { cls: "pill-toggle" + (S.genMode === "new" ? " on" : ""), type: "button", text: "New Page", on: { click: function () { S.genMode = "new"; renderVoiceStudio(); } } }),
          h("button", { cls: "pill-toggle" + (S.genMode === "append" ? " on" : ""), type: "button", text: "+ Add to Page", on: { click: function () { S.genMode = "append"; renderVoiceStudio(); } } })
        )
      )
    );
  }

  function renderToolDock() {
    var dock = document.getElementById("bj-dock");
    if (!dock) return;
    var pg = activePage();
    clear(dock);

    var left = h("div", { cls: "mode-switch", role: "tablist" },
      h("button", { cls: "mode-btn" + (S.mode === "interact" ? " active" : ""), type: "button", on: { click: function () { S.mode = "interact"; applyDrawModeClass(); renderToolDock(); } } }, "✋ Interact"),
      h("button", { cls: "mode-btn" + (S.mode === "draw" ? " active" : ""), type: "button", on: { click: function () { S.mode = "draw"; S.selectedStickerId = ""; applyDrawModeClass(); renderToolDock(); } } }, "✏️ Write / Draw")
    );

    var mid;
    if (S.mode === "draw") {
      var strokes = (pg && pg.strokes) || [];
      var redo = (pg && S.redoByPage[pg.id]) || [];
      mid = h("div", { cls: "dock-group" },
        h("button", { cls: "dock-btn" + (S.tool === "pen" ? " active" : ""), type: "button", text: "🖊️ Pen", on: { click: function () { S.tool = "pen"; renderToolDock(); } } }),
        h("button", { cls: "dock-btn" + (S.tool === "highlighter" ? " active" : ""), type: "button", text: "🖍️ Highlight", on: { click: function () { S.tool = "highlighter"; renderToolDock(); } } }),
        h("button", { cls: "dock-btn" + (S.tool === "eraser" ? " active" : ""), type: "button", text: "🧽 Eraser", on: { click: function () { S.tool = "eraser"; renderToolDock(); } } }),
        h("div", { cls: "ink-colors" }, INK_COLORS.map(function (c) {
          return h("button", {
            cls: "color-dot" + (S.inkColor === c.hex ? " active" : ""),
            type: "button",
            title: c.name,
            "aria-label": c.name,
            style: "background:" + c.hex,
            on: { click: function () { S.inkColor = c.hex; if (S.tool === "eraser") S.tool = "pen"; renderToolDock(); } }
          });
        })),
        [
          [2, "S"],
          [4, "M"],
          [8, "L"]
        ].map(function (w) {
          return h("button", { cls: "dock-btn" + (S.inkWidth === w[0] ? " active" : ""), type: "button", text: w[1], title: "Stroke width " + w[1], on: { click: function () { S.inkWidth = w[0]; renderToolDock(); } } });
        }),
        h("button", { cls: "dock-btn", type: "button", disabled: !strokes.length, title: "Undo stroke", text: "↶", on: { click: undoStroke } }),
        h("button", { cls: "dock-btn", type: "button", disabled: !redo.length, title: "Redo stroke", text: "↷", on: { click: redoStroke } }),
        h("button", { cls: "dock-btn", type: "button", disabled: !strokes.length, text: "Clear Ink", on: { click: clearInk } })
      );
    } else {
      mid = h("div", { cls: "dock-group" },
        h("button", { cls: "dock-btn" + (S.stickerTrayOpen ? " active" : ""), type: "button", text: "✨ Stickers", on: { click: function () { S.stickerTrayOpen = !S.stickerTrayOpen; renderToolDock(); renderStickerTray(); } } }),
        h("div", { cls: "theme-dots", title: "Page theme" }, THEMES.map(function (t) {
          return h("button", {
            cls: "theme-dot" + (pg && pg.theme === t.id ? " active" : ""),
            type: "button",
            title: t.label,
            "aria-label": t.label + " theme",
            style: "background:" + t.dot + ";box-shadow:inset 0 0 0 3px " + t.ring,
            on: { click: function () { if (!pg) return; pg.theme = t.id; touchPage(pg); render(); } }
          });
        }))
      );
    }

    add(dock, left, mid);
  }

  function applyDrawModeClass() {
    var sheet = document.querySelector(".page-sheet");
    if (!sheet) return;
    sheet.classList.toggle("draw-mode", S.mode === "draw");
    var banner = sheet.querySelector(".draw-banner");
    if (banner) banner.hidden = S.mode !== "draw";
  }

  function undoStroke() {
    var pg = activePage();
    if (!pg || !pg.strokes || !pg.strokes.length) return;
    var removed = pg.strokes.pop();
    S.redoByPage[pg.id] = S.redoByPage[pg.id] || [];
    S.redoByPage[pg.id].push(removed);
    touchPage(pg);
    var c = document.querySelector(".ink-canvas");
    if (c && c._redraw) c._redraw();
    renderToolDock();
  }

  function redoStroke() {
    var pg = activePage();
    if (!pg) return;
    var stack = S.redoByPage[pg.id] || [];
    if (!stack.length) return;
    pg.strokes = pg.strokes || [];
    pg.strokes.push(stack.pop());
    touchPage(pg);
    var c = document.querySelector(".ink-canvas");
    if (c && c._redraw) c._redraw();
    renderToolDock();
  }

  function clearInk() {
    var pg = activePage();
    if (!pg || !pg.strokes || !pg.strokes.length) return;
    pg.strokes = [];
    S.redoByPage[pg.id] = [];
    touchPage(pg);
    var c = document.querySelector(".ink-canvas");
    if (c && c._redraw) c._redraw();
    renderToolDock();
    toast("Cleared ink on this page.");
  }

  function renderStickerTray() {
    var slot = document.getElementById("bj-sticker-slot");
    if (!slot) return;
    clear(slot);
    if (!S.stickerTrayOpen) return;
    var pg = activePage();
    var tray = h("div", { cls: "sticker-tray" },
      Object.keys(SVG_DOODLES).map(function (key) {
        return h("button", { cls: "sticker-pick", type: "button", title: "Place " + key + " doodle", html: SVG_DOODLES[key], on: { click: function () { placeSticker("", key); } } });
      }),
      EMOJI_STICKERS.map(function (em) {
        return h("button", { cls: "sticker-pick", type: "button", text: em, on: { click: function () { placeSticker(em, ""); } } });
      })
    );
    slot.appendChild(tray);
  }

  function placeSticker(emoji, svgKey) {
    var pg = activePage();
    if (!pg) return;
    pg.stickers = pg.stickers || [];
    var stk = {
      id: uid("stk"),
      emoji: emoji,
      svgKey: svgKey,
      x: Math.round((0.18 + Math.random() * 0.65) * 100) / 100,
      y: Math.round((0.12 + Math.random() * 0.35) * 100) / 100,
      rot: Math.round((Math.random() - 0.5) * 24),
      scale: 1
    };
    pg.stickers.push(stk);
    S.selectedStickerId = stk.id;
    touchPage(pg);
    renderStickersLayer();
    toast("Sticker placed — drag it anywhere!");
  }

  /* ---------- Render Notebook Dot-Grid Page ---------- */
  function fitTitleArea(el) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = (el.scrollHeight + 2) + "px";
  }
  function fitTitleAreas() {
    document.querySelectorAll(".page-title-input, .page-subtitle-input").forEach(fitTitleArea);
  }

  function renderPage() {
    var stage = document.getElementById("bj-stage");
    if (!stage) return;
    var pg = activePage();
    clear(stage);
    if (!pg) return;

    var sheet = h("article", { cls: "page-sheet" + (S.mode === "draw" ? " draw-mode" : "") });

    // Header
    var header = h("header", { cls: "page-header" },
      h("div", { cls: "page-header-top" },
        h("div", { cls: "washi w-" + (pg.washiColor || "coral") + " date-tape" },
          "📅",
          h("input", {
            cls: "date-input",
            type: "date",
            value: pg.date || todayIso(),
            "aria-label": "Spread date",
            on: { change: function (ev) { pg.date = ev.target.value; touchPage(pg); renderSidebar(); } }
          })
        ),
        h("button", {
          cls: "pill-toggle",
          type: "button",
          text: "🎀 Change Washi",
          on: {
            click: function () {
              var idx = WASHIS.indexOf(pg.washiColor || "coral");
              pg.washiColor = WASHIS[(idx + 1) % WASHIS.length];
              touchPage(pg);
              renderPage();
            }
          }
        })
      ),
      h("textarea", {
        cls: "page-title-input",
        rows: "1",
        spellcheck: "false",
        value: pg.title || "",
        placeholder: "Spread Title…",
        "aria-label": "Spread title",
        on: {
          input: function (ev) { pg.title = ev.target.value.replace(/\s*\n\s*/g, " "); fitTitleArea(ev.target); touchPage(pg); renderSidebar(); },
          keydown: function (ev) { if (ev.key === "Enter") ev.preventDefault(); }
        }
      }),
      h("textarea", {
        cls: "page-subtitle-input",
        rows: "1",
        spellcheck: "false",
        value: pg.subtitle || "",
        placeholder: "Add a fun tagline or focus for this spread…",
        "aria-label": "Spread subtitle",
        on: {
          input: function (ev) { pg.subtitle = ev.target.value.replace(/\s*\n\s*/g, " "); fitTitleArea(ev.target); touchPage(pg); },
          keydown: function (ev) { if (ev.key === "Enter") ev.preventDefault(); }
        }
      }),
      h("div", { cls: "mood-energy-bar" },
        h("div", { cls: "mood-picker" }, MOODS.map(function (m) {
          return h("button", {
            cls: "mood-pill" + (pg.mood === m.id ? " active" : ""),
            type: "button",
            on: { click: function () { pg.mood = pg.mood === m.id ? "" : m.id; touchPage(pg); renderPage(); } }
          }, m.emoji + " " + m.label);
        })),
        h("div", { cls: "energy-picker" },
          h("span", { text: "Energy:" }),
          [1, 2, 3, 4, 5].map(function (n) {
            return h("button", {
              cls: "energy-star" + ((pg.energy || 0) >= n ? " on" : ""),
              type: "button",
              "aria-label": "Energy " + n + " of 5",
              text: "⚡",
              on: { click: function () { pg.energy = pg.energy === n ? 0 : n; touchPage(pg); renderPage(); } }
            });
          })
        )
      )
    );

    // Sections Grid
    var grid = h("div", { cls: "sections-grid" },
      (pg.sections || []).map(function (sec) { return renderSection(pg, sec); })
    );

    // Add Section Bar
    var addBar = h("div", { cls: "add-sec-bar" },
      h("span", { cls: "add-sec-label", text: "+ Add block:" }),
      [
        ["tasks", "• Tasks"],
        ["habits", "✅ Habit Grid"],
        ["schedule", "🕒 Schedule"],
        ["gratitude", "💛 Gratitude"],
        ["notes", "📝 Notes"]
      ].map(function (b) {
        return h("button", { cls: "tpl-chip", type: "button", text: b[1], on: { click: function () { addSectionToPage(b[0]); } } });
      })
    );

    // Stickers Layer + Ink Canvas Overlay
    var stickersLayer = h("div", { cls: "stickers-layer", id: "bj-stickers-layer" });
    var drawBanner = h("div", { cls: "draw-banner", hidden: S.mode !== "draw", text: "✏️ Write Mode — draw anywhere on the page" });
    var canvas = h("canvas", { cls: "ink-canvas" });

    add(sheet, header, grid, addBar, stickersLayer, drawBanner, canvas);
    stage.appendChild(sheet);

    renderStickersLayer();
    setupCanvas(canvas, sheet, pg);
    fitTitleAreas();
    requestAnimationFrame(fitTitleAreas);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitleAreas);
  }

  function renderSection(pg, sec) {
    var wide = sec.type === "habits" || (sec.type === "notes" && (pg.sections || []).length % 2 === 1);
    var card = h("section", { cls: "bj-sec" + (wide ? " wide" : "") });

    var head = h("div", { cls: "sec-head" },
      h("div", { cls: "washi w-" + (sec.washi || "coral") },
        h("input", {
          cls: "sec-title-input",
          type: "text",
          value: sec.title || "",
          "aria-label": "Section title",
          on: { input: function (ev) { sec.title = ev.target.value; touchPage(pg); } }
        })
      ),
      h("button", {
        cls: "sec-del",
        type: "button",
        title: "Remove section",
        "aria-label": "Remove section",
        text: "✕",
        on: {
          click: function () {
            pg.sections = pg.sections.filter(function (s) { return s.id !== sec.id; });
            touchPage(pg);
            renderPage();
          }
        }
      })
    );
    card.appendChild(head);

    if (sec.type === "tasks") {
      var list = h("div", { cls: "task-list" }, (sec.items || []).map(function (it) {
        return h("div", { cls: "task-row" + (it.signifier === "done" ? " done" : "") },
          h("button", {
            cls: "sig-btn sig-" + (it.signifier || "task"),
            type: "button",
            title: SIG_TITLE[it.signifier || "task"],
            text: SIG_GLYPH[it.signifier || "task"] || "•",
            on: {
              click: function () {
                var idx = SIG_ORDER.indexOf(it.signifier || "task");
                it.signifier = SIG_ORDER[(idx + 1) % SIG_ORDER.length];
                touchPage(pg);
                renderPage();
              }
            }
          }),
          h("input", {
            cls: "task-input",
            type: "text",
            value: it.text || "",
            on: { input: function (ev) { it.text = ev.target.value; touchPage(pg); } }
          }),
          h("button", {
            cls: "row-del",
            type: "button",
            "aria-label": "Delete task",
            text: "✕",
            on: { click: function () { sec.items = sec.items.filter(function (x) { return x.id !== it.id; }); touchPage(pg); renderPage(); } }
          })
        );
      }));

      var newInp = h("input", { type: "text", placeholder: "Add task, event, or note…" });
      var addTask = function () {
        var t = newInp.value.trim();
        if (!t) return;
        sec.items = sec.items || [];
        sec.items.push({ id: uid("it"), signifier: "task", text: t });
        touchPage(pg);
        renderPage();
      };
      newInp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); addTask(); } });

      add(card,
        list,
        h("div", { cls: "inline-add" }, newInp, h("button", { cls: "mini-add-btn", type: "button", text: "+ Add", on: { click: addTask } })),
        h("div", { cls: "sig-legend", text: "Tap bullet: • task  × done  > migrated  ○ event  — note" })
      );
    } else if (sec.type === "habits") {
      var days = sec.days && sec.days.length ? sec.days : ["M", "T", "W", "T", "F", "S", "S"];
      var thead = h("thead", null, h("tr", null,
        h("th", { text: "Habit" }),
        days.map(function (d) { return h("th", { text: d }); }),
        h("th", { text: "" }),
        h("th", { text: "" })
      ));
      var tbody = h("tbody", null, (sec.habits || []).map(function (hb) {
        var doneCount = (hb.checks || []).filter(Boolean).length;
        return h("tr", { cls: "habit-row" },
          h("td", null, h("input", {
            cls: "habit-name-input",
            type: "text",
            value: hb.name || "",
            on: { input: function (ev) { hb.name = ev.target.value; touchPage(pg); } }
          })),
          days.map(function (_, di) {
            var on = Boolean(hb.checks && hb.checks[di]);
            return h("td", null, h("button", {
              cls: "habit-sq" + (on ? " on" : ""),
              type: "button",
              "aria-pressed": on ? "true" : "false",
              style: on ? ("background:" + (hb.color || "#6eb898")) : "",
              text: on ? "✓" : "",
              on: {
                click: function () {
                  hb.checks = hb.checks || days.map(function () { return false; });
                  hb.checks[di] = !hb.checks[di];
                  touchPage(pg);
                  renderPage();
                }
              }
            }));
          }),
          h("td", { cls: "habit-streak", text: doneCount + "/" + days.length }),
          h("td", null, h("button", {
            cls: "row-del",
            type: "button",
            "aria-label": "Delete habit",
            text: "✕",
            on: { click: function () { sec.habits = sec.habits.filter(function (x) { return x.id !== hb.id; }); touchPage(pg); renderPage(); } }
          }))
        );
      }));

      var hbInp = h("input", { type: "text", placeholder: "Add a new habit…" });
      var addHabit = function () {
        var name = hbInp.value.trim();
        if (!name) return;
        var palette = ["#6eb898", "#f4a582", "#b39ddb", "#7ab8f5", "#f6c967", "#f29cb8"];
        sec.habits = sec.habits || [];
        sec.habits.push({ id: uid("hb"), name: name, color: palette[sec.habits.length % palette.length], checks: days.map(function () { return false; }) });
        touchPage(pg);
        renderPage();
      };
      hbInp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); addHabit(); } });

      add(card,
        h("div", { style: "overflow-x:auto" }, h("table", { cls: "habit-table" }, thead, tbody)),
        h("div", { cls: "inline-add" }, hbInp, h("button", { cls: "mini-add-btn", type: "button", text: "+ Habit", on: { click: addHabit } }))
      );
    } else if (sec.type === "schedule") {
      var sList = h("div", { cls: "sched-list" }, (sec.blocks || []).map(function (bl) {
        return h("div", { cls: "sched-row" },
          h("input", { cls: "sched-time", type: "text", value: bl.time || "", placeholder: "9:00 AM", on: { input: function (ev) { bl.time = ev.target.value; touchPage(pg); } } }),
          h("input", { cls: "sched-text", type: "text", value: bl.text || "", placeholder: "Activity…", on: { input: function (ev) { bl.text = ev.target.value; touchPage(pg); } } }),
          h("button", { cls: "row-del", type: "button", "aria-label": "Delete block", text: "✕", on: { click: function () { sec.blocks = sec.blocks.filter(function (x) { return x.id !== bl.id; }); touchPage(pg); renderPage(); } } })
        );
      }));
      var tInp = h("input", { type: "text", placeholder: "Time (e.g. 2:00 PM)", style: "max-width:120px" });
      var aInp = h("input", { type: "text", placeholder: "What's happening?" });
      var addBlock = function () {
        var tm = tInp.value.trim(), tx = aInp.value.trim();
        if (!tm && !tx) return;
        sec.blocks = sec.blocks || [];
        sec.blocks.push({ id: uid("bl"), time: tm || "Next", text: tx });
        touchPage(pg);
        renderPage();
      };
      aInp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); addBlock(); } });
      add(card, sList, h("div", { cls: "inline-add" }, tInp, aInp, h("button", { cls: "mini-add-btn", type: "button", text: "+ Block", on: { click: addBlock } })));
    } else if (sec.type === "gratitude") {
      var gList = h("div", { cls: "grat-list" }, (sec.items || []).map(function (it) {
        return h("div", { cls: "grat-row" },
          h("span", { cls: "grat-heart", text: "💛" }),
          h("input", { cls: "task-input", type: "text", value: it.text || "", on: { input: function (ev) { it.text = ev.target.value; touchPage(pg); } } }),
          h("button", { cls: "row-del", type: "button", "aria-label": "Delete entry", text: "✕", on: { click: function () { sec.items = sec.items.filter(function (x) { return x.id !== it.id; }); touchPage(pg); renderPage(); } } })
        );
      }));
      var gInp = h("input", { type: "text", placeholder: "Something good today…" });
      var addGrat = function () {
        var tx = gInp.value.trim();
        if (!tx) return;
        sec.items = sec.items || [];
        sec.items.push({ id: uid("gr"), text: tx });
        touchPage(pg);
        renderPage();
      };
      gInp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); addGrat(); } });
      add(card, gList, h("div", { cls: "inline-add" }, gInp, h("button", { cls: "mini-add-btn", type: "button", text: "+ Add", on: { click: addGrat } })));
    } else {
      add(card, h("textarea", {
        cls: "notes-area",
        placeholder: "Write freely on the dot grid…",
        value: sec.text || "",
        on: { input: function (ev) { sec.text = ev.target.value; touchPage(pg); } }
      }));
    }

    return card;
  }

  /* ---------- Draggable Stickers Layer ---------- */
  function renderStickersLayer() {
    var layer = document.getElementById("bj-stickers-layer");
    var pg = activePage();
    if (!layer || !pg) return;
    clear(layer);

    (pg.stickers || []).forEach(function (stk) {
      var selected = S.selectedStickerId === stk.id;
      var node = h("div", {
        cls: "bj-sticker" + (selected ? " selected" : ""),
        style: "left:" + (stk.x * 100) + "%;top:" + (stk.y * 100) + "%;transform:translate(-50%,-50%) rotate(" + (stk.rot || 0) + "deg) scale(" + (stk.scale || 1) + ")"
      });

      if (stk.svgKey && SVG_DOODLES[stk.svgKey]) {
        node.innerHTML = SVG_DOODLES[stk.svgKey];
      } else {
        node.textContent = stk.emoji || "✨";
      }

      if (selected) {
        var ctrls = h("div", { cls: "sticker-controls", on: { pointerdown: function (ev) { ev.stopPropagation(); } } },
          h("button", { type: "button", title: "Rotate", text: "↻", on: { click: function (ev) { ev.stopPropagation(); stk.rot = ((stk.rot || 0) + 15) % 360; touchPage(pg); renderStickersLayer(); } } }),
          h("button", { type: "button", title: "Delete sticker", text: "✕", on: { click: function (ev) { ev.stopPropagation(); pg.stickers = pg.stickers.filter(function (x) { return x.id !== stk.id; }); S.selectedStickerId = ""; touchPage(pg); renderStickersLayer(); } } })
        );
        node.appendChild(ctrls);
      }

      node.addEventListener("pointerdown", function (ev) {
        if (S.mode === "draw") return;
        ev.stopPropagation();
        S.selectedStickerId = stk.id;
        var moved = false;
        var rect = layer.getBoundingClientRect();
        try { node.setPointerCapture(ev.pointerId); } catch (e) {}

        function onMove(me) {
          moved = true;
          var nx = (me.clientX - rect.left) / Math.max(1, rect.width);
          var ny = (me.clientY - rect.top) / Math.max(1, rect.height);
          stk.x = Math.round(Math.min(0.96, Math.max(0.04, nx)) * 1000) / 1000;
          stk.y = Math.round(Math.min(0.96, Math.max(0.04, ny)) * 1000) / 1000;
          node.style.left = (stk.x * 100) + "%";
          node.style.top = (stk.y * 100) + "%";
        }
        function onUp() {
          node.removeEventListener("pointermove", onMove);
          node.removeEventListener("pointerup", onUp);
          node.removeEventListener("pointercancel", onUp);
          if (moved) touchPage(pg);
          renderStickersLayer();
        }
        node.addEventListener("pointermove", onMove);
        node.addEventListener("pointerup", onUp);
        node.addEventListener("pointercancel", onUp);
      });

      layer.appendChild(node);
    });
  }

  /* ---------- Boot ---------- */
  function start() {
    var root = document.getElementById("bujo");
    if (root) root.hidden = false;

    if (!loadLocal() || !S.pages.length) {
      var w = makeWelcomePage();
      S.pages = [w];
      S.activeId = w.id;
      saveLocal();
    }

    if (collapseLegacyWelcomes()) saveLocal();
    render();

    // Fetch latest from server and merge cleanly
    syncNow().then(function () { render(); });

    window.addEventListener("online", function () { syncNow(); });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") syncNow();
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (window.WdGate && typeof WdGate.open === "function") {
      WdGate.open({
        title: "Bullet Journal",
        kicker: "private",
        onReady: function (ctx) {
          if (window.WdApi) WdApi.setSecret(ctx.secret);
          start();
        }
      });
    } else {
      start();
    }
  });
})();
