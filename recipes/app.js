(function () {
  var mode = "ingredients";
  var busy = false;
  var message = "";
  var bad = false;
  var results = [];
  var asked = "";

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
  function card(recipe) {
    var image = safeImage(recipe.image);
    var photo = image
      ? '<img src="' + esc(image.url) + '" alt="' + esc(recipe.title) + '">'
      : '<div class="ph">No photo this time</div>';
    var bits = [];
    if (recipe.cuisine) bits.push(recipe.cuisine);
    if (recipe.minutes) bits.push(recipe.minutes + " min");
    if (recipe.servings) bits.push("Serves " + recipe.servings);
    var amounts = "";
    if (mode === "ingredients") {
      var rows = listed(asked).map(function (name) {
        var amount = matchAmount(recipe, name);
        return "<li><b>" + esc(name) + "</b> — " + (amount ? esc(amount) : '<span class="missing">No amount came back</span>') + "</li>";
      }).join("");
      amounts = '<div class="amounts"><h3>From what you listed</h3><ul>' + rows + "</ul></div>";
    }
    var also = (recipe.ingredients || []).filter(function (item) { return mode !== "ingredients" || !item.from_list; });
    var alsoHtml = also.length
      ? '<div class="also"><h3>' + (mode === "ingredients" ? "Also uses" : "Ingredients") + "</h3><ul>" +
        also.map(function (item) { return "<li>" + esc(item.amount ? item.amount + " " + item.name : item.name) + "</li>"; }).join("") +
        "</ul></div>"
      : "";
    var steps = '<div class="steps"><h3>Steps</h3><ol>' +
      (recipe.steps || []).map(function (step) { return "<li>" + esc(step) + "</li>"; }).join("") + "</ol></div>";
    var credit = "";
    if (image) {
      var label = image.credit || image.source;
      credit = '<p class="credit">Photo: ' + (image.page ? '<a href="' + esc(image.page) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + "</a>" : esc(label)) +
        (image.license ? " · " + esc(image.license) : "") + "</p>";
    }
    return '<article class="card recipe">' + photo + '<div class="body"><h2>' + esc(recipe.title) + "</h2>" +
      '<p class="meta">' + esc(bits.join(" · ")) + "</p>" +
      (recipe.summary ? "<p>" + esc(recipe.summary) + "</p>" : "") +
      amounts + alsoHtml + steps + credit + "</div></article>";
  }
  function render() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    var value = asked;
    var existing = document.getElementById("have");
    if (existing) value = existing.value;
    mount.innerHTML =
      '<div class="app"><header class="top"><div><h1>Recipes</h1><p>Free suggestions from what you have, or the meal you want</p></div>' +
      '<button type="button" class="text-btn" id="lock">Lock</button></header>' +
      '<div class="seg" role="tablist">' +
      '<button type="button" data-mode="ingredients" aria-pressed="' + (mode === "ingredients" ? "true" : "false") + '">Ingredients</button>' +
      '<button type="button" data-mode="describe" aria-pressed="' + (mode === "describe" ? "true" : "false") + '">Describe it</button></div>' +
      '<form class="composer" id="ask"><label class="stack"><span>' +
      (mode === "ingredients" ? "What do you have?" : "What do you want it to be like?") +
      '</span><textarea id="have" name="text" maxlength="1500" placeholder="' +
      (mode === "ingredients" ? "chicken thighs, rice, lime, garlic" : "crispy, savory, spicy, weeknight") +
      '">' + esc(value) + '</textarea></label>' +
      '<div class="row" style="margin-top:12px"><button class="btn" type="submit"' + (busy ? " disabled" : "") + '>' +
      (busy ? "Thinking…" : "Suggest recipes") + "</button></div></form>" +
      '<p class="status' + (bad ? " bad" : "") + '" role="status">' + esc(message) + "</p>" +
      '<div class="recipes">' + results.map(card).join("") + "</div></div>";
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    mount.querySelectorAll("[data-mode]").forEach(function (node) {
      node.addEventListener("click", function () {
        if (mode !== node.dataset.mode) {
          mode = node.dataset.mode;
          results = [];
          message = "";
          bad = false;
        }
        render();
      });
    });
    document.getElementById("ask").addEventListener("submit", function (event) {
      event.preventDefault();
      suggest();
    });
  }
  function suggest() {
    var text = document.getElementById("have").value.trim();
    asked = text;
    if (text.length < 3) {
      message = "Add a little more detail first.";
      bad = true;
      render();
      return;
    }
    busy = true;
    bad = false;
    message = "Writing a few recipes…";
    results = [];
    render();
    WdApi.request("recipes", "/api/recipes", { method: "POST", body: { mode: mode, text: text } }).then(function (res) {
      busy = false;
      if (!res.ok) {
        message = (res.json && res.json.error) || "The recipe worker isn’t ready yet.";
        bad = true;
        render();
        return;
      }
      results = Array.isArray(res.json.recipes) ? res.json.recipes : [];
      message = results.length ? results.length + " ideas. Amounts are for what you listed." : "Nothing usable came back. Try a shorter note.";
      bad = !results.length;
      render();
    }, function () {
      busy = false;
      message = "The recipe worker isn’t reachable yet. Deploy notes are in workers/README.md.";
      bad = true;
      render();
    });
  }
  function preview() {
    var host = location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return false;
    return new URLSearchParams(location.search).get("preview") === "1";
  }
  function boot() {
    if (preview()) {
      asked = "chicken thighs, rice, lime";
      results = [{
        title: "Crispy lime chicken",
        summary: "Preview card. The real page still asks for the key.",
        cuisine: "Weeknight",
        minutes: 35,
        servings: 2,
        ingredients: [
          { name: "chicken thighs", amount: "400 g", from_list: true },
          { name: "rice", amount: "150 g", from_list: true },
          { name: "lime", amount: "1", from_list: true },
          { name: "oil", amount: "1 tbsp", from_list: false }
        ],
        steps: ["Heat the oil.", "Cook the chicken until the skin is crisp.", "Serve over rice with lime."]
      }];
      message = "Preview on this computer.";
      render();
      return;
    }
    WdGate.open({
      title: "Recipes",
      kicker: "private",
      onReady: function (ctx) {
        WdApi.setSecret(ctx.secret);
        message = "On iPhone: Share, then Add to Home Screen.";
        render();
      }
    });
  }
  boot();
})();
