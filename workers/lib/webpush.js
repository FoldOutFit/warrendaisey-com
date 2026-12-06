/* Web Push (RFC 8291 / 8292) using Web Crypto, so a Worker can send it. */
const enc = new TextEncoder();
const MAX_PLAINTEXT = 3993;

export function toB64u(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 1) text += String.fromCharCode(bytes[i]);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64u(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hkdf(salt, ikm, info, bytes) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({
    name: "HKDF",
    hash: "SHA-256",
    salt,
    info
  }, key, bytes * 8));
}

export async function vapidAuthorization(endpoint, vapid, now = Date.now()) {
  const pub = fromB64u(vapid.publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("VAPID public key must be a 65-byte P-256 point.");
  const key = await crypto.subtle.importKey("jwk", {
    kty: "EC",
    crv: "P-256",
    x: toB64u(pub.slice(1, 33)),
    y: toB64u(pub.slice(33)),
    d: vapid.privateKey
  }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const exp = Math.floor(now / 1000) + 12 * 60 * 60;
  const claims = { aud: new URL(endpoint).origin, exp, sub: vapid.subject };
  const unsigned = `${toB64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })))}.${toB64u(enc.encode(JSON.stringify(claims)))}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${toB64u(new Uint8Array(sig))}, k=${vapid.publicKey}`;
}

export async function encryptPayload(plaintext, subscription) {
  if (plaintext.length > MAX_PLAINTEXT) throw new Error("That notification is too long.");
  const uaPublic = fromB64u(subscription.keys.p256dh);
  const authSecret = fromB64u(subscription.keys.auth);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const as = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(authSecret, ecdhSecret, concat([enc.encode("WebPush: info\0"), uaPublic, asPublic]), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat([plaintext, new Uint8Array([2])])));
  const header = new Uint8Array(86);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = 65;
  header.set(asPublic, 21);
  return concat([header, ciphertext]);
}

const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /\.notify\.windows\.com$/,
  /\.push\.apple\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^web\.push\.apple\.com$/
];

export function isSubscription(value) {
  if (!value || typeof value.endpoint !== "string" || !value.keys) return false;
  if (typeof value.keys.p256dh !== "string" || typeof value.keys.auth !== "string") return false;
  let url;
  try { url = new URL(value.endpoint); } catch (err) { return false; }
  return url.protocol === "https:" && PUSH_HOSTS.some((pattern) => pattern.test(url.hostname));
}

export async function sendPush(subscription, payload, vapid) {
  const headers = {
    Authorization: await vapidAuthorization(subscription.endpoint, vapid),
    TTL: "86400",
    Urgency: "high"
  };
  let body;
  if (payload != null) {
    body = await encryptPayload(enc.encode(payload), subscription);
    headers["Content-Encoding"] = "aes128gcm";
    headers["Content-Type"] = "application/octet-stream";
  }
  return fetch(subscription.endpoint, { method: "POST", headers, body });
}

export function vapidFromEnv(env) {
  const publicKey = String(env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = String(env.VAPID_PRIVATE_KEY || "").trim();
  const subject = String(env.VAPID_SUBJECT || "").trim();
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}
