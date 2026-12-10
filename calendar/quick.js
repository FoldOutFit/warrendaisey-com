/* Natural-language quick add. Eastern dates come from the clock helpers
   the page already uses, so this file does not guess the time zone. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CalQuick = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var WEEK = [
    { re: /^sun(day)?$/, index: 0 },
    { re: /^mon(day)?$/, index: 1 },
    { re: /^tue(s|sday)?$/, index: 2 },
    { re: /^wed(nesday)?$/, index: 3 },
    { re: /^thu(rs|rsday)?$/, index: 4 },
    { re: /^fri(day)?$/, index: 5 },
    { re: /^sat(urday)?$/, index: 6 }
  ];

  function weekdayIndex(word) {
    var text = String(word || "").toLowerCase();
    for (var i = 0; i < WEEK.length; i++) if (WEEK[i].re.test(text)) return WEEK[i].index;
    return -1;
  }

  function soonest(index, todayIndex, addDays, today, forceNext) {
    var delta = (index - todayIndex + 7) % 7;
    if (forceNext && delta === 0) delta = 7;
    else if (forceNext) delta += 7;
    return addDays(today, delta);
  }

  function mer(value) {
    if (!value) return "";
    var text = String(value).toLowerCase().replace(/\./g, "");
    if (text === "am" || text === "pm") return text;
    return "";
  }

  function toMinutes(hour, minute, marker, inherited) {
    var h = Number(hour);
    var m = Number(minute || 0);
    if (!Number.isFinite(h) || !Number.isFinite(m) || h > 24 || m > 59) return null;
    var which = mer(marker) || mer(inherited);
    if (which) {
      if (h > 12) return null;
      if (which === "pm" && h < 12) h += 12;
      if (which === "am" && h === 12) h = 0;
      return h * 60 + m;
    }
    if (h >= 13 && h <= 23) return h * 60 + m;
    if (h === 24) return m === 0 ? 24 * 60 : null;
    if (h === 0) return m;
    if (h >= 1 && h <= 6) h += 12;
    return h * 60 + m;
  }

  function parse(text, clock) {
    var raw = String(text || "").replace(/\s+/g, " ").trim();
    if (raw.length < 2) return { error: "Try “lunch with Sam Fri 1pm” or “dentist tomorrow 3–4”." };
    if (!clock || !clock.today || !clock.addDays || !clock.weekday) return { error: "The calendar clock isn’t ready." };
    var rest = raw;
    var day = null;
    var next = rest.match(/\bnext\s+(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/i);
    if (next) {
      day = soonest(weekdayIndex(next[1]), clock.weekday(clock.today), clock.addDays, clock.today, true);
      rest = rest.replace(next[0], " ");
    } else {
      var named = rest.match(/\b(today|tomorrow|tonight|sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/i);
      if (named) {
        var word = named[1].toLowerCase();
        if (word === "today" || word === "tonight") day = clock.today;
        else if (word === "tomorrow") day = clock.addDays(clock.today, 1);
        else day = soonest(weekdayIndex(word), clock.weekday(clock.today), clock.addDays, clock.today, false);
        rest = rest.replace(named[0], " ");
      }
    }
    if (!day) day = clock.today;
    var range = rest.match(/(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i);
    var single = !range && rest.match(/(?:\bat\s+)?(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/i);
    var allDay = !range && !single && !/\btonight\b/i.test(raw);
    var startMin = 0;
    var endMin = 0;
    var endYmd = day;
    if (range) {
      startMin = toMinutes(range[1], range[2], range[3], range[6]);
      endMin = toMinutes(range[4], range[5], range[6], range[3]);
      rest = rest.replace(range[0], " ");
    } else if (single) {
      startMin = toMinutes(single[1], single[2], single[3], "");
      endMin = startMin + 60;
      rest = rest.replace(single[0], " ");
    } else if (/\btonight\b/i.test(raw)) {
      startMin = 19 * 60;
      endMin = 20 * 60;
    }
    if (!allDay && (startMin == null || endMin == null)) return { error: "That time didn’t make sense." };
    if (!allDay && endMin <= startMin) {
      if (endMin + 12 * 60 > startMin && endMin + 12 * 60 <= 24 * 60) endMin += 12 * 60;
      else {
        endYmd = clock.addDays(day, 1);
        if (endMin <= startMin) endMin += 24 * 60;
        endMin -= 24 * 60;
      }
    }
    if (!allDay && endMin >= 24 * 60) {
      endYmd = clock.addDays(day, 1);
      endMin -= 24 * 60;
    }
    var title = rest.replace(/\s+/g, " ").replace(/^[\s,.-]+|[\s,.-]+$/g, "");
    if (!title) return { error: "Add a name, like “dentist tomorrow 3–4”." };
    title = title.charAt(0).toUpperCase() + title.slice(1);
    if (allDay) return { title: title, allDay: true, startYmd: day, endYmd: clock.addDays(day, 1), startMin: 0, endMin: 0 };
    return { title: title, allDay: false, startYmd: day, endYmd: endYmd, startMin: startMin, endMin: endMin };
  }

  return { parse: parse };
});
