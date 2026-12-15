const MAX_RECIPES = 500; // was 60: anything past the 60th recipe was silently dropped on save
const MAX_DATA_URL = 400000;

export const CHAPTERS = [
  { id: "breakfast", name: "Breakfast" },
  { id: "appetizers", name: "Appetizers & Snacks" },
  { id: "soups", name: "Soups & Salads" },
  { id: "pasta", name: "Pasta" },
  { id: "chicken", name: "Chicken" },
  { id: "beef", name: "Beef & Pork" },
  { id: "seafood", name: "Seafood" },
  { id: "vegetarian", name: "Vegetarian" },
  { id: "sides", name: "Sides" },
  { id: "desserts", name: "Desserts" },
  { id: "drinks", name: "Drinks" },
  { id: "microwave", name: "Microwave Meals" }
];

const CHAPTER_IDS = new Set(CHAPTERS.map((chapter) => chapter.id));
const HEATS = new Set(["microwave", "stovetop", "oven"]);

export function recipeText(item) {
  const source = item && typeof item === "object" ? item : {};
  const ingredients = Array.isArray(source.ingredients) ? source.ingredients : [];
  const steps = Array.isArray(source.steps) ? source.steps : [];
  return [source.title, source.summary, source.cuisine, source.notes]
    .concat(ingredients.map((entry) => entry && (entry.name || entry.item)))
    .concat(steps.map((step) => typeof step === "string" ? step : step && step.text))
    .join(" ")
    .toLowerCase();
}

export function inferHeat(item) {
  if (item && HEATS.has(item.heat)) return item.heat;
  const text = recipeText(item);
  if (/microwave/.test(text)) return "microwave";
  if (/\boven\b|\bbake|\broast|\bbroil/.test(text)) return "oven";
  return "stovetop";
}

/* Food words win over the appliance, so microwave chicken stays in Chicken
   and the page still says Microwave. Microwave Meals is the leftover pile. */
export function assignChapter(item) {
  if (item && CHAPTER_IDS.has(item.chapter)) return item.chapter;
  const text = recipeText(item);
  const rules = [
    ["drinks", /cocktail|smoothie|lemonade|mocktail|\btea\b|coffee|latte|\bjuice\b|beverage|\bdrink/],
    ["breakfast", /breakfast|pancake|waffle|oatmeal|granola|french toast|\begg|omelet|omelette|yogurt|cereal/],
    ["desserts", /\bcakes?\b|cookie|brownie|\bpie\b|pudding|ice cream|dessert|cupcake|cheesecake|frosting|chocolate chip/],
    ["appetizers", /appetizer|\bsnack|popcorn|\bdip\b|nacho|bruschetta|hummus|\bwings?\b|finger food|spring roll/],
    ["soups", /soup|stew|\bchili\b|salad|chowder|broth|bisque/],
    ["pasta", /pasta|spaghetti|noodle|lasagna|penne|fettuccine|macaroni|ravioli|ramen|linguine/],
    ["seafood", /fish|shrimp|salmon|tuna|\bcrab\b|\bcod\b|scallop|mussel|seafood|prawn|lobster|tilapia/],
    ["chicken", /chicken|turkey|poultry/],
    ["beef", /beef|pork|steak|lamb|\bham\b|sausage|bacon|burger|meatball|brisket/],
    ["vegetarian", /vegetarian|vegan|tofu|tempeh|chickpea|lentil/]
  ];
  for (const [id, pattern] of rules) {
    if (pattern.test(text)) return id;
  }
  if (inferHeat(item) === "microwave" || /microwave/.test(text)) return "microwave";
  if (/potato|\brice\b|bread|biscuit|roasted vegetable|\bside\b/.test(text)) return "sides";
  if (!/chicken|turkey|beef|pork|steak|lamb|fish|shrimp|salmon|bacon|sausage/.test(text)) return "vegetarian";
  return "sides";
}

function sanitizeTags(value) {
  const list = Array.isArray(value) ? value : [];
  const tags = [];
  const seen = new Set();
  for (const item of list) {
    const tag = clip(item, 32).toLowerCase();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
    if (tags.length >= 12) break;
  }
  return tags;
}

function sanitizeStep(step) {
  if (typeof step === "string") {
    const text = clip(step, 500);
    return text || null;
  }
  if (!step || typeof step !== "object") return null;
  const text = clip(step.text || step.step, 500);
  if (!text) return null;
  const image = sanitizeImage(step.image);
  return image ? { text, image } : text;
}

function clip(value, max) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanId(value, fallback) {
  const id = clip(value, 40).replace(/[^a-zA-Z0-9_-]/g, "");
  return id || fallback;
}

export function sanitizeImage(image) {
  if (!image || typeof image !== "object") return null;
  const url = typeof image.url === "string" ? image.url.trim() : "";
  if (!url) return null;
  const dataOk = /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i.test(url) && url.length <= MAX_DATA_URL;
  const httpsOk = /^https:\/\/\S+$/.test(url) && url.length <= 2000 && !/^https:\/\/\S+\s/.test(url);
  if (!dataOk && !httpsOk) return null;
  const page = typeof image.page === "string" && /^https:\/\/\S+$/.test(image.page.trim()) ? clip(image.page, 400) : "";
  const out = {
    source: clip(image.source, 40) || (dataOk ? "upload" : "url"),
    url,
    credit: clip(image.credit, 120),
    license: clip(image.license, 80),
    page
  };
  const focus = cleanFocus(image.focus);
  if (focus) out.focus = focus;
  if (image.focusTried === true) out.focusTried = true;
  return out;
}

/* Where the food sits in the photo, as fractions of its width and height. */
export function cleanFocus(focus) {
  if (!focus || typeof focus !== "object") return null;
  const nums = [focus.x, focus.y, focus.w, focus.h].map(Number);
  if (!nums.every(Number.isFinite)) return null;
  let [x, y, w, h] = nums;
  if (w <= 0 || h <= 0) return null;
  x = Math.max(0, Math.min(1, x));
  y = Math.max(0, Math.min(1, y));
  w = Math.max(0, Math.min(1 - x, w));
  h = Math.max(0, Math.min(1 - y, h));
  if (w < 0.01 || h < 0.01) return null;
  const r = (n) => Math.round(n * 1000) / 1000;
  return { x: r(x), y: r(y), w: r(w), h: r(h) };
}

export function sanitizeRecipe(item, index) {
  if (!item || typeof item !== "object") return null;
  const title = clip(item.title, 120);
  if (!title) return null;
  const ingredients = (Array.isArray(item.ingredients) ? item.ingredients : []).slice(0, 40).map((entry) => ({
    name: clip(entry && (entry.name || entry.item), 80),
    amount: clip(entry && (entry.amount || entry.qty), 80)
  })).filter((entry) => entry.name);
  const steps = (Array.isArray(item.steps) ? item.steps : []).slice(0, 24).map(sanitizeStep).filter(Boolean);
  if (!ingredients.length && !steps.length) return null;
  const minutes = Number(item.minutes);
  const servings = Number(item.servings);
  const createdAt = Number(item.createdAt);
  const out = {
    id: cleanId(item.id, "r" + (index + 1)),
    title,
    summary: clip(item.summary, 400),
    cuisine: clip(item.cuisine, 80),
    minutes: Number.isFinite(minutes) && minutes > 0 ? Math.min(600, Math.round(minutes)) : null,
    servings: Number.isFinite(servings) && servings > 0 ? Math.min(24, Math.round(servings)) : null,
    minutesEstimated: item.minutesEstimated === true,
    servingsEstimated: item.servingsEstimated === true,
    partsNote: clip(item.partsNote, 240),
    partsError: clip(item.partsError, 240),
    partsFilled: item.partsFilled === "ingredients" || item.partsFilled === "steps" || item.partsFilled === "both" ? item.partsFilled : "",
    notes: clip(item.notes, 600),
    taste: clip(item.taste, 240),
    contents: clip(item.contents, 400),
    tags: sanitizeTags(item.tags),
    heat: inferHeat(item),
    chapter: assignChapter(item),
    ingredients,
    steps,
    image: sanitizeImage(item.image),
    source: item.source === "ai" ? "ai" : "user",
    createdAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : Date.now()
  };
  const editedAt = Number(item.updatedAt);
  if (item.imageRemoved === true && !out.image) out.imageRemoved = true;
  if (Number.isFinite(editedAt) && editedAt > 0) out.updatedAt = Math.min(editedAt, Date.now() + 5 * 60 * 1000);
  return out;
}

/* A photo read is either a transcription (kind "card") or an inference (kind "dish"). */
export function photoRecipe(input) {
  const source = input && typeof input === "object" ? input : {};
  const body = source.recipe && typeof source.recipe === "object" ? { ...source.recipe } : { ...source };
  const kind = source.kind === "card" || body.kind === "card" ? "card" : "dish";
  delete body.kind;
  delete body.recipe;
  const recipe = sanitizeRecipe({ ...body, source: "ai" }, 0);
  if (!recipe) return null;
  return { kind, guess: kind !== "card", recipe };
}

export function sanitizeBook(input) {
  const now = Date.now();
  const source = input && typeof input === "object" ? input : {};
  let updatedAt = Number(source.updatedAt);
  if (!Number.isFinite(updatedAt) || updatedAt < 0) updatedAt = now;
  if (updatedAt > now + 5 * 60 * 1000) updatedAt = now;
  const list = Array.isArray(source.recipes) ? source.recipes : [];
  const recipes = [];
  const seen = new Set();
  for (let i = 0; i < list.length && recipes.length < MAX_RECIPES; i++) {
    const recipe = sanitizeRecipe(list[i], i);
    if (!recipe || seen.has(recipe.id)) continue;
    seen.add(recipe.id);
    recipes.push(recipe);
  }
  const book = { updatedAt, recipes };
  const order = cleanOrder(source.order);
  if (order) book.order = order;
  return book;
}

function cleanOrder(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.ids)) return null;
  const at = Number(value.at);
  const ids = [];
  for (const id of value.ids.slice(0, 2000)) {
    const clean = cleanId(id, "");
    if (clean && !ids.includes(clean)) ids.push(clean);
  }
  return { at: Number.isFinite(at) && at > 0 ? at : 0, ids };
}

export function sanitizeTombstones(list) {
  const out = {};
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== "object") continue;
    const id = cleanId(item.id, "");
    const at = Number(item.deletedAt);
    if (!id || !Number.isFinite(at) || at <= 0) continue;
    if (!out[id] || at > out[id]) out[id] = at;
  }
  return out;
}

/* Merge two copies of the book without dropping recipes.
   - Each recipe carries updatedAt (when it was last changed). The newer copy wins.
   - A recipe only on one side is kept.
   - A delete leaves a tombstone {id, deletedAt}. A recipe stays deleted only while
     its updatedAt is not newer than the tombstone, so an edit made after a delete
     on another device brings it back instead of losing the edit.
   - Legacy recipes (saved before per-recipe times) use legacyAt, the book's save time.
   - Ties keep the stored copy, except that a stored copy missing its photo takes the
     other copy's photo. */
export function mergeBooks(stored, incoming, opts) {
  const options = opts || {};
  const a = stored && typeof stored === "object" ? stored : {};
  const b = incoming && typeof incoming === "object" ? incoming : {};
  const aLegacy = Number(a.legacyAt) || Number(a.updatedAt) || 0;
  const bLegacy = Number(b.legacyAt) || Number(b.updatedAt) || 0;
  const stamp = (recipe, legacy) => Number(recipe.updatedAt) > 0 ? Number(recipe.updatedAt) : legacy;
  const tombs = {};
  for (const src of [sanitizeTombstones(a.deleted), sanitizeTombstones(b.deleted)]) {
    for (const [id, at] of Object.entries(src)) if (!tombs[id] || at > tombs[id]) tombs[id] = at;
  }
  const byId = new Map();
  const orderSeen = [];
  for (const recipe of Array.isArray(a.recipes) ? a.recipes : []) {
    if (!recipe || !recipe.id) continue;
    byId.set(recipe.id, { recipe, at: stamp(recipe, aLegacy), side: "a" });
    orderSeen.push(recipe.id);
  }
  for (const recipe of Array.isArray(b.recipes) ? b.recipes : []) {
    if (!recipe || !recipe.id) continue;
    const at = stamp(recipe, bLegacy);
    const have = byId.get(recipe.id);
    if (!have) {
      byId.set(recipe.id, { recipe, at, side: "b" });
      orderSeen.push(recipe.id);
      continue;
    }
    if (at > have.at) byId.set(recipe.id, { recipe: withPhoto(recipe, have.recipe), at, side: "b" });
    else if (at === have.at && !have.recipe.image && recipe.image) have.recipe = { ...have.recipe, image: recipe.image };
  }
  const live = new Map();
  for (const [id, entry] of byId) {
    if (tombs[id] && tombs[id] >= entry.at) continue;
    live.set(id, entry);
  }
  // Order: the newest explicit order wins; anything it does not name keeps its place after.
  const aOrder = cleanOrder(a.order);
  const bOrder = cleanOrder(b.order);
  let chosen = null;
  if (aOrder && bOrder) chosen = bOrder.at > aOrder.at ? bOrder : aOrder;
  else chosen = aOrder || bOrder;
  const ids = [];
  if (chosen) for (const id of chosen.ids) if (live.has(id) && !ids.includes(id)) ids.push(id);
  for (const id of orderSeen) if (live.has(id) && !ids.includes(id)) ids.push(id);
  const recipes = ids.map((id) => {
    const entry = live.get(id);
    return { ...entry.recipe, updatedAt: entry.at };
  });
  const deleted = Object.entries(tombs)
    .filter(([id]) => !live.has(id))
    .map(([id, deletedAt]) => ({ id, deletedAt }));
  const out = { updatedAt: Math.max(Number(a.updatedAt) || 0, Number(b.updatedAt) || 0, options.now || 0), recipes, deleted };
  if (chosen) out.order = chosen;
  return out;
}

function withPhoto(winner, loser) {
  if (winner.image || winner.imageRemoved === true || !loser || !loser.image) return winner;
  return { ...winner, image: loser.image };
}

/* Data-URL photos are stored beside the index so one recipe image cannot
   blow the KV value limit. https URLs stay on the recipe. */
function parkImage(images, key, image) {
  if (!image || typeof image.url !== "string" || !image.url.startsWith("data:")) return image;
  images[key] = image.url;
  return { ...image, url: "", ref: key };
}

function restoreImage(image, map) {
  if (!image || !image.ref) return image;
  const url = map[image.ref] || "";
  const next = { ...image, url };
  delete next.ref;
  return next;
}

export function packBook(input) {
  const clean = sanitizeBook(input);
  const deleted = Object.entries(sanitizeTombstones(input && input.deleted)).map(([id, deletedAt]) => ({ id, deletedAt }));
  const images = {};
  const recipes = clean.recipes.map((recipe) => {
    const steps = recipe.steps.map((step, index) => {
      if (!step || typeof step === "string" || !step.image) return step;
      return { ...step, image: parkImage(images, recipe.id + ":s" + index, step.image) };
    });
    return { ...recipe, steps, image: parkImage(images, recipe.id, recipe.image) };
  });
  return {
    index: { updatedAt: clean.updatedAt, recipes, deleted, order: clean.order || null, imgRefs: Object.keys(images) },
    images
  };
}

export function unpackBook(index, imageMap) {
  const stored = index && typeof index === "object" ? index : {};
  const map = imageMap || {};
  const recipes = (Array.isArray(stored.recipes) ? stored.recipes : []).map((recipe) => {
    if (!recipe) return recipe;
    const steps = Array.isArray(recipe.steps) ? recipe.steps.map((step) => {
      if (!step || typeof step === "string" || !step.image) return step;
      return { ...step, image: restoreImage(step.image, map) };
    }) : recipe.steps;
    return { ...recipe, steps, image: restoreImage(recipe.image, map) };
  });
  const book = sanitizeBook({ updatedAt: stored.updatedAt, recipes, order: stored.order });
  book.deleted = Object.entries(sanitizeTombstones(stored.deleted)).map(([id, deletedAt]) => ({ id, deletedAt }));
  return book;
}

/* Copies of one recipe compare equal when only sync bookkeeping differs. */
export function recipeFingerprint(recipe) {
  if (!recipe || typeof recipe !== "object") return "";
  const copy = { ...recipe };
  delete copy.updatedAt;
  delete copy.filling;
  delete copy.summaryError;
  const stable = (value) => {
    if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
    if (value && typeof value === "object") {
      return "{" + Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + stable(value[k])).join(",") + "}";
    }
    return JSON.stringify(value === undefined ? null : value);
  };
  return stable(copy);
}
