(function () {
  var ua = navigator.userAgent || "";
  var ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var standalone = !!(navigator.standalone || (window.matchMedia && (
    matchMedia("(display-mode: standalone)").matches ||
    matchMedia("(display-mode: fullscreen)").matches
  )));
  var el = document.documentElement;
  if (ios) el.classList.add("ios");
  if (standalone) el.classList.add("standalone");
  if ("serviceWorker" in navigator) {
    var sw = document.querySelector('link[rel="manifest"]');
    var version = el.getAttribute("data-sw") || "10";
    if (sw) navigator.serviceWorker.register("sw.js?v=" + encodeURIComponent(version)).catch(function () {});
  }
})();
