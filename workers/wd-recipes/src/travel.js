import { extractJson } from "../../lib/jsontext.js";

const KINDS = ["flight", "stay", "activity", "reservation", "transport", "note"];
const TEXT_MODELS = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.2-3b-instruct"];

export const SYSTEM = [
  "You turn travel confirmations, itineraries, and messages into one JSON object. No markdown.",
  "Return {title, start, end, stops, items}. Days and legs are filled in after you answer.",
  "start and end are YYYY-MM-DD or empty.",
  "stops is an array of {city, country, arrive, depart}: the cities the trip visits. arrive and depart are YYYY-MM-DD or empty. country is a common English name.",
  "items is an array of {kind, title, date, time, endDate, endTime, from, to, airline, flightNo, seat, confirmation, address, link, note}.",
  "kind is flight, stay, activity, reservation, transport, or note.",
  "Make one item for every individual scheduled thing, each with its own date and time: every flight segment, every hotel, and every small event in a day such as a tea ceremony, a museum visit, a tour, a class, a show, or a meal.",
  "flight: date and time are the local departure, endDate and endTime the local arrival; from and to are the airport codes or cities; airline, flightNo like TP202, seat if shown.",
  "stay: title is the hotel name; date and time are check-in, endDate and endTime are check-out; address if shown.",
  "activity: tours, ceremonies, museums, classes, shows, sights. reservation: restaurants and other bookings. transport: trains, buses, ferries, transfers, car rentals, with from and to.",
  "title is short, like Tea ceremony at Camellia or TAP TP202 Charlotte to Lisbon. address is the place or street address if shown.",
  "time and endTime are HH:MM in 24-hour form, or empty. Convert 3:30 PM to 15:30.",
  "Copy confirmation numbers, addresses, seats, and links exactly when they appear. Do not invent them."
].join(" ");

function clip(value, max) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function day(value) {
  const text = clip(value, 32);
  const iso = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[1] + "-" + iso[2] + "-" + iso[3];
  return "";
}

function clock(value) {
  const text = clip(value, 16);
  const ampm = text.match(/(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?/i);
  if (ampm) {
    let h = Number(ampm[1]) % 12;
    if (/p/i.test(ampm[3])) h += 12;
    return String(h).padStart(2, "0") + ":" + String(Math.min(59, Number(ampm[2] || 0))).padStart(2, "0");
  }
  const match = text.match(/(\d{1,2}):(\d{2})/);
  if (!match) return "";
  const hour = Math.min(23, Number(match[1]));
  const minute = Math.min(59, Number(match[2]));
  return String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
}

export function normalizeTrip(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const stops = (Array.isArray(source.stops) ? source.stops : []).slice(0, 12).map((stop) => ({
    city: clip(stop.city || stop.name, 80),
    country: clip(stop.country, 80),
    arrive: day(stop.arrive || stop.start),
    depart: day(stop.depart || stop.end)
  })).filter((stop) => stop.city);
  const items = (Array.isArray(source.items) ? source.items : []).slice(0, 40).map((item) => {
    const kind = KINDS.includes(item.kind) ? item.kind : "note";
    return {
      kind,
      title: clip(item.title || item.name, 140),
      date: day(item.date),
      time: clock(item.time),
      endDate: day(item.endDate || item.end),
      endTime: clock(item.endTime),
      from: clip(item.from || item.origin || item.departAirport, 60),
      to: clip(item.to || item.destination || item.arriveAirport, 60),
      airline: clip(item.airline, 40),
      flightNo: clip(item.flightNo || item.flight || item.number, 16),
      seat: clip(item.seat, 12),
      confirmation: clip(item.confirmation || item.conf, 40),
      address: clip(item.address, 180),
      link: /^https?:\/\//i.test(String(item.link || "")) ? clip(item.link, 300) : "",
      note: clip(item.note, 240)
    };
  }).map((item) => {
    if (!item.title && item.kind === "flight") item.title = [item.airline, item.flightNo, item.from && item.to ? item.from + " to " + item.to : ""].filter(Boolean).join(" ");
    return item;
  }).filter((item) => item.title);
  const dates = [day(source.start), day(source.end)].concat(stops.flatMap((stop) => [stop.arrive, stop.depart]), items.flatMap((item) => [item.date, item.endDate])).filter(Boolean).sort();
  const plan = buildPlan(stops, items, dates[0] || "");
  return {
    title: clip(source.title, 80) || (stops[0] && stops[0].city) || "Trip",
    start: dates[0] || "",
    end: dates[dates.length - 1] || "",
    stops,
    items,
    days: plan.days,
    legs: plan.legs
  };
}

function buildPlan(stops, items, fallbackDate) {
  const eventsByDay = {};
  function add(date, event) {
    if (!date) return;
    if (!eventsByDay[date]) eventsByDay[date] = [];
    eventsByDay[date].push(event);
  }
  stops.forEach((stop, index) => {
    add(stop.arrive || fallbackDate, { title: stop.city, time: "", kind: "place", place: stop.city, ref: "stop:" + index });
  });
  items.forEach((item, index) => {
    add(item.date, { title: item.title, time: item.time, kind: item.kind, place: item.address || "", ref: "item:" + index });
  });
  const days = Object.keys(eventsByDay).sort().map((date) => ({
    date,
    events: eventsByDay[date].sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99") || a.title.localeCompare(b.title))
  }));
  const legs = [];
  days.forEach((dayRow) => {
    for (let i = 1; i < dayRow.events.length; i++) {
      const from = dayRow.events[i - 1];
      const to = dayRow.events[i];
      let mode = "";
      if (to.kind === "flight") mode = "plane";
      else if (to.kind === "transport") mode = "train";
      legs.push({ day: dayRow.date, from: from.title, to: to.title, fromRef: from.ref, toRef: to.ref, mode, minutes: null, estimate: true });
    }
  });
  return { days, legs };
}

const MONTHS = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };

function findDay(text) {
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[1] + "-" + iso[2] + "-" + iso[3];
  const named = text.match(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(20\d{2})\b/i);
  if (named) return named[3] + "-" + MONTHS[named[2].slice(0, 3).toLowerCase()] + "-" + String(named[1]).padStart(2, "0");
  const us = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(20\d{2})\b/i);
  if (us) return us[3] + "-" + MONTHS[us[1].slice(0, 3).toLowerCase()] + "-" + String(us[2]).padStart(2, "0");
  return "";
}

function findClock(text) {
  const match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) || text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (!match) return "";
  if (match[3]) {
    let hour = Number(match[1]) % 12;
    if (/pm/i.test(match[3])) hour += 12;
    return String(hour).padStart(2, "0") + ":" + String(match[2] || "00").padStart(2, "0");
  }
  return String(match[1]).padStart(2, "0") + ":" + match[2];
}

function confirmOf(line) {
  return (line.match(/\b(?:conf(?:irmation)?|record locator|pnr)[:\s#-]*([A-Z0-9]{5,8})\b/i) || [])[1] || "";
}

export function fallbackParse(text) {
  const lines = String(text || "").split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const items = [];
  const stops = [];
  let last = null;
  lines.forEach((line) => {
    const flight = line.match(/\b([A-Z]{2})\s?(\d{2,4})\b/);
    const confirm = confirmOf(line);
    let made = null;
    if (flight && /flight|air|depart|airline/i.test(line)) {
      const route = line.match(/\b([A-Z]{3})\s*(?:→|->|–|-|to)\s*([A-Z]{3})\b/);
      const seat = line.match(/\bseat\s*:?\s*(\d{1,2}[A-K])\b/i);
      made = { kind: "flight", title: line.slice(0, 140), date: findDay(line), time: findClock(line), flightNo: flight[1] + flight[2], from: route ? route[1] : "", to: route ? route[2] : "", seat: seat ? seat[1] : "", confirmation: confirm };
    } else if (/hotel|check-?in|check-?out/i.test(line)) {
      made = { kind: "stay", title: line.slice(0, 140), date: findDay(line), time: findClock(line), address: /hotel|rua|street|ave|road/i.test(line) ? line.slice(0, 180) : "", confirmation: confirm };
    } else if (/train|tram|bus|ferry|transfer/i.test(line)) {
      made = { kind: "transport", title: line.slice(0, 140), date: findDay(line), time: findClock(line), confirmation: confirm };
    } else if (/reserv|dinner|lunch|breakfast|restaurant|table|tour|museum|walk|ceremony|class|show|visit|temple|garden|gallery|concert/i.test(line)) {
      made = { kind: /reserv|dinner|lunch|breakfast|restaurant|table/i.test(line) ? "reservation" : "activity", title: line.slice(0, 140), date: findDay(line), time: findClock(line), confirmation: confirm };
    }
    if (made) {
      items.push(made);
      last = made;
    } else if (last) {
      if (!last.date && findDay(line)) last.date = findDay(line);
      else if (last.date && !last.endDate && findDay(line) && findDay(line) !== last.date) last.endDate = findDay(line);
      if (!last.time && findClock(line)) last.time = findClock(line);
      else if (last.time && !last.endTime && findClock(line) && findClock(line) !== last.time) last.endTime = findClock(line);
      if (!last.confirmation && confirm) last.confirmation = confirm;
      const seatLine = line.match(/\bseat\s*:?\s*(\d{1,2}[A-K])\b/i);
      if (last.kind === "flight" && !last.seat && seatLine) last.seat = seatLine[1];
    }
    const to = line.match(/\bto\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/);
    if (to) stops.push({ city: to[1], arrive: findDay(line) || (last && last.date) || "" });
  });
  if (!items.length && !stops.length) return null;
  return normalizeTrip({ title: (stops[0] && stops[0].city) || "Imported trip", stops, items });
}

async function ask(env, model, text, jsonMode) {
  const payload = {
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: text }
    ],
    max_tokens: 1800,
    temperature: 0.1
  };
  if (jsonMode) payload.response_format = { type: "json_object" };
  const result = await env.AI.run(model, payload);
  const reply = result.response || result.result || result.text || result;
  return normalizeTrip(extractJson(reply));
}

export async function complete(env, text) {
  let last = "Workers AI did not answer.";
  for (const model of TEXT_MODELS) {
    for (const jsonMode of [true, false]) {
      try {
        const trip = await ask(env, model, text, jsonMode);
        if (trip.items.length || trip.stops.length) return { trip, source: "model" };
        last = "The model returned no flights, stays, or places.";
      } catch (err) {
        last = err.message || last;
      }
    }
  }
  const fallback = fallbackParse(text);
  if (fallback && (fallback.items.length || fallback.stops.length)) return { trip: fallback, source: "fallback" };
  throw new Error(last);
}
