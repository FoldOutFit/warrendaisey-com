export function extractJson(text) {
  if (text && typeof text === "object") return text;
  const raw = String(text || "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const obj = raw.indexOf("{");
  const arr = raw.indexOf("[");
  const useArray = arr !== -1 && (obj === -1 || arr < obj);
  const start = useArray ? arr : obj;
  if (start < 0) throw new Error("The model did not return JSON.");
  const end = raw.lastIndexOf(useArray ? "]" : "}");
  if (end < start) throw new Error("The model returned incomplete JSON.");
  const body = raw.slice(start, end + 1);
  try {
    return JSON.parse(body);
  } catch (err) {
    return JSON.parse(body.replace(/,\s*([}\]])/g, "$1"));
  }
}

function mapRecipe(item) {
  const source = item && typeof item === "object" ? item : {};
  const ingredients = Array.isArray(source.ingredients) ? source.ingredients : [];
  const steps = Array.isArray(source.steps) ? source.steps : [];
  return {
    title: String(source.title || "Recipe").slice(0, 120),
    summary: String(source.summary || "").slice(0, 400),
    cuisine: String(source.cuisine || "").slice(0, 80),
    minutes: Number(source.minutes) > 0 ? Math.min(600, Math.round(Number(source.minutes))) : null,
    servings: Number(source.servings) > 0 ? Math.min(24, Math.round(Number(source.servings))) : null,
    tastes: Array.isArray(source.tastes) ? source.tastes.map((taste) => String(taste).slice(0, 40)).slice(0, 6) : [],
    image_query: String(source.image_query || source.title || "home cooked meal").slice(0, 120),
    notes: String(source.notes || "").replace(/\s+/g, " ").trim().slice(0, 600),
    heat: ["microwave", "stovetop", "oven"].includes(source.heat) ? source.heat : "",
    chapter: String(source.chapter || "").slice(0, 40),
    ingredients: ingredients.slice(0, 24).map((entry) => ({
      name: String(entry && (entry.name || entry.item) || "").slice(0, 80),
      amount: String(entry && (entry.amount || entry.qty) || "").slice(0, 80),
      from_list: Boolean(entry && entry.from_list)
    })).filter((entry) => entry.name),
    steps: steps.map((step) => String(typeof step === "string" ? step : step && (step.text || step.step) || "").slice(0, 500)).filter(Boolean).slice(0, 16)
  };
}

export function asRecipes(value) {
  const list = Array.isArray(value) ? value : value && Array.isArray(value.recipes) ? value.recipes : [];
  return list.slice(0, 4).map(mapRecipe).filter((item) => item.title && item.steps.length && item.ingredients.length);
}

/* A title plus either list is enough. The missing list is filled in afterwards. */
export function asRecipeDrafts(value) {
  const list = Array.isArray(value) ? value : value && Array.isArray(value.recipes) ? value.recipes : [];
  return list.slice(0, 4).map(mapRecipe).filter((item) => item.title && (item.steps.length || item.ingredients.length));
}
