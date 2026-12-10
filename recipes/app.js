(function () {
  var mode = "ingredients";
  var busy = false;
  var message = "";
  var bad = false;
  var results = [];
  var asked = "";
  var open = false;
  var page = 0;
  var touchX = 0;
  var touchY = 0;
  var STORE = "wd-recipes-last";

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function listed(text) {
    return text.split(/,|\n|\band\b/i).map(function (part) { return part.trim(); })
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
    if (image.source === "workers-ai" && image.url.indexOf("data:image/") === 0) return image;
    if (/^https:\/\//.test(image.url)) return image;
    return null;
  }
  function wide() {
    return !!(window.matchMedia && window.matchMedia("(min-width: 52rem)").matches);
  }
  function pageCount() { return 1 + results.length; }
  function step() { return wide() && open ? 2 : 1; }
  function atEnd() {
    return page >= pageCount() - step();
  }
  function turn(dir) {
    var next = page + dir * step();
    if (wide()) next = next - (next % 2);
    next = Math.max(0, Math.min(pageCount() - 1, next));
    if (next === page) return;
    page = next;
    render();
  }
  function photoHtml(recipe, lazy) {
    var image = safeImage(recipe.image);
    if (!image) return '<div class="ph">No plate photo this time</div>';
    return '<img src="' + esc(image.url) + '" alt="" width="800" height="500" decoding="async" fetchpriority="' + (lazy ? "low" : "high") + '" loading="' + (lazy ? "lazy" : "eager") + '">';
  }
  function recipeInner(recipe, index, lazy) {
    var image = safeImage(recipe.image);
    var bits = [recipe.cuisine, recipe.minutes ? recipe.minutes + " min" : "", recipe.servings ? "Serves " + recipe.servings : ""].filter(Boolean);
    var amounts = "";
    if (mode === "ingredients" && asked) {
      amounts = '<div class="amounts"><h3>From your list</h3><ul>' + listed(asked).map(function (name) {
        var amount = matchAmount(recipe, name);
        return "<li><b>" + esc(name) + "</b> — " + (amount ? esc(amount) : '<span class="missing">No amount came back</span>') + "</li>";
      }).join("") + "</ul></div>";
    }
    var rest = (recipe.ingredients || []).filter(function (item) { return mode !== "ingredients" || !item.from_list; });
    var also = rest.length ? '<div class="also"><h3>' + (mode === "ingredients" ? "Also" : "Ingredients") + "</h3><ul>" +
      rest.map(function (item) { return "<li>" + esc(item.amount ? item.amount + " " + item.name : item.name) + "</li>"; }).join("") + "</ul></div>" : "";
    var steps = '<div class="steps"><h3>Method</h3><ol>' + (recipe.steps || []).map(function (stepText) { return "<li>" + esc(stepText) + "</li>"; }).join("") + "</ol></div>";
    var credit = image ? '<p class="credit">Photo: ' + esc(image.credit || image.source) + (image.license ? " · " + esc(image.license) : "") + "</p>" : "";
    return '<p class="folio">Page ' + (index + 2) + '</p><h2>' + esc(recipe.title) + '</h2><p class="meta">' + esc(bits.join(" · ")) + "</p>" +
      photoHtml(recipe, lazy) + (recipe.summary ? "<p>" + esc(recipe.summary) + "</p>" : "") + amounts + also + steps + credit;
  }
  function pageShell(body, extra) {
    return '<article class="page turned' + (extra || "") + '"><div class="page-body">' + body + "</div>" + nav() + "</article>";
  }
  function recipePage(recipe, index, lazy) {
    return pageShell(recipeInner(recipe, index, lazy));
  }
  function askInner() {
    return '<p class="folio">Contents</p><h2>What shall we cook?</h2>' +
      '<div class="seg" role="tablist">' +
      '<button type="button" data-mode="ingredients" aria-pressed="' + (mode === "ingredients" ? "true" : "false") + '">Ingredients</button>' +
      '<button type="button" data-mode="describe" aria-pressed="' + (mode === "describe" ? "true" : "false") + '">Taste and texture</button></div>' +
      '<label class="stack"><span>' + (mode === "ingredients" ? "What do you have?" : "How should it taste and feel?") + '</span>' +
      '<textarea id="have" maxlength="1500">' + esc(asked) + "</textarea></label>" +
      '<div class="row" style="margin-top:0.8rem"><button class="btn" type="submit"' + (busy ? " disabled" : "") + ">" + (busy ? "Writing…" : "Write the recipes") + "</button></div>" +
      '<p class="status' + (bad ? " bad" : "") + '">' + esc(message) + "</p>";
  }
  function askPage() {
    return '<form class="page ask turned" id="ask"><div class="page-body">' + askInner() + "</div>" + nav() + "</form>";
  }
  function blankPage(text) {
    return pageShell('<p class="folio"> </p><h2>' + esc(text) + "</h2>", " endpaper");
  }
  function leafAt(index, lazy) {
    if (index < 0 || index >= pageCount()) return blankPage(results.length ? "That’s the end of this batch." : "Recipes will open on this page.");
    if (index === 0) return askPage();
    return recipePage(results[index - 1], index - 1, lazy);
  }
  function nav() {
    var prevDisabled = !open && page === 0 ? " disabled" : "";
    var nextDisabled = atEnd() ? " disabled" : "";
    return '<div class="nav-pages"><button type="button" class="text-btn prev-page"' + prevDisabled + '>Previous</button><button type="button" class="text-btn next-page"' + nextDisabled + ">Next</button></div>";
  }
  function cover() {
    return '<button type="button" class="cover" id="open-book"><span class="rule"></span><p>A private cookbook</p><h1>The Kitchen Book</h1><p class="by">Warren Daisey</p></button>';
  }
  function hookImages(root) {
    Array.prototype.forEach.call(root.querySelectorAll("img"), function (img) {
      img.addEventListener("error", function () {
        var ph = document.createElement("div");
        ph.className = "ph";
        ph.textContent = "Photo didn’t load";
        img.replaceWith(ph);
      });
    });
  }
  function render() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    var spread = wide() && open;
    if (spread && page % 2) page -= 1;
    var inner = open
      ? (spread
        ? '<div class="leaf">' + leafAt(page, false) + '</div><div class="leaf">' + leafAt(page + 1, true) + "</div>"
        : leafAt(page, false))
      : cover();
    mount.innerHTML = '<div class="book-wrap"><div class="book' + (spread ? " is-open" : "") + '" id="book"><div class="spread' + (spread ? " open" : "") + '">' +
      inner + '</div><button type="button" class="text-btn book-lock" id="lock">Lock</button></div></div>';
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    var book = document.getElementById("book");
    book.addEventListener("touchstart", function (event) {
      touchX = event.changedTouches[0].clientX;
      touchY = event.changedTouches[0].clientY;
    }, { passive: true });
    book.addEventListener("touchend", function (event) {
      var dx = event.changedTouches[0].clientX - touchX;
      var dy = event.changedTouches[0].clientY - touchY;
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      if (!open && dx < 0) { open = true; page = 0; save(); render(); return; }
      if (!open) return;
      turn(dx < 0 ? 1 : -1);
    });
    var opener = document.getElementById("open-book");
    if (opener) opener.addEventListener("click", function () { open = true; page = 0; save(); render(); });
    var prevs = mount.querySelectorAll(".prev-page");
    var nexts = mount.querySelectorAll(".next-page");
    Array.prototype.forEach.call(prevs, function (prev) {
      prev.addEventListener("click", function () {
        if (page === 0) { open = false; save(); render(); }
        else turn(-1);
      });
    });
    Array.prototype.forEach.call(nexts, function (next) {
      next.addEventListener("click", function () { turn(1); });
    });
    mount.querySelectorAll("[data-mode]").forEach(function (node) {
      node.addEventListener("click", function () {
        mode = node.dataset.mode;
        var field = document.getElementById("have");
        if (field) asked = field.value;
        save();
        render();
      });
    });
    var form = document.getElementById("ask");
    if (form) form.addEventListener("submit", function (event) { event.preventDefault(); suggest(); });
    hookImages(mount);
    save();
  }
  function packRecipe(recipe) {
    var copy = {};
    Object.keys(recipe || {}).forEach(function (key) { copy[key] = recipe[key]; });
    if (copy.image && copy.image.url && String(copy.image.url).indexOf("data:") === 0) copy.image = null;
    return copy;
  }
  function save() {
    try {
      sessionStorage.setItem(STORE, JSON.stringify({
        mode: mode, asked: asked, open: open, page: page,
        results: results.map(packRecipe)
      }));
    } catch (e) { /* quota; the page still holds this batch in memory */ }
  }
  function restore() {
    try {
      var saved = JSON.parse(sessionStorage.getItem(STORE) || "null");
      if (!saved || !Array.isArray(saved.results)) return;
      mode = saved.mode === "describe" ? "describe" : "ingredients";
      asked = typeof saved.asked === "string" ? saved.asked : "";
      results = saved.results;
      open = !!saved.open;
      page = Math.max(0, Math.min(pageCount() - 1, Number(saved.page) || 0));
    } catch (e) { /* ignore a broken cache */ }
  }
  function suggest() {
    var text = document.getElementById("have").value.trim();
    asked = text;
    if (text.length < 3) { message = "Add a little more detail first."; bad = true; render(); return; }
    busy = true; bad = false; message = "The book is being written…"; render();
    WdApi.request("recipes", "/api/recipes", { method: "POST", body: { mode: mode, text: text } }).then(function (res) {
      busy = false;
      if (!res.ok) { message = (res.json && res.json.error) || "The recipe worker isn’t ready yet."; bad = true; render(); return; }
      results = Array.isArray(res.json.recipes) ? res.json.recipes : [];
      message = results.length ? "" : "Nothing usable came back.";
      bad = !results.length;
      page = results.length ? (wide() ? 0 : 1) : 0;
      render();
    }, function () {
      busy = false;
      message = "The recipe worker isn’t reachable yet.";
      bad = true;
      render();
    });
  }
  function preview() {
    var host = location.hostname;
    return (host === "localhost" || host === "127.0.0.1") && new URLSearchParams(location.search).get("preview") === "1";
  }
  function boot() {
    if (preview()) {
      asked = "chicken thighs, rice, lime";
      results = [{
        title: "Crispy lime chicken",
        summary: "A preview page. The real book still asks for the key.",
        cuisine: "Weeknight", minutes: 35, servings: 2,
        ingredients: [
          { name: "chicken thighs", amount: "400 g", from_list: true },
          { name: "rice", amount: "150 g", from_list: true },
          { name: "lime", amount: "1", from_list: true },
          { name: "oil", amount: "1 tbsp", from_list: false }
        ],
        steps: ["Heat the oil until it shimmers.", "Cook the chicken until the skin is crisp.", "Serve over the rice with the lime."]
      }, {
        title: "Lime rice with crisp chicken",
        summary: "The facing page, for the open book.",
        cuisine: "Weeknight", minutes: 30, servings: 2,
        ingredients: [
          { name: "rice", amount: "180 g", from_list: true },
          { name: "chicken thighs", amount: "2", from_list: true },
          { name: "lime", amount: "1", from_list: true }
        ],
        steps: ["Simmer the rice.", "Brown the chicken.", "Finish with lime."]
      }];
      render();
      return;
    }
    restore();
    WdGate.open({
      title: "Recipes",
      kicker: "private",
      onReady: function (ctx) { WdApi.setSecret(ctx.secret); render(); }
    });
  }
  boot();
})();
