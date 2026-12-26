"""Schneidet einzelne Figuren aus den klassischen Karten (vendor/cards-mantia, CC BY-SA 4.0) aus.

Jede Figur hat ein Lasso, in Hunderteln der Kartenbreite von 976. Was vom Rand des Lassos aus an weißem Papier (und an Farben in
weg) zusammenhängt, fällt weg; Weiß innerhalb einer Umrisslinie bleibt, etwa das Gefieder des Kranichs. nah: Linien bleiben nur,
wo sie an diese Farben grenzen; so lösen sich Blüten von den Blättern dahinter.

Mit farben geht es genauer, und keine Linie wird vom Lasso angeschnitten: Zur Figur gehören die Flächen dieser Farben, die zum
größeren Teil im Lasso liegen, dazu alle Linien, die ihnen näher sind als fremden Flächen (den Weg entlang der Linien gemessen),
auch Mähne, Fühler und Schirmspitzen weit außerhalb. fremd: Vielecke, die nicht dazugehören. male: Vielecke, die vorher in einer
Farbe übermalt werden, etwa ein Blatt vor dem Mond. zieh: Linien (Breite, Punkte), wo auf der Karte etwas anderes den Umriss verdeckt.
Benutzt von klar.py, scherenschnitt.py, mon.py und neon.py. Braucht numpy, scipy, pillow und playwright (Python).
"""
import asyncio, hashlib, math, os, pathlib, tempfile
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HIER = pathlib.Path(__file__).resolve().parent
VENDOR = HIER.parent.parent / "vendor"
MANTIA = VENDOR / "cards-mantia"
BILDER = pathlib.Path(tempfile.gettempdir()) / "hanafuda-figuren"  # die Karten in doppelter Größe, bleiben liegen
KARTEN = [f.stem for f in sorted(MANTIA.glob("[01][0-9]-*.svg"))]
FARBEN = {"rot": (217, 31, 33), "dunkel": (51, 51, 51), "gelb": (255, 235, 92), "orange": (255, 153, 13), "lila": (93, 80, 143),
          "blau": (127, 229, 240), "rosa": (255, 143, 184), "gruen": (79, 179, 113), "weiss": (255, 255, 255)}


def kreis(x, y, r, n=24):
    return [(x + r * math.cos(i * math.tau / n), y + r * math.sin(i * math.tau / n)) for i in range(n)]


FIGUREN = {
    "kranich": ("01-hikari", [(1.0, 4.0), (1.6, 3.75), (3.2, 3.35), (4.4, 2.95), (4.8, 3.1), (3.0, 4.95), (2.5, 6.9), (4.5, 6.95), (6.3, 7.8), (7.2, 9.0), (7.38, 10.3), (6.95, 11.25), (6.4, 11.62), (5.6, 11.45), (5.2, 11.2), (5.3, 13.9), (5.75, 14.2), (5.3, 14.4), (4.4, 15.1), (3.8, 14.25), (4.55, 13.6), (4.35, 11), (4.1, 11), (3.95, 12), (3.55, 13.1), (4.05, 13.5), (3.3, 14.0), (2.45, 13.35), (2.95, 12.95), (3.3, 12.8), (3.45, 11.5), (3.3, 10.0), (2.2, 9.4), (1.4, 8.5), (1.15, 7.5), (1.35, 6), (1.1, 5)], {}),
    "grasmuecke": ("02-tane", [(1.75, 5.2), (3.2, 4.85), (4.5, 5.4), (5, 6.45), (6.2, 7.4), (7.4, 8.6), (7.7, 9.35), (9.0, 9.5), (8.95, 10.75), (7.2, 10.3), (6.8, 10.1), (5.9, 9.95), (5.6, 10.35), (5, 10.3), (3.4, 10.7), (3.4, 10.2), (4, 9.7), (3.1, 8.6), (2.6, 6.3)], {"farben": ["gelb", "gruen", "rot"],
                   "male": [([(5.45, 9.9), (5.6, 9.7), (6.0, 9.59), (6.14, 9.62), (5.9, 9.78), (5.65, 9.9)], "gelb")],
                   "zieh": [(22, [(4.3, 9.84), (4.65, 9.99), (5.05, 10.06), (5.4, 10.0), (5.7, 9.88), (5.95, 9.75), (6.15, 9.62)])],
                   "fremd": [[(3.0, 11.0), (3.4, 9.87), (4.27, 9.87), (4.65, 10.06), (5.05, 10.13), (5.4, 10.07), (5.72, 9.95), (5.98, 9.82), (6.16, 9.7), (6.3, 10.05), (6.0, 11.0)]]}),
    "vorhang": ("03-hikari", [(.52, 7.1), (3.5, 8.3), (6, 8.8), (9.22, 8.8), (9.22, 15.45), (.52, 15.45)], {"weg": ["rosa"], "ganz": True}),
    "kuckuck": ("04-tane", [(.8, 7.9), (1.2, 7.2), (1.8, 6.5), (3.5, 5.95), (3.1, 5), (3.5, 3.6), (5, 2.1), (7.3, 1.65), (7.4, 2), (5.6, 3.8), (5.9, 4.9), (7.4, 2.9), (7.7, 3.0), (7.7, 4.2), (9.0, 4.6), (6.6, 5.6), (6.2, 6.6), (5.3, 7.4), (7.4, 7.9), (7.3, 8.6), (5, 9.2), (2.9, 9.2), (3.5, 7.6), (1.5, 7.7)], {"farben": ["orange"]}),
    "kuckuckmond": ("04-tane", [(.7, 7.95), (.8, 5.5), (1.4, 3.6), (2.0, 5.9), (3.5, 5.95), (3.1, 5), (3.5, 3.6), (5, 2.1), (7.3, 1.65), (7.4, 2), (5.6, 3.8), (5.9, 4.9), (7.4, 2.9), (7.7, 3.0), (7.7, 4.2), (9.0, 4.6), (6.6, 5.6), (6.2, 6.6), (6.4, 7.6), (8.5, 6.4), (8.5, 8.0), (6.0, 10.0), (3.4, 10.0), (1.2, 8.3)], {"farben": ["orange", "rot"],
                    "male": [([(7.1, 7.67), (7.3, 7.5), (7.6, 7.36), (7.9, 7.28), (8.4, 7.2), (8.3, 7.55), (8.1, 7.9), (7.4, 7.97), (7.18, 7.87)], "rot")],
                    "zieh": [(28, [(7.8, 8.42), (8.07, 8.0), (8.28, 7.62), (8.45, 7.15), (8.57, 6.72), (8.61, 6.44)])],
                    "fremd": [[(7.0, 6.0), (8.0, 6.68), (8.3, 6.5), (8.55, 6.36), (8.7, 6.4), (8.66, 6.76), (8.53, 7.19), (8.37, 7.67), (8.16, 8.05), (7.9, 8.5), (8.5, 10), (9.3, 10), (9.3, 5.5)]]}),
    "bruecke": ("05-tane", [(.52, 9.9), (3.9, 12.1), (4.2, 11.6), (4.0, 10.7), (5.3, 10.7), (5.6, 11.1), (6.4, 10.7), (9.0, 11.6), (8.9, 12.2), (6.9, 13.3), (6.9, 15.45), (5.6, 15.45), (5.6, 14.3), (3.6, 15.45), (.52, 15.45)], {"farben": ["gelb", "orange", "rot"]}),
    "falter1": ("06-tane", [(1.0, 5.8), (.95, 3.2), (2.0, 2.2), (3.4, 2.1), (5.1, 3.0), (5.1, 3.4), (4.5, 3.7), (5.9, 3.3), (5.9, 3.6), (4.0, 4.25), (3.2, 4.6), (1.1, 6.4)], {"farben": ["gelb", "rot"]}),
    "falter2": ("06-tane", [(4.5, 4.3), (5.9, 3.8), (6.7, 3.7), (7.8, 3.85), (7.9, 4.7), (8.95, 4.85), (8.95, 7.35), (8.75, 8.05), (8.4, 7.95), (6.5, 6.3), (5.8, 6.1), (3.85, 5.25), (3.9, 4.95), (4.5, 5.3)], {"farben": ["gelb", "rot"]}),
    "eber": ("07-tane", [(1.1, 7.5), (1.6, 6.9), (2.4, 7.3), (2.6, 8.1), (5, 8.5), (8, 10.3), (9.15, 12.1), (8.8, 12.8), (7.6, 13.95), (6.4, 13.4), (6.0, 14.2), (5.0, 14.2), (5.0, 13.2), (5.3, 12.7), (3.4, 11.7), (3.2, 12.2), (3.2, 13.3), (2.4, 13.55), (2.2, 12.9), (1.9, 13.95), (.8, 14.0), (.8, 12.8), (1.7, 11.9), (1.4, 11.2), (1.7, 10.5), (2.2, 10.3), (1.4, 8.8)], {"farben": ["orange"],
             "zieh": [(18, [(5.13, 14.0), (5.3, 14.07), (5.54, 14.13), (5.68, 13.97)])],
             "fremd": [[(5.76, 13.85), (5.7, 14.05), (5.57, 14.2), (5.2, 14.15), (5.2, 15), (6.5, 15), (6.3, 13.8)]]}),
    "gans1": ("08-tane", [(4.5, 3.95), (5.2, 2.75), (4.7, 2.3), (6.2, 1.5), (7.9, .85), (8.6, 1.2), (9.2, 2.0), (9.2, 3.4), (7.9, 2.7), (6.5, 2.9), (5.2, 3.3)], {"farben": ["orange", "rot"]}),
    "gans2": ("08-tane", [(.53, 5.9), (.53, 5.1), (1.2, 4.75), (.53, 4.7), (.55, 4.3), (2.2, 3.5), (4.0, 2.95), (4.4, 3.3), (5.7, 5.3), (5.2, 5.5), (3.6, 4.75), (2.2, 5.0), (1.2, 5.3)], {"farben": ["orange", "rot"]}),
    "schale": ("09-tane", [(3.5, 8.2), (5.8, 8.15), (8.1, 9.5), (9.2, 11.9), (8.9, 12.25), (7.0, 12.2), (6.8, 12.85), (6.2, 12.75), (4.3, 11.2), (4.5, 10.6), (3.95, 9.7), (3.65, 8.9)], {"farben": ["rot"]}),
    "hirsch": ("10-tane", [(.9, 3.8), (1.3, 4.2), (1.55, 3.7), (2.6, 4.6), (3.0, 5.45), (4.5, 6.0), (4.45, 6.75), (2.9, 7.3), (3.4, 8.3), (5.5, 8.2), (8.2, 8.55), (8.38, 9.0), (7.8, 9.7), (7.5, 11.2), (7.4, 12.6), (6.5, 14.6), (6.5, 15.1), (5.3, 15.1), (5.5, 14.4), (5.9, 12.4), (5.1, 11.2), (3.4, 11.6), (3.3, 12.5), (3.1, 14.4), (3.2, 15.45), (1.6, 15.45), (1.8, 14), (1.65, 11.4), (1.0, 10.4), (1.0, 8), (1.3, 5.6)], {"farben": ["orange"]}),
    "dichter": ("11-hikari", [(4.2, 5.9), (3.8, 5.6), (6.2, 4.15), (8.0, 4.35), (8.05, 4.65), (7.0, 5.5), (7.0, 6.1), (7.4, 7.5), (7.5, 8.5), (7.1, 9.1), (7.3, 10.35), (6.95, 10.7), (6.5, 10.3), (6.65, 11.85), (6.4, 12.8), (5.9, 13.0), (5.2, 13.3), (4.0, 12.9), (3.6, 12.0), (2.4, 11.6), (2.6, 11.0), (3.3, 10.2), (4.02, 9.1), (3.95, 8.0), (4.5, 7.3), (3.8, 6.2)], {"farben": ["rot", "lila", "gelb", "dunkel"]}),
    "frosch": ("11-hikari", [(.55, 12.0), (1.0, 11.9), (1.6, 11.9), (1.9, 11.1), (2.6, 11.1), (2.95, 11.8), (2.7, 12.6), (3.3, 13.5), (3.95, 13.9), (4.0, 14.7), (3.3, 14.7), (2.6, 14.5), (1.6, 14.9), (.6, 14.7), (.7, 14.2), (1.2, 14.0), (.55, 13.2)], {"farben": ["orange"]}),
    "schwalbe": ("11-tane", [(1.0, 10.4), (1.0, 9.4), (1.6, 8.2), (1.7, 7.4), (2.0, 6.8), (2.8, 6.3), (3.3, 6.2), (3.4, 6.6), (5.8, 6.4), (6.5, 6.7), (5.6, 7.6), (5.6, 9.3), (6.7, 11.5), (7.5, 14.2), (7.6, 15.35), (7.2, 15.35), (6.8, 13.8), (5.2, 11.0), (5.1, 14.5), (4.8, 14.4), (4.6, 13), (3.4, 9.5), (2.3, 9.6), (1.4, 10.4)], {"farben": ["gelb", "rot"]}),
    "phoenix": ("12-hikari", [(.53, .55), (9.22, .55), (9.22, 8.5), (7.0, 9.6), (4.7, 9.6), (4.2, 8.7), (6.3, 6.9), (4.6, 4.8), (4.5, 6.2), (3.4, 6.1), (3.0, 7.4), (1.4, 7.5), (.53, 6.4)], {"farben": ["lila", "rot"], "fremd": [[(3.2, 7.4), (4.6, 7.4), (5.15, 8.5), (5.15, 9.0), (4.6, 9.4), (3.2, 9.4)]]}),
    "kirsche": ("03-kasu-1", kreis(2.15, 7.2, 1.45), {"weg": ["dunkel"], "nah": ["rosa"], "voll": True, "eins": True}),
    "glyzinie": ("04-kasu-1", [(3.4, 4.1), (4.6, 3.9), (5.2, 4.2), (5.3, 6.5), (6.6, 6.8), (6.7, 9.6), (6.6, 13.2), (5.0, 14.5), (4.3, 14.5), (3.0, 12.9), (3.2, 10.2), (3.2, 7.7), (3.4, 6.0)], {"eins": True}),
    "iris": ("05-kasu-1", [(1.0, 8.4), (1.6, 6.4), (3.2, 4.6), (5.3, 4.5), (7.3, 5.8), (7.9, 7.9), (5.0, 9.6), (3.2, 8.8)], {"weg": ["dunkel"], "nah": ["lila", "gelb"]}),
    "pfingstrose": ("06-kasu-2", kreis(4.75, 10.5, 3.95), {"weg": ["dunkel"], "nah": ["rot"]}),
    "klee": ("07-kasu-1", [(.7, 5.2), (2.0, 1.8), (4.6, 2.5), (5.9, 4.5), (5.8, 7.6), (4.4, 8.6), (3.9, 9.6), (2.2, 9.0), (.6, 7.4)], {"eins": True}),
    "kiku": ("09-kasu-1", kreis(4.3, 9.6, 3.8), {"weg": ["dunkel"], "nah": ["rot", "gelb"], "eins": True}),
    "ahorn": ("10-kasu-2", [(.8, 1.4), (5.0, 1.4), (5.0, 3.3), (6.1, 3.5), (6.1, 4.2), (5.8, 6.2), (2, 6.4), (.7, 4.4)], {"nah": ["gelb"]}),
    "weide": ("11-hikari", [(1.1, 2.2), (2.6, 1.75), (3.6, 2.0), (4.7, 4.6), (3.9, 4.7), (3.3, 8.9), (2.5, 8.9), (2.05, 7.2), (1.2, 10.2), (.55, 9.7), (.55, 6.4), (1.5, 4.5)], {"farben": ["dunkel"], "fransen": True}),
    "huegel": ("08-kasu-1", [(.53, 8), (9.22, 8), (9.22, 15.47), (.53, 15.47)], {"ganz": True}),
    "mond": ("08-hikari", kreis(4.14, 5.03, 3.52, 60), {"weg": ["rot"], "voll": True, "eins": True}),
    "paulownie": ("12-kasu-1", [(3.2, 1.2), (7.2, 1.6), (8.6, 4.9), (8.6, 6.4), (6.6, 6.6), (4.4, 7.1), (3.7, 5.2)], {"farben": ["lila"], "fremd": [[(6.85, 7.0), (7.4, 5.0), (9.2, 4.6), (9.2, 7.0)]]}),
}


def rastern():
    """Alle klassischen Karten einmal als PNG in 1952 × 3200."""
    from playwright.async_api import async_playwright

    async def los():
        async with async_playwright() as p:
            b = await p.chromium.launch()
            s = await b.new_page(viewport={"width": 1952, "height": 3200})
            for k in KARTEN:
                await s.goto(f"file://{MANTIA / k}.svg")
                await s.screenshot(path=str(BILDER / f"{k}.png"))
            await b.close()
    if len(list(BILDER.glob("*.png"))) < 48:
        BILDER.mkdir(exist_ok=True)
        asyncio.run(los())


def ist(im, name, tol=40):
    return np.abs(im - np.array(FARBEN[name])).max(2) < tol


_merk = {}


def karte(k):
    if k not in _merk:
        rastern()
        _merk[k] = np.array(Image.open(BILDER / f"{k}.png").convert("RGB")).astype(int)
    return _merk[k]


def kiefer():
    """Die Kiefer ragt auf jeder Karte aus dem Bild: linke Hälfte der großen von 01-kasu-2, gespiegelt."""
    halb = figur("01-kasu-2").crop((873, 0, 1375, 2010))
    w, h = halb.size
    ganz = Image.new("RGBA", (w * 2, h))
    ganz.paste(halb, (0, 0))
    ganz.paste(halb.transpose(Image.Transpose.FLIP_LEFT_RIGHT), (w, 0))
    return ganz


def pflaume():
    """Der Kartenrand schneidet die Pflaumenblüte links an: Dort steht ihr rechtes Blatt noch einmal, gespiegelt."""
    im = karte("02-kasu-1")
    y0, y1, links, rechts = 2270, 2620, 114, 890

    def hoehe(x):  # von wo bis wo das Blatt in dieser Spalte rot ist
        y = y0 + np.flatnonzero(ist(im[y0:y1, x:x + 1], "rot")[:, 0])
        return y.min(), y.max()

    oben, unten = hoehe(links)
    x = min(range(600, rechts), key=lambda x: abs(np.subtract(*hoehe(x)) - (oben - unten)))  # dort ist das rechte Blatt genauso hoch
    dy = round((oben + unten - sum(hoehe(x))) / 2)
    stueck = np.roll(im[:, x:x + 340], dy, 0)[:, ::-1]
    im = np.hstack([stueck, im[:, links:]])
    v = 340 - links
    lasso = [((v + x) / 200, y / 200) for x, y in ((-60, 2250), (900, 2250), (950, 2750), (449, 2900), (0, 2850), (-60, 2700))]
    im, a = flaechen(im, lasso, {"farben": ["rot", "gelb"], "rand": (0, im.shape[1])})
    return beschnitten(im, a)


def schleife(k):
    """Die Schleife einer Tanzaku-Karte: die größte zusammenhängende rote oder blaue Fläche samt Schrift und Umriss."""
    im = karte(k)
    f = nd.binary_opening(ist(im, "rot") | ist(im, "lila"), iterations=22)
    lab, n = nd.label(f)
    f = lab == 1 + np.argmax(nd.sum(f, lab, range(1, n + 1)))
    f = nd.binary_fill_holes(nd.binary_closing(np.pad(f, 60), iterations=40)[60:-60, 60:-60])
    a = nd.distance_transform_edt(~f) < 15
    ys, xs = np.where(a)
    alpha = nd.gaussian_filter(a.astype(float), .9) * 255
    return Image.fromarray(np.dstack([im, alpha]).clip(0, 255).astype(np.uint8)).crop((int(xs.min()) - 4, int(ys.min()) - 4, int(xs.max()) + 5, int(ys.max()) + 5))


VORSPRUNG = 19  # so breit sind die Umrisse; wo die Figur an etwas anderes stößt, bekommt sie die ganze Linie


def flaechen(im, lasso, wie):
    """Maske der Figur aus ihren Farbflächen und den Linien, die ihnen am nächsten sind"""
    im = im.copy()

    def vieleck(p):
        m = Image.new("L", (im.shape[1], im.shape[0]))
        ImageDraw.Draw(m).polygon([(x * 200, y * 200) for x, y in p], fill=255)
        return np.array(m) > 0

    for p, f in wie.get("male", []):
        im[vieleck(p)] = FARBEN[f]
    for d, p in wie.get("zieh", []):
        m = Image.new("L", (im.shape[1], im.shape[0]))
        punkte = [(x * 200, y * 200) for x, y in p]
        ImageDraw.Draw(m).line(punkte, fill=255, width=d, joint="curve")
        for x, y in punkte:
            ImageDraw.Draw(m).ellipse((x - d / 2, y - d / 2, x + d / 2, y + d / 2), fill=255)
        im[np.array(m) > 0] = 0
    innen = vieleck(lasso)
    eigen, fremd = np.zeros(innen.shape, bool), np.zeros(innen.shape, bool)
    for f in FARBEN:
        if f == "weiss":
            continue
        lab, n = nd.label(ist(im, f))
        alle, drin = np.bincount(lab.ravel(), minlength=n + 1), np.bincount(lab[innen], minlength=n + 1)
        gross = alle >= 40
        gross[0] = False
        ja = gross & (drin > alle * .5) & (f in wie["farben"])
        eigen |= ja[lab]
        fremd |= (gross & ~ja)[lab]
    for p in wie.get("fremd", []):
        fremd |= vieleck(p)
    eigen &= ~fremd
    # Beide breiten sich entlang der Linien aus; was zuerst da ist, bekommt den Bildpunkt
    b = im.shape[1]
    art = np.where(eigen, 1, np.where(fremd, 2, np.where(im.min(2) > 200, 9, 0))).astype(np.uint8)
    rahmen = np.ones(art.shape, bool)  # außerhalb der Karte ist nichts
    links, rechts = wie.get("rand", (106, 1846))
    rahmen[106:3094, links + 1:rechts - 1] = False
    art[rahmen] = 9
    art = art.ravel()
    front = {i: np.flatnonzero(art == i) for i in (1, 2)}
    gerade, rundum = np.array([-b, -1, 1, b]), np.array([-b - 1, -b, -b + 1, -1, 1, b - 1, b, b + 1])
    runde = 0
    while len(front[1]) or len(front[2]):
        for i in (1, 2) if runde >= VORSPRUNG else (1,):
            z = np.unique((front[i][:, None] + (rundum if runde % 2 else gerade)).ravel())
            z = z[(z >= 0) & (z < art.size)]
            z = z[art[z] == 0]
            art[z] = i
            front[i] = z
        runde += 1
        if runde < VORSPRUNG and not len(front[1]):
            runde = VORSPRUNG
    art = art.reshape(im.shape[:2])
    a = nd.binary_fill_holes(art == 1)
    # Wo fremde Linien an den Umriss stoßen, bleiben Stummel: weg mit allem, was dort dünner ist als er (nicht, wo die Figur selbst solche Fransen hat)
    if not wie.get("fransen"):
        grenze = nd.distance_transform_edt(art != 2) < 20
        tief = nd.distance_transform_edt(a) > 12
        # So breit ist der Umriss dort, wo er an Papier oder eine fremde Farbe grenzt
        weg = nd.distance_transform_edt(~eigen)
        kante = weg[(art == 1) & ~eigen & nd.binary_dilation((art == 9) | fremd)]
        breite = np.median(kante[kante < 30])
        a &= ~grenze | eigen | ((nd.distance_transform_edt(~tief) <= 12.5) & (weg <= breite + 1) & (nd.gaussian_filter(a.astype(float), 11) > .47))
    lab, n = nd.label(a)
    a = (np.bincount(lab.ravel(), minlength=n + 1) > 1500)[lab] & a
    return im, a


def beschnitten(im, a):
    ys, xs = np.where(a)
    x0, y0, x1, y1 = max(0, xs.min() - 6), max(0, ys.min() - 6), xs.max() + 7, ys.max() + 7
    alpha = nd.gaussian_filter(a.astype(float), .9) * 255
    return Image.fromarray(np.dstack([im, alpha]).clip(0, 255).astype(np.uint8)).crop((int(x0), int(y0), int(x1), int(y1)))


def ausschnitt(im, lasso, wie):
    """Maske der Figur: was im Lasso nicht mit dem Papier am Rand zusammenhängt"""
    m = Image.new("L", (im.shape[1], im.shape[0]))
    ImageDraw.Draw(m).polygon([(x * 200, y * 200) for x, y in lasso], fill=255)
    innen = np.array(m) > 0
    papier = innen & (im.min(2) > 200)
    for w in wie.get("weg", []):
        papier |= innen & ist(im, w)
    rand = innen & ~nd.binary_erosion(innen, iterations=3)
    lab, _ = nd.label(papier)
    draussen = np.unique(lab[rand & papier])
    a = innen & ~np.isin(lab, draussen[draussen > 0])
    if "nah" in wie:
        farbig = np.zeros_like(a)
        for w in wie["nah"]:
            farbig |= a & ist(im, w)
        farbig = nd.binary_opening(farbig, iterations=3)
        a &= nd.distance_transform_edt(~farbig) < 17
    lab, n = nd.label(a)
    gross = nd.sum(a, lab, range(1, n + 1))
    a = np.isin(lab, 1 + np.flatnonzero(gross > (300 if wie.get("ganz") else 2500)))
    if wie.get("eins"):
        lab, n = nd.label(a)
        a = lab == 1 + np.argmax(nd.sum(a, lab, range(1, n + 1)))
    if wie.get("voll"):
        a = nd.binary_fill_holes(a)
    return a


def figur(name):
    """RGBA-Bild der Figur in doppelter Größe (200 Bildpunkte je Einheit), knapp beschnitten."""
    if ("f", name) in _merk:
        return _merk["f", name]
    if name in GANZ:
        _merk["f", name] = GANZ[name]()
        return _merk["f", name]
    k, lasso, wie = FIGUREN[name] if name in FIGUREN else (name, [(.53, .53), (9.23, .53), (9.23, 15.47), (.53, 15.47)], {"ganz": True})
    # Ausschneiden dauert: Das Ergebnis bleibt liegen, bis sich das Lasso ändert (ändert sich das Verfahren: BILDER leeren)
    datei = BILDER / f"figur-{name}-{hashlib.md5(repr((k, lasso, wie)).encode()).hexdigest()[:8]}.webp"
    if datei.exists():
        _merk["f", name] = Image.open(datei).convert("RGBA")
        return _merk["f", name]
    im = karte(k)
    if "farben" in wie:
        im, a = flaechen(im, lasso, wie)
    else:
        a = ausschnitt(im, lasso, wie)
    bild = beschnitten(im, a)
    bild.save(datei.with_suffix(f".{os.getpid()}.tmp"), "WEBP", lossless=True, exact=True, method=0)
    datei.with_suffix(f".{os.getpid()}.tmp").replace(datei)
    _merk["f", name] = bild
    return bild


GANZ = {"kiefer": kiefer, "pflaume": pflaume}
