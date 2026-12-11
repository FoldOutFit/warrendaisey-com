# Gift ideas

Private page at https://warrendaisey.com/gifts/. It opens with the same key file as /CAD, /calendar and /email (shared code: `/assistant/crypto.js`, `/private/gate.js`, see `gate.js`), and it is not linked from the homepage.

- `styles.css` is a copy of `CAD/styles.css` so the page matches /CAD; `gifts.css` holds the extra rules for the idea cards and the jump menu.
- `gifts.enc.json` is the idea list (titles, steps, links, sample captions) encrypted with that same key. The images under `img/` are ordinary public files.
- Edit: decrypt, change, encrypt (the key comes from `ASSISTANT_PASSPHRASE`, never from argv):

```
ASSISTANT_PASSPHRASE=… node gifts/tools/gifts-vault.mjs decrypt gifts/gifts.enc.json /tmp/gifts.json
ASSISTANT_PASSPHRASE=… node gifts/tools/gifts-vault.mjs encrypt /tmp/gifts.json gifts/gifts.enc.json
```

Each idea: `id`, `title`, `kicker`, `line`, `steps[]`, `links[{label,url,note}]` and `sample{img,alt,caption,kind,source?}`. `kind` is `"real"` (Warren's own work, badge "Warren’s work") or `"example"` (badge "Example image"). Only use `real` for something that actually exists in the repo or on the box.
