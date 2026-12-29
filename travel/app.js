/* Private travel: four sections behind one unlock. Sample trips load only
   on localhost with ?preview=1 and are never saved. */
(function () {
  var EMPTY = { type: "FeatureCollection", features: [] };
  var SECTIONS = ["places", "contacts", "recap", "itinerary"];
  var TITLES = {
    places: ["Places", "Countries, states, and the days you’ve been away."],
    contacts: ["Contacts", "The people you know, pinned to where they are."],
    recap: ["Flight recap", "Every route from home, drawn across the globe."],
    itinerary: ["Itinerary", "Flights, stays, and the plan for each day."]
  };
  var view = "places";
  var keySecret = "";
  var PARSE_PATH = "/api/travel/parse";
  var SCAN_PATH = "/api/travel/scan";
  var STATE_PATH = "/api/travel/state";
  var placesStatus = "all";
  var placesQuery = "";
  var showArcs = (function () { try { return localStorage.getItem("wd-travel-arcs") !== "0"; } catch (e) { return true; } })();
  var sheetMode = "half";
  var syncTimer = 0;
  var syncError = "";
  var syncBusy = false;
  var importDraft = null;
  var importJob = null;
  var selectedTripId = "";
  var fitNext = false;
  var itinView = (function () { try { return localStorage.getItem("wd-travel-itin-view") || "calendar"; } catch (e) { return "calendar"; } })();
  if (["calendar", "places", "list", "map"].indexOf(itinView) < 0) itinView = "calendar";
  var thumbUrls = {};
  var thumbJobs = {};
  var fullUrl = "";
  var previewBlobs = {};
  var dragPid = "";
  var photoBusy = false;
  var calMode = "month";
  var calCursor = "";
  var focusDay = "";
  var sheetDirty = false;
  var routeToken = {};
  var locating = {};
  var state = null;
  var stats = null;
  var map = null;
  var recap = null;
  var vault = null;
  var vaultLocked = false;
  var previewMode = false;
  var ready = false;
  var saveTimer = 0;
  var toastTimer = 0;
  var countriesReady = false;
  var countryIds = [];
  var stateIds = [];
  var badgeMarkers = [];
  var clusterMarkers = [];
  var routeMarkers = [];
  var homeMarker = null;
  var placingId = "";
  var savedView = null;
  var locateJobs = 0;
  var pendingLocate = {};

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function pad(n) { return n < 10 ? "0" + n : String(n); }
  function isoToday(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }
  function blank() {
    return {
      v: 1,
      updatedAt: 0,
      home: { name: "Home", country: "US", admin: "", address: "", lat: 39.8283, lon: -98.5795 },
      contacts: [],
      trips: [],
      marks: { countries: {}, states: {}, cities: [] },
      geoCache: {},
      photos: [],
      period: "all",
      custom: { start: "", end: "" }
    };
  }
  function sample() {
    var data = blank();
    data.home = { name: "Garnet Valley", country: "US", admin: "PA", address: "", lat: 39.878409, lon: -75.470956 };
    function stop(city, country, admin, lat, lon, arrive, depart) {
      return { id: uid(), city: city, country: country, admin: admin || "", lat: lat, lon: lon, arrive: arrive, depart: depart };
    }
    data.contacts = [
      { id: "c1", name: "Ava Chen", org: "", phones: [], emails: [], address: { city: "Seattle", country: "USA", formatted: "Seattle" }, note: "", cityOverride: "Seattle", lat: 47.6062, lon: -122.3321, geoSource: "sample" },
      { id: "c2", name: "Omar Haddad", org: "", phones: [], emails: [], address: { city: "Marrakesh", country: "Morocco", formatted: "Marrakesh" }, note: "", cityOverride: "Marrakesh", lat: 31.6295, lon: -7.9811, geoSource: "sample" }
    ];
    data.trips = [
      { id: "lon", title: "London", start: "2024-03-12", end: "2024-03-18", stops: [stop("London", "GB", "", 51.5074, -0.1278, "2024-03-12", "2024-03-18")] },
      { id: "mar", title: "Marrakesh", start: "2024-11-02", end: "2024-11-09", stops: [
        stop("Marrakesh", "MA", "", 31.6295, -7.9811, "2024-11-02", "2024-11-05"),
        stop("Essaouira", "MA", "", 31.5085, -9.7595, "2024-11-06", "2024-11-09")
      ] },
      { id: "tyo", title: "Tokyo", start: "2025-04-04", end: "2025-04-12", stops: [stop("Tokyo", "JP", "", 35.6762, 139.6503, "2025-04-04", "2025-04-12")] },
      { id: "nyc", title: "New York", start: "2025-08-15", end: "2025-08-17", stops: [stop("New York", "US", "NY", 40.7128, -74.006, "2025-08-15", "2025-08-17")] },
      { id: "rom", title: "Rome", start: "2025-10-01", end: "2025-10-06", stops: [stop("Rome", "IT", "", 41.9028, 12.4964, "2025-10-01", "2025-10-06")] },
      { id: "mex", title: "Mexico City", start: "2026-01-20", end: "2026-01-24", stops: [stop("Mexico City", "MX", "", 19.4326, -99.1332, "2026-01-20", "2026-01-24")] },
      { id: "lis", title: "Lisbon", start: "2026-12-09", end: "2026-12-14", stops: [stop("Lisbon", "PT", "", 38.7223, -9.1393, "2026-12-09", "2026-12-14")], items: [
        { id: "lf", kind: "flight", title: "Charlotte to Lisbon", date: "2026-12-09", time: "18:40", endDate: "2026-12-10", endTime: "07:55", from: "CLT", to: "LIS", airline: "TAP", flightNo: "TP202", seat: "14A", confirmation: "ABC123" },
        { id: "lz", kind: "activity", title: "Museu Nacional do Azulejo", date: "2026-12-12", time: "10:00", endTime: "12:00", address: "R. Me. Deus 4, Lisbon", note: "Tiles, cafe in the cloister", lat: 38.7247, lon: -9.1137 },
        { id: "lc", kind: "activity", title: "Tea ceremony", date: "2026-12-12", time: "15:30", endTime: "16:30", address: "Casa do Chá, Lisbon", note: "Bring socks" },
        { id: "lb", kind: "flight", title: "Lisbon to Charlotte", date: "2026-12-14", time: "11:20", endTime: "15:35", from: "LIS", to: "CLT", airline: "TAP", flightNo: "TP201", seat: "22C", confirmation: "ABC123" },
        { id: "lh", kind: "stay", title: "Hotel da Baixa", date: "2026-12-10", time: "15:00", endDate: "2026-12-14", endTime: "11:00", address: "Rua da Prata 80, Lisbon", confirmation: "HTL9", lat: 38.7126, lon: -9.1372 },
        { id: "la", kind: "activity", title: "Belém walk", date: "2026-12-10", time: "16:30", lat: 38.6916, lon: -9.216 },
        { id: "ln", kind: "reservation", title: "Time Out Market", date: "2026-12-11", time: "13:00", note: "Table under Warren", lat: 38.7071, lon: -9.1457 },
        { id: "lt", kind: "transport", title: "Tram 28", date: "2026-12-11", time: "10:15" },
        { id: "lm", kind: "note", title: "Buy a transit card", date: "2026-12-11", time: "09:00" }
      ] },
      { id: "namm", title: "Anaheim · NAMM", start: "2027-01-25", end: "2027-01-31", stops: [stop("Anaheim", "US", "CA", 33.8366, -117.9143, "2027-01-25", "2027-01-31")], items: [
        { id: "nf1", kind: "flight", title: "Philadelphia to Los Angeles", date: "2027-01-25", time: "08:30", endTime: "11:45", from: "PHL", to: "LAX", airline: "American", flightNo: "AA721", seat: "12A", confirmation: "NAMM27" },
        { id: "nh1", kind: "stay", title: "Hilton Anaheim", date: "2027-01-25", time: "15:00", endDate: "2027-01-31", endTime: "11:00", address: "777 W Convention Way, Anaheim, CA", confirmation: "HLT882", lat: 33.8012, lon: -117.9191 },
        { id: "na1", kind: "activity", title: "NAMM Show Floor", date: "2027-01-26", time: "10:00", endTime: "17:00", address: "Anaheim Convention Center", note: "Main hall & audio gear demos", lat: 33.8003, lon: -117.9212 }
      ] }
    ];
    return data;
  }
  function normalize(data) {
    var base = blank();
    data = data || base;
    data.home = Object.assign(base.home, data.home || {});
    data.contacts = data.contacts || [];
    data.trips = (data.trips || []).map(function (trip) {
      trip.stops = trip.stops || [];
      trip.items = trip.items || [];
      trip.legs = trip.legs || [];
      return trip;
    });
    data.marks = data.marks || { countries: {}, states: {}, cities: [] };
    data.marks.countries = data.marks.countries || {};
    data.marks.states = data.marks.states || {};
    data.marks.cities = data.marks.cities || [];
    // A dated Disney Cruise stop replaces the legacy undated US Virgin Islands pin.
    var hasDatedVirginIslands = data.trips.some(function (trip) {
      return (trip.stops || []).some(function (stop) {
        return stop.country === "VI" && !!stop.arrive;
      });
    });
    if (hasDatedVirginIslands) {
      data.marks.cities = data.marks.cities.filter(function (city) {
        return !(city && city.country === "VI" && city.name === "U.S. Virgin Islands" && city.note === "Dates unrecorded");
      });
    }
    data.geoCache = data.geoCache || {};
    data.photos = Array.isArray(data.photos) ? data.photos : [];
    data.period = data.period || "all";
    data.custom = data.custom || { start: "", end: "" };
    data.updatedAt = Number(data.updatedAt) || 0;
    if (typeof data.home.address !== "string") data.home.address = "";
    data.v = 1;
    return data;
  }
  function preview() {
    var host = location.hostname;
    return (host === "localhost" || host === "127.0.0.1") && new URLSearchParams(location.search).get("preview") === "1";
  }
  function status(text) {
    var node = document.getElementById("status");
    if (node) {
      node.hidden = !text;
      node.textContent = text || "";
    }
    var toast = document.getElementById("app-toast");
    if (!toast || !text) return;
    toast.hidden = false;
    toast.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 4200);
  }
  function isDefaultHome(home) {
    if (!home || !home.name) return true;
    return home.name === "Home" || (home.name === "Charlotte" && home.admin === "NC" && Math.abs((home.lat || 0) - 35.2272) < 0.01);
  }
  function homeLabel() {
    var h = (state && state.home) || {};
    var parts = [h.name || "Home"];
    if (h.country === "US" && h.admin) parts.push(h.admin);
    else if (h.country && h.country !== "US") parts.push((TravelGeo.country(h.country) || {}).name || h.country);
    return parts.filter(Boolean).join(", ");
  }
  function milesFromHome(lat, lon) {
    if (!state || !state.home || lat == null || lon == null || state.home.lat == null || state.home.lon == null) return null;
    var km = TravelGeo.haversine({ lat: state.home.lat, lon: state.home.lon }, { lat: lat, lon: lon });
    return Math.round(km * 0.621371);
  }
  function formatMiles(mi) {
    if (mi == null || !isFinite(mi)) return "";
    return mi.toLocaleString("en-US") + " mi";
  }
  function tripStatus(trip) {
    var today = isoToday(new Date());
    var ref = (trip && (trip.start || trip.end)) || "";
    return ref && ref > today ? "upcoming" : "visited";
  }
  function daysUntil(iso) {
    if (!iso) return "";
    var today = isoToday(new Date());
    if (iso < today) return "";
    var diff = Math.round((dateObj(iso) - dateObj(today)) / 86400000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    return "In " + diff + "d";
  }
  function tripMainStop(trip) {
    var stops = (trip && trip.stops) || [];
    for (var i = 0; i < stops.length; i++) if (stops[i].lat != null && stops[i].lon != null) return stops[i];
    return stops[0] || null;
  }
  var TRAVEL_MODE_ORDER = ["plane", "car", "train", "boat"];
  var TRAVEL_MODES = {
    plane: {
      label: "Plane",
      color: "#4cc3ff",
      svg: '<svg class="mode-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>'
    },
    car: {
      label: "Car",
      color: "#f5a623",
      svg: '<svg class="mode-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14v-5l-2-5H7l-2 5v5z"/><path d="M3 17h18"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/><path d="M6.5 12h11"/></svg>'
    },
    train: {
      label: "Train",
      color: "#b78bfa",
      svg: '<svg class="mode-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14"/><path d="M9 17l-2 4M15 17l2 4"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/></svg>'
    },
    boat: {
      label: "Boat",
      color: "#2dd4bf",
      svg: '<svg class="mode-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0"/><path d="M4 15l2-6h12l2 6"/><path d="M9 9V5h6v4"/></svg>'
    }
  };
  function tripMode(trip) {
    return window.TravelStats && TravelStats.normalizeMode ? TravelStats.normalizeMode(trip && trip.mode) : ((trip && TRAVEL_MODES[trip.mode]) ? trip.mode : "plane");
  }
  function modeBadgeHtml(trip) {
    var m = tripMode(trip);
    var info = TRAVEL_MODES[m] || TRAVEL_MODES.plane;
    return '<button type="button" class="mode-badge mode-' + m + '" data-action="cycle-trip-mode" data-id="' + esc(trip.id) + '" title="Travel mode: ' + info.label + ' (tap to switch)" aria-label="Travel mode ' + info.label + ', tap to change">' +
      info.svg + '<span>' + info.label + '</span></button>';
  }
  function modePickerHtml(selected, tripId) {
    var cur = TRAVEL_MODES[selected] ? selected : "plane";
    var act = tripId ? 'set-trip-mode" data-id="' + esc(tripId) : 'pick-form-mode';
    return '<div class="mode-picker" role="group" aria-label="Travel mode">' +
      TRAVEL_MODE_ORDER.map(function (key) {
        var info = TRAVEL_MODES[key];
        return '<button type="button" class="mode-opt mode-' + key + '" data-action="' + act + '" data-mode="' + key + '" aria-pressed="' + (cur === key ? "true" : "false") + '">' +
          info.svg + '<span>' + info.label + '</span></button>';
      }).join("") +
    '</div>';
  }
  function tripRouteMiles(trip) {
    if (!trip || !state) return null;
    if (window.TravelStats && TravelStats.tripLegs) {
      var legs = TravelStats.tripLegs(trip, state.home);
      if (legs.length) {
        var km = 0;
        for (var i = 0; i < legs.length; i++) km += legs[i].km;
        return Math.round(km * 0.621371);
      }
    }
    var stop = tripMainStop(trip);
    if (stop && stop.lat != null && stop.lon != null) {
      var mi = milesFromHome(stop.lat, stop.lon);
      return mi != null ? mi * 2 : null;
    }
    return null;
  }
  function totalHomeMiles() {
    if (!state || !state.trips) return 0;
    var sum = 0;
    state.trips.forEach(function (trip) {
      if (placesStatus !== "all" && tripStatus(trip) !== placesStatus) return;
      var mi = tripRouteMiles(trip);
      if (mi) sum += mi;
    });
    return sum;
  }
  function greatCircleArc(a, b, steps) {
    steps = steps || 32;
    var rad = Math.PI / 180;
    var lat1 = a.lat * rad, lon1 = a.lon * rad;
    var lat2 = b.lat * rad, lon2 = b.lon * rad;
    var d = 2 * Math.asin(Math.sqrt(Math.pow(Math.sin((lat2 - lat1) / 2), 2) + Math.cos(lat1) * Math.cos(lat2) * Math.pow(Math.sin((lon2 - lon1) / 2), 2)));
    if (!d || d < 0.0001) return [[a.lon, a.lat], [b.lon, b.lat]];
    var pts = [];
    for (var i = 0; i <= steps; i++) {
      var f = i / steps;
      var A = Math.sin((1 - f) * d) / Math.sin(d);
      var B = Math.sin(f * d) / Math.sin(d);
      var x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
      var y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
      var z = A * Math.sin(lat1) + B * Math.sin(lat2);
      pts.push([Math.atan2(y, x) / rad, Math.atan2(z, Math.sqrt(x * x + y * y)) / rad]);
    }
    return pts;
  }
  function renderSyncBanner() {
    var banner = document.querySelector(".banner");
    if (!banner || previewMode) return;
    if (syncError) {
      banner.hidden = false;
      banner.className = "banner banner-error";
      banner.innerHTML = '<span>' + esc(syncError) + '</span><button type="button" class="tbtn banner-btn" data-action="retry-sync">Retry</button>';
    } else {
      banner.hidden = true;
      banner.className = "banner";
      banner.textContent = "";
    }
  }
  function pushCloudState() {
    if (previewMode || !window.WdApi || !keySecret || vaultLocked) return Promise.resolve();
    syncBusy = true;
    var payload = Object.assign({}, state, { photos: [] });
    return WdApi.request("recipes", STATE_PATH, { method: "PUT", body: { state: payload } }).then(function (res) {
      syncBusy = false;
      if (res && res.ok) {
        syncError = "";
        renderSyncBanner();
      } else {
        syncError = (res && res.json && res.json.error) || "Saved on this device; cloud sync paused.";
        renderSyncBanner();
      }
    }, function () {
      syncBusy = false;
      syncError = "Offline — saved on this device. Tap Retry when back online.";
      renderSyncBanner();
    });
  }
  function mergeRemoteState(localData, remoteData) {
    if (!remoteData && !localData) return normalize(blank());
    if (!remoteData) return normalize(localData);
    if (!localData) return normalize(remoteData);
    var local = normalize(localData);
    var remote = normalize(remoteData);
    var base = (remote.updatedAt || 0) >= (local.updatedAt || 0) ? remote : local;
    var other = base === remote ? local : remote;
    var merged = normalize(JSON.parse(JSON.stringify(base)));
    if (isDefaultHome(merged.home) && !isDefaultHome(other.home)) merged.home = Object.assign({}, other.home);
    else if (!isDefaultHome(remote.home) && isDefaultHome(local.home)) merged.home = Object.assign({}, remote.home);
    var tripIds = {};
    merged.trips.forEach(function (t) { tripIds[t.id] = true; });
    other.trips.forEach(function (t) { if (!tripIds[t.id]) merged.trips.push(t); });
    var contactIds = {};
    merged.contacts.forEach(function (c) { contactIds[c.id] = true; });
    other.contacts.forEach(function (c) { if (!contactIds[c.id]) merged.contacts.push(c); });
    Object.keys(other.marks.countries || {}).forEach(function (k) { if (other.marks.countries[k]) merged.marks.countries[k] = true; });
    Object.keys(other.marks.states || {}).forEach(function (k) { if (other.marks.states[k]) merged.marks.states[k] = true; });
    var cityKeys = {};
    merged.marks.cities.forEach(function (c) { cityKeys[(c.name || "").toLowerCase() + "|" + (c.country || "")] = true; });
    (other.marks.cities || []).forEach(function (c) {
      var k = (c.name || "").toLowerCase() + "|" + (c.country || "");
      if (!cityKeys[k]) merged.marks.cities.push(c);
    });
    merged.photos = local.photos || [];
    merged.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
    return normalize(merged);
  }
  function persist() {
    if (!ready || previewMode || !vault || vaultLocked) return;
    state.updatedAt = Date.now();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      vault.save(state).catch(function () { status("Couldn’t save on this phone."); });
    }, 300);
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { pushCloudState(); }, 900);
  }
  function currentPeriod() {
    var today = new Date();
    var end = isoToday(today);
    var year = today.getFullYear();
    if (state.period === "year") return { start: year + "-01-01", end: end };
    if (state.period === "last") return { start: (year - 1) + "-01-01", end: (year - 1) + "-12-31" };
    if (state.period === "6m") {
      var d = new Date(today.getTime());
      d.setMonth(d.getMonth() - 6);
      return { start: isoToday(d), end: end };
    }
    if (state.period === "custom" && state.custom.start && state.custom.end) return { start: state.custom.start, end: state.custom.end };
    return null;
  }
  function findContact(id) {
    for (var i = 0; i < state.contacts.length; i++) if (state.contacts[i].id === id) return state.contacts[i];
    return null;
  }
  function findTrip(id) {
    for (var i = 0; i < state.trips.length; i++) if (state.trips[i].id === id) return state.trips[i];
    return null;
  }

  function tabIcon(name) {
    var paths = {
      places: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.8 3.8 5.8 3.8 9s-1.3 6.2-3.8 9c-2.5-2.8-3.8-5.8-3.8-9s1.3-6.2 3.8-9z"/>',
      contacts: '<path d="M12 22s7-7.2 7-12a7 7 0 1 0-14 0c0 4.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.2"/>',
      recap: '<path d="M8 5v14l11-7z"/>',
      itinerary: '<path d="M6 19c4-1 4-5 8-6s4-5 4-8"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/>'
    };
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">' + paths[name] + '</svg>';
  }
  function shell() {
    return '' +
      '<div class="shell" id="shell" data-open="places">' +
        '<div class="page" id="page">' +
          '<header class="topbar">' +
            '<div class="top-row">' +
              '<h1 id="page-title">Places</h1>' +
              '<div class="top-actions">' +
                '<button type="button" class="tbtn tbtn-accent only-places" data-action="edit-trip">+ Add</button>' +
                '<button type="button" class="tbtn only-contacts" data-action="import">Import</button>' +
                '<button type="button" class="tbtn only-itinerary" data-action="import-trip">Import</button>' +
                '<button type="button" class="tbtn only-itinerary" data-action="edit-trip">Plan</button>' +
                '<button type="button" class="tbtn icon" data-action="settings" aria-label="Settings">⚙</button>' +
                '<button type="button" class="tbtn" data-action="lock">Lock</button>' +
              '</div>' +
            '</div>' +
            '<p class="banner" hidden></p>' +
          '</header>' +
          '<div class="body">' +
            '<section class="panel" id="panel"></section>' +
            '<div class="stage"><div class="map-wrap" id="map-wrap">' +
              '<div id="map"></div>' +
              '<div class="map-bar" id="map-bar">' +
                '<button type="button" class="map-pill only-places" data-action="center-home" title="Center on Home Base"><svg class="pill-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 11.5L12 4l9 7.5"/><path d="M6 10.5V20h12v-9.5"/></svg><span>Home</span></button>' +
                '<button type="button" class="map-pill only-places" id="arcs-switch" data-action="toggle-arcs" aria-pressed="true" title="Toggle travel arcs from Home Base">Arcs</button>' +
                '<button type="button" class="map-pill people-pill" id="people-switch" data-action="toggle-contacts" aria-pressed="false" aria-label="Show people on this map">People</button>' +
              '</div>' +
              '<div class="float" id="float"><input id="q" type="search" placeholder="Search people" autocomplete="off" enterkeyhint="search">' +
                '<div class="search-results" id="search-results" hidden></div>' +
                '<p class="map-stats" id="map-stats"></p><p class="status" id="status" role="status" aria-live="polite" hidden></p></div>' +
              '<div class="hud" id="hud" hidden>' +
                '<p class="hud-label" id="hud-label"></p><p class="hud-km" id="hud-km">+0 km</p>' +
                '<div class="hud-controls">' +
                  '<p class="hud-credit">© Esri, Maxar, Earthstar Geographics · © OpenStreetMap</p>' +
                  '<button type="button" id="recap-play">Play</button>' +
                  '<button type="button" id="recap-replay">Replay</button>' +
                  '<button type="button" id="recap-full">Full screen</button>' +
                  '<button type="button" id="recap-save">Save video</button>' +
                '</div></div>' +
            '</div></div>' +
          '</div>' +
          '<nav class="tabbar" aria-label="Travel sections">' + SECTIONS.map(function (id) {
            return '<button type="button" data-action="open" data-section="' + id + '">' + tabIcon(id) + '<span>' + esc(TITLES[id][0] === "Flight recap" ? "Recap" : TITLES[id][0]) + '</span></button>';
          }).join("") + '</nav>' +
        '</div>' +
        '<input id="file" type="file" accept=".vcf,.vcard,.csv,text/vcard,text/csv,text/x-vcard" hidden>' +
        '<input id="pdf-file" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden>' +
        '<input id="shot-file" type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple hidden>' +
        '<input id="photo-file" type="file" accept="image/*,.heic,.heif" multiple hidden>' +
        '<dialog class="sheet" id="sheet"></dialog>' +
      '</div>';
  }
  function icon(name) {
    var paths = {
      pin: '<path d="M12 22s7-7.2 7-12a7 7 0 1 0-14 0c0 4.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.2"/>',
      globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.8 3.8 5.8 3.8 9s-1.3 6.2-3.8 9c-2.5-2.8-3.8-5.8-3.8-9s1.3-6.2 3.8-9z"/>',
      route: '<path d="M6 19c4-1 4-5 8-6s4-5 4-8"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/>',
      play: '<path d="M8 5v14l11-7z"/>'
    };
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">' + paths[name] + '</svg>';
  }

  function statCards() {
    var miles = totalHomeMiles();
    var upcomingOnly = placesStatus === "upcoming";
    var countries = upcomingOnly ? stats.upcomingCountryCount : stats.countryCount;
    var percent = upcomingOnly ? stats.upcomingWorldPercent : stats.worldPercent;
    return '<div class="stats">' +
      stat(countries, upcomingOnly ? "Upcoming countries" : "Countries") +
      stat(percent.toFixed(1) + "%", "of world") +
      stat(stats.stateCount, "US states") +
      stat(stats.travelDays, "Travel days") +
      stat(state.trips.length, "Trips") +
      stat(miles ? miles.toLocaleString("en-US") : "0", "Miles") +
      '</div>';
  }
  function stat(value, label) {
    return '<div class="stat"><b>' + esc(value) + '</b><span>' + esc(label) + '</span></div>';
  }
  function statusFilterBar() {
    var items = [["all", "All"], ["visited", "Visited"], ["upcoming", "Upcoming"]];
    return '<div class="places-tools">' +
      '<input id="places-q" class="places-search" type="search" value="' + esc(placesQuery) + '" placeholder="Search trips, cities, countries…" autocomplete="off">' +
      '<div class="status-pills" role="group" aria-label="Filter places by status">' + items.map(function (item) {
        return '<button type="button" class="pill-btn" data-action="places-status" data-status="' + item[0] + '" aria-pressed="' + (placesStatus === item[0] ? "true" : "false") + '">' + item[1] + '</button>';
      }).join("") + '</div>' +
    '</div>';
  }
  function homeBaseCard() {
    return '<button type="button" class="home-card" data-action="center-home">' +
      '<span class="home-card-dot" aria-hidden="true"></span>' +
      '<span class="home-card-body"><strong>Home Base</strong><small>' + esc(homeLabel()) + '</small></span>' +
      '<span class="home-card-act">Center</span>' +
    '</button>';
  }
  function timelineRows() {
    var q = TravelGeo.norm(placesQuery);
    var list = state.trips.slice().filter(function (trip) {
      if (placesStatus !== "all" && tripStatus(trip) !== placesStatus) return false;
      if (!q) return true;
      var hay = [trip.title || "", trip.start || "", trip.end || ""].concat((trip.stops || []).map(function (s) {
        var c = TravelGeo.country(s.country);
        return [s.city, s.country, c && c.name, s.admin].filter(Boolean).join(" ");
      })).join(" ");
      return TravelGeo.norm(hay).indexOf(q) >= 0;
    }).sort(function (a, b) {
      return String(b.start || "").localeCompare(String(a.start || ""));
    });
    if (!list.length) {
      return '<div class="section-title"><h2>Trips</h2><button type="button" class="ghost sm-btn" data-action="edit-trip">+ Add trip</button></div>' +
        '<p class="empty">' + (q || placesStatus !== "all" ? "No matching trips." : "No trips yet. Tap + Add to log your first trip.") + '</p>';
    }
    return '<div class="section-title"><h2>Trips <small class="count-pill">' + list.length + '</small></h2><button type="button" class="ghost sm-btn" data-action="edit-trip">+ Add trip</button></div>' +
      list.map(function (trip) {
        var st = tripStatus(trip);
        var cd = st === "upcoming" ? daysUntil(trip.start) : "";
        var stop = tripMainStop(trip);
        var mi = tripRouteMiles(trip);
        var dates = [trip.start, trip.end && trip.end !== trip.start ? trip.end : ""].filter(Boolean).join(" → ");
        var meta = [dates, mi != null ? formatMiles(mi) : ""].filter(Boolean).join(" · ");
        return '<div class="tl-trip-card">' +
          '<button type="button" class="tl-trip-main" data-action="jump-trip" data-id="' + esc(trip.id) + '">' +
            '<span class="st-dot st-' + st + '" aria-hidden="true"></span>' +
            '<span class="tl-trip-text"><strong>' + esc(trip.title || (stop && stop.city) || "Trip") +
              (cd ? ' <em class="cd-badge">' + esc(cd) + '</em>' : '') + '</strong>' +
              '<small>' + esc(meta || "No dates yet") + '</small></span>' +
          '</button>' +
          modeBadgeHtml(trip) +
          (stop && stop.lat != null ? '<button type="button" class="tbtn sm-icon" data-action="fly" data-lat="' + stop.lat + '" data-lon="' + stop.lon + '" data-zoom="5.5" title="Show on map" aria-label="Show on map"><svg class="pill-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>' : '') +
        '</div>';
      }).join("");
  }
  function chips() {
    var items = [["all", "All time"], ["year", "This year"], ["last", "Last year"], ["6m", "6 months"], ["custom", "Custom"]];
    return '<div class="chips">' + items.map(function (item) {
      return '<button type="button" class="chip" data-action="period" data-period="' + item[0] + '" aria-pressed="' + (state.period === item[0] ? "true" : "false") + '">' + item[1] + '</button>';
    }).join("") + '</div>' + (state.period === "custom"
      ? '<div class="dates"><label>From<input id="custom-start" type="date" value="' + esc(state.custom.start) + '"></label><label>To<input id="custom-end" type="date" value="' + esc(state.custom.end) + '"></label></div>'
      : '');
  }
  function countryRows() {
    var q = TravelGeo.norm(placesQuery);
    var list = stats.countries.filter(function (c) {
      if (q && TravelGeo.norm(c.name + " " + c.iso).indexOf(q) < 0) return false;
      if (placesStatus === "visited" && c.visited === false) return false;
      if (placesStatus === "upcoming" && !c.upcoming) return false;
      if (placesStatus === "all") return true;
      var hasMatch = state.trips.some(function (t) {
        return tripStatus(t) === placesStatus && (t.stops || []).some(function (s) { return s.country === c.iso; });
      });
      return hasMatch || (placesStatus === "visited" && !!(state.marks.countries && state.marks.countries[c.iso]));
    });
    if (!list.length) return '<p class="empty">No countries match this filter.</p>';
    return list.map(function (country) {
      var mi = country.lat != null ? milesFromHome(country.lat, country.lon) : null;
      return '<button type="button" class="row" data-action="show-country" data-iso="' + esc(country.iso) + '"><span>' +
        TravelGeo.flag(country.iso) + ' ' + esc(country.name) +
        (mi ? '<br><small>' + esc(formatMiles(mi)) + ' from home</small>' : '') +
        '</span><strong class="days">' + (country.days ? country.days + "d" : "Marked") + '</strong></button>';
    }).join("");
  }
  function sheetHandleHtml() {
    var label = sheetMode === "full" ? "Show globe" : (sheetMode === "peek" ? "Expand list" : "Expand");
    return '<button type="button" class="sheet-handle" data-action="cycle-sheet" aria-label="' + label + '"><span class="handle-bar" aria-hidden="true"></span><span class="handle-label">' + label + '</span></button>';
  }
  function syncArcsSwitch() {
    var btn = document.getElementById("arcs-switch");
    if (btn) btn.setAttribute("aria-pressed", showArcs ? "true" : "false");
  }
  function renderPanel() {
    var panel = document.getElementById("panel");
    var shellNode = document.getElementById("shell");
    if (shellNode) {
      shellNode.dataset.itin = itinView;
      shellNode.dataset.sheet = sheetMode;
    }
    if (!panel || !stats) return;
    var activeId = document.activeElement && document.activeElement.id;
    var selStart = activeId === "places-q" ? document.activeElement.selectionStart : null;
    var html = "";
    if (view === "contacts") {
      html = sheetHandleHtml() + '<div class="section-title"><h2>People</h2><button type="button" class="ghost sm-btn" data-action="import">Import</button></div>' +
        '<p class="muted">Pins stay encrypted and synced with your key.</p>' + peopleRows();
    } else if (view === "places") {
      html = sheetHandleHtml() + homeBaseCard() + statCards() + statusFilterBar() + chips() +
        timelineRows() +
        '<div class="section-title"><h2>Countries</h2><div class="mini-acts"><button type="button" class="ghost sm-btn" data-action="add-country">+ Country</button><button type="button" class="ghost sm-btn" data-action="add-state">+ State</button><button type="button" class="ghost sm-btn" data-action="add-city">+ City</button></div></div>' +
        countryRows() + stateRows() + cityRows();
    } else if (view === "itinerary") html = renderItinerary();
    var keepScroll = panel.scrollTop;
    panel.innerHTML = html;
    if (view === "itinerary") { panel.scrollTop = keepScroll; hydrateThumbs(panel); }
    if (activeId === "places-q") {
      var pq = document.getElementById("places-q");
      if (pq) { pq.focus(); if (selStart != null) pq.setSelectionRange(selStart, selStart); }
    }
    var title = document.getElementById("page-title");
    if (title && TITLES[view]) title.textContent = TITLES[view][0];
    document.querySelectorAll(".tabbar button").forEach(function (btn) {
      var on = btn.dataset.section === view;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("aria-current", on ? "page" : "false");
    });
    syncPeopleSwitch();
    syncArcsSwitch();
  }
  function peoplePref(name) { return "wd-travel-people-" + name; }
  function contactsShown() {
    if (view === "contacts") return true;
    if (view !== "places" && view !== "itinerary" && view !== "recap") return false;
    try { return localStorage.getItem(peoplePref(view)) === "1"; }
    catch (err) { return false; }
  }
  function syncPeopleSwitch() {
    var button = document.getElementById("people-switch");
    if (!button) return;
    var shown = view !== "contacts" && contactsShown();
    button.setAttribute("aria-pressed", shown ? "true" : "false");
  }
  function peopleRows(limit) {
    var list = state.contacts.slice(0, limit || state.contacts.length);
    if (!list.length) return '<p class="empty">Import a vCard or CSV. Contacts stay encrypted on this phone.</p>';
    return list.map(function (contact) {
      var where = contact.cityOverride || (contact.address && contact.address.city) || "No city yet";
      return '<button type="button" class="row" data-action="contact" data-id="' + esc(contact.id) + '"><span>' + esc(contact.name) + '<br><small>' + esc(where) + '</small></span></button>';
    }).join("");
  }
  function stateRows() {
    if (!stats.states.length) return "";
    return '<div class="section-title"><h2>States</h2></div>' + stats.states.map(function (item) {
      return '<button type="button" class="row" data-action="show-state" data-postal="' + esc(item.postal) + '"><span>' + esc(item.name) + '</span><strong class="days">' + (item.days ? item.days + "d" : "Marked") + '</strong></button>';
    }).join("");
  }
  function cityRows() {
    var q = TravelGeo.norm(placesQuery);
    var list = stats.cities.filter(function (c) {
      return !q || TravelGeo.norm((c.name || "") + " " + (c.country || "")).indexOf(q) >= 0;
    });
    if (!list.length) return "";
    return '<div class="section-title"><h2>Cities</h2></div>' + list.map(function (city) {
      var mi = city.lat != null ? milesFromHome(city.lat, city.lon) : null;
      var sub = [city.country || "", mi != null ? formatMiles(mi) : ""].filter(Boolean).join(" · ");
      return '<button type="button" class="row" data-action="show-city" data-name="' + esc(city.name) + '" data-country="' + esc(city.country || "") + '" data-lat="' + (city.lat != null ? city.lat : "") + '" data-lon="' + (city.lon != null ? city.lon : "") + '"><span>' + esc(city.name) + '<br><small>' + esc(sub) + '</small></span><strong class="days">' + (city.days ? city.days + "d" : "") + '</strong></button>';
    }).join("");
  }
  function chosenTrip() {
    if (selectedTripId) {
      var picked = findTrip(selectedTripId);
      if (picked) return picked;
    }
    var today = isoToday(new Date());
    var trips = state.trips.slice().sort(function (a, b) { return String(a.start || "").localeCompare(String(b.start || "")); });
    var current = trips.filter(function (trip) { return trip.start && trip.start <= today && (trip.end || trip.start) >= today; })[0];
    if (current) return current;
    var upcoming = trips.filter(function (trip) { return trip.start && trip.start >= today; })[0];
    return upcoming || trips[trips.length - 1] || null;
  }
  function itemStamp(item, end) {
    var date = end ? (item.endDate || item.date) : item.date;
    var time = end ? (item.endTime || item.time || "23:59") : (item.time || "00:00");
    if (!date) return null;
    if (time.length === 5) time += ":00";
    var parsed = new Date(date + "T" + time);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  function onDay(item, day) {
    if (!item.date) return false;
    var end = item.endDate || item.date;
    return item.date <= day && end >= day;
  }
  function kindLabel(kind) {
    return { flight: "Flight", stay: "Hotel", activity: "Activity", reservation: "Reservation", transport: "Transport", note: "Note" }[kind] || "Item";
  }
  /* A flight or ride saved with only an arrival time (no departure time). */
  function arrivalOnly(item) {
    var moving = item.kind === "flight" || item.kind === "transport";
    if (!moving || item.time) return false;
    if (item.endTime) return true;
    return /^\s*arriv/i.test(item.note || "");
  }
  function roleLabel(item, role) {
    var moving = item.kind === "flight" || item.kind === "transport";
    if (item.kind === "stay") return role === "end" ? "Check-out" : (role === "mid" ? "Staying" : "Check-in");
    if (moving) return role === "end" || (role !== "mid" && arrivalOnly(item)) ? "Arrives" : "Departs";
    return "";
  }
  function placeName(item, side) {
    var code = item[side] || "";
    var name = item[side + "Name"] || "";
    if (name && code && TravelGeo.norm(name) !== TravelGeo.norm(code)) return name + " (" + code + ")";
    return code || name;
  }
  function itemMeta(item, role) {
    var route = (item.from || item.to) ? [placeName(item, "from"), placeName(item, "to")].filter(Boolean).join(" → ") : "";
    if (role === "mid") return item.address || "";
    if (item.kind === "flight") return [route, [item.airline, item.flightNo].filter(Boolean).join(" "), item.seat && ("Seat " + item.seat), item.confirmation && ("Conf " + item.confirmation)].filter(Boolean).join(" · ");
    if (item.kind === "transport") return [route, item.address, item.seat && ("Seat " + item.seat), item.confirmation && ("Conf " + item.confirmation), item.note].filter(Boolean).join(" · ");
    return [item.address, item.confirmation && ("Conf " + item.confirmation), item.note].filter(Boolean).join(" · ");
  }
  function itemLine(item, tripId, role, time) {
    role = role || "start";
    var multi = item.endDate && item.endDate > item.date;
    var shown = time != null ? time : item.time;
    var arrivesOnly = role === "start" && arrivalOnly(item);
    if (arrivesOnly && !shown && item.endTime) shown = item.endTime;
    var until = !multi && role === "start" && item.endTime && !arrivesOnly ? item.endTime : "";
    var label = roleLabel(item, role);
    var head = kindLabel(item.kind) + (label ? " · " + label : "") + (multi && role === "start" && item.endDate ? " · until " + item.endDate.slice(5).replace("-", "/") : "");
    var meta = itemMeta(item, role);
    var movable = role === "start";
    return '<div class="item-row tl tl-' + esc(item.kind) + (role === "mid" ? " tl-mid" : "") + '" data-drop="item:' + esc(tripId) + ':' + esc(item.id) + '">' +
      '<span class="tl-time">' + (shown ? esc(shown) : (role === "mid" ? "All day" : "—")) + (until ? "<small>" + esc(until) + "</small>" : "") + '</span>' +
      '<button type="button" class="row" data-action="edit-item" data-trip="' + esc(tripId) + '" data-id="' + esc(item.id) + '"><span><span class="kind">' +
      esc(head) + '</span><strong>' + esc(item.title) + '</strong>' +
      (meta ? '<small>' + esc(meta) + '</small>' : "") + '</span></button>' +
      '<span class="item-tools">' +
      (movable ? '<button type="button" class="tbtn icon" data-action="move-item" data-dir="-1" data-trip="' + esc(tripId) + '" data-id="' + esc(item.id) + '" aria-label="Move earlier">↑</button>' +
      '<button type="button" class="tbtn icon" data-action="move-item" data-dir="1" data-trip="' + esc(tripId) + '" data-id="' + esc(item.id) + '" aria-label="Move later">↓</button>' : "") +
      (item.link && /^https?:\/\//i.test(item.link) ? '<a class="ghost" href="' + esc(item.link) + '" target="_blank" rel="noopener">Link</a>' : "") +
      '</span></div>' + (role === "start" ? photoStrip(photosForItem(tripId, item.id), 10, "ph-under") : "");
  }
  function todayBlock(trip) {
    var today = isoToday(new Date());
    var events = dayEvents(trip, today).events.filter(function (event) { return event.item; });
    var now = new Date();
    var upcoming = [];
    (trip.items || []).forEach(function (item) {
      var at = itemStamp(item, false);
      if (at && at >= now) upcoming.push({ item: item, at: at, role: "start" });
      var multi = item.endDate && item.endDate > item.date;
      if (multi && item.endTime && (item.kind === "flight" || item.kind === "stay" || item.kind === "transport")) {
        var end = itemStamp(item, true);
        if (end && end >= now) upcoming.push({ item: item, at: end, role: "end" });
      }
    });
    upcoming.sort(function (a, b) { return a.at - b.at; });
    var next = upcoming[0];
    function line(item, role, when) {
      var label = roleLabel(item, role);
      return '<p><small>' + esc([when, label || kindLabel(item.kind)].filter(Boolean).join(" · ")) + '</small><strong>' + esc(item.title) + '</strong></p>';
    }
    return '<div class="now-grid"><article class="now-card"><h2>Today</h2>' +
      (events.length ? events.map(function (event) { return line(event.item, event.role, event.time); }).join("") : '<p class="muted">Nothing scheduled today.</p>') +
      '</article><article class="now-card"><h2>Next up</h2>' +
      (next ? line(next.item, next.role, (next.role === "end" ? next.item.endDate : next.item.date) + " " + ((next.role === "end" ? next.item.endTime : next.item.time) || "")) : '<p class="muted">Nothing coming up.</p>') +
      '</article></div>';
  }
  function addIsoDays(iso, count) {
    var parts = String(iso || "").split("-");
    if (parts.length < 3) return iso;
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    date.setDate(date.getDate() + count);
    return isoToday(date);
  }
  function eachDay(start, end, max) {
    var out = [];
    if (!start) return out;
    var cursor = start;
    var last = end && end >= start ? end : start;
    var guard = 0;
    while (cursor <= last && guard < max) {
      out.push(cursor);
      cursor = addIsoDays(cursor, 1);
      guard += 1;
    }
    return out;
  }
  function listDays(trip) {
    var withEvents = {};
    (trip.items || []).forEach(function (item) {
      if (!item.date) return;
      eachDay(item.date, item.endDate || item.date, 21).forEach(function (day) { withEvents[day] = true; });
    });
    (trip.stops || []).forEach(function (stop) { if (stop.arrive) withEvents[stop.arrive] = true; });
    var span = trip.start ? eachDay(trip.start, trip.end || trip.start, 21) : [];
    if (span.length && span.length <= 21 && (!trip.end || eachDay(trip.start, trip.end, 22).length <= 21)) return span;
    if (trip.start) withEvents[trip.start] = true;
    if (focusDay) withEvents[focusDay] = true;
    return Object.keys(withEvents).sort();
  }
  function dayCity(trip, day) {
    var stop = (trip.stops || []).filter(function (item) {
      var arrive = item.arrive || trip.start;
      var depart = item.depart || item.arrive || trip.end || arrive;
      return arrive && arrive <= day && depart >= day;
    })[0];
    return stop ? stop.city : "";
  }
  function occurrence(item, day) {
    var multi = !!(item.endDate && item.endDate > item.date);
    var role = !multi || day === item.date ? "start" : (day === item.endDate ? "end" : "mid");
    var time = role === "start" ? (item.time || "") : (role === "end" ? (item.endTime || "") : "");
    var lat = item.lat, lon = item.lon, alat = item.lat, alon = item.lon;
    var moving = item.kind === "flight" || item.kind === "transport";
    if (moving && (item.from || item.to)) {
      var from = item.fromLat != null ? [item.fromLat, item.fromLon] : [null, null];
      var to = item.toLat != null ? [item.toLat, item.toLon] : [null, null];
      if (role === "start") { lat = from[0]; lon = from[1]; alat = multi ? null : to[0]; alon = multi ? null : to[1]; }
      else { lat = to[0]; lon = to[1]; alat = to[0]; alon = to[1]; }
    } else if (item.kind === "flight") {
      lat = lon = alat = alon = null;
    }
    if (item.kind === "stay" && role === "start") { alat = item.lat; alon = item.lon; }
    return {
      id: role === "start" ? item.id : item.id + "~" + role,
      kind: item.kind,
      role: role,
      title: item.title,
      time: time,
      lat: lat == null ? null : lat,
      lon: lon == null ? null : lon,
      alat: alat == null ? null : alat,
      alon: alon == null ? null : alon,
      address: item.address || "",
      passive: item.kind === "note" || role === "mid",
      item: item
    };
  }
  function dayEvents(trip, day) {
    var events = (trip.items || []).filter(function (item) { return onDay(item, day); }).map(function (item) {
      return occurrence(item, day);
    }).sort(function (a, b) {
      var ka = a.role === "mid" ? "00:00-" : (a.time || "99:99");
      var kb = b.role === "mid" ? "00:00-" : (b.time || "99:99");
      return ka.localeCompare(kb);
    });
    if (!events.length) {
      (trip.stops || []).forEach(function (stop) {
        if ((stop.arrive || trip.start) === day) events.push({ id: stop.id, kind: "place", title: stop.city, time: "", lat: stop.lat, lon: stop.lon, alat: stop.lat, alon: stop.lon, stop: stop });
      });
    }
    return { city: dayCity(trip, day), events: events };
  }
  /* Pairs of neighbouring events in a day that a travel leg can join. The
     first point is where the earlier event leaves you (a flight's arrival
     airport), the second is where the next one starts. */
  function dayPairs(trip, day) {
    var pairs = [];
    var prev = null;
    dayEvents(trip, day).events.forEach(function (event) {
      if (event.passive) return;
      if (prev) pairs.push({ a: prev, b: event });
      prev = event;
    });
    return pairs;
  }
  function legFrom(event) {
    return { id: event.id, title: event.title, lat: event.alat, lon: event.alon };
  }
  function formatMinutes(mins) {
    if (!mins) return "";
    if (mins < 60) return mins + " min";
    var hours = Math.floor(mins / 60);
    var minutes = mins % 60;
    return hours + " h" + (minutes ? " " + minutes + " min" : "");
  }
  function legRecord(trip, key) {
    return (trip.legs || []).filter(function (leg) { return leg.key === key; })[0] || null;
  }
  function legHtml(trip, a, b) {
    var key = a.id + ">" + b.id;
    var leg = legRecord(trip, key);
    var modes = window.TravelRoute ? TravelRoute.modes : ["walk", "car", "transit", "train", "plane"];
    var labels = { walk: "Walk", car: "Car or taxi", transit: "Transit", train: "Train", plane: "Plane" };
    var guess = a.lat != null && b.lat != null && window.TravelRoute ? TravelRoute.suggest(TravelGeo.haversine(a, b)) : "car";
    var selected = (leg && leg.mode) || guess;
    var detail = "Checking the route…";
    if (a.lat == null || b.lat == null) detail = "Needs a place on the map.";
    else if (leg && leg.minutes) detail = formatMinutes(leg.minutes) + (leg.km ? " · " + leg.km + " km" : "") + (leg.estimate ? " · estimate" : " · routed");
    var warn = leg && leg.fallback ? '<small class="leg-warn">Routing didn’t answer, so this is an estimate.</small>' : "";
    return '<div class="leg"><div class="leg-row"><span>' + esc(a.title) + " → " + esc(b.title) + '</span><select data-action="leg-mode" data-key="' + esc(key) + '" aria-label="How to get there">' +
      modes.map(function (mode) { return '<option value="' + mode + '"' + (selected === mode ? " selected" : "") + ">" + labels[mode] + "</option>"; }).join("") +
      '</select></div><small>' + esc(detail) + "</small>" + warn + "</div>";
  }
  function dayBody(trip, day) {
    if (!trip) return '<p class="muted">No trip that day.</p>';
    var events = dayEvents(trip, day).events;
    if (!events.length) return '<p class="muted">Nothing scheduled.</p>';
    var html = "";
    var prev = null;
    events.forEach(function (event) {
      if (prev && !event.passive) {
        var from = legFrom(prev);
        if (from.lat != null && event.lat != null) html += legHtml(trip, from, event);
        else if (prev.kind !== "flight" && event.kind !== "flight" && prev.kind !== "place" && event.kind !== "place") html += '<p class="leg muted">Add an address to estimate ' + esc(prev.title) + " → " + esc(event.title) + ".</p>";
      }
      if (event.item) html += itemLine(event.item, trip.id, event.role, event.time);
      else html += '<div class="item-row tl tl-place"><span class="tl-time">—</span><p class="row"><span><span class="kind">Destination</span><strong>' + esc(event.title) + '</strong></span></p><span class="item-tools">' +
        '<button type="button" class="tbtn icon" data-action="move-stop" data-dir="-1" data-trip="' + esc(trip.id) + '" data-id="' + esc(event.id) + '" aria-label="Move stop earlier">↑</button>' +
        '<button type="button" class="tbtn icon" data-action="move-stop" data-dir="1" data-trip="' + esc(trip.id) + '" data-id="' + esc(event.id) + '" aria-label="Move stop later">↓</button></span></div>';
      if (!event.passive) prev = event;
    });
    return html;
  }
  function locateItems(trip) {
    (trip.items || []).forEach(function (item) {
      if (item.lat != null || locating[item.id]) return;
      if (item.kind === "note" || item.kind === "flight") return;
      if (item.kind === "transport" && (item.from || item.to) && !item.address) return;
      var place = item.address || "";
      if (!place && (item.kind === "activity" || item.kind === "reservation" || item.kind === "stay" || item.kind === "transport")) {
        var city = dayCity(trip, item.date);
        if (city && item.title) place = item.title + ", " + city;
      }
      if (!place) return;
      locating[item.id] = true;
      var key = TravelGeo.norm(place);
      var apply = function (hit) {
        delete locating[item.id];
        if (!hit) return;
        item.lat = hit.lat;
        item.lon = hit.lon;
        if (view === "itinerary" && chosenTrip() && chosenTrip().id === trip.id) {
          renderPanel();
          paintRoute();
          persist();
        }
      };
      if (state.geoCache[key]) { Promise.resolve().then(function () { apply(state.geoCache[key]); }); return; }
      TravelGeo.search(place).then(function (hit) {
        if (hit) state.geoCache[key] = { lat: hit.lat, lon: hit.lon, country: hit.country };
        apply(hit);
      }, function () {
        delete locating[item.id];
        status("Couldn’t locate “" + place + "”. Check the address, then try again.");
      });
    });
  }
  var airports = null;
  var airportsJob = null;
  function loadAirports() {
    if (airports) return Promise.resolve(airports);
    if (!airportsJob) {
      airportsJob = fetch("airports.json?v=1").then(function (res) { return res.json(); }).then(function (json) {
        airports = json || {};
        return airports;
      }, function () { airportsJob = null; return {}; });
    }
    return airportsJob;
  }
  function airportHit(text, table) {
    var raw = String(text || "").toUpperCase();
    var paren = /\(([A-Z]{3})\)/.exec(raw);
    if (paren && table[paren[1]]) return paren[1];
    var tokens = raw.match(/\b[A-Z]{3}\b/g) || [];
    for (var i = tokens.length - 1; i >= 0; i--) if (table[tokens[i]]) return tokens[i];
    return "";
  }
  /* Puts both ends of each flight and transfer on the map. Airport codes come
     from a built-in table (OurAirports, public domain); anything else goes to
     the geocoder. */
  function locateRoutes(trip) {
    var todo = (trip.items || []).filter(function (item) {
      return (item.kind === "flight" || item.kind === "transport") &&
        ((item.from && item.fromLat == null && !locating[item.id + ":from"]) || (item.to && item.toLat == null && !locating[item.id + ":to"]));
    });
    if (!todo.length) return;
    loadAirports().then(function (table) {
      var changed = false;
      var done = function () {
        if (!changed) return;
        changed = false;
        persist();
        if (view === "itinerary" || view === "recap") refresh();
        if (view === "itinerary") paintRoute();
      };
      todo.forEach(function (item) {
        ["from", "to"].forEach(function (side) {
          var key = item.id + ":" + side;
          if (!item[side] || item[side + "Lat"] != null || locating[key]) return;
          var code = item.kind === "flight" ? airportHit(item[side], table) : "";
          if (code) {
            var row = table[code];
            item[side + "Lat"] = row[0]; item[side + "Lon"] = row[1];
            item[side + "Name"] = row[2] || code; item[side + "Country"] = row[3] || "";
            changed = true;
            return;
          }
          var query = item[side] + (item.kind === "flight" && !/airport|aeroporto|aeropuerto|a[ée]roport|flughafen/i.test(item[side]) ? " airport" : "");
          var cacheKey = TravelGeo.norm(query);
          var apply = function (hit) {
            delete locating[key];
            if (!hit) return;
            item[side + "Lat"] = hit.lat; item[side + "Lon"] = hit.lon;
            item[side + "Name"] = hit.city || item[side]; item[side + "Country"] = hit.country || "";
            changed = true;
            done();
          };
          locating[key] = true;
          if (state.geoCache[cacheKey]) { apply(state.geoCache[cacheKey]); return; }
          TravelGeo.search(query).then(function (hit) {
            if (hit) state.geoCache[cacheKey] = { lat: hit.lat, lon: hit.lon, country: hit.country, city: hit.city };
            apply(hit);
          }, function () { delete locating[key]; });
        });
      });
      done();
    });
  }
  function ensureLegs(trip) {
    if (!window.TravelRoute) return;
    var jobs = [];
    listDays(trip).forEach(function (day) {
      dayPairs(trip, day).forEach(function (pair) {
        var a = legFrom(pair.a);
        var b = pair.b;
        if (a.lat == null || b.lat == null) return;
        var key = a.id + ">" + b.id;
        var existing = legRecord(trip, key);
        if (!(existing && existing.minutes && !existing.stale)) jobs.push({ key: key, a: a, b: b, mode: existing && existing.mode });
      });
    });
    if (!jobs.length) return;
    var token = (routeToken[trip.id] || 0) + 1;
    routeToken[trip.id] = token;
    Promise.all(jobs.map(function (job) {
      return TravelRoute.leg(job.a, job.b, job.mode).then(function (result) {
        result.key = job.key;
        result.from = job.a.id;
        result.to = job.b.id;
        result.stale = false;
        return result;
      });
    })).then(function (legs) {
      if (routeToken[trip.id] !== token) return;
      var keys = {};
      legs.forEach(function (leg) { keys[leg.key] = leg; });
      trip.legs = (trip.legs || []).filter(function (leg) { return !keys[leg.key]; }).concat(legs);
      if (view === "itinerary" && chosenTrip() && chosenTrip().id === trip.id) {
        renderPanel();
        persist();
      }
    }, function () {
      status("Routing didn’t answer. Estimates are shown when possible.");
    });
  }
  function routePoints(trip) {
    if (!trip) return [];
    function pointsFor(day) {
      var events = dayEvents(trip, day).events.filter(function (event) { return !event.passive && event.kind !== "flight" && event.lat != null && event.lon != null; });
      if (events.length) return events;
      return (trip.stops || []).filter(function (stop) {
        var arrive = stop.arrive || trip.start;
        var depart = stop.depart || stop.arrive || trip.end || arrive;
        return stop.lat != null && arrive && arrive <= day && depart >= day;
      }).map(function (stop) { return { id: stop.id, title: stop.city, lat: stop.lat, lon: stop.lon }; });
    }
    if (focusDay) return pointsFor(focusDay);
    var timed = [];
    listDays(trip).forEach(function (day) {
      dayEvents(trip, day).events.forEach(function (event) {
        if (!event.passive && event.kind !== "flight" && event.lat != null) timed.push(event);
      });
    });
    if (timed.length) return timed;
    return (trip.stops || []).filter(function (stop) { return stop.lat != null; });
  }
  function monthCells(iso) {
    var parts = iso.split("-");
    var year = Number(parts[0]);
    var month = Number(parts[1]) - 1;
    var first = new Date(year, month, 1);
    var padCount = (first.getDay() + 6) % 7;
    var count = new Date(year, month + 1, 0).getDate();
    var cells = [];
    var i;
    for (i = 0; i < padCount; i++) cells.push("");
    for (i = 1; i <= count; i++) cells.push(year + "-" + pad(month + 1) + "-" + pad(i));
    return cells;
  }
  function weekCells(iso) {
    var parts = iso.split("-");
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    var cells = [];
    for (var i = 0; i < 7; i++) {
      cells.push(isoToday(date));
      date.setDate(date.getDate() + 1);
    }
    return cells;
  }
  function tripsOn(day) {
    return state.trips.filter(function (trip) {
      return trip.start && trip.start <= day && (trip.end || trip.start) >= day;
    });
  }
  var TRIP_COLORS = ["#ffb020", "#4cc3ff", "#b58cff", "#3fd39a", "#ff7a8a", "#f5d76e", "#7fb2ff", "#ff9f5a"];
  var WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  var CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  function byStart(a, b) { return String(a.start || "").localeCompare(String(b.start || "")); }
  function tripColor(trip) {
    var list = state.trips.slice().sort(byStart);
    var index = list.indexOf(trip);
    return TRIP_COLORS[(index < 0 ? 0 : index) % TRIP_COLORS.length];
  }
  function dateObj(iso) {
    var parts = String(iso || "").split("-");
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2] || 1));
  }
  function longDay(iso) { return dateObj(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }); }
  function shortDay(iso) { return dateObj(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); }
  function monthLabel(iso) { return dateObj(iso).toLocaleDateString("en-US", { month: "long", year: "numeric" }); }
  function tripCovers(trip, day) { return !!(trip.start && trip.start <= day && (trip.end || trip.start) >= day); }
  function tripsFor(day) {
    return state.trips.filter(function (trip) {
      return tripCovers(trip, day) || (trip.items || []).some(function (item) { return onDay(item, day); });
    }).sort(byStart);
  }
  function calDayEvents(day) {
    var out = [];
    tripsFor(day).forEach(function (trip) {
      dayEvents(trip, day).events.forEach(function (event) { if (event.role !== "mid") out.push({ trip: trip, event: event }); });
    });
    return out.sort(function (a, b) { return String(a.event.time || "99:99").localeCompare(String(b.event.time || "99:99")); });
  }
  function eventTitle(event) {
    var label = event.item && event.role === "end" ? roleLabel(event.item, "end") : "";
    return (label ? label + " · " : "") + (event.title || kindLabel(event.kind));
  }
  function stopCovers(trip, stop, day) {
    var arrive = stop.arrive || trip.start;
    var depart = stop.depart || stop.arrive || trip.end || arrive;
    return !!(arrive && arrive <= day && depart >= day);
  }
  function stopForDay(trip, day) {
    return (trip.stops || []).filter(function (stop) { return stopCovers(trip, stop, day); })[0] || null;
  }
  /* Which destination an event belongs to: the stop it is near (for a flight,
     where it leaves from, then where it lands), else the stop for its date. */
  function stopForItem(trip, item) {
    var stops = (trip.stops || []).filter(function (stop) { return stop.lat != null && stop.lon != null; });
    var points = item.kind === "flight" || item.kind === "transport"
      ? [[item.fromLat, item.fromLon], [item.toLat, item.toLon], [item.lat, item.lon]]
      : [[item.lat, item.lon]];
    for (var i = 0; i < points.length; i++) {
      if (points[i][0] == null || points[i][1] == null) continue;
      var best = null;
      var bestKm = 80;
      stops.forEach(function (stop) {
        var d = TravelPhotos.km({ lat: points[i][0], lon: points[i][1] }, stop);
        if (d <= bestKm) { bestKm = d; best = stop; }
      });
      if (best) return best;
    }
    return item.date ? stopForDay(trip, item.date) : null;
  }

  /* Photos: metadata lives in the encrypted travel data; the images live in
     their own encrypted store on this phone (memory only in preview). */
  function photoList() { if (!state.photos) state.photos = []; return state.photos; }
  function findPhoto(id) { return photoList().filter(function (photo) { return photo.id === id; })[0] || null; }
  function findItem(trip, id) { return (trip.items || []).filter(function (item) { return item.id === id; })[0] || null; }
  function findStop(trip, id) { return (trip.stops || []).filter(function (stop) { return stop.id === id; })[0] || null; }
  function photoHome(photo) {
    var trip = photo.tripId ? findTrip(photo.tripId) : null;
    if (!trip) return null;
    if (photo.itemId) { var item = findItem(trip, photo.itemId); return item ? { trip: trip, item: item } : null; }
    if (photo.stopId) { var stop = findStop(trip, photo.stopId); return stop ? { trip: trip, stop: stop } : null; }
    return null;
  }
  function byTaken(a, b) { return String(a.taken || "").localeCompare(String(b.taken || "")); }
  function photosForItem(tripId, itemId) {
    return photoList().filter(function (photo) { return photo.tripId === tripId && photo.itemId === itemId; }).sort(byTaken);
  }
  function photosForStop(tripId, stopId) {
    return photoList().filter(function (photo) { return photo.tripId === tripId && !photo.itemId && photo.stopId === stopId; }).sort(byTaken);
  }
  function unmatchedPhotos() { return photoList().filter(function (photo) { return !photoHome(photo); }).sort(byTaken); }
  function photosOnDay(day) {
    return photoList().filter(function (photo) { return photo.taken && photo.taken.slice(0, 10) === day && photoHome(photo); });
  }
  function thumb(photo) {
    var url = thumbUrls[photo.id];
    return '<button type="button" class="ph" data-action="photo" data-pid="' + esc(photo.id) + '" draggable="true" title="' + esc(photo.name || "Photo") + '">' +
      '<img alt="" draggable="false" data-thumb="' + esc(photo.id) + '"' + (url ? ' src="' + url + '"' : "") + '></button>';
  }
  function photoStrip(list, limit, extra) {
    if (!list || !list.length) return "";
    var shown = limit ? list.slice(0, limit) : list;
    return '<div class="ph-strip' + (extra ? " " + extra : "") + '">' + shown.map(thumb).join("") +
      (limit && list.length > limit ? '<button type="button" class="ph ph-more" data-action="photo" data-pid="' + esc(list[limit].id) + '">+' + (list.length - limit) + '</button>' : "") + '</div>';
  }
  function blobFor(key) {
    if (previewMode) return Promise.resolve(previewBlobs[key] || null);
    if (!vault || !vault.getPhoto) return Promise.resolve(null);
    return vault.getPhoto(key).then(function (buf) { return buf ? new Blob([buf], { type: "image/jpeg" }) : null; });
  }
  function storeBlob(key, blob) {
    if (previewMode) { previewBlobs[key] = blob; return Promise.resolve(); }
    return blob.arrayBuffer().then(function (buf) { return vault.putPhoto(key, buf); });
  }
  function thumbUrl(id) {
    if (thumbUrls[id]) return Promise.resolve(thumbUrls[id]);
    if (!thumbJobs[id]) {
      thumbJobs[id] = blobFor(id + ":t").then(function (blob) {
        delete thumbJobs[id];
        if (!blob) return "";
        thumbUrls[id] = URL.createObjectURL(blob);
        return thumbUrls[id];
      }, function () { delete thumbJobs[id]; return ""; });
    }
    return thumbJobs[id];
  }
  function hydrateThumbs(root) {
    (root || document).querySelectorAll("img[data-thumb]:not([src])").forEach(function (img) {
      thumbUrl(img.dataset.thumb).then(function (url) {
        if (url) img.src = url;
        else if (img.parentNode) img.parentNode.classList.add("ph-missing");
      });
    });
  }
  function autoMatch(photo) {
    var hit = window.TravelPhotos ? TravelPhotos.match(photo, state.trips) : null;
    photo.tripId = hit ? hit.tripId : "";
    photo.itemId = hit ? hit.itemId : "";
    photo.stopId = hit ? hit.stopId : "";
    photo.how = hit ? "auto" : "";
    photo.reason = hit ? hit.reason : "";
    photo.km = hit && hit.km != null ? Math.round(hit.km * 100) / 100 : null;
    return hit;
  }
  function photoSummary(list) {
    var events = list.filter(function (photo) { return photo.itemId; }).length;
    var places = list.filter(function (photo) { return !photo.itemId && photo.stopId; }).length;
    var loose = list.length - events - places;
    return [events ? events + " to events" : "", places ? places + " to places" : "", loose ? loose + " unmatched" : ""].filter(Boolean).join(", ");
  }
  function addPhotos(files) {
    if (!files.length || photoBusy) return;
    if (!previewMode && (!vault || vaultLocked || !vault.putPhoto)) { status("Photos can’t be saved until your travel data opens with your key."); return; }
    var list = photoList();
    var seen = {};
    list.forEach(function (photo) { seen[photo.name + "|" + photo.size] = true; });
    var added = [];
    var skipped = 0;
    var failed = 0;
    photoBusy = true;
    status("Reading " + files.length + " photo" + (files.length === 1 ? "" : "s") + "…");
    var chain = Promise.resolve();
    files.forEach(function (file, index) {
      chain = chain.then(function () {
        if (seen[file.name + "|" + file.size]) { skipped += 1; return; }
        return TravelPhotos.read(file).then(function (info) {
          var id = "p" + Date.now().toString(36) + uid();
          return Promise.all([storeBlob(id + ":f", info.full), storeBlob(id + ":t", info.thumb)]).then(function () {
            var photo = { id: id, name: info.name, size: info.size, taken: info.taken, timeSource: info.timeSource, lat: info.lat, lon: info.lon, w: info.w, h: info.h, added: isoToday(new Date()) };
            autoMatch(photo);
            list.push(photo);
            seen[file.name + "|" + file.size] = true;
            added.push(photo);
            if (files.length > 3) status("Matching photos… " + (index + 1) + " of " + files.length);
          });
        }).catch(function () { failed += 1; });
      });
    });
    chain.then(function () {
      photoBusy = false;
      var counts = {};
      added.forEach(function (photo) { if (photo.tripId) counts[photo.tripId] = (counts[photo.tripId] || 0) + 1; });
      var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0];
      if (top) selectedTripId = top;
      if (added.length && itinView !== "calendar") itinView = "places";
      persist();
      renderPanel();
      var note = added.length ? "Added " + added.length + " photo" + (added.length === 1 ? "" : "s") + ": " + photoSummary(added) + "." : "No new photos added.";
      if (skipped) note += " " + skipped + " already here.";
      if (failed) note += " " + failed + " couldn’t be opened in this browser.";
      status(note);
    });
  }
  function rematchPhotos() {
    var list = photoList().filter(function (photo) { return photo.how !== "manual"; });
    list.forEach(autoMatch);
    persist();
    renderPanel();
    status(list.length ? "Matched again: " + photoSummary(list) + "." : "Photos you placed by hand stay where you put them.");
  }
  function assignPhoto(pid, target) {
    var photo = findPhoto(pid);
    if (!photo) return false;
    var parts = String(target || "none").split(":");
    var trip = parts[1] ? findTrip(parts[1]) : null;
    if (parts[0] === "day") {
      var day = parts[1];
      trip = tripsFor(day)[0] || null;
      var stop = trip ? stopForDay(trip, day) : null;
      if (!trip || !stop) { status("No destination on that day to hold the photo."); return false; }
      parts = ["stop", trip.id, stop.id];
    }
    photo.tripId = ""; photo.itemId = ""; photo.stopId = "";
    if ((parts[0] === "item" || parts[0] === "stop") && trip) {
      photo.tripId = trip.id;
      if (parts[0] === "item") photo.itemId = parts[2];
      else photo.stopId = parts[2];
    }
    photo.how = "manual";
    photo.reason = "manual";
    photo.km = null;
    var home = photoHome(photo);
    if (home && photo.lat != null) {
      var spot = home.item ? (home.item.lat != null ? { lat: home.item.lat, lon: home.item.lon } : (home.item.toLat != null ? { lat: home.item.toLat, lon: home.item.toLon } : null)) : (home.stop.lat != null ? home.stop : null);
      if (spot) photo.km = Math.round(TravelPhotos.km(photo, spot) * 100) / 100;
    }
    persist();
    renderPanel();
    status(home ? "Photo linked to " + (home.item ? home.item.title : home.stop.city) + "." : "Photo moved to Unmatched.");
    return true;
  }
  function deletePhoto(pid) {
    if (!window.confirm("Remove this photo from the travel app? The original stays in your camera roll.")) return;
    state.photos = photoList().filter(function (photo) { return photo.id !== pid; });
    if (thumbUrls[pid]) { URL.revokeObjectURL(thumbUrls[pid]); delete thumbUrls[pid]; }
    if (previewMode) { delete previewBlobs[pid + ":f"]; delete previewBlobs[pid + ":t"]; }
    else if (vault && vault.delPhoto) { vault.delPhoto(pid + ":f"); vault.delPhoto(pid + ":t"); }
    closeSheet();
    persist();
    renderPanel();
  }
  function assignOptions(photo) {
    var current = photo.itemId ? "item:" + photo.tripId + ":" + photo.itemId : (photo.stopId ? "stop:" + photo.tripId + ":" + photo.stopId : "none");
    var day = photo.taken ? photo.taken.slice(0, 10) : "";
    var trips = state.trips.slice().sort(function (a, b) {
      var ah = day && tripCovers(a, day) ? 0 : 1;
      var bh = day && tripCovers(b, day) ? 0 : 1;
      return ah - bh || String(b.start || "").localeCompare(String(a.start || ""));
    });
    function opt(value, label) { return '<option value="' + esc(value) + '"' + (value === current ? " selected" : "") + ">" + esc(label) + "</option>"; }
    return opt("none", "Not linked (Unmatched)") + trips.map(function (trip) {
      var items = (trip.items || []).slice().sort(function (a, b) { return String(a.date + (a.time || "")).localeCompare(String(b.date + (b.time || ""))); });
      return '<optgroup label="' + esc(trip.title || "Trip") + '">' +
        (trip.stops || []).map(function (stop) { return opt("stop:" + trip.id + ":" + stop.id, "Place · " + (stop.city || "Stop")); }).join("") +
        items.map(function (item) { return opt("item:" + trip.id + ":" + item.id, (item.date ? item.date.slice(5).replace("-", "/") + " " : "") + (item.time ? item.time + " " : "") + "· " + item.title); }).join("") +
        "</optgroup>";
    }).join("");
  }
  function takenLabel(photo) {
    if (!photo.taken) return "No date saved in this photo";
    var when = dateObj(photo.taken.slice(0, 10)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) + " · " + photo.taken.slice(11, 16);
    return (photo.timeSource === "file" ? "File date " : "Taken ") + when;
  }
  function openPhoto(pid) {
    var photo = findPhoto(pid);
    if (!photo) return;
    var home = photoHome(photo);
    var group = home ? (home.item ? photosForItem(home.trip.id, home.item.id) : photosForStop(home.trip.id, home.stop.id)) : unmatchedPhotos();
    var index = group.indexOf(photo);
    var prev = group[index - 1];
    var next = group[index + 1];
    var where = home ? (home.item ? home.item.title : home.stop.city) : "Unmatched";
    var why = home ? (photo.how === "manual" ? TravelPhotos.reason("manual") : TravelPhotos.reason(photo.reason)) : "Drag it onto an event or place, or pick one below.";
    var facts = [takenLabel(photo), photo.lat != null ? "GPS " + photo.lat.toFixed(4) + ", " + photo.lon.toFixed(4) : "No location saved in this photo", photo.km != null ? (photo.km < 1 ? Math.round(photo.km * 1000) + " m" : photo.km.toFixed(1) + " km") + " from the spot" : ""].filter(Boolean);
    openSheet(
      '<div class="viewer">' +
        '<figure class="vw-fig" style="aspect-ratio:' + (photo.w || 4) + " / " + (photo.h || 3) + '"><img class="vw-img" alt="' + esc(photo.name || "Photo") + '" data-full="' + esc(photo.id) + '">' +
          (prev ? '<button type="button" class="vw-nav vw-prev" data-action="photo" data-pid="' + esc(prev.id) + '" aria-label="Previous photo">‹</button>' : "") +
          (next ? '<button type="button" class="vw-nav vw-next" data-action="photo" data-pid="' + esc(next.id) + '" aria-label="Next photo">›</button>' : "") +
          (group.length > 1 ? '<span class="vw-count">' + (index + 1) + " / " + group.length + "</span>" : "") +
        "</figure>" +
        '<p class="kind">' + esc(home ? (home.item ? kindLabel(home.item.kind) : "Place") + " · " + (home.trip.title || "Trip") : "Not linked yet") + "</p>" +
        "<h2>" + esc(where) + "</h2>" +
        '<p class="muted">' + esc(why) + "</p>" +
        '<p class="vw-facts">' + facts.map(esc).join("<br>") + "</p>" +
        '<label>Linked to<select data-action="assign-photo" data-pid="' + esc(photo.id) + '">' + assignOptions(photo) + "</select></label>" +
        '<div class="actions">' +
          (photo.lat != null ? '<button type="button" class="ghost" data-action="fly" data-lat="' + photo.lat + '" data-lon="' + photo.lon + '" data-zoom="15">Show on map</button>' : "") +
          '<button type="button" class="danger" data-action="delete-photo" data-pid="' + esc(photo.id) + '">Remove photo</button>' +
        "</div>" +
      "</div>"
    );
    var img = document.querySelector('#sheet img[data-full="' + photo.id + '"]');
    blobFor(photo.id + ":f").then(function (blob) {
      if (!blob || !img || !img.isConnected) return;
      if (fullUrl) URL.revokeObjectURL(fullUrl);
      fullUrl = URL.createObjectURL(blob);
      img.src = fullUrl;
    });
    thumbUrl(photo.id).then(function (url) { if (img && !img.src && url) img.src = url; });
  }
  function photoBar(skipTray) {
    var all = photoList();
    var loose = unmatchedPhotos();
    var linked = all.length - loose.length;
    return '<div class="ph-bar">' +
      '<button type="button" class="primary ph-add" data-action="add-photos">' + CAMERA + '<span>' + (photoBusy ? "Reading…" : "Add photos") + '</span></button>' +
      '<p><strong>' + (all.length ? linked + " of " + all.length + " photos linked" : "Match your photos") + '</strong><small>' +
        (all.length ? "Matched by where and when each was taken." : "Pick photos from your camera roll. Their date and GPS find the event they belong to.") + '</small></p>' +
      (all.length ? '<button type="button" class="tbtn" data-action="rematch-photos">Match again</button>' : "") +
    "</div>" + (skipTray ? "" : photoTray());
  }
  function photoTray() {
    var loose = unmatchedPhotos();
    return (loose.length ? '<div class="tray" data-drop="none"><p><strong>Unmatched · ' + loose.length + '</strong><small>Drag onto an event, place, or calendar day, or tap to choose.</small></p>' + photoStrip(loose, 0, "ph-tray") + "</div>" : "");
  }

  function defaultFocus(trip) {
    var today = isoToday(new Date());
    if (tripsFor(today).length) return today;
    return (trip && trip.start) || today;
  }
  function calHeader(label) {
    return '<div class="cal-head"><button type="button" class="tbtn icon" data-action="cal-shift" data-dir="-1" aria-label="Previous">‹</button><strong>' + esc(label) + '</strong><button type="button" class="tbtn icon" data-action="cal-shift" data-dir="1" aria-label="Next">›</button></div>' +
      '<div class="cal-tools"><div class="seg seg-sm" role="tablist" aria-label="Calendar range">' + ["month", "week", "day"].map(function (mode) {
        return '<button type="button" data-action="cal-mode" data-mode="' + mode + '" aria-pressed="' + (calMode === mode ? "true" : "false") + '">' + mode.charAt(0).toUpperCase() + mode.slice(1) + "</button>";
      }).join("") + '</div><button type="button" class="tbtn" data-action="cal-today">Today</button><button type="button" class="tbtn" data-action="export-ics" title="Download every event as a calendar file">Export .ics</button></div>';
  }
  function calLegend(days) {
    var seen = {};
    var trips = [];
    days.forEach(function (day) {
      if (!day) return;
      tripsFor(day).forEach(function (trip) { if (!seen[trip.id]) { seen[trip.id] = true; trips.push(trip); } });
    });
    if (!trips.length) return '<p class="muted cal-none">No trips in this range. Use ‹ › or tap a trip below.</p>' + '<div class="cal-legend">' + state.trips.slice().sort(byStart).slice(-6).map(legendChip).join("") + "</div>";
    return '<div class="cal-legend">' + trips.map(legendChip).join("") + "</div>";
  }
  function legendChip(trip) {
    return '<button type="button" class="leg-chip" data-action="cal-trip" data-id="' + esc(trip.id) + '"><i style="--c:' + tripColor(trip) + '"></i>' + esc(trip.title || "Trip") + "<small>" + esc((trip.start || "").slice(5).replace("-", "/")) + (trip.end ? "–" + esc(trip.end.slice(5).replace("-", "/")) : "") + "</small></button>";
  }
  function monthGrid() {
    var cells = monthCells(calCursor);
    while (cells.length % 7) cells.push("");
    var today = isoToday(new Date());
    var head = WEEKDAYS.map(function (name) { return '<span class="cal-wd">' + name + "</span>"; }).join("");
    return '<div class="cal-grid cal-month">' + head + cells.map(function (day, index) {
      if (!day) return '<span class="cal-cell cal-empty"></span>';
      var spans = state.trips.filter(function (trip) { return tripCovers(trip, day); }).sort(byStart);
      var events = calDayEvents(day);
      var shots = photosOnDay(day).length;
      var bars = spans.slice(0, 2).map(function (trip) {
        var labelHere = day === trip.start || index % 7 === 0 || day.slice(8) === "01";
        var cls = "cal-bar" + (day === trip.start ? " bar-start" : "") + (day === (trip.end || trip.start) ? " bar-end" : "");
        return '<i class="' + cls + '" style="--c:' + tripColor(trip) + '">' + (labelHere ? esc(trip.title || "Trip") : "&nbsp;") + "</i>";
      }).join("");
      var chips = events.slice(0, 3).map(function (entry) {
        return '<em class="ev ev-' + esc(entry.event.kind) + '">' + (entry.event.time ? "<b>" + esc(entry.event.time) + "</b> " : "") + esc(eventTitle(entry.event)) + "</em>";
      }).join("") + (events.length > 3 ? '<em class="ev ev-more">+' + (events.length - 3) + " more</em>" : "");
      var dots = events.slice(0, 6).map(function (entry) { return '<i class="dot ev-' + esc(entry.event.kind) + '"></i>'; }).join("");
      return '<button type="button" class="cal-cell' + (day === today ? " is-today" : "") + (spans.length ? " in-trip" : "") + '" data-action="cal-day" data-day="' + day + '" data-drop="day:' + day + '" aria-pressed="' + (focusDay === day ? "true" : "false") + '" aria-label="' + esc(longDay(day) + ", " + events.length + " events" + (shots ? ", " + shots + " photos" : "")) + '">' +
        '<span class="cal-num">' + Number(day.slice(8)) + (shots ? '<span class="cal-ph">' + CAMERA + shots + "</span>" : "") + "</span>" +
        '<span class="cal-bars">' + bars + "</span>" +
        '<span class="cal-evs">' + chips + "</span>" +
        '<span class="cal-dots">' + dots + "</span></button>";
    }).join("") + "</div>";
  }
  function weekGrid(cells) {
    var today = isoToday(new Date());
    return '<div class="cal-week">' + cells.map(function (day) {
      var events = calDayEvents(day);
      var shots = photosOnDay(day).length;
      var spans = state.trips.filter(function (trip) { return tripCovers(trip, day); });
      return '<div class="wk-col' + (day === today ? " is-today" : "") + (focusDay === day ? " is-focus" : "") + '" data-drop="day:' + day + '">' +
        '<button type="button" class="wk-head" data-action="cal-day" data-day="' + day + '"><span>' + WEEKDAYS[(dateObj(day).getDay() + 6) % 7] + "</span><b>" + Number(day.slice(8)) + "</b>" +
          (spans.length ? '<i style="--c:' + tripColor(spans[0]) + '">' + esc(spans[0].title || "") + "</i>" : "") +
          (shots ? '<small class="cal-ph">' + CAMERA + shots + "</small>" : "") + "</button>" +
        (events.length ? events.map(function (entry) {
          var event = entry.event;
          var count = event.item && event.role === "start" ? photosForItem(entry.trip.id, event.item.id).length : 0;
          var attrs = event.item ? 'data-action="edit-item" data-trip="' + esc(entry.trip.id) + '" data-id="' + esc(event.item.id) + '" data-drop="item:' + esc(entry.trip.id) + ":" + esc(event.item.id) + '"' : 'data-action="cal-day" data-day="' + day + '"';
          return '<button type="button" class="wk-ev ev-' + esc(event.kind) + '" ' + attrs + ">" + (event.time ? "<b>" + esc(event.time) + "</b>" : "") + "<span>" + esc(eventTitle(event)) + "</span>" + (count ? '<small class="cal-ph">' + CAMERA + count + "</small>" : "") + "</button>";
        }).join("") : '<p class="wk-none">Free</p>') + "</div>";
    }).join("") + "</div>";
  }
  function agenda(day) {
    var trips = tripsFor(day);
    var html = '<section class="day agenda"><div class="ag-head"><button type="button" class="tbtn icon" data-action="cal-step" data-dir="-1" aria-label="Previous day">‹</button><h3>' + esc(longDay(day)) + '</h3><button type="button" class="tbtn icon" data-action="cal-step" data-dir="1" aria-label="Next day">›</button></div>';
    if (!trips.length) html += '<p class="muted">No trip on this day.</p>';
    trips.forEach(function (trip) {
      var city = dayCity(trip, day);
      locateItems(trip);
      locateRoutes(trip);
      ensureLegs(trip);
      html += '<p class="ag-trip" data-drop="day:' + day + '"><i style="--c:' + tripColor(trip) + '"></i><strong>' + esc(trip.title || "Trip") + "</strong>" + (city ? "<span>" + esc(city) + "</span>" : "") + "</p>" + dayBody(trip, day);
      var loose = photoList().filter(function (photo) { return photo.tripId === trip.id && !photo.itemId && photo.taken && photo.taken.slice(0, 10) === day && photoHome(photo); }).sort(byTaken);
      if (loose.length) html += '<div class="pl-photos"><small>More photos from this day</small>' + photoStrip(loose, 12) + "</div>";
      html += '<button type="button" class="ghost ag-add" data-action="add-item" data-trip="' + esc(trip.id) + '">Add to this day</button>';
    });
    return html + "</section>";
  }
  function renderCalendar(trip) {
    if (!focusDay) focusDay = defaultFocus(trip);
    if (!calCursor) calCursor = focusDay.slice(0, 7) + "-01";
    if (calMode === "month") {
      var cells = monthCells(calCursor);
      return calHeader(monthLabel(calCursor)) + calLegend(cells) + monthGrid() + photoTray() + agenda(focusDay);
    }
    if (calMode === "week") {
      var week = weekCells(focusDay);
      return calHeader(shortDay(week[0]) + " – " + shortDay(week[6])) + calLegend(week) + weekGrid(week) + photoTray() + agenda(focusDay);
    }
    return calHeader(longDay(focusDay)) + calLegend([focusDay]) + photoTray() + agenda(focusDay);
  }
  function placeEvent(trip, item) {
    var multi = item.endDate && item.endDate > item.date;
    var time = item.time ? item.time + (item.endTime && !multi ? "–" + item.endTime : "") : "All day";
    var meta = itemMeta(item, "start");
    var label = kindLabel(item.kind) + (multi ? " · until " + shortDay(item.endDate) + (item.endTime ? " " + item.endTime : "") : "");
    return '<div class="pl-ev tl-' + esc(item.kind) + '" data-drop="item:' + esc(trip.id) + ":" + esc(item.id) + '"><span class="pl-dot" aria-hidden="true"></span><div class="pl-main">' +
      '<button type="button" class="pl-row" data-action="edit-item" data-trip="' + esc(trip.id) + '" data-id="' + esc(item.id) + '"><span class="pl-time">' + esc(time) + '</span><span class="kind">' + esc(label) + "</span><strong>" + esc(item.title) + "</strong>" + (meta ? "<small>" + esc(meta) + "</small>" : "") + "</button>" +
      photoStrip(photosForItem(trip.id, item.id), 8) + "</div></div>";
  }
  function nightsBetween(a, b) { return Math.max(0, Math.round((dateObj(b) - dateObj(a)) / 86400000)); }
  function renderPlaces(trip) {
    var groups = (trip.stops || []).map(function (stop) { return { stop: stop, items: [] }; });
    var other = { stop: null, items: [] };
    (trip.items || []).slice().sort(function (a, b) {
      return String((a.date || "") + (a.time || "99:99")).localeCompare(String((b.date || "") + (b.time || "99:99")));
    }).forEach(function (item) {
      var stop = stopForItem(trip, item);
      var group = stop ? groups.filter(function (entry) { return entry.stop === stop; })[0] : null;
      (group || other).items.push(item);
    });
    if (other.items.length) groups.push(other);
    if (!groups.length) return '<p class="empty">Add destinations to this trip to see each place event by event.</p>';
    return '<div class="places">' + groups.map(function (group, index) {
      var stop = group.stop;
      var arrive = stop ? (stop.arrive || trip.start || "") : "";
      var depart = stop ? (stop.depart || stop.arrive || trip.end || "") : "";
      var nights = arrive && depart ? nightsBetween(arrive, depart) : 0;
      var loose = stop ? photosForStop(trip.id, stop.id) : [];
      var total = loose.length;
      group.items.forEach(function (item) { total += photosForItem(trip.id, item.id).length; });
      var byDay = {};
      group.items.forEach(function (item) { var key = item.date || "Undated"; (byDay[key] = byDay[key] || []).push(item); });
      var days = Object.keys(byDay).sort();
      var flag = stop && stop.country && TravelGeo.flag(stop.country) ? TravelGeo.flag(stop.country) + " " : "";
      return '<article class="place-card" ' + (stop ? 'data-drop="stop:' + esc(trip.id) + ":" + esc(stop.id) + '"' : "") + ' style="--c:' + tripColor(trip) + '">' +
        '<header class="pc-head"><span class="pc-num">' + (stop ? index + 1 : "+") + "</span><div><h3>" + flag + esc(stop ? stop.city || "Stop" : "Travel days") + "</h3><small>" +
          esc([arrive ? shortDay(arrive) + (depart && depart !== arrive ? " – " + shortDay(depart) : "") : "", nights ? nights + (nights === 1 ? " night" : " nights") : "", group.items.length + (group.items.length === 1 ? " event" : " events"), total ? total + (total === 1 ? " photo" : " photos") : ""].filter(Boolean).join(" · ")) +
        "</small></div>" + (stop && stop.lat != null ? '<button type="button" class="tbtn" data-action="fly" data-lat="' + stop.lat + '" data-lon="' + stop.lon + '" data-zoom="11">Map</button>' : "") + "</header>" +
        (loose.length ? '<div class="pl-photos"><small>Around ' + esc(stop.city || "here") + "</small>" + photoStrip(loose, 12) + "</div>" : "") +
        (days.length ? '<ol class="pl-days">' + days.map(function (day) {
          return '<li class="pl-day"><h4>' + esc(day === "Undated" ? day : shortDay(day)) + "</h4>" + byDay[day].map(function (item) { return placeEvent(trip, item); }).join("") + "</li>";
        }).join("") + "</ol>" : '<p class="muted pl-empty">No events here yet. Photos taken in ' + esc(stop ? stop.city : "this place") + " land on this card.</p>") +
      "</article>";
    }).join("") + "</div>";
  }
  function icsText() {
    function stamp(date, time) { return date.replace(/-/g, "") + (time ? "T" + time.replace(":", "") + "00" : ""); }
    function clean(text) { return String(text || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1"); }
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//warrendaisey.com//Travel//EN", "CALSCALE:GREGORIAN"];
    var now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    state.trips.forEach(function (trip) {
      (trip.items || []).forEach(function (item) {
        if (!item.date) return;
        lines.push("BEGIN:VEVENT", "UID:" + trip.id + "-" + item.id + "@warrendaisey.com", "DTSTAMP:" + now);
        if (item.time) {
          lines.push("DTSTART:" + stamp(item.date, item.time));
          var endDate = item.endDate || item.date;
          var endTime = item.endTime || "";
          if (!endTime) {
            var parts = item.time.split(":");
            var mins = Number(parts[0]) * 60 + Number(parts[1]) + 60;
            endTime = pad(Math.min(23, Math.floor(mins / 60))) + ":" + pad(mins >= 24 * 60 ? 59 : mins % 60);
          }
          lines.push("DTEND:" + stamp(endDate, endTime));
        } else {
          lines.push("DTSTART;VALUE=DATE:" + stamp(item.date, ""), "DTEND;VALUE=DATE:" + stamp(addIsoDays(item.endDate || item.date, 1), ""));
        }
        lines.push("SUMMARY:" + clean(kindLabel(item.kind) + ": " + item.title));
        var where = item.address || [placeName(item, "from"), placeName(item, "to")].filter(Boolean).join(" → ");
        if (where) lines.push("LOCATION:" + clean(where));
        var note = itemMeta(item, "start");
        if (note) lines.push("DESCRIPTION:" + clean((trip.title ? trip.title + " · " : "") + note));
        lines.push("END:VEVENT");
      });
    });
    lines.push("END:VCALENDAR");
    return lines.join("\r\n") + "\r\n";
  }
  function exportIcs() {
    var count = 0;
    state.trips.forEach(function (trip) { count += (trip.items || []).filter(function (item) { return item.date; }).length; });
    if (!count) { status("No dated events to export yet."); return; }
    var url = URL.createObjectURL(new Blob([icsText()], { type: "text/calendar" }));
    var link = document.createElement("a");
    link.href = url;
    link.download = "itinerary.ics";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    status("Exported " + count + " events. Open the file to add them to Apple or Google Calendar.");
  }
  function viewToggle() {
    var labels = { calendar: "Calendar", places: "Places", list: "Days", map: "Map" };
    return '<div class="seg" role="tablist" aria-label="Itinerary view">' + ["calendar", "places", "list", "map"].map(function (name) {
      return '<button type="button" data-action="itin-view" data-view="' + name + '" aria-pressed="' + (itinView === name ? "true" : "false") + '">' + labels[name] + "</button>";
    }).join("") + "</div>";
  }
  function renderItinerary() {
    var trip = chosenTrip();
    var chipsHtml = '<div class="chips">' + state.trips.slice().sort(function (a, b) { return String(b.start || "").localeCompare(String(a.start || "")); }).map(function (item) {
      return '<button type="button" class="chip" data-action="select-trip" data-id="' + esc(item.id) + '" aria-pressed="' + (trip && trip.id === item.id ? "true" : "false") + '"><i class="chip-dot" style="--c:' + tripColor(item) + '"></i>' + esc(item.title || "Trip") + '</button>';
    }).join("") + '</div>';
    if (!trip) {
      return '<p class="empty">Plan a trip with dates and destinations. Places and the flight recap use that same trip.</p><button type="button" class="primary" data-action="edit-trip">Plan a trip</button>';
    }
    if (!selectedTripId) selectedTripId = trip.id;
    locateItems(trip);
    locateRoutes(trip);
    ensureLegs(trip);
    var route = (trip.stops || []).map(function (stop) { return stop.city; }).filter(Boolean).join(" → ");
    var tripHead = '<div class="section-title"><h2>' + esc(trip.title || "Trip") + '</h2><button type="button" class="ghost" data-action="edit-trip" data-id="' + esc(trip.id) + '">Destinations</button></div>' +
      '<p class="muted">' + esc(trip.start ? shortDay(trip.start) : "") + (trip.end ? " – " + esc(shortDay(trip.end)) : "") + (route ? " · " + esc(route) : "") + '</p>' +
      '<div class="itin-mode-row">' + modePickerHtml(tripMode(trip), trip.id) + '</div>';
    if (itinView === "calendar") return viewToggle() + photoBar(true) + renderCalendar(trip);
    if (itinView === "places") {
      return viewToggle() + chipsHtml + tripHead +
        '<div class="actions"><button type="button" class="ghost" data-action="add-item" data-trip="' + esc(trip.id) + '">Add item</button></div>' +
        photoBar() + renderPlaces(trip);
    }
    var body = itinView === "map"
      ? (focusDay ? dayBody(trip, focusDay) : '<p class="muted">The map shows this trip. Tap a day in Calendar, or stay here and follow the stops.</p>')
      : listDays(trip).map(function (day) {
        var city = dayCity(trip, day);
        return '<section class="day"><h3>' + esc(shortDay(day)) + (city ? " · " + esc(city) : "") + '</h3>' + dayBody(trip, day) + "</section>";
      }).join("") || '<p class="empty">Add a flight, stay, or plan for a day.</p>';
    var summary = itinView === "map" ? "" :
      todayBlock(trip) + tripHead +
      '<button type="button" class="ghost" data-action="add-item" data-trip="' + esc(trip.id) + '">Add item</button>' + photoBar();
    return viewToggle() + chipsHtml + summary + body;
  }
  function tripRows() {
    return state.trips.slice().sort(function (a, b) { return String(b.start || "").localeCompare(String(a.start || "")); }).map(function (trip) {
      var route = (trip.stops || []).map(function (stop) { return stop.city; }).filter(Boolean).join(" → ");
      return '<button type="button" class="trip" data-action="edit-trip" data-id="' + esc(trip.id) + '"><span><strong>' + esc(trip.title || route || "Trip") + '</strong><br><small>' +
        esc(trip.start || "") + (trip.end ? " – " + esc(trip.end) : "") + " · " + esc(route) + '</small></span></button>';
    }).join("");
  }
  function renderMapStats() {
    var node = document.getElementById("map-stats");
    if (!node || !stats) return;
    if (placesStatus === "upcoming") {
      node.textContent = stats.upcomingCountryCount + " upcoming " + (stats.upcomingCountryCount === 1 ? "country" : "countries") + " · " + stats.upcomingWorldPercent.toFixed(1) + "% · " + stats.upcomingContinentCount + " of 7 continents";
      return;
    }
    node.textContent = stats.countryCount + " countries · " + stats.worldPercent.toFixed(1) + "% · " + stats.continentCount + " of 7 continents";
  }

  function refresh() {
    stats = TravelStats.compute(state, currentPeriod());
    renderPanel();
    renderMapStats();
    paintMap();
    syncHome();
    refreshBadges();
    if (view === "recap" && recap && recap.snapshot().phase !== "play") recap.build(state.home, TravelStats.legs(state));
    if (view === "itinerary" && fitNext) { fitNext = false; fitRoute(); }
    persist();
  }

  function sectionFromHash() {
    var raw = (location.hash || "").replace(/^#/, "");
    var title = /^title\/(places|contacts|recap|itinerary)$/.exec(raw);
    if (title) return title[1];
    return SECTIONS.indexOf(raw) >= 0 ? raw : "places";
  }
  function applyOpen(next, fromPop) {
    if (SECTIONS.indexOf(next) < 0) next = "places";
    var leavingRecap = view === "recap" && next !== "recap";
    if (map && view !== "recap" && next === "recap") {
      var center = map.getCenter();
      savedView = { center: [center.lng, center.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    }
    view = next;
    if (next === "itinerary") fitNext = true;
    var shellNode = document.getElementById("shell");
    if (shellNode) {
      shellNode.dataset.open = view;
      shellNode.dataset.itin = itinView;
    }
    var hud = document.getElementById("hud");
    if (hud) hud.hidden = view !== "recap";
    if (view !== "recap" && recap) recap.pause();
    if (window.travelSpace && window.travelSpace.active && window.travelSpace.active()) window.travelSpace.close();
    syncLayers();
    renderPanel();
    syncHome();
    refreshBadges();
    refreshClusterLabels();
    if (view === "recap" && recap) recap.build(state.home, TravelStats.legs(state));
    if (!fromPop && location.hash !== "#" + view) history.replaceState({ t: view }, "", "#" + view);
    requestAnimationFrame(function () {
      if (!map) return;
      map.resize();
      if (leavingRecap && savedView && view !== "recap") map.jumpTo(savedView);
      if (view === "itinerary" && fitNext) { fitNext = false; fitRoute(); }
    });
  }
  function readHash(fromPop) {
    applyOpen(sectionFromHash(), fromPop);
  }

  function openSheet(html) {
    var dialog = document.getElementById("sheet");
    dialog.innerHTML = '<div class="sheet-body"><button type="button" class="sheet-x" data-action="close-sheet" aria-label="Close">×</button>' + html + '</div>';
    sheetDirty = false;
    if (!dialog.open) dialog.showModal();
  }
  function closeSheet() {
    var dialog = document.getElementById("sheet");
    sheetDirty = false;
    if (fullUrl) { URL.revokeObjectURL(fullUrl); fullUrl = ""; }
    if (dialog && dialog.open) dialog.close();
  }
  function requestClose() {
    if (sheetDirty && !window.confirm("Close without saving your changes?")) return;
    closeSheet();
  }

  function openPeople() {
    openSheet('<h2>People</h2>' + peopleRows() + '<button type="button" class="primary" data-action="import">Import vCard or CSV</button>');
  }
  function openContact(id) {
    var contact = findContact(id);
    if (!contact) return;
    var address = contact.address || {};
    openSheet(
      '<h2>' + esc(contact.name || "Contact") + '</h2>' +
      '<p class="muted">' + esc([address.formatted, contact.org, (contact.phones || []).join(" · "), (contact.emails || []).join(" · ")].filter(Boolean).join("\n")).replace(/\n/g, "<br>") + '</p>' +
      '<form class="stack" data-form="contact" data-id="' + esc(contact.id) + '">' +
        '<label>City<input name="city" value="' + esc(contact.cityOverride || address.city || "") + '" placeholder="City"></label>' +
        '<div class="actions"><button class="primary" type="submit">Locate city</button><button type="button" class="ghost" data-action="drop-pin" data-id="' + esc(contact.id) + '">Drop pin</button></div>' +
        '<button type="button" class="danger" data-action="delete-contact" data-id="' + esc(contact.id) + '">Remove</button>' +
      '</form>'
    );
  }
  function openSettings() {
    var home = state.home;
    var coords = home.lat != null && home.lon != null ? (home.lat.toFixed(4) + ", " + home.lon.toFixed(4)) : "Not located";
    openSheet(
      '<h2>Home Base</h2><p class="muted">All travel distances, map arcs, and flight recaps start from your Home Base (' + esc(coords) + ').</p>' +
      '<form class="stack" data-form="settings">' +
        '<label>City<input name="name" value="' + esc(home.name) + '" required></label>' +
        '<label>State / Region<input name="admin" value="' + esc((TravelGeo.state(home.admin) || {}).name || home.admin || "") + '" placeholder="e.g. Pennsylvania"></label>' +
        '<label>Country<input name="country" value="' + esc((TravelGeo.country(home.country) || {}).name || home.country) + '"></label>' +
        '<label>Street address (private, synced behind your key)<input name="address" value="' + esc(home.address || "") + '" placeholder="Optional"></label>' +
        '<button class="primary" type="submit">Save Home Base</button>' +
      '</form>' +
      '<div class="actions"><button type="button" class="ghost" data-action="retry-sync">Sync now</button></div>' +
      '<p class="muted">Trips, Home Base, and places sync behind your assistant key and stay encrypted on-device. World percent uses 195 countries (193 UN members + Vatican City &amp; Palestine).</p>' +
      '<button type="button" class="danger" data-action="erase">Erase data on this device</button>'
    );
  }
  function openCountry(iso) {
    var info = TravelGeo.country(iso) || { iso: iso, name: iso, lat: null, lon: null };
    var row = (stats.countries || []).filter(function (item) { return item.iso === iso; })[0];
    var marked = !!(state.marks.countries || {})[iso];
    var trips = state.trips.filter(function (trip) {
      return (trip.stops || []).some(function (stop) { return stop.country === iso; });
    });
    var mi = info.lat != null ? milesFromHome(info.lat, info.lon) : null;
    openSheet(
      '<h2>' + TravelGeo.flag(iso) + ' ' + esc(info.name) + '</h2>' +
      '<p class="muted">' + [row && row.days ? row.days + ' days' : 'Marked as visited', mi != null ? formatMiles(mi) + ' from Home Base' : ''].filter(Boolean).join(' · ') + '</p>' +
      (trips.length ? trips.map(function (trip) {
        return '<button type="button" class="row" data-action="jump-trip" data-id="' + esc(trip.id) + '"><span><strong>' + esc(trip.title || trip.start) + '</strong><br><small>' + esc([trip.start, trip.end].filter(Boolean).join(" → ")) + '</small></span><strong class="days">Open →</strong></button>';
      }).join("") : '<p class="empty">No dated trip yet.</p>') +
      '<div class="actions"><button type="button" class="primary" data-action="toggle-country" data-iso="' + esc(iso) + '">' + (marked ? "Unmark" : "Mark visited") + '</button>' +
      (info.lat != null ? '<button type="button" class="ghost" data-action="fly" data-lat="' + info.lat + '" data-lon="' + info.lon + '" data-zoom="3.6">Center map</button>' : '') +
      '</div>'
    );
  }
  function openCityDetail(name, country, lat, lon) {
    var mi = lat != null && lon != null ? milesFromHome(lat, lon) : null;
    var matchingTrips = state.trips.filter(function (trip) {
      return (trip.stops || []).some(function (s) { return TravelGeo.norm(s.city) === TravelGeo.norm(name); });
    });
    var markIdx = (state.marks.cities || []).findIndex(function (c) { return TravelGeo.norm(c.name) === TravelGeo.norm(name); });
    var markedCity = markIdx >= 0 ? state.marks.cities[markIdx] : null;
    var statusTag = matchingTrips.length ? tripStatus(matchingTrips[0]) : (markedCity && markedCity.status || "visited");
    openSheet(
      '<h2>' + esc(name) + '</h2>' +
      '<p class="muted">' + [country || "", statusTag === "upcoming" ? "Upcoming" : "Visited", mi != null ? formatMiles(mi) + " from Home Base" : ""].filter(Boolean).join(" · ") + '</p>' +
      (markedCity && markedCity.note ? '<p>' + esc(markedCity.note) + '</p>' : '') +
      (matchingTrips.length ? matchingTrips.map(function (trip) {
        return '<button type="button" class="row" data-action="jump-trip" data-id="' + esc(trip.id) + '"><span><strong>' + esc(trip.title || name) + '</strong><br><small>' + esc([trip.start, trip.end].filter(Boolean).join(" → ")) + '</small></span><strong class="days">Itinerary →</strong></button>';
      }).join("") : '<p class="empty">Pinned place.</p>') +
      '<div class="actions">' +
        (lat != null && lon != null ? '<button type="button" class="primary" data-action="fly" data-lat="' + lat + '" data-lon="' + lon + '" data-zoom="6">Show on map</button>' : '') +
        (matchingTrips.length ? '<button type="button" class="ghost" data-action="edit-trip" data-id="' + esc(matchingTrips[0].id) + '">Edit trip</button>' : '') +
        (markedCity ? '<button type="button" class="danger" data-action="delete-city" data-name="' + esc(markedCity.name) + '">Delete pin</button>' : '') +
      '</div>'
    );
  }
  function openPicker(kind) {
    var title = kind === "state" ? "US state" : "Country";
    openSheet('<h2>' + title + '</h2><label>Search<input id="place-q" placeholder="' + title + '"></label><div id="place-list" class="stack"></div>');
    filterPlaceList("", kind);
    document.getElementById("place-q").focus();
  }
  function filterPlaceList(query, kind) {
    var list = document.getElementById("place-list");
    if (!list) return;
    kind = kind || list.dataset.kind || "country";
    list.dataset.kind = kind;
    var q = TravelGeo.norm(query);
    var html = "";
    if (kind === "state") {
      html = TravelMeta.states.filter(function (item) { return !q || TravelGeo.norm(item.name).indexOf(q) >= 0 || item.postal.toLowerCase().indexOf(q) === 0; }).slice(0, 12).map(function (item) {
        var on = !!state.marks.states[item.postal];
        return '<button type="button" class="row" data-action="toggle-state" data-postal="' + item.postal + '"><span>' + esc(item.name) + '</span><small>' + (on ? "Marked" : "Mark") + '</small></button>';
      }).join("");
    } else {
      html = TravelMeta.countries.filter(function (item) { return !q || TravelGeo.norm(item.name).indexOf(q) >= 0; }).slice(0, 12).map(function (item) {
        var on = !!state.marks.countries[item.iso];
        return '<button type="button" class="row" data-action="toggle-country" data-iso="' + item.iso + '"><span>' + TravelGeo.flag(item.iso) + ' ' + esc(item.name) + '</span><small>' + (on ? "Marked" : "Mark") + '</small></button>';
      }).join("");
    }
    list.innerHTML = html || '<p class="empty">No matches.</p>';
  }
  function openCityForm() {
    openSheet(
      '<h2>Add place</h2>' +
      '<form class="stack" data-form="city">' +
        '<label>City / Place<input name="name" placeholder="e.g. Kyoto" required></label>' +
        '<label>Country<input name="country" placeholder="e.g. Japan"></label>' +
        '<label>Status<select name="status"><option value="visited">Visited</option><option value="upcoming">Upcoming</option></select></label>' +
        '<label>Notes<input name="note" placeholder="Optional note"></label>' +
        '<div class="dates"><label>Lat (optional)<input name="lat" type="number" step="any" placeholder="Auto"></label><label>Lon (optional)<input name="lon" type="number" step="any" placeholder="Auto"></label></div>' +
        '<button class="primary" type="submit">Add place</button>' +
      '</form>'
    );
  }
  function openTrip(id) {
    var trip = id ? findTrip(id) : { id: "", title: "", start: "", end: "", stops: [{ id: uid(), city: "", country: "", admin: "", arrive: "", depart: "" }] };
    if (!trip) return;
    if (!trip.stops || !trip.stops.length) trip.stops = [{ id: uid(), city: "", country: "", admin: "" }];
    var stops = trip.stops.map(function (stop) {
      var country = TravelGeo.country(stop.country);
      var admin = TravelGeo.state(stop.admin);
      return '<div class="stop"><div class="stop-tools"><button type="button" class="tbtn" data-action="field-up">Up</button><button type="button" class="tbtn" data-action="field-down">Down</button></div><label>City<input class="stop-city" value="' + esc(stop.city || "") + '"></label>' +
        '<label>Country<input class="stop-country" value="' + esc(country ? country.name : (stop.country || "")) + '"></label>' +
        '<label>State<input class="stop-admin" value="' + esc(admin ? admin.name : (stop.admin || "")) + '" placeholder="US only"></label>' +
        '<div class="dates"><label>Arrive<input class="stop-arrive" type="date" value="' + esc(stop.arrive || "") + '"></label><label>Leave<input class="stop-depart" type="date" value="' + esc(stop.depart || "") + '"></label></div></div>';
    }).join("");
    openSheet(
      '<h2>' + (id ? "Edit trip" : "Add trip") + '</h2>' +
      '<form class="stack" data-form="trip" data-id="' + esc(trip.id || "") + '">' +
        '<label>Title<input name="title" value="' + esc(trip.title || "") + '"></label>' +
        '<div class="dates"><label>Start<input name="start" type="date" value="' + esc(trip.start || "") + '" required></label><label>End<input name="end" type="date" value="' + esc(trip.end || "") + '"></label></div>' +
        '<div class="mode-field"><span class="mode-field-lbl">Travel mode</span><input type="hidden" name="mode" value="' + esc(tripMode(trip)) + '">' + modePickerHtml(tripMode(trip), "") + '</div>' +
        '<div id="stops">' + stops + '</div>' +
        '<button type="button" class="ghost" data-action="add-stop">Add stop</button>' +
        '<button class="primary" type="submit">Save trip</button>' +
        (id ? '<button type="button" class="danger" data-action="delete-trip" data-id="' + esc(id) + '">Delete trip</button>' : '') +
      '</form>'
    );
  }

  function onClick(event) {
    var btn = event.target.closest("[data-action]");
    if (!btn) return;
    var action = btn.dataset.action;
    if (action === "close-sheet") requestClose();
    else if (action === "cycle-trip-mode") {
      var cTrip = findTrip(btn.dataset.id);
      if (cTrip) {
        var curM = tripMode(cTrip);
        var nextM = TRAVEL_MODE_ORDER[(TRAVEL_MODE_ORDER.indexOf(curM) + 1) % TRAVEL_MODE_ORDER.length];
        cTrip.mode = nextM;
        refresh();
        status((cTrip.title || "Trip") + " · " + TRAVEL_MODES[nextM].label);
      }
    }
    else if (action === "set-trip-mode") {
      var sTrip = findTrip(btn.dataset.id);
      var targetM = TravelStats.normalizeMode(btn.dataset.mode);
      if (sTrip && tripMode(sTrip) !== targetM) {
        sTrip.mode = targetM;
        refresh();
        status((sTrip.title || "Trip") + " · " + TRAVEL_MODES[targetM].label);
      }
    }
    else if (action === "pick-form-mode") {
      var picker = btn.closest(".mode-picker");
      var fieldWrap = btn.closest(".mode-field");
      var pickedM = TravelStats.normalizeMode(btn.dataset.mode);
      if (picker) {
        Array.prototype.forEach.call(picker.querySelectorAll(".mode-opt"), function (el) {
          el.setAttribute("aria-pressed", el.dataset.mode === pickedM ? "true" : "false");
        });
      }
      if (fieldWrap) {
        var hidden = fieldWrap.querySelector('input[name="mode"]');
        if (hidden) hidden.value = pickedM;
      }
    }
    else if (action === "open") applyOpen(btn.dataset.section, false);
    else if (action === "itin-view") {
      itinView = btn.dataset.view || "calendar";
      try { localStorage.setItem("wd-travel-itin-view", itinView); } catch (err) {}
      renderPanel();
      var panelTop = document.getElementById("panel");
      if (panelTop) panelTop.scrollTop = 0;
      requestAnimationFrame(function () { if (map) { map.resize(); if (itinView !== "list") fitRoute(); } });
    }
    else if (action === "cal-mode") {
      calMode = btn.dataset.mode || (calMode === "month" ? "week" : "month");
      if (focusDay) calCursor = focusDay.slice(0, 7) + "-01";
      renderPanel();
    }
    else if (action === "cal-today") {
      focusDay = isoToday(new Date());
      calCursor = focusDay.slice(0, 7) + "-01";
      renderPanel();
    }
    else if (action === "cal-trip") {
      var pickedTrip = findTrip(btn.dataset.id);
      if (pickedTrip && pickedTrip.start) {
        selectedTripId = pickedTrip.id;
        focusDay = pickedTrip.start;
        calCursor = focusDay.slice(0, 7) + "-01";
        fitNext = true;
        refresh();
      }
    }
    else if (action === "cal-step") {
      focusDay = addIsoDays(focusDay || isoToday(new Date()), Number(btn.dataset.dir) || 1);
      calCursor = focusDay.slice(0, 7) + "-01";
      var stepTrips = tripsFor(focusDay);
      if (stepTrips.length && stepTrips.every(function (item) { return item.id !== selectedTripId; })) { selectedTripId = stepTrips[0].id; fitNext = true; }
      refresh();
    }
    else if (action === "export-ics") exportIcs();
    else if (action === "show-city") {
      var clat = btn.dataset.lat ? Number(btn.dataset.lat) : null;
      var clon = btn.dataset.lon ? Number(btn.dataset.lon) : null;
      openCityDetail(btn.dataset.name || "", btn.dataset.country || "", clat, clon);
    }
    else if (action === "delete-city") {
      var cname = btn.dataset.name || "";
      state.marks.cities = (state.marks.cities || []).filter(function (c) { return c.name !== cname; });
      closeSheet();
      refresh();
      status("Removed " + cname + ".");
    }
    else if (action === "center-home") {
      if (map && state && state.home && state.home.lat != null) {
        map.flyTo({ center: [state.home.lon, state.home.lat], zoom: 4.6, duration: 700 });
        status("Centered on Home Base (" + homeLabel() + ").");
      }
    }
    else if (action === "toggle-arcs") {
      showArcs = !showArcs;
      try { localStorage.setItem("wd-travel-arcs", showArcs ? "1" : "0"); } catch (e) {}
      syncArcsSwitch();
      syncLayers();
      paintMap();
    }
    else if (action === "places-status") {
      placesStatus = btn.dataset.status || "all";
      refresh();
    }
    else if (action === "cycle-sheet") {
      sheetMode = sheetMode === "half" ? "full" : (sheetMode === "full" ? "peek" : "half");
      var sh = document.getElementById("shell");
      if (sh) sh.dataset.sheet = sheetMode;
      renderPanel();
      if (map) setTimeout(function () { map.resize(); }, 80);
    }
    else if (action === "jump-trip") {
      selectedTripId = btn.dataset.id || "";
      closeSheet();
      applyOpen("itinerary");
    }
    else if (action === "retry-sync") {
      status("Syncing…");
      pushCloudState().then(function () { if (!syncError) status("Synced."); });
    }
    else if (action === "add-photos") { var photoInput = document.getElementById("photo-file"); if (photoInput && !photoBusy) photoInput.click(); }
    else if (action === "rematch-photos") rematchPhotos();
    else if (action === "photo") openPhoto(btn.dataset.pid);
    else if (action === "delete-photo") deletePhoto(btn.dataset.pid);
    else if (action === "cal-shift") {
      var dir = Number(btn.dataset.dir) || 1;
      if (calMode === "day") {
        focusDay = addIsoDays(focusDay || isoToday(new Date()), dir);
        calCursor = focusDay.slice(0, 7) + "-01";
      } else if (calMode === "week") {
        focusDay = addIsoDays(focusDay || calCursor || isoToday(new Date()), dir * 7);
        calCursor = focusDay.slice(0, 7) + "-01";
      } else {
        var parts = (calCursor || isoToday(new Date())).split("-");
        calCursor = isoToday(new Date(Number(parts[0]), Number(parts[1]) - 1 + dir, 1));
      }
      renderPanel();
    }
    else if (action === "cal-day") {
      focusDay = btn.dataset.day;
      var covering = tripsOn(focusDay);
      if (covering.length && (!chosenTrip() || covering.every(function (item) { return item.id !== chosenTrip().id; }))) selectedTripId = covering[0].id;
      fitNext = true;
      refresh();
      requestAnimationFrame(function () {
        var panelNode = document.getElementById("panel");
        var section = panelNode && panelNode.querySelector(".day");
        if (!panelNode || !section) return;
        var top = section.getBoundingClientRect().top - panelNode.getBoundingClientRect().top + panelNode.scrollTop;
        panelNode.scrollTop = Math.max(0, top - 8);
      });
    }
    else if (action === "move-item") moveItem(btn.dataset.trip, btn.dataset.id, Number(btn.dataset.dir));
    else if (action === "move-stop") moveStop(btn.dataset.trip, btn.dataset.id, Number(btn.dataset.dir));
    else if (action === "field-up" || action === "field-down") moveStopField(btn, action === "field-up" ? -1 : 1);
    else if (action === "import-tab") setImportTab(btn.dataset.tab);
    else if (action === "analyze-shots") { var shots = document.getElementById("shot-file"); if (shots) shots.click(); }
    else if (action === "read-shots") scanImages(importShots.slice());
    else if (action === "remove-shot") {
      importShots.splice(Number(btn.dataset.index), 1);
      renderImportShots();
      setImportStatus(importShots.length ? importShots.length + " image" + (importShots.length === 1 ? "" : "s") + " ready." : "");
    }
    else if (action === "toggle-contacts") {
      if (view === "places" || view === "itinerary" || view === "recap") {
        try { localStorage.setItem(peoplePref(view), contactsShown() ? "0" : "1"); } catch (err) {}
        syncPeopleSwitch();
        syncLayers();
        refreshClusterLabels();
      }
    }
    else if (action === "period") { state.period = btn.dataset.period; refresh(); }
    else if (action === "import-trip") openImport();
    else if (action === "analyze-text") analyzeText();
    else if (action === "analyze-pdf") document.getElementById("pdf-file").click();
    else if (action === "retry-parse") retryImport();
    else if (action === "save-import") saveImport(btn.dataset.mode);
    else if (action === "people") openPeople();
    else if (action === "import") document.getElementById("file").click();
    else if (action === "settings") openSettings();
    else if (action === "lock") {
      if (previewMode) location.href = location.pathname;
      else if (window.WdGate) WdGate.lock();
    } else if (action === "contact") openContact(btn.dataset.id);
    else if (action === "edit-trip") openTrip(btn.dataset.id || "");
    else if (action === "select-trip") { selectedTripId = btn.dataset.id; focusDay = ""; fitNext = true; refresh(); }
    else if (action === "add-item") openItem(btn.dataset.trip, "");
    else if (action === "edit-item") openItem(btn.dataset.trip, btn.dataset.id);
    else if (action === "add-country") openPicker("country");
    else if (action === "add-state") openPicker("state");
    else if (action === "add-city") openCityForm();
    else if (action === "show-country") openCountry(btn.dataset.iso);
    else if (action === "show-state") fly(stateCoord(btn.dataset.postal), 5);
    else if (action === "toggle-country") toggleCountry(btn.dataset.iso);
    else if (action === "toggle-state") toggleState(btn.dataset.postal);
    else if (action === "fly") { fly({ lat: Number(btn.dataset.lat), lon: Number(btn.dataset.lon) }, Number(btn.dataset.zoom) || 4); closeSheet(); }
    else if (action === "drop-pin") beginPin(btn.dataset.id);
    else if (action === "delete-contact") { state.contacts = state.contacts.filter(function (c) { return c.id !== btn.dataset.id; }); closeSheet(); refresh(); }
    else if (action === "delete-trip") { state.trips = state.trips.filter(function (t) { return t.id !== btn.dataset.id; }); if (selectedTripId === btn.dataset.id) selectedTripId = ""; closeSheet(); refresh(); }
    else if (action === "delete-item") deleteItem(btn.dataset.trip, btn.dataset.id);
    else if (action === "erase") confirmErase();
    else if (action === "erase-yes") doErase();
    else if (action === "add-stop") addStopField();
  }
  function onSubmit(event) {
    var form = event.target;
    if (!form.dataset || !form.dataset.form) return;
    event.preventDefault();
    if (form.dataset.form === "import-draft") { analyzeText(); return; }
    if (form.dataset.form === "trip") saveTrip(form);
    else if (form.dataset.form === "item") saveItem(form);
    else if (form.dataset.form === "contact") saveContact(form);
    else if (form.dataset.form === "settings") saveSettings(form);
    else if (form.dataset.form === "city") saveCity(form);
  }
  function addStopField() {
    var box = document.getElementById("stops");
    if (!box) return;
    var node = document.createElement("div");
    node.className = "stop";
    node.innerHTML = '<div class="stop-tools"><button type="button" class="tbtn" data-action="field-up">Up</button><button type="button" class="tbtn" data-action="field-down">Down</button></div><label>City<input class="stop-city"></label><label>Country<input class="stop-country"></label><label>State<input class="stop-admin" placeholder="US only"></label><div class="dates"><label>Arrive<input class="stop-arrive" type="date"></label><label>Leave<input class="stop-depart" type="date"></label></div>';
    box.appendChild(node);
    sheetDirty = true;
  }
  function moveStopField(btn, dir) {
    var stop = btn.closest(".stop");
    var box = document.getElementById("stops");
    if (!stop || !box) return;
    if (dir < 0 && stop.previousElementSibling) box.insertBefore(stop, stop.previousElementSibling);
    if (dir > 0 && stop.nextElementSibling) box.insertBefore(stop.nextElementSibling, stop);
    sheetDirty = true;
  }
  function moveItem(tripId, itemId, dir) {
    var trip = findTrip(tripId);
    if (!trip) return;
    var item = (trip.items || []).filter(function (entry) { return entry.id === itemId; })[0];
    if (!item) return;
    var list = (trip.items || []).filter(function (entry) { return onDay(entry, item.date); }).sort(function (a, b) {
      return String(a.time || "99:99").localeCompare(String(b.time || "99:99"));
    });
    var index = list.indexOf(item);
    var other = list[index + dir];
    if (!other) return;
    var time = item.time;
    item.time = other.time;
    other.time = time;
    if (item.time === other.time) {
      var first = trip.items.indexOf(item);
      var second = trip.items.indexOf(other);
      trip.items[first] = other;
      trip.items[second] = item;
    }
    trip.legs = (trip.legs || []).filter(function (leg) {
      return leg.from !== item.id && leg.to !== item.id && leg.from !== other.id && leg.to !== other.id;
    });
    refresh();
  }
  function moveStop(tripId, stopId, dir) {
    var trip = findTrip(tripId);
    if (!trip) return;
    var index = -1;
    trip.stops.forEach(function (stop, i) { if (stop.id === stopId) index = i; });
    var next = index + dir;
    if (index < 0 || next < 0 || next >= trip.stops.length) return;
    var swap = trip.stops[index];
    trip.stops[index] = trip.stops[next];
    trip.stops[next] = swap;
    trip.legs = [];
    refresh();
  }
  function setLegMode(select) {
    var trip = chosenTrip();
    if (!trip) return;
    var key = select.dataset.key;
    var parts = key.split(">");
    trip.legs = (trip.legs || []).filter(function (leg) { return leg.key !== key; });
    trip.legs.push({ key: key, from: parts[0], to: parts[1], mode: select.value, minutes: 0, stale: true, estimate: true });
    ensureLegs(trip);
  }
  function saveContact(form) {
    var contact = findContact(form.dataset.id);
    if (!contact) return;
    contact.cityOverride = form.city.value.trim();
    contact.geoSource = "";
    closeSheet();
    queueLocate(contact);
    refresh();
  }
  function saveSettings(form) {
    var country = TravelGeo.matchCountry(form.country.value.trim());
    var admin = TravelGeo.matchState(form.admin.value.trim());
    state.home.name = form.name.value.trim() || "Home";
    if (country) state.home.country = country.iso;
    state.home.admin = admin ? admin.postal : "";
    state.home.address = (form.address && form.address.value.trim()) || "";
    var query = [state.home.address || state.home.name, admin && admin.name, country && country.name].filter(Boolean).join(", ");
    closeSheet();
    status("Locating " + state.home.name + "…");
    TravelGeo.search(query).then(function (hit) {
      if (hit) { state.home.lat = hit.lat; state.home.lon = hit.lon; }
      refresh();
      if (map && state.home.lat != null) map.flyTo({ center: [state.home.lon, state.home.lat], zoom: 4.5, duration: 700 });
      status("Home Base set to " + homeLabel() + ".");
    }, function () { refresh(); status("Couldn’t locate that address. Coordinates unchanged."); });
  }
  function saveCity(form) {
    var name = form.name.value.trim();
    if (!name) return;
    var country = TravelGeo.matchCountry(form.country.value.trim());
    var latVal = form.lat && form.lat.value.trim() ? Number(form.lat.value) : null;
    var lonVal = form.lon && form.lon.value.trim() ? Number(form.lon.value) : null;
    var city = {
      name: name,
      country: country ? country.iso : "",
      status: (form.status && form.status.value) || "visited",
      note: (form.note && form.note.value.trim()) || "",
      lat: isFinite(latVal) && latVal !== null ? latVal : null,
      lon: isFinite(lonVal) && lonVal !== null ? lonVal : null
    };
    state.marks.cities.push(city);
    closeSheet();
    refresh();
    if (city.lat != null && city.lon != null) {
      fly({ lat: city.lat, lon: city.lon }, 5.5);
      status(name + " added.");
      return;
    }
    status("Locating " + name + "…");
    TravelGeo.search([name, country && country.name].filter(Boolean).join(", ")).then(function (hit) {
      if (hit) {
        city.lat = hit.lat; city.lon = hit.lon;
        if (!city.country && hit.country) city.country = hit.country;
        refresh();
        fly({ lat: city.lat, lon: city.lon }, 5.5);
        status(name + " added.");
      } else {
        status("Added " + name + " — you can add coordinates later if needed.");
      }
    }, function () { status("Added " + name + " — couldn’t locate it yet."); });
  }
  function saveTrip(form) {
    var nodes = form.querySelectorAll(".stop");
    var stops = [];
    for (var i = 0; i < nodes.length; i++) {
      var city = nodes[i].querySelector(".stop-city").value.trim();
      var countryName = nodes[i].querySelector(".stop-country").value.trim();
      var adminName = nodes[i].querySelector(".stop-admin").value.trim();
      if (!city && !countryName) continue;
      var country = TravelGeo.matchCountry(countryName);
      if (countryName && !country) { status("Unknown country “" + countryName + "”."); return; }
      var admin = TravelGeo.matchState(adminName);
      stops.push({
        id: uid(),
        city: city,
        country: country ? country.iso : "",
        admin: admin ? admin.postal : "",
        arrive: nodes[i].querySelector(".stop-arrive").value,
        depart: nodes[i].querySelector(".stop-depart").value,
        countryName: country ? country.name : countryName,
        adminName: admin ? admin.name : ""
      });
    }
    if (!stops.length) { status("Add a city or a country."); return; }
    var trip = {
      id: form.dataset.id || uid(),
      title: form.title.value.trim(),
      start: form.start.value,
      end: form.end.value || form.start.value,
      mode: TravelStats.normalizeMode(form.mode && form.mode.value),
      stops: stops
    };
    if (trip.end < trip.start) { status("The end date is before the start."); return; }
    closeSheet();
    status("Locating stops…");
    var chain = Promise.resolve();
    stops.forEach(function (stop) {
      chain = chain.then(function () {
        var key = TravelGeo.norm([stop.city, stop.adminName, stop.countryName].filter(Boolean).join(", "));
        if (state.geoCache[key]) {
          stop.lat = state.geoCache[key].lat;
          stop.lon = state.geoCache[key].lon;
          return;
        }
        return TravelGeo.search([stop.city, stop.adminName, stop.countryName].filter(Boolean).join(", ")).then(function (hit) {
          if (!hit) return;
          state.geoCache[key] = { lat: hit.lat, lon: hit.lon, country: hit.country, admin: hit.admin };
          stop.lat = hit.lat;
          stop.lon = hit.lon;
          if (!stop.country && hit.country) stop.country = hit.country;
        }, function () {
          stop.locateFailed = true;
        });
      });
    });
    chain.then(function () {
      stops.forEach(function (stop) { delete stop.countryName; delete stop.adminName; });
      var existing = findTrip(trip.id);
      trip.items = existing && existing.items ? existing.items : [];
      if (existing) state.trips = state.trips.map(function (item) { return item.id === trip.id ? trip : item; });
      else state.trips.push(trip);
      selectedTripId = trip.id;
      fitNext = true;
      if (!trip.title) trip.title = stops.map(function (stop) { return stop.city; }).filter(Boolean).join(", ");
      refresh();
      var missed = stops.some(function (stop) { return stop.locateFailed; });
      stops.forEach(function (stop) { delete stop.locateFailed; });
      status(missed ? "Trip saved. A stop couldn’t be located — pin it on the map if you want." : "Trip saved.");
    }, function () { status("The trip couldn’t be saved. Try again."); });
  }
  function toggleCountry(iso) {
    state.marks.countries[iso] = !state.marks.countries[iso];
    if (!state.marks.countries[iso]) delete state.marks.countries[iso];
    refresh();
    if (document.getElementById("place-list")) filterPlaceList((document.getElementById("place-q") || {}).value || "", "country");
    else openCountry(iso);
  }
  function toggleState(postal) {
    state.marks.states[postal] = !state.marks.states[postal];
    if (!state.marks.states[postal]) delete state.marks.states[postal];
    refresh();
    if (document.getElementById("place-list")) filterPlaceList((document.getElementById("place-q") || {}).value || "", "state");
  }
  function stateCoord(postal) {
    var item = TravelGeo.state(postal);
    return item ? { lat: item.lat, lon: item.lon } : null;
  }
  function fly(place, zoom) {
    if (!map || !place || place.lat == null) return;
    map.flyTo({ center: [place.lon, place.lat], zoom: zoom || 4, essential: true });
  }
  function beginPin(id) {
    placingId = id;
    closeSheet();
    if (view !== "contacts") applyOpen("contacts", false);
    status("Tap the map to place this contact.");
    if (map) map.getCanvas().style.cursor = "crosshair";
  }
  function workerPost(path, body, missing) {
    if (!window.WdApi) return Promise.reject(new Error("Unlock code failed to load."));
    if (!keySecret && !previewMode) return Promise.reject(new Error("Unlock with the key file before sending a trip to the parser."));
    return WdApi.request("recipes", path, { method: "POST", body: body }).then(function (res) {
      var json = res.json || {};
      if (!res.ok) {
        var deployed = res.status === 0 || res.status === 404 || res.status === 503;
        var message = deployed && !json.error ? missing : (json.error || "The parser answered " + res.status + ".");
        if (res.status === 503 || /not bound|no assistant key/i.test(message)) message = "The travel parser isn’t ready yet. " + message;
        throw new Error(message);
      }
      if (!json.trip) throw new Error("The parser returned nothing to review.");
      return json;
    }, function () {
      throw new Error("Couldn’t reach the parser. Check your connection, then try again.");
    });
  }
  function parseMessage(message) {
    importDraft = importDraft || { text: "" };
    importDraft.text = message;
    return workerPost(PARSE_PATH, { text: message }, "The travel parser isn’t on the recipes worker yet. Redeploy wd-recipes, then try again.");
  }
  function loadScript(src, ready) {
    return new Promise(function (resolve, reject) {
      if (ready()) { resolve(); return; }
      var script = document.createElement("script");
      script.src = src;
      script.onload = function () { if (ready()) resolve(); else reject(new Error("That reader didn’t start.")); };
      script.onerror = function () { reject(new Error("That reader didn’t load.")); };
      document.head.appendChild(script);
    });
  }
  function loadPdfJs() {
    return loadScript("vendor/pdf.min.js", function () { return !!window.pdfjsLib; }).then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
      return window.pdfjsLib;
    });
  }
  function loadMammoth() {
    return loadScript("vendor/mammoth.browser.min.js", function () { return !!(window.mammoth && window.mammoth.extractRawText); }).then(function () {
      return window.mammoth;
    });
  }
  function textFromPdf(file) {
    return file.arrayBuffer().then(function (buf) {
      return loadPdfJs().then(function (pdfjs) { return pdfjs.getDocument({ data: buf }).promise; });
    }).then(function (doc) {
      var chain = Promise.resolve("");
      var pageNo;
      for (pageNo = 1; pageNo <= doc.numPages; pageNo++) {
        (function (n) {
          chain = chain.then(function (text) {
            return doc.getPage(n).then(function (page) {
              return page.getTextContent().then(function (content) {
                return text + "\n" + content.items.map(function (item) { return item.str + (item.hasEOL ? "\n" : " "); }).join("");
              });
            });
          });
        })(pageNo);
      }
      return chain.then(function (text) { return { doc: doc, text: text }; });
    });
  }
  function pdfPagesAsImages(doc) {
    var max = Math.min(doc.numPages, 4);
    var chain = Promise.resolve([]);
    var pageNo;
    for (pageNo = 1; pageNo <= max; pageNo++) {
      (function (n) {
        chain = chain.then(function (list) {
          return doc.getPage(n).then(function (page) {
            var base = page.getViewport({ scale: 1 });
            var scale = Math.min(1.35, 1200 / base.width);
            var viewport = page.getViewport({ scale: scale });
            var canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.floor(viewport.width));
            canvas.height = Math.max(1, Math.floor(viewport.height));
            return page.render({ canvasContext: canvas.getContext("2d"), viewport: viewport }).promise.then(function () {
              var url = canvas.toDataURL("image/jpeg", 0.7);
              if (url.length > 380000) url = canvas.toDataURL("image/jpeg", 0.45);
              if (url.length > 400000) throw new Error("A scanned page is still too large to send.");
              list.push(url);
              return list;
            });
          });
        });
      })(pageNo);
    }
    return chain.then(function (list) {
      return { images: list, trimmed: doc.numPages > max };
    });
  }
  function fileToImage(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("Couldn’t read that image.")); };
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var scale = Math.min(1, 1280 / Math.max(img.width, img.height, 1));
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          var url = canvas.toDataURL("image/jpeg", 0.72);
          if (url.length > 380000) url = canvas.toDataURL("image/jpeg", 0.5);
          if (url.length > 400000) reject(new Error(file.name + " is still too large."));
          else resolve(url);
        };
        img.onerror = function () { reject(new Error("Couldn’t read " + file.name + ".")); };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  var importShots = [];
  function renderImportShots() {
    var box = document.getElementById("import-shots");
    var read = document.querySelector('[data-action="read-shots"]');
    if (read) read.hidden = !importShots.length;
    if (!box) return;
    box.innerHTML = importShots.map(function (src, index) {
      return '<figure><img src="' + src + '" alt="Screenshot ' + (index + 1) + '"><button type="button" class="ghost" data-action="remove-shot" data-index="' + index + '">Remove</button></figure>';
    }).join("");
  }
  function openImport() {
    importDraft = { text: "", tab: "file" };
    importShots = [];
    openSheet(
      '<h2>Import a trip</h2>' +
      '<p class="muted">File, screenshots, or pasted text. You’ll review every item before it’s saved.</p>' +
      '<div class="seg" role="tablist">' +
        '<button type="button" data-action="import-tab" data-tab="file" aria-pressed="true">File</button>' +
        '<button type="button" data-action="import-tab" data-tab="shots" aria-pressed="false">Screenshots</button>' +
        '<button type="button" data-action="import-tab" data-tab="paste" aria-pressed="false">Paste text</button>' +
      '</div>' +
      '<div data-import-panel="file"><p class="muted">A PDF or Word document. A scanned PDF with no text is read as images.</p><button type="button" class="primary" data-action="analyze-pdf">Choose PDF or Word</button></div>' +
      '<div data-import-panel="shots" hidden><p class="muted">Tickets, bookings, or confirmations. Up to four images.</p><div id="import-shots" class="import-shots"></div><button type="button" class="primary" data-action="analyze-shots">Choose images</button> <button type="button" class="primary" data-action="read-shots" hidden>Read images</button></div>' +
      '<form class="stack" id="import-form" data-form="import-draft" data-import-panel="paste" hidden>' +
        '<label>Message<textarea name="message" id="import-text" rows="8" placeholder="Paste a flight, hotel, or full itinerary"></textarea></label>' +
        '<button type="button" class="primary" data-action="analyze-text">Read message</button>' +
      '</form>' +
      '<p class="import-status" id="import-status" role="status"></p>'
    );
  }
  function setImportTab(tab) {
    var box = document.getElementById("import-text");
    if (box && importDraft) importDraft.text = box.value;
    if (importDraft) importDraft.tab = tab;
    document.querySelectorAll("[data-import-panel]").forEach(function (panel) {
      panel.hidden = panel.dataset.importPanel !== tab;
    });
    document.querySelectorAll("[data-action=import-tab]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.dataset.tab === tab ? "true" : "false");
    });
    if (tab === "shots") renderImportShots();
  }
  function setImportStatus(text, bad) {
    var node = document.getElementById("import-status");
    if (!node) { status(text); return; }
    node.textContent = text || "";
    node.dataset.state = bad ? "error" : "";
  }
  function showImportError(err) {
    var message = (err && err.message) || "Import failed.";
    if (/central directory|zip file|is this a zip/i.test(message)) message = "That Word file couldn’t be read. Choose a .docx file, or paste the text.";
    else if (/invalid pdf|pdf structure/i.test(message)) message = "That PDF couldn’t be read. Choose another PDF, or paste the text.";
    var node = document.getElementById("import-status");
    setImportStatus(message, true);
    node = document.getElementById("import-status");
    if (node && !node.parentElement.querySelector("[data-action=retry-parse]")) {
      var retry = document.createElement("button");
      retry.type = "button";
      retry.className = "ghost";
      retry.dataset.action = "retry-parse";
      retry.textContent = "Try again";
      node.insertAdjacentElement("afterend", retry);
    }
    if (!node) status(message);
  }
  function acceptParsed(message, json) {
    importDraft = { text: message, trip: json.trip, source: json.source, tab: importDraft && importDraft.tab };
    openReview();
  }
  function analyzeText() {
    var box = document.getElementById("import-text");
    var message = importDraft && importDraft.text && !(box && box.value.trim()) ? importDraft.text : (box ? box.value.trim() : "");
    if (message.length < 20) { showImportError(new Error("Paste a longer confirmation, or choose a file.")); return; }
    importJob = { type: "text", text: message };
    setImportStatus("Reading…");
    parseMessage(message).then(function (json) { acceptParsed(message, json); }, showImportError);
  }
  function scanImages(images, note) {
    if (!images.length) { showImportError(new Error("Choose at least one image.")); return; }
    importJob = { type: "images", images: images };
    setImportStatus(note || "Reading the images…");
    workerPost(SCAN_PATH, { images: images }, "Image reading isn’t on the recipes worker yet. Redeploy wd-recipes, then try again.").then(function (json) {
      acceptParsed(json.text || "", json);
    }).catch(showImportError);
  }
  function retryImport() {
    if (!importJob) { analyzeText(); return; }
    if (importJob.type === "images") scanImages(importJob.images, "Trying the images again…");
    else analyzeText();
  }
  function openReview() {
    var trip = importDraft.trip;
    var stops = (trip.stops || []).map(function (stop, index) {
      return '<label class="check"><input type="checkbox" data-stop="' + index + '" checked> ' + esc(stop.city) + (stop.country ? ", " + esc(stop.country) : "") + '</label>';
    }).join("");
    var items = (trip.items || []).map(function (item, index) {
      var endDay = item.endDate && item.endDate !== item.date ? item.endDate : "";
      var when = [item.date, item.time].filter(Boolean).join(" ") + (endDay || item.endTime ? (endDay ? " → " : "–") + [endDay, item.endTime].filter(Boolean).join(" ") : "");
      return '<label class="check"><input type="checkbox" data-item="' + index + '" checked> <span class="kind">' + esc(kindLabel(item.kind)) + '</span> ' +
        esc(item.title) + '<br><small>' + esc([when, item.from && item.to ? item.from + " → " + item.to : "", item.flightNo, item.seat && "Seat " + item.seat, item.confirmation, item.address].filter(Boolean).join(" · ")) + '</small></label>';
    }).join("");
    var current = chosenTrip();
    openSheet(
      '<h2>Review</h2>' +
      '<p class="muted">' + esc(trip.title || "Trip") + (trip.start ? " · " + esc(trip.start) + (trip.end ? " – " + esc(trip.end) : "") : "") +
      (importDraft.source === "fallback" ? " Read straight from the text. Check every line." : " From the parser. Check every line.") + '</p>' +
      '<div class="stack">' + (stops || '<p class="muted">No cities.</p>') + items + '</div>' +
      '<div class="actions"><button type="button" class="primary" data-action="save-import" data-mode="new">New trip</button>' +
      (current ? '<button type="button" class="ghost" data-action="save-import" data-mode="merge">Add to ' + esc(current.title || "this trip") + '</button>' : '') +
      '</div>'
    );
  }
  function saveImport(mode) {
    var trip = importDraft && importDraft.trip;
    if (!trip) return;
    var sheet = document.getElementById("sheet");
    var stops = (trip.stops || []).filter(function (stop, index) {
      var box = sheet.querySelector('[data-stop="' + index + '"]');
      return box && box.checked;
    }).map(function (stop) {
      var country = TravelGeo.matchCountry(stop.country);
      return { id: uid(), city: stop.city, country: country ? country.iso : "", admin: "", lat: null, lon: null, arrive: stop.arrive || "", depart: stop.depart || "" };
    });
    var items = (trip.items || []).filter(function (item, index) {
      var box = sheet.querySelector('[data-item="' + index + '"]');
      return box && box.checked;
    }).map(function (item) {
      item.id = uid();
      if (item.endDate && item.endDate <= item.date) item.endDate = "";
      return item;
    });
    if (mode === "merge") {
      var current = chosenTrip();
      if (!current) mode = "new";
      else {
        current.stops = (current.stops || []).concat(stops);
        current.items = (current.items || []).concat(items);
        current.plan = { days: (current.plan && current.plan.days || []).concat(trip.days || []), legs: (current.plan && current.plan.legs || []).concat(trip.legs || []) };
        if (trip.start && (!current.start || trip.start < current.start)) current.start = trip.start;
        if (trip.end && (!current.end || trip.end > current.end)) current.end = trip.end;
        selectedTripId = current.id;
      }
    }
    if (mode !== "merge") {
      var created = { id: uid(), title: trip.title || "Imported trip", start: trip.start || "", end: trip.end || trip.start || "", stops: stops, items: items, legs: [], plan: { days: trip.days || [], legs: trip.legs || [] } };
      state.trips.push(created);
      selectedTripId = created.id;
    }
    fitNext = true;
    closeSheet();
    applyOpen("itinerary", false);
    refresh();
    status("Imported. Places and the recap use this trip too.");
    locateImportedStops();
    if (chosenTrip()) locateRoutes(chosenTrip());
  }
  function locateImportedStops() {
    var trip = chosenTrip();
    if (!trip) return;
    (trip.stops || []).forEach(function (stop) {
      if (stop.lat != null || !stop.city) return;
      var country = TravelGeo.country(stop.country);
      var query = [stop.city, country && country.name].filter(Boolean).join(", ");
      var key = TravelGeo.norm(query);
      if (state.geoCache[key]) { stop.lat = state.geoCache[key].lat; stop.lon = state.geoCache[key].lon; return; }
      TravelGeo.search(query).then(function (hit) {
        if (!hit) return;
        state.geoCache[key] = { lat: hit.lat, lon: hit.lon, country: hit.country };
        stop.lat = hit.lat;
        stop.lon = hit.lon;
        if (!stop.country && hit.country) stop.country = hit.country;
        refresh();
      });
    });
  }
  var ITEM_FORM = {
    flight: { title: ["Title (optional)", "TAP TP202 to Lisbon"], date: "Departure date", time: "Departs", endDate: "Arrival date", endTime: "Arrives", from: ["From airport", "CLT"], to: ["To airport", "LIS"], show: "from to airline flightNo seat confirmation link note endDate endTime" },
    stay: { title: ["Hotel", "Hotel da Baixa"], date: "Check-in date", time: "Check-in time", endDate: "Check-out date", endTime: "Check-out time", address: "Address", show: "address confirmation link note endDate endTime" },
    activity: { title: ["What", "Tea ceremony, museum visit…"], date: "Date", time: "Starts", endDate: "Ends on (if another day)", endTime: "Ends", address: "Place or address", show: "address confirmation link note endDate endTime" },
    reservation: { title: ["Restaurant or booking", "Dinner at Taberna"], date: "Date", time: "Time", endDate: "Ends on (if another day)", endTime: "Ends", address: "Place or address", show: "address confirmation link note endTime" },
    transport: { title: ["What", "Train to Porto"], date: "Date", time: "Departs", endDate: "Arrival date", endTime: "Arrives", from: ["From", "Lisboa Oriente"], to: ["To", "Porto Campanhã"], address: "Pickup address", show: "from to seat confirmation address link note endDate endTime" },
    note: { title: ["Note", "Buy a transit card"], date: "Date", time: "Time (optional)", show: "note" }
  };
  function field(name, label, value, extra) {
    return '<label data-field="' + name + '"><span data-label>' + esc(label) + '</span><input name="' + name + '" value="' + esc(value || "") + '"' + (extra || "") + '></label>';
  }
  function applyItemForm(form) {
    var kind = form.elements.namedItem("kind").value;
    var spec = ITEM_FORM[kind] || ITEM_FORM.activity;
    var show = " " + spec.show + " ";
    form.querySelectorAll("[data-field]").forEach(function (node) {
      var name = node.dataset.field;
      var always = name === "title" || name === "date" || name === "time";
      node.hidden = !always && show.indexOf(" " + name + " ") < 0;
      var label = node.querySelector("[data-label]");
      var input = node.querySelector("input");
      var text = spec[name];
      if (!label || !text) return;
      if (Array.isArray(text)) { label.textContent = text[0]; if (input) input.placeholder = text[1]; }
      else label.textContent = text;
    });
    var title = form.elements.namedItem("title");
    if (title) title.required = kind !== "flight";
    form.querySelectorAll(".dates").forEach(function (row) {
      var visible = Array.prototype.filter.call(row.querySelectorAll("[data-field]"), function (node) { return !node.hidden; });
      row.hidden = !visible.length;
      row.classList.toggle("one", visible.length === 1);
    });
  }
  function openItem(tripId, itemId) {
    var trip = findTrip(tripId);
    if (!trip) return;
    var item = (trip.items || []).filter(function (entry) { return entry.id === itemId; })[0] || { kind: "activity", title: "", date: focusDay || trip.start || "", time: "" };
    var kinds = ["flight", "stay", "activity", "reservation", "transport", "note"];
    var names = { flight: "Flight", stay: "Hotel", activity: "Activity or event", reservation: "Restaurant or reservation", transport: "Train, bus, or transfer", note: "Note" };
    openSheet(
      '<h2>' + (itemId ? "Edit " + esc(kindLabel(item.kind).toLowerCase()) : "Add to the itinerary") + '</h2>' +
      '<form class="stack item-form" data-form="item" data-trip="' + esc(trip.id) + '" data-id="' + esc(item.id || "") + '">' +
        '<label>Type<select name="kind">' + kinds.map(function (kind) {
          return '<option value="' + kind + '"' + (item.kind === kind ? " selected" : "") + '>' + esc(names[kind]) + '</option>';
        }).join("") + '</select></label>' +
        field("title", "Title", item.title) +
        '<div class="dates">' + field("from", "From", item.from) + field("to", "To", item.to) + '</div>' +
        '<div class="dates">' + field("date", "Date", item.date, ' type="date" required') + field("time", "Time", item.time, ' type="time"') + '</div>' +
        '<div class="dates">' + field("endDate", "End date", item.endDate, ' type="date"') + field("endTime", "End time", item.endTime, ' type="time"') + '</div>' +
        '<div class="dates">' + field("airline", "Airline", item.airline) + field("flightNo", "Flight number", item.flightNo, ' autocapitalize="characters"') + '</div>' +
        '<div class="dates">' + field("seat", "Seat", item.seat, ' autocapitalize="characters"') + field("confirmation", "Confirmation", item.confirmation, ' autocapitalize="characters"') + '</div>' +
        field("address", "Address", item.address) +
        field("link", "Link", item.link, ' type="url" placeholder="https://"') +
        field("note", "Notes", item.note) +
        '<button class="primary" type="submit">' + (itemId ? "Save changes" : "Add to the itinerary") + '</button>' +
        (itemId ? '<button type="button" class="danger" data-action="delete-item" data-trip="' + esc(trip.id) + '" data-id="' + esc(itemId) + '">Delete</button>' : '') +
      '</form>'
    );
    var form = document.querySelector('#sheet form[data-form="item"]');
    if (form) applyItemForm(form);
  }
  function saveItem(form) {
    var trip = findTrip(form.dataset.trip);
    if (!trip) return;
    var get = function (name) { var node = form.elements.namedItem(name); return node && !node.closest("[hidden]") ? String(node.value || "").trim() : ""; };
    var old = (trip.items || []).filter(function (entry) { return entry.id === form.dataset.id; })[0] || null;
    var item = {
      id: form.dataset.id || uid(),
      kind: form.elements.namedItem("kind").value,
      title: get("title"),
      date: get("date"),
      time: get("time"),
      endDate: get("endDate"),
      endTime: get("endTime"),
      from: get("from"),
      to: get("to"),
      airline: get("airline"),
      flightNo: get("flightNo").toUpperCase(),
      seat: get("seat").toUpperCase(),
      confirmation: get("confirmation"),
      address: get("address"),
      link: get("link"),
      note: get("note")
    };
    if (item.kind === "flight" && !item.title) {
      var short = function (text) {
        var paren = /\(([A-Za-z]{3})\)/.exec(text);
        if (paren) return paren[1].toUpperCase();
        return /^[A-Za-z]{3}$/.test(text) ? text.toUpperCase() : text;
      };
      item.title = [[item.airline, item.flightNo].filter(Boolean).join(" "), item.from && item.to ? short(item.from) + " to " + short(item.to) : ""].filter(Boolean).join(" · ") || "Flight";
    }
    if (!item.title || !item.date) { status("Add a title and a date."); return; }
    if (item.endDate && item.endDate < item.date) { status("The end date is before the start date."); return; }
    if (item.endTime && item.time && (!item.endDate || item.endDate === item.date) && item.endTime < item.time && item.kind !== "flight" && item.kind !== "transport") { status("The end time is before the start time."); return; }
    if (item.endDate === item.date) item.endDate = "";
    if (item.kind === "flight" && item.endTime && item.time && !item.endDate && item.endTime < item.time) item.endDate = addIsoDays(item.date, 1);
    if (old) {
      if (old.address === item.address && old.title === item.title && old.lat != null) { item.lat = old.lat; item.lon = old.lon; }
      ["from", "to"].forEach(function (side) {
        if (old[side] === item[side] && old[side + "Lat"] != null) {
          item[side + "Lat"] = old[side + "Lat"]; item[side + "Lon"] = old[side + "Lon"];
          item[side + "Name"] = old[side + "Name"]; item[side + "Country"] = old[side + "Country"];
        }
      });
      trip.legs = (trip.legs || []).filter(function (leg) { return String(leg.key || "").indexOf(item.id) < 0; });
    }
    trip.items = trip.items || [];
    var replaced = false;
    trip.items = trip.items.map(function (entry) {
      if (entry.id !== item.id) return entry;
      replaced = true;
      return item;
    });
    if (!replaced) trip.items.push(item);
    if (item.date && (!trip.start || item.date < trip.start)) trip.start = item.date;
    var last = item.endDate || item.date;
    if (last && (!trip.end || last > trip.end)) trip.end = last;
    selectedTripId = trip.id;
    sheetDirty = false;
    closeSheet();
    refresh();
    locateRoutes(trip);
    status("Saved to the itinerary.");
  }
  function deleteItem(tripId, itemId) {
    var trip = findTrip(tripId);
    if (!trip) return;
    if (!window.confirm("Delete this from the itinerary?")) return;
    trip.items = (trip.items || []).filter(function (item) { return item.id !== itemId; });
    trip.legs = (trip.legs || []).filter(function (leg) { return String(leg.key || "").indexOf(itemId) < 0; });
    closeSheet();
    refresh();
  }
  function confirmErase() {
    openSheet('<h2>Erase this phone?</h2><p>The encrypted travel data on this phone is deleted. Nothing is removed from anywhere else.</p><div class="actions"><button type="button" class="danger" data-action="erase-yes">Erase</button><button type="button" class="ghost" data-action="settings">Cancel</button></div>');
  }
  function doErase() {
    state = blank();
    Object.keys(thumbUrls).forEach(function (id) { URL.revokeObjectURL(thumbUrls[id]); });
    thumbUrls = {};
    previewBlobs = {};
    var done = function () { closeSheet(); refresh(); status("Erased the travel data on this phone."); };
    if (vault) vault.erase().then(done, done);
    else done();
  }

  function contactKey(contact) {
    return TravelGeo.norm(contact.name) + "|" + TravelGeo.norm((contact.emails && contact.emails[0]) || "");
  }
  function contactQuery(contact) {
    if (contact.cityOverride) return [contact.cityOverride, contact.address && contact.address.country].filter(Boolean).join(", ");
    var address = contact.address || {};
    return [address.street, address.city, address.region, address.postal, address.country].filter(Boolean).join(", ");
  }
  function applyHit(contact, hit, source) {
    if (!hit || contact.geoSource === "pin") return;
    contact.lat = hit.lat;
    contact.lon = hit.lon;
    contact.geoSource = source;
  }
  function queueLocate(contact) {
    var query = contactQuery(contact);
    if (!query) return;
    var key = TravelGeo.norm(query);
    if (state.geoCache[key]) { applyHit(contact, state.geoCache[key], "cache"); return; }
    pendingLocate[key] = pendingLocate[key] || [];
    pendingLocate[key].push(contact.id);
    if (pendingLocate[key].length > 1) return;
    locateJobs++;
    status("Locating places…");
    TravelGeo.search(query).then(function (hit) {
      locateJobs--;
      if (hit && isFinite(hit.lat)) state.geoCache[key] = { lat: hit.lat, lon: hit.lon, country: hit.country, admin: hit.admin, city: hit.city };
      (pendingLocate[key] || []).forEach(function (id) {
        var found = findContact(id);
        if (found && state.geoCache[key]) applyHit(found, state.geoCache[key], "nominatim");
      });
      delete pendingLocate[key];
      refresh();
      if (!locateJobs) status("Locations updated.");
    }, function () {
      locateJobs--;
      delete pendingLocate[key];
      refresh();
      status("The geocoder didn’t answer. Set a city, or drop a pin.");
    });
  }
  function absorb(parsed) {
    parsed.forEach(function (raw) {
      var key = contactKey(raw);
      var existing = null;
      state.contacts.forEach(function (contact) { if (contactKey(contact) === key) existing = contact; });
      if (!existing) {
        existing = {
          id: uid(), name: raw.name || "Unnamed", org: raw.org || "", phones: raw.phones || [], emails: raw.emails || [],
          address: raw.address || {}, note: raw.note || "", cityOverride: "", lat: null, lon: null, geoSource: ""
        };
        state.contacts.push(existing);
      } else {
        if (raw.phones && raw.phones.length) existing.phones = raw.phones;
        if (raw.emails && raw.emails.length) existing.emails = raw.emails;
        if (raw.address && (raw.address.city || raw.address.country || raw.address.street)) existing.address = raw.address;
      }
      queueLocate(existing);
    });
    refresh();
    status("Imported " + parsed.length + (parsed.length === 1 ? " contact." : " contacts."));
  }

  function contactCollection() {
    return {
      type: "FeatureCollection",
      features: state.contacts.filter(function (c) { return c.lat != null && c.lon != null; }).map(function (c) {
        return { type: "Feature", properties: { id: c.id, name: c.name }, geometry: { type: "Point", coordinates: [c.lon, c.lat] } };
      })
    };
  }
  function cityCollection() {
    var features = [];
    var seen = {};
    (state ? state.trips : []).forEach(function (trip) {
      var st = tripStatus(trip);
      if (placesStatus !== "all" && st !== placesStatus) return;
      (trip.stops || []).forEach(function (stop) {
        if (stop.lat == null || stop.lon == null) return;
        var k = TravelGeo.norm(stop.city) + "|" + stop.country;
        if (seen[k]) return;
        seen[k] = true;
        features.push({
          type: "Feature",
          properties: { name: stop.city, country: stop.country || "", status: st, lat: stop.lat, lon: stop.lon },
          geometry: { type: "Point", coordinates: [stop.lon, stop.lat] }
        });
      });
    });
    (state && state.marks ? state.marks.cities : []).forEach(function (c) {
      if (c.lat == null || c.lon == null) return;
      var st = c.status || "visited";
      if (placesStatus !== "all" && st !== placesStatus) return;
      var k = TravelGeo.norm(c.name) + "|" + (c.country || "");
      if (seen[k]) return;
      seen[k] = true;
      features.push({
        type: "Feature",
        properties: { name: c.name, country: c.country || "", status: st, lat: c.lat, lon: c.lon },
        geometry: { type: "Point", coordinates: [c.lon, c.lat] }
      });
    });
    return { type: "FeatureCollection", features: features };
  }
  function homeArcsCollection() {
    if (!state || !state.trips || !state.trips.length) return EMPTY;
    var allLegs = [];
    state.trips.forEach(function (trip) {
      var st = tripStatus(trip);
      if (placesStatus !== "all" && st !== placesStatus) return;
      var m = tripMode(trip);
      var legs = window.TravelStats && TravelStats.tripLegs ? TravelStats.tripLegs(trip, state.home) : [];
      legs.forEach(function (leg) {
        allLegs.push({
          from: leg.from,
          to: leg.to,
          km: leg.km,
          status: st,
          mode: m,
          tripId: trip.id || ""
        });
      });
    });
    if (!allLegs.length) return EMPTY;
    var offsets = window.TravelRecap && TravelRecap.computeOffsets ? TravelRecap.computeOffsets(allLegs) : allLegs.map(function () { return 0; });
    var features = [];
    allLegs.forEach(function (leg, idx) {
      var parts = window.TravelRecap && TravelRecap.arcLine
        ? TravelRecap.arcLine(leg.from, leg.to, 44, offsets[idx] || 0)
        : [greatCircleArc(leg.from, leg.to, 36)];
      parts.forEach(function (coords) {
        if (coords.length < 2) return;
        features.push({
          type: "Feature",
          properties: { status: leg.status, mode: leg.mode, tripId: leg.tripId },
          geometry: { type: "LineString", coordinates: coords }
        });
      });
    });
    return { type: "FeatureCollection", features: features };
  }
  function paintMap() {
    if (!map || !countriesReady || !stats) return;
    var countries = {};
    var upcomingOn = {};
    var statesOn = {};
    stats.countries.forEach(function (item) {
      if (placesStatus === "upcoming") {
        if (item.upcoming) upcomingOn[item.iso] = true;
        return;
      }
      if (item.visited !== false) countries[item.iso] = item.days;
      else if (placesStatus !== "visited") upcomingOn[item.iso] = true;
    });
    stats.states.forEach(function (item) { statesOn[item.postal] = item.days; });
    countryIds.forEach(function (id) {
      map.setFeatureState({ source: "countries", id: id }, { on: countries[id] != null, days: countries[id] || 0, upcoming: countries[id] == null && !!upcomingOn[id] });
    });
    stateIds.forEach(function (id) {
      map.setFeatureState({ source: "states", id: id }, { on: statesOn[id] != null, days: statesOn[id] || 0 });
    });
    var contacts = map.getSource("contacts");
    var cities = map.getSource("cities");
    var homeArcs = map.getSource("home-arcs");
    if (contacts) contacts.setData(contactCollection());
    if (cities) cities.setData(cityCollection());
    if (homeArcs) homeArcs.setData(homeArcsCollection());
    paintRoute();
  }
  function paintRoute() {
    if (!map || !map.getSource("route-lines")) return;
    var trip = view === "itinerary" ? chosenTrip() : null;
    var stops = trip ? routePoints(trip) : [];
    var mode = trip ? tripMode(trip) : "plane";
    var rawLegs = [];
    for (var i = 1; i < stops.length; i++) {
      var distance = window.TravelGeo ? TravelGeo.haversine(stops[i - 1], stops[i]) : 999;
      if (distance >= 0.5) rawLegs.push({ from: stops[i - 1], to: stops[i], km: distance });
    }
    var offsets = window.TravelRecap && TravelRecap.computeOffsets ? TravelRecap.computeOffsets(rawLegs) : rawLegs.map(function () { return 0; });
    var lines = [];
    rawLegs.forEach(function (leg, idx) {
      if (leg.km < 60 && !offsets[idx]) lines.push([[leg.from.lon, leg.from.lat], [leg.to.lon, leg.to.lat]]);
      else if (window.TravelRecap) TravelRecap.arcLine(leg.from, leg.to, 36, offsets[idx] || 0).forEach(function (part) { lines.push(part); });
    });
    map.getSource("route-lines").setData({
      type: "FeatureCollection",
      features: lines.map(function (line) {
        return { type: "Feature", properties: { mode: mode }, geometry: { type: "LineString", coordinates: line } };
      })
    });
    map.getSource("route-points").setData({
      type: "FeatureCollection",
      features: stops.map(function (stop) {
        return { type: "Feature", properties: { name: stop.title || stop.city || "" }, geometry: { type: "Point", coordinates: [stop.lon, stop.lat] } };
      })
    });
    routeMarkers.forEach(function (marker) { marker.remove(); });
    routeMarkers = [];
    if (view !== "itinerary") return;
    clampRouteLabelsSoon();
    var seenStops = {};
    stops = stops.filter(function (stop) {
      var key = (stop.title || stop.city || "") + "|" + Number(stop.lat).toFixed(3) + "|" + Number(stop.lon).toFixed(3);
      if (seenStops[key]) return false;
      seenStops[key] = true;
      return true;
    });
    stops.forEach(function (stop) {
      var el = document.createElement("div");
      el.className = "badge route-badge";
      var label = document.createElement("span");
      label.className = "route-label";
      label.textContent = stop.title || stop.city || "";
      el.appendChild(label);
      routeMarkers.push(new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([stop.lon, stop.lat]).addTo(map));
    });
  }
  /* Keep itinerary marker labels fully inside the map canvas. The label is a
     child span, so shifting it never fights MapLibre's marker transform. */
  var clampTimer = 0;
  function clampRouteLabelsSoon() {
    if (clampTimer) cancelAnimationFrame(clampTimer);
    clampTimer = requestAnimationFrame(function () {
      clampTimer = 0;
      clampRouteLabels();
      requestAnimationFrame(clampRouteLabels);
    });
  }
  function clampRouteLabels() {
    if (!map || !routeMarkers.length) return;
    var box = map.getCanvas().getBoundingClientRect();
    if (!box.width || !box.height) return;
    var pad = 6;
    var items = [];
    routeMarkers.forEach(function (marker) {
      var label = marker.getElement().querySelector(".route-label");
      if (!label) return;
      label.style.transform = "";
      var r = label.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var dx = 0, dy = 0;
      if (r.right > box.right - pad) dx = (box.right - pad) - r.right;
      if (r.left + dx < box.left + pad) dx += (box.left + pad) - (r.left + dx);
      if (r.top < box.top + pad) dy = (box.top + pad) - r.top;
      if (r.bottom + dy > box.bottom - pad) dy += (box.bottom - pad) - (r.bottom + dy);
      items.push({ label: label, dx: dx, dy: dy, left: r.left + dx, right: r.right + dx, top: r.top + dy, bottom: r.bottom + dy });
    });
    /* Nearby stops (Essaouira and Marrakech) can land on top of each other when
       the globe is zoomed out. Nudge overlapping labels apart vertically. */
    var gap = 3;
    function hits(a, b) {
      return a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
    }
    for (var pass = 0; pass < 6; pass++) {
      var moved = false;
      items.sort(function (a, b) { return a.top - b.top; });
      for (var i = 0; i < items.length; i++) {
        for (var j = i + 1; j < items.length; j++) {
          var a = items[i], b = items[j];
          if (!hits(a, b)) continue;
          var shift = (a.bottom + gap) - b.top;
          if (b.bottom + shift > box.bottom - pad) {
            var up = b.top - (a.top - gap - (b.bottom - b.top));
            a.top -= up; a.bottom -= up; a.dy -= up;
          } else {
            b.top += shift; b.bottom += shift; b.dy += shift;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
    items.forEach(function (item) {
      if (item.top < box.top + pad) { var d = (box.top + pad) - item.top; item.dy += d; }
      var dx = Math.round(item.dx), dy = Math.round(item.dy);
      item.label.style.transform = (dx || dy) ? "translate(" + dx + "px," + dy + "px)" : "";
    });
  }
  function fitRoute() {
    if (!map) return;
    var trip = chosenTrip();
    var stops = trip ? routePoints(trip).filter(function (stop) { return isFinite(stop.lat) && isFinite(stop.lon); }) : [];
    if (!stops.length) return;
    var canvas = map.getCanvas();
    var room = Math.min(canvas.clientWidth || 0, canvas.clientHeight || 0);
    if (room < 48) return;
    var padding = Math.max(8, Math.min(40, Math.floor(room / 6)));
    var sidePad = Math.max(padding, Math.min(96, Math.floor((canvas.clientWidth || 0) * 0.16)));
    var topPad = Math.max(padding, 44);
    var center = [stops[0].lon, stops[0].lat];
    try {
      if (stops.length === 1) {
        map.easeTo({ center: center, zoom: focusDay ? 12 : 4.2 });
        return;
      }
      var bounds = new maplibregl.LngLatBounds();
      stops.forEach(function (stop) { bounds.extend([stop.lon, stop.lat]); });
      map.fitBounds(bounds, { padding: { top: topPad, bottom: padding + 12, left: sidePad, right: sidePad }, maxZoom: focusDay ? 13 : 4.5, duration: 700 });
    } catch (err) {
      map.easeTo({ center: center, zoom: focusDay ? 11 : 3 });
    }
  }
  function layerSet(ids, visible) {
    ids.forEach(function (id) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    });
  }
  function syncLayers() {
    if (!map || !map.getLayer("country-fill")) return;
    layerSet(["country-fill", "country-line", "country-upcoming-line", "state-fill", "state-line", "cities"], view === "places");
    layerSet([
      "home-arcs-plane-glow", "home-arcs-plane-core",
      "home-arcs-car-glow", "home-arcs-car-core",
      "home-arcs-train-glow", "home-arcs-train-core",
      "home-arcs-boat-glow", "home-arcs-boat-core"
    ], view === "places" && showArcs);
    layerSet(["contact-pts", "clusters"], view === "contacts");
    layerSet(["contact-overlay"], contactsShown() && view !== "contacts");
    layerSet(["clusters"], contactsShown());
    layerSet(["arcs-glow", "arcs-core-plane", "arcs-core-car", "arcs-core-train", "arcs-core-boat"], view === "recap");
    layerSet(["route-line-plane", "route-line-car", "route-line-train", "route-line-boat", "route-stops"], view === "itinerary");
    paintRoute();
  }
  function syncHome() {
    if (!homeMarker || !state) return;
    var el = homeMarker.getElement();
    if (el) el.title = "Home Base · " + homeLabel();
    if (view === "places") homeMarker.setLngLat([state.home.lon, state.home.lat]).addTo(map);
    else homeMarker.remove();
  }
  function refreshBadges() {
    badgeMarkers.forEach(function (marker) { marker.remove(); });
    badgeMarkers = [];
    if (!map || !stats || view !== "places") return;
    var zoom = map.getZoom();
    var countries = stats.countries.filter(function (item) {
      if (item.lat == null || (zoom >= 4 && item.iso === "US")) return false;
      if (placesStatus === "upcoming") return !!item.upcoming;
      if (placesStatus === "visited") return item.visited !== false;
      return true;
    });
    if (countries.length > 16) countries = countries.slice().sort(function (a, b) { return b.days - a.days; }).slice(0, 16);
    countries.forEach(function (item) { badgeMarkers.push(makeBadge(TravelGeo.flag(item.iso), item.days, item.lon, item.lat, function () { openCountry(item.iso); })); });
    if (zoom >= 4) {
      stats.states.forEach(function (item) {
        if (item.lat == null) return;
        badgeMarkers.push(makeBadge(item.postal, item.days, item.lon, item.lat, function () { fly(item, 5); }));
      });
    }
  }
  function makeBadge(flag, days, lon, lat, onClick) {
    var el = document.createElement("button");
    el.type = "button";
    el.className = "badge";
    el.innerHTML = "<span>" + flag + "</span>" + (days ? "<strong>" + days + "</strong>" : "");
    el.addEventListener("click", function (event) { event.stopPropagation(); event.preventDefault(); onClick(); });
    return new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([lon, lat]).addTo(map);
  }

  function refreshClusterLabels() {
    clusterMarkers.forEach(function (marker) { marker.remove(); });
    clusterMarkers = [];
    if (!map || !map.getSource("contacts") || !contactsShown()) return;
    var seen = {};
    var features = [];
    try { features = map.querySourceFeatures("contacts"); }
    catch (err) { return; }
    features.forEach(function (feature) {
      if (!feature.properties || !feature.properties.cluster) return;
      var id = feature.properties.cluster_id;
      if (seen[id]) return;
      seen[id] = true;
      var el = document.createElement("div");
      el.className = "cluster-count";
      el.textContent = String(feature.properties.point_count);
      clusterMarkers.push(new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(feature.geometry.coordinates).addTo(map));
    });
  }
  function fillPaint() {
    return {
      "fill-color": ["case", ["boolean", ["feature-state", "on"], false], ["interpolate", ["linear"], ["feature-state", "days"], 0, "#163e78", 1, "#1d5cbf", 7, "#2f7ef0", 21, "#59c2ff", 60, "#d5f2ff"], ["boolean", ["feature-state", "upcoming"], false], "#3fd39a", "rgba(0,0,0,0)"],
      "fill-opacity": ["case", ["boolean", ["feature-state", "on"], false], 0.62, ["boolean", ["feature-state", "upcoming"], false], 0.2, 0]
    };
  }
  function linePaint() {
    return {
      "line-color": ["case", ["boolean", ["feature-state", "on"], false], "#e7f6ff", "#6ff2be"],
      "line-width": 1.1,
      "line-opacity": ["case", ["boolean", ["feature-state", "on"], false], 0.9, 0]
    };
  }
  function bootMap() {
    try {
    map = new maplibregl.Map({
      container: "map",
      style: {
        version: 8,
        projection: { type: "globe" },
        sky: {
          "sky-color": "#070b12",
          "horizon-color": "#16365f",
          "fog-color": "#070b12",
          "fog-ground-blend": 0.35,
          "horizon-fog-blend": 0.55,
          "sky-horizon-blend": 0.45,
          "atmosphere-blend": 0.7
        },
        sources: {
          sat: {
            type: "raster",
            tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
            tileSize: 256,
            attribution: "Tiles © Esri, Maxar, Earthstar Geographics, and the GIS User Community"
          }
        },
        layers: [{
          id: "sat",
          type: "raster",
          source: "sat",
          paint: { "raster-brightness-min": 0, "raster-brightness-max": 0.52, "raster-saturation": -0.2, "raster-contrast": 0.12 }
        }]
      },
      center: [state.home.lon, state.home.lat],
      zoom: 1.7,
      minZoom: 0,
      pitch: 0,
      projection: "globe",
      attributionControl: false,
      canvasContextAttributes: { antialias: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false },
      fadeDuration: 0
    });
    if (previewMode) window.__travelMap = map;
    var compact = window.matchMedia("(max-width: 700px)").matches;
    map.addControl(new maplibregl.AttributionControl({ compact: compact, customAttribution: "Search © OpenStreetMap" }), "bottom-right");
    if (window.matchMedia("(min-width: 840px) and (pointer: fine)").matches) {
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    }
    map.on("load", function () {
      map.addSource("countries", { type: "geojson", data: EMPTY });
      map.addSource("states", { type: "geojson", data: EMPTY });
      map.addSource("cities", { type: "geojson", data: EMPTY });
      map.addSource("contacts", { type: "geojson", data: EMPTY, cluster: true, clusterRadius: 46, clusterMaxZoom: 8 });
      map.addSource("arcs", { type: "geojson", data: EMPTY });
      map.addSource("home-arcs", { type: "geojson", data: EMPTY });
      map.addSource("route-lines", { type: "geojson", data: EMPTY });
      map.addSource("route-points", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "country-fill", type: "fill", source: "countries", paint: fillPaint() });
      map.addLayer({ id: "country-line", type: "line", source: "countries", paint: linePaint() });
      map.addLayer({ id: "country-upcoming-line", type: "line", source: "countries", paint: {
        "line-color": "#6ff2be",
        "line-width": 1.4,
        "line-dasharray": [2, 1.6],
        "line-opacity": ["case", ["boolean", ["feature-state", "upcoming"], false], 0.95, 0]
      } });
      map.addLayer({ id: "state-fill", type: "fill", source: "states", paint: fillPaint(), minzoom: 3.2 });
      map.addLayer({ id: "state-line", type: "line", source: "states", paint: linePaint(), minzoom: 3.2 });
      var arcVis = showArcs ? "visible" : "none";
      map.addLayer({ id: "arcs-glow", type: "line", source: "arcs", layout: { visibility: "none" }, paint: { "line-color": ["match", ["get", "mode"], "car", "#f5a623", "train", "#b78bfa", "boat", "#2dd4bf", "#3d8bff"], "line-width": 8, "line-blur": 5, "line-opacity": 0.7 } });
      map.addLayer({ id: "arcs-core-plane", type: "line", source: "arcs", filter: ["==", ["get", "mode"], "plane"], layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": "#e4f6ff", "line-width": 2.2 } });
      map.addLayer({ id: "arcs-core-car", type: "line", source: "arcs", filter: ["==", ["get", "mode"], "car"], layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": "#ffd074", "line-width": 2.4 } });
      map.addLayer({ id: "arcs-core-train", type: "line", source: "arcs", filter: ["==", ["get", "mode"], "train"], layout: { visibility: "none" }, paint: { "line-color": "#e0ccff", "line-width": 2.3, "line-dasharray": [4, 2.5] } });
      map.addLayer({ id: "arcs-core-boat", type: "line", source: "arcs", filter: ["==", ["get", "mode"], "boat"], layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": "#9ef8ec", "line-width": 2.5, "line-dasharray": [1.1, 2.2] } });
      map.addLayer({ id: "route-line-plane", type: "line", source: "route-lines", filter: ["==", ["get", "mode"], "plane"], layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": "#4cc3ff", "line-width": 2.8, "line-opacity": 0.92 } });
      map.addLayer({ id: "route-line-car", type: "line", source: "route-lines", filter: ["==", ["get", "mode"], "car"], layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": "#f5a623", "line-width": 3.2, "line-opacity": 0.95 } });
      map.addLayer({ id: "route-line-train", type: "line", source: "route-lines", filter: ["==", ["get", "mode"], "train"], layout: { visibility: "none" }, paint: { "line-color": "#b78bfa", "line-width": 3, "line-opacity": 0.95, "line-dasharray": [4.5, 2.5] } });
      map.addLayer({ id: "route-line-boat", type: "line", source: "route-lines", filter: ["==", ["get", "mode"], "boat"], layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": "#2dd4bf", "line-width": 3.2, "line-opacity": 0.95, "line-dasharray": [1.1, 2.2] } });
      map.addLayer({ id: "route-stops", type: "circle", source: "route-points", layout: { visibility: "none" }, paint: { "circle-radius": 6, "circle-color": "#ffb020", "circle-stroke-width": 2, "circle-stroke-color": "#fff" } });
      map.addLayer({ id: "home-arcs-plane-glow", type: "line", source: "home-arcs", filter: ["==", ["get", "mode"], "plane"], layout: { visibility: arcVis, "line-cap": "round" }, paint: { "line-color": ["match", ["get", "status"], "upcoming", "#3fd39a", "#4cc3ff"], "line-width": 4.8, "line-blur": 3.8, "line-opacity": 0.26 } });
      map.addLayer({ id: "home-arcs-plane-core", type: "line", source: "home-arcs", filter: ["==", ["get", "mode"], "plane"], layout: { visibility: arcVis, "line-cap": "round" }, paint: { "line-color": ["match", ["get", "status"], "upcoming", "#6ff2be", "#7cd4ff"], "line-width": 1.6, "line-opacity": 0.78 } });
      map.addLayer({ id: "home-arcs-car-glow", type: "line", source: "home-arcs", filter: ["==", ["get", "mode"], "car"], layout: { visibility: arcVis, "line-cap": "round" }, paint: { "line-color": "#f5a623", "line-width": 5.5, "line-blur": 3.8, "line-opacity": 0.34 } });
      map.addLayer({ id: "home-arcs-car-core", type: "line", source: "home-arcs", filter: ["==", ["get", "mode"], "car"], layout: { visibility: arcVis, "line-cap": "round" }, paint: { "line-color": "#ffd074", "line-width": 2.1, "line-opacity": 0.92 } });
      map.addLayer({ id: "home-arcs-train-glow", type: "line", source: "home-arcs", filter: ["==", ["get", "mode"], "train"], layout: { visibility: arcVis }, paint: { "line-color": "#b78bfa", "line-width": 5.5, "line-blur": 3.8, "line-opacity": 0.34 } });
      map.addLayer({ id: "home-arcs-train-core", type: "line", source: "home-arcs", filter: ["==", ["get", "mode"], "train"], layout: { visibility: arcVis }, paint: { "line-color": "#d8c2ff", "line-width": 2.0, "line-opacity": 0.94, "line-dasharray": [4, 2.4] } });
      map.addLayer({ id: "home-arcs-boat-glow", type: "line", source: "home-arcs", filter: ["==", ["get", "mode"], "boat"], layout: { visibility: arcVis, "line-cap": "round" }, paint: { "line-color": "#2dd4bf", "line-width": 5.5, "line-blur": 3.8, "line-opacity": 0.34 } });
      map.addLayer({ id: "home-arcs-boat-core", type: "line", source: "home-arcs", filter: ["==", ["get", "mode"], "boat"], layout: { visibility: arcVis, "line-cap": "round" }, paint: { "line-color": "#80f5e6", "line-width": 2.2, "line-opacity": 0.95, "line-dasharray": [1.1, 2.2] } });
      map.addLayer({ id: "cities", type: "circle", source: "cities", paint: { "circle-radius": 5.5, "circle-color": ["match", ["get", "status"], "upcoming", "#3fd39a", "#ffd36a"], "circle-stroke-width": 1.8, "circle-stroke-color": "#ffffff" } });
      map.addLayer({ id: "clusters", type: "circle", source: "contacts", filter: ["has", "point_count"], paint: { "circle-color": "#1c6cff", "circle-radius": 16, "circle-stroke-width": 2, "circle-stroke-color": "#d7f3ff" } });
      map.addLayer({ id: "contact-pts", type: "circle", source: "contacts", filter: ["!", ["has", "point_count"]], paint: { "circle-radius": 6, "circle-color": "#7fd0ff", "circle-stroke-width": 2, "circle-stroke-color": "#ffffff" } });
      map.addLayer({ id: "contact-overlay", type: "circle", source: "contacts", filter: ["!", ["has", "point_count"]], layout: { visibility: "none" }, paint: { "circle-radius": 8, "circle-color": "#e456c8", "circle-stroke-width": 3, "circle-stroke-color": "#fff7fb" } });
      ["contact-pts", "contact-overlay", "clusters", "country-fill", "state-fill", "cities"].forEach(function (id) {
        map.on("mouseenter", id, function () { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", id, function () { if (!placingId) map.getCanvas().style.cursor = ""; });
      });
      var homeEl = document.createElement("button");
      homeEl.type = "button";
      homeEl.className = "home-pin";
      homeEl.title = "Home Base · " + homeLabel();
      homeEl.setAttribute("aria-label", "Home Base: " + homeLabel());
      homeEl.addEventListener("click", function (ev) { ev.stopPropagation(); openSettings(); });
      homeMarker = new maplibregl.Marker({ element: homeEl, anchor: "center" }).setLngLat([state.home.lon, state.home.lat]).addTo(map);
      recap = TravelRecap.create(map);
      recap.onChange(function (frame) {
        var label = document.getElementById("hud-label");
        var km = document.getElementById("hud-km");
        var play = document.getElementById("recap-play");
        if (label) label.textContent = frame.label;
        if (km) km.textContent = frame.km;
        if (play) play.textContent = frame.phase === "play" ? "Pause" : "Play";
      });
      /* Opening the app straight onto the recap (a reload or a Home Screen
         resume) builds the route here, since the tab switch already ran. */
      if (view === "recap") recap.build(state.home, TravelStats.legs(state));
      Promise.all([
        fetch("countries.geojson").then(function (res) { return res.json(); }),
        fetch("states.geojson").then(function (res) { return res.json(); })
      ]).then(function (pair) {
        pair[0].features.forEach(function (feature) { feature.id = feature.properties.iso; });
        pair[1].features.forEach(function (feature) { feature.id = feature.properties.postal; });
        countryIds = pair[0].features.map(function (feature) { return feature.id; });
        stateIds = pair[1].features.map(function (feature) { return feature.id; });
        map.getSource("countries").setData(pair[0]);
        map.getSource("states").setData(pair[1]);
        countriesReady = true;
        paintMap();
        syncLayers();
        refreshBadges();
        if (view === "itinerary") fitRoute();
      }).catch(function () { status("The map outlines didn’t load."); });
    });
    map.on("zoomend", refreshBadges);
    map.on("moveend", refreshClusterLabels);
    map.on("move", clampRouteLabels);
    map.on("moveend", clampRouteLabels);
    map.on("idle", clampRouteLabels);
    map.on("idle", refreshClusterLabels);
    map.on("click", function (event) {
      if (!placingId) {
        var layers = ["contact-overlay", "contact-pts", "clusters", "cities", "state-fill", "country-fill"].filter(function (id) { return map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none"; });
        var hits = layers.length ? map.queryRenderedFeatures(event.point, { layers: layers }) : [];
        if (!hits.length) return;
        var feature = hits[0];
        if (feature.layer.id === "clusters") {
          map.getSource("contacts").getClusterExpansionZoom(feature.properties.cluster_id).then(function (zoom) {
            map.easeTo({ center: feature.geometry.coordinates, zoom: zoom });
          }).catch(function () { status("Couldn’t open that cluster."); });
          return;
        }
        if (feature.layer.id === "contact-pts" || feature.layer.id === "contact-overlay") { openContact(feature.properties.id); return; }
        if (feature.layer.id === "cities") {
          var cp = feature.properties || {};
          openCityDetail(cp.name || "Place", cp.country || "", Number(cp.lat), Number(cp.lon));
          return;
        }
        if (feature.layer.id === "state-fill") { fly({ lat: event.lngLat.lat, lon: event.lngLat.lng }, 5); return; }
        if (feature.layer.id === "country-fill") {
          var iso = feature.properties.iso || feature.id;
          var painted = map.getFeatureState({ source: "countries", id: iso });
          if (painted && painted.on) openCountry(iso);
        }
        return;
      }
      var contact = findContact(placingId);
      placingId = "";
      map.getCanvas().style.cursor = "";
      if (!contact) return;
      contact.lat = event.lngLat.lat;
      contact.lon = event.lngLat.lng;
      contact.geoSource = "pin";
      refresh();
      status("Pin saved for " + contact.name + ".");
    });
    if (window.TravelSpace) window.travelSpace = TravelSpace.attach(map);
    if (previewMode) window.__travelMap = map;
    map.on("error", function (event) {
      var message = event && event.error && event.error.message || "";
      if (/tile|sprite|glyph|image/i.test(message)) return;
      if (message) status(message);
    });
    } catch (err) {
      map = null;
      status("The map couldn’t start in this browser. The lists and calendar still work.");
    }
  }

  function wire() {
    document.body.appendChild(document.getElementById("file"));
    document.body.appendChild(document.getElementById("sheet"));
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        var dlg = document.getElementById("sheet");
        if (dlg && dlg.open) { event.preventDefault(); requestClose(); }
      }
    });
    document.addEventListener("input", function (event) {
      if (event.target && event.target.id === "places-q") {
        placesQuery = event.target.value;
        renderPanel();
        return;
      }
      if (event.target.id === "place-q") filterPlaceList(event.target.value);
      if (event.target.id === "q") {
        var q = TravelGeo.norm(event.target.value);
        var results = document.getElementById("search-results");
        if (!q) { results.hidden = true; results.innerHTML = ""; return; }
        var hits = state.contacts.filter(function (contact) { return TravelGeo.norm(contact.name).indexOf(q) >= 0; }).slice(0, 8);
        results.hidden = !hits.length;
        results.innerHTML = hits.map(function (contact) {
          return '<button type="button" data-action="contact" data-id="' + esc(contact.id) + '">' + esc(contact.name) + '</button>';
        }).join("");
      }
    });
    document.addEventListener("change", function (event) {
      if (event.target.dataset && event.target.dataset.action === "leg-mode") { setLegMode(event.target); return; }
      if (event.target.dataset && event.target.dataset.action === "assign-photo") {
        var assignedPid = event.target.dataset.pid;
        if (assignPhoto(assignedPid, event.target.value)) openPhoto(assignedPid);
        return;
      }
      if (event.target.name === "kind" && event.target.form && event.target.form.dataset.form === "item") applyItemForm(event.target.form);
      if (event.target.closest && event.target.closest("form")) sheetDirty = true;
      if (event.target.id !== "custom-start" && event.target.id !== "custom-end") return;
      state.custom.start = document.getElementById("custom-start").value;
      state.custom.end = document.getElementById("custom-end").value;
      refresh();
    });
    document.body.appendChild(document.getElementById("photo-file"));
    document.getElementById("photo-file").addEventListener("change", function () {
      var picked = Array.prototype.slice.call(this.files || []);
      this.value = "";
      addPhotos(picked);
    });
    var dropZone = null;
    function markDrop(zone) {
      if (dropZone === zone) return;
      if (dropZone) dropZone.classList.remove("drop-on");
      dropZone = zone;
      if (dropZone) dropZone.classList.add("drop-on");
    }
    document.addEventListener("dragstart", function (event) {
      var ph = event.target.closest && event.target.closest(".ph[data-pid]");
      if (!ph) return;
      dragPid = ph.dataset.pid;
      try { event.dataTransfer.setData("text/plain", "photo:" + dragPid); event.dataTransfer.effectAllowed = "move"; } catch (err) {}
      document.body.classList.add("dragging-photo");
    });
    document.addEventListener("dragend", function () {
      dragPid = "";
      markDrop(null);
      document.body.classList.remove("dragging-photo");
    });
    document.addEventListener("dragover", function (event) {
      if (!dragPid) return;
      var zone = event.target.closest && event.target.closest("[data-drop]");
      markDrop(zone);
      if (!zone) return;
      event.preventDefault();
      try { event.dataTransfer.dropEffect = "move"; } catch (err) {}
    });
    document.addEventListener("drop", function (event) {
      if (!dragPid) return;
      var zone = event.target.closest && event.target.closest("[data-drop]");
      var pid = dragPid;
      dragPid = "";
      markDrop(null);
      document.body.classList.remove("dragging-photo");
      if (!zone) return;
      event.preventDefault();
      assignPhoto(pid, zone.dataset.drop);
    });
    document.getElementById("file").addEventListener("change", function () {
      var input = this;
      var file = input.files && input.files[0];
      input.value = "";
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var text = String(reader.result || "");
        var parsed = /BEGIN:VCARD/i.test(text) ? TravelParse.vcard(text) : TravelParse.csv(text);
        if (!parsed.length) parsed = TravelParse.vcard(text);
        if (!parsed.length) { status("No contacts in that file."); return; }
        absorb(parsed);
      };
      reader.onerror = function () { status("Couldn’t read that file."); };
      reader.readAsText(file);
    });
    document.getElementById("recap-play").addEventListener("click", function () {
      if (!recap) return;
      var phase = recap.snapshot().phase;
      if (phase === "play") recap.pause();
      else recap.play();
    });
    document.getElementById("recap-replay").addEventListener("click", function () { if (recap) recap.replay(); });
    document.getElementById("recap-full").addEventListener("click", function () {
      var node = document.getElementById("map-wrap");
      var fn = node.requestFullscreen || node.webkitRequestFullscreen;
      if (!fn) { status("Full screen isn’t available in this browser."); return; }
      Promise.resolve(fn.call(node)).then(function () { map.resize(); }, function () { status("Full screen was blocked."); });
    });
    document.getElementById("recap-save").addEventListener("click", function () {
      if (!recap) return;
      status("Recording the recap…");
      recap.exportVideo().then(function () { status("Video saved."); }, function (err) { status(err.message); });
    });
    document.addEventListener("fullscreenchange", function () { if (map) map.resize(); });
    window.addEventListener("keydown", function (event) {
      var tag = event.target && event.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.code === "Space" && view === "recap") {
        event.preventDefault();
        document.getElementById("recap-play").click();
      }
    });
    document.getElementById("pdf-file").addEventListener("change", function () {
      var input = this;
      var file = input.files && input.files[0];
      input.value = "";
      if (!file) return;
      var name = file.name.toLowerCase();
      if (name.endsWith(".docx") || /wordprocessingml/.test(file.type)) {
        setImportStatus("Reading the Word document…");
        file.arrayBuffer().then(function (buf) {
          return loadMammoth().then(function (mammoth) { return mammoth.extractRawText({ arrayBuffer: buf }); });
        }).then(function (result) {
          var clean = String(result && result.value || "").replace(/[ \t\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
          if (clean.length < 20) throw new Error("That document didn’t contain enough text.");
          if (importDraft) importDraft.text = clean;
          var box = document.getElementById("import-text");
          if (box) box.value = clean;
          importJob = { type: "text", text: clean };
          return parseMessage(clean);
        }).then(function (json) { acceptParsed(importDraft.text, json); }).catch(showImportError);
        return;
      }
      setImportStatus("Reading the PDF…");
      textFromPdf(file).then(function (parsed) {
        var clean = String(parsed.text || "").replace(/[ \t\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
        if (clean.length >= 20) {
          if (importDraft) importDraft.text = clean;
          importJob = { type: "text", text: clean };
          return parseMessage(clean).then(function (json) { acceptParsed(clean, json); });
        }
        setImportStatus("No text layer. Reading the scanned pages…");
        return pdfPagesAsImages(parsed.doc).then(function (shot) {
          if (shot.trimmed) setImportStatus("Reading the first four scanned pages…");
          scanImages(shot.images, shot.trimmed ? "Reading the first four scanned pages…" : "Reading the scanned pages…");
        });
      }).catch(showImportError);
    });
    document.getElementById("shot-file").addEventListener("change", function () {
      var input = this;
      var picked = Array.prototype.slice.call(input.files || []);
      input.value = "";
      if (!picked.length) return;
      var room = Math.max(0, 4 - importShots.length);
      var files = picked.slice(0, room);
      if (!files.length) { setImportStatus("Four images is the limit. Remove one to add another.", true); return; }
      setImportStatus("Preparing " + files.length + " image" + (files.length === 1 ? "" : "s") + "…");
      Promise.all(files.map(fileToImage)).then(function (images) {
        importShots = importShots.concat(images).slice(0, 4);
        renderImportShots();
        setImportStatus(picked.length > files.length ? "Only the first four images were kept. Remove one to swap it." : importShots.length + " image" + (importShots.length === 1 ? "" : "s") + " ready.");
      }).catch(showImportError);
    });
    var sheet = document.getElementById("sheet");
    sheet.addEventListener("cancel", function (event) {
      if (!sheetDirty) return;
      event.preventDefault();
      if (window.confirm("Close without saving your changes?")) closeSheet();
    });
    sheet.addEventListener("close", function () {
      if (fullUrl) { URL.revokeObjectURL(fullUrl); fullUrl = ""; }
    });
    sheet.addEventListener("click", function (event) {
      if (event.target === sheet) requestClose();
    });
    sheet.addEventListener("input", function (event) {
      if (event.target.closest("form")) sheetDirty = true;
    });
    window.addEventListener("hashchange", function () { readHash(true); });
    window.addEventListener("resize", function () { if (map) map.resize(); });
    if (location.hostname.endsWith("warrendaisey.com") && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js?v=19").catch(function () {
        status("Offline cache didn’t install. The app still works online.");
      });
    }
    var standalone = !!(navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches));
    if (/iP(hone|ad|od)/.test(navigator.userAgent)) document.documentElement.classList.add("ios");
    if (standalone) document.documentElement.classList.add("standalone");
  }

  function start() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    mount.innerHTML = shell();
    if (previewMode) {
      document.querySelectorAll(".banner").forEach(function (banner) {
        banner.hidden = false;
        banner.textContent = "Sample trips on this computer. Nothing is saved. The live page asks for your key.";
      });
    }
    stats = TravelStats.compute(state, currentPeriod());
    wire();
    bootMap();
    ready = true;
    readHash(true);
    if (!location.hash) history.replaceState({ t: view }, "", "#" + view);
  }

  function boot() {
    previewMode = preview();
    if (previewMode) {
      state = sample();
      start();
      return;
    }
    WdGate.open({
      title: "Travel",
      kicker: "private",
      onReady: function (ctx) {
        var secret = ctx && ctx.secret || "";
        if (!secret) {
          try { if (window.AssistantCrypto) AssistantCrypto.clearSession(); } catch (e) {}
          location.reload();
          return;
        }
        if (window.WdApi) WdApi.setSecret(secret);
        keySecret = secret;
        return TravelVault.open(secret).then(function (opened) {
          vault = opened;
          var localP = opened.load().catch(function (err) {
            vaultLocked = true;
            return { __err: err };
          });
          var remoteP = window.WdApi
            ? WdApi.request("recipes", STATE_PATH).then(function (r) { return r && r.ok && r.json ? r.json.state : null; }, function () { return null; })
            : Promise.resolve(null);
          return Promise.all([localP, remoteP]);
        }).then(function (pair) {
          var localData = pair[0] && pair[0].__err ? null : pair[0];
          var localErr = pair[0] && pair[0].__err ? pair[0].__err : null;
          var remoteData = pair[1];
          state = mergeRemoteState(localData, remoteData);
          start();
          if (localErr) {
            if (localErr.code === "format") status("Local travel vault wasn’t valid; loaded cloud state.");
            else status("Local travel vault didn’t open with this key; loaded cloud state.");
          } else if (remoteData && vault && !vaultLocked) {
            vault.save(state).catch(function () {});
          } else if (!remoteData && localData && !vaultLocked) {
            pushCloudState();
          }
        });
      }
    });
  }
  boot();
})();
