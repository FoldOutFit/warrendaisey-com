#!/usr/bin/env python3
"""Draw simple home-screen icons. No third-party image library."""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def write_png(path, w, h, px):
    raw = b"".join(b"\x00" + px[y * w * 4 : (y + 1) * w * 4] for y in range(h))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    path.write_bytes(png)


def blank(w, h, color):
    return bytearray(color * (w * h))


def put(buf, w, h, x, y, color):
    if 0 <= x < w and 0 <= y < h:
        i = (y * w + x) * 4
        buf[i : i + 4] = bytes(color)


def fill_rect(buf, w, h, x0, y0, x1, y1, color):
    for y in range(y0, y1):
        for x in range(x0, x1):
            put(buf, w, h, x, y, color)


def fill_circle(buf, w, h, cx, cy, r, color, width=0):
    r2 = r * r
    inner = (r - width) * (r - width) if width else -1
    for y in range(int(cy - r) - 1, int(cy + r) + 2):
        for x in range(int(cx - r) - 1, int(cx + r) + 2):
            d = (x - cx) ** 2 + (y - cy) ** 2
            if d <= r2 and (width == 0 or d >= inner):
                put(buf, w, h, x, y, color)


def round_rect(buf, w, h, margin, radius, color):
    fill_rect(buf, w, h, margin + radius, margin, w - margin - radius, h - margin, color)
    fill_rect(buf, w, h, margin, margin + radius, w - margin, h - margin - radius, color)
    for cx, cy in (
        (margin + radius, margin + radius),
        (w - margin - radius - 1, margin + radius),
        (margin + radius, h - margin - radius - 1),
        (w - margin - radius - 1, h - margin - radius - 1),
    ):
        fill_circle(buf, w, h, cx, cy, radius, color)


def icon_calendar(w):
    bg = (16, 32, 51, 255)
    paper = (244, 239, 230, 255)
    ink = (16, 32, 51, 255)
    buf = blank(w, w, bg)
    m = int(w * 0.22)
    round_rect(buf, w, w, m, int(w * 0.06), paper)
    fill_rect(buf, w, w, m, int(w * 0.40), w - m, int(w * 0.48), ink)
    post_w = max(3, int(w * 0.045))
    for cx in (0.38, 0.62):
        x = int(w * cx) - post_w // 2
        fill_rect(buf, w, w, x, int(w * 0.14), x + post_w, int(w * 0.30), paper)
    return buf


def icon_recipes(w):
    bg = (61, 36, 28, 255)
    cream = (246, 231, 212, 255)
    gold = (231, 181, 106, 255)
    buf = blank(w, w, bg)
    fill_circle(buf, w, w, w * 0.5, w * 0.56, w * 0.22, cream, width=max(2, int(w * 0.025)))
    fill_circle(buf, w, w, w * 0.5, w * 0.30, w * 0.035, gold)
    return buf


def icon_ai(w):
    bg = (18, 14, 42, 255)
    a = (154, 215, 255, 255)
    b = (216, 198, 255, 255)
    buf = blank(w, w, bg)
    pts = [(0.36, 0.52, a), (0.64, 0.36, b), (0.64, 0.68, a)]
    for x, y, color in pts:
        fill_circle(buf, w, w, w * x, w * y, w * 0.055, color)
    return buf


def icon_jarvis(w):
    bg = (3, 16, 24, 255)
    glow = (126, 231, 255, 255)
    core = (216, 251, 255, 255)
    buf = blank(w, w, bg)
    fill_circle(buf, w, w, w * 0.5, w * 0.5, w * 0.30, glow, width=max(2, int(w * 0.02)))
    fill_circle(buf, w, w, w * 0.5, w * 0.5, w * 0.18, glow, width=max(2, int(w * 0.015)))
    fill_circle(buf, w, w, w * 0.5, w * 0.5, w * 0.045, core)
    return buf


DRAW = {
    "calendar": icon_calendar,
    "recipes": icon_recipes,
    "ai": icon_ai,
    "jarvis": icon_jarvis,
}


def main():
    for name, draw in DRAW.items():
        folder = ROOT / name
        for size, filename in ((180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")):
            write_png(folder / filename, size, size, draw(size))
            print(filename, "->", folder)


if __name__ == "__main__":
    main()
