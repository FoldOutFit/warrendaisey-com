import { isSubscription, sendPush, vapidFromEnv } from "./webpush.js";

async function digest(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function readPush(kv) {
  const saved = await kv.get("push-subs", "json");
  return Array.isArray(saved) ? saved : [];
}

export async function writePush(kv, list) {
  await kv.put("push-subs", JSON.stringify(list.slice(0, 20)));
}

export async function savePush(kv, subscription, prefs) {
  if (!isSubscription(subscription)) return { error: "That is not a push subscription." };
  const id = await digest(subscription.endpoint);
  const list = (await readPush(kv)).filter((item) => item.id !== id);
  list.push({
    id,
    endpoint: subscription.endpoint,
    keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
    prefs: prefs || {},
    updated: new Date().toISOString()
  });
  await writePush(kv, list);
  return { ok: true };
}

export async function deletePush(kv, endpoint) {
  const id = endpoint ? await digest(endpoint) : "";
  const list = (await readPush(kv)).filter((item) => item.id !== id && item.endpoint !== endpoint);
  await writePush(kv, list);
  return { ok: true };
}

export async function notifyAll(kv, env, message, filter) {
  const vapid = vapidFromEnv(env);
  if (!vapid) return { error: "Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT." };
  const payload = JSON.stringify(message);
  const list = await readPush(kv);
  const keep = [];
  let sent = 0;
  for (const item of list) {
    if (filter && !filter(item)) {
      keep.push(item);
      continue;
    }
    try {
      const res = await sendPush(item, payload, vapid);
      await res.body?.cancel();
      if (res.status === 404 || res.status === 410) continue;
      keep.push(item);
      if (res.ok || res.status === 201) sent += 1;
    } catch (err) {
      keep.push(item);
    }
  }
  await writePush(kv, keep);
  return { ok: true, sent };
}
