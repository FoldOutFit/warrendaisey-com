/* NFC Studio (/nfc/) — Warren's 100% Free Talking Tags & Dynamic NFC Manager.
   Open to anyone (no unlock or key). Talks to https://wd-nfc.wtdaisey.workers.dev. */
(function () {
  "use strict";

  var ENDPOINT = "https://wd-nfc.wtdaisey.workers.dev";
  var NFC_FORGE_URL = "https://apps.apple.com/us/app/nfc-forge-tag-reader-writer/id6801674087";
  var NFC_TOOLS_URL = "https://apps.apple.com/us/app/nfc-tools/id1252962749";
  var NXP_TAGWRITER_URL = "https://apps.apple.com/us/app/nfc-tagwriter-by-nxp/id1246143221";
  var WRITTEN_STORAGE_KEY = "wd-nfc-written-v1";

  var TYPE_META = {
    voice: { icon: "🔊", label: "Talking Tag" },
    redirect: { icon: "🔗", label: "Dynamic Link" },
    note: { icon: "📝", label: "Info Card" },
    vcard: { icon: "👤", label: "Contact Card" },
    wifi: { icon: "📶", label: "Wi-Fi Share" }
  };

  function loadWrittenMap() {
    try {
      var raw = window.localStorage && localStorage.getItem(WRITTEN_STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveWrittenMap(map) {
    try {
      if (window.localStorage) localStorage.setItem(WRITTEN_STORAGE_KEY, JSON.stringify(map));
    } catch (e) {}
  }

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
    writtenMap: loadWrittenMap(),
    quick: null,
    selectedIds: {},
    filterLabel: "all",
    photo: newPhotoState(null),
    // Active Quick-Tap auto-write abort flag
    qtAutoRunning: false,
    qtAutoSession: 0,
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
    loadError: "",
    loadSeq: 0,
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

  function safeHttp(value) {
    var raw = String(value == null ? "" : value).trim();
    if (!raw) return "";
    try {
      var url = new URL(raw, window.location.origin);
      if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    } catch (e) {}
    return "";
  }
  function safeMedia(value) {
    var raw = String(value == null ? "" : value).trim();
    if (/^blob:/i.test(raw) || /^data:(?:image|audio)\//i.test(raw)) return raw;
    return safeHttp(raw);
  }
  function tagHref(tag) {
    var url = safeHttp(tag && tag.shortUrl);
    return url ? url + (url.indexOf("?") === -1 ? "?preview=1" : "&preview=1") : "";
  }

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
    toastTimer = setTimeout(function () { el.hidden = true; }, 3400);
  }

  function isWritten(tagId) {
    return Boolean(S.writtenMap && S.writtenMap[tagId]);
  }

  function setWritten(tagId, val, silent) {
    if (!tagId) return;
    if (val) S.writtenMap[tagId] = new Date().toISOString();
    else delete S.writtenMap[tagId];
    saveWrittenMap(S.writtenMap);
    if (!silent) render();
  }

  function toggleWritten(tagId) {
    var next = !isWritten(tagId);
    setWritten(tagId, next);
    toast(next ? "Marked Written ✓" : "Marked Not written");
  }

  function getSelectedCount() {
    var count = 0;
    S.tags.forEach(function (t) { if (S.selectedIds[t.id]) count++; });
    return count;
  }

  function getUnwrittenTags() {
    return S.tags.filter(function (t) { return !isWritten(t.id); });
  }

  function getSelectedTags() {
    return S.tags.filter(function (t) { return Boolean(S.selectedIds[t.id]); });
  }

  function playSuccessTone() {
    try {
      if (navigator.vibrate) navigator.vibrate(70);
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
      setTimeout(function () { ctx.close().catch(function () {}); }, 250);
    } catch (e) {}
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

  function measureDuration(url, done) {
    try {
      var audio = new Audio();
      audio.preload = "metadata";
      audio.onloadedmetadata = function () {
        var sec = audio.duration;
        done(isFinite(sec) && sec > 0 ? Math.round(sec * 10) / 10 : 0);
      };
      audio.onerror = function () { done(0); };
      audio.src = url;
    } catch (e) { done(0); }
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

  function downloadBlob(content, mime, filename) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function csvCell(val) {
    var s = String(val == null ? "" : val);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function buildBatchUrlsCsv(tags) {
    var lines = ["url"];
    tags.forEach(function (t) { lines.push(csvCell(t.shortUrl)); });
    return lines.join("\n") + "\n";
  }

  function buildFullCsv(tags) {
    var lines = ["Label,Type,URL,Written,TagID"];
    tags.forEach(function (t) {
      lines.push([
        csvCell(displayName(t)),
        csvCell(t.type),
        csvCell(t.shortUrl),
        csvCell(isWritten(t.id) ? "Yes" : "No"),
        csvCell(t.id)
      ].join(","));
    });
    return lines.join("\n") + "\n";
  }

  function buildFormattedLinks(tags, fmt) {
    if (fmt === "labeled") {
      return tags.map(function (t) { return displayName(t) + " — " + t.shortUrl; }).join("\n");
    }
    if (fmt === "markdown") {
      return tags.map(function (t) { return "- [" + displayName(t) + "](" + t.shortUrl + ")"; }).join("\n");
    }
    return tags.map(function (t) { return t.shortUrl; }).join("\n");
  }

  function shareBatchCsvOrLinks(tags, mode) {
    if (!tags.length) {
      toast("No tags to share.");
      return;
    }
    var csvText = buildBatchUrlsCsv(tags);
    var plainText = buildFormattedLinks(tags, "urls");

    if (mode === "csv" && typeof navigator.share === "function") {
      try {
        var file = new File([csvText], "nfc-batch-urls.csv", { type: "text/csv" });
        if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
          navigator.share({
            title: "NFC Studio Batch Links (" + tags.length + " tags)",
            files: [file]
          }).catch(function (err) {
            if (err && err.name !== "AbortError") {
              downloadBlob(csvText, "text/csv;charset=utf-8", "nfc-batch-urls.csv");
              toast("Downloaded nfc-batch-urls.csv");
            }
          });
          return;
        }
      } catch (e) {}
    }

    if (typeof navigator.share === "function") {
      navigator.share({
        title: "NFC Studio Links (" + tags.length + " tags)",
        text: plainText
      }).catch(function (err) {
        if (err && err.name !== "AbortError") copyText(plainText, "Copied " + tags.length + " links!");
      });
      return;
    }

    if (mode === "csv") {
      downloadBlob(csvText, "text/csv;charset=utf-8", "nfc-batch-urls.csv");
      toast("Downloaded nfc-batch-urls.csv (" + tags.length + " tags)");
    } else {
      copyText(plainText, "Copied " + tags.length + " links!");
    }
  }

  /* ---------- Optional photo, name & tags (labels) ---------- */
  var DEFAULT_LABELS = ["Photo", "Ornament", "Object", "Gift", "Keepsake", "Note"];
  var MAX_LABELS = 12;
  var GENERIC_TITLE_RE = /^(untitled( talking tag| tag| nfc tag)?|talking tag|nfc tag)$/i;

  function hasRealTitle(tag) {
    var t = String((tag && tag.title) || "").trim();
    return Boolean(t) && !GENERIC_TITLE_RE.test(t);
  }

  // Name shown in NFC Studio lists; falls back to the first tag, then "Voice Tag · <id>".
  function displayName(tag) {
    if (!tag) return "";
    if (hasRealTitle(tag)) return String(tag.title).trim();
    var labels = Array.isArray(tag.labels) ? tag.labels : [];
    if (labels.length) return labels[0];
    var kind = tag.type === "voice" ? "Voice Tag" : ((TYPE_META[tag.type] || {}).label || "NFC Tag");
    return kind + " · " + tag.id;
  }

  function editableTitle(tag) {
    return hasRealTitle(tag) ? String(tag.title).trim() : "";
  }

  function newPhotoState(tag) {
    return { blob: null, previewUrl: "", remove: false, busy: false, existingUrl: (tag && tag.photoUrl) || "" };
  }

  function clearPhotoPreview(ph) {
    if (ph && ph.previewUrl) { try { URL.revokeObjectURL(ph.previewUrl); } catch (e) {} }
    if (ph) ph.previewUrl = "";
  }

  function compressPhoto(file) {
    function loadViaImg() {
      return new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () { resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight, done: function () { URL.revokeObjectURL(url); } }); };
        img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Couldn't read that photo. Try a JPEG or PNG.")); };
        img.src = url;
      });
    }
    var loader;
    if (window.createImageBitmap) {
      loader = createImageBitmap(file, { imageOrientation: "from-image" })
        .catch(function () { return createImageBitmap(file); })
        .then(function (bmp) { return { src: bmp, w: bmp.width, h: bmp.height, done: function () { if (bmp.close) bmp.close(); } }; })
        .catch(loadViaImg);
    } else {
      loader = loadViaImg();
    }
    return loader.then(function (im) {
      var maxSide = 1400;
      var scale = Math.min(1, maxSide / Math.max(im.w || 1, im.h || 1));
      var w = Math.max(1, Math.round((im.w || 1) * scale));
      var hgt = Math.max(1, Math.round((im.h || 1) * scale));
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = hgt;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, hgt);
      ctx.drawImage(im.src, 0, 0, w, hgt);
      im.done();
      return new Promise(function (resolve, reject) {
        if (!canvas.toBlob) {
          try {
            var dataUrl = canvas.toDataURL("image/jpeg", 0.82);
            var bin = atob(dataUrl.split(",")[1]);
            var arr = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            resolve(new Blob([arr], { type: "image/jpeg" }));
          } catch (e) { reject(new Error("Couldn't process that photo.")); }
          return;
        }
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob); else reject(new Error("Couldn't process that photo."));
        }, "image/jpeg", 0.82);
      });
    });
  }

  function syncPhoto(tagId, ph) {
    if (!ph) return Promise.resolve(null);
    if (ph.blob) {
      return api("/api/tags/" + encodeURIComponent(tagId) + "/photo", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: ph.blob
      }).then(function (res) { return res.tag || null; });
    }
    if (ph.remove && ph.existingUrl) {
      return api("/api/tags/" + encodeURIComponent(tagId) + "/photo", { method: "DELETE" }).then(function (res) { return res.tag || null; });
    }
    return Promise.resolve(null);
  }

  function pickPhotoFile(ph, file, rerender) {
    if (!file) return;
    if (file.type && !/^image\//i.test(file.type) && !/\.(heic|heif|jpe?g|png|gif|webp)$/i.test(file.name || "")) {
      toast("Please pick a photo (image file).");
      return;
    }
    ph.busy = true;
    rerender();
    compressPhoto(file).then(function (blob) {
      clearPhotoPreview(ph);
      ph.blob = blob;
      ph.previewUrl = URL.createObjectURL(blob);
      ph.remove = false;
      ph.busy = false;
      rerender();
    }).catch(function (err) {
      ph.busy = false;
      toast((err && err.message) || "Couldn't use that photo. Try a JPEG or PNG.");
      rerender();
    });
  }

  function renderPhotoField(ph, rerender) {
    var shown = ph.previewUrl || (!ph.remove && ph.existingUrl) || "";
    var input = h("input", {
      type: "file",
      accept: "image/*",
      cls: "photo-file-input",
      "aria-label": shown ? "Replace photo" : "Add photo",
      on: { change: function (e) {
        var file = e.target.files && e.target.files[0];
        pickPhotoFile(ph, file, rerender);
        e.target.value = "";
      } }
    });
    var pickLabel = h("label", { cls: "btn btn-sm photo-pick-btn" + (shown ? "" : " btn-primary") },
      ph.busy ? "Preparing photo…" : (shown ? "🔄 Replace Photo" : "📷 Add Photo"),
      input
    );
    return h("div", { cls: "field photo-field" },
      h("label", { text: "Photo (optional)" }),
      h("div", { cls: "photo-box" + (shown ? " has-photo" : "") },
        shown
          ? h("img", { cls: "photo-preview-img", src: shown, alt: "Photo preview" })
          : h("div", { cls: "photo-empty" },
              h("span", { cls: "photo-empty-icon", "aria-hidden": "true", text: "🖼️" }),
              h("span", { text: "Add a picture of the item — a framed photo, ornament, keepsake, or object." })
            ),
        h("div", { cls: "photo-actions" },
          pickLabel,
          shown ? h("button", { cls: "btn btn-sm btn-danger", type: "button", text: "🗑 Remove", on: { click: function () {
            clearPhotoPreview(ph);
            ph.blob = null;
            ph.remove = Boolean(ph.existingUrl);
            rerender();
          } } }) : null,
          ph.remove && ph.existingUrl && !ph.blob ? h("span", { cls: "photo-removed-note", text: "Photo will be removed when you save." }) : null
        ),
        ph.blob ? h("p", { cls: "photo-size-note", text: "Resized for fast upload · " + Math.max(1, Math.round(ph.blob.size / 1024)) + " KB" }) : null
      )
    );
  }

  function labelKey(v) { return String(v || "").trim().toLowerCase(); }

  function toggleLabel(list, value) {
    var k = labelKey(value);
    for (var i = 0; i < list.length; i++) {
      if (labelKey(list[i]) === k) { list.splice(i, 1); return; }
    }
    if (list.length >= MAX_LABELS) { toast("Up to " + MAX_LABELS + " tags per recording."); return; }
    list.push(String(value).trim());
  }

  function addCustomLabel(list, value) {
    var v = String(value || "").replace(/\s+/g, " ").trim().slice(0, 30);
    if (!v) return false;
    for (var i = 0; i < list.length; i++) if (labelKey(list[i]) === labelKey(v)) return true;
    if (list.length >= MAX_LABELS) { toast("Up to " + MAX_LABELS + " tags per recording."); return false; }
    list.push(v);
    return true;
  }

  function renderLabelsField(list, rerender) {
    var options = DEFAULT_LABELS.slice();
    list.forEach(function (l) {
      var found = options.some(function (o) { return labelKey(o) === labelKey(l); });
      if (!found) options.push(l);
    });
    var chips = options.map(function (opt) {
      var on = list.some(function (l) { return labelKey(l) === labelKey(opt); });
      return h("button", {
        cls: "label-chip" + (on ? " active" : ""),
        type: "button",
        "aria-pressed": on ? "true" : "false",
        text: (on ? "✓ " : "") + opt,
        on: { click: function () { toggleLabel(list, opt); rerender(); } }
      });
    });
    var customInput = h("input", {
      type: "text",
      cls: "label-custom-input",
      placeholder: "Custom tag",
      maxlength: "30",
      autocomplete: "off",
      "aria-label": "Custom tag"
    });
    function addIt() {
      if (addCustomLabel(list, customInput.value)) { customInput.value = ""; rerender(); }
    }
    customInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addIt(); }
    });
    return h("div", { cls: "field labels-field" },
      h("label", { text: "Tags (optional — pick any)" }),
      h("div", { cls: "label-chips", role: "group", "aria-label": "Tags" }, chips),
      h("div", { cls: "label-custom-row" },
        customInput,
        h("button", { cls: "btn btn-sm", type: "button", text: "+ Custom", on: { click: addIt } })
      )
    );
  }

  function resetForm(keepType) {
    S.editingTag = null;
    if (!keepType) S.activeType = "voice";
    clearPendingAudio();
    S.lastFailedUpload = null;
    clearPhotoPreview(S.photo);
    S.photo = newPhotoState(null);
    S.form = {
      labels: [],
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
    clearPhotoPreview(S.photo);
    S.photo = newPhotoState(tag);
    var p = tag.payload || {};
    S.form = {
      labels: Array.isArray(tag.labels) ? tag.labels.slice() : [],
      title: editableTitle(tag),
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
        rerenderQuickIfOpen();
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
      rerenderQuickIfOpen();
      animateMeter();
      S.recTimerId = setInterval(function () {
        S.recElapsed = (Date.now() - S.recStartedAt) / 1000;
        document.querySelectorAll(".rec-timer-live").forEach(function (el) { el.textContent = "Recording " + fmtTimer(S.recElapsed) + " (tap Stop when done)"; });
        if (S.recElapsed >= 90 && S.recording && S.mediaRecorder) S.mediaRecorder.stop();
      }, 200);
    }).catch(function () {
      rerenderQuickIfOpen();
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
    var kept = S.editingTag && S.editingTag.payload && S.editingTag.payload.durationSec;
    return Object.assign({ durationSec: S.pendingDuration || kept || 0 }, (f.speakerNote || "").trim() === "Ready to record — edit in NFC Studio" ? { speakerNote: "" } : {}); // subtitle field removed; keep any existing speakerNote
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
      toast("Tap Record (or pick an audio file) first — or use + Batch Blank Tags to make tags ready to record later.");
      return;
    }
    if (type === "wifi" && !payload.ssid) {
      toast("Enter the Wi-Fi network name (SSID).");
      return;
    }

    S.saving = true;
    S.lastFailedUpload = null;
    render();

    // Name is optional — never fill in a placeholder.
    var title = S.form.title.trim();
    var labels = (S.form.labels || []).slice();
    var photoState = S.photo;

    var req = S.editingTag
      ? api("/api/tags/" + encodeURIComponent(S.editingTag.id), {
          method: "PATCH",
          body: { type: type, title: title, labels: labels, payload: payload, transcript: S.form.transcript.trim() }
        })
      : api("/api/tags", {
          method: "POST",
          body: { type: type, title: title, labels: labels, payload: payload, transcript: S.form.transcript.trim() }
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
      return syncPhoto(outcome.tag.id, photoState).then(function (t) {
        if (t) outcome.tag = t;
        return outcome;
      }).catch(function (err) {
        throw new Error("Tag saved, but the photo couldn't be uploaded (" + err.message + "). Try editing the tag and adding the photo again.");
      });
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
    if (S.quick) S.quick.saving = true;
    render();
    rerenderQuickIfOpen();
    uploadAudioToTag(u.tagId, u.blob, u.mime, u.duration).then(function (upRes) {
      S.saving = false;
      S.lastFailedUpload = null;
      if (u.quick && S.quick) {
        S.quick.saving = false;
        S.quick.done = { tag: upRes.tag, transcribed: upRes.transcriptStatus === "ok" };
        clearPendingAudio();
        renderQuickSheet();
        return refreshTags();
      }
      resetForm(true);
      return refreshTags().then(function () {
        toast("Audio uploaded & transcribed!");
        openWriteModal(upRes.tag);
      });
    }).catch(function (err) {
      S.saving = false;
      if (S.quick) S.quick.saving = false;
      toast("Retry failed: " + err.message);
      render();
      rerenderQuickIfOpen();
    });
  }

  function deleteTag(tag) {
    if (!window.confirm('Delete "' + displayName(tag) + '"? Any NFC sticker pointing to it will show "Tag not found".')) return;
    api("/api/tags/" + encodeURIComponent(tag.id), { method: "DELETE" }).then(function () {
      if (S.editingTag && S.editingTag.id === tag.id) resetForm(true);
      delete S.selectedIds[tag.id];
      delete S.writtenMap[tag.id];
      saveWrittenMap(S.writtenMap);
      toast("Tag deleted.");
      return refreshTags();
    }).catch(function (err) {
      toast(err.message || "Delete failed.");
    });
  }

  function refreshTags() {
    var seq = ++S.loadSeq;
    S.loading = true;
    S.loadError = "";
    render();
    return api("/api/tags").then(function (data) {
      if (seq !== S.loadSeq) return;
      S.tags = (data && Array.isArray(data.tags) ? data.tags : []).filter(function (t) { return t && t.id; });
      var existing = {};
      S.tags.forEach(function (t) { existing[t.id] = true; });
      Object.keys(S.selectedIds).forEach(function (id) { if (!existing[id]) delete S.selectedIds[id]; });
      S.loading = false;
      S.loadError = "";
      render();
    }).catch(function (err) {
      if (seq !== S.loadSeq) return;
      S.loading = false;
      S.loadError = err.message || "Couldn't load tags.";
      toast(S.loadError);
      render();
    });
  }

  /* ---------- Modal Lifecycle ---------- */
  function closeModal() {
    if (S.quick) {
      if (S.recording && S.mediaRecorder && S.mediaRecorder.state !== "inactive") {
        try { S.mediaRecorder.onstop = function () { S.recording = false; stopMicHardware(); }; S.mediaRecorder.stop(); } catch (e) { stopMicHardware(); S.recording = false; }
      }
      clearPendingAudio();
      if (S.quick) clearPhotoPreview(S.quick.photo);
      S.quick = null;
      clearRecordQuery();
    }
    S.qtAutoRunning = false;
    S.qtAutoSession++;
    var root = document.getElementById("nfc-modal-root");
    if (root) clear(root);
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var root = document.getElementById("nfc-modal-root");
      if (root && root.firstChild) closeModal();
    }
  });

  function mountModal(sheet) {
    var root = document.getElementById("nfc-modal-root");
    if (!root) return;
    S.qtAutoRunning = false;
    S.qtAutoSession++;
    clear(root);
    var backdrop = h("div", {
      cls: "modal-backdrop",
      on: { click: function (e) { if (e.target === backdrop) closeModal(); } }
    }, sheet);
    root.appendChild(backdrop);
  }

  function downloadQrSvg(tag) {
    if (!window.WdQR) return;
    var svg = WdQR.toSvg(tag.shortUrl, { quiet: 3 });
    downloadBlob(svg, "image/svg+xml;charset=utf-8", "nfc-" + tag.id + ".svg");
  }

  /* ---------- Batch Create Blank Dynamic Tags Modal ---------- */
  function openBatchCreateModal() {
    var state = {
      count: 10,
      prefix: "Tag",
      startNum: 1,
      type: "voice",
      creating: false,
      doneCount: 0,
      createdTags: []
    };

    // Suggest next number if "Tag NN" already exists
    var maxNum = 0;
    S.tags.forEach(function (t) {
      var m = /^Tag\s+(\d+)$/i.exec(t.title || "");
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10) || 0);
    });
    if (maxNum > 0) state.startNum = maxNum + 1;

    function renderSheet() {
      var sheet = h("div", { cls: "modal-sheet", role: "dialog", "aria-modal": "true", "aria-label": "Batch Create Blank Tags" },
        h("div", { cls: "modal-head" },
          h("h2", { text: "➕ Batch Create Blank Tags" }),
          h("button", { cls: "btn btn-sm", type: "button", disabled: state.creating, text: "✕ Close", on: { click: closeModal } })
        )
      );

      if (state.createdTags.length && !state.creating) {
        sheet.appendChild(
          h("div", { cls: "qt-done-box" },
            h("div", { cls: "es-icon", text: "🎉" }),
            h("h3", { text: state.createdTags.length + " Blank Dynamic Tags Created!" }),
            h("p", { text: "Burn these permanent short URLs onto a stack of blank stickers now, then record audio or edit their links anytime later without rewriting." }),
            h("div", { cls: "export-grid" },
              h("button", {
                cls: "btn btn-primary",
                type: "button",
                text: "⚡ Start Quick-Tap Queue",
                on: { click: function () { openQuickTapModal({ customTags: state.createdTags }); } }
              }),
              h("button", {
                cls: "btn btn-indigo",
                type: "button",
                text: "⬇ Export Links / CSV",
                on: { click: function () { openExportModal({ customTags: state.createdTags, customLabel: "Just Created (" + state.createdTags.length + ")" }); } }
              })
            ),
            h("button", { cls: "btn btn-sm", type: "button", text: "Done", on: { click: closeModal } })
          )
        );
        mountModal(sheet);
        return;
      }

      var presets = [5, 10, 20];
      var padLen = String(state.startNum + state.count - 1).length < 2 ? 2 : String(state.startNum + state.count - 1).length;
      function padNum(n) {
        var s = String(n);
        while (s.length < padLen) s = "0" + s;
        return s;
      }
      var previewFirst = (state.prefix.trim() || "Tag") + " " + padNum(state.startNum);
      var previewLast = (state.prefix.trim() || "Tag") + " " + padNum(state.startNum + Math.max(1, state.count) - 1);

      sheet.appendChild(
        h("div", { cls: "superpower-banner", style: "margin-bottom:14px;" },
          h("span", { cls: "sp-icon", text: "⚡" }),
          h("div", {},
            h("strong", { text: "Burn stickers first, fill them in later: " }),
            h("span", { text: "Generate a stack of permanent short URLs in one click. Tap them onto blank NFC stickers now, then record audio or set a link anytime in NFC Studio." })
          )
        )
      );

      sheet.appendChild(
        h("div", { cls: "field" },
          h("label", { text: "How many blank tags?" }),
          h("div", { cls: "pill-group" },
            presets.map(function (n) {
              return h("button", {
                cls: "pill-btn" + (state.count === n ? " active" : ""),
                type: "button",
                disabled: state.creating,
                text: n + " Tags",
                on: { click: function () { state.count = n; renderSheet(); } }
              });
            })
          ),
          h("input", {
            type: "number",
            min: "1",
            max: "50",
            value: String(state.count),
            disabled: state.creating,
            on: { input: function (e) { state.count = Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)); } }
          })
        )
      );

      sheet.appendChild(
        h("div", { cls: "field-row" },
          h("div", { cls: "field" },
            h("label", { text: "Label Prefix" }),
            h("input", {
              type: "text",
              value: state.prefix,
              placeholder: "Tag",
              disabled: state.creating,
              on: { input: function (e) { state.prefix = e.target.value; } }
            })
          ),
          h("div", { cls: "field" },
            h("label", { text: "Starting Number" }),
            h("input", {
              type: "number",
              min: "1",
              max: "9999",
              value: String(state.startNum),
              disabled: state.creating,
              on: { input: function (e) { state.startNum = Math.max(1, parseInt(e.target.value, 10) || 1); } }
            })
          )
        )
      );

      sheet.appendChild(
        h("div", { cls: "field" },
          h("label", { text: "Default Tag Type (you can change any tag's type later)" }),
          h("div", { cls: "pill-group" },
            h("button", {
              cls: "pill-btn" + (state.type === "voice" ? " active" : ""),
              type: "button",
              disabled: state.creating,
              text: "🔊 Talking Tag (record later)",
              on: { click: function () { state.type = "voice"; renderSheet(); } }
            }),
            h("button", {
              cls: "pill-btn" + (state.type === "note" ? " active" : ""),
              type: "button",
              disabled: state.creating,
              text: "📝 Info Card",
              on: { click: function () { state.type = "note"; renderSheet(); } }
            })
          )
        )
      );

      sheet.appendChild(
        h("p", {
          style: "margin:0 0 12px;font-size:0.84rem;color:var(--nfc-muted);",
          text: "Preview: " + previewFirst + (state.count > 1 ? " … " + previewLast : "")
        })
      );

      if (state.creating) {
        var pct = Math.round((state.doneCount / state.count) * 100);
        sheet.appendChild(
          h("div", { cls: "qt-progress-wrap" },
            h("p", { cls: "batch-progress-note", text: "Creating " + state.doneCount + " of " + state.count + "…" }),
            h("div", { cls: "qt-progress-track" },
              h("div", { cls: "qt-progress-fill", style: "width:" + pct + "%;" })
            )
          )
        );
      }

      sheet.appendChild(
        h("button", {
          cls: "btn btn-primary btn-lg",
          style: "width:100%;",
          type: "button",
          disabled: state.creating,
          text: state.creating ? "Creating Tags…" : ("✨ Generate " + state.count + " Blank Dynamic Tags"),
          on: { click: runBatchCreate }
        })
      );

      mountModal(sheet);
    }

    function runBatchCreate() {
      if (state.creating) return;
      state.creating = true;
      state.doneCount = 0;
      state.createdTags = [];
      renderSheet();

      var prefix = (state.prefix || "Tag").trim() || "Tag";
      var padLen = String(state.startNum + state.count - 1).length < 2 ? 2 : String(state.startNum + state.count - 1).length;
      function padNum(n) {
        var s = String(n);
        while (s.length < padLen) s = "0" + s;
        return s;
      }

      var idx = 0;
      function nextOne() {
        if (idx >= state.count) {
          state.creating = false;
          refreshTags().then(function () {
            toast("Created " + state.createdTags.length + " blank dynamic tags!");
            renderSheet();
          });
          return;
        }
        var title = prefix + " " + padNum(state.startNum + idx);
        var payload = state.type === "voice"
          ? { speakerNote: "Ready to record — edit in NFC Studio", durationSec: 0 }
          : { body: "Dynamic NFC tag — edit anytime in NFC Studio.", linkUrl: "", linkLabel: "" };
        idx++;
        api("/api/tags", {
          method: "POST",
          body: { type: state.type, title: title, payload: payload, transcript: "" }
        }).then(function (res) {
          if (res && res.tag) state.createdTags.push(res.tag);
          state.doneCount++;
          renderSheet();
          nextOne();
        }).catch(function (err) {
          state.creating = false;
          toast("Stopped after " + state.createdTags.length + " tags: " + (err && err.message || err));
          refreshTags().then(renderSheet);
        });
      }
      nextOne();
    }

    renderSheet();
  }

  /* ---------- Export All Links Modal ---------- */
  function openExportModal(opts) {
    opts = opts || {};
    var customTags = Array.isArray(opts.customTags) ? opts.customTags : null;
    var unwritten = getUnwrittenTags();
    var selected = getSelectedTags();

    var state = {
      scope: customTags ? "custom" : (selected.length ? "selected" : (unwritten.length ? "unwritten" : "all")),
      format: "urls"
    };

    function getScopedTags() {
      if (state.scope === "custom" && customTags) return customTags;
      if (state.scope === "selected") return getSelectedTags();
      if (state.scope === "unwritten") return getUnwrittenTags();
      return S.tags.slice();
    }

    function renderSheet() {
      var list = getScopedTags();
      var previewText = buildFormattedLinks(list, state.format);
      var unwrittenCount = getUnwrittenTags().length;
      var selectedCount = getSelectedTags().length;
      var canShare = typeof navigator.share === "function";

      var scopePills = [];
      if (customTags) {
        scopePills.push(h("button", {
          cls: "pill-btn" + (state.scope === "custom" ? " active" : ""),
          type: "button",
          text: opts.customLabel || ("Batch (" + customTags.length + ")"),
          on: { click: function () { state.scope = "custom"; renderSheet(); } }
        }));
      }
      scopePills.push(
        h("button", {
          cls: "pill-btn" + (state.scope === "unwritten" ? " active" : ""),
          type: "button",
          text: "Unwritten (" + unwrittenCount + ")",
          on: { click: function () { state.scope = "unwritten"; renderSheet(); } }
        }),
        h("button", {
          cls: "pill-btn" + (state.scope === "all" ? " active" : ""),
          type: "button",
          text: "All Tags (" + S.tags.length + ")",
          on: { click: function () { state.scope = "all"; renderSheet(); } }
        }),
        h("button", {
          cls: "pill-btn" + (state.scope === "selected" ? " active" : ""),
          type: "button",
          disabled: selectedCount === 0,
          text: "Selected (" + selectedCount + ")",
          on: { click: function () { state.scope = "selected"; renderSheet(); } }
        })
      );

      var fmtPills = [
        ["urls", "URLs only (1 per line)"],
        ["labeled", "Label — URL"],
        ["markdown", "Markdown"]
      ].map(function (fp) {
        return h("button", {
          cls: "pill-btn" + (state.format === fp[0] ? " active" : ""),
          type: "button",
          text: fp[1],
          on: { click: function () { state.format = fp[0]; renderSheet(); } }
        });
      });

      var previewArea = h("textarea", { cls: "export-preview", readonly: true, "aria-label": "Export link preview" });
      previewArea.value = list.length ? previewText : "(No tags match this filter)";

      var sheet = h("div", { cls: "modal-sheet modal-wide", role: "dialog", "aria-modal": "true", "aria-label": "Export Tag Links" },
        h("div", { cls: "modal-head" },
          h("h2", { text: "⬇ Export Tag Links (" + list.length + ")" }),
          h("button", { cls: "btn btn-sm", type: "button", text: "✕ Close", on: { click: closeModal } })
        ),
        h("div", { cls: "field" },
          h("label", { text: "Which tags to export?" }),
          h("div", { cls: "pill-group" }, scopePills)
        ),
        h("div", { cls: "field" },
          h("label", { text: "Copy / Preview Format" }),
          h("div", { cls: "pill-group" }, fmtPills),
          previewArea
        ),
        h("div", { cls: "export-grid" },
          h("button", {
            cls: "btn btn-primary",
            type: "button",
            disabled: !list.length,
            text: "📋 Copy All Links (" + list.length + ")",
            on: { click: function () { copyText(previewText, "Copied " + list.length + " tag links!"); } }
          }),
          h("button", {
            cls: "btn btn-indigo",
            type: "button",
            disabled: !list.length,
            text: canShare ? "📤 Share Batch CSV (iPhone)" : "⬇ Batch NFC .csv (1 URL/row)",
            on: {
              click: function () {
                if (canShare) shareBatchCsvOrLinks(list, "csv");
                else {
                  downloadBlob(buildBatchUrlsCsv(list), "text/csv;charset=utf-8", "nfc-batch-urls.csv");
                  toast("Downloaded nfc-batch-urls.csv for NFC Forge / NFC Tools!");
                }
              }
            }
          }),
          canShare
            ? h("button", {
                cls: "btn",
                type: "button",
                disabled: !list.length,
                text: "⬇ Batch NFC .csv (1 URL/row)",
                on: {
                  click: function () {
                    downloadBlob(buildBatchUrlsCsv(list), "text/csv;charset=utf-8", "nfc-batch-urls.csv");
                    toast("Downloaded nfc-batch-urls.csv for NFC Forge / NFC Tools!");
                  }
                }
              })
            : null,
          h("button", {
            cls: "btn",
            type: "button",
            disabled: !list.length,
            text: "⬇ Full Spreadsheet .csv",
            on: {
              click: function () {
                downloadBlob(buildFullCsv(list), "text/csv;charset=utf-8", "nfc-tags-full.csv");
                toast("Downloaded nfc-tags-full.csv");
              }
            }
          }),
          h("button", {
            cls: "btn",
            type: "button",
            disabled: !list.length,
            text: "⬇ Download .txt",
            on: {
              click: function () {
                downloadBlob(buildFormattedLinks(list, "urls") + "\n", "text/plain;charset=utf-8", "nfc-links.txt");
                toast("Downloaded nfc-links.txt");
              }
            }
          }),
          h("button", {
            cls: "btn",
            type: "button",
            disabled: !list.length,
            text: "⬇ Download .json",
            on: {
              click: function () {
                var manifest = list.map(function (t) {
                  return { id: t.id, title: t.title, type: t.type, shortUrl: t.shortUrl, written: isWritten(t.id), updatedAt: t.updatedAt };
                });
                downloadBlob(JSON.stringify(manifest, null, 2), "application/json;charset=utf-8", "nfc-tags.json");
                toast("Downloaded nfc-tags.json");
              }
            }
          })
        ),
        canShare
          ? h("div", { style: "margin-bottom:12px;" },
              h("button", {
                cls: "btn btn-sm",
                style: "width:100%;",
                type: "button",
                disabled: !list.length,
                text: "📤 Share Plain Link List to Notes / Messages",
                on: { click: function () { shareBatchCsvOrLinks(list, "text"); } }
              })
            )
          : null,
        h("div", { cls: "write-section" },
          h("h3", { text: "🍎 Fastest Way to Batch-Tap This CSV on iPhone ($0)" }),
          h("ol", {},
            h("li", { text: 'Tap "Batch NFC .csv (1 URL/row)" or "Share Batch CSV" above and save to Files on your iPhone.' }),
            h("li", { text: 'Open the free, ad-free "NFC Forge" app → tap Batch Write from CSV → pick nfc-batch-urls.csv.' }),
            h("li", { text: "Hold one blank NFC sticker after another to the top of your iPhone — NFC Forge automatically reopens the scanner for the next row and verifies every tag!" })
          ),
          h("div", { cls: "tag-actions" },
            h("a", { cls: "btn btn-sm btn-primary", href: NFC_FORGE_URL, target: "_blank", rel: "noopener noreferrer", text: "Get Free NFC Forge ↗" }),
            h("a", { cls: "btn btn-sm", href: NFC_TOOLS_URL, target: "_blank", rel: "noopener noreferrer", text: "Get Free NFC Tools ↗" }),
            h("button", {
              cls: "btn btn-sm",
              type: "button",
              disabled: !list.length,
              text: "⚡ Open Quick-Tap Queue",
              on: { click: function () { openQuickTapModal({ customTags: list }); } }
            })
          )
        )
      );

      mountModal(sheet);
    }

    renderSheet();
  }

  /* ---------- Quick-Tap Write Queue Modal ---------- */
  function openQuickTapModal(opts) {
    opts = opts || {};
    var hasWebNfc = typeof window.NDEFReader === "function";
    var customTags = Array.isArray(opts.customTags) ? opts.customTags : null;
    var selected = getSelectedTags();
    var unwritten = getUnwrittenTags();

    var state = {
      scope: customTags ? "custom" : (selected.length ? "selected" : (unwritten.length ? "unwritten" : "all")),
      queue: [],
      index: 0,
      statusMsg: ""
    };

    function rebuildQueue(resetIndex) {
      if (state.scope === "custom" && customTags) state.queue = customTags.slice();
      else if (state.scope === "selected") state.queue = getSelectedTags();
      else if (state.scope === "unwritten") state.queue = getUnwrittenTags();
      else state.queue = S.tags.slice();
      if (resetIndex || state.index >= state.queue.length) state.index = 0;
    }
    rebuildQueue(true);

    function writtenInQueueCount() {
      return state.queue.filter(function (t) { return isWritten(t.id); }).length;
    }

    function stopAutoWrite() {
      S.qtAutoRunning = false;
      S.qtAutoSession++;
      state.statusMsg = "Auto-write paused.";
      renderSheet();
    }

    function startAndroidAutoWrite() {
      if (!hasWebNfc || !state.queue.length) return;
      S.qtAutoRunning = true;
      var mySession = ++S.qtAutoSession;
      state.statusMsg = "Hold sticker to the back of your phone for " + state.queue[state.index].title + "…";
      renderSheet();

      function writeCurrentLoop() {
        if (!S.qtAutoRunning || S.qtAutoSession !== mySession) return;
        var tag = state.queue[state.index];
        if (!tag) {
          S.qtAutoRunning = false;
          state.statusMsg = "✅ Queue complete!";
          renderSheet();
          return;
        }
        state.statusMsg = "📡 Waiting for sticker (" + (state.index + 1) + "/" + state.queue.length + "): " + displayName(tag) + "…";
        var statusNode = document.getElementById("qt-status-msg");
        if (statusNode) statusNode.textContent = state.statusMsg;

        try {
          var ndef = new window.NDEFReader();
          ndef.write({ records: [{ recordType: "url", data: tag.shortUrl }] }).then(function () {
            if (!S.qtAutoRunning || S.qtAutoSession !== mySession) return;
            playSuccessTone();
            setWritten(tag.id, true, true);
            toast("✅ Written: " + displayName(tag));
            if (state.index + 1 < state.queue.length) {
              state.index++;
              state.statusMsg = "✅ Written! Lift sticker — ready for " + state.queue[state.index].title + " in 1s…";
              renderSheet();
              setTimeout(writeCurrentLoop, 1100);
            } else {
              S.qtAutoRunning = false;
              state.statusMsg = "🎉 All " + state.queue.length + " tags written!";
              render();
              renderSheet();
            }
          }).catch(function (err) {
            if (!S.qtAutoRunning || S.qtAutoSession !== mySession) return;
            S.qtAutoRunning = false;
            state.statusMsg = "Write stopped: " + (err && err.message || err);
            renderSheet();
          });
        } catch (e) {
          S.qtAutoRunning = false;
          state.statusMsg = "Web NFC error: " + (e && e.message || e);
          renderSheet();
        }
      }

      writeCurrentLoop();
    }

    function renderSheet() {
      var total = state.queue.length;
      var doneCount = writtenInQueueCount();
      var allDone = total > 0 && doneCount === total;
      var tag = state.queue[state.index] || null;
      var pct = total ? Math.round((doneCount / total) * 100) : 0;

      var scopePills = [];
      if (customTags) {
        scopePills.push(h("button", {
          cls: "pill-btn" + (state.scope === "custom" ? " active" : ""),
          type: "button",
          text: "Batch (" + customTags.length + ")",
          on: { click: function () { state.scope = "custom"; rebuildQueue(true); renderSheet(); } }
        }));
      }
      scopePills.push(
        h("button", {
          cls: "pill-btn" + (state.scope === "unwritten" ? " active" : ""),
          type: "button",
          text: "Unwritten (" + getUnwrittenTags().length + ")",
          on: { click: function () { state.scope = "unwritten"; rebuildQueue(true); renderSheet(); } }
        }),
        h("button", {
          cls: "pill-btn" + (state.scope === "all" ? " active" : ""),
          type: "button",
          text: "All (" + S.tags.length + ")",
          on: { click: function () { state.scope = "all"; rebuildQueue(true); renderSheet(); } }
        }),
        h("button", {
          cls: "pill-btn" + (state.scope === "selected" ? " active" : ""),
          type: "button",
          disabled: getSelectedTags().length === 0,
          text: "Selected (" + getSelectedTags().length + ")",
          on: { click: function () { state.scope = "selected"; rebuildQueue(true); renderSheet(); } }
        })
      );

      var sheet = h("div", { cls: "modal-sheet modal-wide", role: "dialog", "aria-modal": "true", "aria-label": "Quick-Tap Write Queue" },
        h("div", { cls: "modal-head" },
          h("h2", { text: "⚡ Quick-Tap Write Queue" }),
          h("button", { cls: "btn btn-sm", type: "button", text: "✕ Close", on: { click: closeModal } })
        ),
        h("div", { cls: "pill-group" }, scopePills)
      );

      if (!total) {
        sheet.appendChild(
          h("div", { cls: "qt-done-box" },
            h("div", { cls: "es-icon", text: "✅" }),
            h("h3", { text: state.scope === "unwritten" ? "All tags are marked Written!" : "No tags in this queue" }),
            h("p", { text: state.scope === "unwritten" ? "Create more tags with + Batch Blank Tags, or switch to All Tags above to rewrite existing ones." : "Create a tag or generate a batch of blank tags first." }),
            h("div", { cls: "tag-actions", style: "justify-content:center;" },
              h("button", { cls: "btn btn-primary", type: "button", text: "➕ Batch Blank Tags", on: { click: openBatchCreateModal } }),
              S.tags.length
                ? h("button", { cls: "btn", type: "button", text: "Show All Tags", on: { click: function () { state.scope = "all"; rebuildQueue(true); renderSheet(); } } })
                : null
            )
          )
        );
        mountModal(sheet);
        return;
      }

      sheet.appendChild(
        h("div", { cls: "qt-progress-wrap" },
          h("div", { cls: "qt-progress-meta" },
            h("span", { text: "Tag " + (state.index + 1) + " of " + total }),
            h("span", { text: "Written: " + doneCount + " / " + total + " (" + pct + "%)" })
          ),
          h("div", { cls: "qt-progress-track" },
            h("div", { cls: "qt-progress-fill", style: "width:" + pct + "%;" })
          )
        )
      );

      var meta = TYPE_META[tag.type] || { icon: "📡", label: tag.type };
      var tagWritten = isWritten(tag.id);
      var qrSvg = window.WdQR ? WdQR.toSvg(tag.shortUrl, { quiet: 3 }) : "";

      var stage = h("div", { cls: "qt-stage" },
        h("div", { cls: "qt-stage-top" },
          h("div", { cls: "qt-stage-info" },
            h("div", { cls: "tag-badges-row" },
              h("span", { cls: "tag-badge", text: meta.icon + " " + meta.label }),
              h("button", {
                cls: "written-toggle" + (tagWritten ? " is-written" : ""),
                type: "button",
                text: tagWritten ? "Written ✓" : "Not written",
                on: {
                  click: function () {
                    setWritten(tag.id, !tagWritten, true);
                    render();
                    renderSheet();
                  }
                }
              })
            ),
            h("h3", { cls: "qt-stage-title", text: displayName(tag) }),
            h("div", { cls: "tag-url-row", style: "margin:6px 0 0;" },
              h("code", { cls: "tag-url-code", text: tag.shortUrl })
            )
          ),
          h("div", { cls: "qt-qr", html: qrSvg })
        ),
        // Android Chrome Auto-Advance Web NFC
        hasWebNfc
          ? h("button", {
              cls: S.qtAutoRunning ? "btn btn-danger btn-lg qt-primary-cta" : "btn btn-green btn-lg qt-primary-cta",
              type: "button",
              text: S.qtAutoRunning ? "⏹ Stop Auto-Advance Web NFC" : "📡 Start Auto-Advance Web NFC (Android)",
              on: { click: S.qtAutoRunning ? stopAutoWrite : startAndroidAutoWrite }
            })
          : null,
        // Universal 1-Tap Copy & Mark Written -> Next (fast iPhone App Switcher flow!)
        h("button", {
          cls: "btn btn-primary btn-lg qt-primary-cta",
          type: "button",
          text: state.index + 1 < total
            ? "📋 Copy URL & Mark Written → Next (" + (state.index + 2) + "/" + total + ")"
            : "📋 Copy URL & Mark Written ✓ (Finish)",
          on: {
            click: function () {
              copyText(tag.shortUrl, "Copied " + displayName(tag) + " & marked Written ✓");
              setWritten(tag.id, true, true);
              render();
              if (state.index + 1 < total) {
                state.index++;
              } else {
                state.statusMsg = "🎉 All " + total + " tags in this queue are marked Written!";
              }
              renderSheet();
            }
          }
        }),
        state.statusMsg ? h("p", { id: "qt-status-msg", cls: "write-status", text: state.statusMsg }) : null,
        h("div", { cls: "qt-nav-row" },
          h("button", {
            cls: "btn btn-sm",
            type: "button",
            disabled: state.index === 0,
            text: "← Prev",
            on: { click: function () { state.index = Math.max(0, state.index - 1); state.statusMsg = ""; renderSheet(); } }
          }),
          h("button", {
            cls: "btn btn-sm",
            type: "button",
            text: "📋 Copy Only",
            on: { click: function () { copyText(tag.shortUrl, "Copied " + tag.shortUrl); } }
          }),
          h("button", {
            cls: "btn btn-sm",
            type: "button",
            disabled: state.index + 1 >= total,
            text: "Skip →",
            on: { click: function () { state.index = Math.min(total - 1, state.index + 1); state.statusMsg = ""; renderSheet(); } }
          })
        )
      );

      sheet.appendChild(stage);

      if (allDone) {
        sheet.appendChild(
          h("div", { cls: "superpower-banner", style: "margin-bottom:12px;" },
            h("span", { cls: "sp-icon", text: "🎉" }),
            h("div", {},
              h("strong", { text: "Queue Complete! " }),
              h("span", { text: "Every tag in this queue is marked Written ✓. You can edit any tag's audio or destination live anytime without rewriting the sticker." })
            )
          )
        );
      }

      // Verified Free iPhone Rapid Instructions right inside the queue
      sheet.appendChild(
        h("div", { cls: "write-section" },
          h("h3", { text: "🍎 Fastest Free iPhone Workflows (No Broken Shortcuts)" }),
          h("p", {},
            h("strong", { text: "Stack of 5+ stickers: " }),
            "Export this queue as a Batch CSV and import it into free, ad-free ",
            h("strong", { text: "NFC Forge" }),
            " — tap sticker after sticker while the scanner auto-reopens."
          ),
          h("p", {},
            h("strong", { text: "1–5 stickers: " }),
            "Tap ",
            h("strong", { text: "Copy URL & Mark Written → Next" }),
            " above, swipe to free ",
            h("strong", { text: "NFC Tools" }),
            " (Write → URL/URI → Paste → Write) or ",
            h("strong", { text: "NXP TagWriter" }),
            ", then swipe back (~3 sec/tag)."
          ),
          h("div", { cls: "tag-actions" },
            h("button", {
              cls: "btn btn-sm btn-indigo",
              type: "button",
              text: "⬇ Export Queue as Batch CSV",
              on: {
                click: function () {
                  if (typeof navigator.share === "function") shareBatchCsvOrLinks(state.queue, "csv");
                  else {
                    downloadBlob(buildBatchUrlsCsv(state.queue), "text/csv;charset=utf-8", "nfc-batch-urls.csv");
                    toast("Downloaded nfc-batch-urls.csv (" + state.queue.length + " tags)");
                  }
                }
              }
            }),
            h("a", { cls: "btn btn-sm", href: NFC_FORGE_URL, target: "_blank", rel: "noopener noreferrer", text: "NFC Forge (Free) ↗" }),
            h("a", { cls: "btn btn-sm", href: NFC_TOOLS_URL, target: "_blank", rel: "noopener noreferrer", text: "NFC Tools (Free) ↗" }),
            h("a", { cls: "btn btn-sm", href: NXP_TAGWRITER_URL, target: "_blank", rel: "noopener noreferrer", text: "NXP TagWriter (Free) ↗" })
          )
        )
      );

      mountModal(sheet);
    }

    renderSheet();
  }

  /* ---------- Write Single Tag Modal & Setup Guide ---------- */
  function openWriteModal(tag) {
    var hasWebNfc = typeof window.NDEFReader === "function";
    var statusEl = h("p", { cls: "write-status", text: "" });
    var writtenBtn = h("button", {
      cls: "btn btn-sm " + (isWritten(tag.id) ? "btn-green" : ""),
      type: "button",
      text: isWritten(tag.id) ? "✓ Marked Written" : "Mark as Written ✓",
      on: {
        click: function () {
          var next = !isWritten(tag.id);
          setWritten(tag.id, next);
          writtenBtn.textContent = next ? "✓ Marked Written" : "Mark as Written ✓";
          writtenBtn.className = "btn btn-sm " + (next ? "btn-green" : "");
          toast(next ? "Marked Written ✓" : "Marked Not written");
        }
      }
    });

    function writeWithWebNfc() {
      if (!hasWebNfc) {
        statusEl.textContent = "Direct Web NFC requires Android Chrome. On iPhone, use free NFC Tools, NXP TagWriter, or NFC Forge below.";
        return;
      }
      statusEl.textContent = "Hold a blank NFC sticker to the back of your Android phone…";
      try {
        var ndef = new window.NDEFReader();
        ndef.write({ records: [{ recordType: "url", data: tag.shortUrl }] }).then(function () {
          playSuccessTone();
          setWritten(tag.id, true);
          writtenBtn.textContent = "✓ Marked Written";
          writtenBtn.className = "btn btn-sm btn-green";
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
        h("h2", { text: "Write Tag: " + displayName(tag) }),
        h("button", { cls: "btn btn-sm", type: "button", text: "✕ Close", on: { click: closeModal } })
      ),
      h("div", { cls: "superpower-banner", style: "margin-bottom:14px;" },
        h("span", { cls: "sp-icon", text: "⚡" }),
        h("div", {},
          h("strong", { text: "Write once, update forever: " }),
          h("span", { text: "This permanent short URL fits on any NTAG213/215/216 sticker. Later, re-record or edit the tag here and the sticker updates instantly without rewriting." })
        )
      ),
      h("div", { cls: "tag-url-row", style: "margin-bottom:10px;" },
        h("code", { cls: "tag-url-code", text: tag.shortUrl }),
        h("button", { cls: "btn btn-sm btn-primary", type: "button", text: "Copy URL", on: { click: function () { copyText(tag.shortUrl, "Tag URL copied!"); } } })
      ),
      h("div", { cls: "tag-actions", style: "margin-bottom:14px;" },
        writtenBtn,
        h("button", { cls: "btn btn-sm btn-indigo", type: "button", text: "⚡ Open Quick-Tap Queue", on: { click: function () { openQuickTapModal(); } } })
      ),
      // iPhone Single-Tag Free Writers (Verified)
      h("div", { cls: "write-section" },
        h("h3", { text: "🍎 iPhone (100% Free) — NFC Tools or NXP TagWriter" }),
        h("p", { text: "Works on every iPhone with NFC (iPhone 7/XS and newer). No paid developer account or Shortcuts needed." }),
        h("ol", {},
          h("li", { text: 'Tap "Copy URL" above.' }),
          h("li", { text: 'In NFC Tools: Write → Add a record → URL / URI → Paste → OK → Write. (Or in NXP TagWriter: Write tags → New dataset → Link → Paste → Save & Write.)' }),
          h("li", { text: 'Hold the top edge of your iPhone to the NFC sticker, then tap "Mark as Written ✓" above.' })
        ),
        h("div", { cls: "tag-actions" },
          h("button", { cls: "btn btn-sm btn-primary", type: "button", text: "📋 Copy Tag URL", on: { click: function () { copyText(tag.shortUrl, "Tag URL copied!"); } } }),
          h("a", { cls: "btn btn-sm", href: NFC_TOOLS_URL, target: "_blank", rel: "noopener noreferrer", text: "Get Free NFC Tools ↗" }),
          h("a", { cls: "btn btn-sm", href: NXP_TAGWRITER_URL, target: "_blank", rel: "noopener noreferrer", text: "Get Free NXP TagWriter ↗" })
        )
      ),
      // iPhone Batch CSV Option
      h("div", { cls: "write-section" },
        h("h3", { text: "📚 Writing Multiple Tags on iPhone? Use Batch CSV ($0)" }),
        h("p", { text: "Export all your unwritten links as a 1-column CSV and batch-tap them back-to-back in free, ad-free NFC Forge (no in-app purchases)." }),
        h("div", { cls: "tag-actions" },
          h("button", { cls: "btn btn-sm btn-indigo", type: "button", text: "⬇ Export Links / Batch CSV", on: { click: function () { openExportModal(); } } }),
          h("a", { cls: "btn btn-sm", href: NFC_FORGE_URL, target: "_blank", rel: "noopener noreferrer", text: "Get Free NFC Forge ↗" })
        )
      ),
      // Android Web NFC
      h("div", { cls: "write-section" },
        h("h3", { text: "🤖 Android Chrome — 1-Tap Direct Write" }),
        h("p", { text: hasWebNfc ? "Web NFC is ready on this device. Tap below and hold your sticker to the phone." : "Open this page in Chrome on Android for 1-tap direct NFC writing (or Auto-Advance Queue for stacks)." }),
        h("button", {
          cls: "btn btn-green",
          type: "button",
          disabled: !hasWebNfc,
          text: hasWebNfc ? "📡 Write to NFC Tag Now" : "📡 Direct Web NFC (Android Chrome)",
          on: { click: writeWithWebNfc }
        }),
        statusEl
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
              tagHref(tag) ? h("a", { cls: "btn btn-sm", href: tagHref(tag), target: "_blank", rel: "noopener noreferrer", text: "Open Tag Page ↗" }) : null
            )
          )
        )
      )
    );

    mountModal(sheet);
  }

  function openSetupGuideModal() {
    var sheet = h("div", { cls: "modal-sheet", role: "dialog", "aria-modal": "true", "aria-label": "Free NFC Setup Guide" },
      h("div", { cls: "modal-head" },
        h("h2", { text: "How to Write NFC Tags for $0" }),
        h("button", { cls: "btn btn-sm", type: "button", text: "✕ Close", on: { click: closeModal } })
      ),
      h("div", { cls: "write-section" },
        h("h3", { text: "Why this costs $0 (no $99 Apple Developer account)" }),
        h("p", { text: "Safari on iPhone can't write NFC tags directly, and a free Apple ID can't sign Core NFC apps. NFC Studio solves this cleanly:" }),
        h("ol", {},
          h("li", { text: "Every tag gets a permanent short URL hosted free on Cloudflare Workers. Anyone who taps your tag hears the audio or sees the card with ZERO app install." }),
          h("li", { text: "You only write that short URL to a blank NTAG sticker ONCE (using a 100% free iPhone app below, or Android Chrome). After that, you can re-record audio or edit links right here anytime without ever rewriting the sticker!" })
        )
      ),
      h("div", { cls: "write-section" },
        h("h3", { text: "🍎 Option A: Batch-Tap a Stack on iPhone — Free NFC Forge (CSV)" }),
        h("p", { text: "Best when writing 5+ stickers at once. NFC Forge is 100% free, open-source, with no ads or in-app purchases." }),
        h("ol", {},
          h("li", { text: 'Use "+ Batch Blank Tags" to generate 5, 10, or 20 permanent short URLs in one click.' }),
          h("li", { text: 'Tap "Export Links" → "Batch NFC .csv (1 URL/row)" (or "Share Batch CSV") and save to Files.' }),
          h("li", { text: 'Open NFC Forge → Batch Write from CSV → pick the CSV → tap blank stickers one after another (the scanner reopens automatically and verifies every tag).' })
        ),
        h("div", { cls: "tag-actions" },
          h("a", { cls: "btn btn-sm btn-primary", href: NFC_FORGE_URL, target: "_blank", rel: "noopener noreferrer", text: "Open NFC Forge on App Store ↗" }),
          h("button", { cls: "btn btn-sm", type: "button", text: "⬇ Export Links Now", on: { click: function () { openExportModal(); } } })
        )
      ),
      h("div", { cls: "write-section" },
        h("h3", { text: "📱 Option B: Quick Single Tags on iPhone — Free NFC Tools or NXP TagWriter" }),
        h("p", { text: "Both are free on any iPhone with NFC. Use Quick-Tap Queue's Copy URL & Next button to swipe between Safari and either app (~3 seconds per tag):" }),
        h("ol", {},
          h("li", { text: 'NFC Tools (by wakdev): Write → Add a record → URL / URI → Paste → OK → Write. (v3.4+ also added CSV Import.)' }),
          h("li", { text: 'NFC TagWriter by NXP (100% free, no IAP): Write tags → New dataset → Link → Paste → Save & Write.' })
        ),
        h("div", { cls: "tag-actions" },
          h("a", { cls: "btn btn-sm", href: NFC_TOOLS_URL, target: "_blank", rel: "noopener noreferrer", text: "NFC Tools (Free) ↗" }),
          h("a", { cls: "btn btn-sm", href: NXP_TAGWRITER_URL, target: "_blank", rel: "noopener noreferrer", text: "NXP TagWriter (Free) ↗" })
        )
      ),
      h("div", { cls: "write-section" },
        h("h3", { text: "🤖 Option C: Android Chrome — Auto-Advance Web NFC" }),
        h("p", { text: "Open warrendaisey.com/nfc/ in Chrome on Android and open Quick-Tap Queue → Start Auto-Advance Web NFC to tap sticker after sticker with zero extra apps." })
      ),
      h("details", { cls: "write-section" },
        h("summary", { style: "cursor:pointer;font-size:0.86rem;font-weight:700;color:var(--nfc-muted);", text: "Why isn't Apple Shortcuts + Actions recommended here?" }),
        h("p", { style: "margin-top:8px;", text: 'In Sindre Sorhus\'s Actions app, there is no action named "Write NFC Tag" — it is listed as "Read/Write NFC Tag" (and defaults to Read until toggled), which makes it easy to miss in Shortcuts. Using free NFC Forge (CSV batch) or NFC Tools / NXP TagWriter is faster, works on every iPhone, and requires zero Shortcuts setup.' })
      )
    );

    mountModal(sheet);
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
            cls: "rec-timer rec-timer-live",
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
                    measureDuration(S.pendingPreviewUrl, function (sec) { S.pendingDuration = sec; });
                    if (!S.form.title) S.form.title = file.name.replace(/\.[^.]+$/, "");
                    render();
                  }
                }
              })
            )
          )
        ),
        renderPhotoField(S.photo, function () { render(); }),
        inputField("Name (optional)", "title", { placeholder: "Name (optional) — e.g. Grandma’s ornament" }),
        renderLabelsField(S.form.labels || (S.form.labels = []), function () { render(); }),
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
    var written = isWritten(tag.id);
    var selected = Boolean(S.selectedIds[tag.id]);
    var excerpt = "";
    if (tag.type === "voice") {
      excerpt = tag.transcript ? '“' + tag.transcript + '”' : (tag.audioBytes ? "Voice recording (" + Math.round(tag.audioBytes / 1024) + " KB)" : "Blank Talking Tag — tap Re-record / Edit anytime to add voice.");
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

    var checkbox = h("input", {
      cls: "tag-select-check",
      type: "checkbox",
      "aria-label": "Select " + displayName(tag),
      on: {
        change: function (e) {
          if (e.target.checked) S.selectedIds[tag.id] = true;
          else delete S.selectedIds[tag.id];
          render();
        }
      }
    });
    checkbox.checked = selected;

    var labels = Array.isArray(tag.labels) ? tag.labels : [];
    return h("article", { cls: "tag-card" + (selected ? " is-selected" : "") },
      safeMedia(tag.photoUrl) && tagHref(tag) ? h("a", { cls: "tag-thumb-link", href: tagHref(tag), target: "_blank", rel: "noopener noreferrer", "aria-label": "Preview " + displayName(tag) },
        h("img", { cls: "tag-thumb", src: safeMedia(tag.photoUrl), alt: "Photo of " + displayName(tag), loading: "lazy", decoding: "async" })
      ) : null,
      h("div", { cls: "tag-top" },
        h("div", { cls: "tag-title-head" },
          checkbox,
          h("div", { cls: "tag-title-wrap" },
            h("div", { cls: "tag-badges-row" },
              h("span", { cls: "tag-badge", text: meta.icon + " " + meta.label }),
              h("button", {
                cls: "written-toggle" + (written ? " is-written" : ""),
                type: "button",
                title: "Toggle whether you've written this link onto a physical NFC sticker",
                text: written ? "Written ✓" : "Not written",
                on: { click: function () { toggleWritten(tag.id); } }
              })
            ),
            h("h3", { cls: "tag-name" + (hasRealTitle(tag) ? "" : " tag-name-fallback"), text: displayName(tag) })
          )
        ),
        h("div", { cls: "tag-meta" },
          h("div", { text: (Number(tag.scanCount) || 0) + ((Number(tag.scanCount) || 0) === 1 ? " scan" : " scans") }),
          h("div", { text: fmtDate(tag.updatedAt) })
        )
      ),
      h("div", { cls: "tag-url-row" },
        h("code", { cls: "tag-url-code", text: tag.shortUrl }),
        h("button", { cls: "btn btn-sm", type: "button", text: "Copy", on: { click: function () { copyText(tag.shortUrl, "Copied tag URL!"); } } })
      ),
      labels.length ? h("div", { cls: "tag-label-pills" }, labels.map(function (l) {
        return h("button", { cls: "tag-label-pill" + (labelKey(S.filterLabel) === labelKey(l) ? " active" : ""), type: "button", text: l, title: "Filter by " + l, on: { click: function () {
          S.filterLabel = labelKey(S.filterLabel) === labelKey(l) ? "all" : l;
          render();
        } } });
      })) : null,
      excerpt ? h("p", { cls: "tag-excerpt", text: excerpt.length > 200 ? excerpt.slice(0, 197) + "…" : excerpt }) : null,
      tag.type === "voice" && tag.audioUrl
        ? h("audio", { cls: "tag-audio-mini", controls: true, preload: "none", src: safeMedia(tag.audioUrl) })
        : null,
      h("div", { cls: "tag-actions" },
        h("button", { cls: "btn btn-sm btn-primary", type: "button", text: "📡 Write to NFC", on: { click: function () { openWriteModal(tag); } } }),
        h("button", { cls: "btn btn-sm", type: "button", text: tag.type === "voice" ? "🎙 Re-record / Edit" : "✏️ Edit Live", on: { click: function () { loadTagIntoEditor(tag); } } }),
        tagHref(tag) ? h("a", { cls: "btn btn-sm", href: tagHref(tag), target: "_blank", rel: "noopener noreferrer", text: "👁 Preview" }) : null,
        h("button", { cls: "btn btn-sm btn-danger", type: "button", text: "Delete", on: { click: function () { deleteTag(tag); } } })
      )
    );
  }

  function renderLibrary() {
    var q = S.search.trim().toLowerCase();
    var filtered = S.tags.filter(function (t) {
      if (S.filterLabel && S.filterLabel !== "all") {
        var ls = Array.isArray(t.labels) ? t.labels : [];
        if (!ls.some(function (l) { return labelKey(l) === labelKey(S.filterLabel); })) return false;
      }
      if (S.filterType === "unwritten" && isWritten(t.id)) return false;
      if (S.filterType !== "all" && S.filterType !== "unwritten" && t.type !== S.filterType) return false;
      if (!q) return true;
      var hay = (t.title + " " + (t.labels || []).join(" ") + " " + t.transcript + " " + t.id + " " + JSON.stringify(t.payload || {})).toLowerCase();
      return hay.indexOf(q) >= 0;
    });

    var unwrittenCount = getUnwrittenTags().length;
    var selectedCount = getSelectedCount();
    var filters = [
      ["all", "All (" + S.tags.length + ")"],
      ["unwritten", "⏳ Not written (" + unwrittenCount + ")"],
      ["voice", "🔊 Talking"],
      ["redirect", "🔗 Links"],
      ["note", "📝 Notes"],
      ["vcard", "👤 Contacts"],
      ["wifi", "📶 Wi-Fi"]
    ];

    return h("section", { cls: "card" },
      h("h2", { cls: "card-title" },
        h("span", { text: "Your Dynamic NFC Tags" }),
        h("button", { cls: "btn btn-sm", type: "button", text: S.loading ? "Syncing…" : "↻ Refresh", on: { click: refreshTags } })
      ),
      h("div", { cls: "batch-bar" },
        h("button", { cls: "btn btn-sm btn-primary", type: "button", text: "➕ Batch Blank Tags", on: { click: openBatchCreateModal } }),
        h("button", { cls: "btn btn-sm btn-indigo", type: "button", disabled: !S.tags.length, text: "⚡ Quick-Tap Queue", on: { click: function () { openQuickTapModal(); } } }),
        h("button", { cls: "btn btn-sm", type: "button", disabled: !S.tags.length, text: "⬇ Export Links / CSV", on: { click: function () { openExportModal(); } } })
      ),
      selectedCount > 0
        ? h("div", { cls: "selection-bar" },
            h("span", { text: selectedCount + " tag" + (selectedCount === 1 ? "" : "s") + " selected" }),
            h("div", { cls: "tag-actions" },
              h("button", { cls: "btn btn-sm btn-indigo", type: "button", text: "⚡ Quick-Tap Selected", on: { click: function () { openQuickTapModal(); } } }),
              h("button", { cls: "btn btn-sm btn-primary", type: "button", text: "⬇ Export Selected", on: { click: function () { openExportModal(); } } }),
              h("button", { cls: "btn btn-sm", type: "button", text: "Clear", on: { click: function () { S.selectedIds = {}; render(); } } })
            )
          )
        : null,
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
      (function () {
        var names = DEFAULT_LABELS.slice();
        S.tags.forEach(function (t) {
          (Array.isArray(t.labels) ? t.labels : []).forEach(function (l) {
            if (!names.some(function (n) { return labelKey(n) === labelKey(l); })) names.push(l);
          });
        });
        if (S.filterLabel !== "all" && !names.some(function (n) { return labelKey(n) === labelKey(S.filterLabel); })) names.push(S.filterLabel);
        var counts = {};
        S.tags.forEach(function (t) { (Array.isArray(t.labels) ? t.labels : []).forEach(function (l) { counts[labelKey(l)] = (counts[labelKey(l)] || 0) + 1; }); });
        var btns = [h("button", {
          cls: "label-filter" + (S.filterLabel === "all" ? " active" : ""),
          type: "button",
          text: "All",
          on: { click: function () { S.filterLabel = "all"; render(); } }
        })].concat(names.map(function (n) {
          var active = S.filterLabel !== "all" && labelKey(S.filterLabel) === labelKey(n);
          var c = counts[labelKey(n)] || 0;
          return h("button", {
            cls: "label-filter" + (active ? " active" : "") + (c ? "" : " is-empty"),
            type: "button",
            "aria-pressed": active ? "true" : "false",
            text: n + (c ? " · " + c : ""),
            on: { click: function () { S.filterLabel = active ? "all" : n; render(); } }
          });
        }));
        return h("div", { cls: "label-filter-bar", role: "group", "aria-label": "Filter by tag" },
          h("span", { cls: "label-filter-title", text: "Tags:" }), btns);
      })(),
      filtered.length
        ? h("div", { cls: "tag-list" }, filtered.map(renderTagCard))
        : h("div", { cls: "empty-state" },
            h("div", { cls: "es-icon", text: S.loadError ? "⚠️" : "📡" }),
            h("h3", { text: S.loadError ? "Couldn’t load tags" : (S.tags.length ? "No matching tags" : "No NFC tags yet") }),
            h("p", { text: S.loadError ? S.loadError : (S.tags.length ? "Try clearing your search or filter." : "Record a Talking Tag, create a Dynamic Link, or use + Batch Blank Tags to generate a stack of links ready to burn onto stickers.") }),
            S.loadError ? h("button", { cls: "btn btn-primary", type: "button", text: "Try again", on: { click: function () { refreshTags(); } } }) : null
          )
    );
  }

  function render() {
    var root = document.getElementById("nfc-root");
    if (!root) return;
    root.hidden = false;
    clear(root);

    var totalScans = S.tags.reduce(function (sum, t) { return sum + (Number(t.scanCount) || 0); }, 0);
    var writtenCount = S.tags.filter(function (t) { return isWritten(t.id); }).length;

    var header = h("header", { cls: "nfc-header" },
      h("div", { cls: "nfc-brand" },
        h("img", { cls: "nfc-logo", src: "favicon.svg", alt: "" }),
        h("div", {},
          h("h1", { text: "NFC Studio" }),
          h("p", { text: "100% Free Talking Tags, Batch CSV Export & Quick-Tap Queue" })
        )
      ),
      h("div", { cls: "nfc-header-actions" },
        h("span", { cls: "stat-pill" },
          h("strong", { text: String(S.tags.length) }), " tags · ",
          h("strong", { text: String(writtenCount) }), " written · ",
          h("strong", { text: String(totalScans) }), " scans"
        ),
        h("button", { cls: "btn btn-sm btn-indigo", type: "button", disabled: !S.tags.length, text: "⚡ Quick-Tap Queue", on: { click: function () { openQuickTapModal(); } } }),
        h("button", { cls: "btn btn-sm", type: "button", disabled: !S.tags.length, text: "⬇ Export Links", on: { click: function () { openExportModal(); } } }),
        h("button", { cls: "btn btn-sm", type: "button", text: "📱 Free Setup Guide", on: { click: openSetupGuideModal } }),
        h("a", { cls: "btn btn-sm", href: "/collection/", text: "🖼 View Collection" })
      )
    );

    var banner = h("div", { cls: "superpower-banner" },
      h("span", { cls: "sp-icon", text: "✨" }),
      h("div", {},
        h("strong", { text: "Batch Burn Once, Update Forever: " }),
        h("span", { text: "Generate blank tags in bulk, export a 1-column CSV for free NFC Forge (iPhone) or run Quick-Tap Queue (iPhone Copy & Next / Android auto-write). Re-record audio or change links here anytime with zero rewrites." })
      )
    );

    var grid = h("div", { cls: "studio-grid" }, renderBuilder(), renderLibrary());
    root.appendChild(header);
    if (S.loadError) {
      root.appendChild(h("div", { cls: "empty-state", role: "alert" },
        h("h3", { text: "Couldn’t load tags" }),
        h("p", { text: S.loadError }),
        h("button", { cls: "btn btn-primary", type: "button", text: "Try again", on: { click: function () { refreshTags(); } } })
      ));
    }
    root.appendChild(banner);
    root.appendChild(grid);
  }

  /* ---------- Tap-to-Record / Assign (opened from a tapped tag: /nfc/?record=<id>) ---------- */
  var BLANK_NOTE_PLACEHOLDER = "Dynamic NFC tag — edit anytime in NFC Studio.";

  function rerenderQuickIfOpen() {
    if (!S.quick) return;
    var root = document.getElementById("nfc-modal-root");
    if (!root || !root.querySelector(".quick-sheet")) { S.quick = null; return; }
    renderQuickSheet();
  }

  function readRecordQuery() {
    try {
      var q = new URLSearchParams(window.location.search);
      var raw = q.get("record") || q.get("tag") || "";
      return raw.trim();
    } catch (e) { return ""; }
  }

  function clearRecordQuery() {
    try {
      var u = new URL(window.location.href);
      if (!u.searchParams.has("record") && !u.searchParams.has("tag")) return;
      u.searchParams.delete("record");
      u.searchParams.delete("tag");
      var qs = u.searchParams.toString();
      history.replaceState(history.state, "", u.pathname + (qs ? "?" + qs : "") + u.hash);
    } catch (e) {}
  }

  function isTagBlank(tag) {
    var p = tag.payload || {};
    function has(v) { return typeof v === "string" && v.trim() !== ""; }
    if (tag.type === "voice") return !(Number(tag.audioBytes) > 0) && !(Number(tag.photoBytes) > 0);
    if (tag.type === "redirect") return !has(p.targetUrl);
    if (tag.type === "note") {
      var body = has(p.body) ? p.body.trim() : "";
      return (!body || body === BLANK_NOTE_PLACEHOLDER) && !has(p.linkUrl);
    }
    if (tag.type === "vcard") return !(has(p.fullName) || has(p.phone) || has(p.email) || has(p.website));
    if (tag.type === "wifi") return !has(p.ssid);
    return false;
  }

  function openRecordFromQuery() {
    var id = readRecordQuery();
    if (!id) return;
    if (!/^[0-9A-Za-z_-]{6,24}$/.test(id)) {
      clearRecordQuery();
      toast("That tag link doesn’t look right. Pick the tag from your list below instead.");
      return;
    }
    var tag = null;
    S.tags.forEach(function (t) { if (t.id === id) tag = t; });
    if (!tag) {
      clearRecordQuery();
      toast("Couldn’t find tag “" + id + "” — it may have been deleted. Pick a tag from your list below.");
      return;
    }
    openQuickRecordModal(tag);
  }

  function qField(label, key, opts) {
    opts = opts || {};
    var Q = S.quick;
    var input = opts.textarea
      ? h("textarea", { rows: opts.rows || 4, placeholder: opts.placeholder || "", on: { input: function (e) { Q.form[key] = e.target.value; } } })
      : h("input", { type: opts.type || "text", placeholder: opts.placeholder || "", autocomplete: "off", autocapitalize: opts.type === "url" ? "none" : null, on: { input: function (e) { Q.form[key] = e.target.value; } } });
    input.value = Q.form[key] || "";
    return h("div", { cls: "field" }, h("label", { text: label }), input);
  }

  function openQuickRecordModal(tag) {
    var p = tag.payload || {};
    var blank = isTagBlank(tag);
    var noteBody = p.body || "";
    if (tag.type === "note" && noteBody.trim() === BLANK_NOTE_PLACEHOLDER) noteBody = "";
    var speakerNote = p.speakerNote || "";
    if (speakerNote.trim() === "Ready to record — edit in NFC Studio") speakerNote = "";
    S.quick = {
      tag: tag,
      blank: blank,
      // Blank tags open on the giant Record Voice button; the type chips let anyone assign something else.
      type: blank ? "voice" : (tag.type || "voice"),
      saving: false,
      done: null,
      form: {
        title: tag.title || "",
        speakerNote: speakerNote,
        transcript: tag.transcript || "",
        targetUrl: p.targetUrl || "",
        description: p.description || "",
        noteBody: noteBody,
        linkUrl: p.linkUrl || "",
        linkLabel: p.linkLabel || "",
        fullName: p.fullName || "",
        phone: p.phone || "",
        email: p.email || "",
        org: p.org || "",
        role: p.role || "",
        website: p.website || "",
        vcardNote: tag.type === "vcard" ? (p.note || "") : "",
        ssid: p.ssid || "",
        password: p.password || "",
        security: p.security || "WPA",
        wifiNote: tag.type === "wifi" ? (p.note || "") : ""
      }
    };
    S.quick.photo = newPhotoState(tag);
    S.quick.form.labels = Array.isArray(tag.labels) ? tag.labels.slice() : [];
    S.quick.form.title = editableTitle(tag);
    clearPendingAudio();
    renderQuickSheet();
  }

  function quickPayload() {
    var f = S.quick.form, t = S.quick.type;
    if (t === "redirect") return { targetUrl: f.targetUrl.trim(), description: f.description.trim() };
    if (t === "note") return { body: f.noteBody.trim(), linkUrl: f.linkUrl.trim(), linkLabel: f.linkLabel.trim() };
    if (t === "vcard") return { fullName: f.fullName.trim(), phone: f.phone.trim(), email: f.email.trim(), org: f.org.trim(), role: f.role.trim(), website: f.website.trim(), note: f.vcardNote.trim() };
    if (t === "wifi") return { ssid: f.ssid.trim(), password: f.password, security: f.security || "WPA", note: f.wifiNote.trim() };
    return Object.assign({ durationSec: S.pendingDuration || (S.quick.tag.payload && S.quick.tag.payload.durationSec) || 0 }, ((S.quick.tag.payload && S.quick.tag.payload.speakerNote) || "").trim() === "Ready to record — edit in NFC Studio" ? { speakerNote: "" } : {}); // subtitle field removed; keep any existing speakerNote
  }

  function saveQuick() {
    var Q = S.quick;
    if (!Q || Q.saving || S.recording) return;
    var type = Q.type;
    var payload = quickPayload();
    if (type === "redirect" && !/^https?:\/\//i.test(payload.targetUrl || "")) { toast("Enter a valid https:// or http:// destination URL."); return; }
    if (type === "wifi" && !payload.ssid) { toast("Enter the Wi-Fi network name (SSID)."); return; }
    if (type === "note" && !payload.body && !payload.linkUrl) { toast("Write a message (or add a link) for this info card."); return; }
    if (type === "voice" && !S.pendingBlob && !(Q.tag.type === "voice" && Number(Q.tag.audioBytes) > 0)) {
      toast("Tap the big Record button first.");
      return;
    }
    Q.saving = true;
    renderQuickSheet();
    var title = Q.form.title.trim();
    var body = { type: type, title: title, labels: (Q.form.labels || []).slice(), payload: payload };
    var photoState = Q.photo;
    if (type === "voice") body.transcript = Q.form.transcript.trim();
    var id = Q.tag.id;
    api("/api/tags/" + encodeURIComponent(id), { method: "PATCH", body: body }).then(function (res) {
      if (type === "voice" && S.pendingBlob) {
        var blob = S.pendingBlob;
        var mime = S.pendingMime || blob.type || "audio/webm";
        var dur = S.pendingDuration;
        return uploadAudioToTag(id, blob, mime, dur).then(function (up) {
          return { tag: up.tag || res.tag, transcribed: up.transcriptStatus === "ok" };
        }).catch(function (err) {
          S.lastFailedUpload = { tagId: id, blob: blob, mime: mime, duration: dur, quick: true };
          throw new Error("Saved, but audio upload failed (" + err.message + "). Tap Retry Upload.");
        });
      }
      return { tag: res.tag, transcribed: false };
    }).then(function (out) {
      return syncPhoto(id, photoState).then(function (t) {
        if (t) out.tag = t;
        return out;
      }).catch(function (err) {
        throw new Error("Saved, but the photo couldn't be uploaded (" + err.message + "). Open the tag again to retry the photo.");
      });
    }).then(function (out) {
      if (!S.quick) return;
      S.quick.saving = false;
      S.quick.done = out;
      clearPendingAudio();
      renderQuickSheet();
      return refreshTags();
    }).catch(function (err) {
      if (S.quick) { S.quick.saving = false; renderQuickSheet(); }
      toast(err.message || "Could not save tag.");
    });
  }

  function renderQuickSheet() {
    var Q = S.quick;
    if (!Q) return;
    var root = document.getElementById("nfc-modal-root");
    if (!root) return;
    var tag = Q.tag;
    var meta = TYPE_META[tag.type] || TYPE_META.voice;
    var sheet;

    if (Q.done) {
      var saved = Q.done.tag || tag;
      sheet = h("div", { cls: "modal-sheet quick-sheet", role: "dialog", "aria-modal": "true", "aria-label": "Tag saved" },
        h("div", { cls: "quick-done" },
          h("div", { cls: "quick-done-emoji", "aria-hidden": "true", text: "✅" }),
          safeMedia(saved.photoUrl) ? h("img", { cls: "quick-done-photo", src: safeMedia(saved.photoUrl), alt: "Saved photo" }) : null,
          h("h2", { text: hasRealTitle(saved) ? "Saved to “" + saved.title.trim() + "”" : "Saved to this tag" }),
          (saved.labels && saved.labels.length) ? h("div", { cls: "tag-label-pills quick-done-labels" }, saved.labels.map(function (l) { return h("span", { cls: "tag-label-pill", text: l }); })) : null,
          h("p", { cls: "quick-sub", text: Q.done.transcribed ? "Voice saved and auto-transcribed. Anyone who taps this sticker hears it right away — no rewrite needed." : "This sticker now shows the new content — no rewrite needed." }),
          saved.type === "voice" && saved.transcript && /[\p{L}\p{N}]/u.test(saved.transcript) ? h("div", { cls: "quick-transcript" }, h("span", { cls: "quick-label", text: "Transcript" }), h("p", { text: saved.transcript })) : null,
          h("div", { cls: "quick-actions" },
            tagHref(tag) ? h("a", { cls: "btn btn-lg", href: tagHref(tag), target: "_blank", rel: "noopener noreferrer", text: "👁 Preview Public Page" }) : null,
            h("button", { cls: "btn btn-lg btn-primary", type: "button", text: "Done", on: { click: closeModal } })
          )
        )
      );
    } else {
      var nodes = [];
      if (Q.type === "voice") {
        var bars = [];
        for (var i = 0; i < 14; i++) bars.push(h("span", { cls: "rec-bar" }));
        var hasAudio = tag.type === "voice" && Number(tag.audioBytes) > 0;
        nodes.push(
          h("div", { cls: "rec-box quick-rec" },
            h("button", {
              cls: "rec-btn quick-rec-btn" + (S.recording ? " recording" : ""),
              id: "quick-record-btn",
              type: "button",
              "aria-pressed": S.recording ? "true" : "false",
              text: S.recording ? "⏹ Stop Recording" : (S.pendingBlob ? "🎙 Record Again" : (hasAudio ? "🎙️ Re-record Voice" : "🎙️ Record Voice")),
              on: { click: function () { toggleRecording(); setTimeout(rerenderQuickIfOpen, 0); } }
            }),
            S.recording ? h("div", { cls: "rec-meter", "aria-hidden": "true" }, bars) : null,
            h("p", {
              cls: "rec-timer" + (S.recording ? " rec-timer-live" : ""),
              text: S.recording
                ? "Recording " + fmtTimer(S.recElapsed) + " (tap Stop when done)"
                : (S.pendingBlob
                    ? "Ready to save (" + fmtTimer(S.pendingDuration) + " · " + Math.round(S.pendingBlob.size / 1024) + " KB) — tap Save & Done to auto-transcribe"
                    : (hasAudio ? "This tag already has a recording. Record a new one to replace it, or just edit the details below." : "Tap once, speak your message, then tap Stop."))
            }),
            S.pendingPreviewUrl ? h("div", { cls: "rec-preview" }, h("audio", { controls: true, playsinline: true, src: S.pendingPreviewUrl })) : null,
            (!S.pendingPreviewUrl && hasAudio && tag.audioUrl) ? h("div", { cls: "rec-preview" }, h("span", { cls: "quick-label", text: "Current recording" }), h("audio", { controls: true, playsinline: true, preload: "none", src: tag.audioUrl })) : null,
            h("div", { cls: "file-fallback" },
              "Or ",
              h("label", {}, "upload an audio file",
                h("input", { type: "file", accept: "audio/*", on: { change: function (e) {
                  var file = e.target.files && e.target.files[0];
                  if (!file) return;
                  clearPendingAudio();
                  S.pendingBlob = file;
                  S.pendingMime = file.type || "audio/mpeg";
                  S.pendingDuration = 0;
                  S.pendingPreviewUrl = URL.createObjectURL(file);
                  rerenderQuickIfOpen();
                } } })
              )
            )
          )
        );
      }

      if (Q.photo) nodes.push(renderPhotoField(Q.photo, rerenderQuickIfOpen));
      nodes.push(qField("Name (optional)", "title", { placeholder: "Name (optional) — e.g. Grandma’s ornament" }));
      nodes.push(renderLabelsField(Q.form.labels || (Q.form.labels = []), rerenderQuickIfOpen));
      if (Q.type === "voice") {
        if (tag.type === "voice" && Number(tag.audioBytes) > 0) nodes.push(qField("Transcript (editable)", "transcript", { textarea: true, rows: 3 }));
      } else if (Q.type === "redirect") {
        nodes.push(qField("Destination URL", "targetUrl", { type: "url", placeholder: "https://…" }));
        nodes.push(qField("Note (optional)", "description", { placeholder: "Where this sticker is placed" }));
      } else if (Q.type === "note") {
        nodes.push(qField("Message", "noteBody", { textarea: true, placeholder: "Write the text shown when someone taps this tag…" }));
        nodes.push(h("div", { cls: "field-row" },
          qField("Optional Button Label", "linkLabel", { placeholder: "Open Guide" }),
          qField("Optional Button URL", "linkUrl", { type: "url", placeholder: "https://…" })
        ));
      } else if (Q.type === "vcard") {
        nodes.push(qField("Full Name", "fullName", { placeholder: "Warren Daisey" }));
        nodes.push(h("div", { cls: "field-row" },
          qField("Phone", "phone", { type: "tel" }),
          qField("Email", "email", { type: "email" })
        ));
        nodes.push(h("div", { cls: "field-row" }, qField("Company / Org", "org"), qField("Role / Title", "role")));
        nodes.push(qField("Website", "website", { type: "url", placeholder: "https://…" }));
        nodes.push(qField("Note", "vcardNote"));
      } else if (Q.type === "wifi") {
        nodes.push(qField("Network Name (SSID)", "ssid", { placeholder: "GuestWiFi" }));
        nodes.push(h("div", { cls: "field-row" },
          qField("Password", "password"),
          h("div", { cls: "field" }, h("label", { text: "Security" }),
            h("select", { on: { change: function (e) { Q.form.security = e.target.value; } } },
              h("option", { value: "WPA", selected: Q.form.security === "WPA", text: "WPA / WPA2 / WPA3" }),
              h("option", { value: "WEP", selected: Q.form.security === "WEP", text: "WEP" }),
              h("option", { value: "nopass", selected: Q.form.security === "nopass", text: "Open (No Password)" })
            )
          )
        ));
        nodes.push(qField("Note (optional)", "wifiNote"));
      }

      sheet = h("div", { cls: "modal-sheet quick-sheet", role: "dialog", "aria-modal": "true", "aria-label": "Record or assign tag" },
        h("div", { cls: "modal-head" },
          h("h2", { text: Q.blank ? "🎙️ Record / Assign This Tag" : "✏️ Edit / Re-record This Tag" }),
          h("button", { cls: "btn btn-sm", type: "button", "aria-label": "Close", text: "✕", on: { click: closeModal } })
        ),
        h("div", { cls: "quick-tagline" },
          h("span", { cls: "tag-badge", text: meta.icon + " " + meta.label }),
          h("span", { cls: "quick-id", text: "ID " + tag.id }),
          Q.blank ? h("span", { cls: "quick-blank", text: "Blank — ready to set up" }) : null
        ),
        nodes,
        h("div", { cls: "quick-actions" },
          h("button", {
            cls: "btn btn-lg btn-primary quick-save",
            id: "quick-save-btn",
            type: "button",
            disabled: Q.saving || S.recording,
            text: Q.saving ? (Q.type === "voice" && S.pendingBlob ? "Saving & Transcribing…" : "Saving…") : "✅ Save & Done",
            on: { click: saveQuick }
          }),
          h("button", { cls: "btn btn-lg", type: "button", text: "Cancel", disabled: Q.saving, on: { click: closeModal } }),
          S.lastFailedUpload && S.lastFailedUpload.quick
            ? h("button", { cls: "btn btn-lg btn-green", type: "button", text: "↻ Retry Upload", on: { click: retryFailedUpload } })
            : null
        )
      );
    }

    S.qtAutoRunning = false;
    S.qtAutoSession++;
    clear(root);
    root.appendChild(h("div", { cls: "modal-backdrop quick-backdrop", on: { click: function (e) { if (e.target === e.currentTarget && S.quick && !S.quick.saving) closeModal(); } } }, sheet));
    if (S.recording) animateMeter();
  }

  function start() {
    S.secret = "";
    S.bearer = "";
    render();
    refreshTags().then(function () {
      if (!S.loading && !S.loadError) openRecordFromQuery();
    });
  }

  function releaseMic() {
    if (S.recording && S.mediaRecorder && S.mediaRecorder.state !== "inactive") {
      try { S.mediaRecorder.stop(); }
      catch (e) { S.recording = false; stopMicHardware(); }
    } else if (S.mediaStream || S.audioCtx) {
      stopMicHardware();
    }
  }
  window.addEventListener("pagehide", releaseMic);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) releaseMic();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
