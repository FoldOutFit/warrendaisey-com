/* Caches the travel app shell only. Trip-swipe files under /travel/photos,
   /travel/deck.json, /travel/travel.js, and /travel/travel.css belong to
   /travelW and /travelS and are left on the network. */
var CACHE = "wd-travel-app-v16";
var APP = {
  "/travel/": true,
  "/travel/index.html": true,
  "/travel/app.css": true,
  "/travel/app.js": true,
  "/travel/vault.js": true,
  "/travel/parse.js": true,
  "/travel/geo.js": true,
  "/travel/stats.js": true,
  "/travel/recap.js": true,
  "/travel/space.js": true,
  "/travel/route.js": true,
  "/travel/photomatch.js": true,
  "/travel/vendor/exifr-lite.umd.js": true,
  "/travel/airports.json": true,
  "/travel/meta.js": true,
  "/travel/countries.geojson": true,
  "/travel/states.geojson": true,
  "/travel/manifest.webmanifest": true,
  "/travel/favicon.svg": true,
  "/travel/apple-touch-icon.png": true,
  "/travel/icon-192.png": true,
  "/travel/icon-512.png": true,
  "/travel/vendor/maplibre-gl.js": true,
  "/travel/vendor/maplibre-gl.css": true
};

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(Object.keys(APP));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key !== CACHE && key.indexOf("wd-travel-app-") === 0; }).map(function (key) {
      return caches.delete(key);
    }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (event) {
  var url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!APP[url.pathname]) return;
  event.respondWith(fetch(event.request).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
    return res;
  }).catch(function () {
    return caches.match(event.request, { ignoreSearch: true });
  }));
});
