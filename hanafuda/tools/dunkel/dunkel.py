# Drei dunkle Kartendesigns aus den Karten von Louie Mantia (vendor/cards-mantia, CC BY-SA 4.0): python tools/dunkel/dunkel.py
#
# In der Vorlage ist das Papier weiß, Laub und Äste sind dunkelgrau (#333333), alle Linien schwarz. Hier wird das Papier
# dunkel, das Laub heller als das Papier, und die Linien gibt es zweimal:
#  - hell, wo sie frei auf dem Papier stehen (Stiele, Ranken, Punkte, Beine des Kranichs),
#  - dunkel, wo sie auf einer farbigen Fläche liegen (Zeichnung in Blüten und Blättern, Schrift auf den Bändern).
# Dazwischen hat jede Fläche einen Saum in der Farbe des Papiers, der die hellen Linien an ihrem Rand verdeckt.
# Was in der Vorlage nur durchscheinendes Papier ist und trotzdem hell sein muss (Mond, Kranich, Gesicht …), steht als
# Pfad in hell.json. Alles landet in vendor/cards-<id>.
import json, os, re, sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.normpath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(APP, "vendor", "cards-mantia")
W, H = 976, 1600
PAPER = "M960,22v1556c0,3.3-2.7,6-6,6H22c-3.3,0-6-2.7-6-6V22c0-3.3,2.7-6,6-6h932C957.3,16,960,18.7,960,22z"
FIELD = "M52,52H924V1548H52Z" # das Bild innerhalb des Rands
with open(os.path.join(HERE, "hell.json"), encoding="utf-8") as f: LIGHT = json.load(f)
HALO = 23 # Breite des Saums, etwas breiter als die Linien der Vorlage
# Kleine Blätter und Knospen, bei denen vor lauter Rand kaum Farbe bliebe: Sie werden ganz gefüllt, ohne Linien darin
SMALL = {3: {"#333333": 150}, 4: {"#333333": 999, "#5d4e8c": 999}, 7: {"#333333": 999, "#d81e1e": 220}, 12: {"#5d4e8c": 150}} # Monat: Farbe: bis zu dieser Größe

RED, YELLOW, VIOLET, ORANGE, PINK, WATER, ROPE, GREEN = "#d81e1e", "#ffeb5c", "#5d4e8c", "#ff970d", "#ff8db6", "#80e3ed", "#ffb85a", "#50b271"
LEAF = "#333333"

DECKS = {
    # Tusche auf Schiefer: alles in Grautönen, dazu die Farben des Originals, leicht gedämpft
    "schiefer": {
        "edge": "#0f1012", "rim": "#4b4e55", "paper": "#26282c", "leaf": "#72767f", "line": "#a4a8b0", "ink": "#17181b", "light": "#e4e1da", "storm": "#4a4d55",
        "map": {RED: "#d23a31", YELLOW: "#ecce5a", VIOLET: "#8273c0", ORANGE: "#e58a2b", PINK: "#ea90b0", WATER: "#7cc6d0", ROPE: "#dba65c", GREEN: "#5cb079"},
    },
    # Mondnacht: blaues Papier, jeder Monat mit Laub in eigener Farbe
    "nachtblau": {
        "edge": "#0b1020", "rim": "#b08f4e", "paper": "#18213c", "leaf": "#3f8069", "line": "#93a9cf", "ink": "#0c1226", "light": "#f3ead0", "storm": "#33427a",
        "leaves": {1: "#2f7d6b", 2: "#7a6076", 3: "#80646a", 4: "#4f8a72", 5: "#3f8f78", 6: "#46855f", 7: "#5b8f63", 8: "#4d5f96", 9: "#4b8468", 10: "#3d7f86", 11: "#5d8a55", 12: "#4a8a6c"},
        "map": {RED: "#dd4438", YELLOW: "#f4cf62", VIOLET: "#9b86e0", ORANGE: "#ee9440", PINK: "#f3a0bd", WATER: "#74c4e4", ROPE: "#e6b264", GREEN: "#62c08a"},
    },
    # Reines Schwarz: Laub nur als feine helle Zeichnung, wie aus schwarzem Karton gekratzt, dazu leuchtende Farben
    "schwarz": {
        "edge": "#000", "rim": "#b92d20", "width": 14, "paper": "#000", "leaf": "#1d1d1f", "line": "#b9b4aa", "ink": "#000", "light": "#efe9dc", "storm": "#000", "scratch": True,
        "map": {RED: "#e2231a", YELLOW: "#ffd83d", VIOLET: "#7d63d6", ORANGE: "#ff9019", PINK: "#ff8db6", WATER: "#5fd3e6", ROPE: "#ffb85a", GREEN: "#3fbf74"},
    },
}

def parts(name):
    # Pfade der Vorlage in ihrer Reihenfolge: (Farbe, d); ohne Papier und ohne den Rand
    root = ET.parse(os.path.join(SRC, f"{name}.svg")).getroot()
    tag = lambda e: e.tag.split("}")[-1]
    css = {}
    for e in root.iter():
        if tag(e) == "style":
            for c, body in re.findall(r"\.(\w+)\s*\{([^}]*)\}", e.text or ""):
                m = re.search(r"fill:\s*(#\w+|none)", body)
                if m: css[c] = m[1].lower()
    out = []
    def walk(e):
        if tag(e) in ("defs", "clipPath", "style") or e.get("id") == "Layer_1_2_": return
        if tag(e) == "path":
            m = re.search(r"fill:\s*(#\w+)", e.get("style") or "")
            color = m[1].lower() if m else (e.get("fill") or css.get(e.get("class")) or "#000000").lower()
            if color != "none": out.append((color, re.sub(r"\s+", " ", e.get("d")).strip()))
        assert not e.get("transform"), (name, e.get("transform"))
        for c in e: walk(c)
    walk(root)
    if out[0][0] == "#ffffff": out = out[1:]
    return out

def subpaths(d):
    # Teilt einen Pfad in Teile mit absolutem Anfang, dazu die Größe jedes Teils (Kasten um alle Punkte)
    tok = re.findall(r"[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?", d)
    out, i, x, y, sx, sy, cmd = [], 0, 0, 0, 0, 0, ""
    size = {"m": 2, "l": 2, "h": 1, "v": 1, "c": 6, "s": 4, "q": 4, "t": 2, "z": 0}
    while i < len(tok):
        if tok[i].isalpha(): cmd = tok[i]; i += 1
        c, rel = cmd.lower(), cmd.islower()
        v = [float(t) for t in tok[i:i + size[c]]]; i += size[c]
        if c == "m":
            x, y = (x + v[0], y + v[1]) if rel else v
            sx, sy = x, y
            out.append([f"M{x:.2f},{y:.2f}", [x], [y]])
            cmd = "l" if rel else "L"
            continue
        part = out[-1]
        part[0] += cmd + " ".join(f"{n:g}" for n in v)
        if c == "z": x, y = sx, sy
        elif c == "h": x = x + v[0] if rel else v[0]
        elif c == "v": y = y + v[0] if rel else v[0]
        else:
            part[1] += [n + (x if rel else 0) for n in v[::2]]; part[2] += [n + (y if rel else 0) for n in v[1::2]]
            x, y = part[1][-1], part[2][-1]
        part[1].append(x); part[2].append(y)
    return [(p, max(max(a) - min(a), max(b) - min(b))) for p, a, b in out]

def card(name, k):
    month = int(name[:2])
    items = parts(name)
    storm = name == "11-kasu" # Gewitter: Der Grund ist rot, das Dunkelgrau eine Wolke
    leaf = k["storm"] if storm else k.get("leaves", {}).get(month, k["leaf"])
    scratch = "scratch" in k
    defs = [f'<clipPath id="p"><path d="{FIELD}"/></clipPath>', '<g id="l">' + "".join(f'<path d="{d}"/>' for c, d in items if c == "#000000") + "</g>"]
    below, solid, small = [], [], [] # Laub unter hellen Linien, Flächen mit dunklen Linien, Kleines ohne Linien
    def add(where, d, color):
        i = f"f{len(defs)}"
        defs.append(f'<path id="{i}" d="{d}"/>')
        where.append((i, color))
    if name in LIGHT: add(solid, LIGHT[name], k["light"])
    for c, d in items:
        if c == "#000000": continue
        color = leaf if c == LEAF else k["light"] if c == "#ffffff" else k["map"][c]
        if scratch and c == LEAF: add(below, d, color); continue
        if c in SMALL.get(month, {}):
            limit = SMALL[month][c]
            both = subpaths(d)
            tiny = "".join(p for p, size in both if size < limit)
            d = "".join(p for p, size in both if size >= limit)
            if tiny: add(small, tiny, color)
        if d: add(solid, d, color)
    use = lambda i, attrs="": f'<use href="#{i}"{attrs}/>'
    if storm and scratch: # helle Linien nur in der Wolke
        defs.append(f'<clipPath id="c">{use(below[0][0])}</clipPath>')
    def halo(shapes, color): return f'<g fill="{color}" stroke="{color}" stroke-width="{HALO}">{"".join(use(i) for i, _ in shapes)}</g>'
    # Dunkle Linien nur auf den Flächen und an ihrem Rand
    defs.append(f'<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}">{halo(solid, "#fff")}</mask>')
    fill = lambda shapes: "".join(use(i, f' fill="{c}"') for i, c in shapes)
    light = use("l", f' fill="{k["line"]}"')
    dark = f'<g mask="url(#m)">{use("l", f""" fill="{k["ink"]}" """.rstrip())}</g>'
    body = "" if storm else fill(below) + light
    body += halo(solid, k["paper"]) + fill(solid) + dark
    body += "".join(use(i, f' fill="{c}" stroke="{c}" stroke-width="9"') for i, c in small)
    if storm and scratch: body += fill(below) + f'<g clip-path="url(#c)">{light}</g>'
    frame = f'<path fill="{k["edge"]}" d="{PAPER}"/><path fill="{k["paper"]}" d="{FIELD}"/>'
    width = k.get("width", 8)
    rim = f'<path fill="none" stroke="{k["rim"]}" stroke-width="{width}" d="{FIELD}"/>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>{frame}'
            f'<g clip-path="url(#p)">{body}</g>{rim}</svg>\n')

def main():
    names = sorted(f[:-4] for f in os.listdir(SRC) if f.endswith(".svg"))
    assert len(names) == 48, len(names)
    for deck, k in DECKS.items():
        out = os.path.join(APP, "vendor", f"cards-{deck}")
        os.makedirs(out, exist_ok=True)
        for n in names:
            with open(os.path.join(out, f"{n}.svg"), "w", encoding="utf-8", newline="\n") as f: f.write(card(n, k))
        print(deck, sum(os.path.getsize(os.path.join(out, f"{n}.svg")) for n in names) // 1024, "KB")

if __name__ == "__main__":
    main()
