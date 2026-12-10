import { guard, json } from "../../lib/http.js";
import { asRecipes, extractJson } from "../../lib/jsontext.js";
import { packBook, photoRecipe, unpackBook } from "../../lib/recipesbook.js";

const TEXT_MODELS = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.2-3b-instruct"];
const VISION_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const hits = [];

function limited() {
  const now = Date.now();
  while (hits.length && now - hits[0] > 60 * 60 * 1000) hits.shift();
  if (hits.length >= 12) return true;
  hits.push(now);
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
      const recipes = asRecipes(extractJson(reply));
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

async function writeBook(env, input) {
  const packed = packBook(input);
  const prev = await env.RECIPES.get("book:index", "json");
  const previousRefs = new Set(prev && Array.isArray(prev.imgRefs) ? prev.imgRefs : []);
  await Promise.all(Object.entries(packed.images).map(([id, url]) => env.RECIPES.put("book:img:" + id, url)));
  await env.RECIPES.put("book:index", JSON.stringify(packed.index));
  const keep = new Set(packed.index.imgRefs);
  await Promise.all([...previousRefs].filter((ref) => !keep.has(ref)).map((ref) => env.RECIPES.delete("book:img:" + ref)));
  return unpackBook(packed.index, packed.images);
}

function visionPrompt() {
  return [
    "Look at the image and return JSON only. No markdown.",
    "If it is a written recipe, cookbook page, or recipe card, set kind to \"card\" and transcribe the title, ingredients with amounts, and steps. Do not invent amounts that are not written.",
    "If it is a photo of a cooked dish and there is no written recipe, set kind to \"dish\" and infer one likely home recipe.",
    "Return {kind, title, summary, notes, heat, chapter, ingredients, steps}.",
    "ingredients is an array of {name, amount}. steps is an array of short imperative sentences.",
    "heat is one of microwave, stovetop, oven.",
    "chapter is one of breakfast, appetizers, soups, pasta, chicken, beef, seafood, vegetarian, sides, desserts, drinks, microwave."
  ].join(" ");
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

function visionText(result) {
  if (!result) return "";
  if (typeof result === "string") return result;
  if (typeof result.response === "string") return result.response;
  if (typeof result.description === "string") return result.description;
  if (result.result && typeof result.result === "string") return result.result;
  if (result.result && typeof result.result.response === "string") return result.result.response;
  return "";
}

async function readPhoto(env, dataUrl) {
  const messages = [
    { role: "system", content: visionPrompt() },
    {
      role: "user",
      content: [
        { type: "text", text: "Read this photo and return the JSON." },
        { type: "image_url", image_url: { url: dataUrl } }
      ]
    }
  ];
  let last = "Workers AI could not read that photo.";
  try {
    const result = await withAgreement(env.AI.run.bind(env.AI), VISION_MODEL, { messages, max_tokens: 1400 });
    const parsed = photoRecipe(extractJson(visionText(result)));
    if (parsed) return parsed;
    last = "The photo model returned no usable recipe.";
  } catch (err) {
    last = err.message || last;
    if (err.status === 503) throw err;
  }
  const bare = dataUrl.replace(/^data:image\/\w+;base64,/, "");
  let bytes;
  try {
    const binary = atob(bare);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  } catch (err) {
    throw new Error(last);
  }
  try {
    const result = await withAgreement(env.AI.run.bind(env.AI), VISION_MODEL, {
      prompt: visionPrompt(),
      image: Array.from(bytes),
      max_tokens: 1400
    });
    const parsed = photoRecipe(extractJson(visionText(result)));
    if (parsed) return parsed;
  } catch (err) {
    last = err.message || last;
  }
  const missing = /not found|no such model|invalid model|unknown model/i.test(last);
  const error = new Error(missing
    ? "Photo reading needs the vision model on wd-recipes. Deploy the worker update, then try again."
    : last);
  error.status = missing ? 503 : 502;
  throw error;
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return json({ ok: true, service: "wd-recipes" }, 200, "");
    }
    const gated = guard(request, env);
    if (gated.response) return gated.response;
    const origin = gated.origin;
    if (url.pathname === "/api/book" && request.method === "GET") {
      if (!env.RECIPES) return json({ error: "Bind a KV namespace as RECIPES on wd-recipes." }, 503, origin);
      try {
        return json(await readBook(env), 200, origin);
      } catch (err) {
        return json({ error: "Couldn’t open the cookbook." }, 502, origin);
      }
    }
    if (url.pathname === "/api/book" && request.method === "PUT") {
      if (!env.RECIPES) return json({ error: "Bind a KV namespace as RECIPES on wd-recipes." }, 503, origin);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 9000000) return json({ error: "That cookbook is too large to store." }, 413, origin);
      const input = await request.json().catch(() => null);
      if (!input || typeof input !== "object") return json({ error: "Send the cookbook as JSON." }, 400, origin);
      try {
        return json(await writeBook(env, input), 200, origin);
      } catch (err) {
        return json({ error: "Couldn’t save the cookbook." }, 502, origin);
      }
    }
    if (url.pathname === "/api/photo" && request.method === "POST") {
      if (!env.AI) return json({ error: "Photo reading needs the vision model on wd-recipes. Deploy the worker update, then try again.", code: "vision" }, 503, origin);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 500000) return json({ error: "That photo is too large. Try a smaller one." }, 413, origin);
      const input = await request.json().catch(() => null);
      const image = input && typeof input.image === "string" ? input.image.trim() : "";
      if (!/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i.test(image) || image.length > 400000) {
        return json({ error: "Send a JPEG photo." }, 400, origin);
      }
      if (limited()) return json({ error: "Recipe limit for this hour. Try again later." }, 429, origin);
      try {
        const read = await readPhoto(env, image);
        return json(read, 200, origin);
      } catch (err) {
        const status = err.status === 503 ? 503 : 502;
        return json({ error: err.message || "Couldn’t read that photo.", code: status === 503 ? "vision" : "" }, status, origin);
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
  }
};
