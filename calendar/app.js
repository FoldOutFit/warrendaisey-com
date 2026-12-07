(function () {
  var VIEWS = ["day", "week", "month", "agenda"];
  var view = "day";
  var cursor = startOfDay(new Date());
  var events = [];
  var statusText = "Loading your calendar…";
  var statusBad = false;
  var timer = 0;
  var draft = null;
  var pending = null;
  var painted = "";
  var nowTimer = 0;
  var scrolledToNow = false;
  var TZ = "America/New_York";

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(date) { return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()); }
  function startOfDay(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
  function addDays(date, n) { var d = new Date(date); d.setDate(d.getDate() + n); return d; }
  function sameDay(a, b) { return ymd(a) === ymd(b); }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function parseWhen(value) {
    if (!value) return null;
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    var date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }
  function clock(date) {
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  function nyParts(date) {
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
    }).formatToParts(date || new Date()).forEach(function (part) {
      map[part.type] = part.value;
    });
    return map;
  }
  function nyYmd(date) {
    var part = nyParts(date);
    return part.year + "-" + part.month + "-" + part.day;
  }
  function nyClock(date) {
    return (date || new Date()).toLocaleTimeString("en-US", {
      timeZone: TZ,
      hour: "numeric",
      minute: "2-digit"
    });
  }
  function nowTopPct(date) {
    var part = nyParts(date);
    var minutes = Number(part.hour) * 60 + Number(part.minute) + Number(part.second) / 60;
    return (minutes - 6 * 60) / (17 * 60) * 100;
  }
  function syncNowBar() {
    var body = document.getElementById("cal-body");
    if (!body) return false;
    Array.prototype.forEach.call(body.querySelectorAll(".now-bar"), function (node) {
      node.remove();
    });
    if (view !== "day" && view !== "week") return false;
    var now = new Date();
    var today = nyYmd(now);
    var top = nowTopPct(now);
    if (top < 0 || top > 100) return false;
    var grid = body.querySelector('.grid[data-day="' + today + '"]');
    if (!grid) return false;
    var bar = document.createElement("div");
    bar.className = "now-bar";
    bar.setAttribute("aria-hidden", "true");
    bar.style.top = top.toFixed(3) + "%";
    bar.innerHTML = '<span class="now-dot"></span><span class="now-label">' + esc(nyClock(now)) + "</span>";
    grid.appendChild(bar);
    return true;
  }
  function scrollTodayWeekColumn() {
    var bar = document.querySelector(".now-bar");
    if (!bar) return;
    var weekDay = bar.closest(".week-day");
    var scroller = document.querySelector(".week-scroll");
    if (!weekDay || !scroller) return;
    var overflow = window.getComputedStyle(scroller).overflowX;
    if (overflow !== "auto" && overflow !== "scroll") return;
    weekDay.scrollIntoView({ inline: "center", block: "nearest" });
  }
  function scrollToNowBar() {
    var bar = document.querySelector(".now-bar");
    if (!bar || scrolledToNow) return;
    scrolledToNow = true;
    scrollTodayWeekColumn();
    var rect = bar.getBoundingClientRect();
    var delta = rect.top - (window.innerHeight / 2);
    window.scrollBy({ top: delta, left: 0, behavior: "smooth" });
  }
  function placeNowBar(scrollIfFirst) {
    var shown = syncNowBar();
    if (!shown) return;
    requestAnimationFrame(function () {
      scrollTodayWeekColumn();
      if (scrollIfFirst && !scrolledToNow) requestAnimationFrame(scrollToNowBar);
    });
  }
  function dayLabel(date) {
    return date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  }
  function heading() {
    if (view === "day") return dayLabel(cursor);
    if (view === "week") {
      var start = weekStart(cursor);
      var end = addDays(start, 6);
      return start.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " – " +
        end.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    }
    if (view === "month") return cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    return "Next three weeks";
  }
  function weekStart(date) {
    var d = startOfDay(date);
    d.setDate(d.getDate() - d.getDay());
    return d;
  }
  function range() {
    var start;
    var end;
    if (view === "day") {
      start = startOfDay(cursor);
      end = addDays(start, 1);
    } else if (view === "week") {
      start = weekStart(cursor);
      end = addDays(start, 7);
    } else if (view === "month") {
      start = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      start = weekStart(start);
      end = addDays(start, 42);
    } else {
      start = startOfDay(new Date());
      end = addDays(start, 21);
    }
    return { start: start, end: end };
  }
  function shift(dir) {
    if (view === "day") cursor = addDays(cursor, dir);
    else if (view === "week") cursor = addDays(cursor, dir * 7);
    else if (view === "month") cursor = new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1);
    else cursor = addDays(cursor, dir * 21);
    painted = "";
    render();
    refresh();
  }
  function onDay(event, day) {
    var start = parseWhen(event.start);
    if (!start) return false;
    if (event.allDay) {
      var end = parseWhen(event.end) || addDays(start, 1);
      var t = startOfDay(day).getTime();
      return t >= startOfDay(start).getTime() && t < startOfDay(end).getTime();
    }
    return sameDay(start, day);
  }
  function eventsOn(day) {
    return events.filter(function (event) { return onDay(event, day); })
      .sort(function (a, b) {
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        return String(a.start).localeCompare(String(b.start));
      });
  }
  function whenText(event) {
    if (event.allDay) return "All day";
    var start = parseWhen(event.start);
    var end = parseWhen(event.end);
    if (!start) return "";
    return clock(start) + (end ? " – " + clock(end) : "");
  }
  function eventButton(event) {
    var color = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(event.color || "") ? event.color : "#c4553a";
    return '<button type="button" class="event chip" data-id="' + esc(event.id) + '" data-cal="' + esc(event.calendarId) + '" style="border-left-color:' + esc(color) + '">' +
      "<b>" + esc(event.title || "(no title)") + "</b>" +
      "<span>" + esc(whenText(event) + (event.calendarName ? " · " + event.calendarName : "")) + "</span></button>";
  }
  function dayList(day, title) {
    var items = eventsOn(day);
    var body = items.length ? items.map(eventButton).join("") : '<p class="status">Nothing scheduled.</p>';
    return '<section class="day-block"><h2>' + esc(title || dayLabel(day)) + "</h2>" + body + "</section>";
  }
  function paintBody() {
    if (view === "month") return monthHtml();
    if (view === "week") {
      var start = weekStart(cursor);
      var cols = "";
      for (var i = 0; i < 7; i++) {
        var day = addDays(start, i);
        var name = day.toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
        cols += '<section class="week-day"><h2>' + esc(name) + "</h2>" + timeGrid(day) + "</section>";
      }
      return '<div class="week-scroll">' + cols + "</div>";
    }
    if (view === "agenda") {
      var html = "";
      var today = startOfDay(new Date());
      for (var n = 0; n < 21; n++) html += dayList(addDays(today, n));
      return '<div class="agenda">' + html + "</div>";
    }
    return dayHtml(cursor);
  }
  function timeGrid(day) {
    var all = eventsOn(day).filter(function (event) { return event.allDay; });
    var timed = eventsOn(day).filter(function (event) { return !event.allDay; });
    var gridStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 6, 0, 0, 0);
    var span = 17 * 60 * 60 * 1000;
    var placed = window.CalLayout.place(timed.map(function (event) {
      var start = parseWhen(event.start);
      var end = parseWhen(event.end) || new Date(start.getTime() + 60 * 60 * 1000);
      return { event: event, start: start.getTime(), end: end.getTime() };
    }));
    var blocks = placed.map(function (item) {
      var event = item.event;
      var color = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(event.color || "") ? event.color : "#c4553a";
      var top = Math.max(0, Math.min(100, (item.start - gridStart.getTime()) / span * 100));
      var height = Math.max(3.2, Math.min(100 - top, (item.end - item.start) / span * 100));
      var width = 100 / item.cols;
      var left = item.col * width;
      return '<button type="button" class="event block" data-id="' + esc(event.id) + '" data-cal="' + esc(event.calendarId) + '" style="top:' + top.toFixed(3) + "%;height:" + height.toFixed(3) + "%;left:" + left.toFixed(3) + "%;width:calc(" + width.toFixed(3) + "% - 0.3rem);border-left-color:" + esc(color) + '">' +
        "<b>" + esc(event.title || "(no title)") + "</b><span>" + esc(whenText(event)) + "</span></button>";
    }).join("");
    var ticks = "";
    for (var h = 6; h < 23; h++) {
      ticks += '<div class="tick"><time>' + esc(new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" })) + "</time></div>";
    }
    return (all.length ? '<div class="all-day">' + all.map(eventButton).join("") + "</div>" : "") +
      '<div class="grid" data-day="' + ymd(day) + '"><div class="ticks">' + ticks + '</div><div class="canvas">' + blocks + "</div></div>";
  }
  function dayHtml(day) {
    return timeGrid(day);
  }
  function monthHtml() {
    var names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var html = names.map(function (name) { return '<div class="dow">' + name + "</div>"; }).join("");
    var start = weekStart(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
    for (var i = 0; i < 42; i++) {
      var day = addDays(start, i);
      var count = Math.min(eventsOn(day).length, 3);
      var dots = "";
      for (var d = 0; d < count; d++) dots += "<i></i>";
      var cls = "day" + (day.getMonth() === cursor.getMonth() ? "" : " out") + (sameDay(day, cursor) ? " on" : "");
      html += '<button type="button" class="' + cls + '" data-day="' + ymd(day) + '">' + day.getDate() +
        '<span class="dots">' + dots + "</span></button>";
    }
    return '<div class="month">' + html + "</div>" + dayList(cursor, "Selected day");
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
      '<p class="status' + (statusBad ? " bad" : "") + '" id="cal-status" role="status">' + esc(statusText) + "</p>" +
      '<div class="push-row"><button type="button" class="text-btn" id="push">Event reminders</button></div>' +
      '<div id="cal-body">' + paintBody() + "</div>" +
      '<button type="button" class="fab" id="add" aria-label="Add event">+</button>' +
      "</div>" +
      '<dialog id="editor"><form class="sheet-card" id="editor-form"></form></dialog>' +
      '<dialog id="confirm"><form method="dialog" class="sheet-card" id="confirm-form"></form></dialog>';
  }
  function render() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    mount.innerHTML = shell();
    mount.querySelectorAll("[data-view]").forEach(function (node) {
      node.addEventListener("click", function () {
        view = node.dataset.view;
        painted = "";
        render();
        refresh();
      });
    });
    document.getElementById("prev").addEventListener("click", function () { shift(-1); });
    document.getElementById("next").addEventListener("click", function () { shift(1); });
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    document.getElementById("add").addEventListener("click", function () { openEditor(blankDraft()); });
    var push = document.getElementById("push");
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
    if (push) {
      var hold = document.createElement("button");
      hold.type = "button";
      hold.className = "text-btn";
      hold.id = "push-off";
      hold.textContent = "Turn reminders off";
      push.after(hold);
      hold.addEventListener("click", function () {
        window.WdPush.disable("calendar").then(function () {
          statusText = "Reminders are off on this device.";
          statusBad = false;
          showStatus();
        });
      });
    }
    mount.querySelectorAll("[data-day]").forEach(function (node) {
      node.addEventListener("click", function () {
        var parts = node.dataset.day.split("-");
        cursor = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        view = "day";
        refresh();
      });
    });
    mount.querySelectorAll(".event").forEach(function (node) {
      node.addEventListener("click", function () {
        var found = events.filter(function (event) {
          return event.id === node.dataset.id && event.calendarId === node.dataset.cal;
        })[0];
        if (found) openDetail(found);
      });
    });
    placeNowBar(true);
  }
  function blankDraft() {
    var start = new Date(cursor);
    start.setHours(9, 0, 0, 0);
    var end = new Date(start);
    end.setHours(10, 0, 0, 0);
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
  function timeValue(date) { return pad(date.getHours()) + ":" + pad(date.getMinutes()); }
  function openEditor(item) {
    draft = item;
    var form = document.getElementById("editor-form");
    form.innerHTML =
      "<h2>" + (item.id ? "Edit event" : "New event") + "</h2>" +
      '<label class="stack"><span>Title</span><input name="title" type="text" required value="' + esc(item.title) + '"></label>' +
      '<label class="stack"><span>Date</span><input name="date" type="date" required value="' + ymd(item.start) + '"></label>' +
      '<label class="checks"><input name="allDay" type="checkbox"' + (item.allDay ? " checked" : "") + "> All day</label>" +
      '<label class="stack"><span>Starts</span><input name="start" type="time" value="' + timeValue(item.start) + '"></label>' +
      '<label class="stack"><span>Ends</span><input name="end" type="time" value="' + timeValue(item.end) + '"></label>' +
      '<label class="stack"><span>Place</span><input name="location" type="text" value="' + esc(item.location) + '"></label>' +
      '<label class="stack"><span>Notes</span><textarea name="description">' + esc(item.description) + "</textarea></label>" +
      '<div class="row" style="margin-top:14px"><button class="btn" type="submit">Review</button>' +
      '<button class="text-btn" type="button" id="editor-cancel">Cancel</button></div>';
    form.onsubmit = function (e) {
      e.preventDefault();
      var data = new FormData(form);
      var date = String(data.get("date") || "");
      var parts = date.split("-");
      var allDay = !!form.querySelector('[name="allDay"]').checked;
      var start = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      var end = new Date(start);
      if (!allDay) {
        var s = String(data.get("start") || "09:00").split(":");
        var en = String(data.get("end") || "10:00").split(":");
        start.setHours(Number(s[0]), Number(s[1]), 0, 0);
        end = new Date(start);
        end.setHours(Number(en[0]), Number(en[1]), 0, 0);
        if (end <= start) end = new Date(start.getTime() + 60 * 60 * 1000);
      } else {
        end = addDays(start, 1);
      }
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
      if (!draft.title) return;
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
  function payload(item) {
    var zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    var body = {
      calendarId: item.calendarId || "primary",
      title: item.title,
      location: item.location || "",
      description: item.description || "",
      allDay: !!item.allDay,
      timeZone: zone
    };
    if (item.id) body.id = item.id;
    if (item.allDay) {
      body.start = ymd(item.start);
      body.end = ymd(item.end);
    } else {
      body.start = localStamp(item.start);
      body.end = localStamp(item.end);
    }
    return body;
  }
  function localStamp(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
      "T" + pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":00";
  }
  function askConfirm(action, item) {
    pending = { action: action, item: item };
    var verb = action === "delete" ? "Remove this event from Google Calendar?" :
      action === "save" ? "Save this change to Google Calendar?" : "Add this event to Google Calendar?";
    var when = item.allDay ? "All day " + dayLabel(item.start) : dayLabel(item.start) + ", " + clock(item.start) + " – " + clock(item.end);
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
    var sig = view + "|" + ymd(cursor) + "|" + JSON.stringify(events);
    if (sig === painted && showStatus()) return;
    painted = sig;
    render();
  }
  function refresh() {
    if (preview()) return Promise.resolve();
    var editor = document.getElementById("editor");
    var confirmBox = document.getElementById("confirm");
    if ((editor && editor.open) || (confirmBox && confirmBox.open)) return Promise.resolve();
    var windowRange = range();
    var params = "?start=" + encodeURIComponent(windowRange.start.toISOString()) +
      "&end=" + encodeURIComponent(windowRange.end.toISOString());
    statusText = "Syncing…";
    statusBad = false;
    if (!showStatus()) render();
    return WdApi.request("calendar", "/api/events" + params).then(function (res) {
      if (!res.ok) {
        events = [];
        statusText = (res.json && res.json.error) || "The calendar worker isn’t ready yet.";
        statusBad = true;
        paint();
        return;
      }
      events = Array.isArray(res.json.events) ? res.json.events : [];
      var when = res.json.synced_at ? new Date(res.json.synced_at) : new Date();
      statusText = "Live · synced " + when.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
      statusBad = false;
      paint();
    }, function () {
      events = [];
      statusText = "The calendar worker isn’t reachable yet. Deploy notes are in workers/README.md.";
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
    var day = startOfDay(new Date());
    var a = new Date(day); a.setHours(9, 30, 0, 0);
    var b = new Date(day); b.setHours(10, 15, 0, 0);
    var c = new Date(day); c.setHours(9, 45, 0, 0);
    var d = new Date(day); d.setHours(10, 45, 0, 0);
    return [{
      id: "preview", calendarId: "primary", calendarName: "Preview", color: "#c4553a",
      title: "Office hours", location: "Room 118", description: "Sample only.",
      start: a.toISOString(), end: b.toISOString(), allDay: false, htmlLink: ""
    }, {
      id: "preview-2", calendarId: "primary", calendarName: "Preview", color: "#2a6f97",
      title: "Lab group", location: "Lab", description: "Overlaps office hours.",
      start: c.toISOString(), end: d.toISOString(), allDay: false, htmlLink: ""
    }];
  }
  function boot() {
    if (preview()) {
      events = sample();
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
