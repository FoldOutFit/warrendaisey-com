# Private app workers

These three Cloudflare Workers back the private pages on warrendaisey.com. The pages themselves are static files on GitHub Pages. They unlock with the same key file as [/assistant](https://warrendaisey.com/assistant/) and [Mail](https://wd-inbox.wtdaisey.workers.dev/). Nothing here is linked from the public navigation.

| Page | Worker | URL after deploy |
| --- | --- | --- |
| [/calendar/](https://warrendaisey.com/calendar/) | `wd-calendar` | `https://wd-calendar.wtdaisey.workers.dev` |
| [/recipes/](https://warrendaisey.com/recipes/) | `wd-recipes` | `https://wd-recipes.wtdaisey.workers.dev` |
| [/ai/](https://warrendaisey.com/ai/) | `wd-ai-news` | `https://wd-ai-news.wtdaisey.workers.dev` |
| [/jarvis/](https://warrendaisey.com/jarvis/) | optional `wd-jarvis` for your own list | The daily briefing. `/assistant/` redirects here |

Jarvis is the daily briefing. It reads `assistant/data.enc.json` and does not need a worker for that file. Send, done, snooze, and notes still post to the webhook inside the briefing. Proofread still uses the free assistant already on the site. Your own Jarvis list, summary, and notifications use `wd-jarvis` when that worker is deployed.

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

`PUSH` (`cdfb62a35df74cdaa0f6cb45b6996b7d`) and `BOOK` (`83c9b24dbdc749c994eebad4b4fa7331`) are already in `wrangler.jsonc`. Do not create a second namespace. Scheduling links, bookings, and free/busy use `BOOK`.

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

The worker already has the Workers AI binding. Saved cookbook pages live in a **KV namespace bound as `RECIPES`**. Photos are stored as separate KV keys (`book:img:<id>`) so one picture does not overflow the index. `ASSISTANT_KEY_SHA256` is unchanged. If that secret is already set, do not set it again and do not rotate it.

The live `RECIPES` namespace id is already in `workers/wd-recipes/wrangler.jsonc` (`d65871350ac34cbaa5152b477f1bd818`). Do not create a second namespace. The binding name must stay `RECIPES`. No new secret.

```bash
cd workers/wd-recipes
npx wrangler deploy
```

The page keeps the book on the device if this binding is missing, and syncs when `/api/book` answers.

Photo-to-recipe (`POST /api/photo`) uses the existing Workers AI binding. The model is `@cf/meta/llama-3.2-11b-vision-instruct`. There is no extra binding for vision. If that route is not answering, the page reads the photo on the device and still gives an editable draft.

A first-time worker (no key hash yet) still needs the existing secret before the API will answer. Skip this when the secret is already there:

```bash
npx wrangler secret put ASSISTANT_KEY_SHA256
```

## wd-ai-news

A cron at 12:15 UTC pulls public RSS feeds, asks Workers AI (`@cf/meta/llama-3.2-3b-instruct`) to file only new launches, massive updates, standout tools, and research, and stores the result in KV. The filing prompt asks for tools that do something a normal chatbot does not, across coding, image, voice, music, 3D, games, agents, productivity, and research, not only video. It must not invent a price. Minor product news is dropped. The “Top AIs” list on the page is the curated list in `ai/seed.json`; the cron does not replace those entries, and the page keeps that curated list even when KV has an older copy. The page also has Update now, which says so if a refresh already ran in the last 6 hours.

The NEWS KV namespace is already set in `wrangler.jsonc` (`7062ecd66d4444b08348a6af7dc75ea4`). Leave that id in place when you redeploy.

```bash
cd workers/wd-ai-news
npx wrangler secret put ASSISTANT_KEY_SHA256
npx wrangler deploy
```

The Dec 10, 2026 prompt and the catalog bundled into `/api/chat` go live only after the deploy below. Until then, [/ai/](https://warrendaisey.com/ai/) still shows the curated list in `ai/seed.json` and `ai/catalog.json` from GitHub Pages. Do not run `wrangler secret put` for this change. `ASSISTANT_KEY_SHA256` is already set.

If the free plan rejects the cron on deploy, delete the `triggers` block, deploy again, and use Update now on the page. That button calls the same refresh.

## Check

`https://wd-calendar.wtdaisey.workers.dev/health` (and the recipes and news hosts) should return `{"ok":true,...}` with no key. The API routes return 401 without the bearer hash.

`node --test workers/test/logic.test.mjs` from the repo root checks the JSON, RSS, merge, and key-hash logic. It does not call Google or Workers AI.

## Redesign deploy (calendar push, Jarvis, mail push, AI chat)

The pages call:

- `https://wd-calendar.wtdaisey.workers.dev`
- `https://wd-recipes.wtdaisey.workers.dev`
- `https://wd-ai-news.wtdaisey.workers.dev`
- `https://wd-jarvis.wtdaisey.workers.dev`

Generate one VAPID key pair (the `web-push` CLI format: 65-byte public point and 32-byte private scalar, both base64url). Set the same three secrets on `wd-calendar`, `wd-jarvis`, and `wd-mail-push`. Do not commit them.

```bash
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put VAPID_SUBJECT
```

`VAPID_SUBJECT` is a `mailto:` address, for example `mailto:wtdaisey@gmail.com`.

Create two new KV namespaces and paste the ids into the wrangler files, replacing the placeholders:

```bash
cd workers/wd-calendar && npx wrangler kv namespace create PUSH
cd ../wd-jarvis && npx wrangler kv namespace create JARVIS
cd ../wd-mail-push && npx wrangler kv namespace create MAIL
```

Then deploy, from each folder:

```bash
npx wrangler secret put ASSISTANT_KEY_SHA256
npx wrangler deploy
```

`wd-calendar` and `wd-jarvis` and `wd-mail-push` all need `ASSISTANT_KEY_SHA256` (the same hash as the other workers). `wd-calendar` also still needs the Google secrets. `wd-ai-news` does not need new secrets; redeploy it so `/api/chat` is live. Its cron stays `15 12 * * *`.

Crons added here:

- `wd-calendar`: `*/15 * * * *` — a reminder when an event starts within 20 minutes.
- `wd-jarvis`: `*/15 * * * *` — due-task reminders, and a morning summary at 12:00 UTC (about 7am Eastern Standard Time) for devices that opted in.

If the free plan rejects a 15-minute cron, change it to `5 * * * *` (once an hour). Reminders then land in that hour, not 15 minutes before.

### Email

`wd-inbox` source is not in this repo, so the inbox page itself is unchanged. `wd-mail-push` is the smallest piece that can notify. From the Gmail Pub/Sub handler in wd-inbox, after you know a new message arrived:

```js
await fetch("https://wd-mail-push.wtdaisey.workers.dev/api/notify", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + ASSISTANT_KEY_SHA256,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({ from: fromHeader, subject: subject })
});
```

Also serve `workers/wd-mail-push/mail-push-sw.js` at `/mail-push-sw.js` on the inbox worker, and call `setupMailPush(bearerHex)` from `client-snippet.js` after unlock. That adds only an on/off control. iOS shows the permission prompt only from a Home Screen icon on iOS 16.4 or later, and only after a tap.

### iOS push

Notifications work from an installed Home Screen web app, not from a Safari tab. The manifests are already `display: standalone`. Turning a switch on calls `Notification.requestPermission()` inside the click. If the VAPID keys change later, every device has to turn notifications on again.

## wd-watch

Backs [/watch/](https://warrendaisey.com/watch/), the watchlist for shows, movies, studios and franchises, and YouTube. Everything it uses is free and keyless: TVmaze for shows and episodes, English Wikipedia and Wikidata for movies, studios and franchises (release dates prefer the US date), YouTube oEmbed plus the public results page for videos, and Workers AI `@cf/meta/llama-3.2-11b-vision-instruct` to read photos.

State lives in one Durable Object (`WatchStore`, binding `WATCH`). Its alarm runs every 2 hours, checks for new episodes and releases, and sends Web Push. There's no cron trigger because the free plan's crons are used up. `VAPID_PUBLIC_KEY` is in `wrangler.jsonc`. Secrets: `ASSISTANT_KEY_SHA256` (same unlock as the other apps) and `VAPID_PRIVATE_KEY`. Never commit either.

```bash
cd workers/wd-watch
npx wrangler deploy
```
