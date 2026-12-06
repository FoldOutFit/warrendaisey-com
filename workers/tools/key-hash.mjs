import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node workers/tools/key-hash.mjs path/to/key.txt");
  process.exit(1);
}
const raw = await readFile(file);
let text = raw.toString("utf8");
if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
text = text.trim();
if (!text) {
  console.error("That key file is empty.");
  process.exit(1);
}
if (raw.byteLength > 65536) {
  console.error("Choose a small text file that contains only the passphrase.");
  process.exit(1);
}
process.stdout.write(createHash("sha256").update(text, "utf8").digest("hex") + "\n");
