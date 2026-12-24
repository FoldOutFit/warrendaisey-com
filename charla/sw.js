var CACHE = "wd-charla-v4";
var SHELL = ["./", "./index.html", "./app.css?v=4", "./app.js?v=3", "./evaluate.js?v=1", "./content.js?v=1", "./manifest.webmanifest", "/assets/icons/charla.svg", "/assets/icons/charla-180.png", "/assets/icons/charla-192.png", "/assets/icons/charla-512.png", "/styles.css", "/pages.css", "/script.js"];
self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key.indexOf("wd-charla-") === 0 && key !== CACHE; }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var inScope = url.pathname.indexOf("/charla/") === 0 || url.pathname === "/styles.css" || url.pathname === "/pages.css" || url.pathname === "/script.js" || url.pathname.indexOf("/assets/icons/charla") === 0;
  if (!inScope || /\/sw\.js$/.test(url.pathname)) return;
  event.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (cache) { cache.put(req, copy); }); }
    return res;
  }).catch(function () { return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || caches.match("./index.html"); }); }));
});
