"""Kartendesign „Manga“: die klassischen Karten in Schwarz und Weiß, mit den Mitteln eines Mangas gezeichnet.

    python tools/kartendesigns/manga.py          schreibt vendor/cards-manga
    python tools/kartendesigns/manga.py 07-tane  zeichnet nur diese Karten, nach manga-<karte>.png im laufenden Ordner

Aus den Farbflächen der Vorlage werden Rasterfolie (Punkte, Verläufe, Linien), volles Schwarz oder Papier; die Linien werden
nachgezogen, mit wechselnder Stärke und zur Schattenseite hin kräftiger. In vollem Schwarz stehen die Adern weiß. Dahinter liegen
Tempo- und Fokuslinien, darüber auf manchen Karten eine Lautmalerei. Alles ist reine Tusche: Grau gibt es nur als Raster.
Die Schleifen unterscheiden sich ohne Farbe so: rot ist gerastert, blau schwarz mit Glanzlicht, auf denen mit Gedicht steht Schrift.
"""
import math, sys, zlib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from ausgabe import *
from figuren import karte, FIGUREN, VENDOR

B, T = 1952, 3200  # gezeichnet wird doppelt so groß
RAND = 104  # so weit innen beginnt das Bild
TUSCHE, PAPIER = np.array([22, 21, 25.]), np.array([249, 247, 241.])
PALETTE = {"weiss": (255, 255, 255), "dunkel": (51, 51, 51), "linie": (0, 0, 0), "rot": (217, 30, 32), "gelb": (255, 235, 92), "orange": (255, 152, 13),
           "lila": (93, 79, 141), "blau": (128, 228, 238), "rosa": (255, 142, 183), "gruen": (79, 179, 113), "holz": (255, 184, 90)}
YY, XX = np.mgrid[0:T, 0:B].astype(np.float32)


# ── Raster ────────────────────────────────────────────────────────────────────────────────────────────────────────────
def punkte(d, weite=25, winkel=45):
    """Punktraster; d ist die Deckung von 0 bis 1, als Zahl oder als Verlauf"""
    c, s = math.cos(math.radians(winkel)), math.sin(math.radians(winkel))
    u, v = (XX * c + YY * s) / weite, (YY * c - XX * s) / weite
    r = np.hypot(u - np.round(u), v - np.round(v))
    return r < np.sqrt(np.clip(d, 0, 1) / math.pi)


def striche(d, weite=22, winkel=0):
    c, s = math.cos(math.radians(winkel)), math.sin(math.radians(winkel))
    v = (YY * c - XX * s) / weite
    return np.abs(v - np.round(v)) < np.asarray(d) / 2


def verlauf(von, bis, winkel=90):
    """Deckung, die über die Karte von oben (0°: von links) zunimmt"""
    c, s = math.cos(math.radians(winkel)), math.sin(math.radians(winkel))
    w = (XX / B - .5) * c + (YY / T - .5) * s + .5
    return von + (bis - von) * np.clip(w, 0, 1)


def abstand(m):
    """Abstand jedes Bildpunkts zu m; in halber Größe gerechnet, das genügt und geht viermal so schnell"""
    return np.repeat(np.repeat(nd.distance_transform_edt(~m[::2, ::2]).astype(np.float32) * 2, 2, 0), 2, 1)


# ── Feder ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
class Feder:
    def __init__(self, rng):
        self.im, self.rng = Image.new("L", (B, T)), rng
        self.z = ImageDraw.Draw(self.im)

    def strich(self, a, b, dick, spitz=0.0):
        """Gerade, die von dick auf spitz ausläuft"""
        (x, y), (u, v) = a, b
        l = math.hypot(u - x, v - y) or 1
        n = ((y - v) / l, (u - x) / l)
        self.z.polygon([(x + n[0] * dick / 2, y + n[1] * dick / 2), (u + n[0] * spitz / 2, v + n[1] * spitz / 2), (u - n[0] * spitz / 2, v - n[1] * spitz / 2), (x - n[0] * dick / 2, y - n[1] * dick / 2)], fill=255)

    def fertig(self):
        return np.array(self.im) > 127


def fokus(rng, mitte, frei, dichte=150, dick=(5, 26), oval=1.35):
    """集中線: Linien vom Rand auf einen Punkt zu; frei ist, was um ihn herum leer bleibt. Sie kommen in Bündeln, nicht gleichmäßig."""
    f = Feder(rng)
    w = 0
    while w < math.tau:
        for _ in range(rng.integers(2, 7)):
            c, s = math.cos(w), math.sin(w) * oval
            innen = frei * rng.uniform(.92, 1.45)
            f.strich((mitte[0] + c * 3600, mitte[1] + s * 3600), (mitte[0] + c * innen, mitte[1] + s * innen), rng.uniform(*dick) * 3600 / 1500)
            w += rng.uniform(.25, 1) * math.tau / dichte
        w += rng.uniform(.5, 3.4) * math.tau / dichte
    return f.fertig()


def tempo(rng, winkel, dichte=60, dick=(3, 13), laenge=(700, 2600)):
    """流線: gleichlaufende Linien, dicht in Bündeln"""
    f = Feder(rng)
    c, s = math.cos(math.radians(winkel)), math.sin(math.radians(winkel))
    q = -2300
    while q < 2300:
        for _ in range(rng.integers(1, 6)):
            p, l = rng.uniform(-2400, 1200), rng.uniform(*laenge)
            a = (B / 2 + c * p - s * q, T / 2 + s * p + c * q)
            f.strich(a, (a[0] + c * l, a[1] + s * l), rng.uniform(*dick))
            q += rng.uniform(8, 26)
        q += rng.uniform(.3, 2.2) * 4600 / dichte
    return f.fertig()


def kreuz(rng, wo, weite=74):
    """カケアミ: Schatten aus lauter kleinen Strichbündeln, jedes in seiner Richtung"""
    f = Feder(rng)
    for y in range(0, T, weite):
        for x in range(0, B, weite):
            px, py = x + rng.uniform(-22, 22), y + rng.uniform(-22, 22)
            if not wo[min(T - 1, max(0, int(py))), min(B - 1, max(0, int(px)))]:
                continue
            for w in (rng.uniform(0, math.pi), ) * 1 + (rng.uniform(0, math.pi), ):
                c, s, h = math.cos(w), math.sin(w), weite * .66
                for i in np.arange(-3, 4):
                    q = i * 11 + rng.uniform(-1.5, 1.5)
                    l = h * rng.uniform(.8, 1.1)
                    f.strich((px + c * l - s * q, py + s * l + c * q), (px - c * l - s * q, py - s * l + c * q), 5, 2)
    return f.fertig() & wo


def regen(rng, winkel=101, n=230):
    f = Feder(rng)
    c, s = math.cos(math.radians(winkel)), math.sin(math.radians(winkel))
    for _ in range(n):
        x, y, l = rng.uniform(0, B + 500), rng.uniform(-300, T), rng.uniform(160, 620)
        f.strich((x, y), (x + c * l, y + s * l), rng.uniform(3, 7.5), 1)
    return f.fertig()


# ── Lautmalerei: Katakana aus wenigen Strichen, wie mit dem dicken Pinsel ─────────────────────────────────────────────
DAKU = [[(.74, .02), (.82, .2)], [(.9, -.04), (.98, .14)]]
KANA = {"ト": [[(.36, .02), (.35, 1)], [(.37, .38), (.8, .6)]], "コ": [[(.12, .18), (.82, .15), (.8, .88)], [(.06, .87), (.84, .85)]],
        "サ": [[(.02, .34), (.98, .3)], [(.3, .06), (.31, .62)], [(.7, .02), (.69, .6), (.36, 1)]], "ロ": [[(.14, .16), (.17, .9)], [(.14, .18), (.86, .14), (.82, .88)], [(.16, .84), (.83, .82)]],
        "シ": [[(.12, .12), (.34, .24)], [(.04, .42), (.27, .54)], [(.1, .95), (.55, .78), (.95, .22)]], "ン": [[(.1, .16), (.38, .34)], [(.1, .94), (.58, .76), (.95, .24)]],
        "ー": [[(.5, .02), (.52, .98)]], "ヒ": [[(.82, .2), (.24, .46)], [(.2, .04), (.21, .84), (.4, .92), (.92, .86)]],
        "ッ": [[(.14, .44), (.24, .64)], [(.42, .38), (.51, .58)], [(.84, .4), (.7, .78), (.4, 1)]]}
KANA |= {"ド": KANA["ト"] + DAKU, "ゴ": [[(a * .82, .16 + b * .86) for a, b in zug] for zug in KANA["コ"]] + DAKU, "ザ": KANA["サ"] + [[(.86, -.16), (.93, .02)], [(1.02, -.2), (1.09, -.03)]]}


def laut(rng, zeichen):
    """zeichen: (Kana, x, y, Größe, Drehung). Liefert Schrift und den weißen Rand darum"""
    f = Feder(rng)
    for z, x, y, g, dreh in zeichen:
        c, s = math.cos(math.radians(dreh)), math.sin(math.radians(dreh))
        for zug in KANA[z]:
            p = [(x + ((a - .5) * c - (b - .5) * s) * g, y + ((a - .5) * s + (b - .5) * c) * g) for a, b in zug]
            d = g * (.19 if len(zug) > 1 and z != "ー" and zug not in DAKU else .15)
            for i, (a, b) in enumerate(zip(p, p[1:])):
                l = math.hypot(b[0] - a[0], b[1] - a[1])
                a2 = (a[0] - (b[0] - a[0]) / l * d * .3, a[1] - (b[1] - a[1]) / l * d * .3) if i else a
                f.strich(a2, b, d * (1.12 if not i else .98) * rng.uniform(.95, 1.06), d * (.62 if i == len(p) - 2 else 1))
                if i < len(p) - 2:
                    f.z.regular_polygon((b[0], b[1], d * .52), 6, dreh + 10, fill=255)
    a = f.fertig()
    return a, abstand(a) < 15


# ── Vorlage lesen ─────────────────────────────────────────────────────────────────────────────────────────────────────
def rauschen(rng, grob):
    k = rng.standard_normal((T // grob + 3, B // grob + 3))
    k = np.array(Image.fromarray(k.astype(np.float32)).resize((k.shape[1] * grob, k.shape[0] * grob), Image.BICUBIC))[:T, :B]
    return k / k.std()


def schiebe(m, dy, dx):
    """verschiebt um ganze Bildpunkte; was hereinrückt, ist leer"""
    aus = np.zeros_like(m)
    aus[max(0, dy):T + min(0, dy), max(0, dx):B + min(0, dx)] = m[max(0, -dy):T - max(0, dy), max(0, -dx):B - max(0, dx)]
    return aus


class Vorlage:
    """Die klassische Karte, zerlegt in ihre Farbflächen, mit leicht zitternder Hand"""

    def __init__(self, k, rng, im=None):
        im = karte(k) if im is None else im
        namen = list(PALETTE)
        ab = np.stack([np.abs(im - np.array(PALETTE[n])).sum(2) for n in namen]).argmin(0)
        if "tanzaku" in k:  # die Tupfen um die Schleifen fallen weg: Hier wären sie ein zweites Raster
            feld = np.zeros((T, B), bool)
            feld[RAND + 2:-RAND - 2, RAND + 2:-RAND - 2] = True
            dunkel = ((ab == 1) | (ab == 2)) & feld
            lab, n = nd.label(dunkel)
            g = np.bincount(lab.ravel())
            tupfen = dunkel & (g[lab] < 6000)
            papier = nd.mean(nd.uniform_filter(((im.min(2) > 235) | ~feld).astype(np.float32), 61), lab, range(n + 1))
            tupfen &= papier[lab] > .45
            weg = nd.binary_dilation(tupfen, iterations=5)
            ab, im = np.where(weg, 0, ab), np.where(weg[..., None], 255, im)
        zittern = 1.2 if k == "08-hikari" else 3.2  # der Mond ist mit dem Zirkel gezogen
        dx, dy = rauschen(rng, 130) * zittern, rauschen(rng, 130) * zittern
        lage = np.stack([YY + dy, XX + dx])
        ab = ab[np.clip(np.rint(lage[0]), 0, T - 1).astype(int), np.clip(np.rint(lage[1]), 0, B - 1).astype(int)]
        self.f = {n: ab == i for i, n in enumerate(namen)}
        linie = nd.map_coordinates((im.max(2) < 26).astype(np.float32), lage, order=1, mode="nearest")
        linie[:RAND + 6] = linie[-RAND - 6:] = 0
        linie[:, :RAND + 6] = linie[:, -RAND - 6:] = 0
        self.roh = linie > .5
        # wechselnde Stärke; zur Schattenseite rechts unten kräftiger
        stark = nd.gaussian_filter(linie, 3.4)
        versetzt = schiebe(stark, 5, 4)
        druck = rauschen(rng, 210) * .1
        self.linie = np.maximum(stark, versetzt * .97) > .52 + druck
        self.fein = stark > .58 + druck * .6

    def __getitem__(self, name):
        return self.f[name]

    def in_schwarz(self, schwarz):
        """Linien, die ganz in vollem Schwarz liegen: Sie bleiben weiß stehen"""
        anders = ~schwarz & ~nd.binary_dilation(self.roh, iterations=2)
        return self.fein & (abstand(anders) > 17) & (abstand(schwarz) < 16)


def geschnitten(m, rng):
    """Folie, mit dem Messer zugeschnitten: Sie sitzt nicht ganz genau"""
    return schiebe(nd.binary_erosion(m, iterations=2), *rng.integers(-4, 5, 2)) & nd.binary_dilation(m, iterations=3)


def schatten(m, um=(26, 20)):
    """der Teil einer Fläche, der im Schatten liegt: rechts unten in jedem Stück"""
    return m & ~schiebe(m, -um[0], -um[1])


def lichter(m):
    """Glanz auf der Seite des Lichts, links oben"""
    return m & ~schiebe(m, 30, 24)


# ── Karten ────────────────────────────────────────────────────────────────────────────────────────────────────────────
#  Wie die Farben einer Karte zu Tusche werden: s schwarz mit weißen Adern, w Papier, Zahl: Raster dieser Deckung,
#  (a, b) Verlauf von oben nach unten, "/" Linienraster, "k" Kreuzstriche, "x" Papier, nur der Schatten gerastert
GRUND = {"dunkel": "s", "rot": .34, "gelb": "x", "orange": .2, "lila": .5, "blau": "/", "rosa": .1, "gruen": .3, "holz": "w"}
MONAT = {
    2: {"dunkel": "s", "rot": "x"}, 3: {"rot": .3, "rosa": "x"}, 4: {"lila": .36}, 5: {"lila": .4},
    6: {"rot": "x"}, 7: {"rot": "x"}, 8: {"rot": (.62, .12)}, 9: {"rot": .3, "gelb": "w"}, 10: {"rot": .36, "gelb": "x", "orange": "k"}, 11: {}, 12: {"lila": .34, "gelb": .1},
}
KARTE = {
    "01-hikari": {"rot": (.85, -.2)}, "03-hikari": {"lila": "s", "rot": .3}, "04-tane": {"rot": .42, "orange": "x"}, "05-tane": {"rot": "w", "orange": .25, "gelb": "w"},
    "06-tane": {"gelb": "x"}, "07-tane": {"orange": .2}, "08-hikari": {"rot": "s"}, "08-tane": {"orange": "x", "rot": "s"}, "09-tane": {"rot": .3}, "10-tane": {"orange": "x"},
    "11-hikari": {"rot": .34, "lila": "s", "orange": "x"}, "11-tane": {"gelb": "x", "rot": .4}, "11-kasu": {"rot": "w", "dunkel": "s"}, "12-hikari": {"lila": .4, "rot": "x", "gelb": "w"},
}
LINIEN = ("kuckuck", "eber", "schale", "schwalbe", "phoenix", "dichter")


def flaeche(m, wie, rng):
    if wie == "s":
        return m
    if wie == "w":
        return np.zeros_like(m)
    if wie == "x":
        return geschnitten(schatten(m), rng) & punkte(.34)
    if wie == "/":
        return geschnitten(m, rng) & striche(.3, 20)
    if wie == "k":
        return kreuz(rng, m)
    if isinstance(wie, tuple):
        return geschnitten(m, rng) & punkte(verlauf(*wie))
    # Raster, auf der Lichtseite weggekratzt, im Schatten doppelt geklebt
    glanz = lichter(m)
    return (geschnitten(m & ~glanz, rng) & punkte(wie)) | (geschnitten(schatten(m), rng) & punkte(min(.62, wie + .2)))


def hintergrund(k, rng):
    """Was auf dem leeren Papier hinter dem Motiv steht"""
    return {
        "01-hikari": lambda: punkte(verlauf(-.3, .34)),
        "02-tane": lambda: punkte(verlauf(.26, -.2)),
        "04-tane": lambda: tempo(rng, 153, 80),
        "05-tane": lambda: punkte(verlauf(.3, -.15)),
        "06-tane": lambda: seifenblasen(rng),
        "07-tane": lambda: tempo(rng, 27, 90, (4, 17)),
        "08-tane": lambda: punkte(verlauf(.5, -.25)),
        "09-tane": lambda: fokus(rng, (1250, 2090), 640, 170),
        "10-tane": lambda: punkte(verlauf(.3, -.25)),
        "11-hikari": lambda: regen(rng),
        "11-tane": lambda: tempo(rng, 60, 70),
        "12-hikari": lambda: fokus(rng, (700, 1000), 760, 130),
    }.get(k, lambda: punkte(verlauf(-.2, .26)) if "tanzaku" in k else np.zeros((T, B), bool))()


def seifenblasen(rng):
    """Lichtkreise im Verlauf, wie auf den Folien der Mädchenmangas"""
    d = verlauf(.42, -.1)
    for _ in range(26):
        x, y, r = rng.uniform(100, B - 100), rng.uniform(100, 2100), rng.uniform(30, 150)
        a = np.hypot(XX - x, YY - y)
        d = np.where(a < r, d * .35, d)
    return punkte(d)


LAUTE = {
    "07-tane": [("ド", 1500, 640, 470, -9), ("ド", 1090, 520, 400, -14), ("ド", 730, 480, 330, -18)],
    "08-hikari": [("シ", 1640, 330, 190, 0), ("ー", 1640, 520, 170, 0), ("ン", 1640, 700, 180, 0)],
    "11-kasu": [("ゴ", 330, 930, 300, -8), ("ロ", 300, 1230, 225, -3), ("ゴ", 320, 1500, 275, -6), ("ロ", 290, 1770, 200, 3)],
    "11-tane": [("ヒ", 760, 2520, 330, 8), ("ッ", 690, 2830, 230, 8)],
}


def karte_als_tusche(k):
    rng = np.random.default_rng(zlib.crc32(k.encode()))
    m, art, _, motiv = teile(k)
    v = Vorlage(k, rng)
    wie = GRUND | MONAT.get(m, {}) | KARTE.get(k, {})
    schwarz = np.zeros((T, B), bool)
    tinte = np.zeros((T, B), bool)
    # Papier hinter dem Motiv: was mit dem Rand der Karte zusammenhängt
    lab, _ = nd.label(v["weiss"])
    groesse = np.bincount(lab.ravel())
    leer = v["weiss"] & (groesse[lab] > 26000)
    if motiv in ("kranich", "mond"):  # ihr eigenes Weiß bleibt weiß
        im = Image.new("L", (B, T))
        ImageDraw.Draw(im).polygon([(x * 200, y * 200) for x, y in FIGUREN[motiv][1]], fill=1)
        drin = np.bincount(lab.ravel(), np.array(im).ravel()) > .6 * groesse
        leer &= ~drin[lab]
    if motiv in LINIEN:  # Tempolinien enden kurz vor der Figur
        leer &= abstand(~v["weiss"] & ~v.roh) > 30
    tinte |= hintergrund(k, rng) & leer
    # Die Schleife liegt über allem
    band = np.zeros((T, B), bool)
    if art == "tanzaku":
        band = schleifenform(v)
    for name, w in wie.items():
        f = v[name] & ~band
        if not f.any():
            continue
        if w == "s":
            schwarz |= f
        else:
            tinte |= flaeche(f, w, rng)
    adern = v.in_schwarz(schwarz)
    schwarz |= v.roh & (abstand(schwarz) < 20) & ~band
    linien = v.linie.copy()
    tinte |= linien | schwarz
    tinte &= ~adern
    if band.any():
        saum = abstand(band)
        tinte &= ~(saum < 24) | (saum == 0)
        tinte = np.where(band, schleife_tusche(v, band, SCHLEIFEN[m], rng), tinte)
        tinte |= (saum > 0) & (saum < 12)
    if k in LAUTE:
        schrift, frei = laut(rng, LAUTE[k])
        tinte = (tinte | frei) & ~schrift if motiv == "gewitter" else (tinte & ~frei) | schrift  # im Gewitter leuchtet sie
    return tinte


def schleifenform(v):
    f = v["rot"] | v["lila"]
    f = abstand(abstand(~f) > 24) < 24
    lab, n = nd.label(f)
    f = lab == 1 + np.argmax(nd.sum(f, lab, range(1, n + 1)))
    return nd.binary_fill_holes(abstand(abstand(np.pad(f, 60)) > 34)[60:-60, 60:-60] > 34)


def schleife_tusche(v, band, art, rng):
    if art == "blau":
        # Glanzlicht in der Mitte: weiße Zacken quer über das Schwarz
        f = Feder(rng)
        ys, xs = np.nonzero(band)
        for y0 in (ys.min() + 330, ys.max() - 560):
            for i in range(34):
                zeile = xs[ys == min(ys.max(), max(ys.min(), int(y0)))]
                x = zeile.min() + (zeile.max() - zeile.min()) * (i + rng.uniform(.1, .9)) / 34
                h = rng.uniform(30, 150)
                f.strich((x, y0), (x + rng.uniform(-4, 4), y0 - h), rng.uniform(8, 17))
                f.strich((x, y0), (x + rng.uniform(-4, 4), y0 + h), rng.uniform(8, 17))
        return band & ~f.fertig()
    rand = abstand(~band)
    if art == "rot":
        ton = geschnitten(band, rng) & punkte(.36)
        return ton | (geschnitten(schatten(band, (10, 46)), rng) & punkte(.62))
    schrift = v.linie & (rand > 16)
    frei = abstand(schrift) < 20
    return (geschnitten(band, rng) & punkte(.2) & ~frei) | schrift


def rueckseite():
    """Fokuslinien und ein Lichtpunkt aus Raster auf Schwarz; auf den Kopf gestellt sieht sie genauso aus"""
    rng = np.random.default_rng(12)
    hell = fokus(rng, (B / 2, T / 2), 560, 210, (3, 15))
    hell &= YY < T / 2
    hell |= hell[::-1, ::-1]
    r = np.hypot((XX - B / 2) / 1.0, (YY - T / 2) / 1.35) / 620
    licht = punkte(np.clip(1.15 - r * 1.15, 0, .95), 34)
    kern = r < 1.02
    return ~np.where(kern, licht, hell)


def male(k):
    tinte = rueckseite() if k == "rueckseite" else karte_als_tusche(k)
    rng = np.random.default_rng(zlib.crc32(k.encode()) + 1)
    # Panelrand: mit dem Lineal gezogen, die Ecken laufen ein wenig über
    f = Feder(rng)
    o = RAND - 2
    ecken = [(o, o), (B - o, o), (B - o, T - o), (o, T - o)]
    innenfeld = np.zeros((T, B), bool)
    innenfeld[o:T - o, o:B - o] = True
    for a, b in zip(ecken, ecken[1:] + ecken[:1]):
        l = math.hypot(b[0] - a[0], b[1] - a[1])
        c, s = (b[0] - a[0]) / l, (b[1] - a[1]) / l
        u, w = rng.uniform(4, 13, 2)
        f.strich((a[0] - c * u, a[1] - s * u), (b[0] + c * w, b[1] + s * w), rng.uniform(13, 16), rng.uniform(13, 16))
    tinte = (tinte & innenfeld) | f.fertig()
    a = nd.gaussian_filter(tinte.astype(np.float32), .8)[..., None]
    return Image.fromarray((PAPIER * (1 - a) + TUSCHE * a).astype(np.uint8)).resize((W, H), Image.LANCZOS)


QUELLEN = """Kartendesign „Manga“: 48 WebP-Dateien (dazu klein/) und rueckseite.webp, die klassischen Karten in Schwarz und Weiß mit Rasterfolie und Tempolinien

Urheber:  Louie Mantia; bearbeitet von すけじょ (Fassungen "Alt"); für diese App in Tusche und Raster umgesetzt und ergänzt
Lizenz:   Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), wie die Vorlage
          https://creativecommons.org/licenses/by-sa/4.0/
Vorlagen: vendor/cards-mantia, Quellen dort in SOURCES.txt
Quelle:   erzeugt mit hanafuda/tools/kartendesigns/manga.py
"""

if __name__ == "__main__":
    if sys.argv[1:]:
        for k in sys.argv[1:]:
            male(k).save(f"manga-{k}.png")
    else:
        schreibe("manga", male, QUELLEN)
        male("rueckseite").resize((488, 800), Image.LANCZOS).save(VENDOR / "cards-manga" / "rueckseite.webp", "WEBP", quality=84, method=6)
