/* Day counts, visited places, and flight legs. Home counts as visited.
   Travel days are days outside the home country. A border crossing is a
   country change between stops, including leaving home and coming back. */
(function (global) {
  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function parse(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function fmt(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }

  function daysBetween(start, end) {
    var a = parse(start);
    var b = parse(end || start);
    if (a == null) return [];
    if (b == null || b < a) b = a;
    var out = [];
    var guard = 0;
    for (var t = a; t <= b && guard < 4000; t += 86400000) {
      out.push(fmt(t));
      guard++;
    }
    return out;
  }

  function inPeriod(day, period) {
    if (!period) return true;
    return day >= period.start && day <= period.end;
  }

  function stopRanges(trip) {
    var stops = trip.stops || [];
    if (!stops.length) return [];
    var dated = stops.every(function (stop) { return !!stop.arrive; });
    if (dated) {
      return stops.map(function (stop) {
        return { stop: stop, start: stop.arrive, end: stop.depart || stop.arrive };
      });
    }
    var span = daysBetween(trip.start, trip.end || trip.start);
    if (!span.length) return stops.map(function (stop) { return { stop: stop, start: "", end: "" }; });
    return stops.map(function (stop, index) {
      var from = Math.floor(index * span.length / stops.length);
      var to = Math.floor((index + 1) * span.length / stops.length) - 1;
      if (to < from) to = from;
      return { stop: stop, start: span[from], end: span[Math.min(to, span.length - 1)] };
    });
  }

  function lookupCountry(iso) {
    var list = (global.TravelMeta && global.TravelMeta.countries) || [];
    for (var i = 0; i < list.length; i++) if (list[i].iso === iso) return list[i];
    return { iso: iso, name: iso, continent: "", lat: null, lon: null, world: false };
  }

  function lookupState(postal) {
    var list = (global.TravelMeta && global.TravelMeta.states) || [];
    for (var i = 0; i < list.length; i++) if (list[i].postal === postal) return list[i];
    return { postal: postal, name: postal, lat: null, lon: null };
  }

  function localToday() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  /* A trip counts as visited once it has started (start on or before today).
     Trips that start later are upcoming and never add visited countries. */
  function tripStarted(trip, today) {
    var start = trip.start || trip.end || "";
    if (!start) {
      var stops = trip.stops || [];
      for (var i = 0; i < stops.length; i++) if (stops[i].arrive) { start = stops[i].arrive; break; }
    }
    return !start || start <= today;
  }

  function compute(state, period, today) {
    today = today || localToday();
    var home = state.home || {};
    var visitedTrip = {};
    var upcomingTrip = {};
    var countryDays = {};
    var stateDays = {};
    var cityDays = {};
    var away = {};
    var ranges = [];
    (state.trips || []).forEach(function (trip) {
      stopRanges(trip).forEach(function (range) {
        var days = daysBetween(range.start, range.end).filter(function (day) { return inPeriod(day, period); });
        if (!days.length && period) return;
        ranges.push({ stop: range.stop, days: days, trip: trip });
        var iso = range.stop.country || "";
        if (iso) {
          if (tripStarted(trip, today)) visitedTrip[iso] = true;
          else upcomingTrip[iso] = true;
        }
        days.forEach(function (day) {
          if (iso) {
            countryDays[iso] = countryDays[iso] || {};
            countryDays[iso][day] = true;
            if (iso !== home.country) away[day] = true;
          }
          if (iso === "US" && range.stop.admin) {
            stateDays[range.stop.admin] = stateDays[range.stop.admin] || {};
            stateDays[range.stop.admin][day] = true;
          }
          var cityKey = (range.stop.city || "") + "|" + iso;
          if (range.stop.city) {
            cityDays[cityKey] = cityDays[cityKey] || { name: range.stop.city, country: iso, admin: range.stop.admin || "", lat: range.stop.lat, lon: range.stop.lon, days: {} };
            days.forEach(function (d) { cityDays[cityKey].days[d] = true; });
            if (range.stop.lat != null) cityDays[cityKey].lat = range.stop.lat;
            if (range.stop.lon != null) cityDays[cityKey].lon = range.stop.lon;
          }
        });
      });
    });

    var marks = state.marks || { countries: {}, states: {}, cities: [] };
    if (!period && home.country) marks = Object.assign({}, marks, { countries: Object.assign({}, marks.countries) });
    var countries = {};
    Object.keys(visitedTrip).forEach(function (iso) { countries[iso] = true; });
    if (!period) {
      Object.keys(marks.countries || {}).forEach(function (iso) { if (marks.countries[iso]) countries[iso] = true; });
      if (home.country) countries[home.country] = true;
    }
    var upcomingOnly = {};
    Object.keys(upcomingTrip).forEach(function (iso) { if (!countries[iso]) upcomingOnly[iso] = true; });
    Object.keys(upcomingOnly).forEach(function (iso) { countries[iso] = true; });
    var countryList = Object.keys(countries).map(function (iso) {
      var info = lookupCountry(iso);
      var days = Object.keys(countryDays[iso] || {}).length;
      return {
        iso: iso,
        name: info.name,
        continent: info.continent,
        lat: info.lat,
        lon: info.lon,
        world: !!info.world,
        days: days,
        marked: !!(marks.countries && marks.countries[iso]) || iso === home.country,
        visited: !upcomingOnly[iso],
        upcoming: !!upcomingTrip[iso],
        upcomingOnly: !!upcomingOnly[iso]
      };
    }).sort(function (a, b) { return b.days - a.days || a.name.localeCompare(b.name); });

    var states = {};
    Object.keys(stateDays).forEach(function (postal) { states[postal] = true; });
    if (!period) {
      Object.keys(marks.states || {}).forEach(function (postal) { if (marks.states[postal]) states[postal] = true; });
      if (home.country === "US" && home.admin) states[home.admin] = true;
    }
    var stateList = Object.keys(states).map(function (postal) {
      var info = lookupState(postal);
      return {
        postal: postal,
        name: info.name,
        lat: info.lat,
        lon: info.lon,
        days: Object.keys(stateDays[postal] || {}).length,
        marked: !!(marks.states && marks.states[postal]) || (home.country === "US" && home.admin === postal)
      };
    }).sort(function (a, b) { return b.days - a.days || a.name.localeCompare(b.name); });

    var cities = Object.keys(cityDays).map(function (key) {
      var city = cityDays[key];
      return { name: city.name, country: city.country, admin: city.admin, lat: city.lat, lon: city.lon, days: Object.keys(city.days).length };
    });
    if (!period) {
      (marks.cities || []).forEach(function (city) {
        var exists = cities.some(function (item) {
          return item.name === city.name && item.country === city.country;
        });
        if (!exists) cities.push({ name: city.name, country: city.country, admin: city.admin || "", lat: city.lat, lon: city.lon, days: 0, marked: true });
      });
    }
    cities.sort(function (a, b) { return b.days - a.days || a.name.localeCompare(b.name); });

    var worldCount = (global.TravelMeta && global.TravelMeta.worldCount) || 195;
    var worldVisited = countryList.filter(function (item) { return item.world && item.visited; });
    var worldUpcoming = countryList.filter(function (item) { return item.world && item.upcoming; });
    var upcomingContinents = {};
    worldUpcoming.forEach(function (item) { if (item.continent) upcomingContinents[item.continent] = true; });
    var continents = {};
    worldVisited.forEach(function (item) { if (item.continent) continents[item.continent] = true; });
    var continentNames = Object.keys(continents).sort();
    var properStates = stateList.filter(function (item) { return item.postal !== "DC"; });

    var crossings = 0;
    var trips = (state.trips || []).slice().sort(function (a, b) {
      return String(a.start || "").localeCompare(String(b.start || ""));
    });
    trips.forEach(function (trip) {
      var prev = home.country || "";
      var moved = false;
      stopRanges(trip).forEach(function (range) {
        var iso = range.stop.country || "";
        var days = daysBetween(range.start, range.end).filter(function (day) { return inPeriod(day, period); });
        if (!iso || (period && !days.length)) return;
        moved = true;
        if (iso !== prev) { crossings++; prev = iso; }
      });
      if (moved && prev && home.country && prev !== home.country) crossings++;
    });

    return {
      countries: countryList,
      states: stateList,
      cities: cities,
      countryCount: worldVisited.length,
      worldCount: worldCount,
      worldPercent: worldCount ? (worldVisited.length / worldCount) * 100 : 0,
      continents: continentNames,
      continentCount: continentNames.length,
      upcomingCountryCount: worldUpcoming.length,
      upcomingWorldPercent: worldCount ? (worldUpcoming.length / worldCount) * 100 : 0,
      upcomingContinentCount: Object.keys(upcomingContinents).length,
      stateCount: properStates.length,
      travelDays: Object.keys(away).length,
      crossings: crossings
    };
  }

  var VALID_MODES = { plane: true, car: true, train: true, boat: true };

  function normalizeMode(mode) {
    var m = String(mode || "").toLowerCase();
    return VALID_MODES[m] ? m : "plane";
  }

  /* Build sequential chained legs for one trip:
     Home -> Stop 1 -> Stop 2 -> ... -> Last Stop -> Home. */
  function tripLegs(trip, home) {
    if (!trip) return [];
    home = home || {};
    var hasHome = home.lat != null && home.lon != null && isFinite(home.lat) && isFinite(home.lon);
    var homePt = hasHome ? { name: home.name || "Home", country: home.country || "", lat: Number(home.lat), lon: Number(home.lon) } : null;
    var validStops = (trip.stops || []).filter(function (stop) {
      return stop && stop.lat != null && stop.lon != null && isFinite(stop.lat) && isFinite(stop.lon);
    });
    if (!validStops.length) return [];

    var mode = normalizeMode(trip.mode);
    var points = [];
    if (homePt) {
      var firstDist = global.TravelGeo.haversine(homePt, validStops[0]);
      if (firstDist >= 15) points.push(homePt);
    }
    validStops.forEach(function (stop) {
      var pt = { name: stop.city || "Stop", country: stop.country || "", lat: Number(stop.lat), lon: Number(stop.lon) };
      if (points.length) {
        var d = global.TravelGeo.haversine(points[points.length - 1], pt);
        if (d < 2) return;
      }
      points.push(pt);
    });
    if (homePt && points.length) {
      var lastDist = global.TravelGeo.haversine(points[points.length - 1], homePt);
      if (lastDist >= 15) points.push(homePt);
    }

    var out = [];
    for (var i = 1; i < points.length; i++) {
      var from = points[i - 1];
      var to = points[i];
      var km = global.TravelGeo.haversine(from, to);
      if (km >= 2) {
        out.push({
          from: { name: from.name, country: from.country, lat: from.lat, lon: from.lon },
          to: { name: to.name, country: to.country, lat: to.lat, lon: to.lon },
          km: km,
          mode: mode,
          tripId: trip.id || "",
          tripTitle: trip.title || ""
        });
      }
    }
    return out;
  }

  function legs(state) {
    var home = (state && state.home) || {};
    var out = [];
    var trips = ((state && state.trips) || []).slice().sort(function (a, b) {
      return String(a.start || "").localeCompare(String(b.start || ""));
    });
    trips.forEach(function (trip) {
      tripLegs(trip, home).forEach(function (leg) {
        if (leg.km >= 20) out.push(leg);
      });
    });
    return out;
  }

  global.TravelStats = { compute: compute, legs: legs, tripLegs: tripLegs, normalizeMode: normalizeMode, daysBetween: daysBetween };
})(window);
