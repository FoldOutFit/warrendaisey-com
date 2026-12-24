#!/usr/bin/env python3
"""Adds Home Screen metadata (manifest, apple-touch-icon, title, status bar) to
each page on warrendaisey.com. Safe to re-run: it only adds tags a page lacks.
Run assets/icons/build.py first to draw the icons.

  python3 assets/icons/apply.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STANDALONE_PAGES_ONLY_CAPABLE = True  # iOS "web app" chrome only for the app-like pages

# slug, folder, name, short name, display, theme, background, status bar
P = [
    ("home", "", "Warren Daisey", "Warren", "browser", "#13213C", "#FFF7EC", "default"),
    ("cad", "CAD", "Warren's CAD gallery", "CAD", "standalone", "#0f1c30", "#f5f1ea", "default"),
    ("apps", "apps", "Warren's apps", "Apps", "browser", "#13213C", "#FFF7EC", "default"),
    ("awards", "awards", "Warren's awards", "Awards", "browser", "#13213C", "#FFF7EC", "default"),
    ("cards", "cards", "Pell Card Viewer", "Pell Cards", "standalone", "#f3f4f6", "#f3f4f6", "default"),
    ("chatbot", "chatbot", "Chat about Warren", "Chatbot", "standalone", "#13213C", "#FFF7EC", "default"),
    ("charla", "charla", "Charla Spanish practice", "Charla", "standalone", "#13213C", "#FFF7EC", "default"),
    ("contact", "contact", "Contact Warren", "Contact", "browser", "#13213C", "#FFF7EC", "default"),
    ("darryl", "darryl", "Darryl B. Daisey", "Darryl", "browser", "#0f2a55", "#ffffff", "default"),
    ("gallery", "gallery", "A Gallery of Accomplishments", "Gallery", "browser", "#0c0a08", "#0c0a08", "black"),
    ("holiday", "holiday", "Happy Holidays from Warren", "Holidays", "browser", "#13213C", "#13213C", "black"),
    ("links", "links", "Warren Daisey links", "Links", "browser", "#0B1A2E", "#0B1A2E", "black"),
    ("makingroomwithsari", "makingroomwithsari", "Making Room with Sari", "Making Room", "browser", "#4A3728", "#F7F2EA", "default"),
    ("names", "names", "Names", "Names", "browser", "#13213C", "#FFF7EC", "default"),
    ("privacy", "privacy", "Privacy Policy", "Privacy", "browser", "#ffffff", "#ffffff", "default"),
    ("projects", "projects", "Warren's projects", "Projects", "browser", "#13213C", "#FFF7EC", "default"),
    ("recommendations", "recommendations", "Letters of Recommendation", "Letters", "browser", "#13213C", "#FFF7EC", "default"),
    ("research", "research", "Warren's research", "Research", "browser", "#13213C", "#FFF7EC", "default"),
    ("resume", "resume", "Warren's resume", "Resume", "browser", "#13213C", "#FFF7EC", "default"),
    ("sari", "sari", "Sari Daisey, speaker", "Sari", "browser", "#4A3728", "#F7F2EA", "default"),
    ("shop", "shop", "Warren Daisey Shop", "Shop", "browser", "#122033", "#FFF7EC", "default"),
    ("speaking", "speaking", "Warren's speaking", "Speaking", "browser", "#13213C", "#FFF7EC", "default"),
    ("style1", "style1", "Warren Daisey, Style 1", "Style 1", "browser", "#f3eee6", "#f3eee6", "default"),
    ("travelS", "travelS", "Trip swipe (S)", "Trip S", "standalone", "#13213C", "#13213C", "black"),
    ("travelW", "travelW", "Trip swipe (W)", "Trip W", "standalone", "#13213C", "#13213C", "black"),
    ("websites", "websites", "Websites by Warren", "Websites", "browser", "#0f1c30", "#FFF7EC", "default"),
]


def manifest(slug, folder, name, short, display, theme, bg):
    path = f"/{folder}/" if folder else "/"
    icons = [{"src": f"/assets/icons/{slug}-{n}.png", "sizes": f"{n}x{n}", "type": "image/png", "purpose": p}
             for p in ("any", "maskable") for n in (192, 512)]
    return {"name": name, "short_name": short, "description": name, "start_url": path, "scope": path,
            "display": display, "background_color": bg, "theme_color": theme, "lang": "en", "icons": icons}


def patch(html, slug, folder, short, display, theme, bar):
    tags = []
    has = lambda pat: re.search(pat, html, re.I)
    if not has(r'name="theme-color"'):
        tags.append(f'<meta name="theme-color" content="{theme}">')
    if display == "standalone":
        if not has(r'name="mobile-web-app-capable"'):
            tags.append('<meta name="mobile-web-app-capable" content="yes">')
        if not has(r'name="apple-mobile-web-app-capable"'):
            tags.append('<meta name="apple-mobile-web-app-capable" content="yes">')
    if not has(r'name="apple-mobile-web-app-title"'):
        tags.append(f'<meta name="apple-mobile-web-app-title" content="{short}">')
    if not has(r'name="apple-mobile-web-app-status-bar-style"'):
        tags.append(f'<meta name="apple-mobile-web-app-status-bar-style" content="{bar}">')
    if not has(r'rel="icon"'):
        tags.append(f'<link rel="icon" href="/assets/icons/{slug}.svg" type="image/svg+xml">')
    apple = f'<link rel="apple-touch-icon" sizes="180x180" href="/assets/icons/{slug}-180.png">'
    if has(r'rel="apple-touch-icon"'):
        html = re.sub(r'<link rel="apple-touch-icon"[^>]*>', apple, html, count=1)
    else:
        tags.append(apple)
    if not has(r'rel="manifest"'):
        tags.append(f'<link rel="manifest" href="/{folder + "/" if folder else ""}manifest.webmanifest">')
    block = "".join(f"  {t}\n" for t in tags)
    return html.replace("</head>", block + "</head>", 1) if block else html


def main():
    for slug, folder, name, short, display, theme, bg, bar in P:
        base = ROOT / folder if folder else ROOT
        index = base / "index.html"
        html = index.read_text()
        if re.search(r'http-equiv="refresh"', html, re.I):
            print("skip redirect", folder)
            continue
        (base / "manifest.webmanifest").write_text(json.dumps(manifest(slug, folder, name, short, display, theme, bg), indent=2) + "\n")
        new = patch(html, slug, folder, short, display, theme, bar)
        if new != html:
            index.write_text(new)
        print("ok", folder or "/")


if __name__ == "__main__":
    main()
