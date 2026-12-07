# AI News (/ai)

Private app behind the shared key. Tabs: **Today** (one day's edition), **Archive** (every past day, plus search across all of them), **Feed** (the automatic RSS list from the `wd-ai-news` Worker), **By feature** (tools by job), **Ask** (chat), plus Lock and Update now.

## The daily edition

Shaped like the AI section of The Morning Newspaper:

- **Lead**: full-sentence headline, what happened, numbers, why it matters, source chips (name, date, link), optional caveat badge ("Headline level only", "Company claims" …).
- **Also in the news**: the other stories, same shape.
- **Security & quick hits**: bundled one-liners, each tagged and sourced.
- **AI Briefs**: one headline over three items, each with a one-word label, one sentence and a credit.
- **Try This With AI**: headline, a short practical use, optional steps, sources.

Schema (one object per date inside `editions`):

```
{ date, lead{headline, deck?, body[], sources[{name,date?,url?}], caveat?{label,note}, printed?},
  stories[{headline, body[], sources[], caveat?, tag?}],
  quick[{tag: "Security"|"Also", text, sources?, caveat?}],
  briefs{headline, items[{label, text, credit}]} | null,
  try{headline, body[], steps?[], alt?, sources[], caveat?} | null,
  origin: "notes" | "print" | "notes+print" }
```

## Where the data lives (private)

`editions.enc.json` is encrypted with the same key and envelope as `assistant/data.enc.json` and CAD's `models.enc.json`. The page decrypts it in the browser after unlock, with the key the device already holds. Nothing readable is committed. The Try This cards can mention class names and plans, so never commit a plaintext copy: `preview-editions.json` is git-ignored and only used on `localhost/ai/?preview=1`.

## Filling it each day

The newspaper already writes `/workspace/news/work/YYYY-MM-DD-research.md` (sections "AI NEWS" and "ONE COOL THING…") and `body-YYYY-MM-DD.html` (the printed AI Briefs and Try This boxes). The converter reads both:

```
ASSISTANT_PASSPHRASE='…' node ai/tools/editions.mjs build     # decrypt, merge today's notes, re-encrypt (keeps up to 120 days)
git add ai/editions.enc.json && git commit -m "AI News: edition for <date>" && git push
node ai/tools/editions.mjs dump                                # list dates and lead headlines
node ai/tools/editions.mjs preview                             # plaintext, git-ignored, localhost only
node --test ai/tools/parse-notes.test.mjs
```

`build` merges by date, so days that rotate out of the notes folder stay in the archive. A day with only the printed page (no research file) shows the lead, briefs and Try This. The passphrase is only ever read from the environment.

The Feed tab and the Worker are unchanged: the Worker still gathers RSS and files it with a small AI. Editions are a separate, checked layer on top.
