"""Kartendesign „Scherenschnitt“: Faltschnitt aus schwarzem Papier. Wie beim echten Scherenschnitt ist das Blatt in der Mitte gefaltet,
alles steht sich spiegelgleich gegenüber und hängt am Rahmen; hinterlegt ist es mit farbigem Papier.

    python tools/kartendesigns/scherenschnitt.py          schreibt vendor/cards-scherenschnitt
"""
import functools
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from ausgabe import *
from figuren import figur, karte

S = 2  # gezeichnet wird doppelt so groß
B, T = W * S, H * S
SCHWARZ = (28, 25, 30)
#          Grund     zweites Papier
PAPIER = [None, ("#eee3c8", "#c6432e"), ("#f1dcd2", "#c23b4b"), ("#f3dfe0", "#d56e86"), ("#e2dcec", "#7d66ab"), ("#d9e5e2", "#3e6f92"), ("#f3ddd0", "#c4483f"),
          ("#ece2c2", "#a8508a"), ("#d7dee6", "#e9c46a"), ("#f4e3b0", "#d8922a"), ("#f2d9be", "#cf5527"), ("#dbe3d3", "#5c8a5a"), ("#e6deea", "#775fa6")]


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


@functools.lru_cache(None)
def schnitt(name, linie=1.0):
    """Figur als Schnitt: schwarz, was Fläche ist, ausgeschnitten, was im Inneren Linie war"""
    a = np.array(figur(name)).astype(int)
    voll = a[..., 3] > 128
    tinte = voll & (a[..., :3].max(2) < 28)
    tief = nd.distance_transform_edt(np.pad(voll, 2))[2:-2, 2:-2]
    innen = tinte & (tief > 15)
    innen = nd.binary_dilation(innen, iterations=round(1 + linie))
    return Image.fromarray(((voll & ~innen) * 255).astype(np.uint8))


class Blatt:
    """Halbes Blatt links vom Falz; am Ende wird aufgeklappt"""

    def __init__(self):
        self.m = Image.new("L", (B // 2, T))
        self.farbe = Image.new("L", (B // 2, T))  # hier liegt hinten das zweite Papier

    def setze(self, name, x, y, breit=None, hoch=None, dreh=0, sp=False, mitte=False, linie=1.0, frei=16, wo=None):
        m = schnitt(name, linie) if isinstance(name, str) else name
        if sp:
            m = m.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        f = min(q for q in (breit and breit * S / m.width, hoch and hoch * S / m.height) if q)
        m = m.resize((round(m.width * f), round(m.height * f)), Image.LANCZOS)
        if dreh:
            m = m.rotate(dreh, Image.BICUBIC, expand=True)
        lage = (round(x * S - m.width / 2), round(y * S - m.height / 2))
        ziel = wo or self.m
        if frei:  # rundherum ausgeschnitten, damit sich die Figur von dem abhebt, was hinter ihr steht
            blatt = Image.new("L", self.m.size)
            blatt.paste(m, lage)
            nah = nd.distance_transform_edt(np.array(nd.binary_fill_holes(np.array(blatt) > 128)) == 0) < frei
            q = np.array(ziel)
            q[nah] = 0
            ziel.paste(Image.fromarray(np.maximum(q, np.array(blatt))))
        else:
            ziel.paste(255, lage, m)

    def form(self, art, *a, wo=None, an=True, **k):
        getattr(ImageDraw.Draw(wo or self.m), art)([(x * S, y * S) for x, y in a[0]] if art in ("polygon", "line") else [v * S for v in a[0]], fill=255 if an else 0, **k)

    def zweig(self, p, d=9):
        """Ast, der nach außen dünner wird"""
        p = kurve(p)
        for i, (x, y) in enumerate(p):
            r = d * (1 - .72 * i / len(p))
            self.form("ellipse", (x - r, y - r, x + r, y + r))
        return p


def kurve(p, n=60):
    p = [p[0]] + list(p) + [p[-1]]
    aus = []
    for i in range(1, len(p) - 2):
        a, b, c, d = (np.array(q, float) for q in p[i - 1:i + 3])
        for t in np.linspace(0, 1, n, endpoint=False):
            aus.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return aus


def laub(b, p, breit, lang, abstand, von=.1, dreh=60, spitz=True):
    """Blätter links und rechts an einem Ast, mit der Schere geschnitten: spitzes Oval mit Kerbe als Mittelrippe"""
    laenge, letzte = 0, 0
    for i in range(int(len(p) * von), len(p) - 1):
        laenge += np.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1])
        if laenge - letzte < abstand:
            continue
        letzte = laenge
        w = np.arctan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0])
        k = 1 - .45 * i / len(p)
        for seite in (-1, 1):
            blatt(b, p[i], w + seite * np.radians(dreh), lang * k, breit * k)


def blatt(b, ort, w, lang, breit, kerbe=True):
    t = np.linspace(0, 1, 14)
    f = np.sin(np.pi * t ** .8) * breit / 2
    q = [(x, y) for x, y in zip(t * lang, f)] + [(x, -y) for x, y in zip(t[::-1] * lang, f[::-1])]
    d = lambda x, y: (ort[0] + x * np.cos(w) - y * np.sin(w), ort[1] + x * np.sin(w) + y * np.cos(w))
    b.form("polygon", [d(x, y) for x, y in q])
    if kerbe and lang > 46:
        z = [(lang * .3, 0), (lang * .5, breit * .055), (lang * .8, 0), (lang * .5, -breit * .055)]
        b.form("polygon", [d(x, y) for x, y in z], an=False)


def rahmen(b, monat, art):
    """Außen ein breiter Rand mit ausgeschnittener Borte; jede Art hat ihre eigene"""
    r = 74
    b.form("rectangle", (0, 0, W / 2, r)), b.form("rectangle", (0, H - r, W / 2, H)), b.form("rectangle", (0, 0, r, H))
    teil = 58
    for i in range(int((H - 60) / teil)):
        y = 60 + (i + .5) * (H - 120) / int((H - 120) / teil)
        if y < H - 60:
            borte(b, 40, y, art, i)
    for i in range(8):
        x = 40 + (i + 1) * (W / 2 - 40) / 8
        borte(b, x, 40, art, i), borte(b, x, H - 40, art, i)
    # innen mit kleinen Bögen ausgezackt, wie es aus der gefalteten Schere kommt
    for i in range(34):
        y = r + (i + .5) * (H - 2 * r) / 34
        b.form("ellipse", (r - 17, y - 15, r + 13, y + 15))
    for i in range(10):
        x = r + (i + .5) * (W / 2 - r) / 10
        b.form("ellipse", (x - 15, r - 17, x + 15, r + 13)), b.form("ellipse", (x - 15, H - r - 13, x + 15, H - r + 17))


def borte(b, x, y, art, i):
    if art == "hikari":
        b.form("polygon", [(x, y - 21), (x + 7, y - 7), (x + 21, y), (x + 7, y + 7), (x, y + 21), (x - 7, y + 7), (x - 21, y), (x - 7, y - 7)], an=False)
    elif art == "tane":
        b.form("polygon", [(x, y - 17), (x + 14, y), (x, y + 17), (x - 14, y)], an=False)
    elif art == "tanzaku":
        b.form("polygon", [(x - 15, y - 12), (x + 15, y - 12), (x, y + 13)], an=False)
    else:
        b.form("ellipse", (x - 8, y - 8, x + 8, y + 8), an=False)


def baum(b, monat, unten=1500, oben=250, art=1, kurz=0):
    """Die Pflanze des Monats, am Falz verwachsen. art 1: Lebensbaum · art 2: Kranz"""
    M = W / 2
    bluete = {2: "pflaume", 3: "kirsche", 6: "pfingstrose", 9: "kiku"}.get(monat)
    if monat == 1:
        b.form("rectangle", (M - 12, oben + 60, M, unten))
        n = 7 if art == 1 else 5
        for i in range(n):
            y = unten - 90 - i * (unten - oben - 150) / n
            l = 345 * (1 - .72 * i / n)
            p = b.zweig([(M, y), (M - l * .5, y - 40 - l * .08), (M - l, y - 20 - l * .3)], 11)
            zahl = max(2, round(l / 92))
            for q in range(zahl):  # Nadelbüschel wie Fächer, jedes für sich
                ort = p[min(len(p) - 1, round((q + .8) / (zahl - .2) * (len(p) - 1)))]
                for w in range(-84, 85, 24):
                    blatt(b, ort, np.radians(-90 + w), 74 - abs(w) * .12, 13, False)
                b.form("ellipse", (ort[0] - 15, ort[1] - 13, ort[0] + 15, ort[1] + 13))
        for w in range(-60, 61, 20):
            blatt(b, (M, oben + 80), np.radians(-90 + w), 110, 15, False)
    elif monat in (2, 3, 6, 9):
        if art == 1:
            b.zweig([(M, unten), (M - 14, (unten + oben) / 2), (M, oben + 120)], 24)
            lagen = [(M - 235, unten - 190, 250), (M - 190, (unten + oben) / 2 + 60, 290), (M - 250, oben + 290, 220), (M, oben + 130, 330)]
        else:
            lagen = [(M, oben + 170, 270), (M - 235, oben + 330, 250), (M - 255, (oben + unten) / 2 + 20, 270), (M - 215, unten - 300, 250), (M, unten - 160, 300)]
            for a, c in zip(lagen, lagen[1:]):
                b.zweig([a[:2], ((a[0] + c[0]) / 2 - 40, (a[1] + c[1]) / 2), c[:2]], 13)
        for i, (x, y, d) in enumerate(lagen):
            if art == 1 and i < 3:
                p = b.zweig([(M, y + 170), (M - 110, y + 110), (x, y)], 15)
                laub(b, p, 44, 105, 70, .3, 50)
            for w in ([200, 250, 290, 340, 20, 160] if i % 2 else [140, 190, 240, 300, 40, 350]):
                blatt(b, (x + np.cos(np.radians(w)) * d * .36, y + np.sin(np.radians(w)) * d * .36), np.radians(w), d * .42, d * .2)
            b.setze(bluete, x, y, d, dreh=i * 24 if x != M else 0, linie=2)
    elif monat == 4:
        b.zweig([(M, oben), (M - 170, oben + 46), (90, oben - 10)], 17)
        for i, (x, n, k) in enumerate([(M, 11, 1.25), (M - 122, 7, .95), (M - 236, 10, 1.05), (M - 338, 6, .85)] if art == 1 else [(M - 62, 9, 1.05), (M - 186, 12, 1.1), (M - 305, 7, .95)]):
            y = oben + 30
            b.form("line", [(x, y - 30), (x, y + n * 78 * k)], width=8)
            for j in range(n):
                g = k * (1 - .55 * j / n)
                for s in (-1, 1):
                    blatt(b, (x, y + 40 + j * 78 * k), np.radians(90 + s * 62), 74 * g, 50 * g, False)
                    b.form("ellipse", (x + s * 44 * g - 6, y + 62 * g + j * 78 * k - 6, x + s * 44 * g + 6, y + 62 * g + j * 78 * k + 6), an=False)
            blatt(b, (x, y + n * 78 * k), np.radians(90), 46 * k, 26 * k, False)
        for x, w in ((M - 60, 205), (M - 180, 170), (M - 300, 200), (M - 120, 20), (M - 250, 350)):
            blatt(b, (x, oben + 26), np.radians(w - 20), 120, 44)
    elif monat == 5:
        for x, top, br in ([(M, oben + 330, 46), (M - 90, oben + 500, 50), (M - 180, oben + 300, 46), (M - 270, oben + 560, 50), (M - 345, oben + 420, 40)] if art == 1 else [(M - 50, oben + 520, 50), (M - 130, oben + 380, 46), (M - 225, oben + 640, 52), (M - 320, oben + 480, 46)]):
            b.form("polygon", [(x - br / 2, unten), (x - br * .45, (unten + top) / 2), (x - (M - x) * .1, top), (x + br * .3, (unten + top) / 2), (x + br / 2, unten)])
            b.form("polygon", [(x - 4, unten - 90), (x - (M - x) * .07, top + 190), (x + 5, unten - 90)], an=False)
        for x, y, g, sp in ([(M, oben + 210, 420, 0), (M - 262, oben + 560, 270, 0)] if art == 1 else [(M - 190, oben + 260, 330, 0), (M, oben + 700, 380, 0)]):
            b.form("line", [(x, y), (x, unten)], width=12)
            b.setze("iris", x, y, g, linie=2)
    elif monat == 7:
        for i, (dx, dy) in enumerate([(330, 330), (250, 60), (90, -40), (350, 640), (240, 850)] if art == 1 else [(330, 180), (170, 0), (345, 520), (190, 420), (300, 860)]):
            p = b.zweig([(M, unten - i * 40), (M - dx * .35, (unten + oben + dy) / 2 + 170), (M - dx, oben + dy + 60)], 11)
            laenge = 0
            for q in range(22, len(p), 11):
                w = np.arctan2(p[q][1] - p[q - 3][1], p[q][0] - p[q - 3][0])
                for s in (-1, 1):
                    if q < len(p) * .55:
                        blatt(b, p[q], w + s * .95, 66, 34, False)
                    else:
                        blatt(b, p[q], w + s * .8, 40, 25, False)
    elif monat == 8:
        huegel(b, unten, 1020 if art == 1 else 930)
        for i in range(9 if art == 1 else 13):
            x = M - i * (46 if art == 1 else 32)
            top = oben + (260 if art == 1 else 120) + (i * 173 % 290) + i * 12
            p = b.zweig([(x, 1250), (x - 12, (1250 + top) / 2), (x - 50 - i * 3, top)], 7)
            for q in range(int(len(p) * .62), len(p), 5):
                w = np.arctan2(p[q][1] - p[q - 3][1], p[q][0] - p[q - 3][0])
                blatt(b, p[q], w - .5, 58, 9, False), blatt(b, p[q], w + .35, 50, 9, False)
    elif monat == 10:
        b.zweig([(M, oben - 40), (M - 90, (oben + unten) / 2 - 100), (M, unten)], 14)
        lagen = [(M - 10, oben + 190, 330, 36), (M - 230, oben + 400, 280, 70), (M - 90, oben + 640, 300, 10), (M - 270, oben + 850, 260, 40), (M - 60, oben + 1040, 330, 60)] if art == 1 else [(M - 215, oben + 140, 280, 20), (M - 40, oben + 380, 330, 50), (M - 265, oben + 610, 270, 0), (M - 60, oben + 860, 310, 30), (M - 250, oben + 1060, 290, 60)]
        for x, y, g, d in lagen:
            b.setze("ahorn", x, y, g, dreh=d, linie=2, frei=14)
    elif monat == 11:
        b.zweig([(M, oben - 90), (M - 150, oben - 30), (88, oben - 60)], 22)
        for i in range(8):
            x = M - 8 - i * 49
            y1 = [1180, 860, 1290, 980, 1120, 780, 1240, 900][i] + (0 if art == 1 else 60 * (-1) ** i) - kurz * (700 - 75 * i)
            p = b.zweig([(x, oben - 40), (x + 16, (oben + y1) / 2), (x - 10, y1)], 6)
            laub(b, p, 15, 62, 34, .04, 32)
    elif monat == 12:
        n = {1: 1, 2: 2, 3: 3}[art]
        b.form("line", [(M, oben + 200), (M, unten)], width=14)
        for x, y, w, g in ([(M, unten - 400, 90, 420), (M, unten - 400, 168, 400)] if n != 2 else [(M, unten - 520, 118, 430), (M, unten - 300, 172, 380)]) + ([(M, unten - 640, 200, 260)] if n == 3 else []):
            blatt(b, (x, y), np.radians(w), g, g * .72)
            for t in (.3, .5, .7):
                for s in (-1, 1):
                    q = (x + np.cos(np.radians(w)) * g * t, y + np.sin(np.radians(w)) * g * t)
                    blatt(b, q, np.radians(w) + s * .8, g * .2, 9, False) if False else b.form("polygon", _strich(q, np.radians(w) + s * .75, g * .19 * (1.1 - t * .4), 8), an=False)
        for x, y0, m in [(M, oben + 60, 8), (M - 200, oben + 330, 5)] + ([(M - 320, oben + 640, 3)] if n > 1 else []):
            p = b.zweig([(M, unten - 430), (x + (M - x) * .5, y0 + 420), (x, y0)], 9)
            for j in range(m):
                q = p[len(p) - 1 - j * (len(p) // (m + 3))]
                for s in (-1, 1):
                    blatt(b, q, np.radians(-90 + s * (52 + j * 3)), 60 + j * 5, 38 + j * 2, False)
            blatt(b, p[-1], np.radians(-90), 70, 40, False)


def _strich(q, w, lang, breit):
    d = lambda x, y: (q[0] + x * np.cos(w) - y * np.sin(w), q[1] + x * np.sin(w) + y * np.cos(w))
    return [d(0, breit / 2), d(lang, 0), d(0, -breit / 2)]


def huegel(b, unten, oben):
    M = W / 2
    b.form("polygon", [(60, H - 60), (60, oben + 170)] + [(60 + t * (M - 60), oben + 170 - 170 * np.sin(t * np.pi / 2)) for t in np.linspace(0, 1, 40)] + [(M, H - 60)])
    for r in range(5):
        for i in range(9):
            x, y = 110 + i * 48 - (r % 2) * 24, oben + 250 + r * 78 - 60 * np.sin(i / 8 * 1.5)
            b.form("polygon", [(x, y), (x + 20, y - 19), (x + 42, y - 22), (x + 22, y - 12)], an=False)


def male(k):
    monat, art, nummer, motiv = teile(k)
    b, M = Blatt(), W / 2
    grund, zweit = PAPIER[monat]
    if art == "kasu" and motiv is None:
        baum(b, monat, 1532, 180 if monat != 4 else 110, nummer)
    elif art == "tanzaku":
        baum(b, monat, 1532, 150 if monat != 4 else 110, 2 if monat != 12 else 1)
    elif motiv == "kranich":
        b.farbe = kreisrund(b.farbe, M, 470, 300)
        baum(b, 1, 1532, 860, 2)
        b.setze("kranich", M - 172, 660, hoch=980, sp=False, linie=0, frei=22)
        b.form("rectangle", (60, 1440, M, 1532))
    elif motiv == "grasmuecke":
        baum(b, 2, 1532, 560, 1)
        b.zweig([(M, 1010), (M - 160, 700), (80, 640)], 16)
        b.setze("grasmuecke", M - 196, 430, 350, sp=True, linie=1, frei=18)
        b.setze("pflaume", M, 230, 190, linie=2)
    elif motiv == "vorhang":
        baum(b, 3, 1000, 100, 2)
        falten(b)
    elif motiv == "kuckuck":
        baum(b, 4, 1532, 110, 2)
        b.farbe = kreisrund(b.farbe, M, 1040, 265)
        b.setze("kuckuck", M - 205, 1060, 370, sp=True, linie=1, frei=26)
        b.zweig([(M, 1532), (M - 130, 1430), (80, 1440)], 14)
    elif motiv == "bruecke":
        baum(b, 5, 1200, 150, 1)
        steg(b)
    elif motiv == "falter":
        baum(b, 6, 1532, 760, 1)
        b.setze("falter1", M - 200, 420, 370, dreh=-14, linie=0, frei=20)
        b.setze("pfingstrose", M, 760, 330, linie=2)
        b.zweig([(M, 660), (M - 120, 610), (M - 150, 500)], 7)
        b.zweig([(80, 170), (150, 230), (190, 330)], 7)
    elif motiv == "eber":
        baum(b, 7, 1160, 150, 1)
        b.setze("eber", M - 196, 1230, 390, sp=True, linie=1, frei=24)
        b.form("rectangle", (60, 1405, M, 1532))
        zacken(b, 1405)
    elif motiv == "mond":
        b.farbe = kreisrund(b.farbe, M, 560, 330)
        baum(b, 8, 1532, 330, 2)
    elif motiv == "gaense":
        huegel(b, 1532, 1000)
        b.farbe = kreisrund(b.farbe, M, 1000, 190)
        for x, y, g in ((M - 205, 780, 360), (M - 215, 490, 380), (M - 200, 220, 330)):
            b.setze("gans2", x, y, g, sp=True, dreh=-6, linie=0, frei=20)
        for x0, y0, x1, y1 in ((M, 190, M - 90, 250), (M, 470, M - 100, 520), (M, 1040, M - 90, 800), (80, 250, M - 340, 260), (80, 560, M - 370, 540)):
            b.zweig([(x0, y0), ((x0 + x1) / 2, (y0 + y1) / 2 + 12), (x1, y1)], 6)
        b.form("line", [(M, 60), (M, 1010)], width=10)
    elif motiv == "schale":
        baum(b, 9, 1532, 120, 1)
        schale(b, 1010)
    elif motiv == "hirsch":
        b.zweig([(M, 1460), (M - 20, 900), (M, 100)], 26)
        for x, y, g, d in ((M, 210, 330, 36), (M - 235, 270, 260, 60), (M - 120, 440, 250, 0), (M - 300, 520, 220, 30)):
            b.zweig([(M, y + 140), ((M + x) / 2, y + 60), (x, y)], 9)
            b.setze("ahorn", x, y, g, dreh=d, linie=2, frei=14)
        b.setze("hirsch", M - 200, 1050, hoch=770, sp=False, linie=1, frei=24)
        b.form("rectangle", (60, 1430, M, 1532)), zacken(b, 1430)
    elif motiv == "dichter":
        baum(b, 11, 1532, 170, 1, 1)
        b.setze("dichter", M - 196, 930, hoch=900, sp=False, linie=1, frei=30)
        b.form("rectangle", (60, 1372, M, 1532)), zacken(b, 1372)
        b.setze("frosch", M - 330, 1290, 150, linie=0, frei=16)
        b.form("rectangle", (60, 1372, M, 1532))
    elif motiv == "schwalbe":
        baum(b, 11, 1532, 170, 2)
        b.setze("schwalbe", M - 190, 1010, 370, sp=False, linie=1, frei=26)
        b.zweig([(M, 1532), (M - 150, 1440), (80, 1450)], 14)
    elif motiv == "gewitter":
        gewitter(b)
    elif motiv == "phoenix":
        b.farbe = kreisrund(b.farbe, M, 470, 230)
        baum(b, 12, 1532, 700, 1)
        b.setze("phoenix", M - 224, 296, 452, linie=1, frei=22)
    rahmen(b, monat, art)
    return zusammen(b, grund, zweit, k)


def kreisrund(m, x, y, r):
    ImageDraw.Draw(m).ellipse([v * S for v in (x - r, y - r, x + r, y + r)], fill=255)
    return m


def zacken(b, y):
    for i in range(22):
        blatt(b, (76 + i * 20, y + 14), np.radians(-90 + (i * 37 % 30) - 15), 62 + i * 29 % 40, 15, False)


def falten(b):
    """Der Vorhang der Blütenschau: Schnur, Schlaufen und Stoffbahnen"""
    M = W / 2
    y = lambda x: 830 + 90 * np.cos((M - x) / M * np.pi * .9)
    b.form("polygon", [(60, y(60) - 30)] + [(x, y(x) - 30) for x in range(60, int(M) + 1, 8)] + [(M, H - 60), (60, H - 60)], an=False)
    b.form("polygon", [(x, y(x) - 26) for x in range(60, int(M) + 9, 8)] + [(x, y(x) + 12) for x in range(int(M) + 8, 59, -8)])
    b.form("polygon", [(x, y(x) + 64) for x in range(60, int(M) + 9, 8)] + [(M + 8, H - 60), (60, H - 60)])
    for x in range(int(M), 60, -94):
        b.form("rectangle", (x - 15, y(x) - 10, x + 15, y(x) + 90))
        b.form("ellipse", (x - 7, y(x) + 22, x + 7, y(x) + 46), an=False)
    for i, h in enumerate((1010, 1150, 1290, 1430)):
        b.form("polygon", [(x, h + (y(x) - 830) * .7) for x in range(70, int(M) + 9, 8)] + [(x, h + 13 + (y(x) - 830) * .7) for x in range(int(M) + 8, 69, -8)], an=False)
    for i, h in enumerate((1080, 1220, 1360)):
        for x in range(int(M), 60, -124):
            b.setze("kirsche", x - (62 if i % 2 else 0), h + (y(x) - 830) * .7 + 6, 88, linie=3, frei=7)


def steg(b):
    """Die Achtbrückenplanken im Zickzack über dem Wasser"""
    M = W / 2
    b.form("rectangle", (60, 1190, M, 1532), an=False)
    for i in range(6):
        h = 1236 + i * 52
        b.form("polygon", [(x, h + 11 * np.sin(x / 26 + i)) for x in range(60, int(M) + 9, 6)] + [(x, h + 13 + 11 * np.sin(x / 26 + i)) for x in range(int(M) + 8, 59, -6)])
    for p in ([(60, 1120), (300, 1200), (300, 1270), (60, 1190)], [(M, 1165), (210, 1300), (210, 1372), (M, 1240)]):
        gross = np.array(p) + np.array([[0, -14], [0, -14], [0, 14], [0, 14]])
        b.form("polygon", [tuple(q) for q in gross], an=False)
        b.form("polygon", p)
        (a, c, d, e) = map(np.array, p)
        b.form("line", [tuple(a + (e - a) * .5 + (c - a) * .06), tuple(c + (d - c) * .5 - (c - a) * .06)], an=False, width=9)
    for x, y in ((262, 1180), (M, 1140), (236, 1300)):
        b.form("rectangle", (x - 20, y - 40, x + 20, y + 170), an=False), b.form("rectangle", (x - 13, y - 34, x + 13, y + 170))


def schale(b, y):
    M = W / 2
    t = np.linspace(0, np.pi / 2, 30)
    umriss = [(M, y - 120), (M - 330, y - 120)] + [(M - 330 * np.cos(q), y - 100 + 210 * np.sin(q)) for q in t]
    fuss = [(M, y + 100), (M - 100, y + 100), (M - 130, y + 180), (M, y + 180)]
    gross = Image.new("L", b.m.size)
    for p in (umriss, fuss):
        b.form("polygon", p, wo=gross)
    q = np.array(b.m)
    q[nd.distance_transform_edt(np.array(gross) == 0) < 34] = 0
    b.m = Image.fromarray(np.maximum(q, np.array(gross)))
    b.form("polygon", [(M, y - 96), (M - 296, y - 96), (M - 290, y - 84), (M, y - 84)], an=False)
    b.setze("kiku", M, y - 4, 150, linie=3, frei=9)
    for i in range(4):
        blatt(b, (M - 100 - i * 46, y - 30 - i * 6), np.radians(200 - i * 8), 40, 16, False)
        b.form("ellipse", (M - 120 - i * 46, y - 20 - i * 8, M - 102 - i * 46, y - 2 - i * 8), an=False)


def gewitter(b):
    """Donnertrommeln im Kranz, Blitze und Regen"""
    M = W / 2
    b.farbe = kreisrund(b.farbe, M, 780, 330)
    for i in range(26):
        x, y = 80 + (i * 97) % 400, 90 + (i * 211) % 1400
        b.form("polygon", [(x, y), (x + 9, y + 2), (x - 50, y + 170), (x - 56, y + 168)])
    for p in ([(M, 90), (M - 90, 90), (M - 190, 420), (M - 95, 400), (M - 250, 800), (M - 40, 500), (M - 120, 520), (M, 220)], [(90, 850), (190, 1010), (150, 1030), (290, 1250), (250, 1265), (M - 120, 1532), (150, 1300), (190, 1280), (76, 1080)]):
        g = Image.new("L", b.m.size)
        b.form("polygon", p, wo=g)
        q = np.array(b.m)
        q[nd.distance_transform_edt(np.array(g) == 0) < 24] = 0
        b.m = Image.fromarray(np.maximum(q, np.array(g)))
    trommel = np.array(karte("11-kasu")[1700:2500, 330:1130]).max(2) < 28
    g = Image.fromarray((trommel * 255).astype(np.uint8))
    kr = Image.new("L", g.size)
    ImageDraw.Draw(kr).ellipse((0, 40, 790, 830), fill=255)
    for x, y, d in ((M, 1130, 420), (M - 300, 620, 170), (M, 700, 170)):
        for r, an in ((d / 2 + 14, False), (d / 2, True), (d / 2 - 14 * d / 200, False), (d / 2 - 22 * d / 200, True)):
            b.form("ellipse", (x - r, y - r, x + r, y + r), an=an)
        for i in range(3):
            w = i * 2 * np.pi / 3 + .5
            r = d * .115
            cx, cy = x + np.cos(w) * d * .17, y + np.sin(w) * d * .17
            b.form("ellipse", (cx - r, cy - r, cx + r, cy + r), an=False)
            for j in range(16):
                ww, rr = w + .25 + j * .1, d * (.2 + j * .0075)
                q = r * (1 - j / 16) * .8
                b.form("ellipse", (x + np.cos(ww) * rr - q, y + np.sin(ww) * rr - q, x + np.cos(ww) * rr + q, y + np.sin(ww) * rr + q), an=False)


@functools.lru_cache(4)
def faser(keim):
    """Büttenpapier: feine Körnung und lange Fasern"""
    r = np.random.default_rng(keim)
    korn = nd.gaussian_filter(r.normal(size=(H, W)), .7) * 5 + nd.gaussian_filter(r.normal(size=(H, W)), 40) * 110
    f = Image.new("L", (W, H))
    d = ImageDraw.Draw(f)
    for _ in range(420):
        x, y, w, l = r.uniform(0, W), r.uniform(0, H), r.uniform(0, 6.3), r.uniform(10, 46)
        d.line([(x + np.cos(w + t * .5) * l * t, y + np.sin(w + t * .5) * l * t) for t in np.linspace(0, 1, 6)], fill=int(r.integers(60, 170)))
    return korn + np.array(f) * .05


def papier(farbe, keim):
    return np.array(rgb(farbe), float) + faser(keim)[..., None]


def zusammen(b, grund, zweit, k):
    auf = lambda m: np.array(Image.fromarray(np.hstack([np.array(m), np.array(m)[:, ::-1]])).resize((W, H), Image.LANCZOS)) / 255
    schnittbild, farbe = auf(b.m), auf(b.farbe)
    monat, art, _, motiv = teile(k)
    bild = papier(grund, 3)
    lage = lambda bild, oben, m, tiefe: _lage(bild, oben, m, tiefe)
    if farbe.max() > 0:
        bild = lage(bild, papier("#f7edcf" if motiv == "mond" else zweit if motiv != "gaense" else "#e9c46a", 5), farbe, .35)
    if art == "tanzaku":
        # die Schleife liegt als gefaltetes Band über dem Schnitt, mit durchgeschnittenem Muster
        s = Image.new("L", (B, T))
        d = ImageDraw.Draw(s)
        q = lambda p: [(x * S, y * S) for x, y in p]
        d.polygon(q([(W / 2 - 104, 40), (W / 2 + 104, 40), (W / 2 + 104, 1490), (W / 2, 1410), (W / 2 - 104, 1490)]), fill=255)
        for i in range(9):
            y, g = 190 + i * 140, 1
            if SCHLEIFEN[monat] == "gedicht":
                p = [(0, -46), (26, -14), (60, -20), (40, 8), (58, 40), (18, 28), (0, 56), (-18, 28), (-58, 40), (-40, 8), (-60, -20), (-26, -14)]
            else:
                p = [(0, -44), (44, 0), (0, 44), (-44, 0)]
            d.polygon(q([(W / 2 + a * g, y + c * g) for a, c in p]), fill=0)
            for sx in (-1, 1):
                d.polygon(q([(W / 2 + sx * 104, y + 44), (W / 2 + sx * 66, y + 70), (W / 2 + sx * 104, y + 96)]), fill=0)
        band = np.array(s.resize((W, H), Image.LANCZOS)) / 255
        rand = np.clip(nd.gaussian_filter((nd.binary_fill_holes(band > .5)).astype(float), 1), 0, 1)
        weit = np.clip(28 - nd.distance_transform_edt(rand < .5), 0, 1)
        schnittbild = schnittbild * (1 - weit * (np.mgrid[:H, :W][0] > 74))
        bild = lage(bild, np.array(SCHWARZ, float) + faser(7)[..., None] * .5, schnittbild, .5)
        bild = lage(bild, papier("#c5291f" if SCHLEIFEN[monat] != "blau" else "#3c4f97", 5), band, .5)
    else:
        bild = lage(bild, np.array(SCHWARZ, float) + faser(7)[..., None] * .5, schnittbild, .5)
    # der Falz
    x = np.abs(np.arange(W) - W / 2)
    bild += (np.where(np.arange(W) < W / 2, -1, 1) * np.exp(-x / 5) * 9)[None, :, None]
    return Image.fromarray(bild.clip(0, 255).astype(np.uint8))


def _lage(unten, oben, m, tiefe):
    """Legt ein Papier auf: Schatten nach rechts unten, an der linken oberen Schnittkante etwas Licht"""
    schatten = np.maximum(nd.shift(nd.gaussian_filter(m, 5), (9, 7), order=0), nd.shift(nd.gaussian_filter(m, 1.5), (3, 2), order=0) * .7)
    unten = unten * (1 - schatten * tiefe)[..., None]
    licht = np.clip(m - nd.shift(m, (2, 2), order=0), 0, 1) * 34
    return unten * (1 - m[..., None]) + (oben + licht[..., None]) * m[..., None]


QUELLEN = """Kartendesign „Scherenschnitt“: 48 WebP-Dateien (dazu klein/), Faltschnitt aus schwarzem Papier über farbigem

Urheber:  für diese App gezeichnet; Tiere, Menschen und Blüten nach Louie Mantia, bearbeitet von すけじょ (Fassungen "Alt")
Lizenz:   Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), wie die Vorlage
          https://creativecommons.org/licenses/by-sa/4.0/
Vorlagen: vendor/cards-mantia, Quellen dort in SOURCES.txt
Quelle:   erzeugt mit hanafuda/tools/kartendesigns/scherenschnitt.py
"""
if __name__ == "__main__":
    schreibe("scherenschnitt", male, QUELLEN, 70)
