/* Trip photos: reads the date and GPS a camera wrote into each photo (EXIF,
   in the browser with exifr), shrinks it for this phone, and matches it to
   the itinerary event or place it was taken at. Nothing is uploaded. */
(function (global) {
  var exifrJob = null;
  var FULL = 1600;
  var THUMB = 360;

  function pad(n) { return n < 10 ? "0" + n : String(n); }
  function loadExifr() {
    if (global.exifr) return Promise.resolve(global.exifr);
    if (!exifrJob) {
      exifrJob = new Promise(function (resolve, reject) {
        var script = document.createElement("script");
        script.src = "vendor/exifr-lite.umd.js?v=1";
        script.onload = function () { if (global.exifr) resolve(global.exifr); else reject(new Error("The photo reader didn’t start.")); };
        script.onerror = function () { exifrJob = null; reject(new Error("The photo reader didn’t load.")); };
        document.head.appendChild(script);
      });
    }
    return exifrJob;
  }
  /* EXIF times are the camera's local wall clock, which is what itinerary
     times are too, so both stay as plain "YYYY-MM-DDTHH:MM" strings. */
  function exifTime(raw) {
    if (!raw) return "";
    if (raw instanceof Date && !isNaN(raw.getTime())) {
      return raw.getFullYear() + "-" + pad(raw.getMonth() + 1) + "-" + pad(raw.getDate()) + "T" + pad(raw.getHours()) + ":" + pad(raw.getMinutes());
    }
    var m = /^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2})/.exec(String(raw));
    if (!m || m[1] === "0000") return "";
    return m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5];
  }
  function localStamp(ms) {
    var d = new Date(ms);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function decode(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("This browser can’t open " + (file.name || "that photo") + ".")); };
      img.src = url;
    });
  }
  function shrink(img, max, quality) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var scale = Math.min(1, max / Math.max(w, h));
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) { resolve({ blob: blob, w: canvas.width, h: canvas.height }); }, "image/jpeg", quality);
    });
  }
  function read(file) {
    return loadExifr().then(function (exifr) {
      var tags = exifr.parse(file, { tiff: true, exif: true, gps: true, reviveValues: false, translateValues: false }).catch(function () { return null; });
      var gps = exifr.gps(file).catch(function () { return null; });
      return Promise.all([tags, gps]);
    }, function () { return [null, null]; }).then(function (meta) {
      var tags = meta[0] || {};
      var gps = meta[1] || null;
      var taken = exifTime(tags.DateTimeOriginal || tags.CreateDate || tags.DateTimeDigitized || tags.ModifyDate);
      var source = taken ? "camera" : "";
      if (!taken && file.lastModified) { taken = localStamp(file.lastModified); source = "file"; }
      var lat = gps && isFinite(gps.latitude) ? Number(gps.latitude) : null;
      var lon = gps && isFinite(gps.longitude) ? Number(gps.longitude) : null;
      if (lat === 0 && lon === 0) lat = lon = null;
      return decode(file).then(function (pic) {
        return Promise.all([shrink(pic.img, FULL, 0.82), shrink(pic.img, THUMB, 0.74)]).then(function (out) {
          return {
            name: file.name || "Photo",
            size: file.size || 0,
            taken: taken,
            timeSource: source,
            lat: lat == null ? null : Math.round(lat * 1e6) / 1e6,
            lon: lon == null ? null : Math.round(lon * 1e6) / 1e6,
            w: out[0].w,
            h: out[0].h,
            full: out[0].blob,
            thumb: out[1].blob
          };
        }).then(function (photo) {
          URL.revokeObjectURL(pic.url);
          return photo;
        }, function (err) {
          URL.revokeObjectURL(pic.url);
          throw err;
        });
      });
    });
  }

  function km(a, b) {
    var R = 6371;
    var toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad;
    var dLon = (b.lon - a.lon) * toRad;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  function minutes(stamp) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(stamp || ""));
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0)) / 60000;
  }
  var RADIUS = { activity: 1.2, reservation: 0.8, stay: 0.7, transport: 2.5, flight: 4, note: 0.8 };
  var LENGTH = { activity: 180, reservation: 150, stay: 60, transport: 120, flight: 240, note: 60 };
  function windowOf(item) {
    var start = minutes(item.date + (item.time ? "T" + item.time : "T00:00"));
    if (start == null) return null;
    var end;
    if (item.endDate || item.endTime) end = minutes((item.endDate || item.date) + "T" + (item.endTime || (item.time ? "23:59" : "23:59")));
    if (end == null || end < start) end = item.time ? start + (LENGTH[item.kind] || 120) : start + 24 * 60 - 1;
    return { start: start - 60, end: end + 90, timed: !!item.time, length: end - start };
  }
  function spots(item) {
    var out = [];
    if (item.lat != null && item.lon != null) out.push({ lat: item.lat, lon: item.lon });
    if (item.fromLat != null) out.push({ lat: item.fromLat, lon: item.fromLon });
    if (item.toLat != null) out.push({ lat: item.toLat, lon: item.toLon });
    return out;
  }
  function stopWindow(trip, stop) {
    var arrive = stop.arrive || trip.start;
    var depart = stop.depart || stop.arrive || trip.end || arrive;
    if (!arrive) return null;
    return { start: minutes(arrive) - 12 * 60, end: minutes(depart) + 36 * 60 };
  }
  /* Best home for one photo:
     1. an event near where it was taken, during (or just around) that event;
     2. an event at the same spot the same day, or at that spot when the photo has no date;
     3. an event happening at that moment, when the photo has no location;
     4. the place (trip stop) it was taken in or on that day.
     Shorter events win ties, so a museum beats the hotel you're staying at. */
  function match(photo, trips) {
    var hasGeo = photo.lat != null && photo.lon != null;
    var when = photo.taken ? minutes(photo.taken) : null;
    var trustTime = when != null && photo.timeSource !== "file";
    var day = photo.taken ? photo.taken.slice(0, 10) : "";
    var best = null;
    function offer(candidate) {
      if (!best || candidate.score > best.score) best = candidate;
    }
    trips.forEach(function (trip) {
      (trip.items || []).forEach(function (item) {
        if (!item.date) return;
        var win = windowOf(item);
        var inTime = trustTime && win && when >= win.start && when <= win.end;
        var sameDay = day && day >= item.date && day <= (item.endDate || item.date);
        var near = null;
        if (hasGeo) spots(item).forEach(function (spot) {
          var d = km(photo, spot);
          if (near == null || d < near) near = d;
        });
        var radius = RADIUS[item.kind] || 1;
        var brevity = win ? Math.max(0, 30 - Math.min(30, win.length / 60)) : 0;
        if (near != null && near <= radius) {
          var closeness = 40 * (1 - near / radius);
          if (inTime) offer({ tripId: trip.id, itemId: item.id, stopId: "", score: 200 + closeness + brevity, km: near, reason: "place-time" });
          else if (sameDay && (item.kind !== "stay" || !win.timed || true)) offer({ tripId: trip.id, itemId: item.id, stopId: "", score: 140 + closeness + brevity, km: near, reason: "place-day" });
          else if (!trustTime) offer({ tripId: trip.id, itemId: item.id, stopId: "", score: 90 + closeness, km: near, reason: "place" });
        } else if (!hasGeo && inTime && win.timed && item.kind !== "stay" && item.kind !== "note") {
          offer({ tripId: trip.id, itemId: item.id, stopId: "", score: 110 + brevity, km: null, reason: "time" });
        }
      });
      (trip.stops || []).forEach(function (stop) {
        var win = stopWindow(trip, stop);
        var inStay = when != null && win && when >= win.start && when <= win.end;
        var d = hasGeo && stop.lat != null ? km(photo, stop) : null;
        if (d != null && d <= 60) {
          if (inStay) offer({ tripId: trip.id, itemId: "", stopId: stop.id, score: 80 + 20 * (1 - d / 60), km: d, reason: "city-time" });
          else if (!trustTime) offer({ tripId: trip.id, itemId: "", stopId: stop.id, score: 50 + 20 * (1 - d / 60), km: d, reason: "city" });
        } else if (d != null && d <= 150 && inStay && trustTime) {
          offer({ tripId: trip.id, itemId: "", stopId: stop.id, score: 40 + 10 * (1 - d / 150), km: d, reason: "day-trip" });
        } else if (!hasGeo && inStay && trustTime) {
          var arrive = stop.arrive || trip.start;
          var depart = stop.depart || stop.arrive || trip.end || arrive;
          if (day >= arrive && day <= depart) offer({ tripId: trip.id, itemId: "", stopId: stop.id, score: 30, km: null, reason: "date" });
        }
      });
    });
    if (best) best.score = Math.round(best.score);
    return best;
  }
  var REASONS = {
    "place-time": "Taken at this spot during the event",
    "place-day": "Taken at this spot the same day",
    "place": "Taken at this spot (the photo has no date)",
    "time": "Taken during this event (the photo has no location)",
    "city-time": "Taken in this city during your stay",
    "city": "Taken in this city (the photo has no date)",
    "day-trip": "Taken on a day out from this city",
    "date": "Taken while you were here (the photo has no location)",
    "manual": "You placed it here"
  };
  global.TravelPhotos = { read: read, match: match, km: km, reason: function (key) { return REASONS[key] || ""; }, loadExifr: loadExifr };
})(window);
