/* Bullet Journal (/bujo/) — Cookbook-style open-book bullet journal for iPhone Duo, iPad & Phone.
   Unlocks with /private/gate.js (WdGate) and syncs with https://wd-bujo.wtdaisey.workers.dev. */
(function () {
  "use strict";

  var ENDPOINT = "https://wd-bujo.wtdaisey.workers.dev";
  var STORAGE_KEY = "wd-bujo-state-v1";
  var LAYOUT_KEY = "wd-bujo-layout-v1";
  var WELCOME_ID = "pg_welcome";

  var THEMES = [
    { id: "cream", label: "Warm Cream", dot: "#fbf7ee" },
    { id: "matcha", label: "Pastel Matcha", dot: "#eff6e8" },
    { id: "lavender", label: "Lavender Grid", dot: "#f4eefb" },
    { id: "kraft", label: "Kraft Paper", dot: "#e5d2b5" },
    { id: "peach", label: "Soft Peach", dot: "#fdf0e7" },
    { id: "midnight", label: "Dark Ink", dot: "#1e1d28" }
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
  var SIG_TITLE = {
    task: "Task (tap to mark done)",
    done: "Done (tap to migrate)",
    migrated: "Migrated (tap for event)",
    event: "Event (tap for note)",
    note: "Note (tap for task)"
  };

  var INK_COLORS = [
    { hex: "#2a211a", name: "Charcoal Ink" },
    { hex: "#6f4e37", name: "Espresso" },
    { hex: "#d46248", name: "Terracotta" },
    { hex: "#4b8f6b", name: "Sage" },
    { hex: "#4b8fd9", name: "Sky Blue" },
    { hex: "#8b6cc1", name: "Lavender" },
    { hex: "#e8a930", name: "Sunshine" },
    { hex: "#d86497", name: "Rose" }
  ];

  var SVG_DOODLES = {
    sparkle: '<svg viewBox="0 0 64 64"><path d="M32 4 L37 25 L58 32 L37 39 L32 60 L27 39 L6 32 L27 25 Z" fill="#f6c967" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><circle cx="52" cy="14" r="3.5" fill="#e06d53"/><circle cx="13" cy="50" r="2.8" fill="#6eb898"/></svg>',
    coffee: '<svg viewBox="0 0 64 64"><path d="M14 24 H44 V42 C44 50 38 55 29 55 C20 55 14 50 14 42 Z" fill="#f4a582" stroke="#2c241e" stroke-width="2.5"/><path d="M44 28 H50 C54 28 56 31 56 35 C56 39 54 42 50 42 H44" fill="none" stroke="#2c241e" stroke-width="2.5"/><path d="M22 18 C22 13 26 13 26 8 M32 18 C32 13 36 13 36 8" fill="none" stroke="#76675a" stroke-width="2.5" stroke-linecap="round"/></svg>',
    plant: '<svg viewBox="0 0 64 64"><path d="M22 40 H42 L39 56 H25 Z" fill="#e06d53" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><path d="M32 40 V18" stroke="#2c241e" stroke-width="2.5" stroke-linecap="round"/><path d="M32 30 C20 30 14 22 16 14 C24 14 31 20 32 30 Z" fill="#7ec8a4" stroke="#2c241e" stroke-width="2.3"/><path d="M32 25 C44 25 50 17 48 9 C40 9 33 15 32 25 Z" fill="#9cd8b8" stroke="#2c241e" stroke-width="2.3"/></svg>',
    sun: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="14" fill="#fbd570" stroke="#2c241e" stroke-width="2.5"/><g stroke="#e89b54" stroke-width="3" stroke-linecap="round"><line x1="32" y1="6" x2="32" y2="12"/><line x1="32" y1="52" x2="32" y2="58"/><line x1="6" y1="32" x2="12" y2="32"/><line x1="52" y1="32" x2="58" y2="32"/><line x1="14" y1="14" x2="18" y2="18"/><line x1="46" y1="46" x2="50" y2="50"/><line x1="50" y1="14" x2="46" y2="18"/><line x1="18" y1="46" x2="14" y2="50"/></g></svg>',
    heart: '<svg viewBox="0 0 64 64"><path d="M32 54 C14 42 8 31 8 22 C8 14 14 9 21 9 C26 9 30 12 32 16 C34 12 38 9 43 9 C50 9 56 14 56 22 C56 31 50 42 32 54 Z" fill="#f29cb8" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/></svg>',
    star: '<svg viewBox="0 0 64 64"><polygon points="32,6 39,23 58,25 44,37 48,56 32,46 16,56 20,37 6,25 25,23" fill="#ffe07d" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/></svg>',
    book: '<svg viewBox="0 0 64 64"><path d="M10 16 C18 14 26 16 32 20 C38 16 46 14 54 16 V48 C46 46 38 48 32 52 C26 48 18 46 10 48 Z" fill="#d8c8f2" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><line x1="32" y1="20" x2="32" y2="52" stroke="#2c241e" stroke-width="2.2"/></svg>',
    moon: '<svg viewBox="0 0 64 64"><path d="M40 12 C27 14 18 25 20 38 C22 49 32 56 44 54 C35 50 30 40 32 29 C33 21 37 16 40 12 Z" fill="#c8d8f8" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/></svg>'
  };

  var EMOJI_STICKERS = ["✨", "🌿", "☕", "🎯", "🔥", "⭐", "🌸", "📚", "🏃", "💡", "🎵", "💛", "🗓️", "🌈", "📌", "🎉"];

  var VOICE_EXAMPLES = [
    "Daily log with top 3 priorities, a morning gym block, and gratitude",
    "Weekly spread for classes, workouts, reading, and weekend plans",
    "Trip packing checklist and itinerary notes",
    "Habit tracker for hydration, coding, and sleep"
  ];

  /* ---------- Utilities ---------- */
  function uid(prefix) {
    return (prefix || "id") + "_" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }
  function todayIso() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }
  function preview() {
    var host = location.hostname;
    return (host === "localhost" || host === "127.0.0.1") && new URLSearchParams(location.search).get("preview") === "1";
  }
  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === undefined || v === null || v === false) return;
        if (k === "cls") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k === "html") el.innerHTML = v;
        else if (k === "style") el.setAttribute("style", v);
        else if (k === "on") {
          Object.keys(v).forEach(function (ev) { el.addEventListener(ev, v[ev]); });
        } else if (k === "value" || k === "checked" || k === "disabled" || k === "rows" || k === "placeholder" || k === "title" || k === "type") {
          el[k] = v;
        } else {
          el.setAttribute(k, String(v));
        }
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === undefined || child === null || child === false) continue;
      if (Array.isArray(child)) {
        child.forEach(function (c) {
          if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
        });
      } else {
        el.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
      }
    }
    return el;
  }

  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("bujo-toast") || document.getElementById("app-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
  }

  function autoResize(ta) {
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.max(24, ta.scrollHeight) + "px";
  }

  /* ---------- Extensible Page Template Registry ----------
     Adding Warren's custom page ideas is just adding an entry here! */
  var RAINBOW_COLORS = ["#d4503a", "#e68a2e", "#d6a91e", "#4b8f6b", "#3c7ab8", "#7e5eb5", "#c95a8f"];
  var MONTH_NAMES = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];

  function makeMonthlyCalSection(year, monthIdx) {
    var d = new Date();
    var y = year || d.getFullYear();
    var m = typeof monthIdx === "number" ? monthIdx : d.getMonth();
    return {
      id: uid("sec"),
      type: "monthly-cal",
      title: MONTH_NAMES[m] + " " + y,
      year: y,
      month: m,
      bannerText: MONTH_NAMES[m] + "!",
      washi: "coral",
      days: {} // { "1": { note: "", state: "" | "x" | "yay" } }
    };
  }

  function makeOneLineDaySection() {
    var entries = {};
    for (var i = 1; i <= 31; i++) entries[String(i)] = "";
    return {
      id: uid("sec"),
      type: "one-line-day",
      title: "One Line a Day",
      washi: "sunshine",
      entries: entries
    };
  }

  function makeMiniHabitsSection() {
    return {
      id: uid("sec"),
      type: "mini-habits",
      title: "HABITS",
      washi: "mint",
      habits: [
        { id: uid("mh"), name: "Hydrate", marks: {} },
        { id: uid("mh"), name: "Workout", marks: {} },
        { id: uid("mh"), name: "Read 20m", marks: {} },
        { id: uid("mh"), name: "No Late Scroll", marks: {} },
        { id: uid("mh"), name: "Journal", marks: {} },
        { id: uid("mh"), name: "Sleep on Time", marks: {} }
      ]
    };
  }

  function makeHorizHabitsSection() {
    return {
      id: uid("sec"),
      type: "horiz-habits",
      title: "Monthly Habit Grid",
      washi: "sky",
      habits: [
        { id: uid("hh"), name: "Water", color: "#f6c8b6", marks: {} },
        { id: uid("hh"), name: "Workout", color: "#f9df9b", marks: {} },
        { id: uid("hh"), name: "Read", color: "#bce3cb", marks: {} },
        { id: uid("hh"), name: "Sleep 8h", color: "#bcdaf5", marks: {} },
        { id: uid("hh"), name: "Journal", color: "#d9c6f2", marks: {} }
      ]
    };
  }

  function makeWeeklyDayBox(dayName) {
    return {
      id: uid("sec"),
      type: "weekly-day",
      title: dayName,
      notes: "",
      checks: [
        { id: uid("wc"), text: "", done: false },
        { id: uid("wc"), text: "", done: false },
        { id: uid("wc"), text: "", done: false }
      ]
    };
  }

  var PAGE_TEMPLATES = [
    {
      id: "monthly-cal",
      name: "Monthly Calendar",
      icon: "🗓️",
      tag: "Iconic",
      desc: "Sun–Sat dot-grid, golden X cross-offs, vertical rainbow month banner & washi.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        var d = new Date();
        return [{
          id: uid("pg"),
          title: MONTH_NAMES[d.getMonth()] + " Calendar",
          subtitle: "Tap a day number to cycle Golden X cross-off or YAY highlight",
          date: todayIso(),
          theme: "cream",
          washiColor: "coral",
          mood: "happy",
          energy: 4,
          sections: [makeMonthlyCalSection(d.getFullYear(), d.getMonth())],
          stickers: [],
          strokes: [],
          createdAt: now,
          updatedAt: now
        }];
      }
    },
    {
      id: "monthly-tracker-spread",
      name: "One Line + Habits",
      icon: "📖",
      tag: "2-Page Spread",
      desc: "Left: One Line a Day (1–31). Right: Mini-Calendar HABITS (✓ Good / ✕ Bad).",
      isSpread: true,
      build: function () {
        var now = Date.now();
        var d = todayIso();
        var left = {
          id: uid("pg"), title: "One Line a Day", subtitle: "One memory or highlight for each day of the month", date: d,
          theme: "cream", washiColor: "sunshine", mood: "calm", energy: 4,
          sections: [makeOneLineDaySection()],
          stickers: [], strokes: [], createdAt: now + 1, updatedAt: now + 1
        };
        var right = {
          id: uid("pg"), title: "Monthly Habits", subtitle: "Tap any day to cycle ✓ Good or ✕ Bad", date: d,
          theme: "cream", washiColor: "mint", mood: "focused", energy: 4,
          sections: [makeMiniHabitsSection()],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        };
        return [left, right];
      }
    },
    {
      id: "weekly-spread",
      name: "Weekly + Brain Dump",
      icon: "📅",
      tag: "2-Page Spread",
      desc: "Left: Sun–Wed day tabs + checklists. Right: Thu–Sat + Brain Dump box.",
      isSpread: true,
      build: function () {
        var now = Date.now();
        var d = todayIso();
        var left = {
          id: uid("pg"), title: "This Week (Sun–Wed)", subtitle: "Day notes on the left, quick checklists on the right", date: d,
          theme: "cream", washiColor: "sky", mood: "focused", energy: 4,
          sections: [makeWeeklyDayBox("SUN"), makeWeeklyDayBox("MON"), makeWeeklyDayBox("TUE"), makeWeeklyDayBox("WED")],
          stickers: [], strokes: [], createdAt: now + 1, updatedAt: now + 1
        };
        var right = {
          id: uid("pg"), title: "This Week (Thu–Sat)", subtitle: "Finish strong + capture open thoughts below", date: d,
          theme: "cream", washiColor: "mint", mood: "energized", energy: 4,
          sections: [
            makeWeeklyDayBox("THU"),
            makeWeeklyDayBox("FRI"),
            makeWeeklyDayBox("SAT"),
            { id: uid("sec"), type: "notes", title: "Brain Dump", washi: "lilac", text: "" }
          ],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        };
        return [left, right];
      }
    },
    {
      id: "mini-habits",
      name: "Mini-Calendar Habits",
      icon: "☑️",
      tag: "3×5 Grid",
      desc: "Colorful HABITS header + mini monthly calendars with ✓ Good & ✕ Bad taps.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Habit Tracker", subtitle: "Tap any day number: empty → ✓ Good → ✕ Bad", date: todayIso(),
          theme: "cream", washiColor: "mint", mood: "focused", energy: 4,
          sections: [makeMiniHabitsSection()],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "horiz-habits",
      name: "Horizontal Habit Grid",
      icon: "🌈",
      tag: "1–31 Grid",
      desc: "Rainbow habit rows with 1–22 top grid & 23–31 bottom grid + tappable X marks.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Horizontal Habit Grid", subtitle: "Tap any day cell to mark an X", date: todayIso(),
          theme: "cream", washiColor: "sky", mood: "energized", energy: 4,
          sections: [makeHorizHabitsSection()],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "one-line-day",
      name: "One Line a Day",
      icon: "✍️",
      tag: "1–31 Lines",
      desc: "Numbered 1–31 alternating colored left boxes + clean ruled daily lines.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "One Line a Day", subtitle: "Capture one line for every day of the month", date: todayIso(),
          theme: "cream", washiColor: "sunshine", mood: "calm", energy: 4,
          sections: [makeOneLineDaySection()],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "wishlist",
      name: "Wish List / To Get",
      icon: "🛍️",
      tag: "Auto-Sum",
      desc: "Dark-header table: ✓ | Category | Name of Item | Price with live total.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Things to Get", subtitle: "Wish list & gear tracker with automatic total", date: todayIso(),
          theme: "cream", washiColor: "coral", mood: "happy", energy: 4,
          sections: [{
            id: uid("sec"),
            type: "wishlist",
            title: "Wish List",
            washi: "coral",
            rows: [
              { id: uid("wl"), done: false, category: "Desk", item: "Fine-liner pen set", price: "14.99" },
              { id: uid("wl"), done: false, category: "Tech", item: "USB-C braided cable", price: "19.00" }
            ]
          }],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "routine",
      name: "Daily Routine",
      icon: "⏰",
      tag: "Schedule",
      desc: "Ruled 2-column Time | Action table with reorderable rows.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Daily Routine", subtitle: "Anchor your day with clean time blocks", date: todayIso(),
          theme: "cream", washiColor: "sky", mood: "focused", energy: 4,
          sections: [{
            id: uid("sec"),
            type: "routine",
            title: "Routine",
            washi: "sky",
            rows: [
              { id: uid("rt"), time: "7:00 AM", action: "Wake up, hydrate & stretch" },
              { id: uid("rt"), time: "8:00 AM", action: "Breakfast & review bullet journal" },
              { id: uid("rt"), time: "9:00 AM", action: "Deep work block" },
              { id: uid("rt"), time: "5:30 PM", action: "Workout / walk" },
              { id: uid("rt"), time: "10:30 PM", action: "Wind down & one line a day" }
            ]
          }],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "goals-actions",
      name: "Goals & Actions",
      icon: "🎯",
      tag: "2-Col Split",
      desc: "Clean center vertical split with Goals on the left & Actions on the right.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Goals & Actions", subtitle: "Pair every big goal with a concrete next action", date: todayIso(),
          theme: "cream", washiColor: "mint", mood: "energized", energy: 5,
          sections: [{
            id: uid("sec"),
            type: "goals-actions",
            title: "Goals & Actions",
            washi: "mint",
            rows: [
              { id: uid("ga"), goal: "Read 12 books this year", action: "Read 20 min before bed", done: false },
              { id: uid("ga"), goal: "Stay consistent at the gym", action: "Schedule Mon/Wed/Fri sessions", done: false },
              { id: uid("ga"), goal: "", action: "", done: false }
            ]
          }],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "numbered-list",
      name: "Book / Numbered List",
      icon: "📚",
      tag: "Collection",
      desc: "Narrow numbered left column (1, 2, 3…) + ruled lines for Books or Bucket Lists.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Book List", subtitle: "Books to read, facts, or bucket list ideas", date: todayIso(),
          theme: "cream", washiColor: "lilac", mood: "calm", energy: 4,
          sections: [{
            id: uid("sec"),
            type: "numbered-list",
            title: "Reading List",
            washi: "lilac",
            items: [
              { id: uid("nl"), text: "", done: false },
              { id: uid("nl"), text: "", done: false },
              { id: uid("nl"), text: "", done: false },
              { id: uid("nl"), text: "", done: false },
              { id: uid("nl"), text: "", done: false }
            ]
          }],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "music-list",
      name: "Music List",
      icon: "🎵",
      tag: "Song | Artist",
      desc: "Brush-script Music header + 2-column ruled Song | Artist table.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Music", subtitle: "Favorite tracks & discoveries", date: todayIso(),
          theme: "cream", washiColor: "rose", mood: "happy", energy: 4,
          sections: [{
            id: uid("sec"),
            type: "music-list",
            title: "Music",
            washi: "rose",
            rows: [
              { id: uid("ms"), song: "", artist: "" },
              { id: uid("ms"), song: "", artist: "" },
              { id: uid("ms"), song: "", artist: "" },
              { id: uid("ms"), song: "", artist: "" }
            ]
          }],
          stickers: [], strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "quotes-wall",
      name: "Quotes Wall",
      icon: "💬",
      tag: "Colorful",
      desc: "Brush-script Quotes header + colorful quote cards & freehand doodle canvas.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Quotes", subtitle: "Lines worth keeping — or switch to Write mode to hand-letter!", date: todayIso(),
          theme: "cream", washiColor: "sunshine", mood: "happy", energy: 4,
          sections: [{
            id: uid("sec"),
            type: "quotes-wall",
            title: "Quotes",
            washi: "sunshine",
            quotes: [
              { id: uid("qt"), text: "Small steps every day add up to big results.", author: "", color: "#d46248" },
              { id: uid("qt"), text: "Stay curious, stay kind.", author: "", color: "#3c7ab8" }
            ]
          }],
          stickers: [{ id: uid("stk"), emoji: "", svgKey: "sparkle", x: 0.9, y: 0.09, rot: 10, scale: 1 }],
          strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "daily",
      name: "Daily Log",
      icon: "☀️",
      tag: "Classic",
      desc: "Top priorities, time blocks & gratitude.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Daily Log", subtitle: "One joyful step at a time", date: todayIso(),
          theme: "cream", washiColor: "coral", mood: "focused", energy: 4,
          sections: [
            { id: uid("sec"), type: "tasks", title: "Top Priorities", washi: "coral", items: [
              { id: uid("it"), signifier: "task", text: "Most important thing today" },
              { id: uid("it"), signifier: "task", text: "Second priority" }
            ]},
            { id: uid("sec"), type: "schedule", title: "Time Blocks", washi: "sky", blocks: [
              { id: uid("bl"), time: "9:00 AM", text: "Morning kickoff" },
              { id: uid("bl"), time: "12:30 PM", text: "Lunch & reset" }
            ]},
            { id: uid("sec"), type: "gratitude", title: "Gratitude & Wins", washi: "sunshine", items: [
              { id: uid("gr"), text: "Something I'm looking forward to today" }
            ]}
          ],
          stickers: [{ id: uid("stk"), emoji: "", svgKey: "sun", x: 0.9, y: 0.09, rot: 8, scale: 1 }],
          strokes: [], createdAt: now, updatedAt: now
        }];
      }
    },
    {
      id: "blank",
      name: "Blank Dot-Grid / Sketch",
      icon: "✒️",
      tag: "Apple Pencil",
      desc: "Open dot-grid paper with patterned washi for room layouts, sketches & lettering.",
      isSpread: false,
      build: function () {
        var now = Date.now();
        return [{
          id: uid("pg"), title: "Dot-Grid Sketch", subtitle: "Switch to Write mode for Apple Pencil sketching & room layouts", date: todayIso(),
          theme: "cream", washiColor: "sky", mood: "calm", energy: 4,
          sections: [],
          stickers: [],
          strokes: [],
          bottomWashi: true,
          createdAt: now, updatedAt: now
        }];
      }
    }
  ];

  function makeWelcomePage() {
    var now = Date.now();
    return {
      id: WELCOME_ID,
      title: "Welcome to Your Bullet Journal",
      subtitle: "Flip through pages like your Cookbook, speak to generate spreads, or draw with Apple Pencil ✨",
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
            { id: uid("it"), signifier: "event", text: "Switch to Write mode to sketch right on the dot grid" },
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

  /* ---------- App State ---------- */
  var S = {
    pages: [],
    deleted: {},
    activeId: "",
    view: "book",          // "book" | "cover"
    slotIndex: 0,          // 0 = Index/TOC, 1..N = pages[0..N-1]
    layoutPref: loadLayoutPref(), // "auto" | "spread" | "single"
    mode: "edit",          // "edit" | "draw"
    tool: "pen",           // "pen" | "highlighter" | "eraser"
    inkColor: INK_COLORS[0].hex,
    inkWidth: 3,
    lastDrawnPageId: "",
    selectedStickerId: "",
    modal: "",             // "" | "templates" | "voice" | "stickers"
    stickerTargetPageId: "",
    tocQuery: "",
    promptText: "",
    genMode: "new",        // "new" | "append"
    listening: false,
    recording: false,
    generating: false,
    syncState: "synced",
    animClass: ""
  };

  var syncTimer = null;
  var recognition = null;
  var mediaRecorder = null;
  var audioChunks = [];
  var lastPenTime = 0;
  var canvasControllers = {};
  var resizeObservers = [];

  function loadLayoutPref() {
    try {
      var v = localStorage.getItem(LAYOUT_KEY);
      if (v === "auto" || v === "spread" || v === "single") return v;
    } catch (e) {}
    return "auto";
  }
  function saveLayoutPref(v) {
    S.layoutPref = v;
    try { localStorage.setItem(LAYOUT_KEY, v); } catch (e) {}
  }

  /* ---------- Responsive Duo / iPad Spread Detection ---------- */
  function dualScreenMatch() {
    try {
      return !!(window.matchMedia && window.matchMedia("(horizontal-viewport-segments: 2)").matches);
    } catch (e) { return false; }
  }
  function spreadMode() {
    if (S.layoutPref === "spread") return true;
    if (S.layoutPref === "single") return false;
    if (dualScreenMatch()) return true;
    return window.innerWidth >= 740;
  }

  function bookSlots() {
    var arr = [{ kind: "toc" }];
    for (var i = 0; i < S.pages.length; i++) {
      arr.push({ kind: "page", page: S.pages[i], pageNum: i + 1 });
    }
    return arr;
  }

  function clampSlot(idx) {
    var slots = bookSlots();
    var max = Math.max(0, slots.length - 1);
    idx = Math.max(0, Math.min(max, idx));
    if (spreadMode() && idx % 2 === 1) idx -= 1;
    return idx;
  }

  function findPageById(id) {
    for (var i = 0; i < S.pages.length; i++) {
      if (S.pages[i].id === id) return S.pages[i];
    }
    return S.pages[0] || null;
  }

  function visiblePages() {
    var slots = bookSlots();
    var idx = clampSlot(S.slotIndex);
    var out = [];
    if (slots[idx] && slots[idx].kind === "page") out.push(slots[idx].page);
    if (spreadMode() && slots[idx + 1] && slots[idx + 1].kind === "page") out.push(slots[idx + 1].page);
    return out;
  }

  function primaryVisiblePage() {
    var vis = visiblePages();
    if (S.lastDrawnPageId) {
      for (var i = 0; i < vis.length; i++) {
        if (vis[i].id === S.lastDrawnPageId) return vis[i];
      }
    }
    return vis[vis.length - 1] || S.pages[0] || null;
  }

  function jumpToPageId(id) {
    var idx = -1;
    for (var i = 0; i < S.pages.length; i++) {
      if (S.pages[i].id === id) { idx = i + 1; break; }
    }
    if (idx < 0) idx = 0;
    S.activeId = id;
    S.view = "book";
    S.slotIndex = clampSlot(idx);
    S.animClass = "turning-next";
    render();
  }

  function turnPage(dir) {
    if (S.view === "cover") {
      if (dir > 0) {
        S.view = "book";
        S.animClass = "opening";
        render();
      }
      return;
    }
    var slots = bookSlots();
    var step = spreadMode() ? 2 : 1;
    var cur = clampSlot(S.slotIndex);
    var next = cur + dir * step;
    if (next < 0) {
      S.view = "cover";
      S.animClass = "";
      render();
      return;
    }
    if (next >= slots.length) return;
    S.slotIndex = clampSlot(next);
    var vis = visiblePages();
    if (vis.length) S.activeId = vis[0].id;
    S.animClass = dir > 0 ? "turning-next" : "turning-prev";
    render();
  }

  /* ---------- Persistence & Worker Sync ---------- */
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
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.pages) && parsed.pages.length) {
        S.pages = parsed.pages;
        S.deleted = parsed.deleted || {};
        S.activeId = parsed.activeId || S.pages[0].id;
        return true;
      }
    } catch (e) {}
    return false;
  }

  function touchPage(pg) {
    if (!pg) return;
    pg.updatedAt = Date.now();
    saveLocal();
    scheduleSync();
  }

  /* The wd-bujo worker checks Authorization: Bearer <SHA-256 hex of the
     assistant key>, the same as the other private apps. The key comes from the
     unlock (ctx.secret), then this tab's copy, then this phone's saved copy. */
  var unlockedSecret = "";

  function apiSecret() {
    if (unlockedSecret) return unlockedSecret;
    try {
      var tab = sessionStorage.getItem("wd-assistant-tab-secret");
      if (tab) return tab;
    } catch (e) {}
    try {
      if (window.AssistantCrypto && typeof AssistantCrypto.readDevice === "function") {
        return AssistantCrypto.readDevice() || "";
      }
    } catch (e) {}
    return "";
  }

  function sha256Hex(value) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)).then(function (buf) {
      var view = new Uint8Array(buf);
      var hex = "";
      for (var i = 0; i < view.length; i++) {
        var part = view[i].toString(16);
        hex += part.length === 1 ? "0" + part : part;
      }
      return hex;
    });
  }

  var KEY_MISSING = "Your unlock key isn\u2019t available right now. Tap \ud83d\udd12 to lock, then unlock the journal again.";

  function api(path, opts) {
    if (preview()) return Promise.reject(new Error("Preview mode (local only)"));
    opts = opts || {};
    var headers = { "Content-Type": "application/json", Accept: "application/json" };
    var secret = apiSecret();
    var ready = secret ? sha256Hex(secret) : Promise.resolve("");
    return ready.then(function (bearer) {
      if (bearer) headers.Authorization = "Bearer " + bearer;
      var reqOpts = { method: opts.method || "GET", headers: headers, mode: "cors", credentials: "omit", cache: "no-store" };
      if (opts.body !== undefined) reqOpts.body = JSON.stringify(opts.body);
      return fetch(ENDPOINT + path, reqOpts);
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401) throw new Error(KEY_MISSING);
        if (!r.ok) throw new Error((data && data.error) || ("HTTP " + r.status));
        return data;
      });
    });
  }

  function mergeServerState(res) {
    if (!res || !Array.isArray(res.pages)) return;
    var del = Object.assign({}, S.deleted, res.deleted || {});
    var byId = {};
    S.pages.concat(res.pages).forEach(function (p) {
      if (!p || !p.id) return;
      var delAt = del[p.id] || 0;
      if (delAt > (p.updatedAt || 0)) return;
      var prev = byId[p.id];
      if (!prev || (p.updatedAt || 0) >= (prev.updatedAt || 0)) byId[p.id] = p;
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
      clearTimeout(syncTimer);
      syncTimer = setTimeout(syncNow, 1200);
    }
    saveLocal();
  }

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
    if (preview()) return;
    S.syncState = "syncing";
    updateSyncBadge();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, 900);
  }

  function syncNow() {
    if (preview()) {
      S.syncState = "synced";
      updateSyncBadge();
      return Promise.resolve();
    }
    S.syncState = "syncing";
    updateSyncBadge();
    return api("/api/sync", {
      method: "POST",
      body: { pages: S.pages, deleted: S.deleted }
    }).then(function (res) {
      mergeServerState(res);
      S.syncState = "synced";
      updateSyncBadge();
    }).catch(function () {
      S.syncState = "offline";
      updateSyncBadge();
    });
  }

  function updateSyncBadge() {
    var dot = document.querySelector(".sync-dot");
    var txt = document.querySelector(".sync-txt");
    if (dot) dot.className = "sync-dot " + (S.syncState === "synced" ? "" : S.syncState);
    if (txt) txt.textContent = S.syncState === "syncing" ? "Syncing…" : S.syncState === "offline" ? "Local" : "Synced";
  }

  /* ---------- Page & Template Operations ---------- */
  function createFromTemplate(tplId) {
    var tpl = PAGE_TEMPLATES.filter(function (t) { return t.id === tplId; })[0] || PAGE_TEMPLATES[0];
    var built = tpl.build();
    if (tpl.isSpread && built.length === 2 && S.pages.length >= 1) {
      // Slot 0 is Index, slot 1 is pages[0] (right leaf).
      // Inserting at pages[1] puts Part I at slot 2 (left leaf) and Part II at slot 3 (right leaf) — facing each other!
      S.pages.splice(1, 0, built[0], built[1]);
    } else {
      for (var i = built.length - 1; i >= 0; i--) {
        S.pages.unshift(built[i]);
      }
    }
    S.modal = "";
    saveLocal();
    scheduleSync();
    jumpToPageId(built[0].id);
    toast("Added " + tpl.name + " ✨");
  }

  function deletePage(id) {
    if (S.pages.length <= 1) {
      toast("Keep at least one page in your journal!");
      return;
    }
    S.pages = S.pages.filter(function (p) { return p.id !== id; });
    S.deleted[id] = Date.now();
    if (S.activeId === id) S.activeId = S.pages[0].id;
    S.slotIndex = clampSlot(S.slotIndex);
    saveLocal();
    scheduleSync();
    render();
    toast("Page removed.");
  }

  function addSectionToPage(pg, type) {
    if (!pg) return;
    pg.sections = pg.sections || [];
    var washi = WASHIS[pg.sections.length % WASHIS.length];
    var sec;
    if (type === "tasks") sec = { id: uid("sec"), type: "tasks", title: "Tasks", washi: washi, items: [{ id: uid("it"), signifier: "task", text: "New task" }] };
    else if (type === "habits") sec = { id: uid("sec"), type: "habits", title: "Habit Tracker", washi: washi, days: ["M", "T", "W", "T", "F", "S", "S"], habits: [{ id: uid("hb"), name: "New habit", color: "#529c73", checks: [false, false, false, false, false, false, false] }] };
    else if (type === "schedule") sec = { id: uid("sec"), type: "schedule", title: "Time Blocks", washi: washi, blocks: [{ id: uid("bl"), time: "9:00 AM", text: "Morning focus" }] };
    else if (type === "gratitude") sec = { id: uid("sec"), type: "gratitude", title: "Gratitude & Wins", washi: washi, items: [{ id: uid("gr"), text: "Something good today" }] };
    else sec = { id: uid("sec"), type: "notes", title: "Notes", washi: washi, text: "" };
    pg.sections.push(sec);
    touchPage(pg);
    render();
  }

  function addStickerToPage(pg, opts) {
    if (!pg) return;
    pg.stickers = pg.stickers || [];
    var stk = {
      id: uid("stk"),
      emoji: opts.emoji || "",
      svgKey: opts.svgKey || "",
      x: 0.78 + (Math.random() * 0.12 - 0.06),
      y: 0.18 + (Math.random() * 0.16 - 0.08),
      rot: Math.round(Math.random() * 24 - 12),
      scale: 1
    };
    pg.stickers.push(stk);
    S.selectedStickerId = stk.id;
    S.modal = "";
    touchPage(pg);
    render();
  }

  /* ---------- Voice Input & AI Page Generation ---------- */
  function toggleSpeak() {
    if (S.listening) { stopSpeech(); return; }
    if (S.recording) { stopAudioRecord(); return; }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) startSpeech(SR);
    else startAudioRecord();
  }

  function startSpeech(SR) {
    try {
      recognition = new SR();
      recognition.lang = "en-US";
      recognition.interimResults = true;
      recognition.continuous = true;
      var baseText = S.promptText ? S.promptText.trim() + " " : "";
      S.listening = true;
      render();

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
        render();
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
          render();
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
    render();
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
      render();
      mediaRecorder.ondataavailable = function (e) { if (e.data && e.data.size > 0) audioChunks.push(e.data); };
      mediaRecorder.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || "audio/webm" });
        S.recording = false;
        render();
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

  function runGenerate() {
    if (S.listening) stopSpeech();
    if (S.recording) { stopAudioRecord(); return; }
    var prompt = S.promptText.trim();
    if (!prompt) {
      toast("Speak or type what you want on your journal page!");
      var inp = document.getElementById("bj-prompt");
      if (inp) inp.focus();
      return;
    }
    var cur = primaryVisiblePage();
    S.generating = true;
    render();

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
        cur.sections = (cur.sections || []).concat(gen.sections || []);
        cur.stickers = (cur.stickers || []).concat(gen.stickers || []);
        touchPage(cur);
        S.modal = "";
        S.promptText = "";
        render();
        toast("Added blocks to “" + cur.title + "” ✨");
      } else {
        S.pages.unshift(gen);
        S.modal = "";
        S.promptText = "";
        saveLocal();
        scheduleSync();
        jumpToPageId(gen.id);
        toast("Created “" + gen.title + "” ✨");
      }
    }).catch(function (err) {
      S.generating = false;
      render();
      toast(err.message || "Couldn't generate page right now.");
    });
  }

  /* ---------- Per-Page Freehand Ink Canvas (Apple Pencil + Finger) ---------- */
  function setupPageCanvas(canvas, stage, pg) {
    var ctx = canvas.getContext("2d");
    var drawing = false;
    var activeStroke = null;

    function syncSize() {
      var rect = stage.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      var w = Math.max(1, Math.round(rect.width));
      var h = Math.max(1, Math.round(rect.height));
      var tw = Math.round(w * dpr);
      var th = Math.round(h * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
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
      return [
        Math.round(Math.min(1, Math.max(0, nx)) * 10000) / 10000,
        Math.round(Math.min(1, Math.max(0, ny)) * 10000) / 10000
      ];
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
      // Palm rejection: ignore accidental touch right after Apple Pencil input
      if (ev.pointerType === "pen") {
        lastPenTime = Date.now();
      } else if (ev.pointerType === "touch" && Date.now() - lastPenTime < 800) {
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      S.lastDrawnPageId = pg.id;
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      var pt = normPoint(ev);
      if (S.tool === "eraser") {
        drawing = true;
        eraseNear(pt[0], pt[1]);
        return;
      }
      drawing = true;
      var color = S.inkColor;
      if (pg.theme === "midnight" && color === "#2a211a") color = "#f4eee4";
      var pressureBoost = (ev.pointerType === "pen" && ev.pressure > 0) ? (0.7 + ev.pressure * 0.7) : 1;
      activeStroke = {
        id: uid("str"),
        tool: S.tool,
        color: color,
        width: Math.round(S.inkWidth * pressureBoost * 10) / 10,
        points: [pt]
      };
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
        activeStroke = null;
        redraw();
        touchPage(pg);
      }
    }
    canvas.addEventListener("pointerup", finishStroke);
    canvas.addEventListener("pointercancel", finishStroke);

    // Apple Pencil auto-enter Write mode when touching a page in Edit mode
    stage.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType === "pen" && S.mode !== "draw") {
        lastPenTime = Date.now();
        S.mode = "draw";
        S.lastDrawnPageId = pg.id;
        render();
        toast("Apple Pencil detected — Write mode on ✒️");
      }
    });

    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { syncSize(); });
      ro.observe(stage);
      resizeObservers.push(ro);
    }
    requestAnimationFrame(syncSize);
    canvasControllers[pg.id] = { redraw: redraw, syncSize: syncSize };
  }

  /* ---------- Render Builders ---------- */
  function buildChrome() {
    var spread = spreadMode();
    var leftGroup = h("div", { cls: "chrome-group" },
      h("button", {
        type: "button",
        cls: "chrome-btn" + (S.view === "book" && clampSlot(S.slotIndex) === 0 ? " is-active" : ""),
        title: "Open Index / Table of Contents",
        on: {
          click: function () {
            S.view = "book";
            S.slotIndex = 0;
            S.animClass = "turning-prev";
            render();
          }
        }
      }, "📖 Index"),
      h("button", {
        type: "button",
        cls: "chrome-btn accent",
        title: "New page or 2-page spread from templates",
        on: { click: function () { S.modal = "templates"; render(); } }
      }, "＋ New"),
      h("button", {
        type: "button",
        cls: "chrome-btn" + (S.listening || S.recording ? " speak-live" : ""),
        title: "Speak or describe a page to generate",
        on: { click: function () { S.modal = "voice"; render(); } }
      }, S.listening || S.recording ? "● Listening…" : "🎙️ Speak")
    );

    var modePill = h("div", { cls: "seg-pill", role: "group", "aria-label": "Edit or Write mode" },
      h("button", {
        type: "button",
        "aria-pressed": S.mode === "edit" ? "true" : "false",
        on: { click: function () { S.mode = "edit"; render(); } }
      }, "✏️ Edit"),
      h("button", {
        type: "button",
        "aria-pressed": S.mode === "draw" ? "true" : "false",
        on: { click: function () { S.mode = "draw"; render(); } }
      }, "✒️ Write")
    );

    var layoutPill = h("div", { cls: "seg-pill", role: "group", "aria-label": "Book layout" },
      h("button", {
        type: "button",
        title: "Auto: 2-Page on iPad/Duo, 1-Page on Phone",
        "aria-pressed": S.layoutPref === "auto" ? "true" : "false",
        on: { click: function () { saveLayoutPref("auto"); S.slotIndex = clampSlot(S.slotIndex); render(); } }
      }, "Auto"),
      h("button", {
        type: "button",
        title: "2-Page Open Book Spread",
        "aria-pressed": S.layoutPref === "spread" ? "true" : "false",
        on: { click: function () { saveLayoutPref("spread"); S.slotIndex = clampSlot(S.slotIndex); render(); } }
      }, "2-Page"),
      h("button", {
        type: "button",
        title: "Single Page",
        "aria-pressed": S.layoutPref === "single" ? "true" : "false",
        on: { click: function () { saveLayoutPref("single"); S.slotIndex = clampSlot(S.slotIndex); render(); } }
      }, "1-Page")
    );

    var rightGroup = h("div", { cls: "chrome-group" },
      modePill,
      layoutPill,
      h("span", { cls: "sync-pill", title: "Sync status" },
        h("span", { cls: "sync-dot " + (S.syncState === "synced" ? "" : S.syncState) }),
        h("span", { cls: "sync-txt", text: S.syncState === "syncing" ? "Syncing…" : S.syncState === "offline" ? "Local" : "Synced" })
      ),
      !preview() && window.WdGate && typeof WdGate.lock === "function"
        ? h("button", { type: "button", cls: "chrome-btn", title: "Lock journal", on: { click: function () { WdGate.lock(); } } }, "🔒")
        : null
    );

    return h("header", { cls: "book-chrome", "data-spread": spread ? "1" : "0" }, leftGroup, rightGroup);
  }

  function buildInkBar() {
    if (S.mode !== "draw") return null;
    var target = primaryVisiblePage();
    return h("div", { cls: "ink-bar", role: "toolbar", "aria-label": "Drawing tools" },
      h("div", { cls: "seg-pill" },
        h("button", { type: "button", "aria-pressed": S.tool === "pen" ? "true" : "false", on: { click: function () { S.tool = "pen"; render(); } } }, "✒️ Pen"),
        h("button", { type: "button", "aria-pressed": S.tool === "highlighter" ? "true" : "false", on: { click: function () { S.tool = "highlighter"; render(); } } }, "🖍️ Highlight"),
        h("button", { type: "button", "aria-pressed": S.tool === "eraser" ? "true" : "false", on: { click: function () { S.tool = "eraser"; render(); } } }, "🧹 Erase")
      ),
      h("span", { cls: "ink-sep" }),
      h("div", { cls: "ink-swatches" },
        INK_COLORS.map(function (c) {
          return h("button", {
            type: "button",
            cls: "ink-swatch" + (S.inkColor === c.hex ? " is-on" : ""),
            title: c.name,
            style: "background:" + c.hex,
            on: { click: function () { S.inkColor = c.hex; if (S.tool === "eraser") S.tool = "pen"; render(); } }
          });
        })
      ),
      h("span", { cls: "ink-sep" }),
      h("div", { cls: "chrome-group" },
        [2, 4, 7].map(function (w) {
          return h("button", {
            type: "button",
            cls: "ink-width-btn" + (S.inkWidth === w ? " is-on" : ""),
            title: "Nib size " + w,
            on: { click: function () { S.inkWidth = w; render(); } }
          }, h("span", { style: "width:" + (w + 4) + "px;height:" + (w + 4) + "px" }));
        })
      ),
      h("span", { cls: "ink-sep" }),
      h("button", {
        type: "button",
        cls: "chrome-btn",
        title: "Undo last stroke",
        on: {
          click: function () {
            if (!target || !target.strokes || !target.strokes.length) return;
            target.strokes.pop();
            touchPage(target);
            if (canvasControllers[target.id]) canvasControllers[target.id].redraw();
          }
        }
      }, "↩ Undo"),
      h("button", {
        type: "button",
        cls: "chrome-btn",
        title: "Clear ink on active page",
        on: {
          click: function () {
            if (!target || !target.strokes || !target.strokes.length) return;
            target.strokes = [];
            touchPage(target);
            if (canvasControllers[target.id]) canvasControllers[target.id].redraw();
            toast("Cleared ink on “" + target.title + "”");
          }
        }
      }, "Clear")
    );
  }

  function buildCover() {
    var count = S.pages.length;
    return h("div", { cls: "leaf" },
      h("div", {
        cls: "cover",
        role: "button",
        tabindex: "0",
        on: {
          click: function () { S.view = "book"; S.animClass = "opening"; render(); },
          keydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); S.view = "book"; S.animClass = "opening"; render(); } }
        }
      },
        h("div", { cls: "cover-band", "aria-hidden": "true" }),
        h("div", { cls: "cover-emblem" },
          h("div", { cls: "cover-badge" },
            h("span", { cls: "big-glyph", text: "📓" }),
            h("span", { cls: "badge-year", text: String(new Date().getFullYear()) + " Edition" })
          )
        ),
        h("div", { cls: "cover-meta" },
          h("span", { cls: "cover-rule" }),
          h("p", { cls: "cover-kicker", text: "Dot-Grid Edition" }),
          h("h1", { text: "Warren's Bullet Journal" }),
          h("p", { cls: "cover-sub", text: "Interactive spreads for iPhone Duo, iPad & Apple Pencil" }),
          h("div", { cls: "cover-actions" },
            h("span", { cls: "cover-open-btn", text: "Open Journal →" }),
            h("span", { cls: "cover-count", text: count + (count === 1 ? " page" : " pages") })
          )
        )
      )
    );
  }

  function buildPageFooter(side, folioText) {
    var slots = bookSlots();
    var step = spreadMode() ? 2 : 1;
    var cur = clampSlot(S.slotIndex);
    var canPrev = true; // From slot 0, Prev closes to Cover
    var canNext = cur + step < slots.length;

    var prevBtn = h("button", {
      type: "button",
      cls: "nav-btn",
      disabled: !canPrev,
      on: { click: function () { turnPage(-1); } }
    }, cur === 0 ? "‹ Cover" : "‹ Prev");

    var nextBtn = h("button", {
      type: "button",
      cls: "nav-btn",
      disabled: !canNext,
      on: { click: function () { turnPage(1); } }
    }, "Next ›");

    var folio = h("span", { cls: "nav-folio", text: folioText });

    if (side === "left") {
      return h("footer", { cls: "nav-pages" }, prevBtn, folio);
    }
    if (side === "right") {
      return h("footer", { cls: "nav-pages" }, nextBtn, folio);
    }
    return h("footer", { cls: "nav-pages" }, prevBtn, folio, nextBtn);
  }

  function buildTocLeaf(side) {
    var q = S.tocQuery.trim().toLowerCase();
    var list = S.pages.map(function (pg, i) { return { pg: pg, num: i + 1 }; }).filter(function (row) {
      if (!q) return true;
      var hay = ((row.pg.title || "") + " " + (row.pg.subtitle || "") + " " + (row.pg.date || "")).toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    var body = h("div", { cls: "page-body" },
      h("div", { cls: "page-canvas-stage" },
        h("p", { cls: "toc-kicker", text: "Warren's Bullet Journal" }),
        h("div", { cls: "toc-header" },
          h("h2", { text: "Index" }),
          h("span", { cls: "pg-folio-tag", text: S.pages.length + (S.pages.length === 1 ? " page" : " pages") })
        ),
        h("input", {
          type: "search",
          cls: "toc-search",
          placeholder: "Filter pages by title or date…",
          value: S.tocQuery,
          on: {
            input: function (e) {
              S.tocQuery = e.target.value;
              // Re-render only list smoothly by re-rendering book
              var sel = e.target.selectionStart;
              render();
              var nextInp = document.querySelector(".toc-search");
              if (nextInp) { nextInp.focus(); try { nextInp.setSelectionRange(sel, sel); } catch (err) {} }
            }
          }
        }),
        h("ul", { cls: "toc-list" },
          list.length
            ? list.map(function (row) {
                var moodObj = MOODS.filter(function (m) { return m.id === row.pg.mood; })[0];
                return h("li", null,
                  h("button", {
                    type: "button",
                    cls: "toc-item",
                    on: { click: function () { jumpToPageId(row.pg.id); } }
                  },
                    h("span", { cls: "toc-pnum", text: "p. " + row.num }),
                    h("span", { cls: "toc-title-wrap" },
                      h("span", { cls: "toc-title", text: row.pg.title || "Untitled Page" }),
                      h("span", { cls: "toc-sub", text: (row.pg.date || "") + (row.pg.sections ? " · " + row.pg.sections.length + " blocks" : "") })
                    ),
                    h("span", { cls: "toc-mood", text: moodObj ? moodObj.emoji : "✨" })
                  )
                );
              })
            : [h("li", { style: "padding:0.8rem 0.4rem;color:var(--bj-ink-soft);font-size:0.86rem" }, "No pages match your search.")]
        ),
        h("div", { cls: "toc-cta-row" },
          h("button", { type: "button", cls: "chrome-btn accent", on: { click: function () { S.modal = "templates"; render(); } } }, "＋ Add New Page"),
          h("button", { type: "button", cls: "chrome-btn", on: { click: function () { S.modal = "voice"; render(); } } }, "🎙️ Speak a Spread"),
          h("button", { type: "button", cls: "chrome-btn", on: { click: function () { S.view = "cover"; render(); } } }, "📕 View Cover")
        )
      )
    );

    return h("article", { cls: "page", "data-theme": "cream" },
      h("div", { cls: "washi washi-sunshine" }),
      body,
      buildPageFooter(side, "Index")
    );
  }

  function buildEndpaperLeaf() {
    return h("article", { cls: "page", "data-theme": "cream" },
      h("div", { cls: "washi washi-mint" }),
      h("div", { cls: "page-body" },
        h("div", { cls: "endpaper-body" },
          h("span", { style: "font-size:2.4rem" }, "✨"),
          h("h3", { text: "Next Blank Page" }),
          h("p", { text: "Pick a template or speak out loud to fill this facing page." }),
          h("div", { cls: "toc-cta-row", style: "justify-content:center" },
            h("button", { type: "button", cls: "chrome-btn accent", on: { click: function () { S.modal = "templates"; render(); } } }, "＋ Choose Template"),
            h("button", { type: "button", cls: "chrome-btn", on: { click: function () { S.modal = "voice"; render(); } } }, "🎙️ Speak a Page")
          )
        )
      ),
      buildPageFooter("right", "Endpaper")
    );
  }

  function buildSectionCard(pg, sec) {
    var card = h("section", { cls: "sec-card" },
      h("div", { cls: "sec-tape washi-" + (sec.washi || "coral") }),
      h("div", { cls: "sec-head" },
        h("input", {
          type: "text",
          cls: "sec-title",
          value: sec.title || "",
          placeholder: "Section title…",
          on: { input: function (e) { sec.title = e.target.value; touchPage(pg); } }
        }),
        h("button", {
          type: "button",
          cls: "sec-del",
          title: "Remove section",
          text: "✕",
          on: {
            click: function () {
              pg.sections = (pg.sections || []).filter(function (s) { return s.id !== sec.id; });
              touchPage(pg);
              render();
            }
          }
        })
      )
    );

    if (sec.type === "monthly-cal") {
      var year = sec.year || new Date().getFullYear();
      var month = typeof sec.month === "number" ? sec.month : new Date().getMonth();
      var firstDow = new Date(year, month, 1).getDay();
      var daysInMonth = new Date(year, month + 1, 0).getDate();
      sec.days = sec.days || {};

      var monthSel = h("select", {
        "aria-label": "Month",
        on: {
          change: function (e) {
            sec.month = Number(e.target.value);
            sec.bannerText = MONTH_NAMES[sec.month] + "!";
            sec.title = MONTH_NAMES[sec.month] + " " + (sec.year || year);
            touchPage(pg);
            render();
          }
        }
      }, MONTH_NAMES.map(function (mn, idx) {
        var opt = h("option", { value: String(idx), text: mn });
        if (idx === month) opt.selected = true;
        return opt;
      }));

      var yearInp = h("input", {
        type: "number",
        value: String(year),
        style: "width:4.6rem",
        "aria-label": "Year",
        on: { change: function (e) { sec.year = Number(e.target.value) || year; touchPage(pg); render(); } }
      });

      var grid = h("div", { cls: "mcal-grid" },
        ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(function (d) {
          return h("div", { cls: "mcal-dow", text: d });
        })
      );

      for (var pad = 0; pad < firstDow; pad++) {
        grid.appendChild(h("div", { cls: "mcal-cell is-empty" }));
      }
      for (var day = 1; day <= daysInMonth; day++) {
        (function (dNum) {
          var key = String(dNum);
          var cellData = sec.days[key] || { note: "", state: "" };
          var st = cellData.state || "";
          var cell = h("div", { cls: "mcal-cell" + (st === "x" ? " is-crossed" : st === "yay" ? " is-yay" : "") },
            h("button", {
              type: "button",
              cls: "mcal-num-btn",
              title: "Tap to cycle: normal → Golden X → YAY highlight",
              text: String(dNum),
              on: {
                click: function () {
                  var nextSt = st === "" ? "x" : (st === "x" ? "yay" : "");
                  sec.days[key] = { note: cellData.note || "", state: nextSt };
                  touchPage(pg);
                  render();
                }
              }
            }),
            st === "x"
              ? h("div", {
                  cls: "mcal-x-overlay",
                  html: '<svg viewBox="0 0 60 60" preserveAspectRatio="none"><line x1="6" y1="8" x2="54" y2="52" stroke="#eab308" stroke-width="6.5" stroke-linecap="round" opacity="0.82"/><line x1="54" y1="8" x2="6" y2="52" stroke="#eab308" stroke-width="6.5" stroke-linecap="round" opacity="0.82"/></svg>'
                })
              : null,
            h("textarea", {
              cls: "mcal-note",
              value: cellData.note || "",
              placeholder: st === "yay" ? "YAY!" : "",
              on: {
                input: function (e) {
                  sec.days[key] = { note: e.target.value, state: st };
                  touchPage(pg);
                }
              }
            })
          );
          grid.appendChild(cell);
        })(day);
      }

      var bannerChars = String(sec.bannerText || (MONTH_NAMES[month] + "!")).split("");
      var banner = h("div", { cls: "mcal-banner", title: "Vertical month banner" },
        bannerChars.map(function (ch, ci) {
          return h("span", { text: ch, style: "color:" + RAINBOW_COLORS[ci % RAINBOW_COLORS.length] });
        })
      );

      card.appendChild(h("div", { cls: "mcal-bar" },
        h("div", { style: "display:flex;gap:0.35rem;align-items:center" }, monthSel, yearInp),
        h("span", { cls: "mcal-legend", text: "Tap day #: Golden X → YAY" })
      ));
      card.appendChild(h("div", { cls: "mcal-wrap" },
        h("div", { cls: "mcal-main" }, grid),
        banner
      ));
      card.appendChild(h("div", { cls: "washi-pattern", "aria-hidden": "true" }));
      return card;
    }

    if (sec.type === "one-line-day") {
      sec.entries = sec.entries || {};
      var oladColors = ["#f9d6c8", "#fae6b1", "#cde8d5", "#c8e0f7", "#dfd0f5", "#f8cde0"];
      var list = h("div", { cls: "olad-list" });
      for (var dIdx = 1; dIdx <= 31; dIdx++) {
        (function (dn) {
          var k = String(dn);
          list.appendChild(h("div", { cls: "olad-row" },
            h("span", { cls: "olad-num", text: k, style: "background:" + oladColors[(dn - 1) % oladColors.length] }),
            h("input", {
              type: "text",
              cls: "olad-input",
              value: sec.entries[k] || "",
              placeholder: dn === 1 ? "Write one line for today…" : "",
              on: { input: function (e) { sec.entries[k] = e.target.value; touchPage(pg); } }
            })
          ));
        })(dIdx);
      }
      card.appendChild(list);
      return card;
    }

    if (sec.type === "mini-habits") {
      sec.habits = sec.habits || [];
      var letters = "HABITS".split("");
      card.appendChild(h("div", { cls: "rainbow-heading" },
        letters.map(function (ch, idx) {
          return h("span", { text: ch, style: "color:" + RAINBOW_COLORS[idx % RAINBOW_COLORS.length] });
        })
      ));
      card.appendChild(h("div", { cls: "mini-hab-legend" },
        h("span", null, h("span", { cls: "good", text: "✓" }), " Good"),
        h("span", null, h("span", { cls: "bad", text: "✕" }), " Bad"),
        h("span", { text: "(Tap any day)" })
      ));
      var grid = h("div", { cls: "mini-hab-grid" });
      sec.habits.forEach(function (hb) {
        hb.marks = hb.marks || {};
        var daysWrap = h("div", { cls: "mini-cal-days" });
        for (var dn = 1; dn <= 31; dn++) {
          (function (dayN) {
            var k = String(dayN);
            var st = hb.marks[k] || "";
            daysWrap.appendChild(h("button", {
              type: "button",
              cls: "mini-day-btn" + (st === "good" ? " state-good" : st === "bad" ? " state-bad" : ""),
              title: "Day " + dayN + " (tap: ✓ Good → ✕ Bad → clear)",
              text: st === "good" ? "✓" : st === "bad" ? "✕" : String(dayN),
              on: {
                click: function () {
                  hb.marks[k] = st === "" ? "good" : (st === "good" ? "bad" : "");
                  touchPage(pg);
                  render();
                }
              }
            }));
          })(dn);
        }
        grid.appendChild(h("div", { cls: "mini-cal-card" },
          h("div", { cls: "mini-cal-head" },
            h("input", {
              type: "text",
              cls: "mini-cal-title",
              value: hb.name || "",
              placeholder: "Habit…",
              on: { input: function (e) { hb.name = e.target.value; touchPage(pg); } }
            }),
            h("button", {
              type: "button",
              cls: "row-x",
              text: "✕",
              title: "Remove habit",
              on: {
                click: function () {
                  sec.habits = sec.habits.filter(function (x) { return x.id !== hb.id; });
                  touchPage(pg);
                  render();
                }
              }
            })
          ),
          daysWrap
        ));
      });
      card.appendChild(grid);
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add mini-calendar habit",
        on: {
          click: function () {
            sec.habits.push({ id: uid("mh"), name: "New Habit", marks: {} });
            touchPage(pg);
            render();
          }
        }
      }));
      return card;
    }

    if (sec.type === "horiz-habits") {
      sec.habits = sec.habits || [];
      var rowColors = ["#f6c8b6", "#f9df9b", "#bce3cb", "#bcdaf5", "#d9c6f2", "#f5c6da"];
      function buildRangeTable(startDay, endDay) {
        var nums = [];
        for (var n = startDay; n <= endDay; n++) nums.push(n);
        return h("div", { cls: "hhab-block" },
          h("table", { cls: "hhab-table" },
            h("thead", null,
              h("tr", null,
                h("th", { text: startDay === 1 ? "Habit (1–22)" : "Habit (23–31)" }),
                nums.map(function (n) { return h("th", { text: String(n) }); }),
                startDay === 1 ? h("th", { text: "" }) : null
              )
            ),
            h("tbody", null,
              sec.habits.map(function (hb, hi) {
                hb.marks = hb.marks || {};
                var bg = hb.color || rowColors[hi % rowColors.length];
                return h("tr", null,
                  h("td", { cls: "hhab-label-cell", style: "background:" + bg },
                    h("input", {
                      type: "text",
                      cls: "hhab-label-input",
                      value: hb.name || "",
                      on: { input: function (e) { hb.name = e.target.value; touchPage(pg); } }
                    })
                  ),
                  nums.map(function (n) {
                    var k = String(n);
                    var on = !!hb.marks[k];
                    return h("td", null,
                      h("button", {
                        type: "button",
                        cls: "hhab-x-btn" + (on ? " is-on" : ""),
                        text: on ? "X" : "",
                        on: {
                          click: function () {
                            hb.marks[k] = !on;
                            touchPage(pg);
                            render();
                          }
                        }
                      })
                    );
                  }),
                  startDay === 1
                    ? h("td", null, h("button", {
                        type: "button",
                        cls: "row-x",
                        text: "✕",
                        on: {
                          click: function () {
                            sec.habits = sec.habits.filter(function (x) { return x.id !== hb.id; });
                            touchPage(pg);
                            render();
                          }
                        }
                      }))
                    : null
                );
              })
            )
          )
        );
      }
      card.appendChild(buildRangeTable(1, 22));
      card.appendChild(buildRangeTable(23, 31));
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add habit row",
        on: {
          click: function () {
            sec.habits.push({ id: uid("hh"), name: "New Habit", color: rowColors[sec.habits.length % rowColors.length], marks: {} });
            touchPage(pg);
            render();
          }
        }
      }));
      return card;
    }

    if (sec.type === "weekly-day") {
      sec.checks = sec.checks || [];
      var box = h("div", { cls: "wday-box" },
        h("div", { cls: "wday-top" },
          h("span", { cls: "wday-tab", text: sec.title || "DAY" }),
          h("button", {
            type: "button",
            cls: "sec-del",
            text: "✕",
            title: "Remove day box",
            on: {
              click: function () {
                pg.sections = (pg.sections || []).filter(function (s) { return s.id !== sec.id; });
                touchPage(pg);
                render();
              }
            }
          })
        ),
        h("div", { cls: "wday-body" },
          h("textarea", {
            cls: "wday-notes",
            value: sec.notes || "",
            placeholder: "Events, plans & notes…",
            on: { input: function (e) { sec.notes = e.target.value; touchPage(pg); } }
          }),
          h("div", { cls: "wday-checks" },
            sec.checks.map(function (ck) {
              return h("div", { cls: "wday-chk-row" },
                h("button", {
                  type: "button",
                  cls: "wday-chk-box" + (ck.done ? " is-done" : ""),
                  text: ck.done ? "✓" : "",
                  on: { click: function () { ck.done = !ck.done; touchPage(pg); render(); } }
                }),
                h("input", {
                  type: "text",
                  cls: "wday-chk-input" + (ck.done ? " is-done" : ""),
                  value: ck.text || "",
                  placeholder: "To-do…",
                  on: { input: function (e) { ck.text = e.target.value; touchPage(pg); } }
                }),
                h("button", {
                  type: "button",
                  cls: "row-x",
                  text: "✕",
                  on: {
                    click: function () {
                      sec.checks = sec.checks.filter(function (x) { return x.id !== ck.id; });
                      touchPage(pg);
                      render();
                    }
                  }
                })
              );
            }),
            h("button", {
              type: "button",
              cls: "add-item-btn",
              style: "margin-top:2px;padding:0.12rem 0.4rem;font-size:0.7rem",
              text: "+ Task",
              on: {
                click: function () {
                  sec.checks.push({ id: uid("wc"), text: "", done: false });
                  touchPage(pg);
                  render();
                }
              }
            })
          )
        )
      );
      return box;
    }

    if (sec.type === "wishlist") {
      sec.rows = sec.rows || [];
      var total = 0;
      var remaining = 0;
      sec.rows.forEach(function (r) {
        var val = parseFloat(String(r.price || "0").replace(/[^0-9.-]/g, "")) || 0;
        total += val;
        if (!r.done) remaining += val;
      });
      var tbl = h("table", { cls: "ruled-table" },
        h("thead", null,
          h("tr", null,
            h("th", { text: "✓", style: "width:30px;text-align:center" }),
            h("th", { text: "Category", style: "width:24%" }),
            h("th", { text: "Name of Item" }),
            h("th", { text: "Price", style: "width:74px" }),
            h("th", { text: "", style: "width:26px" })
          )
        ),
        h("tbody", null,
          sec.rows.map(function (r) {
            return h("tr", null,
              h("td", { style: "text-align:center" },
                h("button", {
                  type: "button",
                  cls: "wday-chk-box" + (r.done ? " is-done" : ""),
                  style: "margin:0 auto",
                  text: r.done ? "✓" : "",
                  on: { click: function () { r.done = !r.done; touchPage(pg); render(); } }
                })
              ),
              h("td", null, h("input", { type: "text", value: r.category || "", placeholder: "Category", on: { input: function (e) { r.category = e.target.value; touchPage(pg); } } })),
              h("td", null, h("input", { type: "text", value: r.item || "", placeholder: "Item name…", style: r.done ? "text-decoration:line-through;opacity:0.55" : "", on: { input: function (e) { r.item = e.target.value; touchPage(pg); } } })),
              h("td", null, h("input", { type: "text", value: r.price || "", placeholder: "$0.00", on: { change: function (e) { r.price = e.target.value; touchPage(pg); render(); }, input: function (e) { r.price = e.target.value; touchPage(pg); } } })),
              h("td", null, h("button", { type: "button", cls: "row-x", text: "✕", on: { click: function () { sec.rows = sec.rows.filter(function (x) { return x.id !== r.id; }); touchPage(pg); render(); } } }))
            );
          })
        )
      );
      card.appendChild(tbl);
      card.appendChild(h("div", { cls: "wish-total-bar" },
        h("span", { text: "Remaining: $" + remaining.toFixed(2) }),
        h("span", { text: "Total: $" + total.toFixed(2) })
      ));
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add item",
        on: { click: function () { sec.rows.push({ id: uid("wl"), done: false, category: "", item: "", price: "" }); touchPage(pg); render(); } }
      }));
      return card;
    }

    if (sec.type === "routine") {
      sec.rows = sec.rows || [];
      var tbl = h("table", { cls: "ruled-table" },
        h("thead", null,
          h("tr", null,
            h("th", { text: "Time", style: "width:92px" }),
            h("th", { text: "Action" }),
            h("th", { text: "", style: "width:66px" })
          )
        ),
        h("tbody", null,
          sec.rows.map(function (r, idx) {
            return h("tr", null,
              h("td", null, h("input", { type: "text", value: r.time || "", placeholder: "8:00 AM", on: { input: function (e) { r.time = e.target.value; touchPage(pg); } } })),
              h("td", null, h("input", { type: "text", value: r.action || "", placeholder: "Action…", on: { input: function (e) { r.action = e.target.value; touchPage(pg); } } })),
              h("td", { style: "white-space:nowrap;text-align:right" },
                h("button", { type: "button", cls: "row-x", text: "↑", title: "Move up", disabled: idx === 0, on: { click: function () { var t = sec.rows[idx - 1]; sec.rows[idx - 1] = r; sec.rows[idx] = t; touchPage(pg); render(); } } }),
                h("button", { type: "button", cls: "row-x", text: "↓", title: "Move down", disabled: idx === sec.rows.length - 1, on: { click: function () { var t = sec.rows[idx + 1]; sec.rows[idx + 1] = r; sec.rows[idx] = t; touchPage(pg); render(); } } }),
                h("button", { type: "button", cls: "row-x", text: "✕", title: "Delete", on: { click: function () { sec.rows = sec.rows.filter(function (x) { return x.id !== r.id; }); touchPage(pg); render(); } } })
              )
            );
          })
        )
      );
      card.appendChild(tbl);
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add routine step",
        on: { click: function () { sec.rows.push({ id: uid("rt"), time: "", action: "" }); touchPage(pg); render(); } }
      }));
      return card;
    }

    if (sec.type === "goals-actions") {
      sec.rows = sec.rows || [];
      var wrap = h("div", { cls: "ga-wrap" },
        h("div", { cls: "ga-head" }, h("div", { text: "Goals" }), h("div", { text: "Actions" })),
        sec.rows.map(function (r) {
          return h("div", { cls: "ga-row" },
            h("div", { cls: "ga-cell" },
              h("button", { type: "button", cls: "wday-chk-box" + (r.done ? " is-done" : ""), text: r.done ? "✓" : "", on: { click: function () { r.done = !r.done; touchPage(pg); render(); } } }),
              h("input", { type: "text", value: r.goal || "", placeholder: "Goal…", style: r.done ? "text-decoration:line-through;opacity:0.55" : "", on: { input: function (e) { r.goal = e.target.value; touchPage(pg); } } })
            ),
            h("div", { cls: "ga-cell" },
              h("input", { type: "text", value: r.action || "", placeholder: "Next action…", on: { input: function (e) { r.action = e.target.value; touchPage(pg); } } })
            ),
            h("button", { type: "button", cls: "row-x", text: "✕", on: { click: function () { sec.rows = sec.rows.filter(function (x) { return x.id !== r.id; }); touchPage(pg); render(); } } })
          );
        })
      );
      card.appendChild(wrap);
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add goal & action",
        on: { click: function () { sec.rows.push({ id: uid("ga"), goal: "", action: "", done: false }); touchPage(pg); render(); } }
      }));
      return card;
    }

    if (sec.type === "numbered-list") {
      sec.items = sec.items || [];
      sec.items.forEach(function (it, idx) {
        card.appendChild(h("div", { cls: "nlist-row" },
          h("span", { cls: "nlist-num", text: String(idx + 1) }),
          h("input", { type: "text", cls: "nlist-input", value: it.text || "", placeholder: "Write entry…", on: { input: function (e) { it.text = e.target.value; touchPage(pg); } } }),
          h("button", { type: "button", cls: "row-x", text: "✕", on: { click: function () { sec.items = sec.items.filter(function (x) { return x.id !== it.id; }); touchPage(pg); render(); } } })
        ));
      });
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add line",
        on: { click: function () { sec.items.push({ id: uid("nl"), text: "", done: false }); touchPage(pg); render(); } }
      }));
      return card;
    }

    if (sec.type === "music-list") {
      sec.rows = sec.rows || [];
      card.appendChild(h("div", { cls: "brush-heading", text: sec.title || "Music" }));
      var tbl = h("table", { cls: "ruled-table" },
        h("thead", null,
          h("tr", null,
            h("th", { text: "Song" }),
            h("th", { text: "Artist" }),
            h("th", { text: "", style: "width:28px" })
          )
        ),
        h("tbody", null,
          sec.rows.map(function (r) {
            return h("tr", null,
              h("td", null, h("input", { type: "text", value: r.song || "", placeholder: "Song title…", on: { input: function (e) { r.song = e.target.value; touchPage(pg); } } })),
              h("td", null, h("input", { type: "text", value: r.artist || "", placeholder: "Artist…", on: { input: function (e) { r.artist = e.target.value; touchPage(pg); } } })),
              h("td", null, h("button", { type: "button", cls: "row-x", text: "✕", on: { click: function () { sec.rows = sec.rows.filter(function (x) { return x.id !== r.id; }); touchPage(pg); render(); } } }))
            );
          })
        )
      );
      card.appendChild(tbl);
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add song",
        on: { click: function () { sec.rows.push({ id: uid("ms"), song: "", artist: "" }); touchPage(pg); render(); } }
      }));
      return card;
    }

    if (sec.type === "quotes-wall") {
      sec.quotes = sec.quotes || [];
      card.appendChild(h("div", { cls: "brush-heading", text: sec.title || "Quotes" }));
      var wall = h("div", { cls: "quotes-wall" },
        sec.quotes.map(function (qt, qi) {
          var qTa = h("textarea", {
            cls: "quote-text",
            rows: 2,
            value: qt.text || "",
            placeholder: "Write a favorite quote…",
            on: { input: function (e) { qt.text = e.target.value; autoResize(e.target); touchPage(pg); } }
          });
          requestAnimationFrame(function () { autoResize(qTa); });
          return h("div", { cls: "quote-card", style: "--q-color:" + (qt.color || RAINBOW_COLORS[qi % RAINBOW_COLORS.length]) },
            qTa,
            h("div", { cls: "quote-foot" },
              h("input", { type: "text", cls: "quote-author", value: qt.author || "", placeholder: "— Author / source", on: { input: function (e) { qt.author = e.target.value; touchPage(pg); } } }),
              h("button", {
                type: "button",
                cls: "row-x",
                title: "Cycle ink color",
                text: "🎨",
                on: {
                  click: function () {
                    var idx = RAINBOW_COLORS.indexOf(qt.color);
                    qt.color = RAINBOW_COLORS[(idx + 1) % RAINBOW_COLORS.length];
                    touchPage(pg);
                    render();
                  }
                }
              }),
              h("button", { type: "button", cls: "row-x", text: "✕", on: { click: function () { sec.quotes = sec.quotes.filter(function (x) { return x.id !== qt.id; }); touchPage(pg); render(); } } })
            )
          );
        })
      );
      card.appendChild(wall);
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add quote",
        on: {
          click: function () {
            sec.quotes.push({ id: uid("qt"), text: "", author: "", color: RAINBOW_COLORS[sec.quotes.length % RAINBOW_COLORS.length] });
            touchPage(pg);
            render();
          }
        }
      }));
      return card;
    }

    if (sec.type === "tasks") {
      var list = h("div", { cls: "task-list" });
      (sec.items || []).forEach(function (it) {
        var sig = it.signifier || "task";
        var row = h("div", { cls: "task-row" },
          h("button", {
            type: "button",
            cls: "sig-btn sig-" + sig,
            title: SIG_TITLE[sig] || "Cycle bullet",
            text: SIG_GLYPH[sig] || "•",
            on: {
              click: function () {
                var idx = SIG_ORDER.indexOf(it.signifier || "task");
                it.signifier = SIG_ORDER[(idx + 1) % SIG_ORDER.length];
                touchPage(pg);
                render();
              }
            }
          }),
          (function () {
            var ta = h("textarea", {
              rows: 1,
              cls: "task-input" + (sig === "done" ? " is-done" : ""),
              value: it.text || "",
              placeholder: "Write a bullet…",
              on: {
                input: function (e) { it.text = e.target.value; autoResize(e.target); touchPage(pg); },
                keydown: function (e) { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }
              }
            });
            requestAnimationFrame(function () { autoResize(ta); });
            return ta;
          })(),
          h("button", {
            type: "button",
            cls: "row-x",
            title: "Delete item",
            text: "✕",
            on: {
              click: function () {
                sec.items = sec.items.filter(function (x) { return x.id !== it.id; });
                touchPage(pg);
                render();
              }
            }
          })
        );
        list.appendChild(row);
      });
      card.appendChild(list);
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add bullet",
        on: {
          click: function () {
            sec.items = sec.items || [];
            sec.items.push({ id: uid("it"), signifier: "task", text: "" });
            touchPage(pg);
            render();
          }
        }
      }));
    } else if (sec.type === "habits") {
      var days = sec.days || ["M", "T", "W", "T", "F", "S", "S"];
      var tbl = h("table", { cls: "habit-table" },
        h("thead", null,
          h("tr", null,
            h("th", { text: "Habit" }),
            days.map(function (d) { return h("th", { text: d }); }),
            h("th", { text: "" })
          )
        ),
        h("tbody", null,
          (sec.habits || []).map(function (hb) {
            return h("tr", null,
              h("td", null,
                h("input", {
                  type: "text",
                  cls: "habit-name",
                  value: hb.name || "",
                  on: { input: function (e) { hb.name = e.target.value; touchPage(pg); } }
                })
              ),
              days.map(function (_d, di) {
                var on = !!(hb.checks && hb.checks[di]);
                return h("td", null,
                  h("button", {
                    type: "button",
                    cls: "habit-dot" + (on ? " is-on" : ""),
                    style: on ? "background:" + (hb.color || "#529c73") : "",
                    "aria-pressed": on ? "true" : "false",
                    on: {
                      click: function () {
                        hb.checks = hb.checks || days.map(function () { return false; });
                        hb.checks[di] = !hb.checks[di];
                        touchPage(pg);
                        render();
                      }
                    }
                  })
                );
              }),
              h("td", null,
                h("button", {
                  type: "button",
                  cls: "row-x",
                  text: "✕",
                  on: {
                    click: function () {
                      sec.habits = sec.habits.filter(function (x) { return x.id !== hb.id; });
                      touchPage(pg);
                      render();
                    }
                  }
                })
              )
            );
          })
        )
      );
      card.appendChild(tbl);
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add habit",
        on: {
          click: function () {
            var palette = ["#529c73", "#e06d53", "#4b8fd9", "#8b6cc1", "#e8a930"];
            sec.habits = sec.habits || [];
            sec.habits.push({
              id: uid("hb"),
              name: "New habit",
              color: palette[sec.habits.length % palette.length],
              checks: days.map(function () { return false; })
            });
            touchPage(pg);
            render();
          }
        }
      }));
    } else if (sec.type === "schedule") {
      (sec.blocks || []).forEach(function (bl) {
        card.appendChild(h("div", { cls: "sched-row" },
          h("input", {
            type: "text",
            cls: "sched-time",
            value: bl.time || "",
            on: { input: function (e) { bl.time = e.target.value; touchPage(pg); } }
          }),
          h("input", {
            type: "text",
            cls: "sched-text",
            value: bl.text || "",
            placeholder: "Activity…",
            on: { input: function (e) { bl.text = e.target.value; touchPage(pg); } }
          }),
          h("button", {
            type: "button",
            cls: "row-x",
            text: "✕",
            on: {
              click: function () {
                sec.blocks = sec.blocks.filter(function (x) { return x.id !== bl.id; });
                touchPage(pg);
                render();
              }
            }
          })
        ));
      });
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add time block",
        on: {
          click: function () {
            sec.blocks = sec.blocks || [];
            sec.blocks.push({ id: uid("bl"), time: "2:00 PM", text: "" });
            touchPage(pg);
            render();
          }
        }
      }));
    } else if (sec.type === "gratitude") {
      (sec.items || []).forEach(function (gr, gi) {
        card.appendChild(h("div", { cls: "grat-row" },
          h("span", { cls: "grat-num", text: String(gi + 1) + "." }),
          h("input", {
            type: "text",
            cls: "task-input",
            value: gr.text || "",
            placeholder: "Something good…",
            on: { input: function (e) { gr.text = e.target.value; touchPage(pg); } }
          }),
          h("button", {
            type: "button",
            cls: "row-x",
            text: "✕",
            on: {
              click: function () {
                sec.items = sec.items.filter(function (x) { return x.id !== gr.id; });
                touchPage(pg);
                render();
              }
            }
          })
        ));
      });
      card.appendChild(h("button", {
        type: "button",
        cls: "add-item-btn",
        text: "+ Add line",
        on: {
          click: function () {
            sec.items = sec.items || [];
            sec.items.push({ id: uid("gr"), text: "" });
            touchPage(pg);
            render();
          }
        }
      }));
    } else {
      var ta = h("textarea", {
        cls: "notes-area",
        value: sec.text || "",
        placeholder: "Write notes, lists, or ideas…",
        on: { input: function (e) { sec.text = e.target.value; touchPage(pg); } }
      });
      card.appendChild(ta);
    }

    return card;
  }

  function renderStickersInto(layer, pg) {
    layer.innerHTML = "";
    (pg.stickers || []).forEach(function (stk) {
      var selected = S.selectedStickerId === stk.id;
      var node = h("div", {
        cls: "sticker-node" + (selected ? " is-selected" : ""),
        style: "left:" + ((stk.x || 0.85) * 100) + "%;top:" + ((stk.y || 0.1) * 100) + "%;transform:translate(-50%,-50%) rotate(" + (stk.rot || 0) + "deg)"
      });
      if (stk.svgKey && SVG_DOODLES[stk.svgKey]) node.innerHTML = SVG_DOODLES[stk.svgKey];
      else node.textContent = stk.emoji || "✨";

      if (selected) {
        var ctrls = h("div", { cls: "sticker-controls", on: { pointerdown: function (ev) { ev.stopPropagation(); } } },
          h("button", { type: "button", title: "Rotate", text: "↻", on: { click: function (ev) { ev.stopPropagation(); stk.rot = ((stk.rot || 0) + 15) % 360; touchPage(pg); renderStickersInto(layer, pg); } } }),
          h("button", { type: "button", title: "Delete", text: "✕", on: { click: function (ev) { ev.stopPropagation(); pg.stickers = pg.stickers.filter(function (x) { return x.id !== stk.id; }); S.selectedStickerId = ""; touchPage(pg); renderStickersInto(layer, pg); } } })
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
          stk.x = Math.round(Math.min(0.95, Math.max(0.05, nx)) * 1000) / 1000;
          stk.y = Math.round(Math.min(0.95, Math.max(0.05, ny)) * 1000) / 1000;
          node.style.left = (stk.x * 100) + "%";
          node.style.top = (stk.y * 100) + "%";
        }
        function onUp() {
          node.removeEventListener("pointermove", onMove);
          node.removeEventListener("pointerup", onUp);
          node.removeEventListener("pointercancel", onUp);
          if (moved) touchPage(pg);
          renderStickersInto(layer, pg);
        }
        node.addEventListener("pointermove", onMove);
        node.addEventListener("pointerup", onUp);
        node.addEventListener("pointercancel", onUp);
      });

      layer.appendChild(node);
    });
  }

  function buildJournalLeaf(pg, pageNum, side) {
    var titleTa = h("textarea", {
      cls: "pg-title",
      rows: 1,
      value: pg.title || "",
      placeholder: "Page Title…",
      "aria-label": "Page title",
      on: {
        input: function (e) { pg.title = e.target.value; autoResize(e.target); touchPage(pg); }
      }
    });
    var subTa = h("textarea", {
      cls: "pg-subtitle",
      rows: 1,
      value: pg.subtitle || "",
      placeholder: "Add a focus or tagline…",
      "aria-label": "Page subtitle",
      on: {
        input: function (e) { pg.subtitle = e.target.value; autoResize(e.target); touchPage(pg); }
      }
    });

    var themeDots = h("div", { cls: "pg-theme-dots", title: "Paper theme" },
      THEMES.map(function (t) {
        return h("button", {
          type: "button",
          cls: "pg-theme-dot" + (pg.theme === t.id ? " is-on" : ""),
          title: t.label,
          style: "background:" + t.dot,
          on: { click: function () { pg.theme = t.id; touchPage(pg); render(); } }
        });
      })
    );

    var moodRow = h("div", { cls: "pg-mood-row" },
      h("div", { cls: "mood-pills" },
        MOODS.map(function (m) {
          return h("button", {
            type: "button",
            cls: "mood-btn" + (pg.mood === m.id ? " is-on" : ""),
            title: m.label,
            text: m.emoji,
            on: { click: function () { pg.mood = m.id; touchPage(pg); render(); } }
          });
        })
      ),
      h("div", { cls: "energy-bar", title: "Energy level" },
        h("span", { text: "Energy" }),
        [1, 2, 3, 4, 5].map(function (n) {
          return h("button", {
            type: "button",
            cls: "energy-pip" + ((pg.energy || 0) >= n ? " is-on" : ""),
            on: { click: function () { pg.energy = n; touchPage(pg); render(); } }
          });
        })
      )
    );

    var sectionsEl = h("div", { cls: "pg-sections" },
      (pg.sections || []).length
        ? (pg.sections || []).map(function (sec) { return buildSectionCard(pg, sec); })
        : [
          h("p", { cls: "blank-hint", text: "Open dot-grid canvas — tap ✒️ Write to sketch room layouts, hand-letter, or add blocks below ✨" }),
          pg.bottomWashi ? h("div", { cls: "washi-pattern floral", "aria-hidden": "true" }) : null
        ]
    );

    var quickActions = h("div", { cls: "pg-quick-actions" },
      h("button", { type: "button", cls: "pg-chip-btn", text: "+ Tasks", on: { click: function () { addSectionToPage(pg, "tasks"); } } }),
      h("button", { type: "button", cls: "pg-chip-btn", text: "+ Habits", on: { click: function () { addSectionToPage(pg, "habits"); } } }),
      h("button", { type: "button", cls: "pg-chip-btn", text: "+ Schedule", on: { click: function () { addSectionToPage(pg, "schedule"); } } }),
      h("button", { type: "button", cls: "pg-chip-btn", text: "+ Notes", on: { click: function () { addSectionToPage(pg, "notes"); } } }),
      h("button", {
        type: "button",
        cls: "pg-chip-btn",
        text: "✨ Sticker",
        on: { click: function () { S.stickerTargetPageId = pg.id; S.modal = "stickers"; render(); } }
      }),
      S.pages.length > 1
        ? h("button", { type: "button", cls: "pg-chip-btn danger", text: "🗑️ Delete", on: { click: function () { deletePage(pg.id); } } })
        : null
    );

    var stickersLayer = h("div", { cls: "stickers-layer" });
    var inkCanvas = h("canvas", { cls: "ink-canvas" + (S.mode === "draw" ? " is-drawing" : "") });

    var stage = h("div", {
      cls: "page-canvas-stage",
      on: {
        click: function () {
          if (S.selectedStickerId) {
            S.selectedStickerId = "";
            renderStickersInto(stickersLayer, pg);
          }
        }
      }
    },
      h("div", { cls: "pg-top-meta" },
        h("span", { cls: "pg-folio-tag", text: "Page " + pageNum }),
        h("input", {
          type: "date",
          cls: "pg-date-input",
          value: pg.date || todayIso(),
          "aria-label": "Page date",
          on: { change: function (e) { pg.date = e.target.value; touchPage(pg); } }
        }),
        themeDots
      ),
      titleTa,
      subTa,
      moodRow,
      sectionsEl,
      quickActions,
      stickersLayer,
      inkCanvas
    );

    renderStickersInto(stickersLayer, pg);
    setupPageCanvas(inkCanvas, stage, pg);
    requestAnimationFrame(function () { autoResize(titleTa); autoResize(subTa); });

    var folioLabel = side === "only" ? ("Page " + pageNum + " of " + S.pages.length) : ("p. " + pageNum);
    return h("article", { cls: "page", "data-theme": pg.theme || "cream", "data-page-id": pg.id },
      h("div", { cls: "washi washi-" + (pg.washiColor || "coral") }),
      h("div", { cls: "page-body" + (S.mode === "draw" ? " draw-locked" : "") }, stage),
      buildPageFooter(side, folioLabel)
    );
  }

  function buildGutter() {
    var stitches = [];
    for (var i = 0; i < 9; i++) stitches.push(h("span", { cls: "gutter-stitch", "aria-hidden": "true" }));
    return h("div", { cls: "gutter", "aria-hidden": "true" },
      h("div", { cls: "bookmark-ribbons" },
        h("span", { cls: "bookmark-ribbon blue" }),
        h("span", { cls: "bookmark-ribbon silver" })
      ),
      stitches
    );
  }

  function buildModal() {
    if (!S.modal) return null;

    var close = function () {
      if (S.listening) stopSpeech();
      if (S.recording) stopAudioRecord();
      S.modal = "";
      render();
    };

    var cardContent;
    if (S.modal === "templates") {
      cardContent = [
        h("div", { cls: "modal-head" },
          h("h3", { text: "Add a Bullet Journal Page" }),
          h("button", { type: "button", cls: "modal-close", text: "✕", on: { click: close } })
        ),
        h("div", { cls: "tpl-grid" },
          PAGE_TEMPLATES.map(function (tpl) {
            return h("button", {
              type: "button",
              cls: "tpl-card",
              on: { click: function () { createFromTemplate(tpl.id); } }
            },
              h("span", { cls: "tpl-icon", text: tpl.icon }),
              h("span", { cls: "tpl-name", text: tpl.name }),
              h("span", { cls: "tpl-desc", text: tpl.desc }),
              h("span", { cls: "tpl-tag", text: tpl.tag })
            );
          })
        )
      ];
    } else if (S.modal === "voice") {
      var cur = primaryVisiblePage();
      cardContent = [
        h("div", { cls: "modal-head" },
          h("h3", { text: "🎙️ Speak a Journal Page" }),
          h("button", { type: "button", cls: "modal-close", text: "✕", on: { click: close } })
        ),
        h("textarea", {
          id: "bj-prompt",
          cls: "voice-textarea",
          value: S.promptText,
          placeholder: "Describe the spread you want — e.g. “Daily log for tomorrow with gym at 7am, exam prep tasks, and a hydration tracker”",
          on: { input: function (e) { S.promptText = e.target.value; } }
        }),
        h("div", { cls: "voice-controls" },
          h("div", { cls: "chrome-group" },
            h("button", {
              type: "button",
              cls: "chrome-btn" + (S.listening || S.recording ? " speak-live" : ""),
              on: { click: toggleSpeak }
            }, S.listening || S.recording ? "⏹ Stop Mic" : "🎙️ Start Speaking"),
            h("div", { cls: "seg-pill" },
              h("button", { type: "button", "aria-pressed": S.genMode === "new" ? "true" : "false", on: { click: function () { S.genMode = "new"; render(); } } }, "New Page"),
              h("button", { type: "button", "aria-pressed": S.genMode === "append" ? "true" : "false", on: { click: function () { S.genMode = "append"; render(); } } }, cur ? "Add to Page" : "Append")
            )
          ),
          h("button", {
            type: "button",
            cls: "chrome-btn accent",
            disabled: S.generating,
            on: { click: runGenerate }
          }, S.generating ? "Creating…" : "✨ Generate Page")
        ),
        h("div", { cls: "voice-chips" },
          VOICE_EXAMPLES.map(function (ex) {
            return h("button", {
              type: "button",
              cls: "voice-chip",
              text: ex,
              on: { click: function () { S.promptText = ex; var inp = document.getElementById("bj-prompt"); if (inp) inp.value = ex; } }
            });
          })
        )
      ];
    } else if (S.modal === "stickers") {
      var targetPg = findPageById(S.stickerTargetPageId) || primaryVisiblePage();
      cardContent = [
        h("div", { cls: "modal-head" },
          h("h3", { text: "✨ Place a Sticker" }),
          h("button", { type: "button", cls: "modal-close", text: "✕", on: { click: close } })
        ),
        h("div", { cls: "stk-grid" },
          Object.keys(SVG_DOODLES).map(function (k) {
            return h("button", {
              type: "button",
              cls: "stk-pick",
              title: k,
              html: SVG_DOODLES[k],
              on: { click: function () { addStickerToPage(targetPg, { svgKey: k }); } }
            });
          }).concat(
            EMOJI_STICKERS.map(function (em) {
              return h("button", {
                type: "button",
                cls: "stk-pick",
                text: em,
                on: { click: function () { addStickerToPage(targetPg, { emoji: em }); } }
              });
            })
          )
        )
      ];
    }

    return h("div", {
      cls: "modal-backdrop",
      on: { click: function (e) { if (e.target === e.currentTarget) close(); } }
    }, h("div", { cls: "modal-card" }, cardContent));
  }

  /* ---------- Main Render ---------- */
  function render() {
    var root = document.getElementById("bujo");
    if (!root) return;
    root.hidden = false;

    // Clean up previous resize observers
    resizeObservers.forEach(function (ro) { try { ro.disconnect(); } catch (e) {} });
    resizeObservers = [];
    canvasControllers = {};

    var spread = spreadMode();
    var slots = bookSlots();
    S.slotIndex = clampSlot(S.slotIndex);

    var bookCls = "book";
    if (S.view === "cover") bookCls += " is-cover";
    else bookCls += " is-open" + (spread ? " is-spread" : " is-single");

    var spreadEl;
    if (S.view === "cover") {
      spreadEl = h("div", { cls: "spread" }, buildCover());
    } else if (spread) {
      var leftSlot = slots[S.slotIndex];
      var rightSlot = slots[S.slotIndex + 1];
      var leftNode = leftSlot && leftSlot.kind === "toc"
        ? buildTocLeaf("left")
        : buildJournalLeaf(leftSlot.page, leftSlot.pageNum, "left");
      var rightNode = !rightSlot
        ? buildEndpaperLeaf()
        : (rightSlot.kind === "toc" ? buildTocLeaf("right") : buildJournalLeaf(rightSlot.page, rightSlot.pageNum, "right"));

      spreadEl = h("div", { cls: "spread open" + (S.animClass ? " " + S.animClass : "") },
        h("div", { cls: "leaf leaf-left" }, leftNode),
        buildGutter(),
        h("div", { cls: "leaf leaf-right" }, rightNode)
      );
    } else {
      var onlySlot = slots[S.slotIndex];
      var onlyNode = onlySlot && onlySlot.kind === "toc"
        ? buildTocLeaf("only")
        : buildJournalLeaf(onlySlot.page, onlySlot.pageNum, "only");
      spreadEl = h("div", { cls: "spread" + (S.animClass ? " " + S.animClass : "") },
        h("div", { cls: "leaf" }, onlyNode)
      );
    }
    S.animClass = "";

    var bookEl = h("div", { cls: bookCls, id: "book" }, spreadEl);
    wireSwipe(bookEl);

    var wrap = h("div", { cls: "book-wrap", "data-layout": spread ? "spread" : "single" },
      buildChrome(),
      buildInkBar(),
      h("div", { cls: "book-stage" }, bookEl),
      buildModal()
    );

    root.innerHTML = "";
    root.appendChild(wrap);
  }

  /* ---------- Swipe & Keyboard Page Turning ---------- */
  function wireSwipe(bookEl) {
    var startX = 0, startY = 0, active = false;
    bookEl.addEventListener("touchstart", function (ev) {
      if (S.mode === "draw" || S.modal || ev.touches.length !== 1) return;
      var t = ev.target;
      if (t && t.closest && t.closest("input, textarea, button, .sticker-node")) return;
      startX = ev.touches[0].clientX;
      startY = ev.touches[0].clientY;
      active = true;
    }, { passive: true });

    bookEl.addEventListener("touchend", function (ev) {
      if (!active || S.mode === "draw" || S.modal) return;
      active = false;
      var t = ev.changedTouches[0];
      if (!t) return;
      var dx = t.clientX - startX;
      var dy = t.clientY - startY;
      if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        turnPage(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      S.slotIndex = clampSlot(S.slotIndex);
      render();
    }, 120);
  });

  window.addEventListener("keydown", function (ev) {
    if (S.modal) {
      if (ev.key === "Escape") { S.modal = ""; render(); }
      return;
    }
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (ev.key === "ArrowRight") { ev.preventDefault(); turnPage(1); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault(); turnPage(-1); }
  });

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

    S.view = "book";
    S.slotIndex = spreadMode() ? 0 : (S.pages.length ? 1 : 0);
    render();

    syncNow().then(function () {
      S.slotIndex = clampSlot(S.slotIndex);
      render();
    });

    window.addEventListener("online", function () { syncNow(); });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") syncNow();
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (preview()) {
      var gateEl = document.getElementById("app");
      if (gateEl) gateEl.hidden = true;
      start();
      return;
    }
    if (window.WdGate && typeof WdGate.open === "function") {
      WdGate.open({
        title: "Bullet Journal",
        kicker: "private",
        onReady: function (ctx) {
          if (window.WdApi) WdApi.setSecret(ctx.secret);
          unlockedSecret = (ctx && ctx.secret) || "";
          start();
        }
      });
    } else {
      start();
    }
  });
})();
