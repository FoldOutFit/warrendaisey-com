(function () {
  var PROOF_SYSTEM = [
    "You proofread email replies for Warren Daisey, a college junior.",
    "He wrote the draft in his own voice. Return only the revised email body.",
    "Fix grammar, clarity, and tone. Keep his meaning and level of formality.",
    "Do not add a subject line, labels, quotes, or commentary.",
    "Do not invent facts, dates, or promises that are not in the draft.",
    "Plain sentences only. No markdown."
  ].join(" ");
  var RANK = { high: 0, medium: 1, low: 2 };
  var briefing = null;
  var store = { tasks: {}, emails: {} };
  var filters = { tasks: "open", emails: "open" };
  var section = "tasks";
  var proofBusy = false;
  var toastTimer = 0;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(date) { return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()); }
  function todayLocal() { return ymd(new Date()); }
  function tomorrowLocal() { var date = new Date(); date.setDate(date.getDate() + 1); return ymd(date); }
  function clientTime() {
    var date = new Date();
    var off = -date.getTimezoneOffset();
    var sign = off >= 0 ? "+" : "-";
    var abs = Math.abs(off);
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
      "T" + pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds()) +
      sign + pad(Math.floor(abs / 60)) + ":" + pad(abs % 60);
  }
  function parseTime(value) {
    if (typeof value !== "string" || !value) return null;
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    var date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }
  function formatWhen(value) {
    var date = parseTime(value);
    if (!date) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function formatDay(value) {
    var date = parseTime(value);
    return date ? date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : value;
  }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function safeUrl(value) {
    try {
      var url = new URL(value, location.origin);
      if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    } catch (e) {}
    return "";
  }
  function storageKey(date) { return "wd-assistant:v1:" + date; }
  function loadStore(date) {
    try {
      var parsed = JSON.parse(localStorage.getItem(storageKey(date)) || "{}");
      return {
        tasks: parsed && parsed.tasks && typeof parsed.tasks === "object" ? parsed.tasks : {},
        emails: parsed && parsed.emails && typeof parsed.emails === "object" ? parsed.emails : {}
      };
    } catch (e) { return { tasks: {}, emails: {} }; }
  }
  function saveStore() {
    try { localStorage.setItem(storageKey(briefing.date), JSON.stringify(store)); }
    catch (e) { toast("This browser blocked saving the draft on this device."); }
  }
  function bucket(type) { return type === "email" ? store.emails : store.tasks; }
  function record(type, id) {
    var box = bucket(type);
    if (!box[id] || typeof box[id] !== "object") box[id] = {};
    return box[id];
  }
  function classify(type, id) {
    var rec = bucket(type)[id];
    if (!rec) return "open";
    if (rec.status === "done" || rec.status === "sent") return "done";
    if (rec.status === "snoozed" && rec.snooze_until && rec.snooze_until > todayLocal()) return "snoozed";
    return "open";
  }
  function allows(item, name) {
    if (!item.actions || !item.actions.length) return true;
    return item.actions.indexOf(name) !== -1;
  }
  function takeItems(list, kind) {
    var seen = Object.create(null);
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (item) {
      var ok = item && typeof item === "object" && typeof item.id === "string" && item.id.trim();
      if (kind === "task") ok = ok && typeof item.title === "string" && item.title.trim();
      if (!ok || seen[item.id]) return;
      seen[item.id] = true;
      out.push(item);
    });
    return out;
  }
  function normalize(data) {
    var config = data.config && typeof data.config === "object" ? data.config : {};
    var tasks = takeItems(data.tasks, "task");
    tasks.sort(function (a, b) {
      var ar = Object.prototype.hasOwnProperty.call(RANK, a.priority) ? RANK[a.priority] : 3;
      var br = Object.prototype.hasOwnProperty.call(RANK, b.priority) ? RANK[b.priority] : 3;
      if (ar !== br) return ar - br;
      return String(a.due || "9999").localeCompare(String(b.due || "9999"));
    });
    return {
      generated_at: typeof data.generated_at === "string" ? data.generated_at : "",
      date: data.date,
      config: {
        action_webhook_url: typeof config.action_webhook_url === "string" ? config.action_webhook_url : "",
        action_webhook_key: typeof config.action_webhook_key === "string" ? config.action_webhook_key : "",
        action_webhook_header: typeof config.action_webhook_header === "string" ? config.action_webhook_header : ""
      },
      tasks: tasks,
      emails: takeItems(data.emails, "email")
    };
  }
  function toast(message) {
    var el = document.getElementById("app-toast");
    if (!el) return;
    el.hidden = false;
    el.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3400);
  }
  function findItem(type, id) {
    var list = type === "email" ? briefing.emails : briefing.tasks;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function fieldValue(card, className) {
    var node = card.querySelector("." + className);
    return node ? node.value : "";
  }
  function readFields(card) {
    return {
      to: fieldValue(card, "draft-to"),
      cc: fieldValue(card, "draft-cc"),
      subject: fieldValue(card, "draft-subject"),
      body: fieldValue(card, "draft-body"),
      note: fieldValue(card, "note")
    };
  }
  function valueOf(rec, key, fallback) {
    if (rec && typeof rec[key] === "string") return rec[key];
    return fallback || "";
  }
  function openCount(type) {
    var list = type === "email" ? briefing.emails : briefing.tasks;
    return list.filter(function (item) { return classify(type === "email" ? "email" : "task", item.id) === "open"; }).length;
  }
  function visible(type, item) {
    var mode = filters[type === "email" ? "emails" : "tasks"];
    var state = classify(type, item.id);
    return mode === "all" || state === mode;
  }
  function input(className, value, multiline) {
    if (multiline) return '<textarea class="' + className + '" rows="6">' + esc(value) + "</textarea>";
    return '<input class="' + className + '" type="text" autocomplete="off" value="' + esc(value) + '">';
  }
  function taskCard(item) {
    if (!visible("task", item)) return "";
    var rec = bucket("tasks")[item.id];
    var due = formatWhen(item.due);
    var state = classify("task", item.id);
    var links = "";
    if (allows(item, "open") && Array.isArray(item.links)) {
      links = item.links.map(function (link) {
        var href = link && safeUrl(link.url);
        return href ? '<a class="text-btn" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(link.label || "Open link") + "</a>" : "";
      }).join("");
    }
    var buttons = "";
    if (allows(item, "done")) buttons += '<button type="button" data-action="done">Mark done</button>';
    if (allows(item, "snooze")) buttons += '<button type="button" data-action="snooze">Snooze to tomorrow</button>';
    if (allows(item, "copy")) buttons += '<button type="button" data-action="copy">Copy text</button>';
    if (allows(item, "note")) buttons += '<button type="button" data-action="note">Send note</button>';
    return '<article class="panel" data-type="task" data-id="' + esc(item.id) + '">' +
      (item.priority ? '<span class="pill ' + esc(item.priority) + '">' + esc(item.priority) + "</span>" : "") +
      (state !== "open" ? '<span class="pill">' + esc(state) + "</span>" : "") +
      "<h2>" + esc(item.title) + "</h2>" +
      '<p class="meta">' + esc([item.source, due ? "Due " + due : ""].filter(Boolean).join(" · ")) + "</p>" +
      (item.details ? "<p>" + esc(item.details) + "</p>" : "") +
      (item.proposed_solution ? '<div class="callout"><p class="kicker">Proposed solution</p><p>' + esc(item.proposed_solution) + "</p></div>" : "") +
      (links ? '<div class="links">' + links + "</div>" : "") +
      '<label class="field"><span>Note for my assistant</span>' + input("note", rec && rec.note || "", true) + "</label>" +
      '<div class="actions">' + buttons + '</div><p class="action-status" role="status"></p></article>';
  }
  function emailCard(item) {
    if (!visible("email", item)) return "";
    var rec = bucket("email")[item.id];
    var gmail = safeUrl(item.gmail_url);
    var state = classify("email", item.id);
    return '<article class="panel" data-type="email" data-id="' + esc(item.id) + '">' +
      (item.account ? '<span class="pill">' + esc(item.account) + "</span>" : "") +
      (state !== "open" ? '<span class="pill">' + esc(state === "done" && rec && rec.status === "sent" ? "sent" : state) + "</span>" : "") +
      "<h2>" + esc(item.subject || "(no subject)") + "</h2>" +
      '<p class="meta">' + esc((item.from_name || item.from_email || "Unknown sender") + (item.from_email ? " · " + item.from_email : "")) + "</p>" +
      (item.snippet ? "<p>" + esc(item.snippet) + "</p>" : "") +
      (item.why_it_needs_reply ? '<div class="callout"><p class="kicker">Why it needs a reply</p><p>' + esc(item.why_it_needs_reply) + "</p></div>" : "") +
      '<div class="callout"><p class="kicker">Draft reply</p></div>' +
      '<label class="field"><span>To</span>' + input("draft-to", valueOf(rec, "to", item.draft_to), false) + "</label>" +
      '<label class="field"><span>Cc</span>' + input("draft-cc", valueOf(rec, "cc", item.draft_cc), false) + "</label>" +
      '<label class="field"><span>Subject</span>' + input("draft-subject", valueOf(rec, "subject", item.draft_subject), false) + "</label>" +
      '<label class="field"><span>Message</span>' + input("draft-body", valueOf(rec, "body", item.draft_body), true) + "</label>" +
      '<p class="undo-row" hidden><button type="button" data-action="undo">Undo proofread</button></p>' +
      '<label class="field"><span>Note for my assistant</span>' + input("note", rec && rec.note || "", true) + "</label>" +
      '<div class="actions">' +
      '<button type="button" data-action="proof">Proofread</button>' +
      '<button type="button" data-action="send">Send</button>' +
      (gmail ? '<a class="text-btn" href="' + esc(gmail) + '" target="_blank" rel="noopener noreferrer">Open in Gmail</a>' : "") +
      '<button type="button" data-action="done">Mark done</button>' +
      '<button type="button" data-action="snooze">Snooze to tomorrow</button>' +
      '<button type="button" data-action="copy">Copy text</button>' +
      '<button type="button" data-action="note">Send note</button></div>' +
      '<p class="action-status" role="status"></p></article>';
  }
  function render() {
    var mount = document.getElementById("app");
    mount.hidden = false;
    var tasksOpen = openCount("task");
    var mailOpen = openCount("email");
    var list = section === "emails" ? briefing.emails : briefing.tasks;
    var cards = list.map(section === "emails" ? emailCard : taskCard).join("");
    var modes = ["open", "done", "snoozed", "all"].map(function (mode) {
      var label = mode.charAt(0).toUpperCase() + mode.slice(1);
      var on = filters[section] === mode;
      return '<button type="button" data-filter="' + mode + '" aria-pressed="' + (on ? "true" : "false") + '">' + label + "</button>";
    }).join("");
    var prepared = formatDay(briefing.date);
    mount.innerHTML =
      '<div class="app"><header class="hud-top"><div><p class="word">JARVIS</p><p class="readout">' + esc(prepared) + " · " +
      tasksOpen + " tasks · " + mailOpen + ' mail</p></div><button type="button" class="lock" id="lock">Lock</button></header>' +
      '<div class="rings" aria-hidden="true"><div class="ring"></div><div class="ring b"></div><div class="ring c"></div>' +
      '<div class="core"><strong>' + (tasksOpen + mailOpen) + "</strong><span>open</span></div></div>" +
      '<div class="seg" role="tablist">' +
      '<button type="button" data-section="tasks" aria-pressed="' + (section === "tasks" ? "true" : "false") + '">Tasks</button>' +
      '<button type="button" data-section="emails" aria-pressed="' + (section === "emails" ? "true" : "false") + '">Mail</button></div>' +
      '<div class="filters" role="group">' + modes + "</div>" +
      (cards || '<p class="fine">Nothing in this view.</p>') +
      '<p class="fine">Same briefing as the daily assistant. Send still goes to your assistant, who mails it.</p></div>';
    document.getElementById("lock").addEventListener("click", function () { WdGate.lock(); });
    mount.querySelectorAll("[data-section]").forEach(function (node) {
      node.addEventListener("click", function () { section = node.dataset.section; render(); });
    });
    mount.querySelectorAll("[data-filter]").forEach(function (node) {
      node.addEventListener("click", function () { filters[section] = node.dataset.filter; render(); });
    });
    mount.querySelectorAll(".panel").forEach(function (card) {
      card.addEventListener("input", function () { saveFields(card); });
      card.addEventListener("click", function (event) {
        var button = event.target.closest("button");
        if (!button || !card.contains(button)) return;
        var action = button.dataset.action;
        if (!action) return;
        if (action === "copy") copyCard(card);
        else if (action === "proof") proofread(card);
        else if (action === "undo") undoProof(card);
        else runAction(card, action);
      });
    });
  }
  function saveFields(card) {
    var type = card.dataset.type;
    var rec = record(type, card.dataset.id);
    var fields = readFields(card);
    rec.note = fields.note;
    if (type === "email") {
      rec.to = fields.to;
      rec.cc = fields.cc;
      rec.subject = fields.subject;
      rec.body = fields.body;
    }
    saveStore();
  }
  function setStatus(card, state, message) {
    var node = card.querySelector(".action-status");
    node.dataset.state = state;
    node.textContent = message;
  }
  function payload(action, card) {
    var type = card.dataset.type;
    var item = findItem(type, card.dataset.id);
    var fields = readFields(card);
    return {
      action: action,
      item_type: type === "email" ? "email" : "task",
      item_id: item.id,
      thread_id: item.thread_id || "",
      account: item.account || "",
      to: type === "email" ? fields.to : "",
      cc: type === "email" ? fields.cc : "",
      subject: type === "email" ? fields.subject : "",
      body: type === "email" ? fields.body : "",
      note: fields.note || "",
      client_time: clientTime()
    };
  }
  function statusCopy(action) {
    if (action === "send") return "Sent to your assistant.";
    if (action === "done") return "Marked done and sent to your assistant.";
    if (action === "snooze") return "Snoozed until tomorrow and sent to your assistant.";
    if (action === "note") return "Note sent to your assistant.";
    return "Sent to your assistant.";
  }
  function runAction(card, action) {
    if (card.dataset.inflight === "1") return;
    var type = card.dataset.type;
    var item = findItem(type, card.dataset.id);
    var fields = readFields(card);
    if (action === "send" && (!fields.to.trim() || !fields.subject.trim() || !fields.body.trim())) {
      setStatus(card, "failed", "Add a recipient, subject, and message before sending.");
      return;
    }
    if (action === "note" && !fields.note.trim()) {
      setStatus(card, "failed", "Write a note first.");
      return;
    }
    card.dataset.inflight = "1";
    setStatus(card, "sending", "Sending to your assistant…");
    window.AssistantActions.postAction(briefing.config, payload(action, card)).then(function () {
      var rec = record(type, item.id);
      if (action === "send") rec.status = "sent";
      else if (action === "done") rec.status = "done";
      else if (action === "snooze") { rec.status = "snoozed"; rec.snooze_until = tomorrowLocal(); }
      saveStore();
      card.dataset.inflight = "0";
      toast(statusCopy(action));
      render();
    }, function (err) {
      card.dataset.inflight = "0";
      setStatus(card, "failed", err && err.code === "no-endpoint" ? "This briefing has no action endpoint yet." : "Couldn’t reach your assistant.");
    });
  }
  function copyCard(card) {
    var type = card.dataset.type;
    var item = findItem(type, card.dataset.id);
    var fields = readFields(card);
    var lines = ["To: " + fields.to];
    if (fields.cc.trim()) lines.push("Cc: " + fields.cc);
    lines.push("Subject: " + fields.subject, "", fields.body);
    var text = type === "email"
      ? lines.join("\n")
      : [item.title, item.details, item.proposed_solution].filter(Boolean).join("\n\n");
    var write = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject();
    write.then(function () { toast("Copied."); }, function () { toast("Couldn’t copy from this browser."); });
  }
  function proofread(card) {
    if (proofBusy) return;
    var fields = readFields(card);
    if (!fields.body.trim()) {
      setStatus(card, "failed", "Write a draft first, then proofread it.");
      return;
    }
    proofBusy = true;
    setStatus(card, "sending", "Proofreading…");
    window.AssistantAI.complete([
      { role: "system", content: PROOF_SYSTEM },
      { role: "user", content: ["Revise only the email body.", "To: " + fields.to, "Cc: " + fields.cc, "Subject: " + fields.subject, "", fields.body].join("\n").slice(0, 6000) }
    ], { onWait: function (text) { setStatus(card, "sending", text || "Proofreading…"); } }).then(function (text) {
      proofBusy = false;
      var cleaned = String(text || "").trim().replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/, "").trim();
      if (cleaned.charAt(0) === '"' && cleaned.charAt(cleaned.length - 1) === '"') cleaned = cleaned.slice(1, -1).trim();
      if (!cleaned) {
        setStatus(card, "failed", "Proofread didn’t come back. The free assistant allows about one reply a minute. Try again shortly.");
        return;
      }
      var body = card.querySelector(".draft-body");
      var undo = card.querySelector(".undo-row");
      undo.hidden = false;
      undo.dataset.previous = body.value;
      body.value = cleaned;
      saveFields(card);
      setStatus(card, "sent", "Proofread finished. Read it before you send.");
    }, function () {
      proofBusy = false;
      setStatus(card, "failed", "Proofread didn’t come back. The free assistant allows about one reply a minute. Try again shortly.");
    });
  }
  function undoProof(card) {
    var undo = card.querySelector(".undo-row");
    var body = card.querySelector(".draft-body");
    if (!undo || undo.hidden || !body) return;
    body.value = undo.dataset.previous || "";
    undo.hidden = true;
    saveFields(card);
    setStatus(card, "sent", "Restored the draft from before proofread.");
  }
  function start(data) {
    briefing = normalize(data);
    store = loadStore(briefing.date);
    render();
  }
  function preview() {
    var host = location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return false;
    return new URLSearchParams(location.search).get("preview") === "1";
  }
  function boot() {
    if (preview()) {
      fetch("/assistant/sample.json").then(function (res) { return res.json(); }).then(start);
      return;
    }
    WdGate.open({
      title: "Jarvis",
      kicker: "private",
      theme: "hud",
      onReady: function (ctx) { start(ctx.briefing); }
    });
  }
  boot();
})();
