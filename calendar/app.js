(function () {
  var L = window.CalLayout;
  var VIEWS = ["day", "week", "month", "agenda", "journal"];
  var JOURNAL_DAYS = 14;
  var view = "day";
  var editMode = false;
  var cursor = L.ymd(new Date());
  var events = [];
  var eventVersion = 0;
  var statusText = "Loading your calendar…";
  var statusBad = false;
  var timer = 0;
  var draft = null;
  var pending = null;
  var failedCommit = null;
  var committing = false;
  var painted = "";
  var nowTimer = 0;
  var scrolledKey = "";
  var bounds = { startHour: 8, endHour: 20 };
  var CACHE_KEY = "wd-calendar-cache";
  var calendars = [];
  var hiddenCals = {};
  var hiddenReady = false;
  var targetCal = "primary";
  var secondZone = "";
  var searchQuery = "";
  var searchHits = null;
  var searchTimer = 0;
  var toastTimer = 0;
  var reconnecting = false;
  var schedLinks = [];
  var schedBookings = [];
  try {
    targetCal = localStorage.getItem("wd-cal-target") || "primary";
    secondZone = safeZone(localStorage.getItem("wd-cal-zone2") || "");
    hiddenCals = readHidden(localStorage.getItem("wd-cal-hidden"));
    if (localStorage.getItem("wd-cal-hidden")) hiddenReady = true;
  } catch (err) { hiddenCals = {}; secondZone = ""; }

  function safeZone(value) {
    var zone = String(value || "").trim();
    if (!zone) return "";
    try {
      Intl.DateTimeFormat("en-US", { timeZone: zone }).format(new Date());
      return zone;
    } catch (err) {
      return "";
    }
  }
  function readHidden(raw) {
    if (!raw) return {};
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
      return parsed;
    } catch (err) {
      return {};
    }
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function safeUrl(value) {
    var url = String(value || "").trim();
    return /^https?:\/\//i.test(url) ? url : "";
  }
  function safeColor(value) {
    var color = String(value || "").trim();
    return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color) ? color : "#c4553a";
  }
  function parseWhen(value) {
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return L.instant(value, 0, 0);
    var date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }
  function clock(date) {
    return date.toLocaleTimeString("en-US", { timeZone: L.TZ, hour: "numeric", minute: "2-digit" });
  }
  function dayLabel(ymd) {
    return L.label(ymd, { weekday: "long", month: "long", day: "numeric" });
  }
  function heading() {
    if (view === "day") return dayLabel(cursor);
    if (view === "week") {
      var start = L.weekStart(cursor);
      var end = L.addDays(start, 6);
      return L.label(start, { month: "short", day: "numeric" }) + " – " + L.label(end, { month: "short", day: "numeric" });
    }
    if (view === "month") return L.label(cursor.slice(0, 8) + "01", { month: "long", year: "numeric" });
    if (view === "journal") {
      return L.label(cursor, { month: "short", day: "numeric" }) + " – " + L.label(L.addDays(cursor, JOURNAL_DAYS - 1), { month: "short", day: "numeric" });
    }
    var agendaEnd = L.addDays(cursor, 20);
    return L.label(cursor, { month: "short", day: "numeric" }) + " – " + L.label(agendaEnd, { month: "short", day: "numeric" });
  }
  function range() {
    var start;
    var end;
    if (view === "day") {
      start = cursor;
      end = L.addDays(cursor, 1);
    } else if (view === "week") {
      start = L.weekStart(cursor);
      end = L.addDays(start, 7);
    } else if (view === "month") {
      var first = cursor.slice(0, 8) + "01";
      start = L.weekStart(first);
      end = L.addDays(start, 42);
    } else if (view === "journal") {
      start = cursor;
      end = L.addDays(start, JOURNAL_DAYS);
    } else {
      start = cursor;
      end = L.addDays(start, 21);
    }
    return { start: start, end: end, startMs: L.instant(start, 0, 0).getTime(), endMs: L.instant(end, 0, 0).getTime() };
  }
  function shift(dir) {
    if (view === "day") cursor = L.addDays(cursor, dir);
    else if (view === "week") cursor = L.addDays(cursor, dir * 7);
    else if (view === "month") {
      var y = Number(cursor.slice(0, 4));
      var m = Number(cursor.slice(5, 7)) + dir;
      var day = cursor.slice(8);
      while (m < 1) { m += 12; y -= 1; }
      while (m > 12) { m -= 12; y += 1; }
      var mm = (m < 10 ? "0" : "") + m;
      var first = y + "-" + mm + "-01";
      var nextMonth = m === 12 ? (y + 1) + "-01-01" : y + "-" + ((m + 1) < 10 ? "0" : "") + (m + 1) + "-01";
      var last = L.addDays(nextMonth, -1);
      cursor = first.slice(0, 8) + day;
      if (cursor > last) cursor = last;
    } else if (view === "journal") cursor = L.addDays(cursor, dir * JOURNAL_DAYS);
    else cursor = L.addDays(cursor, dir * 21);
    render();
    refresh();
  }
  function onDay(event, ymd) {
    if (event.allDay) {
      var start = String(event.start || "").slice(0, 10);
      var end = String(event.end || "").slice(0, 10) || L.addDays(start, 1);
      return ymd >= start && ymd < end;
    }
    var start = parseWhen(event.start);
    var end = parseWhen(event.end);
    if (!start) return false;
    return L.coversInstant(start.getTime(), end ? end.getTime() : NaN, ymd);
  }
  function sourceEvents() {
    if (searchQuery && Array.isArray(searchHits)) return searchHits;
    return events;
  }
  function eventsOn(ymd) {
    return sourceEvents().filter(function (event) {
      if (!event || typeof event !== "object") return false;
      if (hiddenCals[event.calendarId]) return false;
      return onDay(event, ymd);
    })
      .sort(function (a, b) {
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        return String(a.start).localeCompare(String(b.start));
      });
  }
  function shortDate(ymd) {
    return L.label(ymd, { month: "short", day: "numeric" });
  }
  function allDayLast(event) {
    var start = String(event.start || "").slice(0, 10);
    var exclusive = String(event.end || "").slice(0, 10) || L.addDays(start, 1);
    var last = L.addDays(exclusive, -1);
    return last < start ? start : last;
  }
  function whenText(event) {
    if (event.allDay) {
      var startDay = String(event.start || "").slice(0, 10);
      var last = allDayLast(event);
      return last === startDay ? "All day" : "All day · " + shortDate(startDay) + " – " + shortDate(last);
    }
    var start = parseWhen(event.start);
    var end = parseWhen(event.end);
    if (!start) return "";
    if (!end) return clock(start);
    var startDay = L.ymd(start);
    var endDay = L.ymd(end);
    if (startDay === endDay) {
      var sameDay = clock(start) + " – " + clock(end);
      if (end.getTime() > start.getTime() && L.minutes(end) <= L.minutes(start)) {
        sameDay += " · " + Math.round((end.getTime() - start.getTime()) / 60000) + " min";
      }
      return sameDay;
    }
    return shortDate(startDay) + ", " + clock(start) + " – " + shortDate(endDay) + ", " + clock(end);
  }
  function spanOf(event, ymd) {
    var start = parseWhen(event.start);
    var end = parseWhen(event.end);
    if (!start) return null;
    return L.spanOnDay(start.getTime(), end ? end.getTime() : NaN, ymd);
  }
  function eventButton(event, cls) {
    var color = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(event.color || "") ? event.color : "#c4553a";
    return '<button type="button" class="event ' + cls + '" data-id="' + esc(event.id) + '" data-cal="' + esc(event.calendarId) + '" style="border-left-color:' + esc(color) + '">' +
      "<b>" + esc(event.title || "(no title)") + "</b>" +
      "<span>" + esc(whenText(event) + (event.calendarName ? " · " + event.calendarName : "")) + "</span></button>";
  }
  function dayList(ymd, title, openable) {
    var items = eventsOn(ymd);
    var body = items.length ? items.map(function (event) { return eventButton(event, "chip"); }).join("") : '<p class="status">Nothing scheduled.</p>';
    var head = openable
      ? '<button type="button" class="text-btn" data-open-day="' + esc(ymd) + '">Open day</button>'
      : "";
    return '<section class="day-block"><h2>' + esc(title || dayLabel(ymd)) + "</h2>" + head + body + "</section>";
  }
  function computeBounds(days) {
    var today = L.ymd(new Date());
    var spans = [];
    days.forEach(function (ymd) {
      eventsOn(ymd).forEach(function (event) {
        if (event.allDay) return;
        var start = parseWhen(event.start);
        var end = parseWhen(event.end);
        if (!start) return;
        var startMin = L.ymd(start) === ymd ? L.minutes(start) : 0;
        var endMin = end && L.ymd(end) === ymd ? L.minutes(end) : 24 * 60;
        if (end && end.getTime() > start.getTime() && endMin <= startMin) {
          endMin = Math.min(24 * 60, startMin + Math.max(15, Math.round((end.getTime() - start.getTime()) / 60000)));
        }
        spans.push({ startMin: startMin, endMin: Math.max(endMin, startMin + 15) });
      });
    });
    bounds = L.hourWindow(spans, L.minutes(new Date()), days.indexOf(today) !== -1);
  }
  function timeGrid(ymd, showAxis) {
    var banner = eventsOn(ymd).filter(function (event) { return event.allDay; });
    var partial = [];
    eventsOn(ymd).forEach(function (event) {
      if (event.allDay) return;
      var span = spanOf(event, ymd);
      if (!span) return;
      partial.push({ event: event, start: span.startMin, end: span.endMin });
    });
    var win = L.hourTicks(ymd, bounds.startHour, bounds.endHour);
    var rows = win.ticks.length;
    var spanMs = Math.max(1, win.endMs - win.startMs);
    var placed = L.place(partial);
    var blocks = placed.map(function (item) {
      var event = item.event;
      var color = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(event.color || "") ? event.color : "#c4553a";
      var start = parseWhen(event.start);
      var end = parseWhen(event.end);
      var dayStart = L.instant(ymd, 0, 0).getTime();
      var dayEnd = L.instant(L.addDays(ymd, 1), 0, 0).getTime();
      var rawStart = start ? start.getTime() : win.startMs;
      var rawEnd = end && end.getTime() > rawStart ? end.getTime() : rawStart + 60 * 60 * 1000;
      var startMs = Math.max(rawStart, dayStart, win.startMs);
      var endMs = Math.min(rawEnd, dayEnd, win.endMs);
      if (endMs <= startMs) endMs = Math.min(win.endMs, startMs + 15 * 60 * 1000);
      var top = Math.max(0, Math.min(100, (startMs - win.startMs) / spanMs * 100));
      var height = Math.max(3.2, Math.min(100 - top, (endMs - startMs) / spanMs * 100));
      var width = 100 / item.cols;
      var left = item.col * width;
      var weekCol = showAxis === "week";
      var gap = weekCol ? (item.cols > 1 ? "1px" : "2px") : "0.35rem";
      var startClock = start ? clock(start) : "";
      // Day view cascade: an event whose top (where its title sits) is covered by a
      // later overlapping column only shows a narrow strip, so hide its sliced text.
      var under = !weekCol && item.cols > 1 && placed.some(function (other) {
        return other !== item && other.col > item.col && other.start <= item.start + 10 && other.end > item.start;
      });
      return '<button type="button" class="event block' + (under ? " under" : "") + (weekCol ? " wk" : "") + (weekCol && item.cols > 1 ? " split" : "") + (weekCol && item.cols > 1 && item.col === item.cols - 1 ? " front" : "") + '" data-id="' + esc(event.id) + '" data-cal="' + esc(event.calendarId) + '" data-cols="' + item.cols + '" data-col="' + item.col + '" title="' + esc((event.title || "(no title)") + (whenText(event) ? " · " + whenText(event) : "")) + '" style="top:' + top.toFixed(3) + "%;height:" + height.toFixed(3) + "%;left:" + left.toFixed(3) + "%;width:calc(" + width.toFixed(3) + "% - " + gap + ");border-left-color:" + esc(color) + '">' +
        "<b>" + esc(event.title || "(no title)") + "</b><span>" + esc(weekCol ? startClock : whenText(event)) + "</span></button>";
    }).join("");
    var ticks = "";
    win.ticks.forEach(function (tick) {
      var extra = "";
      if (secondZone) {
        extra = '<time class="zone2">' + esc(new Date(tick.ms).toLocaleTimeString("en-US", { timeZone: secondZone, hour: "numeric" })) + "</time>";
      }
      ticks += '<div class="tick">' + extra + "<time>" + esc(tick.label) + "</time></div>";
    });
    return '<div class="day-main">' +
      (banner.length && showAxis !== "week" ? '<div class="all-day">' + banner.map(function (event) { return eventButton(event, "chip"); }).join("") + "</div>" : "") +
      '<div class="grid ' + (showAxis === true ? "has-axis" : "no-axis") + (secondZone ? " has-zone2" : "") + '" data-day="' + esc(ymd) + '"><div class="ticks">' + ticks +
      '</div><div class="canvas" style="--rows:' + rows + '" data-start="' + bounds.startHour + '" data-end="' + bounds.endHour + '" data-start-ms="' + win.startMs + '" data-end-ms="' + win.endMs + '">' + blocks + "</div></div></div>";
  }
  function paintBody() {
    if (searchQuery) return searchHtml();
    if (view === "month") return monthHtml();
    if (view === "week") return weekHtml();
    if (view === "agenda") return agendaHtml();
    if (view === "journal") return journalHtml();
    computeBounds([cursor]);
    return '<div class="day-layout">' + timeGrid(cursor, true) + '<aside class="day-side">' + dayList(cursor, "This day") + "</aside></div>";
  }
  function weekHtml() {
    var start = L.weekStart(cursor);
    var days = [];
    var today = L.ymd(new Date());
    for (var i = 0; i < 7; i++) days.push(L.addDays(start, i));
    computeBounds(days);
    var win = L.hourTicks(days[0], bounds.startHour, bounds.endHour);
    var heads = "";
    var alls = "";
    var cols = "";
    var allByDay = days.map(function (ymd) {
      return eventsOn(ymd).filter(function (event) { return event.allDay; });
    });
    var anyAllDay = allByDay.some(function (list) { return list.length > 0; });
    days.forEach(function (ymd, i) {
      var name = L.label(ymd, { weekday: "short" });
      var num = Number(ymd.slice(8));
      var cls = (ymd === today ? " today" : "") + (ymd === cursor ? " on" : "");
      heads += '<button type="button" class="wb-head' + cls + '" data-open-day="' + esc(ymd) + '" aria-label="' + esc(dayLabel(ymd)) + '">' +
        '<span class="wb-dow"><span class="wb-letter">' + esc(name.charAt(0)) + '</span><span class="wb-short">' + esc(name) + "</span></span>" +
        "<b>" + num + "</b></button>";
      alls += '<div class="wb-all" data-day="' + esc(ymd) + '">' + allByDay[i].map(function (event) {
        var color = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(event.color || "") ? event.color : "#c4553a";
        var allTitle = event.title || "(no title)";
        var wrapCls = /\s/.test(allTitle) ? " allday-wrap" : "";
        return '<button type="button" class="event chip" data-id="' + esc(event.id) + '" data-cal="' + esc(event.calendarId) + '" title="' + esc(allTitle + " · " + whenText(event)) + '" style="--chip:' + esc(color) + ';border-left-color:' + esc(color) + '"><b class="' + wrapCls.trim() + '">' + esc(allTitle) + "</b></button>";
      }).join("") + "</div>";
      cols += '<div class="wb-col">' + timeGrid(ymd, "week") + "</div>";
    });
    var ticks = "";
    win.ticks.forEach(function (tick) {
      var extra = "";
      if (secondZone) {
        extra = '<time class="zone2">' + esc(new Date(tick.ms).toLocaleTimeString("en-US", { timeZone: secondZone, hour: "numeric" })) + "</time>";
      }
      var label = tick.label.replace(/\s*AM$/i, "a").replace(/\s*PM$/i, "p");
      ticks += '<div class="tick">' + extra + '<time><span class="tick-full">' + esc(tick.label) + '</span><span class="tick-compact">' + esc(label) + "</span></time></div>";
    });
    return '<div class="week-board' + (anyAllDay ? " has-allday" : "") + (secondZone ? " has-zone2" : "") + '" style="--rows:' + win.ticks.length + '">' +
      '<div class="wb-corner" aria-hidden="true"></div>' + heads +
      (anyAllDay ? '<div class="wb-all-label" aria-hidden="true"></div>' + alls : "") +
      '<div class="wb-axis ticks" aria-hidden="true">' + ticks + "</div>" +
      cols +
      "</div>";
  }
  function agendaHtml() {
    var html = "";
    var start = cursor;
    for (var n = 0; n < 21; n++) {
      var ymd = L.addDays(start, n);
      var items = eventsOn(ymd);
      if (!items.length) {
        html += '<p class="quiet-day">' + esc(dayLabel(ymd)) + " · Nothing scheduled</p>";
      } else html += dayList(ymd);
    }
    return '<div class="agenda">' + html + "</div>";
  }
  function journalCtx() {
    var days = [];
    for (var n = 0; n < JOURNAL_DAYS; n++) days.push(L.addDays(cursor, n));
    return {
      days: days,
      eventsOn: eventsOn,
      whenText: whenText,
      parseWhen: parseWhen,
      label: L.label,
      today: L.ymd(new Date()),
      tz: L.TZ,
      toast: toast,
      allEvents: function () { return sourceEvents().concat(events); }
    };
  }
  function journalHtml() {
    if (!window.CalJournal) return agendaHtml();
    if (!CalJournal.isLoaded()) {
      CalJournal.load().then(function () { if (view === "journal") render(); });
    }
    return CalJournal.html(journalCtx());
  }
  function searchHtml() {
    if (!Array.isArray(searchHits)) return '<p class="status">Searching…</p>';
    var list = searchHits.filter(function (event) { return !hiddenCals[event.calendarId]; });
    if (!list.length) return '<p class="status">No events match that search.</p>';
    return '<div class="agenda">' + list.slice(0, 40).map(function (event) { return eventButton(event, "chip"); }).join("") + "</div>";
  }
  function nextUpHtml() {
    var now = Date.now();
    var upcoming = events.filter(function (event) {
      if (hiddenCals[event.calendarId] || event.allDay) return false;
      var start = parseWhen(event.start);
      return start && start.getTime() >= now - 15 * 60000;
    }).sort(function (a, b) { return String(a.start).localeCompare(String(b.start)); });
    var next = upcoming[0];
    if (!next) return '<div class="next-up"><span>Nothing coming up.</span></div>';
    var start = parseWhen(next.start);
    var mins = Math.round((start.getTime() - now) / 60000);
    var when = mins <= 0 ? "Now" : mins < 90 ? "In " + mins + " min" : clock(start);
    var join = safeUrl(next.meet) ? '<a class="text-btn" href="' + esc(safeUrl(next.meet)) + '" target="_blank" rel="noopener noreferrer">Join</a>' : "";
    return '<div class="next-up"><div><b>' + esc(next.title || "(no title)") + "</b><span>" + esc(when) + " · " + esc(shortDate(L.ymd(start))) + "</span></div>" + join + "</div>";
  }
  function calendarToggles() {
    if (!calendars.length) return "";
    return '<div class="cal-list">' + calendars.map(function (cal) {
      var on = !hiddenCals[cal.id];
      var picked = (targetCal || "primary") === cal.id;
      var color = safeColor(cal.color);
      return '<button type="button" class="cal-toggle' + (on ? " on" : "") + (picked ? " picked" : "") + '" data-cal-toggle="' + esc(cal.id) + '" title="Show or hide. Shift-click to use for new events." style="border-color:' + color + '">' +
        '<i style="background:' + color + '"></i>' + esc(cal.name || "Calendar") + "</button>";
    }).join("") + "</div>";
  }
  function zoneOptions() {
    var zones = (window.CalParity && CalParity.ZONES) || [["", "Eastern only"]];
    return zones.map(function (zone) {
      return '<option value="' + esc(zone[0]) + '"' + (zone[0] === secondZone ? " selected" : "") + ">" + esc(zone[1]) + "</option>";
    }).join("");
  }
  function monthHtml() {
    var names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var html = names.map(function (name) { return '<div class="dow">' + name + "</div>"; }).join("");
    var first = cursor.slice(0, 8) + "01";
    var start = L.weekStart(first);
    var today = L.ymd(new Date());
    var days = [];
    for (var i = 0; i < 42; i++) days.push(L.addDays(start, i));
    days.forEach(function (ymd) {
      var count = Math.min(eventsOn(ymd).length, 3);
      var dots = "";
      for (var d = 0; d < count; d++) dots += "<i></i>";
      var inMonth = ymd.slice(0, 7) === cursor.slice(0, 7);
      var cls = "day" + (inMonth ? "" : " out") + (ymd === cursor ? " on" : "") + (ymd === today ? " today" : "");
      html += '<button type="button" class="' + cls + '" data-day="' + ymd + '">' + Number(ymd.slice(8)) +
        '<span class="dots">' + dots + "</span></button>";
    });
    return '<div class="month-layout"><div class="month">' + html + "</div>" + dayList(cursor, "Selected day", true) + "</div>";
  }
  function shell() {
    var segs = VIEWS.map(function (name) {
      var label = name.charAt(0).toUpperCase() + name.slice(1);
      return '<button type="button" data-view="' + name + '" aria-pressed="' + (view === name ? "true" : "false") + '">' + label + "</button>";
    }).join("");
    return '<div class="app' + (view === "month" ? " is-month" : "") + (view === "week" && !searchQuery ? " is-week" : "") + (view === "journal" && !searchQuery ? " is-journal" : "") + (editMode ? " is-edit" : "") + '">' +
      '<header class="top"><div><h1>Calendar</h1><p>Google Calendar, on this phone</p></div>' +
      '<div class="row"><div class="mode-seg" role="group" aria-label="Calendar mode">' +
      '<button type="button" id="mode-view" data-mode="view" aria-pressed="' + (!editMode ? "true" : "false") + '">View</button>' +
      '<button type="button" id="mode-edit" data-mode="edit" aria-pressed="' + (editMode ? "true" : "false") + '">Edit</button>' +
      '</div><button type="button" class="text-btn" id="sched-open">Scheduling</button>' +
      '<button type="button" class="text-btn" id="help-open" aria-label="Shortcuts">?</button>' +
      '<button type="button" class="text-btn" id="lock">Lock</button></div></header>' +
      nextUpHtml() +
      '<form id="quick-add" class="quick-add"><label class="visually-hidden" for="quick-text">Quick add</label>' +
      '<input id="quick-text" type="text" maxlength="160" placeholder="Lunch with Sam Fri 1pm" autocomplete="off" enterkeyhint="done">' +
      '<button class="btn" type="submit">Add</button></form>' +
      '<p class="when-err" id="quick-err" hidden></p>' +
      '<label class="search-row"><span class="visually-hidden">Search</span><input id="cal-search" type="search" placeholder="Search events" value="' + esc(searchQuery) + '"></label>' +
      calendarToggles() +
      '<div class="seg" role="tablist">' + segs + "</div>" +
      '<div class="nav-days"><button type="button" class="icon-btn" id="prev" aria-label="Previous">‹</button>' +
      "<strong>" + esc(heading()) + '</strong>' +
      '<button type="button" class="icon-btn" id="next" aria-label="Next">›</button></div>' +
      '<div class="reconnect-banner"' + (reconnecting ? "" : " hidden") + ' id="reconnect-banner"><p>Google Calendar is disconnected</p>' +
      '<button type="button" class="btn" id="reconnect-google">Reconnect Google</button></div>' +
      (statusBad ? '<p class="status bad" id="cal-status" role="alert">' + esc(statusText) +
        ' <button type="button" class="text-btn" id="cal-retry">Retry</button></p>' : "") +
      '<div id="cal-body">' + paintBody() + "</div>" +
      '<p class="zone-note">Times are Eastern. <label>Second zone <select id="zone2">' + zoneOptions() + "</select></label></p>" +
      (statusBad ? "" : '<p class="status" id="cal-status" role="status">' + esc(statusText) + "</p>") +
      '<div class="push-row"><button type="button" class="text-btn" id="push">Event reminders</button>' +
      '<button type="button" class="text-btn" id="push-off">Turn reminders off</button></div>' +
      '<button type="button" class="fab" id="add" aria-label="Add event">+</button>' +
      "</div>" +
      '<dialog id="editor"><form class="sheet-card" id="editor-form"></form></dialog>' +
      '<dialog id="confirm"><form method="dialog" class="sheet-card" id="confirm-form"></form></dialog>' +
      '<dialog id="help"><div class="sheet-card" id="help-card"></div></dialog>' +
      '<dialog id="sched"><div class="sheet-card" id="sched-card"></div></dialog>';
  }
  function setEditMode(next, announce) {
    var want = !!next;
    if (editMode === want) return;
    editMode = want;
    render();
    if (announce) {
      toast(editMode ? "Edit mode: drag on the grid to add or move events." : "View mode: tap any event to view or edit.");
    }
  }
  function scrollKey() { return view + "|" + cursor; }
  function render() {
    var mount = document.getElementById("app");
    var keep = scrolledKey === scrollKey();
    var y = keep ? window.scrollY : 0;
    var searchBox = document.getElementById("cal-search");
    var searchFocus = !!(searchBox && document.activeElement === searchBox);
    var searchValue = searchFocus ? searchBox.value : null;
    var searchPos = searchFocus ? searchBox.selectionStart : null;
    mount.hidden = false;
    mount.innerHTML = shell();
    if (searchFocus) {
      var again = document.getElementById("cal-search");
      if (again) {
        again.value = searchValue;
        again.focus();
        try { again.setSelectionRange(searchPos, searchPos); } catch (e) {}
      }
    }
    mount.querySelectorAll("[data-mode]").forEach(function (node) {
      node.addEventListener("click", function () {
        setEditMode(node.dataset.mode === "edit", true);
      });
    });
    mount.querySelectorAll("[data-view]").forEach(function (node) {
      node.addEventListener("click", function () {
        view = node.dataset.view;
        render();
        refresh();
      });
    });
    document.getElementById("prev").addEventListener("click", function () { shift(-1); });
    document.getElementById("next").addEventListener("click", function () { shift(1); });
    var retryBtn = document.getElementById("cal-retry");
    if (retryBtn) retryBtn.addEventListener("click", function () { retryStatus(); });
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    var quick = document.getElementById("quick-add");
    if (quick) quick.addEventListener("submit", onQuickAdd);
    document.getElementById("add").addEventListener("click", function () { openEditor(blankDraft()); });
    var reconnectBtn = document.getElementById("reconnect-google");
    if (reconnectBtn) reconnectBtn.addEventListener("click", reconnectGoogle);
    var searchBox = document.getElementById("cal-search");
    if (searchBox) searchBox.addEventListener("input", function () {
      var value = searchBox.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { runSearch(value.trim()); }, 250);
    });
    var zonePick = document.getElementById("zone2");
    if (zonePick) zonePick.addEventListener("change", function () {
      secondZone = safeZone(zonePick.value);
      try { localStorage.setItem("wd-cal-zone2", secondZone); } catch (err) {}
      render();
    });
    document.getElementById("help-open").addEventListener("click", openHelp);
    document.getElementById("sched-open").addEventListener("click", openScheduling);
    mount.querySelectorAll("[data-cal-toggle]").forEach(function (node) {
      node.addEventListener("click", function (event) {
        var id = node.dataset.calToggle;
        if (event.shiftKey || event.altKey) {
          var chosen = calendarById(id);
          if (!canWrite(chosen)) {
            toast("That calendar is read-only.");
            return;
          }
          targetCal = id;
          try { localStorage.setItem("wd-cal-target", id); } catch (err) {}
          statusText = "New events go on " + (chosen.name || "that calendar") + ".";
          render();
          return;
        }
        if (hiddenCals[id]) delete hiddenCals[id];
        else hiddenCals[id] = true;
        try { localStorage.setItem("wd-cal-hidden", JSON.stringify(hiddenCals)); } catch (err) {}
        hiddenReady = true;
        render();
      });
    });
    bindPush();
    mount.querySelectorAll("button[data-day]").forEach(function (node) {
      node.addEventListener("click", function () {
        var ymd = node.dataset.day;
        if (cursor === ymd) {
          view = "day";
          render();
          return;
        }
        cursor = ymd;
        render();
      });
    });
    mount.querySelectorAll("[data-jump]").forEach(function (node) {
      node.addEventListener("click", function () {
        cursor = node.dataset.jump;
        render();
      });
    });
    mount.querySelectorAll("[data-open-day]").forEach(function (node) {
      node.addEventListener("click", function () {
        cursor = node.dataset.openDay;
        view = "day";
        render();
      });
    });
    mount.querySelectorAll(".event").forEach(function (node) {
      node.addEventListener("click", function (event) {
        if (node.dataset.dragged === "1") { node.dataset.dragged = ""; event.stopPropagation(); return; }
        event.stopPropagation();
        var found = findEvent(node.dataset.id, node.dataset.cal);
        if (found) openDetail(found);
      });
    });
    if (window.CalParity) CalParity.afterRender(parityCtx());
    if (view === "journal" && !searchQuery && window.CalJournal) CalJournal.bind(journalCtx());
    var onDay = document.querySelector(".week-strip .on");
    if (onDay) onDay.scrollIntoView({ inline: "center", block: "nearest" });
    if (keep) window.scrollTo(0, y);
    painted = viewSig();
    syncWeekSticky();
    placeNowBar(!keep);
  }
  function bindPush() {
    var push = document.getElementById("push");
    var hold = document.getElementById("push-off");
    if (push) push.addEventListener("click", function () {
      var note = window.WdPush.readyNote();
      if (note) { statusText = note; statusBad = true; showStatus(); return; }
      push.disabled = true;
      window.WdPush.toggle("calendar", { enabled: true, leadMinutes: 15 }).then(function () {
        statusText = "Reminders are on for this device, about 15 minutes before an event.";
        statusBad = false;
        push.disabled = false;
        showStatus();
      }, function (err) {
        statusText = err.message || "Couldn’t turn reminders on.";
        statusBad = true;
        push.disabled = false;
        showStatus();
      });
    });
    if (hold) hold.addEventListener("click", function () {
      window.WdPush.disable("calendar").then(function () {
        statusText = "Reminders are off on this device.";
        statusBad = false;
        showStatus();
      }, function (err) {
        statusText = (err && err.message) || "Couldn’t turn reminders off.";
        statusBad = true;
        showStatus();
      });
    });
  }
  function findEvent(id, calendarId) {
    return sourceEvents().filter(function (item) {
      return item.id === id && item.calendarId === calendarId;
    })[0] || events.filter(function (item) {
      return item.id === id && item.calendarId === calendarId;
    })[0];
  }
  function toast(text) {
    var el = document.getElementById("app-toast");
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
  }
  function calendarById(id) {
    return calendars.filter(function (cal) { return cal.id === id; })[0] || null;
  }
  function canWrite(cal) {
    return !!(cal && (cal.accessRole === "owner" || cal.accessRole === "writer"));
  }
  function isReadOnly(cal) {
    return !!(cal && (cal.accessRole === "reader" || cal.accessRole === "freeBusyReader"));
  }
  function defaultCalendarId() {
    var current = calendarById(targetCal);
    if (canWrite(current)) return current.id;
    var primary = calendars.filter(function (cal) { return cal.primary === true && !isReadOnly(cal); })[0];
    if (primary) return primary.id;
    var writer = calendars.filter(canWrite)[0];
    return writer ? writer.id : "";
  }
  function adoptTarget() {
    var next = defaultCalendarId();
    if (!next || next === targetCal) return;
    targetCal = next;
    try { localStorage.setItem("wd-cal-target", next); } catch (err) {}
  }
  function calendarRequest(path, options) {
    return WdApi.request.call(WdApi, "calendar", path, options).then(function (res) {
      if (res && res.json && res.json.reconnect === true) reconnecting = true;
      else if (res && res.ok) reconnecting = false;
      return res;
    });
  }
  function reconnectGoogle() {
    var button = document.getElementById("reconnect-google");
    if (button) button.disabled = true;
    calendarRequest("/api/oauth/link", { method: "POST" }).then(function (res) {
      if (button) button.disabled = false;
      if (res.ok && res.json && res.json.url) {
        window.open(res.json.url, "_blank", "noopener");
        return;
      }
      statusText = (res.json && res.json.error) || "Couldn’t start Google reconnect.";
      statusBad = true;
      showStatus();
    }, function () {
      if (button) button.disabled = false;
      statusText = "Couldn’t reach the calendar worker.";
      statusBad = true;
      showStatus();
    });
  }
  function blankDraft() {
    var start = L.instant(cursor, 9, 0);
    var end = L.instant(cursor, 10, 0);
    return {
      title: "", location: "", description: "", allDay: false, start: start, end: end,
      calendarId: defaultCalendarId(), guests: [], meetUrl: "", addMeet: false,
      recurrence: "", colorId: "", reminderMinutes: "", recurringEventId: ""
    };
  }
  function fromEvent(event) {
    return {
      id: event.id,
      calendarId: event.calendarId,
      title: event.title || "",
      location: event.location || "",
      description: event.description || "",
      allDay: !!event.allDay,
      start: parseWhen(event.start) || new Date(),
      end: parseWhen(event.end) || new Date(),
      htmlLink: event.htmlLink || "",
      guests: event.guests || [],
      meetUrl: event.meet || "",
      addMeet: false,
      recurrence: event.recurrence || "",
      colorId: event.colorId || "",
      reminderMinutes: event.reminderMinutes == null ? "" : String(event.reminderMinutes),
      recurringEventId: event.recurringEventId || ""
    };
  }
  function timeValue(date) {
    var part = L.parts(date);
    return part.hour + ":" + part.minute;
  }
  function dateValue(date) { return L.ymd(date); }
  function shownEndDate(item) {
    var endDate = dateValue(item.end);
    if (!item.allDay) return endDate;
    var startDate = dateValue(item.start);
    var last = L.addDays(endDate, -1);
    return last < startDate ? startDate : last;
  }
  function openEditor(item) {
    draft = item;
    var startDate = dateValue(item.start);
    var endDate = shownEndDate(item);
    var form = document.getElementById("editor-form");
    form.innerHTML =
      "<h2>" + (item.id ? "Edit event" : "New event") + "</h2>" +
      '<label class="stack"><span>Title</span><input name="title" type="text" required value="' + esc(item.title) + '"></label>' +
      '<label class="stack"><span>Calendar</span><select name="calendarId">' + (calendars.filter(canWrite).length ? calendars.filter(canWrite).map(function (cal) {
        var selected = cal.id === (canWrite(calendarById(item.calendarId)) ? item.calendarId : defaultCalendarId());
        return '<option value="' + esc(cal.id) + '"' + (selected ? " selected" : "") + ">" + esc(cal.name) + "</option>";
      }).join("") : '<option value="">No writable calendar</option>') + "</select></label>" +
      '<label class="checks"><input name="allDay" type="checkbox"' + (item.allDay ? " checked" : "") + "> All day</label>" +
      '<div class="when-grid">' +
      '<label class="stack"><span>Start date</span><input name="startDate" type="date" required value="' + startDate + '"></label>' +
      '<label class="stack time-field"><span>Start time</span><input name="startTime" type="time" required value="' + timeValue(item.start) + '"></label>' +
      '<label class="stack"><span>End date</span><input name="endDate" type="date" required value="' + endDate + '"></label>' +
      '<label class="stack time-field"><span>End time</span><input name="endTime" type="time" required value="' + timeValue(item.end) + '"></label>' +
      "</div>" +
      '<p class="when-err" id="when-err" hidden></p>' +
      '<p class="zone-note">Times are Eastern. An all-day event includes the end date.</p>' +
      '<label class="stack"><span>Repeats</span><select name="recurrence">' +
      [["", "Does not repeat"], ["RRULE:FREQ=DAILY", "Daily"], ["RRULE:FREQ=WEEKLY", "Weekly"], ["RRULE:FREQ=MONTHLY", "Monthly"], ["RRULE:FREQ=YEARLY", "Yearly"]].map(function (opt) {
        return '<option value="' + opt[0] + '"' + (item.recurrence === opt[0] ? " selected" : "") + ">" + opt[1] + "</option>";
      }).join("") + "</select></label>" +
      '<label class="stack"><span>Color</span><select name="colorId">' + ((window.CalParity && CalParity.COLORS) || [["", "Calendar color"]]).map(function (opt) {
        return '<option value="' + opt[0] + '"' + (String(item.colorId || "") === opt[0] ? " selected" : "") + ">" + opt[1] + "</option>";
      }).join("") + "</select></label>" +
      '<label class="stack"><span>Guests</span><input name="guests" type="text" placeholder="name@example.com, …" value="' + esc((item.guests || []).map(function (person) { return person.email; }).join(", ")) + '"></label>' +
      '<label class="checks"><input name="addMeet" type="checkbox"' + (item.addMeet ? " checked" : "") + "> Add a Google Meet link</label>" +
      (item.meetUrl ? '<p class="zone-note">Meet: ' + esc(item.meetUrl) + "</p>" : "") +
      '<label class="stack"><span>Popup reminder (minutes)</span><input name="reminderMinutes" type="number" min="0" max="40320" value="' + esc(item.reminderMinutes || "") + '"></label>' +
      '<label class="stack"><span>Place</span><input name="location" type="text" value="' + esc(item.location) + '"></label>' +
      '<label class="stack"><span>Notes</span><textarea name="description">' + esc(item.description) + "</textarea></label>" +
      '<div class="row editor-actions"><button class="btn" type="submit">Review</button>' +
      '<button class="text-btn" type="button" id="editor-cancel">Cancel</button></div>';
    var startDateInput = form.querySelector('[name="startDate"]');
    var endDateInput = form.querySelector('[name="endDate"]');
    var allDayInput = form.querySelector('[name="allDay"]');
    var endFollows = startDate === endDate;
    function whenError(message) {
      var node = document.getElementById("when-err");
      if (!node) return;
      node.hidden = !message;
      node.textContent = message || "";
    }
    function syncTimes() {
      var on = allDayInput.checked;
      Array.prototype.forEach.call(form.querySelectorAll(".time-field input"), function (input) {
        input.disabled = on;
        input.required = !on;
      });
    }
    startDateInput.addEventListener("change", function () {
      if (endFollows || endDateInput.value < startDateInput.value) endDateInput.value = startDateInput.value;
      whenError("");
    });
    endDateInput.addEventListener("change", function () {
      endFollows = endDateInput.value === startDateInput.value;
      whenError("");
    });
    allDayInput.addEventListener("change", function () {
      syncTimes();
      whenError("");
    });
    syncTimes();
    form.onsubmit = function (e) {
      e.preventDefault();
      var data = new FormData(form);
      var allDay = allDayInput.checked;
      var startDay = String(data.get("startDate") || "");
      var endDay = String(data.get("endDate") || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDay) || !/^\d{4}-\d{2}-\d{2}$/.test(endDay)) {
        whenError("Add a start date and an end date.");
        return;
      }
      var start;
      var end;
      if (allDay) {
        if (endDay < startDay) {
          whenError("The end date has to be on or after the start date.");
          return;
        }
        start = L.instant(startDay, 0, 0);
        end = L.instant(L.addDays(endDay, 1), 0, 0);
      } else {
        var s = String(data.get("startTime") || "").split(":");
        var en = String(data.get("endTime") || "").split(":");
        if (s.length < 2 || en.length < 2) {
          whenError("Add a start time and an end time.");
          return;
        }
        start = L.instant(startDay, Number(s[0]), Number(s[1]));
        end = L.instant(endDay, Number(en[0]), Number(en[1]));
        if (!(end > start)) {
          whenError("The end has to come after the start.");
          return;
        }
      }
      whenError("");
      var guests = String(data.get("guests") || "").split(/[,\n]/).map(function (email) { return email.trim(); }).filter(Boolean).map(function (email) {
        return { email: email };
      });
      draft = {
        id: item.id,
        calendarId: String(data.get("calendarId") || defaultCalendarId()),
        title: String(data.get("title") || "").trim(),
        location: String(data.get("location") || "").trim(),
        description: String(data.get("description") || "").trim(),
        allDay: allDay,
        start: start,
        end: end,
        htmlLink: item.htmlLink || "",
        guests: guests,
        addMeet: !!form.querySelector('[name="addMeet"]').checked,
        meetUrl: item.meetUrl || "",
        recurrence: String(data.get("recurrence") || ""),
        colorId: String(data.get("colorId") || ""),
        reminderMinutes: String(data.get("reminderMinutes") || ""),
        recurringEventId: item.recurringEventId || ""
      };
      if (!draft.title) {
        whenError("Add a title.");
        return;
      }
      document.getElementById("editor").close();
      askConfirm(item.id ? "save" : "create", draft);
    };
    document.getElementById("editor-cancel").addEventListener("click", function () {
      document.getElementById("editor").close();
    });
    document.getElementById("editor").showModal();
  }
  function openDetail(event) {
    var item = fromEvent(event);
    var locked = isReadOnly(calendarById(event.calendarId));
    var form = document.getElementById("editor-form");
    form.innerHTML =
      "<h2>" + esc(event.title || "(no title)") + "</h2>" +
      (locked ? '<p class="status bad" id="readonly-note">This calendar is read-only</p>' : "") +
      '<div class="detail"><p>' + esc(whenText(event)) + "</p>" +
      (event.location ? "<p>" + esc(event.location) + "</p>" : "") +
      (event.description ? "<p>" + esc(event.description) + "</p>" : "") +
      (safeUrl(event.meet) ? '<p><a href="' + esc(safeUrl(event.meet)) + '" target="_blank" rel="noopener noreferrer">Join video call</a></p>' : "") +
      ((event.guests || []).length ? "<ul class=\"guest-list\">" + event.guests.map(function (person) {
        return "<li>" + esc(person.name || person.email) + " · " + esc(person.status || "needsAction") + (person.optional ? " · optional" : "") + "</li>";
      }).join("") + "</ul>" : "") +
      (event.recurringEventId ? "<p>Part of a repeating series.</p>" : "") +
      (safeUrl(event.htmlLink) ? '<p><a href="' + esc(safeUrl(event.htmlLink)) + '" target="_blank" rel="noopener noreferrer">Open in Google Calendar</a></p>' : "") +
      "</div>" +
      '<div class="row editor-actions"><button class="btn" type="button" id="edit"' + (locked ? " disabled" : "") + ">Edit</button>" +
      '<button class="btn danger" type="button" id="del"' + (locked ? " disabled" : "") + ">Delete</button>" +
      '<button class="text-btn" type="button" id="editor-cancel">Close</button></div>';
    document.getElementById("edit").addEventListener("click", function () {
      document.getElementById("editor").close();
      openEditor(item);
    });
    document.getElementById("del").addEventListener("click", function () {
      document.getElementById("editor").close();
      askConfirm("delete", item);
    });
    document.getElementById("editor-cancel").addEventListener("click", function () {
      document.getElementById("editor").close();
    });
    document.getElementById("editor").showModal();
  }
  function wallStamp(date) {
    var part = L.parts(date);
    return part.year + "-" + part.month + "-" + part.day + "T" + part.hour + ":" + part.minute + ":00";
  }
  function payload(item) {
    var body = {
      calendarId: item.calendarId || defaultCalendarId(),
      title: item.title,
      location: item.location || "",
      description: item.description || "",
      allDay: !!item.allDay,
      timeZone: L.TZ
    };
    if (item.id) body.id = item.id;
    if (item.guests) body.guests = item.guests;
    if (item.addMeet) body.meet = true;
    if (item.recurrence) body.recurrence = item.recurrence;
    if (item.colorId) body.colorId = item.colorId;
    if (item.reminderMinutes !== "" && item.reminderMinutes != null) body.reminderMinutes = Number(item.reminderMinutes);
    body.sendInvites = item.sendInvites === true;
    if (item.scope) body.scope = item.scope;
    if (item.recurringEventId) body.recurringEventId = item.recurringEventId;
    if (item.allDay) {
      body.start = L.ymd(item.start);
      body.end = L.ymd(item.end);
    } else {
      body.start = wallStamp(item.start);
      body.end = wallStamp(item.end);
    }
    return body;
  }
  function askConfirm(action, item) {
    pending = { action: action, item: item };
    var verb = action === "delete" ? "Remove this event from Google Calendar?" :
      action === "save" ? "Save this change to Google Calendar?" : "Add this event to Google Calendar?";
    var when = item.allDay
      ? (function () {
        var first = L.ymd(item.start);
        var last = L.addDays(L.ymd(item.end), -1);
        if (last <= first) return "All day " + dayLabel(first);
        return "All day " + dayLabel(first) + " – " + dayLabel(last);
      })()
      : (L.ymd(item.start) === L.ymd(item.end)
        ? dayLabel(L.ymd(item.start)) + ", " + clock(item.start) + " – " + clock(item.end)
        : dayLabel(L.ymd(item.start)) + ", " + clock(item.start) + " – " + dayLabel(L.ymd(item.end)) + ", " + clock(item.end));
    var form = document.getElementById("confirm-form");
    var mail = (item.guests || []).length && action !== "delete"
      ? '<label class="checks"><input type="checkbox" id="send-invites"> Email these guests</label><p class="zone-note">Leave this off and Google is not asked to send mail.</p>'
      : "";
    var series = item.recurringEventId && action === "save"
      ? '<label class="checks"><input type="radio" name="scope" value="instance" checked> This event</label><label class="checks"><input type="radio" name="scope" value="series"> The whole series</label>'
      : "";
    form.innerHTML = "<h2>Confirm</h2><p>" + esc(verb) + "</p><p><b>" + esc(item.title) + "</b><br>" + esc(when) + "</p>" + series + mail +
      '<div class="row" style="margin-top:14px"><button class="btn" value="go" id="confirm-go">' +
      (action === "delete" ? "Remove" : "Confirm") + '</button>' +
      '<button class="text-btn" value="cancel">Back</button></div>';
    document.getElementById("confirm-go").addEventListener("click", function (e) {
      e.preventDefault();
      var go = document.getElementById("confirm-go");
      if (!go || go.disabled || committing) return;
      go.disabled = true;
      var send = document.getElementById("send-invites");
      var scope = form.querySelector('input[name="scope"]:checked');
      item.sendInvites = !!(send && send.checked);
      if (scope) item.scope = scope.value;
      document.getElementById("confirm").close();
      commit();
    });
    document.getElementById("confirm").showModal();
  }
  function commit() {
    if (!pending || committing) return;
    committing = true;
    var action = pending.action;
    var item = pending.item;
    pending = null;
    if (preview()) {
      committing = false;
      statusText = "Preview doesn’t write to Google Calendar.";
      statusBad = false;
      render();
      return;
    }
    var method = action === "delete" ? "DELETE" : action === "save" ? "PATCH" : "POST";
    statusText = "Saving…";
    statusBad = false;
    render();
    calendarRequest("/api/events", { method: method, body: payload(item) }).then(function (res) {
      committing = false;
      if (!res.ok) {
        failCommit(action, item, (res.json && res.json.error) || "Google Calendar didn’t accept that.");
        return;
      }
      failedCommit = null;
      var queued = action !== "delete" && workerGeneration === "old" && rememberExtra((res.json && res.json.id) || item.id, item);
      statusText = action === "delete" ? "Removed from Google Calendar."
        : queued ? "Saved to Google Calendar. Guests, Meet, repeat, color, and reminders are saved on this device and will sync when the calendar worker is updated."
        : "Saved to Google Calendar.";
      statusBad = false;
      refresh();
    }, function () {
      committing = false;
      failCommit(action, item, "Couldn’t reach the calendar worker.");
    });
  }
  function failCommit(action, item, message) {
    failedCommit = { action: action, item: item };
    draft = item;
    statusText = message;
    statusBad = true;
    render();
    if (item && item.quickText) {
      var box = document.getElementById("quick-text");
      if (box) box.value = item.quickText;
    } else if (action !== "delete" && item) {
      openEditor(item);
    }
  }
  function retryStatus() {
    if (failedCommit && !committing) {
      pending = failedCommit;
      failedCommit = null;
      commit();
      return;
    }
    refresh();
  }
  function showStatus() {
    var node = document.getElementById("cal-status");
    if (!node) return false;
    if (statusBad !== node.classList.contains("bad")) return false;
    node.setAttribute("role", statusBad ? "alert" : "status");
    node.textContent = statusText;
    if (statusBad) {
      node.appendChild(document.createTextNode(" "));
      var retry = document.createElement("button");
      retry.type = "button";
      retry.className = "text-btn";
      retry.id = "cal-retry";
      retry.textContent = "Retry";
      retry.addEventListener("click", function () { retryStatus(); });
      node.appendChild(retry);
    }
    return true;
  }
  function viewSig() {
    return [view, cursor, eventVersion, searchQuery, searchHits ? searchHits.length : "-", secondZone, Object.keys(hiddenCals).sort().join(","), window.CalJournal ? CalJournal.version() : 0].join("|");
  }
  function bannerOutOfDate() {
    var banner = document.getElementById("reconnect-banner");
    if (!banner) return reconnecting;
    return banner.hidden === reconnecting;
  }
  function paint() {
    var sig = viewSig();
    if (sig === painted && !bannerOutOfDate() && !statusBad && showStatus()) return;
    painted = sig;
    render();
  }
  function remember(windowRange) {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({
        start: windowRange.start,
        end: windowRange.end,
        events: events,
        status: statusText,
        at: Date.now()
      }));
    } catch (e) { /* a full calendar can exceed the quota; the live copy still paints */ }
  }
  function recall(windowRange) {
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null"); } catch (e) { saved = null; }
    if (!saved || !Array.isArray(saved.events)) return false;
    if (saved.start !== windowRange.start || saved.end !== windowRange.end) return false;
    events = saved.events;
    eventVersion += 1;
    statusText = saved.status || "Showing the last copy on this phone.";
    statusBad = false;
    paint();
    return true;
  }
  var refreshSeq = 0;
  function refresh() {
    if (preview()) return Promise.resolve();
    if (document.querySelector("dialog[open]")) return Promise.resolve();
    var seq = ++refreshSeq;
    var windowRange = range();
    var hadCache = events.length > 0;
    if (!hadCache) recall(windowRange);
    var params = "?start=" + encodeURIComponent(new Date(windowRange.startMs).toISOString()) +
      "&end=" + encodeURIComponent(new Date(windowRange.endMs).toISOString());
    if (!events.length) {
      statusText = "Syncing…";
      statusBad = false;
      if (!showStatus()) render();
    }
    return calendarRequest("/api/events" + params).then(function (res) {
      if (seq !== refreshSeq) return;
      if (!res.ok) {
        statusText = (res.json && res.json.error) || "The calendar worker isn’t ready yet.";
        statusBad = true;
        if (!events.length) eventVersion += 1;
        paint();
        return;
      }
      events = Array.isArray(res.json && res.json.events) ? res.json.events.filter(function (event) { return event && typeof event === "object"; }) : [];
      if (Array.isArray(res.json && res.json.calendars)) {
        calendars = res.json.calendars.filter(function (cal) { return cal && typeof cal === "object" && cal.id; });
        if (!hiddenReady) {
          hiddenReady = true;
          calendars.forEach(function (cal) { if (cal.hidden) hiddenCals[cal.id] = true; });
        }
        adoptTarget();
      }
      eventVersion += 1;
      var when = res.json.synced_at ? new Date(res.json.synced_at) : new Date();
      statusText = "Live · synced " + when.toLocaleTimeString("en-US", { timeZone: L.TZ, hour: "numeric", minute: "2-digit" });
      statusBad = false;
      remember(windowRange);
      paint();
    }, function () {
      if (seq !== refreshSeq) return;
      statusText = events.length
        ? "Can’t reach the calendar worker. Showing the last copy on this phone."
        : "The calendar worker isn’t reachable yet. Check your connection, then retry.";
      statusBad = true;
      paint();
    });
  }
  function preview() {
    var host = location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return false;
    return new URLSearchParams(location.search).get("preview") === "1";
  }
  function sample() {
    var day = L.ymd(new Date());
    var a = L.instant(day, 9, 30);
    var b = L.instant(day, 10, 15);
    var c = L.instant(day, 9, 45);
    var d = L.instant(day, 10, 45);
    return [{
      id: "preview-all", calendarId: "primary", calendarName: "Preview", color: "#1e3a5f",
      title: "Campus fair", location: "", description: "All day.",
      start: day, end: L.addDays(day, 1), allDay: true, htmlLink: ""
    }, {
      id: "preview", calendarId: "primary", calendarName: "Preview", color: "#c4553a",
      title: "Office hours", location: "Room 118", description: "Sample only.",
      start: a.toISOString(), end: b.toISOString(), allDay: false, htmlLink: "",
      guests: [{ email: "lab@example.com", name: "Lab", status: "accepted" }],
      meet: "https://meet.google.com/abc-defg-hij",
      recurringEventId: "series-preview", colorId: "7"
    }, {
      id: "preview-2", calendarId: "work", calendarName: "Work", color: "#2a6f97",
      title: "Lab group", location: "Lab", description: "Overlaps office hours.",
      start: c.toISOString(), end: d.toISOString(), allDay: false, htmlLink: ""
    }, {
      id: "preview-span", calendarId: "primary", calendarName: "Preview", color: "#6b4c9a",
      title: "Train home", location: "", description: "Leaves one evening and arrives the next morning.",
      start: L.instant(day, 21, 30).toISOString(),
      end: L.instant(L.addDays(day, 1), 8, 15).toISOString(),
      allDay: false, htmlLink: ""
    }, {
      id: "preview-days", calendarId: "primary", calendarName: "Preview", color: "#1e3a5f",
      title: "Conference", location: "", description: "Covers today and the next two days.",
      start: day, end: L.addDays(day, 3), allDay: true, htmlLink: ""
    }];
  }
  function syncNowBar() {
    var body = document.getElementById("cal-body");
    if (!body) return false;
    Array.prototype.forEach.call(body.querySelectorAll(".now-bar"), function (node) { node.remove(); });
    if (view !== "day" && view !== "week") return false;
    var now = new Date();
    var today = L.ymd(now);
    var canvases = body.querySelectorAll('.grid[data-day="' + today + '"] .canvas');
    if (!canvases.length) return false;
    var shown = false;
    Array.prototype.forEach.call(canvases, function (grid) {
      var startMs = Number(grid.dataset.startMs);
      var endMs = Number(grid.dataset.endMs);
      var top = endMs > startMs ? (now.getTime() - startMs) / (endMs - startMs) * 100 : -1;
      if (top < 0 || top > 100) return;
      var bar = document.createElement("div");
      bar.className = "now-bar";
      bar.setAttribute("aria-hidden", "true");
      bar.style.top = top.toFixed(3) + "%";
      bar.innerHTML = '<span class="now-dot"></span><span class="now-label">' + esc(clock(now)) + "</span>";
      grid.appendChild(bar);
      shown = true;
    });
    return shown;
  }
  function visibleBar() {
    var bars = document.querySelectorAll("#cal-body .now-bar");
    for (var i = 0; i < bars.length; i++) {
      if (bars[i].offsetParent !== null) return bars[i];
    }
    return bars[0] || null;
  }
  function syncWeekSticky() {
    var board = document.querySelector(".week-board");
    if (!board) return;
    var nav = document.querySelector(".nav-days");
    var head = board.querySelector(".wb-head");
    if (nav) board.style.setProperty("--nav-h", Math.round(nav.getBoundingClientRect().height) + "px");
    if (head) board.style.setProperty("--wb-head-h", Math.round(head.getBoundingClientRect().height) + "px");
  }
  function placeWeekBoard() {
    var board = document.querySelector(".week-board");
    if (!board) return;
    syncWeekSticky();
    var nav = document.querySelector(".nav-days");
    var navH = nav ? nav.getBoundingClientRect().height : 0;
    var boardTop = board.getBoundingClientRect().top + window.scrollY;
    var target = Math.max(0, boardTop - navH - 4);
    var canvas = board.querySelector(".canvas");
    var ticks = board.querySelectorAll(".wb-axis .tick");
    var startHour = canvas ? Number(canvas.dataset.start) : 0;
    var index = 7 - startHour;
    if (index > 0 && ticks[index]) {
      var head = board.querySelector(".wb-head");
      var headH = head ? head.getBoundingClientRect().height : 40;
      var all = board.querySelector(".wb-all");
      var allH = all ? all.getBoundingClientRect().height : 0;
      var tickTop = ticks[index].getBoundingClientRect().top + window.scrollY;
      var room = window.innerHeight - navH - headH - allH - 8;
      var gridBottom = board.getBoundingClientRect().bottom + window.scrollY;
      if (gridBottom - tickTop > room && tickTop - headH - allH - navH > target) {
        target = Math.max(target, tickTop - headH - allH - navH - 2);
      }
    }
    window.scrollTo(0, target);
  }
  function placeNowBar(allowScroll) {
    var shown = syncNowBar();
    if (!allowScroll) return;
    var key = scrollKey();
    if (scrolledKey === key) return;
    if (view === "week" && !searchQuery && document.querySelector(".week-board")) {
      scrolledKey = key;
      requestAnimationFrame(placeWeekBoard);
      return;
    }
    if (!shown) return;
    scrolledKey = key;
    requestAnimationFrame(function () {
      var bar = visibleBar();
      if (!bar) return;
      var rect = bar.getBoundingClientRect();
      var nav = document.querySelector(".nav-days");
      var floor = nav ? nav.getBoundingClientRect().bottom + 12 : window.innerHeight * 0.28;
      var delta = rect.top - Math.max(floor, window.innerHeight * 0.42);
      window.scrollBy({ top: delta, left: 0, behavior: "smooth" });
    });
  }
  function runSearch(q) {
    searchQuery = q;
    if (!q) { searchHits = null; paint(); return; }
    function match(event) {
      var blob = [event.title, event.location, event.description, event.calendarName].concat((event.guests || []).map(function (person) { return person.email; })).join(" ").toLowerCase();
      return blob.indexOf(q.toLowerCase()) !== -1;
    }
    if (preview()) { searchHits = events.filter(match); paint(); return; }
    searchHits = null;
    paint();
    var start = L.instant(L.addDays(L.ymd(new Date()), -90), 0, 0).toISOString();
    var end = L.instant(L.addDays(L.ymd(new Date()), 180), 0, 0).toISOString();
    calendarRequest("/api/events?start=" + encodeURIComponent(start) + "&end=" + encodeURIComponent(end) + "&q=" + encodeURIComponent(q)).then(function (res) {
      var list = res.ok && Array.isArray(res.json.events) ? res.json.events : events;
      searchHits = list.filter(match);
      if (searchQuery === q) paint();
    }, function () {
      searchHits = events.filter(match);
      if (searchQuery === q) paint();
    });
  }
  function openHelp() {
    var card = document.getElementById("help-card");
    if (!card) return;
    card.innerHTML = window.CalParity ? CalParity.helpHtml() : "<p>Shortcuts</p>";
    var close = document.getElementById("help-close");
    if (close) close.addEventListener("click", function () { document.getElementById("help").close(); });
    document.getElementById("help").showModal();
  }
  function schedCtx() {
    return {
      links: schedLinks,
      bookings: schedBookings,
      note: function (text) { var node = document.getElementById("sched-status"); if (node) node.textContent = text; },
      removeLink: function (id) {
        var local = schedLinks.some(function (link) { return link.id === id && link.local; });
        if (local || preview()) {
          schedLinks = schedLinks.filter(function (link) { return link.id !== id; });
          saveLocalSched();
          openScheduling();
          return;
        }
        calendarRequest("/api/links/" + encodeURIComponent(id), { method: "DELETE" }).then(function (res) {
          if (workerMissing(res)) {
            schedLinks = schedLinks.filter(function (link) { return link.id !== id; });
            saveLocalSched();
          } else if (!res.ok) {
            statusText = (res.json && res.json.error) || "Couldn’t remove that scheduling link.";
            statusBad = true;
            showStatus();
          }
          openScheduling();
        }, function () {
          statusText = "Couldn’t reach the calendar worker.";
          statusBad = true;
          showStatus();
          openScheduling();
        });
      },
      decide: function (id, approve, send) {
        if (committing) return;
        var local = schedBookings.some(function (item) { return item.id === id && item.local; });
        if (local || preview()) {
          schedBookings = schedBookings.map(function (item) {
            return item.id === id ? Object.assign({}, item, { status: approve ? "approved" : "declined" }) : item;
          });
          saveLocalSched();
          statusText = DEVICE_NOTE;
          statusBad = false;
          showStatus();
          openScheduling();
          return;
        }
        committing = true;
        calendarRequest("/api/bookings/" + encodeURIComponent(id) + "/" + (approve ? "approve" : "decline"), {
          method: "POST",
          body: { sendInvites: !!send }
        }).then(function (res) {
          committing = false;
          if (workerMissing(res)) {
            statusText = DEVICE_NOTE;
            statusBad = false;
          } else {
            statusText = !res.ok ? ((res.json && res.json.error) || "Couldn’t update that request.")
              : approve ? (send ? "Approved, and the invite email was sent." : "Approved. No email was sent.") : "Declined. Nothing was emailed.";
            statusBad = !res.ok;
          }
          showStatus();
          if (approve && res.ok) refresh();
          openScheduling();
        }, function () {
          committing = false;
          statusText = "Couldn’t reach the calendar worker.";
          statusBad = true;
          showStatus();
          openScheduling();
        });
      },
      createLink: function (body) {
        if (committing) return;
        body.calendarIds = calendars.filter(function (cal) { return !hiddenCals[cal.id]; }).map(function (cal) { return cal.id; });
        if (!body.calendarIds.length) body.calendarIds = [targetCal || "primary"];
        body.calendarId = targetCal || body.calendarIds[0];
        var standing = document.getElementById("link-standing");
        var once = document.getElementById("link-once");
        committing = true;
        if (standing) { standing.disabled = true; standing.textContent = "Creating…"; }
        if (once) { once.disabled = true; once.textContent = "Creating…"; }
        function done() { committing = false; }
        function keepLocal() {
          var local = Object.assign({ id: "local" + Date.now().toString(36), local: true, active: true, url: "" }, body);
          schedLinks = [local].concat(schedLinks);
          saveLocalSched();
          done();
          openScheduling();
        }
        if (preview()) { keepLocal(); return; }
        calendarRequest("/api/links", { method: "POST", body: body }).then(function (res) {
          done();
          if (res.ok && res.json && res.json.link) { openScheduling(); return; }
          if (workerMissing(res)) { keepLocal(); return; }
          var node = document.getElementById("sched-status");
          if (node) node.textContent = (res.json && res.json.error) || "Couldn’t create that link.";
          if (standing) { standing.disabled = false; standing.textContent = "Create standing link"; }
          if (once) { once.disabled = false; once.textContent = "Create a link for the checked slots"; }
        }, function () {
          done();
          if (standing) { standing.disabled = false; standing.textContent = "Create standing link"; }
          if (once) { once.disabled = false; once.textContent = "Create a link for the checked slots"; }
          var node = document.getElementById("sched-status");
          if (node) node.textContent = "Couldn’t reach the calendar worker. The link is saved on this device and will retry.";
          keepLocal();
        });
      },
      findSlots: function (body) {
        body.calendarIds = calendars.filter(function (cal) { return !hiddenCals[cal.id]; }).map(function (cal) { return cal.id; });
        if (preview()) return Promise.resolve([]);
        return calendarRequest("/api/availability", { method: "POST", body: body }).then(function (res) {
          if (!res.ok) {
            var node = document.getElementById("sched-status");
            if (node) node.textContent = workerMissing(res) ? "Open times need the calendar worker update. You can still save the link on this device." : ((res.json && res.json.error) || "Couldn’t read free/busy.");
            return [];
          }
          return res.json.slots || [];
        }, function () { return []; });
      }
    };
  }
  function onQuickAdd(event) {
    event.preventDefault();
    var input = document.getElementById("quick-text");
    var err = document.getElementById("quick-err");
    if (!input || !window.CalQuick) return;
    var parsed = window.CalQuick.parse(input.value, {
      today: L.ymd(new Date()),
      addDays: L.addDays,
      weekday: function (ymd) {
        return { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[L.label(ymd, { weekday: "short" })];
      }
    });
    if (parsed.error) {
      if (err) { err.hidden = false; err.textContent = parsed.error; }
      return;
    }
    if (pending) return;
    if (err) err.hidden = true;
    var made = blankDraft();
    made.title = parsed.title;
    made.allDay = !!parsed.allDay;
    if (parsed.allDay) {
      made.start = L.instant(parsed.startYmd, 0, 0);
      made.end = L.instant(parsed.endYmd, 0, 0);
    } else {
      made.start = L.instant(parsed.startYmd, Math.floor(parsed.startMin / 60), parsed.startMin % 60);
      made.end = L.instant(parsed.endYmd, Math.floor(parsed.endMin / 60), parsed.endMin % 60);
    }
    made.quickText = input.value;
    input.value = "";
    askConfirm("create", made);
  }
  var workerGeneration = "unknown";
  var LINKS_KEY = "wd-cal-links-local";
  var BOOKS_KEY = "wd-cal-bookings-local";
  var EXTRA_KEY = "wd-cal-extra-queue";
  var DEVICE_NOTE = "Saved on this device, syncs once the server update is live";
  function workerMissing(res) { return !!(res && (res.status === 404 || res.status === 503)); }
  function loadJson(key) {
    try {
      var parsed = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }
  function saveLocalSched() {
    try {
      localStorage.setItem(LINKS_KEY, JSON.stringify(schedLinks));
      localStorage.setItem(BOOKS_KEY, JSON.stringify(schedBookings));
    } catch (e) {}
  }
  function loadLocalSched() {
    schedLinks = loadJson(LINKS_KEY);
    schedBookings = loadJson(BOOKS_KEY);
  }
  function hasExtras(item) {
    return !!((item.guests && item.guests.length) || item.addMeet || item.recurrence || item.colorId || (item.reminderMinutes !== "" && item.reminderMinutes != null));
  }
  function rememberExtra(id, item) {
    if (!id || !hasExtras(item)) return false;
    var queue = loadJson(EXTRA_KEY).filter(function (entry) { return entry.id !== id; });
    var body = payload(item);
    body.id = id;
    queue.push({ id: id, body: body });
    try { localStorage.setItem(EXTRA_KEY, JSON.stringify(queue)); } catch (e) {}
    return true;
  }
  function flushExtras() {
    var queue = loadJson(EXTRA_KEY);
    if (!queue.length || workerGeneration !== "full") return Promise.resolve();
    return queue.reduce(function (chain, entry) {
      return chain.then(function () {
        return calendarRequest("/api/events", { method: "PATCH", body: entry.body });
      });
    }, Promise.resolve()).then(function () {
      try { localStorage.removeItem(EXTRA_KEY); } catch (e) {}
    }, function () {});
  }
  function probeWorker() {
    if (preview()) { workerGeneration = "full"; return Promise.resolve(); }
    return calendarRequest("/api/links").then(function (res) {
      if (res.status === 404) workerGeneration = "old";
      else if (res.ok || res.status === 503) workerGeneration = "full";
      if (res.ok) return flushExtras().then(function () { return syncLocalLinks(); });
    }, function () {});
  }
  function syncLocalLinks() {
    var pending = schedLinks.filter(function (link) { return link.local; });
    return pending.reduce(function (chain, link) {
      return chain.then(function () {
        var body = Object.assign({}, link);
        delete body.id;
        delete body.local;
        delete body.url;
        delete body.active;
        return calendarRequest("/api/links", { method: "POST", body: body }).then(function (res) {
          if (!res.ok || !res.json || !res.json.link) return;
          var saved = res.json.link;
          saved.url = res.json.url || saved.url || "";
          schedLinks = schedLinks.filter(function (item) { return item.id !== link.id; });
          schedLinks = [saved].concat(schedLinks);
        }, function () { /* keep the local copy and try again later */ });
      });
    }, Promise.resolve()).then(function () { saveLocalSched(); });
  }
  function openScheduling() {
    var dialog = document.getElementById("sched");
    function show() {
      if (window.CalParity) CalParity.fillScheduling(schedCtx());
      if (dialog && !dialog.open) dialog.showModal();
    }
    function notePending() {
      var node = document.getElementById("sched-status");
      if (node && (schedLinks.some(function (link) { return link.local; }) || schedBookings.some(function (item) { return item.local; }))) {
        node.textContent = DEVICE_NOTE;
      }
    }
    loadLocalSched();
    if (preview()) { show(); notePending(); return; }
    Promise.all([
      calendarRequest("/api/links"),
      calendarRequest("/api/bookings")
    ]).then(function (pair) {
      if (workerMissing(pair[0])) {
        if (pair[0].status === 404) workerGeneration = "old";
        else workerGeneration = "full";
        show();
        var missing = document.getElementById("sched-status");
        if (missing) missing.textContent = DEVICE_NOTE;
        return;
      }
      if (pair[0].ok) {
        workerGeneration = "full";
        return syncLocalLinks().then(function () {
          return calendarRequest("/api/links");
        }).then(function (again) {
          var remote = again.ok && again.json && again.json.links ? again.json.links : [];
          var kept = schedLinks.filter(function (link) { return link.local; });
          schedLinks = remote.concat(kept);
          schedBookings = pair[1].ok && pair[1].json && pair[1].json.bookings ? pair[1].json.bookings : schedBookings;
          saveLocalSched();
          show();
          notePending();
        }, function () {
          show();
          notePending();
        });
      }
      show();
      var node = document.getElementById("sched-status");
      if (node) node.textContent = (pair[0].json && pair[0].json.error) || "Couldn’t load scheduling links.";
    }, function () {
      show();
      var node = document.getElementById("sched-status");
      if (node) node.textContent = DEVICE_NOTE;
    });
  }
  function parityCtx() {
    return {
      canEdit: function () { return editMode; },
      findEvent: findEvent,
      canDrag: function (event) { return !isReadOnly(calendarById(event.calendarId)); },
      createRange: function (day, startMin, endMin) {
        startMin = Math.max(0, Math.min(24 * 60 - 30, startMin));
        endMin = Math.max(startMin + 15, Math.min(24 * 60, endMin));
        var draft = blankDraft();
        draft.start = L.instant(day, Math.floor(startMin / 60), startMin % 60);
        var endDay = day;
        var endClock = endMin;
        if (endClock >= 24 * 60) { endDay = L.addDays(day, 1); endClock -= 24 * 60; }
        draft.end = L.instant(endDay, Math.floor(endClock / 60), endClock % 60);
        openEditor(draft);
      },
      moveEvent: function (event, day, startMin, endMin) {
        var cal = calendarById(event.calendarId);
        if (isReadOnly(cal)) {
          toast("That calendar is read-only.");
          return;
        }
        var item = fromEvent(event);
        startMin = Math.max(0, startMin);
        var length = Math.max(15, endMin - startMin);
        var startDay = day;
        while (startMin >= 24 * 60) { startDay = L.addDays(startDay, 1); startMin -= 24 * 60; }
        item.start = L.instant(startDay, Math.floor(startMin / 60), startMin % 60);
        var endClock = startMin + length;
        var endDay = startDay;
        while (endClock >= 24 * 60) { endDay = L.addDays(endDay, 1); endClock -= 24 * 60; }
        item.end = L.instant(endDay, Math.floor(endClock / 60), endClock % 60);
        item.addMeet = false;
        askConfirm("save", item);
      }
    };
  }
  function keysCtx() {
    return {
      help: openHelp,
      focusSearch: function () { var node = document.getElementById("cal-search"); if (node) node.focus(); },
      today: function () { cursor = L.ymd(new Date()); view = "day"; render(); },
      shift: shift,
      jumpEvent: function (dir) {
        var nodes = Array.prototype.slice.call(document.querySelectorAll("#cal-body .event"));
        if (!nodes.length) return;
        var index = nodes.indexOf(document.activeElement);
        var next = nodes[Math.max(0, Math.min(nodes.length - 1, (index < 0 ? (dir > 0 ? 0 : nodes.length - 1) : index + dir)))];
        if (next) { next.focus(); next.scrollIntoView({ block: "center" }); }
      },
      create: function () { openEditor(blankDraft()); },
      toggleEdit: function () { setEditMode(!editMode, true); },
      scheduling: openScheduling,
      view: function (name) { view = name; render(); if (!preview()) refresh(); },
      deleteFocused: function (id, cal) {
        var found = findEvent(id, cal);
        if (found) askConfirm("delete", fromEvent(found));
      }
    };
  }
  function boot() {
    if (window.CalJournal) {
      CalJournal.setOnChange(function () { if (document.getElementById("cal-body")) render(); });
      CalJournal.load();
    }
    if (window.CalParity) CalParity.install(function () {
      if (document.querySelector("dialog[open]")) return null;
      if (!document.getElementById("cal-body")) return null;
      return keysCtx();
    });
    if (preview()) {
      calendars = [
        { id: "primary", name: "Warren", color: "#c4553a", primary: true, accessRole: "owner" },
        { id: "work", name: "Work", color: "#2a6f97", accessRole: "writer" }
      ];
      events = sample();
      eventVersion = 1;
      statusText = "Preview on this computer. The real page still asks for the key.";
      render();
      startNowClock();
      return;
    }
    WdGate.open({
      title: "Calendar",
      kicker: "private",
      onReady: function (ctx) {
        WdApi.setSecret(ctx.secret);
        return probeWorker().then(function () { return refresh(); });
      }
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden || !document.getElementById("cal-body")) return;
      placeNowBar(false);
      refresh();
    });
    timer = window.setInterval(function () {
      if (!document.hidden && document.getElementById("cal-body")) refresh();
    }, 60000);
    startNowClock();
    bindKeyboardInset();
  }
  function bindKeyboardInset() {
    if (!window.visualViewport) return;
    function sync() {
      var kb = Math.max(0, window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop);
      document.documentElement.style.setProperty("--kb", kb + "px");
    }
    window.visualViewport.addEventListener("resize", sync);
    window.visualViewport.addEventListener("scroll", sync);
    sync();
  }
  function startNowClock() {
    if (nowTimer) window.clearInterval(nowTimer);
    nowTimer = window.setInterval(function () {
      if (!document.hidden && document.getElementById("cal-body")) placeNowBar(false);
    }, 30000);
  }
  boot();
})();
