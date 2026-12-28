import { allowedOrigin, guard, json as libJson } from "../../lib/http.js";

function json(data, status, origin) {
  const res = libJson(data, status, origin);
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}

function plainObject(input) {
  return !!input && typeof input === "object" && !Array.isArray(input);
}
import { asRecipeDrafts, extractJson } from "../../lib/jsontext.js";
import { mergeBooks, sanitizeBook, sanitizeRecipe, sanitizeTombstones, packBook, photoRecipe, recipeFingerprint, unpackBook } from "../../lib/recipesbook.js";
import { applyModelFill, completeLocally, normalizeDraft, sectionGaps } from "../../lib/recipeparts.js";
import { assignFrames, fetchVideo } from "./video.js";
import { complete as completeTrip } from "./travel.js";

const TEXT_MODELS = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.2-3b-instruct"];
const VISION_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const hits = [];
const photoHits = [];
const videoHits = [];
const summarizeHits = [];
const completeHits = [];
const travelHits = [];
const scanHits = [];
const recipePhotoHits = [];
const transcribeHits = [];
const spokenHits = [];

function limited(list, max) {
  const log = list || hits;
  const now = Date.now();
  while (log.length && now - log[0] > 60 * 60 * 1000) log.shift();
  if (log.length >= (max || 12)) return true;
  log.push(now);
  return false;
}

function heatName(heat) {
  if (heat === "microwave") return "microwave";
  if (heat === "oven") return "oven";
  return "stovetop";
}

function systemPrompt(mode, heat) {
  const appliance = heatName(heat);
  const shared = [
    "You write home-cooking recipes as JSON only. No markdown.",
    "Return {\"recipes\":[...]} with 3 recipes.",
    "Each recipe has title, summary, cuisine, minutes, servings, tastes (array of short words), image_query, ingredients, steps, notes, heat.",
    "ingredients is an array of {name, amount, from_list}. amount is an exact quantity such as \"200 g\" or \"2 tbsp\", never \"to taste\" or \"some\" for a listed ingredient.",
    "steps is an array of short imperative sentences.",
    "Every recipe must include both ingredients and steps. If the note is only a method, infer the ingredients. If it is only ingredients, write the steps. When you estimate an amount, servings, or time, say that it is estimated.",
    "notes is one short cook's note, or an empty string.",
    "Cook every recipe with a " + appliance + ". Every step must use that appliance. Do not switch to a different one.",
    "Set heat to \"" + appliance + "\" on each recipe."
  ];
  if (mode === "describe") {
    shared.push("The person described a meal by taste, texture, or cuisine. Invent fitting recipes. from_list is false.");
  } else {
    shared.push("The person listed ingredients they have. Every recipe must use those ingredients and give an exact amount for each one, with from_list true.");
    shared.push("You may add pantry staples (salt, oil, water) with from_list false and an exact amount.");
  }
  return shared.join(" ");
}

async function complete(env, mode, text, heat) {
  let last = "Workers AI did not answer.";
  const appliance = heatName(heat);
  for (const model of [...TEXT_MODELS, ...TEXT_MODELS]) {
    try {
      const result = await env.AI.run(model, {
        messages: [
          { role: "system", content: systemPrompt(mode, appliance) },
          { role: "user", content: text.slice(0, 1500) + "\nCooking method: " + appliance + "." }
        ],
        max_tokens: 1600,
        temperature: 0.4
      });
      const reply = result.response || result.result || result.text || "";
      const drafts = asRecipeDrafts(extractJson(reply));
      const recipes = [];
      for (const draft of drafts) {
        const finished = await finishRecipe(env, draft);
        if (!sectionGaps(finished).ingredients && !sectionGaps(finished).steps) recipes.push(finished);
      }
      if (recipes.length) return recipes;
      last = "The model returned no usable recipes.";
    } catch (err) {
      last = err.message || last;
    }
  }
  throw new Error(last);
}

async function mealDb(title) {
  const url = "https://www.themealdb.com/api/json/v1/1/search.php?s=" + encodeURIComponent(title);
  const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "wd-recipes/1.0" } });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  const meal = (data.meals || [])[0];
  if (!meal || typeof meal.strMealThumb !== "string" || !meal.strMealThumb.startsWith("https://")) return null;
  return {
    source: "themealdb",
    url: meal.strMealThumb,
    credit: "TheMealDB",
    license: "TheMealDB",
    page: "https://www.themealdb.com/meal/" + meal.idMeal
  };
}

async function openverse(query) {
  const url = "https://api.openverse.org/v1/images/?page_size=5&q=" + encodeURIComponent(query + " food");
  const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "wd-recipes/1.0 (https://warrendaisey.com)" } });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  const hit = (data.results || []).find((item) => typeof item.url === "string" && item.url.startsWith("https://"));
  if (!hit) return null;
  return {
    source: "openverse",
    url: hit.url,
    credit: hit.creator || hit.source || "Openverse",
    license: hit.license || "",
    page: hit.foreign_landing_url || hit.url
  };
}

async function commons(query) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: query + " food",
    gsrnamespace: "6",
    gsrlimit: "4",
    prop: "imageinfo",
    iiprop: "url|mime",
    iiurlwidth: "900",
    origin: "*"
  });
  const res = await fetch("https://commons.wikimedia.org/w/api.php?" + params.toString(), {
    headers: { "User-Agent": "wd-recipes/1.0 (https://warrendaisey.com)" }
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  const pages = Object.values(data.query?.pages || {});
  for (const page of pages) {
    const info = page.imageinfo && page.imageinfo[0];
    const url = info?.thumburl || info?.url;
    if (typeof url === "string" && url.startsWith("https://") && /jpe?g|png|webp/i.test(info.mime || url)) {
      return {
        source: "wikimedia",
        url,
        credit: "Wikimedia Commons",
        license: "see page",
        page: info.descriptionurl || url
      };
    }
  }
  return null;
}

async function photo(query, title) {
  try {
    return await mealDb(title) || await openverse(query || title) || await commons(query || title);
  } catch (err) {
    return null;
  }
}

async function drawn(env, title) {
  const result = await env.AI.run(IMAGE_MODEL, {
    prompt: "Realistic food photograph of " + title + ", natural light, on a table, no text, no watermark",
    steps: 4
  });
  if (result && typeof result.image === "string" && result.image) {
    return result.image.startsWith("data:") ? result.image : "data:image/jpeg;base64," + result.image;
  }
  let bytes = result;
  if (result instanceof ReadableStream) bytes = new Uint8Array(await new Response(result).arrayBuffer());
  else if (result instanceof ArrayBuffer) bytes = new Uint8Array(result);
  if (!(bytes instanceof Uint8Array) || !bytes.length) return "";
  let binary = "";
  for (let i = 0; i < bytes.length; i += 4096) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 4096));
  }
  return "data:image/jpeg;base64," + btoa(binary);
}

async function readBook(env) {
  const index = await env.RECIPES.get("book:index", "json");
  const refs = index && Array.isArray(index.imgRefs) ? index.imgRefs : [];
  const imageMap = {};
  await Promise.all(refs.map(async (ref) => {
    imageMap[ref] = (await env.RECIPES.get("book:img:" + ref)) || "";
  }));
  return unpackBook(index, imageMap);
}

async function imageHash(url) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url));
  return [...new Uint8Array(digest).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* Book sync, version 2. Every save is merged into the stored book recipe by
   recipe (see mergeBooks), so a device can never overwrite recipes it does not
   hold. When a merge removes or replaces a stored recipe, the book as it was
   is kept as book:bak:<n> (the last 10), so an older copy can be recovered. */
async function keepBackup(env, prev) {
  if (!prev) return;
  try {
    const n = Number(await env.RECIPES.get("book:bak:n")) || 0;
    const next = n + 1;
    await env.RECIPES.put("book:bak:" + (next % 10), JSON.stringify({ savedAt: Date.now(), index: prev }));
    await env.RECIPES.put("book:bak:n", String(next));
  } catch (err) { /* a missed backup never blocks a save */ }
}

function fingerprints(book) {
  const map = {};
  for (const recipe of (book && book.recipes) || []) map[recipe.id] = recipeFingerprint(recipe);
  return map;
}

function tombMap(book) {
  const map = {};
  for (const item of (book && book.deleted) || []) if (item && item.id) map[item.id] = Number(item.deletedAt) || 0;
  return map;
}

function bookView(book) {
  return { ...book, deleted: book.deleted || [], order: book.order || null, v: 2 };
}

/* input.base (new app): { recipes: {id: updatedAt}, deleted: {id: deletedAt} },
   what this device last received from the server.
   input.prints (new app): {id: fingerprint} of each recipe as last received.
   An older app sends neither: then a recipe missing from its copy is never a
   delete, and a recipe identical to the stored one is never an edit. */
export async function syncBook(env, input) {
  const storedIndex = await env.RECIPES.get("book:index", "json");
  const stored = await readBook(env);
  const incoming = sanitizeBook(input);
  const rawById = new Map();
  (Array.isArray(input.recipes) ? input.recipes : []).forEach((item, i) => {
    const clean = sanitizeRecipe(item, i);
    if (clean && !rawById.has(clean.id)) rawById.set(clean.id, item);
  });
  const base = input.base && typeof input.base === "object" ? input.base : null;
  const prints = input.prints && typeof input.prints === "object" ? input.prints : null;
  const storedPrints = fingerprints(stored);
  const storedById = new Map(stored.recipes.map((r) => [r.id, r]));
  const storedTombs = tombMap(stored);
  const bookAt = Number(input.updatedAt) || 0;
  const now = Date.now();

  const recipes = incoming.recipes.map((recipe) => {
    if (Number(recipe.updatedAt) > 0) return recipe;
    const known = storedById.has(recipe.id);
    const same = known && storedPrints[recipe.id] === recipeFingerprint(recipe);
    const storedAt = known ? Number(storedById.get(recipe.id).updatedAt) || 1 : 0;
    if (prints && typeof prints[recipe.id] === "string") {
      // Saved by the new app before it had per-recipe times.
      if (prints[recipe.id] === recipeFingerprint(recipe) && known) return { ...recipe, updatedAt: storedAt };
      return { ...recipe, updatedAt: now };
    }
    if (same) return { ...recipe, updatedAt: storedAt };
    if (known) return { ...recipe, updatedAt: Math.max(bookAt, storedAt + 1) };
    if (storedTombs[recipe.id]) return { ...recipe, updatedAt: 1 };
    return { ...recipe, updatedAt: Math.max(bookAt, Number(recipe.createdAt) || 0) || now };
  }).map((recipe) => {
    // A device whose browser dropped a photo (storage full) must not erase the stored photo.
    const raw = rawById.get(recipe.id) || {};
    const have = storedById.get(recipe.id);
    if (!recipe.image && raw.imageRemoved !== true && have && have.image) return { ...recipe, image: have.image };
    return recipe;
  });

  const deleted = Object.entries(sanitizeTombstones(input.deleted)).map(([id, deletedAt]) => ({ id, deletedAt }));
  const deletedIds = new Set(deleted.map((d) => d.id));
  const incomingIds = new Set(recipes.map((r) => r.id));
  if (base && base.recipes && typeof base.recipes === "object") {
    for (const id of Object.keys(base.recipes)) {
      if (incomingIds.has(id) || deletedIds.has(id)) continue;
      deleted.push({ id, deletedAt: now });
    }
  }

  const merged = mergeBooks(
    { ...stored, legacyAt: Number(stored.updatedAt) || 0 },
    { ...incoming, recipes, deleted, legacyAt: bookAt },
    { now }
  );
  const shape = (book) => JSON.stringify({ r: book.recipes, d: book.deleted || [], o: book.order || null });
  if (shape(stored) !== shape(merged)) {
    const changedStored = stored.recipes.some((r) => {
      const next = merged.recipes.find((m) => m.id === r.id);
      return !next || recipeFingerprint(next) !== recipeFingerprint(r);
    });
    if (changedStored) await keepBackup(env, storedIndex);
    const saved = await writeBook(env, { ...merged, updatedAt: now });
    return bookView({ ...saved, deleted: merged.deleted || [], order: merged.order || null });
  }
  return bookView(stored);
}

/* One Durable Object holds the sync in line, so two devices saving at the same
   moment are merged one after the other instead of one overwriting the other. */
export class BookStore {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.chain = Promise.resolve();
  }
  fetch(request) {
    const run = this.chain.then(() => this.handle(request));
    this.chain = run.catch(() => {});
    return run;
  }
  async handle(request) {
    if (request.method === "GET") {
      try {
        return Response.json(bookView(await readBook(this.env)));
      } catch (err) {
        return Response.json({ error: "Couldn’t open the cookbook." }, { status: 502 });
      }
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Send the cookbook as JSON." }, { status: 400 });
    try {
      return Response.json(await syncBook(this.env, body));
    } catch (err) {
      if (/limit|429|too many/i.test(String(err && err.message || ""))) return Response.json({ error: "Sync is busy. Try again in a few minutes." }, { status: 503 });
      return Response.json({ error: "Couldn’t save the cookbook." }, { status: 502 });
    }
  }
}

async function viaBook(env, request, origin) {
  if (!env.BOOK) return null;
  const stub = env.BOOK.get(env.BOOK.idFromName("cookbook"));
  const res = await stub.fetch(request);
  const data = await res.json().catch(() => ({}));
  return json(data, res.status, origin);
}

/* KV allows a limited number of writes a day. Only photos that are new or
   changed are written; an unchanged photo keeps its stored copy. */
export async function writeBook(env, input) {
  const packed = packBook(input);
  const prev = await env.RECIPES.get("book:index", "json");
  const previousRefs = new Set(prev && Array.isArray(prev.imgRefs) ? prev.imgRefs : []);
  const previousHash = prev && prev.imgHash && typeof prev.imgHash === "object" ? prev.imgHash : {};
  const hashes = {};
  const writes = [];
  for (const [id, url] of Object.entries(packed.images)) {
    const hash = await imageHash(url);
    hashes[id] = hash;
    if (previousRefs.has(id) && previousHash[id] === hash) continue;
    writes.push(env.RECIPES.put("book:img:" + id, url));
  }
  await Promise.all(writes);
  packed.index.imgHash = hashes;
  await env.RECIPES.put("book:index", JSON.stringify(packed.index));
  const keep = new Set(packed.index.imgRefs);
  await Promise.all([...previousRefs].filter((ref) => !keep.has(ref)).map((ref) => env.RECIPES.delete("book:img:" + ref)));
  return unpackBook(packed.index, packed.images);
}

/* Meta's vision model answers 403 until the account sends prompt "agree" once.
   The message tells Warren to allow the license. Accept it here and retry. */
export function modelNeedsAgreement(value) {
  const text = agreementText(value);
  return /model agreement|submit the prompt|prompt\s*['"‘’]agree['"‘’]/i.test(text);
}

function agreementText(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  const parts = [];
  if (value.message) parts.push(String(value.message));
  if (typeof value.error === "string") parts.push(value.error);
  else if (value.error && value.error.message) parts.push(String(value.error.message));
  if (Array.isArray(value.errors)) {
    for (const item of value.errors) if (item && item.message) parts.push(String(item.message));
  }
  if (value.cause && value.cause.message) parts.push(String(value.cause.message));
  return parts.join(" ");
}

export async function withAgreement(run, model, payload) {
  const first = await attempt(run, model, payload);
  if (!first.agree) return first.value;
  await run(model, { prompt: "agree" });
  const second = await attempt(run, model, payload);
  if (second.agree) {
    const error = new Error("Photo reading needs a one-time model approval. Try the photo once more.");
    error.status = 503;
    throw error;
  }
  return second.value;
}

async function attempt(run, model, payload) {
  try {
    const value = await run(model, payload);
    if (modelNeedsAgreement(value)) return { agree: true };
    return { agree: false, value };
  } catch (err) {
    if (modelNeedsAgreement(err)) return { agree: true };
    throw err;
  }
}

/* Workers AI answers in a few shapes: {response:"text"}, {response:{...}} in JSON mode,
   or an OpenAI-style {choices:[{message:{content}}]}. Always hand back one string. */
export function aiText(result) {
  if (!result) return "";
  if (typeof result === "string") return result;
  const response = result.response;
  if (typeof response === "string" && response.trim()) return response;
  if (response && typeof response === "object") return JSON.stringify(response);
  const choice = Array.isArray(result.choices) ? result.choices[0] : null;
  if (choice && choice.message && typeof choice.message.content === "string" && choice.message.content.trim()) return choice.message.content;
  if (choice && typeof choice.text === "string") return choice.text;
  if (typeof result.description === "string") return result.description;
  if (typeof result.result === "string") return result.result;
  if (result.result && typeof result.result === "object") return aiText(result.result);
  return "";
}

const STRUCT_MODELS = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];
const CHAPTER_IDS = ["breakfast", "appetizers", "soups", "pasta", "chicken", "beef", "seafood", "vegetarian", "sides", "desserts", "drinks", "microwave"];

const VISION_ASK = {
  classify: "Is there a written or printed recipe (an ingredients list or cooking steps) in this image? Answer with one word: YES or NO.",
  transcribe: "Transcribe the recipe written in this image as plain text. Give the title, then the ingredients with their amounts exactly as written, one per line, then the steps in order. Do not add anything that is not written.",
  dish: "What dish is this? Give a short title for it, then list the main ingredients you can see or would expect in it, one per line."
};

/* The vision model answers in prose and ignores "JSON only", so it only reads
   the picture. A text model turns that reading into the recipe fields. */
async function visionAsk(env, dataUrl, text, maxTokens) {
  const run = env.AI.run.bind(env.AI);
  try {
    const result = await withAgreement(run, VISION_MODEL, {
      messages: [{ role: "user", content: [{ type: "text", text }, { type: "image_url", image_url: { url: dataUrl } }] }],
      max_tokens: maxTokens
    });
    const out = aiText(result).trim();
    if (out) return out;
  } catch (err) {
    if (err.status === 503) throw err;
  }
  const bare = dataUrl.replace(/^data:image\/\w+;base64,/, "");
  const binary = atob(bare);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const result = await withAgreement(run, VISION_MODEL, { prompt: text, image: Array.from(bytes), max_tokens: maxTokens });
  return aiText(result).trim();
}

const RECIPE_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    notes: { type: "string" },
    heat: { type: "string", enum: ["microwave", "stovetop", "oven"] },
    chapter: { type: "string", enum: CHAPTER_IDS },
    ingredients: {
      type: "array",
      items: { type: "object", properties: { name: { type: "string" }, amount: { type: "string" } }, required: ["name", "amount"] }
    },
    steps: { type: "array", items: { type: "string" } }
  },
  required: ["title", "ingredients", "steps"]
};

function structurePrompt(kind, merge) {
  const shape = "Return one JSON object: {title, summary, notes, heat, chapter, ingredients:[{name, amount}], steps:[...]}. " +
    "heat is microwave, stovetop or oven. chapter is one of " + CHAPTER_IDS.join(", ") + ". steps are short sentences in order, without numbers.";
  if (merge) {
    return "These notes are consecutive pages of one recipe, in page order. A written page is the recipe itself. A dish photo only helps name the dish. " +
      "Combine them into one recipe. Keep ingredients and steps in the order they first appear. Do not repeat an ingredient or a step that is already included. " + shape;
  }
  if (kind === "spoken") {
    return "This is the speech transcript of a cooking video. Turn it into one home recipe as JSON. List every ingredient the cook names or uses, with the amount only if it is said (otherwise an empty amount). " +
      "Write the steps in the order the cook does them, as short sentences without numbers, and keep the cook's own wording where you can. Do not invent ingredients or steps that are not said or clearly shown. " +
      "Leave summary and notes as empty strings unless the cook gives a tip. " + shape;
  }
  if (kind === "card") {
    return "You copy a written recipe into JSON. Keep the title, the ingredients and amounts, and the steps exactly as written. " +
      "Never invent an ingredient, amount, step, serving size or time. Use an empty amount when an ingredient line has no leading quantity and keep the whole line as its name. " +
      "Leave summary and notes as empty strings unless the text itself contains a note. " + shape;
  }
  return "The text names a dish and its likely ingredients. Write one simple home recipe for it as JSON, using a sensible amount for every ingredient. " + shape;
}

function loosenCaption(text) {
  return String(text || "")
    .replace(/\s+(ingredients\s*:)/gi, "\n$1")
    .replace(/\s+(step[\s\u00a0]*\d+\s*[:.)-])/gi, "\n$1")
    .replace(/\s*•\s*/g, "\n");
}

export function parseRecipeText(text) {
  const lines = loosenCaption(text).split(/\r?\n/).map((line) => line.replace(/[*_#`]/g, "").trim()).filter(Boolean);
  let title = "";
  let mode = "";
  const ingredients = [];
  const steps = [];
  for (const line of lines) {
    const head = line.replace(/:$/, "");
    if (/^(?:recipe\s+)?title\s*:/i.test(line)) { title = line.replace(/^[^:]*:/, "").trim(); continue; }
    if (/^ingredients?$/i.test(head)) { mode = "ing"; continue; }
    if (/^(?:method|steps?|directions?|instructions?)$/i.test(head)) { mode = "step"; continue; }
    if (/^(?:summary|notes?|serves|servings|prep|cook)\b/i.test(line) && !mode) continue;
    if (!title && !mode) { title = line.replace(/^recipe\s+(?:for\s+)?/i, "").replace(/^["“]|["”]$/g, ""); continue; }
    const cleaned = line.replace(/^[-•*]\s*/, "").replace(/^\d+[.)]\s*/, "");
    if (!cleaned) continue;
    const stepLine = cleaned.match(/^step\s*\d+\s*[:.)-]\s*(.*)$/i);
    if (stepLine) {
      mode = "step";
      if (stepLine[1]) steps.push(stepLine[1]);
      continue;
    }
    const amount = cleaned.match(/^([\d./½¼¾]+(?:\s+\d+\/\d+)?(?:\s*(?:cups?|tbsp|tablespoons?|tsp|teaspoons?|g|kg|ml|l|oz|lb|pounds?|cloves?|pinch(?:es)?))?)\s+(?:of\s+)?([A-Za-z].+)$/);
    if (mode !== "step" && amount && /\d/.test(amount[1])) {
      ingredients.push({ amount: amount[1].trim(), name: amount[2].trim() });
      continue;
    }
    if (mode === "step") steps.push(cleaned);
    else if (mode === "ing") ingredients.push({ amount: "", name: cleaned });
  }
  return { title, ingredients, steps };
}

const FILL_PROMPT = [
  "You complete a home recipe that is missing ingredients or steps. JSON only, no markdown.",
  "Return {servings, minutes, ingredients:[{name, amount, estimated}], steps:[]}.",
  "Keep every ingredient and step that is already present. Do not drop or rewrite those.",
  "If ingredients are missing, list every ingredient the steps mention or imply. Use an empty amount when you cannot estimate a quantity. Set estimated true only on amounts you estimated.",
  "If steps are missing, write short imperative steps that use every ingredient.",
  "If servings or minutes are missing, give a reasonable home-cooking estimate."
].join(" ");

function readFill(value) {
  const parsed = extractJson(typeof value === "string" ? value : aiText(value));
  const item = parsed && parsed.recipe && typeof parsed.recipe === "object" ? parsed.recipe : parsed;
  return item && typeof item === "object" ? item : {};
}

async function askMissing(env, recipe) {
  let last = "The missing section didn’t come back.";
  const body = JSON.stringify({
    title: recipe.title,
    notes: recipe.notes,
    heat: recipe.heat,
    servings: recipe.servings,
    minutes: recipe.minutes,
    ingredients: recipe.ingredients,
    steps: recipe.steps
  });
  for (const model of TEXT_MODELS) {
    try {
      const result = await env.AI.run(model, {
        messages: [
          { role: "system", content: FILL_PROMPT },
          { role: "user", content: body }
        ],
        max_tokens: 900,
        temperature: 0.2
      });
      return readFill(result);
    } catch (err) {
      last = err.message || last;
    }
  }
  throw new Error(last);
}

/* After a model reply: if either list is empty, ask once more, then fall back
   to pulling ingredient words out of the steps or writing steps from the list. */
export async function finishRecipe(env, recipe, options) {
  const original = normalizeDraft(recipe);
  const rewrite = options && (options.rewrite === "ingredients" || options.rewrite === "steps" || options.rewrite === "both")
    ? options.rewrite
    : "";
  const draft = normalizeDraft(original);
  if (rewrite === "ingredients" || rewrite === "both") draft.ingredients = [];
  if (rewrite === "steps" || rewrite === "both") draft.steps = [];
  const gaps = sectionGaps(draft);
  if (!gaps.ingredients && !gaps.steps) return completeLocally(draft);
  if (env && env.AI && (draft.title || !gaps.ingredients || !gaps.steps)) {
    try {
      const fill = await askMissing(env, draft);
      const merged = applyModelFill(draft, fill);
      if (!sectionGaps(merged).ingredients && !sectionGaps(merged).steps) {
        merged.partsError = "";
        return merged;
      }
    } catch (err) {
      const local = completeLocally(original);
      if (!sectionGaps(local).ingredients && !sectionGaps(local).steps) {
        local.partsNote = "";
        local.partsError = "The recipe reader didn’t finish that section. A basic version is filled in. Try again.";
        return local;
      }
    }
  }
  const local = completeLocally(original);
  if (sectionGaps(local).ingredients || sectionGaps(local).steps) {
    local.partsError = local.partsError || "There wasn’t enough written down to fill in the missing section.";
  }
  return local;
}

async function structureRecipe(env, kind, text, merge) {
  let last = "The photo model returned no usable recipe.";
  for (const model of STRUCT_MODELS) {
    try {
      const result = await env.AI.run(model, {
        messages: [
          { role: "system", content: structurePrompt(kind, merge) },
          { role: "user", content: text.slice(0, 12000) }
        ],
        max_tokens: 1600,
        temperature: 0.2,
        response_format: { type: "json_schema", json_schema: RECIPE_SCHEMA }
      });
      const finished = await finishRecipe(env, { ...extractJson(aiText(result)), kind });
      const parsed = photoRecipe({ ...finished, kind });
      if (parsed) return parsed;
    } catch (err) {
      last = err.message || last;
    }
  }
  const plain = parseRecipeText(text);
  const finished = await finishRecipe(env, { ...plain, kind });
  const parsed = photoRecipe({ ...finished, kind });
  if (parsed) return parsed;
  throw new Error(last);
}

const PHOTO_RE = /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i;
const MAX_PHOTOS = 6;

/* A missing `images` array must keep the old "Send a JPEG photo." error.
   The page uses that exact sentence to tell a single-image worker from this one. */
export function collectPhotoImages(input) {
  const source = input && typeof input === "object" ? input : {};
  if (Array.isArray(source.images)) {
    if (!source.images.length) return { error: "Send up to 6 JPEG photos." };
    if (source.images.length > MAX_PHOTOS) return { error: "Send up to 6 photos of one recipe." };
    const images = [];
    for (const item of source.images) {
      const image = typeof item === "string" ? item.trim() : "";
      if (!PHOTO_RE.test(image) || image.length > 400000) return { error: "Send up to 6 JPEG photos." };
      images.push(image);
    }
    return { images };
  }
  const image = typeof source.image === "string" ? source.image.trim() : "";
  if (!PHOTO_RE.test(image) || image.length > 400000) return { error: "Send a JPEG photo." };
  return { images: [image] };
}

export function combineReadings(readings) {
  const list = (Array.isArray(readings) ? readings : []).filter((item) => item && item.text);
  const kind = list.some((item) => item.kind === "card") ? "card" : "dish";
  const text = list.map((item, index) => {
    const label = item.kind === "card" ? "written page" : "dish photo";
    return "Page " + (index + 1) + " (" + label + "):\n" + String(item.text);
  }).join("\n\n");
  return { kind, text };
}

async function readPhotoText(env, dataUrl) {
  let writtenAnswer = "";
  try {
    writtenAnswer = await visionAsk(env, dataUrl, VISION_ASK.classify, 6);
  } catch (err) {
    if (err.status === 503) throw err;
    throw new Error("The photo reader didn’t answer. " + (err.message || ""));
  }
  let kind = /\byes\b/i.test(writtenAnswer) || !/\bno\b/i.test(writtenAnswer) ? "card" : "dish";
  let text = await visionAsk(env, dataUrl, kind === "card" ? VISION_ASK.transcribe : VISION_ASK.dish, 1400);
  if (kind === "card" && text.length < 40) {
    kind = "dish";
    text = await visionAsk(env, dataUrl, VISION_ASK.dish, 800);
  }
  if (text.length < 8) {
    const error = new Error("The photo reader couldn’t make out anything in that photo.");
    error.status = 502;
    throw error;
  }
  return { kind, text };
}

async function readPhoto(env, dataUrl) {
  const reading = await readPhotoText(env, dataUrl);
  return structureRecipe(env, reading.kind, reading.text, false);
}

async function readPhotoSet(env, dataUrls) {
  if (dataUrls.length === 1) return readPhoto(env, dataUrls[0]);
  const readings = [];
  for (const url of dataUrls) readings.push(await readPhotoText(env, url));
  const combined = combineReadings(readings);
  return structureRecipe(env, combined.kind, combined.text, true);
}

async function withImage(env, recipe) {
  const found = await photo(recipe.image_query, recipe.title);
  if (found) return { ...recipe, image: found };
  try {
    const dataUrl = await drawn(env, recipe.title);
    if (dataUrl) {
      return { ...recipe, image: { source: "workers-ai", url: dataUrl, credit: "Cloudflare Workers AI", license: "", page: "" } };
    }
  } catch (err) {
    /* a missing photo still leaves the recipe usable */
  }
  return { ...recipe, image: null };
}

function clipField(value, max) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
}

function asSummaryItems(value) {
  const parsed = extractJson(typeof value === "string" ? value : aiText(value));
  const items = parsed && (parsed.items || parsed.summaries || (Array.isArray(parsed) ? parsed : null));
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    id: clipField(item && item.id, 40),
    taste: clipField(item && item.taste, 240),
    contents: clipField(item && (item.contents || item.summary), 400),
    tags: (Array.isArray(item && item.tags) ? item.tags : []).map((tag) => clipField(tag, 32).toLowerCase()).filter(Boolean).slice(0, 12)
  })).filter((item) => item.id && (item.taste || item.contents));
}

async function summarizeRecipes(env, items) {
  const body = items.map((item) => ({
    id: clipField(item && item.id, 40),
    title: clipField(item && item.title, 120),
    ingredients: (Array.isArray(item && item.ingredients) ? item.ingredients : []).slice(0, 30).map((name) => clipField(name, 80)),
    steps: (Array.isArray(item && item.steps) ? item.steps : []).slice(0, 12).map((step) => clipField(step, 200)),
    notes: clipField(item && item.notes, 400)
  })).filter((item) => item.id && item.title);
  if (!body.length) throw new Error("Send a recipe with a title.");
  let last = "The summary didn’t come back. Try again.";
  for (const model of TEXT_MODELS) {
    try {
      const result = await env.AI.run(model, {
        messages: [
          { role: "system", content: "You describe home recipes for search. For each recipe return taste (a short phrase of flavor and texture, words such as creamy, tangy, savory, spicy, sweet, smoky, rich, fresh, crisp, tender), contents (one sentence naming the key ingredients and components that are actually listed), and tags (4 to 8 lowercase words). Do not invent ingredients. JSON only: {\"items\":[{\"id\",\"taste\",\"contents\",\"tags\":[]}]}" },
          { role: "user", content: JSON.stringify(body) }
        ],
        max_tokens: 900,
        temperature: 0.2
      });
      const summaries = asSummaryItems(result);
      if (summaries.length) return summaries;
    } catch (err) {
      last = err.message || last;
    }
  }
  throw new Error(last);
}

async function matchTaste(env, query, catalog) {
  const rows = catalog.slice(0, 40).map((item) => ({
    id: clipField(item && item.id, 40),
    title: clipField(item && item.title, 120),
    taste: clipField(item && item.taste, 240),
    contents: clipField(item && item.contents, 240),
    tags: (Array.isArray(item && item.tags) ? item.tags : []).slice(0, 12).map((tag) => clipField(tag, 32))
  })).filter((item) => item.id);
  if (!rows.length) return [];
  let last = "Taste search didn’t come back. Try again.";
  for (const model of TEXT_MODELS) {
    try {
      const result = await env.AI.run(model, {
        messages: [
          { role: "system", content: "Pick saved recipes that match the taste the person asked for, including close synonyms. JSON only: {\"matches\":[{\"id\",\"why\"}]}. why is one short sentence. Return an empty matches array if none fit. Do not invent recipes." },
          { role: "user", content: JSON.stringify({ query: clipField(query, 80), recipes: rows }) }
        ],
        max_tokens: 700,
        temperature: 0.2
      });
      const parsed = extractJson(aiText(result));
      const matches = parsed && Array.isArray(parsed.matches) ? parsed.matches : [];
      return matches.map((item) => ({ id: clipField(item && item.id, 40), why: clipField(item && item.why, 180) })).filter((item) => item.id);
    } catch (err) {
      last = err.message || last;
    }
  }
  throw new Error(last);
}

const focusHits = [];
const DETECT_MODEL = "@cf/facebook/detr-resnet-50";
/* DETR answers in the pixels of its own 1333 x 800 input, stretched from the
   photo, so boxes are turned into fractions of the width and height. */
const DETR_W = 1333;
const DETR_H = 800;
const FOOD_LABELS = new Set(["pizza", "sandwich", "hot dog", "cake", "donut", "banana", "apple", "orange", "broccoli", "carrot"]);
const DISH_LABELS = new Set(["bowl"]);
const TABLE_LABELS = new Set(["dining table"]);

function dataUrlBytes(dataUrl) {
  const bare = dataUrl.replace(/^data:image\/\w+;base64,/, "").replace(/\s+/g, "");
  const binary = atob(bare);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function privateHost(host) {
  const h = host.toLowerCase();
  return h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") ||
    /^\d+\.\d+\.\d+\.\d+$/.test(h) || h.startsWith("[") || !h.includes(".");
}

async function fetchImageBytes(link) {
  let url;
  try { url = new URL(link); } catch { return null; }
  if (url.protocol !== "https:" || privateHost(url.hostname)) return null;
  const res = await fetch(url.toString(), { headers: { Accept: "image/*", "User-Agent": "wd-recipes/1.0" }, redirect: "follow" });
  if (!res.ok) return null;
  const type = res.headers.get("content-type") || "";
  if (type && !/^image\//i.test(type)) return null;
  const buf = await res.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > 6000000) return null;
  return new Uint8Array(buf);
}

function normBox(det) {
  const b = det && det.box;
  if (!b) return null;
  const x0 = Math.max(0, Math.min(1, Number(b.xmin) / DETR_W));
  const y0 = Math.max(0, Math.min(1, Number(b.ymin) / DETR_H));
  const x1 = Math.max(0, Math.min(1, Number(b.xmax) / DETR_W));
  const y1 = Math.max(0, Math.min(1, Number(b.ymax) / DETR_H));
  if (![x0, y0, x1, y1].every(Number.isFinite) || x1 - x0 < 0.02 || y1 - y0 < 0.02) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, score: Number(det.score) || 0, label: String(det.label || "") };
}

function unionBox(list) {
  const x0 = Math.min(...list.map((b) => b.x));
  const y0 = Math.min(...list.map((b) => b.y));
  const x1 = Math.max(...list.map((b) => b.x + b.w));
  const y1 = Math.max(...list.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function overlap(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/* Picks the part of the photo that shows the food: detected food first, then a
   bowl, then the table setting when it does not fill the whole picture. */
export function pickFoodBox(detections) {
  const all = (Array.isArray(detections) ? detections : []).map(normBox).filter(Boolean);
  const food = all.filter((b) => FOOD_LABELS.has(b.label) && b.score >= 0.5);
  if (food.length) {
    const best = food.reduce((a, b) => (b.score > a.score ? b : a));
    const group = food.filter((b) => b === best || overlap(b, best) > 0 || (b.score >= 0.7 && Math.hypot(b.x + b.w / 2 - best.x - best.w / 2, b.y + b.h / 2 - best.y - best.h / 2) < 0.45));
    return { ...unionBox(group), label: best.label, how: "food" };
  }
  const bowls = all.filter((b) => DISH_LABELS.has(b.label) && b.score >= 0.45);
  if (bowls.length) {
    const best = bowls.reduce((a, b) => (b.score > a.score ? b : a));
    return { ...best, how: "dish" };
  }
  const tables = all.filter((b) => TABLE_LABELS.has(b.label) && b.score >= 0.5 && b.w * b.h < 0.8);
  if (tables.length) {
    const best = tables.reduce((a, b) => (b.score > a.score ? b : a));
    return { ...best, how: "table" };
  }
  return null;
}

async function foodFocus(env, input) {
  const source = input && typeof input === "object" ? input : {};
  let bytes = null;
  if (typeof source.image === "string" && PHOTO_RE.test(source.image.trim()) && source.image.length <= 1400000) {
    bytes = dataUrlBytes(source.image.trim());
  } else if (typeof source.url === "string" && /^https:\/\//.test(source.url.trim()) && source.url.length <= 2000) {
    bytes = await fetchImageBytes(source.url.trim());
  }
  if (!bytes) return { focus: null };
  const result = await env.AI.run(DETECT_MODEL, { image: Array.from(bytes) });
  const found = pickFoodBox(Array.isArray(result) ? result : (result && result.detections) || []);
  if (!found) return { focus: null };
  const round = (n) => Math.round(n * 1000) / 1000;
  return { focus: { x: round(found.x), y: round(found.y), w: round(found.w), h: round(found.h) }, label: found.label, how: found.how };
}

export default {
  async fetch(request, env) {
    let origin = allowedOrigin(request, env);
    try {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return json({ ok: true, service: "wd-recipes" }, 200, origin);
    }
    const gated = guard(request, env);
    if (gated.response) {
      const res = gated.response;
      res.headers.set("X-Content-Type-Options", "nosniff");
      return res;
    }
    origin = gated.origin;
    if (url.pathname === "/api/book" && request.method === "GET") {
      if (!env.RECIPES) return json({ error: "Bind a KV namespace as RECIPES on wd-recipes." }, 503, origin);
      try {
        const viaDo = await viaBook(env, new Request("https://book/book", { method: "GET" }), origin);
        if (viaDo) return viaDo;
        return json(bookView(await readBook(env)), 200, origin);
      } catch (err) {
        return json({ error: "Couldn’t open the cookbook." }, 502, origin);
      }
    }
    if (url.pathname === "/api/book" && request.method === "PUT") {
      if (!env.RECIPES) return json({ error: "Bind a KV namespace as RECIPES on wd-recipes." }, 503, origin);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 9000000) return json({ error: "That cookbook is too large to store." }, 413, origin);
      const input = await request.json().catch(() => null);
      if (!plainObject(input)) return json({ error: "Send the cookbook as JSON." }, 400, origin);
      try {
        const viaDo = await viaBook(env, new Request("https://book/book", { method: "PUT", body: JSON.stringify(input) }), origin);
        if (viaDo) return viaDo;
        return json(await syncBook(env, input), 200, origin);
      } catch (err) {
        // Storage busy or over its daily limit: the book stays on the device and syncs later.
        if (/limit|429|too many/i.test(String(err && err.message || ""))) return json({ error: "Sync is busy. Try again in a few minutes." }, 503, origin);
        return json({ error: "Couldn’t save the cookbook." }, 502, origin);
      }
    }
    if (url.pathname === "/api/photo" && request.method === "POST") {
      if (!env.AI) return json({ error: "Photo reading needs the vision model on wd-recipes. Deploy the worker update, then try again.", code: "vision" }, 503, origin);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 2700000) return json({ error: "Those photos are too large. Try smaller ones." }, 413, origin);
      const input = await request.json().catch(() => null);
      const collected = collectPhotoImages(input);
      if (collected.error) return json({ error: collected.error }, 400, origin);
      /* One recipe, however many pages, counts as one photo read. */
      if (limited(photoHits, 40)) return json({ error: "Recipe limit for this hour. Try again later." }, 429, origin);
      try {
        const read = await readPhotoSet(env, collected.images);
        return json(read, 200, origin);
      } catch (err) {
        const status = err.status === 503 ? 503 : 502;
        return json({ error: err.message || "Couldn’t read that photo.", code: status === 503 ? "vision" : "" }, status, origin);
      }
    }
    if (url.pathname === "/api/video" && request.method === "POST") {
      const input = await request.json().catch(() => null);
      const link = input && typeof input.url === "string" ? input.url.trim() : "";
      if (!link) return json({ error: "Paste a video link." }, 400, origin);
      if (limited(videoHits, 15)) return json({ error: "Video limit for this hour. Try again later." }, 429, origin);
      try {
        const clip = await fetchVideo(link);
        let recipe = null;
        let shaped = false;
        if (env.AI && clip.text && clip.text.length >= 40) {
          try {
            const structured = await structureRecipe(env, "card", clip.text, false);
            recipe = structured && structured.recipe;
            shaped = true;
          } catch { /* the caption parser below still makes a draft */ }
        }
        if (!recipe) {
          const plain = parseRecipeText(clip.text);
          const hasList = (plain.ingredients && plain.ingredients.length) || (plain.steps && plain.steps.length);
          if (hasList) {
            const finished = await finishRecipe(env, {
              kind: "card",
              title: plain.title || clip.title,
              ingredients: plain.ingredients,
              steps: plain.steps,
              notes: ""
            });
            const fallback = photoRecipe({ ...finished, kind: "card" });
            recipe = fallback && fallback.recipe;
            if (recipe) clip.limits.push("The steps were read straight from the caption. Check every line before you save.");
          }
        }
        if (!recipe) {
          return json({
            error: "That link didn’t include a recipe. YouTube descriptions and TikTok captions are what this can read.",
            platform: clip.platform,
            limits: clip.limits
          }, 422, origin);
        }
        const credit = [clip.source.author ? "From " + clip.source.author + "." : "", clip.source.url].filter(Boolean).join(" ");
        recipe = {
          ...recipe,
          title: recipe.title || clip.title,
          steps: assignFrames(recipe.steps, clip.frames),
          notes: [recipe.notes, credit].filter(Boolean).join(" ").slice(0, 600),
          image: clip.source.thumbnail
            ? { source: "video", url: clip.source.thumbnail, credit: clip.source.author || "", license: "", page: clip.source.url }
            : recipe.image
        };
        return json({
          ok: true,
          platform: clip.platform,
          shaped,
          source: clip.source,
          limits: clip.limits,
          recipe
        }, 200, origin);
      } catch (err) {
        const status = err.status === 400 || err.status === 422 ? err.status : 502;
        return json({ error: err.message || "Couldn’t read that video.", platform: err.platform || "" }, status, origin);
      }
    }
    if (url.pathname === "/api/summarize" && request.method === "POST") {
      if (!env.AI) return json({ error: "Workers AI is not bound on wd-recipes." }, 503, origin);
      const input = await request.json().catch(() => null);
      if (!plainObject(input)) return json({ error: "Send the recipes to summarize." }, 400, origin);
      if (limited(summarizeHits, 30)) return json({ error: "Summary limit for this hour. Try again later." }, 429, origin);
      try {
        if (typeof input.query === "string" && input.query.trim() && Array.isArray(input.catalog)) {
          const matches = await matchTaste(env, input.query.trim(), input.catalog);
          return json({ ok: true, matches }, 200, origin);
        }
        const items = Array.isArray(input.recipes) ? input.recipes.slice(0, 6) : [];
        if (!items.length) return json({ error: "Send at least one recipe to summarize." }, 400, origin);
        const summaries = await summarizeRecipes(env, items);
        if (!summaries.length) return json({ error: "The summary didn’t come back. Try again." }, 502, origin);
        return json({ ok: true, summaries }, 200, origin);
      } catch (err) {
        return json({ error: err.message || "Couldn’t write the taste notes." }, 502, origin);
      }
    }
    if (url.pathname === "/api/complete" && request.method === "POST") {
      const input = await request.json().catch(() => null);
      const items = input && Array.isArray(input.recipes) ? input.recipes.slice(0, 6) : [];
      if (!items.length) return json({ error: "Send at least one recipe to fill in." }, 400, origin);
      if (!env.AI) return json({ error: "Workers AI is not bound on wd-recipes." }, 503, origin);
      if (limited(completeHits, 30)) return json({ error: "Fill-in limit for this hour. Try again later." }, 429, origin);
      try {
        const recipes = [];
        for (const item of items) {
          const rewrite = item && (item.partsFilled === "ingredients" || item.partsFilled === "steps" || item.partsFilled === "both")
            ? item.partsFilled
            : "";
          const finished = await finishRecipe(env, item, rewrite ? { rewrite } : {});
          const gaps = sectionGaps(finished);
          if (gaps.ingredients || gaps.steps) {
            recipes.push({
              id: finished.id,
              partsError: finished.partsError || "There wasn’t enough written down to fill in the missing section."
            });
          } else {
            recipes.push(finished);
          }
        }
        const ready = recipes.filter((item) => !item.partsError || item.ingredients);
        if (!ready.length) return json({ error: recipes[0] && recipes[0].partsError || "Couldn’t fill in the missing section." }, 502, origin);
        return json({ ok: true, recipes }, 200, origin);
      } catch (err) {
        return json({ error: err.message || "Couldn’t fill in the missing section." }, 502, origin);
      }
    }
    if (url.pathname === "/api/travel/health" && request.method === "GET") {
      return json({ ok: true, ai: !!env.AI }, 200, origin);
    }
    if (url.pathname === "/api/travel/state" && request.method === "GET") {
      if (!env.RECIPES) return json({ error: "Storage is not bound on wd-recipes." }, 503, origin);
      try {
        const stored = await env.RECIPES.get("travel:state", "json");
        return json({ ok: true, state: stored || null }, 200, origin);
      } catch (err) {
        return json({ error: "Couldn’t load travel data." }, 502, origin);
      }
    }
    if (url.pathname === "/api/travel/state" && request.method === "PUT") {
      if (!env.RECIPES) return json({ error: "Storage is not bound on wd-recipes." }, 503, origin);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 2000000) return json({ error: "Travel data is too large to sync." }, 413, origin);
      const input = await request.json().catch(() => null);
      const incoming = plainObject(input) && plainObject(input.state) ? input.state : (plainObject(input) ? input : null);
      if (!incoming) return json({ error: "Send travel data as JSON." }, 400, origin);
      try {
        const prev = await env.RECIPES.get("travel:state", "json");
        if (prev) {
          try { await env.RECIPES.put("travel:state:bak", JSON.stringify({ savedAt: Date.now(), state: prev })); }
          catch { /* backup failure never blocks save */ }
        }
        const next = { ...incoming, v: 1, updatedAt: Number(incoming.updatedAt) || Date.now() };
        await env.RECIPES.put("travel:state", JSON.stringify(next));
        return json({ ok: true, state: next }, 200, origin);
      } catch (err) {
        if (/limit|429|too many/i.test(String(err && err.message || ""))) return json({ error: "Sync is busy. Try again in a few minutes." }, 503, origin);
        return json({ error: "Couldn’t save travel data." }, 502, origin);
      }
    }
    if (url.pathname === "/api/travel/parse" && request.method === "POST") {
      if (!env.AI) return json({ error: "Workers AI is not bound on wd-recipes." }, 503, origin);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 80000) return json({ error: "That text is too long to parse." }, 413, origin);
      const input = await request.json().catch(() => null);
      const text = plainObject(input) && typeof input.text === "string" ? input.text.trim() : "";
      if (text.length < 20) return json({ error: "Paste a confirmation or a longer message." }, 400, origin);
      if (text.length > 24000) return json({ error: "That text is too long to parse." }, 400, origin);
      if (limited(travelHits, 20)) return json({ error: "Import limit for this hour. Try again later." }, 429, origin);
      try {
        const parsed = await completeTrip(env, text);
        return json({ ok: true, source: parsed.source, trip: parsed.trip }, 200, origin);
      } catch (err) {
        return json({ error: err.message || "Couldn’t read that itinerary." }, 502, origin);
      }
    }
    if (url.pathname === "/api/travel/scan" && request.method === "POST") {
      if (!env.AI) return json({ error: "Workers AI is not bound on wd-recipes." }, 503, origin);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 1800000) return json({ error: "Those screenshots are too large." }, 413, origin);
      const input = await request.json().catch(() => null);
      const images = plainObject(input) && Array.isArray(input.images) ? input.images : [];
      if (!images.length || images.length > 4) return json({ error: "Send 1 to 4 screenshots." }, 400, origin);
      const clean = [];
      for (const item of images) {
        const image = typeof item === "string" ? item.trim() : "";
        if (!PHOTO_RE.test(image) || image.length > 400000) return json({ error: "Each screenshot must be a JPEG, PNG, or WebP under the size limit." }, 400, origin);
        clean.push(image);
      }
      if (limited(scanHits, 12)) return json({ error: "Scan limit for this hour. Try again later." }, 429, origin);
      try {
        const parts = [];
        for (let i = 0; i < clean.length; i++) {
          const text = await visionAsk(env, clean[i], "Read this image of a ticket, booking, confirmation, or itinerary. Transcribe every date, time, place, flight number, confirmation code, address, and name you can see. Plain text only. Do not invent missing details.", 900);
          if (text) parts.push("Image " + (i + 1) + ":\n" + text);
        }
        const joined = parts.join("\n\n").trim();
        if (joined.length < 20) return json({ error: "Couldn’t read enough text in those images. Try a clearer photo." }, 422, origin);
        const parsed = await completeTrip(env, joined);
        return json({ ok: true, source: parsed.source, trip: parsed.trip, text: joined.slice(0, 4000) }, 200, origin);
      } catch (err) {
        return json({ error: err.message || "Couldn’t read those images." }, 502, origin);
      }
    }
    if (url.pathname === "/api/transcribe" && request.method === "POST") {
      if (!env.AI) return json({ error: "Workers AI is not bound on wd-recipes." }, 503, origin);
      const input = await request.json().catch(() => null);
      const audio = input && typeof input.audio === "string" ? input.audio.replace(/^data:[^,]*,/, "").trim() : "";
      if (!audio || audio.length < 400) return json({ error: "Send a short audio clip." }, 400, origin);
      if (audio.length > 4500000) return json({ error: "That audio clip is too long. Send up to 90 seconds at a time." }, 413, origin);
      if (limited(transcribeHits, 90)) return json({ error: "Transcription limit for this hour. Try again later." }, 429, origin);
      try {
        const result = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio, task: "transcribe" });
        const segments = (Array.isArray(result && result.segments) ? result.segments : []).map((seg) => ({
          start: Math.max(0, Number(seg && seg.start) || 0),
          end: Math.max(0, Number(seg && seg.end) || 0),
          text: clipField(seg && seg.text, 400)
        })).filter((seg) => seg.text).slice(0, 400);
        return json({ text: clipField(result && result.text, 6000), segments, language: clipField(result && result.transcription_info && result.transcription_info.language, 12) }, 200, origin);
      } catch (err) {
        return json({ error: err.message || "Couldn’t transcribe that audio." }, 502, origin);
      }
    }
    if (url.pathname === "/api/spoken-recipe" && request.method === "POST") {
      if (!env.AI) return json({ error: "Workers AI is not bound on wd-recipes." }, 503, origin);
      const input = await request.json().catch(() => null);
      const text = input && typeof input.text === "string" ? input.text.replace(/\s+/g, " ").trim() : "";
      if (text.length < 40) return json({ error: "There wasn’t enough speech to write a recipe from." }, 422, origin);
      if (limited(spokenHits, 20)) return json({ error: "Recipe limit for this hour. Try again later." }, 429, origin);
      try {
        const parsed = await structureRecipe(env, "spoken", text.slice(0, 11000), false);
        return json({ ok: true, recipe: parsed.recipe }, 200, origin);
      } catch (err) {
        return json({ error: err.message || "Couldn’t write a recipe from that speech." }, 502, origin);
      }
    }
    if (url.pathname === "/api/recipe-photo" && request.method === "POST") {
      if (!env.AI) return json({ error: "Workers AI is not bound on wd-recipes." }, 503, origin);
      const input = await request.json().catch(() => null);
      const title = input && typeof input.title === "string" ? input.title.replace(/\s+/g, " ").trim().slice(0, 120) : "";
      if (title.length < 2) return json({ error: "Give the recipe a title first." }, 400, origin);
      if (limited(recipePhotoHits, 20)) return json({ error: "Photo limit for this hour. Try again later." }, 429, origin);
      try {
        let found = null;
        if (input.draw === true) {
          try {
            const dataUrl = await drawn(env, title);
            if (dataUrl) found = { source: "workers-ai", url: dataUrl, credit: "Cloudflare Workers AI", license: "", page: "" };
          } catch (err) { /* fall back to the usual photo lookup */ }
        }
        if (!found) found = (await withImage(env, { title, image_query: title })).image;
        if (!found) return json({ error: "Couldn’t find or draw a photo for that." }, 502, origin);
        return json({ image: found }, 200, origin);
      } catch (err) {
        return json({ error: err.message || "Couldn’t make a photo." }, 502, origin);
      }
    }
    if (url.pathname === "/api/food-focus" && request.method === "POST") {
      if (!env.AI) return json({ error: "Workers AI is not bound on wd-recipes." }, 503, origin);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 1500000) return json({ error: "That photo is too large." }, 413, origin);
      const input = await request.json().catch(() => null);
      if (limited(focusHits, 150)) return json({ error: "Photo limit for this hour. Try again later." }, 429, origin);
      try {
        return json(await foodFocus(env, input), 200, origin);
      } catch (err) {
        return json({ focus: null, error: "Couldn't look at that photo." }, 200, origin);
      }
    }
    if (url.pathname !== "/api/recipes" || request.method !== "POST") {
      return json({ error: "Not found." }, 404, origin);
    }
    if (!env.AI) return json({ error: "Workers AI is not bound on wd-recipes." }, 503, origin);
    const input = await request.json().catch(() => null);
    const mode = input && input.mode === "describe" ? "describe" : "ingredients";
    const heat = input && ["microwave", "stovetop", "oven"].includes(input.heat) ? input.heat : "stovetop";
    const text = input && typeof input.text === "string" ? input.text.trim() : "";
    if (text.length < 3) return json({ error: "Tell it what you have, or what you want." }, 400, origin);
    if (text.length > 1500) return json({ error: "That note is too long." }, 400, origin);
    if (limited()) return json({ error: "Recipe limit for this hour. Try again later." }, 429, origin);
    try {
      const recipes = await complete(env, mode, text, heat);
      const withPhotos = await Promise.all(recipes.map((recipe) => withImage(env, recipe)));
      return json({ mode, heat, recipes: withPhotos }, 200, origin);
    } catch (err) {
      return json({ error: err.message || "Couldn’t write recipes." }, 502, origin);
    }
    } catch (err) {
      const badUrl = err instanceof URIError || /invalid url|uri malformed/i.test(String(err && err.message || ""));
      return json({ error: badUrl ? "That address isn’t valid." : "The recipe worker failed." }, badUrl ? 400 : 500, origin);
    }
  }
};
