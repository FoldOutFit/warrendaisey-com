/* Charla Spanish evaluator — shared by the /charla/ app and Node tests. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CharlaEvaluate = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SUBJECT_PRONOUNS = {
    yo: true, "tú": true, "él": true, ella: true, usted: true,
    nosotros: true, nosotras: true, vosotros: true, vosotras: true,
    ellos: true, ellas: true, ustedes: true
  };

  var SER = {
    soy: true, eres: true, es: true, somos: true, sois: true, son: true,
    era: true, eras: true, "éramos": true, erais: true, eran: true,
    fui: true, fuiste: true, fue: true, fuimos: true, fuisteis: true, fueron: true,
    "seré": true, "serás": true, "será": true, seremos: true, "seréis": true, "serán": true,
    "sería": true, "serías": true, "seríamos": true, "seríais": true, "serían": true,
    sea: true, seas: true, seamos: true, "seáis": true, sean: true,
    sido: true, siendo: true, ser: true
  };

  var ESTAR = {
    estoy: true, "estás": true, "está": true, estamos: true, "estáis": true, "están": true,
    estaba: true, estabas: true, "estábamos": true, estabais: true, estaban: true,
    estuve: true, estuviste: true, estuvo: true, estuvimos: true, estuvisteis: true, estuvieron: true,
    "estaré": true, "estarás": true, "estará": true, estaremos: true, "estaréis": true, "estarán": true,
    "estaría": true, "estarías": true, "estaríamos": true, "estaríais": true, "estarían": true,
    "esté": true, "estés": true, estemos: true, "estéis": true, "estén": true,
    estado: true, estando: true, estar: true
  };

  var ARTICLES = { el: true, la: true, los: true, las: true, un: true, una: true, unos: true, unas: true };

  var CONTRACTIONS = [
    [/\bal\b/g, "a el"],
    [/\bdel\b/g, "de el"]
  ];

  function stripMarks(text) {
    return String(text || "")
      .replace(/[¿?¡!.,;:…«»""''`´]/g, " ")
      .replace(/[-–—]/g, " ");
  }

  function collapse(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function foldAccents(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .normalize("NFC");
  }

  function expandContractions(text) {
    var out = text;
    for (var i = 0; i < CONTRACTIONS.length; i++) out = out.replace(CONTRACTIONS[i][0], CONTRACTIONS[i][1]);
    return out;
  }

  function normalize(text, options) {
    var opts = options || {};
    var value = collapse(stripMarks(String(text || "").toLowerCase().normalize("NFC")));
    if (opts.expandContractions !== false) value = expandContractions(value);
    if (opts.foldAccents) value = foldAccents(value);
    return collapse(value);
  }

  function tokens(text, options) {
    var opts = options || {};
    var n = normalize(text, { expandContractions: opts.expandContractions, foldAccents: false });
    var list = n ? n.split(" ") : [];
    if (opts.dropPronouns) list = dropOptionalPronouns(list);
    if (opts.foldAccents) list = list.map(foldAccents);
    return list;
  }

  function dropOptionalPronouns(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var word = list[i];
      // Keep unaccented "tu" (your) and "el" (the). Accented tú/él are subject pronouns.
      if (word === "tu" || word === "el") {
        out.push(word);
        continue;
      }
      if (SUBJECT_PRONOUNS[word]) continue;
      out.push(word);
    }
    return out;
  }

  function sameList(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var prev = [];
    var i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i];
      for (j = 1; j <= b.length; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      prev = cur;
    }
    return prev[b.length];
  }

  function unique(list) {
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (!seen[list[i]]) {
        seen[list[i]] = true;
        out.push(list[i]);
      }
    }
    return out;
  }

  function bagEqual(a, b) {
    if (a.length !== b.length) return false;
    var copy = b.slice().sort();
    var left = a.slice().sort();
    return sameList(left, copy);
  }

  function stemGuess(word) {
    return foldAccents(word).replace(/(ar|er|ir|ando|iendo|ado|ido)$/, "").slice(0, 4);
  }

  function looksLikeVerb(word) {
    var w = foldAccents(word);
    if (SER[word] || ESTAR[word] || SER[w] || ESTAR[w]) return true;
    return /(o|as|a|amos|ais|an|es|e|emos|eis|en|imos|is|aba|abas|aban|ia|ias|ian|are|aras|era|eras)$/.test(w);
  }

  function findSerEstarSwap(userTokens, expectedTokens) {
    var i, u, e;
    for (i = 0; i < Math.max(userTokens.length, expectedTokens.length); i++) {
      u = userTokens[i];
      e = expectedTokens[i];
      if (!u || !e) continue;
      var uSer = SER[u] || SER[foldAccents(u)];
      var uEstar = ESTAR[u] || ESTAR[foldAccents(u)];
      var eSer = SER[e] || SER[foldAccents(e)];
      var eEstar = ESTAR[e] || ESTAR[foldAccents(e)];
      if ((uSer && eEstar) || (uEstar && eSer)) {
        return { used: u, needed: e, kind: eEstar ? "estar" : "ser" };
      }
    }
    var userHasSer = userTokens.some(function (t) { return SER[t] || SER[foldAccents(t)]; });
    var userHasEstar = userTokens.some(function (t) { return ESTAR[t] || ESTAR[foldAccents(t)]; });
    var expHasSer = expectedTokens.some(function (t) { return SER[t] || SER[foldAccents(t)]; });
    var expHasEstar = expectedTokens.some(function (t) { return ESTAR[t] || ESTAR[foldAccents(t)]; });
    if (userHasSer && expHasEstar && !userHasEstar) {
      return {
        used: userTokens.filter(function (t) { return SER[t] || SER[foldAccents(t)]; })[0],
        needed: expectedTokens.filter(function (t) { return ESTAR[t] || ESTAR[foldAccents(t)]; })[0],
        kind: "estar"
      };
    }
    if (userHasEstar && expHasSer && !userHasSer) {
      return {
        used: userTokens.filter(function (t) { return ESTAR[t] || ESTAR[foldAccents(t)]; })[0],
        needed: expectedTokens.filter(function (t) { return SER[t] || SER[foldAccents(t)]; })[0],
        kind: "ser"
      };
    }
    return null;
  }

  function genderNumberIssue(userTokens, expectedTokens) {
    var i, u, e, uf, ef;
    for (i = 0; i < Math.min(userTokens.length, expectedTokens.length); i++) {
      u = userTokens[i];
      e = expectedTokens[i];
      if (u === e) continue;
      uf = foldAccents(u);
      ef = foldAccents(e);
      if (ARTICLES[u] && ARTICLES[e] && u !== e) {
        return {
          used: u,
          needed: e,
          detail: articleHint(u, e)
        };
      }
      if (uf.replace(/[oa]s?$/, "") === ef.replace(/[oa]s?$/, "") && uf !== ef) {
        return {
          used: u,
          needed: e,
          detail: "Spanish adjectives and many nouns change ending for gender and number. Match the noun: masculine/feminine and singular/plural."
        };
      }
    }
    return null;
  }

  function articleHint(used, needed) {
    var map = {
      el: "masculine singular", la: "feminine singular",
      los: "masculine plural", las: "feminine plural",
      un: "masculine singular", una: "feminine singular",
      unos: "masculine plural", unas: "feminine plural"
    };
    return "“" + needed + "” is the " + (map[needed] || "") + " form. “" + used + "” does not agree with the noun that follows.";
  }

  function conjugationIssue(userTokens, expectedTokens) {
    var i, u, e;
    for (i = 0; i < Math.min(userTokens.length, expectedTokens.length); i++) {
      u = userTokens[i];
      e = expectedTokens[i];
      if (u === e) continue;
      if (looksLikeVerb(u) && looksLikeVerb(e) && stemGuess(u) === stemGuess(e) && foldAccents(u) !== foldAccents(e)) {
        return { used: u, needed: e };
      }
    }
    var userVerbs = userTokens.filter(looksLikeVerb);
    var expVerbs = expectedTokens.filter(looksLikeVerb);
    if (userVerbs.length && expVerbs.length && userVerbs[0] !== expVerbs[0] && stemGuess(userVerbs[0]) === stemGuess(expVerbs[0])) {
      return { used: userVerbs[0], needed: expVerbs[0] };
    }
    return null;
  }

  function accentNotes(userRaw, expectedRaw) {
    var user = tokens(userRaw);
    var expected = tokens(expectedRaw);
    var notes = [];
    var i, u, e;
    var userFold = tokens(userRaw, { foldAccents: true, dropPronouns: true });
    var expFold = tokens(expectedRaw, { foldAccents: true, dropPronouns: true });
    if (!sameList(userFold, expFold) && !sameList(dropOptionalPronouns(user).map(foldAccents), dropOptionalPronouns(expected).map(foldAccents))) {
      return notes;
    }
    var uDrop = dropOptionalPronouns(user);
    var eDrop = dropOptionalPronouns(expected);
    var len = Math.min(uDrop.length, eDrop.length);
    for (i = 0; i < len; i++) {
      u = uDrop[i];
      e = eDrop[i];
      if (u !== e && foldAccents(u) === foldAccents(e)) {
        if (foldAccents(e).indexOf("n") !== -1 && (e.indexOf("ñ") !== -1 || u.indexOf("ñ") !== -1) && u.replace("ñ", "n") === e.replace("ñ", "n")) {
          notes.push("Watch ñ: it is a separate letter. “" + e + "” is not the same as “" + foldAccents(e) + "”.");
        } else {
          notes.push("Add the accent in “" + e + "”. Accents can change the meaning or show which syllable is stressed.");
        }
      }
    }
    return unique(notes);
  }

  function closestAnswer(attempt, answers) {
    var user = tokens(attempt, { foldAccents: true, dropPronouns: true }).join(" ");
    var best = answers[0];
    var bestScore = Infinity;
    for (var i = 0; i < answers.length; i++) {
      var cand = tokens(answers[i], { foldAccents: true, dropPronouns: true }).join(" ");
      var score = levenshtein(user, cand);
      if (score < bestScore) {
        bestScore = score;
        best = answers[i];
      }
    }
    return best;
  }

  function explain(attempt, expected, prompt) {
    var userTokens = dropOptionalPronouns(tokens(attempt));
    var expectedTokens = dropOptionalPronouns(tokens(expected));
    var userFold = userTokens.map(foldAccents);
    var expFold = expectedTokens.map(foldAccents);
    var reasons = [];
    var title = "Almost — let’s look at the Spanish.";
    var swap = findSerEstarSwap(userTokens, expectedTokens);
    var agree = genderNumberIssue(userTokens, expectedTokens);
    var conj = conjugationIssue(userTokens, expectedTokens);

    if (!normalize(attempt)) {
      return {
        title: "Try a full Spanish sentence.",
        reasons: ["Type the Spanish, then check it. A complete sentence helps the practice stick."],
        kind: "empty"
      };
    }

    if (swap) {
      title = "This is a ser / estar choice.";
      if (swap.kind === "estar") {
        reasons.push("You used “" + swap.used + "” (ser). This sentence needs “" + swap.needed + "” (estar). Use estar for location, feelings, and temporary states: estoy cansado, el café está caliente, Madrid está en España.");
      } else {
        reasons.push("You used “" + swap.used + "” (estar). This sentence needs “" + swap.needed + "” (ser). Use ser for identity, origin, time, and lasting traits: soy estudiante, es lunes, somos de Pennsylvania.");
      }
    }

    if (agree) {
      title = reasons.length ? title : "Check gender and number agreement.";
      reasons.push("You wrote “" + agree.used + "”, but the natural form is “" + agree.needed + "”. " + agree.detail);
    }

    if (conj && !swap) {
      title = reasons.length ? title : "The verb form needs a small change.";
      reasons.push("“" + conj.used + "” is close, but this sentence wants “" + conj.needed + "”. Match the verb to the subject: yo hablo, tú hablas, ella habla, nosotros hablamos.");
    }

    if (bagEqual(userFold, expFold) && !sameList(userFold, expFold)) {
      title = reasons.length ? title : "The words are right — the order needs a nudge.";
      reasons.push("Spanish usually keeps the verb close to the subject and puts adjectives after the noun: una casa blanca, not una blanca casa. Questions often start with the question word, then the verb.");
    }

    var missing = [];
    var extra = [];
    var expCount = {};
    var userCount = {};
    var i, w;
    for (i = 0; i < expFold.length; i++) expCount[expFold[i]] = (expCount[expFold[i]] || 0) + 1;
    for (i = 0; i < userFold.length; i++) userCount[userFold[i]] = (userCount[userFold[i]] || 0) + 1;
    Object.keys(expCount).forEach(function (key) {
      var diff = expCount[key] - (userCount[key] || 0);
      for (var n = 0; n < diff; n++) missing.push(key);
    });
    Object.keys(userCount).forEach(function (key) {
      var diff = userCount[key] - (expCount[key] || 0);
      for (var n = 0; n < diff; n++) extra.push(key);
    });

    if (missing.length && reasons.length < 2) {
      reasons.push("You’re missing " + missing.map(function (item) { return "“" + item + "”"; }).join(", ") + ". In Spanish, little words like articles, prepositions, and object pronouns often carry the meaning.");
    }
    if (extra.length && reasons.length < 3) {
      reasons.push("You added " + extra.map(function (item) { return "“" + item + "”"; }).join(", ") + ". A tighter sentence will sound more natural.");
    }

    if (!reasons.length) {
      reasons.push("A natural way to say this is “" + expected + "”. Compare it with your sentence and notice the verb, the articles, and the word order.");
    }

    if (prompt && prompt.tip) reasons.push(prompt.tip);

    return { title: title, reasons: unique(reasons), kind: swap ? "ser-estar" : agree ? "agreement" : conj ? "conjugation" : bagEqual(userFold, expFold) ? "word-order" : "other" };
  }

  function matchAgainst(attempt, expected) {
    var userExact = tokens(attempt, { dropPronouns: true });
    var expExact = tokens(expected, { dropPronouns: true });
    if (sameList(userExact, expExact)) return { matched: true, accents: false };

    var userFold = tokens(attempt, { foldAccents: true, dropPronouns: true });
    var expFold = tokens(expected, { foldAccents: true, dropPronouns: true });
    if (sameList(userFold, expFold)) return { matched: true, accents: true };
    return { matched: false, accents: false };
  }

  function evaluate(attempt, prompt) {
    var item = prompt || {};
    var answers = unique([].concat(item.answers || item.answer || []).filter(Boolean));
    if (!answers.length && item.es) answers = [item.es];
    var text = String(attempt || "");
    var i, hit, expected, notes;

    if (!answers.length) {
      return { ok: false, status: "error", title: "No answer key", explanation: "This prompt is missing a Spanish answer.", expected: "", reasons: [] };
    }

    if (!normalize(text)) {
      var empty = explain("", answers[0], item);
      return {
        ok: false,
        status: "empty",
        title: empty.title,
        explanation: empty.reasons.join(" "),
        reasons: empty.reasons,
        expected: answers[0],
        kind: "empty"
      };
    }

    for (i = 0; i < answers.length; i++) {
      hit = matchAgainst(text, answers[i]);
      if (hit.matched) {
        notes = hit.accents ? accentNotes(text, answers[i]) : [];
        return {
          ok: true,
          status: hit.accents ? "accents" : "correct",
          title: hit.accents ? "Yes — and a quick accent note." : "¡Eso es!",
          explanation: hit.accents
            ? (notes.join(" ") || "Your sentence works. Adding the written accents will make it look fully natural.")
            : (item.praise || "That matches a natural Spanish sentence. Subject pronouns like yo are optional, so leaving them out is fine."),
          reasons: notes,
          expected: answers[i],
          accepted: answers,
          kind: hit.accents ? "accents" : "correct"
        };
      }
    }

    expected = closestAnswer(text, answers);
    var detail = explain(text, expected, item);
    return {
      ok: false,
      status: "incorrect",
      title: detail.title,
      explanation: detail.reasons.join(" "),
      reasons: detail.reasons,
      expected: expected,
      accepted: answers,
      kind: detail.kind
    };
  }

  return {
    evaluate: evaluate,
    normalize: normalize,
    foldAccents: foldAccents,
    tokens: tokens,
    dropOptionalPronouns: dropOptionalPronouns
  };
});
