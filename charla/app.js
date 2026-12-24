/* Charla — client-side Spanish practice for /charla/. Progress lives in localStorage. */
(function () {
  "use strict";

  var STORE_KEY = "charla-progress-v1";
  var ACCENTS = ["á", "é", "í", "ó", "ú", "ü", "ñ", "¿", "¡"];
  var content = window.CharlaContent;
  var grader = window.CharlaEvaluate;
  var app = document.getElementById("app");
  var tabs = document.querySelectorAll(".charla-tabs button");
  var modal = document.getElementById("confirm");
  var state = {
    view: "home",
    showEnglish: true,
    conversationId: null,
    turnIndex: 0,
    convoDraft: "",
    convoFeedback: null,
    convoReady: false,
    sentenceIndex: 0,
    sentenceDraft: "",
    sentenceFeedback: null,
    madridCat: "all",
    quizOn: false,
    quizIndex: 0,
    quizDraft: "",
    quizFeedback: null,
    quizRevealed: false
  };

  function emptyProgress() {
    return {
      conversations: {},
      sentences: { attempted: 0, correct: 0, seen: {} },
      madrid: { checked: {}, quizCorrect: 0, quizAttempted: 0 }
    };
  }

  function loadProgress() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return emptyProgress();
      var data = JSON.parse(raw);
      var base = emptyProgress();
      base.conversations = data.conversations || {};
      base.sentences = data.sentences || base.sentences;
      base.sentences.seen = base.sentences.seen || {};
      base.madrid = data.madrid || base.madrid;
      base.madrid.checked = base.madrid.checked || {};
      return base;
    } catch (err) {
      return emptyProgress();
    }
  }

  function saveProgress(progress) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (err) {}
  }

  var progress = loadProgress();

  function conversationById(id) {
    return content.conversations.filter(function (c) { return c.id === id; })[0];
  }

  function userTurns(convo) {
    return convo.turns.filter(function (t) { return t.role === "user"; });
  }

  function completedTurns(convo) {
    var rec = progress.conversations[convo.id] || { done: 0 };
    return rec.done || 0;
  }

  function convoStats() {
    var total = 0, done = 0, finished = 0;
    content.conversations.forEach(function (c) {
      var need = userTurns(c).length;
      var got = Math.min(completedTurns(c), need);
      total += need;
      done += got;
      if (got >= need) finished += 1;
    });
    return { total: total, done: done, finished: finished, count: content.conversations.length };
  }

  function madridList() {
    if (state.madridCat === "all") return content.madrid.slice();
    return content.madrid.filter(function (p) { return p.cat === state.madridCat; });
  }

  function escapeHtml(text) {
    return String(text || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function setView(view) {
    state.view = view;
    tabs.forEach(function (btn) {
      if (btn.getAttribute("data-view") === view || (view === "play" && btn.getAttribute("data-view") === "conversations")) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
    });
    render();
  }

  function insertAtCursor(field, text) {
    if (!field) return;
    var start = field.selectionStart || 0;
    var end = field.selectionEnd || 0;
    var value = field.value;
    field.value = value.slice(0, start) + text + value.slice(end);
    var pos = start + text.length;
    field.focus();
    field.setSelectionRange(pos, pos);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function accentBar(targetId) {
    return '<div class="accents" role="group" aria-label="Spanish accent helper">' +
      ACCENTS.map(function (ch) {
        return '<button type="button" data-insert="' + ch + '" data-target="' + targetId + '">' + ch + "</button>";
      }).join("") + "</div>";
  }

  function wordBank(words, targetId) {
    if (!words || !words.length) return "";
    return '<div class="bank" aria-label="Word bank">' + words.map(function (w) {
      return '<button type="button" data-word="' + escapeHtml(w) + '" data-target="' + targetId + '">' + escapeHtml(w) + "</button>";
    }).join("") + "</div>";
  }

  function feedbackHtml(result) {
    if (!result) return "";
    var cls = result.ok ? (result.status === "accents" ? "note" : "ok") : "bad";
    var reasons = (result.reasons && result.reasons.length ? result.reasons : [result.explanation]).filter(Boolean);
    return '<div class="feedback ' + cls + '" role="status">' +
      "<h3>" + escapeHtml(result.title) + "</h3>" +
      "<ul>" + reasons.map(function (r) { return "<li>" + escapeHtml(r) + "</li>"; }).join("") + "</ul>" +
      (result.ok ? "" : '<p class="expected">A natural version: ' + escapeHtml(result.expected) + "</p>") +
      "</div>";
  }

  function renderHome() {
    var c = convoStats();
    var s = progress.sentences;
    var mChecked = Object.keys(progress.madrid.checked).length;
    var mTotal = content.madrid.length;
    app.innerHTML =
      '<section class="panel">' +
        '<p class="kicker">Your progress</p>' +
        "<h2>Welcome back to <em>Charla</em></h2>" +
        '<p class="muted">Practice stays in this browser. Pick up a conversation, build sentences, or drill Madrid phrases.</p>' +
        '<div class="progress-grid">' +
          '<article class="stat-card"><b>' + c.done + "/" + c.total + "</b><span>Conversation turns</span><div class=\"meter\"><i style=\"width:" + pct(c.done, c.total) + '%"></i></div></article>' +
          '<article class="stat-card"><b>' + (s.correct || 0) + "/" + content.sentences.length + "</b><span>Sentences correct</span><div class=\"meter\"><i style=\"width:" + pct(s.correct, content.sentences.length) + '%"></i></div></article>' +
          '<article class="stat-card"><b>' + mChecked + "/" + mTotal + "</b><span>Madrid phrases checked</span><div class=\"meter\"><i style=\"width:" + pct(mChecked, mTotal) + '%"></i></div></article>' +
        "</div>" +
        '<div class="home-actions">' +
          '<button type="button" class="btn btn-coral" data-go="conversations">Start a conversation</button>' +
          '<button type="button" class="btn btn-navy" data-go="sentences">Practice sentences</button>' +
          '<button type="button" class="btn btn-outline-dark" data-go="madrid">Madrid phrases</button>' +
          '<button type="button" class="textish" id="reset-progress">Reset progress</button>' +
        "</div>" +
      "</section>" +
      '<section class="panel">' +
        '<p class="kicker">How to use Charla</p>' +
        "<h2>Three ways to <em>practice</em></h2>" +
        '<div class="card-grid">' +
          '<article class="choice"><p class="kicker">01</p><h3>Guided conversations</h3><p>Five complete scenes: introductions, ordering food, making plans, a daily routine, and asking for help.</p></article>' +
          '<article class="choice"><p class="kicker">02</p><h3>Sentence practice</h3><p>Turn English prompts into Spanish. The checker accepts optional <em>yo</em>, spacing differences, and missing accents with a note.</p></article>' +
          '<article class="choice"><p class="kicker">03</p><h3>Madrid phrases</h3><p>Café, Metro, tapas, shopping, and polite Spain-specific lines, with pronunciation and a self-check quiz.</p></article>' +
          '<article class="choice"><p class="kicker">Spain notes</p><h3>Castilian habits</h3><p>Expect <em>vale</em>, <em>vosotros</em>, <em>la cuenta</em>, and <em>perdone</em>. Those show up in the conversations and the phrase deck.</p></article>' +
        "</div>" +
      "</section>";
  }

  function pct(n, d) {
    if (!d) return 0;
    return Math.max(0, Math.min(100, Math.round((n / d) * 100)));
  }

  function renderConversations() {
    app.innerHTML =
      '<section class="panel">' +
        '<p class="kicker">Guided conversations</p>' +
        "<h2>Pick a <em>scene</em></h2>" +
        '<p class="muted">Each conversation is turn by turn. Read the hint, tap words if you want help, then continue when you are ready.</p>' +
        '<div class="card-grid">' +
          content.conversations.map(function (c) {
            var need = userTurns(c).length;
            var got = Math.min(completedTurns(c), need);
            return '<button type="button" class="choice" data-convo="' + c.id + '">' +
              '<p class="kicker">' + escapeHtml(c.kicker) + "</p>" +
              "<h3>" + escapeHtml(c.title) + "</h3>" +
              '<p class="meta">' + got + " / " + need + " of your turns</p>" +
              "<p>" + escapeHtml(c.blurb) + "</p>" +
            "</button>";
          }).join("") +
        "</div>" +
      "</section>";
  }

  function currentUserTurn(convo) {
    var seen = 0;
    for (var i = 0; i < convo.turns.length; i++) {
      if (convo.turns[i].role === "user") {
        if (seen === state.turnIndex) return { turn: convo.turns[i], index: i };
        seen += 1;
      }
    }
    return null;
  }

  function visibleTurns(convo) {
    var html = [];
    var userSeen = 0;
    for (var i = 0; i < convo.turns.length; i++) {
      var turn = convo.turns[i];
      if (turn.role === "partner") {
        var showPartner = userSeen <= state.turnIndex;
        if (!showPartner) break;
        html.push(bubble("partner", convo.partner, turn.es, turn.en));
      } else {
        if (userSeen < state.turnIndex || (userSeen === state.turnIndex && state.convoReady)) {
          var said = (progress.conversations[convo.id] && progress.conversations[convo.id].lines && progress.conversations[convo.id].lines[userSeen]) || turn.answers[0];
          html.push(bubble("user", "You", said, ""));
        }
        if (userSeen === state.turnIndex && !state.convoReady) break;
        userSeen += 1;
      }
    }
    return html.join("");
  }

  function bubble(kind, who, es, en) {
    return '<div class="bubble-row ' + kind + '"><span class="who">' + escapeHtml(who) + "</span>" +
      '<div class="bubble"><span>' + escapeHtml(es) + "</span>" + (en ? '<span class="en">' + escapeHtml(en) + "</span>" : "") + "</div></div>";
  }

  function renderPlay() {
    var convo = conversationById(state.conversationId);
    if (!convo) { setView("conversations"); return; }
    var need = userTurns(convo).length;
    var current = currentUserTurn(convo);
    var finished = state.turnIndex >= need;
    var body = "";

    if (finished) {
      body = '<div class="feedback ok"><h3>Conversación completa</h3><p>You finished <strong>' + escapeHtml(convo.title) + "</strong>. Try another scene or review the lines with English on.</p></div>" +
        '<div class="row-actions"><button type="button" class="btn btn-coral" data-go="conversations">Back to scenes</button></div>';
    } else if (current) {
      var turn = current.turn;
      if (state.convoReady) {
        body = feedbackHtml(state.convoFeedback) +
          '<div class="row-actions"><button type="button" class="btn btn-navy" id="convo-continue">Continue</button></div>';
      } else {
        body =
          '<div class="prompt-box"><strong>' + escapeHtml(turn.prompt) + "</strong>" +
          '<p class="hint">Hint: ' + escapeHtml(turn.hint) + "</p></div>" +
          '<form class="composer" id="convo-form">' +
            '<label class="muted" for="convo-input">Your Spanish</label>' +
            '<textarea id="convo-input" rows="3" maxlength="280" placeholder="Escribe tu respuesta…">' + escapeHtml(state.convoDraft) + "</textarea>" +
            accentBar("convo-input") +
            wordBank(turn.bank, "convo-input") +
            '<div class="row-actions">' +
              '<button type="submit" class="btn btn-coral">Check</button>' +
            "</div>" +
          "</form>" +
          feedbackHtml(state.convoFeedback);
      }
    }

    app.innerHTML =
      '<section class="panel' + (state.showEnglish ? "" : " hide-en") + '">' +
        '<div class="scene-bar">' +
          "<div><p class=\"kicker\">" + escapeHtml(convo.kicker) + "</p><h2>" + escapeHtml(convo.title) + "</h2></div>" +
          '<div class="row-actions">' +
            '<button type="button" class="textish" id="toggle-en" aria-pressed="' + state.showEnglish + '">' + (state.showEnglish ? "Hide English" : "Show English") + "</button>" +
            '<button type="button" class="textish" data-go="conversations">All scenes</button>' +
          "</div>" +
        "</div>" +
        '<p class="muted">Turn ' + Math.min(state.turnIndex + 1, need) + " of " + need + " · speaking with " + escapeHtml(convo.partner) + "</p>" +
        '<div class="turn-log">' + visibleTurns(convo) + "</div>" +
        body +
      "</section>";

    var input = document.getElementById("convo-input");
    if (input) input.focus();
    var cont = document.getElementById("convo-continue");
    if (cont) cont.scrollIntoView({ block: "nearest" });
  }

  function renderSentences() {
    var item = content.sentences[state.sentenceIndex % content.sentences.length];
    app.innerHTML =
      '<section class="panel">' +
        '<div class="sentence-meta">' +
          "<div><p class=\"kicker\">Sentence practice</p><h2>Say it in <em>Spanish</em></h2></div>" +
          '<span class="level">' + escapeHtml(item.level) + " · " + (state.sentenceIndex + 1) + " / " + content.sentences.length + "</span>" +
        "</div>" +
        '<div class="prompt-box"><strong>' + escapeHtml(item.en) + "</strong>" +
        '<p class="hint">Hint: ' + escapeHtml(item.hint) + "</p></div>" +
        '<form class="composer" id="sentence-form">' +
          '<label class="muted" for="sentence-input">Your Spanish sentence</label>' +
          '<textarea id="sentence-input" rows="3" maxlength="280" placeholder="Escribe la frase…">' + escapeHtml(state.sentenceDraft) + "</textarea>" +
          accentBar("sentence-input") +
          wordBank(item.bank, "sentence-input") +
          '<div class="row-actions">' +
            '<button type="submit" class="btn btn-coral">Check sentence</button>' +
            '<button type="button" class="btn btn-navy" id="sentence-next">Next prompt</button>' +
          "</div>" +
        "</form>" +
        feedbackHtml(state.sentenceFeedback) +
      "</section>";
    var input = document.getElementById("sentence-input");
    if (input) input.focus();
  }

  function renderMadrid() {
    var list = madridList();
    var quizItem = list[state.quizIndex % Math.max(list.length, 1)];
    var quizBlock = "";
    if (state.quizOn && quizItem) {
      quizBlock =
        '<div class="quiz-card">' +
          '<p class="kicker" style="color:var(--sun)">Self-check quiz</p>' +
          "<h3>" + escapeHtml(quizItem.en) + "</h3>" +
          '<p class="muted">Type the Spanish, then check. You can also reveal the phrase.</p>' +
          '<form class="composer" id="quiz-form">' +
            '<label class="muted" for="quiz-input" style="color:#fff">Your Spanish</label>' +
            '<textarea id="quiz-input" rows="2" maxlength="220">' + escapeHtml(state.quizDraft) + "</textarea>" +
            accentBar("quiz-input") +
            '<div class="row-actions">' +
              '<button type="submit" class="btn btn-coral">Check</button>' +
              '<button type="button" class="btn btn-sun" id="quiz-reveal">Reveal</button>' +
              '<button type="button" class="btn btn-outline" id="quiz-next">Next phrase</button>' +
            "</div>" +
          "</form>" +
          (state.quizRevealed ? '<p class="expected"> ' + escapeHtml(quizItem.es) + " · " + escapeHtml(quizItem.say) + "</p>" : "") +
          feedbackHtml(state.quizFeedback) +
        "</div>";
    }

    app.innerHTML =
      '<section class="panel">' +
        '<p class="kicker">Madrid travel phrases</p>' +
        "<h2>Spain, as people <em>actually speak</em></h2>" +
        '<p class="muted">Pronunciation is a friendly guide, with Castilian <em>c/z</em> as “th.” Cultural notes flag Spain-only habits.</p>' +
        '<div class="cats">' +
          content.madridCategories.map(function (cat) {
            return '<button type="button" class="textish" data-cat="' + cat.id + '" aria-pressed="' + (state.madridCat === cat.id) + '">' + escapeHtml(cat.label) + "</button>";
          }).join("") +
        "</div>" +
        '<div class="row-actions">' +
          '<button type="button" class="btn btn-coral" id="toggle-quiz">' + (state.quizOn ? "Leave quiz mode" : "Start self-check quiz") + "</button>" +
        "</div>" +
        quizBlock +
        '<div class="phrase-list" style="margin-top:1rem">' +
          list.map(function (p) {
            var checked = !!progress.madrid.checked[p.id];
            return '<article class="phrase">' +
              '<p class="kicker">' + escapeHtml(p.cat) + "</p>" +
              '<p class="es">' + escapeHtml(p.es) + "</p>" +
              "<p>" + escapeHtml(p.en) + "</p>" +
              '<p class="say">' + escapeHtml(p.say) + "</p>" +
              '<p class="muted">' + escapeHtml(p.note) + "</p>" +
              '<div class="row-actions"><button type="button" class="textish" data-check="' + p.id + '" aria-pressed="' + checked + '">' + (checked ? "Checked" : "Mark practiced") + "</button></div>" +
            "</article>";
          }).join("") +
        "</div>" +
      "</section>";
  }

  function render() {
    if (state.view === "home") renderHome();
    else if (state.view === "conversations") renderConversations();
    else if (state.view === "play") renderPlay();
    else if (state.view === "sentences") renderSentences();
    else if (state.view === "madrid") renderMadrid();
    else renderHome();
  }

  function startConversation(id) {
    var convo = conversationById(id);
    if (!convo) return;
    state.conversationId = id;
    state.turnIndex = Math.min(completedTurns(convo), userTurns(convo).length);
    if (state.turnIndex >= userTurns(convo).length) state.turnIndex = 0;
    state.convoDraft = "";
    state.convoFeedback = null;
    state.convoReady = false;
    setView("play");
  }

  function recordConversationTurn(convo, text) {
    var rec = progress.conversations[convo.id] || { done: 0, lines: [] };
    rec.lines = rec.lines || [];
    rec.lines[state.turnIndex] = text;
    rec.done = Math.max(rec.done || 0, state.turnIndex + 1);
    progress.conversations[convo.id] = rec;
    saveProgress(progress);
  }

  function gradeConversation() {
    var convo = conversationById(state.conversationId);
    var current = currentUserTurn(convo);
    if (!current) return;
    var input = document.getElementById("convo-input");
    state.convoDraft = input ? input.value : state.convoDraft;
    var result = grader.evaluate(state.convoDraft, current.turn);
    state.convoFeedback = result;
    if (result.ok) {
      state.convoReady = true;
      recordConversationTurn(convo, state.convoDraft.trim() || result.expected);
    }
    render();
  }

  function continueConversation() {
    var convo = conversationById(state.conversationId);
    if (!state.convoReady) return;
    state.turnIndex += 1;
    state.convoDraft = "";
    state.convoFeedback = null;
    state.convoReady = false;
    if (state.turnIndex >= userTurns(convo).length) {
      progress.conversations[convo.id] = progress.conversations[convo.id] || { done: 0, lines: [] };
      progress.conversations[convo.id].complete = true;
      saveProgress(progress);
    }
    render();
  }

  function gradeSentence() {
    var item = content.sentences[state.sentenceIndex % content.sentences.length];
    var input = document.getElementById("sentence-input");
    state.sentenceDraft = input ? input.value : state.sentenceDraft;
    var result = grader.evaluate(state.sentenceDraft, item);
    state.sentenceFeedback = result;
    progress.sentences.attempted = (progress.sentences.attempted || 0) + 1;
    if (result.ok) progress.sentences.correct = (progress.sentences.correct || 0) + 1;
    progress.sentences.seen[item.id] = result.ok ? "correct" : "tried";
    saveProgress(progress);
    render();
  }

  function nextSentence() {
    state.sentenceIndex = (state.sentenceIndex + 1) % content.sentences.length;
    state.sentenceDraft = "";
    state.sentenceFeedback = null;
    render();
  }

  function gradeQuiz() {
    var list = madridList();
    var item = list[state.quizIndex % list.length];
    var input = document.getElementById("quiz-input");
    state.quizDraft = input ? input.value : state.quizDraft;
    var result = grader.evaluate(state.quizDraft, { answers: [item.es], tip: item.note });
    state.quizFeedback = result;
    progress.madrid.quizAttempted = (progress.madrid.quizAttempted || 0) + 1;
    if (result.ok) {
      progress.madrid.quizCorrect = (progress.madrid.quizCorrect || 0) + 1;
      progress.madrid.checked[item.id] = true;
    }
    saveProgress(progress);
    render();
  }

  function nextQuiz() {
    var list = madridList();
    state.quizIndex = (state.quizIndex + 1) % list.length;
    state.quizDraft = "";
    state.quizFeedback = null;
    state.quizRevealed = false;
    render();
  }

  function openReset() {
    modal.hidden = false;
    document.getElementById("confirm-cancel").focus();
  }

  function closeReset() {
    modal.hidden = true;
  }

  function resetProgress() {
    progress = emptyProgress();
    saveProgress(progress);
    state.turnIndex = 0;
    state.convoDraft = "";
    state.convoFeedback = null;
    state.convoReady = false;
    state.sentenceIndex = 0;
    state.sentenceDraft = "";
    state.sentenceFeedback = null;
    state.quizIndex = 0;
    state.quizDraft = "";
    state.quizFeedback = null;
    closeReset();
    render();
  }

  tabs.forEach(function (btn) {
    btn.addEventListener("click", function () { setView(btn.getAttribute("data-view")); });
  });

  app.addEventListener("click", function (event) {
    var t = event.target.closest("button");
    if (!t) return;
    if (t.dataset.go) setView(t.dataset.go);
    if (t.dataset.convo) startConversation(t.dataset.convo);
    if (t.id === "reset-progress") openReset();
    if (t.id === "toggle-en") { state.showEnglish = !state.showEnglish; render(); }
    if (t.id === "convo-continue") continueConversation();
    if (t.id === "sentence-next") nextSentence();
    if (t.id === "toggle-quiz") {
      state.quizOn = !state.quizOn;
      state.quizIndex = 0;
      state.quizDraft = "";
      state.quizFeedback = null;
      state.quizRevealed = false;
      render();
    }
    if (t.dataset.cat) {
      state.madridCat = t.dataset.cat;
      state.quizIndex = 0;
      render();
    }
    if (t.dataset.check) {
      progress.madrid.checked[t.dataset.check] = !progress.madrid.checked[t.dataset.check];
      if (!progress.madrid.checked[t.dataset.check]) delete progress.madrid.checked[t.dataset.check];
      saveProgress(progress);
      render();
    }
    if (t.id === "quiz-reveal") { state.quizRevealed = true; render(); }
    if (t.id === "quiz-next") nextQuiz();
    if (t.dataset.insert) insertAtCursor(document.getElementById(t.dataset.target), t.dataset.insert);
    if (t.dataset.word) {
      var field = document.getElementById(t.dataset.target);
      var word = t.dataset.word;
      if (field) {
        var prefix = field.value && !/\s$/.test(field.value) ? " " : "";
        insertAtCursor(field, prefix + word);
      }
    }
  });

  app.addEventListener("input", function (event) {
    if (event.target.id === "convo-input") state.convoDraft = event.target.value;
    if (event.target.id === "sentence-input") state.sentenceDraft = event.target.value;
    if (event.target.id === "quiz-input") state.quizDraft = event.target.value;
  });

  app.addEventListener("submit", function (event) {
    event.preventDefault();
    if (event.target.id === "convo-form") gradeConversation();
    if (event.target.id === "sentence-form") gradeSentence();
    if (event.target.id === "quiz-form") gradeQuiz();
  });

  document.getElementById("confirm-cancel").addEventListener("click", closeReset);
  document.getElementById("confirm-ok").addEventListener("click", resetProgress);
  modal.addEventListener("click", function (event) { if (event.target === modal) closeReset(); });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !modal.hidden) closeReset();
  });

  render();
})();
