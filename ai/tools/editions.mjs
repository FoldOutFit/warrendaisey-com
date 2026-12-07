#!/usr/bin/env node
/**
 * Build the AI News daily editions from The Morning Newspaper's notes.
 *
 *   node ai/tools/editions.mjs build   [--notes /workspace/news/work] [--out ai/editions.enc.json] [--only 2026-12-06]
 *   node ai/tools/editions.mjs preview [--notes …]        (plaintext ai/preview-editions.json, git-ignored, localhost only)
 *   node ai/tools/editions.mjs dump    [--out …]          (print the decrypted dates and lead headlines, no bodies)
 *
 * The passphrase comes only from ASSISTANT_PASSPHRASE. `build` decrypts the
 * existing editions.enc.json first and merges, so days that have rotated out of
 * the notes folder stay in the archive, then re-encrypts with a fresh salt/IV.
 * Same envelope and key as assistant/data.enc.json, so the page opens it with
 * the same key it already unlocked with.
 */
import { readFile, writeFile, readdir } from "node:fs/promises";
import { argv, env, exit, stderr, stdout } from "node:process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildEdition, parsePrint, parseResearch } from "./parse-notes.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const AI_DIR = join(HERE, "..");
const ITERATIONS = 600000;
const KEEP_DAYS = 120;

const b64 = (u8) => Buffer.from(u8).toString("base64");
const unb64 = (s) => new Uint8Array(Buffer.from(s, "base64"));
const die = (m) => { stderr.write(m + "\n"); exit(1); };

function opt(name, fallback) {
  const i = argv.indexOf("--" + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
}

async function key(pass, salt, iterations, usage) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, [usage]);
}

async function encrypt(pass, editions) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await key(pass, salt, ITERATIONS, "encrypt");
  const latest = Object.keys(editions).sort().pop() || new Date().toISOString().slice(0, 10);
  const plain = new TextEncoder().encode(JSON.stringify({ date: latest, editions }));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, plain));
  return { v: 1, alg: "AES-GCM", kdf: "PBKDF2-SHA256", iterations: ITERATIONS, salt: b64(salt), iv: b64(iv), ciphertext: b64(cipher) };
}

async function decrypt(pass, file) {
  const k = await key(pass, unb64(file.salt), file.iterations, "decrypt");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(file.iv) }, k, unb64(file.ciphertext));
  return JSON.parse(new TextDecoder().decode(plain)).editions || {};
}

async function readExisting(pass, path) {
  try {
    return await decrypt(pass, JSON.parse(await readFile(path, "utf8")));
  } catch (err) {
    if (err && err.code === "ENOENT") return {};
    die("Could not read the existing editions file. Check ASSISTANT_PASSPHRASE.");
  }
}

async function fromNotes(notes, only) {
  const files = await readdir(notes);
  const dates = new Set();
  for (const f of files) {
    const m = f.match(/^(\d{4}-\d{2}-\d{2})-research\.md$/) || f.match(/^body-(\d{4}-\d{2}-\d{2})\.html$/);
    if (m) dates.add(m[1]);
  }
  const out = {};
  for (const date of [...dates].sort()) {
    if (only && date !== only) continue;
    const md = await readFile(join(notes, `${date}-research.md`), "utf8").catch(() => "");
    const html = await readFile(join(notes, `body-${date}.html`), "utf8").catch(() => "");
    if (!md && !html) continue;
    const edition = buildEdition(date, md ? parseResearch(md) : null, html ? parsePrint(html) : null);
    if (edition.lead || edition.briefs || edition.try || edition.stories.length) out[date] = edition;
  }
  return out;
}

function trim(editions) {
  const dates = Object.keys(editions).sort().slice(-KEEP_DAYS);
  return Object.fromEntries(dates.map((d) => [d, editions[d]]));
}

const [cmd] = argv.slice(2);
const notes = opt("notes", "/workspace/news/work");
const only = opt("only", "");
const out = opt("out", join(AI_DIR, "editions.enc.json"));
const pass = env.ASSISTANT_PASSPHRASE;

if (cmd === "preview") {
  const editions = await fromNotes(notes, only);
  await writeFile(join(AI_DIR, "preview-editions.json"), JSON.stringify({ editions }, null, 1));
  stderr.write(`Wrote ${Object.keys(editions).length} editions to ai/preview-editions.json (git-ignored; localhost preview only).\n`);
} else if (cmd === "build") {
  if (!pass) die("Set ASSISTANT_PASSPHRASE.");
  const existing = await readExisting(pass, out);
  const fresh = await fromNotes(notes, only);
  const merged = trim({ ...existing, ...fresh });
  await writeFile(out, JSON.stringify(await encrypt(pass, merged)) + "\n");
  stderr.write(`Encrypted ${Object.keys(merged).length} editions (${Object.keys(fresh).length} from notes, ${Object.keys(existing).length} already in the archive).\n`);
} else if (cmd === "dump") {
  if (!pass) die("Set ASSISTANT_PASSPHRASE.");
  const editions = await readExisting(pass, out);
  for (const d of Object.keys(editions).sort()) stdout.write(`${d}  ${editions[d].lead ? editions[d].lead.headline.slice(0, 90) : "(no lead)"}\n`);
} else {
  die("Usage: editions.mjs build|preview|dump");
}
