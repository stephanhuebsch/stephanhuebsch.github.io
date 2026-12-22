# Kartendesign „Gold“ aus den Karten von Louie Mantia (vendor/cards-mantia, CC BY-SA 4.0): python3 tools/gold/gold.py
#
#  - Alles Dunkle wird Blattgold, je ein schräger Verlauf über die ganze Karte: Dunkelgrau (#333333) mittleres Gold,
#    Schwarz (auch was ohne eigene Farbe schwarz wäre, meist die Linien darüber) dunkles.
#  - Der äußere Rand, bei Mantia die Farbe hinter dem Bild, ist ein goldener Ring im SVG selbst.
#  - Das weiße Papier wird durchsichtig. Darunter legt die App eine holografische Folie (.design-gold in style.css),
#    die in der Großansicht mit dem Neigen der Karte schillert.
# Dazu glitzer.svg (Kachel für die Folie) und rueckseite.svg. Alles landet in vendor/cards-gold.
import os, random, re

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.normpath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(APP, "vendor", "cards-mantia")
OUT = os.path.join(APP, "vendor", "cards-gold")
W, H = 976, 1600

def stops(*pairs):
    return "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in pairs)

# Linien: eher dunkles Gold, damit sie auf der hellen Folie lesbar bleiben
INK = stops((0, "#5a3b0a"), (.16, "#9c7020"), (.3, "#d9ae4e"), (.4, "#8a611a"), (.55, "#b98a30"),
            (.68, "#e6c167"), (.8, "#94691d"), (1, "#5e400d"))
# Was im Original schwarz statt dunkelgrau ist, sind meist Linien über dunkelgrauen Flächen: noch dunkleres Gold
DARK = stops((0, "#3a2604"), (.18, "#6a4810"), (.32, "#9a7226"), (.42, "#573a0b"), (.58, "#7f5a19"),
             (.7, "#a07a2c"), (.84, "#5f410d"), (1, "#3c2805"))
# Rand und Rückseite: heller, mit Glanzstreifen
FRAME = stops((0, "#7d5712"), (.12, "#e9c870"), (.22, "#b2862b"), (.34, "#fff0b0"), (.44, "#c0943a"),
              (.6, "#8f6519"), (.72, "#f3d685"), (.84, "#b0842a"), (1, "#6f4c10"))

def grad(gid, body, x2=W, y2=H):
    return f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="{x2}" y2="{y2}">{body}</linearGradient>'

DEFS = f"<defs>{grad('gold-ink', INK)}{grad('gold-dark', DARK)}{grad('gold-frame', FRAME)}</defs>"

def card(svg):
    backing = re.search(r'<path[^>]*class="st0"[^>]*\bd="([^"]+)"', svg, re.S)
    backing = backing or re.search(r'<path[^>]*\bd="([^"]+)"[^>]*class="st0"', svg, re.S)
    paper = backing.group(1)
    svg = re.sub(r"#333333", "url(#gold-ink)", svg, flags=re.I)
    svg = re.sub(r"#000000", "url(#gold-dark)", svg, flags=re.I)
    svg = re.sub(r"\.st0\{fill:#FFFFFF;\}", ".st0{fill:none;}", svg, flags=re.I)
    assert ".st0{fill:none;}" in svg
    ring = (f'<path fill="url(#gold-frame)" fill-rule="evenodd" d="M0,0H{W}V{H}H0Z {paper}"/>'
            f'<path fill="none" stroke="#6b4a10" stroke-opacity=".55" stroke-width="3" d="{paper}"/>')
    # Pfade ohne eigene Farbe wären schwarz: dunkles Gold wird zur Vorgabe, die sie erben
    svg = re.sub(r"<svg\b", '<svg fill="url(#gold-dark)"', svg, count=1)
    start = re.search(r"<svg\b[^>]*>", svg).end()
    end = svg.rindex("</svg>")
    return svg[:start] + DEFS + svg[start:end] + ring + svg[end:]

def glitter(seed=7, size=240):
    # Funken in allen Farben, dazwischen ein paar vierzackige Sterne; nahtlos kachelbar
    rnd = random.Random(seed)
    out = []
    def at(x, y, draw):
        for dx in (-size, 0, size):
            for dy in (-size, 0, size):
                if -8 < x + dx < size + 8 and -8 < y + dy < size + 8:
                    out.append(draw(x + dx, y + dy))
    for _ in range(130):
        x, y = rnd.uniform(0, size), rnd.uniform(0, size)
        r, hue = rnd.uniform(.8, 2.1), rnd.randrange(360)
        col = f"hsl({hue} 95% {rnd.randrange(52, 72)}%)"
        op = rnd.uniform(.35, .85)
        at(x, y, lambda x, y: f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.2f}" fill="{col}" opacity="{op:.2f}"/>')
    for _ in range(16):
        x, y = rnd.uniform(0, size), rnd.uniform(0, size)
        s, hue = rnd.uniform(3.5, 7), rnd.randrange(360)
        col = f"hsl({hue} 90% 70%)"
        def star(x, y, s=s, col=col):
            k = s * .22
            d = f"M{x:.1f},{y - s:.1f}Q{x + k:.1f},{y - k:.1f} {x + s:.1f},{y:.1f}Q{x + k:.1f},{y + k:.1f} {x:.1f},{y + s:.1f}Q{x - k:.1f},{y + k:.1f} {x - s:.1f},{y:.1f}Q{x - k:.1f},{y - k:.1f} {x:.1f},{y - s:.1f}Z"
            return f'<path d="{d}" fill="{col}" opacity=".9"/><circle cx="{x:.1f}" cy="{y:.1f}" r="{s * .18:.2f}" fill="#fff"/>'
        at(x, y, star)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}">{"".join(out)}</svg>\n'

def back():
    # Blattgold mit Seigaiha (Wellen aus Halbkreisen) in einem Feld mit doppelter Linie, in der Mitte ein Kreis
    m, r = 92, 46
    waves = []
    for row in range(-1, int((H - 2 * m) / (r / 2)) + 3):
        y = m + row * r / 2
        off = (row % 2) * r
        for col in range(-1, int((W - 2 * m) / (2 * r)) + 3):
            x = m + col * 2 * r + off
            for k in (1, .72, .44):
                waves.append(f'<path d="M{x - r * k:.1f},{y:.1f}A{r * k:.1f},{r * k:.1f} 0 0 1 {x + r * k:.1f},{y:.1f}"/>')
    field = f'<rect x="{m}" y="{m}" width="{W - 2 * m}" height="{H - 2 * m}" rx="18"/>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="none">'
            f'<defs>{grad("f", FRAME)}<linearGradient id="s" x1="0" y1="0" x2="1" y2="1">{stops((0, "#fff6cf"), (.5, "#fff6cf00"), (1, "#5a3b0a"))}</linearGradient>'
            f'<clipPath id="c">{field}</clipPath></defs>'
            f'<rect width="{W}" height="{H}" fill="url(#f)"/>'
            # Wellen: unten ein dunkler Schatten, oben eine helle Kante, so wirken sie eingeprägt
            f'<g clip-path="url(#c)" fill="none" stroke-width="5"><g stroke="#5a3b0a" stroke-opacity=".45" transform="translate(0 3)">{"".join(waves)}</g>'
            f'<g stroke="#fff3c4" stroke-opacity=".55">{"".join(waves)}</g></g>'
            f'<g fill="none"><rect x="{m - 22}" y="{m - 22}" width="{W - 2 * m + 44}" height="{H - 2 * m + 44}" rx="30" stroke="#6b4a10" stroke-opacity=".6" stroke-width="6"/>'
            f'<rect x="{m}" y="{m}" width="{W - 2 * m}" height="{H - 2 * m}" rx="18" stroke="#fff0b0" stroke-opacity=".8" stroke-width="4"/></g>'
            f'<circle cx="{W / 2}" cy="{H / 2}" r="150" fill="url(#f)" stroke="#6b4a10" stroke-opacity=".6" stroke-width="6"/>'
            f'<circle cx="{W / 2}" cy="{H / 2}" r="122" fill="none" stroke="#fff0b0" stroke-opacity=".8" stroke-width="4"/>'
            f'<rect width="{W}" height="{H}" fill="url(#s)" opacity=".35"/></svg>\n')

def main():
    os.makedirs(OUT, exist_ok=True)
    names = sorted(f for f in os.listdir(SRC) if f.endswith(".svg"))
    assert len(names) == 48, len(names)
    for f in names:
        with open(os.path.join(SRC, f), encoding="utf-8") as fh:
            svg = fh.read()
        with open(os.path.join(OUT, f), "w", encoding="utf-8") as fh:
            fh.write(card(svg))
    with open(os.path.join(OUT, "glitzer.svg"), "w", encoding="utf-8") as fh:
        fh.write(glitter())
    with open(os.path.join(OUT, "rueckseite.svg"), "w", encoding="utf-8") as fh:
        fh.write(back())
    print(f"{len(names)} Karten, glitzer.svg und rueckseite.svg in {os.path.relpath(OUT, APP)}")

if __name__ == "__main__":
    main()
