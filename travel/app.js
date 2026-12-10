/* Private travel map: contacts, visited places, and a flight recap.
   Sample trips load only on localhost with ?preview=1 and are never saved. */
(function () {
  var EMPTY = { type: "FeatureCollection", features: [] };
  var view = "map";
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
      home: { name: "Charlotte", country: "US", admin: "NC", lat: 35.2272, lon: -80.8431 },
      contacts: [],
      trips: [],
      marks: { countries: {}, states: {}, cities: [] },
      geoCache: {},
      period: "all",
      custom: { start: "", end: "" }
    };
  }
  function sample() {
    var data = blank();
    function stop(city, country, admin, lat, lon, arrive, depart) {
      return { id: uid(), city: city, country: country, admin: admin || "", lat: lat, lon: lon, arrive: arrive, depart: depart };
    }
    data.trips = [
      { id: "lon", title: "London", start: "2024-03-12", end: "2024-03-18", stops: [stop("London", "GB", "", 51.5074, -0.1278, "2024-03-12", "2024-03-18")] },
      { id: "mar", title: "Marrakesh", start: "2024-11-02", end: "2024-11-09", stops: [
        stop("Marrakesh", "MA", "", 31.6295, -7.9811, "2024-11-02", "2024-11-05"),
        stop("Essaouira", "MA", "", 31.5085, -9.7595, "2024-11-06", "2024-11-09")
      ] },
      { id: "tyo", title: "Tokyo", start: "2025-04-04", end: "2025-04-12", stops: [stop("Tokyo", "JP", "", 35.6762, 139.6503, "2025-04-04", "2025-04-12")] },
      { id: "nyc", title: "New York", start: "2025-08-15", end: "2025-08-17", stops: [stop("New York", "US", "NY", 40.7128, -74.006, "2025-08-15", "2025-08-17")] },
      { id: "rom", title: "Rome", start: "2025-10-01", end: "2025-10-06", stops: [stop("Rome", "IT", "", 41.9028, 12.4964, "2025-10-01", "2025-10-06")] },
      { id: "mex", title: "Mexico City", start: "2026-01-20", end: "2026-01-24", stops: [stop("Mexico City", "MX", "", 19.4326, -99.1332, "2026-01-20", "2026-01-24")] }
    ];
    return data;
  }
  function normalize(data) {
    var base = blank();
    data = data || base;
    data.home = Object.assign(base.home, data.home || {});
    data.contacts = data.contacts || [];
    data.trips = data.trips || [];
    data.marks = data.marks || { countries: {}, states: {}, cities: [] };
    data.marks.countries = data.marks.countries || {};
    data.marks.states = data.marks.states || {};
    data.marks.cities = data.marks.cities || [];
    data.geoCache = data.geoCache || {};
    data.period = data.period || "all";
    data.custom = data.custom || { start: "", end: "" };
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
  function persist() {
    if (!ready || previewMode || !vault || vaultLocked) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      vault.save(state).catch(function () { status("Couldn’t save on this phone."); });
    }, 300);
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

  function shell() {
    return '' +
      '<div class="shell" id="shell" data-view="map">' +
        '<header class="topbar">' +
          '<div class="top-row">' +
            '<div class="brand"><img src="apple-touch-icon.png" alt=""><div><p class="kicker">Private</p><h1>Travel</h1></div></div>' +
            '<div class="top-actions">' +
              '<button type="button" class="tbtn" data-action="people">People</button>' +
              '<button type="button" class="tbtn" data-action="import">Import</button>' +
              '<button type="button" class="tbtn icon" data-action="settings" aria-label="Settings">⚙</button>' +
              '<button type="button" class="tbtn" id="lock" data-action="lock">Lock</button>' +
            '</div>' +
          '</div>' +
          '<p class="banner" id="banner" hidden></p>' +
        '</header>' +
        '<div class="body">' +
          '<section class="panel" id="panel"></section>' +
          '<div class="stage"><div class="map-wrap" id="map-wrap">' +
            '<div id="map"></div>' +
            '<div class="float" id="float"><input id="q" type="search" placeholder="Search people" autocomplete="off" enterkeyhint="search">' +
              '<div class="search-results" id="search-results" hidden></div>' +
              '<p class="map-stats" id="map-stats"></p><p class="status" id="status" hidden></p></div>' +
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
        '<nav class="nav" aria-label="Sections">' +
          '<button type="button" data-action="view" data-view="map" aria-pressed="true">' + icon("pin") + 'Map</button>' +
          '<button type="button" data-action="view" data-view="places" aria-pressed="false">' + icon("globe") + 'Places</button>' +
          '<button type="button" data-action="view" data-view="trips" aria-pressed="false">' + icon("route") + 'Trips</button>' +
          '<button type="button" data-action="view" data-view="recap" aria-pressed="false">' + icon("play") + 'Recap</button>' +
        '</nav>' +
        '<input id="file" type="file" accept=".vcf,.vcard,.csv,text/vcard,text/csv,text/x-vcard" hidden>' +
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
    return '<div class="stats">' +
      stat(stats.countryCount, "Countries") +
      stat(stats.worldPercent.toFixed(1) + "%", "of the world") +
      stat(stats.continentCount + " / 7", "Continents") +
      stat(stats.stateCount, "US states") +
      stat(stats.travelDays, "Travel days") +
      stat(stats.crossings, "Crossings") +
      '</div>';
  }
  function stat(value, label) {
    return '<div class="stat"><b>' + esc(value) + '</b><span>' + esc(label) + '</span></div>';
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
    if (!stats.countries.length) return '<p class="empty">No places in this range yet.</p>';
    return stats.countries.map(function (country) {
      return '<button type="button" class="row" data-action="show-country" data-iso="' + esc(country.iso) + '"><span>' +
        TravelGeo.flag(country.iso) + ' ' + esc(country.name) + '</span><strong class="days">' + (country.days ? country.days + "d" : "Marked") + '</strong></button>';
    }).join("");
  }
  function renderPanel() {
    var panel = document.getElementById("panel");
    if (!panel || !stats) return;
    var html = "";
    if (view === "map") {
      html = '<div class="section-title"><h2>On this map</h2></div>' + statCards() +
        '<p class="muted">People are pins. Countries and states are filled from your trips. Home is ' + esc(state.home.name) + '.</p>' +
        peopleRows(8);
    } else if (view === "places") {
      html = statCards() + chips() +
        '<p class="muted">' + esc(stats.continents.join(", ") || "No continents yet") + '. Percent uses ' + stats.worldCount + ' countries: the 193 UN members plus Vatican City and Palestine.</p>' +
        '<div class="section-title"><h2>Countries</h2></div>' + countryRows() +
        '<div class="actions"><button type="button" class="ghost" data-action="add-country">Country</button><button type="button" class="ghost" data-action="add-state">State</button><button type="button" class="ghost" data-action="add-city">City</button></div>' +
        stateRows() + cityRows();
    } else if (view === "trips") {
      html = '<div class="section-title"><h2>Trips</h2><button type="button" class="ghost" data-action="edit-trip">Add</button></div>' +
        (state.trips.length ? "" : '<p class="empty">Add a trip with dates. Days fill the map, and the recap flies each route from ' + esc(state.home.name) + '.</p>') +
        tripRows();
    }
    panel.innerHTML = html;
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
    if (!stats.cities.length) return "";
    return '<div class="section-title"><h2>Cities</h2></div>' + stats.cities.map(function (city) {
      return '<div class="row"><span>' + esc(city.name) + '<br><small>' + esc(city.country || "") + '</small></span><strong class="days">' + (city.days ? city.days + "d" : "") + '</strong></div>';
    }).join("");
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
    persist();
  }

  function setView(next) {
    if (map && view !== "recap" && next === "recap") {
      var center = map.getCenter();
      savedView = { center: [center.lng, center.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    }
    var leavingRecap = view === "recap" && next !== "recap";
    view = next;
    var shellNode = document.getElementById("shell");
    shellNode.dataset.view = view;
    shellNode.querySelectorAll(".nav button").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.dataset.view === view ? "true" : "false");
    });
    document.getElementById("hud").hidden = view !== "recap";
    if (view !== "recap" && recap) recap.pause();
    syncLayers();
    renderPanel();
    syncHome();
    refreshBadges();
    if (view === "recap" && recap) recap.build(state.home, TravelStats.legs(state));
    requestAnimationFrame(function () {
      if (!map) return;
      map.resize();
      if (leavingRecap && savedView) map.jumpTo(savedView);
    });
  }

  function openSheet(html) {
    var dialog = document.getElementById("sheet");
    dialog.innerHTML = '<div class="sheet-body">' + html + '</div>';
    if (!dialog.open) dialog.showModal();
  }
  function closeSheet() {
    var dialog = document.getElementById("sheet");
    if (dialog.open) dialog.close();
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
    openSheet(
      '<h2>Home</h2><p class="muted">Routes in the recap start here. Charlotte is the default.</p>' +
      '<form class="stack" data-form="settings">' +
        '<label>City<input name="name" value="' + esc(home.name) + '"></label>' +
        '<label>Country<input name="country" value="' + esc((TravelGeo.country(home.country) || {}).name || home.country) + '"></label>' +
        '<label>State<input name="admin" value="' + esc((TravelGeo.state(home.admin) || {}).name || home.admin || "") + '" placeholder="If it’s in the US"></label>' +
        '<button class="primary" type="submit">Save home</button>' +
      '</form>' +
      '<p class="muted">Contacts, trips, and places are encrypted on this phone with the same key as the daily assistant. Locating a city sends that place to OpenStreetMap Nominatim, one lookup a second, and keeps the result here.</p>' +
      '<button type="button" class="danger" data-action="erase">Erase data on this phone</button>'
    );
  }
  function openCountry(iso) {
    var info = TravelGeo.country(iso) || { iso: iso, name: iso, lat: null, lon: null };
    var row = (stats.countries || []).filter(function (item) { return item.iso === iso; })[0];
    var marked = !!(state.marks.countries || {})[iso];
    var trips = state.trips.filter(function (trip) {
      return (trip.stops || []).some(function (stop) { return stop.country === iso; });
    });
    openSheet(
      '<h2>' + TravelGeo.flag(iso) + ' ' + esc(info.name) + '</h2>' +
      '<p class="muted">' + (row && row.days ? row.days + ' days in this range.' : 'Marked as visited.') + '</p>' +
      (trips.length ? trips.map(function (trip) { return '<p>' + esc(trip.title || trip.start) + '</p>'; }).join("") : '<p class="empty">No dated trip yet.</p>') +
      '<div class="actions"><button type="button" class="primary" data-action="toggle-country" data-iso="' + esc(iso) + '">' + (marked ? "Unmark" : "Mark visited") + '</button>' +
      (info.lat != null ? '<button type="button" class="ghost" data-action="fly" data-lat="' + info.lat + '" data-lon="' + info.lon + '" data-zoom="3.4">Show</button>' : '') +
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
    openSheet('<h2>City</h2><form class="stack" data-form="city"><label>City<input name="name" required></label><label>Country<input name="country" placeholder="Country"></label><button class="primary" type="submit">Add city</button></form>');
  }
  function openTrip(id) {
    var trip = id ? findTrip(id) : { id: "", title: "", start: "", end: "", stops: [{ id: uid(), city: "", country: "", admin: "", arrive: "", depart: "" }] };
    if (!trip) return;
    if (!trip.stops || !trip.stops.length) trip.stops = [{ id: uid(), city: "", country: "", admin: "" }];
    var stops = trip.stops.map(function (stop) {
      var country = TravelGeo.country(stop.country);
      var admin = TravelGeo.state(stop.admin);
      return '<div class="stop"><label>City<input class="stop-city" value="' + esc(stop.city || "") + '"></label>' +
        '<label>Country<input class="stop-country" value="' + esc(country ? country.name : (stop.country || "")) + '"></label>' +
        '<label>State<input class="stop-admin" value="' + esc(admin ? admin.name : (stop.admin || "")) + '" placeholder="US only"></label>' +
        '<div class="dates"><label>Arrive<input class="stop-arrive" type="date" value="' + esc(stop.arrive || "") + '"></label><label>Leave<input class="stop-depart" type="date" value="' + esc(stop.depart || "") + '"></label></div></div>';
    }).join("");
    openSheet(
      '<h2>' + (id ? "Edit trip" : "Add trip") + '</h2>' +
      '<form class="stack" data-form="trip" data-id="' + esc(trip.id || "") + '">' +
        '<label>Title<input name="title" value="' + esc(trip.title || "") + '"></label>' +
        '<div class="dates"><label>Start<input name="start" type="date" value="' + esc(trip.start || "") + '" required></label><label>End<input name="end" type="date" value="' + esc(trip.end || "") + '"></label></div>' +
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
    if (action === "view") setView(btn.dataset.view);
    else if (action === "period") { state.period = btn.dataset.period; refresh(); }
    else if (action === "people") openPeople();
    else if (action === "import") document.getElementById("file").click();
    else if (action === "settings") openSettings();
    else if (action === "lock") {
      if (previewMode) location.href = location.pathname;
      else if (window.WdGate) WdGate.lock();
    } else if (action === "contact") openContact(btn.dataset.id);
    else if (action === "edit-trip") openTrip(btn.dataset.id || "");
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
    else if (action === "delete-trip") { state.trips = state.trips.filter(function (t) { return t.id !== btn.dataset.id; }); closeSheet(); refresh(); }
    else if (action === "erase") confirmErase();
    else if (action === "erase-yes") doErase();
    else if (action === "add-stop") addStopField();
  }
  function onSubmit(event) {
    var form = event.target;
    if (!form.dataset || !form.dataset.form) return;
    event.preventDefault();
    if (form.dataset.form === "trip") saveTrip(form);
    else if (form.dataset.form === "contact") saveContact(form);
    else if (form.dataset.form === "settings") saveSettings(form);
    else if (form.dataset.form === "city") saveCity(form);
  }
  function addStopField() {
    var box = document.getElementById("stops");
    if (!box) return;
    var node = document.createElement("div");
    node.className = "stop";
    node.innerHTML = '<label>City<input class="stop-city"></label><label>Country<input class="stop-country"></label><label>State<input class="stop-admin" placeholder="US only"></label><div class="dates"><label>Arrive<input class="stop-arrive" type="date"></label><label>Leave<input class="stop-depart" type="date"></label></div>';
    box.appendChild(node);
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
    var country = TravelGeo.matchCountry(form.country.value);
    var admin = TravelGeo.matchState(form.admin.value);
    if (form.country.value.trim() && !country) { status("That country wasn’t recognized."); return; }
    state.home.name = form.name.value.trim() || "Charlotte";
    if (country) state.home.country = country.iso;
    state.home.admin = admin ? admin.postal : "";
    var query = [state.home.name, admin && admin.name, country && country.name].filter(Boolean).join(", ");
    closeSheet();
    status("Locating " + state.home.name + "…");
    TravelGeo.search(query).then(function (hit) {
      if (hit) { state.home.lat = hit.lat; state.home.lon = hit.lon; }
      refresh();
      status("Home is " + state.home.name + ".");
    }, function () { refresh(); status("Couldn’t locate that city. The previous pin is unchanged."); });
  }
  function saveCity(form) {
    var country = TravelGeo.matchCountry(form.country.value);
    var name = form.name.value.trim();
    if (!name) return;
    var query = [name, country && country.name].filter(Boolean).join(", ");
    closeSheet();
    TravelGeo.search(query).then(function (hit) {
      state.marks.cities.push({
        id: uid(),
        name: (hit && hit.city) || name,
        country: (country && country.iso) || (hit && hit.country) || "",
        admin: "",
        lat: hit ? hit.lat : null,
        lon: hit ? hit.lon : null
      });
      if (country) state.marks.countries[country.iso] = true;
      refresh();
    }, function () { status("Couldn’t locate that city."); });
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
        });
      });
    });
    chain.then(function () {
      stops.forEach(function (stop) { delete stop.countryName; delete stop.adminName; });
      var existing = findTrip(trip.id);
      if (existing) state.trips = state.trips.map(function (item) { return item.id === trip.id ? trip : item; });
      else state.trips.push(trip);
      if (!trip.title) trip.title = stops.map(function (stop) { return stop.city; }).filter(Boolean).join(", ");
      refresh();
      status("Trip saved.");
    }, function () { status("A stop couldn’t be located. The trip was not saved."); });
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
    setView("map");
    map.flyTo({ center: [place.lon, place.lat], zoom: zoom || 4, essential: true });
  }
  function beginPin(id) {
    placingId = id;
    closeSheet();
    setView("map");
    status("Tap the map to place this contact.");
    map.getCanvas().style.cursor = "crosshair";
  }
  function confirmErase() {
    openSheet('<h2>Erase this phone?</h2><p>The encrypted travel data on this phone is deleted. Nothing is removed from anywhere else.</p><div class="actions"><button type="button" class="danger" data-action="erase-yes">Erase</button><button type="button" class="ghost" data-action="settings">Cancel</button></div>');
  }
  function doErase() {
    state = blank();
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
    return {
      type: "FeatureCollection",
      features: (stats ? stats.cities : []).filter(function (c) { return c.lat != null && c.lon != null; }).map(function (c) {
        return { type: "Feature", properties: { name: c.name }, geometry: { type: "Point", coordinates: [c.lon, c.lat] } };
      })
    };
  }
  function paintMap() {
    if (!map || !countriesReady || !stats) return;
    var countries = {};
    var statesOn = {};
    stats.countries.forEach(function (item) { countries[item.iso] = item.days; });
    stats.states.forEach(function (item) { statesOn[item.postal] = item.days; });
    countryIds.forEach(function (id) {
      map.setFeatureState({ source: "countries", id: id }, { on: countries[id] != null, days: countries[id] || 0 });
    });
    stateIds.forEach(function (id) {
      map.setFeatureState({ source: "states", id: id }, { on: statesOn[id] != null, days: statesOn[id] || 0 });
    });
    var contacts = map.getSource("contacts");
    var cities = map.getSource("cities");
    if (contacts) contacts.setData(contactCollection());
    if (cities) cities.setData(cityCollection());
  }
  function syncLayers() {
    if (!map || !map.getLayer("country-fill")) return;
    var base = view === "recap" ? "none" : "visible";
    ["country-fill", "country-line", "state-fill", "state-line", "cities", "contact-pts", "clusters"].forEach(function (id) {
      map.setLayoutProperty(id, "visibility", base);
    });
    var arcs = view === "recap" ? "visible" : "none";
    ["arcs-glow", "arcs-core"].forEach(function (id) { map.setLayoutProperty(id, "visibility", arcs); });
  }
  function syncHome() {
    if (!homeMarker || !state) return;
    if (view === "recap") homeMarker.remove();
    else homeMarker.setLngLat([state.home.lon, state.home.lat]).addTo(map);
  }
  function refreshBadges() {
    badgeMarkers.forEach(function (marker) { marker.remove(); });
    badgeMarkers = [];
    if (!map || !stats || view === "recap") return;
    var zoom = map.getZoom();
    var countries = stats.countries.filter(function (item) { return item.lat != null && (zoom < 4 || item.iso !== "US"); });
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
    if (!map || !map.getSource("contacts") || view === "recap") return;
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
      "fill-color": ["case", ["boolean", ["feature-state", "on"], false], ["interpolate", ["linear"], ["feature-state", "days"], 0, "#163e78", 1, "#1d5cbf", 7, "#2f7ef0", 21, "#59c2ff", 60, "#d5f2ff"], "rgba(0,0,0,0)"],
      "fill-opacity": ["case", ["boolean", ["feature-state", "on"], false], 0.62, 0]
    };
  }
  function linePaint() {
    return {
      "line-color": "#e7f6ff",
      "line-width": 1.1,
      "line-opacity": ["case", ["boolean", ["feature-state", "on"], false], 0.9, 0]
    };
  }
  function bootMap() {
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
      pitch: 0,
      projection: "globe",
      attributionControl: false,
      canvasContextAttributes: { antialias: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false },
      fadeDuration: 0
    });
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
      map.addLayer({ id: "country-fill", type: "fill", source: "countries", paint: fillPaint() });
      map.addLayer({ id: "country-line", type: "line", source: "countries", paint: linePaint() });
      map.addLayer({ id: "state-fill", type: "fill", source: "states", paint: fillPaint(), minzoom: 3.2 });
      map.addLayer({ id: "state-line", type: "line", source: "states", paint: linePaint(), minzoom: 3.2 });
      map.addLayer({ id: "arcs-glow", type: "line", source: "arcs", layout: { visibility: "none" }, paint: { "line-color": "#3d8bff", "line-width": 8, "line-blur": 5, "line-opacity": 0.75 } });
      map.addLayer({ id: "arcs-core", type: "line", source: "arcs", layout: { visibility: "none" }, paint: { "line-color": "#f3fbff", "line-width": 2.2 } });
      map.addLayer({ id: "cities", type: "circle", source: "cities", paint: { "circle-radius": 4.5, "circle-color": "#ffd36a", "circle-stroke-width": 1.5, "circle-stroke-color": "#ffffff" } });
      map.addLayer({ id: "clusters", type: "circle", source: "contacts", filter: ["has", "point_count"], paint: { "circle-color": "#1c6cff", "circle-radius": 16, "circle-stroke-width": 2, "circle-stroke-color": "#d7f3ff" } });
      map.addLayer({ id: "contact-pts", type: "circle", source: "contacts", filter: ["!", ["has", "point_count"]], paint: { "circle-radius": 6, "circle-color": "#7fd0ff", "circle-stroke-width": 2, "circle-stroke-color": "#ffffff" } });
      ["contact-pts", "clusters", "country-fill", "state-fill", "cities"].forEach(function (id) {
        map.on("mouseenter", id, function () { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", id, function () { if (!placingId) map.getCanvas().style.cursor = ""; });
      });
      var homeEl = document.createElement("div");
      homeEl.className = "home-pin";
      homeEl.title = state.home.name;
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
        refreshBadges();
      }).catch(function () { status("The map outlines didn’t load."); });
    });
    map.on("zoomend", refreshBadges);
    map.on("moveend", refreshClusterLabels);
    map.on("idle", refreshClusterLabels);
    map.on("click", function (event) {
      if (!placingId) {
        var layers = ["contact-pts", "clusters", "cities", "state-fill", "country-fill"].filter(function (id) { return map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none"; });
        var hits = layers.length ? map.queryRenderedFeatures(event.point, { layers: layers }) : [];
        if (!hits.length) return;
        var feature = hits[0];
        if (feature.layer.id === "clusters") {
          map.getSource("contacts").getClusterExpansionZoom(feature.properties.cluster_id).then(function (zoom) {
            map.easeTo({ center: feature.geometry.coordinates, zoom: zoom });
          });
          return;
        }
        if (feature.layer.id === "contact-pts") { openContact(feature.properties.id); return; }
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
    map.on("error", function (event) {
      var message = event && event.error && event.error.message || "";
      if (/tile|sprite|glyph|image/i.test(message)) return;
      if (message) status(message);
    });
  }

  function wire() {
    document.body.appendChild(document.getElementById("file"));
    document.body.appendChild(document.getElementById("sheet"));
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    document.addEventListener("input", function (event) {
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
      if (event.target.id !== "custom-start" && event.target.id !== "custom-end") return;
      state.custom.start = document.getElementById("custom-start").value;
      state.custom.end = document.getElementById("custom-end").value;
      refresh();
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
      if (event.code !== "Space" || view !== "recap") return;
      var tag = event.target && event.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      event.preventDefault();
      document.getElementById("recap-play").click();
    });
    window.addEventListener("resize", function () { if (map) map.resize(); });
    if (location.hostname.endsWith("warrendaisey.com") && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(function () {});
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
      var banner = document.getElementById("banner");
      banner.hidden = false;
      banner.textContent = "Sample trips on this computer. Nothing is saved. The live page asks for your key.";
    }
    stats = TravelStats.compute(state, currentPeriod());
    wire();
    bootMap();
    renderPanel();
    renderMapStats();
    ready = true;
  }

  function boot() {
    previewMode = preview();
    if (previewMode) {
      state = sample();
      start();
      return;
    }
    if (!window.WdGate || !window.crypto || !crypto.subtle) {
      document.getElementById("app").innerHTML = "<p class='empty'>Unlocking needs a private browser connection.</p>";
      return;
    }
    WdGate.open({
      title: "Travel",
      kicker: "private",
      onReady: function (ctx) {
        var secret = ctx && ctx.secret || "";
        if (!secret) {
          state = blank();
          start();
          status("This phone has no saved key, so this visit stays in the tab.");
          return;
        }
        return TravelVault.open(secret).then(function (opened) {
          vault = opened;
          return opened.load();
        }).then(function (data) {
          state = normalize(data || blank());
          start();
        }, function () {
          vaultLocked = true;
          state = blank();
          start();
          status("Saved travel data on this phone didn’t open with this key. It was left untouched.");
        });
      }
    });
  }
  boot();
})();
