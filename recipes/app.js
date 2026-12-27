(function () {
  var KEY = "wd-recipes-book-v1";
  var PREF = "wd-recipes-single";
  var mode = "describe";
  var heat = "stovetop";
  var CHAPTERS = [
    { id: "breakfast", name: "Breakfast" },
    { id: "appetizers", name: "Appetizers & Snacks" },
    { id: "soups", name: "Soups & Salads" },
    { id: "pasta", name: "Pasta" },
    { id: "chicken", name: "Chicken" },
    { id: "beef", name: "Beef & Pork" },
    { id: "seafood", name: "Seafood" },
    { id: "vegetarian", name: "Vegetarian" },
    { id: "sides", name: "Sides" },
    { id: "desserts", name: "Desserts" },
    { id: "drinks", name: "Drinks" },
    { id: "microwave", name: "Microwave Meals" }
  ];
  var busy = false;
  var message = "";
  var bad = false;
  var syncNote = "";
  var results = [];
  var asked = "";
  var aiOpen = false;
  var aiIndex = 0;
  var addedIds = {};
  var added = {};
  var recipes = [];
  var updatedAt = 0;
  var open = false;
  var unlocked = false;
  var page = 0;
  var singlePref = false;
  var armRemove = "";
  var photoDraft = "";
  var photoBusy = false;
  var photoMsg = "";
  var photoBad = false;
  var photoFile = null;
  var photoUrl = "";
  var photoShots = [];
  var freshShots = [];
  var photoIndex = 1;
  var photoTotal = 1;
  var photoRun = 0;
  var videoBusy = false;
  var videoMsg = "";
  var videoBad = false;
  var videoNote = "";
  var findQuery = "";
  var findMode = "all";
  var findOpen = false;
  var findHits = [];
  var findNote = "";
  var findRemote = [];
  var findTimer = 0;
  var sheetHeight = 0;
  var draftTouched = false;
  var fillBusy = false;
  var photoTimer = null;
  var draft = emptyDraft();
  var justOpened = false;
  var flipJob = null;
  var pointer = null;
  var gestureLock = false;
  var swallowClick = false;
  var swallowTimer = 0;
  var wheelAcc = 0;
  var wheelLock = false;
  var wheelTimer = 0;
  var toastTimer = 0;
  var edit = null;
  var VID_MAX_BYTES = 150 * 1024 * 1024;
  var VID_MAX_SECONDS = 240;
  var vid = { busy: false, label: "", pct: 0, msg: "", bad: false, run: 0 };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function uid() {
    return "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function emptyDraft() {
    return {
      title: "",
      photoUrl: "",
      photoData: "",
      ingredients: [{ amount: "", name: "" }, { amount: "", name: "" }, { amount: "", name: "" }],
      steps: ["", "", ""],
      stepImages: [],
      notes: "",
      heat: "stovetop",
      chapter: "",
      minutes: null,
      servings: null,
      minutesEstimated: false,
      servingsEstimated: false,
      partsNote: "",
      partsError: "",
      partsFilled: "",
      fillReady: false
    };
  }
  function recipeBlob(recipe) {
    return [recipe && recipe.title, recipe && recipe.summary, recipe && recipe.cuisine, recipe && recipe.notes]
      .concat((recipe && recipe.ingredients || []).map(function (item) { return item && item.name; }))
      .concat((recipe && recipe.steps || []).map(function (step) { return typeof step === "string" ? step : step && step.text; }))
      .join(" ")
      .toLowerCase();
  }
  function inferHeat(recipe) {
    if (recipe && (recipe.heat === "microwave" || recipe.heat === "oven" || recipe.heat === "stovetop")) return recipe.heat;
    var text = recipeBlob(recipe);
    if (/microwave/.test(text)) return "microwave";
    if (/\boven\b|\bbake|\broast|\bbroil/.test(text)) return "oven";
    return "stovetop";
  }
  function assignChapter(recipe) {
    var known = CHAPTERS.filter(function (chapter) { return chapter.id === (recipe && recipe.chapter); })[0];
    if (known) return known.id;
    var text = recipeBlob(recipe);
    // The dish's own name decides first, so "juice of a lemon" in a pasta's
    // steps never files it under Drinks.
    var named = [recipe && recipe.title, recipe && recipe.cuisine].join(" ").toLowerCase();
    var rules = [
      ["drinks", /cocktail|smoothie|lemonade|mocktail|\btea\b|coffee|latte|\bjuice\b|beverage|\bdrink/],
      ["breakfast", /breakfast|pancake|waffle|oatmeal|granola|french toast|\begg|omelet|omelette|yogurt|cereal/],
      ["desserts", /\bcakes?\b|cookie|brownie|\bpie\b|pudding|ice cream|dessert|cupcake|cheesecake|frosting|chocolate chip/],
      ["appetizers", /appetizer|\bsnack|popcorn|\bdip\b|nacho|bruschetta|hummus|\bwings?\b|finger food|spring roll/],
      ["soups", /soup|stew|\bchili\b|salad|chowder|broth|bisque/],
      ["pasta", /pasta|spaghetti|noodle|lasagna|penne|fettuccine|macaroni|ravioli|ramen|linguine/],
      ["seafood", /fish|shrimp|salmon|tuna|\bcrab\b|\bcod\b|scallop|mussel|seafood|prawn|lobster|tilapia/],
      ["chicken", /chicken|turkey|poultry/],
      ["beef", /beef|pork|steak|lamb|\bham\b|sausage|bacon|burger|meatball|brisket|hot ?dog/],
      ["vegetarian", /vegetarian|vegan|tofu|tempeh|chickpea|lentil/]
    ];
    for (var n = 0; n < rules.length; n++) if (rules[n][1].test(named)) return rules[n][0];
    for (var i = 0; i < rules.length; i++) if (rules[i][1].test(text)) return rules[i][0];
    if (inferHeat(recipe) === "microwave" || /microwave/.test(text)) return "microwave";
    if (/potato|\brice\b|bread|biscuit|roasted vegetable|\bside\b/.test(text)) return "sides";
    if (!/chicken|turkey|beef|pork|steak|lamb|fish|shrimp|salmon|bacon|sausage/.test(text)) return "vegetarian";
    return "sides";
  }
  function heatLabel(value) {
    if (value === "microwave") return "Microwave";
    if (value === "oven") return "Oven";
    return "Stovetop";
  }
  function chapterName(id) {
    var found = CHAPTERS.filter(function (chapter) { return chapter.id === id; })[0];
    return found ? found.name : "";
  }
  function heatSeg(current) {
    return '<div class="seg heat-seg" role="group" aria-label="Cooking method">' +
      ["microwave", "stovetop", "oven"].map(function (id) {
        return '<button type="button" data-heat="' + id + '" aria-pressed="' + (current === id ? "true" : "false") + '">' + heatLabel(id) + "</button>";
      }).join("") + "</div>";
  }
  function ensureMeta() {
    var changed = false;
    recipes.forEach(function (recipe) {
      var nextHeat = inferHeat(recipe);
      var nextChapter = assignChapter(recipe);
      if (recipe.heat !== nextHeat) { recipe.heat = nextHeat; changed = true; }
      if (recipe.chapter !== nextChapter) { recipe.chapter = nextChapter; changed = true; }
    });
    return changed;
  }
  function bookPages() {
    var pages = [{ kind: "form" }, { kind: "chapters" }];
    CHAPTERS.forEach(function (chapter) {
      pages.push({ kind: "divider", chapter: chapter });
      recipes.forEach(function (recipe) {
        if (recipe.chapter === chapter.id) pages.push({ kind: "recipe", recipe: recipe });
      });
    });
    return pages;
  }
  function pageIndexOfId(id) {
    var pages = bookPages();
    for (var i = 0; i < pages.length; i++) {
      if (pages[i].recipe && pages[i].recipe.id === id) return i;
    }
    return 0;
  }
  function listed(text) {
    return String(text || "").split(/,|\n|\band\b/i).map(function (part) { return part.trim(); })
      .filter(function (part) { return part.length > 1 && part.length < 48; });
  }
  function matchAmount(recipe, name) {
    var needle = name.toLowerCase();
    var hit = (recipe.ingredients || []).filter(function (item) {
      var have = String(item.name || "").toLowerCase();
      return have === needle || have.indexOf(needle) !== -1 || needle.indexOf(have) !== -1;
    })[0];
    return hit && hit.amount ? hit.amount : "";
  }
  function safeImage(image) {
    if (!image || typeof image.url !== "string") return null;
    if (/^data:image\/(?:jpeg|png|webp|svg\+xml)[;,]/i.test(image.url)) return image;
    if (/^https:\/\//.test(image.url)) return image;
    return null;
  }
  function safePage(value) {
    var page = String(value || "").trim();
    return /^https?:\/\//i.test(page) ? page : "";
  }
  function wideScreen() {
    return !!(window.matchMedia && window.matchMedia("(min-width: 900px)").matches);
  }
  function foldPair() {
    var segs = null;
    try { segs = window.viewport && window.viewport.segments; } catch (err) { segs = null; }
    if (segs && segs.length >= 2) {
      var list = Array.prototype.slice.call(segs).sort(function (a, b) { return a.left - b.left; });
      var left = list[0];
      var right = list[1];
      if (right.left >= left.left + left.width * 0.45 && Math.abs(left.top - right.top) < 8) {
        return { left: left, right: right, spine: (left.left + left.width + right.left) / 2 };
      }
    }
    if (!(window.matchMedia && window.matchMedia("(horizontal-viewport-segments: 2)").matches)) return null;
    var probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;height:0;width:env(viewport-segment-width 0 0, 0px)";
    document.documentElement.appendChild(probe);
    var leftW = probe.getBoundingClientRect().width;
    probe.style.width = "env(viewport-segment-width 1 0, 0px)";
    var rightW = probe.getBoundingClientRect().width;
    probe.style.width = "env(viewport-segment-left 1 0, 0px)";
    var rightL = probe.getBoundingClientRect().width;
    probe.style.width = "env(viewport-segment-left 0 0, 0px)";
    var leftL = probe.getBoundingClientRect().width;
    probe.remove();
    if (leftW < 80 || rightW < 80) return null;
    return {
      left: { left: leftL, width: leftW },
      right: { left: rightL, width: rightW },
      spine: (leftL + leftW + rightL) / 2
    };
  }
  function spreadMode() {
    if (singlePref) return false;
    if (foldPair()) return true;
    return wideScreen();
  }
  function applyFold() {
    var root = document.documentElement;
    var pair = foldPair();
    var book = document.getElementById("book");
    if (!pair || !spreadMode() || !book) {
      root.classList.remove("fold-spread");
      root.style.removeProperty("--fold-left");
      root.style.removeProperty("--fold-right");
      return;
    }
    var rect = book.getBoundingClientRect();
    var spine = Math.max(rect.left + 40, Math.min(rect.right - 40, pair.spine));
    root.style.setProperty("--fold-left", Math.round(spine - rect.left) + "px");
    root.style.setProperty("--fold-right", Math.round(rect.right - spine) + "px");
    root.classList.add("fold-spread");
  }
  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function pageCount() { return bookPages().length; }
  function step() { return spreadMode() ? 2 : 1; }
  function clamp(n) {
    var max = Math.max(0, pageCount() - 1);
    n = Math.max(0, Math.min(max, n));
    if (spreadMode() && n % 2) n -= 1;
    return n;
  }
  function atEnd() { return page + step() >= pageCount(); }
  function preview() {
    var host = location.hostname;
    return (host === "localhost" || host === "127.0.0.1") && new URLSearchParams(location.search).get("preview") === "1";
  }
  function toast(text) {
    var el = document.getElementById("app-toast");
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }
  function paintNote() {
    var el = document.getElementById("sync-note");
    if (!el) return;
    el.textContent = syncNote;
    var failed = /offline|couldn|unlock|busy|try again|sync is/i.test(syncNote || "");
    el.style.cursor = failed ? "pointer" : "";
    el.title = failed ? "Tap to try syncing again" : "";
    el.onclick = failed ? function () { retryDelay = 0; syncNow(); } : null;
  }

  function plateSvg(kind) {
    var food = kind === "rice"
      ? '<ellipse cx="400" cy="250" rx="150" ry="58" fill="#f4e2b4"/><ellipse cx="340" cy="242" rx="34" ry="18" fill="#7dbe78"/><ellipse cx="455" cy="238" rx="26" ry="16" fill="#e15a4a"/>'
      : '<ellipse cx="360" cy="248" rx="96" ry="46" fill="#e3a45e"/><ellipse cx="470" cy="240" rx="42" ry="42" fill="#d7e07a"/><path d="M470 204c10-20 26-18 28-2" fill="#3f8f5c"/>';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><rect width="800" height="500" fill="#f3e6d2"/><ellipse cx="400" cy="270" rx="250" ry="120" fill="#fffaf3" stroke="#e4d3bc" stroke-width="8"/><ellipse cx="400" cy="270" rx="190" ry="86" fill="#f7f1e6"/>' + food + "</svg>";
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }
  function emptyPlate() {
    return '<div class="photo-ph"><svg viewBox="0 0 80 48" aria-hidden="true"><ellipse cx="40" cy="28" rx="28" ry="12" fill="none" stroke="#c4a574" stroke-width="2"/><ellipse cx="40" cy="26" rx="16" ry="6" fill="none" stroke="#e7c98a" stroke-width="2"/></svg><span>Room for a photo</span></div>';
  }
  /* ---------- Food-first photo framing ----------
     The recipe worker's object detector finds where the food is in a photo.
     The spot is stored on the image as focus {x, y, w, h} (fractions of the
     photo), and the page shows the photo positioned on that spot. If the
     detector finds nothing or can't be reached, the photo stays centered. */
  var focusCache = {};
  var focusPending = {};

  function cleanFocusBox(f) {
    if (!f || typeof f !== "object") return null;
    var x = Number(f.x), y = Number(f.y), w = Number(f.w), h = Number(f.h);
    if (![x, y, w, h].every(isFinite) || w <= 0 || h <= 0) return null;
    x = Math.max(0, Math.min(1, x)); y = Math.max(0, Math.min(1, y));
    w = Math.min(1 - x, w); h = Math.min(1 - y, h);
    return w > 0.01 && h > 0.01 ? { x: x, y: y, w: w, h: h } : null;
  }
  function focusStyleFor(url, focus) {
    var f = cleanFocusBox(focus) || (url && focusCache[url] && focusCache[url].focus) || null;
    if (!f) return "";
    var cx = Math.round((f.x + f.w / 2) * 1000) / 10;
    var cy = Math.round((f.y + f.h / 2) * 1000) / 10;
    return ' style="object-position:' + cx + "% " + cy + '%" data-food-focus="1"';
  }
  function focusAttr(image) {
    if (!image) return "";
    return focusStyleFor(image.url, image.focus);
  }
  function withFocus(image) {
    if (image && !image.focus && focusCache[image.url] && focusCache[image.url].focus) image.focus = focusCache[image.url].focus;
    return image;
  }
  function previewFocusMock() {
    // Local preview only: pretend the detector found the food, so the framing can be checked.
    var mock = new URLSearchParams(location.search).get("focusmock");
    if (!mock) return null;
    var parts = mock.split(",").map(Number);
    if (parts.length !== 4 || !parts.every(isFinite)) return null;
    return cleanFocusBox({ x: parts[0], y: parts[1], w: parts[2], h: parts[3] });
  }
  function smallCopy(url) {
    return new Promise(function (resolve) {
      if (url.indexOf("data:image/svg") === 0) { resolve(""); return; }
      if (url.indexOf("data:") !== 0) { resolve(url); return; }
      var img = new Image();
      img.onload = function () {
        try {
          var scale = Math.min(1, 800 / Math.max(img.width, img.height));
          var c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          var ctx = c.getContext("2d");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.8));
        } catch (e) { resolve(""); }
      };
      img.onerror = function () { resolve(""); };
      img.src = url;
    });
  }
  function detectFocus(url) {
    if (!url || typeof url !== "string") return Promise.resolve(null);
    if (focusCache[url]) return Promise.resolve({ focus: focusCache[url].focus, done: true });
    if (focusPending[url]) return focusPending[url];
    var run;
    if (preview()) {
      run = Promise.resolve({ focus: previewFocusMock(), done: true });
    } else if (!window.WdApi || url.indexOf("data:image/svg") === 0) {
      run = Promise.resolve({ focus: null, done: false });
    } else {
      run = smallCopy(url).then(function (small) {
        if (!small) return { focus: null, done: false };
        var body = small.indexOf("data:") === 0 ? { image: small } : (/^https:\/\//.test(small) ? { url: small } : null);
        if (!body) return { focus: null, done: false };
        return withTimeout(WdApi.request("recipes", "/api/food-focus", { method: "POST", body: body }), 30000).then(function (res) {
          if (!res || !res.ok || !res.json) return { focus: null, done: false };
          return { focus: cleanFocusBox(res.json.focus), done: true };
        }, function () { return { focus: null, done: false }; });
      });
    }
    focusPending[url] = run.then(function (result) {
      delete focusPending[url];
      if (result.done) focusCache[url] = { focus: result.focus };
      return result;
    }, function () {
      delete focusPending[url];
      return { focus: null, done: false };
    });
    return focusPending[url];
  }
  function applyFocusToShown(url, focus) {
    if (!focus) return;
    var m = /object-position:([^;"]+)/.exec(focusStyleFor(url, focus));
    if (!m) return;
    Array.prototype.forEach.call(document.querySelectorAll("#book img"), function (img) {
      if (img.getAttribute("src") === url) { img.style.objectPosition = m[1]; img.setAttribute("data-food-focus", "1"); }
    });
  }
  function focusDraftPhoto(url, known) {
    if (!url) return;
    var have = cleanFocusBox(known);
    if (have) { draft.photoFocus = have; applyFocusToShown(url, have); return; }
    detectFocus(url).then(function (result) {
      var current = draft.photoData || draft.photoUrl;
      if (current !== url) return;
      if (result && result.focus) {
        draft.photoFocus = result.focus;
        applyFocusToShown(url, result.focus);
      }
    });
  }
  function focusEditPhoto(id, url) {
    detectFocus(url).then(function (result) {
      if (!edit || edit.id !== id || !edit.image || edit.image.url !== url) return;
      if (result && result.focus) {
        edit.image.focus = result.focus;
        applyFocusToShown(url, result.focus);
      }
    });
  }
  // Checks a saved recipe's cover and step photos, and stores where the food is.
  function focusSoon(recipe) {
    if (!recipe) return Promise.resolve();
    var jobs = [];
    if (recipe.image && recipe.image.url && !recipe.image.focus && !recipe.image.focusTried) jobs.push(recipe.image);
    (recipe.steps || []).forEach(function (step) {
      if (step && typeof step === "object" && step.image && step.image.url && !step.image.focus && !step.image.focusTried) jobs.push(step.image);
    });
    if (!jobs.length) return Promise.resolve();
    var chain = Promise.resolve();
    var changed = false;
    jobs.forEach(function (image) {
      chain = chain.then(function () {
        return detectFocus(image.url).then(function (result) {
          if (!result || !result.done) return;
          image.focusTried = true;
          if (result.focus) image.focus = result.focus;
          changed = true;
          applyFocusToShown(image.url, result.focus);
        });
      });
    });
    return chain.then(function () {
      if (!changed || preview()) return;
      updatedAt = Date.now();
      saveLocal();
      pushBook();
    });
  }
  function focusScanBook() {
    if (preview()) return;
    var list = recipes.filter(function (recipe) {
      if (!recipe) return false;
      if (recipe.image && recipe.image.url && !recipe.image.focus && !recipe.image.focusTried) return true;
      return (recipe.steps || []).some(function (step) { return step && typeof step === "object" && step.image && step.image.url && !step.image.focus && !step.image.focusTried; });
    }).slice(0, 12);
    var chain = Promise.resolve();
    list.forEach(function (recipe) { chain = chain.then(function () { return focusSoon(recipe); }); });
  }
  function revealAiResult() {
    if (spreadMode()) return;
    setTimeout(function () {
      var target = document.querySelector(".ai-leaf .add-block");
      var body = target && target.closest(".page-body");
      if (!target || !body) return;
      var top = target.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 12;
      try { body.scrollTo({ top: Math.max(0, top), behavior: reducedMotion() ? "auto" : "smooth" }); } catch (e) { body.scrollTop = Math.max(0, top); }
    }, 80);
  }

  function photoHtml(recipe) {
    var image = safeImage(recipe.image);
    if (!image) return emptyPlate();
    return '<figure><img src="' + esc(image.url) + '" alt="' + esc(recipe.title || "Recipe") + '" width="800" height="450" decoding="async"' + focusAttr(image) + '></figure>' +
      (recipe.id && recipes.indexOf(recipe) !== -1 ? '<p class="crop-row">' + cropButtonHtml('data-crop-saved="' + esc(recipe.id) + '"') + "</p>" : "");
  }
  function stepPlain(step) {
    return typeof step === "string" ? step : (step && step.text) || "";
  }
  function highlightText(text, words) {
    var source = String(text || "");
    var keys = (words || []).map(function (word) { return String(word || "").toLowerCase(); }).filter(function (word) { return word.length > 1; });
    if (!keys.length) return esc(source);
    var lower = source.toLowerCase();
    var ranges = [];
    keys.forEach(function (word) {
      var at = 0;
      while ((at = lower.indexOf(word, at)) !== -1) {
        ranges.push([at, at + word.length]);
        at += word.length;
      }
    });
    if (!ranges.length) return esc(source);
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [];
    ranges.forEach(function (range) {
      var last = merged[merged.length - 1];
      if (!last || range[0] > last[1]) merged.push(range.slice());
      else last[1] = Math.max(last[1], range[1]);
    });
    var html = "";
    var cursorAt = 0;
    merged.forEach(function (range) {
      html += esc(source.slice(cursorAt, range[0])) + "<mark>" + esc(source.slice(range[0], range[1])) + "</mark>";
      cursorAt = range[1];
    });
    return html + esc(source.slice(cursorAt));
  }
  function focusWords(recipe) {
    if (!findQuery.trim() || !recipe || recipe.id !== findFocusId()) return [];
    if (findMode === "ingredients") return findTokens(findQuery);
    if (findMode === "taste") return tasteNeedles(findQuery);
    return findTokens(findQuery);
  }
  function findFocusId() {
    return findOpen ? "" : (findHits[0] && findQuery.trim() ? findHits[0].id : "");
  }
  function tasteBlock(recipe) {
    if (!recipe) return "";
    var words = focusWords(recipe);
    var html = "";
    if (recipe.taste) html += '<p class="taste-line">' + highlightText(recipe.taste, words) + "</p>";
    if (recipe.contents) html += '<p class="summary">' + highlightText(recipe.contents, words) + "</p>";
    else if (recipe.summary) html += '<p class="summary">' + highlightText(recipe.summary, words) + "</p>";
    if (recipe.tags && recipe.tags.length) {
      html += '<p class="tag-row">' + recipe.tags.map(function (tag) {
        return "<i>" + highlightText(tag, words) + "</i>";
      }).join("") + "</p>";
    }
    return html;
  }
  function searchChrome() {
    var modes = [["all", "All"], ["ingredients", "Ingredients"], ["taste", "Taste"]];
    var chips = modes.map(function (item) {
      return '<button type="button" data-find="' + item[0] + '" aria-pressed="' + (findMode === item[0] ? "true" : "false") + '">' + item[1] + "</button>";
    }).join("");
    var missing = recipes.filter(function (recipe) { return recipe && recipe.id && !recipe.taste; }).length;
    var incomplete = recipes.filter(function (recipe) { return needsFill(recipe); }).length;
    var toolBits = [];
    if (missing) toolBits.push('<button type="button" class="ink-link" id="summarize-all">Summarize all</button>');
    if (incomplete) toolBits.push('<button type="button" class="ink-link" id="fill-missing">Fill in missing</button>');
    var tools = toolBits.length ? '<div class="search-tools">' + toolBits.join("") + "</div>" : "";
    var panel = "";
    if (findOpen && findQuery.trim()) {
      var hits = findHits.slice(0, 20).map(function (hit) {
        return '<button type="button" class="search-hit" data-find-id="' + esc(hit.id) + '"><b>' + highlightText(hit.title, findMode === "taste" ? tasteNeedles(findQuery) : findTokens(findQuery)) + "</b><span>" + esc(hit.why) + "</span></button>";
      }).join("");
      panel = '<div class="search-panel" id="search-panel">' +
        (findNote ? '<p class="search-empty">' + esc(findNote) + "</p>" : "") +
        (hits || '<p class="search-empty">Nothing in the book matches.</p>') +
        "</div>";
    }
    return '<form class="book-find" id="book-find" role="search">' +
      '<label class="visually-hidden" for="book-search">Search recipes</label>' +
      '<input id="book-search" type="search" enterkeyhint="search" placeholder="Search the book" value="' + esc(findQuery) + '" autocomplete="off">' +
      '<div class="search-modes" role="tablist">' + chips + "</div>" + tools + "</form>" + panel;
  }
  function recipeBody(recipe, folio, opts) {
    opts = opts || {};
    var aiSlot = opts.ai;
    var isAi = aiSlot != null && aiSlot !== false;
    var bits = [recipe.cuisine, recipe.minutes ? (recipe.minutesEstimated ? "about " : "") + recipe.minutes + " min" : "", recipe.servings ? "Serves " + (recipe.servingsEstimated ? "about " : "") + recipe.servings : ""].filter(Boolean);
    var place = [heatLabel(recipe.heat || inferHeat(recipe)), chapterName(recipe.chapter)].filter(Boolean).join(" · ");
    var words = focusWords(recipe);
    var gaps = sectionGaps(recipe);
    var ingredients = (recipe.ingredients || []).map(function (item) {
      var amount = String(item.amount || "");
      var estimated = /\(estimated\)/i.test(amount);
      var shown = amount.replace(/\s*\(estimated\)\s*/ig, "").trim();
      return '<li><span class="amt">' + esc(shown || "—") + (estimated ? '<i class="est">estimated</i>' : "") + '</span><span>' + highlightText(item.name, words) + "</span></li>";
    }).join("");
    var steps = (recipe.steps || []).map(function (step) {
      var line = typeof step === "string" ? step : (step && step.text) || "";
      var frame = step && typeof step === "object" ? safeImage(step.image) : null;
      var stepAt = (recipe.steps || []).indexOf(step);
      return "<li>" + esc(line) + (frame ? '<img class="step-frame" src="' + esc(frame.url) + '" alt=""' + focusAttr(frame) + ">" : "") +
        (frame && opts.saved && recipe.id && recipes.indexOf(recipe) !== -1 ? cropButtonHtml('data-crop-saved="' + esc(recipe.id) + '" data-crop-step="' + stepAt + '"', "Crop photo for step " + (stepAt + 1)) : "") + "</li>";
    }).join("");
    if (!ingredients) ingredients = '<li class="section-gap">No ingredients yet.</li>';
    if (!steps) steps = '<li class="section-gap">No steps yet.</li>';
    var image = safeImage(recipe.image);
    var fromList = "";
    if (isAi && mode === "ingredients" && asked) {
      fromList = '<div class="amounts"><h3>From what you have</h3><ul>' + listed(asked).map(function (name) {
        var amount = matchAmount(recipe, name);
        return "<li><b>" + esc(name) + "</b> — " + (amount ? esc(amount) : '<span class="missing">No amount came back</span>') + "</li>";
      }).join("") + "</ul></div>";
    }
    var credit = image && (image.credit || image.page)
      ? '<p class="credit">' + (image.credit ? "From " + esc(image.credit) + ". " : "") +
        (safePage(image.page) ? '<a href="' + esc(safePage(image.page)) + '" target="_blank" rel="noopener noreferrer">Source</a>' : "") + "</p>"
      : "";
    var remove = opts.saved
      ? '<p><button type="button" class="ink-link remove-page" data-id="' + esc(recipe.id) + '">' +
        (armRemove === recipe.id ? "Remove for good?" : "Remove this page") + "</button></p>"
      : "";
    var add = isAi
      ? '<button type="button" class="text-btn add-page" data-ai="' + aiSlot + '"' + (added[aiSlot] ? " disabled" : "") + ">" +
        (added[aiSlot] ? "Added ✓" : "Add to my cookbook") + "</button>"
      : "";
    var addBlock = isAi
      ? '<div class="add-block">' +
        (added[aiSlot]
          ? '<p class="add-done" role="status">✓ Added to your cookbook' + (chapterName(recipe.chapter) ? ", in " + esc(chapterName(recipe.chapter)) : "") + "</p>" +
            '<div class="row add-row"><button type="button" class="btn add-open" data-ai="' + aiSlot + '">See it in my cookbook</button></div>'
          : '<div class="row add-row"><button type="button" class="btn add-cta" data-ai="' + aiSlot + '">＋ Add to my cookbook</button></div>' +
            '<p class="add-hint">Saves this recipe as a page' + (chapterName(recipe.chapter) ? " in " + esc(chapterName(recipe.chapter)) : "") + ".</p>") +
        "</div>"
      : "";
    var editLink = opts.saved
      ? '<button type="button" class="ink-link edit-page" data-id="' + esc(recipe.id) + '" aria-label="Edit ' + esc(recipe.title) + '">Edit</button>'
      : "";
    var metaLine = bits.length ? '<p class="meta">' + esc(bits.join(" · ")) + "</p>" : "";
    if (opts.saved) metaLine = '<div class="meta-row">' + metaLine + editLink + "</div>";
    return add + '<p class="folio">' + esc(folio) + "</p>" + addBlock +
      (place ? '<p class="heat-label">' + esc(place) + "</p>" : "") +
      "<h2>" + esc(recipe.title) + "</h2>" +
      metaLine +
      photoHtml(recipe) +
      (recipe.summary ? '<p class="summary">' + esc(recipe.summary) + "</p>" : "") +
      fromList +
      '<h3>Ingredients</h3><ul class="ings">' + ingredients + "</ul>" +
      '<h3>Method</h3><ol class="method">' + steps + "</ol>" +
      tasteBlock(recipe) +
      (recipe.notes ? "<h3>Notes</h3><p class=\"note\">" + highlightText(recipe.notes, focusWords(recipe)) + "</p>" : "") +
      (recipe.filling ? '<p class="status">Filling in the missing section…</p>' : "") +
      (recipe.partsNote ? '<p class="parts-note">' + esc(recipe.partsNote) + "</p>" : "") +
      (recipe.partsError ? '<p class="status bad">' + esc(recipe.partsError) + "</p>" : "") +
      (opts.saved && (gaps.ingredients || gaps.steps || recipe.partsError) ? '<p><button type="button" class="ink-link fill-missing" data-id="' + esc(recipe.id) + '">' + (recipe.partsError ? "Try the fuller fill again" : "Fill in missing") + "</button></p>" : "") +
      (recipe.summaryError ? '<p class="status bad">' + esc(recipe.summaryError) + '</p><p><button type="button" class="ink-link retry-summary" data-id="' + esc(recipe.id) + '">Try the taste notes again</button></p>' : "") +
      credit + remove;
  }
  function nav(which) {
    var prevOn = open || aiOpen;
    var prevDisabled = aiOpen ? (aiIndex <= 0) : (!open || (page === 0 && !aiOpen));
    if (!aiOpen && page === 0) prevDisabled = false;
    if (!open && !aiOpen) prevDisabled = true;
    var nextDisabled = aiOpen ? (aiIndex >= results.length - 1 || !results.length) : atEnd();
    var prev = '<button type="button" class="text-btn prev-page"' + (prevDisabled || !prevOn ? " disabled" : "") + ">Previous</button>";
    var next = '<button type="button" class="text-btn next-page"' + (nextDisabled ? " disabled" : "") + ">Next</button>";
    if (which === "left") return '<div class="nav-pages">' + prev + '<span class="spacer"></span></div>';
    if (which === "right") return '<div class="nav-pages"><span class="spacer"></span>' + next + "</div>";
    return '<div class="nav-pages">' + prev + next + "</div>";
  }
  function article(inner, extra, which) {
    return '<article class="page' + (extra || "") + '"><div class="page-body">' + inner + "</div>" + nav(which || "only") + "</article>";
  }
  function fieldRows() {
    var ingredients = draft.ingredients.map(function (row, i) {
      return '<div class="line-row"><input type="text" data-amt="' + i + '" placeholder="200 g" aria-label="Amount" value="' + esc(row.amount) + '">' +
        '<input type="text" data-ing="' + i + '" placeholder="chicken thighs" aria-label="Ingredient" value="' + esc(row.name) + '">' +
        '<button type="button" class="icon-x" data-drop-ing="' + i + '" aria-label="Remove ingredient">×</button></div>';
    }).join("");
    var steps = draft.steps.map(function (line, i) {
      var frame = draft.stepImages && draft.stepImages[i];
      return '<div class="line-row step-row"><span class="n">' + (i + 1) + '</span>' +
        '<input type="text" data-step="' + i + '" placeholder="What happens next" aria-label="Step ' + (i + 1) + '" value="' + esc(line) + '">' +
        '<button type="button" class="icon-x" data-drop-step="' + i + '" aria-label="Remove step">×</button></div>' +
        (frame ? '<img class="step-frame" src="' + esc(frame) + '" alt="How step ' + (i + 1) + ' looks">' + cropButtonHtml('data-crop-draft-step="' + i + '"', "Crop photo for step " + (i + 1)) : "");
    }).join("");
    var previewSrc = draft.photoData || (/^https:\/\//.test(draft.photoUrl) ? draft.photoUrl : "");
    var preview = previewSrc
      ? '<figure><img id="photo-preview" src="' + esc(previewSrc) + '" alt="Recipe photo preview"' + focusStyleFor(previewSrc, draft.photoFocus) + "></figure>"
      : '<figure><img id="photo-preview" alt="" hidden></figure>';
    if (previewSrc) preview += '<p class="crop-row"><button type="button" class="crop-photo-btn" id="draft-crop"><span aria-hidden="true">✂</span> Crop photo</button></p>';
    var chapterOptions = '<option value=""' + (draft.chapter ? "" : " selected") + ">Choose for me</option>" +
      CHAPTERS.map(function (chapter) {
        return '<option value="' + chapter.id + '"' + (draft.chapter === chapter.id ? " selected" : "") + ">" + esc(chapter.name) + "</option>";
      }).join("");
    var banner = videoNote
      ? '<p class="guess-banner">' + esc(videoNote) + "</p>"
      : photoDraft === "guess"
      ? '<p class="guess-banner">AI guess. Check it, then tap Add to my cookbook. Nothing is saved yet.</p>'
      : photoDraft === "card"
        ? '<p class="guess-banner">Read from the photo. Fix anything off, then tap Add to my cookbook. Nothing is saved yet.</p>'
        : "";
    return '<form id="compose">' +
      banner +
      '<label class="stack"><span>Title</span><input type="text" name="title" maxlength="120" value="' + esc(draft.title) + '" placeholder="Sunday gravy"></label>' +
      '<label class="stack"><span>Cooking method</span>' + heatSeg(draft.heat || "stovetop") + "</label>" +
      '<label class="stack"><span>Chapter</span><select name="chapter">' + chapterOptions + "</select></label>" +
      '<label class="stack"><span>Photograph</span><div class="photo-row"><label class="ink-link file-label">Choose a photo<input type="file" id="photo-file" accept="image/*"></label>' +
      '<span>or</span></div><input type="url" name="photoUrl" placeholder="https://…" value="' + esc(draft.photoUrl) + '"></label>' +
      '<div class="stack"><span>Read a recipe from photos</span><p class="photo-hint">Add every page, in order. A card’s front and back, or the ingredients and the steps.</p><div class="photo-read">' +
      '<label class="ink-link file-label' + (photoBusy ? " is-off" : "") + '">Take a photo<input type="file" id="photo-camera" accept="image/*" capture="environment" multiple' + (photoBusy ? " disabled" : "") + '></label>' +
      '<label class="ink-link file-label' + (photoBusy ? " is-off" : "") + '">Choose a photo<input type="file" id="photo-read" accept="image/*" multiple' + (photoBusy ? " disabled" : "") + '></label></div>' +
      photoShotsHtml() +
      photoStatusHtml() + '</div>' +
      '<div class="stack"><span>From a video link</span><p class="photo-hint">A YouTube Short, a TikTok, or an Instagram Reel. You review the recipe before it is saved.</p>' +
      '<div class="video-row"><input id="video-url" type="url" inputmode="url" placeholder="https://…" autocomplete="off"' + (videoBusy ? " disabled" : "") + ">" +
      '<button type="button" class="btn" id="video-go"' + (videoBusy ? " disabled" : "") + ">Read link</button></div>" +
      videoStatusHtml() + "</div>" +
      '<div class="stack"><span>From a video file</span><p class="photo-hint">Up to 4 minutes and 150 MB. It listens, writes the recipe, and keeps a screen grab for each step. The video itself is not saved.</p>' +
      '<div class="photo-read"><label class="ink-link file-label' + (vid.busy ? " is-off" : "") + '">Choose a video<input type="file" id="vid-file" accept="video/*"' + (vid.busy ? " disabled" : "") + "></label></div>" +
      vidStatusHtml() + "</div>" +
      preview +
      '<label class="stack"><span>Ingredients</span>' + ingredients +
      '<button type="button" class="ink-link" id="add-ing">Add an ingredient</button></label>' +
      '<label class="stack"><span>Steps</span>' + steps +
      '<button type="button" class="ink-link" id="add-step">Add a step</button></label>' +
      '<label class="stack"><span>Notes</span><textarea name="notes" maxlength="600" placeholder="Rest it. It tastes better tomorrow.">' + esc(draft.notes) + "</textarea></label>" +
      '<div class="row" style="margin-top:0.9rem"><button class="btn" type="submit" id="save-page">' + ((photoDraft || videoNote) ? "＋ Add to my cookbook" : "Save this page") + "</button></div>" +
      '<p class="status' + (bad && !aiOpen ? " bad" : "") + '" id="form-status" role="' + (bad && !aiOpen ? "alert" : "status") + '">' + esc(!aiOpen ? message : "") + "</p>" +
      '<p class="status sync-note" id="sync-note" role="status">' + esc(syncNote) + "</p></form>";
  }
  function vidStatusHtml() {
    if (!vid.busy && !vid.msg) return '<div class="photo-status" id="vid-status" role="status" aria-live="polite" hidden></div>';
    return '<div class="photo-status vid-status' + (vid.bad ? " bad" : "") + (vid.busy ? " busy" : "") + '" id="vid-status" role="status" aria-live="polite">' +
      (vid.busy ? '<span class="spinner" aria-hidden="true"></span>' : "") +
      '<span id="vid-status-text">' + esc(vid.busy ? vid.label : vid.msg) + "</span>" +
      (vid.busy ? '<span class="vid-bar" aria-hidden="true"><i id="vid-bar-fill" style="width:' + Math.round(vid.pct) + '%"></i></span><span class="photo-actions"><button type="button" class="ink-link" id="vid-cancel">Cancel</button></span>' : "") +
      "</div>";
  }
  function videoStatusHtml() {
    if (!videoBusy && !videoMsg) return '<div class="photo-status" id="video-status" role="status" aria-live="polite" hidden></div>';
    return '<div class="photo-status' + (videoBad ? " bad" : "") + (videoBusy ? " busy" : "") + '" id="video-status" role="status" aria-live="polite">' +
      (videoBusy ? '<span class="spinner" aria-hidden="true"></span>' : "") +
      '<span id="video-status-text">' + esc(videoMsg) + "</span></div>";
  }
  function photoShotsHtml() {
    if (!photoShots.length) return "";
    var count = photoShots.length === 1 ? "1 photo" : photoShots.length + " photos";
    var items = photoShots.map(function (shot, i) {
      var n = i + 1;
      return '<li class="photo-shot" data-shot="' + esc(shot.id) + '">' +
        '<img src="' + esc(shot.url) + '" alt="Photo ' + n + ' of ' + photoShots.length + '" draggable="false">' +
        '<span class="photo-shot-tools">' +
        '<button type="button" data-shot-crop="' + i + '" aria-label="Crop photo ' + n + '"' + (photoBusy ? " disabled" : "") + ">Crop</button>" +
        '<button type="button" data-shot-up="' + i + '" aria-label="Move photo ' + n + ' earlier"' + (i === 0 || photoBusy ? " disabled" : "") + ">↑</button>" +
        '<button type="button" data-shot-down="' + i + '" aria-label="Move photo ' + n + ' later"' + (i === photoShots.length - 1 || photoBusy ? " disabled" : "") + ">↓</button>" +
        '<button type="button" data-shot-remove="' + i + '" aria-label="Remove photo ' + n + '"' + (photoBusy ? " disabled" : "") + ">Remove</button>" +
        "</span></li>";
    }).join("");
    return '<div class="photo-shots"><p class="photo-count">' + count + "</p><ol>" + items + "</ol>" +
      '<button type="button" class="btn" id="photo-read-go"' + (photoBusy ? " disabled" : "") + ">Read recipe</button></div>";
  }
  function photoStatusHtml() {
    if (!photoBusy && !photoMsg) return '<div class="photo-status" id="photo-status" role="status" aria-live="polite" hidden></div>';
    var html = '<div class="photo-status' + (photoBad ? " bad" : "") + (photoBusy ? " busy" : "") + '" id="photo-status" role="status" aria-live="polite">';
    if (photoBusy) html += '<span class="spinner" aria-hidden="true"></span>';
    html += '<span id="photo-status-text">' + esc(photoMsg) + "</span>";
    if (photoBad && photoShots.length) {
      html += '<span class="photo-actions">';
      html += '<button type="button" class="ink-link" id="photo-retry">Try again</button>';
      html += '<button type="button" class="ink-link" id="photo-device">Read it on this phone instead</button>';
      html += "</span>";
    }
    return html + "</div>";
  }
  function formArticle(index, which) {
    return '<article class="page has-links compose"><div class="page-links">' +
      '<button type="button" class="ink-link" id="add-new">Add new recipe</button>' +
      '<button type="button" class="ink-link" id="open-ai">Generate with AI</button></div>' +
      '<div class="page-body"><p class="folio">Page ' + (index + 1) + '</p><h2>Write it in</h2>' + fieldRows() + "</div>" +
      nav(which || "only") + "</article>";
  }
  function chaptersArticle(index, which) {
    var items = CHAPTERS.map(function (chapter) {
      var count = recipes.filter(function (recipe) { return recipe.chapter === chapter.id; }).length;
      return '<li><button type="button" class="chapter-jump" data-chapter="' + chapter.id + '"><span>' + esc(chapter.name) + '</span><span>' + count + "</span></button></li>";
    }).join("");
    return article('<p class="folio">Page ' + (index + 1) + '</p><h2>Chapters</h2><ul class="chapters">' + items + "</ul>", " chapters", which);
  }
  function dividerArticle(chapter, index, which) {
    var count = recipes.filter(function (recipe) { return recipe.chapter === chapter.id; }).length;
    var line = count ? count + (count === 1 ? " recipe" : " recipes") : "No recipes in this chapter yet.";
    return article('<div class="chapter-div"><p class="folio">Page ' + (index + 1) + '</p><p class="heat-label">Chapter</p><h2>' + esc(chapter.name) + '</h2><p class="summary">' + esc(line) + "</p></div>", " divider", which);
  }
  function endArticle(which) {
    return article('<p class="folio"> </p><h2>This page is waiting.</h2><p class="summary">Save a recipe, or add one the assistant writes, and it will be printed here.</p>', " endpaper", which);
  }
  function leafHtml(index, which) {
    var item = bookPages()[index];
    if (!item) return endArticle(which);
    if (item.kind === "form") return formArticle(index, which);
    if (item.kind === "chapters") return chaptersArticle(index, which);
    if (item.kind === "divider") return dividerArticle(item.chapter, index, which);
    if (edit && edit.id === item.recipe.id) return editArticle(item.recipe, index, which);
    return article(recipeBody(item.recipe, "Page " + (index + 1), { saved: true }), "", which);
  }
  function designArticle(index) {
    var recipe = results[index];
    if (!recipe) {
      return article('<p class="folio">Assistant</p><h2>The page is blank.</h2><p class="summary">Describe a dish, or list what is in the kitchen.</p>', " ai-design", "only");
    }
    return article(recipeBody(recipe, "New page", { ai: index }), " ai-design", spreadMode() ? "right" : "only");
  }
  function promptArticle() {
    return '<article class="page ai-prompt"><div class="page-body"><button type="button" class="ink-link" id="back-book">Back to the book</button><p class="folio">Assistant</p><h2>Write with the assistant</h2>' +
      '<div class="seg" role="tablist">' +
      '<button type="button" data-mode="describe" aria-pressed="' + (mode === "describe" ? "true" : "false") + '">Describe a dish</button>' +
      '<button type="button" data-mode="ingredients" aria-pressed="' + (mode === "ingredients" ? "true" : "false") + '">From what I have</button></div>' +
      '<label class="stack"><span>Cooking method</span>' + heatSeg(heat) + "</label>" +
      '<label class="stack"><span>' + (mode === "ingredients" ? "What do you have?" : "What should it be?") + "</span>" +
      '<textarea id="have" maxlength="1500">' + esc(asked) + "</textarea></label>" +
      '<div class="row" style="margin-top:0.8rem"><button class="btn" type="button" id="write"' + (busy ? " disabled" : "") + ">" +
      (busy ? "Writing…" : "Write the recipes") + "</button></div>" +
      '<p class="status' + (bad ? " bad" : "") + '">' + esc(message) + "</p>" +
      (results.length ? '<p class="meta">Page ' + (aiIndex + 1) + " of " + results.length + "</p>" : "") +
      "</div>" + (spreadMode() ? nav("left") : "") + "</article>";
  }
  function coverFace() {
    var count = recipes.length ? '<p class="count">' + recipes.length + (recipes.length === 1 ? " recipe" : " recipes") + "</p>" : "";
    return '<span class="cover-plate"><img src="cover.svg" alt=""></span>' +
      '<span class="cover-copy"><span class="rule"></span><p class="kicker">From the kitchen</p><h1>Warren\'s Cookbook</h1>' +
      '<p class="by">Warren Daisey</p>' + count + "</span>";
  }
  function coverHtml() {
    return '<button type="button" class="cover" id="open-book">' + coverFace() + "</button>";
  }
  function verso() {
    return '<div class="verso">Warren\'s Cookbook</div>';
  }
  function stripIds(html) {
    return String(html || "").replace(/\sid="[^"]*"/gi, "");
  }

  function readForm() {
    var form = document.getElementById("compose");
    if (!form) return;
    draft.title = (form.querySelector("[name=title]") || {}).value || "";
    draft.photoUrl = (form.querySelector("[name=photoUrl]") || {}).value || "";
    draft.notes = (form.querySelector("[name=notes]") || {}).value || "";
    var chapter = form.querySelector("[name=chapter]");
    if (chapter) draft.chapter = chapter.value;
    var ingredients = [];
    var amounts = form.querySelectorAll("[data-amt]");
    Array.prototype.forEach.call(amounts, function (input) {
      var i = Number(input.getAttribute("data-amt"));
      var name = form.querySelector('[data-ing="' + i + '"]');
      ingredients.push({ amount: input.value, name: name ? name.value : "" });
    });
    if (ingredients.length) draft.ingredients = ingredients;
    var steps = [];
    Array.prototype.forEach.call(form.querySelectorAll("[data-step]"), function (input) { steps.push(input.value); });
    if (steps.length) draft.steps = steps;
    var have = document.getElementById("have");
    if (have) asked = have.value;
  }
  function rememberAsk() {
    var have = document.getElementById("have");
    if (have) asked = have.value;
  }

  function render() {
    if (flipJob) return;
    if (!unlocked && !preview()) return;
    if (ensureMeta() && !preview()) {
      updatedAt = Date.now();
      saveLocal();
      pushBook();
    }
    var mount = document.getElementById("app");
    if (!mount) return;
    mount.hidden = false;
    var kept = keepScroll(mount);
    var spread = spreadMode();
    if (open && spread && page % 2) page -= 1;
    var bookClass = "book" + (open || aiOpen ? " is-open" : "") + (spread && (open || aiOpen) ? " is-spread" : "") + (aiOpen ? " ai-open" : "");
    var inner;
    if (aiOpen) {
      if (spread) {
        inner = '<div class="leaf leaf-left">' + promptArticle() + '</div><div class="leaf leaf-right ai-leaf">' + designArticle(aiIndex) + "</div>";
      } else {
        var prompt = promptArticle();
        var mark = '<div class="page-body">';
        var body = prompt.slice(prompt.indexOf(mark) + mark.length, prompt.lastIndexOf("</div>"));
        inner = '<div class="leaf ai-leaf"><article class="page ai-design"><div class="page-body">' + body +
          '<hr style="border:0;border-top:1px solid rgba(196,161,90,.75);margin:1rem 0">' +
          (results[aiIndex] ? recipeBody(results[aiIndex], "New page", { ai: aiIndex }) : "<h2>The page is blank.</h2><p class=\"summary\">Describe a dish, or list what is in the kitchen.</p>") +
          "</div>" + nav("only") + "</article></div>";
      }
    } else if (!open) {
      inner = coverHtml();
    } else if (spread) {
      inner = '<div class="leaf leaf-left">' + leafHtml(page, "left") + '</div><div class="leaf leaf-right">' + leafHtml(page + 1, "right") + "</div>";
    } else {
      inner = '<div class="leaf">' + leafHtml(page, "only") + "</div>";
    }
    var pressed = singlePref ? "true" : "false";
    mount.innerHTML = '<div class="book-wrap" data-layout="' + (spread && (open || aiOpen) ? "spread" : "single") + '"><div class="' + bookClass + '" id="book">' +
      '<button type="button" class="text-btn view-toggle" id="view-toggle" aria-pressed="' + pressed + '">Single page</button>' +
      (aiOpen ? "" : '<button type="button" class="text-btn book-lock" id="lock">Lock</button>') +
      searchChrome() +
      '<div class="spread' + (spread && (open || aiOpen) ? " open" : "") + (justOpened ? " opening" : "") + '">' + inner + "</div>" +
      '<p class="sr" id="page-announcer" aria-live="polite"></p></div></div>';
    var announce = document.getElementById("page-announcer");
    if (announce) {
      announce.textContent = !open && !aiOpen ? "Cover. Warren's Cookbook." : (aiOpen ? "Assistant page." : "Page " + (page + 1) + ".");
    }
    wire();
    justOpened = false;
    hookImages(mount);
    measureChrome();
    applyFold();
    restoreScroll(mount, kept);
  }

  // Re-rendering the book must not throw a long form back to its top.
  function viewKey() {
    return [open ? 1 : 0, aiOpen ? 1 : 0, aiIndex, page, spreadMode() ? 1 : 0, edit ? edit.id : ""].join("|");
  }
  function keepScroll(mount) {
    var bodies = mount.querySelectorAll("#book .spread .page-body");
    if (!bodies.length) return null;
    return {
      key: lastViewKey,
      tops: Array.prototype.map.call(bodies, function (el) { return el.scrollTop; }),
      panel: (mount.querySelector("#search-panel") || {}).scrollTop || 0
    };
  }
  var lastViewKey = "";
  function restoreScroll(mount, kept) {
    var key = viewKey();
    var same = kept && kept.key === key;
    lastViewKey = key;
    if (!same) return;
    var bodies = mount.querySelectorAll("#book .spread .page-body");
    Array.prototype.forEach.call(bodies, function (el, i) {
      if (kept.tops[i]) el.scrollTop = kept.tops[i];
    });
    var panel = mount.querySelector("#search-panel");
    if (panel && kept.panel) panel.scrollTop = kept.panel;
  }
  // The search bar floats over the pages; give every page exactly its height
  // so nothing hides under it or scrolls beneath it.
  function measureChrome() {
    var book = document.getElementById("book");
    var bar = document.getElementById("book-find");
    if (!book || !bar) return;
    var top = book.getBoundingClientRect().top;
    var bottom = bar.getBoundingClientRect().bottom;
    var tools = book.querySelectorAll(".view-toggle, .book-lock, .add-page");
    Array.prototype.forEach.call(tools, function (el) {
      var r = el.getBoundingClientRect();
      if (r.height) bottom = Math.max(bottom, r.bottom);
    });
    var px = Math.max(0, Math.round(bottom - top));
    if (px) book.style.setProperty("--chrome", px + "px");
  }

  function hookImages(root) {
    Array.prototype.forEach.call(root.querySelectorAll("img"), function (img) {
      img.draggable = false;
      img.addEventListener("error", function () {
        var ph = document.createElement("div");
        ph.className = "photo-ph";
        ph.textContent = "Photo didn’t load";
        img.replaceWith(ph);
      });
    });
  }

  function wire() {
    var book = document.getElementById("book");
    var lock = document.getElementById("lock");
    if (lock) lock.addEventListener("click", function () { if (window.WdGate) WdGate.lock(); });
    var toggle = document.getElementById("view-toggle");
    if (toggle) toggle.addEventListener("click", function () {
      readForm();
      rememberAsk();
      singlePref = !singlePref;
      try { localStorage.setItem(PREF, singlePref ? "1" : "0"); } catch (e) {}
      if (!wideScreen() && !singlePref) toast("Two pages open when the screen is wide enough.");
      if (singlePref) toast("Single page stays on, even on a wide screen.");
      page = clamp(page);
      saveLocal();
      render();
    });
    var opener = document.getElementById("open-book");
    if (opener) opener.addEventListener("click", function () { openBook(); });
    book.addEventListener("click", function (event) {
      if (!swallowClick) return;
      swallowClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    // Photos and links start the browser's own drag, which steals the gesture
    // from the page turn. Turning is ours, so refuse the native drag.
    book.addEventListener("dragstart", function (event) { event.preventDefault(); });
    book.addEventListener("wheel", onWheel, { passive: false });
    book.addEventListener("pointerdown", onPointerDown);
    Array.prototype.forEach.call(book.querySelectorAll(".prev-page"), function (btn) {
      btn.addEventListener("click", function () { if (aiOpen) turnAi(-1); else go(-1); });
    });
    Array.prototype.forEach.call(book.querySelectorAll(".next-page"), function (btn) {
      btn.addEventListener("click", function () { if (aiOpen) turnAi(1); else go(1); });
    });
    var addNew = document.getElementById("add-new");
    if (addNew) addNew.addEventListener("click", function () {
      draft = emptyDraft();
      clearPhotoRead();
    videoNote = "";
    videoMsg = "";
    videoBad = false;
    videoBusy = false;
      message = "";
      bad = false;
      render();
      var title = document.querySelector("[name=title]");
      if (title) title.focus();
    });
    var openAiBtn = document.getElementById("open-ai");
    if (openAiBtn) openAiBtn.addEventListener("click", function () {
      readForm();
      aiOpen = true;
      aiIndex = 0;
      message = "";
      bad = false;
      render();
      var have = document.getElementById("have");
      if (have) have.focus();
    });
    var closeAi = document.getElementById("close-ai");
    if (closeAi) closeAi.addEventListener("click", function () { rememberAsk(); aiOpen = false; render(); });
    book.querySelectorAll("[data-heat]").forEach(function (node) {
      node.addEventListener("click", function () {
        var value = node.getAttribute("data-heat");
        if (value !== "microwave" && value !== "stovetop" && value !== "oven") return;
        if (node.closest(".compose")) { readForm(); draft.heat = value; }
        else { rememberAsk(); heat = value; }
        render();
      });
    });
    book.querySelectorAll(".chapter-jump").forEach(function (btn) {
      btn.addEventListener("click", function () { jumpToChapter(btn.getAttribute("data-chapter")); });
    });
    book.querySelectorAll("[data-mode]").forEach(function (node) {
      node.addEventListener("click", function () {
        rememberAsk();
        mode = node.getAttribute("data-mode") === "ingredients" ? "ingredients" : "describe";
        render();
      });
    });
    var write = document.getElementById("write");
    if (write) write.addEventListener("click", suggest);
    var form = document.getElementById("compose");
    if (form) {
      form.addEventListener("submit", function (event) { event.preventDefault(); saveDraft(); });
      form.addEventListener("input", function () { draftTouched = true; readForm(); });
      var file = document.getElementById("photo-file");
      if (file) file.addEventListener("change", function () {
        var picked = file.files && file.files[0];
        if (!picked) return;
        file.value = "";
        cropPickedFile(picked, 1600).then(function (url) {
          if (!url) return;
          readForm();
          draft.photoData = url;
          draft.photoFocus = null;
          draft.photoUrl = "";
          render();
          focusDraftPhoto(url);
          offerCropAfterAdd("draft", "", url);
        }, function () { toast("That photo didn’t load. Try a JPEG or PNG."); });
      });
      var retry = document.getElementById("photo-retry");
      if (retry) retry.addEventListener("click", function () { readShots(); });
      var onPhone = document.getElementById("photo-device");
      if (onPhone) onPhone.addEventListener("click", function () { readShotsOnDevice(++photoRun); });
      var readGo = document.getElementById("photo-read-go");
      if (readGo) readGo.addEventListener("click", function () { readShots(); });
      var videoGo = document.getElementById("video-go");
      if (videoGo) videoGo.addEventListener("click", function () { readVideo(); });
      var vidFile = document.getElementById("vid-file");
      if (vidFile) vidFile.addEventListener("change", function () {
        var picked = vidFile.files && vidFile.files[0];
        vidFile.value = "";
        if (picked) readVideoFile(picked);
      });
      var vidCancel = document.getElementById("vid-cancel");
      if (vidCancel) vidCancel.addEventListener("click", function () {
        vid.run++; vid.busy = false; vid.bad = false; vid.msg = "Stopped. Nothing was saved."; render();
      });
    }
    var findForm = document.getElementById("book-find");
    if (findForm) findForm.addEventListener("submit", function (event) { event.preventDefault(); });
    var finder = document.getElementById("book-search");
    if (finder) finder.addEventListener("input", function () {
      findQuery = finder.value;
      findOpen = !!findQuery.trim();
      runFind();
    });
    book.querySelectorAll("[data-find]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        findMode = btn.getAttribute("data-find") || "all";
        findOpen = !!findQuery.trim();
        runFind();
        render();
        var again = document.getElementById("book-search");
        if (again) again.focus();
      });
    });
    var summarizeAll = document.getElementById("summarize-all");
    if (summarizeAll) summarizeAll.addEventListener("click", function () {
      queueSummary(recipes.filter(function (recipe) { return recipe && !recipe.taste; }).map(function (recipe) { return recipe.id; }));
    });
    var fillMissing = document.getElementById("fill-missing");
    if (fillMissing) fillMissing.addEventListener("click", function () {
      queueComplete(recipes.filter(needsFill).map(function (recipe) { return recipe.id; }));
    });
    book.querySelectorAll("[data-find-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-find-id");
        findOpen = false;
        var index = pageIndexOfId(id);
        if (index >= 0) { open = true; page = clamp(index); }
        render();
      });
    });
    book.querySelectorAll(".retry-summary").forEach(function (btn) {
      btn.addEventListener("click", function () { queueSummary([btn.getAttribute("data-id")]); });
    });
    book.querySelectorAll(".fill-missing").forEach(function (btn) {
      btn.addEventListener("click", function () { queueComplete([btn.getAttribute("data-id")]); });
    });
    if (form) {
      ["photo-camera", "photo-read"].forEach(function (id) {
        var input = document.getElementById(id);
        if (!input) return;
        input.addEventListener("change", function () {
          var picked = Array.prototype.slice.call(input.files || []);
          input.value = "";
          if (picked.length) addShotFiles(picked);
        });
      });
      form.querySelectorAll("[data-shot-up]").forEach(function (btn) {
        btn.addEventListener("click", function () { moveShot(Number(btn.getAttribute("data-shot-up")), -1); });
      });
      form.querySelectorAll("[data-shot-down]").forEach(function (btn) {
        btn.addEventListener("click", function () { moveShot(Number(btn.getAttribute("data-shot-down")), 1); });
      });
      form.querySelectorAll("[data-shot-remove]").forEach(function (btn) {
        btn.addEventListener("click", function () { removeShot(Number(btn.getAttribute("data-shot-remove"))); });
      });
      bindShotDrag(form);
    }
    var addIng = document.getElementById("add-ing");
    if (addIng) addIng.addEventListener("click", function () {
      readForm();
      draft.ingredients.push({ amount: "", name: "" });
      render();
    });
    var addStep = document.getElementById("add-step");
    if (addStep) addStep.addEventListener("click", function () {
      readForm();
      draft.steps.push("");
      if (!Array.isArray(draft.stepImages)) draft.stepImages = [];
      draft.stepImages.push(null);
      render();
    });
    book.querySelectorAll("[data-drop-ing]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        readForm();
        if (draft.ingredients.length < 2) return;
        draft.ingredients.splice(Number(btn.getAttribute("data-drop-ing")), 1);
        render();
      });
    });
    book.querySelectorAll("[data-drop-step]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        readForm();
        if (draft.steps.length < 2) return;
        var dropAt = Number(btn.getAttribute("data-drop-step"));
        draft.steps.splice(dropAt, 1);
        if (Array.isArray(draft.stepImages)) draft.stepImages.splice(dropAt, 1);
        render();
      });
    });
    book.querySelectorAll(".edit-page").forEach(function (btn) {
      btn.addEventListener("click", function () { startEdit(btn.getAttribute("data-id")); });
    });
    var editForm = document.getElementById("edit-form");
    if (editForm) {
      editForm.addEventListener("submit", function (event) { event.preventDefault(); saveEdit(); });
      editForm.addEventListener("input", readEdit);
      editForm.addEventListener("change", readEdit);
      var ePhoto = document.getElementById("e-photo-file");
      if (ePhoto) ePhoto.addEventListener("change", function () {
        var picked = ePhoto.files && ePhoto.files[0];
        ePhoto.value = "";
        if (picked) pickEditPhoto(picked);
      });
      var ePhotoRemove = document.getElementById("e-photo-remove");
      if (ePhotoRemove) ePhotoRemove.addEventListener("click", function () {
        readEdit();
        edit.image = null;
        edit.imageChanged = true;
        editPhotoNote("Photo removed. Tap Save changes to keep that.", false);
        render();
      });
      var ePhotoAi = document.getElementById("e-photo-ai");
      if (ePhotoAi) ePhotoAi.addEventListener("click", aiEditPhoto);
      var eCancel = document.getElementById("e-cancel");
      if (eCancel) eCancel.addEventListener("click", cancelEdit);
      var eAddIng = document.getElementById("e-add-ing");
      if (eAddIng) eAddIng.addEventListener("click", function () {
        readEdit();
        edit.ingredients.push({ amount: "", name: "", orig: "", was: false, est: false });
        render();
        var rowsNow = document.querySelectorAll("#edit-form [data-e-ing]");
        if (rowsNow.length) rowsNow[rowsNow.length - 1].focus();
      });
      var eAddStep = document.getElementById("e-add-step");
      if (eAddStep) eAddStep.addEventListener("click", function () {
        readEdit();
        edit.steps.push({ text: "", image: null });
        render();
        var stepsNow = document.querySelectorAll("#edit-form [data-e-step]");
        if (stepsNow.length) stepsNow[stepsNow.length - 1].focus();
      });
      editForm.querySelectorAll("[data-e-drop-ing]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          readEdit();
          if (edit.ingredients.length < 2) { edit.ingredients = [{ amount: "", name: "", orig: "", was: false, est: false }]; }
          else edit.ingredients.splice(Number(btn.getAttribute("data-e-drop-ing")), 1);
          render();
        });
      });
      editForm.querySelectorAll("[data-e-drop-step]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          readEdit();
          if (edit.steps.length < 2) { edit.steps = [{ text: "", image: null }]; }
          else edit.steps.splice(Number(btn.getAttribute("data-e-drop-step")), 1);
          render();
        });
      });
    }
    bindCropButtons();
    book.querySelectorAll(".remove-page").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-id");
        if (armRemove !== id) { armRemove = id; render(); return; }
        recipes = recipes.filter(function (recipe) { return recipe.id !== id; });
        armRemove = "";
        updatedAt = Date.now();
        if (page >= pageCount()) page = clamp(pageCount() - 1);
        saveLocal();
        pushBook();
        toast("Removed that page.");
        render();
      });
    });
    book.querySelectorAll(".add-page, .add-cta").forEach(function (btn) {
      btn.addEventListener("click", function () { addAi(Number(btn.getAttribute("data-ai"))); });
    });
    book.querySelectorAll(".add-open").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = addedIds[Number(btn.getAttribute("data-ai"))];
        aiOpen = false;
        open = true;
        page = id ? pageIndexOfId(id) : 0;
        if (spreadMode() && page % 2) page -= 1;
        render();
      });
    });
    var back = document.getElementById("back-book");
    if (back) back.addEventListener("click", function () { rememberAsk(); aiOpen = false; render(); });
  }

  function openBook() {
    if (open || flipJob) return;
    open = true;
    page = 0;
    justOpened = false;
    saveLocal();
    render();
    if (reducedMotion()) return;
    startCoverFlip();
    if (flipJob) finishFlip(true);
  }
  function startCoverFlip() {
    var book = document.getElementById("book");
    var spread = book && book.querySelector(".spread");
    if (!book || !spread) return;
    runFlip({
      hinge: "left",
      coverEl: spread,
      underEl: spread,
      keepUnder: true,
      frontHTML: '<div class="cover">' + coverFace() + "</div>",
      underHTML: "",
      backHTML: '<div class="verso">Warren\'s Cookbook</div>',
      clip: false,
      coverFlip: true,
      onCommit: function () { render(); }
    });
  }
  function jumpToChapter(id) {
    readForm();
    var index = 0;
    bookPages().forEach(function (item, i) {
      if (item.kind === "divider" && item.chapter.id === id) index = i;
    });
    open = true;
    page = clamp(index);
    saveLocal();
    render();
  }
  function closeBook() {
    readForm();
    open = false;
    page = 0;
    saveLocal();
    render();
  }
  // A turn is only live while a finger or mouse button is holding it, or while
  // it settles. Anything else is a turn whose release the browser never told us
  // about (a native image drag, a lost mouse-up). Put the page back.
  function recoverFlip() {
    var job = flipJob;
    if (!job || job.settling || pointer) return false;
    settleFlip(job, false);
    return true;
  }
  function canTurn(dir) {
    recoverFlip();
    if (flipJob) return false;
    if (aiOpen) {
      if (dir < 0) return true;
      return aiIndex < results.length - 1;
    }
    if (!open) return dir > 0;
    if (dir < 0) return true;
    return !atEnd();
  }
  function go(dir) {
    recoverFlip();
    if (flipJob) return;
    readForm();
    if (!open) { if (dir > 0) openBook(); return; }
    if (dir < 0 && page === 0) { closeBook(); return; }
    if (dir > 0 && atEnd()) return;
    var next = clamp(page + dir * step());
    if (next === page) return;
    flipBook(dir, next);
    if (flipJob) finishFlip(true);
  }
  function turnAi(dir) {
    recoverFlip();
    if (flipJob) return;
    rememberAsk();
    if (dir < 0 && aiIndex <= 0) { aiOpen = false; render(); return; }
    var next = aiIndex + dir;
    if (next < 0 || next >= results.length) return;
    var leaf = document.querySelector(".ai-leaf");
    var pageEl = leaf && leaf.querySelector(".ai-design");
    if (!leaf || !pageEl || reducedMotion()) { aiIndex = next; render(); return; }
    runFlip({
      hinge: dir > 0 ? "left" : "right",
      coverEl: pageEl,
      underEl: leaf,
      frontHTML: pageEl.outerHTML,
      underHTML: designArticle(next),
      backHTML: verso(),
      clip: !spreadMode(),
      onCommit: function () { aiIndex = next; render(); }
    });
    if (flipJob && !pointer) finishFlip(true);
  }
  function flipBook(dir, next) {
    if (reducedMotion()) { page = next; saveLocal(); render(); return; }
    var spread = spreadMode();
    var leaf = document.querySelector(dir > 0 ? ".leaf-right, .leaf" : ".leaf-left, .leaf");
    if (spread) leaf = document.querySelector(dir > 0 ? ".leaf-right" : ".leaf-left");
    var pageEl = leaf && leaf.querySelector(".page");
    if (!leaf || !pageEl) { page = next; saveLocal(); render(); return; }
    var frontIndex = spread ? (dir > 0 ? page + 1 : page) : page;
    var underIndex = spread ? (dir > 0 ? next + 1 : next) : next;
    var backIndex = spread ? (dir > 0 ? next : next + 1) : -1;
    runFlip({
      hinge: dir > 0 ? "left" : "right",
      coverEl: pageEl,
      underEl: leaf,
      frontHTML: leafHtml(frontIndex, spread ? (dir > 0 ? "right" : "left") : "only"),
      underHTML: leafHtml(underIndex, spread ? (dir > 0 ? "right" : "left") : "only"),
      backHTML: backIndex < 0 ? verso() : leafHtml(backIndex, dir > 0 ? "left" : "right"),
      clip: !spread,
      onCommit: function () { page = next; saveLocal(); render(); }
    });
  }
  function runFlip(opts) {
    var book = document.getElementById("book");
    var rect = opts.coverEl.getBoundingClientRect();
    var host = book.getBoundingClientRect();
    var original = opts.underEl.innerHTML;
    if (!opts.keepUnder) opts.underEl.innerHTML = opts.underHTML;
    var node = document.createElement("div");
    node.className = "flip hinge-" + opts.hinge + (opts.coverFlip ? " cover-flip" : "");
    node.inert = true;
    node.style.left = (rect.left - host.left) + "px";
    node.style.top = (rect.top - host.top) + "px";
    node.style.width = rect.width + "px";
    node.style.height = rect.height + "px";
    node.style.transformOrigin = opts.hinge === "left" ? "left center" : "right center";
    node.innerHTML = '<div class="sheet front">' + stripIds(opts.frontHTML) + '<div class="shade"></div><div class="curl"></div></div>' +
      '<div class="sheet back">' + stripIds(opts.backHTML) + '<div class="shade"></div></div>';
    var shadow = document.createElement("div");
    shadow.className = "flip-shadow is-live";
    shadow.style.left = (rect.left - host.left + rect.width * 0.12) + "px";
    shadow.style.top = (rect.top - host.top + rect.height * 0.08) + "px";
    shadow.style.width = (rect.width * 0.76) + "px";
    shadow.style.height = (rect.height * 0.84) + "px";
    node.classList.add("is-live");
    book.appendChild(shadow);
    book.appendChild(node);
    if (opts.clip) book.classList.add("clip-flip");
    flipJob = {
      node: node,
      shadow: shadow,
      book: book,
      underEl: opts.underEl,
      original: original,
      onCommit: opts.onCommit,
      hinge: opts.hinge,
      width: rect.width,
      left: rect.left - host.left,
      top: rect.top - host.top,
      height: rect.height,
      p: 0,
      shade: node.querySelector(".sheet.front .shade"),
      curl: node.querySelector(".curl")
    };
    paintFlip();
    return flipJob;
  }
  function progressFromTravel(travel, width) {
    var w = width || 1;
    var fromHinge = w - Math.max(0, travel);
    var ratio = fromHinge / w;
    if (ratio > 1) ratio = 1;
    if (ratio < -1) ratio = -1;
    var theta = ratio >= 0 ? Math.acos(ratio) : Math.PI - Math.acos(-ratio);
    return theta / Math.PI;
  }
  function paintFlip() {
    var job = flipJob;
    if (!job) return;
    var p = job.p;
    var deg = (job.hinge === "left" ? -180 : 180) * p;
    var lift = Math.sin(p * Math.PI) * 28;
    var curl = Math.sin(p * Math.PI) * 7;
    job.node.style.transform = "rotateY(" + deg.toFixed(3) + "deg) rotateX(" + (job.hinge === "left" ? curl : -curl).toFixed(3) + "deg) translate3d(0,0," + lift.toFixed(2) + "px)";
    if (job.shade) job.shade.style.opacity = String(Math.sin(p * Math.PI) * 0.62);
    if (job.curl) {
      var slide = (job.hinge === "left" ? -70 : 70) * p;
      job.curl.style.transform = "translate3d(" + slide.toFixed(2) + "%,0,0)";
      job.curl.style.opacity = String(0.16 + Math.sin(p * Math.PI) * 0.42);
    }
    if (job.shadow) {
      var reach = Math.cos(p * Math.PI);
      var edge = job.hinge === "left"
        ? job.left + job.width * reach
        : job.left + job.width * (1 - reach);
      var shadowW = Math.max(36, job.width * 0.34);
      job.shadow.style.left = (edge - shadowW * (job.hinge === "left" ? 0.72 : 0.28)) + "px";
      job.shadow.style.top = (job.top + job.height * 0.06) + "px";
      job.shadow.style.width = shadowW + "px";
      job.shadow.style.height = (job.height * 0.88) + "px";
      job.shadow.style.opacity = String(Math.sin(p * Math.PI) * 0.9);
    }
  }
  function setFlipProgress(p) {
    if (!flipJob) return;
    flipJob.p = Math.max(0, Math.min(1, p));
    paintFlip();
  }
  function finishFlip(commit) {
    var job = flipJob;
    if (!job || job.settling) return;
    job.settling = true;
    var from = job.p;
    var target = commit ? 1 : 0;
    var start = performance.now();
    var ms = 280 + 520 * Math.abs(target - from);
    function frame(now) {
      if (flipJob !== job) return;
      var t = Math.min(1, (now - start) / ms);
      var e = 1 - Math.pow(1 - t, 3.2);
      setFlipProgress(from + (target - from) * e);
      if (t < 1) requestAnimationFrame(frame);
      else settleFlip(job, commit);
    }
    if (Math.abs(target - from) < 0.01) settleFlip(job, commit);
    else requestAnimationFrame(frame);
  }
  function settleFlip(job, commit) {
    if (flipJob !== job) return;
    job.node.classList.remove("is-live");
    if (job.shadow) job.shadow.classList.remove("is-live");
    job.node.remove();
    if (job.shadow) job.shadow.remove();
    job.book.classList.remove("clip-flip");
    flipJob = null;
    if (commit) job.onCommit();
    else render();
  }
  function onPointerDown(event) {
    if (pointer && pointer.active && event.pointerType === "touch" && event.pointerId !== pointer.id) return;
    if (pointer) endGesture(null);
    recoverFlip();
    if (flipJob && (flipJob.playing || flipJob.settling)) return;
    if (event.button != null && event.button !== 0) return;
    if (event.target.closest("input, textarea, select, a, label, .photo-shots")) return;
    var button = event.target.closest("button");
    if (button && button.id !== "open-book") return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, lx: event.clientX, lt: performance.now(), trail: [], active: false };
  }
  function onPointerMove(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (event.pointerType === "mouse" && event.buttons === 0) { endGesture(event); return; }
    var dx = event.clientX - pointer.x;
    var dy = event.clientY - pointer.y;
    if (!pointer.active) {
      if (Math.abs(dx) < 16 && Math.abs(dy) < 16) return;
      if (Math.abs(dy) > Math.abs(dx)) { pointer = null; return; }
      var dir = dx < 0 ? 1 : -1;
      if (!canTurn(dir)) { pointer = null; return; }
      pointer.dir = dir;
      pointer.active = true;
      swallowClick = true;
      beginDrag(dir);
      if (!flipJob) { pointer = null; return; }
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch (err) {}
    }
    if (!pointer || !flipJob) return;
    pointer.latestX = event.clientX;
    if (!pointer.frame) {
      pointer.frame = requestAnimationFrame(function () {
        if (!pointer || !flipJob) return;
        pointer.frame = 0;
        var moved = pointer.dir > 0 ? pointer.x - pointer.latestX : pointer.latestX - pointer.x;
        setFlipProgress(progressFromTravel(moved, flipJob.width));
      });
    }
    pointer.lx = event.clientX;
    pointer.lt = performance.now();
    pointer.trail.push([pointer.lx, pointer.lt]);
    if (pointer.trail.length > 8) pointer.trail.shift();
    event.preventDefault();
  }
  function endGesture(event) {
    if (gestureLock || !pointer) return;
    onPointerUp(event || { pointerId: null, type: "pointerup" });
  }
  function onPointerUp(event) {
    if (gestureLock) return;
    if (!pointer || (event.pointerId != null && event.pointerId !== pointer.id)) return;
    var active = pointer.active;
    var latest = pointer.latestX;
    var dir = pointer.dir;
    var origin = pointer.x;
    var speed = flickSpeed(pointer, dir);
    if (pointer.frame) cancelAnimationFrame(pointer.frame);
    pointer = null;
    if (!active || !flipJob) return;
    if (latest != null) {
      var moved = dir > 0 ? origin - latest : latest - origin;
      setFlipProgress(progressFromTravel(moved, flipJob.width));
    }
    // The click that follows a drag is ignored, but only the one that is about to arrive.
    clearTimeout(swallowTimer);
    swallowTimer = setTimeout(function () { swallowClick = false; }, 400);
    if (event.type === "pointercancel") { finishFlip(flipJob.p >= 0.5); return; }
    // A quick flick turns the page; a flick back cancels it. A slow drag
    // turns once the page is lifted past about two fifths of the way.
    var commit = flipJob.p >= 0.4;
    if (speed > 0.3 && flipJob.p > 0.04) commit = true;
    if (speed < -0.25) commit = false;
    finishFlip(commit);
  }
  function flickSpeed(ptr, dir) {
    var trail = ptr && ptr.trail;
    if (!trail || trail.length < 2) return 0;
    var last = trail[trail.length - 1];
    var now = performance.now();
    if (now - last[1] > 120) return 0;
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
  // Two-finger sideways swipes on a trackpad turn the page, one page per swipe.
  function onWheel(event) {
    var dx = event.deltaX, dy = event.deltaY;
    if (event.ctrlKey || Math.abs(dx) <= Math.abs(dy) * 1.2 || Math.abs(dx) < 1) return;
    var tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    event.preventDefault();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(function () { wheelLock = false; wheelAcc = 0; }, 180);
    if (wheelLock || flipJob) return;
    wheelAcc += dx;
    if (Math.abs(wheelAcc) < 60) return;
    var dir = wheelAcc > 0 ? 1 : -1;
    wheelAcc = 0;
    wheelLock = true;
    if (aiOpen) { if (canTurn(dir)) turnAi(dir); return; }
    if (canTurn(dir)) go(dir);
  }
  function beginDrag(dir) {
    readForm();
    rememberAsk();
    if (aiOpen) {
      if (dir < 0 && aiIndex <= 0) { aiOpen = false; render(); return; }
      var next = aiIndex + dir;
      var leaf = document.querySelector(".ai-leaf");
      var pageEl = leaf && leaf.querySelector(".ai-design");
      if (!leaf || !pageEl) return;
      runFlip({
        hinge: dir > 0 ? "left" : "right",
        coverEl: pageEl,
        underEl: leaf,
        frontHTML: pageEl.outerHTML,
        underHTML: designArticle(next),
        backHTML: verso(),
        clip: !spreadMode(),
        onCommit: function () { aiIndex = next; render(); }
      });
      return;
    }
    if (!open) {
      if (dir < 0 || reducedMotion()) { if (dir > 0) openBook(); return; }
      open = true;
      page = 0;
      saveLocal();
      gestureLock = true;
      render();
      startCoverFlip();
      gestureLock = false;
      if (flipJob) flipJob.playing = false;
      return;
    }
    if (dir < 0 && page === 0) { closeBook(); return; }
    var next = clamp(page + dir * step());
    flipBook(dir, next);
    if (flipJob) flipJob.playing = false;
  }

  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
      script.onload = function () {
        if (window.Tesseract) resolve(window.Tesseract);
        else reject(new Error("missing"));
      };
      script.onerror = function () { reject(new Error("cdn")); };
      document.head.appendChild(script);
    });
  }
  function draftFromOcr(text) {
    var lines = String(text || "").split(/\n/).map(function (line) { return line.trim(); }).filter(Boolean);
    var title = lines[0] || "";
    var ingredients = [];
    var steps = [];
    var mode = "";
    lines.slice(1).forEach(function (line) {
      if (/^ingredients?\b/i.test(line)) { mode = "ing"; return; }
      if (/^(method|steps|directions|instructions)\b/i.test(line)) { mode = "step"; return; }
      var cleaned = line.replace(/^[-*•]\s*/, "").replace(/^\d+[\).]\s*/, "");
      if (mode === "step" || /^\d+[\).]/.test(line)) steps.push(cleaned);
      else if (mode === "ing") {
        var amt = cleaned.match(/^((?:\d+\s+)?[\d./½¼¾]+\s*(?:g|kg|ml|l|tsp|tbsp|tablespoons?|teaspoons?|cups?|oz|lbs?|pounds?|cloves?)?)\s+(?:of\s+)?(.+)/i);
        if (amt) ingredients.push({ amount: amt[1], name: amt[2] });
        else ingredients.push({ amount: "", name: cleaned });
      }
    });
    var heat = /microwave/i.test(text) ? "microwave" : (/oven|bake/i.test(text) ? "oven" : "stovetop");
    if (!ingredients.length && !steps.length) {
      return {
        kind: "dish",
        recipe: {
          title: title,
          notes: lines.length ? lines.join("\n") : "No written recipe was readable. Type it in, then tap Add to my cookbook.",
          heat: heat,
          ingredients: [{ name: "", amount: "" }],
          steps: [""]
        }
      };
    }
    return {
      kind: "card",
      recipe: {
        title: title,
        heat: heat,
        notes: "",
        ingredients: ingredients.length ? ingredients : [{ name: "", amount: "" }],
        steps: steps.length ? steps : [""]
      }
    };
  }
  /* ---- photo reading: visible progress, visible errors, a retry ---- */
  function setPhoto(text, isBad, busyNow) {
    photoMsg = text;
    photoBad = !!isBad;
    photoBusy = !!busyNow;
  }
  function stopPhotoTimer() {
    if (photoTimer) { clearInterval(photoTimer); photoTimer = null; }
  }
  function showPhotoStatus() {
    var node = document.getElementById("photo-status");
    if (node && node.scrollIntoView) {
      try { node.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) { node.scrollIntoView(); }
    }
  }
  function photoProgress(run, started, local) {
    stopPhotoTimer();
    photoTimer = setInterval(function () {
      if (run !== photoRun || !photoBusy) { stopPhotoTimer(); return; }
      var secs = Math.round((Date.now() - started) / 1000);
      var total = photoTotal || 1;
      var text;
      if (local) {
        text = total > 1
          ? "Reading photo " + photoIndex + " of " + total + " on this phone… " + secs + " seconds."
          : "Reading the photo on this phone… " + secs + " seconds. This can take about a minute.";
      } else if (total > 1 && photoIndex >= total) {
        text = "Putting the pages together…";
      } else if (total > 1) {
        var guess = Math.min(total, 1 + Math.floor(secs / 8));
        text = guess < total ? "Reading photo " + guess + " of " + total : "Putting the pages together…";
      } else if (secs < 6) text = "Reading the photo…";
      else if (secs < 20) text = "Reading the photo… about " + Math.max(3, 15 - secs) + " seconds left";
      else if (secs < 45) text = "Still reading. Pages with a lot of writing take longer…";
      else text = "Taking longer than usual. Hang on, or stop and try again.";
      photoMsg = text;
      var node = document.getElementById("photo-status-text");
      if (node) node.textContent = text;
    }, 1000);
  }
  function paintPhotoText() {
    var node = document.getElementById("photo-status-text");
    if (node) node.textContent = photoMsg;
  }
  function failPhoto(run, text, url) {
    if (run !== photoRun) return;
    stopPhotoTimer();
    photoUrl = url || photoUrl;
    setPhoto(text, true, false);
    render();
    showPhotoStatus();
  }
  function clearPhotoRead() {
    photoDraft = "";
    photoMsg = "";
    photoBad = false;
    photoBusy = false;
    photoFile = null;
    photoUrl = "";
    photoShots = [];
    photoIndex = 1;
    photoTotal = 1;
    photoRun++;
    stopPhotoTimer();
  }
  function shotId() {
    return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function moveShot(index, dir) {
    var to = index + dir;
    if (to < 0 || to >= photoShots.length) return;
    readForm();
    var next = photoShots.slice();
    var item = next.splice(index, 1)[0];
    next.splice(to, 0, item);
    photoShots = next;
    photoUrl = photoShots[0].url;
    render();
  }
  function removeShot(index) {
    readForm();
    photoShots = photoShots.filter(function (_, i) { return i !== index; });
    photoUrl = photoShots[0] ? photoShots[0].url : "";
    render();
  }
  function bindShotDrag(form) {
    var list = form.querySelector(".photo-shots");
    if (!list) return;
    var fromId = "";
    list.addEventListener("pointerdown", function (event) {
      var shot = event.target.closest(".photo-shot");
      if (!shot || event.target.closest("button") || photoBusy) return;
      event.stopPropagation();
      fromId = shot.getAttribute("data-shot") || "";
      try { list.setPointerCapture(event.pointerId); } catch (err) {}
    });
    list.addEventListener("pointerup", function (event) {
      if (!fromId) return;
      var over = document.elementFromPoint(event.clientX, event.clientY);
      var target = over && over.closest ? over.closest(".photo-shot") : null;
      var toId = target ? target.getAttribute("data-shot") : "";
      var from = photoShots.findIndex(function (shot) { return shot.id === fromId; });
      var to = photoShots.findIndex(function (shot) { return shot.id === toId; });
      fromId = "";
      if (from < 0 || to < 0 || from === to) return;
      readForm();
      var next = photoShots.slice();
      var item = next.splice(from, 1)[0];
      next.splice(to, 0, item);
      photoShots = next;
      photoUrl = photoShots[0].url;
      render();
    });
  }
  function addShotFiles(files) {
    var room = 6 - photoShots.length;
    if (room <= 0) { toast("Six photos is the limit for one recipe."); return; }
    var batch = files.slice(0, room);
    if (files.length > room) toast("Six photos is the limit. The extra ones were left out.");
    var run = photoRun;
    setPhoto("Getting the photo ready…", false, true);
    render();
    var chain = Promise.resolve();
    batch.forEach(function (file, index) {
      chain = chain.then(function () {
        if (run !== photoRun) return;
        photoMsg = batch.length > 1 ? "Getting photo " + (index + 1) + " of " + batch.length + " ready…" : "Getting the photo ready…";
        paintPhotoText();
        return compressFile(file, 1024).then(function (url) {
          if (run !== photoRun) return;
          return url;
        }).then(function (url) {
          if (!url || run !== photoRun) return;
          var shot = { id: shotId(), url: url };
          photoShots = photoShots.concat([shot]);
          photoUrl = photoShots[0].url;
          photoFile = file;
          freshShots.push(shot);
        }, function (err) {
          var heic = /heic|heif/i.test((file && (file.type || file.name)) || "");
          toast(err && err.message === "large" ? "One photo was too large. Try a smaller one."
            : heic ? "This browser can’t open a HEIC photo. Share it as a JPEG."
            : "One photo didn’t load. Try a JPEG or PNG.");
        });
      });
    });
    chain.then(function () {
      if (run !== photoRun) return;
      setPhoto("", false, false);
      render();
      var queue = freshShots;
      freshShots = [];
      offerCropShots(queue);
    });
  }
  // After photos are added to "Read a recipe from photos", offer to crop each one.
  function offerCropShots(queue) {
    if (!queue.length || cropState || photoBusy) return;
    var shot = queue.shift();
    if (photoShots.indexOf(shot) < 0) { offerCropShots(queue); return; }
    var before = shot.url;
    openCropper(before, {
      title: "Photo added — crop it?",
      hint: "Drag the box to move it, or drag its corners and edges to resize. Or keep the full photo.",
      applyLabel: "Apply Crop", fullLabel: "Keep Full Photo", fresh: true
    }).then(function (res) {
      var at = photoShots.indexOf(shot);
      if (res.action === "crop" && at >= 0 && photoShots[at].url === before) {
        photoShots[at] = { id: shot.id, url: res.url };
        photoUrl = photoShots[0].url;
        render();
      }
      offerCropShots(queue);
    });
  }
  function mergePhotoReads(parts) {
    var ingredients = [];
    var seenIng = {};
    var steps = [];
    var seenStep = {};
    var title = "";
    var cardTitle = "";
    var notes = [];
    var seenNote = {};
    var heat = "";
    var chapter = "";
    var kind = "dish";
    parts.forEach(function (part) {
      var recipe = part && part.recipe || {};
      if (part && part.kind === "card") kind = "card";
      if (part && part.kind === "card" && recipe.title && !cardTitle) cardTitle = recipe.title;
      if (!title && recipe.title) title = recipe.title;
      if (!heat && recipe.heat) heat = recipe.heat;
      if (!chapter && recipe.chapter) chapter = recipe.chapter;
      (recipe.ingredients || []).forEach(function (item) {
        var key = String(item.name || "").trim().toLowerCase();
        if (!key || seenIng[key]) return;
        seenIng[key] = true;
        ingredients.push({ name: item.name, amount: item.amount || "" });
      });
      (recipe.steps || []).forEach(function (step) {
        var line = String(step || "").trim();
        var key = line.toLowerCase();
        if (!key || seenStep[key]) return;
        seenStep[key] = true;
        steps.push(line);
      });
      var note = String(recipe.notes || "").trim();
      if (note && !seenNote[note]) { seenNote[note] = true; notes.push(note); }
    });
    return {
      kind: kind,
      recipe: {
        title: cardTitle || title,
        heat: heat || "stovetop",
        chapter: chapter,
        notes: notes.join(" "),
        ingredients: ingredients,
        steps: steps
      }
    };
  }
  function oldSingleWorker(res) {
    return !!(res && res.status === 400 && res.json && res.json.error === "Send a JPEG photo.");
  }
  function readOnDevice(url, run, why) {
    photoShots = photoShots.length ? photoShots : [{ id: shotId(), url: url }];
    photoUrl = url;
    readShotsOnDevice(run, why);
  }
  function readShotsOnDevice(run, why) {
    var mine = run || ++photoRun;
    var shots = photoShots.slice();
    if (!shots.length) return;
    photoTotal = shots.length;
    photoIndex = 1;
    photoUrl = shots[0].url;
    setPhoto((why ? why + " " : "") + (shots.length > 1 ? "Reading photo 1 of " + shots.length + " on this phone…" : "Reading the photo on this phone. This can take about a minute…"), false, true);
    render();
    showPhotoStatus();
    photoProgress(mine, Date.now(), true);
    var texts = [];
    loadTesseract().then(function (Tesseract) {
      var chain = Promise.resolve();
      shots.forEach(function (shot, index) {
        chain = chain.then(function () {
          if (mine !== photoRun) return;
          photoIndex = index + 1;
          photoMsg = shots.length > 1
            ? "Reading photo " + photoIndex + " of " + shots.length + " on this phone…"
            : "Reading the photo on this phone. This can take about a minute…";
          paintPhotoText();
          return Tesseract.recognize(shot.url, "eng").then(function (result) {
            var text = result && result.data && result.data.text ? result.data.text.trim() : "";
            if (text) texts.push(text);
          });
        });
      });
      return chain;
    }).then(function () {
      if (mine !== photoRun) return;
      stopPhotoTimer();
      if (!texts.length) throw new Error("empty");
      setPhoto("Read on this phone. Check every line, then tap Add to my cookbook.", false, false);
      applyPhotoDraft(draftFromOcr(texts.join("\n\n")), shots[0].url);
    }).catch(function () {
      if (mine !== photoRun) return;
      stopPhotoTimer();
      applyPhotoDraft({
        kind: "dish",
        recipe: {
          title: "",
          notes: "The photos are attached. Type the recipe, then tap Add to my cookbook.",
          ingredients: [{ name: "", amount: "" }],
          steps: [""]
        }
      }, shots[0].url);
      photoDraft = "";
      setPhoto("This phone couldn’t read the words either. The first photo is attached. Type the recipe, or try again.", true, false);
      render();
      showPhotoStatus();
    });
  }
  function photoRouteDown(res) {
    return !res || res.status === 404 || res.status === 503 || (res.json && res.json.code === "vision");
  }
  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error("timeout")); }, ms);
      promise.then(function (value) { clearTimeout(timer); resolve(value); }, function (err) { clearTimeout(timer); reject(err); });
    });
  }
  function finishPhoto(run, payload, url) {
    if (run !== photoRun) return;
    stopPhotoTimer();
    setPhoto("", false, false);
    applyPhotoDraft(payload, url);
  }
  function handlePhotoFailure(run, res, err, url) {
    if (run !== photoRun) return;
    if (res && res.status === 401) { failPhoto(run, "The recipe reader didn’t accept the unlock key. Lock and unlock the app, then try again.", url); return; }
    if (res && res.status === 429) { failPhoto(run, (res.json && res.json.error) || "Too many photos this hour. Try again later.", url); return; }
    if (photoRouteDown(res) || (err && err.message !== "timeout")) {
      if (res && photoRouteDown(res)) { readShotsOnDevice(run, "The recipe reader isn’t available right now."); return; }
    }
    if (err && err.message === "timeout") { failPhoto(run, "The recipe reader took too long to answer.", url); return; }
    if (!res) { failPhoto(run, "Couldn’t reach the recipe reader. Check your connection.", url); return; }
    failPhoto(run, ((res.json && res.json.error) || "That photo didn’t come back as a recipe.") + " You can try again.", url);
  }
  function readShots() {
    if (!photoShots.length || photoBusy) return;
    readForm();
    var run = ++photoRun;
    var shots = photoShots.slice();
    photoTotal = shots.length;
    photoIndex = 1;
    photoUrl = shots[0].url;
    var label = shots.length > 1 ? "Reading photo 1 of " + shots.length : "Reading the photo…";
    setPhoto(label, false, true);
    render();
    showPhotoStatus();
    photoProgress(run, Date.now(), false);
    if (preview()) {
      stopPhotoTimer();
      setPhoto("", false, false);
      applyPhotoDraft({
        kind: "dish",
        recipe: {
          title: "Skillet lime chicken",
          summary: "A likely recipe from the photo.",
          heat: "stovetop",
          chapter: "chicken",
          notes: "Check the amounts before you add the page.",
          ingredients: [
            { name: "chicken thighs", amount: "400 g" },
            { name: "lime", amount: "1" }
          ],
          steps: ["Heat the pan.", "Cook the chicken.", "Finish with lime."]
        }
      }, shots[0].url);
      return;
    }
    if (shots.length === 1) {
      askPhoto(run, { image: shots[0].url }, 90000).then(function (res) {
        if (run !== photoRun) return;
        if (res.ok && res.json && res.json.recipe) { finishPhoto(run, res.json, shots[0].url); return; }
        handlePhotoFailure(run, res, null, shots[0].url);
      }, function (err) { handlePhotoFailure(run, null, err, shots[0].url); });
      return;
    }
    askPhoto(run, { images: shots.map(function (shot) { return shot.url; }) }, Math.min(240000, 70000 * shots.length)).then(function (res) {
      if (run !== photoRun) return;
      if (res.ok && res.json && res.json.recipe) { finishPhoto(run, res.json, shots[0].url); return; }
      if (oldSingleWorker(res)) { readOneByOne(shots, run); return; }
      handlePhotoFailure(run, res, null, shots[0].url);
    }, function (err) { handlePhotoFailure(run, null, err, shots[0].url); });
  }
  function askPhoto(run, body, ms) {
    return withTimeout(WdApi.request("recipes", "/api/photo", { method: "POST", body: body }), ms);
  }
  function readOneByOne(shots, run) {
    var parts = [];
    var chain = Promise.resolve();
    shots.forEach(function (shot, index) {
      chain = chain.then(function () {
        if (run !== photoRun) return;
        photoIndex = index + 1;
        photoMsg = "Reading photo " + photoIndex + " of " + shots.length;
        paintPhotoText();
        return askPhoto(run, { image: shot.url }, 90000).then(function (res) {
          if (run !== photoRun) return;
          if (res.ok && res.json && res.json.recipe) { parts.push(res.json); return; }
          var err = new Error("photo");
          err.res = res;
          throw err;
        });
      });
    });
    return chain.then(function () {
      if (run !== photoRun || parts.length !== shots.length) return;
      photoIndex = shots.length;
      photoMsg = "Putting the pages together…";
      paintPhotoText();
      finishPhoto(run, mergePhotoReads(parts), shots[0].url);
    }, function (err) {
      handlePhotoFailure(run, err && err.res, err && err.res ? null : err, shots[0].url);
    });
  }
  function settleImported(recipe, paint) {
    var gaps = sectionGaps(recipe);
    if ((gaps.ingredients && gaps.steps) || (!gaps.ingredients && !gaps.steps)) { paint(recipe); return; }
    var local = fillRecipeParts(recipe);
    paint(local);
    if (preview()) return;
    WdApi.request("recipes", "/api/complete", { method: "POST", body: { recipes: [{ title: recipe.title || "", notes: recipe.notes || "", heat: recipe.heat || "", ingredients: namedIngredients(recipe), steps: keptSteps(recipe).map(stepPlain) }] } }).then(function (res) {
      if (draftTouched) return;
      var got = res.ok && res.json && res.json.recipes && res.json.recipes[0];
      if (got && got.ingredients && got.ingredients.length && got.steps && got.steps.length) { paint(Object.assign({}, recipe, got)); return; }
      local.partsError = res.status === 404 || res.status === 503
        ? "A fuller fill needs the recipe worker update. A basic version is in the form."
        : ((res.json && res.json.error) || "The recipe reader didn’t finish that section. A basic version is in the form.");
      paint(local);
    }, function () {
      if (draftTouched) return;
      local.partsError = "Couldn’t reach the recipe reader. A basic version is in the form.";
      paint(local);
    });
  }
  function applyPhotoDraft(payload, url) {
    settleImported(payload.recipe || {}, function (recipe) { paintPhotoDraft(payload, recipe, url); });
  }
  function paintPhotoDraft(payload, recipe, url) {
    draft = emptyDraft();
    draft.title = recipe.title || "";
    draft.heat = recipe.heat === "microwave" || recipe.heat === "oven" ? recipe.heat : "stovetop";
    draft.chapter = recipe.chapter || "";
    draft.notes = recipe.notes || "";
    draft.minutes = recipe.minutes || null;
    draft.servings = recipe.servings || null;
    draft.minutesEstimated = !!recipe.minutesEstimated;
    draft.servingsEstimated = !!recipe.servingsEstimated;
    draft.partsNote = recipe.partsNote || "";
    draft.partsError = recipe.partsError || "";
    draft.partsFilled = recipe.partsFilled || "";
    draft.fillReady = !!(recipe.partsFilled || recipe.partsNote);
    draft.ingredients = (recipe.ingredients || []).map(function (item) {
      return { amount: item.amount || "", name: item.name || "" };
    });
    if (!draft.ingredients.length) draft.ingredients = [{ amount: "", name: "" }];
    draft.steps = (recipe.steps || []).map(stepPlain);
    if (!draft.steps.length) draft.steps = [""];
    draft.photoData = url || "";
    draft.photoFocus = null;
    if (url) focusDraftPhoto(url);
    photoDraft = payload.kind === "card" ? "card" : "guess";
    photoBusy = false;
    message = recipe.partsError || recipe.partsNote || "";
    bad = !!recipe.partsError;
    draftTouched = false;
    open = true;
    aiOpen = false;
    page = 0;
    saveLocal();
    render();
  }
  /* Browsers apply the EXIF rotation when they decode an <img>, so drawing it to a
     canvas gives an upright JPEG. Step the quality and then the size down until it fits. */
  function compressFile(file, maxSize) {
    return new Promise(function (resolve, reject) {
      var objectUrl = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(objectUrl);
        if (!img.width || !img.height) { reject(new Error("decode")); return; }
        var longest = maxSize || 1000;
        var url = "";
        for (var attempt = 0; attempt < 4 && !url; attempt++) {
          var scale = Math.min(1, longest / Math.max(img.width, img.height));
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          var ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          var qualities = [0.8, 0.65, 0.5, 0.38];
          for (var q = 0; q < qualities.length; q++) {
            var out = canvas.toDataURL("image/jpeg", qualities[q]);
            if (out.indexOf("data:image/jpeg") === 0 && out.length <= 380000) { url = out; break; }
          }
          longest = Math.round(longest * 0.75);
        }
        if (url) resolve(url);
        else reject(new Error("large"));
      };
      img.onerror = function () { URL.revokeObjectURL(objectUrl); reject(new Error("decode")); };
      img.src = objectUrl;
    });
  }
  function shrinkDataUrl(url) {
    if (!url || url.indexOf("data:") !== 0 || url.length < 300000) return Promise.resolve(url);
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var max = 1000;
        var scale = Math.min(1, max / Math.max(img.width, img.height));
        var canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        var next = canvas.toDataURL("image/jpeg", 0.7);
        resolve(next.length < url.length ? next : url);
      };
      img.onerror = function () { resolve(url); };
      img.src = url;
    });
  }

  /* ---- Video file: audio -> transcript -> recipe, plus a screen grab for each step ---- */
  function paintVid() {
    var box = document.getElementById("vid-status");
    if (!box) return;
    var text = document.getElementById("vid-status-text");
    var fill = document.getElementById("vid-bar-fill");
    if (text) text.textContent = vid.busy ? vid.label : vid.msg;
    if (fill) fill.style.width = Math.round(vid.pct) + "%";
  }
  function vidStage(run, label, pct) {
    if (run !== vid.run) throw new Error("stopped");
    vid.label = label;
    vid.pct = pct;
    paintVid();
  }
  function vidFail(run, message) {
    if (run !== vid.run) return;
    vid.busy = false;
    vid.bad = true;
    vid.msg = message;
    render();
    var box = document.getElementById("vid-status");
    if (box && box.scrollIntoView) { try { box.scrollIntoView({ block: "nearest" }); } catch (e) {} }
  }
  function loadVideoEl(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var el = document.createElement("video");
      el.muted = true;
      el.defaultMuted = true;
      el.playsInline = true;
      el.setAttribute("playsinline", "");
      el.preload = "auto";
      var timer = setTimeout(function () { URL.revokeObjectURL(url); reject(new Error("decode")); }, 30000);
      el.onloadedmetadata = function () {
        clearTimeout(timer);
        if (!isFinite(el.duration) || !el.videoWidth) { URL.revokeObjectURL(url); reject(new Error("decode")); return; }
        resolve({ el: el, url: url });
      };
      el.onerror = function () { clearTimeout(timer); URL.revokeObjectURL(url); reject(new Error("decode")); };
      el.src = url;
      el.load();
    });
  }
  function seekTo(el, t) {
    return new Promise(function (resolve) {
      var done = false;
      var finish = function (ok) {
        if (done) return;
        done = true;
        el.removeEventListener("seeked", onSeeked);
        clearTimeout(timer);
        resolve(ok);
      };
      var onSeeked = function () { finish(true); };
      var timer = setTimeout(function () { finish(false); }, 8000);
      el.addEventListener("seeked", onSeeked);
      try { el.currentTime = Math.max(0, Math.min(el.duration - 0.05, t)); } catch (e) { finish(false); }
    });
  }
  /* Sharpness (variance of a Laplacian) and exposure on a small grey copy of the frame. */
  function frameScore(canvasEl) {
    var w = 192;
    var h = Math.max(1, Math.round(canvasEl.height * w / canvasEl.width));
    var small = document.createElement("canvas");
    small.width = w; small.height = h;
    var c = small.getContext("2d");
    c.drawImage(canvasEl, 0, 0, w, h);
    var data = c.getImageData(0, 0, w, h).data;
    var grey = new Float32Array(w * h);
    var sum = 0;
    for (var i = 0; i < w * h; i++) {
      grey[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      sum += grey[i];
    }
    var mean = sum / (w * h);
    var acc = 0, accSq = 0, n = 0;
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var k = y * w + x;
        var lap = 4 * grey[k] - grey[k - 1] - grey[k + 1] - grey[k - w] - grey[k + w];
        acc += lap; accSq += lap * lap; n++;
      }
    }
    var variance = n ? accSq / n - (acc / n) * (acc / n) : 0;
    var exposure = mean < 35 || mean > 225 ? 0.25 : (mean < 60 || mean > 205 ? 0.7 : 1);
    return variance * exposure;
  }
  function grabFrame(el, t, width, quality) {
    return seekTo(el, t).then(function () {
      if (!el.videoWidth || el.readyState < 2) return null;
      var scale = Math.min(1, width / el.videoWidth);
      var canvasEl = document.createElement("canvas");
      canvasEl.width = Math.max(2, Math.round(el.videoWidth * scale));
      canvasEl.height = Math.max(2, Math.round(el.videoHeight * scale));
      var ctx = canvasEl.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
      try { ctx.drawImage(el, 0, 0, canvasEl.width, canvasEl.height); } catch (e) { return null; }
      var score = frameScore(canvasEl);
      var url = canvasEl.toDataURL("image/jpeg", quality || 0.7);
      for (var q = (quality || 0.7) - 0.1; url.length > 120000 && q > 0.3; q -= 0.1) url = canvasEl.toDataURL("image/jpeg", q);
      return { url: url, score: score, t: t };
    });
  }
  function bestFrame(el, times, width, quality) {
    var best = null;
    var chain = Promise.resolve();
    times.forEach(function (t) {
      chain = chain.then(function () {
        return grabFrame(el, t, width, quality).then(function (got) { if (got && (!best || got.score > best.score)) best = got; });
      });
    });
    return chain.then(function () { return best; });
  }
  function wavBlob(samples) {
    var buffer = new ArrayBuffer(44 + samples.length * 2);
    var view = new DataView(buffer);
    var text = function (at, str) { for (var i = 0; i < str.length; i++) view.setUint8(at + i, str.charCodeAt(i)); };
    text(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); text(8, "WAVE"); text(12, "fmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, 16000, true); view.setUint32(28, 32000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, "data"); view.setUint32(40, samples.length * 2, true);
    for (var i = 0; i < samples.length; i++) {
      var v = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, v < 0 ? v * 32768 : v * 32767, true);
    }
    return new Blob([buffer], { type: "audio/wav" });
  }
  function blobDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result)); };
      reader.onerror = function () { reject(new Error("read")); };
      reader.readAsDataURL(blob);
    });
  }
  /* 16 kHz mono samples from the video's own audio track, or null if it has none this browser can read. */
  function extractAudio(file) {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Ctx || !Off) return Promise.resolve(null);
    return file.arrayBuffer().then(function (bytes) {
      var ctx = new Ctx();
      var shut = function () { try { if (ctx.state !== "closed") ctx.close(); } catch (e) {} };
      return new Promise(function (resolve, reject) {
        // Newer browsers also return a promise; catch it so a track the browser
        // can't read never surfaces as an unhandled error.
        var pending = ctx.decodeAudioData(bytes, resolve, reject);
        if (pending && typeof pending.catch === "function") pending.catch(reject);
      }).then(function (decoded) {
        shut();
        var length = Math.max(1, Math.ceil(decoded.duration * 16000));
        var off = new Off(1, length, 16000);
        var src = off.createBufferSource();
        src.buffer = decoded;
        src.connect(off.destination);
        src.start(0);
        var rendered = off.startRendering();
        return Promise.resolve(rendered).then(function (out) { return out.getChannelData(0); });
      }, function (err) { shut(); throw err; });
    }).catch(function () { return null; });
  }
  function rms(samples) {
    if (!samples || !samples.length) return 0;
    var step = Math.max(1, Math.floor(samples.length / 40000));
    var acc = 0, n = 0;
    for (var i = 0; i < samples.length; i += step) { acc += samples[i] * samples[i]; n++; }
    return Math.sqrt(acc / Math.max(1, n));
  }
  var STOCK_SPEECH = /^(?:thank you\.?|thanks for watching\.?|you|bye\.?|\.+)$/i;
  function transcribeSamples(run, samples) {
    var chunk = 16000 * 60;
    var total = Math.ceil(samples.length / chunk);
    var all = [];
    var chain = Promise.resolve();
    for (var c = 0; c < total; c++) {
      (function (index) {
        chain = chain.then(function () {
          vidStage(run, total > 1 ? "Transcribing the audio (" + (index + 1) + " of " + total + ")…" : "Transcribing the audio…", 30 + 30 * index / total);
          var piece = samples.subarray(index * chunk, Math.min(samples.length, (index + 1) * chunk));
          if (rms(piece) < 0.002) return null;
          return blobDataUrl(wavBlob(piece)).then(function (dataUrl) {
            return withTimeout(WdApi.request("recipes", "/api/transcribe", { method: "POST", body: { audio: dataUrl } }), 120000);
          }).then(function (res) {
            if (run !== vid.run) throw new Error("stopped");
            if (!res.ok || !res.json) {
              var err = new Error((res.json && res.json.error) || "transcribe");
              err.missing = res.status === 404 || res.status === 503;
              throw err;
            }
            (res.json.segments || []).forEach(function (seg) {
              var text = String(seg.text || "").trim();
              if (!text || STOCK_SPEECH.test(text)) return;
              all.push({ start: index * 60 + (Number(seg.start) || 0), end: index * 60 + (Number(seg.end) || 0), text: text });
            });
          });
        });
      })(c);
    }
    return chain.then(function () { return all; });
  }
  var STOPWORDS = " the a an and or of to in on with for is are be it this that then until your you we i they them as at by from into over up out its it's more some any add put take just will can about so but if when have has had do does not no their there here our all each one two very".split(" ");
  function stepWords(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(function (w) { return w.length > 2 && STOPWORDS.indexOf(w) === -1; });
  }
  /* Pick a moment for each step: the spoken line that shares the most words with it, never earlier than the last one. */
  function stepTimes(steps, segments, duration) {
    var n = steps.length;
    var segWords = segments.map(function (seg) { return stepWords(seg.text); });
    var times = [];
    var floor = 0;
    steps.forEach(function (text, i) {
      var words = stepWords(text);
      var best = -1, bestScore = 0;
      for (var k = floor; k < segments.length; k++) {
        var score = 0;
        words.forEach(function (w) { if (segWords[k].indexOf(w) !== -1) score++; });
        if (score > bestScore) { bestScore = score; best = k; }
      }
      var t;
      if (best >= 0) { floor = best; t = (segments[best].start + segments[best].end) / 2; }
      else t = duration * (i + 0.5) / n;
      var prev = times.length ? times[times.length - 1] : -1;
      if (t <= prev + 0.8) t = prev + 1.2;
      times.push(Math.min(duration - 0.4, Math.max(0.3, t)));
    });
    return times;
  }
  function spreadTimes(count, duration) {
    var out = [];
    for (var i = 0; i < count; i++) out.push(Math.min(duration - 0.4, Math.max(0.3, duration * (i + 0.5) / count)));
    return out;
  }
  function readVideoFile(file) {
    if (vid.busy) return;
    var isVideo = /^video\//i.test(file.type || "") || /\.(mp4|mov|m4v|webm|3gp|mkv)$/i.test(file.name || "");
    if (!isVideo) { vid.busy = false; vid.bad = true; vid.msg = "That isn’t a video file."; render(); return; }
    if (file.size > VID_MAX_BYTES) {
      vid.busy = false; vid.bad = true;
      vid.msg = "That video is " + Math.round(file.size / 1048576) + " MB. The limit is 150 MB. Trim it, or record it at a lower quality, and try again.";
      render();
      return;
    }
    readForm();
    var run = ++vid.run;
    vid.busy = true; vid.bad = false; vid.msg = ""; vid.label = "Reading the video…"; vid.pct = 3;
    render();
    var cleanup = function () {};
    var segments = [];
    var noSpeech = false;
    var info = null;
    loadVideoEl(file).then(function (loaded) {
      info = loaded;
      cleanup = function () { URL.revokeObjectURL(loaded.url); };
      var duration = loaded.el.duration;
      if (duration > VID_MAX_SECONDS) {
        var err = new Error("long");
        err.minutes = (duration / 60).toFixed(1);
        throw err;
      }
      vidStage(run, "Pulling out the audio…", 12);
      return extractAudio(file);
    }).then(function (samples) {
      if (preview()) return [{ start: 4, end: 9, text: "Peel the fruit." }, { start: 40, end: 46, text: "Tie it with twine." }, { start: 90, end: 96, text: "Hang it to dry." }];
      if (!samples || rms(samples) < 0.004) { noSpeech = true; return null; }
      return transcribeSamples(run, samples);
    }).then(function (found) {
      if (found) segments = found;
      var words = segments.map(function (seg) { return seg.text; }).join(" ").split(/\s+/).filter(Boolean).length;
      if (words < 25 && !preview()) noSpeech = true;
      if (preview()) return { recipe: { title: "Preview video recipe", heat: "stovetop", ingredients: [{ name: "persimmon", amount: "" }], steps: ["Peel the fruit.", "Tie it with twine.", "Hang it to dry."] }, guess: false };
      if (noSpeech) return visionRecipe(run, info.el, info.el.duration);
      vidStage(run, "Writing the recipe…", 62);
      var text = segments.map(function (seg) { return seg.text; }).join(" ");
      return withTimeout(WdApi.request("recipes", "/api/spoken-recipe", { method: "POST", body: { text: text } }), 90000).then(function (res) {
        if (run !== vid.run) throw new Error("stopped");
        if (res.ok && res.json && res.json.recipe) return { recipe: res.json.recipe, guess: false };
        noSpeech = true;
        return visionRecipe(run, info.el, info.el.duration);
      }, function () { throw new Error("worker"); });
    }).then(function (made) {
      var recipe = made.recipe;
      var duration = info.el.duration;
      var stepTexts = (recipe.steps || []).map(stepPlain).filter(Boolean);
      var times = (noSpeech || !segments.length) ? spreadTimes(stepTexts.length, duration) : stepTimes(stepTexts, segments, duration);
      var frames = [];
      var chain = Promise.resolve();
      times.forEach(function (t, i) {
        chain = chain.then(function () {
          vidStage(run, "Grabbing a frame for step " + (i + 1) + " of " + times.length + "…", 70 + 20 * i / Math.max(1, times.length));
          return bestFrame(info.el, [t, t + 0.7], 640, 0.7).then(function (got) { frames.push(got); });
        });
      });
      return chain.then(function () {
        vidStage(run, "Choosing the cover photo…", 92);
        var coverTimes = [];
        for (var i = 0; i < 8; i++) coverTimes.push(duration * (0.55 + 0.42 * i / 7));
        return bestFrame(info.el, coverTimes, 1280, 0.8);
      }).then(function (cover) {
        return { recipe: recipe, frames: frames, stepTexts: stepTexts, cover: cover, guess: made.guess || noSpeech, noSpeech: noSpeech };
      });
    }).then(function (done) {
      cleanup();
      if (run !== vid.run) return;
      var recipe = Object.assign({}, done.recipe);
      recipe.steps = done.stepTexts.map(function (text, i) {
        var frame = done.frames[i];
        return frame ? { text: text, image: { source: "video", url: frame.url, credit: "", license: "", page: "" } } : text;
      });
      recipe.image = done.cover ? { source: "video", url: done.cover.url, credit: "", license: "", page: "" } : null;
      vid.busy = false; vid.bad = false; vid.pct = 100;
      vid.msg = done.noSpeech ? "No speech to read, so this recipe is a guess from what the camera shows. Check every line." : "";
      var limits = done.noSpeech ? [vid.msg] : [];
      vid.msg = "";
      applyVideoDraft({ platform: "file", limits: limits, source: { author: "", url: "", thumbnail: "" }, recipe: recipe });
    }).catch(function (err) {
      cleanup();
      if (run !== vid.run) return;
      if (err && err.message === "stopped") return;
      if (err && err.message === "long") return vidFail(run, "That video is " + err.minutes + " minutes long. The limit is 4 minutes. Trim it and try again.");
      if (err && err.message === "decode") return vidFail(run, "This browser can’t play that video. On an iPhone, pick it from Photos. Otherwise try an MP4 or WebM.");
      if (err && err.missing) return vidFail(run, "Video files need the recipe worker update. Deploy wd-recipes, then try again.");
      if (err && err.message === "timeout") return vidFail(run, "That took too long. Try a shorter video.");
      vidFail(run, (err && err.message && err.message !== "worker" ? err.message + " " : "") + "Couldn’t read that video. Check your connection and try again.");
    });
  }
  /* No usable speech: look at a few frames and let the photo reader guess the dish. */
  function visionRecipe(run, el, duration) {
    var count = Math.min(6, Math.max(2, Math.round(duration / 8)));
    var times = spreadTimes(count, duration);
    var urls = [];
    var chain = Promise.resolve();
    times.forEach(function (t, i) {
      chain = chain.then(function () {
        vidStage(run, "Looking at the video (" + (i + 1) + " of " + count + ")…", 30 + 25 * i / count);
        return grabFrame(el, t, 640, 0.65).then(function (got) { if (got) urls.push(got.url); });
      });
    });
    return chain.then(function () {
      if (!urls.length) throw new Error("decode");
      vidStage(run, "Writing the recipe…", 60);
      return askPhoto(run, urls.length === 1 ? { image: urls[0] } : { images: urls }, 150000);
    }).then(function (res) {
      if (run !== vid.run) throw new Error("stopped");
      if (res.ok && res.json && res.json.recipe) return { recipe: res.json.recipe, guess: true };
      throw new Error((res.json && res.json.error) || "worker");
    });
  }

  function readVideo() {
    var input = document.getElementById("video-url");
    var link = input ? input.value.trim() : "";
    readForm();
    if (!/^https?:\/\//i.test(link)) {
      videoBusy = false;
      videoBad = true;
      videoMsg = "Paste a full YouTube, TikTok, or Instagram link.";
      render();
      return;
    }
    videoBusy = true;
    videoBad = false;
    videoMsg = "Reading the link…";
    videoNote = "";
    render();
    var box = document.getElementById("video-status");
    if (box && box.scrollIntoView) {
      try { box.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) { box.scrollIntoView(); }
    }
    if (preview()) {
      videoBusy = false;
      applyVideoDraft({
        platform: "youtube",
        limits: ["Preview on this computer. The real page still asks for the key."],
        source: { author: "Preview", url: link, thumbnail: "" },
        recipe: {
          title: "Preview cookies",
          heat: "oven",
          chapter: "desserts",
          notes: "From Preview. " + link,
          ingredients: [{ name: "almond flour", amount: "1 cup" }],
          steps: ["Mix the dough until it comes together.", "Bake until golden."],
          image: null
        }
      });
      return;
    }
    withTimeout(WdApi.request("recipes", "/api/video", { method: "POST", body: { url: link } }), 70000).then(function (res) {
      if (res.ok && res.json && res.json.recipe) {
        videoBusy = false;
        applyVideoDraft(res.json);
        return;
      }
      videoBusy = false;
      videoBad = true;
      videoMsg = res.status === 404 || res.status === 503
        ? "Video links need the recipe worker update. Deploy wd-recipes, then try this link again."
        : ((res.json && res.json.error) || "Couldn’t read that video.");
      render();
    }, function () {
      videoBusy = false;
      videoBad = true;
      videoMsg = "Couldn’t reach the recipe reader. Check your connection.";
      render();
    });
  }
  function applyVideoDraft(payload) {
    settleImported(payload.recipe || {}, function (recipe) { paintVideoDraft(payload, recipe); });
  }
  function paintVideoDraft(payload, recipe) {
    var steps = Array.isArray(recipe.steps) && recipe.steps.length ? recipe.steps : [""];
    draft = emptyDraft();
    draft.title = recipe.title || "";
    draft.heat = recipe.heat === "microwave" || recipe.heat === "oven" ? recipe.heat : "stovetop";
    draft.chapter = recipe.chapter || "";
    draft.notes = recipe.notes || "";
    draft.minutes = recipe.minutes || null;
    draft.servings = recipe.servings || null;
    draft.minutesEstimated = !!recipe.minutesEstimated;
    draft.servingsEstimated = !!recipe.servingsEstimated;
    draft.partsNote = recipe.partsNote || "";
    draft.partsError = recipe.partsError || "";
    draft.partsFilled = recipe.partsFilled || "";
    draft.fillReady = !!(recipe.partsFilled || recipe.partsNote);
    draft.ingredients = (recipe.ingredients || []).map(function (item) { return { amount: item.amount || "", name: item.name || "" }; });
    if (!draft.ingredients.length) draft.ingredients = [{ amount: "", name: "" }];
    draft.steps = steps.map(function (step) { return typeof step === "string" ? step : (step && step.text) || ""; });
    draft.stepImages = steps.map(function (step) {
      var image = step && typeof step === "object" ? safeImage(step.image) : null;
      return image ? image.url : null;
    });
    var cover = safeImage(recipe.image);
    draft.photoFocus = null;
    if (cover && cover.url.indexOf("data:") === 0) draft.photoData = cover.url;
    else if (cover) draft.photoUrl = cover.url;
    if (cover) focusDraftPhoto(cover.url, cover.focus || null);
    videoBusy = false;
    videoBad = !!recipe.partsError;
    videoMsg = (payload.limits || []).join(" ");
    videoNote = "From the video. Check it, then tap Add to my cookbook. Nothing is saved yet." + (videoMsg ? " " + videoMsg : "") + (recipe.partsNote ? " " + recipe.partsNote : "") + (recipe.partsError ? " " + recipe.partsError : "");
    photoDraft = "";
    message = recipe.partsError || "";
    bad = !!recipe.partsError;
    draftTouched = false;
    open = true;
    aiOpen = false;
    page = 0;
    saveLocal();
    render();
  }
  var FOOD_WORDS = ["olive oil", "vegetable oil", "sesame oil", "soy sauce", "fish sauce", "black pepper", "bell pepper", "green onion", "spring onion", "baking powder", "baking soda", "brown sugar", "tomato paste", "chicken thighs", "chicken thigh", "chicken breast", "chicken breasts", "ground beef", "garlic cloves", "garlic clove", "lemon juice", "lime juice", "chicken stock", "vegetable broth", "heavy cream", "sour cream", "coconut milk", "almond flour", "parmesan cheese", "linguine", "spaghetti", "fettuccine", "macaroni", "noodles", "noodle", "pasta", "chicken", "beef", "pork", "bacon", "sausage", "shrimp", "salmon", "tuna", "tofu", "garlic", "onion", "shallot", "ginger", "lemon", "lime", "salt", "pepper", "oil", "butter", "flour", "sugar", "eggs", "egg", "milk", "cream", "cheese", "tomatoes", "tomato", "rice", "broth", "stock", "wine", "honey", "vinegar", "yogurt", "potatoes", "potato", "carrots", "carrot", "celery", "parsley", "basil", "cilantro", "thyme", "oregano", "cinnamon", "vanilla", "chocolate", "bread", "beans", "lentils", "spinach", "mushrooms", "mushroom", "scallion", "avocado", "cucumber", "broccoli", "zucchini", "apple", "oats", "almonds", "sesame", "coconut", "mustard", "corn", "peas", "cabbage", "lettuce", "kale", "chickpeas", "mayonnaise", "water", "cornstarch", "paprika", "cumin", "chili", "chilli", "jalapeno"];
  var FOODS = FOOD_WORDS.slice().sort(function (a, b) { return b.length - a.length; });
  var ESTIMATES = { salt: "1 tsp", "black pepper": "1/2 tsp", pepper: "1/2 tsp", "olive oil": "1 tbsp", "vegetable oil": "1 tbsp", "sesame oil": "1 tsp", oil: "1 tbsp", butter: "1 tbsp", garlic: "2 cloves", "garlic clove": "1 clove", "garlic cloves": "2 cloves", onion: "1", "green onion": "2", "spring onion": "2", lemon: "1", lime: "1", egg: "2", eggs: "2", flour: "120 g", "almond flour": "120 g", sugar: "1 tbsp", "brown sugar": "1 tbsp", "soy sauce": "1 tbsp", "chicken thighs": "500 g", "chicken thigh": "2", "chicken breast": "1", "chicken breasts": "2", chicken: "500 g", rice: "200 g", pasta: "200 g", linguine: "200 g", spaghetti: "200 g", noodles: "200 g", noodle: "200 g" };
  function foodsIn(text) {
    var lower = String(text || "").toLowerCase();
    var ranges = [];
    var found = [];
    FOODS.forEach(function (food) {
      var re = new RegExp("\\b" + food.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "g");
      var match;
      while ((match = re.exec(lower))) {
        var start = match.index;
        var end = start + food.length;
        if (ranges.some(function (range) { return start < range.end && end > range.start; })) continue;
        ranges.push({ start: start, end: end });
        if (found.indexOf(food) === -1) found.push(food);
      }
    });
    return found;
  }
  function namedIngredients(recipe) {
    return (recipe && recipe.ingredients || []).map(function (entry) {
      return { name: String(entry && entry.name || "").replace(/\s+/g, " ").trim(), amount: String(entry && entry.amount || "").replace(/\s+/g, " ").trim(), from_list: !!(entry && entry.from_list) };
    }).filter(function (entry) { return entry.name; });
  }
  function keptSteps(recipe) {
    return (recipe && recipe.steps || []).map(function (step) {
      var text = stepPlain(step).replace(/\s+/g, " ").trim();
      if (!text) return null;
      return step && typeof step === "object" && step.image ? { text: text, image: step.image } : text;
    }).filter(Boolean);
  }
  function sectionGaps(recipe) {
    return { ingredients: !namedIngredients(recipe).length, steps: !keptSteps(recipe).length };
  }
  function needsFill(recipe) {
    if (!recipe || !recipe.id) return false;
    var gaps = sectionGaps(recipe);
    return gaps.ingredients || gaps.steps || !!recipe.partsError;
  }
  function estimatedAmount(amount) {
    var clean = String(amount || "").replace(/\s+/g, " ").trim();
    if (!clean) return "";
    return /estimated/i.test(clean) ? clean : clean + " (estimated)";
  }
  function estimateFor(name) {
    var key = String(name || "").toLowerCase();
    return Object.prototype.hasOwnProperty.call(ESTIMATES, key) ? estimatedAmount(ESTIMATES[key]) : "";
  }
  function inferIngredients(recipe) {
    var text = [recipe.title, recipe.summary, recipe.notes].concat(keptSteps(recipe).map(stepPlain)).join("\n");
    var foods = foodsIn(text);
    var lower = text.toLowerCase();
    var has = function (pattern) { return foods.some(function (food) { return pattern.test(food); }); };
    if (/\b(saut[eé]|fry|pan-fry|stir-fry|stir fry)\b/.test(lower) && !has(/oil|butter/)) foods.push("olive oil");
    if (/\bseason\b/.test(lower) && foods.indexOf("salt") === -1) foods.push("salt");
    if (/\bseason\b/.test(lower) && !has(/pepper/)) foods.push("black pepper");
    if (/\b(boil|simmer)\b/.test(lower) && /\b(pasta|noodle|spaghetti|linguine|fettuccine|macaroni|rice|potato)/.test(lower) && foods.indexOf("water") === -1) foods.push("water");
    return foods.map(function (name) {
      return { name: name.charAt(0).toUpperCase() + name.slice(1), amount: estimateFor(name), from_list: false };
    });
  }
  function draftSteps(recipe) {
    var names = namedIngredients(recipe).map(function (item) { return item.name; });
    var list = names.slice(0, 8).join(", ") || "the ingredients";
    var heat = recipe.heat === "oven" || recipe.heat === "microwave" ? recipe.heat : "stovetop";
    var title = recipe.title || "the dish";
    var steps = ["Set out " + list + "."];
    if (heat === "oven") steps.push("Heat the oven to 190°C.", "Combine everything for " + title + " in a pan.", "Bake until cooked through, then rest a few minutes before serving.");
    else if (heat === "microwave") steps.push("Put everything in a microwave-safe dish.", "Microwave in short bursts, stirring in between, until hot.", "Rest for a minute, then serve.");
    else if (/\bsalad|salsa|dressing\b/i.test(title)) steps.push("Chop or slice anything that needs it.", "Toss everything together and season.", "Serve right away.");
    else steps.push("Prep anything that needs chopping.", "Warm a pan and cook the ingredients until done, starting with whatever takes longest.", "Taste, adjust the seasoning, and serve " + title + ".");
    return steps;
  }
  function fillRecipeParts(recipe) {
    var draftRecipe = {
      title: recipe.title || "",
      summary: recipe.summary || "",
      notes: recipe.notes || "",
      heat: recipe.heat || "",
      ingredients: namedIngredients(recipe),
      steps: keptSteps(recipe),
      minutes: recipe.minutes || null,
      servings: recipe.servings || null,
      minutesEstimated: !!recipe.minutesEstimated,
      servingsEstimated: !!recipe.servingsEstimated,
      partsNote: recipe.partsNote || "",
      partsError: recipe.partsError || "",
      partsFilled: recipe.partsFilled || ""
    };
    var gaps = sectionGaps(draftRecipe);
    var filled = "";
    if (gaps.ingredients) {
      var inferred = inferIngredients(draftRecipe);
      if (inferred.length) { draftRecipe.ingredients = inferred; filled = "ingredients"; }
    }
    if (gaps.steps && namedIngredients(draftRecipe).length) {
      draftRecipe.steps = draftSteps(draftRecipe);
      filled = filled ? "both" : "steps";
    }
    draftRecipe.ingredients = namedIngredients(draftRecipe).map(function (item) {
      if (item.amount) return item;
      var amount = estimateFor(item.name);
      return amount ? { name: item.name, amount: amount, from_list: item.from_list } : item;
    });
    if (!draftRecipe.servings) { draftRecipe.servings = 4; draftRecipe.servingsEstimated = true; }
    if (!draftRecipe.minutes) {
      var blob = keptSteps(draftRecipe).map(stepPlain).join(" ").toLowerCase();
      draftRecipe.minutes = /bake|roast/.test(blob) || draftRecipe.heat === "oven" ? 35 : /simmer|stew/.test(blob) ? 30 : /boil/.test(blob) ? 20 : draftRecipe.heat === "microwave" ? 8 : Math.min(60, 8 + Math.max(1, keptSteps(draftRecipe).length) * 4);
      draftRecipe.minutesEstimated = true;
    }
    if (filled) {
      draftRecipe.partsFilled = filled;
      if (!draftRecipe.partsNote) {
        draftRecipe.partsNote = filled === "steps"
          ? "Steps were written from the ingredients. Anything marked estimated is a guess."
          : "Ingredients were taken from the method. Anything marked estimated is a guess.";
      }
    }
    return draftRecipe;
  }
  function applyFilled(recipe, filled) {
    recipe.ingredients = filled.ingredients;
    recipe.steps = filled.steps;
    recipe.minutes = filled.minutes;
    recipe.servings = filled.servings;
    recipe.minutesEstimated = !!filled.minutesEstimated;
    recipe.servingsEstimated = !!filled.servingsEstimated;
    recipe.partsFilled = filled.partsFilled || "";
    recipe.partsNote = filled.partsNote || "";
    recipe.partsError = filled.partsError || "";
  }
  function queueComplete(ids) {
    var wanted = recipes.filter(function (recipe) { return ids.indexOf(recipe.id) !== -1; });
    if (!wanted.length) return;
    if (preview()) {
      wanted.forEach(function (recipe) {
        var seed = Object.assign({}, recipe);
        if (recipe.partsFilled === "ingredients" || recipe.partsFilled === "both") seed.ingredients = [];
        if (recipe.partsFilled === "steps" || recipe.partsFilled === "both") seed.steps = [];
        applyFilled(recipe, fillRecipeParts(seed));
        recipe.filling = false;
      });
      saveLocal();
      render();
      return;
    }
    wanted.forEach(function (recipe) { recipe.filling = true; recipe.partsError = ""; });
    render();
    var chain = Promise.resolve();
    for (var i = 0; i < wanted.length; i += 6) {
      (function (batch) {
        chain = chain.then(function () {
          return WdApi.request("recipes", "/api/complete", {
            method: "POST",
            body: { recipes: batch.map(function (recipe) {
              return { id: recipe.id, title: recipe.title, notes: recipe.notes || "", heat: recipe.heat || "", servings: recipe.servings, minutes: recipe.minutes, partsFilled: recipe.partsFilled || "", ingredients: namedIngredients(recipe), steps: keptSteps(recipe).map(stepPlain) };
            }) }
          }).then(function (res) {
            batch.forEach(function (recipe) { recipe.filling = false; });
            if (!res.ok || !res.json || !res.json.recipes) {
              var note = res.status === 404 || res.status === 503
                ? "A fuller fill needs the recipe worker update. A basic version is in the recipe."
                : ((res.json && res.json.error) || "The recipe reader didn’t finish that section. A basic version is in the recipe.");
              batch.forEach(function (recipe) {
                if (sectionGaps(recipe).ingredients || sectionGaps(recipe).steps) applyFilled(recipe, fillRecipeParts(recipe));
                recipe.partsError = note;
              });
              render();
              return;
            }
            res.json.recipes.forEach(function (item) {
              var recipe = batch.filter(function (entry) { return entry.id === item.id; })[0];
              if (!recipe) return;
              if (!item.ingredients || !item.steps || !item.steps.length) {
                if (sectionGaps(recipe).ingredients || sectionGaps(recipe).steps) applyFilled(recipe, fillRecipeParts(recipe));
                recipe.partsError = item.partsError || "There wasn’t enough written down to fill in the missing section.";
                return;
              }
              applyFilled(recipe, item);
              recipe.partsError = item.partsError || "";
            });
            saveLocal();
            pushBook();
            render();
          }, function () {
            batch.forEach(function (recipe) {
              recipe.filling = false;
              if (sectionGaps(recipe).ingredients || sectionGaps(recipe).steps) applyFilled(recipe, fillRecipeParts(recipe));
              recipe.partsError = "Couldn’t reach the recipe reader. A basic version is in the recipe.";
            });
            saveLocal();
            render();
          });
        });
      })(wanted.slice(i, i + 6));
    }
  }
  function saveDraft() {
    if (fillBusy) return;
    readForm();
    var title = draft.title.trim();
    var ingredients = draft.ingredients.map(function (row) {
      return { name: row.name.trim(), amount: row.amount.trim() };
    }).filter(function (row) { return row.name; });
    var steps = [];
    draft.steps.forEach(function (line, i) {
      var text = line.trim();
      if (!text) return;
      var frame = draft.stepImages && draft.stepImages[i];
      steps.push(frame ? { text: text, image: withFocus({ source: "video", url: frame, credit: "", license: "", page: "" }) } : text);
    });
    var gaps = sectionGaps({ ingredients: ingredients, steps: steps });
    if (draft.fillReady && draft.partsFilled) {
      var wiped = (draft.partsFilled === "ingredients" && gaps.ingredients) || (draft.partsFilled === "steps" && gaps.steps) || (draft.partsFilled === "both" && (gaps.ingredients || gaps.steps));
      if (wiped) draft.fillReady = false;
    }
    if (!title || (gaps.ingredients && gaps.steps)) {
      message = title ? "Add at least an ingredient or a step." : "Add a title.";
      bad = true;
      var status = document.getElementById("form-status");
      if (status) { status.textContent = message; status.classList.add("bad"); }
      else render();
      return;
    }
    if ((gaps.ingredients || gaps.steps) && !draft.fillReady) {
      askFillDraft(title, ingredients, steps);
      return;
    }
    var image = null;
    if (draft.photoData && draft.photoData.indexOf("data:image/") === 0) {
      image = { source: "upload", url: draft.photoData, credit: "", license: "", page: "" };
      if (draft.photoFocus) image.focus = draft.photoFocus;
    } else if (/^https:\/\//.test(draft.photoUrl.trim())) {
      image = { source: "url", url: draft.photoUrl.trim(), credit: "", license: "", page: "" };
      if (draft.photoFocus) image.focus = draft.photoFocus;
    }
    var made = {
      id: uid(),
      title: title,
      summary: "",
      cuisine: "",
      minutes: null,
      servings: null,
      notes: draft.notes.trim(),
      heat: draft.heat || "stovetop",
      chapter: "",
      minutes: draft.minutes || null,
      servings: draft.servings || null,
      minutesEstimated: !!draft.minutesEstimated,
      servingsEstimated: !!draft.servingsEstimated,
      partsNote: draft.partsNote || "",
      partsError: draft.partsError || "",
      partsFilled: draft.partsFilled || "",
      ingredients: ingredients,
      steps: steps,
      image: image,
      source: "user",
      createdAt: Date.now()
    };
    var filled = fillRecipeParts(made);
    made.ingredients = filled.ingredients;
    if (filled.partsFilled === "steps" || filled.partsFilled === "both") made.steps = filled.steps;
    made.minutes = filled.minutes;
    made.servings = filled.servings;
    made.minutesEstimated = !!filled.minutesEstimated;
    made.servingsEstimated = !!filled.servingsEstimated;
    if (filled.partsFilled) {
      made.partsFilled = filled.partsFilled;
      made.partsNote = filled.partsNote || made.partsNote;
    }
    made.chapter = draft.chapter || assignChapter(made);
    recipes.push(made);
    focusSoon(made);
    queueSummary([made.id]);
    draft = emptyDraft();
    clearPhotoRead();
    videoNote = "";
    videoMsg = "";
    videoBad = false;
    videoBusy = false;
    message = "";
    bad = false;
    updatedAt = Date.now();
    open = true;
    page = clamp(pageIndexOfId(made.id));
    saveLocal();
    pushBook();
    toast("Saved in the cookbook.");
    render();
  }
  function askFillDraft(title, ingredients, steps) {
    var seed = { title: title, ingredients: ingredients, steps: steps, notes: draft.notes, heat: draft.heat || "stovetop" };
    var paint = function (filled, failed) {
      fillBusy = false;
      draft.fillReady = true;
      draft.partsFilled = filled.partsFilled || "";
      draft.partsNote = filled.partsNote || "";
      draft.partsError = failed || filled.partsError || "";
      draft.minutes = filled.minutes || null;
      draft.servings = filled.servings || null;
      draft.minutesEstimated = !!filled.minutesEstimated;
      draft.servingsEstimated = !!filled.servingsEstimated;
      if (filled.partsFilled === "ingredients" || filled.partsFilled === "both" || sectionGaps({ ingredients: ingredients, steps: steps }).ingredients) {
        draft.ingredients = (filled.ingredients || []).map(function (item) { return { amount: item.amount || "", name: item.name || "" }; });
      }
      if (filled.partsFilled === "steps" || filled.partsFilled === "both" || sectionGaps({ ingredients: ingredients, steps: steps }).steps) {
        draft.steps = (filled.steps || []).map(stepPlain);
        draft.stepImages = [];
      }
      if (!draft.ingredients.length) draft.ingredients = [{ amount: "", name: "" }];
      if (!draft.steps.length) draft.steps = [""];
      message = failed
        ? failed + " Check it, then tap Add to my cookbook."
        : ((filled.partsNote || "The missing section is filled in.") + " Check it, then tap Add to my cookbook.");
      bad = !!failed;
      draftTouched = false;
      render();
      var status = document.getElementById("form-status");
      if (status && status.scrollIntoView) {
        try { status.scrollIntoView({ block: "nearest" }); } catch (err) { status.scrollIntoView(); }
      }
    };
    fillBusy = true;
    message = "Filling in the missing section…";
    bad = false;
    render();
    if (preview()) { paint(fillRecipeParts(seed), ""); return; }
    WdApi.request("recipes", "/api/complete", { method: "POST", body: { recipes: [seed] } }).then(function (res) {
      var got = res.ok && res.json && res.json.recipes && res.json.recipes[0];
      if (got && got.ingredients && got.ingredients.length && got.steps && got.steps.length) {
        paint(got, got.partsError || "");
        return;
      }
      var note = res.status === 404 || res.status === 503
        ? "A fuller fill needs the recipe worker update."
        : ((res.json && res.json.error) || (got && got.partsError) || "The recipe reader didn’t finish that section.");
      paint(fillRecipeParts(seed), note + " A basic version is in the form.");
    }, function () {
      paint(fillRecipeParts(seed), "Couldn’t reach the recipe reader. A basic version is in the form.");
    });
  }

  /* Editing a saved page. The recipe object is changed in place when you save, so the id,
     the photo and the page position stay put. Amounts that came back marked "(estimated)"
     keep that label until you change the amount. */
  function plainAmount(amount) {
    return String(amount || "").replace(/\s*\(estimated\)\s*/ig, " ").replace(/\s+/g, " ").trim();
  }
  function startEdit(id) {
    var recipe = recipes.filter(function (item) { return item.id === id; })[0];
    if (!recipe) return;
    readForm();
    edit = {
      id: id,
      title: recipe.title || "",
      chapter: recipe.chapter || assignChapter(recipe),
      message: "",
      image: safeImage(recipe.image) ? recipe.image : null,
      imageChanged: false,
      photoBusy: false,
      photoMsg: "",
      photoBad: false,
      minutes: recipe.minutes ? String(recipe.minutes) : "",
      minutesOrig: recipe.minutes ? String(recipe.minutes) : "",
      minutesWas: !!recipe.minutesEstimated,
      servings: recipe.servings ? String(recipe.servings) : "",
      servingsOrig: recipe.servings ? String(recipe.servings) : "",
      servingsWas: !!recipe.servingsEstimated,
      ingredients: (recipe.ingredients || []).map(function (item) {
        var shown = plainAmount(item.amount);
        var was = /\(estimated\)/i.test(String(item.amount || ""));
        return { amount: shown, name: item.name || "", orig: shown, was: was, est: was };
      }),
      steps: (recipe.steps || []).map(function (item) {
        return { text: stepPlain(item), image: item && typeof item === "object" ? item.image || null : null };
      })
    };
    if (!edit.ingredients.length) edit.ingredients.push({ amount: "", name: "", orig: "", was: false, est: false });
    if (!edit.steps.length) edit.steps.push({ text: "", image: null });
    render();
    var field = document.querySelector("#edit-form [name=e-title]");
    if (field) field.focus();
  }
  function readEdit() {
    var form = document.getElementById("edit-form");
    if (!form || !edit) return;
    edit.title = (form.querySelector("[name=e-title]") || {}).value || "";
    var chapter = form.querySelector("[name=e-chapter]");
    if (chapter) edit.chapter = chapter.value;
    var mins = form.querySelector("[name=e-minutes]");
    var sers = form.querySelector("[name=e-servings]");
    if (mins) edit.minutes = mins.value;
    if (sers) edit.servings = sers.value;
    var minTag = form.querySelector("[data-e-min-est]");
    var serTag = form.querySelector("[data-e-ser-est]");
    if (minTag) minTag.hidden = !(edit.minutesWas && edit.minutes.trim() === edit.minutesOrig);
    if (serTag) serTag.hidden = !(edit.servingsWas && edit.servings.trim() === edit.servingsOrig);
    edit.ingredients.forEach(function (row, i) {
      var amt = form.querySelector('[data-e-amt="' + i + '"]');
      var name = form.querySelector('[data-e-ing="' + i + '"]');
      if (amt) row.amount = amt.value;
      if (name) row.name = name.value;
      row.est = row.was && row.amount.trim() === row.orig;
      var tag = form.querySelector('[data-e-est="' + i + '"]');
      if (tag) tag.hidden = !row.est;
    });
    edit.steps.forEach(function (row, i) {
      var field = form.querySelector('[data-e-step="' + i + '"]');
      if (field) row.text = field.value;
    });
  }
  function editArticle(recipe, index, which) {
    var rows = edit.ingredients.map(function (row, i) {
      return '<div class="line-row"><input type="text" data-e-amt="' + i + '" placeholder="200 g" aria-label="Amount" value="' + esc(row.amount) + '"' + (row.est ? ' class="is-est"' : "") + ">" +
        '<input type="text" data-e-ing="' + i + '" placeholder="chicken thighs" aria-label="Ingredient" maxlength="80" value="' + esc(row.name) + '">' +
        '<button type="button" class="icon-x" data-e-drop-ing="' + i + '" aria-label="Remove ingredient">×</button>' +
        '<i class="est-tag" data-e-est="' + i + '"' + (row.est ? "" : " hidden") + ">estimated, change it to make it yours</i></div>";
    }).join("");
    var steps = edit.steps.map(function (row, i) {
      return '<div class="line-row step-row"><span class="n">' + (i + 1) + "</span>" +
        '<textarea data-e-step="' + i + '" rows="2" maxlength="500" placeholder="What happens next" aria-label="Step ' + (i + 1) + '">' + esc(row.text) + "</textarea>" +
        '<button type="button" class="icon-x" data-e-drop-step="' + i + '" aria-label="Remove step">×</button></div>' +
        (function () { var f = row.image ? safeImage(row.image) : null; return f ? '<div class="edit-step-photo"><img class="step-frame" src="' + esc(f.url) + '" alt="How step ' + (i + 1) + ' looks"' + focusAttr(f) + ">" + cropButtonHtml('data-crop-edit-step="' + i + '"', "Crop photo for step " + (i + 1)) + "</div>" : ""; })();
    }).join("");
    var options = CHAPTERS.map(function (chapter) {
      return '<option value="' + chapter.id + '"' + (edit.chapter === chapter.id ? " selected" : "") + ">" + esc(chapter.name) + "</option>";
    }).join("");
    var minEst = edit.minutesWas && edit.minutes.trim() === edit.minutesOrig;
    var serEst = edit.servingsWas && edit.servings.trim() === edit.servingsOrig;
    var body = '<p class="folio">Page ' + (index + 1) + '</p><p class="heat-label">Editing</p><h2>Edit this page</h2>' +
      '<form id="edit-form" class="edit-form">' +
      '<label class="stack"><span>Title</span><input type="text" name="e-title" maxlength="120" value="' + esc(edit.title) + '"></label>' +
      '<label class="stack"><span>Chapter</span><select name="e-chapter">' + options + "</select></label>" +
      '<div class="edit-pair"><label class="stack"><span>Minutes</span><input type="text" inputmode="numeric" name="e-minutes" maxlength="3" placeholder="35" value="' + esc(edit.minutes) + '"' + (minEst ? ' class="is-est"' : "") + '><i class="est-tag" data-e-min-est' + (minEst ? "" : " hidden") + ">estimated</i></label>" +
      '<label class="stack"><span>Serves</span><input type="text" inputmode="numeric" name="e-servings" maxlength="2" placeholder="4" value="' + esc(edit.servings) + '"' + (serEst ? ' class="is-est"' : "") + '><i class="est-tag" data-e-ser-est' + (serEst ? "" : " hidden") + ">estimated</i></label></div>" +
      editPhotoHtml() +
      '<div class="stack"><span>Ingredients</span>' + rows + '<button type="button" class="ink-link" id="e-add-ing">Add an ingredient</button></div>' +
      '<div class="stack"><span>Steps</span>' + steps + '<button type="button" class="ink-link" id="e-add-step">Add a step</button></div>' +
      '<div class="row edit-actions"><button class="btn" type="submit" id="e-save">Save changes</button>' +
      '<button type="button" class="ink-link" id="e-cancel">Cancel</button></div>' +
      '<p class="status bad" id="e-status" role="status">' + esc(edit.message || "") + "</p></form>";
    return article(body, " editing", which);
  }
  function editPhotoHtml() {
    var image = safeImage(edit.image);
    var preview = image
      ? '<figure class="edit-photo"><img id="e-photo-preview" src="' + esc(image.url) + '" alt="Photo for this recipe"' + focusAttr(image) + "></figure>"
      : '<figure class="edit-photo"><div class="photo-ph"><span>No photo</span></div></figure>';
    var cropBtn = image
      ? '<p class="crop-row edit-crop-row"><button type="button" class="crop-photo-btn edit-crop-btn" id="e-photo-crop"' + (edit.photoBusy ? " disabled" : "") + '><span aria-hidden="true">✂</span> Crop image</button></p>'
      : "";
    return '<div class="stack"><span>Photograph</span>' + preview + cropBtn +
      '<div class="photo-row">' +
      '<label class="ink-link file-label' + (edit.photoBusy ? " is-off" : "") + '">' + (image ? "Replace photo" : "Add a photo") + '<input type="file" id="e-photo-file" accept="image/*"' + (edit.photoBusy ? " disabled" : "") + "></label>" +
      (image ? '<button type="button" class="ink-link" id="e-photo-remove"' + (edit.photoBusy ? " disabled" : "") + ">Remove photo</button>" : "") +
      '<button type="button" class="ink-link" id="e-photo-ai"' + (edit.photoBusy ? " disabled" : "") + ">New photo with AI</button></div>" +
      '<p class="status' + (edit.photoBad ? " bad" : "") + '" id="e-photo-status" role="status">' + esc(edit.photoBusy ? "Working on the photo…" : edit.photoMsg || "") + "</p></div>";
  }
  function editPhotoNote(text, bad) {
    if (!edit) return;
    edit.photoMsg = text || "";
    edit.photoBad = !!bad;
  }
  function pickEditPhoto(file) {
    if (!edit || !file) return;
    var id = edit.id;
    edit.photoBusy = true;
    editPhotoNote("", false);
    readEdit();
    render();
    cropPickedFile(file, 1600).then(function (url) {
      if (!edit || edit.id !== id) return;
      if (!url) { edit.photoBusy = false; readEdit(); render(); return; }
      edit.image = { source: "upload", url: url, credit: "", license: "", page: "" };
      edit.imageChanged = true;
      edit.photoBusy = false;
      focusEditPhoto(id, url);
      editPhotoNote("New photo ready. Tap Save changes to keep it.", false);
      readEdit();
      render();
      offerCropAfterAdd("edit", id, url);
    }, function (err) {
      if (!edit || edit.id !== id) return;
      var heic = /heic|heif/i.test((file && (file.type || file.name)) || "");
      edit.photoBusy = false;
      editPhotoNote(heic ? "This browser can’t open a HEIC photo. Share it as a JPEG." : (err && err.message === "large" ? "That photo is too large even after shrinking. Try a smaller one." : "That photo didn’t load. Try a JPEG or PNG."), true);
      readEdit();
      render();
    });
  }
  function aiEditPhoto() {
    if (!edit) return;
    readEdit();
    var title = edit.title.trim();
    if (title.length < 2) { editPhotoNote("Give the recipe a title first.", true); render(); return; }
    var id = edit.id;
    edit.photoBusy = true;
    editPhotoNote("", false);
    render();
    var done = function (note, bad) {
      if (!edit || edit.id !== id) return;
      edit.photoBusy = false;
      editPhotoNote(note, bad);
      readEdit();
      render();
    };
    if (preview()) { edit.image = { source: "preview", url: plateSvg("rice"), credit: "", license: "", page: "" }; edit.imageChanged = true; done("New photo ready. Tap Save changes to keep it.", false); return; }
    withTimeout(WdApi.request("recipes", "/api/recipe-photo", { method: "POST", body: { title: title, draw: true } }), 90000).then(function (res) {
      var image = res.ok && res.json && safeImage(res.json.image);
      if (!image) {
        done(res.status === 404 || res.status === 503 ? "New photos need the recipe worker update." : ((res.json && res.json.error) || "Couldn’t make a photo. Try again."), true);
        return;
      }
      shrinkDataUrl(image.url).then(function (url) {
        if (!edit || edit.id !== id) return;
        edit.image = { source: image.source || "workers-ai", url: url, credit: image.credit || "", license: image.license || "", page: image.page || "" };
        edit.imageChanged = true;
        done("New photo ready. Tap Save changes to keep it.", false);
        focusEditPhoto(id, url);
        offerCropAfterAdd("edit", id, url);
      });
    }, function () { done("Couldn’t reach the photo maker. Check your connection.", true); });
  }
  function cancelEdit() {
    edit = null;
    render();
  }
  function saveEdit() {
    readEdit();
    if (!edit) return;
    var recipe = recipes.filter(function (item) { return item.id === edit.id; })[0];
    if (!recipe) { edit = null; render(); return; }
    var title = edit.title.trim();
    var ingredients = edit.ingredients.map(function (row) {
      var amount = row.amount.trim();
      return { name: row.name.trim(), amount: row.est ? estimatedAmount(amount) : amount };
    }).filter(function (row) { return row.name; });
    var steps = [];
    edit.steps.forEach(function (row) {
      var text = row.text.trim();
      if (!text) return;
      steps.push(row.image ? { text: text, image: row.image } : text);
    });
    if (edit.photoBusy) { edit.message = "Wait for the photo to finish."; var busyNote = document.getElementById("e-status"); if (busyNote) busyNote.textContent = edit.message; return; }
    var problem = !title ? "Add a title." : (!ingredients.length && !steps.length) ? "Keep at least an ingredient or a step." : "";
    if (problem) {
      edit.message = problem;
      var status = document.getElementById("e-status");
      if (status) status.textContent = problem; else render();
      return;
    }
    var before = JSON.stringify([recipe.title, recipe.ingredients, recipe.steps]);
    var minutes = parseInt(edit.minutes, 10);
    var servings = parseInt(edit.servings, 10);
    minutes = isFinite(minutes) && minutes > 0 ? Math.min(600, minutes) : null;
    servings = isFinite(servings) && servings > 0 ? Math.min(24, servings) : null;
    recipe.minutesEstimated = !!(minutes && edit.minutesWas && edit.minutes.trim() === edit.minutesOrig);
    recipe.servingsEstimated = !!(servings && edit.servingsWas && edit.servings.trim() === edit.servingsOrig);
    recipe.minutes = minutes;
    recipe.servings = servings;
    if (edit.imageChanged) {
      recipe.image = edit.image;
      if (edit.image) delete recipe.imageRemoved; else recipe.imageRemoved = true;
    }
    recipe.title = title;
    recipe.chapter = edit.chapter;
    recipe.ingredients = ingredients;
    recipe.steps = steps;
    var gaps = sectionGaps(recipe);
    if (!gaps.ingredients && !gaps.steps) recipe.partsError = "";
    var changed = before !== JSON.stringify([recipe.title, recipe.ingredients, recipe.steps]);
    var id = recipe.id;
    edit = null;
    updatedAt = Date.now();
    page = clamp(pageIndexOfId(id));
    saveLocal();
    pushBook();
    if (changed) queueSummary([id]);
    toast("Saved your changes.");
    render();
  }

  function addAi(index) {
    var recipe = results[index];
    if (!recipe || added[index]) return;
    var image = safeImage(recipe.image);
    var finish = function (url) {
      if (image && url) image = { source: image.source || "url", url: url, credit: image.credit || "", license: image.license || "", page: image.page || "" };
      var made = {
        id: uid(),
        title: recipe.title,
        summary: recipe.summary || "",
        cuisine: recipe.cuisine || "",
        minutes: recipe.minutes || null,
        servings: recipe.servings || null,
        notes: recipe.notes || "",
        heat: heat,
        chapter: "",
        minutes: recipe.minutes || null,
        servings: recipe.servings || null,
        minutesEstimated: !!recipe.minutesEstimated,
        servingsEstimated: !!recipe.servingsEstimated,
        partsNote: recipe.partsNote || "",
        partsError: recipe.partsError || "",
        partsFilled: recipe.partsFilled || "",
        ingredients: (recipe.ingredients || []).map(function (item) { return { name: item.name, amount: item.amount || "" }; }),
        steps: (recipe.steps || []).slice(),
        image: image,
        source: "ai",
        createdAt: Date.now()
      };
      made.chapter = assignChapter(made);
      recipes.push(made);
      queueSummary([made.id]);
      added[index] = true;
      addedIds[index] = made.id;
      updatedAt = Date.now();
      saveLocal();
      pushBook();
      var where = chapterName(made.chapter);
      toast("Added “" + made.title + "” to your cookbook" + (where ? ", in " + where : "") + ".");
      focusSoon(made);
      render();
    };
    if (image && image.url && image.url.indexOf("data:") === 0) shrinkDataUrl(image.url).then(finish);
    else finish(image ? image.url : "");
  }

  function sampleAi() {
    return [{
      title: "Skillet lime chicken",
      summary: "Crisp edges, bright lime, done on a weeknight.",
      cuisine: "Weeknight", minutes: 35, servings: 2, notes: "The skin stays crisp if the pan is hot before the chicken goes in.",
      ingredients: [
        { name: "chicken thighs", amount: "400 g", from_list: true },
        { name: "rice", amount: "150 g", from_list: true },
        { name: "lime", amount: "1", from_list: true },
        { name: "oil", amount: "1 tbsp", from_list: false }
      ],
      steps: ["Heat the oil until it shimmers.", "Cook the chicken until the skin is crisp.", "Serve over the rice with the lime."],
      image: { source: "preview", url: plateSvg("chicken"), credit: "", license: "", page: "" }
    }, {
      title: "Lime rice with crisp chicken",
      summary: "The rice takes the lime, the chicken stays in the pan.",
      cuisine: "Weeknight", minutes: 30, servings: 2, notes: "A pinch of salt in the rice water is enough.",
      ingredients: [
        { name: "rice", amount: "180 g", from_list: true },
        { name: "chicken thighs", amount: "2", from_list: true },
        { name: "lime", amount: "1", from_list: true }
      ],
      steps: ["Simmer the rice.", "Brown the chicken.", "Finish with lime."],
      image: { source: "preview", url: plateSvg("rice"), credit: "", license: "", page: "" }
    }];
  }
  function suggest() {
    rememberAsk();
    var text = asked.trim();
    if (text.length < 3) { message = "Add a little more detail first."; bad = true; render(); return; }
    if (preview()) {
      busy = false;
      bad = false;
      message = "";
      added = {};
      results = stampAi(sampleAi());
      aiIndex = 0;
      render();
      revealAiResult();
      return;
    }
    busy = true; bad = false; message = "The book is being written…"; render();
    WdApi.request("recipes", "/api/recipes", { method: "POST", body: { mode: mode, text: text, heat: heat } }).then(function (res) {
      busy = false;
      if (!res.ok) { message = (res.json && res.json.error) || "The recipe worker isn’t ready yet."; bad = true; render(); return; }
      results = stampAi(Array.isArray(res.json.recipes) ? res.json.recipes : []);
      added = {};
      aiIndex = 0;
      message = results.length ? "" : "Nothing usable came back.";
      bad = !results.length;
      render();
      if (results.length) revealAiResult();
    }, function () {
      busy = false;
      message = "The recipe worker isn’t reachable yet.";
      bad = true;
      render();
    });
  }

  function stampAi(list) {
    return list.map(function (recipe) {
      var filled = fillRecipeParts(recipe || {});
      var copy = {};
      Object.keys(recipe || {}).forEach(function (key) { copy[key] = recipe[key]; });
      copy.ingredients = filled.ingredients;
      copy.steps = filled.steps;
      copy.minutes = filled.minutes;
      copy.servings = filled.servings;
      copy.minutesEstimated = filled.minutesEstimated;
      copy.servingsEstimated = filled.servingsEstimated;
      copy.partsNote = filled.partsNote;
      copy.partsFilled = filled.partsFilled;
      copy.heat = heat;
      copy.chapter = assignChapter(copy);
      return copy;
    });
  }
  function packRecipes() {
    return recipes.map(function (recipe) {
      var copy = {};
      Object.keys(recipe).forEach(function (key) { copy[key] = recipe[key]; });
      return copy;
    });
  }
  /* ---------- Cross-device sync bookkeeping ----------
     Each recipe carries updatedAt (when it was last changed on any device).
     A delete leaves a tombstone {id, deletedAt}. syncBase is what this device
     last received from the server, so a recipe that was on the server and is
     gone here is reported as a delete, while a recipe that never reached the
     server is simply uploaded. */
  var SYNC_KEY = "wd-recipes-sync-v2";
  var MIRROR_KEY = "wd-recipes-book-mirror";
  var deletedList = [];
  var syncBase = null;
  var syncDirty = false;
  var idbOk = null;

  function stampOf(recipe) {
    var t = Number(recipe && recipe.updatedAt);
    if (t > 0) return t;
    var c = Number(recipe && recipe.createdAt);
    return c > 0 ? c : 1;
  }
  function markChanged(recipe) {
    if (!recipe) return;
    recipe.updatedAt = Math.max(Date.now(), stampOf(recipe) + 1);
    delete recipe.imageRemoved;
    if (!recipe.image) recipe.imageRemoved = true;
  }
  // Marks every recipe whose content changed since the last save, and records deletes.
  var lastPrints = null;
  function fingerprint(recipe) {
    var copy = {};
    Object.keys(recipe || {}).forEach(function (k) {
      if (k === "updatedAt" || k === "filling" || k === "summaryError") return;
      copy[k] = recipe[k];
    });
    try { return JSON.stringify(copy); } catch (e) { return String(Math.random()); }
  }
  function printsOf(list) {
    var map = {};
    (list || []).forEach(function (r) { if (r && r.id) map[r.id] = fingerprint(r); });
    return map;
  }
  function trackChanges() {
    var now = printsOf(recipes);
    if (lastPrints) {
      var t = Date.now();
      recipes.forEach(function (r) {
        if (!r || !r.id) return;
        if (lastPrints[r.id] !== undefined && lastPrints[r.id] !== now[r.id]) {
          r.updatedAt = Math.max(t, stampOf(r) + 1);
          syncDirty = true;
        } else if (lastPrints[r.id] === undefined) {
          if (!(Number(r.updatedAt) > 0)) r.updatedAt = Math.max(t, Number(r.createdAt) || t);
          // Added again after a delete on this device.
          deletedList = deletedList.filter(function (d) { return d.id !== r.id; });
          syncDirty = true;
        }
      });
      var have = {};
      recipes.forEach(function (r) { if (r && r.id) have[r.id] = true; });
      Object.keys(lastPrints).forEach(function (id) {
        if (have[id]) return;
        deletedList = deletedList.filter(function (d) { return d.id !== id; });
        deletedList.push({ id: id, deletedAt: t });
        syncDirty = true;
      });
    }
    lastPrints = now;
  }
  function syncMeta() {
    return { deleted: deletedList, base: syncBase, dirty: syncDirty };
  }
  function readSyncMeta(meta) {
    if (!meta || typeof meta !== "object") return;
    if (Array.isArray(meta.deleted)) deletedList = meta.deleted.filter(function (d) { return d && d.id; });
    if (meta.base && typeof meta.base === "object") syncBase = meta.base;
    if (meta.dirty === true) syncDirty = true;
  }

  /* IndexedDB copy of the book. It holds far more than localStorage, so photos
     are not dropped when the browser's localStorage fills up. */
  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error("no idb")); return; }
      var req = indexedDB.open("wd-recipes", 1);
      req.onupgradeneeded = function () { try { req.result.createObjectStore("book"); } catch (e) {} };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function idbPut(value) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("book", "readwrite");
        tx.objectStore("book").put(value, "book");
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  function idbGet() {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("book", "readonly");
        var req = tx.objectStore("book").get("book");
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }
  var idbWarned = false;
  function mirrorSave(payload) {
    var copy = { updatedAt: payload.updatedAt, recipes: payload.recipes, sync: syncMeta(), savedAt: Date.now() };
    try { localStorage.setItem(MIRROR_KEY, JSON.stringify(copy)); } catch (e) {}
    idbPut(copy).then(function () { idbOk = true; }, function () {
      idbOk = false;
      if (!idbWarned) { idbWarned = true; }
    });
  }
  function mirrorLoad() {
    var best = null;
    try {
      var m = JSON.parse(localStorage.getItem(MIRROR_KEY) || "null");
      if (m && Array.isArray(m.recipes)) best = m;
    } catch (e) {}
    return idbGet().then(function (v) {
      if (v && Array.isArray(v.recipes) && (!best || (Number(v.savedAt) || 0) >= (Number(best.savedAt) || 0))) best = v;
      return best;
    }, function () { return best; });
  }

  function saveLocal() {
    if (!preview() && !savingQuiet) trackChanges();
    var payload = {
      updatedAt: updatedAt,
      recipes: packRecipes(),
      open: open,
      page: page,
      single: singlePref,
      draft: draft,
      asked: asked,
      mode: mode,
      heat: heat
    };
    try { localStorage.setItem(KEY, JSON.stringify(payload)); }
    catch (e) {
      try {
        payload.recipes.forEach(function (recipe) {
          if (recipe.image && recipe.image.url && String(recipe.image.url).indexOf("data:") === 0) recipe.image = null;
        });
        payload.draft = emptyDraft();
        localStorage.setItem(KEY, JSON.stringify(payload));
        toast("Saved the words. A photo was too big for this browser.");
      } catch (err) { /* the book is still in memory */ }
    }
    try { localStorage.setItem(PREF, singlePref ? "1" : "0"); } catch (e) {}
    if (!preview()) {
      lastPrints = printsOf(recipes);
      mirrorSave(payload);
      try { localStorage.setItem(SYNC_KEY, JSON.stringify(syncMeta())); } catch (e) {}
      if (syncDirty) scheduleSync(400);
    }
  }
  function loadLocal() {
    try { singlePref = localStorage.getItem(PREF) === "1"; } catch (e) { singlePref = false; }
    if (preview()) return;
    try {
      var saved = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!saved) return;
      if (Array.isArray(saved.recipes)) recipes = saved.recipes;
      updatedAt = Number(saved.updatedAt) || 0;
      lastPrints = printsOf(recipes);
      try { readSyncMeta(JSON.parse(localStorage.getItem(SYNC_KEY) || "null")); } catch (e) {}
      open = !!saved.open;
      page = clamp(Number(saved.page) || 0);
      if (saved.draft && typeof saved.draft === "object") draft = saved.draft;
      if (!Array.isArray(draft.ingredients) || !draft.ingredients.length) draft.ingredients = emptyDraft().ingredients;
      if (!Array.isArray(draft.steps) || !draft.steps.length) draft.steps = emptyDraft().steps;
      asked = typeof saved.asked === "string" ? saved.asked : "";
      mode = saved.mode === "ingredients" ? "ingredients" : "describe";
      heat = saved.heat === "microwave" || saved.heat === "oven" ? saved.heat : "stovetop";
      if (!draft.heat) draft.heat = "stovetop";
      if (draft.chapter == null) draft.chapter = "";
    } catch (e) { /* ignore a broken cache */ }
  }
  function bookPending(res) {
    var err = res && res.json && res.json.error;
    if (res && res.status === 401) return "Unlock again to sync";
    if (err && err !== "Not found.") return err;
    if (!res || res.status === 404 || res.status === 503) return "Offline, will sync";
    return "Offline, will sync";
  }

  /* Merge a server copy into this device's book without dropping recipes.
     Newer updatedAt wins per recipe; a tombstone removes a recipe unless the
     recipe was changed after the delete. */
  function tombMap(list) {
    var map = {};
    (Array.isArray(list) ? list : []).forEach(function (d) {
      if (!d || !d.id) return;
      var at = Number(d.deletedAt) || 0;
      if (!(map[d.id] >= at)) map[d.id] = at;
    });
    return map;
  }
  function mergeInto(remote) {
    var remoteList = Array.isArray(remote.recipes) ? remote.recipes : [];
    var remoteLegacy = Number(remote.updatedAt) || 0;
    var tombs = tombMap(deletedList);
    var rt = tombMap(remote.deleted);
    Object.keys(rt).forEach(function (id) { if (!(tombs[id] >= rt[id])) tombs[id] = rt[id]; });
    var localById = {};
    recipes.forEach(function (r) { if (r && r.id) localById[r.id] = r; });
    var remoteById = {};
    remoteList.forEach(function (r) { if (r && r.id) remoteById[r.id] = r; });
    var picked = {};
    var ids = [];
    recipes.forEach(function (r) { if (r && r.id && ids.indexOf(r.id) === -1) ids.push(r.id); });
    remoteList.forEach(function (r, i) {
      if (!r || !r.id || ids.indexOf(r.id) !== -1) return;
      var at = ids.length;
      for (var j = i - 1; j >= 0; j--) {
        var prev = remoteList[j] && remoteList[j].id;
        var k = prev ? ids.indexOf(prev) : -1;
        if (k !== -1) { at = k + 1; break; }
      }
      ids.splice(at, 0, r.id);
    });
    ids.forEach(function (id) {
      var l = localById[id];
      var m = remoteById[id];
      var choice = null;
      if (l && m) {
        var la = Number(l.updatedAt) > 0 ? Number(l.updatedAt) : (updatedAt || stampOf(l));
        var ma = Number(m.updatedAt) > 0 ? Number(m.updatedAt) : remoteLegacy;
        choice = la > ma ? l : m;
        var other = choice === l ? m : l;
        if (!choice.image && !choice.imageRemoved && other.image) {
          choice = Object.assign({}, choice, { image: other.image });
        }
      } else if (l) {
        choice = l;
      } else if (m) {
        choice = m;
      }
      if (!choice) return;
      var at = Number(choice.updatedAt) > 0 ? Number(choice.updatedAt)
        : (l ? (updatedAt || stampOf(choice)) : remoteLegacy);
      if (tombs[id] && tombs[id] >= at) return;
      picked[id] = choice;
    });
    var next = ids.filter(function (id) { return picked[id]; }).map(function (id) { return picked[id]; });
    var live = {};
    next.forEach(function (r) { live[r.id] = true; });
    deletedList = Object.keys(tombs).filter(function (id) { return !live[id]; }).map(function (id) { return { id: id, deletedAt: tombs[id] }; });
    var before = JSON.stringify(recipes);
    recipes = next;
    return before !== JSON.stringify(recipes);
  }
  function serverBase(remote) {
    var b = { recipes: {}, deleted: {} };
    (remote.recipes || []).forEach(function (r) { if (r && r.id) b.recipes[r.id] = Number(r.updatedAt) || 0; });
    (remote.deleted || []).forEach(function (d) { if (d && d.id) b.deleted[d.id] = Number(d.deletedAt) || 0; });
    return b;
  }
  function contentKey(recipe) {
    var copy = {};
    Object.keys(recipe || {}).sort().forEach(function (k) {
      if (k === "updatedAt" || k === "filling" || k === "summaryError") return;
      copy[k] = recipe[k];
    });
    try { return JSON.stringify(copy); } catch (e) { return ""; }
  }
  function sameAsServer(remote) {
    var rl = Array.isArray(remote.recipes) ? remote.recipes : [];
    if (rl.length !== recipes.length) return false;
    var byId = {};
    rl.forEach(function (r) { if (r && r.id) byId[r.id] = r; });
    for (var i = 0; i < recipes.length; i++) {
      var r = recipes[i];
      if (!r || !byId[r.id] || contentKey(r) !== contentKey(byId[r.id])) return false;
    }
    var ta = tombMap(deletedList), tb = tombMap(remote.deleted);
    var ka = Object.keys(ta), kb = Object.keys(tb);
    return ka.length === kb.length && ka.every(function (id) { return tb[id] !== undefined; });
  }
  function pushPayload() {
    return {
      v: 2,
      updatedAt: updatedAt,
      recipes: packRecipes(),
      deleted: deletedList,
      base: syncBase || { recipes: {}, deleted: {} }
    };
  }

  var syncTimer = 0;
  var syncRunning = false;
  var syncAgain = false;
  var retryDelay = 0;
  var retryTimer = 0;
  var savingQuiet = false;
  function setNote(text) {
    syncNote = text;
    paintNote();
  }
  function scheduleSync(delay) {
    if (preview() || savingQuiet || !unlocked) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { syncNow(); }, delay == null ? 300 : delay);
  }
  function scheduleRetry() {
    clearTimeout(retryTimer);
    retryDelay = Math.min(retryDelay ? retryDelay * 2 : 5000, 120000);
    retryTimer = setTimeout(function () { syncNow(); }, retryDelay);
  }
  function pushBook() { syncDirty = true; scheduleSync(200); }
  function syncBook() { return syncNow(); }

  // Saves without starting another sync.
  function saveLocalQuiet() {
    var wasDirty = syncDirty;
    savingQuiet = true;
    try { saveLocal(); } finally { savingQuiet = false; }
    syncDirty = wasDirty;
    try { localStorage.setItem(SYNC_KEY, JSON.stringify(syncMeta())); } catch (e) {}
  }

  /* One sync: pull the full book, merge it here, and if the server is missing
     anything this device has, send this device's copy, which the server merges
     the same way. Nothing is replaced wholesale, so no recipe is lost. */
  function syncNow() {
    if (preview() || !unlocked || !window.WdApi) return Promise.resolve();
    if (syncRunning) { syncAgain = true; return Promise.resolve(); }
    if (navigator.onLine === false) { setNote("Offline, will sync"); scheduleRetry(); return Promise.resolve(); }
    syncRunning = true;
    clearTimeout(retryTimer);
    setNote("Syncing");
    var failed = false;
    var failedRes = null;
    return WdApi.request("recipes", "/api/book").then(function (res) {
      if (!res.ok || !res.json || !Array.isArray(res.json.recipes)) {
        failed = true;
        failedRes = res;
        return;
      }
      var remote = res.json;
      var viewBefore = JSON.stringify(recipes);
      if (remote.v === 2) mergeInto(remote);
      else legacyMerge(remote);
      syncBase = remote.v === 2 ? serverBase(remote) : syncBase;
      var needPush = syncDirty || (remote.v === 2 ? !sameAsServer(remote) : (Number(remote.updatedAt) || 0) < updatedAt);
      lastPrints = printsOf(recipes);
      saveLocalQuiet();
      if (viewBefore !== JSON.stringify(recipes)) { page = clamp(page); render(); }
      if (!needPush) {
        syncDirty = false;
        saveLocalQuiet();
        retryDelay = 0;
        setNote("Synced");
        return;
      }
      var sentContent = JSON.stringify(recipes.map(contentKey)) + JSON.stringify(deletedList);
      return WdApi.request("recipes", "/api/book", { method: "PUT", body: remote.v === 2 ? pushPayload() : { updatedAt: updatedAt, recipes: packRecipes() } }).then(function (put) {
        if (!put.ok || !put.json || !Array.isArray(put.json.recipes)) {
          failed = true;
          failedRes = put;
          return;
        }
        var viewWas = JSON.stringify(recipes);
        if (put.json.v === 2) {
          mergeInto(put.json);
          syncBase = serverBase(put.json);
        }
        var nowContent = JSON.stringify(recipes.map(contentKey)) + JSON.stringify(deletedList);
        // Something changed here while the save was on its way: go again.
        var changedMeanwhile = nowContent !== sentContent && (put.json.v !== 2 || !sameAsServer(put.json));
        syncDirty = put.json.v === 2 ? !sameAsServer(put.json) : false;
        lastPrints = printsOf(recipes);
        saveLocalQuiet();
        if (viewWas !== JSON.stringify(recipes)) { page = clamp(page); render(); }
        retryDelay = 0;
        if (syncDirty || changedMeanwhile) syncAgain = true;
        setNote(syncDirty ? "Syncing" : "Synced");
      });
    }).then(function () {}, function () {
      failed = true;
    }).then(function () {
      syncRunning = false;
      if (failed) {
        syncDirty = true;
        saveLocalQuiet();
        setNote(failedRes ? bookPending(failedRes) : "Offline, will sync");
        scheduleRetry();
        return;
      }
      if (syncAgain) { syncAgain = false; scheduleSync(300); }
    });
  }
  // An older worker answers without v: 2. Keep recipes from both copies.
  function legacyMerge(remote) {
    var remoteAt = Number(remote.updatedAt) || 0;
    if (remoteAt > updatedAt) {
      var have = {};
      remote.recipes.forEach(function (r) { if (r && r.id) have[r.id] = true; });
      var extra = recipes.filter(function (r) { return r && r.id && !have[r.id] && Number(r.updatedAt) > remoteAt; });
      recipes = remote.recipes.concat(extra);
      updatedAt = remoteAt;
    }
  }

  function seedPreview() {
    recipes = [{
      id: "preview-chicken",
      title: "Crispy lime chicken",
      summary: "A weeknight plate with a sharp lime finish.",
      cuisine: "Weeknight", minutes: 35, servings: 2,
      notes: "Let the skin render before you move the thighs.",
      ingredients: [
        { name: "chicken thighs", amount: "400 g" },
        { name: "rice", amount: "150 g" },
        { name: "lime", amount: "1" },
        { name: "oil", amount: "1 tbsp" }
      ],
      steps: ["Heat the oil until it shimmers.", "Cook the chicken until the skin is crisp.", "Serve over the rice with the lime."],
      image: { source: "preview", url: plateSvg("chicken"), credit: "", license: "", page: "" },
      source: "user",
      createdAt: Date.now()
    }, {
      id: "preview-rice",
      title: "Lime rice with crisp chicken",
      summary: "Rice first, chicken in the same pan.",
      cuisine: "Weeknight", minutes: 30, servings: 2,
      notes: "Salt the rice water, not the finished plate.",
      ingredients: [
        { name: "rice", amount: "180 g" },
        { name: "chicken thighs", amount: "2" },
        { name: "lime", amount: "1" }
      ],
      steps: ["Simmer the rice.", "Brown the chicken.", "Finish with lime."],
      image: { source: "preview", url: plateSvg("rice"), credit: "", license: "", page: "" },
      source: "user",
      createdAt: Date.now()
    }];
    updatedAt = 1;
  }

  ["pointerup", "pointercancel"].forEach(function (type) {
    window.addEventListener(type, function (event) { if (pointer) onPointerUp(event); }, true);
  });
  ["blur", "dragend", "mouseup"].forEach(function (type) {
    window.addEventListener(type, function () { if (pointer) endGesture(null); }, true);
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && pointer) endGesture(null);
    if (!document.hidden) scheduleSync(100);
  });
  window.addEventListener("focus", function () { scheduleSync(150); });
  window.addEventListener("pageshow", function () { scheduleSync(150); });
  window.addEventListener("online", function () { retryDelay = 0; scheduleSync(100); });
  window.addEventListener("offline", function () { setNote("Offline, will sync"); });
  setInterval(function () { if (!document.hidden) scheduleSync(0); }, 60000);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  document.addEventListener("keydown", function (event) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (cropState) return;
    if (event.key === "Escape" && (findOpen || findQuery)) {
      findQuery = "";
      findOpen = false;
      render();
      return;
    }
    var tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (event.key === "Escape" && aiOpen) { rememberAsk(); aiOpen = false; render(); return; }
    var nextKey = event.key === "ArrowRight" || event.key === "PageDown";
    var prevKey = event.key === "ArrowLeft" || event.key === "PageUp";
    if (!nextKey && !prevKey) return;
    if (!document.getElementById("book")) return;
    event.preventDefault();
    if (aiOpen) turnAi(nextKey ? 1 : -1);
    else go(nextKey ? 1 : -1);
  });
  var TASTE_WORDS = {
    creamy: ["creamy", "cream", "silky", "butter", "rich"],
    tangy: ["tangy", "tart", "lemon", "lime", "vinegar", "bright", "acidic"],
    savory: ["savory", "savoury", "umami", "salty", "broth"],
    spicy: ["spicy", "chili", "chilli", "heat", "hot"],
    sweet: ["sweet", "sugar", "honey", "maple", "dessert"],
    smoky: ["smoky", "smoked", "smoke", "charred", "grill"],
    rich: ["rich", "creamy", "butter", "decadent"],
    fresh: ["fresh", "herb", "herbs", "bright", "crisp", "light"],
    crisp: ["crisp", "crispy", "crunch", "crunchy"],
    tender: ["tender", "soft", "silky"]
  };
  function findTokens(query) {
    return String(query || "").toLowerCase().split(/[,/\n]+|\s+/).map(function (part) { return part.trim(); }).filter(function (part) { return part.length > 1; });
  }
  function tasteNeedles(query) {
    var tokens = findTokens(query);
    var needles = tokens.slice();
    Object.keys(TASTE_WORDS).forEach(function (key) {
      var family = TASTE_WORDS[key];
      var hit = tokens.some(function (token) {
        return key.indexOf(token) !== -1 || token.indexOf(key) !== -1 || family.some(function (word) {
          return word.indexOf(token) !== -1 || token.indexOf(word) !== -1;
        });
      });
      if (hit) needles = needles.concat(family, [key]);
    });
    var seen = {};
    return needles.filter(function (word) {
      if (!word || seen[word]) return false;
      seen[word] = true;
      return true;
    });
  }
  function recipeHay(recipe) {
    return [
      recipe.title, recipe.summary, recipe.contents, recipe.taste, recipe.notes,
      (recipe.tags || []).join(" "),
      (recipe.ingredients || []).map(function (item) { return item.name; }).join(" "),
      (recipe.steps || []).map(stepPlain).join(" ")
    ].join(" ").toLowerCase();
  }
  function localFind(query) {
    var tokens = findMode === "taste" ? tasteNeedles(query) : findTokens(query);
    if (!tokens.length) return [];
    return recipes.map(function (recipe) {
      if (findMode === "ingredients") {
        var names = (recipe.ingredients || []).map(function (item) { return String(item.name || "").toLowerCase(); });
        var matched = tokens.filter(function (token) {
          return names.some(function (name) { return name.indexOf(token) !== -1 || (name.length > 3 && token.indexOf(name) !== -1); });
        });
        return matched.length ? { id: recipe.id, title: recipe.title, score: matched.length, why: "Matches " + matched.join(", ") } : null;
      }
      var hay = recipeHay(recipe);
      var matched = tokens.filter(function (token) { return hay.indexOf(token) !== -1; });
      if (!matched.length) return null;
      var why = findMode === "taste" ? "Taste notes mention " + matched.slice(0, 4).join(", ") : "Matches " + matched.slice(0, 4).join(", ");
      return { id: recipe.id, title: recipe.title, score: matched.length, why: why };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });
  }
  function runFind() {
    clearTimeout(findTimer);
    findNote = "";
    findRemote = [];
    var query = findQuery.trim();
    if (!query) { findHits = []; findOpen = false; render(); return; }
    findHits = localFind(query);
    if (findMode === "taste" && !findHits.length && !preview()) {
      findNote = "Nothing saved matches that taste yet.";
      render();
      keepFindFocus();
      findTimer = setTimeout(function () { askTaste(query); }, 350);
      return;
    }
    render();
    keepFindFocus();
  }
  function keepFindFocus() {
    var field = document.getElementById("book-search");
    if (!field) return;
    field.focus();
    var end = field.value.length;
    try { field.setSelectionRange(end, end); } catch (err) {}
  }
  function askTaste(query) {
    if (findQuery.trim() !== query || findMode !== "taste" || findHits.length) return;
    findNote = "Asking for a wider taste match…";
    render();
    WdApi.request("recipes", "/api/summarize", {
      method: "POST",
      body: {
        query: query,
        catalog: recipes.map(function (recipe) {
          return { id: recipe.id, title: recipe.title, taste: recipe.taste || "", contents: recipe.contents || recipe.summary || "", tags: recipe.tags || [] };
        })
      }
    }).then(function (res) {
      if (findQuery.trim() !== query) return;
      if (!res.ok) {
        findNote = res.status === 404 || res.status === 503
          ? "Nothing saved matches that taste, and wider taste search needs the recipe worker update."
          : ((res.json && res.json.error) || "Taste search didn’t come back. Try again.");
        render();
        return;
      }
      var matches = res.json && res.json.matches || [];
      findHits = matches.map(function (match) {
        var recipe = recipes.filter(function (item) { return item.id === match.id; })[0];
        return recipe ? { id: recipe.id, title: recipe.title, score: 1, why: match.why || "Matched the taste you asked for." } : null;
      }).filter(Boolean);
      findNote = findHits.length ? "" : "Nothing in the book tastes like that.";
      render();
    }, function () {
      if (findQuery.trim() !== query) return;
      findNote = "Couldn’t reach the recipe reader for a wider taste match.";
      render();
    });
  }
  function thinForSummary(recipe) {
    return {
      id: recipe.id,
      title: recipe.title,
      ingredients: (recipe.ingredients || []).map(function (item) { return item.name; }).slice(0, 30),
      steps: (recipe.steps || []).map(stepPlain).slice(0, 12),
      notes: recipe.notes || ""
    };
  }
  function applySummaries(list) {
    (list || []).forEach(function (item) {
      var recipe = recipes.filter(function (entry) { return entry.id === item.id; })[0];
      if (!recipe) return;
      recipe.taste = item.taste || recipe.taste || "";
      recipe.contents = item.contents || recipe.contents || "";
      recipe.tags = item.tags || recipe.tags || [];
      recipe.summaryError = "";
    });
    updatedAt = Date.now();
    saveLocal();
    pushBook();
    render();
  }
  function queueSummary(ids) {
    var wanted = recipes.filter(function (recipe) { return ids.indexOf(recipe.id) !== -1; });
    if (!wanted.length || preview()) return;
    wanted.forEach(function (recipe) { recipe.summaryError = ""; });
    var batches = [];
    for (var i = 0; i < wanted.length; i += 6) batches.push(wanted.slice(i, i + 6));
    var chain = Promise.resolve();
    batches.forEach(function (batch) {
      chain = chain.then(function () {
        return WdApi.request("recipes", "/api/summarize", { method: "POST", body: { recipes: batch.map(thinForSummary) } }).then(function (res) {
          if (!res.ok || !res.json || !res.json.summaries) {
            var note = res.status === 404 || res.status === 503
              ? "Taste notes need the recipe worker update. Deploy wd-recipes, then try again."
              : ((res.json && res.json.error) || "Couldn’t write the taste notes.");
            batch.forEach(function (recipe) { recipe.summaryError = note; });
            render();
            return;
          }
          applySummaries(res.json.summaries);
        }, function () {
          batch.forEach(function (recipe) { recipe.summaryError = "Couldn’t reach the recipe reader."; });
          render();
        });
      });
    });
  }
  function fitViewport() {
    var vv = window.visualViewport;
    var height = vv ? vv.height : window.innerHeight;
    var top = vv ? vv.offsetTop : 0;
    var covered = Math.max(0, window.innerHeight - height - top);
    var keyboard = covered > 140;
    var root = document.documentElement;
    if (!keyboard) {
      sheetHeight = Math.max(1, Math.round(height));
      root.style.setProperty("--app-height", sheetHeight + "px");
      root.style.setProperty("--app-top", Math.round(top) + "px");
      root.style.setProperty("--keyboard", "0px");
      return;
    }
    if (!sheetHeight) sheetHeight = Math.max(1, Math.round(window.innerHeight));
    root.style.setProperty("--app-height", sheetHeight + "px");
    root.style.setProperty("--app-top", "0px");
    root.style.setProperty("--keyboard", Math.round(Math.max(covered, sheetHeight - height)) + "px");
    applyFold();
  }
  function settleField(el) {
    fitViewport();
    if (!el || !el.scrollIntoView) return;
    try { el.scrollIntoView({ block: "center", inline: "nearest" }); }
    catch (err) { el.scrollIntoView(); }
  }
  document.addEventListener("focusin", function (event) {
    var el = event.target;
    if (!el || !el.closest || !el.closest("#book, #app")) return;
    var tag = el.tagName;
    if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") return;
    requestAnimationFrame(function () { settleField(el); });
    setTimeout(function () { settleField(el); }, 280);
  });
  function onResize() {
    fitViewport();
    if (flipJob) return;
    if (!unlocked && !preview()) return;
    var now = spreadMode();
    var wrap = document.querySelector(".book-wrap");
    if (!wrap) return;
    var was = wrap.getAttribute("data-layout") === "spread";
    if (now !== was) { page = clamp(page); render(); }
    else { measureChrome(); applyFold(); }
  }
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", onResize);
    window.visualViewport.addEventListener("scroll", onResize);
  }
  fitViewport();

  /* Brings back anything the IndexedDB / mirror copy has that localStorage lost
     (for example photos dropped when localStorage was full, or a recipe saved
     when localStorage could not be written). Merged, never replaced. */
  function restoreMirror() {
    return mirrorLoad().then(function (m) {
      if (!m) return;
      var localIds = {};
      recipes.forEach(function (r) { if (r && r.id) localIds[r.id] = r; });
      var tombs = tombMap(deletedList);
      var changed = false;
      if (m.sync) {
        var mt = tombMap(m.sync.deleted);
        Object.keys(mt).forEach(function (id) { if (!(tombs[id] >= mt[id])) { tombs[id] = mt[id]; changed = true; } });
        if (!syncBase && m.sync.base) syncBase = m.sync.base;
        if (m.sync.dirty) syncDirty = true;
      }
      m.recipes.forEach(function (r) {
        if (!r || !r.id) return;
        var have = localIds[r.id];
        if (!have) {
          if (tombs[r.id] && tombs[r.id] >= stampOf(r)) return;
          recipes.push(r);
          changed = true;
        } else if (!have.image && r.image && !have.imageRemoved) {
          have.image = r.image;
          changed = true;
        }
      });
      recipes = recipes.filter(function (r) { return !(r && tombs[r.id] && tombs[r.id] >= stampOf(r)); });
      deletedList = Object.keys(tombs).map(function (id) { return { id: id, deletedAt: tombs[id] }; });
      if (changed) {
        lastPrints = printsOf(recipes);
        saveLocalQuiet();
        render();
      }
    });
  }

  function boot() {
    var params = new URLSearchParams(location.search);
    if (params.get("fresh") === "1") {
      try { localStorage.removeItem(PREF); } catch (e) {}
    }
    loadLocal();
    if (preview()) {
      unlocked = true;
      seedPreview();
      if (params.get("open") === "1") open = true;
      render();
      return;
    }
    WdGate.open({
      title: "Recipes",
      kicker: "private",
      onReady: function (ctx) {
        unlocked = true;
        WdApi.setSecret(ctx.secret);
        render();
        restoreMirror().then(function () { syncBook(); }, function () { syncBook(); });
        setTimeout(focusScanBook, 2500);
      }
    });
  }

  /* ---- Photo cropper: crop a photo while adding it, or any photo already in a recipe ---- */
  var cropState = null;
  function loadCropImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      if (/^https:/i.test(src)) img.crossOrigin = "anonymous";
      img.onload = function () {
        if (!img.naturalWidth || !img.naturalHeight) { reject(new Error("decode")); return; }
        // Keep cropping quick on phones: work from a copy no bigger than 2400px.
        var longest = Math.max(img.naturalWidth, img.naturalHeight);
        if (longest > 2400) {
          var s = 2400 / longest;
          var c = document.createElement("canvas");
          c.width = Math.round(img.naturalWidth * s);
          c.height = Math.round(img.naturalHeight * s);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          resolve(c);
          return;
        }
        var c2 = document.createElement("canvas");
        c2.width = img.naturalWidth;
        c2.height = img.naturalHeight;
        var g = c2.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c2.width, c2.height);
        g.drawImage(img, 0, 0);
        resolve(c2);
      };
      img.onerror = function () { reject(new Error("decode")); };
      img.src = src;
    });
  }
  // Opens the cropper on a photo (data URL or https). Resolves with
  // { action: "crop", url }, { action: "full" } or { action: "cancel" }.
  function openCropper(src, opts) {
    opts = opts || {};
    return loadCropImage(src).then(function (base) {
      return new Promise(function (resolve) {
        closeCropperDom();
        var root = document.createElement("div");
        root.className = "cropper";
        root.id = "cropper";
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-modal", "true");
        root.setAttribute("aria-label", "Crop photo");
        root.innerHTML =
          '<div class="cropper-panel">' +
            '<div class="cropper-head"><h2>' + esc(opts.title || "Crop photo") + '</h2><p class="cropper-hint">' + esc(opts.hint || "Drag the box to move it, or drag its corners and edges to resize.") + "</p></div>" +
            '<div class="cropper-stage" id="crop-stage"><canvas id="crop-canvas"></canvas>' +
              '<div class="cropper-shade" id="crop-shade"></div>' +
              '<div class="crop-box" id="crop-box" tabindex="0" aria-label="Crop area">' +
                '<i class="crop-grid"></i>' +
                ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map(function (h) { return '<b class="crop-h crop-' + h + '" data-h="' + h + '"></b>'; }).join("") +
              "</div></div>" +
            '<div class="cropper-tools" role="group" aria-label="Aspect ratio">' +
              [["free", "Free"], ["1", "Square 1:1"], ["1.3333", "4:3"], ["1.7778", "16:9"], ["0.75", "3:4"]].map(function (a, i) {
                return '<button type="button" class="crop-chip' + (i === 0 ? " is-on" : "") + '" data-aspect="' + a[0] + '" aria-pressed="' + (i === 0) + '">' + a[1] + "</button>";
              }).join("") +
              '<button type="button" class="crop-chip" id="crop-rotate">Rotate 90°</button>' +
              '<button type="button" class="crop-chip" id="crop-reset">Reset</button>' +
            "</div>" +
            '<div class="cropper-actions">' +
              '<button type="button" class="btn crop-primary" id="crop-apply">' + esc(opts.applyLabel || "Crop & Save") + "</button>" +
              '<button type="button" class="crop-secondary" id="crop-full">' + esc(opts.fullLabel || "Use Full Photo") + "</button>" +
              (opts.fresh ? "" : '<button type="button" class="crop-secondary" id="crop-cancel">Cancel</button>') +
            "</div>" +
            '<p class="cropper-size" id="crop-size" aria-live="polite"></p>' +
          "</div>";
        document.body.appendChild(root);
        document.documentElement.classList.add("cropper-open");
        var st = cropState = {
          root: root, base: base, rot: 0, src: null, aspect: null, box: null, view: null, resolve: resolve,
          prevFocus: document.activeElement, mode: opts.mode || "new"
        };
        st.src = base;
        function done(result) {
          if (cropState !== st) return;
          cropState = null;
          closeCropperDom();
          if (st.prevFocus && st.prevFocus.focus) { try { st.prevFocus.focus({ preventScroll: true }); } catch (e) {} }
          resolve(result);
        }
        st.done = done;
        root.querySelector("#crop-apply").addEventListener("click", function () {
          var url = exportCrop(st);
          if (!url) { toast("That crop didn’t work. Try again."); return; }
          done({ action: "crop", url: url, width: st.outW, height: st.outH });
        });
        root.querySelector("#crop-full").addEventListener("click", function () { done({ action: "full" }); });
        var cancelBtn = root.querySelector("#crop-cancel");
        if (cancelBtn) cancelBtn.addEventListener("click", function () { done({ action: "cancel" }); });
        root.querySelector("#crop-rotate").addEventListener("click", function () {
          st.rot = (st.rot + 90) % 360;
          st.src = rotatedCanvas(st.base, st.rot);
          layoutCrop(st, true);
        });
        root.querySelector("#crop-reset").addEventListener("click", function () {
          st.rot = 0; st.src = st.base; st.aspect = null;
          setAspectChips(st);
          layoutCrop(st, true);
        });
        root.querySelectorAll("[data-aspect]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var a = btn.getAttribute("data-aspect");
            st.aspect = a === "free" ? null : Number(a);
            setAspectChips(st);
            if (st.aspect) { st.box = fitAspect(st, st.aspect); }
            drawCrop(st);
          });
        });
        bindCropPointer(st);
        root.addEventListener("keydown", function (event) {
          if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); done({ action: opts.fresh ? "full" : "cancel" }); return; }
          event.stopPropagation();
        });
        st.onResize = function () { layoutCrop(st, false); };
        window.addEventListener("resize", st.onResize);
        window.addEventListener("orientationchange", st.onResize);
        requestAnimationFrame(function () { layoutCrop(st, true); var b = root.querySelector("#crop-box"); if (b) b.focus({ preventScroll: true }); });
      });
    }, function () {
      toast("That photo couldn’t be opened for cropping.");
      return { action: "full" };
    });
  }
  function closeCropperDom() {
    var old = document.getElementById("cropper");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    if (cropState && cropState.onResize) {
      window.removeEventListener("resize", cropState.onResize);
      window.removeEventListener("orientationchange", cropState.onResize);
    }
    document.documentElement.classList.remove("cropper-open");
  }
  function setAspectChips(st) {
    st.root.querySelectorAll("[data-aspect]").forEach(function (btn) {
      var a = btn.getAttribute("data-aspect");
      var on = a === "free" ? !st.aspect : !!st.aspect && Math.abs(Number(a) - st.aspect) < 0.001;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }
  function rotatedCanvas(base, rot) {
    if (!rot) return base;
    var c = document.createElement("canvas");
    var swap = rot % 180 !== 0;
    c.width = swap ? base.height : base.width;
    c.height = swap ? base.width : base.height;
    var g = c.getContext("2d");
    g.translate(c.width / 2, c.height / 2);
    g.rotate(rot * Math.PI / 180);
    g.drawImage(base, -base.width / 2, -base.height / 2);
    return c;
  }
  function layoutCrop(st, resetBox) {
    var stage = st.root.querySelector("#crop-stage");
    var canvas = st.root.querySelector("#crop-canvas");
    if (!stage || !canvas) return;
    var sw = stage.clientWidth, sh = stage.clientHeight;
    var iw = st.src.width, ih = st.src.height;
    var scale = Math.min(sw / iw, sh / ih);
    var dw = Math.max(1, iw * scale), dh = Math.max(1, ih * scale);
    var prev = st.view;
    var oldBox = st.box;
    st.view = { x: (sw - dw) / 2, y: (sh - dh) / 2, w: dw, h: dh, scale: scale };
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(dw * dpr);
    canvas.height = Math.round(dh * dpr);
    canvas.style.width = dw + "px";
    canvas.style.height = dh + "px";
    canvas.style.left = st.view.x + "px";
    canvas.style.top = st.view.y + "px";
    var g = canvas.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.drawImage(st.src, 0, 0, dw, dh);
    if (resetBox || !oldBox || !prev) {
      st.box = { x: 0, y: 0, w: iw, h: ih };
      if (st.aspect) st.box = fitAspect(st, st.aspect);
    }
    drawCrop(st);
  }
  function fitAspect(st, aspect) {
    var iw = st.src.width, ih = st.src.height;
    var w = iw * 0.9, h = w / aspect;
    if (h > ih * 0.9) { h = ih * 0.9; w = h * aspect; }
    return { x: (iw - w) / 2, y: (ih - h) / 2, w: w, h: h };
  }
  function drawCrop(st) {
    var box = st.root.querySelector("#crop-box");
    var shade = st.root.querySelector("#crop-shade");
    if (!box || !st.view || !st.box) return;
    var v = st.view, b = st.box;
    var left = v.x + b.x * v.scale, top = v.y + b.y * v.scale, w = b.w * v.scale, h = b.h * v.scale;
    box.style.left = left + "px";
    box.style.top = top + "px";
    box.style.width = w + "px";
    box.style.height = h + "px";
    if (shade) {
      shade.style.left = v.x + "px";
      shade.style.top = v.y + "px";
      shade.style.width = v.w + "px";
      shade.style.height = v.h + "px";
      var x1 = left - v.x, y1 = top - v.y;
      shade.style.clipPath = "polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0, " + x1 + "px " + y1 + "px, " + x1 + "px " + (y1 + h) + "px, " + (x1 + w) + "px " + (y1 + h) + "px, " + (x1 + w) + "px " + y1 + "px, " + x1 + "px " + y1 + "px)";
    }
    var size = st.root.querySelector("#crop-size");
    if (size) size.textContent = Math.round(b.w) + " × " + Math.round(b.h) + " px";
  }
  function bindCropPointer(st) {
    var stage = st.root.querySelector("#crop-stage");
    var drag = null;
    var touches = {};
    var pinch = null;
    function touchCount() { return Object.keys(touches).length; }
    function startPinch() {
      var ids = Object.keys(touches);
      if (ids.length < 2) { pinch = null; return; }
      var a = touches[ids[0]], b = touches[ids[1]];
      pinch = {
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2,
        box: { x: st.box.x, y: st.box.y, w: st.box.w, h: st.box.h }
      };
      drag = null;
    }
    function point(e) {
      var r = stage.getBoundingClientRect();
      return { x: (e.clientX - r.left - st.view.x) / st.view.scale, y: (e.clientY - r.top - st.view.y) / st.view.scale };
    }
    stage.addEventListener("pointerdown", function (e) {
      if (!st.view) return;
      if (e.pointerType === "touch") {
        touches[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (touchCount() >= 2) { e.preventDefault(); startPinch(); return; }
      }
      var handle = e.target && e.target.getAttribute && e.target.getAttribute("data-h");
      var inBox = e.target && e.target.closest && e.target.closest("#crop-box");
      if (!handle && !inBox) return;
      e.preventDefault();
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      var p = point(e);
      drag = { id: e.pointerId, handle: handle || "move", start: p, box: { x: st.box.x, y: st.box.y, w: st.box.w, h: st.box.h } };
    });
    stage.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch" && touches[e.pointerId]) {
        touches[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (pinch && touchCount() >= 2) {
          e.preventDefault();
          var ids = Object.keys(touches);
          var a = touches[ids[0]], b = touches[ids[1]];
          var k = Math.hypot(a.x - b.x, a.y - b.y) / pinch.dist;
          var pb = pinch.box;
          var iw = st.src.width, ih = st.src.height;
          var minSize = Math.max(16, Math.min(iw, ih) * 0.05);
          var w = pb.w / k, h = pb.h / k;
          if (st.aspect) {
            // keep the chosen shape
            h = w / st.aspect;
          }
          var fit = Math.max(minSize / w, minSize / h, 1);
          w *= fit; h *= fit;
          if (w > iw) { h *= iw / w; w = iw; }
          if (h > ih) { w *= ih / h; h = ih; }
          // pinch out = zoom in = smaller crop; keep the crop centre
          var mx = pb.x + pb.w / 2, my = pb.y + pb.h / 2;
          st.box = { x: clampN(mx - w / 2, 0, iw - w), y: clampN(my - h / 2, 0, ih - h), w: w, h: h };
          drawCrop(st);
          return;
        }
      }
      if (!drag || drag.id !== e.pointerId) return;
      e.preventDefault();
      var p = point(e);
      var dx = p.x - drag.start.x, dy = p.y - drag.start.y;
      var iw = st.src.width, ih = st.src.height;
      var b = drag.box;
      if (drag.handle === "move") {
        st.box = { x: clampN(b.x + dx, 0, iw - b.w), y: clampN(b.y + dy, 0, ih - b.h), w: b.w, h: b.h };
      } else {
        st.box = resizeCrop(st, b, drag.handle, dx, dy);
      }
      drawCrop(st);
    });
    function end(e) {
      if (drag && drag.id === e.pointerId) drag = null;
      if (touches[e.pointerId]) {
        delete touches[e.pointerId];
        if (pinch) {
          if (touchCount() >= 2) startPinch();
          else pinch = null;
        }
      }
    }
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    stage.addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });
    var box = st.root.querySelector("#crop-box");
    box.addEventListener("keydown", function (e) {
      var step = (e.shiftKey ? 20 : 5);
      var dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      var dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      if (!dx && !dy) return;
      e.preventDefault();
      st.box = { x: clampN(st.box.x + dx, 0, st.src.width - st.box.w), y: clampN(st.box.y + dy, 0, st.src.height - st.box.h), w: st.box.w, h: st.box.h };
      drawCrop(st);
    });
  }
  function clampN(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function resizeCrop(st, b, h, dx, dy) {
    var iw = st.src.width, ih = st.src.height;
    var minSize = Math.max(16, Math.min(iw, ih) * 0.05);
    var left = b.x, top = b.y, right = b.x + b.w, bottom = b.y + b.h;
    var west = h.indexOf("w") !== -1, east = h.indexOf("e") !== -1, north = h === "n" || h === "nw" || h === "ne", south = h === "s" || h === "sw" || h === "se";
    if (west) left = clampN(left + dx, 0, right - minSize);
    if (east) right = clampN(right + dx, left + minSize, iw);
    if (north) top = clampN(top + dy, 0, bottom - minSize);
    if (south) bottom = clampN(bottom + dy, top + minSize, ih);
    var a = st.aspect;
    if (a) {
      var w = right - left, hh = bottom - top;
      if (h === "n" || h === "s") w = hh * a; else if (h === "e" || h === "w") hh = w / a;
      else { if (w / hh > a) hh = w / a; else w = hh * a; }
      // anchor opposite side/corner
      var ax = west ? right : east ? left : (left + right) / 2;
      var ay = north ? bottom : south ? top : (top + bottom) / 2;
      var maxW = west ? ax : east ? iw - ax : 2 * Math.min(ax, iw - ax);
      var maxH = north ? ay : south ? ih - ay : 2 * Math.min(ay, ih - ay);
      if (w > maxW) { w = maxW; hh = w / a; }
      if (hh > maxH) { hh = maxH; w = hh * a; }
      if (w < minSize) { w = minSize; hh = w / a; }
      if (hh < minSize) { hh = minSize; w = hh * a; }
      left = west ? ax - w : east ? ax : ax - w / 2;
      right = left + w;
      top = north ? ay - hh : south ? ay : ay - hh / 2;
      bottom = top + hh;
      if (left < 0) { right -= left; left = 0; }
      if (top < 0) { bottom -= top; top = 0; }
      if (right > iw) { left -= right - iw; right = iw; }
      if (bottom > ih) { top -= bottom - ih; bottom = ih; }
    }
    return { x: left, y: top, w: right - left, h: bottom - top };
  }
  function exportCrop(st) {
    var b = st.box;
    var sx = Math.max(0, Math.round(b.x)), sy = Math.max(0, Math.round(b.y));
    var sw = Math.max(1, Math.min(st.src.width - sx, Math.round(b.w))), sh = Math.max(1, Math.min(st.src.height - sy, Math.round(b.h)));
    var longest = 1600;
    for (var attempt = 0; attempt < 5; attempt++) {
      var scale = Math.min(1, longest / Math.max(sw, sh));
      var c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(sw * scale));
      c.height = Math.max(1, Math.round(sh * scale));
      var g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(st.src, sx, sy, sw, sh, 0, 0, c.width, c.height);
      var qualities = [0.82, 0.72, 0.62, 0.5, 0.4];
      for (var q = 0; q < qualities.length; q++) {
        var out = c.toDataURL("image/jpeg", qualities[q]);
        if (out.indexOf("data:image/jpeg") === 0 && out.length <= 380000) {
          st.outW = c.width; st.outH = c.height;
          return out;
        }
      }
      longest = Math.round(longest * 0.75);
    }
    return "";
  }
  // Crop a picked file before it is attached. Resolves with a data URL, or null if cancelled.
  function cropPickedFile(file, maxSize) {
    return compressFile(file, maxSize || 1600);
  }
  // Right after a photo is added (new recipe or Edit page), open the cropper
  // with "Apply Crop" / "Keep Full Photo". Either choice keeps the photo.
  function offerCropAfterAdd(where, id, url) {
    if (!url || cropState) return;
    openCropper(url, {
      title: "Photo added — crop it?",
      hint: "Drag the box to move it, or drag its corners and edges to resize. Or keep the full photo.",
      applyLabel: "Apply Crop", fullLabel: "Keep Full Photo", fresh: true
    }).then(function (res) {
      if (res.action !== "crop") {
        if (where === "edit" && edit && edit.id === id) {
          editPhotoNote("Photo added. Tap Crop image anytime to crop it. Tap Save changes to keep it.", false);
          var st = document.getElementById("e-photo-status");
          if (st) st.textContent = edit.photoMsg;
        }
        return;
      }
      if (where === "edit") {
        if (!edit || edit.id !== id || !edit.image || edit.image.url !== url) return;
        readEdit();
        edit.image = { source: "upload", url: res.url, credit: edit.image.credit || "", license: edit.image.license || "", page: edit.image.page || "" };
        edit.imageChanged = true;
        editPhotoNote("Photo cropped. Tap Save changes to keep it.", false);
        render();
        focusEditPhoto(id, res.url);
      } else if (where === "draft") {
        if (draft.photoData !== url) return;
        readForm();
        draft.photoData = res.url;
        draft.photoFocus = null;
        draft.photoUrl = "";
        render();
        focusDraftPhoto(res.url);
      }
    });
  }
  function cropButtonHtml(attrs, label) {
    return '<button type="button" class="crop-photo-btn" ' + attrs + ' aria-label="' + esc(label || "Crop photo") + '"><span aria-hidden="true">✂</span> Crop photo</button>';
  }
  // Crop a photo that is already in a saved recipe (cover or a step photo) and sync it.
  function cropSavedPhoto(id, stepIndex) {
    var recipe = recipes.filter(function (r) { return r.id === id; })[0];
    if (!recipe) return;
    var holder = stepIndex >= 0 ? (recipe.steps || [])[stepIndex] : null;
    var image = stepIndex >= 0 ? (holder && typeof holder === "object" ? safeImage(holder.image) : null) : safeImage(recipe.image);
    if (!image) return;
    var before = image.url;
    openCropper(before, { applyLabel: "Crop & Save", fullLabel: "Keep Full Photo", mode: "saved" }).then(function (res) {
      if (res.action !== "crop") return;
      var current = recipes.filter(function (r) { return r.id === id; })[0];
      if (!current) return;
      if (stepIndex >= 0) {
        var step = (current.steps || [])[stepIndex];
        if (!step || typeof step !== "object" || !step.image || step.image.url !== before) { toast("That photo changed while cropping. Try again."); return; }
        step.image = { source: step.image.source || "video", url: res.url, credit: step.image.credit || "", license: step.image.license || "", page: step.image.page || "" };
      } else {
        if (!current.image || current.image.url !== before) { toast("That photo changed while cropping. Try again."); return; }
        current.image = { source: "upload", url: res.url, credit: current.image.credit || "", license: current.image.license || "", page: current.image.page || "" };
        delete current.imageRemoved;
      }
      markChanged(current);
      updatedAt = Date.now();
      saveLocal();
      pushBook();
      render();
      toast("Cropped photo saved.");
      if (stepIndex < 0) refocusCover(current);
    });
  }
  function refocusCover(recipe) {
    if (!recipe || !recipe.image || !recipe.image.url) return;
    var url = recipe.image.url;
    detectFocus(url).then(function (result) {
      var current = recipes.filter(function (r) { return r.id === recipe.id; })[0];
      if (!current || !current.image || current.image.url !== url) return;
      if (result && result.focus) {
        current.image.focus = result.focus;
        current.image.focusTried = true;
        saveLocal();
        pushBook();
        applyFocusToShown(url, result.focus);
      }
    }, function () {});
  }
  function cropDraftPhoto() {
    readForm();
    var src = draft.photoData || (/^https:\/\//.test(draft.photoUrl) ? draft.photoUrl : "");
    if (!src) return;
    openCropper(src, { applyLabel: "Crop & Use", fullLabel: "Keep Full Photo" }).then(function (res) {
      if (res.action !== "crop") return;
      draft.photoData = res.url;
      draft.photoFocus = null;
      draft.photoUrl = "";
      render();
      focusDraftPhoto(res.url);
    });
  }
  function cropDraftStep(i) {
    readForm();
    var src = draft.stepImages && draft.stepImages[i];
    if (!src) return;
    openCropper(src, { applyLabel: "Crop & Use", fullLabel: "Keep Full Photo" }).then(function (res) {
      if (res.action !== "crop") return;
      if (draft.stepImages && draft.stepImages[i] === src) draft.stepImages[i] = res.url;
      render();
    });
  }
  function cropShot(i) {
    var shot = photoShots[i];
    if (!shot) return;
    openCropper(shot.url, { applyLabel: "Crop & Use", fullLabel: "Keep Full Photo" }).then(function (res) {
      if (res.action !== "crop") return;
      var at = photoShots.indexOf(shot);
      if (at < 0) return;
      photoShots[at] = { id: shot.id, url: res.url };
      photoUrl = photoShots[0].url;
      render();
    });
  }
  function cropEditPhoto() {
    if (!edit) return;
    readEdit();
    var image = safeImage(edit.image);
    if (!image) return;
    var id = edit.id, before = image.url;
    openCropper(before, { applyLabel: "Crop & Use", fullLabel: "Keep Full Photo" }).then(function (res) {
      if (res.action !== "crop" || !edit || edit.id !== id || !edit.image || edit.image.url !== before) return;
      readEdit();
      edit.image = { source: "upload", url: res.url, credit: image.credit || "", license: image.license || "", page: image.page || "" };
      edit.imageChanged = true;
      editPhotoNote("Photo cropped. Tap Save changes to keep it.", false);
      render();
      focusEditPhoto(id, res.url);
    });
  }
  function cropEditStep(i) {
    if (!edit) return;
    readEdit();
    var row = edit.steps[i];
    var image = row && row.image ? safeImage(row.image) : null;
    if (!image) return;
    var id = edit.id, before = image.url;
    openCropper(before, { applyLabel: "Crop & Use", fullLabel: "Keep Full Photo" }).then(function (res) {
      if (res.action !== "crop" || !edit || edit.id !== id) return;
      var now = edit.steps[i];
      if (!now || !now.image || now.image.url !== before) return;
      readEdit();
      now.image = { source: now.image.source || "video", url: res.url, credit: now.image.credit || "", license: now.image.license || "", page: now.image.page || "" };
      edit.stepsChanged = true;
      render();
    });
  }
  function bindCropButtons() {
    document.querySelectorAll("[data-crop-saved]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        var step = btn.getAttribute("data-crop-step");
        cropSavedPhoto(btn.getAttribute("data-crop-saved"), step === null ? -1 : Number(step));
      });
    });
    var d = document.getElementById("draft-crop");
    if (d) d.addEventListener("click", cropDraftPhoto);
    document.querySelectorAll("[data-crop-draft-step]").forEach(function (btn) {
      btn.addEventListener("click", function () { cropDraftStep(Number(btn.getAttribute("data-crop-draft-step"))); });
    });
    document.querySelectorAll("[data-shot-crop]").forEach(function (btn) {
      btn.addEventListener("click", function () { cropShot(Number(btn.getAttribute("data-shot-crop"))); });
    });
    var ep = document.getElementById("e-photo-crop");
    if (ep) ep.addEventListener("click", cropEditPhoto);
    document.querySelectorAll("[data-crop-edit-step]").forEach(function (btn) {
      btn.addEventListener("click", function () { cropEditStep(Number(btn.getAttribute("data-crop-edit-step"))); });
    });
  }

  boot();
})();
