/* Renders the gift ideas after unlock (see gate.js). Every string comes from the decrypted list and is
   inserted with textContent, never as HTML. */
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function pad(n) { return String(n).padStart(2, "0"); }

function safeImg(value) {
  const raw = String(value == null ? "" : value).trim();
  if (/^data:image\/(?:jpeg|png|webp|gif)[;,]/i.test(raw)) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw && !/^[a-z][a-z0-9+.-]*:/i.test(raw)) return raw;
  return "";
}
function safeLink(value) {
  const raw = String(value == null ? "" : value).trim();
  if (/^https?:\/\//i.test(raw) || raw.charAt(0) === "#" || raw.charAt(0) === "/") return raw;
  if (raw && !/^[a-z][a-z0-9+.-]*:/i.test(raw)) return raw;
  return "";
}

function buildIdea(g, index) {
  const id = `idea-${g.id}`;
  const d = el("details", "card idea");
  d.id = id;
  d.dataset.index = String(index);

  const sum = el("summary", "idea-summary");
  sum.appendChild(el("span", "idea-num", pad(index + 1)));
  const head = el("span", "idea-head");
  head.appendChild(el("span", "card-kicker", g.kicker || ""));
  head.appendChild(el("span", "idea-title", g.title));
  head.appendChild(el("span", "desc idea-line", g.line || ""));
  sum.appendChild(head);
  sum.appendChild(el("span", "idea-chevron"));
  d.appendChild(sum);

  const body = el("div", "idea-body");

  const figs = el("div", "idea-figs");
  const samples = (Array.isArray(g.samples) && g.samples.length) ? g.samples : (g.sample ? [g.sample] : []);
  for (const sample of samples) {
    const src = sample && safeImg(sample.img);
    if (!src) continue;
    const fig = el("figure", "idea-figure");
    const frame = el("div", "idea-img");
    const img = el("img");
    img.src = src;
    img.alt = sample.alt || "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => frame.classList.add("is-broken"));
    frame.appendChild(img);
    const badge = el("span", "badge " + (sample.kind === "real" ? "badge-real" : "badge-example"),
      sample.kind === "real" ? "Warren’s work" : "Example image");
    frame.appendChild(badge);
    fig.appendChild(frame);
    fig.appendChild(el("figcaption", "card-credit", sample.caption || ""));
    figs.appendChild(fig);
  }
  body.appendChild(figs);

  const text = el("div", "idea-text");
  text.appendChild(el("h3", "subgroup-title", "How to do it"));
  const ol = el("ol", "steps");
  for (const s of (Array.isArray(g.steps) ? g.steps : [])) ol.appendChild(el("li", null, s));
  text.appendChild(ol);
  text.appendChild(el("h3", "subgroup-title", "Helpful links"));
  const ul = el("ul", "links");
  for (const l of (Array.isArray(g.links) ? g.links : [])) {
    if (!l) continue;
    const href = safeLink(l.url);
    if (!href) continue;
    const li = el("li");
    const a = el("a", null, l.label);
    a.href = href;
    if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
    li.appendChild(a);
    if (l.note) li.appendChild(el("span", "link-note", " " + l.note));
    ul.appendChild(li);
  }
  text.appendChild(ul);
  body.appendChild(text);

  d.appendChild(body);
  return d;
}

let teardown = null;

export function init(data) {
  const gifts = (data && Array.isArray(data.gifts) ? data.gifts : []).filter((g) => g && g.id);
  document.getElementById("lede").textContent = (data && data.intro) || "";
  const root = document.getElementById("gallery");
  root.textContent = "";
  const ideas = gifts.map((g, i) => buildIdea(g, i));
  ideas.forEach((n) => root.appendChild(n));

  // Jump menu: picks an idea, opens it and scrolls to it.
  const select = document.getElementById("idea-jump");
  select.textContent = "";
  const first = el("option", null, "Choose an idea…");
  first.value = "";
  select.appendChild(first);
  gifts.forEach((g, i) => {
    const o = el("option", null, `${i + 1}. ${g.title}`);
    o.value = `idea-${g.id}`;
    select.appendChild(o);
  });
  document.getElementById("jump").hidden = false;

  const barH = () => (document.querySelector(".bar")?.getBoundingClientRect().height || 62);
  const stickyNavH = () => (window.matchMedia("(max-width: 900px)").matches
    ? (document.getElementById("section-nav")?.getBoundingClientRect().height || 0) : 0);

  let ignoreSpyUntil = 0;
  const links = new Map();
  const setActive = (id) => {
    for (const [lid, a] of links) {
      const on = lid === id;
      a.classList.toggle("is-active", on);
      if (on) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
    }
    if (select.value !== (id || "")) select.value = id || "";
  };

  function openIdea(id, { push = true } = {}) {
    const target = document.getElementById(id);
    if (!target) return;
    target.open = true;
    ignoreSpyUntil = Date.now() + 1200;
    setActive(id);
    if (push) history.replaceState(null, "", `#${id}`);
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  select.addEventListener("change", () => { if (select.value) openIdea(select.value); });
  document.getElementById("expand-all").addEventListener("click", () => ideas.forEach((n) => { n.open = true; }));
  document.getElementById("collapse-all").addEventListener("click", () => ideas.forEach((n) => { n.open = false; }));

  // Section navigator (same pattern as /CAD).
  const nav = document.getElementById("section-nav");
  const list = document.getElementById("section-nav-list");
  const toggle = document.getElementById("section-nav-toggle");
  list.textContent = "";
  gifts.forEach((g, i) => {
    const li = el("li");
    const a = el("a", null, g.title);
    a.href = `#idea-${g.id}`;
    a.appendChild(el("span", "section-nav-count", pad(i + 1)));
    li.appendChild(a);
    list.appendChild(li);
    links.set(`idea-${g.id}`, a);
  });
  nav.hidden = false;

  const setNavOpen = (open) => {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  };
  list.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (!a) return;
    e.preventDefault();
    setNavOpen(false);
    openIdea(decodeURIComponent(a.getAttribute("href").slice(1)));
  });
  toggle.addEventListener("click", (e) => { e.preventDefault(); setNavOpen(!nav.classList.contains("is-open")); });
  document.addEventListener("pointerdown", (e) => { if (nav.classList.contains("is-open") && !nav.contains(e.target)) setNavOpen(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setNavOpen(false); });
  window.addEventListener("resize", () => { if (!window.matchMedia("(max-width: 900px)").matches) setNavOpen(false); });

  // Scroll spy.
  const spy = () => {
    if (Date.now() < ignoreSpyUntil) return;
    const line = barH() + stickyNavH() + 24;
    let best = null;
    for (const n of ideas) {
      const r = n.getBoundingClientRect();
      if (r.top <= line) best = n.id;
    }
    setActive(best);
  };
  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; spy(); });
  }, { passive: true });

  // Deep link: /gifts/#idea-statue opens that idea.
  const applyHash = () => {
    let raw = location.hash.replace(/^#/, "");
    try { raw = decodeURIComponent(raw); } catch {}
    if (raw && document.getElementById(raw)?.classList.contains("idea")) openIdea(raw, { push: false });
  };
  window.addEventListener("hashchange", applyHash);
  applyHash();
}
