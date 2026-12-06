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
      var have = item.name.toLowerCase();
      return have.indexOf(needle) !== -1 || needle.indexOf(have) !== -1;
    })[0];
    return hit && hit.amount ? hit.amount : "";
  }
  function safeImage(image) {
    if (!image || typeof image.url !== "string") return null;
    if (image.source === "workers-ai" && image.url.indexOf("data:image/") === 0) return image;
    if (/^https:\/\//.test(image.url)) return image;
    return null;
  }
  function pages() { return 1 + results.length; }
  function turn(dir) {
    var next = Math.max(0, Math.min(pages() - 1, page + dir));
    if (next === page) return;
    page = next;
    render();
  }
  function recipePage(recipe, index) {
    var image = safeImage(recipe.image);
    var photo = image ? '<img src="' + esc(image.url) + '" alt="">' : '<div class="ph">No plate photo this time</div>';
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
    var steps = '<div class="steps"><h3>Method</h3><ol>' + (recipe.steps || []).map(function (step) { return "<li>" + esc(step) + "</li>"; }).join("") + "</ol></div>";
    var credit = image ? '<p class="credit">Photo: ' + esc(image.credit || image.source) + (image.license ? " · " + esc(image.license) : "") + "</p>" : "";
    return '<article class="page turned"><p class="folio">Page ' + (index + 2) + '</p><h2>' + esc(recipe.title) + '</h2><p class="meta">' + esc(bits.join(" · ")) + "</p>" +
      photo + (recipe.summary ? "<p>" + esc(recipe.summary) + "</p>" : "") + amounts + also + steps + credit + nav() + "</article>";
  }
  function askPage() {
    return '<form class="page ask turned" id="ask"><p class="folio">Contents</p><h2>What shall we cook?</h2>' +
      '<div class="seg" role="tablist">' +
      '<button type="button" data-mode="ingredients" aria-pressed="' + (mode === "ingredients" ? "true" : "false") + '">Ingredients</button>' +
      '<button type="button" data-mode="describe" aria-pressed="' + (mode === "describe" ? "true" : "false") + '">Taste and texture</button></div>' +
      '<label class="stack"><span>' + (mode === "ingredients" ? "What do you have?" : "How should it taste and feel?") + '</span>' +
      '<textarea id="have" maxlength="1500">' + esc(asked) + "</textarea></label>" +
      '<div class="row" style="margin-top:0.8rem"><button class="btn" type="submit"' + (busy ? " disabled" : "") + ">" + (busy ? "Writing…" : "Write the recipes") + "</button></div>" +
      '<p class="status' + (bad ? " bad" : "") + '">' + esc(message) + "</p>" + nav() + "</form>";
  }
  function nav() {
    return '<div class="nav-pages"><button type="button" class="text-btn" id="prev-page">Previous</button><button type="button" class="text-btn" id="next-page">Next</button></div>';
  }
  function cover() {
    return '<button type="button" class="cover" id="open-book"><span class="rule"></span><p>A private cookbook</p><h1>The Kitchen Book</h1><p class="by">Warren Daisey</p></button>';
  }
  function render() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    var inner = open ? (page === 0 ? askPage() : recipePage(results[page - 1], page - 1)) : cover();
    mount.innerHTML = '<div class="book-wrap"><div class="book" id="book">' +
      '<div class="top" style="position:absolute;right:0.4rem;top:0.4rem;z-index:2"><button type="button" class="text-btn" id="lock">Lock</button></div>' +
      inner + "</div></div>";
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    var book = document.getElementById("book");
    book.addEventListener("touchstart", function (event) { touchX = event.changedTouches[0].clientX; }, { passive: true });
    book.addEventListener("touchend", function (event) {
      var dx = event.changedTouches[0].clientX - touchX;
      if (!open && dx < -40) { open = true; page = 0; render(); return; }
      if (Math.abs(dx) < 40) return;
      if (!open) return;
      turn(dx < 0 ? 1 : -1);
    });
    var opener = document.getElementById("open-book");
    if (opener) opener.addEventListener("click", function () { open = true; page = 0; render(); });
    var prev = document.getElementById("prev-page");
    var next = document.getElementById("next-page");
    if (prev) prev.addEventListener("click", function () { if (page === 0) { open = false; render(); } else turn(-1); });
    if (next) next.addEventListener("click", function () { turn(1); });
    mount.querySelectorAll("[data-mode]").forEach(function (node) {
      node.addEventListener("click", function () {
        mode = node.dataset.mode;
        var field = document.getElementById("have");
        if (field) asked = field.value;
        render();
      });
    });
    var form = document.getElementById("ask");
    if (form) form.addEventListener("submit", function (event) { event.preventDefault(); suggest(); });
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
      if (results.length) page = 1;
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
      }];
      render();
      return;
    }
    WdGate.open({
      title: "Recipes",
      kicker: "private",
      onReady: function (ctx) { WdApi.setSecret(ctx.secret); render(); }
    });
  }
  boot();
})();
