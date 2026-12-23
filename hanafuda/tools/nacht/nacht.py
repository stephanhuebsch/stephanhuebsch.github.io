# Nachtfassungen einiger Hintergründe für das dunkle Erscheinungsbild: python tools/nacht/nacht.py
# Aus backgrounds/<id>.svg wird backgrounds/<id>-nacht.svg: alle Farben dunkler und kühler, wichtige einzeln gewählt; der
# Fuji bekommt dazu Mond und Sterne. Alle anderen Hintergründe dunkelt style.css nur ab (--nacht).
import os, random, re

APP = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
BG = os.path.join(APP, "backgrounds")

def night(svg, factor, own={}):
    def one(m):
        c = m[0].lower()
        if c in own: return own[c]
        rgb = [int(c[i:i + 2], 16) for i in (1, 3, 5)]
        return "#" + "".join(f"{round(v * f):02x}" for v, f in zip(rgb, factor))
    return re.sub(r"#[0-9a-fA-F]{6}\b", one, svg)

def fuji(svg):
    svg = night(svg, (.3, .34, .46), {
        "#1f3a5c": "#070b1c", "#2c5479": "#0d1530", "#5a8398": "#1a2547", "#b9b49a": "#39375a", # Himmel
        "#5e2a24": "#2b1826", "#9a3f29": "#4d2430", "#a9502f": "#482531", "#5d4a30": "#1c1721", # Berg im Mondlicht
        "#f2ece0": "#5b6a98", "#f4efe6": "#b7c2dc", "#d98253": "#8a5560", "#c9683f": "#7a4552",  # Wolken, Schnee, Grate
    })
    rnd = random.Random(11)
    stars = []
    for _ in range(230):
        x, y = rnd.uniform(0, 1000), rnd.uniform(-420, 700)
        if (x - 655) ** 2 + (y - 505) ** 2 < 75 ** 2: continue
        near = max(0, (y - 420) / 280) # zum Horizont hin blasser
        stars.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rnd.choice((.6, .8, .8, 1.1, 1.5)):.1f}" fill-opacity="{rnd.uniform(.35, .95) * (1 - .75 * near):.2f}"/>')
    moon = ('<radialGradient id="mond"><stop stop-color="#e9e2c4" stop-opacity=".34"/><stop offset=".22" stop-color="#c9cfe0" stop-opacity=".16"/><stop offset="1" stop-color="#8fa0d0" stop-opacity="0"/></radialGradient>'
            '<circle cx="655" cy="505" r="210" fill="url(#mond)"/><circle cx="655" cy="505" r="33" fill="#efe8cd"/>'
            '<g fill="#cfc6a6" fill-opacity=".5"><circle cx="645" cy="497" r="7"/><circle cx="664" cy="514" r="5"/><circle cx="668" cy="493" r="3.5"/><circle cx="650" cy="520" r="3"/></g>')
    sky = '<rect width="1000" height="1000" fill="url(#h)"/>'
    assert svg.count(sky) == 1
    return svg.replace(sky, f'{sky}<g fill="#eef1ff">{"".join(stars)}</g>{moon}')

WORK = {
    "fuji": fuji,
    "bambus-vorn": lambda s: night(s, (.27, .35, .37)),
    "bambus-hinten": lambda s: night(s, (.5, .62, .7)),
}
for name, work in WORK.items():
    with open(os.path.join(BG, f"{name}.svg"), encoding="utf-8") as f: svg = f.read()
    with open(os.path.join(BG, f"{name}-nacht.svg"), "w", encoding="utf-8", newline="\n") as f: f.write(work(svg))
    print(f"{name}-nacht.svg")
