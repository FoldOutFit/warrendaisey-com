(function () {
  const CHECKED_KEY = "wd-amazon-returns-checked";
  const LIST_KEY = "wd-amazon-returns-mylist";
  const TOTAL_FALLBACK = 4668.64;

  const els = {
    items: document.getElementById("items"),
    skipItems: document.getElementById("skip-items"),
    mylistItems: document.getElementById("mylist-items"),
    empty: document.getElementById("empty-returns"),
    emptyList: document.getElementById("empty-mylist"),
    search: document.getElementById("search"),
    pills: document.getElementById("pills"),
    matchCount: document.getElementById("match-count"),
    progressCount: document.getElementById("progress-count"),
    progressMoney: document.getElementById("progress-money"),
    progressBar: document.getElementById("progress-bar"),
    progressFill: document.getElementById("progress-fill"),
    progressBlock: document.getElementById("progress-block"),
    tabReturns: document.getElementById("tab-returns"),
    tabList: document.getElementById("tab-mylist"),
    tabSkip: document.getElementById("tab-skip"),
    tabListCount: document.getElementById("tab-list-count"),
    panelReturns: document.getElementById("panel-returns"),
    panelList: document.getElementById("panel-mylist"),
    panelSkip: document.getElementById("panel-skip"),
    tools: document.getElementById("tools"),
    mylistTools: document.getElementById("mylist-tools"),
    mylistCount: document.getElementById("mylist-count"),
    addVisible: document.getElementById("add-visible"),
    clearList: document.getElementById("clear-list"),
    clearListView: document.getElementById("clear-list-view"),
    backBrowse: document.getElementById("back-browse"),
    openMyList: document.getElementById("open-mylist"),
    qrModal: document.getElementById("qr-modal"),
    qrSheet: document.querySelector("#qr-modal .qr-sheet"),
    qrTitle: document.getElementById("qr-title"),
    qrDropoff: document.getElementById("qr-dropoff"),
    qrOrder: document.getElementById("qr-order"),
    qrImage: document.getElementById("qr-image"),
    qrMissing: document.getElementById("qr-missing"),
    qrMark: document.getElementById("qr-mark"),
    qrPackage: document.getElementById("qr-package"),
    qrPackageNote: document.getElementById("qr-package-note"),
    qrPackageList: document.getElementById("qr-package-list"),
    qrCheckAll: document.getElementById("qr-check-all"),
    backupBtn: document.getElementById("backup-btn"),
    backupModal: document.getElementById("backup-modal"),
    backupText: document.getElementById("backup-text"),
    backupCopy: document.getElementById("backup-copy"),
    backupDownload: document.getElementById("backup-download"),
    backupRestore: document.getElementById("backup-restore"),
    backupStatus: document.getElementById("backup-status"),
  };

  let data = { items: [], not_returning: [], shared_qr_groups: [], total_cost: TOTAL_FALLBACK };
  let checked = new Set();
  let myList = [];
  let filter = "all";
  let query = "";
  let activeTab = "returns";
  let modalItem = null;
  let cleanScan = false;

  function money(n) {
    return Number(n || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
  }

  function pad(n) {
    return String(n).padStart(3, "0");
  }

  function itemByNumber(n) {
    return data.items.find((item) => item.number === n);
  }

  function validNumbers(list) {
    const seen = new Set();
    const out = [];
    (list || []).forEach((value) => {
      const n = Number(value);
      if (n >= 1 && n <= 113 && !seen.has(n)) {
        seen.add(n);
        out.push(n);
      }
    });
    return out;
  }

  function loadChecked() {
    try {
      const raw = localStorage.getItem(CHECKED_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : parsed.checked;
      return new Set(validNumbers(list));
    } catch (err) {
      return new Set();
    }
  }

  function loadList() {
    try {
      const raw = localStorage.getItem(LIST_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : parsed.list;
      return validNumbers(list);
    } catch (err) {
      return [];
    }
  }

  function saveChecked() {
    localStorage.setItem(
      CHECKED_KEY,
      JSON.stringify({
        checked: Array.from(checked).sort((a, b) => a - b),
        savedAt: new Date().toISOString(),
      })
    );
  }

  function saveList() {
    localStorage.setItem(
      LIST_KEY,
      JSON.stringify({
        list: myList.slice(),
        savedAt: new Date().toISOString(),
      })
    );
  }

  function inList(num) {
    return myList.includes(num);
  }

  function setChecked(num, on) {
    if (on) checked.add(num);
    else checked.delete(num);
    saveChecked();
    syncItem(num);
    updateProgress();
    applyFilters();
    if (modalItem) renderModal(modalItem);
  }

  function setListed(num, on) {
    if (on && !inList(num)) myList.push(num);
    if (!on) myList = myList.filter((n) => n !== num);
    saveList();
    syncListButton(num);
    updateListChrome();
    if (activeTab === "mylist") renderMyList();
  }

  function toggleListed(num) {
    setListed(num, !inList(num));
  }

  function addVisible() {
    visibleItems().forEach((item) => {
      if (!inList(item.number)) myList.push(item.number);
    });
    saveList();
    data.items.forEach((item) => syncListButton(item.number));
    updateListChrome();
  }

  function clearList() {
    myList = [];
    saveList();
    data.items.forEach((item) => syncListButton(item.number));
    updateListChrome();
    if (activeTab === "mylist") renderMyList();
  }

  function groupNumbers(item) {
    if (!item || !item.shared_qr_with || !item.shared_qr_with.length) return [item.number];
    return [item.number].concat(item.shared_qr_with).sort((a, b) => a - b);
  }

  function dropoffText(item) {
    return item.dropoff_and_deadline || "";
  }

  function matchesFilter(item) {
    const drop = dropoffText(item).toLowerCase();
    switch (filter) {
      case "todo":
        return !checked.has(item.number);
      case "checked":
        return checked.has(item.number);
      case "wholefoods":
        return drop.includes("whole foods");
      case "ups":
        return drop.includes("ups store");
      case "kohls":
        return drop.includes("kohl");
      case "nolabel":
        return !item.qr_file;
      case "pastdue":
        return Boolean(item.past_due);
      case "shared":
        return Array.isArray(item.shared_qr_with) && item.shared_qr_with.length > 0;
      default:
        return true;
    }
  }

  function matchesQuery(item) {
    if (!query) return true;
    const q = query.trim().toLowerCase().replace(/^#/, "");
    if (!q) return true;
    if (String(item.number) === q) return true;
    if (("#" + item.number).includes(query.trim().toLowerCase())) return true;
    if ((item.name || "").toLowerCase().includes(q)) return true;
    if ((item.order || "").toLowerCase().includes(q)) return true;
    return false;
  }

  function visibleItems() {
    return data.items.filter((item) => matchesFilter(item) && matchesQuery(item));
  }

  function updateProgress() {
    const total = data.items.length || 113;
    const done = data.items.filter((item) => checked.has(item.number));
    const returned = done.reduce((sum, item) => sum + Number(item.cost || 0), 0);
    const all = Number(data.total_cost || TOTAL_FALLBACK);
    const remaining = Math.max(0, all - returned);
    els.progressCount.textContent = done.length + " / " + total;
    els.progressMoney.textContent = money(returned) + " returned · " + money(remaining) + " remaining";
    els.progressBar.setAttribute("aria-valuemax", String(total));
    els.progressBar.setAttribute("aria-valuenow", String(done.length));
    els.progressFill.style.width = (total ? (done.length / total) * 100 : 0) + "%";
  }

  function updateListChrome() {
    const n = myList.length;
    els.tabListCount.textContent = String(n);
    els.openMyList.textContent = "My List (" + n + ")";
    els.mylistCount.textContent = n + (n === 1 ? " item in My List" : " items in My List");
  }

  function applyFilters() {
    const visible = new Set(visibleItems().map((item) => item.number));
    let shownCost = 0;
    data.items.forEach((item) => {
      const card = document.getElementById("item-" + item.number);
      if (!card) return;
      const show = visible.has(item.number);
      card.hidden = !show;
      if (show) shownCost += Number(item.cost || 0);
    });
    els.empty.hidden = visible.size !== 0;
    els.matchCount.textContent = visible.size + " shown · " + money(shownCost);
  }

  function syncItem(num) {
    const card = document.getElementById("item-" + num);
    if (!card) return;
    const on = checked.has(num);
    card.classList.toggle("is-checked", on);
    const box = card.querySelector(".item-check");
    if (box) box.checked = on;
  }

  function syncListButton(num) {
    const card = document.getElementById("item-" + num);
    if (!card) return;
    const on = inList(num);
    card.classList.toggle("is-listed", on);
    const btn = card.querySelector("[data-list]");
    if (!btn) return;
    btn.classList.toggle("is-in", on);
    btn.textContent = on ? "✓ In List" : "+ Add to List";
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function badgesHtml(item) {
    const bits = [];
    if (item.past_due) bits.push('<span class="badge badge-past">Past due</span>');
    if (item.shared_qr_with && item.shared_qr_with.length) {
      bits.push(
        '<span class="badge badge-share">Shared QR with ' +
          item.shared_qr_with.map((n) => "#" + n).join(", ") +
          "</span>"
      );
    }
    if (!item.qr_file) bits.push('<span class="badge badge-print">Print label / No QR</span>');
    return bits.join("");
  }

  function renderItems() {
    els.items.innerHTML = data.items
      .map((item) => {
        const photo = "./" + (item.photo_file || "photos/" + pad(item.number) + ".jpg");
        const qr = item.qr_file ? "./" + item.qr_file : "";
        const checkedAttr = checked.has(item.number) ? " checked" : "";
        const listed = inList(item.number);
        const classes = [
          "card",
          checked.has(item.number) ? "is-checked" : "",
          item.past_due ? "is-past" : "",
          item.shared_qr_with && item.shared_qr_with.length ? "is-shared" : "",
          listed ? "is-listed" : "",
        ]
          .filter(Boolean)
          .join(" ");
        const qrAction = qr
          ? '<button type="button" class="qr-thumb" data-qr="' +
            item.number +
            '" aria-label="Show QR for item #' +
            item.number +
            '"><img src="' +
            qr +
            '" alt="" width="40" height="40" loading="lazy"></button>' +
            '<button type="button" class="qr-btn" data-qr="' +
            item.number +
            '">Show QR</button>'
          : '<button type="button" class="qr-btn no-qr" data-qr="' +
            item.number +
            '">No QR / print label</button>';
        return (
          '<article class="' +
          classes +
          '" id="item-' +
          item.number +
          '" data-number="' +
          item.number +
          '">' +
          '<label class="check-wrap"><input class="item-check" type="checkbox" data-check="' +
          item.number +
          '"' +
          checkedAttr +
          ' aria-label="Mark item #' +
          item.number +
          ' returned"></label>' +
          '<div class="num-col"><span class="num">#' +
          item.number +
          "</span></div>" +
          '<img class="photo" src="' +
          photo +
          '" alt="" width="64" height="64" loading="lazy">' +
          '<div class="body">' +
          '<div class="badge-row"><span class="num">#' +
          item.number +
          '</span><span class="cost">' +
          money(item.cost) +
          "</span>" +
          badgesHtml(item) +
          "</div>" +
          '<p class="name">' +
          escapeHtml(item.name) +
          "</p>" +
          '<p class="dropoff">' +
          escapeHtml(item.dropoff_and_deadline) +
          "</p>" +
          '<p class="order">Order ' +
          escapeHtml(item.order) +
          "</p>" +
          '<p class="refund">Refund: ' +
          escapeHtml(item.refund_to) +
          "</p>" +
          (item.qr_note ? '<p class="meta">' + escapeHtml(item.qr_note) + "</p>" : "") +
          "</div>" +
          '<div class="cost-col">' +
          money(item.cost) +
          "</div>" +
          '<div class="drop-col"><p class="dropoff">' +
          escapeHtml(item.dropoff_and_deadline) +
          '</p><p class="order">Order ' +
          escapeHtml(item.order) +
          "</p></div>" +
          '<div class="actions">' +
          qrAction +
          '<button type="button" class="list-btn' +
          (listed ? " is-in" : "") +
          '" data-list="' +
          item.number +
          '" aria-pressed="' +
          (listed ? "true" : "false") +
          '">' +
          (listed ? "✓ In List" : "+ Add to List") +
          "</button>" +
          "</div>" +
          "</article>"
        );
      })
      .join("");
  }

  function sharedInList(item) {
    if (!item.shared_qr_with || !item.shared_qr_with.length) return [];
    return item.shared_qr_with.filter((n) => inList(n));
  }

  function renderMyList() {
    const rows = myList.map(itemByNumber).filter(Boolean);
    els.emptyList.hidden = rows.length !== 0;
    els.mylistItems.innerHTML = rows
      .map((item) => {
        const photo = "./" + (item.photo_file || "photos/" + pad(item.number) + ".jpg");
        const siblings = sharedInList(item);
        const share =
          siblings.length > 0
            ? '<span class="drop-share">Shared QR with ' + siblings.map((n) => "#" + n).join(", ") + "</span>"
            : "";
        const qrBlock = item.qr_file
          ? '<button type="button" class="drop-qr" data-qr="' +
            item.number +
            '" data-clean="1" aria-label="Enlarge QR for item #' +
            item.number +
            '"><img src="./' +
            item.qr_file +
            '" alt="QR code for ' +
            escapeHtml(item.name) +
            '"></button>'
          : '<p class="drop-noqr">No QR code (print label)</p>';
        return (
          '<article class="drop-card" data-list-item="' +
          item.number +
          '">' +
          '<img class="drop-photo" src="' +
          photo +
          '" alt="">' +
          '<div class="drop-info"><span class="drop-num">#' +
          item.number +
          '</span><p class="drop-name">' +
          escapeHtml(item.name) +
          "</p>" +
          share +
          "</div>" +
          qrBlock +
          '<button type="button" class="drop-remove" data-remove="' +
          item.number +
          '" aria-label="Remove item #' +
          item.number +
          ' from My List">×</button>' +
          "</article>"
        );
      })
      .join("");
  }

  function normalizeSkip(row) {
    const orderInCost = /^\d{3}-\d{7}-\d{7}$/.test(String(row.cost || ""));
    return {
      number: row.number,
      name: row.name,
      order: orderInCost ? row.cost : row.order,
      cost: orderInCost ? Number(row.reason) : Number(row.cost),
    };
  }

  function renderSkip() {
    const rows = (data.not_returning || []).map(normalizeSkip);
    els.skipItems.innerHTML = rows
      .map((row) => {
        return (
          '<article class="skip-card">' +
          '<span class="num">#' +
          row.number +
          "</span>" +
          "<div><p class=\"name\">" +
          escapeHtml(row.name) +
          '</p><p class="order">Order ' +
          escapeHtml(row.order) +
          "</p></div>" +
          "<strong>" +
          money(row.cost) +
          "</strong>" +
          "</article>"
        );
      })
      .join("");
  }

  function renderModal(item) {
    modalItem = item;
    const group = groupNumbers(item);
    els.qrSheet.classList.toggle("clean-scan", cleanScan);
    els.qrTitle.textContent = "#" + item.number + " · " + item.name;
    els.qrDropoff.textContent = item.dropoff_and_deadline || "";
    els.qrOrder.textContent = "Order " + item.order + " · " + money(item.cost);
    els.qrMark.checked = checked.has(item.number);
    if (item.qr_file) {
      els.qrImage.hidden = false;
      els.qrMissing.hidden = true;
      els.qrImage.src = "./" + item.qr_file;
      els.qrImage.alt = "QR code for item #" + item.number;
    } else {
      els.qrImage.hidden = true;
      els.qrImage.removeAttribute("src");
      els.qrMissing.hidden = false;
      els.qrMissing.textContent = "No QR code (print label)";
    }
    if (!cleanScan && group.length > 1) {
      els.qrPackage.hidden = false;
      els.qrPackageNote.textContent =
        "Shared QR with " + group.filter((n) => n !== item.number).map((n) => "#" + n).join(", ");
      els.qrPackageList.innerHTML = group
        .map((n) => {
          const other = itemByNumber(n);
          return (
            "<li><input type=\"checkbox\" data-pack-check=\"" +
            n +
            '"' +
            (checked.has(n) ? " checked" : "") +
            "><div><strong>#" +
            n +
            "</strong> " +
            escapeHtml(other ? other.name : "") +
            "<br><span>" +
            money(other ? other.cost : 0) +
            "</span></div></li>"
          );
        })
        .join("");
      const allOn = group.every((n) => checked.has(n));
      els.qrCheckAll.textContent = allOn ? "Uncheck all in this package" : "Check off all in this package";
    } else {
      els.qrPackage.hidden = true;
      els.qrPackageList.innerHTML = "";
    }
  }

  function openQr(num, clean) {
    const item = itemByNumber(num);
    if (!item) return;
    cleanScan = Boolean(clean);
    renderModal(item);
    els.qrModal.hidden = false;
    document.body.style.overflow = "hidden";
    els.qrModal.querySelector(".modal-close").focus();
  }

  function closeQr() {
    els.qrModal.hidden = true;
    document.body.style.overflow = "";
    modalItem = null;
    cleanScan = false;
    els.qrSheet.classList.remove("clean-scan");
  }

  function backupPayload() {
    return JSON.stringify(
      {
        checked: Array.from(checked).sort((a, b) => a - b),
        list: myList.slice(),
        savedAt: new Date().toISOString(),
      },
      null,
      2
    );
  }

  function openBackup() {
    els.backupText.value = backupPayload();
    els.backupStatus.textContent = "";
    els.backupModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeBackup() {
    els.backupModal.hidden = true;
    document.body.style.overflow = "";
  }

  function parseBackup(text) {
    const trimmed = String(text || "").trim();
    const empty = { checked: [], list: null };
    if (!trimmed) return empty;
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return { checked: parsed.map(Number), list: null };
      return {
        checked: Array.isArray(parsed.checked) ? parsed.checked.map(Number) : [],
        list: Array.isArray(parsed.list) ? parsed.list.map(Number) : null,
      };
    } catch (err) {
      return {
        checked: trimmed
          .split(/[^\d]+/)
          .filter(Boolean)
          .map(Number),
        list: null,
      };
    }
  }

  function setTab(tab) {
    activeTab = tab;
    const browseOn = tab === "returns";
    const listOn = tab === "mylist";
    const skipOn = tab === "skip";
    els.tabReturns.classList.toggle("is-active", browseOn);
    els.tabList.classList.toggle("is-active", listOn);
    els.tabSkip.classList.toggle("is-active", skipOn);
    els.tabReturns.setAttribute("aria-selected", browseOn ? "true" : "false");
    els.tabList.setAttribute("aria-selected", listOn ? "true" : "false");
    els.tabSkip.setAttribute("aria-selected", skipOn ? "true" : "false");
    els.panelReturns.hidden = !browseOn;
    els.panelList.hidden = !listOn;
    els.panelSkip.hidden = !skipOn;
    els.tools.hidden = !browseOn;
    els.mylistTools.hidden = !listOn;
    els.progressBlock.hidden = listOn;
    document.body.classList.toggle("mylist-mode", listOn);
    if (listOn) renderMyList();
  }

  function bind() {
    els.items.addEventListener("change", (event) => {
      const box = event.target.closest("[data-check]");
      if (!box) return;
      setChecked(Number(box.getAttribute("data-check")), box.checked);
    });
    els.items.addEventListener("click", (event) => {
      const listBtn = event.target.closest("[data-list]");
      if (listBtn) {
        toggleListed(Number(listBtn.getAttribute("data-list")));
        return;
      }
      const btn = event.target.closest("[data-qr]");
      if (!btn) return;
      openQr(Number(btn.getAttribute("data-qr")), false);
    });
    els.mylistItems.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-remove]");
      if (remove) {
        setListed(Number(remove.getAttribute("data-remove")), false);
        return;
      }
      const qr = event.target.closest("[data-qr]");
      if (!qr) return;
      openQr(Number(qr.getAttribute("data-qr")), true);
    });
    els.search.addEventListener("input", () => {
      query = els.search.value;
      applyFilters();
    });
    els.pills.addEventListener("click", (event) => {
      const pill = event.target.closest("[data-filter]");
      if (!pill) return;
      filter = pill.getAttribute("data-filter");
      Array.from(els.pills.querySelectorAll(".pill")).forEach((node) => {
        node.classList.toggle("is-active", node === pill);
      });
      applyFilters();
    });
    els.tabReturns.addEventListener("click", () => setTab("returns"));
    els.tabList.addEventListener("click", () => setTab("mylist"));
    els.tabSkip.addEventListener("click", () => setTab("skip"));
    els.openMyList.addEventListener("click", () => setTab("mylist"));
    els.backBrowse.addEventListener("click", () => setTab("returns"));
    els.addVisible.addEventListener("click", addVisible);
    els.clearList.addEventListener("click", clearList);
    els.clearListView.addEventListener("click", clearList);
    els.qrMark.addEventListener("change", () => {
      if (!modalItem) return;
      setChecked(modalItem.number, els.qrMark.checked);
    });
    els.qrPackageList.addEventListener("change", (event) => {
      const box = event.target.closest("[data-pack-check]");
      if (!box) return;
      setChecked(Number(box.getAttribute("data-pack-check")), box.checked);
    });
    els.qrCheckAll.addEventListener("click", () => {
      if (!modalItem) return;
      const group = groupNumbers(modalItem);
      const allOn = group.every((n) => checked.has(n));
      group.forEach((n) => {
        if (allOn) checked.delete(n);
        else checked.add(n);
      });
      saveChecked();
      group.forEach(syncItem);
      updateProgress();
      applyFilters();
      renderModal(modalItem);
    });
    els.qrModal.addEventListener("click", (event) => {
      if (event.target.closest("[data-close-qr]")) closeQr();
    });
    els.backupBtn.addEventListener("click", openBackup);
    els.backupModal.addEventListener("click", (event) => {
      if (event.target.closest("[data-close-backup]")) closeBackup();
    });
    els.backupCopy.addEventListener("click", async () => {
      els.backupText.value = backupPayload();
      try {
        await navigator.clipboard.writeText(els.backupText.value);
        els.backupStatus.textContent = "Backup copied.";
      } catch (err) {
        els.backupText.select();
        els.backupStatus.textContent = "Select the text and copy it.";
      }
    });
    els.backupDownload.addEventListener("click", () => {
      const blob = new Blob([backupPayload()], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "amazon-returns-progress.json";
      a.click();
      URL.revokeObjectURL(url);
      els.backupStatus.textContent = "Download started.";
    });
    els.backupRestore.addEventListener("click", () => {
      const parsed = parseBackup(els.backupText.value);
      checked = new Set(validNumbers(parsed.checked));
      saveChecked();
      if (parsed.list) {
        myList = validNumbers(parsed.list);
        saveList();
      }
      data.items.forEach((item) => {
        syncItem(item.number);
        syncListButton(item.number);
      });
      updateProgress();
      updateListChrome();
      applyFilters();
      if (activeTab === "mylist") renderMyList();
      els.backupStatus.textContent =
        "Restored " + checked.size + " checked items" + (parsed.list ? " and " + myList.length + " list items." : ".");
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!els.qrModal.hidden) closeQr();
      if (!els.backupModal.hidden) closeBackup();
    });
  }

  async function init() {
    checked = loadChecked();
    myList = loadList();
    bind();
    const res = await fetch("./data.json");
    if (!res.ok) throw new Error("Could not load returns data");
    data = await res.json();
    data.items = (data.items || []).slice().sort((a, b) => a.number - b.number);
    renderItems();
    renderSkip();
    renderMyList();
    updateProgress();
    updateListChrome();
    applyFilters();
  }

  init().catch((err) => {
    els.items.innerHTML = '<p class="empty">Could not load the returns list.</p>';
    console.error(err);
  });
})();
