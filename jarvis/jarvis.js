(function () {
  var tasks = [];
  var summary = "Ask for a summary once your list and today’s calendar are in.";
  var status = "";
  var bad = false;
  var editing = null;
  var busy = false;
  var live = false;
  var wired = false;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function forbidden(value) {
    return /\bpasshe\b/i.test(value || "") || /\bgpa\b/i.test(value || "");
  }

  function when(value) {
    if (!value) return "No due date";
    var date = new Date(value);
    if (isNaN(date.getTime())) return value;
    return date.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }

  function visibleTasks() {
    return tasks.filter(function (task) {
      return !forbidden(task.title) && !forbidden(task.notes);
    });
  }

  function renderOwn() {
    var extra = document.getElementById("jarvis-extra");
    if (!extra) return;
    var list = visibleTasks().map(function (task) {
      return '<article class="card task" data-id="' + esc(task.id) + '">' +
        "<h3>" + esc(task.title) + (task.done ? " · done" : "") + "</h3>" +
        '<p class="meta-line">' + esc(when(task.due)) + "</p>" +
        (task.notes ? "<p>" + esc(task.notes) + "</p>" : "") +
        '<div class="action-row"><button type="button" class="text-btn" data-act="toggle">' + (task.done ? "Mark open" : "Mark done") + "</button>" +
        '<button type="button" class="text-btn" data-act="edit">Edit</button>' +
        '<button type="button" class="text-btn" data-act="delete">Delete</button></div></article>';
    }).join("") || '<p class="empty">Nothing on your Jarvis list yet.</p>';
    var dueValue = "";
    if (editing && editing.due) {
      var due = new Date(editing.due);
      if (!isNaN(due.getTime())) {
        var pad = function (n) { return (n < 10 ? "0" : "") + n; };
        dueValue = due.getFullYear() + "-" + pad(due.getMonth() + 1) + "-" + pad(due.getDate()) + "T" + pad(due.getHours()) + ":" + pad(due.getMinutes());
      }
    }
    var summaryText = forbidden(summary) ? "Summary hidden." : summary;
    extra.innerHTML =
      '<section class="list-block" id="own-list" aria-label="Your Jarvis list">' +
      "<h2>Your list</h2>" +
      '<p class="fine">Tasks you add here stay on Jarvis, separate from today’s briefing.</p>' +
      '<section class="card" style="padding:1rem"><h3>Summary</h3><p>' + esc(summaryText) + "</p>" +
      '<div class="action-row"><button type="button" class="text-btn" id="summarize"' + (busy || !live ? " disabled" : "") + ">Write today’s summary</button></div></section>" +
      (live ? '<div class="action-row switches"><button type="button" class="text-btn" id="push-on">Due reminders on</button>' +
        '<button type="button" class="text-btn" id="push-morning">Morning summary on</button>' +
        '<button type="button" class="text-btn" id="push-off">Notifications off</button></div>' : "") +
      '<p class="fine' + (bad ? "" : "") + '" id="own-note">' + esc(status) + "</p>" +
      '<div class="stack">' + list + "</div>" +
      '<form class="card" id="own-form" style="padding:1rem"><h3>' + (editing ? "Edit task" : "Add a task") + "</h3>" +
      '<label class="field"><span>Task</span><input name="title" required maxlength="200" value="' + esc(editing ? editing.title : "") + '"></label>' +
      '<label class="field"><span>Due</span><input name="due" type="datetime-local" value="' + esc(dueValue) + '"></label>' +
      '<label class="field"><span>Notes</span><textarea name="notes" maxlength="2000">' + esc(editing ? editing.notes || "" : "") + "</textarea></label>" +
      '<div class="action-row"><button class="text-btn" type="submit">' + (editing ? "Save" : "Add") + "</button>" +
      (editing ? '<button type="button" class="text-btn" id="own-cancel">Cancel</button>' : "") +
      "</div></form></section>";
    if (!wired) {
      wired = true;
      extra.addEventListener("click", onClick);
      extra.addEventListener("submit", onSubmit);
    }
  }

  function onClick(event) {
    var button = event.target.closest("button");
    if (!button) return;
    if (button.id === "summarize") { summarize(); return; }
    if (button.id === "own-cancel") { editing = null; renderOwn(); return; }
    if (button.id === "push-on") { notify({ due: true }); return; }
    if (button.id === "push-morning") { notify({ morning: true, due: true }); return; }
    if (button.id === "push-off") {
      window.WdPush.disable("jarvis").then(function () {
        status = "Notifications are off on this device.";
        bad = false;
        renderOwn();
      });
      return;
    }
    var card = button.closest(".task");
    if (!card) return;
    var task = tasks.filter(function (item) { return item.id === card.dataset.id; })[0];
    if (!task) return;
    if (button.dataset.act === "toggle") { task.done = !task.done; persist(task); }
    else if (button.dataset.act === "edit") { editing = task; renderOwn(); }
    else if (button.dataset.act === "delete") remove(task);
  }

  function onSubmit(event) {
    if (!event.target || event.target.id !== "own-form") return;
    event.preventDefault();
    if (!live) {
      status = "Your list saves after Jarvis is unlocked on the live page.";
      bad = true;
      renderOwn();
      return;
    }
    var data = new FormData(event.target);
    var title = String(data.get("title") || "").trim();
    if (!title || forbidden(title)) return;
    var notes = String(data.get("notes") || "").trim();
    if (forbidden(notes)) return;
    var dueRaw = String(data.get("due") || "");
    var body = {
      id: editing ? editing.id : "",
      title: title,
      notes: notes,
      due: dueRaw ? new Date(dueRaw).toISOString() : ""
    };
    var method = editing ? "PATCH" : "POST";
    editing = null;
    WdApi.request("jarvis", "/api/tasks", { method: method, body: body }).then(load, function () {
      status = "The list couldn’t be saved. Deploy wd-jarvis first.";
      bad = true;
      renderOwn();
    });
  }

  function notify(prefs) {
    var note = window.WdPush.readyNote();
    if (note) { status = note; bad = true; renderOwn(); return; }
    window.WdPush.toggle("jarvis", prefs).then(function () {
      status = prefs.morning ? "Morning summary and due reminders are on for this device." : "Due reminders are on for this device.";
      bad = false;
      renderOwn();
    }, function (err) { status = err.message; bad = true; renderOwn(); });
  }

  function persist(task) {
    return WdApi.request("jarvis", "/api/tasks", { method: "PATCH", body: task }).then(load, function (err) {
      status = err.message || "Couldn’t save.";
      bad = true;
      renderOwn();
    });
  }

  function remove(task) {
    WdApi.request("jarvis", "/api/tasks", { method: "DELETE", body: { id: task.id } }).then(load, function () {
      status = "Couldn’t delete that.";
      bad = true;
      renderOwn();
    });
  }

  function load() {
    return WdApi.request("jarvis", "/api/tasks").then(function (res) {
      if (!res.ok) throw new Error((res.json && res.json.error) || "Couldn’t load the list.");
      tasks = Array.isArray(res.json.tasks) ? res.json.tasks : [];
      bad = false;
      status = "";
      renderOwn();
    });
  }

  function summarize() {
    if (!live) return;
    busy = true;
    renderOwn();
    var start = new Date();
    start.setHours(0, 0, 0, 0);
    var end = new Date(start);
    end.setDate(end.getDate() + 1);
    WdApi.request("calendar", "/api/events?start=" + encodeURIComponent(start.toISOString()) + "&end=" + encodeURIComponent(end.toISOString())).then(function (cal) {
      var events = cal.ok && cal.json && Array.isArray(cal.json.events) ? cal.json.events : [];
      return WdApi.request("jarvis", "/api/summary", { method: "POST", body: { events: events.slice(0, 20) } });
    }).then(function (res) {
      busy = false;
      summary = (res.json && (res.json.summary || res.json.error)) || "No summary.";
      bad = !res.ok;
      renderOwn();
    }, function () {
      busy = false;
      summary = "The summary needs the Jarvis worker.";
      bad = true;
      renderOwn();
    });
  }

  function params() { return new URLSearchParams(location.search); }

  function preview() {
    var host = location.hostname;
    return (host === "localhost" || host === "127.0.0.1") && params().get("preview") === "1";
  }

  window.JarvisExtras = {
    afterRender: function () {
      var extra = document.getElementById("jarvis-extra");
      if (!extra || extra.dataset.ready === "1") return;
      extra.dataset.ready = "1";
      renderOwn();
    }
  };

  function showBriefing(data, demo) {
    document.body.classList.add("assistant-page");
    window.AssistantUI.start(data, { demo: !!demo });
  }

  function loadSample() {
    return fetch("/assistant/sample.json?v=" + Date.now(), { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("Couldn’t load the demo.");
      return res.json();
    });
  }

  function boot() {
    var query = params();
    if (query.get("demo") === "1" || preview()) {
      if (preview()) {
        tasks = [
          { id: "preview-1", title: "Turn in the lab worksheet", due: new Date().toISOString(), notes: "Before six.", done: false },
          { id: "preview-2", title: "Book a study room", due: "", notes: "", done: true }
        ];
        summary = "Preview list only. The live list asks for the key, then lives on the worker.";
      } else {
        status = "This demo uses the fictional briefing. Your Jarvis list saves on the live page.";
      }
      loadSample().then(function (data) { showBriefing(data, true); }, function (err) {
        document.getElementById("app").textContent = err.message || "Couldn’t load the demo.";
      });
      return;
    }
    if (query.get("enc") === "sample") {
      document.body.classList.add("assistant-page");
      window.AssistantUI.boot();
      return;
    }
    WdGate.open({
      title: "Jarvis",
      kicker: "private",
      onReady: function (ctx) {
        live = true;
        WdApi.setSecret(ctx.secret);
        showBriefing(ctx.briefing, false);
        return load().catch(function (err) {
          status = err.message || "The list isn’t reachable yet.";
          bad = true;
          renderOwn();
        });
      }
    });
  }

  boot();
})();
