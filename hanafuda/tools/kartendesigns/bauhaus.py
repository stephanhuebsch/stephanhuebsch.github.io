"""Kartendesign „Bauhaus“: Baukasten aus Kreis, Quadrat und Dreieck auf einem Raster von 6 × 10 Feldern, flächig bis an den Rand.
Jede Karte ist einzeln gesetzt; Kasu 2 ist jeweils ein Webmuster aus demselben Zeichen.

    python tools/kartendesigns/bauhaus.py          schreibt vendor/cards-bauhaus (SVG)
"""
import asyncio, io, math
from PIL import Image
from ausgabe import SCHLEIFEN, VENDOR, _streifen, teile
from figuren import KARTEN

U = 160
CREME, SCHWARZ, ROT, BLAU, GELB, WEISS = "#efe5d0", "#1a1918", "#d3322a", "#1d4c9a", "#f0b41e", "#fbf7ec"
GRUEN, ROSA, LILA, WEIN, ORANGE, GRAU = "#2c6a4c", "#eda3ab", "#6b55a0", "#8f2a5b", "#e36b1f", "#8fa39a"
#        Grund   Zeichen  Beifarbe
TON = [None, (CREME, GRUEN, SCHWARZ), (CREME, ROT, GELB), (ROSA, WEISS, ROT), (LILA, CREME, GELB), (BLAU, CREME, GELB), (GELB, ROT, GRUEN),
       (CREME, WEIN, GRUEN), (ROT, SCHWARZ, CREME), (CREME, GELB, ROT), (ORANGE, CREME, SCHWARZ), (GRAU, SCHWARZ, CREME), (CREME, LILA, GELB)]


def z(v):
    return f"{v * U:.1f}".rstrip("0").rstrip(".")


def kreis(x, y, r, f):
    return f'<circle cx="{z(x)}" cy="{z(y)}" r="{z(r)}" fill="{f}"/>'


def eck(p, f):
    return f'<path fill="{f}" d="M' + "L".join(f"{z(x)} {z(y)}" for x, y in p) + 'Z"/>'


def feld(x, y, b, h, f):
    return eck([(x, y), (x + b, y), (x + b, y + h), (x, y + h)], f)


def sektor(x, y, r, von, bis, f, r0=0):
    """Kreisausschnitt, Winkel in Grad, 0 ist rechts, im Uhrzeigersinn; r0: Ring"""
    p = lambda r, w: f"{z(x + r * math.cos(math.radians(w)))} {z(y + r * math.sin(math.radians(w)))}"
    g = int(bis - von > 180)
    if r0:
        return f'<path fill="{f}" d="M{p(r0, von)}L{p(r, von)}A{z(r)} {z(r)} 0 {g} 1 {p(r, bis)}L{p(r0, bis)}A{z(r0)} {z(r0)} 0 {g} 0 {p(r0, von)}Z"/>'
    return f'<path fill="{f}" d="M{z(x)} {z(y)}L{p(r, von)}A{z(r)} {z(r)} 0 {g} 1 {p(r, bis)}Z"/>'


def viertel(x, y, r, q, f):
    """Viertelkreis um x, y: q 0 rechts unten, 1 links unten, 2 links oben, 3 rechts oben"""
    return sektor(x, y, r, q * 90, q * 90 + 90, f)


def halb(x, y, r, wohin, f):
    w = {"unten": 0, "links": 90, "oben": 180, "rechts": 270}[wohin]
    return sektor(x, y, r, w, w + 180, f)


def linse(x, y, s, f, quer=False):
    """Blatt im Quadrat s: zwei Viertelbogen von Ecke zu Ecke"""
    a, b = ((x, y), (x + s, y + s)) if not quer else ((x + s, y), (x, y + s))
    return f'<path fill="{f}" d="M{z(a[0])} {z(a[1])}A{z(s)} {z(s)} 0 0 1 {z(b[0])} {z(b[1])}A{z(s)} {z(s)} 0 0 1 {z(a[0])} {z(a[1])}Z"/>'


def spitz(x, y, b, h, f):
    """stehendes Blatt, Spitzen oben und unten"""
    r = (b * b / 4 + h * h / 4) / b
    return f'<path fill="{f}" d="M{z(x)} {z(y - h / 2)}A{z(r)} {z(r)} 0 0 1 {z(x)} {z(y + h / 2)}A{z(r)} {z(r)} 0 0 1 {z(x)} {z(y - h / 2)}Z"/>'


def strich(p, d, f):
    return f'<path fill="none" stroke="{f}" stroke-width="{z(d)}" d="M' + "L".join(f"{z(x)} {z(y)}" for x, y in p) + '"/>'


def dreh(w, x, y, s):
    return f'<g transform="rotate({w} {z(x)} {z(y)})">{s}</g>'


# ---- die zwölf Zeichen, um x, y, in ein Quadrat mit Seite 2·r gebaut ----
def zeichen(m, x, y, r, a, b, grund):
    if m == 1:  # Kiefer: drei gestapelte Kronen aus Halbkreisen
        return feld(x - r * .12, y, r * .24, r, b) + "".join(halb(x, y + r * (.72 - i * .58), r * (1 - i * .24), "oben", a if i != 1 else b) for i in range(3))
    if m == 2:  # Pflaume: fünf Kreise
        return "".join(kreis(x + r * .56 * math.sin(i * math.tau / 5), y - r * .56 * math.cos(i * math.tau / 5), r * .42, a) for i in range(5)) + kreis(x, y, r * .3, b)
    if m == 3:  # Kirsche: Viertelbogen als Blütenblätter
        return "".join(dreh(45 + i * 90, x, y, linse(x, y, r * .74, a)) + dreh(i * 90, x, y, linse(x, y, r * .5, b)) for i in range(4)) + kreis(x, y, r * .13, grund)
    if m == 4:  # Glyzinie: hängende Halbkreise, nach unten kleiner
        s = feld(x - r, y - r, 2 * r, r * .16, b)
        for dx, n in ((-.66, 3), (0, 4), (.66, 2)):
            for i in range(n):
                s += halb(x + dx * r, y - r * .84 + i * r * .46, r * (.33 - i * .045), "unten", a if (i + int(dx > 0)) % 2 == 0 else b)
        return s
    if m == 5:  # Iris: drei Blätter, Kelch, Schwertblätter
        return viertel(x, y - r * .05, r * .95, 2, a) + viertel(x, y - r * .05, r * .95, 3, b) + kreis(x, y - r * .05, r * .3, grund) + spitz(x, y - r * .4, r * .42, r * 1.15, a) + feld(x - r * .07, y, r * .14, r, a) + eck([(x, y + r), (x - r * .75, y + r), (x - r * .75, y + r * .1)], b) + eck([(x, y + r), (x + r * .75, y + r), (x + r * .75, y + r * .3)], a)
    if m == 6:  # Pfingstrose: ineinander gedrehte Halbkreise
        return dreh(0, x, y, halb(x, y, r, "oben", a) + halb(x, y, r * .9, "unten", a)) + halb(x - r * .25, y, r * .62, "unten", grund) + halb(x + r * .22, y, r * .66, "oben", grund) + halb(x + r * .08, y, r * .42, "unten", b) + halb(x - r * .1, y, r * .36, "oben", a)
    if m == 7:  # Buschklee: Blattpaare am Stiel
        s = feld(x - r * .04, y - r, r * .08, 2 * r, b)
        for i in range(3):
            q = r * .62
            s += linse(x, y - r + i * r * .66 + .02, q, a if i % 2 == 0 else b, True) + linse(x - q, y - r + i * r * .66 + .02, q, b if i % 2 == 0 else a)
        return s
    if m == 8:  # Susuki: Hügel aus Bogen
        return halb(x, y + r * .7, r, "oben", a) + "".join(sektor(x, y + r * .7, r * (1.0 - i * .24), 180, 360, b, r * (1.0 - i * .24) - r * .07) for i in range(1, 4))
    if m == 9:  # Chrysantheme: Strahlen
        n = 16
        return "".join(sektor(x, y, r, i * 360 / n, (i + .62) * 360 / n, a if i % 2 else b) for i in range(n)) + kreis(x, y, r * .28, b) + kreis(x, y, r * .13, grund)
    if m == 10:  # Ahorn: Dreiecke
        s = feld(x - r * .05, y, r * .1, r, b)
        for w, l in ((0, 1), (55, .95), (-55, .95), (110, .78), (-110, .78)):
            s += dreh(w, x, y + r * .15, eck([(x, y - r * 1.15 * l + r * .15), (x + r * .24, y - r * .12), (x, y + r * .15)], a) + eck([(x, y - r * 1.15 * l + r * .15), (x - r * .24, y - r * .12), (x, y + r * .15)], b))
        return s
    if m == 11:  # Weide: hängende Zweige
        s = ""
        for i, l in enumerate((1.5, 1.95, 1.25, 1.75, 1.4)):
            cx = x - r * .8 + i * r * .4
            f = a if i % 2 == 0 else b
            s += feld(cx - r * .13, y - r, r * .26, r * l - r * .13, f) + halb(cx, y - r + r * l - r * .13 - .004, r * .13, "unten", f)
        return s
    # Paulownie: drei Blätter, drei Blütenstände
    s = "".join(dreh(w, x, y, spitz(x, y + r * .5, r * .72, r, a if w == 0 else b)) for w in (68, -68, 0))
    for dx, n in ((-.5, 2), (0, 3), (.5, 2)):
        for i in range(n):
            s += kreis(x + dx * r, y - r * .2 - i * r * .29, r * .13, a)
    return s


def muster(m):
    """Kasu 2: das Zeichen als Gewebe, Grund und Farben im Wechsel"""
    g, a, b = TON[m]
    s = ""
    for j in range(5):
        for i in range(3):
            x, y = 1 + 2 * i, 1 + 2 * j
            um = (i + j) % 2
            if um:
                s += feld(x - 1, y - 1, 2, 2, a if m not in (8,) else CREME)
            f = (g, b if b != g else SCHWARZ) if um else (a, b)
            if m == 8 and um:
                f = (SCHWARZ, ROT)
            s += dreh(0 if m in (1, 4, 5, 8, 10, 11, 12) else (i * 2 + j) % 4 * 90, x, y, zeichen(m, x, y, .82, f[0], f[1], a if um else g))
    return s


GROSS = {  # Kasu 1: eine große Komposition
    1: lambda: feld(0, 7.6, 6, 2.4, SCHWARZ) + feld(2.72, 6, .56, 2.6, ROT) + halb(3, 7, 2.8, "oben", GRUEN) + halb(3, 4.9, 2.15, "oben", SCHWARZ) + halb(3, 3.2, 1.5, "oben", GRUEN) + kreis(4.9, 1.2, .55, GELB),
    2: lambda: feld(0, 0, 3, 5, GELB) + feld(3, 5, 3, 5, SCHWARZ) + zeichen(2, 3, 5, 2.85, ROT, CREME, GELB) + kreis(3, 5, .4, SCHWARZ) + strich([(3, 7.8), (3, 10)], .3, ROT),
    3: lambda: feld(0, 5, 6, 5, ROT) + "".join(linse(0 if i % 2 else 3, 2 if i < 2 else 5, 3, WEISS, i in (0, 3)) for i in range(4)) + "".join(linse(1.5 if i % 2 else 3, 3.5 if i < 2 else 5, 1.5, SCHWARZ if i > 1 else ROT, i in (0, 3)) for i in range(4)) + kreis(3, 5, .42, GELB),
    4: lambda: feld(0, 0, 6, .7, SCHWARZ) + "".join(halb(x, .7 + i * d, r - i * k, "unten", f if i % 2 == 0 else h) for x, r, d, k, n, f, h in ((1, 1, 1.15, .13, 6, CREME, GELB), (3, 1, 1.3, .11, 7, GELB, CREME), (5, 1, 1.05, .15, 5, CREME, GELB)) for i in range(n)),
    5: lambda: feld(0, 5, 3, 5, SCHWARZ) + eck([(3, 10), (0, 10), (0, 5.6)], GELB) + eck([(3, 10), (6, 10), (6, 4.8)], CREME) + feld(2.85, 4, .3, 6, GRUEN) + viertel(3, 4.4, 2.8, 2, CREME) + viertel(3, 4.4, 2.8, 3, GELB) + kreis(3, 4.4, .95, BLAU) + spitz(3, 3, 1.3, 3.4, CREME) + feld(2.9, 3, .2, 1.7, GELB),
    6: lambda: feld(0, 7, 6, 3, GRUEN) + halb(3, 4.4, 2.9, "oben", ROT) + halb(3, 4.4, 2.6, "unten", ROT) + halb(2.2, 4.4, 1.85, "unten", GELB) + halb(3.7, 4.4, 1.95, "oben", CREME) + halb(3.3, 4.4, 1.25, "unten", ROT) + halb(2.7, 4.4, 1.05, "oben", SCHWARZ) + linse(0, 7, 3, CREME) + linse(3, 7, 3, SCHWARZ, True),
    7: lambda: feld(3, 0, 3, 10, WEIN) + feld(2.88, 0, .24, 10, SCHWARZ) + "".join(linse(3, .4 + i * 2.4, 2.2, CREME if i % 2 == 0 else ROSA, True) + linse(.8, .4 + i * 2.4, 2.2, WEIN if i % 2 == 0 else GRUEN) for i in range(4)),
    8: lambda: halb(3, 10, 5.2, "oben", SCHWARZ) + "".join(sektor(3, 10, 5.2 - i * 1.05, 180, 360, CREME, 5.2 - i * 1.05 - .16) for i in range(1, 5)) + "".join(strich([(1.2 + i * .9, 5.4 - (i % 2) * .5 - (i in (1, 2, 3)) * .3), (1.6 + i * .9, 2.4 - (i % 3) * .5)], .09, SCHWARZ) + dreh(8, 1.6 + i * .9, 2.2, spitz(1.62 + i * .9, 1.9 - (i % 3) * .5, .34, 1.5, CREME)) for i in range(4)),
    9: lambda: feld(0, 5, 6, 5, SCHWARZ) + "".join(sektor(3, 5, 2.9, i * 22.5, i * 22.5 + 14, GELB if i % 2 else ROT) for i in range(16)) + kreis(3, 5, 1.05, CREME) + kreis(3, 5, .62, ROT),
    10: lambda: feld(0, 7, 6, 3, SCHWARZ) + feld(2.85, 6, .3, 4, CREME) + "".join(dreh(w, 3, 5.4, eck([(3, 5.4 - 4.2 * l), (3.85, 4.1), (3, 5.4)], ROT) + eck([(3, 5.4 - 4.2 * l), (2.15, 4.1), (3, 5.4)], CREME)) for w, l in ((112, .62), (-112, .62), (58, .72), (-58, .72), (0, 1))),
    12: lambda: feld(0, 0, 6, 4.4, LILA) + "".join(kreis(x, y, .42, CREME if (i + j) % 2 else GELB) for i, (x, n) in enumerate(((1.4, 3), (3, 4), (4.6, 3))) for j in range(n) for y in (3.7 - j * .95,)) + dreh(62, 3, 4.6, spitz(3, 6.5, 2.2, 3.8, SCHWARZ)) + dreh(-62, 3, 4.6, spitz(3, 6.5, 2.2, 3.8, LILA)) + spitz(3, 7.1, 2.7, 5, GELB) + feld(2.93, 5.2, .14, 3.8, LILA),
}


def bluete(m, x, y, r, g=None):
    return zeichen(m, x, y, r, TON[m][1], TON[m][2], g or TON[m][0])


def kranich():
    return (feld(0, 0, 6, 10, GRUEN) + kreis(3.9, 2.6, 2.1, ROT) + feld(0, 8.6, 6, 1.4, SCHWARZ)
            + halb(3.1, 5, 1.7, "unten", WEISS) + viertel(4.8, 5, 1.7, 1, SCHWARZ) + "".join(feld(3.35 + i * .5, 5, .1, .95 - i * .12, SCHWARZ) for i in range(3)) + feld(1.4, 2.6, .5, 2.5, SCHWARZ) + viertel(1.9, 2.6, .5, 2, WEISS)
            + kreis(1.65, 2.2, .55, WEISS) + halb(1.65, 2.2, .55, "oben", ROT) + eck([(2.1, 1.95), (3.9, 1.5), (2.1, 2.45)], GELB) + kreis(1.75, 2.3, .11, SCHWARZ)
            + feld(2.7, 6.5, .12, 2.1, SCHWARZ) + feld(3.5, 6.5, .12, 2.1, SCHWARZ) + feld(2.7, 8.5, .55, .12, CREME) + feld(3.5, 8.5, .55, .12, CREME)
            + "".join(eck([(x, 8.6), (x + .9, 8.6), (x + .45, 7.1)], SCHWARZ) for x in (0, 5.1, 4.5)))


def grasmuecke():
    return (feld(0, 0, 6, 10, GELB) + feld(0, 6.9, 6, .3, SCHWARZ) + strich([(4.6, 7), (6, 4.8)], .22, SCHWARZ)
            + viertel(1.6, 3.6, 3.2, 0, GRUEN) + halb(1.9, 3.6, 1.05, "oben", GRUEN) + feld(.85, 3.58, 1.2, .8, GRUEN) + viertel(1.6, 3.6, 2.2, 0, SCHWARZ) + viertel(1.6, 3.6, 1.5, 0, CREME) + viertel(1.6, 3.6, .8, 0, GRUEN)
            + eck([(.87, 3), (.05, 3.5), (.87, 3.6)], ROT) + kreis(1.6, 3.2, .26, CREME) + kreis(1.6, 3.2, .13, SCHWARZ)
            + eck([(4.2, 5.5), (5.8, 6.7), (3.6, 6.4)], SCHWARZ) + feld(2.4, 6.4, .1, .6, SCHWARZ) + feld(2.9, 6.4, .1, .6, SCHWARZ)
            + zeichen(2, 4.75, 1.3, 1.1, ROT, CREME, GELB) + zeichen(2, 1.3, 8.6, 1.05, ROT, CREME, GELB) + zeichen(2, 4.3, 8.6, 1.05, CREME, ROT, GELB))


def vorhang():
    s = feld(0, 0, 6, 10, ROSA) + zeichen(3, 1.2, 1.35, 1.15, WEISS, ROT, ROSA) + zeichen(3, 3.6, 1.1, 1.05, WEISS, ROT, ROSA) + zeichen(3, 5.3, 2.2, 1.1, WEISS, ROT, ROSA)
    s += feld(0, 3.4, 6, .25, SCHWARZ)
    for i in range(6):
        f = [ROT, CREME, BLAU][i % 3]
        s += feld(i, 3.65, 1.01, 5.2 - (i % 2) * .5, f) + halb(i + .5, 8.84 - (i % 2) * .5, .5, "unten", f) + kreis(i + .5, 3.52, .2, GELB)
    for i in range(6):
        s += kreis(i + .5, 6.2, .3, [CREME, ROT, CREME][i % 3])
    return s


def kuckuck():
    return (feld(0, 0, 6, 10, LILA) + feld(0, 0, 6, .5, SCHWARZ) + kreis(3.3, 6, 2.5, GELB) + kreis(4.1, 5.2, 2.1, LILA)
            + "".join(halb(x, .5 + i * .55, .42 - i * .06, "unten", CREME) for x, n in ((.7, 5), (1.8, 3), (5.3, 4)) for i in range(n))
            + dreh(-24, 3, 5, spitz_quer(3.0, 5, 3.6, 1.05, SCHWARZ) + eck([(2.6, 4.9), (4.2, 4.9), (4.9, 2.1)], CREME) + eck([(2.9, 5.1), (4.1, 5.1), (3.9, 7.2)], CREME) + eck([(4.4, 5), (6, 4.2), (5.6, 5), (6, 5.8)], ROT) + eck([(1.3, 4.85), (.6, 5.05), (1.3, 5.2)], ROT) + kreis(1.75, 4.95, .1, CREME)))


def spitz_quer(x, y, b, h, f):
    return dreh(90, x, y, spitz(x, y, h, b, f))


def bruecke():
    s = feld(0, 0, 6, 10, BLAU) + feld(0, 6.3, 6, 3.7, SCHWARZ)
    for i in range(6):
        for j in range(3):
            s += halb(.5 + i, 7 + j * 1.05, .42, "unten" if (i + j) % 2 else "oben", BLAU)
    s += "".join(feld(x, y, .32, 2.2, ROT) for x, y in ((.9, 6.3), (2.5, 7.3), (3.3, 5.8), (4.9, 6.9)))
    s += eck([(0, 5.2), (3.2, 6.6), (3.2, 7.5), (0, 6.1)], GELB) + eck([(6, 5.6), (1.9, 7.4), (1.9, 8.3), (6, 6.5)], CREME) + strich([(6, 6.05), (1.9, 7.85)], .06, SCHWARZ)
    return s + zeichen(5, 1.7, 2.7, 1.55, CREME, GELB, BLAU) + zeichen(5, 4.5, 2.3, 1.35, GELB, CREME, BLAU)


def falter():
    def f(x, y, r, a, b, w):
        return dreh(w, x, y, linse(x - r, y - r * .9, r, a) + linse(x, y - r * .9, r, a, True) + viertel(x - r * .72, y - r * .02, r * .72, 0, b) + viertel(x + r * .72, y - r * .02, r * .72, 1, b)
                    + "".join(kreis(x + s * r * .56, y - r * .44, r * .15, SCHWARZ) + kreis(x + s * r * .42, y + r * .24, r * .1, GELB) for s in (-1, 1)) + spitz(x, y, r * .2, r * 1.6, SCHWARZ)
                    + strich([(x, y - r * .75), (x - r * .3, y - r * 1.2)], .06, SCHWARZ) + strich([(x, y - r * .75), (x + r * .3, y - r * 1.2)], .06, SCHWARZ))
    return feld(0, 0, 6, 10, GELB) + feld(0, 7.4, 6, 2.6, GRUEN) + zeichen(6, 3, 7.3, 2.1, ROT, SCHWARZ, CREME) + f(2.05, 2.7, 1.9, CREME, ROT, -18) + f(4.75, 4.35, 1.2, BLAU, CREME, 24)


def eber():
    return (feld(0, 0, 6, 10, CREME) + feld(0, 8.2, 6, 1.8, WEIN) + bluete(7, 4.8, 1.8, 1.5) + bluete(7, 1.3, 1.6, 1.2)
            + halb(3.5, 7.2, 2.4, "oben", SCHWARZ) + "".join(eck([(1.5 + i * .62, 5.95 - q), (1.8 + i * .62, 5.2 - q), (2.12 + i * .62, 5.75 - q)], SCHWARZ) for i, q in enumerate((0, .55, .85, .85, .6)))
            + eck([(1.6, 5.6), (1.6, 7.2), (.05, 7.2)], SCHWARZ) + feld(.05, 6.9, .32, .32, ROT) + eck([(.9, 7.2), (1.35, 7.2), (.8, 6.35)], WEISS) + kreis(1.7, 6.3, .17, GELB) + eck([(2.0, 5.9), (2.6, 5.3), (2.6, 6.1)], WEIN)
            + "".join(eck([(x, 7.2), (x + .6, 7.2), (x + .3, 8.2)], SCHWARZ) for x in (1.7, 2.4, 4.4, 5.1)) + "".join(sektor(3.9, 7.2, r, 200, 320, CREME, r - .08) for r in (1.9, 1.5, 1.1)))


def mond():
    return feld(0, 0, 6, 10, ROT) + kreis(3, 3.7, 2.55, CREME) + halb(3, 10, 4.6, "oben", SCHWARZ) + "".join(sektor(3, 10, 4.6 - i * .9, 180, 360, ROT, 4.6 - i * .9 - .1) for i in range(1, 5))


def gaense():
    def g(x, y, r):
        return viertel(x, y, r, 2, SCHWARZ) + viertel(x + r, y, r, 2, CREME) + spitz_quer(x + r * .1, y + r * .06, r * 2.5, r * .42, SCHWARZ) + eck([(x - r * 1.1, y - .02), (x - r * 1.55, y + r * .2), (x - r * .95, y + r * .2)], GELB)
    return feld(0, 0, 6, 10, ROT) + halb(3, 11.2, 4.4, "oben", SCHWARZ) + "".join(sektor(3, 11.2, 4.4 - i * .9, 180, 360, CREME, 4.4 - i * .9 - .1) for i in range(1, 4)) + g(3.9, 2, 1.35) + g(2.3, 3.9, 1.35) + g(4.1, 5.8, 1.35)


def schale():
    return (feld(0, 0, 6, 10, CREME) + feld(0, 6.2, 6, 3.8, SCHWARZ) + "".join(sektor(3, 4.4, 2.8, 180 + i * 18, 180 + i * 18 + 11, GELB if i % 2 else ROT) for i in range(10)) + halb(3, 4.4, 1, "oben", CREME) + halb(3, 4.4, .55, "oben", ROT)
            + halb(3, 4.6, 2.75, "unten", ROT) + feld(.25, 4.38, 5.5, .3, GELB) + eck([(2.1, 7.2), (3.9, 7.2), (4.4, 8.6), (1.6, 8.6)], ROT) + kreis(3, 5.9, .62, CREME) + kreis(3, 5.9, .28, GELB))


def hirsch():
    return (feld(0, 0, 6, 10, ORANGE) + feld(0, 8.7, 6, 1.3, SCHWARZ) + zeichen(10, 4.7, 1.5, 1.25, ROT, CREME, ORANGE) + zeichen(10, 5.05, 3.75, .8, CREME, ROT, ORANGE)
            + viertel(3.6, 6.6, 1.7, 3, SCHWARZ) + feld(1.6, 4.9, 2.02, 1.7, SCHWARZ) + eck([(1.6, 5.8), (1.35, 3), (2.15, 3), (2.9, 4.95)], SCHWARZ) + viertel(1.9, 3.5, .95, 2, SCHWARZ) + eck([(2.0, 2.55), (2.75, 2.25), (2.2, 3.0)], SCHWARZ) + kreis(1.55, 3.05, .1, GELB)
            + strich([(1.75, 2.6), (1.5, .7), (1.05, .35)], .13, CREME) + strich([(1.57, 1.45), (.85, 1.05)], .13, CREME) + strich([(2.0, 2.6), (2.45, .8), (2.95, .4)], .13, CREME) + strich([(2.27, 1.5), (3.0, 1.35)], .13, CREME)
            + "".join(kreis(2.4 + i * .62, 5.25 + (i % 2) * .4, .13, CREME) for i in range(5)) + "".join(eck([(x, 6.58), (x + .55, 6.58), (x + .27 + d, 8.7), (x + .1 + d, 8.7)], SCHWARZ) for x, d in ((1.6, 0), (2.25, .15), (4.0, 0), (4.75, .15))) + eck([(5.2, 6), (5.75, 5.5), (5.3, 6.5)], CREME))


def dichter():
    regen = "".join(strich([(x, y), (x - .5, y + 1.7)], .06, CREME) for x, y in ((.8, .4), (1.9, 0), (5.7, .5), (4.9, -.6), (.6, 4.5), (5.7, 4.6), (5.4, 6.7), (.9, 6.8), (3.4, -.9)))
    return (feld(0, 0, 6, 10, GRAU) + regen + feld(0, 8.8, 6, 1.2, SCHWARZ) + "".join(sektor(3.2, 3.6, 2.4, 180 + i * 30, 210 + i * 30, [GELB, SCHWARZ][i % 2]) for i in range(6)) + feld(3.95, 3.6, .1, 3, SCHWARZ) + feld(3.12, .95, .16, .4, SCHWARZ)
            + kreis(2.7, 4.35, .55, CREME) + halb(2.7, 4.2, .56, "oben", SCHWARZ) + feld(2.5, 3.2, .4, .6, SCHWARZ) + kreis(2.88, 4.4, .07, SCHWARZ)
            + eck([(2.1, 4.8), (3.3, 4.8), (3.75, 7.6), (1.65, 7.6)], ROT) + feld(1.65, 7.6, 2.1, .8, BLAU) + viertel(2.2, 4.8, 1.7, 1, ROT) + sektor(2.2, 4.8, 1.7, 90, 180, SCHWARZ, 1.5) + viertel(3.2, 4.8, 1.25, 0, ROT) + eck([(2.35, 4.8), (3.05, 4.8), (2.7, 5.9)], CREME) + feld(1.72, 6.5, 1.96, .28, GELB) + feld(1.9, 8.4, .5, .4, SCHWARZ) + feld(2.9, 8.4, .5, .4, SCHWARZ)
            + halb(5.0, 8.8, .75, "oben", GRUEN) + kreis(4.7, 8.05, .2, GRUEN) + kreis(5.3, 8.05, .2, GRUEN) + kreis(4.7, 8.03, .08, SCHWARZ) + kreis(5.3, 8.03, .08, SCHWARZ))


def schwalbe():
    weide = "".join(feld(x, 0, .26, l, f) + halb(x + .13, l - .004, .13, "unten", f) for x, l, f in ((.3, 4.6, SCHWARZ), (.9, 3.2, CREME), (4.4, 2.2, CREME), (5.0, 5.1, SCHWARZ), (5.55, 3.5, CREME)))
    return (feld(0, 0, 6, 10, GRAU) + weide + dreh(-38, 3, 5, spitz(3, 4.6, 1.3, 4.2, ROT) + eck([(3, 3.7), (3, 5.4), (-.1, 5.9)], SCHWARZ) + eck([(3, 3.7), (3, 5.4), (6.1, 5.9)], SCHWARZ) + kreis(3, 3.1, .5, SCHWARZ) + eck([(2.78, 2.75), (3.22, 2.75), (3, 2.1)], GELB)
            + eck([(2.75, 6), (3, 6.6), (2.0, 9.3)], GELB) + eck([(3.25, 6), (3, 6.6), (4.0, 9.3)], GELB)))


def gewitter():
    zick = lambda dx, f: eck([(2.2 + dx, 0), (4.4 + dx, 0), (3.3 + dx, 3), (4.7 + dx, 3), (2.2 + dx, 7.4), (2.9 + dx, 4.1), (1.4 + dx, 4.1)], f)
    return (feld(0, 0, 6, 10, SCHWARZ) + feld(0, 0, 3, 5, ROT) + feld(3, 5, 3, 5, ROT) + "".join(strich([(x, y), (x - .6, y + 1.9)], .07, CREME) for x, y in ((.9, .5), (5.6, .8), (5.2, 3), (1, 4.6), (5.6, 5.4))) + zick(0, GELB)
            + kreis(3, 7.9, 1.75, CREME) + "".join(dreh(i * 120, 3, 7.9, halb(3, 7.15, .72, "rechts", SCHWARZ) + kreis(3, 7.15, .36, SCHWARZ) + sektor(3, 7.9, 1.47, 180, 270, SCHWARZ, 1.1)) for i in range(3)))


def phoenix():
    s = feld(0, 0, 6, 10, CREME)
    for i, f in enumerate((LILA, GELB, ROT, SCHWARZ, LILA, CREME)):
        s += sektor(6, 10, 7.6 - i * 1.1, 180, 270, f)
    for i in range(5):
        w = math.radians(189 + i * 18)
        for r, f in ((7.05, CREME), (4.85, GELB)):
            s += kreis(6 + r * math.cos(w), 10 + r * math.sin(w), .3, f) + kreis(6 + r * math.cos(w), 10 + r * math.sin(w), .13, SCHWARZ)
    s += eck([(2.0, 1.9), (2.8, 1.5), (4.9, 4.3), (3.4, 5.0)], ROT) + kreis(2.15, 1.75, .78, ROT) + eck([(1.5, 1.35), (.35, 1.9), (1.45, 2.2)], GELB) + kreis(2.05, 1.65, .17, CREME) + kreis(2.05, 1.65, .08, SCHWARZ)
    s += "".join(dreh(w, 2.5, 1.2, spitz(2.5, .6, .3, 1.1, f)) for w, f in ((-10, LILA), (22, GELB), (54, LILA)))
    return s + viertel(5.6, 3.1, 1.9, 1, SCHWARZ) + viertel(5.6, 3.1, 1.3, 1, GELB) + viertel(5.6, 3.1, .7, 1, LILA)


BILDER_ = dict(kranich=kranich, grasmuecke=grasmuecke, vorhang=vorhang, kuckuck=kuckuck, bruecke=bruecke, falter=falter, eber=eber, mond=mond, gaense=gaense, schale=schale, hirsch=hirsch, dichter=dichter, schwalbe=schwalbe, gewitter=gewitter, phoenix=phoenix)


def schleife(m):
    """Tanzaku: links das Band über die volle Höhe, daneben das Zeichen dreimal; das Gedicht sind Balken wie Lettern im Setzkasten"""
    g, a, b = TON[m]
    f = {"gedicht": ROT, "rot": ROT, "blau": BLAU}[SCHLEIFEN[m]]
    s = "".join(bluete(m, 4.35, y, 1.4) for y in (1.7, 5, 8.3))
    x0, x1 = .55, 2.45
    rand = CREME if g not in (CREME,) else SCHWARZ
    s += feld(x0 - .14, 0, x1 - x0 + .28, 10, rand) + feld(x0, 0, x1 - x0, 10, f) + eck([(x0 - .16, 10.02), (x1 + .16, 10.02), ((x0 + x1) / 2, 9.1)], g)
    if SCHLEIFEN[m] == "gedicht":
        q = [(.35, 1.2), (.35, .55), (.35, 1.45), (.35, .8), (.35, 1.1)]
        y = 1.1
        for i, (h, l) in enumerate(q):
            s += feld(x0 + .25, y, l, h, CREME)
            s += kreis(x0 + .25 + l + .3 if l < 1.1 else x0 + .42, y + (h / 2 if l < 1.1 else h + .38), .17, CREME)
            y += 1.45
    else:
        s += "".join(halb((x0 + x1) / 2, 1.9 + i * 2.35, .62, "oben" if i % 2 else "unten", CREME) for i in range(4))
    return s


def male(k):
    m, art, n, motiv = teile(k)
    if motiv:
        s = BILDER_[motiv]()
    elif art == "tanzaku":
        s = schleife(m)
    elif n == 1:
        s = GROSS[m]()
    elif n == 2:
        s = muster(m)
    else:
        s = feld(0, 0, 6, 10, LILA) + "".join(zeichen(12, x, y, 1.75, CREME if i % 2 else GELB, GELB if i % 2 else CREME, LILA) for i, (x, y) in enumerate(((1.9, 1.95), (4.1, 5), (1.9, 8.05))))
    g = TON[m][0]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 0 976 1600" width="976" height="1600"><rect x="-8" width="976" height="1600" fill="{g}"/><g transform="translate(480) scale(1.0167 1) translate(-480)">{s}</g></svg>'


async def bilder(ordner, namen, breit):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch()
        s = await b.new_page(viewport={"width": breit, "height": round(breit * 1600 / 976)})
        aus = []
        for k in namen:
            await s.set_content(f'<body style="margin:0">{male(k).replace("<svg ", "<svg style=display:block;width:100vw;height:auto ", 1)}')
            aus.append(Image.open(io.BytesIO(await s.screenshot())).convert("RGB"))
        await b.close()
        return aus


QUELLEN = """Kartendesign „Bauhaus“: 48 SVG-Dateien, für diese App gezeichnet
Lizenz:   GPL 3.0, wie die App
Quelle:   erzeugt mit hanafuda/tools/kartendesigns/bauhaus.py
"""
if __name__ == "__main__":
    ordner = VENDOR / "cards-bauhaus"
    for k in KARTEN:
        (ordner / f"{k}.svg").write_text(male(k), encoding="utf-8")
    for ziel, art in (("lichter", "hikari"), ("tane", "tane")):
        namen = [k for k in KARTEN if k.endswith(art)]
        for n, im in zip(namen, asyncio.run(bilder(ordner, namen, 488))):
            im.save(ordner / f"{n}.webp")
        _streifen(ordner, namen, ziel)
        for n in namen:
            (ordner / f"{n}.webp").unlink()
    (ordner / "SOURCES.txt").write_text(QUELLEN, encoding="utf-8")
