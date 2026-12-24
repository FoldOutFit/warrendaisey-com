const CACHE = "wd-money-v16";
const SHELL = [
  "/money/",
  "/money/index.html",
  "/money/app.css?v=15",
  "/money/app.js?v=8",
  "/money/favicon.svg",
  "/money/favicon.ico",
  "/money/apple-touch-icon.png",
  "/money/icon-192.png",
  "/money/icon-512.png",
  "/money/icon-maskable-512.png",
  "/money/manifest.webmanifest"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.indexOf("wd-money-") === 0 && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith("/money/")) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match("/money/")))
  );
});
