(function () {
  var tasks = [];
  var summary = "Ask for a summary once your list and today’s calendar are in.";
  var status = "";
  var bad = false;
  var editing = null;
  var busy = false;
  var live = false;
  var wired = false;
  var listRetry = false;
  var saving = false;

  var VIEWS = {
    "sent-note": { kind: "sent_note", title: "Sent note to" },
    "done": { kind: "done", title: "Done" },
    "snoozed": { kind: "snoozed", title: "Snoozed" }
  };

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

  function openCount() {
    var own = tasks.filter(function (task) { return task && !task.done && !forbidden(task.title) && !forbidden(task.notes); }).length;
    var brief = 0;
    if (window.AssistantBriefing) {
      var counts = window.AssistantBriefing.counts();
      brief = (counts.openTasks || 0) + (counts.openEmails || 0);
    }
    return own + brief;
  }

  function activeHash() {
    var hash = (location.hash || "").replace(/^#/, "");
    return VIEWS[hash] ? hash : "";
  }

  function mainHref() {
    return location.pathname + location.search;
  }

  function toast(message) {
    var note = document.getElementById("app-toast");
    if (!note) return;
    note.hidden = false;
    note.textContent = message;
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(function () {
      note.hidden = true;
      note.textContent = "";
    }, 3400);
  }

  function safeUrl(value) {
    try {
      var url = new URL(value, window.location.origin);
      if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    } catch (e) {}
    return "";
  }

  function briefingLinks() {
    var api = window.AssistantBriefing;
    if (!api) return "";
    var counts = api.counts();
    return '<div class="switches">' +
      '<button type="button" class="text-btn" data-go="sent-note">Sent note to (' + counts.sent + ")</button>" +
      '<button type="button" class="text-btn" data-go="done">Done (' + counts.done + ")</button>" +
      '<button type="button" class="text-btn" data-go="snoozed">Snoozed (' + counts.snoozed + ")</button>" +
      "</div>";
  }

  function actionButton(act, label, disabled) {
    return '<button type="button" class="text-btn" data-act="' + act + '"' + (disabled ? " disabled" : "") + ">" + esc(label) + "</button>";
  }

  function briefingCard(item) {
    var fields = item.fields || {};
    var open = item.view === "open";
    var buttons = "";
    if (!open) buttons += actionButton("reopen", "Move back to open");
    if (item.allow.snooze) buttons += actionButton("snooze", "Snooze to tomorrow");
    if (item.allow.proof) buttons += actionButton("proof", "Proofread", !fields.body);
    if (item.allow.send) buttons += actionButton("send", "Send", !(fields.to && fields.subject && fields.body));
    if (item.allow.copy) buttons += actionButton("copy", "Copy text");
    if (item.allow.note) buttons += actionButton("note", "Send note", !String(fields.note || "").trim());
    var links = "";
    if (item.allow.open && item.links) {
      item.links.forEach(function (link) {
        var href = safeUrl(link && link.url);
        if (href) links += '<button type="button" class="text-btn" data-act="open" data-url="' + esc(href) + '">' + esc(link.label || "Open link") + "</button>";
      });
    }
    var gmail = safeUrl(item.gmail);
    if (gmail) links += '<button type="button" class="text-btn" data-act="open" data-url="' + esc(gmail) + '">Open in Gmail</button>';
    var check = open && item.allow.done
      ? '<button type="button" class="check" data-act="done" aria-label="Mark done"></button>'
      : '<button type="button" class="check" data-act="reopen" aria-label="Move back to open">' + (item.view === "done" ? "✓" : "") + "</button>";
    return '<article class="card task' + (item.view === "done" ? " done" : "") + '" data-brief="1" data-type="' + esc(item.type) + '" data-id="' + esc(item.id) + '">' +
      check +
      "<div><strong>" + esc(item.title) + "</strong>" +
      (item.meta ? '<div class="due">' + esc(item.meta) + "</div>" : "") +
      (item.assistant_status ? '<p class="due">' + esc(item.assistant_status) + "</p>" : "") +
      (item.needs_info ? '<p class="banner">' + esc(item.needs_info) + "</p>" : "") +
      (item.details ? "<p>" + esc(item.details) + "</p>" : "") +
      (item.why ? '<p class="due">' + esc(item.why) + "</p>" : "") +
      (item.proposed ? "<p>" + esc(item.proposed) + "</p>" : "") +
      (item.type === "email"
        ? '<label class="stack"><span>To</span><input class="draft-to" type="text" value="' + esc(fields.to) + '"></label>' +
          '<label class="stack"><span>Cc</span><input class="draft-cc" type="text" value="' + esc(fields.cc) + '"></label>' +
          '<label class="stack"><span>Subject</span><input class="draft-subject" type="text" value="' + esc(fields.subject) + '"></label>' +
          '<label class="stack"><span>Message</span><textarea class="draft-body">' + esc(fields.body) + "</textarea></label>"
        : "") +
      (item.allow.note ? '<label class="stack"><span>Note for my assistant</span><textarea class="note">' + esc(fields.note) + "</textarea></label>" : "") +
      '<div class="row">' + links + buttons + "</div>" +
      '<div class="status card-status" role="status"></div></div>' +
      '<div class="task-actions"></div></article>';
  }

  function briefingList(kind) {
    var api = window.AssistantBriefing;
    if (!api) return "";
    var items = api.list(kind);
    if (!items.length) return activeHash() ? '<p class="status">Nothing in this list.</p>' : "";
    return items.map(briefingCard).join("");
  }

  function ownList() {
    return tasks.filter(function (task) {
      return task && !forbidden(task.title) && !forbidden(task.notes);
    }).map(function (task) {
      return '<article class="card task' + (task.done ? " done" : "") + '" data-own="1" data-id="' + esc(task.id) + '">' +
        '<button type="button" class="check" data-act="toggle" aria-label="Check off">' + (task.done ? "✓" : "") + "</button>" +
        "<div><strong>" + esc(task.title) + "</strong><div class=\"due\">" + esc(when(task.due)) + "</div>" +
        (task.notes ? "<p>" + esc(task.notes) + "</p>" : "") + "</div>" +
        '<div class="task-actions"><button type="button" class="text-btn" data-act="edit">Edit</button>' +
        '<button type="button" class="text-btn" data-act="delete">Delete</button></div></article>';
    }).join("") || '<p class="status">Nothing on the list yet.</p>';
  }

  function dueValue() {
    if (!editing || !editing.due) return "";
    var due = new Date(editing.due);
    if (isNaN(due.getTime())) return "";
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    return due.getFullYear() + "-" + pad(due.getMonth() + 1) + "-" + pad(due.getDate()) + "T" + pad(due.getHours()) + ":" + pad(due.getMinutes());
  }

  function header(title, back) {
    var side = '<div class="row">' +
      (back ? '<button type="button" class="text-btn" id="back">Back</button>' : "") +
      '<button type="button" class="text-btn" id="lock">Lock</button></div>';
    return '<header class="top"><div><p class="word" style="letter-spacing:.18em;font-size:.78rem;margin:0">JARVIS</p><h1>' +
      esc(title) + "</h1></div>" + side + "</header>";
  }

  function summaryBlock() {
    var summaryText = forbidden(summary) ? "Summary hidden." : summary;
    return '<section class="card summary"><h2>Summary</h2><p>' + esc(summaryText) + "</p>" +
      '<button type="button" class="btn" id="summarize"' + (busy || !live ? " disabled" : "") + ">" +
      (busy ? "Writing…" : "Write today’s summary") + "</button></section>" +
      '<div class="switches"><button type="button" class="text-btn" id="push-on">Due reminders on</button>' +
      '<button type="button" class="text-btn" id="push-morning">Morning summary on</button>' +
      '<button type="button" class="text-btn" id="push-off">Notifications off</button></div>' +
      '<p class="status' + (bad ? " bad" : "") + '" id="note" role="' + (bad ? "alert" : "status") + '">' + esc(status) + "</p>" +
      (listRetry ? '<button type="button" class="text-btn" id="retry-status">Retry</button>' : "");
  }

  function composer() {
    return '<form class="card composer" id="form"><h2>' + (editing ? "Edit task" : "Add a task") + "</h2>" +
      '<label class="stack"><span>Task</span><input name="title" type="text" required maxlength="200" value="' + esc(editing ? editing.title : "") + '"></label>' +
      '<label class="stack"><span>Due</span><input name="due" type="datetime-local" value="' + esc(dueValue()) + '"></label>' +
      '<label class="stack"><span>Notes</span><textarea name="notes" maxlength="2000">' + esc(editing ? editing.notes || "" : "") + "</textarea></label>" +
      '<div class="row" style="margin-top:.7rem"><button class="btn" type="submit">' + (editing ? "Save" : "Add") + "</button>" +
      (editing ? '<button type="button" class="text-btn" id="cancel">Cancel</button>' : "") + "</div></form>";
  }

  function render() {
    var mount = document.getElementById("app");
    if (mount) mount.hidden = false;
    var hash = activeHash();
    var body;
    if (hash) {
      var view = VIEWS[hash];
      body = header(view.title, true) + briefingList(view.kind);
    } else {
      body = header("What needs you", false) +
        '<div class="halo" aria-hidden="true"><i></i><i></i><i></i><strong>' + openCount() + " open</strong></div>" +
        summaryBlock() +
        briefingLinks() +
        briefingList("open") +
        ownList() +
        composer();
    }
    mount.innerHTML = '<div class="app">' + body + "</div>";
    var lock = document.getElementById("lock");
    if (lock) lock.addEventListener("click", function () { WdGate.lock(); });
    var back = document.getElementById("back");
    if (back) back.addEventListener("click", function () {
      if (location.hash) location.hash = "";
      else history.back();
    });
    var summarizeBtn = document.getElementById("summarize");
    if (summarizeBtn) summarizeBtn.addEventListener("click", summarize);
    var form = document.getElementById("form");
    if (form) form.addEventListener("submit", save);
    var cancel = document.getElementById("cancel");
    if (cancel) cancel.addEventListener("click", function () { editing = null; render(); });
  }

  function cardFields(card) {
    function val(sel) {
      var node = card.querySelector(sel);
      return node ? node.value : "";
    }
    return {
      note: val(".note"),
      to: val(".draft-to"),
      cc: val(".draft-cc"),
      subject: val(".draft-subject"),
      body: val(".draft-body")
    };
  }

  function setCardStatus(card, message, failed, retryAction) {
    var node = card.querySelector(".card-status");
    if (!node) return;
    node.textContent = message || "";
    node.classList.toggle("bad", !!failed);
    if (failed && retryAction) {
      var retry = document.createElement("button");
      retry.type = "button";
      retry.className = "text-btn retry";
      retry.dataset.act = "retry";
      retry.dataset.retry = retryAction;
      retry.textContent = "Retry";
      node.appendChild(retry);
    }
  }

  function writeClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }

  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      area.remove();
      if (ok) resolve();
      else reject(new Error("copy"));
    });
  }

  function runBriefing(card, action, button) {
    var type = card.dataset.type;
    var id = card.dataset.id;
    var fields = cardFields(card);
    if (action === "retry") action = button && button.dataset.retry;
    if (!action) return;
    if (action === "open") {
      if (button && button.dataset.url) window.open(button.dataset.url, "_blank", "noopener");
      return;
    }
    if (action === "reopen") {
      if (card.dataset.inflight === "1") return;
      window.AssistantBriefing.moveBack(type, id);
      render();
      return;
    }
    if (action === "copy") {
      var text = window.AssistantBriefing.copyText(type, id, fields);
      writeClipboard(text).then(function () { toast("Copied."); }, function () { toast("Couldn’t copy from this browser."); });
      return;
    }
    if (card.dataset.inflight === "1") return;
    if (action === "proof") {
      if (!fields.body.trim()) {
        setCardStatus(card, "Write a draft first, then proofread it.", true, "");
        return;
      }
      card.dataset.inflight = "1";
      setCardStatus(card, "Proofreading…", false);
      window.AssistantBriefing.proof(fields).then(function (text) {
        card.dataset.inflight = "0";
        if (!text) {
          setCardStatus(card, "Proofread didn’t come back. The free assistant allows about one reply a minute.", true, "proof");
          return;
        }
        var body = card.querySelector(".draft-body");
        if (body) body.value = text;
        window.AssistantBriefing.remember(type, id, cardFields(card));
        setCardStatus(card, "Proofread finished. Read it before you send.", false);
      }, function () {
        card.dataset.inflight = "0";
        setCardStatus(card, "Proofread didn’t come back. The free assistant allows about one reply a minute.", true, "proof");
      });
      return;
    }
    card.dataset.inflight = "1";
    setCardStatus(card, "Sending to your assistant…", false);
    window.AssistantBriefing.act(action, type, id, fields).then(function (result) {
      card.dataset.inflight = "0";
      toast(result.message);
      render();
    }, function (err) {
      card.dataset.inflight = "0";
      var quiet = err && err.code === "no-endpoint";
      setCardStatus(card, window.AssistantBriefing.failure(err), true, quiet ? "" : action);
    });
  }

  function onClick(event) {
    var go = event.target.closest("[data-go]");
    if (go && document.getElementById("app").contains(go)) {
      location.hash = go.dataset.go;
      return;
    }
    var button = event.target.closest("button");
    if (!button || !document.getElementById("app").contains(button)) return;
    var brief = button.closest("[data-brief]");
    if (brief) {
      runBriefing(brief, button.dataset.act, button);
      return;
    }
    var own = button.closest("[data-own]");
    if (!own) return;
    var task = tasks.filter(function (item) { return item.id === own.dataset.id; })[0];
    if (!task) return;
    if (button.dataset.act === "toggle") toggleTask(task);
    else if (button.dataset.act === "edit") { editing = task; render(); }
    else if (button.dataset.act === "delete") remove(task);
  }

  function onInput(event) {
    var card = event.target.closest("[data-brief]");
    if (!card) return;
    var fields = cardFields(card);
    window.AssistantBriefing.remember(card.dataset.type, card.dataset.id, fields);
    var note = card.querySelector('[data-act="note"]');
    if (note) note.disabled = !fields.note.trim();
    var send = card.querySelector('[data-act="send"]');
    if (send) send.disabled = !(fields.to.trim() && fields.subject.trim() && fields.body.trim());
    var proof = card.querySelector('[data-act="proof"]');
    if (proof) proof.disabled = !fields.body.trim();
  }

  function wire() {
    if (wired) return;
    wired = true;
    var mount = document.getElementById("app");
    mount.addEventListener("click", onClick);
    mount.addEventListener("input", onInput);
    window.addEventListener("hashchange", function () {
      render();
      window.scrollTo(0, 0);
    });
    window.addEventListener("popstate", function () {
      render();
    });
  }

  function notify(prefs) {
    var note = window.WdPush.readyNote();
    if (note) { failList(note, false); return; }
    status = "Asking this browser for notification permission…";
    bad = false;
    listRetry = false;
    render();
    var timer = window.setTimeout(function () {
      failList("The browser didn’t answer the notification prompt. Try again.", false);
    }, 20000);
    window.WdPush.toggle("jarvis", prefs).then(function () {
      window.clearTimeout(timer);
      status = prefs.morning ? "Morning summary and due reminders are on for this device." : "Due reminders are on for this device.";
      bad = false;
      render();
    }, function (err) {
      window.clearTimeout(timer);
      failList((err && err.message) || "Notifications couldn’t be turned on.", false);
    });
  }

  function failList(message, offerRetry) {
    status = message;
    bad = true;
    listRetry = offerRetry !== false;
    render();
  }

  function persist(task, rollback) {
    return WdApi.request("jarvis", "/api/tasks", { method: "PATCH", body: task }).then(function (res) {
      if (!res.ok) {
        if (rollback) rollback();
        failList((res.json && res.json.error) || "Couldn’t save that. Try again.");
        return;
      }
      return load().catch(function (err) {
        failList("Saved, but the list didn’t reload. " + (err.message || "Try again."));
      });
    }, function (err) {
      if (rollback) rollback();
      failList((err && err.message) || "Couldn’t reach Jarvis. Try again.");
    });
  }

  function toggleTask(task) {
    var previous = !!task.done;
    task.done = !previous;
    render();
    persist(task, function () { task.done = previous; });
  }

  function remove(task) {
    WdApi.request("jarvis", "/api/tasks", { method: "DELETE", body: { id: task.id } }).then(function (res) {
      if (!res.ok) throw new Error((res.json && res.json.error) || "Couldn’t delete that.");
      return load();
    }).catch(function (err) {
      failList(err.message || "Couldn’t delete that. Try again.");
    });
  }

  function save(event) {
    event.preventDefault();
    var data = new FormData(event.target);
    var title = String(data.get("title") || "").trim();
    var notes = String(data.get("notes") || "").trim();
    if (!title) return;
    if (forbidden(title) || forbidden(notes)) {
      failList("That isn’t saved in Jarvis.", false);
      return;
    }
    if (!live) {
      failList("Your list saves after Jarvis is unlocked on the live page.", false);
      return;
    }
    if (saving) return;
    var dueRaw = String(data.get("due") || "");
    var body = {
      id: editing ? editing.id : "",
      title: title,
      notes: notes,
      due: dueRaw ? new Date(dueRaw).toISOString() : ""
    };
    var method = editing ? "PATCH" : "POST";
    var snapshot = editing;
    saving = true;
    WdApi.request("jarvis", "/api/tasks", { method: method, body: body }).then(function (res) {
      if (!res.ok) throw new Error((res.json && res.json.error) || "The list couldn’t be saved.");
      editing = null;
      saving = false;
      return load();
    }).catch(function (err) {
      saving = false;
      editing = snapshot;
      failList((err && err.message) || "The list couldn’t be saved. Try again.");
    });
  }

  function load() {
    return WdApi.request("jarvis", "/api/tasks").then(function (res) {
      if (!res.ok) throw new Error((res.json && res.json.error) || "Couldn’t load the list.");
      tasks = (Array.isArray(res.json.tasks) ? res.json.tasks : []).filter(function (task) { return task && task.id; });
      bad = false;
      listRetry = false;
      status = "";
      render();
    });
  }

  function summarize() {
    if (!live) return;
    busy = true;
    render();
    var start = new Date();
    start.setHours(0, 0, 0, 0);
    var end = new Date(start);
    end.setDate(end.getDate() + 1);
    WdApi.request("calendar", "/api/events?start=" + encodeURIComponent(start.toISOString()) + "&end=" + encodeURIComponent(end.toISOString())).then(function (cal) {
      if (!cal.ok) {
        status = (cal.json && cal.json.error) || "Today’s calendar didn’t load. The summary can still use your list.";
        bad = true;
      }
      var events = cal.ok && cal.json && Array.isArray(cal.json.events) ? cal.json.events : [];
      return WdApi.request("jarvis", "/api/summary", { method: "POST", body: { events: events.slice(0, 20) } });
    }).then(function (res) {
      busy = false;
      if (!res || !res.ok) {
        summary = (res && res.json && res.json.error) || "The summary didn’t come back.";
        bad = true;
        render();
        return;
      }
      summary = (res.json && res.json.summary) || "No summary.";
      if (!bad) status = "";
      render();
    }, function () {
      busy = false;
      summary = "The summary didn’t come back.";
      status = "Couldn’t reach Jarvis. Try the summary again.";
      bad = true;
      render();
    });
  }

  function params() { return new URLSearchParams(location.search); }

  function preview() {
    var host = location.hostname;
    return (host === "localhost" || host === "127.0.0.1") && params().get("preview") === "1";
  }

  function show(data) {
    try {
      window.AssistantBriefing.adopt(data);
    } catch (err) {
      showBootError((err && err.message) || "This briefing couldn’t be opened.");
      return false;
    }
    wire();
    render();
    return true;
  }

  function loadSample() {
    return fetch("/assistant/sample.json?v=" + Date.now(), { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("Couldn’t load the demo.");
      return res.json();
    });
  }

  function unlockSample(file) {
    var mount = document.getElementById("app");
    mount.hidden = false;
    mount.innerHTML =
      '<section id="gate" class="gate" aria-label="Unlock">' +
      '<div class="gate-card"><p class="gate-kicker">private</p><h1>Jarvis</h1>' +
      '<p class="gate-status" id="gate-status" role="status">Sample briefing. The test passphrase is demo.</p>' +
      '<p class="gate-err" id="gate-err" role="alert" hidden></p>' +
      '<form id="unlock"><div class="field"><label class="file-pick" for="key-file"><span>On iPhone, pick it from Files, On My iPhone</span><strong>Choose key file</strong>' +
      '<input id="key-file" class="key-file" type="file" accept="*/*"></label></div>' +
      '<p class="gate-or">or type it</p>' +
      '<div class="field"><label for="passphrase"><span>Passphrase</span></label>' +
      '<div class="pass-row"><input id="passphrase" name="password" type="password" autocomplete="current-password" required>' +
      '<button type="button" class="text-btn" id="toggle-pass">Show</button></div></div>' +
      '<button class="btn unlock" type="submit">Unlock</button></form></div></section>';
    function tryPass(passphrase) {
      window.AssistantCrypto.unlock(file, passphrase).then(function (result) {
        show(result.data);
      }, function (err) {
        var node = document.getElementById("gate-err");
        node.hidden = false;
        node.textContent = (err && err.message) || "That passphrase did not unlock this briefing.";
      });
    }
    document.getElementById("unlock").addEventListener("submit", function (event) {
      event.preventDefault();
      tryPass(document.getElementById("passphrase").value.trim());
    });
    document.getElementById("toggle-pass").addEventListener("click", function () {
      var input = document.getElementById("passphrase");
      var showText = input.type === "password";
      input.type = showText ? "text" : "password";
      this.textContent = showText ? "Hide" : "Show";
    });
    document.getElementById("key-file").addEventListener("change", function () {
      var input = this;
      var chosen = input.files && input.files[0];
      if (!chosen) return;
      var reader = new FileReader();
      reader.onload = function () {
        input.value = "";
        tryPass(String(reader.result || "").trim());
      };
      reader.onerror = function () {
        var node = document.getElementById("gate-err");
        if (!node) return;
        node.hidden = false;
        node.textContent = "That key file couldn’t be read. Try another file.";
      };
      reader.readAsText(chosen, "UTF-8");
    });
  }

  function showBootError(message) {
    var mount = document.getElementById("app");
    mount.hidden = false;
    mount.innerHTML = '<div class="app"><header class="top"><div><p class="word" style="letter-spacing:.18em;font-size:.78rem;margin:0">JARVIS</p><h1>Jarvis</h1></div></header>' +
      '<p class="status bad">' + esc(message) + '</p><button type="button" class="btn" id="boot-retry">Retry</button></div>';
    document.getElementById("boot-retry").addEventListener("click", function () { location.reload(); });
  }

  function boot() {
    var query = params();
    if (preview() && query.get("demo") !== "1") {
      tasks = [
        { id: "1", title: "Turn in the lab worksheet", due: new Date().toISOString(), notes: "Before six.", done: false },
        { id: "2", title: "Book a study room", due: "", notes: "", done: true }
      ];
      summary = "The lab worksheet is still open. The study room is already checked off. The real list asks for the key, then lives on the worker.";
      wire();
      render();
      return;
    }
    if (query.get("demo") === "1" || preview()) {
      loadSample().then(show, function () {
        showBootError("Couldn’t load the demo. Check your connection and try again.");
      });
      return;
    }
    if (query.get("enc") === "sample") {
      fetch("/assistant/sample.enc.json?v=" + Date.now(), { cache: "no-store" }).then(function (res) {
        if (!res.ok) throw new Error("Couldn’t load the sample.");
        return res.json();
      }).then(unlockSample, function () {
        showBootError("Couldn’t load the sample. Check your connection and try again.");
      });
      return;
    }
    WdGate.open({
      title: "Jarvis",
      kicker: "private",
      onReady: function (ctx) {
        live = true;
        WdApi.setSecret(ctx.secret);
        if (show(ctx.briefing) === false) return;
        return load().catch(function (err) {
          failList(err.message || "The list isn’t reachable yet. Try again.");
        });
      }
    });
  }

  document.getElementById("app").addEventListener("click", function (event) {
    if (event.target.closest("#retry-status")) {
      listRetry = false;
      status = "Loading your list…";
      bad = false;
      render();
      load().catch(function (err) { failList(err.message || "The list isn’t reachable yet. Try again."); });
      return;
    }
    var button = event.target.closest("#push-on, #push-morning, #push-off");
    if (!button) return;
    if (button.id === "push-on") notify({ due: true });
    else if (button.id === "push-morning") notify({ morning: true, due: true });
    else notifyReset();
  });

  function notifyReset() {
    window.WdPush.disable("jarvis").then(function () {
      status = "Notifications are off on this device.";
      bad = false;
      render();
    }, function (err) {
      failList((err && err.message) || "Notifications couldn’t be turned off. Try again.");
    });
  }

  boot();
})();
