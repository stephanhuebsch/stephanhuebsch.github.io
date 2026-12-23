"""Kartendesign „Poker“: macht aus den Pokerkarten von AustinGabriel (CC0) die 48 Hanafuda-Karten in vendor/cards-poker/.

    python tools/poker/poker.py <Ordner mit den SVG-Dateien>

Der Ordner enthält sie als <farbe>-<rang>.svg (hearts-ace.svg, clubs-10.svg …) und die Rückseite als back-red.svg.
Quelle und Zuordnung: vendor/cards-poker/SOURCES.txt.

Pokerkarten haben das Format 5:7, die Karten der App sind schmaler (512:839). Statt alles in die Länge zu ziehen, rückt das
Skript die Teile neu zurecht: Die Zeichen in den Ecken bleiben dort, die Farbzeichen in der Mitte rücken in der Höhe
auseinander, das Bild von Bube und Dame bleibt in der Mitte. Ihre Form ändert sich dabei nicht (das Bild wird 4 % schmaler).
"""
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

W, OLD, H = 1500, 2100, 2458  # Breite, bisherige und neue Höhe
SVG = "{http://www.w3.org/2000/svg}"
OUT = Path(__file__).resolve().parents[2] / "vendor" / "cards-poker"

SUITS = ["hearts", "spades", "diamonds", "clubs"]
RANKS = ["ace", *map(str, range(2, 11)), "jack", "queen"]  # Januar bis Dezember
# Je Monat in der Reihenfolge der App (js/cards.js): Licht, Tane, Schleife, Kasu
SPECIAL = ["hikari tanzaku", "tane tanzaku", "hikari tanzaku", "tane tanzaku", "tane tanzaku", "tane tanzaku",
           "tane tanzaku", "hikari tane", "tane tanzaku", "tane tanzaku", "hikari tane tanzaku", "hikari"]


def names(month):
    special = SPECIAL[month].split()
    kasu = 4 - len(special)
    return [f"{month + 1:02}-{n}" for n in special + (["kasu"] if kasu == 1 else [f"kasu-{i + 1}" for i in range(kasu)])]


# ---------- Lesen ----------
def times(m, n):
    a, b, c, d, e, f = m
    g, h, i, j, k, l = n
    return (a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f)


def matrix(node):
    text = node.get("transform")
    return tuple(map(float, re.findall(r"-?[\d.]+(?:e-?\d+)?", text))) if text else (1, 0, 0, 1, 0, 0)


def rect(node):  # als Pfad, damit alles gleich behandelt wird
    x, y, w, h = (float(node.get(k, 0)) for k in ("x", "y", "width", "height"))
    return f"M{x},{y}L{x + w},{y}L{x + w},{y + h}L{x},{y + h}Z"


def style(node):
    return dict(p.split(":") for p in (node.get("style") or "").rstrip(";").split(";") if p)


# Alle sichtbaren Teile als (matrix, pfad, stil, kasten); der Kasten aus den Stützpunkten genügt hier
def parts(file):
    found = []

    def walk(node, m):
        m = times(m, matrix(node))
        if node.tag in (SVG + "path", SVG + "rect"):
            d, css = node.get("d") or rect(node), style(node)
            if css.get("fill") == "none" and "stroke" not in css:
                return
            n = list(map(float, re.findall(r"-?[\d.]+", d)))
            pts = [(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]) for x, y in zip(n[::2], n[1::2])]
            xs, ys = zip(*pts)
            found.append((m, d, css, (min(xs), min(ys), max(xs), max(ys))))
        for child in node:
            walk(child, m)

    walk(ET.parse(file).getroot(), (1, 0, 0, 1, 0, 0))
    return found[1:]  # ohne das weiße Papier, das zeichnet write()


# ---------- Schreiben ----------
def short(x, digits):
    text = f"{x:.{digits}f}"
    text = (text.rstrip("0").rstrip(".") if "." in text else text) or "0"
    return re.sub(r"^(-?)0\.", r"\1.", "0" if text == "-0" else text)


# Relative Angaben und nur so viele Stellen, wie man sehen kann: auf gut ein Zehntel der 1500 Einheiten genau. Gerechnet wird
# in ganzen Schritten dieser Größe, damit sich das Runden nicht aufsummiert
def compact(d, scale):
    digits = 0
    while scale * 10 ** -digits > .15:
        digits += 1
    out, x, y, start = [], 0, 0, (0, 0)
    for command, numbers in re.findall(r"([MLCZ])([^MLCZ]*)", d):
        if command == "Z":
            out.append("z")
            x, y = start
            continue
        n = [round(float(v) * 10 ** digits) for v in re.findall(r"-?[\d.]+", numbers)]
        size = 6 if command == "C" else 2
        words = []
        for k in range(0, len(n), size):
            words += [v - (y if i % 2 else x) for i, v in enumerate(n[k:k + size])]
            x, y = n[k + size - 2:k + size]
            if command == "M" and k == 0:
                start = (x, y)
        text = " ".join(short(v / 10 ** digits, digits) for v in words)
        out.append(command.lower() + text.replace(" -", "-"))
    return "".join(out)


def path(m, d, css):
    look = {"rgb(204,0,0)": "#c00", "rgb(223,0,0)": "#c00", "rgb(255,207,64)": "#ffcf40", "rgb(6,25,116)": "#061974", "white": "#fff", "rgb(200,16,46)": "#c8102e"}
    attrs = f' transform="matrix({" ".join(short(v, 5) for v in m)})"'
    if css.get("fill") == "none":
        attrs += f' fill="none" stroke="#000" stroke-width="{css["stroke-width"].removesuffix("px")}"'
    elif css.get("fill"):
        attrs += f' fill="{look[css["fill"]]}"'
    if css.get("fill-rule") != "nonzero":
        attrs += ' fill-rule="evenodd"'
    scale = max(abs(m[0]) + abs(m[1]), abs(m[2]) + abs(m[3]))
    return f'<path{attrs} d="{compact(d, scale)}"/>'


def write(file, shapes):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="none"><path fill="#fff" d="M0 0H{W}V{H}H0Z"/>{"".join(shapes)}</svg>\n'
    file.write_text(svg, encoding="utf-8", newline="\n")


# ---------- Umordnen ----------
def move(m, dx, dy):
    return times((1, 0, 0, 1, dx, dy), m)


def around(m, sx, sy, x, y, to_x, to_y):  # skaliert um den Punkt (x, y) und setzt ihn auf (to_x, to_y)
    return times((sx, 0, 0, sy, to_x - sx * x, to_y - sy * y), m)


INSET = 30  # Die Zeichen in den Ecken rücken etwas nach innen, damit der Goldrand (.rim in style.css) sie nicht verdeckt
COURT = .955  # so viel schmaler ist das Bild von Bube und Dame, damit es neben ihnen Platz hat


def card(file, court):
    shapes = []
    for m, d, css, (x0, y0, x1, y1) in parts(file):
        x, y = (x0 + x1) / 2, (y0 + y1) / 2
        if x1 < 200 and y1 < 450:  # Ecke links oben
            m = move(m, INSET, INSET)
        elif x0 > W - 200 and y0 > OLD - 450:  # Ecke rechts unten
            m = move(m, -INSET, H - OLD - INSET)
        elif court:
            m = around(m, COURT, 1, W / 2, OLD / 2, W / 2, H / 2)
        else:
            m = around(m, 1, 1, x, y, W / 2 + (x - W / 2) * .92, H / 2 + (y - OLD / 2) * H / OLD)
        shapes.append(path(m, d, css))
    return shapes


# Das Gitter der Rückseite wird länger, die Rosette in der Mitte bleibt rund
def back(file):
    shapes = []
    for m, d, css, (x0, y0, x1, y1) in parts(file):
        middle = x0 > 370 and x1 < W - 370 and y0 > 670 and y1 < OLD - 670
        m = around(m, 1, 1 if middle else H / OLD, W / 2, OLD / 2, W / 2, H / 2)
        shapes.append(path(m, d, css))
    return shapes


if __name__ == "__main__":
    source = Path(sys.argv[1])
    OUT.mkdir(exist_ok=True)
    for month, rank in enumerate(RANKS):
        for suit, name in zip(SUITS, names(month)):
            write(OUT / f"{name}.svg", card(source / f"{suit}-{rank}.svg", rank in ("jack", "queen")))
    write(source / "rueckseite.svg", back(source / "back-red.svg"))  # daraus rueckseite.webp, s. SOURCES.txt
