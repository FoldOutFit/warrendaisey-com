# CAD gallery

This folder is the private gallery at https://warrendaisey.com/CAD/.

A lowercase `/cad/` path also exists (`../cad/index.html`) and redirects here, because GitHub Pages URLs are case-sensitive.

The page opens with Warren's assistant key, the same key file that unlocks /calendar, /email, /assistant, and the other private apps (shared code: `/assistant/crypto.js` and `/private/gate.js`; see `gate.js` here). It is chosen once from Files on a device and remembered on that device in localStorage (`wd-assistant-device`). The old gallery password is gone.

`models.enc.json` is the model list encrypted with that same key (AES-GCM, PBKDF2-SHA256, the same envelope as `assistant/data.enc.json`). The page decrypts it in the browser after unlock. What this protects: the list of names, groups, descriptions, and file paths is unreadable without the key. What it does not protect: the STL files under `models/` are still ordinary public files on GitHub Pages in a public repo, so anyone who knows or guesses an exact path can download it, and earlier commits still contain the old plaintext `models.json`. Real access control for the files would need them served from something that checks the key (a Worker or R2).

## How to add a model

1. Put the file in `models/<group>/`. STL is the format the viewer already loads.
2. Add an object to the model list. It is encrypted, so edit a decrypted copy kept outside the repo:

```
ASSISTANT_PASSPHRASE=… node CAD/tools/models-vault.mjs decrypt CAD/models.enc.json /tmp/models.json
# edit /tmp/models.json, then
ASSISTANT_PASSPHRASE=… node CAD/tools/models-vault.mjs encrypt /tmp/models.json CAD/models.enc.json
```

Each entry looks like this:

```json
{
  "name": "Widget",
  "file": "models/widgets/Widget.stl",
  "preview": "models/widgets/Widget.preview.stl",
  "description": "Optional short blurb.",
  "group": "Widgets"
}
```

`name` and `file` are required. `description` and `group` are optional. Models that share a `group` appear together under that heading, in the order they are listed.


Optional `cardAttribution` (same fields as `attribution`) is shown on that card, for mixed sections that should not get a single section credit.

Optional `attribution` on any model in a group is shown under the section heading (creator, source link, and license). Use this for third-party designs:

```json
"attribution": {
  "creator": "Name",
  "creatorUrl": "https://www.thingiverse.com/name",
  "source": "Thingiverse",
  "sourceUrl": "https://www.thingiverse.com/thing:123",
  "license": "CC BY"
}
```


Optional `subgroup` on a model starts a labeled sub-heading within the section, so variants can be grouped without adding extra navigator entries.

Optional `groupExtras` on any model in a group is shown under the credit as section-level downloads (for example an instructions PDF).

Optional `groupNote` on any model in a group is shown under the credit as a short section note.

Optional `extras` is a list of additional downloads on the same card (for example a STEP file):

```json
"extras": [
  { "file": "models/widgets/Widget.step", "label": "Download STEP" }
]
```

`preview` is optional. When it is set, the on-page 3D viewer loads that lighter mesh instead of `file`. The Download button always serves the exact `file`. Use this for large STLs: keep the full-resolution original as `file`, and add a decimated preview of a few MB or less.

3. Commit and push to `main`. GitHub Pages will publish the new card at `/CAD/`.

After unlock, a section navigator is built from the same `group` values in the model list. New groups show up in that list automatically.

Keep each file under GitHub's 100 MB limit. Previews lazy-load when a card scrolls into view, so the page's initial load stays light even when a project includes large download files.
