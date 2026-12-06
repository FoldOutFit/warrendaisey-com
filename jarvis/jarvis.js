(function () {
  var tasks = [];
  var summary = "Ask for a summary once your list and today’s calendar are in.";
  var status = "";
  var bad = false;
  var editing = null;
  var busy = false;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function when(value) {
    if (!value) return "No due date";
    var date = new Date(value);
    if (isNaN(date.getTime())) return value;
    return date.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function openCount() { return tasks.filter(function (task) { return !task.done; }).length; }
  function render() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    var list = tasks.map(function (task) {
      return '<article class="card task' + (task.done ? " done" : "") + '" data-id="' + esc(task.id) + '">' +
        '<button type="button" class="check" data-act="toggle" aria-label="Check off">' + (task.done ? "✓" : "") + "</button>" +
        "<div><strong>" + esc(task.title) + "</strong><div class=\"due\">" + esc(when(task.due)) + "</div>" +
        (task.notes ? "<p>" + esc(task.notes) + "</p>" : "") + "</div>" +
        '<div class="task-actions"><button type="button" class="text-btn" data-act="edit">Edit</button>' +
        '<button type="button" class="text-btn" data-act="delete">Delete</button></div></article>';
    }).join("") || '<p class="status">Nothing on the list yet.</p>';
    var dueValue = "";
    if (editing && editing.due) {
      var due = new Date(editing.due);
      if (!isNaN(due.getTime())) {
        var pad = function (n) { return (n < 10 ? "0" : "") + n; };
        dueValue = due.getFullYear() + "-" + pad(due.getMonth() + 1) + "-" + pad(due.getDate()) + "T" + pad(due.getHours()) + ":" + pad(due.getMinutes());
      }
    }
    mount.innerHTML =
      '<div class="app"><header class="top"><div><p class="word" style="letter-spacing:.18em;font-size:.78rem;margin:0">JARVIS</p><h1>What needs you</h1></div>' +
      '<button type="button" class="text-btn" id="lock">Lock</button></header>' +
      '<div class="halo" aria-hidden="true"><i></i><i></i><i></i><strong>' + openCount() + " open</strong></div>" +
      '<section class="card summary"><h2>Summary</h2><p>' + esc(summary) + '</p>' +
      '<button type="button" class="btn" id="summarize"' + (busy ? " disabled" : "") + ">Write today’s summary</button></section>" +
      '<div class="switches"><button type="button" class="text-btn" id="push-on">Due reminders on</button>' +
      '<button type="button" class="text-btn" id="push-morning">Morning summary on</button>' +
      '<button type="button" class="text-btn" id="push-off">Notifications off</button></div>' +
      '<p class="status' + (bad ? " bad" : "") + '" id="note">' + esc(status) + "</p>" +
      list +
      '<form class="card composer" id="form"><h2>' + (editing ? "Edit task" : "Add a task") + "</h2>" +
      '<label class="stack"><span>Task</span><input name="title" required maxlength="200" value="' + esc(editing ? editing.title : "") + '"></label>' +
      '<label class="stack"><span>Due</span><input name="due" type="datetime-local" value="' + esc(dueValue) + '"></label>' +
      '<label class="stack"><span>Notes</span><textarea name="notes" maxlength="2000">' + esc(editing ? editing.notes || "" : "") + "</textarea></label>" +
      '<div class="row" style="margin-top:.7rem"><button class="btn" type="submit">' + (editing ? "Save" : "Add") + '</button>' +
      (editing ? '<button type="button" class="text-btn" id="cancel">Cancel</button>' : "") + "</div></form></div>";
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    document.getElementById("summarize").addEventListener("click", summarize);
    document.getElementById("form").addEventListener("submit", save);
    var cancel = document.getElementById("cancel");
    if (cancel) cancel.addEventListener("click", function () { editing = null; render(); });
    mount.querySelectorAll(".task").forEach(function (card) {
      card.addEventListener("click", function (event) {
        var button = event.target.closest("button");
        if (!button) return;
        var task = tasks.filter(function (item) { return item.id === card.dataset.id; })[0];
        if (!task) return;
        if (button.dataset.act === "toggle") { task.done = !task.done; persist(task); }
        else if (button.dataset.act === "edit") { editing = task; render(); }
        else if (button.dataset.act === "delete") remove(task);
      });
    });
    document.getElementById("push-on").addEventListener("click", function () { notify({ due: true }); });
    document.getElementById("push-morning").addEventListener("click", function () { notify({ morning: true, due: true }); });
    document.getElementById("push-off").addEventListener("click", function () {
      window.WdPush.disable("jarvis").then(function () { status = "Notifications are off on this device."; bad = false; render(); });
    });
  }
  function notify(prefs) {
    var note = window.WdPush.readyNote();
    if (note) { status = note; bad = true; render(); return; }
    window.WdPush.toggle("jarvis", prefs).then(function () {
      status = prefs.morning ? "Morning summary and due reminders are on for this device." : "Due reminders are on for this device.";
      bad = false;
      render();
    }, function (err) { status = err.message; bad = true; render(); });
  }
  function persist(task) {
    return WdApi.request("jarvis", "/api/tasks", { method: "PATCH", body: task }).then(load, function (err) {
      status = err.message || "Couldn’t save.";
      bad = true;
      render();
    });
  }
  function remove(task) {
    WdApi.request("jarvis", "/api/tasks", { method: "DELETE", body: { id: task.id } }).then(load, function () {
      status = "Couldn’t delete that."; bad = true; render();
    });
  }
  function save(event) {
    event.preventDefault();
    var data = new FormData(event.target);
    var title = String(data.get("title") || "").trim();
    if (!title) return;
    var dueRaw = String(data.get("due") || "");
    var body = {
      id: editing ? editing.id : "",
      title: title,
      notes: String(data.get("notes") || "").trim(),
      due: dueRaw ? new Date(dueRaw).toISOString() : ""
    };
    var method = editing ? "PATCH" : "POST";
    editing = null;
    WdApi.request("jarvis", "/api/tasks", { method: method, body: body }).then(load, function () {
      status = "The list couldn’t be saved. Deploy wd-jarvis first.";
      bad = true;
      render();
    });
  }
  function load() {
    return WdApi.request("jarvis", "/api/tasks").then(function (res) {
      if (!res.ok) throw new Error((res.json && res.json.error) || "Couldn’t load the list.");
      tasks = Array.isArray(res.json.tasks) ? res.json.tasks : [];
      bad = false;
      render();
    });
  }
  function summarize() {
    busy = true; render();
    var start = new Date(); start.setHours(0, 0, 0, 0);
    var end = new Date(start); end.setDate(end.getDate() + 1);
    WdApi.request("calendar", "/api/events?start=" + encodeURIComponent(start.toISOString()) + "&end=" + encodeURIComponent(end.toISOString())).then(function (cal) {
      var events = cal.ok && cal.json && Array.isArray(cal.json.events) ? cal.json.events : [];
      return WdApi.request("jarvis", "/api/summary", { method: "POST", body: { events: events.slice(0, 20) } });
    }).then(function (res) {
      busy = false;
      summary = (res.json && (res.json.summary || res.json.error)) || "No summary.";
      bad = !res.ok;
      render();
    }, function () {
      busy = false;
      summary = "The summary needs the Jarvis worker.";
      bad = true;
      render();
    });
  }
  function preview() {
    var host = location.hostname;
    return (host === "localhost" || host === "127.0.0.1") && new URLSearchParams(location.search).get("preview") === "1";
  }
  function boot() {
    if (preview()) {
      tasks = [
        { id: "1", title: "Turn in the lab worksheet", due: new Date().toISOString(), notes: "Before six.", done: false },
        { id: "2", title: "Book a study room", due: "", notes: "", done: true }
      ];
      summary = "The lab worksheet is still open. The study room is already checked off. The real list asks for the key, then lives on the worker.";
      render();
      return;
    }
    WdGate.open({
      title: "Jarvis",
      kicker: "private",
      onReady: function (ctx) {
        WdApi.setSecret(ctx.secret);
        return load().catch(function (err) {
          status = err.message || "The list isn’t reachable yet.";
          bad = true;
          render();
        });
      }
    });
  }
  boot();
})();
