/* NFC Studio (/nfc/) — Warren's 100% Free Talking Tags & Dynamic NFC Manager.
   Unlocks via /private/gate.js (WdGate) and talks to https://wd-nfc.wtdaisey.workers.dev. */
(function () {
  "use strict";

  var ENDPOINT = "https://wd-nfc.wtdaisey.workers.dev";
  var ACTIONS_APP_URL = "https://apps.apple.com/us/app/actions/id1586435171";
  var NFC_TOOLS_URL = "https://apps.apple.com/us/app/nfc-tools/id1252962749";

  var TYPE_META = {
    voice: { icon: "🔊", label: "Talking Tag" },
    redirect: { icon: "🔗", label: "Dynamic Link" },
    note: { icon: "📝", label: "Info Card" },
    vcard: { icon: "👤", label: "Contact Card" },
    wifi: { icon: "📶", label: "Wi-Fi Share" }
  };

  var S = {
    secret: "",
    bearer: "",
    tags: [],
    loading: false,
    saving: false,
    activeType: "voice",
    editingTag: null,
    filterType: "all",
    search: "",
    // Recorder state
    recording: false,
    recStartedAt: 0,
    recTimerId: 0,
    recElapsed: 0,
    mediaRecorder: null,
    mediaStream: null,
    audioCtx: null,
    analyser: null,
    meterRaf: 0,
    recChunks: [],
    pendingBlob: null,
    pendingMime: "",
    pendingPreviewUrl: "",
    pendingDuration: 0,
    lastFailedUpload: null,
    // Form state
    form: {
      title: "",
      speakerNote: "",
      transcript: "",
      targetUrl: "",
      description: "",
      noteBody: "",
      linkUrl: "",
      linkLabel: "",
      fullName: "",
      phone: "",
      email: "",
      org: "",
      role: "",
      website: "",
      vcardNote: "",
      ssid: "",
      password: "",
      security: "WPA",
      wifiNote: ""
    }
  };

  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "cls") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "html") el.innerHTML = v;
      else if (k === "on") {
        Object.keys(v).forEach(function (ev) { el.addEventListener(ev, v[ev]); });
      } else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, String(v));
    });
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child == null || child === false) continue;
      if (Array.isArray(child)) {
        child.forEach(function (c) {
          if (c == null || c === false) return;
          el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
        });
      } else {
        el.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
      }
    }
    return el;
  }

  function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

  var toastTimer = 0;
  function toast(msg) {
    var el = document.getElementById("nfc-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3200);
  }

  function sha256Hex(text) {
    var bytes = new TextEncoder().encode(text);
    return crypto.subtle.digest("SHA-256", bytes).then(function (buf) {
      var view = new Uint8Array(buf);
      var hex = "";
      for (var i = 0; i < view.length; i++) hex += view[i].toString(16).padStart(2, "0");
      return hex;
    });
  }

  function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ Accept: "application/json" }, opts.headers || {});
    if (S.bearer) headers.Authorization = "Bearer " + S.bearer;
    var body = opts.body;
    if (body && typeof body === "object" && !(body instanceof Blob) && !(body instanceof Uint8Array) && !(body instanceof ArrayBuffer)) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }
    return fetch(ENDPOINT + path, {
      method: opts.method || "GET",
      headers: headers,
      body: body,
      mode: "cors",
      credentials: "omit",
      cache: "no-store"
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error((data && data.error) || ("Request failed (" + res.status + ")"));
        return data;
      });
    });
  }

  function fmtDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    } catch (e) { return ""; }
  }

  function fmtTimer(sec) {
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast(okMsg || "Copied!");
      }).catch(function () {
        fallbackCopy(text, okMsg);
      });
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); toast(okMsg || "Copied!"); }
    catch (e) { toast("Copy failed — select and copy manually."); }
    document.body.removeChild(ta);
  }

  function resetForm(keepType) {
    S.editingTag = null;
    if (!keepType) S.activeType = "voice";
    clearPendingAudio();
    S.lastFailedUpload = null;
    S.form = {
      title: "", speakerNote: "", transcript: "",
      targetUrl: "", description: "",
      noteBody: "", linkUrl: "", linkLabel: "",
      fullName: "", phone: "", email: "", org: "", role: "", website: "", vcardNote: "",
      ssid: "", password: "", security: "WPA", wifiNote: ""
    };
  }

  function loadTagIntoEditor(tag) {
    S.editingTag = tag;
    S.activeType = tag.type || "voice";
    clearPendingAudio();
    S.lastFailedUpload = null;
    var p = tag.payload || {};
    S.form = {
      title: tag.title || "",
      speakerNote: p.speakerNote || "",
      transcript: tag.transcript || "",
      targetUrl: p.targetUrl || "",
      description: p.description || "",
      noteBody: p.body || "",
      linkUrl: p.linkUrl || "",
      linkLabel: p.linkLabel || "",
      fullName: p.fullName || "",
      phone: p.phone || "",
      email: p.email || "",
      org: p.org || "",
      role: p.role || "",
      website: p.website || "",
      vcardNote: p.note || "",
      ssid: p.ssid || "",
      password: p.password || "",
      security: p.security || "WPA",
      wifiNote: p.note || ""
    };
    render();
    var builder = document.getElementById("nfc-builder-card");
    if (builder) builder.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- Audio Recording ---------- */
  function clearPendingAudio() {
    if (S.pendingPreviewUrl) {
      URL.revokeObjectURL(S.pendingPreviewUrl);
      S.pendingPreviewUrl = "";
    }
    S.pendingBlob = null;
    S.pendingMime = "";
    S.pendingDuration = 0;
  }

  function pickAudioMime() {
    if (typeof MediaRecorder === "undefined") return "";
    var candidates = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
    for (var i = 0; i < candidates.length; i++) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(candidates[i])) return candidates[i];
    }
    return "";
  }

  function stopMicHardware() {
    if (S.meterRaf) { cancelAnimationFrame(S.meterRaf); S.meterRaf = 0; }
    if (S.recTimerId) { clearInterval(S.recTimerId); S.recTimerId = 0; }
    if (S.audioCtx) { S.audioCtx.close().catch(function () {}); S.audioCtx = null; S.analyser = null; }
    if (S.mediaStream) {
      S.mediaStream.getTracks().forEach(function (t) { t.stop(); });
      S.mediaStream = null;
    }
  }

  function animateMeter() {
    var bars = document.querySelectorAll(".rec-bar");
    if (!S.recording || !S.analyser || !bars.length) return;
    var data = new Uint8Array(S.analyser.frequencyBinCount);
    S.analyser.getByteFrequencyData(data);
    for (var i = 0; i < bars.length; i++) {
      var val = data[Math.min(data.length - 1, i * 3 + 1)] || 0;
      var px = Math.max(5, Math.min(26, Math.round((val / 255) * 26)));
      bars[i].style.height = px + "px";
    }
    S.meterRaf = requestAnimationFrame(animateMeter);
  }

  function toggleRecording() {
    if (S.recording) {
      if (S.mediaRecorder && S.mediaRecorder.state !== "inactive") {
        S.mediaRecorder.stop();
      }
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast("Microphone not available in this browser — you can upload an audio file below.");
      return;
    }
    clearPendingAudio();
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      S.mediaStream = stream;
      S.recChunks = [];
      var mime = pickAudioMime();
      var mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      S.mediaRecorder = mr;
      S.pendingMime = mime || mr.mimeType || "audio/webm";
      mr.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) S.recChunks.push(ev.data);
      };
      mr.onstop = function () {
        var elapsed = (Date.now() - S.recStartedAt) / 1000;
        S.recording = false;
        stopMicHardware();
        var blob = new Blob(S.recChunks, { type: S.pendingMime || "audio/webm" });
        if (blob.size > 64) {
          S.pendingBlob = blob;
          S.pendingDuration = Math.max(0.5, Math.round(elapsed * 10) / 10);
          S.pendingPreviewUrl = URL.createObjectURL(blob);
        }
        render();
      };

      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          S.audioCtx = new AC();
          var src = S.audioCtx.createMediaStreamSource(stream);
          S.analyser = S.audioCtx.createAnalyser();
          S.analyser.fftSize = 64;
          src.connect(S.analyser);
        }
      } catch (e) {}

      S.recording = true;
      S.recStartedAt = Date.now();
      S.recElapsed = 0;
      mr.start(250);
      render();
      animateMeter();
      S.recTimerId = setInterval(function () {
        S.recElapsed = (Date.now() - S.recStartedAt) / 1000;
        var el = document.getElementById("nfc-rec-timer");
        if (el) el.textContent = "Recording " + fmtTimer(S.recElapsed) + " (tap Stop when done)";
        if (S.recElapsed >= 90 && S.recording && S.mediaRecorder) S.mediaRecorder.stop();
      }, 200);
    }).catch(function () {
      toast("Mic permission denied. Allow microphone access or upload an audio file.");
    });
  }

  /* ---------- Save & CRUD ---------- */
  function buildPayloadFromForm() {
    var f = S.form;
    if (S.activeType === "redirect") {
      return { targetUrl: f.targetUrl.trim(), description: f.description.trim() };
    }
    if (S.activeType === "note") {
      return { body: f.noteBody.trim(), linkUrl: f.linkUrl.trim(), linkLabel: f.linkLabel.trim() };
    }
    if (S.activeType === "vcard") {
      return {
        fullName: f.fullName.trim(),
        phone: f.phone.trim(),
        email: f.email.trim(),
        org: f.org.trim(),
        role: f.role.trim(),
        website: f.website.trim(),
        note: f.vcardNote.trim()
      };
    }
    if (S.activeType === "wifi") {
      return {
        ssid: f.ssid.trim(),
        password: f.password,
        security: f.security || "WPA",
        note: f.wifiNote.trim()
      };
    }
    return { speakerNote: f.speakerNote.trim(), durationSec: S.pendingDuration || 0 };
  }

  function uploadAudioToTag(tagId, blob, mime, durationSec) {
    return api("/api/tags/" + encodeURIComponent(tagId) + "/audio?duration=" + encodeURIComponent(durationSec || 0), {
      method: "POST",
      headers: { "Content-Type": mime || blob.type || "audio/webm" },
      body: blob
    });
  }

  function saveTag(ev) {
    if (ev) ev.preventDefault();
    if (S.saving) return;
    var type = S.activeType;
    var payload = buildPayloadFromForm();

    if (type === "redirect" && !/^https?:\/\//i.test(payload.targetUrl || "")) {
      toast("Enter a valid https:// or http:// destination URL.");
      return;
    }
    if (type === "voice" && !S.editingTag && !S.pendingBlob) {
      toast("Tap Record (or pick an audio file) first to create a Talking Tag.");
      return;
    }
    if (type === "wifi" && !payload.ssid) {
      toast("Enter the Wi-Fi network name (SSID).");
      return;
    }

    S.saving = true;
    S.lastFailedUpload = null;
    render();

    var title = S.form.title.trim() || (
      type === "vcard" ? (payload.fullName || "Contact Card") :
      type === "wifi" ? (payload.ssid || "Wi-Fi Network") :
      type === "voice" ? "Talking Tag" :
      type === "redirect" ? "Dynamic Link" : "Quick Note"
    );

    var req = S.editingTag
      ? api("/api/tags/" + encodeURIComponent(S.editingTag.id), {
          method: "PATCH",
          body: { type: type, title: title, payload: payload, transcript: S.form.transcript.trim() }
        })
      : api("/api/tags", {
          method: "POST",
          body: { type: type, title: title, payload: payload, transcript: S.form.transcript.trim() }
        });

    req.then(function (res) {
      var saved = res.tag;
      if (type === "voice" && S.pendingBlob) {
        var blob = S.pendingBlob;
        var mime = S.pendingMime || blob.type || "audio/webm";
        var dur = S.pendingDuration;
        return uploadAudioToTag(saved.id, blob, mime, dur).then(function (upRes) {
          return { tag: upRes.tag, wasNew: !S.editingTag, transcribed: upRes.transcriptStatus === "ok" };
        }).catch(function (err) {
          S.lastFailedUpload = { tagId: saved.id, blob: blob, mime: mime, duration: dur };
          throw new Error("Tag created, but audio upload failed (" + err.message + "). Tap Retry Upload.");
        });
      }
      return { tag: saved, wasNew: !S.editingTag, transcribed: false };
    }).then(function (outcome) {
      S.saving = false;
      var savedTag = outcome.tag;
      resetForm(true);
      return refreshTags().then(function () {
        if (outcome.wasNew) {
          toast(outcome.transcribed ? "Saved & auto-transcribed! Ready to write to NFC." : "Tag saved! Ready to write to NFC.");
          openWriteModal(savedTag);
        } else {
          toast("Tag updated live — no NFC rewrite needed!");
        }
      });
    }).catch(function (err) {
      S.saving = false;
      toast(err.message || "Could not save tag.");
      render();
    });
  }

  function retryFailedUpload() {
    if (!S.lastFailedUpload || S.saving) return;
    var u = S.lastFailedUpload;
    S.saving = true;
    render();
    uploadAudioToTag(u.tagId, u.blob, u.mime, u.duration).then(function (upRes) {
      S.saving = false;
      S.lastFailedUpload = null;
      resetForm(true);
      return refreshTags().then(function () {
        toast("Audio uploaded & transcribed!");
        openWriteModal(upRes.tag);
      });
    }).catch(function (err) {
      S.saving = false;
      toast("Retry failed: " + err.message);
      render();
    });
  }

  function deleteTag(tag) {
    if (!window.confirm('Delete "' + tag.title + '"? Any NFC sticker pointing to it will show "Tag not found".')) return;
    api("/api/tags/" + encodeURIComponent(tag.id), { method: "DELETE" }).then(function () {
      if (S.editingTag && S.editingTag.id === tag.id) resetForm(true);
      toast("Tag deleted.");
      return refreshTags();
    }).catch(function (err) {
      toast(err.message || "Delete failed.");
    });
  }

  function refreshTags() {
    S.loading = true;
    render();
    return api("/api/tags").then(function (data) {
      S.tags = Array.isArray(data.tags) ? data.tags : [];
      S.loading = false;
      render();
    }).catch(function (err) {
      S.loading = false;
      toast(err.message || "Couldn't load tags.");
      render();
    });
  }

  /* ---------- Write to NFC Modal & Setup Guide ---------- */
  function closeModal() {
    var root = document.getElementById("nfc-modal-root");
    if (root) clear(root);
  }

  function downloadQrSvg(tag) {
    if (!window.WdQR) return;
    var svg = WdQR.toSvg(tag.shortUrl, { quiet: 3 });
    var blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "nfc-" + tag.id + ".svg";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function openWriteModal(tag) {
    var root = document.getElementById("nfc-modal-root");
    if (!root) return;
    clear(root);

    var hasWebNfc = typeof window.NDEFReader === "function";
    var shortcutUrl = "shortcuts://run-shortcut?name=" + encodeURIComponent("Write NFC Tag") + "&input=text&text=" + encodeURIComponent(tag.shortUrl);
    var statusEl = h("p", { cls: "write-status", text: "" });

    function writeWithWebNfc() {
      if (!hasWebNfc) {
        statusEl.textContent = "Direct Web NFC requires Android Chrome. Use the iPhone Shortcut or NFC Tools below.";
        return;
      }
      statusEl.textContent = "Hold a blank NFC sticker to the back of your Android phone…";
      try {
        var ndef = new window.NDEFReader();
        ndef.write({ records: [{ recordType: "url", data: tag.shortUrl }] }).then(function () {
          statusEl.textContent = "✅ Written! Tap the sticker anytime to test it.";
          toast("NFC tag written!");
        }).catch(function (err) {
          statusEl.textContent = "Write canceled or failed: " + (err && err.message || err);
        });
      } catch (e) {
        statusEl.textContent = "Web NFC error: " + (e && e.message || e);
      }
    }

    var qrSvg = window.WdQR ? WdQR.toSvg(tag.shortUrl, { quiet: 3 }) : "";

    var sheet = h("div", { cls: "modal-sheet", role: "dialog", "aria-modal": "true", "aria-label": "Write NFC Tag" },
      h("div", { cls: "modal-head" },
        h("h2", { text: "Write Tag: " + tag.title }),
        h("button", { cls: "btn btn-sm", type: "button", text: "✕ Close", on: { click: closeModal } })
      ),
      h("div", { cls: "superpower-banner", style: "margin-bottom:14px;" },
        h("span", { cls: "sp-icon", text: "⚡" }),
        h("div", {},
          h("strong", { text: "Write once, update forever: " }),
          h("span", { text: "This permanent short URL fits on any NTAG213/215/216 sticker. Later, re-record or edit the tag here and the sticker updates instantly without rewriting." })
        )
      ),
      h("div", { cls: "tag-url-row", style: "margin-bottom:14px;" },
        h("code", { cls: "tag-url-code", text: tag.shortUrl }),
        h("button", { cls: "btn btn-sm btn-primary", type: "button", text: "Copy URL", on: { click: function () { copyText(tag.shortUrl, "Tag URL copied!"); } } })
      ),
      // Android Web NFC
      h("div", { cls: "write-section" },
        h("h3", { text: "🤖 Android Chrome — 1-Tap Direct Write" }),
        h("p", { text: hasWebNfc ? "Web NFC is ready on this device. Tap below and hold your sticker to the phone." : "Open this page in Chrome on Android for 1-tap direct NFC writing with zero extra apps." }),
        h("button", {
          cls: "btn btn-green",
          type: "button",
          disabled: !hasWebNfc,
          text: hasWebNfc ? "📡 Write to NFC Tag Now" : "📡 Direct Web NFC (Android Chrome)",
          on: { click: writeWithWebNfc }
        }),
        statusEl
      ),
      // iPhone 1-Tap Shortcut
      h("div", { cls: "write-section" },
        h("h3", { text: "🍎 iPhone — 1-Tap Shortcut (100% Free, iOS 26+)" }),
        h("p", { text: "Uses Apple Shortcuts + the free Actions app by Sindre Sorhus (no $99 Apple Developer account needed)." }),
        h("div", { cls: "tag-actions", style: "margin-bottom:8px;" },
          h("a", { cls: "btn btn-primary", href: shortcutUrl, text: "📲 Write via iPhone Shortcut" }),
          h("a", { cls: "btn btn-sm", href: ACTIONS_APP_URL, target: "_blank", rel: "noopener noreferrer", text: "Get Free Actions App ↗" })
        ),
        h("details", {},
          h("summary", { style: "cursor:pointer;font-size:0.83rem;font-weight:700;color:var(--nfc-accent);", text: "1-minute one-time Shortcut setup" }),
          h("ol", {},
            h("li", { text: 'Install the free "Actions" app by Sindre Sorhus from the App Store and open it once.' }),
            h("li", { text: 'Open Apple Shortcuts → tap + → name the shortcut exactly: Write NFC Tag' }),
            h("li", { text: 'Add action "Write NFC Tag" (from Actions), set its value to "Shortcut Input", type URL. Done! Now the button above writes any tag in 1 tap.' })
          )
        )
      ),
      // iPhone Universal Free Fallback (NFC Tools)
      h("div", { cls: "write-section" },
        h("h3", { text: "📱 iPhone (Any iOS) — Free NFC Tools App" }),
        h("p", { text: "Works on every iPhone with NFC (iPhone 7/XS and newer) using the free NFC Tools app by wakdev." }),
        h("ol", {},
          h("li", { text: 'Tap "Copy URL" above.' }),
          h("li", { text: 'Open NFC Tools → Write → Add a record → URL / URI → Paste → OK.' }),
          h("li", { text: 'Tap Write and hold the top of your iPhone to the NFC sticker.' })
        ),
        h("div", { cls: "tag-actions" },
          h("button", { cls: "btn btn-sm", type: "button", text: "📋 Copy Tag URL", on: { click: function () { copyText(tag.shortUrl, "Tag URL copied for NFC Tools!"); } } }),
          h("a", { cls: "btn btn-sm", href: NFC_TOOLS_URL, target: "_blank", rel: "noopener noreferrer", text: "Get Free NFC Tools ↗" })
        )
      ),
      // QR Code Fallback
      h("div", { cls: "write-section" },
        h("h3", { text: "🏁 Scannable QR Code Fallback" }),
        h("div", { cls: "qr-wrap" },
          h("div", { cls: "qr-box", html: qrSvg }),
          h("div", { style: "flex:1;min-width:160px;" },
            h("p", { text: "Print or share this QR code so even phones without NFC can scan the exact same dynamic tag." }),
            h("div", { cls: "tag-actions" },
              h("button", { cls: "btn btn-sm", type: "button", text: "⬇ Download SVG", on: { click: function () { downloadQrSvg(tag); } } }),
              h("a", { cls: "btn btn-sm", href: tag.shortUrl + "?preview=1", target: "_blank", rel: "noopener noreferrer", text: "Open Tag Page ↗" })
            )
          )
        )
      )
    );

    var backdrop = h("div", {
      cls: "modal-backdrop",
      on: { click: function (e) { if (e.target === backdrop) closeModal(); } }
    }, sheet);
    root.appendChild(backdrop);
  }

  function openSetupGuideModal() {
    var root = document.getElementById("nfc-modal-root");
    if (!root) return;
    clear(root);

    var sheet = h("div", { cls: "modal-sheet", role: "dialog", "aria-modal": "true", "aria-label": "Free NFC Setup Guide" },
      h("div", { cls: "modal-head" },
        h("h2", { text: "How to Write NFC Tags for $0" }),
        h("button", { cls: "btn btn-sm", type: "button", text: "✕ Close", on: { click: closeModal } })
      ),
      h("div", { cls: "write-section" },
        h("h3", { text: "Why this costs $0 (no $99 Apple Developer account)" }),
        h("p", { text: "Safari on iPhone can't write NFC tags directly, and a free Apple ID can't sign Core NFC apps. NFC Studio solves this two ways:" }),
        h("ol", {},
          h("li", { text: "Every tag gets a permanent short URL hosted free on Cloudflare Workers. Anyone who taps your tag hears the audio or sees the card with ZERO app install." }),
          h("li", { text: "You only write that short URL to a blank NTAG sticker ONCE (using the free iPhone Shortcut + Actions app, free NFC Tools, or Android Chrome). After that, you can re-record audio or edit links right here anytime without ever rewriting the sticker!" })
        )
      ),
      h("div", { cls: "write-section" },
        h("h3", { text: "🍎 Option A: iPhone 1-Tap Shortcut (iOS 26+, Free)" }),
        h("ol", {},
          h("li", { text: 'Install the free "Actions" app by Sindre Sorhus from the App Store and open it once.' }),
          h("li", { text: 'In Apple Shortcuts, tap + and name the new shortcut exactly: Write NFC Tag' }),
          h("li", { text: 'Add the "Write NFC Tag" action (from Actions) and pass "Shortcut Input" as a URL.' }),
          h("li", { text: 'Back in NFC Studio, tap "Write to NFC" → "Write via iPhone Shortcut" on any tag!' })
        ),
        h("a", { cls: "btn btn-sm btn-primary", href: ACTIONS_APP_URL, target: "_blank", rel: "noopener noreferrer", text: "Open Actions on App Store ↗" })
      ),
      h("div", { cls: "write-section" },
        h("h3", { text: "📱 Option B: Free NFC Tools App (Any iPhone)" }),
        h("p", { text: "Works on any iOS version: tap Copy URL on any tag → open NFC Tools → Write → Add a record → URL / URI → Paste → Write." }),
        h("a", { cls: "btn btn-sm", href: NFC_TOOLS_URL, target: "_blank", rel: "noopener noreferrer", text: "Open NFC Tools on App Store ↗" })
      ),
      h("div", { cls: "write-section" },
        h("h3", { text: "🤖 Option C: Android Chrome (Direct 1-Tap)" }),
        h("p", { text: "Just open warrendaisey.com/nfc/ in Chrome on Android and tap Write to NFC Tag — Web NFC writes directly with no extra app." })
      )
    );

    var backdrop = h("div", {
      cls: "modal-backdrop",
      on: { click: function (e) { if (e.target === backdrop) closeModal(); } }
    }, sheet);
    root.appendChild(backdrop);
  }

  /* ---------- Render ---------- */
  function inputField(label, key, opts) {
    opts = opts || {};
    var el = opts.textarea
      ? h("textarea", {
          placeholder: opts.placeholder || "",
          on: { input: function (e) { S.form[key] = e.target.value; } }
        })
      : h("input", {
          type: opts.type || "text",
          placeholder: opts.placeholder || "",
          value: S.form[key] || "",
          on: { input: function (e) { S.form[key] = e.target.value; } }
        });
    if (opts.textarea) el.value = S.form[key] || "";
    return h("div", { cls: "field" }, h("label", { text: label }), el);
  }

  function renderBuilder() {
    var f = S.form;
    var tabs = Object.keys(TYPE_META).map(function (t) {
      return h("button", {
        cls: "type-tab" + (S.activeType === t ? " active" : ""),
        type: "button",
        text: TYPE_META[t].icon + " " + TYPE_META[t].label,
        on: { click: function () { S.activeType = t; render(); } }
      });
    });

    var bodyNodes = [];

    if (S.editingTag) {
      bodyNodes.push(
        h("div", { cls: "edit-banner" },
          h("span", { text: "Editing live tag (" + S.editingTag.id + ") — sticker URL stays the same!" }),
          h("button", { cls: "btn btn-sm", type: "button", text: "Cancel", on: { click: function () { resetForm(true); render(); } } })
        )
      );
    }

    if (S.activeType === "voice") {
      var bars = [];
      for (var i = 0; i < 14; i++) bars.push(h("span", { cls: "rec-bar" }));

      bodyNodes.push(
        h("div", { cls: "rec-box" },
          h("button", {
            cls: "rec-btn" + (S.recording ? " recording" : ""),
            type: "button",
            "aria-pressed": S.recording ? "true" : "false",
            text: S.recording ? "⏹ Stop Recording" : (S.editingTag ? "🎙 Tap to Re-Record Voice" : "🎙 Tap to Record Talking Tag"),
            on: { click: toggleRecording }
          }),
          S.recording ? h("div", { cls: "rec-meter", "aria-hidden": "true" }, bars) : null,
          h("p", {
            id: "nfc-rec-timer",
            cls: "rec-timer",
            text: S.recording
              ? "Recording " + fmtTimer(S.recElapsed) + " (tap Stop when done)"
              : (S.pendingBlob
                  ? "Ready to save (" + fmtTimer(S.pendingDuration) + " · " + Math.round(S.pendingBlob.size / 1024) + " KB) — auto-transcribes with free Whisper AI"
                  : "Speak your message. Anyone who taps the tag hears it + reads the transcript.")
          }),
          S.pendingPreviewUrl
            ? h("div", { cls: "rec-preview" },
                h("audio", { controls: true, playsinline: true, src: S.pendingPreviewUrl })
              )
            : null,
          h("div", { cls: "file-fallback" },
            "Or ",
            h("label", {},
              "upload an audio file",
              h("input", {
                type: "file",
                accept: "audio/*",
                on: {
                  change: function (e) {
                    var file = e.target.files && e.target.files[0];
                    if (!file) return;
                    clearPendingAudio();
                    S.pendingBlob = file;
                    S.pendingMime = file.type || "audio/mpeg";
                    S.pendingDuration = 0;
                    S.pendingPreviewUrl = URL.createObjectURL(file);
                    if (!S.form.title) S.form.title = file.name.replace(/\.[^.]+$/, "");
                    render();
                  }
                }
              })
            )
          )
        ),
        inputField("Tag Title", "title", { placeholder: "e.g. Coffee Maker Instructions, Front Door Note" }),
        inputField("Subtitle / Short Label (optional)", "speakerNote", { placeholder: "Shown under the title on the player page" }),
        S.editingTag ? inputField("Transcript (auto-filled by Whisper, editable)", "transcript", { textarea: true, placeholder: "Edit transcript text..." }) : null
      );
    } else if (S.activeType === "redirect") {
      bodyNodes.push(
        inputField("Tag Name", "title", { placeholder: "e.g. Business Card Link, Wi-Fi Menu" }),
        inputField("Destination URL (change anytime without rewriting sticker)", "targetUrl", { type: "url", placeholder: "https://warrendaisey.com" }),
        inputField("Note (optional)", "description", { placeholder: "Where this sticker is placed" })
      );
    } else if (S.activeType === "note") {
      bodyNodes.push(
        inputField("Card Title", "title", { placeholder: "e.g. Emergency Info, Laundry Instructions" }),
        inputField("Message (visitors can also tap Read Aloud)", "noteBody", { textarea: true, placeholder: "Write the text shown when someone taps this tag..." }),
        h("div", { cls: "field-row" },
          inputField("Optional Button Label", "linkLabel", { placeholder: "Open Guide" }),
          inputField("Optional Button URL", "linkUrl", { type: "url", placeholder: "https://..." })
        )
      );
    } else if (S.activeType === "vcard") {
      bodyNodes.push(
        inputField("Full Name", "fullName", { placeholder: "Warren Daisey" }),
        h("div", { cls: "field-row" },
          inputField("Phone", "phone", { type: "tel", placeholder: "+1 (555) 123-4567" }),
          inputField("Email", "email", { type: "email", placeholder: "you@example.com" })
        ),
        h("div", { cls: "field-row" },
          inputField("Company / Org", "org", { placeholder: "Company" }),
          inputField("Role / Title", "role", { placeholder: "Founder" })
        ),
        inputField("Website", "website", { type: "url", placeholder: "https://warrendaisey.com" }),
        inputField("Note", "vcardNote", { placeholder: "Nice meeting you!" })
      );
    } else if (S.activeType === "wifi") {
      bodyNodes.push(
        inputField("Network Name (SSID)", "ssid", { placeholder: "GuestWiFi" }),
        h("div", { cls: "field-row" },
          inputField("Password", "password", { placeholder: "Network password" }),
          h("div", { cls: "field" },
            h("label", { text: "Security" }),
            h("select", {
              on: { change: function (e) { S.form.security = e.target.value; } }
            },
              h("option", { value: "WPA", selected: f.security === "WPA", text: "WPA / WPA2 / WPA3" }),
              h("option", { value: "WEP", selected: f.security === "WEP", text: "WEP" }),
              h("option", { value: "nopass", selected: f.security === "nopass", text: "Open (No Password)" })
            )
          )
        ),
        inputField("Note (optional)", "wifiNote", { placeholder: "Living room router" })
      );
    }

    return h("section", { id: "nfc-builder-card", cls: "card" },
      h("h2", { cls: "card-title" },
        h("span", { text: S.editingTag ? "Edit Tag" : "Create Free NFC Tag" }),
        S.editingTag ? h("span", { cls: "tag-badge", text: "Zero-Rewrite" }) : null
      ),
      h("div", { cls: "type-tabs", role: "tablist" }, tabs),
      h("form", { on: { submit: saveTag } },
        bodyNodes,
        h("div", { cls: "tag-actions", style: "margin-top:6px;" },
          h("button", {
            cls: "btn btn-primary",
            style: "flex:1;",
            type: "submit",
            disabled: S.saving || S.recording,
            text: S.saving
              ? (S.activeType === "voice" && S.pendingBlob ? "Uploading & Transcribing…" : "Saving…")
              : (S.editingTag ? "💾 Update Tag Live" : "✨ Save & Get NFC Link")
          }),
          S.lastFailedUpload
            ? h("button", { cls: "btn btn-green", type: "button", text: "↻ Retry Upload", on: { click: retryFailedUpload } })
            : null
        )
      )
    );
  }

  function renderTagCard(tag) {
    var meta = TYPE_META[tag.type] || { icon: "📡", label: tag.type };
    var excerpt = "";
    if (tag.type === "voice") {
      excerpt = tag.transcript ? '“' + tag.transcript + '”' : (tag.audioBytes ? "Voice recording (" + Math.round(tag.audioBytes / 1024) + " KB)" : "No audio recorded yet.");
    } else if (tag.type === "redirect") {
      excerpt = "→ " + ((tag.payload && tag.payload.targetUrl) || "");
    } else if (tag.type === "note") {
      excerpt = (tag.payload && tag.payload.body) || "";
    } else if (tag.type === "vcard") {
      var p = tag.payload || {};
      excerpt = [p.fullName, p.role, p.org, p.phone, p.email].filter(Boolean).join(" · ");
    } else if (tag.type === "wifi") {
      var w = tag.payload || {};
      excerpt = "SSID: " + (w.ssid || "") + " (" + (w.security === "nopass" ? "Open" : w.security || "WPA") + ")";
    }

    return h("article", { cls: "tag-card" },
      h("div", { cls: "tag-top" },
        h("div", { cls: "tag-title-wrap" },
          h("div", { cls: "tag-badge", text: meta.icon + " " + meta.label }),
          h("h3", { cls: "tag-name", text: tag.title })
        ),
        h("div", { cls: "tag-meta" },
          h("div", { text: tag.scanCount + (tag.scanCount === 1 ? " scan" : " scans") }),
          h("div", { text: fmtDate(tag.updatedAt) })
        )
      ),
      h("div", { cls: "tag-url-row" },
        h("code", { cls: "tag-url-code", text: tag.shortUrl }),
        h("button", { cls: "btn btn-sm", type: "button", text: "Copy", on: { click: function () { copyText(tag.shortUrl, "Copied tag URL!"); } } })
      ),
      excerpt ? h("p", { cls: "tag-excerpt", text: excerpt.length > 200 ? excerpt.slice(0, 197) + "…" : excerpt }) : null,
      tag.type === "voice" && tag.audioUrl
        ? h("audio", { cls: "tag-audio-mini", controls: true, preload: "none", src: tag.audioUrl })
        : null,
      h("div", { cls: "tag-actions" },
        h("button", { cls: "btn btn-sm btn-primary", type: "button", text: "📡 Write to NFC", on: { click: function () { openWriteModal(tag); } } }),
        h("button", { cls: "btn btn-sm", type: "button", text: tag.type === "voice" ? "🎙 Re-record / Edit" : "✏️ Edit Live", on: { click: function () { loadTagIntoEditor(tag); } } }),
        h("a", { cls: "btn btn-sm", href: tag.shortUrl + "?preview=1", target: "_blank", rel: "noopener noreferrer", text: "👁 Preview" }),
        h("button", { cls: "btn btn-sm btn-danger", type: "button", text: "Delete", on: { click: function () { deleteTag(tag); } } })
      )
    );
  }

  function renderLibrary() {
    var q = S.search.trim().toLowerCase();
    var filtered = S.tags.filter(function (t) {
      if (S.filterType !== "all" && t.type !== S.filterType) return false;
      if (!q) return true;
      var hay = (t.title + " " + t.transcript + " " + t.id + " " + JSON.stringify(t.payload || {})).toLowerCase();
      return hay.indexOf(q) >= 0;
    });

    var filters = [["all", "All (" + S.tags.length + ")"], ["voice", "🔊 Talking"], ["redirect", "🔗 Links"], ["note", "📝 Notes"], ["vcard", "👤 Contacts"], ["wifi", "📶 Wi-Fi"]];

    return h("section", { cls: "card" },
      h("h2", { cls: "card-title" },
        h("span", { text: "Your Dynamic NFC Tags" }),
        h("button", { cls: "btn btn-sm", type: "button", text: S.loading ? "Syncing…" : "↻ Refresh", on: { click: refreshTags } })
      ),
      h("div", { cls: "lib-toolbar" },
        h("input", {
          cls: "lib-search",
          type: "search",
          placeholder: "Search tags or transcripts…",
          value: S.search,
          on: { input: function (e) { S.search = e.target.value; render(); } }
        })
      ),
      h("div", { cls: "filter-pills" }, filters.map(function (fp) {
        return h("button", {
          cls: "filter-pill" + (S.filterType === fp[0] ? " active" : ""),
          type: "button",
          text: fp[1],
          on: { click: function () { S.filterType = fp[0]; render(); } }
        });
      })),
      filtered.length
        ? h("div", { cls: "tag-list" }, filtered.map(renderTagCard))
        : h("div", { cls: "empty-state" },
            h("div", { cls: "es-icon", text: "📡" }),
            h("h3", { text: S.tags.length ? "No matching tags" : "No NFC tags yet" }),
            h("p", { text: S.tags.length ? "Try clearing your search or filter." : "Record a Talking Tag or create a Dynamic Link on the left — then write its permanent URL to any sticker for free." })
          )
    );
  }

  function render() {
    var root = document.getElementById("nfc-root");
    if (!root) return;
    root.hidden = false;
    clear(root);

    var totalScans = S.tags.reduce(function (sum, t) { return sum + (Number(t.scanCount) || 0); }, 0);

    var header = h("header", { cls: "nfc-header" },
      h("div", { cls: "nfc-brand" },
        h("img", { cls: "nfc-logo", src: "favicon.svg", alt: "" }),
        h("div", {},
          h("h1", { text: "NFC Studio" }),
          h("p", { text: "100% Free Talking Tags & Dynamic NFC Manager" })
        )
      ),
      h("div", { cls: "nfc-header-actions" },
        h("span", { cls: "stat-pill" }, h("strong", { text: String(S.tags.length) }), " tags · ", h("strong", { text: String(totalScans) }), " scans"),
        h("button", { cls: "btn", type: "button", text: "📱 Free iPhone & Android Setup", on: { click: openSetupGuideModal } })
      )
    );

    var banner = h("div", { cls: "superpower-banner" },
      h("span", { cls: "sp-icon", text: "✨" }),
      h("div", {},
        h("strong", { text: "Zero-Rewrite Dynamic Tags: " }),
        h("span", { text: "Write a tag's short URL to an NFC sticker ONCE (free via iPhone Shortcut, free NFC Tools, or Android Chrome). Re-record audio or edit links anytime here — anyone who taps the sticker gets the update with no app install." })
      )
    );

    var grid = h("div", { cls: "studio-grid" }, renderBuilder(), renderLibrary());
    root.appendChild(header);
    root.appendChild(banner);
    root.appendChild(grid);
  }

  function start(secret) {
    S.secret = secret || "";
    var p = S.secret ? sha256Hex(S.secret) : Promise.resolve("");
    p.then(function (hex) {
      S.bearer = hex;
      render();
      refreshTags();
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (window.WdGate && typeof WdGate.open === "function") {
      WdGate.open({
        title: "NFC Studio",
        kicker: "private",
        onReady: function (ctx) {
          if (window.WdApi) WdApi.setSecret(ctx.secret);
          start(ctx.secret);
        }
      });
    } else {
      start("");
    }
  });
})();
