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

export function asRecipes(value) {
  const list = Array.isArray(value) ? value : value && Array.isArray(value.recipes) ? value.recipes : [];
  return list.slice(0, 4).map((item) => {
    const ingredients = Array.isArray(item.ingredients) ? item.ingredients : [];
    const steps = Array.isArray(item.steps) ? item.steps : [];
    return {
      title: String(item.title || "Recipe").slice(0, 120),
      summary: String(item.summary || "").slice(0, 400),
      cuisine: String(item.cuisine || "").slice(0, 80),
      minutes: Number(item.minutes) > 0 ? Math.min(600, Math.round(Number(item.minutes))) : null,
      servings: Number(item.servings) > 0 ? Math.min(24, Math.round(Number(item.servings))) : null,
      tastes: Array.isArray(item.tastes) ? item.tastes.map((taste) => String(taste).slice(0, 40)).slice(0, 6) : [],
      image_query: String(item.image_query || item.title || "home cooked meal").slice(0, 120),
      notes: String(item.notes || "").replace(/\s+/g, " ").trim().slice(0, 600),
      heat: ["microwave", "stovetop", "oven"].includes(item.heat) ? item.heat : "",
      chapter: String(item.chapter || "").slice(0, 40),
      ingredients: ingredients.slice(0, 24).map((entry) => ({
        name: String(entry.name || entry.item || "").slice(0, 80),
        amount: String(entry.amount || entry.qty || "").slice(0, 80),
        from_list: Boolean(entry.from_list)
      })).filter((entry) => entry.name),
      steps: steps.map((step) => String(step).slice(0, 500)).filter(Boolean).slice(0, 16)
    };
  }).filter((item) => item.title && item.steps.length && item.ingredients.length);
}
