/* Offline shell cache for /nfc/. Never caches encrypted briefings or worker API calls. */
const CACHE = "wd-nfc-shell-v13";
const ASSETS = [
  "/nfc/",
  "/nfc/index.html",
  "/nfc/app.css?v=7",
  "/nfc/app.js?v=12",
  "/nfc/qr.js?v=1",
  "/nfc/favicon.svg",
  "/nfc/apple-touch-icon.png",
  "/nfc/icon-192.png",
  "/nfc/icon-512.png",
  "/nfc/manifest.webmanifest"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(ASSETS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf("wd-nfc-shell-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/nfc/") !== 0) return;
  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match("/nfc/index.html"); });
    })
  );
});
