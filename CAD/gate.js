/* Unlock for the CAD gallery. Uses the same shared code and the same key as
   /calendar, /email, and /assistant: /assistant/crypto.js and /private/gate.js.
   One key file, one saved copy per device (localStorage "wd-assistant-device").
   The model list (models.enc.json) is encrypted with that same key, so it is
   not readable until a device has unlocked. */
const MODELS_SRC = "models.enc.json";

async function loadModels(secret) {
  let res;
  try {
    res = await fetch(`${MODELS_SRC}?v=${Date.now()}`, { cache: "no-store" });
  } catch (err) {
    throw new Error("Couldn’t download the model list. Check your connection and try again.");
  }
  if (!res.ok) throw new Error("The model list couldn’t be downloaded. Try again.");
  const file = await res.json();
  try {
    const { data } = await window.AssistantCrypto.unlock(file, secret);
    return data.models || [];
  } catch (err) {
    throw new Error((err && err.message) || "This key didn’t open the model list.");
  }
}

async function onReady(ctx) {
  if (!ctx.secret) {
    // Opened from this tab's session copy but no saved key on this device: ask again.
    window.AssistantCrypto.clearSession();
    location.reload();
    return;
  }
  const models = await loadModels(ctx.secret);
  document.documentElement.classList.add("cad-unlocked");
  document.getElementById("app")?.setAttribute("hidden", "");
  document.getElementById("gallery-content")?.removeAttribute("hidden");
  const lock = document.getElementById("lock");
  if (lock) {
    lock.hidden = false;
    lock.addEventListener("click", () => window.WdGate.lock());
  }
  const { init } = await import("./gallery.js?v=5");
  init(models);
}

window.WdGate.open({ title: "CAD", kicker: "private", onReady });
