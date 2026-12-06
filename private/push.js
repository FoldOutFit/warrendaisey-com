/* Home Screen Web Push. Permission is requested only from a button click. */
(function (global) {
  function bytes(value) {
    var padded = value.replace(/-/g, "+").replace(/_/g, "/");
    var bin = atob(padded);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  function ios() {
    var ua = navigator.userAgent || "";
    return /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  function standalone() {
    return !!(navigator.standalone || (global.matchMedia && matchMedia("(display-mode: standalone)").matches));
  }
  function readyNote() {
    if (!("Notification" in global) || !("PushManager" in global) || !("serviceWorker" in navigator)) {
      return "This browser can’t show push notifications.";
    }
    if (ios() && !standalone()) {
      return "On iPhone, add this app to the Home Screen first. Notifications only work from that icon (iOS 16.4 or later).";
    }
    return "";
  }
  function toggle(service, prefs) {
    var blocked = readyNote();
    if (blocked) return Promise.reject(new Error(blocked));
    return Notification.requestPermission().then(function (permission) {
      if (permission !== "granted") throw new Error("Notifications stay off until you allow them.");
      return navigator.serviceWorker.ready;
    }).then(function (reg) {
      return global.WdApi.request(service, "/api/push/key").then(function (res) {
        if (!res.ok || !res.json || !res.json.publicKey) {
          throw new Error((res.json && res.json.error) || "Notifications aren’t set up on the worker yet.");
        }
        return reg.pushManager.getSubscription().then(function (existing) {
          if (existing) return existing;
          return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(res.json.publicKey) });
        });
      });
    }).then(function (sub) {
      var json = sub.toJSON();
      return global.WdApi.request(service, "/api/push", {
        method: "POST",
        body: { subscription: json, prefs: prefs || { enabled: true } }
      }).then(function (res) {
        if (!res.ok) throw new Error((res.json && res.json.error) || "Couldn’t save this device.");
        return true;
      });
    });
  }
  function disable(service) {
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription();
    }).then(function (sub) {
      var endpoint = sub ? sub.endpoint : "";
      var done = sub ? sub.unsubscribe() : Promise.resolve();
      return done.then(function () {
        return global.WdApi.request(service, "/api/push", { method: "DELETE", body: { endpoint: endpoint } });
      });
    }).then(function () { return false; });
  }
  global.WdPush = { toggle: toggle, disable: disable, readyNote: readyNote, standalone: standalone };
})(window);
