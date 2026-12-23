var CACHE = "wd-gifts-v1";
var SHELL = [
  "./",
  "./index.html",
  "./styles.css?v=2",
  "./gifts.css?v=3",
  "./gate.js?v=3",
  "./gifts.js?v=3",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "/private/gate.css",
  "/private/gate.js",
  "/assistant/crypto.js"
];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(SHELL);
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) {
      return key.indexOf("wd-gifts-") === 0 && key !== CACHE;
    }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/assistant/data.enc") === 0) return;
  if (/gifts\.enc\.json$/.test(url.pathname)) return;
  if (/\/sw\.js$/.test(url.pathname)) return;
  var shell = url.pathname.indexOf("/gifts/") === 0 || SHELL.some(function (path) {
    return path.charAt(0) === "/" && url.pathname === path;
  });
  if (!shell) return;
  event.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      if (req.mode === "navigate") return caches.match("./index.html");
      return new Response("Offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
    });
  }));
});
