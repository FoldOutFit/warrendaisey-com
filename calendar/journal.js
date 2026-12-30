/* Calendar Journal view (/calendar/) — scrapbook cards with pictures and cute notes.
   Pictures and notes are per-event extras kept on this device (IndexedDB
   "wd-calendar-journal"). Nothing here writes to Google Calendar. */
(function () {
  "use strict";
  var DB_NAME = "wd-calendar-journal";
  var STORE = "extras";
  var ART_BASE = "journal/";
  var ART_V = "?v=1";
  var cache = {};
  var loaded = false;
  var loading = null;
  var urls = {};
  var version = 0;
  var onChange = function () {};
  var picker = null;
  var pickTarget = null;

  var CATS = [
    { key: "parking", emoji: "🅿️", words: ["parking", "park the car", "garage", "meter"] },
    { key: "birthday", emoji: "🎂", words: ["birthday", "bday", "b-day", "party", "celebration", "anniversary"] },
    { key: "cruise", emoji: "🚢", words: ["cruise", "ferry", "boat", "sail", "ship", "port"] },
    { key: "travel", emoji: "✈️", words: ["flight", "fly", "plane", "airport", "depart", "arriv", "boarding", "airline", "trip", "travel", "vacation", "hotel", "check-in", "checkout", "check out"] },
    { key: "train", emoji: "🚆", words: ["train", "amtrak", "metro", "subway", "rail", "septa", "bus"] },
    { key: "car", emoji: "🚗", words: ["drive", "road trip", "uber", "lyft", "car ride", "pickup", "pick up", "drop off", "dropoff"] },
    { key: "music", emoji: "🎸", words: ["namm", "music", "concert", "guitar", "band", "rehearsal", "piano", "gig", "show", "recital", "jam", "studio", "drum", "choir", "orchestra", "synth"] },
    { key: "gym", emoji: "🏋️", words: ["gym", "workout", "run", "yoga", "fitness", "swim", "exercise", "lift", "training", "basketball", "soccer", "tennis", "hike"] },
    { key: "health", emoji: "🩺", words: ["doctor", "dentist", "appointment", "clinic", "therapy", "checkup", "check-up", "physical", "pharmacy", "dr.", "dr ", "medical", "eye exam", "haircut"] },
    { key: "coffee", emoji: "☕", words: ["coffee", "cafe", "latte", "starbucks", "tea"] },
    { key: "food", emoji: "🍽️", words: ["lunch", "dinner", "breakfast", "brunch", "food", "restaurant", "meal", "pizza", "eat", "snack", "cook"] },
    { key: "movie", emoji: "🎬", words: ["movie", "film", "cinema", "theater", "theatre", "netflix", "watch"] },
    { key: "shopping", emoji: "🛍️", words: ["shop", "store", "mall", "groceries", "grocery", "buy", "amazon", "return", "target", "costco"] },
    { key: "holiday", emoji: "🎄", words: ["christmas", "holiday", "thanksgiving", "halloween", "easter", "new year", "hanukkah", "valentine"] },
    { key: "study", emoji: "📚", words: ["class", "lecture", "study", "exam", "quiz", "homework", "lab", "course", "school", "tutoring", "office hours", "seminar", "review session", "midterm", "final", "assignment", "lesson", "campus", "college", "library"] },
    { key: "club", emoji: "💬", words: ["club", "meeting", "meet", "call", "zoom", "sync", "standup", "stand-up", "1:1", "team", "group", "committee", "chat", "hangout", "hang out", "friends", "social"] },
    { key: "work", emoji: "💼", words: ["work", "interview", "shift", "job", "career", "internship", "intern", "office", "client", "recruit", "career fair", "conference", "networking", "professional", "presentation"] },
    { key: "home", emoji: "🏡", words: ["home", "family", "mom", "dad", "clean", "laundry", "chores", "house"] }
  ];
  var CAL_CATS = [
    [/class|school|course/i, "study"],
    [/club/i, "club"],
    [/travel|trip/i, "travel"],
    [/professional|work|career/i, "work"]
  ];
  var NOTES = {
    parking: ["Parked and ready to roll! 🅿️", "A little spot just for you. 🚗", "Parking mission: accomplished soon! ✨"],
    birthday: ["Time to celebrate! 🎂", "Cake, candles, and big smiles! 🎉", "Happy day for someone special! 🥳"],
    cruise: ["Smooth sailing ahead! 🚢", "All aboard for a little adventure! ⚓", "Ocean breeze and happy waves! 🌊"],
    travel: ["Adventure is calling! ✈️", "Pack your bags and your smile! 🧳", "Off to somewhere wonderful! 🗺️"],
    train: ["All aboard! 🚆", "Sit back and watch the world go by. 🛤️", "Choo choo, here we go! 🚉"],
    car: ["Buckle up, let's go! 🚗", "Road trip vibes! 🛣️", "Windows down, music up! 🎶"],
    music: ["Let the music play! 🎶", "Turn it up and have fun! 🎸", "Time to make some noise! 🥁"],
    gym: ["Strong and happy! 💪", "Move your body, feel great! 🏋️", "You've got this! 🌟"],
    health: ["Taking good care of you. 💙", "A little self-care goes a long way. 🩺", "Healthy and happy! 🌿"],
    coffee: ["Coffee time! ☕", "A warm cup and a cozy moment. ☕", "Sip, smile, repeat! 😊"],
    food: ["Yum, enjoy every bite! 😋", "Good food, good mood! 🍽️", "Treat yourself! 🍕"],
    movie: ["Popcorn ready! 🍿", "Lights, camera, fun! 🎬", "Enjoy the show! ✨"],
    shopping: ["Happy shopping! 🛍️", "Find something lovely today. ✨", "Treats and treasures await! 🛒"],
    holiday: ["Happy holidays! 🎄", "Cozy, sparkly, wonderful! ✨", "Celebrate the season! 🎁"],
    study: ["Time to learn something new! 📚", "Brain power on! ✏️", "You've got this, scholar! 🌟"],
    club: ["Good company ahead! 💬", "Time to connect and share ideas! 🤝", "Together is better! 🫶"],
    work: ["Go shine today! 💼", "Big things are happening! ✨", "Show them what you've got! 🚀"],
    home: ["Home sweet home. 🏡", "Cozy time! 🧸", "A little moment to recharge. 💛"],
    generic: ["Something lovely on the calendar! ✨", "A little moment to look forward to. 🌸", "Make it a great one! 💫", "Today has plans for you! 🌷"]
  };
  var TAPES = ["coral", "mint", "sunshine", "lilac", "sky", "rose"];

  function hash(text) {
    var h = 2166136261;
    text = String(text || "");
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function hasWord(text, word) {
    if (/[^a-z0-9]/.test(word.charAt(0)) || /[^a-z0-9]$/.test(word) || word.indexOf(" ") !== -1 || word.indexOf("-") !== -1) {
      return text.indexOf(word) !== -1;
    }
    var re = new RegExp("(^|[^a-z])" + word.replace(/[.*+?^()|[\]\\]/g, "\\$&"), "i");
    return re.test(text);
  }
  function category(event) {
    var title = String(event.title || "").toLowerCase();
    var extra = (String(event.location || "") + " " + String(event.description || "")).toLowerCase();
    var i, j;
    for (i = 0; i < CATS.length; i++) {
      for (j = 0; j < CATS[i].words.length; j++) if (hasWord(title, CATS[i].words[j])) return CATS[i].key;
    }
    var cal = String(event.calendarName || "");
    for (i = 0; i < CAL_CATS.length; i++) if (CAL_CATS[i][0].test(cal)) return CAL_CATS[i][1];
    for (i = 0; i < CATS.length; i++) {
      for (j = 0; j < CATS[i].words.length; j++) if (hasWord(extra, CATS[i].words[j])) return CATS[i].key;
    }
    return "generic";
  }
  function emojiFor(cat) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].key === cat) return CATS[i].emoji;
    return "✨";
  }
  function keyOf(event) {
    return String(event.calendarId || "primary") + "|" + String(event.recurringEventId || event.id || "");
  }
  function entry(event) { return cache[keyOf(event)] || null; }

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error("no idb")); return; }
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function loadExtras() {
    if (loaded) return Promise.resolve();
    if (loading) return loading;
    loading = openDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(STORE, "readonly");
        var store = tx.objectStore(STORE);
        var keys = store.getAllKeys();
        var vals = store.getAll();
        tx.oncomplete = function () {
          (keys.result || []).forEach(function (k, i) { cache[k] = vals.result[i]; });
          db.close();
          resolve();
        };
        tx.onerror = function () { db.close(); resolve(); };
      });
    }).catch(function () {}).then(function () {
      loaded = true;
      version += 1;
    });
    return loading;
  }
  function load() {
    return Promise.all([loadExtras(), loadPlaces()]);
  }
  function put(key, value) {
    var empty = !value || (!value.photo && typeof value.note !== "string");
    if (empty) delete cache[key]; else cache[key] = value;
    version += 1;
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, "readwrite");
        if (empty) tx.objectStore(STORE).delete(key);
        else tx.objectStore(STORE).put(value, key);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); reject(tx.error); };
      });
    });
  }
  function photoUrl(key, blob) {
    var slot = urls[key];
    if (slot && slot.blob === blob) return slot.url;
    if (slot) URL.revokeObjectURL(slot.url);
    var url = URL.createObjectURL(blob);
    urls[key] = { blob: blob, url: url };
    return url;
  }

  // ---- Place photos (calendar/journal/places/index.json) ----
  var PLACES_BASE = "journal/places/";
  var places = null;
  var placesLoading = null;
  var idHashes = {};
  function escapeRe(k) { return k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function loadPlaces() {
    if (places) return Promise.resolve();
    if (placesLoading) return placesLoading;
    placesLoading = fetch(PLACES_BASE + "index.json?v=2", { credentials: "same-origin" }).then(function (res) {
      return res.ok ? res.json() : null;
    }).then(function (json) {
      places = json && Array.isArray(json.places) ? json : { places: [], byId: {} };
      places.byId = places.byId || {};
      places._matchers = places.places.map(function (p) {
        var words = (p.keywords || []).map(function (kw) {
          var k = String(kw).toLowerCase().trim();
          // whole words only, so "mad" never matches inside "Mady"
          return new RegExp("(^|[^a-z0-9])" + escapeRe(k) + "(?![a-z0-9])", "i");
        });
        var codes = (p.codes || []).map(function (code) {
          // airport codes match only as uppercase whole words: LHR, MAD, JFK...
          return new RegExp("(^|[^A-Za-z0-9])" + escapeRe(String(code).trim().toUpperCase()) + "(?![A-Za-z0-9])");
        });
        return { words: words, codes: codes };
      });
      version += 1;
    }).catch(function () {
      places = { places: [], byId: {}, _matchers: [] };
    });
    return placesLoading;
  }
  function placeByFile(file) {
    if (!places) return null;
    for (var i = 0; i < places.places.length; i++) if (places.places[i].file === file) return places.places[i];
    return { file: file };
  }
  function matchText(text, looseCodes) {
    if (!places || !text) return null;
    var raw = String(text);
    var lower = raw.toLowerCase();
    for (var i = 0; i < places.places.length; i++) {
      var m = places._matchers[i];
      var j;
      for (j = 0; j < m.words.length; j++) if (m.words[j].test(lower)) return places.places[i];
      for (j = 0; j < m.codes.length; j++) if (m.codes[j].test(raw)) return places.places[i];
      // In flight-like events a lowercase code is fine, but still only as a whole word ("lax", never "Mady").
      if (looseCodes) {
        var codes = places.places[i].codes || [];
        for (j = 0; j < codes.length; j++) {
          var c = String(codes[j]).toLowerCase();
          if (new RegExp("(^|[^a-z0-9])" + escapeRe(c) + "(?![a-z0-9])").test(lower)) return places.places[i];
        }
      }
    }
    return null;
  }
  function isTravelCalendar(event) {
    return /travel|trip/i.test(String(event.calendarName || ""));
  }
  // Outside the Travel calendar, only flights, hotels/stays, transfers, and flight check-ins get place photos.
  function clearlyTravel(event) {
    if (isTravelCalendar(event)) return true;
    var title = String(event.title || "");
    if (/\b(flight|flights|airport|hotel|hostel|airbnb|resort|layover|transfer|taxi)\b/i.test(title)) return true;
    if (/\bstay at\b/i.test(title)) return true;
    if (/→/.test(title)) return true;
    if (/\bcheck[\s-]?in\b/i.test(title) && (/\b(online|flight|airline|airport)\b/i.test(title) || /\b[A-Z0-9]{2}\s?\d{1,4}\b/.test(title) || /→/.test(title))) return true;
    if (/\b(bus|train|shuttle|limousine)\b.*\bairport\b/i.test(title)) return true;
    return false;
  }
  function isFlightLike(event) {
    var title = String(event.title || "");
    return /\b(flight|flights|airport|transfer|taxi|layover|bus|train|shuttle)\b/i.test(title) || /→|->/.test(title) || /✈/.test(title) || /\bcheck[\s-]?in\b/i.test(title);
  }
  // Final destination of a route: text after the last arrow, or after the last " to " in a flight-like title.
  function destinationOf(event) {
    var fields = [String(event.title || ""), String(event.location || "")];
    for (var i = 0; i < fields.length; i++) {
      var parts = fields[i].split(/\s*(?:→|->|➔|➜|=>)\s*/);
      if (parts.length > 1) return parts[parts.length - 1];
    }
    if (isFlightLike(event)) {
      var m = /\bto\s+(.+)$/i.exec(fields[0]);
      if (m) return m[1];
    }
    return "";
  }
  function hashIds(list) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve();
    var todo = list.filter(function (ev) { return ev && ev.id && !idHashes[ev.id]; });
    if (!todo.length) return Promise.resolve();
    return Promise.all(todo.map(function (ev) {
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(ev.id))).then(function (buf) {
        idHashes[ev.id] = Array.prototype.map.call(new Uint8Array(buf), function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join("");
      });
    })).then(function () { version += 1; onChange(); });
  }
  function hashFallback(event) {
    if (!isTravelCalendar(event)) return null;
    var h = idHashes[event.id];
    if (h && places.byId[h]) return placeByFile(places.byId[h]);
    return null;
  }
  function placeFor(event) {
    if (!places || !clearlyTravel(event)) return null;
    var hit = null;
    var dest = destinationOf(event);
    if (dest) {
      hit = matchText(dest, isFlightLike(event));
      // A named destination with no photo must not fall back to the origin city.
      if (!hit) return hashFallback(event);
      return hit;
    }
    hit = matchText(event.title, isFlightLike(event));
    if (!hit) hit = matchText(event.location, isFlightLike(event));
    if (!hit) hit = matchText(event.description, isFlightLike(event));
    if (!hit) return hashFallback(event);
    return hit;
  }

  function autoNote(event, ctx) {
    var cat = category(event);
    var list = NOTES[cat] || NOTES.generic;
    var line = list[hash(keyOf(event) + "|" + (event.title || "")) % list.length];
    var title = String(event.title || "").trim();
    if (title && cat !== "birthday") {
      var start = ctx.parseWhen(event.start);
      var part = "";
      if (!event.allDay && start) {
        var h = Number(start.toLocaleTimeString("en-US", { timeZone: ctx.tz, hour: "numeric", hour12: false }));
        part = h < 12 ? "this morning" : h < 17 ? "this afternoon" : "tonight";
      }
      var where = String(event.location || "").split(",")[0].trim();
      if (where.length > 40) where = "";
      var tail = part ? " " + part.charAt(0).toUpperCase() + part.slice(1) : "";
      if (where) tail += (tail ? "," : "") + " at " + where;
      if (tail) line = line.trim() + (/[!?]/.test(line) ? "" : ".") + tail + ".";
    }
    return line;
  }
  function noteFor(event, ctx) {
    var e = entry(event);
    if (e && typeof e.note === "string") return { text: e.note, custom: true };
    return { text: autoNote(event, ctx), custom: false };
  }

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function cardHtml(event, index, ctx) {
    var key = keyOf(event);
    var cat = category(event);
    var e = entry(event);
    var color = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(event.color || "") ? event.color : "#c4553a";
    var tilt = [-1.3, 1.1, -0.6, 1.5, 0.8, -1.6][index % 6];
    var tape = TAPES[hash(key) % TAPES.length];
    var own = e && e.photo;
    var placePhoto = own ? null : placeFor(event);
    var src = own ? photoUrl(key, e.photo) : placePhoto ? PLACES_BASE + placePhoto.file + "?v=1" : ART_BASE + cat + ".svg" + ART_V;
    var credit = placePhoto && placePhoto.credit && !/^(cc0|public domain)/i.test(placePhoto.license || "") ? placePhoto.credit : "";
    var note = noteFor(event, ctx);
    var when = ctx.whenText(event);
    var place = String(event.location || "").trim();
    var calName = String(event.calendarName || "").trim();
    return '<article class="j-card' + (index % 2 ? " j-right" : "") + '" style="--tilt:' + tilt + 'deg;--cal:' + esc(color) + '">' +
      '<span class="j-tape j-tape-' + tape + '" aria-hidden="true"></span>' +
      '<button type="button" class="j-photo" data-j-photo="' + esc(key) + '" aria-label="' + esc("Change the picture for " + (event.title || "this event")) + '">' +
        '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false">' +
        '<span class="j-corner j-corner-tl" aria-hidden="true"></span><span class="j-corner j-corner-br" aria-hidden="true"></span>' +
        (credit ? '<span class="j-credit" title="' + esc(credit) + '">' + esc(credit) + "</span>" : "") +
        '<span class="j-photo-hint" aria-hidden="true">' + (own ? "📷 Change photo" : "📷 Add photo") + "</span>" +
      "</button>" +
      '<button type="button" class="event j-open" data-id="' + esc(event.id) + '" data-cal="' + esc(event.calendarId) + '">' +
        '<span class="j-kicker"><i style="background:' + esc(color) + '"></i>' + esc(emojiFor(cat) + (calName ? " " + calName : "")) + "</span>" +
        '<span class="j-title">' + esc(event.title || "(no title)") + "</span>" +
        '<span class="j-when">🕒 ' + esc(when) + "</span>" +
        (place ? '<span class="j-place">📍 ' + esc(place) + "</span>" : "") +
      "</button>" +
      '<button type="button" class="j-note' + (note.custom ? " custom" : "") + '" data-j-note="' + esc(key) + '" aria-label="' + esc("Edit the journal note for " + (event.title || "this event")) + '">' +
        '<span class="j-note-text">' + esc(note.text || "Tap to write a note…") + '</span><span class="j-note-edit" aria-hidden="true">✎</span>' +
      "</button>" +
    "</article>";
  }

  function dayHeader(ymd, count, ctx, today) {
    var dow = ctx.label(ymd, { weekday: "long" });
    var date = ctx.label(ymd, { month: "long", day: "numeric" });
    var year = ctx.label(ymd, { year: "numeric" });
    return '<header class="j-day-head' + (ymd === today ? " today" : "") + '">' +
      '<span class="j-dow">' + esc(dow) + (ymd === today ? ' <em>today ♡</em>' : "") + "</span>" +
      '<span class="j-date">' + esc(date) + '<small>' + esc(year) + "</small></span>" +
      '<span class="j-count">' + count + (count === 1 ? " plan" : " plans") + "</span>" +
      "</header>";
  }

  function html(ctx) {
    var groups = [];
    var seen = {};
    var index = 0;
    if (places && places.byId && Object.keys(places.byId).length) {
      var todo = [];
      ctx.days.forEach(function (ymd) { ctx.eventsOn(ymd).forEach(function (ev) { if (isTravelCalendar(ev)) todo.push(ev); }); });
      if (todo.some(function (ev) { return ev.id && !idHashes[ev.id]; })) hashIds(todo);
    }
    ctx.days.forEach(function (ymd) {
      var items = ctx.eventsOn(ymd).filter(function (event) {
        var k = String(event.calendarId) + "|" + String(event.id);
        if (seen[k]) return false;
        seen[k] = true;
        return true;
      });
      if (!items.length) return;
      groups.push({ ymd: ymd, items: items });
    });
    if (!groups.length) {
      return '<div class="journal"><div class="j-page j-empty"><p class="j-empty-title">Nothing here yet ✨</p><p>No plans in these two weeks. Flip ahead with › or add something fun!</p></div></div>';
    }
    var pages = ['<div class="j-page">', '<div class="j-page">'];
    var weights = [0, 0];
    var total = groups.reduce(function (sum, g) { return sum + 1 + g.items.length * 2.2; }, 0);
    var onRight = false;
    groups.forEach(function (group) {
      // Keep days in reading order: earlier days on the left page, later days on the right.
      var w = 1 + group.items.length * 2.2;
      if (!onRight && weights[0] > 0 && weights[0] + w / 2 > total / 2) onRight = true;
      var side = onRight ? 1 : 0;
      var body = dayHeader(group.ymd, group.items.length, ctx, ctx.today);
      group.items.forEach(function (event) { body += cardHtml(event, index++, ctx); });
      pages[side] += '<section class="j-day" data-j-day="' + esc(group.ymd) + '">' + body + "</section>";
      weights[side] += 1 + group.items.length * 2.2;
    });
    return '<div class="journal">' + pages[0] + "</div>" + pages[1] + "</div></div>";
  }

  function findByKey(key, ctx) {
    var list = ctx.allEvents();
    for (var i = 0; i < list.length; i++) if (keyOf(list[i]) === key) return list[i];
    return null;
  }

  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1000;
        var scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var w = Math.max(1, Math.round(img.naturalWidth * scale));
        var h = Math.max(1, Math.round(img.naturalHeight * scale));
        var canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        var g = canvas.getContext("2d");
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error("encode")); }, "image/jpeg", 0.84);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode")); };
      img.src = url;
    });
  }

  function ensurePicker() {
    if (picker) return picker;
    picker = document.createElement("input");
    picker.type = "file";
    picker.accept = "image/*";
    picker.id = "journal-photo-input";
    picker.hidden = true;
    document.body.appendChild(picker);
    picker.addEventListener("change", function () {
      var file = picker.files && picker.files[0];
      var target = pickTarget;
      picker.value = "";
      if (!file || !target) return;
      shrink(file).then(function (blob) {
        var prev = cache[target.key] || {};
        return put(target.key, Object.assign({}, prev, { photo: blob, updated: Date.now() }));
      }).then(function () {
        target.toast("Picture saved to your journal on this device.");
        onChange();
      }, function () {
        target.toast("That picture couldn’t be used. Try another photo.");
      });
    });
    return picker;
  }

  var sheet = null;
  function ensureSheet() {
    if (sheet) return sheet;
    sheet = document.createElement("dialog");
    sheet.id = "journal-sheet";
    sheet.innerHTML = '<form method="dialog" class="sheet-card j-sheet" id="journal-sheet-form"></form>';
    document.body.appendChild(sheet);
    return sheet;
  }
  function openPhotoSheet(key, event, ctx) {
    var dlg = ensureSheet();
    var form = dlg.querySelector("form");
    var e = cache[key];
    var own = !!(e && e.photo);
    var sheetPlace = own ? null : placeFor(event);
    form.innerHTML = "<h2>Journal picture</h2><p class=\"j-sheet-title\">" + esc(event.title || "(no title)") + "</p>" +
      '<div class="j-sheet-preview"><img src="' + esc(own ? photoUrl(key, e.photo) : sheetPlace ? PLACES_BASE + sheetPlace.file + "?v=1" : ART_BASE + category(event) + ".svg" + ART_V) + '" alt=""></div>' +
      '<div class="row editor-actions"><button class="btn" type="button" id="j-pick">' + (own ? "Choose a different photo" : "Choose my own photo") + "</button>" +
      (own ? '<button class="text-btn" type="button" id="j-unpick">Use the cute picture again</button>' : "") +
      '<button class="text-btn" type="button" id="j-close">Close</button></div>' +
      '<p class="zone-note">Pictures stay on this device and don’t change the Google Calendar event.</p>';
    form.querySelector("#j-pick").addEventListener("click", function () {
      dlg.close();
      pickTarget = { key: key, toast: ctx.toast };
      ensurePicker().click();
    });
    var un = form.querySelector("#j-unpick");
    if (un) un.addEventListener("click", function () {
      var prev = Object.assign({}, cache[key] || {});
      delete prev.photo;
      put(key, prev).then(function () { dlg.close(); ctx.toast("Back to the cute picture."); onChange(); }, function () { ctx.toast("Couldn’t remove that picture."); });
    });
    form.querySelector("#j-close").addEventListener("click", function () { dlg.close(); });
    dlg.showModal();
  }
  function openNoteSheet(key, event, ctx) {
    var dlg = ensureSheet();
    var form = dlg.querySelector("form");
    var note = noteFor(event, ctx);
    form.innerHTML = "<h2>Journal note</h2><p class=\"j-sheet-title\">" + esc(event.title || "(no title)") + "</p>" +
      '<label class="stack"><span class="visually-hidden">Note</span><textarea id="j-note-text" maxlength="240" rows="3">' + esc(note.text) + "</textarea></label>" +
      '<div class="row editor-actions"><button class="btn" type="button" id="j-note-save">Save note</button>' +
      (note.custom ? '<button class="text-btn" type="button" id="j-note-auto">Use the cute note again</button>' : "") +
      '<button class="text-btn" type="button" id="j-close">Cancel</button></div>' +
      '<p class="zone-note">Notes stay on this device and don’t change the Google Calendar event.</p>';
    form.querySelector("#j-note-save").addEventListener("click", function () {
      var text = String(form.querySelector("#j-note-text").value || "").trim().slice(0, 240);
      var prev = Object.assign({}, cache[key] || {});
      if (text === autoNote(event, ctx)) delete prev.note; else prev.note = text;
      put(key, prev).then(function () { dlg.close(); ctx.toast("Note saved to your journal."); onChange(); }, function () { ctx.toast("Couldn’t save that note."); });
    });
    var auto = form.querySelector("#j-note-auto");
    if (auto) auto.addEventListener("click", function () {
      var prev = Object.assign({}, cache[key] || {});
      delete prev.note;
      put(key, prev).then(function () { dlg.close(); onChange(); }, function () {});
    });
    form.querySelector("#j-close").addEventListener("click", function () { dlg.close(); });
    dlg.showModal();
  }

  function bind(ctx) {
    var body = document.getElementById("cal-body");
    if (!body) return;
    body.querySelectorAll("[data-j-photo]").forEach(function (node) {
      node.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var key = node.dataset.jPhoto;
        var event = findByKey(key, ctx);
        if (event) openPhotoSheet(key, event, ctx);
      });
    });
    body.querySelectorAll("[data-j-note]").forEach(function (node) {
      node.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var key = node.dataset.jNote;
        var event = findByKey(key, ctx);
        if (event) openNoteSheet(key, event, ctx);
      });
    });
  }

  window.CalJournal = {
    html: html,
    bind: bind,
    load: load,
    category: category,
    keyOf: keyOf,
    version: function () { return version; },
    isLoaded: function () { return loaded && !!places; },
    setOnChange: function (fn) { onChange = fn; },
    placeFor: placeFor,
    hashIds: hashIds
  };
})();
