#!/usr/bin/env node
/**
 * Encrypt or decrypt the CAD gallery model list (CAD/models.enc.json).
 *
 * Same envelope and key as assistant/data.enc.json (AES-GCM, PBKDF2-SHA256,
 * 600000 iterations, one passphrase), so /CAD opens with the same key file as
 * /calendar, /email and /assistant. The passphrase comes only from
 * ASSISTANT_PASSPHRASE, never from argv.
 *
 *   ASSISTANT_PASSPHRASE='…' node CAD/tools/models-vault.mjs decrypt CAD/models.enc.json /tmp/models.json
 *   (edit /tmp/models.json; keep it out of the repo)
 *   ASSISTANT_PASSPHRASE='…' node CAD/tools/models-vault.mjs encrypt /tmp/models.json CAD/models.enc.json
 *
 * The plaintext is a JSON array (or {models: [...]}) in the format described
 * in CAD/README.md. Inside the vault it is stored as {date, models} because
 * the shared unlock code expects a date field.
 */
import { readFile, writeFile } from "node:fs/promises";
import { argv, env, exit, stderr } from "node:process";

const ITERATIONS = 600000;
const b64 = (u8) => Buffer.from(u8).toString("base64");
const unb64 = (s) => new Uint8Array(Buffer.from(s, "base64"));
const die = (m) => { stderr.write(m + "\n"); exit(1); };

async function key(pass, salt, iterations, usage) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, [usage]);
}

const [cmd, input, output] = argv.slice(2);
const pass = env.ASSISTANT_PASSPHRASE;
if (!pass) die("Set ASSISTANT_PASSPHRASE.");
if (!["encrypt", "decrypt"].includes(cmd) || !input || !output) die("Usage: models-vault.mjs encrypt|decrypt <in> <out>");
if (input === output) die("Refusing to overwrite the input.");

if (cmd === "encrypt") {
  const raw = JSON.parse(await readFile(input, "utf8"));
  const models = Array.isArray(raw) ? raw : raw.models;
  if (!Array.isArray(models) || !models.every((m) => m && m.name && m.file)) die("Every model needs a name and a file.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await key(pass, salt, ITERATIONS, "encrypt");
  const plain = new TextEncoder().encode(JSON.stringify({ date: new Date().toISOString().slice(0, 10), models }));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, plain));
  await writeFile(output, JSON.stringify({ v: 1, alg: "AES-GCM", kdf: "PBKDF2-SHA256", iterations: ITERATIONS, salt: b64(salt), iv: b64(iv), ciphertext: b64(cipher) }) + "\n");
  stderr.write(`Encrypted ${models.length} models.\n`);
} else {
  const f = JSON.parse(await readFile(input, "utf8"));
  const k = await key(pass, unb64(f.salt), f.iterations, "decrypt");
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(f.iv) }, k, unb64(f.ciphertext)); }
  catch { die("Could not decrypt. Check ASSISTANT_PASSPHRASE."); }
  const { models } = JSON.parse(new TextDecoder().decode(plain));
  await writeFile(output, JSON.stringify(models, null, 2) + "\n");
  stderr.write(`Decrypted ${models.length} models.\n`);
}
