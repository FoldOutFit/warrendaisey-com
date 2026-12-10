(function () {
  var L = window.CalLayout;
  var VIEWS = ["day", "week", "month", "agenda"];
  var view = "day";
  var cursor = L.ymd(new Date());
  var events = [];
  var eventVersion = 0;
  var statusText = "Loading your calendar…";
  var statusBad = false;
  var timer = 0;
  var draft = null;
  var pending = null;
  var painted = "";
  var nowTimer = 0;
  var scrolledKey = "";
  var bounds = { startHour: 8, endHour: 20 };
  var CACHE_KEY = "wd-calendar-cache";

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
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
    return "Next three weeks";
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
    } else {
      start = L.ymd(new Date());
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
    } else cursor = L.addDays(cursor, dir * 21);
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
  function eventsOn(ymd) {
    return events.filter(function (event) { return onDay(event, ymd); })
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
    if (startDay === endDay) return clock(start) + " – " + clock(end);
    return shortDate(startDay) + ", " + clock(start) + " – " + shortDate(endDay) + ", " + clock(end);
  }
  function spanOf(event, ymd) {
    var start = parseWhen(event.start);
    var end = parseWhen(event.end);
    if (!start) return null;
    return L.spanOnDay(start.getTime(), end ? end.getTime() : NaN, ymd);
  }
  function coversWholeDay(span) {
    return !!(span && span.startMin < 15 && span.endMin > 24 * 60 - 15);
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
        var span = spanOf(event, ymd);
        if (!span || coversWholeDay(span)) return;
        spans.push(span);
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
      if (coversWholeDay(span)) banner.push(event);
      else partial.push({ event: event, start: span.startMin, end: span.endMin });
    });
    var rows = bounds.endHour - bounds.startHour;
    var spanMin = rows * 60;
    var placed = L.place(partial);
    var blocks = placed.map(function (item) {
      var event = item.event;
      var color = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(event.color || "") ? event.color : "#c4553a";
      var top = Math.max(0, Math.min(100, (item.start - bounds.startHour * 60) / spanMin * 100));
      var height = Math.max(3.2, Math.min(100 - top, (item.end - item.start) / spanMin * 100));
      var width = 100 / item.cols;
      var left = item.col * width;
      return '<button type="button" class="event block" data-id="' + esc(event.id) + '" data-cal="' + esc(event.calendarId) + '" style="top:' + top.toFixed(3) + "%;height:" + height.toFixed(3) + "%;left:" + left.toFixed(3) + "%;width:calc(" + width.toFixed(3) + "% - 0.35rem);border-left-color:" + esc(color) + '">' +
        "<b>" + esc(event.title || "(no title)") + "</b><span>" + esc(whenText(event)) + "</span></button>";
    }).join("");
    var ticks = "";
    for (var h = bounds.startHour; h < bounds.endHour; h++) {
      var label = L.instant("2026-01-06", h, 0).toLocaleTimeString("en-US", { timeZone: L.TZ, hour: "numeric" });
      ticks += '<div class="tick"><time>' + esc(label) + "</time></div>";
    }
    return '<div class="day-main">' +
      (banner.length ? '<div class="all-day">' + banner.map(function (event) { return eventButton(event, "chip"); }).join("") + "</div>" : "") +
      '<div class="grid ' + (showAxis ? "has-axis" : "no-axis") + '" data-day="' + esc(ymd) + '"><div class="ticks">' + ticks +
      '</div><div class="canvas" style="--rows:' + rows + '" data-start="' + bounds.startHour + '" data-end="' + bounds.endHour + '">' + blocks + "</div></div></div>";
  }
  function paintBody() {
    if (view === "month") return monthHtml();
    if (view === "week") return weekHtml();
    if (view === "agenda") return agendaHtml();
    computeBounds([cursor]);
    return '<div class="day-layout">' + timeGrid(cursor, true) + '<aside class="day-side">' + dayList(cursor, "This day") + "</aside></div>";
  }
  function weekHtml() {
    var start = L.weekStart(cursor);
    var days = [];
    var strip = "";
    var columns = "";
    var today = L.ymd(new Date());
    for (var i = 0; i < 7; i++) days.push(L.addDays(start, i));
    computeBounds(days);
    days.forEach(function (ymd, i) {
      var name = L.label(ymd, { weekday: "short" });
      var num = Number(ymd.slice(8));
      var cls = (ymd === cursor ? " on" : "") + (ymd === today ? " today" : "");
      strip += '<button type="button" class="day-chip' + cls + '" data-jump="' + ymd + '"><span>' + esc(name) + "</span><b>" + num + "</b></button>";
      columns += '<section class="week-day"><h2>' + esc(name + " " + num) + "</h2>" + timeGrid(ymd, i === 0) + "</section>";
    });
    return '<div class="week-wrap"><div class="week-strip" role="tablist">' + strip + '</div><div class="week-one day-layout">' +
      timeGrid(cursor, true) + '<aside class="day-side">' + dayList(cursor, dayLabel(cursor)) + "</aside></div>" +
      '<div class="week-columns">' + columns + "</div></div>";
  }
  function agendaHtml() {
    var html = "";
    var today = L.ymd(new Date());
    for (var n = 0; n < 21; n++) {
      var ymd = L.addDays(today, n);
      var items = eventsOn(ymd);
      if (!items.length) {
        html += '<p class="quiet-day">' + esc(dayLabel(ymd)) + " · Nothing scheduled</p>";
      } else html += dayList(ymd);
    }
    return '<div class="agenda">' + html + "</div>";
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
    return '<div class="app">' +
      '<header class="top"><div><h1>Calendar</h1><p>Google Calendar, on this phone</p></div>' +
      '<button type="button" class="text-btn" id="lock">Lock</button></header>' +
      '<div class="seg" role="tablist">' + segs + "</div>" +
      '<div class="nav-days"><button type="button" class="icon-btn" id="prev" aria-label="Previous">‹</button>' +
      "<strong>" + esc(heading()) + '</strong>' +
      '<button type="button" class="icon-btn" id="next" aria-label="Next">›</button></div>' +
      '<p class="zone-note">Times are Eastern.</p>' +
      '<p class="status' + (statusBad ? " bad" : "") + '" id="cal-status" role="status">' + esc(statusText) + "</p>" +
      '<div class="push-row"><button type="button" class="text-btn" id="push">Event reminders</button>' +
      '<button type="button" class="text-btn" id="push-off">Turn reminders off</button></div>' +
      '<div id="cal-body">' + paintBody() + "</div>" +
      '<button type="button" class="fab" id="add" aria-label="Add event">+</button>' +
      "</div>" +
      '<dialog id="editor"><form class="sheet-card" id="editor-form"></form></dialog>' +
      '<dialog id="confirm"><form method="dialog" class="sheet-card" id="confirm-form"></form></dialog>';
  }
  function scrollKey() { return view + "|" + cursor; }
  function render() {
    var mount = document.getElementById("app");
    var keep = scrolledKey === scrollKey();
    var y = keep ? window.scrollY : 0;
    mount.hidden = false;
    mount.innerHTML = shell();
    mount.querySelectorAll("[data-view]").forEach(function (node) {
      node.addEventListener("click", function () {
        view = node.dataset.view;
        render();
        refresh();
      });
    });
    document.getElementById("prev").addEventListener("click", function () { shift(-1); });
    document.getElementById("next").addEventListener("click", function () { shift(1); });
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    document.getElementById("add").addEventListener("click", function () { openEditor(blankDraft()); });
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
        event.stopPropagation();
        var found = events.filter(function (item) {
          return item.id === node.dataset.id && item.calendarId === node.dataset.cal;
        })[0];
        if (found) openDetail(found);
      });
    });
    if (keep) window.scrollTo(0, y);
    painted = view + "|" + cursor + "|" + eventVersion;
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
      });
    });
  }
  function blankDraft() {
    var start = L.instant(cursor, 9, 0);
    var end = L.instant(cursor, 10, 0);
    return { title: "", location: "", description: "", allDay: false, start: start, end: end, calendarId: "primary" };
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
      htmlLink: event.htmlLink || ""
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
      '<label class="checks"><input name="allDay" type="checkbox"' + (item.allDay ? " checked" : "") + "> All day</label>" +
      '<div class="when-grid">' +
      '<label class="stack"><span>Start date</span><input name="startDate" type="date" required value="' + startDate + '"></label>' +
      '<label class="stack time-field"><span>Start time</span><input name="startTime" type="time" required value="' + timeValue(item.start) + '"></label>' +
      '<label class="stack"><span>End date</span><input name="endDate" type="date" required value="' + endDate + '"></label>' +
      '<label class="stack time-field"><span>End time</span><input name="endTime" type="time" required value="' + timeValue(item.end) + '"></label>' +
      "</div>" +
      '<p class="when-err" id="when-err" hidden></p>' +
      '<p class="zone-note">Times are Eastern. An all-day event includes the end date.</p>' +
      '<label class="stack"><span>Place</span><input name="location" type="text" value="' + esc(item.location) + '"></label>' +
      '<label class="stack"><span>Notes</span><textarea name="description">' + esc(item.description) + "</textarea></label>" +
      '<div class="row" style="margin-top:14px"><button class="btn" type="submit">Review</button>' +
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
      draft = {
        id: item.id,
        calendarId: item.calendarId || "primary",
        title: String(data.get("title") || "").trim(),
        location: String(data.get("location") || "").trim(),
        description: String(data.get("description") || "").trim(),
        allDay: allDay,
        start: start,
        end: end,
        htmlLink: item.htmlLink || ""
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
    var form = document.getElementById("editor-form");
    form.innerHTML =
      "<h2>" + esc(event.title || "(no title)") + "</h2>" +
      '<div class="detail"><p>' + esc(whenText(event)) + "</p>" +
      (event.location ? "<p>" + esc(event.location) + "</p>" : "") +
      (event.description ? "<p>" + esc(event.description) + "</p>" : "") +
      (event.htmlLink ? '<p><a href="' + esc(event.htmlLink) + '" target="_blank" rel="noopener noreferrer">Open in Google Calendar</a></p>' : "") +
      "</div>" +
      '<div class="row" style="margin-top:14px"><button class="btn" type="button" id="edit">Edit</button>' +
      '<button class="btn danger" type="button" id="del">Delete</button>' +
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
      calendarId: item.calendarId || "primary",
      title: item.title,
      location: item.location || "",
      description: item.description || "",
      allDay: !!item.allDay,
      timeZone: L.TZ
    };
    if (item.id) body.id = item.id;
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
    form.innerHTML = "<h2>Confirm</h2><p>" + esc(verb) + "</p><p><b>" + esc(item.title) + "</b><br>" + esc(when) + "</p>" +
      '<div class="row" style="margin-top:14px"><button class="btn" value="go" id="confirm-go">' +
      (action === "delete" ? "Remove" : "Confirm") + '</button>' +
      '<button class="text-btn" value="cancel">Back</button></div>';
    document.getElementById("confirm-go").addEventListener("click", function (e) {
      e.preventDefault();
      document.getElementById("confirm").close();
      commit();
    });
    document.getElementById("confirm").showModal();
  }
  function commit() {
    if (!pending) return;
    var action = pending.action;
    var item = pending.item;
    pending = null;
    var method = action === "delete" ? "DELETE" : action === "save" ? "PATCH" : "POST";
    statusText = "Saving…";
    statusBad = false;
    render();
    WdApi.request("calendar", "/api/events", { method: method, body: payload(item) }).then(function (res) {
      if (!res.ok) {
        statusText = (res.json && res.json.error) || "Google Calendar didn’t accept that.";
        statusBad = true;
        render();
        return;
      }
      statusText = action === "delete" ? "Removed from Google Calendar." : "Saved to Google Calendar.";
      refresh();
    }, function () {
      statusText = "Couldn’t reach the calendar worker.";
      statusBad = true;
      render();
    });
  }
  function showStatus() {
    var node = document.getElementById("cal-status");
    if (!node) return false;
    node.textContent = statusText;
    node.classList.toggle("bad", statusBad);
    return true;
  }
  function paint() {
    var sig = view + "|" + cursor + "|" + eventVersion;
    if (sig === painted && showStatus()) return;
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
  function refresh() {
    if (preview()) return Promise.resolve();
    var editor = document.getElementById("editor");
    var confirmBox = document.getElementById("confirm");
    if ((editor && editor.open) || (confirmBox && confirmBox.open)) return Promise.resolve();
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
    return WdApi.request("calendar", "/api/events" + params).then(function (res) {
      if (!res.ok) {
        statusText = (res.json && res.json.error) || "The calendar worker isn’t ready yet.";
        statusBad = true;
        if (!events.length) eventVersion += 1;
        paint();
        return;
      }
      events = Array.isArray(res.json.events) ? res.json.events : [];
      eventVersion += 1;
      var when = res.json.synced_at ? new Date(res.json.synced_at) : new Date();
      statusText = "Live · synced " + when.toLocaleTimeString("en-US", { timeZone: L.TZ, hour: "numeric", minute: "2-digit" });
      statusBad = false;
      remember(windowRange);
      paint();
    }, function () {
      statusText = events.length
        ? "Can’t reach the calendar worker. Showing the last copy on this phone."
        : "The calendar worker isn’t reachable yet. Deploy notes are in workers/README.md.";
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
      start: a.toISOString(), end: b.toISOString(), allDay: false, htmlLink: ""
    }, {
      id: "preview-2", calendarId: "primary", calendarName: "Preview", color: "#2a6f97",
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
      var startHour = Number(grid.dataset.start);
      var endHour = Number(grid.dataset.end);
      var top = (L.minutes(now) - startHour * 60) / ((endHour - startHour) * 60) * 100;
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
  function placeNowBar(allowScroll) {
    var shown = syncNowBar();
    if (!shown || !allowScroll) return;
    var key = scrollKey();
    if (scrolledKey === key) return;
    scrolledKey = key;
    requestAnimationFrame(function () {
      var bar = visibleBar();
      if (!bar) return;
      var rect = bar.getBoundingClientRect();
      var delta = rect.top - (window.innerHeight * 0.42);
      window.scrollBy({ top: delta, left: 0, behavior: "smooth" });
    });
  }
  function boot() {
    if (preview()) {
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
        return refresh();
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
  }
  function startNowClock() {
    if (nowTimer) window.clearInterval(nowTimer);
    nowTimer = window.setInterval(function () {
      if (!document.hidden && document.getElementById("cal-body")) placeNowBar(false);
    }, 30000);
  }
  boot();
})();
