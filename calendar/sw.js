var CACHE = "wd-calendar-v36";
var SHELL = [
  "./",
  "./index.html",
  "./app.css?v=30",
  "./app.js?v=23",
  "./layout.js?v=4",
  "./parity.js?v=6",
  "./quick.js?v=2",
  "./journal.js?v=3",
  "./journal/fonts/caveat.woff2",
  "./journal/fonts/patrick-hand.woff2",
  "./journal/places/index.json?v=2",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./favicon.ico",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "/private/theme.css",
  "/private/gate.css",
  "/private/app.css",
  "/private/gate.js",
  "/private/api.js",
  "/private/pwa.js",
  "/private/push.js"
];
var STATIC = /\.(?:css|js|png|svg|ico|webmanifest)$/;

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(SHELL);
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) {
      return key.indexOf("wd-calendar-") === 0 && key !== CACHE;
    }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/assistant/") === 0) return;
  if (/\/sw\.js$/.test(url.pathname)) return;
  var shell = url.pathname.indexOf("/calendar/") === 0 || SHELL.some(function (path) {
    return path.charAt(0) === "/" && url.pathname === path;
  });
  if (!shell && !STATIC.test(url.pathname)) return;
  event.respondWith(caches.open(CACHE).then(function (cache) {
    function fallback() {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") {
          return cache.match("./index.html").then(function (page) {
            if (page) return page;
            return new Response("<!doctype html><meta charset=utf-8><title>Calendar</title><p>Calendar is offline. Reconnect, then open it again.</p>", {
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
self.addEventListener("push", function (event) {
  var msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch (e) { msg = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(msg.title || "Calendar", {
    body: msg.body || "",
    tag: msg.tag || "calendar",
    data: { url: msg.url || "/calendar/" }
  }));
});
self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || "/calendar/";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clients) {
    for (var i = 0; i < clients.length; i++) {
      if (clients[i].url.indexOf("/calendar/") !== -1 && clients[i].focus) return clients[i].focus();
    }
    return self.clients.openWindow(url);
  }));
});
