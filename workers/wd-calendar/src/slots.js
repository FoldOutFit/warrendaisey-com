const TZ = "America/New_York";
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function parts(date) {
  const map = {};
  new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23"
  }).formatToParts(date).forEach((part) => {
    map[part.type] = part.value;
  });
  if (map.hour === "24") map.hour = "00";
  return map;
}

export function ymd(date) {
  const part = parts(date);
  return part.year + "-" + part.month + "-" + part.day;
}

export function instant(ymdStr, hour, minute) {
  const bits = String(ymdStr).split("-");
  const y = Number(bits[0]);
  const m = Number(bits[1]);
  const d = Number(bits[2]);
  let dt = new Date(Date.UTC(y, m - 1, d, hour || 0, minute || 0, 0));
  const want = Date.UTC(y, m - 1, d, hour || 0, minute || 0, 0);
  for (let i = 0; i < 4; i++) {
    const part = parts(dt);
    const got = Date.UTC(Number(part.year), Number(part.month) - 1, Number(part.day), Number(part.hour), Number(part.minute), Number(part.second));
    const diff = want - got;
    if (diff === 0) return dt;
    dt = new Date(dt.getTime() + diff);
  }
  return dt;
}

export function addDays(ymdStr, n) {
  return ymd(new Date(instant(ymdStr, 12, 0).getTime() + n * 86400000));
}

export function weekdayKey(ymdStr) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(instant(ymdStr, 12, 0));
  return { Sun: "sun", Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu", Fri: "fri", Sat: "sat" }[name] || "sun";
}

export function wallStamp(date) {
  const part = parts(date);
  return part.year + "-" + part.month + "-" + part.day + "T" + part.hour + ":" + part.minute + ":00";
}

function hhmm(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export function defaultHours() {
  const week = ["mon", "tue", "wed", "thu", "fri"];
  const hours = {};
  DAYS.forEach((day) => { hours[day] = []; });
  week.forEach((day) => { hours[day] = [["09:00", "17:00"]]; });
  return hours;
}

export function cleanHours(input) {
  const base = defaultHours();
  if (!input || typeof input !== "object") return base;
  DAYS.forEach((day) => {
    const ranges = Array.isArray(input[day]) ? input[day].slice(0, 4) : [];
    const clean = [];
    ranges.forEach((range) => {
      if (!Array.isArray(range) || range.length < 2) return;
      const start = hhmm(range[0]);
      const end = hhmm(range[1]);
      if (start == null || end == null || end - start < 15) return;
      clean.push([range[0], range[1]]);
    });
    base[day] = clean;
  });
  return base;
}

function overlaps(start, end, busy, bufferMs) {
  const lead = start - bufferMs;
  const tail = end + bufferMs;
  return busy.some((block) => block.end > lead && block.start < tail);
}

export function buildSlots(options) {
  const now = options.now instanceof Date ? options.now : new Date(options.now || Date.now());
  const durationMin = clamp(options.durationMin, 15, 240, 30);
  const bufferMin = clamp(options.bufferMin, 0, 120, 0);
  const noticeMin = clamp(options.noticeMin, 0, 14 * 24 * 60, 120);
  const horizonDays = clamp(options.horizonDays, 1, 60, 14);
  const hours = cleanHours(options.workingHours);
  const busy = (options.busy || []).map((block) => ({
    start: Date.parse(block.start),
    end: Date.parse(block.end)
  })).filter((block) => Number.isFinite(block.start) && Number.isFinite(block.end) && block.end > block.start);
  const earliest = now.getTime() + noticeMin * 60000;
  const bufferMs = bufferMin * 60000;
  const durationMs = durationMin * 60000;
  const stepMs = durationMs + bufferMs;
  const today = ymd(now);
  const slots = [];
  for (let i = 0; i < horizonDays; i++) {
    const day = addDays(today, i);
    const ranges = hours[weekdayKey(day)] || [];
    ranges.forEach((range) => {
      const open = hhmm(range[0]);
      const close = hhmm(range[1]);
      let cursor = instant(day, Math.floor(open / 60), open % 60).getTime();
      const limit = instant(day, Math.floor(close / 60), close % 60).getTime();
      while (cursor + durationMs <= limit && slots.length < 80) {
        const slotEnd = cursor + durationMs;
        if (cursor >= earliest && !overlaps(cursor, slotEnd, busy, bufferMs)) {
          slots.push({ start: new Date(cursor).toISOString(), end: new Date(slotEnd).toISOString() });
        }
        cursor += stepMs;
      }
    });
  }
  return { durationMin, bufferMin, noticeMin, horizonDays, slots };
}

export function stillOpen(offered, busy, bufferMin, now) {
  const blocks = (busy || []).map((block) => ({
    start: Date.parse(block.start),
    end: Date.parse(block.end)
  })).filter((block) => Number.isFinite(block.start) && block.end > block.start);
  const bufferMs = clamp(bufferMin, 0, 120, 0) * 60000;
  const earliest = (now instanceof Date ? now : new Date(now || Date.now())).getTime();
  return (offered || []).filter((slot) => {
    const start = Date.parse(slot.start);
    const end = Date.parse(slot.end);
    return Number.isFinite(start) && end > start && start >= earliest && !overlaps(start, end, blocks, bufferMs);
  }).slice(0, 40);
}

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}
