/* Calls the private workers with a bearer token that is the SHA-256 of the
   same passphrase that unlocks the daily assistant. The raw passphrase is
   not put on the wire. */
(function (global) {
  var ENDPOINTS = {
    calendar: "https://wd-calendar.wtdaisey.workers.dev",
    recipes: "https://wd-recipes.wtdaisey.workers.dev",
    news: "https://wd-ai-news.wtdaisey.workers.dev",
    jarvis: "https://wd-jarvis.wtdaisey.workers.dev"
  };
  var secret = "";
  var tokenPromise = null;

  function setSecret(value) {
    secret = typeof value === "string" ? value : "";
    tokenPromise = null;
  }

  function currentSecret() {
    if (secret) return secret;
    try {
      if (global.AssistantCrypto) secret = global.AssistantCrypto.readDevice() || "";
    } catch (e) { secret = ""; }
    return secret;
  }

  function token() {
    var value = currentSecret();
    if (!value) return Promise.resolve("");
    if (!tokenPromise) {
      var bytes = new TextEncoder().encode(value);
      tokenPromise = crypto.subtle.digest("SHA-256", bytes).then(function (buf) {
        var view = new Uint8Array(buf);
        var hex = "";
        for (var i = 0; i < view.length; i++) {
          var part = view[i].toString(16);
          hex += part.length === 1 ? "0" + part : part;
        }
        return hex;
      });
    }
    return tokenPromise;
  }

  function request(service, path, options) {
    options = options || {};
    var base = ENDPOINTS[service];
    if (!base) return Promise.reject(new Error("Unknown service."));
    return token().then(function (bearer) {
      var headers = { Accept: "application/json" };
      if (options.headers) {
        Object.keys(options.headers).forEach(function (key) { headers[key] = options.headers[key]; });
      }
      if (bearer) headers.Authorization = "Bearer " + bearer;
      var body;
      if (options.body != null) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(options.body);
      }
      return fetch(base + path, {
        method: options.method || "GET",
        headers: headers,
        body: body,
        mode: "cors",
        credentials: "omit",
        cache: "no-store"
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          return { ok: res.ok, status: res.status, json: json };
        });
      });
    });
  }

  global.WdApi = { request: request, setSecret: setSecret, ENDPOINTS: ENDPOINTS };
})(window);
