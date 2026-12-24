/* Offline-friendly shell cache for /bujo/. Never caches encrypted briefings or worker API calls. */
var CACHE = "wd-bujo-v12";
var SHELL = [
  "/bujo/",
  "/bujo/index.html",
  "/bujo/app.css?v=10",
  "/bujo/app.js?v=11",
  "/bujo/favicon.svg",
  "/bujo/favicon.ico",
  "/bujo/apple-touch-icon.png",
  "/bujo/icon-192.png",
  "/bujo/icon-512.png",
  "/bujo/icon-maskable-512.png",
  "/bujo/manifest.webmanifest"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("wd-bujo-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.indexOf("/bujo/") !== 0) return;
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy).catch(function () {}); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match("/bujo/"); });
    })
  );
});
