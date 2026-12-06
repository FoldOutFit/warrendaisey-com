/* Paste into the unlocked wd-inbox page. Do not restyle the inbox.
   Call setupMailPush(bearerHex) once, after the key is accepted.
   bearerHex is the same SHA-256 the other apps send as Authorization. */
(function () {
  var BASE = "https://wd-mail-push.wtdaisey.workers.dev";
  function bytes(value) {
    var padded = value.replace(/-/g, "+").replace(/_/g, "/");
    var bin = atob(padded);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  window.setupMailPush = function (bearerHex) {
    if (document.getElementById("wd-mail-push")) return;
    var bar = document.createElement("div");
    bar.id = "wd-mail-push";
    bar.style.cssText = "display:flex;gap:8px;padding:8px 12px;font:14px system-ui";
    var on = document.createElement("button");
    on.type = "button";
    on.textContent = "Mail notifications on";
    var off = document.createElement("button");
    off.type = "button";
    off.textContent = "Off";
    bar.append(on, off);
    document.body.prepend(bar);
    function auth(path, options) {
      options = options || {};
      options.headers = Object.assign({ Authorization: "Bearer " + bearerHex, "Content-Type": "application/json" }, options.headers || {});
      return fetch(BASE + path, options);
    }
    on.addEventListener("click", function () {
      Notification.requestPermission().then(function (permission) {
        if (permission !== "granted") return;
        return navigator.serviceWorker.register("/mail-push-sw.js").then(function () {
          return navigator.serviceWorker.ready;
        }).then(function (reg) {
          return auth("/api/push/key").then(function (res) { return res.json(); }).then(function (data) {
            return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(data.publicKey) });
          }).then(function (sub) {
            return auth("/api/push", { method: "POST", body: JSON.stringify({ subscription: sub.toJSON() }) });
          });
        });
      });
    });
    off.addEventListener("click", function () {
      navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
        var endpoint = sub ? sub.endpoint : "";
        if (sub) sub.unsubscribe();
        return auth("/api/push", { method: "DELETE", body: JSON.stringify({ endpoint: endpoint }) });
      });
    });
  };
})();
