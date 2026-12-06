/* Serve this file from wd-inbox at /mail-push-sw.js */
self.addEventListener("push", function (event) {
  var msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch (e) { msg = { body: "" }; }
  event.waitUntil(self.registration.showNotification(msg.title || "Mail", {
    body: msg.body || "New message",
    tag: "mail",
    data: { url: msg.url || "/" }
  }));
});
self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  event.waitUntil(self.clients.openWindow((event.notification.data && event.notification.data.url) || "/"));
});
