/* New-mail push for the inbox.
   The wd-inbox source is not in this repo. After you deploy this worker,
   call POST /api/notify from the Gmail Pub/Sub handler inside wd-inbox.
   See workers/README.md. The inbox page also needs the small toggle in
   workers/wd-mail-push/client-snippet.js, because notifications have to be
   subscribed on the inbox origin. */
import { allowedOrigin, guard, json } from "../../lib/http.js";
import { deletePush, notifyAll, savePush } from "../../lib/pushstore.js";
import { vapidFromEnv } from "../../lib/webpush.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "wd-mail-push" }, 200, allowedOrigin(request, env));
    const gated = guard(request, env);
    if (gated.response) return gated.response;
    const origin = gated.origin;
    if (!env.MAIL) return json({ error: "Set the MAIL KV namespace id." }, 503, origin);
    const vapid = vapidFromEnv(env);
    if (url.pathname === "/api/push/key" && request.method === "GET") {
      if (!vapid) return json({ error: "Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT." }, 503, origin);
      return json({ publicKey: vapid.publicKey }, 200, origin);
    }
    if (url.pathname === "/api/push" && request.method === "POST") {
      const body = await request.json().catch(() => null);
      const saved = await savePush(env.MAIL, body && body.subscription, { enabled: true });
      if (saved.error) return json(saved, 400, origin);
      return json({ ok: true }, 200, origin);
    }
    if (url.pathname === "/api/push" && request.method === "DELETE") {
      const body = await request.json().catch(() => ({}));
      await deletePush(env.MAIL, body.endpoint || "");
      return json({ ok: true }, 200, origin);
    }
    if (url.pathname === "/api/notify" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const from = String(body.from || "New mail").slice(0, 120);
      const subject = String(body.subject || "").slice(0, 140);
      const result = await notifyAll(env.MAIL, env, {
        title: from,
        body: subject || "New message",
        url: "https://wd-inbox.wtdaisey.workers.dev/",
        tag: "mail"
      });
      if (result.error) return json(result, 503, origin);
      return json(result, 200, origin);
    }
    return json({ error: "Not found." }, 404, origin);
  }
};
