/* Drive and walk times use the public OSRM demo. Train, transit, and plane
   are distance estimates, and a failed route falls back to the same estimate. */
(function (global) {
  var MODES = ["walk", "car", "transit", "train", "plane"];

  function suggest(km) {
    if (km < 1.5) return "walk";
    if (km < 20) return "transit";
    if (km < 50) return "car";
    if (km < 600) return "train";
    return "plane";
  }

  function heuristic(km, mode) {
    var speed = { walk: 4.8, car: 42, transit: 22, train: 110, plane: 750 }[mode] || 40;
    var minutes = Math.round((km / speed) * 60);
    if (mode === "plane") minutes += 150;
    if (mode === "train") minutes += 30;
    if (mode === "transit") minutes += 8;
    return Math.max(1, minutes);
  }

  function osrm(a, b, mode) {
    if (mode !== "walk" && mode !== "car") return Promise.resolve(null);
    var profile = mode === "walk" ? "foot" : "driving";
    var url = "https://router.project-osrm.org/route/v1/" + profile + "/" +
      a.lon + "," + a.lat + ";" + b.lon + "," + b.lat + "?overview=false";
    return fetch(url).then(function (res) {
      return res.ok ? res.json() : null;
    }).then(function (json) {
      var seconds = json && json.routes && json.routes[0] && json.routes[0].duration;
      return seconds ? Math.max(1, Math.round(seconds / 60)) : null;
    }, function () { return null; });
  }

  function leg(a, b, mode) {
    var distance = global.TravelGeo.haversine(a, b);
    var chosen = MODES.indexOf(mode) >= 0 ? mode : suggest(distance);
    var routed = chosen === "walk" || chosen === "car";
    return osrm(a, b, chosen).then(function (minutes) {
      if (minutes) return { mode: chosen, minutes: minutes, km: Math.round(distance * 10) / 10, estimate: false, fallback: false };
      return { mode: chosen, minutes: heuristic(distance, chosen), km: Math.round(distance * 10) / 10, estimate: true, fallback: routed };
    });
  }

  global.TravelRoute = { modes: MODES, suggest: suggest, heuristic: heuristic, leg: leg };
})(window);
