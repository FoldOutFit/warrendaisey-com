/* Event columns, plus Eastern-time day math for the calendar grid.
   The grid, the now line, and the hours all use America/New_York so a
   phone set to another zone still matches Warren's calendar. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CalLayout = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var TZ = "America/New_York";

  function place(items) {
    var list = items.slice().sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      return b.end - a.end;
    });
    var clusters = [];
    var cluster = [];
    var clusterEnd = -Infinity;
    list.forEach(function (item) {
      if (!cluster.length || item.start < clusterEnd) {
        cluster.push(item);
        if (item.end > clusterEnd) clusterEnd = item.end;
      } else {
        clusters.push(cluster);
        cluster = [item];
        clusterEnd = item.end;
      }
    });
    if (cluster.length) clusters.push(cluster);
    clusters.forEach(function (group) {
      var columnEnds = [];
      group.forEach(function (item) {
        var col = 0;
        while (col < columnEnds.length && columnEnds[col] > item.start) col += 1;
        columnEnds[col] = item.end;
        item.col = col;
      });
      group.forEach(function (item) { item.cols = columnEnds.length; });
    });
    return list;
  }

  function parts(date) {
    var map = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(date).forEach(function (part) {
      map[part.type] = part.value;
    });
    if (map.hour === "24") map.hour = "00";
    return map;
  }

  function ymd(date) {
    var part = parts(date);
    return part.year + "-" + part.month + "-" + part.day;
  }

  function minutes(date) {
    var part = parts(date);
    return Number(part.hour) * 60 + Number(part.minute) + Number(part.second) / 60;
  }

  function instant(ymdStr, hour, minute) {
    var bits = String(ymdStr || "").split("-");
    var y = Number(bits[0]);
    var m = Number(bits[1]);
    var d = Number(bits[2]);
    var wantHour = hour || 0;
    var wantMin = minute || 0;
    var dt = new Date(Date.UTC(y, m - 1, d, wantHour, wantMin, 0));
    var want = Date.UTC(y, m - 1, d, wantHour, wantMin, 0);
    for (var i = 0; i < 4; i++) {
      var part = parts(dt);
      var got = Date.UTC(Number(part.year), Number(part.month) - 1, Number(part.day), Number(part.hour), Number(part.minute), Number(part.second));
      var diff = want - got;
      if (diff === 0) return dt;
      dt = new Date(dt.getTime() + diff);
    }
    var landed = parts(dt);
    if (Number(landed.year) === y && Number(landed.month) === m && Number(landed.day) === d &&
        Number(landed.hour) === wantHour && Number(landed.minute) === wantMin) {
      return dt;
    }
    // Spring-forward gap: that clock time does not exist. Use the first real minute after the jump.
    var probe = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
    for (var step = 0; step < 36 * 60; step++) {
      var seen = parts(probe);
      if (ymd(probe) === ymdStr) {
        var seenMin = Number(seen.hour) * 60 + Number(seen.minute);
        if (seenMin >= wantHour * 60 + wantMin) return probe;
      }
      probe = new Date(probe.getTime() + 60000);
    }
    return dt;
  }

  function clockHourMs(ymdStr, hour) {
    if (hour <= 0) return instant(ymdStr, 0, 0).getTime();
    if (hour >= 24) return instant(addDays(ymdStr, 1), 0, 0).getTime();
    var dt = instant(ymdStr, hour, 0);
    if (Number(parts(dt).hour) === hour && ymd(dt) === ymdStr) return dt.getTime();
    return clockHourMs(ymdStr, hour - 1) + 3600000;
  }

  function hourTicks(ymdStr, startHour, endHour) {
    var startMs = clockHourMs(ymdStr, startHour);
    var endMs = clockHourMs(ymdStr, endHour);
    if (endMs <= startMs) endMs = startMs + 3600000;
    var ticks = [];
    for (var t = startMs; t < endMs - 1000; t += 3600000) {
      ticks.push({
        ms: t,
        label: new Date(t).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric" })
      });
    }
    if (!ticks.length) ticks.push({ ms: startMs, label: new Date(startMs).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric" }) });
    return { startMs: startMs, endMs: endMs, ticks: ticks };
  }

  function addDays(ymdStr, n) {
    var noon = instant(ymdStr, 12, 0);
    return ymd(new Date(noon.getTime() + n * 86400000));
  }

  function weekStart(ymdStr) {
    var noon = instant(ymdStr, 12, 0);
    var wd = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(noon);
    var idx = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[wd];
    return addDays(ymdStr, -(idx || 0));
  }

  function label(ymdStr, options) {
    return instant(ymdStr, 12, 0).toLocaleDateString("en-US", Object.assign({ timeZone: TZ }, options || {}));
  }

  function coversInstant(startMs, endMs, ymdStr) {
    if (!Number.isFinite(startMs)) return false;
    var end = Number.isFinite(endMs) && endMs > startMs ? endMs : startMs + 60 * 60 * 1000;
    var dayStart = instant(ymdStr, 0, 0).getTime();
    var dayEnd = instant(addDays(ymdStr, 1), 0, 0).getTime();
    return end > dayStart && startMs < dayEnd;
  }

  function spanOnDay(startMs, endMs, ymdStr) {
    if (!Number.isFinite(startMs)) return null;
    var end = Number.isFinite(endMs) && endMs > startMs ? endMs : startMs + 60 * 60 * 1000;
    var dayStart = instant(ymdStr, 0, 0).getTime();
    var dayEnd = instant(addDays(ymdStr, 1), 0, 0).getTime();
    var s = Math.max(startMs, dayStart);
    var e = Math.min(end, dayEnd);
    if (e <= s) return null;
    var startMin = (s - dayStart) / 60000;
    var endMin = (e - dayStart) / 60000;
    if (endMin <= startMin) endMin = startMin + 15;
    return { startMin: startMin, endMin: endMin };
  }

  function hourWindow(spans, nowMin, includeNow) {
    var startHour = 8;
    var endHour = 20;
    if (includeNow && Number.isFinite(nowMin)) {
      var nowHour = Math.floor(nowMin / 60);
      if (nowHour < startHour) startHour = nowHour;
      if (nowHour + 1 > endHour) endHour = Math.min(24, nowHour + 1);
    }
    (spans || []).forEach(function (span) {
      if (!span) return;
      var sh = Math.max(0, Math.floor(span.startMin / 60));
      var eh = Math.min(24, Math.ceil(span.endMin / 60));
      if (eh <= sh) eh = Math.min(24, sh + 1);
      if (sh < startHour) startHour = sh;
      if (eh > endHour) endHour = eh;
    });
    if (endHour <= startHour) endHour = Math.min(24, startHour + 1);
    return { startHour: startHour, endHour: endHour };
  }

  return {
    TZ: TZ,
    place: place,
    parts: parts,
    ymd: ymd,
    minutes: minutes,
    instant: instant,
    hourTicks: hourTicks,
    addDays: addDays,
    weekStart: weekStart,
    label: label,
    coversInstant: coversInstant,
    spanOnDay: spanOnDay,
    hourWindow: hourWindow
  };
});
