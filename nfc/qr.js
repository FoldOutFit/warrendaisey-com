/* Minimal standard QR Code Model 2 (Byte mode, EC Level M, Versions 1-6) SVG generator.
   Zero external dependencies. Supports URLs up to 106 UTF-8 bytes. */
(function (global) {
  "use strict";

  // Version specs for EC Level M: [totalCodewords, ecPerBlock, numBlocks, alignmentCenters]
  var SPECS = [
    null,
    [26, 10, 1, []],          // V1 (21x21, 14 bytes)
    [44, 16, 1, [6, 18]],     // V2 (25x25, 26 bytes)
    [70, 26, 1, [6, 22]],     // V3 (29x29, 42 bytes)
    [100, 18, 2, [6, 26]],    // V4 (33x33, 62 bytes)
    [134, 24, 2, [6, 30]],    // V5 (37x37, 84 bytes)
    [172, 16, 4, [6, 34]]     // V6 (41x41, 106 bytes)
  ];

  // GF(256) tables with primitive polynomial 0x11d
  var EXP = new Uint8Array(512);
  var LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1).fill(0);
      var factor = EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    var gen = rsGenerator(ecLen);
    var rem = new Uint8Array(ecLen);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ rem[0];
      for (var j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
      rem[ecLen - 1] = 0;
      for (var k = 0; k < ecLen; k++) rem[k] ^= gfMul(gen[k + 1], factor);
    }
    return rem;
  }

  function encodeQR(text) {
    var utf8 = new TextEncoder().encode(String(text || ""));
    var ver = 0;
    for (var v = 1; v < SPECS.length; v++) {
      var cap = SPECS[v][0] - SPECS[v][1] * SPECS[v][2] - 2;
      if (utf8.length <= cap) { ver = v; break; }
    }
    if (!ver) return null;

    var spec = SPECS[ver];
    var totalCW = spec[0], ecPerBlock = spec[1], blocks = spec[2], align = spec[3];
    var dataCW = totalCW - ecPerBlock * blocks;

    // Build bit stream: Mode 0100 (Byte), 8-bit length, payload, terminator, pad
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }
    pushBits(4, 4);
    pushBits(utf8.length, 8);
    for (var i = 0; i < utf8.length; i++) pushBits(utf8[i], 8);
    pushBits(0, Math.min(4, dataCW * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    var dataBytes = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byteVal = 0;
      for (var k = 0; k < 8; k++) byteVal = (byteVal << 1) | bits[b + k];
      dataBytes.push(byteVal);
    }
    var pad = [0xec, 0x11], pi = 0;
    while (dataBytes.length < dataCW) { dataBytes.push(pad[pi]); pi ^= 1; }

    // Split into blocks & interleave
    var blockData = [], blockEc = [];
    var shortLen = Math.floor(dataCW / blocks);
    var numLong = dataCW % blocks;
    var offset = 0;
    for (var bi = 0; bi < blocks; bi++) {
      var len = shortLen + (bi >= blocks - numLong ? 1 : 0);
      var slice = dataBytes.slice(offset, offset + len);
      offset += len;
      blockData.push(slice);
      blockEc.push(rsEncode(slice, ecPerBlock));
    }
    var codewords = [];
    var maxDataLen = shortLen + (numLong > 0 ? 1 : 0);
    for (var c = 0; c < maxDataLen; c++) {
      for (var bi2 = 0; bi2 < blocks; bi2++) {
        if (c < blockData[bi2].length) codewords.push(blockData[bi2][c]);
      }
    }
    for (var e = 0; e < ecPerBlock; e++) {
      for (var bi3 = 0; bi3 < blocks; bi3++) codewords.push(blockEc[bi3][e]);
    }

    var size = ver * 4 + 17;
    var mat = [];
    var func = [];
    for (var r = 0; r < size; r++) {
      mat.push(new Uint8Array(size));
      func.push(new Uint8Array(size));
    }

    function setFunc(r, c, val) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mat[r][c] = val ? 1 : 0;
      func[r][c] = 1;
    }

    function drawFinder(r, c) {
      for (var dr = -1; dr <= 7; dr++) {
        for (var dc = -1; dc <= 7; dc++) {
          var rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
          var dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          setFunc(rr, cc, dist !== 2 && dist !== 4);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    for (var ai = 0; ai < align.length; ai++) {
      for (var aj = 0; aj < align.length; aj++) {
        var ar = align[ai], ac = align[aj];
        if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
        for (var dr2 = -2; dr2 <= 2; dr2++) {
          for (var dc2 = -2; dc2 <= 2; dc2++) {
            setFunc(ar + dr2, ac + dc2, Math.max(Math.abs(dr2), Math.abs(dc2)) !== 1);
          }
        }
      }
    }

    // Timing patterns
    for (var t = 8; t < size - 8; t++) {
      setFunc(6, t, t % 2 === 0);
      setFunc(t, 6, t % 2 === 0);
    }

    // Reserve format info + dark module
    for (var f = 0; f <= 8; f++) {
      if (f !== 6) { setFunc(8, f, 0); setFunc(f, 8, 0); }
    }
    for (var f2 = 0; f2 < 8; f2++) {
      setFunc(8, size - 1 - f2, 0);
      setFunc(size - 1 - f2, 8, 0);
    }
    setFunc(size - 8, 8, 1);

    // Place data bits (mask 0: (r + c) % 2 === 0)
    var cwBits = [];
    for (var ci = 0; ci < codewords.length; ci++) {
      for (var bk = 7; bk >= 0; bk--) cwBits.push((codewords[ci] >> bk) & 1);
    }
    var bitIdx = 0;
    var up = true;
    for (var col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (var step = 0; step < size; step++) {
        var row = up ? size - 1 - step : step;
        for (var dx = 0; dx < 2; dx++) {
          var cc2 = col - dx;
          if (!func[row][cc2]) {
            var bit = bitIdx < cwBits.length ? cwBits[bitIdx++] : 0;
            // Apply mask 0: (row + cc2) % 2 === 0
            if ((row + cc2) % 2 === 0) bit ^= 1;
            mat[row][cc2] = bit;
          }
        }
      }
      up = !up;
    }

    // Format bits for EC Level M (00) + Mask 0 (000) -> 00000 -> BCH(15,5) ^ 0x5412 = 0x5412
    var fmt = 0x5412;
    for (var fi = 0; fi <= 5; fi++) mat[8][fi] = (fmt >> (14 - fi)) & 1;
    mat[8][7] = (fmt >> 8) & 1;
    mat[8][8] = (fmt >> 7) & 1;
    mat[7][8] = (fmt >> 6) & 1;
    for (var fi2 = 9; fi2 < 15; fi2++) mat[14 - fi2][8] = (fmt >> (14 - fi2)) & 1;
    for (var fi3 = 0; fi3 < 8; fi3++) mat[8][size - 1 - fi3] = (fmt >> fi3) & 1;
    for (var fi4 = 8; fi4 < 15; fi4++) mat[size - 15 + fi4][8] = (fmt >> fi4) & 1;

    return { size: size, matrix: mat };
  }

  function toSvg(text, opts) {
    opts = opts || {};
    var qr = encodeQR(text);
    if (!qr) return "";
    var quiet = opts.quiet != null ? opts.quiet : 3;
    var fg = opts.fg || "#0f172a";
    var bg = opts.bg || "#ffffff";
    var total = qr.size + quiet * 2;
    var path = [];
    for (var r = 0; r < qr.size; r++) {
      for (var c = 0; c < qr.size; c++) {
        if (qr.matrix[r][c]) {
          path.push("M" + (c + quiet) + "," + (r + quiet) + "h1v1h-1z");
        }
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges" role="img" aria-label="QR code">' +
      '<rect width="' + total + '" height="' + total + '" fill="' + bg + '"/>' +
      '<path d="' + path.join("") + '" fill="' + fg + '"/>' +
      '</svg>';
  }

  global.WdQR = { encode: encodeQR, toSvg: toSvg };
})(window);
