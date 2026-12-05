# Private app workers

These three Cloudflare Workers back the private pages on warrendaisey.com. The pages themselves are static files on GitHub Pages. They unlock with the same key file as [/assistant](https://warrendaisey.com/assistant/) and [Mail](https://wd-inbox.wtdaisey.workers.dev/). Nothing here is linked from the public navigation.

| Page | Worker | URL after deploy |
| --- | --- | --- |
| [/calendar/](https://warrendaisey.com/calendar/) | `wd-calendar` | `https://wd-calendar.wtdaisey.workers.dev` |
| [/recipes/](https://warrendaisey.com/recipes/) | `wd-recipes` | `https://wd-recipes.wtdaisey.workers.dev` |
| [/ai/](https://warrendaisey.com/ai/) | `wd-ai-news` | `https://wd-ai-news.wtdaisey.workers.dev` |
| [/jarvis/](https://warrendaisey.com/jarvis/) | none | Same encrypted briefing as `/assistant/` |

Jarvis is a second view of the daily briefing. It does not need a worker. Send, done, snooze, and notes still post to the webhook inside that briefing. Proofread still uses the free assistant already on the site.

The pages call a worker with `Authorization: Bearer` plus the SHA-256 of the trimmed key file. The raw passphrase stays in the browser, in the same `localStorage` entry the assistant already uses (`wd-assistant-device`). A Home Screen icon keeps its own copy of the key, same as Mail. Unlock it once on the icon.

## One-time key hash

Run this on the Mac that has the key file. It prints a hash and does not save the key. Put that hash on each worker. Do not commit it.

```bash
node workers/tools/key-hash.mjs /path/to/key.txt
```

The file is read as UTF-8, a leading BOM is removed, and the text is trimmed, matching the page.

## Install Wrangler

From each worker folder below, use `npx wrangler`. Log in once with `npx wrangler login`. Secrets are typed into the prompt, not passed as shell arguments.

## wd-calendar

Reads and writes Warren’s Google Calendar. The phone polls about once a minute while the page is open. No model is called.

```bash
cd workers/wd-calendar
npx wrangler secret put ASSISTANT_KEY_SHA256
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put GOOGLE_REFRESH_TOKEN
npx wrangler deploy
```

Use the Google Cloud project that already backs Mail (`wd-inbox-516519`) if you want one project, but store a **new** refresh token on this worker only. Do not replace the refresh token on `wd-inbox`. Mail should keep working while calendar consent is added.

1. In that project, enable the Google Calendar API.
2. On the OAuth consent screen, add the scope `https://www.googleapis.com/auth/calendar`. That scope is what allows creating and editing events. The page asks for a confirm step before it writes.
3. Warren’s Google account has to be a test user if the consent screen is still in testing.
4. Open [OAuth Playground](https://developers.google.com/oauthplayground/). In the gear, check “Use your own OAuth credentials” and paste the same client id and secret Mail uses.
5. Authorize `https://www.googleapis.com/auth/calendar` while signed in as the Google account whose calendar should appear. Exchange the code and copy the refresh token.
6. `GOOGLE_REFRESH_TOKEN` on `wd-calendar` is that new token. `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are the same client.

If the page says the token can’t read the calendar, the refresh token was minted without that scope. Repeat the playground step. Leave the inbox token where it is.

## wd-recipes

Suggests recipes with Workers AI on the free tier (`@cf/meta/llama-3.1-8b-instruct-fast`, then `@cf/meta/llama-3.2-3b-instruct`). Photos come from TheMealDB, then Openverse, then Wikimedia Commons. A missing photo falls back to `@cf/black-forest-labs/flux-1-schnell` (4 steps). The free Workers AI allowance is 10,000 neurons a day. The worker also stops at 12 recipe requests an hour.

```bash
cd workers/wd-recipes
npx wrangler secret put ASSISTANT_KEY_SHA256
npx wrangler deploy
```

The `[ai]` binding is already in `wrangler.jsonc`. No other secret.

## wd-ai-news

A cron at 12:15 UTC pulls public RSS feeds, asks Workers AI (`@cf/meta/llama-3.2-3b-instruct`) to file only new launches, massive updates, standout tools, and research, and stores the result in KV. Minor product news is dropped. The “Top AIs” list is the starter list until you edit it; the cron does not replace those entries. The page also has Update now, which no-ops if a refresh already ran in the last 6 hours.

Create the namespace first and paste the id into `workers/wd-ai-news/wrangler.jsonc` in place of `REPLACE_WITH_KV_NAMESPACE_ID`.

```bash
cd workers/wd-ai-news
npx wrangler kv namespace create NEWS
npx wrangler secret put ASSISTANT_KEY_SHA256
npx wrangler deploy
```

Until that deploy exists, [/ai/](https://warrendaisey.com/ai/) still opens and shows `ai/seed.json`, a starter list dated Dec. 5, 2026.

If the free plan rejects the cron on deploy, delete the `triggers` block, deploy again, and use Update now on the page. That button calls the same refresh.

## Check

`https://wd-calendar.wtdaisey.workers.dev/health` (and the recipes and news hosts) should return `{"ok":true,...}` with no key. The API routes return 401 without the bearer hash.

`node --test workers/test/logic.test.mjs` from the repo root checks the JSON, RSS, merge, and key-hash logic. It does not call Google or Workers AI.
