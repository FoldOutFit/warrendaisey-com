/* Distances, flags, place names, and a one-request-a-second Nominatim queue.
   Browsers won’t let a page set User-Agent, so each lookup sends this site’s
   Referer (warrendaisey.com) and waits 1.1 seconds. Results are cached by the
   caller. Nothing else about a contact is sent. */
(function (global) {
  var EXTRA = {
    "usa": "US", "us": "US", "united states of america": "US", "u s a": "US", "u s": "US", "america": "US",
    "uk": "GB", "u k": "GB", "britain": "GB", "great britain": "GB", "england": "GB", "scotland": "GB", "wales": "GB",
    "uae": "AE", "u a e": "AE", "holland": "NL", "the netherlands": "NL",
    "korea": "KR", "south korea": "KR", "republic of korea": "KR",
    "russia": "RU", "czech republic": "CZ", "turkey": "TR", "turkiye": "TR",
    "ivory coast": "CI", "cote d ivoire": "CI", "cape verde": "CV",
    "vietnam": "VN", "viet nam": "VN", "laos": "LA", "syria": "SY",
    "bolivia": "BO", "venezuela": "VE", "iran": "IR", "moldova": "MD",
    "palestine": "PS", "vatican": "VA", "vatican city": "VA", "holy see": "VA",
    "tanzania": "TZ", "brunei": "BN", "micronesia": "FM",
    "dr congo": "CD", "democratic republic of the congo": "CD", "congo": "CG"
  };
  var queue = [];
  var pumping = false;
  var nextAt = 0;

  function meta() { return global.TravelMeta || { countries: [], states: [], worldCount: 195 }; }

  function norm(value) {
    return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function flag(iso) {
    var code = String(iso || "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return "";
    return String.fromCodePoint(code.charCodeAt(0) + 127397, code.charCodeAt(1) + 127397);
  }

  function haversine(a, b) {
    if (!a || !b || a.lat == null || b.lat == null) return 0;
    var r = 6371;
    var p1 = a.lat * Math.PI / 180;
    var p2 = b.lat * Math.PI / 180;
    var dp = (b.lat - a.lat) * Math.PI / 180;
    var dl = (b.lon - a.lon) * Math.PI / 180;
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function country(iso) {
    var code = String(iso || "").toUpperCase();
    var list = meta().countries;
    for (var i = 0; i < list.length; i++) if (list[i].iso === code) return list[i];
    return null;
  }

  function state(postal) {
    var code = String(postal || "").toUpperCase();
    var list = meta().states;
    for (var i = 0; i < list.length; i++) if (list[i].postal === code) return list[i];
    return null;
  }

  function matchCountry(input) {
    var q = norm(input);
    if (!q) return null;
    if (/^[a-z]{2}$/.test(q)) {
      var direct = country(q.toUpperCase());
      if (direct) return direct;
    }
    if (EXTRA[q]) return country(EXTRA[q]);
    var list = meta().countries;
    var hit = null;
    for (var i = 0; i < list.length; i++) {
      if (norm(list[i].name) === q) return list[i];
    }
    for (var j = 0; j < list.length; j++) {
      var name = norm(list[j].name);
      if (name.indexOf(q) === 0 || q.indexOf(name) === 0) {
        if (hit && hit.iso !== list[j].iso) return null;
        hit = list[j];
      }
    }
    return hit;
  }

  function matchState(input) {
    var q = norm(input);
    if (!q) return null;
    if (q.length === 2 || (q.length === 3 && q.charAt(1) === " ")) {
      var compact = q.replace(/ /g, "");
      var direct = state(compact.toUpperCase());
      if (direct) return direct;
    }
    var list = meta().states;
    for (var i = 0; i < list.length; i++) if (norm(list[i].name) === q) return list[i];
    return null;
  }

  function pump() {
    if (pumping || !queue.length) return;
    var wait = nextAt - Date.now();
    if (wait > 0) {
      setTimeout(pump, wait);
      return;
    }
    pumping = true;
    var job = queue.shift();
    var url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=" + encodeURIComponent(job.query);
    fetch(url, { headers: { Accept: "application/json" }, referrerPolicy: "origin" }).then(function (res) {
      if (res.status === 429 && !job.retried) {
        job.retried = true;
        queue.unshift(job);
        nextAt = Date.now() + 5000;
        return null;
      }
      if (!res.ok) throw new Error("Geocoder answered " + res.status);
      return res.json();
    }).then(function (rows) {
      if (!rows) return;
      var row = rows && rows[0];
      if (!row) { job.resolve(null); return; }
      var address = row.address || {};
      job.resolve({
        lat: Number(row.lat),
        lon: Number(row.lon),
        city: address.city || address.town || address.village || address.hamlet || address.municipality || row.name || "",
        admin: address.state || "",
        country: (address.country_code || "").toUpperCase(),
        label: row.display_name || ""
      });
    }).catch(function (err) {
      job.reject(err);
    }).then(function () {
      pumping = false;
      nextAt = Math.max(nextAt, Date.now() + 1100);
      pump();
    });
  }

  function search(query) {
    var q = String(query || "").trim();
    if (!q) return Promise.resolve(null);
    return new Promise(function (resolve, reject) {
      queue.push({ query: q, resolve: resolve, reject: reject, retried: false });
      pump();
    });
  }

  global.TravelGeo = {
    norm: norm,
    flag: flag,
    haversine: haversine,
    country: country,
    state: state,
    matchCountry: matchCountry,
    matchState: matchState,
    search: search
  };
})(window);
