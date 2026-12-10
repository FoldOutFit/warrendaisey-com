/* Every saved recipe needs both an ingredient list and steps.
   The model is asked first. This file is the rule-based fallback and the
   estimate pass, and it also merges a second model reply. */

const FOOD_WORDS = [
  "olive oil", "vegetable oil", "sesame oil", "soy sauce", "fish sauce",
  "black pepper", "bell pepper", "green onion", "spring onion",
  "baking powder", "baking soda", "brown sugar", "tomato paste",
  "chicken thighs", "chicken thigh", "chicken breast", "chicken breasts",
  "ground beef", "garlic cloves", "garlic clove", "lemon juice", "lime juice",
  "chicken stock", "vegetable broth", "heavy cream", "sour cream", "coconut milk",
  "almond flour", "parmesan cheese",
  "linguine", "spaghetti", "fettuccine", "macaroni", "noodles", "noodle", "pasta",
  "chicken", "beef", "pork", "bacon", "sausage", "shrimp", "salmon", "tuna", "tofu",
  "garlic", "onion", "shallot", "ginger", "lemon", "lime",
  "salt", "pepper", "oil", "butter", "flour", "sugar", "eggs", "egg", "milk", "cream", "cheese",
  "tomatoes", "tomato", "rice", "broth", "stock", "wine", "honey", "vinegar", "yogurt",
  "potatoes", "potato", "carrots", "carrot", "celery", "parsley", "basil", "cilantro",
  "thyme", "oregano", "cinnamon", "vanilla", "chocolate", "bread", "beans", "lentils",
  "spinach", "mushrooms", "mushroom", "scallion", "avocado", "cucumber", "broccoli",
  "zucchini", "apple", "oats", "almonds", "sesame", "coconut", "mustard", "corn",
  "peas", "cabbage", "lettuce", "kale", "chickpeas", "mayonnaise",
  "water", "cornstarch", "paprika", "cumin", "chili", "chilli", "jalapeño", "jalapeno"
];

const FOODS = [...FOOD_WORDS].sort((a, b) => b.length - a.length);

const ESTIMATES = {
  salt: "1 tsp",
  "black pepper": "1/2 tsp",
  pepper: "1/2 tsp",
  "olive oil": "1 tbsp",
  "vegetable oil": "1 tbsp",
  "sesame oil": "1 tsp",
  oil: "1 tbsp",
  butter: "1 tbsp",
  garlic: "2 cloves",
  "garlic clove": "1 clove",
  "garlic cloves": "2 cloves",
  onion: "1",
  "green onion": "2",
  "spring onion": "2",
  lemon: "1",
  lime: "1",
  egg: "2",
  eggs: "2",
  flour: "120 g",
  "almond flour": "120 g",
  sugar: "1 tbsp",
  "brown sugar": "1 tbsp",
  "soy sauce": "1 tbsp",
  "chicken thighs": "500 g",
  "chicken thigh": "2",
  "chicken breast": "1",
  "chicken breasts": "2",
  chicken: "500 g",
  rice: "200 g",
  pasta: "200 g",
  linguine: "200 g",
  spaghetti: "200 g",
  noodles: "200 g",
  noodle: "200 g"
};

function clip(value, max) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
}

function escapeReg(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function foodsIn(text) {
  const lower = String(text || "").toLowerCase();
  const ranges = [];
  const found = [];
  for (const food of FOODS) {
    const re = new RegExp("\\b" + escapeReg(food) + "\\b", "g");
    let match;
    while ((match = re.exec(lower))) {
      const start = match.index;
      const end = start + food.length;
      if (ranges.some((range) => start < range.end && end > range.start)) continue;
      ranges.push({ start, end });
      if (!found.includes(food)) found.push(food);
    }
  }
  return found;
}

export function stepTexts(recipe) {
  const steps = recipe && Array.isArray(recipe.steps) ? recipe.steps : [];
  return steps.map((step) => clip(typeof step === "string" ? step : step && (step.text || step.step), 500)).filter(Boolean);
}

export function namedIngredients(recipe) {
  const list = recipe && Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  return list.map((entry) => ({
    name: clip(entry && (entry.name || entry.item), 80),
    amount: clip(entry && (entry.amount || entry.qty), 80),
    from_list: Boolean(entry && entry.from_list)
  })).filter((entry) => entry.name);
}

export function sectionGaps(recipe) {
  return {
    ingredients: namedIngredients(recipe).length === 0,
    steps: stepTexts(recipe).length === 0
  };
}

function prettyFood(name) {
  const text = String(name || "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function estimatedAmount(amount) {
  const clean = clip(amount, 60);
  if (!clean) return "";
  if (/estimated/i.test(clean)) return clean;
  return clean + " (estimated)";
}

function estimateFor(name) {
  const key = String(name || "").toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(ESTIMATES, key)) return "";
  return estimatedAmount(ESTIMATES[key]);
}

function recipeBlob(recipe) {
  return [recipe.title, recipe.summary, recipe.notes, ...stepTexts(recipe)].filter(Boolean).join("\n");
}

export function inferIngredients(recipe) {
  const text = recipeBlob(recipe);
  const foods = foodsIn(text);
  const lower = text.toLowerCase();
  const has = (pattern) => foods.some((food) => pattern.test(food));
  if (/\b(saut[eé]|fry|pan-fry|stir-fry|stir fry)\b/.test(lower) && !has(/oil|butter/)) foods.push("olive oil");
  if (/\bseason\b/.test(lower) && !foods.includes("salt")) foods.push("salt");
  if (/\bseason\b/.test(lower) && !has(/pepper/)) foods.push("black pepper");
  if (/\b(boil|simmer)\b/.test(lower) && /\b(pasta|noodle|spaghetti|linguine|fettuccine|macaroni|rice|potato)/.test(lower) && !foods.includes("water")) {
    foods.push("water");
  }
  return foods.map((name) => ({ name: prettyFood(name), amount: estimateFor(name), from_list: false }));
}

export function draftSteps(recipe) {
  const names = namedIngredients(recipe).map((item) => item.name);
  const list = names.slice(0, 8).join(", ") || "the ingredients";
  const heat = recipe && (recipe.heat === "oven" || recipe.heat === "microwave") ? recipe.heat : "stovetop";
  const title = clip(recipe && recipe.title, 80) || "the dish";
  const steps = ["Set out " + list + "."];
  if (heat === "oven") {
    steps.push("Heat the oven to 190°C.");
    steps.push("Combine everything for " + title + " in a pan.");
    steps.push("Bake until cooked through, then rest a few minutes before serving.");
  } else if (heat === "microwave") {
    steps.push("Put everything in a microwave-safe dish.");
    steps.push("Microwave in short bursts, stirring in between, until hot.");
    steps.push("Rest for a minute, then serve.");
  } else if (/\bsalad|salsa|dressing\b/i.test(title)) {
    steps.push("Chop or slice anything that needs it.");
    steps.push("Toss everything together and season.");
    steps.push("Serve right away.");
  } else {
    steps.push("Prep anything that needs chopping.");
    steps.push("Warm a pan and cook the ingredients until done, starting with whatever takes longest.");
    steps.push("Taste, adjust the seasoning, and serve " + title + ".");
  }
  return steps;
}

function keepSteps(recipe) {
  const steps = recipe && Array.isArray(recipe.steps) ? recipe.steps : [];
  return steps.map((step) => {
    if (typeof step === "string") {
      const text = clip(step, 500);
      return text || null;
    }
    if (!step || typeof step !== "object") return null;
    const text = clip(step.text || step.step, 500);
    if (!text) return null;
    return step.image ? { text, image: step.image } : text;
  }).filter(Boolean);
}

export function normalizeDraft(item) {
  const source = item && typeof item === "object" ? item : {};
  const minutes = Number(source.minutes);
  const servings = Number(source.servings);
  const filled = source.partsFilled;
  return {
    id: clip(source.id, 40),
    title: clip(source.title, 120),
    summary: clip(source.summary, 400),
    cuisine: clip(source.cuisine, 80),
    notes: clip(source.notes, 600),
    heat: ["microwave", "stovetop", "oven"].includes(source.heat) ? source.heat : "",
    chapter: clip(source.chapter, 40),
    image: source.image || null,
    image_query: clip(source.image_query || source.title, 120),
    tastes: Array.isArray(source.tastes) ? source.tastes.map((taste) => clip(taste, 40)).filter(Boolean).slice(0, 6) : [],
    source: source.source === "ai" ? "ai" : source.source === "user" ? "user" : "",
    minutes: Number.isFinite(minutes) && minutes > 0 ? Math.min(600, Math.round(minutes)) : null,
    servings: Number.isFinite(servings) && servings > 0 ? Math.min(24, Math.round(servings)) : null,
    servingsEstimated: source.servingsEstimated === true,
    minutesEstimated: source.minutesEstimated === true,
    partsNote: clip(source.partsNote, 240),
    partsError: clip(source.partsError, 240),
    partsFilled: filled === "ingredients" || filled === "steps" || filled === "both" ? filled : "",
    ingredients: namedIngredients(source),
    steps: keepSteps(source)
  };
}

function estimateMinutes(recipe) {
  const text = stepTexts(recipe).join(" ").toLowerCase();
  if (/bake|roast/.test(text) || recipe.heat === "oven") return 35;
  if (/simmer|stew/.test(text)) return 30;
  if (/boil/.test(text)) return 20;
  if (recipe.heat === "microwave") return 8;
  return Math.min(60, 8 + Math.max(1, stepTexts(recipe).length) * 4);
}

function fillEstimates(recipe) {
  recipe.ingredients = namedIngredients(recipe).map((item) => {
    if (item.amount) return item;
    const amount = estimateFor(item.name);
    return amount ? { ...item, amount } : item;
  });
  if (!recipe.servings) {
    recipe.servings = 4;
    recipe.servingsEstimated = true;
  }
  if (!recipe.minutes) {
    recipe.minutes = estimateMinutes(recipe);
    recipe.minutesEstimated = true;
  }
  return recipe;
}

export function completeLocally(recipe) {
  const draft = normalizeDraft(recipe);
  const gaps = sectionGaps(draft);
  let filled = "";
  if (gaps.ingredients) {
    const inferred = inferIngredients(draft);
    if (inferred.length) {
      draft.ingredients = inferred;
      filled = "ingredients";
    }
  }
  if (gaps.steps && namedIngredients(draft).length) {
    draft.steps = draftSteps(draft);
    filled = filled ? "both" : "steps";
  }
  fillEstimates(draft);
  if (filled) {
    draft.partsFilled = filled;
    if (!draft.partsNote) {
      draft.partsNote = filled === "steps"
        ? "Steps were written from the ingredients. Anything marked estimated is a guess."
        : "Ingredients were taken from the method. Anything marked estimated is a guess.";
    }
  }
  return draft;
}

function modelIngredients(value) {
  const list = Array.isArray(value) ? value : [];
  return list.map((entry) => {
    const name = clip(entry && (entry.name || entry.item), 80);
    if (!name) return null;
    const amount = clip(entry && (entry.amount || entry.qty), 80);
    const estimated = Boolean(entry && (entry.estimated || entry.guess));
    return { name, amount: amount ? (estimated ? estimatedAmount(amount) : amount) : "", from_list: false };
  }).filter(Boolean).slice(0, 40);
}

function modelSteps(value) {
  const list = Array.isArray(value) ? value : [];
  return list.map((step) => clip(typeof step === "string" ? step : step && (step.text || step.step), 500)).filter(Boolean).slice(0, 16);
}

export function applyModelFill(recipe, fill) {
  const draft = normalizeDraft(recipe);
  const gaps = sectionGaps(draft);
  const extra = fill && typeof fill === "object" ? fill : {};
  const incomingIngredients = modelIngredients(extra.ingredients);
  const incomingSteps = modelSteps(extra.steps);
  if (gaps.ingredients && incomingIngredients.length) {
    draft.ingredients = incomingIngredients.map((item) => ({
      ...item,
      amount: item.amount ? estimatedAmount(item.amount) : estimateFor(item.name)
    }));
    draft.partsFilled = "ingredients";
  }
  if (gaps.steps && incomingSteps.length) {
    draft.steps = incomingSteps;
    draft.partsFilled = draft.partsFilled === "ingredients" ? "both" : "steps";
  }
  if (!gaps.ingredients && incomingIngredients.length) {
    const byName = new Map(incomingIngredients.map((item) => [item.name.toLowerCase(), item]));
    draft.ingredients = draft.ingredients.map((item) => {
      if (item.amount) return item;
      const match = byName.get(item.name.toLowerCase());
      if (!match || !match.amount) return item;
      return { ...item, amount: estimatedAmount(match.amount) };
    });
  }
  const servings = Number(extra.servings);
  const minutes = Number(extra.minutes);
  if (!draft.servings && Number.isFinite(servings) && servings > 0) {
    draft.servings = Math.min(24, Math.round(servings));
    draft.servingsEstimated = true;
  }
  if (!draft.minutes && Number.isFinite(minutes) && minutes > 0) {
    draft.minutes = Math.min(600, Math.round(minutes));
    draft.minutesEstimated = true;
  }
  const done = completeLocally(draft);
  if (draft.partsFilled && !done.partsError) done.partsError = "";
  return done;
}
