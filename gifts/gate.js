/* Unlock for the gift ideas page. Same key file, same shared code (/assistant/crypto.js and
   /private/gate.js) and same saved copy per device (localStorage "wd-assistant-device") as /CAD,
   /calendar and /email. The idea list (gifts.enc.json) is encrypted with that same key, so it is
   not readable until a device has unlocked. */
const SRC = "gifts.enc.json";

async function loadGifts(secret) {
  let res;
  try {
    res = await fetch(`${SRC}?v=${Date.now()}`, { cache: "no-store" });
  } catch (err) {
    throw new Error("Couldn’t download the gift ideas. Check your connection and try again.");
  }
  if (!res.ok) throw new Error("The gift ideas couldn’t be downloaded. Try again.");
  const file = await res.json();
  try {
    const { data } = await window.AssistantCrypto.unlock(file, secret);
    return data;
  } catch (err) {
    throw new Error((err && err.message) || "This key didn’t open the gift ideas.");
  }
}

async function onReady(ctx) {
  if (!ctx.secret) {
    window.AssistantCrypto.clearSession();
    location.reload();
    return;
  }
  const data = await loadGifts(ctx.secret);
  document.documentElement.classList.add("cad-unlocked");
  document.getElementById("app")?.setAttribute("hidden", "");
  document.getElementById("gallery-content")?.removeAttribute("hidden");
  const lock = document.getElementById("lock");
  if (lock) {
    lock.hidden = false;
    lock.addEventListener("click", () => window.WdGate.lock());
  }
  const { init } = await import("./gifts.js?v=2");
  init(data);
}

window.WdGate.open({ title: "Gifts", kicker: "private", onReady });
