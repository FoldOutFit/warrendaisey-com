var CACHE = "wd-recipes-v37";
var SHELL = [
  "./",
  "./index.html",
  "./app.css",
  "./app.js",
  "./page-curl.css",
  "./page-curl.js",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "/private/theme.css",
  "/private/gate.css",
  "/private/app.css",
  "/private/gate.js",
  "/private/api.js",
  "/private/pwa.js",
  "/assistant/crypto.js"
];

function cacheable(url) {
  if (url.pathname.indexOf("/recipes/") === 0) return !/\/sw\.js$/.test(url.pathname);
  return SHELL.some(function (path) {
    return path.charAt(0) === "/" && url.pathname === path;
  });
}

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(SHELL);
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) {
      return key.indexOf("wd-recipes-") === 0 && key !== CACHE;
    }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/api/") === 0) return;
  if (!cacheable(url)) return;
  event.respondWith(caches.open(CACHE).then(function (cache) {
    function shell() {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") {
          return cache.match("./index.html").then(function (page) {
            if (page) return page;
            return new Response("<!doctype html><meta charset=utf-8><title>Cookbook</title><p>The cookbook is offline. Reconnect, then open it again.</p>", {
              status: 200,
              headers: { "Content-Type": "text/html; charset=utf-8" }
            });
          });
        }
        return new Response("Offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
      });
    }
    return fetch(req).then(function (res) {
      if (res && res.ok) {
        cache.put(req, res.clone());
        return res;
      }
      return shell().then(function (hit) { return hit || res; });
    }).catch(shell);
  }));
});
