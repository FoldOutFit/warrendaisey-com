/* Shared unlock for the private apps.
   Uses assistant/crypto.js unchanged: same key file rules, same PBKDF2
   check against /assistant/data.enc.json, same localStorage key
   (wd-assistant-device) and the same session key. One successful unlock
   on this origin opens the assistant and these apps. A Home Screen icon
   keeps its own copy, same as Mail. */
(function (global) {
  var FILE_LIMIT = 65536;
  var SRC = "data.enc.json";
  var busy = false;
  var autoMiss = false;
  var pendingFile = null;
  var opts = null;

  function cryptoApi() {
    if (!global.AssistantCrypto) throw new Error("Unlock code failed to load.");
    return global.AssistantCrypto;
  }

  function standalone() {
    var nav = navigator;
    return !!(nav.standalone || (global.matchMedia && (
      matchMedia("(display-mode: standalone)").matches ||
      matchMedia("(display-mode: fullscreen)").matches
    )));
  }

  function setStatus(text, state) {
    var node = document.getElementById("gate-status");
    if (!node) return;
    node.textContent = text;
    node.dataset.state = state || "";
  }

  function setError(text) {
    var node = document.getElementById("gate-err");
    if (!node) return;
    node.textContent = text || "";
    node.hidden = !text;
  }

  function loadFile() {
    return fetch("/assistant/" + SRC + "?v=" + Date.now(), { cache: "no-store" }).then(function (res) {
      if (res.status === 404) {
        throw Object.assign(new Error("Today’s briefing hasn’t been published yet."), { code: "missing" });
      }
      return res.text().then(function (body) {
        if (!res.ok) throw Object.assign(new Error("Couldn’t download the briefing."), { code: "download" });
        try { return JSON.parse(body); }
        catch (e) { throw Object.assign(new Error("The briefing file wasn’t valid JSON."), { code: "format" }); }
      });
    }, function () {
      throw Object.assign(new Error("Couldn’t download the briefing. Check your connection and try again."), { code: "download" });
    });
  }

  function readKeyFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || file.size > FILE_LIMIT) {
        reject(Object.assign(new Error("Choose a small text file that contains only the passphrase."), { code: "file" }));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () {
        reject(Object.assign(new Error("Couldn’t read that key file."), { code: "file" }));
      };
      reader.onload = function () {
        resolve(typeof reader.result === "string" ? reader.result.trim() : "");
      };
      reader.readAsText(file, "UTF-8");
    });
  }

  /* The tab session only keeps the briefing's AES key, which cannot be turned
     back into the passphrase the workers need. So the passphrase is also kept
     for this tab (sessionStorage), and a copy is kept in localStorage for later
     visits. If localStorage cannot be written or was cleared, the tab copy
     still lets worker calls (Cookbook video links, Bullet Journal pages, sync)
     send the key after a reload. */
  var TAB_KEY = "wd-assistant-tab-secret";

  function readTab() {
    try { return sessionStorage.getItem(TAB_KEY) || ""; }
    catch (e) { return ""; }
  }

  function saveTab(value) {
    try { if (value) sessionStorage.setItem(TAB_KEY, value); } catch (e) {}
  }

  function clearTab() {
    try { sessionStorage.removeItem(TAB_KEY); } catch (e) {}
  }

  function secretNow() {
    var device = "";
    try { device = cryptoApi().readDevice() || ""; }
    catch (e) { device = ""; }
    return device || readTab();
  }

  function finish(data, passphrase) {
    var remembered = true;
    if (passphrase) {
      saveTab(passphrase);
      try { cryptoApi().saveDevice(passphrase); }
      catch (e) { remembered = false; }
    }
    var secret = passphrase || secretNow();
    if (secret && !passphrase) {
      saveTab(secret);
      try { if (!cryptoApi().readDevice()) cryptoApi().saveDevice(secret); } catch (e) {}
    }
    return cryptoApi().saveSession(SRC, pendingFile, data.key).catch(function () {}).then(function () {
      return handoff({ briefing: data.data, secret: secret }, passphrase && !remembered);
    });
  }

  function handoff(ctx, warn) {
    var mount = document.getElementById("app");
    if (mount) mount.hidden = true;
    return Promise.resolve(opts.onReady(ctx)).then(function () {
      if (warn) {
        var note = document.getElementById("app-toast");
        if (note) {
          note.hidden = false;
          note.textContent = "This phone couldn’t save the key, so the next visit will ask again.";
        }
      }
    }, function (err) {
      if (mount) mount.hidden = false;
      setStatus((err && err.message) || "This app couldn’t open.", "error");
    });
  }

  function reveal(message, state) {
    var form = document.getElementById("unlock");
    if (form) form.hidden = false;
    var forget = document.getElementById("forget-device");
    if (forget) forget.hidden = !secretNow();
    setStatus(message, state || "");
    setError("");
  }

  function unlockWith(passphrase) {
    if (!pendingFile || busy) return;
    if (!passphrase) {
      setError("Enter your passphrase or choose a key file.");
      return;
    }
    busy = true;
    var input = document.getElementById("passphrase");
    var fileInput = document.getElementById("key-file");
    var submit = document.querySelector("#unlock .unlock");
    if (submit) submit.disabled = true;
    setStatus("Unlocking… This can take a moment.", "");
    setError("");
    cryptoApi().unlock(pendingFile, passphrase).then(function (result) {
      if (input) input.value = "";
      if (fileInput) fileInput.value = "";
      autoMiss = false;
      return finish({ data: result.data, key: result.key }, passphrase);
    }).catch(function (err) {
      if (autoMiss && err && err.code === "passphrase") {
        cryptoApi().clearDevice();
        autoMiss = false;
        var forget = document.getElementById("forget-device");
        if (forget) forget.hidden = true;
      }
      setStatus("Choose the key file, or enter your passphrase.", "");
      setError((err && err.message) || "That passphrase did not unlock this briefing.");
      if (input) input.focus();
    }).then(function () {
      busy = false;
      if (submit) submit.disabled = false;
    });
  }

  function tryDevice() {
    var secret = secretNow();
    if (!secret) {
      autoMiss = false;
      reveal(promptCopy(), "");
      return Promise.resolve();
    }
    setStatus("Opening this phone’s saved key…", "");
    return cryptoApi().unlock(pendingFile, secret).then(function (result) {
      autoMiss = false;
      return finish({ data: result.data, key: result.key }, "");
    }, function () {
      autoMiss = true;
      reveal("Choose the key file, or enter your passphrase.", "error");
      setError("This phone’s saved key did not open this briefing. Choose the key file or enter the passphrase.");
    });
  }

  function promptCopy() {
    if (standalone() && !secretNow()) {
      return "This Home Screen app keeps its own key on this iPhone, separate from Safari. Choose your key file or enter your passphrase once.";
    }
    return "Choose the key file, or enter your passphrase.";
  }

  function noteCopy() {
    if (standalone()) {
      return "Safari and this Home Screen icon don’t share saved keys. After one unlock here, this icon opens on its own. It is the same key file as the daily assistant and Mail.";
    }
    return "After one unlock, this phone opens this app on its own. On iPhone, choose the key file once from Files, On My iPhone. The same key opens the daily assistant, Mail, and these apps.";
  }

  function markup() {
    var title = opts.title || "Private";
    var kicker = opts.kicker || "private";
    return '' +
      '<section id="gate" class="gate" aria-label="Unlock">' +
        '<div class="gate-card">' +
          '<p class="gate-kicker">' + escapeText(kicker) + '</p>' +
          '<h1>' + escapeText(title) + '</h1>' +
          '<p class="gate-status" id="gate-status" role="status">Loading today’s briefing…</p>' +
          '<p class="gate-err" id="gate-err" role="alert" hidden></p>' +
          '<form id="unlock" hidden>' +
            '<input type="text" name="username" value="warren" autocomplete="username" hidden aria-hidden="true" tabindex="-1">' +
            '<div class="field">' +
              '<label class="file-pick" for="key-file"><span>On iPhone, pick it from Files, On My iPhone</span><strong>Choose key file</strong>' +
              '<input id="key-file" class="key-file" type="file" accept="*/*"></label>' +
            '</div>' +
            '<p class="gate-or">or type it</p>' +
            '<div class="field">' +
              '<label for="passphrase"><span>Passphrase</span></label>' +
              '<div class="pass-row">' +
                '<input id="passphrase" name="password" type="password" autocomplete="current-password" required>' +
                '<button type="button" class="text-btn" id="toggle-pass" aria-pressed="false">Show</button>' +
              '</div>' +
            '</div>' +
            '<p class="device-note" id="gate-note"></p>' +
            '<button class="btn unlock" type="submit">Unlock</button>' +
            '<button type="button" class="text-btn forget" id="forget-device" hidden>Forget this phone</button>' +
          '</form>' +
        '</div>' +
      '</section>';
  }

  function escapeText(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function wire() {
    document.getElementById("gate-note").textContent = noteCopy();
    document.getElementById("unlock").addEventListener("submit", function (event) {
      event.preventDefault();
      unlockWith(document.getElementById("passphrase").value.trim());
    });
    document.getElementById("key-file").addEventListener("change", function () {
      var input = this;
      var file = input.files && input.files[0];
      if (!file || busy) return;
      readKeyFile(file).then(function (passphrase) {
        input.value = "";
        if (!passphrase) {
          setError("That key file was empty.");
          return;
        }
        unlockWith(passphrase);
      }, function (err) {
        input.value = "";
        setError((err && err.message) || "Couldn’t read that key file.");
      });
    });
    document.getElementById("toggle-pass").addEventListener("click", function () {
      var input = document.getElementById("passphrase");
      var show = input.type === "password";
      input.type = show ? "text" : "password";
      this.textContent = show ? "Hide" : "Show";
      this.setAttribute("aria-pressed", show ? "true" : "false");
    });
    document.getElementById("forget-device").addEventListener("click", function () {
      cryptoApi().clearDevice();
      cryptoApi().clearSession();
      clearTab();
      location.reload();
    });
  }

  function boot() {
    if (!global.crypto || !crypto.subtle) {
      setStatus("Unlocking needs a private browser connection (https).", "error");
      return;
    }
    setStatus("Loading today’s briefing…", "");
    loadFile().then(function (file) {
      pendingFile = file;
      var raw = cryptoApi().readSession(SRC, file);
      if (!raw) return tryDevice();
      setStatus("Unlocking this tab’s saved key…", "");
      return cryptoApi().decryptWithRaw(file, raw).then(function (data) {
        var secret = secretNow();
        if (!secret) {
          /* The briefing opens, but no passphrase is available for the workers.
             Ask for the key again instead of opening an app whose calls fail. */
          cryptoApi().clearSession();
          autoMiss = false;
          reveal("Enter your key once more so this app can reach its saved data.", "");
          return;
        }
        saveTab(secret);
        return handoff({ briefing: data, secret: secret }, false);
      }, function () {
        cryptoApi().clearSession();
        return tryDevice();
      });
    }, function (err) {
      setStatus((err && err.message) || "Couldn’t download the briefing.", "error");
    });
  }

  function open(options) {
    opts = options || {};
    if (typeof opts.onReady !== "function") throw new Error("Unlock needs a page to open.");
    document.documentElement.classList.toggle("theme-hud", opts.theme === "hud");
    var mount = document.getElementById("app");
    mount.hidden = false;
    mount.innerHTML = markup();
    wire();
    boot();
  }

  function lock() {
    try { cryptoApi().clearDevice(); cryptoApi().clearSession(); }
    catch (e) {}
    clearTab();
    location.reload();
  }

  global.WdGate = { open: open, lock: lock };
})(window);
