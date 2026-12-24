/* Money (/money/) — Warren's Private Multi-Bank Spending & Subscriptions Tracker.
   Unlocks via /private/gate.js (WdGate) and talks to https://wd-money.wtdaisey.workers.dev. */
(function () {
  "use strict";

  var ENDPOINT = "https://wd-money.wtdaisey.workers.dev";
  var CATEGORIES = [
    "Food & Dining", "Groceries", "Shopping", "Software & AI", "Subscriptions",
    "Transport & Gas", "Travel", "Bills & Utilities", "Health & Medical",
    "Entertainment", "Education", "Giving & Donations", "Transfers", "Income", "Other"
  ];
  var CAT_COLORS = {
    "Software & AI": "#2563eb",
    "Subscriptions": "#7c3aed",
    "Shopping": "#f59e0b",
    "Food & Dining": "#ef4444",
    "Groceries": "#10b981",
    "Transport & Gas": "#0ea5e9",
    "Travel": "#ec4899",
    "Bills & Utilities": "#6366f1",
    "Health & Medical": "#14b8a6",
    "Entertainment": "#f97316",
    "Education": "#8b5cf6",
    "Giving & Donations": "#84cc16",
    "Transfers": "#64748b",
    "Income": "#059669",
    "Other": "#94a3b8"
  };
  var ACCOUNT_COLORS = [
    "#111827", "#059669", "#2563eb", "#008cff", "#0d9488",
    "#ea580c", "#f59e0b", "#7c3aed", "#dc2626", "#db2777"
  ];

  var S = {
    secret: "",
    bearer: "",
    accounts: [],
    transactions: [],
    subscriptions: [],
    recurringCandidates: [],
    tab: "overview",
    selectedAccount: "all",
    rangePreset: "90d", // month | 30d | 90d | year | all | custom
    customFrom: "",
    customTo: "",
    subFilter: "all", // all | active | paused | canceled
    txSearch: "",
    txCategory: "all",
    txType: "all",
    // Import state
    importRows: [],
    importFormatLabel: "",
    importAccountId: "",
    importFlipSigns: false,
    importSource: "csv",
    importBusy: false,
    ocrBusy: false,
    ocrRows: [],
    ocrAccountId: "",
    ocrModel: "",
    modal: null,
    loading: false,
    bootError: "",
    saving: false
  };
  var bootSeq = 0;
  var modalReturnFocus = null;

  function rememberModalFocus(btn) {
    if (!btn) { modalReturnFocus = null; return; }
    modalReturnFocus = {
      open: btn.getAttribute("data-open-modal") || "",
      editTx: btn.getAttribute("data-edit-tx") || "",
      editSub: btn.getAttribute("data-edit-sub") || ""
    };
  }

  function restoreModalFocus() {
    var saved = modalReturnFocus;
    modalReturnFocus = null;
    if (!saved) return;
    var sel = saved.open ? '[data-open-modal="' + saved.open + '"]'
      : saved.editTx ? '[data-edit-tx="' + saved.editTx + '"]'
      : saved.editSub ? '[data-edit-sub="' + saved.editSub + '"]' : "";
    var node = sel ? document.querySelector(sel) : null;
    if (node && typeof node.focus === "function") {
      try { node.focus(); } catch (e) {}
    }
  }

  /* ---------- Utilities ---------- */
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeColor(value) {
    var color = String(value || "").trim();
    return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color) ? color : "#94a3b8";
  }

  function fmtMoney(n) {
    var v = Number(n);
    if (!Number.isFinite(v)) v = 0;
    var sign = v < 0 ? "-" : "";
    return sign + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function todayStr() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function shiftDays(days) {
    var d = new Date();
    d.setDate(d.getDate() + days);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function normalizeMonthly(amount, cadence) {
    var a = Number(amount || 0);
    if (cadence === "weekly") return (a * 52) / 12;
    if (cadence === "biweekly") return (a * 26) / 12;
    if (cadence === "quarterly") return a / 3;
    if (cadence === "yearly") return a / 12;
    return a;
  }

  function cadenceLabel(c) {
    return { weekly: "Weekly", biweekly: "Bi-weekly", monthly: "Monthly", quarterly: "Quarterly", yearly: "Yearly" }[c] || c;
  }

  function accountById(id) {
    for (var i = 0; i < S.accounts.length; i++) {
      if (S.accounts[i].id === id) return S.accounts[i];
    }
    return null;
  }

  var toastTimer = 0;
  function toast(msg) {
    var el = document.getElementById("money-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3200);
  }

  async function sha256Hex(str) {
    var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
  }

  async function api(path, opts) {
    opts = opts || {};
    var headers = { Accept: "application/json", Authorization: "Bearer " + S.bearer };
    var body;
    if (opts.body != null) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.body);
    }
    var res = await fetch(ENDPOINT + path, {
      method: opts.method || "GET",
      headers: headers,
      body: body,
      mode: "cors",
      credentials: "omit",
      cache: "no-store"
    });
    if (opts.raw) {
      if (!res.ok) throw new Error("Request failed (" + res.status + ")");
      return res;
    }
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.error || "Request failed (" + res.status + ")");
    return data;
  }

  function asRecords(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(function (row) { return row && typeof row === "object"; });
  }

  async function loadBootstrap() {
    var seq = ++bootSeq;
    S.loading = true;
    S.bootError = "";
    if (!S.accounts.length && !S.transactions.length && !S.subscriptions.length) render();
    try {
      var data = await api("/api/bootstrap");
      if (seq !== bootSeq) return;
      S.accounts = asRecords(data && data.accounts);
      S.transactions = asRecords(data && data.transactions);
      S.subscriptions = asRecords(data && data.subscriptions);
      S.recurringCandidates = asRecords(data && data.recurringCandidates);
      S.loading = false;
      render();
    } catch (err) {
      if (seq !== bootSeq) return;
      S.loading = false;
      S.bootError = (err && err.message) || "Couldn’t load Money.";
      render();
    }
  }

  function accountOptions(selectedId) {
    var opts = ['<option value="">Unassigned (choose later)</option>'];
    S.accounts.forEach(function (a) {
      opts.push('<option value="' + esc(a.id) + '"' + (a.id === selectedId ? " selected" : "") + ">" + esc(a.name + (a.last4 ? " •••• " + a.last4 : "")) + "</option>");
    });
    return opts.join("");
  }

  /* ---------- Date Range & Filtering ---------- */
  function activeRangeBounds() {
    var today = todayStr();
    if (S.rangePreset === "month") {
      return { from: today.slice(0, 8) + "01", to: today, label: "This Month" };
    }
    if (S.rangePreset === "30d") {
      return { from: shiftDays(-30), to: today, label: "Last 30 Days" };
    }
    if (S.rangePreset === "90d") {
      return { from: shiftDays(-90), to: today, label: "Last 90 Days" };
    }
    if (S.rangePreset === "year") {
      return { from: today.slice(0, 4) + "-01-01", to: today, label: "This Year" };
    }
    if (S.rangePreset === "custom") {
      return { from: S.customFrom || "0000-01-01", to: S.customTo || "9999-12-31", label: "Custom Range" };
    }
    return { from: "0000-01-01", to: "9999-12-31", label: "All Time" };
  }

  function txInRange(ignoreAccount) {
    var b = activeRangeBounds();
    return S.transactions.filter(function (t) {
      if (t.date < b.from || t.date > b.to) return false;
      if (!ignoreAccount && S.selectedAccount !== "all") {
        if (S.selectedAccount === "unassigned") return !t.account_id;
        return t.account_id === S.selectedAccount;
      }
      return true;
    });
  }

  function filteredSubs() {
    return S.subscriptions.filter(function (s) {
      if (S.selectedAccount !== "all") {
        if (S.selectedAccount === "unassigned") { if (s.account_id) return false; }
        else if (s.account_id !== S.selectedAccount) return false;
      }
      if (S.subFilter !== "all" && s.status !== S.subFilter) return false;
      return true;
    });
  }

  function filteredTxLedger() {
    var q = S.txSearch.trim().toLowerCase();
    return txInRange(false).filter(function (t) {
      if (S.txCategory !== "all" && t.category !== S.txCategory) return false;
      if (S.txType !== "all" && t.type !== S.txType) return false;
      if (q) {
        var hay = (t.merchant + " " + t.notes + " " + t.category + " " + t.source).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  /* ---------- Multi-Bank CSV / TSV / OFX / QFX Parsers ---------- */
  function parseDateAny(raw) {
    var s = String(raw || "").trim().replace(/^"|"$/g, "");
    if (!s) return "";
    // YYYY-MM-DD or YYYY/MM/DD
    var m1 = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m1) return m1[1] + "-" + m1[2].padStart(2, "0") + "-" + m1[3].padStart(2, "0");
    // MM/DD/YYYY or MM-DD-YYYY or MM/DD/YY
    var m2 = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
    if (m2) {
      var yr = m2[3].length === 2 ? "20" + m2[3] : m2[3];
      return yr + "-" + m2[1].padStart(2, "0") + "-" + m2[2].padStart(2, "0");
    }
    // OFX YYYYMMDD
    var m3 = s.match(/^(\d{4})(\d{2})(\d{2})/);
    if (m3) return m3[1] + "-" + m3[2] + "-" + m3[3];
    var dt = Date.parse(s);
    if (!Number.isNaN(dt)) {
      var parsed = new Date(dt);
      return parsed.getFullYear() + "-" + String(parsed.getMonth() + 1).padStart(2, "0") + "-" + String(parsed.getDate()).padStart(2, "0");
    }
    return "";
  }

  function parseAmountAny(raw) {
    if (raw == null) return NaN;
    var s = String(raw).trim();
    if (!s) return NaN;
    var neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
    var cleaned = s.replace(/[^0-9.]/g, "");
    if (!cleaned) return NaN;
    var num = parseFloat(cleaned);
    return neg ? -num : num;
  }

  function parseDelimited(text, delimiter) {
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') { inQuotes = false; }
        else { field += ch; }
      } else {
        if (ch === '"') { inQuotes = true; }
        else if (ch === delimiter) { row.push(field.trim()); field = ""; }
        else if (ch === "\r") { /* skip */ }
        else if (ch === "\n") { row.push(field.trim()); if (row.some(Boolean)) rows.push(row); row = []; field = ""; }
        else { field += ch; }
      }
    }
    if (field || row.length) {
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
    }
    return rows;
  }

  function parseOfxQfx(text) {
    var blocks = text.split(/<STMTTRN>/i).slice(1);
    var out = [];
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i].split(/<\/STMTTRN>/i)[0];
      var getTag = function (tag) {
        var m = b.match(new RegExp("<" + tag + ">([^<\r\n]+)", "i"));
        return m ? m[1].trim() : "";
      };
      var date = parseDateAny(getTag("DTPOSTED") || getTag("DTUSER"));
      var amt = parseAmountAny(getTag("TRNAMT"));
      var name = getTag("NAME") || getTag("MEMO");
      var memo = getTag("MEMO");
      if (!date || !name || !Number.isFinite(amt) || amt === 0) continue;
      out.push({
        checked: true,
        date: date,
        merchant: name,
        amount: Number(Math.abs(amt).toFixed(2)),
        rawSign: amt < 0 ? -1 : 1,
        type: amt < 0 ? "expense" : "income",
        category: "Other",
        notes: memo && memo !== name ? memo : ""
      });
    }
    return { format: "OFX / QFX Bank Statement", rows: out };
  }

  function parseBankCsv(text) {
    // Strip BOM
    text = text.replace(/^\uFEFF/, "");
    // Detect delimiter (TSV vs CSV)
    var firstLines = text.split(/\r?\n/).slice(0, 12);
    var headerIdx = 0;
    var bestScore = -1;
    var delim = ",";
    for (var i = 0; i < firstLines.length; i++) {
      var line = firstLines[i];
      var tabs = (line.match(/\t/g) || []).length;
      var commas = (line.match(/,/g) || []).length;
      var low = line.toLowerCase();
      var score = 0;
      if (/date/.test(low)) score += 3;
      if (/(description|merchant|name|payee|details|vendor)/.test(low)) score += 3;
      if (/(amount|debit|credit|total|value)/.test(low)) score += 3;
      if (score > bestScore && (tabs > 0 || commas > 0)) {
        bestScore = score;
        headerIdx = i;
        delim = tabs > commas ? "\t" : ",";
      }
    }
    var trimmed = text.split(/\r?\n/).slice(headerIdx).join("\n");
    var grid = parseDelimited(trimmed, delim);
    if (grid.length < 2) return { format: "CSV", rows: [] };

    var headers = grid[0].map(function (h) { return h.toLowerCase().trim(); });
    var hStr = headers.join("|");

    // Auto-detect bank format
    var bankName = "Generic Bank CSV";
    var positiveIsExpense = false;
    if (hStr.includes("clearing date") && hStr.includes("purchased by")) {
      bankName = "Apple Card CSV"; positiveIsExpense = true;
    } else if (hStr.includes("transaction date") && hStr.includes("post date") && hStr.includes("category")) {
      bankName = "Chase CSV"; positiveIsExpense = false;
    } else if (hStr.includes("trans. date") && hStr.includes("post date")) {
      bankName = "Discover CSV"; positiveIsExpense = true;
    } else if (hStr.includes("card no.") && hStr.includes("debit") && hStr.includes("credit")) {
      bankName = "Capital One CSV";
    } else if (hStr.includes("status") && hStr.includes("debit") && hStr.includes("credit") && hStr.includes("description")) {
      bankName = "Citi CSV";
    } else if (hStr.includes("date") && hStr.includes("description") && hStr.includes("amount") && hStr.includes("running bal")) {
      bankName = "Bank of America CSV"; positiveIsExpense = false;
    } else if (hStr.includes("datetime") && hStr.includes("amount (total)")) {
      bankName = "Venmo CSV"; positiveIsExpense = false;
    } else if (hStr.includes("gross") && hStr.includes("fee") && hStr.includes("net")) {
      bankName = "PayPal CSV"; positiveIsExpense = false;
    } else if (hStr.includes("appears on your statement as") || (headers.length <= 5 && hStr.includes("date") && hStr.includes("description") && hStr.includes("amount"))) {
      bankName = "Amex / Card CSV"; positiveIsExpense = true;
    }

    function findCol(patterns) {
      for (var p = 0; p < patterns.length; p++) {
        for (var c = 0; c < headers.length; c++) {
          if (patterns[p].test(headers[c])) return c;
        }
      }
      return -1;
    }

    var iDate = findCol([/^transaction date$/, /^trans\.? date$/, /^date$/, /datetime/, /post date/, /date/]);
    var iMerch = findCol([/^merchant$/, /^description$/, /^name$/, /^payee$/, /^vendor$/, /note/, /details/]);
    var iAmt = findCol([/^amount \(total\)$/, /^amount \(usd\)$/, /^amount$/, /^net$/, /^gross$/, /amount/]);
    var iDebit = findCol([/^debit$/, /withdrawal/, /charge/]);
    var iCredit = findCol([/^credit$/, /deposit/]);
    var iCat = findCol([/^category$/]);
    var iType = findCol([/^type$/, /^transaction type$/]);

    var rows = [];
    for (var r = 1; r < grid.length; r++) {
      var cols = grid[r];
      var date = iDate >= 0 ? parseDateAny(cols[iDate]) : "";
      var merchant = iMerch >= 0 ? String(cols[iMerch] || "").trim() : "";
      if (!date || !merchant) continue;

      var amt = NaN;
      var type = "expense";
      if (iDebit >= 0 || iCredit >= 0) {
        var deb = iDebit >= 0 ? parseAmountAny(cols[iDebit]) : NaN;
        var cr = iCredit >= 0 ? parseAmountAny(cols[iCredit]) : NaN;
        if (Number.isFinite(deb) && deb !== 0) { amt = Math.abs(deb); type = "expense"; }
        else if (Number.isFinite(cr) && cr !== 0) { amt = Math.abs(cr); type = "income"; }
      } else if (iAmt >= 0) {
        var rawA = parseAmountAny(cols[iAmt]);
        if (Number.isFinite(rawA) && rawA !== 0) {
          amt = Math.abs(rawA);
          type = positiveIsExpense ? (rawA > 0 ? "expense" : "income") : (rawA < 0 ? "expense" : "income");
        }
      }
      if (!Number.isFinite(amt) || amt === 0) continue;

      var rawType = iType >= 0 ? String(cols[iType] || "").toLowerCase() : "";
      if (/(payment|transfer|autopay|credit card payment)/.test(rawType) || /^(payment thank you|autopay payment|online payment)/i.test(merchant)) {
        type = "transfer";
      }

      rows.push({
        checked: true,
        date: date,
        merchant: merchant,
        amount: Number(amt.toFixed(2)),
        type: type,
        category: iCat >= 0 && cols[iCat] ? cols[iCat] : "Other",
        notes: ""
      });
    }
    return { format: bankName, rows: rows };
  }

  /* ---------- SVG Donut Chart ---------- */
  function renderDonut(catEntries, total) {
    if (!catEntries.length || total <= 0) {
      return '<div class="m-empty">No spending in this period yet.</div>';
    }
    var r = 64, cx = 84, cy = 84, circ = 2 * Math.PI * r;
    var offset = 0;
    var circles = catEntries.map(function (entry) {
      var frac = entry.total / total;
      var len = Math.max(frac * circ, 1.5);
      var dash = len + " " + (circ - len);
      var color = CAT_COLORS[entry.category] || "#64748b";
      var seg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="22" stroke-dasharray="' + dash + '" stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
      offset += frac * circ;
      return seg;
    }).join("");

    var legend = catEntries.slice(0, 8).map(function (e) {
      var pct = Math.round((e.total / total) * 100);
      var color = CAT_COLORS[e.category] || "#64748b";
      return '<div class="m-cat-row" data-jump-cat="' + esc(e.category) + '">' +
        '<span class="m-cat-swatch" style="background:' + color + '"></span>' +
        '<span class="m-cat-name">' + esc(e.category) + '</span>' +
        '<span class="m-cat-pct">' + pct + '%</span>' +
        '<span class="m-cat-amt">' + fmtMoney(e.total) + '</span>' +
        '</div>';
    }).join("");

    return '<div class="m-donut-wrap">' +
      '<svg class="m-donut-svg" viewBox="0 0 168 168" aria-label="Spending by category">' +
      '<circle cx="84" cy="84" r="64" fill="none" stroke="var(--m-surface-2)" stroke-width="22"/>' +
      circles +
      '<text x="84" y="79" text-anchor="middle" fill="var(--m-muted)" font-size="11" font-weight="600">SPENT</text>' +
      '<text x="84" y="99" text-anchor="middle" fill="var(--m-text)" font-size="16" font-weight="800">' + esc(fmtMoney(total)) + '</text>' +
      '</svg>' +
      '<div class="m-cat-list">' + legend + '</div>' +
      '</div>';
  }

  /* ---------- Views ---------- */
  function renderAccountBar() {
    var allTx = txInRange(true);
    var totalsByAcct = {};
    var totalAll = 0;
    var unassignedTotal = 0;
    allTx.forEach(function (t) {
      if (t.type !== "expense") return;
      totalAll += Number(t.amount);
      if (t.account_id) totalsByAcct[t.account_id] = (totalsByAcct[t.account_id] || 0) + Number(t.amount);
      else unassignedTotal += Number(t.amount);
    });

    var chips = [
      '<button type="button" class="m-acct-chip' + (S.selectedAccount === "all" ? " active" : "") + '" data-acct="all">' +
      '<span class="m-acct-dot" style="background:var(--m-accent)"></span>' +
      '<span class="m-acct-chip-meta"><span class="m-acct-chip-name">All Accounts</span><span class="m-acct-chip-sub">' + S.accounts.length + ' accounts</span></span>' +
      '<span class="m-acct-chip-amt">' + fmtMoney(totalAll) + '</span>' +
      '</button>'
    ];

    S.accounts.forEach(function (a) {
      var sub = [a.institution || a.type, a.last4 ? "•••• " + a.last4 : ""].filter(Boolean).join(" · ");
      chips.push(
        '<button type="button" class="m-acct-chip' + (S.selectedAccount === a.id ? " active" : "") + '" data-acct="' + esc(a.id) + '">' +
        '<span class="m-acct-dot" style="background:' + safeColor(a.color) + '"></span>' +
        '<span class="m-acct-chip-meta"><span class="m-acct-chip-name">' + esc(a.name) + '</span><span class="m-acct-chip-sub">' + esc(sub) + '</span></span>' +
        '<span class="m-acct-chip-amt">' + fmtMoney(totalsByAcct[a.id] || 0) + '</span>' +
        '</button>'
      );
    });

    if (unassignedTotal > 0) {
      chips.push(
        '<button type="button" class="m-acct-chip' + (S.selectedAccount === "unassigned" ? " active" : "") + '" data-acct="unassigned">' +
        '<span class="m-acct-dot" style="background:#94a3b8"></span>' +
        '<span class="m-acct-chip-meta"><span class="m-acct-chip-name">Unassigned</span><span class="m-acct-chip-sub">No card linked</span></span>' +
        '<span class="m-acct-chip-amt">' + fmtMoney(unassignedTotal) + '</span>' +
        '</button>'
      );
    }

    return '<div class="m-acct-bar" role="region" aria-label="Filter by account">' + chips.join("") + '</div>';
  }

  function renderRangeBar() {
    var presets = [
      ["month", "This Month"],
      ["30d", "Last 30 Days"],
      ["90d", "Last 90 Days"],
      ["year", "This Year"],
      ["all", "All Time"],
      ["custom", "Custom"]
    ];
    var btns = presets.map(function (p) {
      return '<button type="button" class="m-seg-btn' + (S.rangePreset === p[0] ? " active" : "") + '" data-range="' + p[0] + '">' + p[1] + '</button>';
    }).join("");

    var customHtml = S.rangePreset === "custom"
      ? '<div class="m-custom-dates">' +
        '<input type="date" class="m-input" id="m-from-date" value="' + esc(S.customFrom) + '" aria-label="From date">' +
        '<span>to</span>' +
        '<input type="date" class="m-input" id="m-to-date" value="' + esc(S.customTo) + '" aria-label="To date">' +
        '</div>'
      : '';

    return '<div class="m-range-bar"><div class="m-seg">' + btns + '</div>' + customHtml + '</div>';
  }

  function renderOverview() {
    var bounds = activeRangeBounds();
    var txs = txInRange(false);
    var expenses = txs.filter(function (t) { return t.type === "expense"; });
    var totalSpent = expenses.reduce(function (sum, t) { return sum + Number(t.amount); }, 0);

    var scopedSubs = S.subscriptions.filter(function (s) {
      if (S.selectedAccount === "all") return true;
      if (S.selectedAccount === "unassigned") return !s.account_id;
      return s.account_id === S.selectedAccount;
    });
    var activeSubs = scopedSubs.filter(function (s) { return s.status === "active"; });
    var pausedSubs = scopedSubs.filter(function (s) { return s.status === "paused"; });
    var monthlyRec = activeSubs.reduce(function (sum, s) { return sum + normalizeMonthly(s.amount, s.cadence); }, 0);

    // Category aggregation
    var catMap = {};
    expenses.forEach(function (t) {
      catMap[t.category] = (catMap[t.category] || 0) + Number(t.amount);
    });
    var catEntries = Object.keys(catMap).map(function (k) {
      return { category: k, total: catMap[k] };
    }).sort(function (a, b) { return b.total - a.total; });

    // Account aggregation (across selected scope)
    var acctMap = {};
    expenses.forEach(function (t) {
      var k = t.account_id || "__unassigned";
      if (!acctMap[k]) acctMap[k] = { id: k, total: 0, count: 0 };
      acctMap[k].total += Number(t.amount);
      acctMap[k].count++;
    });
    var acctEntries = Object.values(acctMap).sort(function (a, b) { return b.total - a.total; });
    var maxAcct = acctEntries.length ? acctEntries[0].total : 1;

    var acctBars = acctEntries.length
      ? '<div class="m-bar-list">' + acctEntries.map(function (e) {
          var acct = e.id === "__unassigned" ? null : accountById(e.id);
          var label = acct ? acct.name + (acct.last4 ? " •••• " + acct.last4 : "") : "Unassigned / Receipts";
          var color = acct ? safeColor(acct.color) : "#94a3b8";
          var pct = Math.max(4, Math.round((e.total / maxAcct) * 100));
          return '<div>' +
            '<div class="m-bar-item-top"><span><strong>' + esc(label) + '</strong> <span style="color:var(--m-muted)">(' + e.count + ')</span></span><strong>' + fmtMoney(e.total) + '</strong></div>' +
            '<div class="m-bar-track"><div class="m-bar-fill" style="width:' + pct + '%;background:' + color + '"></div></div>' +
            '</div>';
        }).join("") + '</div>'
      : '<div class="m-empty">Import a bank CSV or add a transaction to see per-account spending.</div>';

    var recurringBanner = S.recurringCandidates.length
      ? '<div class="m-banner">' +
        '<div><strong>' + S.recurringCandidates.length + ' recurring charge' + (S.recurringCandidates.length > 1 ? 's' : '') + ' detected</strong> from your transactions. Review and confirm them in Subscriptions.</div>' +
        '<button type="button" class="m-btn m-btn-sm m-btn-primary" data-goto-tab="subscriptions">Review Detected</button>' +
        '</div>'
      : '';

    var upcoming = activeSubs.filter(function (s) { return s.next_date; }).sort(function (a, b) {
      return a.next_date.localeCompare(b.next_date);
    });

    var upcomingHtml = upcoming.length
      ? upcoming.map(function (s) {
          var acct = accountById(s.account_id);
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--m-border);gap:8px">' +
            '<div><strong>' + esc(s.merchant) + '</strong><div style="font-size:12px;color:var(--m-muted)">' +
            esc(cadenceLabel(s.cadence)) + ' · Renews ' + esc(s.next_date) + (acct ? ' · ' + esc(acct.name) : '') + '</div></div>' +
            '<strong>' + fmtMoney(s.amount) + '</strong>' +
            '</div>';
        }).join("")
      : '<div class="m-empty" style="padding:18px 0">No active upcoming renewal dates set.</div>';

    return renderRangeBar() +
      recurringBanner +
      '<div class="m-kpi-grid">' +
      '<div class="m-card"><div class="m-kpi-label">Total Spent (' + esc(bounds.label) + ')</div><div class="m-kpi-val">' + fmtMoney(totalSpent) + '</div><div class="m-kpi-sub">' + expenses.length + ' expense' + (expenses.length === 1 ? '' : 's') + '</div></div>' +
      '<div class="m-card"><div class="m-kpi-label">Monthly Subscriptions</div><div class="m-kpi-val">' + fmtMoney(monthlyRec) + '<span style="font-size:13px;font-weight:600;color:var(--m-muted)">/mo</span></div><div class="m-kpi-sub">' + fmtMoney(monthlyRec * 12) + ' / year (active)</div></div>' +
      '<div class="m-card"><div class="m-kpi-label">Active Subscriptions</div><div class="m-kpi-val">' + activeSubs.length + '</div><div class="m-kpi-sub">' + pausedSubs.length + ' paused / expiring</div></div>' +
      '<div class="m-card"><div class="m-kpi-label">Bank &amp; Card Accounts</div><div class="m-kpi-val">' + S.accounts.length + '</div><div class="m-kpi-sub">' + acctEntries.length + ' with spend in range</div></div>' +
      '</div>' +
      '<div class="m-two-col">' +
      '<div class="m-card"><div class="m-card-head"><h2 class="m-card-title">Spending by Category</h2><span style="font-size:12px;color:var(--m-muted)">Click a category to filter</span></div>' + renderDonut(catEntries, totalSpent) + '</div>' +
      '<div class="m-card"><div class="m-card-head"><h2 class="m-card-title">Spending by Account / Card</h2><button type="button" class="m-btn m-btn-sm" data-goto-tab="import">+ Import CSV</button></div>' + acctBars + '</div>' +
      '</div>' +
      '<div class="m-card"><div class="m-card-head"><h2 class="m-card-title">Upcoming Renewals</h2><button type="button" class="m-btn m-btn-sm" data-goto-tab="subscriptions">All Subscriptions (' + S.subscriptions.length + ')</button></div>' + upcomingHtml + '</div>';
  }

  function renderSubscriptions() {
    var list = filteredSubs();
    var activeOnly = S.subscriptions.filter(function (s) {
      if (s.status !== "active") return false;
      if (S.selectedAccount !== "all") {
        if (S.selectedAccount === "unassigned") return !s.account_id;
        return s.account_id === S.selectedAccount;
      }
      return true;
    });
    var moTotal = activeOnly.reduce(function (sum, s) { return sum + normalizeMonthly(s.amount, s.cadence); }, 0);

    var detectedHtml = S.recurringCandidates.length
      ? '<div class="m-card" style="margin-bottom:16px;border-color:rgba(217,119,6,0.35);background:var(--m-warn-soft)">' +
        '<div class="m-card-head"><h2 class="m-card-title">Auto-Detected Recurring Charges (' + S.recurringCandidates.length + ')</h2></div>' +
        S.recurringCandidates.map(function (c, idx) {
          var acct = accountById(c.account_id);
          var seen = c.occurrences != null ? c.occurrences : (c.count != null ? c.count : c.seen);
          var lastBilled = c.last_billed || c.lastDate || c.last_seen || "";
          return '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px solid rgba(217,119,6,0.18)">' +
            '<div><strong>' + esc(c.merchant) + '</strong> · ' + fmtMoney(c.amount) + ' (' + esc(cadenceLabel(c.cadence)) + ')' +
            '<div style="font-size:12px;color:var(--m-muted)">' + (seen != null ? "Seen " + esc(seen) + "x" : "Repeating charge") + (lastBilled ? " · Last billed " + esc(lastBilled) : "") + (acct ? " · " + esc(acct.name) : "") + '</div></div>' +
            '<button type="button" class="m-btn m-btn-sm m-btn-primary" data-confirm-cand="' + idx + '">+ Add to Subscriptions</button>' +
            '</div>';
        }).join("") +
        '</div>'
      : '';

    var filters = [
      ["all", "All"],
      ["active", "Active"],
      ["paused", "Paused / Expiring"],
      ["canceled", "Canceled"]
    ].map(function (f) {
      return '<button type="button" class="m-seg-btn' + (S.subFilter === f[0] ? " active" : "") + '" data-sub-filter="' + f[0] + '">' + f[1] + '</button>';
    }).join("");

    var cards = list.length
      ? '<div class="m-sub-grid">' + list.map(function (s) {
          var acct = accountById(s.account_id);
          var mo = normalizeMonthly(s.amount, s.cadence);
          var status = s.status || "active";
          var statusClass = status === "active" ? "m-pill-active" : (status === "paused" ? "m-pill-paused" : "m-pill-canceled");
          return '<div class="m-sub-card' + (status === "canceled" ? " is-canceled" : "") + '">' +
            '<div class="m-sub-top">' +
            '<div><h3 class="m-sub-merchant">' + esc(s.merchant) + '</h3>' +
            '<div class="m-pills" style="margin-top:6px">' +
            '<span class="m-pill ' + statusClass + '">' + esc(status.charAt(0).toUpperCase() + status.slice(1)) + '</span>' +
            '<span class="m-pill">' + esc(cadenceLabel(s.cadence)) + '</span>' +
            (acct ? '<span class="m-pill"><span class="m-acct-dot" style="width:7px;height:7px;background:' + safeColor(acct.color) + '"></span>' + esc(acct.name) + '</span>' : '') +
            '<span class="m-pill">' + esc(s.source) + '</span>' +
            '</div></div>' +
            '<div class="m-sub-price"><div class="m-sub-amt">' + fmtMoney(s.amount) + '</div><div class="m-sub-mo">' + fmtMoney(mo) + '/mo</div></div>' +
            '</div>' +
            (s.next_date || s.last_billed ? '<div style="font-size:12px;color:var(--m-muted)">' +
              (s.next_date ? 'Next renewal: <strong>' + esc(s.next_date) + '</strong>' : '') +
              (s.next_date && s.last_billed ? ' · ' : '') +
              (s.last_billed ? 'Last billed: ' + esc(s.last_billed) : '') + '</div>' : '') +
            (s.notes ? '<p class="m-sub-notes">' + esc(s.notes) + '</p>' : '') +
            '<div class="m-sub-foot">' +
            '<button type="button" class="m-btn m-btn-sm" data-edit-sub="' + esc(s.id) + '">Edit</button>' +
            (s.status !== "active"
              ? '<button type="button" class="m-btn m-btn-sm m-btn-primary" data-sub-status="' + esc(s.id) + ':active">Mark Active</button>'
              : '<button type="button" class="m-btn m-btn-sm" data-sub-status="' + esc(s.id) + ':paused">Pause</button>') +
            (s.status !== "canceled"
              ? '<button type="button" class="m-btn m-btn-sm m-btn-danger" data-sub-status="' + esc(s.id) + ':canceled">Cancel</button>'
              : '') +
            '<button type="button" class="m-btn m-btn-sm" data-del-sub="' + esc(s.id) + '">Delete</button>' +
            '</div></div>';
        }).join("") + '</div>'
      : '<div class="m-card m-empty">No subscriptions match this filter. Click <strong>+ Subscription</strong> or import a bank CSV to auto-detect recurring charges.</div>';

    return '<div class="m-range-bar">' +
      '<div class="m-seg">' + filters + '</div>' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
      '<span style="font-size:13.5px">Active: <strong>' + fmtMoney(moTotal) + '/mo</strong> <span style="color:var(--m-muted)">(' + fmtMoney(moTotal * 12) + '/yr)</span></span>' +
      '<button type="button" class="m-btn m-btn-sm m-btn-primary" data-open-modal="add-sub">+ Add Subscription</button>' +
      '</div></div>' +
      detectedHtml +
      cards;
  }

  function renderTransactions() {
    var txs = filteredTxLedger();
    var catOptions = ['<option value="all">All Categories</option>'].concat(
      CATEGORIES.map(function (c) {
        return '<option value="' + esc(c) + '"' + (S.txCategory === c ? " selected" : "") + '>' + esc(c) + '</option>';
      })
    ).join("");

    var filterBar = '<div class="m-filters">' +
      '<input type="search" class="m-input m-search" id="m-tx-search" placeholder="Search merchant, notes, source..." value="' + esc(S.txSearch) + '">' +
      '<select class="m-select" id="m-tx-cat" aria-label="Filter by category">' + catOptions + '</select>' +
      '<select class="m-select" id="m-tx-type" aria-label="Filter by type">' +
      '<option value="all"' + (S.txType === "all" ? " selected" : "") + '>All Types</option>' +
      '<option value="expense"' + (S.txType === "expense" ? " selected" : "") + '>Expenses</option>' +
      '<option value="income"' + (S.txType === "income" ? " selected" : "") + '>Income / Refunds</option>' +
      '<option value="transfer"' + (S.txType === "transfer" ? " selected" : "") + '>Transfers</option>' +
      '</select>' +
      '<button type="button" class="m-btn" id="m-export-csv">Export CSV</button>' +
      '</div>';

    if (!txs.length) {
      return renderRangeBar() + filterBar + '<div class="m-card m-empty">No transactions match these filters.</div>';
    }

    var catOptsForRow = function (cur) {
      return CATEGORIES.map(function (c) {
        return '<option value="' + esc(c) + '"' + (cur === c ? " selected" : "") + '>' + esc(c) + '</option>';
      }).join("");
    };

    var desktopRows = txs.map(function (t) {
      var acct = accountById(t.account_id);
      var sign = t.type === "income" ? "+" : (t.type === "expense" ? "-" : "");
      return '<tr>' +
        '<td style="white-space:nowrap">' + esc(t.date) + '</td>' +
        '<td><strong>' + esc(t.merchant) + '</strong>' +
        (t.notes ? '<div style="font-size:11.5px;color:var(--m-muted);max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(t.notes) + '</div>' : '') +
        '</td>' +
        '<td>' + (acct ? '<span class="m-pill"><span class="m-acct-dot" style="width:7px;height:7px;background:' + safeColor(acct.color) + '"></span>' + esc(acct.name) + '</span>' : '<span style="color:var(--m-muted);font-size:12px">Unassigned</span>') + '</td>' +
        '<td><select class="m-inline-select" data-recat-tx="' + esc(t.id) + '" aria-label="Category">' + catOptsForRow(t.category) + '</select></td>' +
        '<td><span class="m-pill">' + esc(t.source) + '</span></td>' +
        '<td class="m-tx-amt ' + esc(t.type) + '">' + sign + fmtMoney(Math.abs(Number(t.amount) || 0)) + '</td>' +
        '<td style="white-space:nowrap"><button type="button" class="m-btn m-btn-sm" data-edit-tx="' + esc(t.id) + '">Edit</button> <button type="button" class="m-btn m-btn-sm m-btn-danger" data-del-tx="' + esc(t.id) + '">Del</button></td>' +
        '</tr>';
    }).join("");

    var mobileCards = txs.map(function (t) {
      var acct = accountById(t.account_id);
      var sign = t.type === "income" ? "+" : (t.type === "expense" ? "-" : "");
      return '<div class="m-tx-mcard">' +
        '<div class="m-tx-mcard-top">' +
        '<div><strong>' + esc(t.merchant) + '</strong><div style="font-size:12px;color:var(--m-muted)">' + esc(t.date) + (acct ? ' · ' + esc(acct.name) : ' · Unassigned') + ' · ' + esc(t.source) + '</div></div>' +
        '<div class="m-tx-amt ' + esc(t.type) + '">' + sign + fmtMoney(Math.abs(Number(t.amount) || 0)) + '</div>' +
        '</div>' +
        (t.notes ? '<div style="font-size:12px;color:var(--m-muted)">' + esc(t.notes) + '</div>' : '') +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
        '<select class="m-inline-select" data-recat-tx="' + esc(t.id) + '">' + catOptsForRow(t.category) + '</select>' +
        '<div style="display:flex;gap:6px"><button type="button" class="m-btn m-btn-sm" data-edit-tx="' + esc(t.id) + '">Edit</button><button type="button" class="m-btn m-btn-sm m-btn-danger" data-del-tx="' + esc(t.id) + '">Del</button></div>' +
        '</div></div>';
    }).join("");

    return renderRangeBar() + filterBar +
      '<div class="m-table-wrap m-table-desktop"><table class="m-table">' +
      '<thead><tr><th>Date</th><th>Merchant</th><th>Account</th><th>Category</th><th>Source</th><th style="text-align:right">Amount</th><th>Actions</th></tr></thead>' +
      '<tbody>' + desktopRows + '</tbody></table></div>' +
      '<div class="m-tx-mobile">' + mobileCards + '</div>';
  }

  function renderImport() {
    var acctOpts = accountOptions(S.importAccountId);
    var ocrAcctOpts = accountOptions(S.ocrAccountId);

    var csvPreview = "";
    if (S.importRows.length) {
      var checkedCount = S.importRows.filter(function (r) { return r.checked; }).length;
      csvPreview = '<div class="m-card" style="margin-top:14px">' +
        '<div class="m-card-head" style="flex-wrap:wrap">' +
        '<div><h3 class="m-card-title">Preview: ' + esc(S.importFormatLabel) + ' (' + checkedCount + ' of ' + S.importRows.length + ' selected)</h3>' +
        '<div style="font-size:12px;color:var(--m-muted)">Duplicates already in your ledger are skipped automatically.</div></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
        '<select class="m-select" id="m-import-acct" aria-label="Target bank account">' +
        acctOpts +
        '</select>' +
        '<button type="button" class="m-btn m-btn-sm" id="m-import-flip">Flip +/- Signs</button>' +
        '<button type="button" class="m-btn m-btn-sm" data-open-modal="manage-accounts">+ New Account</button>' +
        '<button type="button" class="m-btn m-btn-primary" id="m-import-commit"' + (S.importBusy ? " disabled" : "") + '>' + (S.importBusy ? "Importing..." : "Import " + checkedCount + " Rows") + '</button>' +
        '</div></div>' +
        '<div class="m-table-wrap"><table class="m-table"><thead><tr><th></th><th>Date</th><th>Merchant</th><th>Type</th><th style="text-align:right">Amount</th></tr></thead><tbody>' +
        S.importRows.slice(0, 60).map(function (r, idx) {
          return '<tr>' +
            '<td><input type="checkbox" data-imp-check="' + idx + '"' + (r.checked ? " checked" : "") + '></td>' +
            '<td style="white-space:nowrap">' + esc(r.date) + '</td>' +
            '<td>' + esc(r.merchant) + '</td>' +
            '<td><span class="m-pill">' + esc(r.type) + '</span></td>' +
            '<td class="m-tx-amt ' + esc(r.type) + '">' + (r.type === "income" ? "+" : r.type === "transfer" ? "" : "-") + fmtMoney(r.amount) + '</td>' +
            '</tr>';
        }).join("") +
        '</tbody></table></div>' +
        (S.importRows.length > 60 ? '<div style="font-size:12px;color:var(--m-muted);margin-top:8px">Showing first 60 of ' + S.importRows.length + ' parsed rows. All checked rows will be imported.</div>' : '') +
        '</div>';
    }

    var ocrPreview = "";
    if (S.ocrRows.length) {
      var ocrChecked = S.ocrRows.filter(function (r) { return r.checked; }).length;
      ocrPreview = '<div class="m-card" style="margin-top:14px">' +
        '<div class="m-card-head" style="flex-wrap:wrap">' +
        '<div><h3 class="m-card-title">Extracted from Screenshot (' + ocrChecked + ' selected)</h3>' +
        '<div style="font-size:12px;color:var(--m-muted)">Model: ' + esc(S.ocrModel) + ' · Review before saving</div></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<select class="m-select" id="m-ocr-acct">' +
        ocrAcctOpts +
        '</select>' +
        '<button type="button" class="m-btn m-btn-primary" id="m-ocr-commit">Save Selected</button>' +
        '</div></div>' +
        '<div class="m-table-wrap"><table class="m-table"><thead><tr><th></th><th>Date</th><th>Merchant</th><th>Category</th><th>Sub?</th><th style="text-align:right">Amount</th></tr></thead><tbody>' +
        S.ocrRows.map(function (r, idx) {
          return '<tr>' +
            '<td><input type="checkbox" data-ocr-check="' + idx + '"' + (r.checked ? " checked" : "") + '></td>' +
            '<td>' + esc(r.date) + '</td>' +
            '<td>' + esc(r.merchant) + '</td>' +
            '<td>' + esc(r.category) + '</td>' +
            '<td><label style="font-size:12px;display:inline-flex;align-items:center;gap:4px"><input type="checkbox" data-ocr-sub="' + idx + '"' + (r.isRecurring ? " checked" : "") + '> Track</label></td>' +
            '<td class="m-tx-amt">' + fmtMoney(r.amount) + '</td>' +
            '</tr>';
        }).join("") +
        '</tbody></table></div></div>';
    }

    return '<div class="m-import-grid">' +
      '<div class="m-card">' +
      '<div class="m-card-head"><h2 class="m-card-title">Bank Statement Import (CSV / TSV / OFX / QFX)</h2></div>' +
      '<div class="m-dropzone" id="m-csv-drop">' +
      '<div class="m-drop-icon">📄</div>' +
      '<p class="m-drop-title">Drop bank statement here or click to choose</p>' +
      '<p class="m-drop-sub">Auto-detects Chase, Bank of America, Wells Fargo, Capital One, Citi, Discover, Amex, Apple Card, PayPal, Venmo, SoFi, Chime &amp; generic CSV/OFX/QFX.</p>' +
      '<input type="file" id="m-csv-file" accept=".csv,.tsv,.txt,.ofx,.qfx" hidden>' +
      '</div></div>' +
      '<div class="m-card">' +
      '<div class="m-card-head"><h2 class="m-card-title">Screenshot / Receipt AI Import (Free)</h2></div>' +
      '<div class="m-dropzone" id="m-ocr-drop">' +
      '<div class="m-drop-icon">📸</div>' +
      '<p class="m-drop-title">' + (S.ocrBusy ? "Reading screenshot with AI..." : "Upload a bank app screenshot or receipt photo") + '</p>' +
      '<p class="m-drop-sub">Uses free Cloudflare Workers AI vision to extract transactions &amp; subscriptions into a review checklist.</p>' +
      '<input type="file" id="m-ocr-file" accept="image/*" hidden>' +
      '</div></div>' +
      '</div>' +
      csvPreview +
      ocrPreview;
  }

  /* ---------- Modals ---------- */
  function renderModal() {
    var root = document.getElementById("money-modal-root");
    if (!root) return;
    if (!S.modal) {
      root.innerHTML = "";
      if (modalReturnFocus) restoreModalFocus();
      return;
    }

    var acctOpts = function (selected) {
      return ['<option value="">Unassigned</option>'].concat(
        S.accounts.map(function (a) {
          return '<option value="' + esc(a.id) + '"' + (selected === a.id ? " selected" : "") + '>' + esc(a.name + (a.last4 ? " •••• " + a.last4 : "")) + '</option>';
        })
      ).join("");
    };
    var catOpts = function (selected) {
      return CATEGORIES.map(function (c) {
        return '<option value="' + esc(c) + '"' + (selected === c ? " selected" : "") + '>' + esc(c) + '</option>';
      }).join("");
    };

    var body = "";
    if (S.modal.kind === "tx") {
      var tx = S.modal.item || { date: todayStr(), merchant: "", amount: "", type: "expense", category: "Shopping", account_id: S.selectedAccount !== "all" && S.selectedAccount !== "unassigned" ? S.selectedAccount : "", notes: "" };
      body = '<div class="m-modal-head"><h2 class="m-modal-title">' + (S.modal.item ? "Edit Transaction" : "Add Transaction") + '</h2><button type="button" class="m-btn m-btn-sm" data-close-modal>Close</button></div>' +
        '<form id="m-tx-form"><div class="m-form-grid">' +
        '<div class="m-field"><label>Date</label><input class="m-input" name="date" type="date" required value="' + esc(tx.date) + '"></div>' +
        '<div class="m-field"><label>Amount ($)</label><input class="m-input" name="amount" type="number" step="0.01" min="0.01" required value="' + esc(tx.amount) + '"></div>' +
        '<div class="m-field full"><label>Merchant / Description</label><input class="m-input" name="merchant" required placeholder="e.g. Trader Joe\'s" value="' + esc(tx.merchant) + '"></div>' +
        '<div class="m-field"><label>Account / Card</label><select class="m-select" name="account_id">' + acctOpts(tx.account_id) + '</select></div>' +
        '<div class="m-field"><label>Type</label><select class="m-select" name="type">' +
        '<option value="expense"' + (tx.type === "expense" ? " selected" : "") + '>Expense</option>' +
        '<option value="income"' + (tx.type === "income" ? " selected" : "") + '>Income / Refund</option>' +
        '<option value="transfer"' + (tx.type === "transfer" ? " selected" : "") + '>Transfer</option>' +
        '</select></div>' +
        '<div class="m-field full"><label>Category</label><select class="m-select" name="category">' + catOpts(tx.category) + '</select></div>' +
        '<div class="m-field full"><label>Notes</label><input class="m-input" name="notes" placeholder="Optional order # or note" value="' + esc(tx.notes) + '"></div>' +
        '</div><div class="m-modal-foot"><button type="button" class="m-btn" data-close-modal>Cancel</button><button type="submit" class="m-btn m-btn-primary">Save</button></div></form>';
    } else if (S.modal.kind === "sub") {
      var sub = S.modal.item || { merchant: "", amount: "", cadence: "monthly", next_date: "", last_billed: "", account_id: S.selectedAccount !== "all" && S.selectedAccount !== "unassigned" ? S.selectedAccount : "", category: "Subscriptions", status: "active", notes: "" };
      body = '<div class="m-modal-head"><h2 class="m-modal-title">' + (S.modal.item ? "Edit Subscription" : "Add Subscription") + '</h2><button type="button" class="m-btn m-btn-sm" data-close-modal>Close</button></div>' +
        '<form id="m-sub-form"><div class="m-form-grid">' +
        '<div class="m-field full"><label>Service / Merchant</label><input class="m-input" name="merchant" required placeholder="e.g. Spotify, Claude Pro, iCloud+" value="' + esc(sub.merchant) + '"></div>' +
        '<div class="m-field"><label>Amount ($)</label><input class="m-input" name="amount" type="number" step="0.01" min="0" required value="' + esc(sub.amount) + '"></div>' +
        '<div class="m-field"><label>Billing Cadence</label><select class="m-select" name="cadence">' +
        ["weekly", "biweekly", "monthly", "quarterly", "yearly"].map(function (c) {
          return '<option value="' + c + '"' + (sub.cadence === c ? " selected" : "") + '>' + cadenceLabel(c) + '</option>';
        }).join("") + '</select></div>' +
        '<div class="m-field"><label>Billed Account / Card</label><select class="m-select" name="account_id">' + acctOpts(sub.account_id) + '</select></div>' +
        '<div class="m-field"><label>Status</label><select class="m-select" name="status">' +
        '<option value="active"' + (sub.status === "active" ? " selected" : "") + '>Active</option>' +
        '<option value="paused"' + (sub.status === "paused" ? " selected" : "") + '>Paused / Expiring</option>' +
        '<option value="canceled"' + (sub.status === "canceled" ? " selected" : "") + '>Canceled</option>' +
        '</select></div>' +
        '<div class="m-field"><label>Next Renewal Date</label><input class="m-input" name="next_date" type="date" value="' + esc(sub.next_date) + '"></div>' +
        '<div class="m-field"><label>Last Billed Date</label><input class="m-input" name="last_billed" type="date" value="' + esc(sub.last_billed) + '"></div>' +
        '<div class="m-field full"><label>Category</label><select class="m-select" name="category">' + catOpts(sub.category) + '</select></div>' +
        '<div class="m-field full"><label>Notes</label><input class="m-input" name="notes" placeholder="Plan details or cancel notes" value="' + esc(sub.notes) + '"></div>' +
        '</div><div class="m-modal-foot"><button type="button" class="m-btn" data-close-modal>Cancel</button><button type="submit" class="m-btn m-btn-primary">Save</button></div></form>';
    } else if (S.modal.kind === "accounts") {
      var listHtml = S.accounts.map(function (a) {
        return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--m-border)">' +
          '<div style="display:flex;align-items:center;gap:8px"><span class="m-acct-dot" style="background:' + safeColor(a.color) + '"></span>' +
          '<div><strong>' + esc(a.name) + '</strong><div style="font-size:11.5px;color:var(--m-muted)">' + esc(a.institution || a.type) + (a.last4 ? " · •••• " + esc(a.last4) : "") + '</div></div></div>' +
          '<button type="button" class="m-btn m-btn-sm m-btn-danger" data-del-acct="' + esc(a.id) + '">Remove</button>' +
          '</div>';
      }).join("");
      var pickedColor = S.modal.color || "#059669";
      body = '<div class="m-modal-head"><h2 class="m-modal-title">Bank Accounts &amp; Cards</h2><button type="button" class="m-btn m-btn-sm" data-close-modal>Close</button></div>' +
        '<div style="margin-bottom:14px">' + (listHtml || '<div style="color:var(--m-muted);font-size:13px">No accounts added yet.</div>') + '</div>' +
        '<h3 style="margin:12px 0 8px;font-size:14px">Add New Account</h3>' +
        '<form id="m-acct-form"><div class="m-form-grid">' +
        '<div class="m-field"><label>Account Name</label><input class="m-input" name="name" required placeholder="e.g. Chase Sapphire"></div>' +
        '<div class="m-field"><label>Bank / Institution</label><input class="m-input" name="institution" placeholder="e.g. Chase"></div>' +
        '<div class="m-field"><label>Type</label><select class="m-select" name="type"><option value="checking">Checking</option><option value="credit">Credit Card</option><option value="savings">Savings</option><option value="wallet">Digital Wallet</option></select></div>' +
        '<div class="m-field"><label>Last 4 Digits</label><input class="m-input" name="last4" maxlength="4" placeholder="1234"></div>' +
        '<div class="m-field full"><label>Color Badge</label><input type="hidden" name="color" value="' + esc(pickedColor) + '"><div class="m-swatches">' +
        ACCOUNT_COLORS.map(function (col) {
          return '<button type="button" class="m-swatch' + (pickedColor === col ? " active" : "") + '" style="background:' + col + '" data-pick-color="' + col + '" aria-label="Color ' + col + '"></button>';
        }).join("") + '</div></div>' +
        '</div><div class="m-modal-foot"><button type="submit" class="m-btn m-btn-primary">Add Account</button></div></form>';
    }

    root.innerHTML = '<div class="m-backdrop" id="m-backdrop"><div class="m-modal" role="dialog" aria-modal="true">' + body + '</div></div>';
    wireModalEvents();
  }

  /* ---------- Main Render ---------- */
  function render() {
    var root = document.getElementById("money-app");
    if (!root) return;

    var activeSubsCount = S.subscriptions.filter(function (s) { return s.status === "active"; }).length;
    var tabContent = S.bootError
      ? '<div class="m-card m-error" role="alert"><p><strong>Couldn’t load Money.</strong></p><p>' + esc(S.bootError) + '</p><button type="button" class="m-btn m-btn-primary" id="m-retry-boot">Retry</button></div>'
      : S.loading && !S.accounts.length && !S.transactions.length
        ? '<div class="m-empty">Loading spending and subscriptions…</div>'
        : S.tab === "overview" ? renderOverview()
        : S.tab === "subscriptions" ? renderSubscriptions()
        : S.tab === "transactions" ? renderTransactions()
        : renderImport();

    root.innerHTML = '<div class="m-shell">' +
      '<header class="m-header">' +
      '<div class="m-brand"><div class="m-logo">$</div><div><h1 class="m-title">Money</h1><p class="m-subtitle">Multi-bank spending &amp; subscriptions</p></div></div>' +
      '<div class="m-actions">' +
      '<button type="button" class="m-btn" data-open-modal="manage-accounts">Accounts (' + S.accounts.length + ')</button>' +
      '<button type="button" class="m-btn" data-open-modal="add-tx">+ Transaction</button>' +
      '<button type="button" class="m-btn m-btn-primary" data-goto-tab="import">+ Import Statement</button>' +
      '</div></header>' +
      renderAccountBar() +
      '<nav class="m-tabs" role="tablist">' +
      '<button type="button" class="m-tab' + (S.tab === "overview" ? " active" : "") + '" data-tab="overview">Overview</button>' +
      '<button type="button" class="m-tab' + (S.tab === "subscriptions" ? " active" : "") + '" data-tab="subscriptions">Subscriptions <span class="m-badge">' + activeSubsCount + '</span>' +
      (S.recurringCandidates.length ? '<span class="m-badge m-badge-warn">+' + S.recurringCandidates.length + '</span>' : '') + '</button>' +
      '<button type="button" class="m-tab' + (S.tab === "transactions" ? " active" : "") + '" data-tab="transactions">Transactions <span class="m-badge">' + S.transactions.length + '</span></button>' +
      '<button type="button" class="m-tab' + (S.tab === "import" ? " active" : "") + '" data-tab="import">Import</button>' +
      '</nav>' +
      '<main>' + tabContent + '</main>' +
      '</div>';

    wireEvents();
    renderModal();
  }

  /* ---------- Event Wiring ---------- */
  function wireEvents() {
    var root = document.getElementById("money-app");
    if (!root) return;

    root.querySelectorAll("[data-tab], [data-goto-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        S.tab = btn.getAttribute("data-tab") || btn.getAttribute("data-goto-tab");
        render();
        window.scrollTo(0, 0);
      });
    });

    root.querySelectorAll("[data-acct]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        S.selectedAccount = btn.getAttribute("data-acct");
        render();
      });
    });

    root.querySelectorAll("[data-range]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        S.rangePreset = btn.getAttribute("data-range");
        render();
      });
    });

    var retryBoot = document.getElementById("m-retry-boot");
    if (retryBoot) retryBoot.addEventListener("click", function () { loadBootstrap(); });

    var fromIn = document.getElementById("m-from-date");
    if (fromIn) fromIn.addEventListener("change", function () { S.customFrom = fromIn.value; render(); });
    var toIn = document.getElementById("m-to-date");
    if (toIn) toIn.addEventListener("change", function () { S.customTo = toIn.value; render(); });

    root.querySelectorAll("[data-jump-cat]").forEach(function (el) {
      el.addEventListener("click", function () {
        S.txCategory = el.getAttribute("data-jump-cat");
        S.tab = "transactions";
        render();
      });
    });

    root.querySelectorAll("[data-sub-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        S.subFilter = btn.getAttribute("data-sub-filter");
        render();
      });
    });

    root.querySelectorAll("[data-open-modal]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var m = btn.getAttribute("data-open-modal");
        if (m === "add-tx") S.modal = { kind: "tx", item: null };
        else if (m === "add-sub") S.modal = { kind: "sub", item: null };
        else if (m === "manage-accounts") S.modal = { kind: "accounts", color: "#059669" };
        rememberModalFocus(btn);
        renderModal();
      });
    });

    // Subscription quick actions
    root.querySelectorAll("[data-edit-sub]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-edit-sub");
        var item = S.subscriptions.find(function (s) { return s.id === id; });
        if (item) { rememberModalFocus(btn); S.modal = { kind: "sub", item: item }; renderModal(); }
      });
    });

    root.querySelectorAll("[data-sub-status]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        if (S.saving) return;
        var parts = btn.getAttribute("data-sub-status").split(":");
        S.saving = true;
        btn.disabled = true;
        try {
          await api("/api/subscriptions/" + encodeURIComponent(parts[0]), { method: "PUT", body: { status: parts[1] } });
          toast("Subscription updated.");
          await loadBootstrap();
        } catch (err) { toast(err.message); btn.disabled = false; }
        finally { S.saving = false; }
      });
    });

    root.querySelectorAll("[data-del-sub]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        if (S.saving || !confirm("Delete this subscription?")) return;
        S.saving = true;
        btn.disabled = true;
        try {
          await api("/api/subscriptions/" + encodeURIComponent(btn.getAttribute("data-del-sub")), { method: "DELETE" });
          toast("Subscription deleted.");
          await loadBootstrap();
        } catch (err) { toast(err.message); btn.disabled = false; }
        finally { S.saving = false; }
      });
    });

    root.querySelectorAll("[data-confirm-cand]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        var c = S.recurringCandidates[Number(btn.getAttribute("data-confirm-cand"))];
        if (!c || S.saving) return;
        S.saving = true;
        btn.disabled = true;
        btn.textContent = "Adding…";
        try {
          await api("/api/subscriptions", {
            method: "POST",
            body: {
              merchant: c.merchant,
              amount: c.amount,
              cadence: c.cadence,
              last_billed: c.last_billed || c.lastDate || c.last_seen || "",
              next_date: c.next_date,
              account_id: c.account_id,
              category: c.category,
              status: "active",
              source: "detected",
              notes: "Auto-detected from " + (c.occurrences || c.count || c.seen || "several") + " repeating transactions"
            }
          });
          toast("Added " + c.merchant + " to Subscriptions!");
          await loadBootstrap();
        } catch (err) {
          toast(err.message);
          btn.disabled = false;
          btn.textContent = "+ Add to Subscriptions";
        } finally {
          S.saving = false;
        }
      });
    });

    // Transaction filters & inline actions
    var searchEl = document.getElementById("m-tx-search");
    if (searchEl) searchEl.addEventListener("input", function () { S.txSearch = searchEl.value; render(); var n = document.getElementById("m-tx-search"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
    var catEl = document.getElementById("m-tx-cat");
    if (catEl) catEl.addEventListener("change", function () { S.txCategory = catEl.value; render(); });
    var typeEl = document.getElementById("m-tx-type");
    if (typeEl) typeEl.addEventListener("change", function () { S.txType = typeEl.value; render(); });

    root.querySelectorAll("[data-recat-tx]").forEach(function (sel) {
      sel.addEventListener("change", async function () {
        if (S.saving) { sel.disabled = false; return; }
        S.saving = true;
        sel.disabled = true;
        try {
          await api("/api/transactions/" + encodeURIComponent(sel.getAttribute("data-recat-tx")), {
            method: "PUT",
            body: { category: sel.value }
          });
          toast("Category updated to " + sel.value);
          await loadBootstrap();
        } catch (err) { toast(err.message); sel.disabled = false; }
        finally { S.saving = false; }
      });
    });

    root.querySelectorAll("[data-edit-tx]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-edit-tx");
        var item = S.transactions.find(function (t) { return t.id === id; });
        if (item) { rememberModalFocus(btn); S.modal = { kind: "tx", item: item }; renderModal(); }
      });
    });

    root.querySelectorAll("[data-del-tx]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        if (S.saving || !confirm("Delete this transaction?")) return;
        S.saving = true;
        btn.disabled = true;
        try {
          await api("/api/transactions/" + encodeURIComponent(btn.getAttribute("data-del-tx")), { method: "DELETE" });
          toast("Transaction deleted.");
          await loadBootstrap();
        } catch (err) { toast(err.message); btn.disabled = false; }
        finally { S.saving = false; }
      });
    });

    var expBtn = document.getElementById("m-export-csv");
    if (expBtn) expBtn.addEventListener("click", async function () {
      try {
        var res = await api("/api/export.csv", { raw: true });
        var blob = await res.blob();
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "warren-money-transactions.csv";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
        toast("Exported transactions CSV.");
      } catch (err) { toast(err.message); }
    });

    // CSV / OFX Import dropzone
    var csvDrop = document.getElementById("m-csv-drop");
    var csvFile = document.getElementById("m-csv-file");
    if (csvDrop && csvFile) {
      var handleStatementFile = function (file) {
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          var txt = String(reader.result || "");
          var isOfx = /\.(ofx|qfx)$/i.test(file.name) || /<OFX>/i.test(txt);
          var parsed = isOfx ? parseOfxQfx(txt) : parseBankCsv(txt);
          S.importSource = isOfx ? "ofx" : "csv";
          S.importFormatLabel = parsed.format;
          S.importRows = parsed.rows;
          if (!parsed.rows.length) toast("No transactions found in that file.");
          else toast("Parsed " + parsed.rows.length + " rows (" + parsed.format + ")");
          render();
        };
        reader.onerror = function () { toast("Couldn’t read that statement file."); };
        reader.readAsText(file);
      };
      csvDrop.addEventListener("click", function () { csvFile.click(); });
      csvFile.addEventListener("change", function () { handleStatementFile(csvFile.files[0]); });
      csvDrop.addEventListener("dragover", function (e) { e.preventDefault(); csvDrop.classList.add("dragover"); });
      csvDrop.addEventListener("dragleave", function () { csvDrop.classList.remove("dragover"); });
      csvDrop.addEventListener("drop", function (e) {
        e.preventDefault();
        csvDrop.classList.remove("dragover");
        handleStatementFile(e.dataTransfer.files[0]);
      });
    }

    var impAcct = document.getElementById("m-import-acct");
    if (impAcct) impAcct.addEventListener("change", function () { S.importAccountId = impAcct.value; });

    var impFlip = document.getElementById("m-import-flip");
    if (impFlip) impFlip.addEventListener("click", function () {
      S.importRows.forEach(function (r) {
        if (r.type === "expense") r.type = "income";
        else if (r.type === "income") r.type = "expense";
        else if (r.type === "transfer") r.type = "expense";
      });
      render();
    });

    root.querySelectorAll("[data-imp-check]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        S.importRows[Number(cb.getAttribute("data-imp-check"))].checked = cb.checked;
        render();
      });
    });

    var impCommit = document.getElementById("m-import-commit");
    if (impCommit) impCommit.addEventListener("click", async function () {
      var selected = S.importRows.filter(function (r) { return r.checked; });
      if (!selected.length || S.importBusy) return;
      S.importBusy = true;
      render();
      try {
        var res = await api("/api/transactions/import", {
          method: "POST",
          body: { account_id: S.importAccountId, source: S.importSource, transactions: selected }
        });
        S.importRows = [];
        S.importBusy = false;
        var msg = "Imported " + res.imported + " transaction" + (res.imported === 1 ? "" : "s") +
          (res.skippedDuplicates ? " (" + res.skippedDuplicates + " duplicate" + (res.skippedDuplicates === 1 ? "" : "s") + " skipped)" : "") + ".";
        if (res.recurringCandidates && res.recurringCandidates.length) {
          msg += " Found " + res.recurringCandidates.length + " recurring candidate(s)!";
        }
        toast(msg);
        await loadBootstrap();
      } catch (err) {
        S.importBusy = false;
        toast(err.message);
        render();
      }
    });

    // Screenshot / Receipt OCR dropzone
    var ocrDrop = document.getElementById("m-ocr-drop");
    var ocrFile = document.getElementById("m-ocr-file");
    if (ocrDrop && ocrFile) {
      var handleOcrFile = function (file) {
        if (!file) return;
        S.ocrBusy = true;
        render();
        var img = new Image();
        var reader = new FileReader();
        function ocrFail(msg) {
          S.ocrBusy = false;
          toast(msg);
          render();
        }
        reader.onload = function () {
          img.onload = async function () {
            try {
              var maxW = 1500;
              var scale = img.width > maxW ? maxW / img.width : 1;
              var canvas = document.createElement("canvas");
              canvas.width = Math.round(img.width * scale);
              canvas.height = Math.round(img.height * scale);
              canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
              var dataUrl = canvas.toDataURL("image/jpeg", 0.85);
              var res = await api("/api/ocr", {
                method: "POST",
                body: { imageBase64: dataUrl, mimeType: "image/jpeg" }
              });
              S.ocrBusy = false;
              S.ocrModel = res.model || "Workers AI";
              S.ocrRows = (res.transactions || []).map(function (t) { return Object.assign({ checked: true }, t); });
              if (!S.ocrRows.length) toast("No transactions could be read from that image.");
              else toast("Extracted " + S.ocrRows.length + " item(s) — review below.");
              render();
            } catch (err) {
              ocrFail(err.message);
            }
          };
          img.onerror = function () { ocrFail("That file isn’t an image this browser can open."); };
          img.src = reader.result;
        };
        reader.onerror = function () { ocrFail("Couldn’t read that image file."); };
        reader.readAsDataURL(file);
      };
      ocrDrop.addEventListener("click", function () { if (!S.ocrBusy) ocrFile.click(); });
      ocrFile.addEventListener("change", function () { handleOcrFile(ocrFile.files[0]); });
    }

    var ocrAcct = document.getElementById("m-ocr-acct");
    if (ocrAcct) ocrAcct.addEventListener("change", function () { S.ocrAccountId = ocrAcct.value; });
    root.querySelectorAll("[data-ocr-check]").forEach(function (cb) {
      cb.addEventListener("change", function () { S.ocrRows[Number(cb.getAttribute("data-ocr-check"))].checked = cb.checked; render(); });
    });
    root.querySelectorAll("[data-ocr-sub]").forEach(function (cb) {
      cb.addEventListener("change", function () { S.ocrRows[Number(cb.getAttribute("data-ocr-sub"))].isRecurring = cb.checked; });
    });
    var ocrCommit = document.getElementById("m-ocr-commit");
    if (ocrCommit) ocrCommit.addEventListener("click", async function () {
      var chosen = S.ocrRows.filter(function (r) { return r.checked; });
      if (!chosen.length || S.saving) return;
      S.saving = true;
      ocrCommit.disabled = true;
      ocrCommit.textContent = "Saving…";
      try {
        var res = await api("/api/transactions/import", {
          method: "POST",
          body: { account_id: S.ocrAccountId, source: "screenshot", transactions: chosen }
        });
        for (var i = 0; i < chosen.length; i++) {
          if (chosen[i].isRecurring) {
            await api("/api/subscriptions", {
              method: "POST",
              body: {
                merchant: chosen[i].merchant,
                amount: chosen[i].amount,
                cadence: chosen[i].cadence || "monthly",
                last_billed: chosen[i].date,
                account_id: S.ocrAccountId,
                category: chosen[i].category,
                status: "active",
                source: "screenshot",
                notes: chosen[i].notes || ""
              }
            });
          }
        }
        S.ocrRows = [];
        toast("Saved " + res.imported + " transaction(s) from screenshot!");
        await loadBootstrap();
      } catch (err) {
        toast((err && err.message) || "Couldn’t save the screenshot rows.") ;
        await loadBootstrap();
      } finally {
        S.saving = false;
      }
    });
  }

  function wireModalEvents() {
    var bd = document.getElementById("m-backdrop");
    if (!bd) return;
    bd.addEventListener("click", function (e) { if (e.target === bd) { S.modal = null; renderModal(); } });
    bd.querySelectorAll("[data-close-modal]").forEach(function (b) {
      b.addEventListener("click", function () { S.modal = null; renderModal(); });
    });

    var txForm = document.getElementById("m-tx-form");
    if (txForm) txForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (S.saving) return;
      var fd = new FormData(txForm);
      var payload = Object.fromEntries(fd.entries());
      payload.amount = Number(payload.amount);
      var saveBtn = txForm.querySelector('[type="submit"]');
      S.saving = true;
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Saving…"; }
      try {
        if (S.modal.item) {
          await api("/api/transactions/" + encodeURIComponent(S.modal.item.id), { method: "PUT", body: payload });
          toast("Transaction updated.");
        } else {
          await api("/api/transactions", { method: "POST", body: payload });
          toast("Transaction added.");
        }
        S.modal = null;
        await loadBootstrap();
      } catch (err) {
        toast(err.message);
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Save"; }
      } finally {
        S.saving = false;
      }
    });

    var subForm = document.getElementById("m-sub-form");
    if (subForm) subForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (S.saving) return;
      var fd = new FormData(subForm);
      var payload = Object.fromEntries(fd.entries());
      payload.amount = Number(payload.amount);
      var saveBtn = subForm.querySelector('[type="submit"]');
      S.saving = true;
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Saving…"; }
      try {
        if (S.modal.item) {
          await api("/api/subscriptions/" + encodeURIComponent(S.modal.item.id), { method: "PUT", body: payload });
          toast("Subscription updated.");
        } else {
          await api("/api/subscriptions", { method: "POST", body: payload });
          toast("Subscription added.");
        }
        S.modal = null;
        await loadBootstrap();
      } catch (err) {
        toast(err.message);
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Save"; }
      } finally {
        S.saving = false;
      }
    });

    bd.querySelectorAll("[data-pick-color]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        S.modal.color = btn.getAttribute("data-pick-color");
        renderModal();
      });
    });

    bd.querySelectorAll("[data-del-acct]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        if (S.saving || !confirm("Remove this account? Its transactions will stay as Unassigned.")) return;
        S.saving = true;
        btn.disabled = true;
        try {
          await api("/api/accounts/" + encodeURIComponent(btn.getAttribute("data-del-acct")), { method: "DELETE" });
          toast("Account removed.");
          await loadBootstrap();
        } catch (err) { toast(err.message); btn.disabled = false; }
        finally { S.saving = false; }
      });
    });

    var acctForm = document.getElementById("m-acct-form");
    if (acctForm) acctForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (S.saving) return;
      var fd = new FormData(acctForm);
      var payload = Object.fromEntries(fd.entries());
      var saveBtn = acctForm.querySelector('[type="submit"]');
      S.saving = true;
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Adding…"; }
      try {
        await api("/api/accounts", { method: "POST", body: payload });
        toast("Account added.");
        await loadBootstrap();
      } catch (err) {
        toast(err.message);
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Add Account"; }
      } finally {
        S.saving = false;
      }
    });
  }

  /* ---------- Boot via WdGate ---------- */
  function moneyEsc(ev) {
    if (ev.key === "Escape" && S.modal) {
      S.modal = null;
      renderModal();
    }
  }

  function bindKeyboardInset() {
    if (!window.visualViewport) return;
    function sync() {
      var kb = Math.max(0, window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop);
      document.documentElement.style.setProperty("--kb", kb + "px");
    }
    window.visualViewport.addEventListener("resize", sync);
    window.visualViewport.addEventListener("scroll", sync);
    sync();
  }

  function boot() {
    document.addEventListener("keydown", moneyEsc);
    bindKeyboardInset();
    if (!window.WdGate) {
      var root = document.getElementById("money-app");
      if (root) {
        root.hidden = false;
        S.bootError = "The unlock screen didn’t load. Refresh and try again.";
        render();
      }
      return;
    }
    window.WdGate.open({
      title: "Money",
      kicker: "private",
      note: "Unlock with your assistant key to view spending and subscriptions.",
      onReady: async function (ctx) {
        S.secret = (ctx && ctx.secret) || "";
        S.bearer = await sha256Hex(S.secret);
        var root = document.getElementById("money-app");
        if (root) root.hidden = false;
        await loadBootstrap();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
