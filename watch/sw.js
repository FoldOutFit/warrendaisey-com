var CACHE = "wd-watch-v20";
var SHELL = [
  "/watch/",
  "/watch/index.html",
  "/watch/app.css?v=16",
  "/watch/app.js?v=15",
  "/watch/favicon.svg",
  "/watch/favicon.ico",
  "/watch/apple-touch-icon.png",
  "/watch/icon-192.png",
  "/watch/icon-512.png",
  "/watch/icon-maskable-512.png",
  "/watch/manifest.webmanifest",
  "/private/theme.css?v=3",
  "/private/gate.css?v=3",
  "/private/gate.js?v=3",
  "/private/api.js?v=2",
  "/private/push.js?v=1",
  "/private/pwa.js?v=3",
  "/assistant/crypto.js?v=2"
];
var STATIC = /\.(?:css|js|png|svg|ico|webmanifest)$/;
self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("wd-watch-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/assistant/") === 0 && url.pathname !== "/assistant/crypto.js") return;
  if (/\/sw\.js$/.test(url.pathname)) return;
  var shell = url.pathname.indexOf("/watch/") === 0 || SHELL.indexOf(url.pathname + url.search) !== -1 || SHELL.indexOf(url.pathname) !== -1;
  if (!shell && !STATIC.test(url.pathname)) return;
  event.respondWith(caches.open(CACHE).then(function (cache) {
    return fetch(req).then(function (res) { if (res && res.ok) cache.put(req, res.clone()); return res; })
      .catch(function () {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          if (req.mode === "navigate") return cache.match("/watch/");
          return new Response("Offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
        });
      });
  }));
});
self.addEventListener("push", function (event) {
  var msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch (e) { msg = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(msg.title || "Watchlist", {
    body: msg.body || "",
    tag: msg.tag || "watch",
    icon: "/watch/icon-192.png",
    badge: "/watch/icon-192.png",
    data: { url: msg.url || "/watch/" }
  }));
});
self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || "/watch/";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf("/watch/") >= 0 && "focus" in c) {
        if (c.navigate) c.navigate(target).catch(function () {});
        return c.focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});
