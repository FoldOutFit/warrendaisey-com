var CACHE = "wd-cad-v1";
var SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./gate.js",
  "./gallery.js",
  "./manifest.webmanifest",
  "/private/gate.css",
  "/private/gate.js",
  "/assistant/crypto.js",
  "/assets/icons/cad-180.png",
  "/assets/icons/cad-192.png",
  "/assets/icons/cad-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(SHELL);
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) {
      return key.indexOf("wd-cad-") === 0 && key !== CACHE;
    }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/assistant/data.enc") === 0) return;
  if (/models\.enc\.json$/.test(url.pathname)) return;
  if (/\/sw\.js$/.test(url.pathname)) return;
  if (/\.stl$/i.test(url.pathname)) return;
  var shell = url.pathname.indexOf("/CAD/") === 0 || SHELL.some(function (path) {
    return path.charAt(0) === "/" && url.pathname === path;
  });
  if (!shell) return;
  event.respondWith(caches.open(CACHE).then(function (cache) {
    function fallback() {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") {
          return cache.match("./index.html").then(function (page) {
            if (page) return page;
            return new Response("<!doctype html><meta charset=utf-8><title>CAD</title><p>CAD is offline. Reconnect, then open it again.</p>", {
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
      return fallback().then(function (hit) { return hit || res; });
    }).catch(fallback);
  }));
});
