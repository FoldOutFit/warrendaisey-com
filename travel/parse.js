/* Import contacts from an iPhone or Google Contacts vCard, or from a CSV. */
(function (global) {
  function unfold(text) {
    return String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "");
  }

  function unescapeText(value) {
    return String(value || "")
      .replace(/\\n/gi, "\n")
      .replace(/\\,/g, ",")
      .replace(/\\;/g, ";")
      .replace(/\\\\/g, "\\")
      .trim();
  }

  function splitSemi(value) {
    var out = [];
    var cur = "";
    var esc = false;
    for (var i = 0; i < value.length; i++) {
      var ch = value.charAt(i);
      if (esc) { cur += ch; esc = false; continue; }
      if (ch === "\\") { cur += ch; esc = true; continue; }
      if (ch === ";") { out.push(cur); cur = ""; continue; }
      cur += ch;
    }
    out.push(cur);
    return out.map(unescapeText);
  }

  function decodeQuoted(value) {
    try {
      var bytes = [];
      var text = String(value || "").replace(/=\n/g, "");
      for (var i = 0; i < text.length; i++) {
        if (text.charAt(i) === "=" && /^[0-9A-Fa-f]{2}/.test(text.slice(i + 1, i + 3))) {
          bytes.push(parseInt(text.slice(i + 1, i + 3), 16));
          i += 2;
        } else bytes.push(text.charCodeAt(i));
      }
      if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
      return String.fromCharCode.apply(null, bytes);
    } catch (e) {
      return value;
    }
  }

  function blankContact() {
    return {
      name: "",
      org: "",
      phones: [],
      emails: [],
      address: { street: "", city: "", region: "", postal: "", country: "", formatted: "" },
      note: ""
    };
  }

  function vcard(text) {
    var cards = [];
    var current = null;
    unfold(text).split("\n").forEach(function (line) {
      var upper = line.toUpperCase();
      if (upper === "BEGIN:VCARD") { current = blankContact(); return; }
      if (upper === "END:VCARD") {
        if (current && (current.name || current.emails.length || current.phones.length || current.address.city || current.address.country)) {
          cards.push(current);
        }
        current = null;
        return;
      }
      if (!current || !line || line.charAt(0) === "#") return;
      var cut = line.indexOf(":");
      if (cut < 1) return;
      var left = line.slice(0, cut);
      var raw = line.slice(cut + 1);
      var bits = left.split(";");
      var name = bits[0].replace(/^item\d+\./i, "").toUpperCase();
      if (name === "PHOTO" || name === "LOGO" || name === "SOUND") return;
      var params = {};
      bits.slice(1).forEach(function (bit) {
        var eq = bit.indexOf("=");
        if (eq === -1) params[bit.toUpperCase()] = true;
        else params[bit.slice(0, eq).toUpperCase()] = bit.slice(eq + 1);
      });
      var value = params.ENCODING === "QUOTED-PRINTABLE" || params.ENCODING === "Q" ? decodeQuoted(raw) : raw;
      if (name === "FN" && !current.name) current.name = unescapeText(value);
      else if (name === "N" && !current.name) {
        var parts = splitSemi(value);
        current.name = [parts[1], parts[0]].filter(Boolean).join(" ").trim();
      } else if (name === "ORG" && !current.org) current.org = splitSemi(value)[0] || "";
      else if (name === "TEL") {
        var phone = unescapeText(value);
        if (phone) current.phones.push(phone);
      } else if (name === "EMAIL") {
        var email = unescapeText(value);
        if (email) current.emails.push(email);
      } else if (name === "NOTE") current.note = unescapeText(value);
      else if (name === "ADR") {
        var adr = splitSemi(value);
        while (adr.length < 7) adr.push("");
        var street = [adr[0], adr[1], adr[2]].filter(Boolean).join(" ");
        var formatted = [street, adr[3], adr[4], adr[5], adr[6]].filter(Boolean).join(", ");
        var better = formatted.length >= (current.address.formatted || "").length;
        if (better) {
          current.address = {
            street: street,
            city: adr[3] || "",
            region: adr[4] || "",
            postal: adr[5] || "",
            country: adr[6] || "",
            formatted: formatted
          };
        }
      }
    });
    return cards;
  }

  function parseCsv(text) {
    var rows = [];
    var row = [];
    var cell = "";
    var quote = false;
    var src = String(text || "").replace(/^\uFEFF/, "");
    for (var i = 0; i < src.length; i++) {
      var ch = src.charAt(i);
      if (quote) {
        if (ch === '"') {
          if (src.charAt(i + 1) === '"') { cell += '"'; i++; }
          else quote = false;
        } else cell += ch;
        continue;
      }
      if (ch === '"') { quote = true; continue; }
      if (ch === ",") { row.push(cell); cell = ""; continue; }
      if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && src.charAt(i + 1) === "\n") i++;
        row.push(cell);
        cell = "";
        if (row.some(function (v) { return String(v).trim(); })) rows.push(row);
        row = [];
        continue;
      }
      cell += ch;
    }
    if (cell.length || row.length) {
      row.push(cell);
      if (row.some(function (v) { return String(v).trim(); })) rows.push(row);
    }
    return rows;
  }

  function headerIndex(headers) {
    var map = {};
    headers.forEach(function (header, index) {
      map[String(header || "").trim().toLowerCase()] = index;
    });
    function pick(names) {
      for (var i = 0; i < names.length; i++) {
        if (map[names[i]] != null) return map[names[i]];
      }
      return -1;
    }
    return {
      name: pick(["name", "full name", "fn"]),
      given: pick(["given name", "first name"]),
      family: pick(["family name", "last name"]),
      phone: pick(["phone", "phone 1 - value", "mobile", "tel"]),
      email: pick(["email", "e-mail", "e-mail 1 - value", "email 1 - value"]),
      street: pick(["street", "address", "address 1 - street", "address 1 - formatted"]),
      city: pick(["city", "address 1 - city", "town"]),
      region: pick(["region", "state", "address 1 - region"]),
      postal: pick(["postal", "zip", "postal code", "address 1 - postal code"]),
      country: pick(["country", "address 1 - country"])
    };
  }

  function cell(row, index) {
    if (index < 0 || index >= row.length) return "";
    return String(row[index] || "").trim();
  }

  function csv(text) {
    var rows = parseCsv(text);
    if (rows.length < 2) return [];
    var cols = headerIndex(rows[0]);
    if (cols.name < 0 && cols.given < 0 && cols.email < 0 && cols.city < 0) return [];
    var out = [];
    rows.slice(1).forEach(function (row) {
      var name = cell(row, cols.name) || [cell(row, cols.given), cell(row, cols.family)].filter(Boolean).join(" ");
      var contact = blankContact();
      contact.name = name;
      var phone = cell(row, cols.phone);
      var email = cell(row, cols.email);
      if (phone) contact.phones.push(phone);
      if (email) contact.emails.push(email);
      contact.address = {
        street: cell(row, cols.street),
        city: cell(row, cols.city),
        region: cell(row, cols.region),
        postal: cell(row, cols.postal),
        country: cell(row, cols.country),
        formatted: ""
      };
      contact.address.formatted = [contact.address.street, contact.address.city, contact.address.region, contact.address.postal, contact.address.country].filter(Boolean).join(", ");
      if (contact.name || contact.address.formatted || contact.emails.length) out.push(contact);
    });
    return out;
  }

  global.TravelParse = { vcard: vcard, csv: csv };
})(window);
