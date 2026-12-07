import test from "node:test";
import assert from "node:assert/strict";
import { buildEdition, parsePrint, parseResearch, parseSources } from "./parse-notes.mjs";

const NOTES_A = `# Research
## 2) AI NEWS
- **LEAD — Acme ships Orbit, a model that beats rivals on coding.** It scored 80% on a test and costs less. — Example Wire, Oct. 1 (https://example.com/orbit)
- **Brief — Acme buys Beta Corp for $2B,** a chatbot maker, (Example Wire, Oct. 1; headline and search summary only)
- Security brief: A fake package was found on a registry (Example Wire https://example.com/pkg).
- Also: **Gamma** raised $5M; Delta shipped a toy (Example Wire).
## 3) ONE COOL THING YOU CAN NOW DO WITH AI: Plan a trip
**Plan a trip with Orbit** Ask it for a table of train times. (Example Wire https://example.com/trip)
## 4) OTHER
`;

test("parseSources pulls name, date and url", () => {
  const [s] = parseSources("Example Wire, Oct. 1 (https://example.com/a)");
  assert.equal(s.name, "Example Wire");
  assert.equal(s.url, "https://example.com/a");
});

test("research notes become a lead, stories, quick hits and a try card", () => {
  const r = parseResearch(NOTES_A);
  assert.match(r.lead.headline, /Acme ships Orbit/);
  assert.equal(r.lead.sources[0].url, "https://example.com/orbit");
  assert.equal(r.stories.length, 1);
  assert.match(r.stories[0].headline, /^Acme buys Beta Corp for \$2B, a chatbot maker/);
  assert.equal(r.stories[0].caveat.label, "Headline level only");
  assert.ok(r.quick.some((q) => q.tag === "Security"));
  assert.equal(r.quick[0].tag, "Security");
  assert.ok(r.try && r.try.headline);
});

test("a printed page adds briefs and the printed headline", () => {
  const html = `<div class="kicker">AI Briefs</div><h2 class="hed-brief">Money, Open, Toys</h2>
  <table><tr><td class="l body"><strong>Money.</strong> A firm raised $3B. <span class="credit">Example Wire</span></td>
  <td class="m body"><strong>Open.</strong> A free model shipped. <span class="credit">Example Blog</span></td>
  <td class="r body"><strong>Toys.</strong> A ban passed. <span class="credit">Example News</span></td></tr></table><div class="a3-secondary"></div>`;
  const p = parsePrint(html);
  assert.equal(p.briefs.items.length, 3);
  assert.deepEqual(p.briefs.items.map((i) => i.label), ["Money", "Open", "Toys"]);
  const ed = buildEdition("2026-10-01", parseResearch(NOTES_A), p);
  assert.equal(ed.briefs.items[2].credit, "Example News");
  assert.equal(ed.date, "2026-10-01");
});
