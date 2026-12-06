# Daily assistant

The live briefing is [warrendaisey.com/jarvis/](https://warrendaisey.com/jarvis/). `/assistant/` redirects there and keeps the query string and hash, so `?demo=1`, `?enc=sample`, and `#done` still work. The encrypted file stays at `assistant/data.enc.json`. Publish scripts keep writing that path. Jarvis decrypts it with the same `crypto.js` and the same passphrase. One unlock on Jarvis opens the briefing. The page never sends mail itself. Send, Mark done, Snooze, and Send note POST a JSON action to the webhook stored inside that briefing.

The page is `noindex,nofollow` and is not linked from the public navigation.

## Try it

- Fictional data, no passphrase: [/jarvis/?demo=1](https://warrendaisey.com/jarvis/?demo=1) loads `sample.json`.
- Encrypted sample: [/jarvis/?enc=sample](https://warrendaisey.com/jarvis/?enc=sample) loads `sample.enc.json`. The passphrase is `demo`. That passphrase is for this fake file only. Do not reuse it for a real briefing.
- A real day: `/jarvis/` loads `assistant/data.enc.json` through the same unlock as the other private apps. Until that file is published, the gate says the briefing has not arrived. `/assistant/` only redirects.

People and messages in `sample.json` are invented (`example.com` only). Do not put a real person’s mail in the sample.

## Files

| Path | Committed? | Role |
| --- | --- | --- |
| `assistant/index.html` | yes | Page |
| `assistant/assistant.js` | yes | Briefing UI and local state |
| `assistant/assistant.css` | yes | Page styles |
| `assistant/crypto.js` | yes | WebCrypto unlock |
| `assistant/actions.js` | yes | The only module that calls the webhook |
| `assistant/pollinations.js` | yes | Proofread client, same routes and backoff as `/chatbot/chat.js` |
| `assistant/sample.json` | yes | Fictional plaintext for `?demo=1` |
| `assistant/sample.enc.json` | yes | That sample encrypted with passphrase `demo` |
| `assistant/data.enc.json` | when you publish | Today’s real briefing. Not in git until the assistant writes it |
| `assistant/tools/encrypt.mjs` | yes | Encrypt, decrypt, and verify |
| Plaintext `assistant/data.json`, `briefing.json`, `*.dec.json`, `private/` | no | Listed in the repo `.gitignore` |

## Plaintext briefing

UTF-8 JSON. `encrypt.mjs check` and `encrypt` both refuse a file that does not match this shape. Extra fields are ignored by the page. `sample.json` is a full example.

```json
{
  "generated_at": "2026-11-25T12:30:00Z",
  "date": "2026-11-25",
  "config": {
    "action_webhook_url": "https://example.invalid/assistant/actions",
    "action_webhook_key": "demo-webhook-key",
    "action_webhook_header": "X-Assistant-Key"
  },
  "tasks": [],
  "emails": []
}
```

### Top level

| Field | Required | Meaning |
| --- | --- | --- |
| `generated_at` | yes | ISO-8601 timestamp for when the assistant built the file |
| `date` | yes | Briefing day, `YYYY-MM-DD`. Local UI state is stored under this date |
| `config` | yes | Webhook settings. These exist only inside the encrypted file |
| `tasks` | yes | Array, possibly empty |
| `emails` | yes | Array, possibly empty |

### `config`

| Field | Required | Meaning |
| --- | --- | --- |
| `action_webhook_url` | yes | `https://` (or `http://` for a local test) URL that accepts the action POST |
| `action_webhook_key` | yes | Secret sent as the header value. It is not copied into the JSON body |
| `action_webhook_header` | no | Header name. Default `X-Assistant-Key`. A short token: letters, digits, hyphens |

### `tasks[]`

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Stable unique string for this task |
| `title` | yes | Short label |
| `source` | no | Where it came from, such as a course site or a list |
| `due` | no | ISO-8601 datetime, a `YYYY-MM-DD` date, or `null` |
| `priority` | no | `high`, `medium`, or `low`. The page sorts high first |
| `details` | no | Context paragraph |
| `proposed_solution` | no | What the assistant suggests doing |
| `links` | no | `[{ "label": "Example portal", "url": "https://example.com/..." }]`. Only `http` and `https` are opened |
| `actions` | no | Subset of `done`, `snooze`, `copy`, `open`, `note`. Omit the field (or use `[]`) to allow all of them. `open` shows `links` |

### Item state

Optional on each task and each email. Briefings that omit these fields still open. The page does not read the old fields `status`, `done`, or `done_at`.

| Field | Meaning |
| --- | --- |
| `state` | `open` (default), `sent_note`, or `done`. Where the card starts when this device has no newer local status |
| `state_at` | ISO-8601 timestamp for when the assistant set `state` |
| `assistant_status` | One or two sentences, shown as a quiet line on the card in every category |
| `needs_info` | Only with `state` `open` (or when `state` is omitted). While the card is on the main list, a highlighted box titled “Your assistant needs from you” |
| `reopen_token` | A string the assistant changes every time it reopens the item. See “On this device” |

`encrypt.mjs check` warns, and still exits `0`, when `state` is outside `open`, `sent_note`, and `done`, and when `needs_info` is set on an item whose state is not open.

### `emails[]`

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Stable unique string |
| `account` | no | Label such as `school` or `personal` |
| `thread_id` | no | Mailbox thread id, echoed on every action |
| `gmail_url` | no | `https` link for “Open in Gmail” |
| `from_name` | no | Sender display name |
| `from_email` | no | Sender address |
| `subject` | no | Subject of the message that needs a reply |
| `received_at` | no | ISO-8601 |
| `snippet` | no | Short quote from the message |
| `why_it_needs_reply` | no | One or two sentences from the assistant |
| `draft_to` | yes | Suggested To |
| `draft_cc` | no | Suggested Cc, one string (comma-separated if there are several) |
| `draft_subject` | yes | Suggested subject |
| `draft_body` | yes | Suggested body. May be an empty string. The page shows it in an editable box |

## Encrypted file

`data.enc.json` and `sample.enc.json` look like this. Salt and IV are random per encryption. Ciphertext is AES-GCM, which includes the auth tag.

```json
{
  "v": 1,
  "alg": "AES-GCM",
  "kdf": "PBKDF2-SHA256",
  "iterations": 600000,
  "salt": "<base64, 16 bytes>",
  "iv": "<base64, 12 bytes>",
  "ciphertext": "<base64>"
}
```

The browser derives a 256-bit AES key with PBKDF2-SHA256 and the iteration count stored in the file (100,000 through 2,000,000). A wrong passphrase fails authentication.

**Choose key file** reads a `.txt` file as UTF-8, trims it, and uses that text as the passphrase. The typed passphrase is the fallback. The file contents are not logged, shown, or uploaded.

After a successful unlock, this browser stores the passphrase in `localStorage` under `wd-assistant-device`. The next visit unlocks before the form is shown, including when `data.enc.json` has a new salt and IV. If that saved passphrase does not open the current file, the form returns and the saved value stays. A later successful unlock replaces it. If that new attempt also fails, the saved value is removed.

`sessionStorage` key `wd-assistant-session` still holds the raw AES key for this tab and this file’s salt and IV. Closing the tab clears it. It does not open the next briefing.

**Lock this device** on the briefing, and **Forget this phone** on the gate once a key is saved, wipe `wd-assistant-device` and the session key.

iPhone Safari cannot reopen a file on its own. Pick the key file once from the Files app. Later visits in normal Safari open by themselves until you lock the device. A private tab cannot keep the key. Safari may drop site data after a long stretch with no visits; pick the file again if that happens. Unlocking the encrypted sample stores the passphrase `demo` on that phone and replaces a real key, so don’t do that on the phone you use for the daily briefing.

## `encrypt.mjs`

The passphrase is read only from the environment variable `ASSISTANT_PASSPHRASE`. Do not put it in the command line.

```bash
node assistant/tools/encrypt.mjs check briefing.json
ASSISTANT_PASSPHRASE='a long passphrase' node assistant/tools/encrypt.mjs encrypt briefing.json assistant/data.enc.json
ASSISTANT_PASSPHRASE='a long passphrase' node assistant/tools/encrypt.mjs verify assistant/data.enc.json
ASSISTANT_PASSPHRASE='a long passphrase' node assistant/tools/encrypt.mjs decrypt assistant/data.enc.json /tmp/briefing.json
```

- `check` validates plaintext and does not need a passphrase. Exit `0` prints `ok date=… tasks=… emails=…`. Exit `2` prints `error …` lines. Warnings go to stderr and still exit `0`.
- `encrypt` validates, then writes the envelope. The default output path swaps `.json` for `.enc.json`.
- `verify` decrypts in memory, validates, and prints the same `ok` line. It does not print the briefing.
- `decrypt` writes pretty JSON. Use `-` for stdout. Plaintext is written mode `0600`. Do not point it at a path you will commit.

Publish by committing only `assistant/data.enc.json`. Leave the plaintext outside the repo.

## Action POST

`assistant/actions.js` is the only code that calls the webhook. It sends:

```
POST <config.action_webhook_url>
Content-Type: application/json
Accept: application/json
<config.action_webhook_header or X-Assistant-Key>: <config.action_webhook_key>
```

The header value is the key exactly as stored. The page does not add a `Bearer` prefix. The key is not a JSON field.

Body, every time:

```json
{
  "action": "send",
  "item_type": "email",
  "item_id": "email-office-hours",
  "thread_id": "thread-demo-office-hours",
  "account": "school",
  "to": "avery.quill@example.com",
  "cc": "",
  "subject": "Re: Thursday office hours moved",
  "body": "Hi Professor Quill,\n\nFriday at 2 PM works.\n\nWarren Daisey",
  "note": "Please send this after lunch.",
  "client_time": "2026-11-25T07:05:12-05:00"
}
```

| Field | Meaning |
| --- | --- |
| `action` | `send`, `done`, `snooze`, or `note` |
| `item_type` | `task` or `email` |
| `item_id` | The briefing id |
| `thread_id` | Email thread id, or `""` for a task |
| `account` | Email account label, or `""` |
| `to`, `cc`, `subject`, `body` | Edited draft for an email. All `""` for a task |
| `note` | The “Note for my assistant” box. Included on every action, `""` when blank |
| `client_time` | Browser local time, ISO-8601 with the numeric offset |

What each action means:

- `send` — mail this draft. Used for emails. The browser does not contact Gmail.
- `done` — Warren handled it. Stop showing it as open.
- `snooze` — hide it until the next local calendar day after `client_time`. The page does the same hide on this device.
- `note` — store the note. A successful POST files the card under Sent note to on this device. A failed POST does not change the category, so an open card stays on the main list. Done wins: a card that is already done stays done.

Copy, Open in Gmail, Open link, and Proofread stay in the browser and do not POST.

Any HTTP status outside 2xx, a network failure, or a missing URL is a failure. The card’s category does not change, and it shows **Retry**, which posts again with the current draft and note. A failed `note` leaves an open card on the main list. The same action can arrive twice if a response is lost. Treat a repeated `send` for the same `item_id` and body as one send.

While a request is in flight the card says “Sending to your assistant…”. Success says it was sent to the assistant (not that the mail already went out). Failure says it did not go through and offers Retry.

`assistant/actions.js` posts to `config.action_webhook_url` and, when `config.action_webhook_key` is set, adds one header: the name is `config.action_webhook_header` (default `X-Assistant-Key`) and the value is `config.action_webhook_key` exactly as stored. The page does not add a `Bearer` prefix. `Authorization` is an allowed header name, so this briefing config reaches the relay unchanged:

```json
{
  "action_webhook_url": "https://<site-name>.netlify.app/.netlify/functions/relay",
  "action_webhook_header": "Authorization",
  "action_webhook_key": "Bearer <secret>"
}
```

The browser sends `Content-Type: application/json`, `Accept: application/json`, and that auth header, with `credentials: "omit"`. The request uses CORS mode, so the URL has to answer a preflight with `Access-Control-Allow-Origin` for `https://warrendaisey.com` (and allow `Authorization`, `Content-Type`, and `Accept`).

The automation webhook’s preflight does not send `Access-Control-Allow-Origin`, so the briefing points at the relay in `assistant-relay/` instead of at the webhook. The relay is the only host the browser talks to.

## CORS relay

`assistant-relay/` is a separate Netlify site. It holds no secret. The bearer token stays in the encrypted briefing. The function does not log headers or bodies.

It accepts only `POST` and `OPTIONS`, and only from `https://warrendaisey.com` and `https://www.warrendaisey.com`. It forwards the raw JSON body (64 KB maximum) and the incoming `Authorization` header, unchanged, to this one URL:

`https://api2.cursor.sh/automations/webhook/f6df5513-f225-5e72-b9dd-2a99de7179aa`

Nothing in the request can choose a different target. The response is the webhook’s status and body, plus CORS headers for the allowed origin.

### Deploy

1. In Netlify, add a site and import this GitHub repo (`FoldOutFit/warrendaisey-com`).
2. Set the base directory to `assistant-relay`. Leave the build command empty. Publish directory and functions directory come from `assistant-relay/netlify.toml`: publish `.`, functions `netlify/functions`.
3. Deploy. Do not add the bearer token as a Netlify environment variable. This folder does not read one.
4. In the encrypted briefing, set `config.action_webhook_url` to:

`https://<site-name>.netlify.app/.netlify/functions/relay`

`https://<site-name>.netlify.app/api/relay` is the same function (a rewrite). Use either URL. Set `action_webhook_header` to `Authorization` and `action_webhook_key` to `Bearer <secret>`.

GitHub Pages still publishes the repo, including this folder’s source. That source has the webhook address and no secret. The Pages site does not run the function.

## On this device

Edits, notes, and device status live in `localStorage` under `wd-assistant:v1:` plus the briefing `date`. Reloading the same briefing keeps them. A new date starts clean. Entries older than 21 days are removed.

Each saved item can hold `status` (`done`, `sent`, `sent_note`, `snoozed`, or `open`), `snooze_until`, the draft fields, the note, and `reopen_seen`.

On load, before the lists render, the page applies this rule and then saves:

1. If the item’s `reopen_token` differs from `reopen_seen`, local `status` and `snooze_until` are cleared, `reopen_seen` is set to that token, and the card uses `state`.
2. Otherwise a local status wins. `done` and `sent` are Done. `sent_note` is Sent note to. `snoozed` with `snooze_until` after today is Snoozed. `open`, written by Move back to open, puts the card on the main list.
3. Otherwise the card uses `state`, which defaults to open.

The Tasks and Emails lists show only open cards. Sent note to, Done, and Snoozed are separate views, linked from the main list with their counts: `#sent-note`, `#done`, and `#snoozed`. Each view shows only that category, as one list, with a Back link to the main list. The browser back button returns to the previous view. None of those cards are rendered on the main list. An empty main list says “Nothing active. Sent note, done, and snoozed items are on their own lists.” The header reads “N open tasks · M emails to answer · K sent note · J done” on every view.

Snooze lasts until the next local calendar date, then that local snooze no longer applies. Move back to open writes `status` `open` on this device and does not POST. Send note still posts `action` `note` with the same JSON body as before.

Proofread posts the draft body to Pollinations through `assistant/pollinations.js`, using the same route list, 22-second attempt limit, and 402/429 backoff as `/chatbot/chat.js` (about one fresh reply per 45 seconds per visitor). The revised body replaces the draft. “Undo proofread” restores the previous text. Proofread does not send the email.

## Publishing a real day

1. Write the plaintext JSON somewhere outside the repo.
2. `node assistant/tools/encrypt.mjs check path/to/briefing.json`
3. `ASSISTANT_PASSPHRASE='…' node assistant/tools/encrypt.mjs encrypt path/to/briefing.json assistant/data.enc.json`
4. Commit `assistant/data.enc.json` only.

Use a long passphrase. `demo` exists so the encrypted sample can be opened. It will not unlock a file that was encrypted with something else.
