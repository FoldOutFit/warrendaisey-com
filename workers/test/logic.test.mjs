import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { asRecipes, extractJson } from "../lib/jsontext.js";
import { readFileSync } from "node:fs";
import { buildSlots, stillOpen } from "../wd-calendar/src/slots.js";
import { eventBody } from "../wd-calendar/src/index.js";
import { assignChapter, packBook, photoRecipe, unpackBook, sanitizeBook } from "../lib/recipesbook.js";
import { collectPhotoImages, combineReadings, finishRecipe, modelNeedsAgreement, parseRecipeText, withAgreement } from "../wd-recipes/src/index.js";
import { completeLocally } from "../lib/recipeparts.js";
import { assignFrames, parseVideoUrl, readJsonString, youtubeDescription } from "../wd-recipes/src/video.js";
import { authorize } from "../lib/http.js";
import { parseFeed } from "../lib/rss.js";
import { mergeFeed } from "../wd-ai-news/src/merge.js";

test("extractJson accepts an object reply and trailing commas", () => {
  const already = { recipes: [{ title: "Soup" }] };
  assert.equal(extractJson(already), already);
  const parsed = extractJson('{"recipes":[{"title":"Soup","steps":["Simmer.",],}],}');
  assert.equal(parsed.recipes[0].title, "Soup");
  assert.equal(parsed.recipes[0].steps[0], "Simmer.");
});

test("extractJson reads a fenced recipe payload", () => {
  const parsed = extractJson('```json\n{"recipes":[{"title":"Soup","ingredients":[{"name":"rice","amount":"150 g","from_list":true}],"steps":["Simmer."]}]}\n```');
  const recipes = asRecipes(parsed);
  assert.equal(recipes.length, 1);
  assert.equal(recipes[0].ingredients[0].amount, "150 g");
  assert.equal(recipes[0].ingredients[0].from_list, true);
});

test("parseFeed reads RSS and Atom links", () => {
  const rss = `<?xml version="1.0"?><rss><channel><item><title>Hello</title><link>https://example.com/a</link><pubDate>Fri, 05 Dec 2026 12:00:00 GMT</pubDate><description><![CDATA[A <b>note</b>]]></description></item></channel></rss>`;
  const atom = `<?xml version="1.0"?><feed><entry><title>Atom</title><link href="https://example.com/b"/><updated>2026-12-05T12:00:00Z</updated><summary>Short</summary></entry></feed>`;
  const items = parseFeed(rss, "RSS").concat(parseFeed(atom, "Atom"));
  assert.equal(items.length, 2);
  assert.equal(items[0].url, "https://example.com/a");
  assert.equal(items[0].summary, "A note");
  assert.equal(items[1].source, "Atom");
});

test("mergeFeed keeps the standing leader list", () => {
  const previous = { categories: { new: [], major: [], leaders: [{ id: "grok", title: "Grok", summary: "Current", source: "xAI", url: "https://grok.com/model", date: "2026-12-05", why: "Current" }], tools: [], research: [] } };
  const next = mergeFeed(previous, { new: [{ title: "New model", summary: "Out", source: "Lab", url: "https://example.com/new", date: "2026-12-05", why: "Launch" }], leaders: [{ title: "Should not replace", url: "https://example.com/no", summary: "x", source: "x", date: "2026-12-05", why: "x" }] }, "2026-12-05T12:00:00Z");
  assert.equal(next.categories.leaders[0].title, "Grok");
  assert.equal(next.categories.new[0].title, "New model");
});

test("eastern calendar days stay on the New York clock", () => {
  const { instant, ymd, addDays, weekStart, coversInstant, spanOnDay, hourWindow, minutes } = createRequire(import.meta.url)("../../calendar/layout.js");
  const morning = instant("2026-12-10", 9, 30);
  assert.equal(ymd(morning), "2026-12-10");
  assert.equal(minutes(morning), 9 * 60 + 30);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(weekStart("2026-12-10"), "2026-12-06");
  const late = instant("2026-12-10", 23, 0).getTime();
  const early = instant("2026-12-11", 1, 0).getTime();
  assert.equal(coversInstant(late, early, "2026-12-10"), true);
  assert.equal(coversInstant(late, early, "2026-12-11"), true);
  assert.equal(coversInstant(late, early, "2026-12-12"), false);
  const span = spanOnDay(late, early, "2026-12-11");
  assert.equal(span.startMin, 0);
  assert.equal(span.endMin, 60);
  const windowed = hourWindow([{ startMin: 6 * 60, endMin: 7 * 60 }], 19 * 60, true);
  assert.equal(windowed.startHour, 6);
  assert.equal(windowed.endHour, 20);
  const tripStart = instant("2026-12-09", 21, 30).getTime();
  const tripEnd = instant("2026-12-11", 8, 15).getTime();
  assert.equal(coversInstant(tripStart, tripEnd, "2026-12-09"), true);
  assert.equal(coversInstant(tripStart, tripEnd, "2026-12-10"), true);
  assert.equal(coversInstant(tripStart, tripEnd, "2026-12-11"), true);
  assert.equal(coversInstant(tripStart, tripEnd, "2026-12-12"), false);
  const middle = spanOnDay(tripStart, tripEnd, "2026-12-10");
  assert.equal(middle.startMin, 0);
  assert.ok(middle.endMin >= 24 * 60 - 1);
  const arrival = spanOnDay(tripStart, tripEnd, "2026-12-11");
  assert.equal(arrival.startMin, 0);
  assert.equal(arrival.endMin, 8 * 60 + 15);
  assert.equal(ymd(instant("2026-03-08", 12, 0)), "2026-03-08");
  assert.equal(ymd(instant("2026-11-01", 12, 0)), "2026-11-01");
});

test("overlapping events sit in different columns", () => {
  const { place } = createRequire(import.meta.url)("../../calendar/layout.js");
  const hour = 60 * 60 * 1000;
  const office = { start: 9 * hour, end: 11 * hour };
  const lab = { start: 10 * hour, end: 12 * hour };
  const later = { start: 13 * hour, end: 14 * hour };
  place([office, lab, later]);
  assert.equal(office.cols, 2);
  assert.equal(lab.cols, 2);
  assert.notEqual(office.col, lab.col);
  assert.equal(later.cols, 1);
});

test("scheduling slots skip busy time and honor notice", () => {
  const now = new Date("2026-12-09T15:00:00.000Z");
  const open = buildSlots({
    now,
    durationMin: 30,
    bufferMin: 0,
    noticeMin: 60,
    horizonDays: 1,
    workingHours: { wed: [["09:00", "12:00"]] },
    busy: [{ start: "2026-12-09T15:00:00.000Z", end: "2026-12-09T16:00:00.000Z" }]
  });
  const starts = open.slots.map((slot) => slot.start);
  assert.equal(starts.includes("2026-12-09T14:00:00.000Z"), false);
  assert.equal(starts.includes("2026-12-09T15:00:00.000Z"), false);
  assert.equal(starts.includes("2026-12-09T16:00:00.000Z"), true);
  const held = stillOpen([
    { start: "2026-12-09T16:00:00.000Z", end: "2026-12-09T16:30:00.000Z" },
    { start: "2026-12-09T17:00:00.000Z", end: "2026-12-09T17:30:00.000Z" }
  ], [{ start: "2026-12-09T17:00:00.000Z", end: "2026-12-09T17:30:00.000Z" }], 0, now);
  assert.equal(held.length, 1);
  assert.equal(held[0].start, "2026-12-09T16:00:00.000Z");
});

test("asRecipes keeps a cook's note", () => {
  const recipes = asRecipes({ recipes: [{ title: "Soup", notes: " Rest it. ", ingredients: [{ name: "rice", amount: "150 g" }], steps: ["Simmer."] }] });
  assert.equal(recipes[0].notes, "Rest it.");
});

test("sanitizeBook stores a cookbook page and drops a bad photo", () => {
  const book = sanitizeBook({
    updatedAt: 10,
    recipes: [
      { id: "ok", title: "Soup", notes: "Tomorrow.", ingredients: [{ name: "rice", amount: "150 g" }], steps: ["Simmer."], image: { url: "https://example.com/soup.jpg", source: "url" } },
      { id: "bad", title: "Nope", ingredients: [{ name: "rice", amount: "1" }], steps: ["Cook."], image: { url: "javascript:alert(1)" } },
      { id: "ok", title: "Duplicate", ingredients: [{ name: "rice", amount: "1" }], steps: ["Cook."] },
      { title: "No steps", ingredients: [{ name: "rice", amount: "1" }], steps: [] }
    ]
  });
  assert.equal(book.recipes.length, 3);
  assert.equal(book.recipes[0].notes, "Tomorrow.");
  assert.equal(book.recipes[0].image.url, "https://example.com/soup.jpg");
  assert.equal(book.recipes[1].image, null);
  assert.equal(book.recipes[2].title, "No steps");
  assert.equal(book.recipes[2].steps.length, 0);
  assert.equal(book.recipes[2].ingredients[0].name, "rice");
});

test("assignChapter files the food before the appliance", () => {
  assert.equal(assignChapter({ title: "Crispy lime chicken", heat: "microwave", ingredients: [{ name: "chicken thighs" }], steps: ["Cook."] }), "chicken");
  assert.equal(assignChapter({ title: "Pancakes", ingredients: [{ name: "flour" }], steps: ["Flip."] }), "breakfast");
  assert.equal(assignChapter({ title: "Weeknight spaghetti", ingredients: [{ name: "pasta" }], steps: ["Boil."] }), "pasta");
  assert.equal(assignChapter({ title: "Salmon", ingredients: [{ name: "salmon" }], steps: ["Roast."] }), "seafood");
  assert.equal(assignChapter({ title: "Leftover bowl", heat: "microwave", ingredients: [{ name: "rice" }], steps: ["Heat."] }), "microwave");
});

test("sanitizeBook keeps the cooking method and fills a missing chapter", () => {
  const book = sanitizeBook({ updatedAt: 5, recipes: [{ id: "a", title: "Cookies", heat: "oven", ingredients: [{ name: "flour", amount: "200 g" }], steps: ["Bake."] }] });
  assert.equal(book.recipes[0].heat, "oven");
  assert.equal(book.recipes[0].chapter, "desserts");
});

test("photoRecipe marks a dish as a guess and keeps a written card", () => {
  const guess = photoRecipe({ kind: "dish", title: "Roast chicken", ingredients: [{ name: "chicken", amount: "1" }], steps: ["Roast it."] });
  assert.equal(guess.guess, true);
  assert.equal(guess.recipe.chapter, "chicken");
  const card = photoRecipe({ kind: "card", title: "Pancakes", heat: "stovetop", ingredients: [{ name: "flour", amount: "200 g" }], steps: ["Flip."] });
  assert.equal(card.kind, "card");
  assert.equal(card.guess, false);
  assert.equal(card.recipe.chapter, "breakfast");
  assert.equal(photoRecipe({ kind: "dish", title: "Nope", steps: [] }), null);
});

test("packBook round-trips a data-url photo through KV-shaped keys", () => {
  const url = "data:image/jpeg;base64," + "a".repeat(80);
  const packed = packBook({ updatedAt: 20, recipes: [{ id: "pic", title: "Pie", ingredients: [{ name: "flour", amount: "200 g" }], steps: ["Bake."], image: { url, source: "upload" } }] });
  assert.equal(packed.index.recipes[0].image.url, "");
  assert.equal(packed.index.imgRefs[0], "pic");
  assert.equal(packed.images.pic, url);
  const back = unpackBook(packed.index, packed.images);
  assert.equal(back.recipes[0].image.url, url);
  assert.equal(back.recipes[0].image.source, "upload");
});

function liveWorkerEventBody(input) {
  if (!input || typeof input !== "object") return { error: "Missing event." };
  const title = String(input.title || "").trim();
  if (!title || title.length > 300) return { error: "Add a title under 300 characters." };
  const allDay = Boolean(input.allDay);
  const start = String(input.start || "");
  const end = String(input.end || "");
  const zone = String(input.timeZone || "UTC");
  if (!/^[\w/+.-]{1,64}$/.test(zone)) return { error: "Unknown time zone." };
  let googleStart;
  let googleEnd;
  if (allDay) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return { error: "All-day events need dates." };
    googleStart = { date: start };
    googleEnd = { date: end };
  } else {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(end)) {
      return { error: "Timed events need a start and end." };
    }
    googleStart = { dateTime: start, timeZone: zone };
    googleEnd = { dateTime: end, timeZone: zone };
  }
  const calendarId = String(input.calendarId || "primary");
  if (calendarId.length > 240) return { error: "Unknown calendar." };
  return {
    calendarId,
    body: {
      summary: title,
      location: String(input.location || "").slice(0, 500),
      description: String(input.description || "").slice(0, 8000),
      start: googleStart,
      end: googleEnd
    }
  };
}

function clientPayload(item) {
  const { ymd, parts } = createRequire(import.meta.url)("../../calendar/layout.js");
  const body = {
    calendarId: item.calendarId || "primary",
    title: item.title,
    location: item.location || "",
    description: item.description || "",
    allDay: !!item.allDay,
    timeZone: "America/New_York"
  };
  if (item.allDay) {
    body.start = ymd(item.start);
    body.end = ymd(item.end);
  } else {
    const stamp = (date) => {
      const part = parts(date);
      return part.year + "-" + part.month + "-" + part.day + "T" + part.hour + ":" + part.minute + ":00";
    };
    body.start = stamp(item.start);
    body.end = stamp(item.end);
  }
  body.guests = item.guests || [];
  body.meet = !!item.addMeet;
  body.sendInvites = false;
  return body;
}

test("quick add understands the phrases Warren asked for", () => {
  const { parse } = createRequire(import.meta.url)("../../calendar/quick.js");
  const { addDays, label } = createRequire(import.meta.url)("../../calendar/layout.js");
  const clock = {
    today: "2026-12-09",
    addDays,
    weekday: (ymd) => ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[label(ymd, { weekday: "short" })])
  };
  const lunch = parse("lunch with Sam Fri 1pm", clock);
  assert.equal(lunch.title, "Lunch with Sam");
  assert.equal(lunch.allDay, false);
  assert.equal(lunch.startYmd, "2026-12-11");
  assert.equal(lunch.startMin, 13 * 60);
  assert.equal(lunch.endMin, 14 * 60);
  const dentist = parse("dentist tomorrow 3-4", clock);
  assert.equal(dentist.title, "Dentist");
  assert.equal(dentist.startYmd, "2026-12-10");
  assert.equal(dentist.startMin, 15 * 60);
  assert.equal(dentist.endMin, 16 * 60);
  const birthday = parse("birthday Saturday", clock);
  assert.equal(birthday.allDay, true);
  assert.equal(birthday.startYmd, "2026-12-12");
  assert.equal(birthday.endYmd, "2026-12-13");
});

test("the live calendar worker accepts basic create and edit payloads", () => {
  const { instant } = createRequire(import.meta.url)("../../calendar/layout.js");
  const sameDay = liveWorkerEventBody(clientPayload({
    title: "Office hours",
    location: "Room 118",
    calendarId: "primary",
    allDay: false,
    start: instant("2026-12-09", 9, 30),
    end: instant("2026-12-09", 10, 15),
    guests: [{ email: "sam@example.com" }],
    addMeet: true
  }));
  assert.equal(sameDay.body.summary, "Office hours");
  assert.equal(sameDay.body.location, "Room 118");
  assert.equal(sameDay.body.start.dateTime, "2026-12-09T09:30:00");
  assert.equal(sameDay.body.start.timeZone, "America/New_York");
  assert.equal(sameDay.body.end.dateTime, "2026-12-09T10:15:00");
  assert.equal(sameDay.body.attendees, undefined);
  const span = liveWorkerEventBody(clientPayload({
    title: "Train home",
    calendarId: "work@group.calendar.google.com",
    allDay: false,
    start: instant("2026-12-09", 21, 30),
    end: instant("2026-12-10", 8, 15)
  }));
  assert.equal(span.calendarId, "work@group.calendar.google.com");
  assert.equal(span.body.start.dateTime, "2026-12-09T21:30:00");
  assert.equal(span.body.end.dateTime, "2026-12-10T08:15:00");
  const days = liveWorkerEventBody(clientPayload({
    title: "Conference",
    allDay: true,
    start: instant("2026-12-09", 0, 0),
    end: instant("2026-12-12", 0, 0)
  }));
  assert.equal(days.body.start.date, "2026-12-09");
  assert.equal(days.body.end.date, "2026-12-12");
});

test("eventBody forwards guests, Meet, repeat, color, and reminders", () => {
  const parsed = eventBody({
    title: "Lunch",
    start: "2026-12-11T13:00:00",
    end: "2026-12-11T14:00:00",
    timeZone: "America/New_York",
    guests: [{ email: "sam@example.com", name: "Sam" }],
    meet: true,
    recurrence: "RRULE:FREQ=WEEKLY",
    colorId: "7",
    reminderMinutes: 30,
    sendInvites: false
  });
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.body.attendees[0].email, "sam@example.com");
  assert.equal(parsed.body.recurrence[0], "RRULE:FREQ=WEEKLY");
  assert.equal(parsed.body.colorId, "7");
  assert.equal(parsed.body.reminders.overrides[0].minutes, 30);
  assert.equal(parsed.body.conferenceData.createRequest.conferenceSolutionKey.type, "hangoutsMeet");
  assert.equal(parsed.meet, true);
  assert.equal(parsed.sendUpdates, "none");
  const listed = readFileSync(new URL("../wd-calendar/src/index.js", import.meta.url), "utf8");
  assert.match(listed, /events\?singleEvents=true&orderBy=startTime&maxResults=250&conferenceDataVersion=1/);
});

test("a video link is recognised and frames land on visual steps", () => {
  assert.equal(parseVideoUrl("https://www.youtube.com/shorts/kRQ9FTQwrMw").platform, "youtube");
  assert.equal(parseVideoUrl("https://youtu.be/kRQ9FTQwrMw").id, "kRQ9FTQwrMw");
  assert.equal(parseVideoUrl("https://www.tiktok.com/@nytcooking/video/7376757919695605034").platform, "tiktok");
  assert.equal(parseVideoUrl("https://www.instagram.com/reel/DVY80PpgsRQ/").platform, "instagram");
  assert.equal(parseVideoUrl("https://example.com/nope").error.includes("YouTube"), true);
  assert.equal(readJsonString('{"shortDescription":"Line\\n1 cup flour"}', "shortDescription"), "Line\n1 cup flour");
  assert.match(youtubeDescription('{"attributedDescriptionBodyText":{"content":"Cookies\\n•1 cup flour\\nInstructions\\n1. Mix."}}'), /1 cup flour/);
  const steps = assignFrames(
    ["Mix the dough until it comes together.", "Bake until golden."],
    [{ url: "https://i.ytimg.com/vi/kRQ9FTQwrMw/sd1.jpg", page: "https://www.youtube.com/shorts/kRQ9FTQwrMw" }]
  );
  assert.equal(typeof steps[0], "object");
  assert.equal(steps[0].image.url.includes("sd1.jpg"), true);
  assert.equal(steps[1], "Bake until golden.");
  const packed = packBook({
    updatedAt: 3,
    recipes: [{
      id: "vid",
      title: "Cookies",
      ingredients: [{ name: "flour", amount: "1 cup" }],
      steps: [{ text: "Mix the dough.", image: { url: "data:image/jpeg;base64," + "b".repeat(40), source: "video" } }, "Bake."],
      image: { url: "https://i.ytimg.com/vi/kRQ9FTQwrMw/hqdefault.jpg", source: "video", credit: "The Bigley Basics", page: "https://www.youtube.com/shorts/kRQ9FTQwrMw" }
    }]
  });
  assert.equal(packed.images["vid:s0"].startsWith("data:image/jpeg"), true);
  assert.equal(packed.index.recipes[0].image.url.includes("ytimg.com"), true);
  const back = unpackBook(packed.index, packed.images);
  assert.equal(back.recipes[0].steps[0].text, "Mix the dough.");
  assert.equal(back.recipes[0].steps[0].image.url.startsWith("data:image/jpeg"), true);
  assert.equal(back.recipes[0].steps[1], "Bake.");
});

test("a one-line caption still yields ingredients and steps", () => {
  const parsed = parseRecipeText("Lemon linguine Ingredients: • Salt • 1 pound linguine • 8 tablespoons unsalted butter Step 1: Boil the pasta. Step 2: Melt the butter.");
  assert.equal(parsed.ingredients.some((item) => /linguine/.test(item.name)), true);
  assert.equal(parsed.steps.length, 2);
  assert.match(parsed.steps[0], /Boil/);
});

test("several photos of one recipe stay in page order", () => {
  const jpeg = "data:image/jpeg;base64," + "a".repeat(40);
  const one = collectPhotoImages({ image: jpeg });
  assert.equal(one.images.length, 1);
  assert.equal(collectPhotoImages({}).error, "Send a JPEG photo.");
  assert.equal(collectPhotoImages({ images: [jpeg, jpeg, jpeg, jpeg, jpeg, jpeg, jpeg] }).error, "Send up to 6 photos of one recipe.");
  const many = collectPhotoImages({ images: [jpeg, jpeg] });
  assert.equal(many.images.length, 2);
  const combined = combineReadings([
    { kind: "card", text: "Title: Soup\nIngredients\n2 cups stock" },
    { kind: "dish", text: "Looks like soup" },
    { kind: "card", text: "Steps\nSimmer." }
  ]);
  assert.equal(combined.kind, "card");
  assert.match(combined.text, /Page 1 \(written page\)/);
  assert.match(combined.text, /Page 2 \(dish photo\)/);
  assert.ok(combined.text.indexOf("Page 1") < combined.text.indexOf("Page 2"));
  assert.ok(combined.text.indexOf("Page 2") < combined.text.indexOf("Page 3"));
});

test("the vision model agreement is accepted once, then the photo is retried", async () => {
  const license = new Error("AiError: Model Agreement: Prior to using this model, you must submit the prompt 'agree'. By submitting ‘agree’, you agree to the license.");
  assert.equal(modelNeedsAgreement(license), true);
  assert.equal(modelNeedsAgreement(new Error("Workers AI could not read that photo.")), false);
  const calls = [];
  let photos = 0;
  const run = async (model, payload) => {
    calls.push(payload.prompt);
    if (payload.prompt === "agree") return { response: "ok" };
    photos += 1;
    if (photos === 1) throw license;
    return { response: '{"kind":"card","title":"Pancakes","ingredients":[{"name":"flour","amount":"200 g"}],"steps":["Flip."]}' };
  };
  const result = await withAgreement(run, "@cf/meta/llama-3.2-11b-vision-instruct", { prompt: "Read this photo" });
  assert.deepEqual(calls, ["Read this photo", "agree", "Read this photo"]);
  assert.match(result.response, /Pancakes/);
});

test("a method with no ingredient list still grows one", () => {
  const recipe = completeLocally({
    title: "Lemon garlic linguine",
    steps: ["Boil the linguine.", "Toss with lemon, garlic, and olive oil."]
  });
  const names = recipe.ingredients.map((item) => item.name.toLowerCase());
  assert.ok(names.includes("linguine"));
  assert.ok(names.includes("lemon"));
  assert.ok(names.includes("garlic"));
  assert.ok(names.includes("olive oil"));
  assert.equal(recipe.ingredients.find((item) => item.name.toLowerCase() === "water").amount, "");
  assert.match(recipe.ingredients.find((item) => item.name.toLowerCase() === "olive oil").amount, /estimated/);
  assert.equal(recipe.steps.length, 2);
  assert.equal(recipe.servingsEstimated, true);
});

test("ingredients with no method still grow steps", () => {
  const recipe = completeLocally({
    title: "Weeknight rice",
    heat: "stovetop",
    ingredients: [{ name: "rice", amount: "200 g" }, { name: "salt", amount: "" }],
    steps: []
  });
  assert.ok(recipe.steps.length >= 3);
  assert.equal(recipe.ingredients[0].amount, "200 g");
  assert.match(recipe.ingredients[1].amount, /1 tsp \(estimated\)/);
  assert.equal(recipe.partsFilled, "steps");
});

test("a complete recipe does not ask the model to rewrite it", async () => {
  let calls = 0;
  const env = { AI: { run: async () => { calls += 1; return { response: "{}" }; } } };
  const recipe = await finishRecipe(env, {
    title: "Soup",
    ingredients: [{ name: "rice", amount: "150 g" }],
    steps: ["Simmer."]
  });
  assert.equal(calls, 0);
  assert.equal(recipe.ingredients[0].amount, "150 g");
  assert.equal(recipe.steps[0], "Simmer.");
});

test("a missing ingredient list asks the model once and keeps the steps", async () => {
  let calls = 0;
  const env = {
    AI: {
      run: async () => {
        calls += 1;
        return { response: JSON.stringify({ ingredients: [{ name: "garlic", amount: "2 cloves", estimated: true }], steps: ["Ignore this."] }) };
      }
    }
  };
  const recipe = await finishRecipe(env, { title: "Garlic pasta", steps: ["Boil the pasta.", "Toss with garlic."] });
  assert.equal(calls, 1);
  assert.ok(recipe.ingredients.some((item) => /garlic/i.test(item.name)));
  assert.match(recipe.ingredients.find((item) => /garlic/i.test(item.name)).amount, /estimated/);
  assert.equal(recipe.steps[0], "Boil the pasta.");
  assert.equal(recipe.partsError, "");
});

test("authorize accepts only the assistant key hash", () => {
  const secret = "correct horse battery";
  const hex = createHash("sha256").update(secret, "utf8").digest("hex");
  const env = { ASSISTANT_KEY_SHA256: hex.toUpperCase() };
  const ok = authorize(new Request("https://worker.test/", { headers: { Authorization: "Bearer " + hex } }), env);
  const bad = authorize(new Request("https://worker.test/", { headers: { Authorization: "Bearer " + "ab".repeat(32) } }), env);
  const missing = authorize(new Request("https://worker.test/"), {});
  assert.equal(ok.ok, true);
  assert.equal(bad.status, 401);
  assert.equal(missing.status, 503);
});
