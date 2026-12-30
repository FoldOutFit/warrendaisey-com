/* Scheduling panel, drag on the grid, and the shortcut overlay.
   The calendar page owns the data. This file only handles the extra gestures. */
(function (global) {
  var ZONES = [
    ["", "Eastern only"],
    ["America/Chicago", "Chicago"],
    ["America/Denver", "Denver"],
    ["America/Los_Angeles", "Los Angeles"],
    ["Europe/London", "London"],
    ["Europe/Paris", "Paris"],
    ["Asia/Tokyo", "Tokyo"],
    ["UTC", "UTC"]
  ];
  var COLORS = [
    ["", "Calendar color"],
    ["1", "Lavender"], ["2", "Sage"], ["3", "Grape"], ["4", "Flamingo"], ["5", "Banana"],
    ["6", "Tangerine"], ["7", "Peacock"], ["8", "Graphite"], ["9", "Blueberry"], ["10", "Basil"], ["11", "Tomato"]
  ];
  var HELP = [
    ["?", "Shortcut help"],
    ["T", "Jump to today"],
    ["J / K", "Next or previous day, week, or month"],
    ["N / B", "Scroll to the next or previous event"],
    ["E", "Switch between View and Edit mode"],
    ["C", "New event"],
    ["S", "Scheduling links"],
    ["/", "Search"],
    ["1–4", "Day, week, month, agenda"],
    ["Delete", "Delete the focused event, after you confirm"]
  ];

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function helpHtml() {
    return "<h2>Shortcuts</h2><ul class=\"help-list\">" + HELP.map(function (row) {
      return "<li><kbd>" + esc(row[0]) + "</kbd> " + esc(row[1]) + "</li>";
    }).join("") + "</ul><button type=\"button\" class=\"text-btn\" id=\"help-close\">Close</button>";
  }
  function snap(mins) { return Math.round(mins / 15) * 15; }
  function minutesFromY(canvas, clientY) {
    var rect = canvas.getBoundingClientRect();
    var startHour = Number(canvas.dataset.start);
    var endHour = Number(canvas.dataset.end);
    var ratio = rect.height ? (clientY - rect.top) / rect.height : 0;
    return snap(startHour * 60 + ratio * (endHour - startHour) * 60);
  }
  function placeGhost(canvas, ghost, startMin, endMin) {
    var startHour = Number(canvas.dataset.start);
    var span = (Number(canvas.dataset.end) - startHour) * 60;
    var top = Math.max(0, (startMin - startHour * 60) / span * 100);
    var height = Math.max(2, Math.min(100 - top, (endMin - startMin) / span * 100));
    ghost.style.top = top + "%";
    ghost.style.height = height + "%";
  }
  function clockLabel(mins) {
    var total = ((Math.round(mins) % 1440) + 1440) % 1440;
    var h24 = Math.floor(total / 60);
    var m = total % 60;
    var suffix = h24 >= 12 ? "PM" : "AM";
    var h12 = h24 % 12 || 12;
    return h12 + ":" + (m < 10 ? "0" : "") + m + " " + suffix;
  }
  function setGhostLabel(ghost, a, b) {
    var label = ghost.querySelector(".drag-ghost-label");
    if (!label) {
      label = document.createElement("span");
      label.className = "drag-ghost-label";
      ghost.appendChild(label);
    }
    label.textContent = clockLabel(a) + " – " + clockLabel(b);
  }
  function bindDrag(ctx) {
    var root = document.getElementById("cal-body");
    if (!root) return;
    if (ctx.canEdit && !ctx.canEdit()) return;
    root.querySelectorAll(".canvas").forEach(function (canvas) {
      canvas.addEventListener("pointerdown", function (event) {
        if (ctx.canEdit && !ctx.canEdit()) return;
        if (event.button > 0 || event.target.closest(".event")) return;
        event.preventDefault();
        var day = canvas.closest(".grid").dataset.day;
        var origin = event.clientY;
        var ghost = document.createElement("div");
        ghost.className = "drag-ghost";
        canvas.appendChild(ghost);
        var anchor = minutesFromY(canvas, event.clientY);
        function paint(y) {
          var next = minutesFromY(canvas, y);
          var a = Math.min(anchor, next);
          var b = Math.max(a + 30, Math.max(anchor, next));
          placeGhost(canvas, ghost, a, b);
          setGhostLabel(ghost, a, b);
          ghost.dataset.a = String(a);
          ghost.dataset.b = String(b);
        }
        paint(event.clientY);
        function cleanup() {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", cancel);
          ghost.remove();
        }
        function move(ev) { paint(ev.clientY); }
        function cancel() { cleanup(); }
        function up(ev) {
          var moved = Math.abs(ev.clientY - origin) >= 8;
          var a = Number(ghost.dataset.a);
          var b = Number(ghost.dataset.b);
          cleanup();
          if (moved) ctx.createRange(day, a, b);
        }
        try { canvas.setPointerCapture(event.pointerId); } catch (err) {}
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", cancel);
      });
    });
    root.querySelectorAll(".event.block").forEach(function (node) {
      node.addEventListener("pointerdown", function (event) {
        if (ctx.canEdit && !ctx.canEdit()) return;
        if (event.button > 0) return;
        var canvas = node.closest(".canvas");
        var day = canvas.closest(".grid").dataset.day;
        var found = ctx.findEvent(node.dataset.id, node.dataset.cal);
        if (!found || !canvas) return;
        if (ctx.canDrag && !ctx.canDrag(found)) return;
        var rect = node.getBoundingClientRect();
        var mode = event.clientY > rect.bottom - 16 ? "resize" : "move";
        var originY = event.clientY;
        var originStart = minutesFromY(canvas, rect.top);
        var originEnd = minutesFromY(canvas, rect.bottom);
        var ghost = null;
        function ensureGhost() {
          if (ghost) return ghost;
          ghost = document.createElement("div");
          ghost.className = "drag-ghost";
          canvas.appendChild(ghost);
          placeGhost(canvas, ghost, originStart, originEnd);
          setGhostLabel(ghost, originStart, originEnd);
          return ghost;
        }
        function paint(y) {
          if (Math.abs(y - originY) < 6 && !ghost) return;
          var g = ensureGhost();
          var delta = snap(minutesFromY(canvas, y) - minutesFromY(canvas, originY));
          var a = originStart;
          var b = originEnd;
          if (mode === "move") { a += delta; b += delta; }
          else b = Math.max(a + 15, originEnd + delta);
          placeGhost(canvas, g, a, b);
          setGhostLabel(g, a, b);
          g.dataset.a = String(a);
          g.dataset.b = String(b);
        }
        function cleanup() {
          window.removeEventListener("pointermove", moveEv);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", cancel);
          if (ghost) { ghost.remove(); ghost = null; }
        }
        function moveEv(ev) { paint(ev.clientY); }
        function cancel() { cleanup(); }
        function up(ev) {
          var moved = Math.abs(ev.clientY - originY) >= 8 && ghost;
          var a = ghost ? Number(ghost.dataset.a) : originStart;
          var b = ghost ? Number(ghost.dataset.b) : originEnd;
          cleanup();
          if (!moved) return;
          node.dataset.dragged = "1";
          ctx.moveEvent(found, day, a, b);
        }
        event.preventDefault();
        try { node.setPointerCapture(event.pointerId); } catch (err) {}
        window.addEventListener("pointermove", moveEv);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", cancel);
      });
    });
  }
  function whenLabel(iso) {
    return new Date(iso).toLocaleString("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }
  function schedulingHtml(state) {
    var bookings = (state.bookings || []).filter(function (item) { return item.status === "pending"; });
    var requests = bookings.length ? bookings.map(function (item) {
      return '<li><b>' + esc(item.name) + '</b> · ' + esc(item.email) + '<br>' + esc(whenLabel(item.start)) + ' ET' +
        '<div class="row"><button type="button" class="btn" data-approve="' + esc(item.id) + '">Approve</button>' +
        '<label class="checks"><input type="checkbox" data-mail="' + esc(item.id) + '"> Email them</label>' +
        '<button type="button" class="text-btn" data-decline="' + esc(item.id) + '">Decline</button></div></li>';
    }).join("") : "<li>No one is waiting.</li>";
    var links = (state.links || []).map(function (link) {
      return '<li><b>' + esc(link.title) + '</b> · ' + esc(link.kind) +
        '<br><code>' + esc(link.url || "") + '</code> ' +
        '<button type="button" class="text-btn" data-copy="' + esc(link.url || "") + '">Copy</button>' +
        '<button type="button" class="text-btn" data-off="' + esc(link.id) + '">Turn off</button></li>';
    }).join("");
    return '<h2>Scheduling</h2>' +
      '<p class="zone-note">A visitor can only request a time. Nothing is written to Google, and no email goes out, until you approve it. The public page shows open slots only, never your event titles.</p>' +
      '<p class="status" id="sched-status"></p>' +
      '<h3>Waiting for you</h3><ul class="request-list">' + requests + "</ul>" +
      '<h3>Your links</h3><ul class="request-list">' + (links || "<li>No links yet.</li>") + "</ul>" +
      '<h3>New link</h3>' +
      '<label class="stack"><span>Meeting name</span><input id="link-title" value="30 minute meeting"></label>' +
      '<div class="when-grid">' +
      '<label class="stack"><span>Minutes</span><input id="link-mins" type="number" min="15" max="240" value="30"></label>' +
      '<label class="stack"><span>Buffer</span><input id="link-buffer" type="number" min="0" max="120" value="0"></label>' +
      '<label class="stack"><span>Notice (minutes)</span><input id="link-notice" type="number" min="0" max="10080" value="120"></label>' +
      '<label class="stack"><span>Days ahead</span><input id="link-horizon" type="number" min="1" max="60" value="14"></label>' +
      "</div>" +
      '<label class="checks"><input id="link-meet" type="checkbox"> Add a Google Meet link when you approve</label>' +
      '<p class="zone-note">Standing links use weekdays 9:00–5:00 Eastern, minus busy time on the calendars you leave visible.</p>' +
      '<div class="row editor-actions"><button type="button" class="btn" id="link-standing">Create standing link</button>' +
      '<button type="button" class="text-btn" id="link-find">Find slots to hand-pick</button></div>' +
      '<div id="link-slots"></div>' +
      '<button type="button" class="text-btn" id="sched-close">Close</button>';
  }
  function readLinkForm() {
    return {
      title: document.getElementById("link-title").value,
      durationMin: Number(document.getElementById("link-mins").value),
      bufferMin: Number(document.getElementById("link-buffer").value),
      noticeMin: Number(document.getElementById("link-notice").value),
      horizonDays: Number(document.getElementById("link-horizon").value),
      meet: document.getElementById("link-meet").checked
    };
  }
  function fillScheduling(ctx) {
    var card = document.getElementById("sched-card");
    if (!card) return;
    card.innerHTML = schedulingHtml({ links: ctx.links || [], bookings: ctx.bookings || [] });
    document.getElementById("sched-close").addEventListener("click", function () {
      document.getElementById("sched").close();
    });
    card.querySelectorAll("[data-copy]").forEach(function (node) {
      node.addEventListener("click", function () {
        var text = node.dataset.copy || "";
        if (!text) { ctx.note("This link doesn’t have an address yet."); return; }
        var write = navigator.clipboard && navigator.clipboard.writeText
          ? navigator.clipboard.writeText(text)
          : Promise.reject(new Error("copy"));
        write.then(function () { ctx.note("Link copied."); }, function () { ctx.note("Couldn’t copy that link. Select it and copy it yourself."); });
      });
    });
    card.querySelectorAll("[data-off]").forEach(function (node) {
      node.addEventListener("click", function () { ctx.removeLink(node.dataset.off); });
    });
    card.querySelectorAll("[data-decline]").forEach(function (node) {
      node.addEventListener("click", function () { ctx.decide(node.dataset.decline, false, false); });
    });
    card.querySelectorAll("[data-approve]").forEach(function (node) {
      node.addEventListener("click", function () {
        var box = card.querySelector('[data-mail="' + node.dataset.approve + '"]');
        ctx.decide(node.dataset.approve, true, !!(box && box.checked));
      });
    });
    document.getElementById("link-standing").addEventListener("click", function () {
      ctx.createLink(Object.assign(readLinkForm(), { kind: "recurring" }));
    });
    document.getElementById("link-find").addEventListener("click", function () {
      ctx.findSlots(readLinkForm()).then(function (slots) {
        var box = document.getElementById("link-slots");
        if (!box) return;
        if (!slots.length) { box.innerHTML = '<p class="status">No open slots in that window.</p>'; return; }
        box.innerHTML = '<div class="slot-picks">' + slots.slice(0, 24).map(function (slot) {
          return '<label class="checks"><input type="checkbox" data-start="' + esc(slot.start) + '" data-end="' + esc(slot.end) + '"> ' + esc(whenLabel(slot.start)) + " ET</label>";
        }).join("") + '</div><button type="button" class="btn" id="link-once">Create a link for the checked slots</button>';
        document.getElementById("link-once").addEventListener("click", function () {
          var picked = [];
          box.querySelectorAll("input:checked").forEach(function (input) {
            picked.push({ start: input.dataset.start, end: input.dataset.end });
          });
          ctx.createLink(Object.assign(readLinkForm(), { kind: "once", slots: picked }));
        });
      });
    });
  }

  function install(get) {
    if (install.done) return;
    install.done = true;
    document.addEventListener("keydown", function (event) {
      var ctx = get();
      if (!ctx) return;
      var tag = event.target && event.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (event.target && event.target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      var key = event.key;
      if (key === "?" ) { event.preventDefault(); ctx.help(); return; }
      if (key === "/") { event.preventDefault(); ctx.focusSearch(); return; }
      if (key === "t" || key === "T") { event.preventDefault(); ctx.today(); return; }
      if (key === "j" || key === "J") { event.preventDefault(); ctx.shift(1); return; }
      if (key === "k" || key === "K") { event.preventDefault(); ctx.shift(-1); return; }
      if (key === "n" || key === "N") { event.preventDefault(); ctx.jumpEvent(1); return; }
      if (key === "b" || key === "B") { event.preventDefault(); ctx.jumpEvent(-1); return; }
      if ((key === "e" || key === "E") && ctx.toggleEdit) { event.preventDefault(); ctx.toggleEdit(); return; }
      if (key === "c" || key === "C") { event.preventDefault(); ctx.create(); return; }
      if (key === "s" || key === "S") { event.preventDefault(); ctx.scheduling(); return; }
      if (key === "1") { event.preventDefault(); ctx.view("day"); return; }
      if (key === "2") { event.preventDefault(); ctx.view("week"); return; }
      if (key === "3") { event.preventDefault(); ctx.view("month"); return; }
      if (key === "4") { event.preventDefault(); ctx.view("agenda"); return; }
      if (key === "5") { event.preventDefault(); ctx.view("journal"); return; }
      if (key === "Delete" || key === "Backspace") {
        var focused = document.activeElement;
        if (focused && focused.classList && focused.classList.contains("event")) {
          event.preventDefault();
          ctx.deleteFocused(focused.dataset.id, focused.dataset.cal);
        }
      }
    });
  }

  global.CalParity = {
    ZONES: ZONES,
    COLORS: COLORS,
    helpHtml: helpHtml,
    install: install,
    afterRender: bindDrag,
    fillScheduling: fillScheduling
  };
})(window);
