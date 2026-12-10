const DEFAULT_ORIGINS = ["https://warrendaisey.com", "https://www.warrendaisey.com"];

export function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  const extra = String(env.ALLOWED_ORIGINS || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (DEFAULT_ORIGINS.concat(extra).includes(origin)) return origin;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return "";
}

export function json(data, status, origin) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,PATCH,DELETE,OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Authorization,Content-Type,Accept";
    headers["Access-Control-Max-Age"] = "86400";
    headers.Vary = "Origin";
  }
  return new Response(status === 204 || status === 304 ? null : JSON.stringify(data), { status, headers });
}

export function preflight(request, env) {
  const origin = allowedOrigin(request, env);
  if (!origin) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: json(null, 204, origin).headers });
}

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function authorize(request, env) {
  const expected = String(env.ASSISTANT_KEY_SHA256 || "").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(expected)) {
    return { ok: false, status: 503, error: "This worker has no assistant key configured yet." };
  }
  const header = request.headers.get("Authorization") || "";
  const got = header.replace(/^Bearer\s+/i, "").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(got) || !timingSafeEqual(got, expected)) {
    return { ok: false, status: 401, error: "That key didn't work." };
  }
  return { ok: true };
}

export function guard(request, env) {
  const origin = allowedOrigin(request, env);
  if (request.method === "OPTIONS") return { response: preflight(request, env) };
  if (!origin && request.headers.get("Origin")) {
    return { response: json({ error: "This origin can’t call the worker." }, 403, "") };
  }
  const auth = authorize(request, env);
  if (!auth.ok) return { response: json({ error: auth.error }, auth.status, origin), origin };
  return { origin };
}
