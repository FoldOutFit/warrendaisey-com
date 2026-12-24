#!/usr/bin/env python3
"""Draws the Home Screen icon family for warrendaisey.com.

One look for every page: a full-bleed square in that page's color (iOS and
Android round the corners themselves), a soft top-left highlight, and one clean
line glyph in cream with a single accent color. All glyphs sit inside the
central 80% so the same file works as an "any" and a "maskable" icon.

Writes, for each slug, into this folder:
  <slug>.svg  <slug>-180.png (apple-touch-icon)  <slug>-192.png  <slug>-512.png
Also refreshes the icon files that Calendar, AI news, Recipes and Jarvis keep
next to their pages. Needs: cairosvg, fontTools (monograms are converted to
paths, so the SVGs do not depend on any font).

  python3 assets/icons/build.py
"""
import io
from pathlib import Path

import cairosvg
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
FRAUNCES = "/usr/share/fonts/truetype/sand-box/google/Fraunces/Fraunces-VariableFont_SOFT,WONK,opsz,wght.ttf"

_font = None


def font():
    global _font
    if _font is None:
        _font = instancer.instantiateVariableFont(TTFont(FRAUNCES), {"opsz": 40, "wght": 650, "SOFT": 0, "WONK": 0})
    return _font


def text_path(text, size, cx, baseline, fill):
    """Text as one filled SVG path, centered on cx."""
    f = font()
    gs, cmap = f.getGlyphSet(), f.getBestCmap()
    scale = size / f["head"].unitsPerEm
    adv = [gs[cmap[ord(c)]].width * scale for c in text]
    x = cx - sum(adv) / 2
    parts = []
    for ch, w in zip(text, adv):
        pen = SVGPathPen(gs)
        gs[cmap[ord(ch)]].draw(TransformPen(pen, (scale, 0, 0, -scale, x, baseline)))
        parts.append(pen.getCommands())
        x += w
    return f'<path d="{" ".join(parts)}" fill="{fill}"/>'


def line(d, color, w=26, fill="none", extra=""):
    return f'<path d="{d}" fill="{fill}" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'


def fillp(d, color, extra=""):
    return f'<path d="{d}" fill="{color}" {extra}/>'


def circ(cx, cy, r, color, stroke=None, w=26):
    if stroke:
        return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{color}" stroke-width="{w}"/>'
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{color}"/>'


def rrect(x, y, w, h, r, color, stroke=None, sw=26):
    if stroke:
        return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linejoin="round"/>'
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{color}"/>'


def star4(cx, cy, R, color):
    return fillp(f"M{cx},{cy-R} Q{cx},{cy} {cx+R},{cy} Q{cx},{cy} {cx},{cy+R} Q{cx},{cy} {cx-R},{cy} Q{cx},{cy} {cx},{cy-R}Z", color)


def star5(cx, cy, R, r, color):
    import math
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rad = R if i % 2 == 0 else r
        pts.append(f"{cx + rad*math.cos(a):.1f},{cy + rad*math.sin(a):.1f}")
    return fillp("M" + " L".join(pts) + "Z", color)


# ---- glyphs: each returns svg for a 512x512 canvas, drawn with fg and ac ----
def g_monogram(text, size=230):
    def draw(fg, ac, bg):
        return text_path(text, size, 256, 318, fg) + rrect(176, 352, 160, 12, 6, ac)
    return draw


def g_quote(fg, ac, bg):
    return text_path("\u201c", 560, 256, 500, fg) + rrect(176, 388, 160, 12, 6, ac)


def g_at(fg, ac, bg):
    return text_path("@", 300, 256, 340, fg) + rrect(176, 400, 160, 12, 6, ac)


def g_cube(fg, ac, bg):
    return (fillp("M256,124 L377,194 L256,264 L135,194Z", ac) +
            line("M256,124 L377,194 V334 L256,404 L135,334 V194Z", fg) +
            line("M135,194 L256,264 L377,194 M256,264 V404", fg))


def g_calendar(fg, ac, bg):
    dots = "".join(circ(x, y, 14, fg) for y in (276, 340) for x in (176, 256, 336) if (x, y) != (256, 276))
    return (rrect(112, 128, 288, 272, 40, fg, stroke=True) + line("M112,216 H400", fg) +
            line("M192,96 V152 M320,96 V152", ac) + dots + circ(256, 276, 24, ac))


def g_sparkle(fg, ac, bg):
    return star4(232, 282, 132, fg) + star4(358, 158, 54, ac) + star4(366, 352, 34, ac)


def g_bowl(fg, ac, bg):
    steam = "".join(line(f"M{x},218 c-22,-26 22,-44 0,-76", ac, 22) for x in (196, 256, 316))
    return steam + fillp("M104,262 H408 A152,152 0 0 1 104,262Z", fg) + rrect(196, 414, 120, 22, 11, fg)


def g_rings(fg, ac, bg):
    return (circ(256, 256, 150, fg, stroke=True, w=16).replace('/>', ' stroke-dasharray="96 28 12 28" />') +
            circ(256, 256, 96, ac, stroke=True, w=16) + circ(256, 256, 26, fg) +
            line("M256,76 V104 M256,408 V436 M76,256 H104 M408,256 H436", fg, 14))


def g_envelope(fg, ac, bg):
    return (rrect(104, 160, 304, 200, 30, fg, stroke=True) + line("M120,184 L256,282 L392,184", fg) +
            circ(392, 160, 40, bg) + circ(392, 160, 28, ac))


def g_grid(fg, ac, bg):
    out = ""
    for i, (x, y) in enumerate([(122, 122), (264, 122), (122, 264), (264, 264)]):
        out += rrect(x, y, 126, 126, 30, ac if i == 3 else fg)
    return out


def g_medal(fg, ac, bg):
    return (fillp("M190,300 L158,424 L222,396 L246,440 L270,310Z", fg) + fillp("M322,300 L354,424 L290,396 L266,440 L242,310Z", ac) +
            circ(256, 218, 108, bg) + circ(256, 218, 96, fg, stroke=True, w=24) + star5(256, 218, 62, 26, ac))


def g_cards(fg, ac, bg):
    return (f'<g transform="rotate(-13 256 264)">' + rrect(124, 130, 170, 236, 28, fg, stroke=True) + "</g>" +
            f'<g transform="rotate(11 256 264)">' + rrect(218, 150, 170, 236, 28, bg) + rrect(218, 150, 170, 236, 28, ac) +
            line("M254,212 H352 M254,252 H334", bg, 18) + "</g>")


def g_chat(fg, ac, bg):
    return (line("M160,128 H352 A56,56 0 0 1 408,184 V280 A56,56 0 0 1 352,336 H262 L192,404 V336 H160 A56,56 0 0 1 104,280 V184 A56,56 0 0 1 160,128Z", fg) +
            "".join(circ(x, 232, 17, ac) for x in (186, 256, 326)))


def g_frame(fg, ac, bg):
    return (rrect(112, 128, 288, 256, 28, fg, stroke=True) + fillp("M132,364 L214,262 L272,330 L316,282 L380,364Z", ac) + circ(326, 208, 26, fg))


def g_snow(fg, ac, bg):
    import math
    out = ""
    for i in range(6):
        a = math.radians(-90 + 60 * i)
        ux, uy = math.cos(a), math.sin(a)
        out += line(f"M256,256 L{256+150*ux:.1f},{256+150*uy:.1f}", fg, 22)
        for dist, ln, col in ((104, 44, ac), (146, 34, fg)):
            bx, by = 256 + dist * ux, 256 + dist * uy
            for sgn in (-1, 1):
                ba = a + sgn * math.radians(48)
                out += line(f"M{bx:.1f},{by:.1f} L{bx+ln*math.cos(ba):.1f},{by+ln*math.sin(ba):.1f}", col, 16)
    return out + circ(256, 256, 24, bg) + circ(256, 256, 14, ac)


def g_link(fg, ac, bg):
    return (f'<g transform="rotate(-45 256 256)">' + rrect(96, 212, 200, 90, 45, fg, stroke=True, sw=26) +
            rrect(216, 212, 200, 90, 45, ac, stroke=True, sw=26) + "</g>")


def g_arch(fg, ac, bg):
    return (line("M156,412 V250 A100,100 0 0 1 356,250 V412", fg) + fillp("M200,412 V252 A56,56 0 0 1 312,252 V412Z", ac) + line("M112,412 H400", fg))


def g_badge(fg, ac, bg):
    return (rrect(112, 124, 288, 264, 36, fg, stroke=True) + fillp("M112,236 V160 A36,36 0 0 1 148,124 H364 A36,36 0 0 1 400,160 V236Z", ac) +
            circ(256, 296, 30, fg) + line("M196,368 C204,334 308,334 316,368", fg, 22) + line("M200,180 H312", bg, 18))


def g_shield(fg, ac, bg):
    return line("M256,96 L388,146 V250 C388,334 330,388 256,420 C182,388 124,334 124,250 V146Z", fg) + line("M196,262 L244,310 L322,214", ac, 30)


def g_layers(fg, ac, bg):
    return (fillp("M256,116 L396,188 L256,260 L116,188Z", ac) + line("M116,262 L256,334 L396,262", fg) + line("M116,334 L256,406 L396,334", fg))


def g_flask(fg, ac, bg):
    return (fillp("M170,336 H342 L374,386 A22,22 0 0 1 356,414 H156 A22,22 0 0 1 138,386Z", ac) +
            line("M220,110 V232 L134,376 A26,26 0 0 0 156,414 H356 A26,26 0 0 0 378,376 L292,232 V110 M196,110 H316", fg) +
            circ(240, 372, 12, bg) + circ(288, 350, 9, bg))


def g_resume(fg, ac, bg):
    return (line("M148,96 H300 L368,164 V416 H148Z M300,96 V164 H368", fg) + circ(224, 232, 28, ac) +
            line("M178,306 C186,268 262,268 270,306", ac, 22) + line("M284,224 H328 M284,262 H328 M188,352 H328", fg, 20))


def g_bag(fg, ac, bg):
    return line("M146,172 H366 L388,392 Q390,418 364,418 H148 Q122,418 124,392Z", fg) + line("M194,214 V176 A62,62 0 0 1 318,176 V214", ac)


def g_screen(fg, ac, bg):
    return (rrect(104, 112, 304, 210, 26, fg, stroke=True) + line("M152,274 L214,212 L262,246 L356,160", ac) +
            line("M256,322 V374 M196,420 L256,374 L316,420", fg))


def g_mic(fg, ac, bg):
    return (rrect(204, 92, 104, 180, 52, fg, stroke=True) + line("M154,236 A102,102 0 0 0 358,236", ac) + line("M256,340 V408 M190,408 H322", fg))


def g_door(fg, ac, bg):
    return (line("M156,96 H356 V416 H156Z", fg) + fillp("M156,96 L274,126 V386 L156,416Z", ac) + circ(250, 256, 12, bg))


def g_compass(letter):
    def draw(fg, ac, bg):
        return (circ(236, 236, 142, fg, stroke=True, w=22) + fillp("M236,132 L270,236 L236,340 L202,236Z", fg, 'opacity=".25"') +
                fillp("M236,132 L270,236 L202,236Z", ac) + circ(236, 236, 12, bg) +
                circ(386, 386, 64, bg) + circ(386, 386, 54, ac) + text_path(letter, 82, 386, 416, bg))
    return draw


def g_browser(fg, ac, bg):
    return (rrect(104, 124, 304, 264, 30, fg, stroke=True) + line("M104,196 H408", fg, 20) +
            circ(148, 160, 9, ac) + circ(182, 160, 9, ac) + circ(216, 160, 9, ac) + rrect(148, 238, 120, 90, 12, ac) + line("M304,246 H360 M304,290 H360 M304,334 H340", fg, 18))


def g_charla(fg, ac, bg):
    return (line("M148,118 H364 A52,52 0 0 1 416,170 V268 A52,52 0 0 1 364,320 H250 L176,392 V320 H148 A52,52 0 0 1 96,268 V170 A52,52 0 0 1 148,118Z", fg) +
            circ(196, 220, 16, ac) + circ(256, 220, 16, ac) + circ(316, 220, 16, ac) +
            line("M214,148 C230,128 282,128 298,148", ac, 18))


# slug: (glyph, base, fg, accent)
CREAM = "#f6efe0"
ICONS = {
    "home":     (g_monogram("WD"), "#13213C", CREAM, "#E0B04C"),
    "cad":      (g_cube,     "#0f1c30", CREAM, "#e2b14a"),
    "calendar": (g_calendar, "#102033", "#f4efe6", "#e07a5f"),
    "ai":       (g_sparkle,  "#120e2a", "#9ad7ff", "#d8c6ff"),
    "recipes":  (g_bowl,     "#3d241c", "#f6e7d4", "#e7b56a"),
    "jarvis":   (g_rings,    "#031018", "#7ee7ff", "#d8fbff"),
    "email":    (g_envelope, "#1d1d1d", CREAM, "#ff6b5b"),
    "apps":     (g_grid,     "#13213C", CREAM, "#FF6B5B"),
    "awards":   (g_medal,    "#1D3157", CREAM, "#FFC845"),
    "cards":    (g_cards,    "#5c0013", CREAM, "#E0B04C"),
    "chatbot":  (g_chat,     "#13213C", CREAM, "#2EC4B6"),
    "charla":   (g_charla,   "#13213C", CREAM, "#FFC845"),
    "contact":  (g_at,       "#13213C", CREAM, "#FF6B5B"),
    "darryl":   (g_monogram("DD", 210), "#0f2a55", CREAM, "#E0B04C"),
    "gallery":  (g_frame,    "#2a2018", "#f4efe6", "#c4a574"),
    "holiday":  (g_snow,     "#13213C", "#ffffff", "#FF6B5B"),
    "links":    (g_link,     "#0B1A2E", CREAM, "#2EC4B6"),
    "makingroomwithsari": (g_arch, "#4A3728", "#F5EBDD", "#E8B77A"),
    "names":    (g_badge,    "#13213C", CREAM, "#FFC845"),
    "privacy":  (g_shield,   "#1B2333", CREAM, "#6fd3a0"),
    "projects": (g_layers,   "#13213C", CREAM, "#E0B04C"),
    "recommendations": (g_quote, "#1D3157", CREAM, "#E0B04C"),
    "research": (g_flask,    "#0d2a2e", CREAM, "#2EC4B6"),
    "resume":   (g_resume,   "#13213C", CREAM, "#E0B04C"),
    "sari":     (g_mic,      "#4A3728", "#F5EBDD", "#E8B77A"),
    "shop":     (g_bag,      "#122033", CREAM, "#E0B04C"),
    "speaking": (g_screen,   "#13213C", CREAM, "#FF6B5B"),
    "style1":   (g_door,     "#efe7da", "#13213C", "#E0B04C"),
    "travelS":  (g_compass("S"), "#13213C", CREAM, "#FF6B5B"),
    "travelW":  (g_compass("W"), "#13213C", CREAM, "#FFC845"),
    "websites": (g_browser,  "#0f1c30", CREAM, "#e2b14a"),
}

# Icons that Calendar, AI news, Recipes, Jarvis (and Mail's own file set) keep beside their pages.
LOCAL = {"calendar": "calendar", "ai": "ai", "recipes": "recipes", "jarvis": "jarvis"}


def shade(hexcolor, amt):
    h = hexcolor.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    f = (lambda c: round(c + (255 - c) * amt)) if amt > 0 else (lambda c: round(c * (1 + amt)))
    return "#%02x%02x%02x" % (f(r), f(g), f(b))


def svg_for(slug):
    glyph, base, fg, ac = ICONS[slug]
    light = shade(base, 0.09)
    dark = shade(base, -0.12)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">'
            f'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{light}"/><stop offset="1" stop-color="{dark}"/></linearGradient>'
            f'<radialGradient id="h" cx=".25" cy=".15" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>'
            f'<rect width="512" height="512" fill="url(#g)"/><rect width="512" height="512" fill="url(#h)"/>'
            f'{glyph(fg, ac, base)}</svg>')


def main():
    for slug in ICONS:
        svg = svg_for(slug)
        (OUT / f"{slug}.svg").write_text(svg)
        for size, suffix in ((180, "-180.png"), (192, "-192.png"), (512, "-512.png")):
            png = cairosvg.svg2png(bytestring=svg.encode(), output_width=size, output_height=size)
            (OUT / f"{slug}{suffix}").write_bytes(png)
        if slug in LOCAL:
            d = ROOT / LOCAL[slug]
            (d / "favicon.svg").write_text(svg)
            for src, name in (("-180.png", "apple-touch-icon.png"), ("-192.png", "icon-192.png"), ("-512.png", "icon-512.png")):
                (d / name).write_bytes((OUT / f"{slug}{src}").read_bytes())
        print("drew", slug)


if __name__ == "__main__":
    main()
