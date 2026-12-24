"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { evaluate } = require("./evaluate.js");

const coffee = {
  answers: ["Un café con leche y un vaso de agua, por favor."],
  tip: "In a Madrid bar, por favor keeps the order polite."
};

const origin = {
  answers: ["Soy de Pennsylvania.", "Soy de Pensilvania."]
};

const tired = {
  answers: ["Estoy cansado.", "Estoy cansada."]
};

const friend = {
  answers: ["Ella es mi amiga."]
};

const house = {
  answers: ["La casa blanca está al lado del parque."]
};

const speak = {
  answers: ["Hablo un poco de español."]
};

describe("Charla evaluator", function () {
  it("accepts an exact natural sentence", function () {
    const result = evaluate("Un café con leche y un vaso de agua, por favor.", coffee);
    assert.equal(result.ok, true);
    assert.equal(result.status, "correct");
  });

  it("accepts optional subject pronoun yo", function () {
    const withYo = evaluate("Yo soy de Pennsylvania.", origin);
    const withoutYo = evaluate("Soy de Pennsylvania.", origin);
    assert.equal(withYo.ok, true);
    assert.equal(withoutYo.ok, true);
  });

  it("ignores punctuation, inverted marks, and extra spacing", function () {
    const result = evaluate("  un   cafe con leche y un vaso de agua por favor  ", coffee);
    assert.equal(result.ok, true);
  });

  it("accepts missing accents gently and explains them", function () {
    const result = evaluate("Un cafe con leche y un vaso de agua, por favor.", coffee);
    assert.equal(result.ok, true);
    assert.equal(result.status, "accents");
    assert.match(result.explanation + result.reasons.join(" "), /accent/i);
  });

  it("accepts listed Spain/English spelling variants", function () {
    const result = evaluate("Soy de Pensilvania.", origin);
    assert.equal(result.ok, true);
  });

  it("explains a ser/estar mix-up", function () {
    const result = evaluate("Soy cansado.", tired);
    assert.equal(result.ok, false);
    assert.equal(result.kind, "ser-estar");
    assert.match(result.explanation, /estar/i);
    assert.match(result.expected, /Estoy cansado/);
  });

  it("explains gender agreement", function () {
    const result = evaluate("Ella es mi amigo.", friend);
    assert.equal(result.ok, false);
    assert.match(result.explanation, /amig/i);
    assert.match(result.title + result.explanation, /gender|agreement|amig/i);
  });

  it("explains word order when the same words are scrambled", function () {
    const result = evaluate("La blanca casa está al lado del parque.", house);
    assert.equal(result.ok, false);
    assert.equal(result.kind, "word-order");
    assert.match(result.explanation, /order|adjective/i);
  });

  it("explains a conjugation miss", function () {
    const result = evaluate("Hablas un poco de español.", speak);
    assert.equal(result.ok, false);
    assert.match(result.explanation, /verb|hablo|hablas/i);
  });

  it("asks for a full sentence when the attempt is empty", function () {
    const result = evaluate("   ", origin);
    assert.equal(result.ok, false);
    assert.equal(result.status, "empty");
    assert.match(result.title, /sentence/i);
  });

  it("does not treat possessive tu as an optional pronoun", function () {
    const result = evaluate("Me llamo tu amigo.", { answers: ["Me llamo tu amigo."] });
    assert.equal(result.ok, true);
    const missing = evaluate("Me llamo amigo.", { answers: ["Me llamo tu amigo."] });
    assert.equal(missing.ok, false);
  });
});
