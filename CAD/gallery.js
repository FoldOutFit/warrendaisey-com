import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";

const MAX_CONCURRENT = 2;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let previewEls = [];
let holdPreviews = false;
let holdTimer = 0;

function whenScrollSettles(callback) {
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("scrollend", done);
    clearTimeout(holdTimer);
    callback();
  };
  const onScroll = () => {
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(done, 140);
  };
  window.addEventListener("scrollend", done, { once: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  holdTimer = window.setTimeout(done, reduceMotion ? 50 : 900);
}

function setPreviewHold(on) {
  holdPreviews = on;
  if (on) return;
  for (const el of previewEls) {
    if (el.dataset.visible === "1") {
      if (!el._viewer) createViewer(el, el.dataset.src);
      el._viewer?.start();
    }
  }
}

const queue = [];
let inFlight = 0;

function enqueue(task) {
  return new Promise((resolve, reject) => {
    queue.push({ task, resolve, reject });
    pump();
  });
}

function pump() {
  while (inFlight < MAX_CONCURRENT && queue.length) {
    const job = queue.shift();
    inFlight += 1;
    Promise.resolve()
      .then(job.task)
      .then(job.resolve, job.reject)
      .finally(() => {
        inFlight -= 1;
        pump();
      });
  }
}

function loadSTL(url) {
  return enqueue(
    () =>
      new Promise((resolve, reject) => {
        const loader = new STLLoader();
        loader.load(url, resolve, undefined, reject);
      })
  );
}

function filenameFromPath(path) {
  const parts = String(path).split("/");
  return parts[parts.length - 1] || "model.stl";
}

function groupModels(models) {
  const groups = [];
  const index = new Map();
  for (const model of models) {
    const key = model.group || "";
    if (!index.has(key)) {
      const group = { name: key, models: [], attribution: null, note: null, extras: null };
      index.set(key, group);
      groups.push(group);
    }
    const group = index.get(key);
    group.models.push(model);
    if (!group.attribution && model.attribution) {
      group.attribution = model.attribution;
    }
    if (!group.note && model.groupNote) {
      group.note = model.groupNote;
    }
    if (!group.extras && Array.isArray(model.groupExtras) && model.groupExtras.length) {
      group.extras = model.groupExtras;
    }
  }
  return groups;
}

function appendText(node, text) {
  node.appendChild(document.createTextNode(text));
}

function safeHref(value) {
  const raw = String(value == null ? "" : value).trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return "";
  return raw;
}

function creditLink(href, label) {
  const a = document.createElement("a");
  const safe = safeHref(href);
  if (safe) a.href = safe;
  a.textContent = label;
  if (safe && /^https?:\/\//i.test(safe)) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  return a;
}

function renderCredit(attr, className) {
  const p = document.createElement("p");
  p.className = className || "group-credit";
  if (attr.creator) {
    appendText(p, "By ");
    if (attr.creatorUrl) p.appendChild(creditLink(attr.creatorUrl, attr.creator));
    else appendText(p, attr.creator);
  }
  if (attr.sourceUrl) {
    appendText(p, p.childNodes.length ? " on " : "On ");
    p.appendChild(creditLink(attr.sourceUrl, attr.source || "Thingiverse"));
  }
  if (attr.license) {
    appendText(p, ". Licensed under " + attr.license + ".");
  }
  return p;
}


function slugify(name) {
  const slug = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

function uniqueSlug(name, used) {
  const base = slugify(name);
  let slug = base;
  let n = 2;
  while (used.has(slug)) {
    slug = `${base}-${n}`;
    n += 1;
  }
  used.add(slug);
  return slug;
}

let navTeardown = null;

function setNavOpen(open) {
  const nav = document.getElementById("section-nav");
  const toggle = document.getElementById("section-nav-toggle");
  if (!nav || !toggle) return;
  nav.classList.toggle("is-open", open);
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function isMobileNav() {
  return window.matchMedia("(max-width: 900px)").matches;
}

function bindSectionNav(sections) {
  if (navTeardown) {
    navTeardown();
    navTeardown = null;
  }

  const nav = document.getElementById("section-nav");
  const list = document.getElementById("section-nav-list");
  const toggle = document.getElementById("section-nav-toggle");
  if (!nav || !list || !sections.length) {
    nav?.setAttribute("hidden", "");
    return;
  }

  list.innerHTML = "";
  const links = new Map();
  for (const section of sections) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = `#${section.id}`;
    a.textContent = section.name;
    const count = document.createElement("span");
    count.className = "section-nav-count";
    count.textContent = String(section.count);
    a.appendChild(count);
    li.appendChild(a);
    li.dataset.section = section.id;
    count.dataset.total = String(section.count);
    list.appendChild(li);
    links.set(section.id, a);
  }
  nav.hidden = false;

  const setActive = (id, { scrollNav = true } = {}) => {
    for (const [sid, link] of links) {
      const on = sid === id;
      link.classList.toggle("is-active", on);
      if (on) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
      if (on && scrollNav) {
        link.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }
  };

  let ignoreSpyUntil = 0;
  const onNavClick = (event) => {
    const link = event.target.closest("a");
    if (!link || !list.contains(link)) return;
    const href = link.getAttribute("href") || "";
    if (!href.startsWith("#")) return;
    const id = decodeURIComponent(href.slice(1));
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    if (isMobileNav()) setNavOpen(false);
    ignoreSpyUntil = Date.now() + 1200;
    setActive(id);
    history.pushState(null, "", `#${id}`);
    setPreviewHold(true);
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    whenScrollSettles(() => {
      ignoreSpyUntil = 0;
      setPreviewHold(false);
    });
  };
  list.addEventListener("click", onNavClick);

  const onToggle = (event) => {
    event.preventDefault();
    setNavOpen(!nav.classList.contains("is-open"));
  };
  toggle?.addEventListener("click", onToggle);

  const onDocPointer = (event) => {
    if (!nav.classList.contains("is-open")) return;
    if (!nav.contains(event.target)) setNavOpen(false);
  };
  document.addEventListener("pointerdown", onDocPointer);

  const onKey = (event) => {
    if (event.key === "Escape") setNavOpen(false);
  };
  document.addEventListener("keydown", onKey);

  const onResize = () => {
    if (!isMobileNav()) setNavOpen(false);
  };
  window.addEventListener("resize", onResize);

  const ratios = new Map();
  const spy = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
      }
      if (Date.now() < ignoreSpyUntil) return;
      let bestId = null;
      let bestRatio = 0;
      let bestTop = Infinity;
      const offset = (document.querySelector(".bar")?.getBoundingClientRect().height || 62) + 8;
      for (const section of sections) {
        const el = document.getElementById(section.id);
        const ratio = ratios.get(section.id) || 0;
        if (!el || ratio <= 0) continue;
        const top = Math.abs(el.getBoundingClientRect().top - offset);
        if (ratio > bestRatio + 0.02 || (Math.abs(ratio - bestRatio) <= 0.02 && top < bestTop)) {
          bestId = section.id;
          bestRatio = ratio;
          bestTop = top;
        }
      }
      if (bestId) setActive(bestId);
    },
    {
      rootMargin: "-15% 0px -55% 0px",
      threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
    }
  );
  for (const section of sections) {
    const el = document.getElementById(section.id);
    if (el) spy.observe(el);
  }

  const applyHash = () => {
    const raw = location.hash.replace(/^#/, "");
    if (!raw) return;
    let id = raw;
    try { id = decodeURIComponent(raw); } catch {}
    const target = document.getElementById(id);
    if (!target) return;
    ignoreSpyUntil = Date.now() + 700;
    setActive(id, { scrollNav: true });
    requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: "auto", block: "start" });
    });
  };
  window.addEventListener("hashchange", applyHash);
  applyHash();
  if (!location.hash && sections[0]) setActive(sections[0].id, { scrollNav: false });

  navTeardown = () => {
    list.removeEventListener("click", onNavClick);
    toggle?.removeEventListener("click", onToggle);
    document.removeEventListener("pointerdown", onDocPointer);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("hashchange", applyHash);
    spy.disconnect();
    setNavOpen(false);
  };
}

function extLink(href, label) {
  const a = creditLink(href, label);
  return a;
}

function renderKit(kit) {
  const wrap = document.createElement("div");
  wrap.className = "kit";

  if (Array.isArray(kit.parts) && kit.parts.length) {
    const block = document.createElement("div");
    block.className = "kit-block";
    const h = document.createElement("h3");
    h.className = "subgroup-title kit-title";
    h.textContent = "Parts list";
    block.appendChild(h);
    if (kit.tableNote) {
      const note = document.createElement("p");
      note.className = "group-note kit-note";
      note.textContent = kit.tableNote;
      block.appendChild(note);
    }
    const scroll = document.createElement("div");
    scroll.className = "kit-table-wrap";
    const table = document.createElement("table");
    table.className = "kit-table";
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    for (const label of ["Part", "Quantity", "STL download"]) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = label;
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    for (const part of kit.parts) {
      if (!part || !part.name || !part.file) continue;
      const tr = document.createElement("tr");
      const tdName = document.createElement("th");
      tdName.scope = "row";
      tdName.textContent = part.name;
      if (part.category) {
        const cat = document.createElement("span");
        cat.className = "kit-cat";
        cat.textContent = part.category;
        tdName.appendChild(cat);
      }
      const tdQty = document.createElement("td");
      tdQty.className = "kit-qty";
      tdQty.textContent = part.quantity === undefined || part.quantity === null ? "" : String(part.quantity);
      const tdDl = document.createElement("td");
      const a = document.createElement("a");
      a.className = "kit-dl";
      a.href = safeHref(part.file) || "#";
      a.setAttribute("download", filenameFromPath(part.file));
      a.textContent = "Download STL";
      tdDl.appendChild(a);
      tr.append(tdName, tdQty, tdDl);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    scroll.appendChild(table);
    block.appendChild(scroll);
    if (kit.downloadAll && kit.downloadAll.file) {
      const dw = document.createElement("div");
      dw.className = "group-extras kit-bottom-download";
      const all = document.createElement("a");
      all.className = "group-extra kit-download-all";
      all.href = safeHref(kit.downloadAll.file) || "#";
      all.setAttribute("download", filenameFromPath(kit.downloadAll.file));
      all.textContent = kit.downloadAll.label || "Download all";
      dw.appendChild(all);
      block.appendChild(dw);
    }
    wrap.appendChild(block);
  }

  if (Array.isArray(kit.hardware) && kit.hardware.length) {
    const block = document.createElement("div");
    block.className = "kit-block";
    const h = document.createElement("h3");
    h.className = "subgroup-title kit-title";
    h.textContent = kit.hardwareTitle || "Hardware";
    block.appendChild(h);
    const ul = document.createElement("ul");
    ul.className = "kit-hardware";
    for (const item of kit.hardware) {
      const li = document.createElement("li");
      li.textContent = item;
      ul.appendChild(li);
    }
    block.appendChild(ul);
    wrap.appendChild(block);
  }

  const c = kit.credit;
  if (c && typeof c === "object") {
    const block = document.createElement("div");
    block.className = "kit-block kit-credit";
    const h = document.createElement("h3");
    h.className = "subgroup-title kit-title";
    h.textContent = "Credit";
    block.appendChild(h);
    if (c.designer) {
      const p = document.createElement("p");
      appendText(p, "Designed by " + c.designer + ".");
      block.appendChild(p);
    }
    if (Array.isArray(c.links) && c.links.length) {
      const p = document.createElement("p");
      c.links.forEach((l, i) => {
        if (!l || !l.url) return;
        if (p.childNodes.length) appendText(p, " · ");
        p.appendChild(extLink(l.url, l.label || l.url));
      });
      block.appendChild(p);
    }
    if (c.baseNote || c.baseUrl) {
      const p = document.createElement("p");
      if (c.baseNote) appendText(p, c.baseNote + " ");
      if (c.baseUrl) {
        const a = extLink(c.baseUrl, c.baseLabel || c.baseUrl);
        p.appendChild(a);
        appendText(p, ".");
      }
      block.appendChild(p);
    }
    wrap.appendChild(block);
  }
  return wrap;
}

function renderGallery(models) {
  const root = document.getElementById("gallery");
  root.innerHTML = "";
  models = (Array.isArray(models) ? models : []).filter((model) => model && typeof model === "object");

  if (!models.length) {
    root.innerHTML = '<p class="status">No models listed yet.</p>';
    return;
  }

  const groups = groupModels(models);
  previewEls = [];
  const usedSlugs = new Set();
  const navSections = [];

  for (const group of groups) {
    const section = document.createElement("section");
    section.className = "group";
    if (group.name) {
      const slug = uniqueSlug(group.name, usedSlugs);
      section.id = slug;
      const heading = document.createElement("h2");
      heading.className = "group-title";
      heading.textContent = group.name;
      section.appendChild(heading);
      navSections.push({ id: slug, name: group.name, count: group.models.filter((m) => m.name && m.file).length });
    }
    if (group.attribution) {
      section.appendChild(renderCredit(group.attribution));
    }
    if (group.note) {
      const note = document.createElement("p");
      note.className = "group-note";
      note.textContent = group.note;
      section.appendChild(note);
    }
    const kitTop = group.models.map((m) => m.kit).find((k) => k && typeof k === "object");
    if (kitTop && kitTop.downloadAll && kitTop.downloadAll.file) {
      const wrap = document.createElement("div");
      wrap.className = "group-extras kit-top-download";
      const link = document.createElement("a");
      link.className = "group-extra kit-download-all";
      link.href = safeHref(kitTop.downloadAll.file) || "#";
      link.setAttribute("download", filenameFromPath(kitTop.downloadAll.file));
      link.textContent = kitTop.downloadAll.label || "Download all";
      wrap.appendChild(link);
      section.appendChild(wrap);
    }
    if (group.extras) {
      const extrasWrap = document.createElement("div");
      extrasWrap.className = "group-extras";
      for (const extra of group.extras) {
        if (!extra || !extra.file) continue;
        const link = document.createElement("a");
        link.className = "group-extra";
        link.href = safeHref(extra.file) || "#";
        link.setAttribute("download", filenameFromPath(extra.file));
        link.textContent = extra.label || "Download";
        extrasWrap.appendChild(link);
      }
      if (extrasWrap.childNodes.length) section.appendChild(extrasWrap);
    }

    let grid = null;
    let currentSubgroup = null;

    for (const model of group.models) {
      if (!model.name || !model.file) continue;
      const subgroup = model.subgroup || "";
      if (!grid || subgroup !== currentSubgroup) {
        if (grid) section.appendChild(grid);
        if (subgroup) {
          const subhead = document.createElement("h3");
          subhead.className = "subgroup-title";
          subhead.textContent = subgroup;
          section.appendChild(subhead);
        }
        grid = document.createElement("div");
        grid.className = "grid";
        currentSubgroup = subgroup;
      }
      const card = document.createElement("article");
      card.className = "card";

      const body = document.createElement("div");
      body.className = "card-body";
      if (group.name) {
        const kicker = document.createElement("p");
        kicker.className = "card-kicker";
        kicker.textContent = group.name;
        body.appendChild(kicker);
      }
      const title = document.createElement("h2");
      title.textContent = model.name;
      body.appendChild(title);
      if (model.description) {
        const desc = document.createElement("p");
        desc.className = "desc";
        desc.textContent = model.description;
        body.appendChild(desc);
      }
      if (model.quantity !== undefined && model.quantity !== null && model.quantity !== "") {
        const qty = document.createElement("p");
        qty.className = "card-qty";
        const qtyLabel = document.createElement("span");
        qtyLabel.className = "card-qty-label";
        qtyLabel.textContent = "Quantity needed";
        const qtyValue = document.createElement("span");
        qtyValue.className = "card-qty-value";
        qtyValue.textContent = String(model.quantity);
        qty.append(qtyLabel, qtyValue);
        body.appendChild(qty);
      }
      const cardAttr = model.cardAttribution || null;
      if (cardAttr) {
        body.appendChild(renderCredit(cardAttr, "card-credit"));
      }

      const preview = document.createElement("div");
      preview.className = "preview";
      preview.dataset.src = safeHref(model.preview || model.file);
      preview.setAttribute("role", "img");
      preview.setAttribute("aria-label", `Interactive 3D preview of ${model.name}`);
      const status = document.createElement("div");
      status.className = "preview-status";
      status.textContent = "Preview will load when visible";
      preview.appendChild(status);

      const actions = document.createElement("div");
      actions.className = "card-actions";
      const download = document.createElement("a");
      download.className = "download";
      download.href = safeHref(model.file) || "#";
      download.setAttribute("download", filenameFromPath(model.file));
      const mainLabel = model.downloadLabel || (String(model.file).toLowerCase().endsWith(".stl") ? "Download STL" : "Download");
      download.textContent = mainLabel;
      actions.appendChild(download);
      const extras = Array.isArray(model.extras) ? model.extras : [];
      for (const extra of extras) {
        if (!extra || !extra.file) continue;
        const link = document.createElement("a");
        link.className = "download secondary";
        link.href = safeHref(extra.file) || "#";
        link.setAttribute("download", filenameFromPath(extra.file));
        link.textContent = extra.label || "Download";
        actions.appendChild(link);
      }

      card.append(body, preview, actions);
      card.dataset.search = searchTextFor(model, group.name);
      grid.appendChild(card);
      previewEls.push(preview);
    }

    if (grid) section.appendChild(grid);
    const kit = group.models.map((m) => m.kit).find((k) => k && typeof k === "object");
    if (kit) section.appendChild(renderKit(kit));
    root.appendChild(section);
  }

  observePreviews(previewEls);
  bindSectionNav(navSections);
  setupSearch();
}

/* Gallery search: filters model cards live as you type. */
function foldText(value) {
  return String(value == null ? "" : value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u00d7x]\s*(?=\d)|(?<=\d)\s*[\u00d7]/g, "x")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function searchTextFor(model, groupName) {
  const bits = [model.name, groupName, model.subgroup, model.description, model.groupNote, filenameFromPath(model.file || "")];
  if (model.quantity !== undefined && model.quantity !== null && model.quantity !== "") bits.push("quantity " + model.quantity);
  const tags = model.tags || model.keywords;
  if (Array.isArray(tags)) bits.push(...tags);
  else if (tags) bits.push(tags);
  for (const extra of Array.isArray(model.extras) ? model.extras : []) {
    if (extra) bits.push(extra.label, filenameFromPath(extra.file || ""));
  }
  const attr = model.cardAttribution || model.attribution;
  if (attr && attr.creator) bits.push(attr.creator);
  for (const extra of Array.isArray(model.groupExtras) ? model.groupExtras : []) {
    if (extra) bits.push(extra.label);
  }
  const folded = foldText(bits.filter(Boolean).join(" "));
  // Also index a version without spaces so "air tag" finds "AirTag" and vice versa.
  return folded + " " + folded.replace(/ /g, "");
}

function cardMatches(card, tokens, joined) {
  const hay = card.dataset.search || "";
  if (!tokens.length) return true;
  if (tokens.every((t) => hay.includes(t))) return true;
  return joined.length > 1 && hay.includes(joined);
}

let searchBound = false;

function setupSearch() {
  const box = document.getElementById("gallery-search");
  const input = document.getElementById("gallery-search-input");
  const clear = document.getElementById("gallery-search-clear");
  const status = document.getElementById("gallery-search-status");
  const root = document.getElementById("gallery");
  if (!box || !input || !root) return;
  const cards = Array.from(root.querySelectorAll(".card"));
  if (!cards.length) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  input.value = "";

  let empty = document.getElementById("gallery-search-empty");
  if (!empty) {
    empty = document.createElement("div");
    empty.id = "gallery-search-empty";
    empty.className = "gallery-search-empty";
    empty.hidden = true;
    root.appendChild(empty);
  }

  const apply = () => {
    const raw = input.value;
    const folded = foldText(raw);
    const tokens = folded ? folded.split(" ") : [];
    const joined = tokens.join("");
    const active = tokens.length > 0;
    root.classList.toggle("is-searching", active);
    if (clear) clear.hidden = !raw;
    box.classList.toggle("has-value", !!raw);

    let matches = 0;
    for (const card of cards) {
      const ok = !active || cardMatches(card, tokens, joined);
      card.hidden = !ok;
      if (ok && active) matches += 1;
    }

    const sections = Array.from(root.querySelectorAll("section.group"));
    const visibleBySection = new Map();
    for (const section of sections) {
      const grids = Array.from(section.querySelectorAll(":scope > .grid"));
      let shown = 0;
      for (const grid of grids) {
        const any = Array.from(grid.children).some((c) => c.classList.contains("card") && !c.hidden);
        grid.hidden = active && !any;
        const prev = grid.previousElementSibling;
        if (prev && prev.classList.contains("subgroup-title")) prev.hidden = active && !any;
        if (any) shown += Array.from(grid.children).filter((c) => c.classList.contains("card") && !c.hidden).length;
      }
      if (section.id) visibleBySection.set(section.id, shown);
      section.hidden = active && shown === 0;
      if (!active && section.hidden) section.hidden = false;
    }

    // Section navigator: hide sections with no matches and show match counts.
    for (const li of document.querySelectorAll("#section-nav-list li")) {
      const id = li.dataset.section;
      const n = visibleBySection.get(id);
      li.hidden = active && !n;
      const count = li.querySelector(".section-nav-count");
      if (count) count.textContent = active ? String(n || 0) : (count.dataset.total || count.textContent);
    }

    if (!active) {
      status.textContent = "";
      empty.hidden = true;
      return;
    }
    const q = raw.trim();
    if (matches === 0) {
      status.textContent = "No results";
      empty.innerHTML = "";
      const p = document.createElement("p");
      p.className = "gallery-search-empty-title";
      p.textContent = `No results for \u201c${q}\u201d`;
      const hint = document.createElement("p");
      hint.textContent = "Try a different word, like a project name or a part.";
      empty.append(p, hint);
      empty.hidden = false;
    } else {
      empty.hidden = true;
      const shownSections = sections.filter((s) => !s.hidden).length;
      status.textContent = `${matches} ${matches === 1 ? "model" : "models"} found in ${shownSections} ${shownSections === 1 ? "section" : "sections"}`;
    }
  };

  const clearSearch = ({ focus = true } = {}) => {
    if (!input.value) return;
    input.value = "";
    apply();
    if (focus) input.focus();
  };

  if (searchBound) {
    apply();
    return;
  }
  searchBound = true;

  // Use current elements via ids so re-renders keep working.
  const liveInput = () => document.getElementById("gallery-search-input");
  input.addEventListener("input", apply);
  input.addEventListener("search", apply);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (input.value) clearSearch();
      else input.blur();
    } else if (event.key === "Enter") {
      event.preventDefault();
      input.blur();
    }
  });
  clear?.addEventListener("click", () => clearSearch());

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const el = document.activeElement;
    const typing = el && (el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName));
    const inp = liveInput();
    if (!inp || document.getElementById("gallery-search")?.hidden) return;
    if (event.key === "/" && !typing) {
      event.preventDefault();
      inp.focus();
      inp.select();
    } else if (event.key === "Escape" && !typing && inp.value) {
      clearSearch({ focus: false });
    }
  });

  apply();
}

function fitCamera(camera, controls, object) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  object.position.sub(center);

  const maxDim = Math.max(size.x, size.y, size.z, 1);
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const dist = ((maxDim / 2) / Math.tan(fov / 2)) * 1.7;

  camera.position.set(dist * 0.85, dist * 0.62, dist * 0.95);
  camera.near = Math.max(dist / 120, 0.01);
  camera.far = dist * 80;
  camera.updateProjectionMatrix();

  controls.target.set(0, 0, 0);
  controls.minDistance = dist * 0.35;
  controls.maxDistance = dist * 5;
  controls.update();
}

function createViewer(el, url) {
  const status = el.querySelector(".preview-status");
  const setStatus = (text) => {
    if (!status) return;
    status.textContent = text || "";
    status.hidden = !text;
  };

  if (!window.WebGLRenderingContext) {
    setStatus("3D preview isn’t available in this browser");
    return;
  }
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl") || probe.getContext("experimental-webgl");
    if (!gl) {
      setStatus("3D preview isn’t available in this browser");
      return;
    }
  } catch (err) {
    setStatus("3D preview isn’t available in this browser");
    return;
  }

  setStatus("Loading preview…");

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "low-power",
    });
  } catch (err) {
    setStatus("3D preview isn’t available in this browser");
    return;
  }
  if (!renderer.getContext()) {
    setStatus("3D preview isn’t available in this browser");
    return;
  }
  renderer.setClearColor(0x1a2d4d, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  el.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = !reduceMotion;
  controls.autoRotateSpeed = 1.2;
  controls.enablePan = false;

  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  scene.add(new THREE.HemisphereLight(0xf3efe6, 0x3a4a60, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 1.05);
  key.position.set(2.2, 3.2, 2.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xd8e4f5, 0.45);
  fill.position.set(-2.5, 0.6, -1.2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xfff3d0, 0.35);
  rim.position.set(-0.5, 2.5, -2.2);
  scene.add(rim);

  const material = new THREE.MeshStandardMaterial({
    color: 0xd8d0c4,
    roughness: 0.52,
    metalness: 0.08,
  });

  let running = false;
  let raf = 0;
  let disposed = false;
  let geometryRef = null;

  const resize = () => {
    const width = el.clientWidth || 320;
    const height = el.clientHeight || 320;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(el);

  const tick = () => {
    if (!running) return;
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  };

  const start = () => {
    if (running) return;
    running = true;
    tick();
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    stop();
    ro.disconnect();
    if (geometryRef) geometryRef.dispose();
    material.dispose();
    controls.dispose();
    renderer.dispose();
    if (typeof renderer.forceContextLoss === "function") renderer.forceContextLoss();
    canvas.remove();
    el._viewer = null;
    setStatus("Preview will load when visible");
  };

  loadSTL(url)
    .then((geometry) => {
      if (disposed) {
        geometry.dispose();
        return;
      }
      geometry.computeVertexNormals();
      geometryRef = geometry;
      const mesh = new THREE.Mesh(geometry, material);
      // STLs are typically Z-up; three.js is Y-up.
      mesh.rotation.x = -Math.PI / 2;
      scene.add(mesh);
      fitCamera(camera, controls, mesh);
      setStatus("");
      if (el.dataset.visible === "1") start();
      renderer.render(scene, camera);
    })
    .catch((err) => {
      if (disposed) return;
      console.error("Failed to load STL", url, err);
      dispose();
      el.dataset.previewFailed = "1";
      setStatus("Preview couldn’t load");
      let retry = el.querySelector(".preview-retry");
      if (!retry) {
        retry = document.createElement("button");
        retry.type = "button";
        retry.className = "download preview-retry";
        retry.textContent = "Retry preview";
        el.appendChild(retry);
      }
      retry.hidden = false;
      retry.onclick = () => {
        retry.remove();
        delete el.dataset.previewFailed;
        createViewer(el, url);
        el._viewer?.start();
      };
    });

  el._viewer = { start, stop, resize, dispose };
}

function observePreviews(els) {
  if (!("IntersectionObserver" in window)) {
    for (const el of els) {
      el.dataset.visible = "1";
      createViewer(el, el.dataset.src);
      el._viewer?.start();
    }
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target;
        const visible = entry.isIntersecting;
        el.dataset.visible = visible ? "1" : "0";
        if (visible && !el._viewer && !holdPreviews && el.dataset.previewFailed !== "1") {
          createViewer(el, el.dataset.src);
        }
        if (el._viewer) {
          if (visible && !holdPreviews) el._viewer.start();
          else if (!visible) el._viewer.dispose();
        }
      }
    },
    { rootMargin: "120px 0px", threshold: 0.15 }
  );

  for (const el of els) observer.observe(el);
}

const KIT_SRC = "lab-rax.json";

async function loadKitModels() {
  // Extra section data kept outside the encrypted model list.
  try {
    const res = await fetch(`${KIT_SRC}?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error("The extra kit list didn’t load.");
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data && data.models) || [];
    return { models: Array.isArray(list) ? list : [], error: "" };
  } catch (err) {
    return { models: [], error: (err && err.message) || "The extra kit list didn’t load." };
  }
}

async function init(models) {
  const root = document.getElementById("gallery");
  const base = Array.isArray(models) ? models : (models && models.models) || [];
  const extra = await loadKitModels();
  try {
    renderGallery(base.concat(extra.models));
    if (extra.error) {
      const note = document.createElement("p");
      note.className = "error";
      note.textContent = extra.error + " The rest of the gallery is still here.";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "download";
      retry.id = "kit-retry";
      retry.textContent = "Retry kit list";
      retry.addEventListener("click", () => init(models));
      root.prepend(retry);
      root.prepend(note);
    }
  } catch (err) {
    console.error(err);
    root.innerHTML = '<p class="error">The gallery couldn’t be drawn.</p><button type="button" class="download" id="gallery-retry">Retry</button>';
    document.getElementById("gallery-retry")?.addEventListener("click", () => init(models));
  }
}

export { init };
