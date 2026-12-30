/* Offline-friendly shell cache for /notes/. Only touches caches named wd-notes-*; never caches worker API calls. */
var CACHE = "wd-notes-v2";
var SHELL = [
  "/notes/",
  "/notes/index.html",
  "/notes/app.css?v=2",
  "/notes/app.js?v=1",
  "/notes/favicon.svg",
  "/notes/apple-touch-icon.png",
  "/notes/icon-192.png",
  "/notes/icon-512.png",
  "/notes/icon-maskable-512.png",
  "/notes/manifest.webmanifest",
  "/private/theme.css?v=3",
  "/private/gate.css?v=3",
  "/private/gate.js?v=3",
  "/private/api.js?v=2",
  "/private/pwa.js?v=3",
  "/assistant/crypto.js?v=2"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("wd-notes-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  var shell = url.pathname.indexOf("/notes/") === 0 || SHELL.indexOf(url.pathname + url.search) !== -1 || SHELL.indexOf(url.pathname) !== -1;
  if (!shell) return;
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy).catch(function () {}); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") return caches.match("/notes/");
        return new Response("Offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
      });
    })
  );
});
