/* Bullet Journal (/bujo/) — Cookbook-style open-book bullet journal for iPhone Duo, iPad & Phone.
   Unlocks with /private/gate.js (WdGate) and syncs with https://wd-bujo.wtdaisey.workers.dev. */
(function () {
  "use strict";

  var ENDPOINT = "https://wd-bujo.wtdaisey.workers.dev";
  var STORAGE_KEY = "wd-bujo-state-v1";
  var LAYOUT_KEY = "wd-bujo-layout-v1";
  var THEME_MODE_KEY = "wd-bujo-theme-mode-v1";
  var WELCOME_ID = "pg_welcome";

  var THEMES = [
    { id: "white", label: "White Paper", dot: "#ffffff" },
    { id: "cream", label: "Warm Cream", dot: "#fbf7ee" },
    { id: "matcha", label: "Pastel Matcha", dot: "#eff6e8" },
    { id: "lavender", label: "Lavender Grid", dot: "#f4eefb" },
    { id: "kraft", label: "Kraft Paper", dot: "#e5d2b5" },
    { id: "peach", label: "Soft Peach", dot: "#fdf0e7" },
    { id: "sky", label: "Sky Mist", dot: "#edf5fc" },
    { id: "midnight", label: "Dark Ink", dot: "#1b1d28" }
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

  var SIG_ORDER = ["task", "done", "migrated", "scheduled", "event", "note"];
  var SIG_GLYPH = { task: "•", done: "×", migrated: ">", scheduled: "<", event: "○", note: "–" };
  var SIG_TITLE = {
    task: "Task • (tap to mark done)",
    done: "Done × (tap to migrate)",
    migrated: "Migrated > (tap for scheduled)",
    scheduled: "Scheduled < (tap for event)",
    event: "Event ○ (tap for note)",
    note: "Note – (tap for task)"
  };
  var FLAG_ORDER = ["", "priority", "inspiration"];
  var FLAG_GLYPH = { "": "", priority: "*", inspiration: "!" };
  var FLAG_TITLE = {
    "": "Add signifier (* priority, ! inspiration)",
    priority: "Priority * (tap for inspiration)",
    inspiration: "Inspiration ! (tap to clear)"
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

  var HANDWRITING_FONTS = [
    { id: "caveat", name: "Caveat", family: '"Caveat", cursive' },
    { id: "dancing", name: "Dancing Script", family: '"Dancing Script", cursive' },
    { id: "pacifico", name: "Pacifico", family: '"Pacifico", cursive' },
    { id: "patrick", name: "Patrick Hand", family: '"Patrick Hand", cursive' },
    { id: "shadows", name: "Shadows Into Light", family: '"Shadows Into Light", cursive' },
    { id: "indie", name: "Indie Flower", family: '"Indie Flower", cursive' },
    { id: "homemade", name: "Homemade Apple", family: '"Homemade Apple", cursive' },
    { id: "satisfy", name: "Satisfy", family: '"Satisfy", cursive' },
    { id: "kalam", name: "Kalam", family: '"Kalam", cursive' },
    { id: "sacramento", name: "Sacramento", family: '"Sacramento", cursive' }
  ];

  function fontFamilyFor(fontId) {
    for (var i = 0; i < HANDWRITING_FONTS.length; i++) {
      if (HANDWRITING_FONTS[i].id === fontId) return HANDWRITING_FONTS[i].family;
    }
    return HANDWRITING_FONTS[0].family;
  }

  var TEXT_COLORS = [
    { hex: "#2a211a", name: "Classic Pen" },
    { hex: "#243b6b", name: "Navy" },
    { hex: "#2f6b4f", name: "Forest Green" },
    { hex: "#7c283b", name: "Burgundy" },
    { hex: "#c26b7c", name: "Dusty Rose" },
    { hex: "#6b4278", name: "Plum" },
    { hex: "#b8861e", name: "Gold" },
    { hex: "#c95c3f", name: "Terracotta" }
  ];

  var STICKER_PACKS = [
    {
      id: "washi",
      label: "🎀 Washi & Tape",
      items: [
        { key: "washiPeach", label: "Peach Tape", kind: "washi", svg: '<svg viewBox="0 0 120 36"><path d="M4 6 L116 4 L112 18 L117 31 L5 33 L9 18 Z" fill="#f7b79c" fill-opacity="0.86" stroke="#d9896c" stroke-width="1.5"/><circle cx="24" cy="18" r="3" fill="#fff" fill-opacity="0.7"/><circle cx="48" cy="18" r="3" fill="#fff" fill-opacity="0.7"/><circle cx="72" cy="18" r="3" fill="#fff" fill-opacity="0.7"/><circle cx="96" cy="18" r="3" fill="#fff" fill-opacity="0.7"/></svg>' },
        { key: "washiMint", label: "Mint Stripes", kind: "washi", svg: '<svg viewBox="0 0 120 36"><path d="M5 5 L115 6 L111 19 L116 32 L4 31 L8 18 Z" fill="#a8dec1" fill-opacity="0.88" stroke="#62a885" stroke-width="1.5"/><path d="M22 6 L12 31 M42 6 L32 31 M62 6 L52 31 M82 6 L72 31 M102 6 L92 31" stroke="#fff" stroke-opacity="0.65" stroke-width="4"/></svg>' },
        { key: "washiLilac", label: "Lilac Gingham", kind: "washi", svg: '<svg viewBox="0 0 120 36"><path d="M4 6 L116 5 L113 18 L116 31 L5 32 L8 19 Z" fill="#d7c3f3" fill-opacity="0.86" stroke="#9e80c9" stroke-width="1.5"/><path d="M18 6 V31 M38 6 V31 M58 6 V31 M78 6 V31 M98 6 V31 M6 14 H114 M6 24 H114" stroke="#fff" stroke-opacity="0.45" stroke-width="3"/></svg>' },
        { key: "washiGold", label: "Gold Foil", kind: "washi", svg: '<svg viewBox="0 0 120 36"><path d="M5 6 L115 5 L112 18 L116 31 L4 32 L8 19 Z" fill="#f5d98a" fill-opacity="0.9" stroke="#c89d3a" stroke-width="1.5"/><path d="M28 18 L32 11 L36 18 L32 25 Z M60 18 L64 11 L68 18 L64 25 Z M92 18 L96 11 L100 18 L96 25 Z" fill="#fff8dc"/></svg>' },
        { key: "washiRose", label: "Heart Tape", kind: "washi", svg: '<svg viewBox="0 0 120 36"><path d="M4 5 L116 6 L112 19 L115 32 L5 31 L9 18 Z" fill="#f8c2d4" fill-opacity="0.88" stroke="#d47b99" stroke-width="1.5"/><path d="M28 23 C22 18 22 13 26 13 C28 13 28 15 28 15 C28 15 28 13 30 13 C34 13 34 18 28 23 Z M60 23 C54 18 54 13 58 13 C60 13 60 15 60 15 C60 15 60 13 62 13 C66 13 66 18 60 23 Z M92 23 C86 18 86 13 90 13 C92 13 92 15 92 15 C92 15 92 13 94 13 C98 13 98 18 92 23 Z" fill="#d9537f"/></svg>' },
        { key: "washiSky", label: "Sky Clouds", kind: "washi", svg: '<svg viewBox="0 0 120 36"><path d="M5 6 L115 5 L113 18 L116 31 L5 32 L8 18 Z" fill="#b7daf7" fill-opacity="0.88" stroke="#6ea5d6" stroke-width="1.5"/><circle cx="30" cy="19" r="5" fill="#fff" fill-opacity="0.85"/><circle cx="37" cy="18" r="6" fill="#fff" fill-opacity="0.85"/><circle cx="44" cy="19" r="4.5" fill="#fff" fill-opacity="0.85"/><circle cx="80" cy="19" r="5" fill="#fff" fill-opacity="0.85"/><circle cx="87" cy="18" r="6" fill="#fff" fill-opacity="0.85"/><circle cx="94" cy="19" r="4.5" fill="#fff" fill-opacity="0.85"/></svg>' },
        { key: "washiFloral", label: "Floral Strip", kind: "washi", svg: '<svg viewBox="0 0 120 36"><path d="M4 6 L116 6 L113 18 L116 30 L4 30 L7 18 Z" fill="#fdf2dc" fill-opacity="0.92" stroke="#d5b37e" stroke-width="1.5"/><circle cx="26" cy="18" r="5" fill="#f39bb4"/><circle cx="26" cy="18" r="2" fill="#fbd570"/><circle cx="60" cy="18" r="5" fill="#9bc9a9"/><circle cx="60" cy="18" r="2" fill="#fbd570"/><circle cx="94" cy="18" r="5" fill="#f39bb4"/><circle cx="94" cy="18" r="2" fill="#fbd570"/></svg>' },
        { key: "washiKraft", label: "Kraft Tape", kind: "washi", svg: '<svg viewBox="0 0 120 36"><path d="M6 5 L114 6 L111 19 L115 31 L5 32 L9 18 Z" fill="#d9ba93" fill-opacity="0.88" stroke="#9e7b51" stroke-width="1.5"/><line x1="14" y1="18" x2="106" y2="18" stroke="#fff8ea" stroke-opacity="0.65" stroke-width="2" stroke-dasharray="6 5"/></svg>' }
      ]
    },
    {
      id: "cozy",
      label: "🌸 Cute & Cozy",
      items: [
        { key: "sparkle", label: "Sparkle", svg: '<svg viewBox="0 0 64 64"><path d="M32 4 L37 25 L58 32 L37 39 L32 60 L27 39 L6 32 L27 25 Z" fill="#f6c967" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><circle cx="52" cy="14" r="3.5" fill="#e06d53"/><circle cx="13" cy="50" r="2.8" fill="#6eb898"/></svg>' },
        { key: "heart", label: "Heart", svg: '<svg viewBox="0 0 64 64"><path d="M32 54 C14 42 8 31 8 22 C8 14 14 9 21 9 C26 9 30 12 32 16 C34 12 38 9 43 9 C50 9 56 14 56 22 C56 31 50 42 32 54 Z" fill="#f29cb8" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><path d="M18 19 C18 15 21 14 24 15" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></svg>' },
        { key: "star", label: "Gold Star", svg: '<svg viewBox="0 0 64 64"><polygon points="32,6 39,23 58,25 44,37 48,56 32,46 16,56 20,37 6,25 25,23" fill="#ffe07d" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/></svg>' },
        { key: "bow", label: "Coquette Bow", svg: '<svg viewBox="0 0 64 64"><path d="M32 28 C20 14 8 16 10 28 C12 38 22 36 32 30 Z" fill="#f6b3c9" stroke="#2c241e" stroke-width="2.3"/><path d="M32 28 C44 14 56 16 54 28 C52 38 42 36 32 30 Z" fill="#f6b3c9" stroke="#2c241e" stroke-width="2.3"/><path d="M29 31 L20 54 L27 49 L31 33 M35 31 L44 54 L37 49 L33 33" fill="#f6b3c9" stroke="#2c241e" stroke-width="2.2" stroke-linejoin="round"/><circle cx="32" cy="29" r="5" fill="#e87ea1" stroke="#2c241e" stroke-width="2.3"/></svg>' },
        { key: "coffee", label: "Coffee", svg: '<svg viewBox="0 0 64 64"><path d="M14 24 H44 V42 C44 50 38 55 29 55 C20 55 14 50 14 42 Z" fill="#f4a582" stroke="#2c241e" stroke-width="2.5"/><path d="M44 28 H50 C54 28 56 31 56 35 C56 39 54 42 50 42 H44" fill="none" stroke="#2c241e" stroke-width="2.5"/><path d="M22 18 C22 13 26 13 26 8 M32 18 C32 13 36 13 36 8" fill="none" stroke="#76675a" stroke-width="2.5" stroke-linecap="round"/></svg>' },
        { key: "matcha", label: "Iced Matcha", svg: '<svg viewBox="0 0 64 64"><path d="M18 22 H46 L42 56 H22 Z" fill="#b7dfa9" stroke="#2c241e" stroke-width="2.4" stroke-linejoin="round"/><path d="M16 22 H48" stroke="#2c241e" stroke-width="2.6" stroke-linecap="round"/><path d="M20 22 C22 14 42 14 44 22" fill="#f5fbf0" stroke="#2c241e" stroke-width="2.2"/><line x1="36" y1="8" x2="32" y2="30" stroke="#5b8e55" stroke-width="3.2" stroke-linecap="round"/></svg>' },
        { key: "plant", label: "Potted Plant", svg: '<svg viewBox="0 0 64 64"><path d="M22 40 H42 L39 56 H25 Z" fill="#e06d53" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><path d="M32 40 V18" stroke="#2c241e" stroke-width="2.5" stroke-linecap="round"/><path d="M32 30 C20 30 14 22 16 14 C24 14 31 20 32 30 Z" fill="#7ec8a4" stroke="#2c241e" stroke-width="2.3"/><path d="M32 25 C44 25 50 17 48 9 C40 9 33 15 32 25 Z" fill="#9cd8b8" stroke="#2c241e" stroke-width="2.3"/></svg>' },
        { key: "flower", label: "Blossom", svg: '<svg viewBox="0 0 64 64"><g fill="#f9bfd3" stroke="#2c241e" stroke-width="2.2"><circle cx="32" cy="17" r="10"/><circle cx="46" cy="27" r="10"/><circle cx="41" cy="43" r="10"/><circle cx="23" cy="43" r="10"/><circle cx="18" cy="27" r="10"/></g><circle cx="32" cy="31" r="8" fill="#fbd570" stroke="#2c241e" stroke-width="2.2"/></svg>' },
        { key: "book", label: "Open Book", svg: '<svg viewBox="0 0 64 64"><path d="M10 16 C18 14 26 16 32 20 C38 16 46 14 54 16 V48 C46 46 38 48 32 52 C26 48 18 46 10 48 Z" fill="#d8c8f2" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><line x1="32" y1="20" x2="32" y2="52" stroke="#2c241e" stroke-width="2.2"/></svg>' },
        { key: "cloud", label: "Fluffy Cloud", svg: '<svg viewBox="0 0 64 64"><path d="M18 46 H48 C54 46 58 42 58 36 C58 31 54 27 49 27 C48 19 41 14 33 14 C26 14 20 19 19 26 C13 26 8 30 8 36 C8 42 12 46 18 46 Z" fill="#eef6ff" stroke="#2c241e" stroke-width="2.4" stroke-linejoin="round"/><circle cx="26" cy="35" r="2" fill="#2c241e"/><circle cx="38" cy="35" r="2" fill="#2c241e"/><path d="M29 39 Q32 42 35 39" fill="none" stroke="#2c241e" stroke-width="2" stroke-linecap="round"/></svg>' },
        { key: "strawberry", label: "Strawberry", svg: '<svg viewBox="0 0 64 64"><path d="M32 56 C18 48 14 33 18 23 C22 16 42 16 46 23 C50 33 46 48 32 56 Z" fill="#ee6c74" stroke="#2c241e" stroke-width="2.4"/><path d="M22 20 L28 13 L32 19 L36 13 L42 20" fill="#78bf86" stroke="#2c241e" stroke-width="2.2" stroke-linejoin="round"/><circle cx="26" cy="30" r="1.5" fill="#fff4c4"/><circle cx="36" cy="29" r="1.5" fill="#fff4c4"/><circle cx="31" cy="38" r="1.5" fill="#fff4c4"/><circle cx="25" cy="41" r="1.5" fill="#fff4c4"/><circle cx="38" cy="40" r="1.5" fill="#fff4c4"/></svg>' },
        { key: "butterfly", label: "Butterfly", svg: '<svg viewBox="0 0 64 64"><path d="M32 32 C20 12 6 16 10 30 C13 38 24 36 32 32 Z" fill="#c7b5f7" stroke="#2c241e" stroke-width="2.2"/><path d="M32 32 C44 12 58 16 54 30 C51 38 40 36 32 32 Z" fill="#c7b5f7" stroke="#2c241e" stroke-width="2.2"/><path d="M32 34 C20 38 14 52 24 52 C30 52 32 42 32 34 Z" fill="#f7c0d8" stroke="#2c241e" stroke-width="2.2"/><path d="M32 34 C44 38 50 52 40 52 C34 52 32 42 32 34 Z" fill="#f7c0d8" stroke="#2c241e" stroke-width="2.2"/><line x1="32" y1="20" x2="32" y2="48" stroke="#2c241e" stroke-width="3" stroke-linecap="round"/></svg>' },
        { key: "paw", label: "Cute Paw", svg: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="42" rx="14" ry="11" fill="#f5c6aa" stroke="#2c241e" stroke-width="2.3"/><circle cx="17" cy="27" r="6" fill="#f5c6aa" stroke="#2c241e" stroke-width="2.2"/><circle cx="27" cy="19" r="6" fill="#f5c6aa" stroke="#2c241e" stroke-width="2.2"/><circle cx="38" cy="19" r="6" fill="#f5c6aa" stroke="#2c241e" stroke-width="2.2"/><circle cx="47" cy="27" r="6" fill="#f5c6aa" stroke="#2c241e" stroke-width="2.2"/></svg>' },
        { key: "moon", label: "Crescent Moon", svg: '<svg viewBox="0 0 64 64"><path d="M40 12 C27 14 18 25 20 38 C22 49 32 56 44 54 C35 50 30 40 32 29 C33 21 37 16 40 12 Z" fill="#c8d8f8" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><circle cx="46" cy="20" r="2.5" fill="#fbd570"/></svg>' }
      ]
    },
    {
      id: "planner",
      label: "📌 Planner",
      items: [
        { key: "todo", label: "To Do", kind: "banner", svg: '<svg viewBox="0 0 110 48"><rect x="5" y="7" width="100" height="34" rx="17" fill="#ffe29a" stroke="#2c241e" stroke-width="2.5"/><text x="55" y="30" text-anchor="middle" font-family="Caveat, cursive" font-weight="700" font-size="22" fill="#2c241e">TO DO</text></svg>' },
        { key: "yay", label: "Yay!", kind: "banner", svg: '<svg viewBox="0 0 110 48"><path d="M12 24 L24 8 L46 13 L64 6 L82 14 L100 10 L94 26 L102 38 L78 36 L60 44 L42 36 L18 40 L22 28 Z" fill="#f8b7cc" stroke="#2c241e" stroke-width="2.3" stroke-linejoin="round"/><text x="56" y="30" text-anchor="middle" font-family="Caveat, cursive" font-weight="700" font-size="22" fill="#2c241e">YAY!</text></svg>' },
        { key: "important", label: "Important", kind: "banner", svg: '<svg viewBox="0 0 116 48"><path d="M6 10 H110 L102 24 L110 38 H6 L14 24 Z" fill="#f29b82" stroke="#2c241e" stroke-width="2.3" stroke-linejoin="round"/><text x="58" y="29" text-anchor="middle" font-family="Caveat, cursive" font-weight="700" font-size="18" fill="#2c241e">IMPORTANT</text></svg>' },
        { key: "goal", label: "Goal", kind: "banner", svg: '<svg viewBox="0 0 110 48"><rect x="6" y="8" width="98" height="32" rx="8" fill="#a8dec1" stroke="#2c241e" stroke-width="2.4"/><text x="55" y="30" text-anchor="middle" font-family="Caveat, cursive" font-weight="700" font-size="22" fill="#2c241e">★ GOAL</text></svg>' },
        { key: "done", label: "Done!", kind: "banner", svg: '<svg viewBox="0 0 110 48"><rect x="6" y="8" width="98" height="32" rx="16" fill="#c7e6a5" stroke="#2c241e" stroke-width="2.4"/><text x="55" y="30" text-anchor="middle" font-family="Caveat, cursive" font-weight="700" font-size="21" fill="#2c241e">✓ DONE!</text></svg>' },
        { key: "arrow", label: "Arrow", svg: '<svg viewBox="0 0 64 64"><path d="M10 32 H48 M38 20 L52 32 L38 44" fill="none" stroke="#d46248" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
        { key: "curvedArrow", label: "Curved Arrow", svg: '<svg viewBox="0 0 64 64"><path d="M14 48 C14 22 30 16 50 22 M42 13 L52 22 L40 30" fill="none" stroke="#4b8f6b" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
        { key: "check", label: "Check Badge", svg: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#8ad4ab" stroke="#2c241e" stroke-width="2.5"/><path d="M21 33 L29 41 L45 23" fill="none" stroke="#2c241e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
        { key: "flag", label: "Flag", svg: '<svg viewBox="0 0 64 64"><line x1="18" y1="10" x2="18" y2="56" stroke="#2c241e" stroke-width="3" stroke-linecap="round"/><path d="M18 12 H52 L44 23 L52 34 H18 Z" fill="#f49d80" stroke="#2c241e" stroke-width="2.4" stroke-linejoin="round"/></svg>' },
        { key: "pin", label: "Push Pin", svg: '<svg viewBox="0 0 64 64"><circle cx="32" cy="20" r="12" fill="#ea6f66" stroke="#2c241e" stroke-width="2.5"/><path d="M24 30 L40 30 L35 42 L29 42 Z" fill="#d95950" stroke="#2c241e" stroke-width="2.2"/><line x1="32" y1="42" x2="32" y2="56" stroke="#2c241e" stroke-width="3" stroke-linecap="round"/></svg>' },
        { key: "calendar", label: "Calendar", svg: '<svg viewBox="0 0 64 64"><rect x="10" y="16" width="44" height="38" rx="6" fill="#fffdf8" stroke="#2c241e" stroke-width="2.5"/><path d="M10 26 H54" stroke="#2c241e" stroke-width="2.4"/><rect x="10" y="16" width="44" height="10" rx="4" fill="#f4a582" stroke="#2c241e" stroke-width="2.2"/><line x1="22" y1="10" x2="22" y2="20" stroke="#2c241e" stroke-width="3" stroke-linecap="round"/><line x1="42" y1="10" x2="42" y2="20" stroke="#2c241e" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="37" r="2.5" fill="#d46248"/><circle cx="34" cy="37" r="2.5" fill="#4b8f6b"/><circle cx="44" cy="37" r="2.5" fill="#8b6cc1"/></svg>' },
        { key: "lightbulb", label: "Idea Bulb", svg: '<svg viewBox="0 0 64 64"><path d="M32 10 C21 10 15 18 15 27 C15 34 20 38 23 44 H41 C44 38 49 34 49 27 C49 18 43 10 32 10 Z" fill="#ffe17d" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><rect x="24" y="44" width="16" height="6" rx="2" fill="#d8cfc4" stroke="#2c241e" stroke-width="2.2"/><line x1="27" y1="54" x2="37" y2="54" stroke="#2c241e" stroke-width="2.5" stroke-linecap="round"/></svg>' }
      ]
    },
    {
      id: "mood",
      label: "☀️ Mood & Weather",
      items: [
        { key: "sun", label: "Happy Sun", svg: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="14" fill="#fbd570" stroke="#2c241e" stroke-width="2.5"/><g stroke="#e89b54" stroke-width="3" stroke-linecap="round"><line x1="32" y1="6" x2="32" y2="12"/><line x1="32" y1="52" x2="32" y2="58"/><line x1="6" y1="32" x2="12" y2="32"/><line x1="52" y1="32" x2="58" y2="32"/><line x1="14" y1="14" x2="18" y2="18"/><line x1="46" y1="46" x2="50" y2="50"/><line x1="50" y1="14" x2="46" y2="18"/><line x1="18" y1="46" x2="14" y2="50"/></g><circle cx="28" cy="31" r="1.6" fill="#2c241e"/><circle cx="36" cy="31" r="1.6" fill="#2c241e"/><path d="M29 36 Q32 39 35 36" fill="none" stroke="#2c241e" stroke-width="1.8" stroke-linecap="round"/></svg>' },
        { key: "rainbow", label: "Rainbow", svg: '<svg viewBox="0 0 64 64"><path d="M8 46 A24 24 0 0 1 56 46" fill="none" stroke="#f07e74" stroke-width="5.5" stroke-linecap="round"/><path d="M14 46 A18 18 0 0 1 50 46" fill="none" stroke="#f8cb6a" stroke-width="5.5" stroke-linecap="round"/><path d="M20 46 A12 12 0 0 1 44 46" fill="none" stroke="#85cfa8" stroke-width="5.5" stroke-linecap="round"/><path d="M26 46 A6 6 0 0 1 38 46" fill="none" stroke="#8cbdf5" stroke-width="5.5" stroke-linecap="round"/></svg>' },
        { key: "rain", label: "Rain Cloud", svg: '<svg viewBox="0 0 64 64"><path d="M16 36 H48 C53 36 56 32 56 28 C56 23 52 20 48 20 C46 13 40 9 32 9 C25 9 20 14 19 20 C13 20 8 24 8 28 C8 33 11 36 16 36 Z" fill="#cfe0f5" stroke="#2c241e" stroke-width="2.3"/><line x1="22" y1="43" x2="19" y2="53" stroke="#5b9bd5" stroke-width="3" stroke-linecap="round"/><line x1="33" y1="43" x2="30" y2="53" stroke="#5b9bd5" stroke-width="3" stroke-linecap="round"/><line x1="44" y1="43" x2="41" y2="53" stroke="#5b9bd5" stroke-width="3" stroke-linecap="round"/></svg>' },
        { key: "starry", label: "Starry Night", svg: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#3a3b64" stroke="#2c241e" stroke-width="2.4"/><path d="M36 16 C27 18 21 25 23 34 C25 42 32 46 40 44 C33 41 30 34 31 27 C32 22 34 18 36 16 Z" fill="#ffe28a"/><circle cx="44" cy="24" r="2.2" fill="#fff"/><circle cx="20" cy="22" r="1.8" fill="#fff"/><circle cx="44" cy="39" r="1.6" fill="#ffe28a"/></svg>' },
        { key: "cozyMug", label: "Cozy Vibes", svg: '<svg viewBox="0 0 64 64"><rect x="14" y="24" width="30" height="28" rx="8" fill="#f7c8a2" stroke="#2c241e" stroke-width="2.4"/><path d="M44 29 H50 C54 29 55 32 55 36 C55 40 53 43 50 43 H44" fill="none" stroke="#2c241e" stroke-width="2.4"/><path d="M29 41 C24 37 24 33 27 33 C29 33 29 35 29 35 C29 35 29 33 31 33 C34 33 34 37 29 41 Z" fill="#e06d53"/><path d="M23 18 Q25 13 23 9 M33 18 Q35 13 33 9" fill="none" stroke="#8a7463" stroke-width="2.3" stroke-linecap="round"/></svg>' },
        { key: "sparkleHeart", label: "Sparkle Heart", svg: '<svg viewBox="0 0 64 64"><path d="M32 52 C15 41 10 31 10 23 C10 15 16 10 22 10 C27 10 30 13 32 17 C34 13 37 10 42 10 C48 10 54 15 54 23 C54 31 49 41 32 52 Z" fill="#f7b3cc" stroke="#2c241e" stroke-width="2.4"/><path d="M52 10 L54 16 L60 18 L54 20 L52 26 L50 20 L44 18 L50 16 Z" fill="#fbd570" stroke="#2c241e" stroke-width="1.4"/></svg>' },
        { key: "sleepyMoon", label: "Sleepy Moon", svg: '<svg viewBox="0 0 64 64"><path d="M42 12 C26 14 16 26 18 40 C20 51 32 58 45 55 C35 51 29 41 31 30 C32 21 37 16 42 12 Z" fill="#f9e090" stroke="#2c241e" stroke-width="2.4"/><text x="41" y="28" font-family="Caveat, cursive" font-weight="700" font-size="14" fill="#6b5c8a">z</text><text x="48" y="21" font-family="Caveat, cursive" font-weight="700" font-size="17" fill="#6b5c8a">Z</text></svg>' },
        { key: "bolt", label: "Energy Bolt", svg: '<svg viewBox="0 0 64 64"><polygon points="36,6 16,35 31,35 26,58 48,28 33,28" fill="#ffd95e" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/></svg>' },
        { key: "breeze", label: "Leaf Breeze", svg: '<svg viewBox="0 0 64 64"><path d="M12 46 C14 24 32 14 52 14 C50 34 38 48 16 48 Z" fill="#9cd8b8" stroke="#2c241e" stroke-width="2.4" stroke-linejoin="round"/><path d="M12 48 C24 38 34 28 48 18" fill="none" stroke="#2c241e" stroke-width="2.2" stroke-linecap="round"/></svg>' },
        { key: "crown", label: "Little Crown", svg: '<svg viewBox="0 0 64 64"><path d="M10 46 L14 20 L26 32 L32 16 L38 32 L50 20 L54 46 Z" fill="#fbd570" stroke="#2c241e" stroke-width="2.5" stroke-linejoin="round"/><circle cx="32" cy="14" r="3" fill="#f29cb8" stroke="#2c241e" stroke-width="1.6"/></svg>' }
      ]
    }
  ];

  var SVG_DOODLES = {};
  var SVG_DOODLE_KIND = {};
  STICKER_PACKS.forEach(function (pack) {
    pack.items.forEach(function (item) {
      SVG_DOODLES[item.key] = item.svg;
      if (item.kind) SVG_DOODLE_KIND[item.key] = item.kind;
    });
  });

  var EMOJI_STICKERS = ["✨", "🌿", "☕", "🎯", "🔥", "⭐", "🌸", "📚", "🏃", "💡", "🎵", "💛", "🗓️", "🌈", "📌", "🎉"];

  var VOICE_EXAMPLES = [
    "Plan April with a monthly calendar, habit tracker, and 4 weekly spreads",
    "Vacation planner with itinerary, packing list, and budget",
    "Semester tracker with goals, book list, and weekly routine",
    "Daily log with top 3 priorities, a morning gym block, and gratitude"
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
  function toast(msg, action, fn) {
    var el = document.getElementById("bujo-toast") || document.getElementById("app-toast");
    if (!el) return;
    el.textContent = "";
    el.appendChild(document.createTextNode(msg));
    if (action && fn) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bujo-toast-retry";
      btn.textContent = action;
      btn.addEventListener("click", function () { el.hidden = true; fn(); });
      el.appendChild(btn);
    }
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, action ? 7000 : 2800);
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
      id: "future-log",
      name: "Future Log",
      icon: "🔭",
      tag: "6-Month",
      desc: "Classic 6-month BuJo Future Log for upcoming events, goals & trips",
      build: function () {
        var now = Date.now();
        var d = new Date();
        var y = d.getFullYear();
        var m0 = d.getMonth();
        var secs = [];
        for (var i = 0; i < 6; i++) {
          var mi = (m0 + i) % 12;
          var yi = y + Math.floor((m0 + i) / 12);
          secs.push({
            id: uid("sec"),
            type: "tasks",
            title: MONTH_NAMES[mi] + " " + yi,
            washi: WASHIS[i % WASHIS.length],
            items: [
              { id: uid("it"), signifier: "event", text: "" },
              { id: uid("it"), signifier: "task", text: "" }
            ]
          });
        }
        return [{
          id: uid("pg"),
          title: "Future Log · " + y,
          subtitle: "Upcoming milestones, trips & scheduled tasks",
          date: todayIso(),
          theme: "white",
          washiColor: "sky",
          mood: "focused",
          energy: 4,
          sections: secs,
          stickers: [],
          strokes: [],
          createdAt: now,
          updatedAt: now
        }];
      }
    },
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
          theme: "white",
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
          theme: "white", washiColor: "sunshine", mood: "calm", energy: 4,
          sections: [makeOneLineDaySection()],
          stickers: [], strokes: [], createdAt: now + 1, updatedAt: now + 1
        };
        var right = {
          id: uid("pg"), title: "Monthly Habits", subtitle: "Tap any day to cycle ✓ Good or ✕ Bad", date: d,
          theme: "white", washiColor: "mint", mood: "focused", energy: 4,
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
          theme: "white", washiColor: "sky", mood: "focused", energy: 4,
          sections: [makeWeeklyDayBox("SUN"), makeWeeklyDayBox("MON"), makeWeeklyDayBox("TUE"), makeWeeklyDayBox("WED")],
          stickers: [], strokes: [], createdAt: now + 1, updatedAt: now + 1
        };
        var right = {
          id: uid("pg"), title: "This Week (Thu–Sat)", subtitle: "Finish strong + capture open thoughts below", date: d,
          theme: "white", washiColor: "mint", mood: "energized", energy: 4,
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
          theme: "white", washiColor: "mint", mood: "focused", energy: 4,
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
          theme: "white", washiColor: "sky", mood: "energized", energy: 4,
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
          theme: "white", washiColor: "sunshine", mood: "calm", energy: 4,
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
          theme: "white", washiColor: "coral", mood: "happy", energy: 4,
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
          theme: "white", washiColor: "sky", mood: "focused", energy: 4,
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
          theme: "white", washiColor: "mint", mood: "energized", energy: 5,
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
          theme: "white", washiColor: "lilac", mood: "calm", energy: 4,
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
          theme: "white", washiColor: "rose", mood: "happy", energy: 4,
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
          theme: "white", washiColor: "sunshine", mood: "happy", energy: 4,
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
          theme: "white", washiColor: "coral", mood: "focused", energy: 4,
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
          theme: "white", washiColor: "sky", mood: "calm", energy: 4,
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
      theme: "white",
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
    themeMode: loadThemeMode(),   // "auto" | "white" | "dark"
    tocFilter: "all",             // "all" | "future" | "monthly" | "weekly" | "daily" | "collections"
    mode: "edit",          // "edit" | "draw"
    tool: "pen",           // "pen" | "highlighter" | "eraser"
    inkColor: INK_COLORS[0].hex,
    inkWidth: 3,
    lastDrawnPageId: "",
    selectedStickerId: "",
    selectedMediaId: "",
    selectedTextBoxId: "",
    editingTextBoxId: "",
    stickerTab: "cozy",
    customStickers: [],
    uploadingMedia: false,
    uploadingSticker: false,
    modal: "",             // "" | "templates" | "voice" | "stickers"
    stickerTargetPageId: "",
    tocQuery: "",
    promptText: "",
    genMode: "new",        // "new" | "append"
    listening: false,
    recording: false,
    generating: false,
    syncState: "synced",
    syncError: "",
    animClass: ""
  };

  var syncTimer = null;
  var recognition = null;
  var mediaRecorder = null;
  var audioStream = null;
  var audioChunks = [];
  var modalReturnFocus = null;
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
  function loadThemeMode() {
    try {
      var v = localStorage.getItem(THEME_MODE_KEY);
      if (v === "auto" || v === "white" || v === "dark") return v;
    } catch (e) {}
    return "auto";
  }
  function saveThemeMode(v) {
    if (v !== "auto" && v !== "white" && v !== "dark") v = "auto";
    S.themeMode = v;
    try { localStorage.setItem(THEME_MODE_KEY, v); } catch (e) {}
    applyThemeModeToDoc();
  }
  function effectivePageTheme(pg) {
    if (S.themeMode === "white") return "white";
    if (S.themeMode === "dark") return "dark";
    if (!pg || !pg.theme) return "white";
    if (pg.theme === "cream" && !pg.themePicked) return "white";
    return pg.theme;
  }
  function isPageDark(pg) {
    var t = effectivePageTheme(pg);
    return t === "dark" || t === "midnight";
  }
  function applyThemeModeToDoc() {
    var docEl = document.documentElement;
    if (docEl) docEl.setAttribute("data-theme-mode", S.themeMode);
    var dark = S.themeMode === "dark";
    var color = dark ? "#14131a" : "#efe6d8";
    var single = document.querySelector('meta[name="theme-color"]:not([media])');
    if (single) {
      single.setAttribute("content", color);
    } else {
      var m = document.createElement("meta");
      m.setAttribute("name", "theme-color");
      m.setAttribute("content", color);
      document.head.appendChild(m);
    }
  }
  function pageCategory(pg) {
    var t = ((pg && pg.title) || "").toLowerCase();
    var secs = (pg && pg.sections) || [];
    if (t.indexOf("future log") !== -1 || t.indexOf("future") !== -1) return "future";
    if (t.indexOf("month") !== -1 || secs.some(function (s) { return s.type === "monthly-cal" || s.type === "one-line-day"; })) return "monthly";
    if (t.indexOf("week") !== -1 || secs.some(function (s) { return s.type === "weekly-day"; })) return "weekly";
    if (t.indexOf("daily") !== -1 || t.indexOf("today") !== -1 || t.indexOf("routine") !== -1 || secs.some(function (s) { return s.type === "schedule" || s.type === "routine"; })) return "daily";
    return "collections";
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
    return vis[vis.length - 1] || null;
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

  var curlJob = null;

  function bujoReducedMotion() {
    try { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  }
  function bujoDarkMode() {
    if (S.themeMode === "dark") return true;
    if (S.themeMode === "white") return false;
    return isPageDark(primaryVisiblePage());
  }
  function bujoCornerFromY(el, clientY) {
    if (!el || clientY == null) return "bottom";
    var r = el.getBoundingClientRect();
    if (!r.height) return "bottom";
    return (clientY - r.top) < r.height * 0.38 ? "top" : "bottom";
  }
  function cloneLeafWithCanvas(el) {
    var clone = el.cloneNode(true);
    clone.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
    var srcCanvases = el.querySelectorAll("canvas");
    var dstCanvases = clone.querySelectorAll("canvas");
    for (var i = 0; i < srcCanvases.length && i < dstCanvases.length; i++) {
      var sc = srcCanvases[i];
      var dc = dstCanvases[i];
      if (sc.width > 0 && sc.height > 0) {
        dc.width = sc.width;
        dc.height = sc.height;
        try { dc.getContext("2d").drawImage(sc, 0, 0); } catch (e) {}
      }
    }
    return clone;
  }
  function buildSlotNode(slot, side) {
    if (!slot) return buildEndpaperLeaf();
    if (slot.kind === "toc") return buildTocLeaf(side);
    return buildJournalLeaf(slot.page, slot.pageNum, side);
  }
  function canTurnBujo(dir) {
    if (curlJob || S.modal) return false;
    if (S.view === "cover") return dir > 0;
    var slots = bookSlots();
    var step = spreadMode() ? 2 : 1;
    var cur = clampSlot(S.slotIndex);
    var next = cur + dir * step;
    if (next < 0) return true; // closes to cover
    return next < slots.length;
  }
  function startBujoCurl(dir, opts) {
    opts = opts || {};
    var interactive = !!opts.interactive;
    var corner = opts.corner || "bottom";
    if (curlJob) return null;

    var immediateCommit = function (fn) {
      fn();
      render();
      return null;
    };

    if (S.view === "cover") {
      if (dir <= 0) return null;
      if (bujoReducedMotion() || !window.PageCurl) {
        return immediateCommit(function () { S.view = "book"; S.animClass = ""; });
      }
      var prevCover = document.querySelector("#book .cover");
      var coverClone = prevCover ? cloneLeafWithCanvas(prevCover) : buildCover();
      S.view = "book";
      S.animClass = "";
      render();
      var bookEl = document.getElementById("book");
      var spreadEl = bookEl && bookEl.querySelector(".spread");
      if (!bookEl || !spreadEl) return null;
      var jobRef = null;
      var curl = window.PageCurl.start({
        book: bookEl,
        coverEl: spreadEl,
        underEl: spreadEl,
        keepUnder: true,
        hinge: "left",
        corner: corner,
        clip: true,
        coverFlip: true,
        darkPaper: bujoDarkMode(),
        frontNode: coverClone,
        backHTML: '<div class="verso" style="height:100%;display:grid;place-items:center;letter-spacing:0.14em;text-transform:uppercase;font-size:0.78rem;opacity:0.45;">Bullet Journal</div>',
        duration: 580,
        onCommit: function () {
          if (curlJob === jobRef) curlJob = null;
        },
        onCancel: function () {
          if (curlJob === jobRef) curlJob = null;
          S.view = "cover";
          render();
        }
      });
      if (!curl) return null;
      jobRef = { curl: curl, settling: false };
      curlJob = jobRef;
      if (!interactive) { jobRef.settling = true; curl.finish(true); }
      return jobRef;
    }

    var slots = bookSlots();
    var spread = spreadMode();
    var step = spread ? 2 : 1;
    var cur = clampSlot(S.slotIndex);
    var next = cur + dir * step;

    if (next < 0) {
      // Close smoothly back to cover
      if (bujoReducedMotion() || !window.PageCurl) {
        return immediateCommit(function () { S.view = "cover"; S.animClass = ""; });
      }
      var bookElC = document.getElementById("book");
      var spreadElC = bookElC && bookElC.querySelector(".spread");
      if (!bookElC || !spreadElC) {
        return immediateCommit(function () { S.view = "cover"; S.animClass = ""; });
      }
      var jobRefC = null;
      var curlC = window.PageCurl.start({
        book: bookElC,
        coverEl: spreadElC,
        underEl: spreadElC,
        keepUnder: true,
        hinge: "left",
        reverse: true,
        corner: corner,
        clip: true,
        coverFlip: true,
        darkPaper: bujoDarkMode(),
        frontNode: buildCover(),
        backHTML: '<div class="verso" style="height:100%;display:grid;place-items:center;letter-spacing:0.14em;text-transform:uppercase;font-size:0.78rem;opacity:0.45;">Bullet Journal</div>',
        duration: 560,
        onCommit: function () {
          if (curlJob === jobRefC) curlJob = null;
          S.view = "cover";
          S.animClass = "";
          render();
        },
        onCancel: function () {
          if (curlJob === jobRefC) curlJob = null;
        }
      });
      if (!curlC) return null;
      jobRefC = { curl: curlC, settling: false };
      curlJob = jobRefC;
      if (!interactive) { jobRefC.settling = true; curlC.finish(true); }
      return jobRefC;
    }

    if (next >= slots.length) return null;
    var clampedNext = clampSlot(next);
    var commitNext = function () {
      S.slotIndex = clampedNext;
      var vis = visiblePages();
      if (vis.length) S.activeId = vis[0].id;
      S.animClass = "";
    };

    if (bujoReducedMotion() || !window.PageCurl) {
      return immediateCommit(commitNext);
    }

    var bookElN = document.getElementById("book");
    var leafEl = bookElN && bookElN.querySelector(spread ? (dir > 0 ? ".leaf-right" : ".leaf-left") : ".leaf");
    var pageEl = leafEl && leafEl.querySelector(".page");
    if (!bookElN || !leafEl || !pageEl) {
      return immediateCommit(commitNext);
    }

    var jobRefN = null;

    if (!spread && dir < 0) {
      // Single-page Apple Books backward curl: previous page uncurls smoothly in from the left edge!
      var prevNode = buildSlotNode(slots[clampedNext], "only");
      var curlPrev = window.PageCurl.start({
        book: bookElN,
        coverEl: pageEl,
        underEl: leafEl,
        keepUnder: true,
        hinge: "left",
        reverse: true,
        corner: corner,
        clip: true,
        darkPaper: bujoDarkMode(),
        frontNode: prevNode,
        bleedFront: true,
        duration: 540,
        onCommit: function () {
          if (curlJob === jobRefN) curlJob = null;
          commitNext();
          render();
        },
        onCancel: function () {
          if (curlJob === jobRefN) curlJob = null;
        }
      });
      if (!curlPrev) return immediateCommit(commitNext);
      jobRefN = { curl: curlPrev, settling: false };
      curlJob = jobRefN;
      if (!interactive) { jobRefN.settling = true; curlPrev.finish(true); }
      return jobRefN;
    }

    var frontNode = cloneLeafWithCanvas(pageEl);
    var underSide = spread ? (dir > 0 ? "right" : "left") : "only";
    var underSlot = spread ? (dir > 0 ? slots[clampedNext + 1] : slots[clampedNext]) : slots[clampedNext];
    var backSide = dir > 0 ? "left" : "right";
    var backSlot = spread ? (dir > 0 ? slots[clampedNext] : slots[clampedNext + 1]) : null;
    var backNode = spread ? buildSlotNode(backSlot, backSide) : null;

    // Swap live revealed page into underEl while old page curls off above it
    var origChildren = Array.prototype.slice.call(leafEl.childNodes);
    var underNode = buildSlotNode(underSlot, underSide);
    leafEl.innerHTML = "";
    leafEl.appendChild(underNode);

    var curlN = window.PageCurl.start({
      book: bookElN,
      coverEl: underNode,
      underEl: leafEl,
      keepUnder: true,
      hinge: dir > 0 ? "left" : "right",
      corner: corner,
      clip: !spread,
      darkPaper: bujoDarkMode(),
      frontNode: frontNode,
      backNode: backNode,
      bleedFront: !spread,
      duration: 540,
      onCommit: function () {
        if (curlJob === jobRefN) curlJob = null;
        commitNext();
        render();
      },
      onCancel: function () {
        if (curlJob === jobRefN) curlJob = null;
        leafEl.innerHTML = "";
        origChildren.forEach(function (ch) { leafEl.appendChild(ch); });
      }
    });
    if (!curlN) {
      leafEl.innerHTML = "";
      origChildren.forEach(function (ch) { leafEl.appendChild(ch); });
      return immediateCommit(commitNext);
    }
    jobRefN = { curl: curlN, settling: false };
    curlJob = jobRefN;
    if (!interactive) { jobRefN.settling = true; curlN.finish(true); }
    return jobRefN;
  }

  function turnPage(dir) {
    startBujoCurl(dir, { interactive: false });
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

  function cleanPage(page) {
    if (!page || typeof page !== "object" || !page.id) return null;
    page.sections = Array.isArray(page.sections) ? page.sections.filter(function (sec) { return sec && typeof sec === "object"; }) : [];
    page.stickers = Array.isArray(page.stickers) ? page.stickers.filter(function (item) { return item && typeof item === "object"; }) : [];
    page.textBoxes = Array.isArray(page.textBoxes) ? page.textBoxes.filter(function (item) { return item && typeof item === "object"; }) : [];
    page.media = Array.isArray(page.media) ? page.media.filter(function (item) { return item && typeof item === "object"; }) : [];
    page.strokes = Array.isArray(page.strokes) ? page.strokes : [];
    if (typeof page.title !== "string") page.title = page.title == null ? "" : String(page.title);
    if (typeof page.date !== "string") page.date = "";
    return page;
  }

  function loadLocal() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.pages) && parsed.pages.length) {
        S.pages = parsed.pages.map(cleanPage).filter(Boolean).sort(function (a, b) {
          var ac = Number(a.createdAt) || 0;
          var bc = Number(b.createdAt) || 0;
          if (ac !== bc) return ac - bc;
          return String(a.id || "").localeCompare(String(b.id || ""));
        });
        if (!S.pages.length) return false;
        S.deleted = parsed.deleted && typeof parsed.deleted === "object" && !Array.isArray(parsed.deleted) ? parsed.deleted : {};
        S.activeId = parsed.activeId || S.pages[0].id;
        if (!S.pages.some(function (page) { return page.id === S.activeId; })) S.activeId = S.pages[0].id;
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

  var cachedKeyHash = "";

  function ensureKeyHash() {
    if (cachedKeyHash) return Promise.resolve(cachedKeyHash);
    var secret = apiSecret();
    if (!secret) return Promise.resolve("");
    return sha256Hex(secret).then(function (hHex) {
      cachedKeyHash = hHex;
      return hHex;
    });
  }

  function mediaUrl(mediaId) {
    if (!mediaId) return "";
    return ENDPOINT + "/api/media/" + encodeURIComponent(mediaId) + (cachedKeyHash ? "?k=" + cachedKeyHash : "");
  }

  function customStickerUrl(stickerId) {
    if (!stickerId) return "";
    return ENDPOINT + "/api/stickers/" + encodeURIComponent(stickerId) + (cachedKeyHash ? "?k=" + cachedKeyHash : "");
  }

  function uploadBinary(path, blob, extraHeaders) {
    if (preview()) return Promise.reject(new Error("Preview mode (local only)"));
    return ensureKeyHash().then(function (bearer) {
      var headers = Object.assign({ Accept: "application/json" }, extraHeaders || {});
      if (bearer) headers.Authorization = "Bearer " + bearer;
      return fetch(ENDPOINT + path, {
        method: "POST",
        headers: headers,
        body: blob,
        mode: "cors",
        credentials: "omit",
        cache: "no-store"
      });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401) throw new Error(KEY_MISSING);
        if (!r.ok) throw new Error((data && data.error) || ("HTTP " + r.status));
        return data;
      });
    });
  }

  function loadCustomStickers() {
    if (preview()) return Promise.resolve();
    return ensureKeyHash().then(function () {
      return api("/api/stickers", { method: "GET" });
    }).then(function (res) {
      if (res && Array.isArray(res.stickers)) {
        S.customStickers = res.stickers;
        if (S.modal === "stickers") render();
      }
    }).catch(function (err) {
      if (S.syncState === "offline") return;
      toast((err && err.message) || "Couldn’t load custom stickers.", "Retry", loadCustomStickers);
    });
  }

  function resizeImageToBlob(file, maxDim, outMime, quality) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth || img.width || 1;
        var hgt = img.naturalHeight || img.height || 1;
        var scale = Math.min(1, maxDim / Math.max(w, hgt));
        var cw = Math.max(1, Math.round(w * scale));
        var ch = Math.max(1, Math.round(hgt * scale));
        var c = document.createElement("canvas");
        c.width = cw;
        c.height = ch;
        var ctx = c.getContext("2d");
        if (outMime === "image/jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, cw, ch);
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        c.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error("Could not encode image."));
        }, outMime, quality);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read image file."));
      };
      img.src = url;
    });
  }

  function openMediaPicker(pg) {
    var target = pg || primaryVisiblePage();
    if (!target) {
      toast("Open a journal page first to add a photo or video.");
      return;
    }
    var inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*,video/*";
    inp.style.display = "none";
    document.body.appendChild(inp);
    inp.addEventListener("change", function () {
      var file = inp.files && inp.files[0];
      inp.remove();
      if (file) handleMediaFile(target, file);
    });
    inp.click();
  }

  function handleMediaFile(pg, file) {
    var isVideo = (file.type && file.type.indexOf("video/") === 0) || /\.(mp4|mov|m4v|webm|ogg)$/i.test(file.name || "");
    if (isVideo) {
      if (file.size > 20 * 1024 * 1024) {
        toast("That video is over 20 MB — please trim or pick a shorter clip.");
        return;
      }
      var mime = file.type || (/\.mov$/i.test(file.name || "") ? "video/quicktime" : /\.webm$/i.test(file.name || "") ? "video/webm" : "video/mp4");
      S.uploadingMedia = true;
      toast("Uploading video…");
      uploadBinary("/api/media", file, {
        "Content-Type": mime,
        "X-Media-Kind": "video",
        "X-Filename": (file.name || "clip.mp4").slice(0, 100)
      }).then(function (res) {
        S.uploadingMedia = false;
        pg.media = pg.media || [];
        var item = {
          id: uid("pm"),
          mediaId: res.id,
          kind: "video",
          mime: res.mime || mime,
          frame: "clean",
          caption: "",
          x: 0.5,
          y: 0.48,
          w: 0.62,
          rot: 0
        };
        pg.media.push(item);
        S.selectedMediaId = item.id;
        S.selectedStickerId = "";
        S.selectedTextBoxId = "";
        S.editingTextBoxId = "";
        touchPage(pg);
        render();
        toast("Added video to page 🎬");
      }).catch(function (err) {
        S.uploadingMedia = false;
        toast(err.message || "Couldn't upload video.");
      });
      return;
    }

    S.uploadingMedia = true;
    toast("Adding photo…");
    var isPng = file.type === "image/png" || /\.png$/i.test(file.name || "");
    var outMime = isPng && file.size < 900 * 1024 ? "image/png" : "image/jpeg";
    resizeImageToBlob(file, 1400, outMime, 0.82).then(function (blob) {
      return uploadBinary("/api/media", blob, {
        "Content-Type": outMime,
        "X-Media-Kind": "image",
        "X-Filename": (file.name || "photo.jpg").slice(0, 100)
      });
    }).then(function (res) {
      S.uploadingMedia = false;
      pg.media = pg.media || [];
      var item = {
        id: uid("pm"),
        mediaId: res.id,
        kind: "image",
        mime: res.mime || outMime,
        frame: "tape",
        caption: "",
        x: 0.5 + (Math.random() * 0.1 - 0.05),
        y: 0.44 + (Math.random() * 0.1 - 0.05),
        w: 0.48,
        rot: Math.round(Math.random() * 8 - 4)
      };
      pg.media.push(item);
      S.selectedMediaId = item.id;
      S.selectedStickerId = "";
      S.selectedTextBoxId = "";
      S.editingTextBoxId = "";
      touchPage(pg);
      render();
      toast("Added photo to page 📷");
    }).catch(function (err) {
      S.uploadingMedia = false;
      toast(err.message || "Couldn't upload photo.");
    });
  }

  function openCustomStickerPicker() {
    var inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/png,image/webp,image/jpeg,image/gif";
    inp.style.display = "none";
    document.body.appendChild(inp);
    inp.addEventListener("change", function () {
      var file = inp.files && inp.files[0];
      inp.remove();
      if (!file) return;
      S.uploadingSticker = true;
      toast("Saving custom sticker…");
      // Preserve PNG transparency by encoding custom stickers as PNG at max 400px
      resizeImageToBlob(file, 400, "image/png", 0.92).then(function (blob) {
        var cleanName = (file.name || "My Sticker").replace(/\.[^.]+$/, "").slice(0, 40) || "My Sticker";
        return uploadBinary("/api/stickers", blob, {
          "Content-Type": "image/png",
          "X-Sticker-Name": cleanName
        });
      }).then(function (res) {
        S.uploadingSticker = false;
        if (res && res.sticker) {
          S.customStickers.unshift(res.sticker);
          S.stickerTab = "custom";
          render();
          toast("Saved to My Stickers ✨");
        }
      }).catch(function (err) {
        S.uploadingSticker = false;
        toast(err.message || "Couldn't save custom sticker.");
      });
    });
    inp.click();
  }

  function deleteCustomStickerFromLibrary(id) {
    S.customStickers = S.customStickers.filter(function (s) { return s.id !== id; });
    S.pages.forEach(function (p) {
      if (!p || !Array.isArray(p.stickers)) return;
      var before = p.stickers.length;
      p.stickers = p.stickers.filter(function (stk) { return stk.customId !== id; });
      if (p.stickers.length !== before) touchPage(p);
    });
    render();
    api("/api/stickers/" + encodeURIComponent(id), { method: "DELETE" }).catch(function (err) {
      toast((err && err.message) || "Couldn’t delete that sticker on the server.");
    });
    toast("Removed custom sticker");
  }

  function addTextBoxToPage(pg, opts) {
    var target = pg || primaryVisiblePage();
    if (!target) {
      toast("Open a journal page first to type.");
      return;
    }
    opts = opts || {};
    target.textBoxes = target.textBoxes || [];
    var tb = {
      id: uid("tb"),
      text: opts.text !== undefined ? opts.text : "",
      font: opts.font || "caveat",
      size: opts.size || 28,
      color: opts.color || "#2a211a",
      align: opts.align || "left",
      x: opts.x !== undefined ? opts.x : (0.5 + (Math.random() * 0.1 - 0.05)),
      y: opts.y !== undefined ? opts.y : (0.34 + (Math.random() * 0.12 - 0.06)),
      w: opts.w || 0.56,
      rot: opts.rot || 0
    };
    target.textBoxes.push(tb);
    S.mode = "edit";
    S.selectedTextBoxId = tb.id;
    S.editingTextBoxId = tb.id;
    S.selectedStickerId = "";
    S.selectedMediaId = "";
    touchPage(target);
    render();
  }

  function findSelectedTextBox() {
    if (!S.selectedTextBoxId) return null;
    var vis = visiblePages();
    for (var i = 0; i < vis.length; i++) {
      var list = vis[i].textBoxes || [];
      for (var j = 0; j < list.length; j++) {
        if (list[j].id === S.selectedTextBoxId) return { page: vis[i], box: list[j] };
      }
    }
    return null;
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
      var ac = a.createdAt || 0;
      var bc = b.createdAt || 0;
      if (ac !== bc) return ac - bc;
      return String(a.id || "").localeCompare(String(b.id || ""));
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
      S.syncError = "";
      updateSyncBadge();
    }).catch(function (err) {
      S.syncState = "offline";
      S.syncError = (err && err.message) || "Sync failed.";
      updateSyncBadge();
      toast(S.syncError, "Retry", syncNow);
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
      customId: opts.customId || "",
      x: 0.52 + (Math.random() * 0.24 - 0.12),
      y: 0.24 + (Math.random() * 0.2 - 0.1),
      rot: Math.round(Math.random() * 16 - 8),
      scale: 1
    };
    pg.stickers.push(stk);
    S.selectedStickerId = stk.id;
    S.selectedMediaId = "";
    S.selectedTextBoxId = "";
    S.editingTextBoxId = "";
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

  function stopAudioTracks() {
    if (!audioStream) return;
    audioStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
    audioStream = null;
  }

  function startAudioRecord() {
    if (S.recording || mediaRecorder) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast("Mic isn't available here — type your journal prompt instead!");
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (S.modal !== "voice") {
        stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
        return;
      }
      audioStream = stream;
      audioChunks = [];
      try {
        mediaRecorder = new MediaRecorder(stream);
      } catch (e) {
        stopAudioTracks();
        toast("Mic isn't available here — type your journal prompt instead!");
        return;
      }
      S.recording = true;
      render();
      mediaRecorder.ondataavailable = function (e) { if (e.data && e.data.size > 0) audioChunks.push(e.data); };
      mediaRecorder.onstop = function () {
        stopAudioTracks();
        var blob = new Blob(audioChunks, { type: (mediaRecorder && mediaRecorder.mimeType) || "audio/webm" });
        mediaRecorder = null;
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
    try { if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop(); } catch (e) {
      stopAudioTracks();
      mediaRecorder = null;
      S.recording = false;
    }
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
    if (S.generating) return;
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
        theme: cur && cur.theme ? cur.theme : "white",
        mode: S.genMode,
        existingTitle: cur ? cur.title : ""
      }
    }).then(function (res) {
      S.generating = false;
      var list = (res && Array.isArray(res.pages) && res.pages.length)
        ? res.pages
        : (res && res.page ? [res.page] : []);
      if (!list.length) throw new Error("No page returned.");
      if (S.genMode === "append" && cur) {
        list.forEach(function (page, idx) {
          if (idx === 0) {
            cur.sections = (cur.sections || []).concat(page.sections || []);
            cur.stickers = (cur.stickers || []).concat(page.stickers || []);
            if (page.media) cur.media = (cur.media || []).concat(page.media);
            if (page.textBoxes) cur.textBoxes = (cur.textBoxes || []).concat(page.textBoxes);
            touchPage(cur);
          } else {
            S.pages.push(page);
          }
        });
        S.modal = "";
        S.promptText = "";
        saveLocal();
        scheduleSync();
        render();
        toast(list.length > 1 ? "Added blocks and " + (list.length - 1) + " extra page(s)." : "Added blocks to “" + cur.title + "” ✨");
      } else {
        S.pages = list.concat(S.pages);
        S.modal = "";
        S.promptText = "";
        saveLocal();
        scheduleSync();
        jumpToPageId(list[0].id);
        if (list.length > 1) {
          toast("Added " + list.length + " pages to your journal ✨");
        } else {
          toast("Created “" + list[0].title + "” ✨");
        }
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
      if (isPageDark(pg) && color === "#2a211a") color = "#f4eee4";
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
        on: { click: function () { rememberModalFocus(); S.modal = "templates"; render(); } }
      }, "＋ New"),
      h("button", {
        type: "button",
        cls: "chrome-btn" + (S.listening || S.recording ? " speak-live" : ""),
        title: "Speak or describe 1 or more pages to generate",
        on: { click: function () { rememberModalFocus(); S.modal = "voice"; render(); } }
      }, S.listening || S.recording ? "● Listening…" : "🎙️ Speak"),
      h("button", {
        type: "button",
        cls: "chrome-btn tool-btn",
        title: "Add a photo or video to the current page",
        on: { click: function () { openMediaPicker(primaryVisiblePage()); } }
      }, "📷 Photo/Video"),
      h("button", {
        type: "button",
        cls: "chrome-btn tool-btn",
        title: "Open built-in & custom stickers",
        on: {
          click: function () {
            var curPg = primaryVisiblePage();
            S.stickerTargetPageId = curPg ? curPg.id : "";
            rememberModalFocus();
            S.modal = "stickers";
            render();
          }
        }
      }, "✨ Stickers"),
      h("button", {
        type: "button",
        cls: "chrome-btn tool-btn",
        title: "Type a handwriting or cursive note on the page",
        on: { click: function () { addTextBoxToPage(primaryVisiblePage()); } }
      }, "Aa Type")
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

    var themePill = h("div", { cls: "seg-pill theme-pill", role: "group", "aria-label": "Paper theme mode" },
      h("button", {
        type: "button",
        title: "White mode — clean white dot-grid paper everywhere",
        "aria-pressed": S.themeMode === "white" ? "true" : "false",
        on: { click: function () { saveThemeMode("white"); render(); } }
      }, "☀ White"),
      h("button", {
        type: "button",
        title: "Dark mode — dark dot-grid journal paper",
        "aria-pressed": S.themeMode === "dark" ? "true" : "false",
        on: { click: function () { saveThemeMode("dark"); render(); } }
      }, "☾ Dark"),
      h("button", {
        type: "button",
        title: "Auto mode — uses each page’s chosen color (defaults to White)",
        "aria-pressed": S.themeMode === "auto" ? "true" : "false",
        on: { click: function () { saveThemeMode("auto"); render(); } }
      }, "Auto")
    );

    var rightGroup = h("div", { cls: "chrome-group" },
      themePill,
      modePill,
      layoutPill,
      h("button", {
        type: "button",
        cls: "sync-pill",
        title: S.syncError || "Sync status",
        on: { click: function () { syncNow(); } }
      },
        h("span", { cls: "sync-dot " + (S.syncState === "synced" ? "" : S.syncState) }),
        h("span", { cls: "sync-txt", text: S.syncState === "syncing" ? "Syncing…" : S.syncState === "offline" ? "Retry" : "Synced" })
      ),
      !preview() && window.WdGate && typeof WdGate.lock === "function"
        ? h("button", { type: "button", cls: "chrome-btn", title: "Lock journal", "aria-label": "Lock journal", on: { click: function () { WdGate.lock(); } } }, "🔒")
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

  function buildTextStyleBar() {
    var sel = findSelectedTextBox();
    if (!sel || S.mode === "draw") return null;
    var pg = sel.page;
    var tb = sel.box;

    var fontPills = h("div", { cls: "tsb-fonts", role: "group", "aria-label": "Handwriting font" },
      HANDWRITING_FONTS.map(function (f) {
        return h("button", {
          type: "button",
          cls: "tsb-font-pill" + (tb.font === f.id ? " is-on" : ""),
          style: "font-family:" + f.family,
          title: f.name,
          text: f.name,
          on: {
            click: function (ev) {
              ev.stopPropagation();
              tb.font = f.id;
              touchPage(pg);
              render();
            }
          }
        });
      })
    );

    var sizePresets = [
      { label: "S", val: 18 },
      { label: "M", val: 26 },
      { label: "L", val: 36 },
      { label: "XL", val: 48 }
    ];

    var controlsRow = h("div", { cls: "tsb-row" },
      h("div", { cls: "tsb-sizes", title: "Text size" },
        sizePresets.map(function (sp) {
          var isOn = Math.abs((tb.size || 26) - sp.val) <= 3;
          return h("button", {
            type: "button",
            cls: "tsb-size-btn" + (isOn ? " is-on" : ""),
            text: sp.label,
            on: {
              click: function (ev) {
                ev.stopPropagation();
                tb.size = sp.val;
                touchPage(pg);
                render();
              }
            }
          });
        })
      ),
      h("input", {
        type: "range",
        cls: "tsb-slider",
        min: 14,
        max: 64,
        value: tb.size || 26,
        title: "Font size",
        on: {
          input: function (ev) {
            tb.size = Number(ev.target.value) || 26;
            touchPage(pg);
            var el = document.querySelector('.textbox-node[data-tb-id="' + tb.id + '"]');
            if (el) el.style.fontSize = tb.size + "px";
          },
          change: function () { render(); }
        }
      }),
      h("div", { cls: "tsb-swatches", title: "Ink color" },
        TEXT_COLORS.map(function (c) {
          return h("button", {
            type: "button",
            cls: "tsb-swatch" + ((tb.color || "#2a211a").toLowerCase() === c.hex.toLowerCase() ? " is-on" : ""),
            style: "background:" + c.hex,
            title: c.name,
            on: {
              click: function (ev) {
                ev.stopPropagation();
                tb.color = c.hex;
                touchPage(pg);
                render();
              }
            }
          });
        })
      ),
      h("button", {
        type: "button",
        cls: "chrome-btn" + (pg.bodyFont === tb.font ? " is-active" : ""),
        title: "Apply this handwriting font to the page title & text",
        text: pg.bodyFont === tb.font ? "✓ Page Font" : "Page Font",
        on: {
          click: function (ev) {
            ev.stopPropagation();
            pg.bodyFont = pg.bodyFont === tb.font ? "" : tb.font;
            touchPage(pg);
            render();
          }
        }
      }),
      h("button", {
        type: "button",
        cls: "chrome-btn",
        title: "Duplicate text box",
        text: "⧉ Copy",
        on: {
          click: function (ev) {
            ev.stopPropagation();
            addTextBoxToPage(pg, {
              text: tb.text,
              font: tb.font,
              size: tb.size,
              color: tb.color,
              align: tb.align,
              x: Math.min(0.88, (tb.x || 0.5) + 0.05),
              y: Math.min(0.88, (tb.y || 0.35) + 0.06),
              w: tb.w,
              rot: tb.rot
            });
          }
        }
      }),
      h("button", {
        type: "button",
        cls: "chrome-btn",
        title: "Delete text box",
        text: "🗑️",
        on: {
          click: function (ev) {
            ev.stopPropagation();
            pg.textBoxes = (pg.textBoxes || []).filter(function (x) { return x.id !== tb.id; });
            S.selectedTextBoxId = "";
            S.editingTextBoxId = "";
            touchPage(pg);
            render();
          }
        }
      })
    );

    return h("div", { cls: "text-style-bar", role: "toolbar", "aria-label": "Text formatting" }, fontPills, controlsRow);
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
    var filters = [
      { id: "all", label: "All" },
      { id: "future", label: "Future Log" },
      { id: "monthly", label: "Monthly" },
      { id: "weekly", label: "Weekly" },
      { id: "daily", label: "Daily" },
      { id: "collections", label: "Collections" }
    ];
    var list = S.pages.map(function (pg, i) { return { pg: pg, num: i + 1, cat: pageCategory(pg) }; }).filter(function (row) {
      if (S.tocFilter && S.tocFilter !== "all" && row.cat !== S.tocFilter) return false;
      if (!q) return true;
      var hay = ((row.pg.title || "") + " " + (row.pg.subtitle || "") + " " + (row.pg.date || "")).toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    var keyLegend = h("div", { cls: "bujo-key-card", "aria-label": "Bullet Journal Key" },
      h("span", { cls: "bujo-key-label", text: "Key" }),
      h("div", { cls: "bujo-key-items" },
        h("span", { cls: "bujo-key-chip" }, h("b", { text: "•" }), " Task"),
        h("span", { cls: "bujo-key-chip" }, h("b", { text: "×" }), " Done"),
        h("span", { cls: "bujo-key-chip" }, h("b", { text: ">" }), " Migrated"),
        h("span", { cls: "bujo-key-chip" }, h("b", { text: "<" }), " Scheduled"),
        h("span", { cls: "bujo-key-chip" }, h("b", { text: "○" }), " Event"),
        h("span", { cls: "bujo-key-chip" }, h("b", { text: "–" }), " Note"),
        h("span", { cls: "bujo-key-chip is-flag" }, h("b", { text: "*" }), " Priority"),
        h("span", { cls: "bujo-key-chip is-flag" }, h("b", { text: "!" }), " Idea")
      )
    );

    var filterBar = h("div", { cls: "toc-filters", role: "tablist", "aria-label": "Index sections" },
      filters.map(function (f) {
        return h("button", {
          type: "button",
          role: "tab",
          cls: "toc-filter-chip" + (S.tocFilter === f.id ? " is-on" : ""),
          "aria-selected": S.tocFilter === f.id ? "true" : "false",
          text: f.label,
          on: { click: function () { S.tocFilter = f.id; render(); } }
        });
      })
    );

    var body = h("div", { cls: "page-body", "data-scroll-key": "toc" },
      h("div", { cls: "page-canvas-stage" },
        h("p", { cls: "toc-kicker", text: "Warren's Bullet Journal" }),
        h("div", { cls: "toc-header" },
          h("h2", { text: "Index" }),
          h("span", { cls: "pg-folio-tag", text: S.pages.length + (S.pages.length === 1 ? " page" : " pages") })
        ),
        keyLegend,
        filterBar,
        h("input", {
          type: "search",
          cls: "toc-search",
          placeholder: "Filter pages by title or date…",
          value: S.tocQuery,
          on: {
            input: function (e) {
              S.tocQuery = e.target.value;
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
                var pgColor = (row.pg.theme === "cream" && !row.pg.themePicked) ? "white" : (row.pg.theme || "white");
                var themeObj = THEMES.filter(function (t) { return t.id === pgColor; })[0] || THEMES[0];
                var numStr = row.num < 10 ? ("0" + row.num) : String(row.num);
                return h("li", null,
                  h("button", {
                    type: "button",
                    cls: "toc-item",
                    on: { click: function () { jumpToPageId(row.pg.id); } }
                  },
                    h("span", { cls: "toc-color-dot", style: "background:" + themeObj.dot, title: themeObj.label }),
                    h("span", { cls: "toc-title-wrap" },
                      h("span", { cls: "toc-title", text: row.pg.title || "Untitled Page" }),
                      h("span", { cls: "toc-sub", text: (row.pg.date || "") + (row.pg.sections ? " · " + row.pg.sections.length + " blocks" : "") })
                    ),
                    h("span", { cls: "toc-leader", "aria-hidden": "true" }),
                    h("span", { cls: "toc-mood", text: moodObj ? moodObj.emoji : "✨" }),
                    h("span", { cls: "toc-pnum", text: "p. " + numStr })
                  )
                );
              })
            : [h("li", { cls: "toc-empty" }, "No pages match this filter.")]
        ),
        h("div", { cls: "toc-cta-row" },
          h("button", { type: "button", cls: "chrome-btn accent", on: { click: function () { rememberModalFocus(); S.modal = "templates"; render(); } } }, "＋ Add New Page"),
          h("button", { type: "button", cls: "chrome-btn", on: { click: function () { rememberModalFocus(); S.modal = "voice"; render(); } } }, "🎙️ Speak a Spread"),
          h("button", { type: "button", cls: "chrome-btn", on: { click: function () { S.view = "cover"; render(); } } }, "📕 View Cover")
        )
      )
    );

    return h("article", { cls: "page is-index", "data-theme": effectivePageTheme(null) },
      h("div", { cls: "washi washi-sunshine" }),
      body,
      buildPageFooter(side, "Index")
    );
  }

  function buildEndpaperLeaf() {
    return h("article", { cls: "page", "data-theme": effectivePageTheme(null) },
      h("div", { cls: "washi washi-mint" }),
      h("div", { cls: "page-body" },
        h("div", { cls: "endpaper-body" },
          h("span", { style: "font-size:2.4rem" }, "✨"),
          h("h3", { text: "Next Blank Page" }),
          h("p", { text: "Pick a template or speak out loud to fill this facing page." }),
          h("div", { cls: "toc-cta-row", style: "justify-content:center" },
            h("button", { type: "button", cls: "chrome-btn accent", on: { click: function () { rememberModalFocus(); S.modal = "templates"; render(); } } }, "＋ Choose Template"),
            h("button", { type: "button", cls: "chrome-btn", on: { click: function () { rememberModalFocus(); S.modal = "voice"; render(); } } }, "🎙️ Speak a Page")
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
      (sec.items || []).forEach(function (it, itemIdx) {
        var sig = it.signifier || "task";
        var flag = it.flag || "";
        var row = h("div", { cls: "task-row" + (flag ? " has-flag-" + flag : "") },
          h("button", {
            type: "button",
            cls: "flag-btn" + (flag ? " is-" + flag : ""),
            title: FLAG_TITLE[flag] || FLAG_TITLE[""],
            "aria-label": FLAG_TITLE[flag] || FLAG_TITLE[""],
            text: FLAG_GLYPH[flag] || "·",
            on: {
              click: function () {
                var fi = FLAG_ORDER.indexOf(it.flag || "");
                it.flag = FLAG_ORDER[(fi + 1) % FLAG_ORDER.length];
                touchPage(pg);
                render();
              }
            }
          }),
          h("button", {
            type: "button",
            cls: "sig-btn sig-" + sig,
            title: SIG_TITLE[sig] || "Cycle bullet",
            "aria-label": SIG_TITLE[sig] || "Cycle bullet",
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
              cls: "task-input" + (sig === "done" ? " is-done" : "") + (sig === "migrated" || sig === "scheduled" ? " is-moved" : ""),
              value: it.text || "",
              placeholder: "Rapid-log bullet…",
              "data-item-id": it.id,
              on: {
                input: function (e) { it.text = e.target.value; autoResize(e.target); touchPage(pg); },
                keydown: function (e) {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    var nextId = uid("it");
                    sec.items.splice(itemIdx + 1, 0, { id: nextId, signifier: "task", flag: "", text: "" });
                    touchPage(pg);
                    render();
                    requestAnimationFrame(function () {
                      var el = document.querySelector('textarea[data-item-id="' + nextId + '"]');
                      if (el) el.focus();
                    });
                  } else if (e.key === "Backspace" && !e.target.value && sec.items.length > 1) {
                    e.preventDefault();
                    var prevId = itemIdx > 0 ? sec.items[itemIdx - 1].id : "";
                    sec.items.splice(itemIdx, 1);
                    touchPage(pg);
                    render();
                    if (prevId) {
                      requestAnimationFrame(function () {
                        var el = document.querySelector('textarea[data-item-id="' + prevId + '"]');
                        if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (err) {} }
                      });
                    }
                  }
                }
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
      var kindCls = stk.svgKey && SVG_DOODLE_KIND[stk.svgKey] ? (" is-" + SVG_DOODLE_KIND[stk.svgKey]) : "";
      var scale = stk.scale || 1;
      var node = h("div", {
        cls: "sticker-node" + kindCls + (selected ? " is-selected" : ""),
        style: "left:" + ((stk.x || 0.85) * 100) + "%;top:" + ((stk.y || 0.1) * 100) + "%;transform:translate(-50%,-50%) rotate(" + (stk.rot || 0) + "deg) scale(" + scale + ")"
      });
      if (stk.customId) {
        node.appendChild(h("img", {
          cls: "sticker-custom-img",
          src: customStickerUrl(stk.customId),
          alt: "Custom sticker",
          draggable: false
        }));
      } else if (stk.svgKey && SVG_DOODLES[stk.svgKey]) {
        node.innerHTML = SVG_DOODLES[stk.svgKey];
      } else {
        node.textContent = stk.emoji || "✨";
      }

      if (selected) {
        var ctrls = h("div", { cls: "item-controls", on: { pointerdown: function (ev) { ev.stopPropagation(); } } },
          h("button", { type: "button", title: "Smaller", text: "−", on: { click: function (ev) { ev.stopPropagation(); stk.scale = Math.max(0.4, Math.round(((stk.scale || 1) - 0.15) * 100) / 100); touchPage(pg); renderStickersInto(layer, pg); } } }),
          h("button", { type: "button", title: "Larger", text: "+", on: { click: function (ev) { ev.stopPropagation(); stk.scale = Math.min(2.8, Math.round(((stk.scale || 1) + 0.15) * 100) / 100); touchPage(pg); renderStickersInto(layer, pg); } } }),
          h("button", { type: "button", title: "Rotate left", text: "↺", on: { click: function (ev) { ev.stopPropagation(); stk.rot = ((stk.rot || 0) - 15) % 360; touchPage(pg); renderStickersInto(layer, pg); } } }),
          h("button", { type: "button", title: "Rotate right", text: "↻", on: { click: function (ev) { ev.stopPropagation(); stk.rot = ((stk.rot || 0) + 15) % 360; touchPage(pg); renderStickersInto(layer, pg); } } }),
          h("button", { type: "button", cls: "del-btn", title: "Delete", text: "✕", on: { click: function (ev) { ev.stopPropagation(); pg.stickers = pg.stickers.filter(function (x) { return x.id !== stk.id; }); S.selectedStickerId = ""; touchPage(pg); renderStickersInto(layer, pg); } } })
        );
        node.appendChild(ctrls);

        var rHandle = h("div", { cls: "item-resize-handle", title: "Drag to resize" });
        rHandle.addEventListener("pointerdown", function (ev) {
          ev.stopPropagation();
          var startX = ev.clientX;
          var startScale = stk.scale || 1;
          try { rHandle.setPointerCapture(ev.pointerId); } catch (e) {}
          function onRM(me) {
            var dx = me.clientX - startX;
            stk.scale = Math.round(Math.min(2.8, Math.max(0.4, startScale + dx / 90)) * 100) / 100;
            node.style.transform = "translate(-50%,-50%) rotate(" + (stk.rot || 0) + "deg) scale(" + stk.scale + ")";
          }
          function onRU() {
            rHandle.removeEventListener("pointermove", onRM);
            rHandle.removeEventListener("pointerup", onRU);
            rHandle.removeEventListener("pointercancel", onRU);
            touchPage(pg);
            renderStickersInto(layer, pg);
          }
          rHandle.addEventListener("pointermove", onRM);
          rHandle.addEventListener("pointerup", onRU);
          rHandle.addEventListener("pointercancel", onRU);
        });
        node.appendChild(rHandle);
      }

      node.addEventListener("pointerdown", function (ev) {
        if (S.mode === "draw") return;
        ev.stopPropagation();
        var prevTextSel = S.selectedTextBoxId;
        S.selectedStickerId = stk.id;
        S.selectedMediaId = "";
        S.selectedTextBoxId = "";
        S.editingTextBoxId = "";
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
          if (prevTextSel) render();
          else renderStickersInto(layer, pg);
        }
        node.addEventListener("pointermove", onMove);
        node.addEventListener("pointerup", onUp);
        node.addEventListener("pointercancel", onUp);
      });

      layer.appendChild(node);
    });
    labelIconButtons(layer);
  }

  function renderMediaInto(layer, pg) {
    layer.innerHTML = "";
    (pg.media || []).forEach(function (item) {
      var selected = S.selectedMediaId === item.id;
      var wPct = Math.round((item.w || 0.48) * 1000) / 10;
      var node = h("div", {
        cls: "media-node" + (selected ? " is-selected" : ""),
        style: "left:" + ((item.x || 0.5) * 100) + "%;top:" + ((item.y || 0.45) * 100) + "%;width:" + wPct + "%;transform:translate(-50%,-50%) rotate(" + (item.rot || 0) + "deg)"
      });

      var cardCls = "media-card frame-" + (item.frame || (item.kind === "video" ? "clean" : "tape"));
      var card = h("div", { cls: cardCls });

      if (item.kind === "video") {
        var bar = h("div", { cls: "media-video-bar" },
          h("span", { text: "🎬 Video" }),
          h("span", { text: "⠿ drag" })
        );
        var vid = h("video", {
          cls: "media-video",
          src: mediaUrl(item.mediaId),
          controls: true,
          playsinline: true,
          preload: "metadata",
          on: { pointerdown: function (ev) { ev.stopPropagation(); } }
        });
        vid.setAttribute("playsinline", "");
        vid.setAttribute("webkit-playsinline", "");
        card.appendChild(bar);
        card.appendChild(vid);
      } else {
        card.appendChild(h("img", {
          cls: "media-img",
          src: mediaUrl(item.mediaId),
          alt: item.caption || "Journal photo",
          draggable: false
        }));
        if (item.frame === "polaroid") {
          var cap = h("input", {
            type: "text",
            cls: "media-polaroid-cap",
            value: item.caption || "",
            placeholder: "Write a caption…",
            on: {
              pointerdown: function (ev) { ev.stopPropagation(); },
              click: function (ev) { ev.stopPropagation(); },
              input: function (ev) { item.caption = ev.target.value; touchPage(pg); }
            }
          });
          card.appendChild(cap);
        }
      }
      node.appendChild(card);

      if (selected) {
        var frameOrder = ["tape", "polaroid", "clean"];
        var ctrls = h("div", { cls: "item-controls", on: { pointerdown: function (ev) { ev.stopPropagation(); } } },
          item.kind === "image"
            ? h("button", {
                type: "button",
                title: "Cycle photo frame (Tape / Polaroid / Clean)",
                text: item.frame === "polaroid" ? "🖼️ Polaroid" : item.frame === "clean" ? "⬜ Clean" : "🎀 Tape",
                on: {
                  click: function (ev) {
                    ev.stopPropagation();
                    var idx = frameOrder.indexOf(item.frame || "tape");
                    item.frame = frameOrder[(idx + 1) % frameOrder.length];
                    touchPage(pg);
                    renderMediaInto(layer, pg);
                  }
                }
              })
            : null,
          h("button", { type: "button", title: "Smaller", text: "−", on: { click: function (ev) { ev.stopPropagation(); item.w = Math.max(0.2, Math.round(((item.w || 0.48) - 0.06) * 100) / 100); touchPage(pg); renderMediaInto(layer, pg); } } }),
          h("button", { type: "button", title: "Larger", text: "+", on: { click: function (ev) { ev.stopPropagation(); item.w = Math.min(0.92, Math.round(((item.w || 0.48) + 0.06) * 100) / 100); touchPage(pg); renderMediaInto(layer, pg); } } }),
          h("button", { type: "button", title: "Rotate left", text: "↺", on: { click: function (ev) { ev.stopPropagation(); item.rot = ((item.rot || 0) - 6) % 360; touchPage(pg); renderMediaInto(layer, pg); } } }),
          h("button", { type: "button", title: "Rotate right", text: "↻", on: { click: function (ev) { ev.stopPropagation(); item.rot = ((item.rot || 0) + 6) % 360; touchPage(pg); renderMediaInto(layer, pg); } } }),
          h("button", {
            type: "button",
            cls: "del-btn",
            title: "Delete media",
            text: "✕",
            on: {
              click: function (ev) {
                ev.stopPropagation();
                pg.media = (pg.media || []).filter(function (x) { return x.id !== item.id; });
                S.selectedMediaId = "";
                touchPage(pg);
                renderMediaInto(layer, pg);
                api("/api/media/" + encodeURIComponent(item.mediaId), { method: "DELETE" }).catch(function () {});
              }
            }
          })
        );
        node.appendChild(ctrls);

        var rHandle = h("div", { cls: "item-resize-handle", title: "Drag to resize" });
        rHandle.addEventListener("pointerdown", function (ev) {
          ev.stopPropagation();
          var rect = layer.getBoundingClientRect();
          var startX = ev.clientX;
          var startW = item.w || 0.48;
          try { rHandle.setPointerCapture(ev.pointerId); } catch (e) {}
          function onRM(me) {
            var dw = ((me.clientX - startX) * 2) / Math.max(1, rect.width);
            item.w = Math.round(Math.min(0.92, Math.max(0.2, startW + dw)) * 1000) / 1000;
            node.style.width = (item.w * 100) + "%";
          }
          function onRU() {
            rHandle.removeEventListener("pointermove", onRM);
            rHandle.removeEventListener("pointerup", onRU);
            rHandle.removeEventListener("pointercancel", onRU);
            touchPage(pg);
            renderMediaInto(layer, pg);
          }
          rHandle.addEventListener("pointermove", onRM);
          rHandle.addEventListener("pointerup", onRU);
          rHandle.addEventListener("pointercancel", onRU);
        });
        node.appendChild(rHandle);
      }

      node.addEventListener("pointerdown", function (ev) {
        if (S.mode === "draw") return;
        ev.stopPropagation();
        var prevTextSel = S.selectedTextBoxId;
        S.selectedMediaId = item.id;
        S.selectedStickerId = "";
        S.selectedTextBoxId = "";
        S.editingTextBoxId = "";
        var moved = false;
        var rect = layer.getBoundingClientRect();
        var startClientX = ev.clientX;
        var startClientY = ev.clientY;
        var origX = item.x || 0.5;
        var origY = item.y || 0.45;
        try { node.setPointerCapture(ev.pointerId); } catch (e) {}

        function onMove(me) {
          var dx = me.clientX - startClientX;
          var dy = me.clientY - startClientY;
          if (!moved && Math.hypot(dx, dy) < 4) return;
          moved = true;
          var nx = origX + dx / Math.max(1, rect.width);
          var ny = origY + dy / Math.max(1, rect.height);
          item.x = Math.round(Math.min(0.94, Math.max(0.06, nx)) * 1000) / 1000;
          item.y = Math.round(Math.min(0.94, Math.max(0.06, ny)) * 1000) / 1000;
          node.style.left = (item.x * 100) + "%";
          node.style.top = (item.y * 100) + "%";
        }
        function onUp() {
          node.removeEventListener("pointermove", onMove);
          node.removeEventListener("pointerup", onUp);
          node.removeEventListener("pointercancel", onUp);
          if (moved) touchPage(pg);
          if (prevTextSel) render();
          else renderMediaInto(layer, pg);
        }
        node.addEventListener("pointermove", onMove);
        node.addEventListener("pointerup", onUp);
        node.addEventListener("pointercancel", onUp);
      });

      layer.appendChild(node);
    });
    labelIconButtons(layer);
  }

  function renderTextBoxesInto(layer, pg) {
    layer.innerHTML = "";
    (pg.textBoxes || []).forEach(function (tb) {
      var selected = S.selectedTextBoxId === tb.id;
      var editing = S.editingTextBoxId === tb.id;
      var wPct = Math.round((tb.w || 0.54) * 1000) / 10;
      var fam = fontFamilyFor(tb.font);
      var node = h("div", {
        cls: "textbox-node" + (selected ? " is-selected" : "") + (editing ? " is-editing" : ""),
        "data-tb-id": tb.id,
        style: "left:" + ((tb.x || 0.5) * 100) + "%;top:" + ((tb.y || 0.35) * 100) + "%;width:" + wPct + "%;font-family:" + fam + ";font-size:" + (tb.size || 26) + "px;color:" + (tb.color || "#2a211a") + ";text-align:" + (tb.align || "left") + ";transform:translate(-50%,-50%) rotate(" + (tb.rot || 0) + "deg)"
      });

      if (editing) {
        var ta = h("textarea", {
          cls: "textbox-input",
          rows: 1,
          value: tb.text || "",
          placeholder: "Type something cute…",
          on: {
            pointerdown: function (ev) { ev.stopPropagation(); },
            click: function (ev) { ev.stopPropagation(); },
            input: function (ev) {
              tb.text = ev.target.value;
              autoResize(ev.target);
              touchPage(pg);
            }
          }
        });
        node.appendChild(ta);
        requestAnimationFrame(function () {
          autoResize(ta);
          ta.focus();
        });
      } else {
        var hasText = !!(tb.text && tb.text.trim());
        node.appendChild(h("div", {
          cls: "textbox-display" + (hasText ? "" : " is-placeholder"),
          text: hasText ? tb.text : "Tap Edit to type…"
        }));
      }

      if (selected) {
        var ctrls = h("div", { cls: "item-controls", on: { pointerdown: function (ev) { ev.stopPropagation(); } } },
          h("button", {
            type: "button",
            title: editing ? "Done typing" : "Edit text",
            text: editing ? "✓ Done" : "✏️ Edit",
            on: {
              click: function (ev) {
                ev.stopPropagation();
                S.editingTextBoxId = editing ? "" : tb.id;
                renderTextBoxesInto(layer, pg);
              }
            }
          }),
          h("button", { type: "button", title: "Rotate left", text: "↺", on: { click: function (ev) { ev.stopPropagation(); tb.rot = ((tb.rot || 0) - 8) % 360; touchPage(pg); renderTextBoxesInto(layer, pg); } } }),
          h("button", { type: "button", title: "Rotate right", text: "↻", on: { click: function (ev) { ev.stopPropagation(); tb.rot = ((tb.rot || 0) + 8) % 360; touchPage(pg); renderTextBoxesInto(layer, pg); } } }),
          h("button", {
            type: "button",
            cls: "del-btn",
            title: "Delete text box",
            text: "✕",
            on: {
              click: function (ev) {
                ev.stopPropagation();
                pg.textBoxes = (pg.textBoxes || []).filter(function (x) { return x.id !== tb.id; });
                S.selectedTextBoxId = "";
                S.editingTextBoxId = "";
                touchPage(pg);
                render();
              }
            }
          })
        );
        node.appendChild(ctrls);

        var rHandle = h("div", { cls: "item-resize-handle", title: "Drag to resize width" });
        rHandle.addEventListener("pointerdown", function (ev) {
          ev.stopPropagation();
          var rect = layer.getBoundingClientRect();
          var startX = ev.clientX;
          var startW = tb.w || 0.54;
          try { rHandle.setPointerCapture(ev.pointerId); } catch (e) {}
          function onRM(me) {
            var dw = ((me.clientX - startX) * 2) / Math.max(1, rect.width);
            tb.w = Math.round(Math.min(0.92, Math.max(0.2, startW + dw)) * 1000) / 1000;
            node.style.width = (tb.w * 100) + "%";
          }
          function onRU() {
            rHandle.removeEventListener("pointermove", onRM);
            rHandle.removeEventListener("pointerup", onRU);
            rHandle.removeEventListener("pointercancel", onRU);
            touchPage(pg);
            renderTextBoxesInto(layer, pg);
          }
          rHandle.addEventListener("pointermove", onRM);
          rHandle.addEventListener("pointerup", onRU);
          rHandle.addEventListener("pointercancel", onRU);
        });
        node.appendChild(rHandle);
      }

      if (!editing) {
        var lastTap = 0;
        node.addEventListener("pointerdown", function (ev) {
          if (S.mode === "draw") return;
          ev.stopPropagation();
          var now = Date.now();
          if (now - lastTap < 340) {
            S.selectedTextBoxId = tb.id;
            S.editingTextBoxId = tb.id;
            render();
            return;
          }
          lastTap = now;
          var wasSelected = S.selectedTextBoxId === tb.id;
          S.selectedTextBoxId = tb.id;
          S.selectedStickerId = "";
          S.selectedMediaId = "";
          var moved = false;
          var rect = layer.getBoundingClientRect();
          var startClientX = ev.clientX;
          var startClientY = ev.clientY;
          var origX = tb.x || 0.5;
          var origY = tb.y || 0.35;
          try { node.setPointerCapture(ev.pointerId); } catch (e) {}

          function onMove(me) {
            var dx = me.clientX - startClientX;
            var dy = me.clientY - startClientY;
            if (!moved && Math.hypot(dx, dy) < 5) return;
            moved = true;
            var nx = origX + dx / Math.max(1, rect.width);
            var ny = origY + dy / Math.max(1, rect.height);
            tb.x = Math.round(Math.min(0.94, Math.max(0.06, nx)) * 1000) / 1000;
            tb.y = Math.round(Math.min(0.94, Math.max(0.06, ny)) * 1000) / 1000;
            node.style.left = (tb.x * 100) + "%";
            node.style.top = (tb.y * 100) + "%";
          }
          function onUp() {
            node.removeEventListener("pointermove", onMove);
            node.removeEventListener("pointerup", onUp);
            node.removeEventListener("pointercancel", onUp);
            if (moved) touchPage(pg);
            if (!wasSelected) render();
            else renderTextBoxesInto(layer, pg);
          }
          node.addEventListener("pointermove", onMove);
          node.addEventListener("pointerup", onUp);
          node.addEventListener("pointercancel", onUp);
        });
      }

      layer.appendChild(node);
    });
    labelIconButtons(layer);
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

    var chosenPageColor = (pg.theme === "cream" && !pg.themePicked) ? "white" : (pg.theme || "white");
    var themeDots = h("div", { cls: "pg-theme-dots", role: "group", "aria-label": "Page paper color", title: "Page paper color (shown in Auto mode)" },
      THEMES.map(function (t) {
        return h("button", {
          type: "button",
          cls: "pg-theme-dot" + (chosenPageColor === t.id ? " is-on" : ""),
          title: t.label + (S.themeMode !== "auto" ? " (switch to Auto to preview)" : ""),
          "aria-label": "Page color: " + t.label,
          "aria-pressed": chosenPageColor === t.id ? "true" : "false",
          style: "background:" + t.dot,
          on: {
            click: function () {
              pg.theme = t.id;
              pg.themePicked = (t.id !== "white");
              touchPage(pg);
              render();
              if (S.themeMode !== "auto") {
                toast("Page color saved (" + t.label + ").", "Use Auto", function () {
                  saveThemeMode("auto");
                  render();
                });
              }
            }
          }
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
            "aria-label": m.label,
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
            "aria-label": "Energy " + n,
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
        text: "📷 Photo/Video",
        on: { click: function () { openMediaPicker(pg); } }
      }),
      h("button", {
        type: "button",
        cls: "pg-chip-btn",
        text: "✨ Sticker",
        on: { click: function () { rememberModalFocus(); S.stickerTargetPageId = pg.id; S.modal = "stickers"; render(); } }
      }),
      h("button", {
        type: "button",
        cls: "pg-chip-btn",
        text: "Aa Type",
        on: { click: function () { addTextBoxToPage(pg); } }
      }),
      S.pages.length > 1
        ? h("button", { type: "button", cls: "pg-chip-btn danger", text: "🗑️ Delete", on: { click: function () { deletePage(pg.id); } } })
        : null
    );

    var mediaLayer = h("div", { cls: "media-layer" });
    var stickersLayer = h("div", { cls: "stickers-layer" });
    var textBoxesLayer = h("div", { cls: "textboxes-layer" });
    var inkCanvas = h("canvas", { cls: "ink-canvas" + (S.mode === "draw" ? " is-drawing" : "") });

    var stage = h("div", {
      cls: "page-canvas-stage",
      on: {
        click: function () {
          var hadText = !!(S.selectedTextBoxId || S.editingTextBoxId);
          if (S.selectedStickerId) {
            S.selectedStickerId = "";
            renderStickersInto(stickersLayer, pg);
          }
          if (S.selectedMediaId) {
            S.selectedMediaId = "";
            renderMediaInto(mediaLayer, pg);
          }
          if (hadText) {
            S.selectedTextBoxId = "";
            S.editingTextBoxId = "";
            render();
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
      mediaLayer,
      stickersLayer,
      textBoxesLayer,
      inkCanvas
    );

    renderMediaInto(mediaLayer, pg);
    renderStickersInto(stickersLayer, pg);
    renderTextBoxesInto(textBoxesLayer, pg);
    setupPageCanvas(inkCanvas, stage, pg);
    requestAnimationFrame(function () { autoResize(titleTa); autoResize(subTa); });

    var padNum = pageNum < 10 ? ("0" + pageNum) : String(pageNum);
    var folioLabel = side === "only" ? ("p. " + padNum + " / " + S.pages.length) : ("p. " + padNum);
    var pageFontCls = pg.bodyFont ? (" pg-font-" + pg.bodyFont) : "";
    var effTheme = effectivePageTheme(pg);
    return h("article", { cls: "page" + pageFontCls, "data-theme": effTheme, "data-page-color": chosenPageColor, "data-page-id": pg.id },
      h("div", { cls: "washi washi-" + (pg.washiColor || "coral") }),
      h("div", { cls: "page-body" + (S.mode === "draw" ? " draw-locked" : ""), "data-scroll-key": pg.id }, stage),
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

  function rememberModalFocus() {
    var node = document.activeElement;
    modalReturnFocus = node ? { title: node.getAttribute("title") || "", text: (node.textContent || "").trim() } : null;
  }

  function restoreModalFocus() {
    var saved = modalReturnFocus;
    modalReturnFocus = null;
    if (!saved) return;
    var nodes = document.querySelectorAll("button, [href], input, select, textarea");
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if ((saved.title && node.getAttribute("title") === saved.title) || (!saved.title && saved.text && (node.textContent || "").trim() === saved.text)) {
        try { node.focus(); } catch (e) {}
        return;
      }
    }
  }

  function buildModal() {
    if (!S.modal) return null;

    var close = function () {
      if (S.listening) stopSpeech();
      if (S.recording) stopAudioRecord();
      S.modal = "";
      render();
      restoreModalFocus();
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
          h("h3", { text: "🎙️ AI Journal Spread Generator" }),
          h("button", { type: "button", cls: "modal-close", text: "✕", on: { click: close } })
        ),
        h("textarea", {
          id: "bj-prompt",
          cls: "voice-textarea",
          value: S.promptText,
          placeholder: "Describe 1 page or a whole multi-page set — e.g. “Plan April with a monthly calendar, habit tracker, and 4 weekly spreads”",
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
          }, S.generating ? "Creating…" : "✨ Generate")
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
      var allTabs = STICKER_PACKS.map(function (p) { return { id: p.id, label: p.label }; })
        .concat([{ id: "custom", label: "⭐ My Stickers (" + S.customStickers.length + ")" }]);

      var tabsBar = h("div", { cls: "stk-tabs", role: "tablist" },
        allTabs.map(function (t) {
          return h("button", {
            type: "button",
            cls: "stk-tab" + (S.stickerTab === t.id ? " is-on" : ""),
            text: t.label,
            on: { click: function () { S.stickerTab = t.id; render(); } }
          });
        })
      );

      var uploadRow = h("div", { cls: "stk-upload-row" },
        h("span", { cls: "stk-upload-hint", text: "Upload your own PNG, WebP, or photo sticker (transparent PNGs preserved!)" }),
        h("button", {
          type: "button",
          cls: "chrome-btn accent",
          disabled: S.uploadingSticker,
          text: S.uploadingSticker ? "Saving…" : "＋ Add Sticker",
          on: { click: openCustomStickerPicker }
        })
      );

      var gridBody;
      if (S.stickerTab === "custom") {
        if (!S.customStickers.length) {
          gridBody = h("p", {
            cls: "blank-hint",
            text: "No custom stickers yet — tap ＋ Add Sticker above to upload your own!"
          });
        } else {
          gridBody = h("div", { cls: "stk-grid-rich" },
            S.customStickers.map(function (cs) {
              return h("div", {
                cls: "stk-pick-card",
                title: cs.name || "Custom sticker",
                on: { click: function () { addStickerToPage(targetPg, { customId: cs.id }); } }
              },
                h("img", { src: customStickerUrl(cs.id), alt: cs.name || "Custom sticker" }),
                h("span", { cls: "stk-pick-label", text: cs.name || "Sticker" }),
                h("button", {
                  type: "button",
                  cls: "stk-custom-del",
                  title: "Delete from My Stickers",
                  text: "✕",
                  on: {
                    click: function (ev) {
                      ev.stopPropagation();
                      deleteCustomStickerFromLibrary(cs.id);
                    }
                  }
                })
              );
            })
          );
        }
      } else {
        var activePack = STICKER_PACKS.filter(function (p) { return p.id === S.stickerTab; })[0] || STICKER_PACKS[0];
        gridBody = h("div", { cls: "stk-grid-rich" },
          activePack.items.map(function (item) {
            return h("button", {
              type: "button",
              cls: "stk-pick-card" + (item.kind === "washi" ? " is-washi" : ""),
              title: item.label,
              on: { click: function () { addStickerToPage(targetPg, { svgKey: item.key }); } }
            },
              h("span", { html: item.svg }),
              h("span", { cls: "stk-pick-label", text: item.label })
            );
          })
        );
      }

      cardContent = [
        h("div", { cls: "modal-head" },
          h("h3", { text: "✨ Sticker Tray" }),
          h("button", { type: "button", cls: "modal-close", text: "✕", on: { click: close } })
        ),
        tabsBar,
        uploadRow,
        gridBody
      ];
    }

    return h("div", {
      cls: "modal-backdrop",
      on: { click: function (e) { if (e.target === e.currentTarget) close(); } }
    }, h("div", { cls: "modal-card" + (S.modal === "stickers" ? " stk-modal-card" : "") }, cardContent));
  }

  /* ---------- Main Render ---------- */
  var lastRenderedSlot = -1;
  var lastRenderedView = "";
  var lastRenderWidth = 0;
  var lastRenderSpread = null;

  function render() {
    var root = document.getElementById("bujo");
    if (!root) return;
    root.hidden = false;
    applyThemeModeToDoc();

    var sameSpot = (S.slotIndex === lastRenderedSlot && S.view === lastRenderedView);
    var savedScrolls = {};
    var savedChromeScroll = 0;
    if (sameSpot) {
      root.querySelectorAll(".page-body[data-scroll-key]").forEach(function (el) {
        savedScrolls[el.getAttribute("data-scroll-key")] = el.scrollTop;
      });
      var prevChrome = root.querySelector(".book-chrome");
      if (prevChrome) savedChromeScroll = prevChrome.scrollLeft;
    }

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

    var wrap = h("div", { cls: "book-wrap", "data-layout": spread ? "spread" : "single", "data-theme-mode": S.themeMode },
      buildChrome(),
      buildInkBar(),
      buildTextStyleBar(),
      h("div", { cls: "book-stage" }, bookEl),
      buildModal()
    );

    root.innerHTML = "";
    root.appendChild(wrap);
    labelIconButtons(root);

    lastRenderedSlot = S.slotIndex;
    lastRenderedView = S.view;
    lastRenderWidth = window.innerWidth;
    lastRenderSpread = spread;

    if (sameSpot) {
      root.querySelectorAll(".page-body[data-scroll-key]").forEach(function (el) {
        var k = el.getAttribute("data-scroll-key");
        if (savedScrolls[k]) el.scrollTop = savedScrolls[k];
      });
      var nextChrome = root.querySelector(".book-chrome");
      if (nextChrome && savedChromeScroll) nextChrome.scrollLeft = savedChromeScroll;
    }
  }

  function labelIconButtons(root) {
    root.querySelectorAll("button").forEach(function (btn) {
      if (btn.getAttribute("aria-label")) return;
      var text = (btn.textContent || "").replace(/\s+/g, " ").trim();
      var title = btn.getAttribute("title") || "";
      var iconOnly = text.length > 0 && text.length <= 2 && !/[A-Za-z0-9]/.test(text);
      if (!iconOnly && text !== "✕" && text !== "×") return;
      if (btn.classList.contains("modal-close")) btn.setAttribute("aria-label", "Close");
      else if (title) btn.setAttribute("aria-label", title);
      else if (text === "✕" || text === "×") btn.setAttribute("aria-label", "Delete");
      else if (text === "+" || text === "＋") btn.setAttribute("aria-label", "Add");
      else if (text === "−") btn.setAttribute("aria-label", "Smaller");
      else btn.setAttribute("aria-label", title || text);
    });
  }

  /* ---------- Interactive Apple Books Drag-to-Curl & Keyboard Page Turning ---------- */
  function wireSwipe(bookEl) {
    var ptr = null;

    function calcSpeed(p, dir) {
      var trail = p && p.trail;
      if (!trail || trail.length < 2) return 0;
      var last = trail[trail.length - 1];
      if (performance.now() - last[1] > 120) return 0;
      var first = trail[0];
      for (var i = trail.length - 2; i >= 0; i--) {
        first = trail[i];
        if (last[1] - trail[i][1] >= 80) break;
      }
      var dt = last[1] - first[1];
      if (dt <= 0) return 0;
      var vx = (last[0] - first[0]) / dt;
      return dir > 0 ? -vx : vx;
    }

    bookEl.addEventListener("pointerdown", function (ev) {
      if (S.mode === "draw" || S.modal || ev.pointerType === "pen") return;
      if (ev.button != null && ev.button !== 0) return;
      if (curlJob && curlJob.settling) return;
      var t = ev.target;
      if (t && t.closest) {
        if (t.closest("input, textarea, select, a, label, video, audio, [contenteditable], .sticker-node, .media-node, .textbox-node, .check-box, .sec-item-check, .horiz-habit-wrap, .mcal-wrap, .toc-filters, .pg-theme-dots")) return;
        var btn = t.closest("button");
        if (btn && !btn.classList.contains("cover-open-btn")) return;
      }
      ptr = {
        id: ev.pointerId,
        x: ev.clientX,
        y: ev.clientY,
        latestX: ev.clientX,
        latestY: ev.clientY,
        dir: 0,
        active: false,
        frame: 0,
        trail: []
      };
    });

    bookEl.addEventListener("pointermove", function (ev) {
      if (!ptr || ev.pointerId !== ptr.id) return;
      if (S.mode === "draw" || S.modal) { ptr = null; return; }
      if (ev.pointerType === "mouse" && ev.buttons === 0) { finishPtr(ev); return; }
      var dx = ev.clientX - ptr.x;
      var dy = ev.clientY - ptr.y;
      if (!ptr.active) {
        if (Math.abs(dy) >= 10 && Math.abs(dy) > Math.abs(dx) * 0.72) { ptr = null; return; }
        if (Math.abs(dx) < 18) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.35) { ptr = null; return; }
        var dir = dx < 0 ? 1 : -1;
        if (!canTurnBujo(dir)) { ptr = null; return; }
        ptr.dir = dir;
        ptr.active = true;
        var corner = bujoCornerFromY(bookEl, ptr.y);
        var job = startBujoCurl(dir, { interactive: true, corner: corner });
        if (!job) { ptr = null; return; }
        try { bookEl.setPointerCapture(ev.pointerId); } catch (e) {}
      }
      if (!ptr || !curlJob) return;
      ptr.latestX = ev.clientX;
      ptr.latestY = ev.clientY;
      ptr.trail.push([ev.clientX, performance.now()]);
      if (ptr.trail.length > 8) ptr.trail.shift();
      if (!ptr.frame) {
        ptr.frame = requestAnimationFrame(function () {
          if (!ptr || !curlJob) return;
          ptr.frame = 0;
          curlJob.curl.setPointer(ptr.latestX, ptr.latestY);
        });
      }
      ev.preventDefault();
    });

    function finishPtr(ev) {
      if (!ptr || (ev && ev.pointerId != null && ev.pointerId !== ptr.id)) return;
      var active = ptr.active;
      var dir = ptr.dir;
      var lx = ptr.latestX;
      var ly = ptr.latestY;
      var speed = calcSpeed(ptr, dir);
      if (ptr.frame) cancelAnimationFrame(ptr.frame);
      ptr = null;
      if (!active || !curlJob) return;
      curlJob.curl.setPointer(lx, ly);
      var p = curlJob.curl.progress();
      var commit = p >= 0.32;
      if (speed > 0.28 && p > 0.04) commit = true;
      if (speed < -0.25) commit = false;
      if (ev && ev.type === "pointercancel") commit = p >= 0.45;
      curlJob.settling = true;
      curlJob.curl.finish(commit);
    }

    bookEl.addEventListener("pointerup", finishPtr);
    bookEl.addEventListener("pointercancel", finishPtr);
  }

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      var nextSpread = spreadMode();
      if (nextSpread !== lastRenderSpread || Math.abs(window.innerWidth - lastRenderWidth) > 24) {
        S.slotIndex = clampSlot(S.slotIndex);
        render();
      }
    }, 140);
  });

  window.addEventListener("keydown", function (ev) {
    if (S.modal) {
      if (ev.key === "Escape") {
        if (S.listening) stopSpeech();
        if (S.recording) stopAudioRecord();
        S.modal = "";
        render();
        restoreModalFocus();
      }
      return;
    }
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (ev.key === "ArrowRight") { ev.preventDefault(); turnPage(1); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault(); turnPage(-1); }
  });

  function bindKeyboardInset() {
    if (window.visualViewport) {
      var apply = function () {
        var vv = window.visualViewport;
        var inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        document.documentElement.style.setProperty("--kb", inset + "px");
        document.documentElement.style.setProperty("--app-height", vv.height + "px");
        document.documentElement.style.setProperty("--app-top", Math.max(0, vv.offsetTop) + "px");
      };
      window.visualViewport.addEventListener("resize", apply);
      window.visualViewport.addEventListener("scroll", apply);
      apply();
    }
    var root = document.getElementById("bujo");
    if (root && !root._kbFocusBound) {
      root._kbFocusBound = true;
      root.addEventListener("focusin", function (ev) {
        var el = ev.target;
        if (!el || !el.closest || !el.closest(".page-body")) return;
        if (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA") return;
        setTimeout(function () {
          try { el.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {}
        }, 120);
      });
    }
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

    S.view = "book";
    S.slotIndex = spreadMode() ? 0 : (S.pages.length ? 1 : 0);
    bindKeyboardInset();
    render();

    ensureKeyHash().then(function () {
      render();
      return Promise.all([syncNow(), loadCustomStickers()]);
    }).then(function () {
      S.slotIndex = clampSlot(S.slotIndex);
      render();
    }).catch(function (err) {
      render();
      toast((err && err.message) || "Couldn’t unlock journal media.", "Retry", syncNow);
    });

    window.addEventListener("pagehide", function () {
      if (S.listening) stopSpeech();
      stopAudioRecord();
      stopAudioTracks();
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
