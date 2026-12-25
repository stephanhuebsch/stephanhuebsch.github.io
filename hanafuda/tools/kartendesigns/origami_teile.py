"""Muster, Werkzeug und Pflanzen für das Kartendesign „Origami“, s. origami.py. Maße in Pixeln der Karte, 976 × 1600."""
import functools, math
import numpy as np
from scipy import ndimage as nd
from figuren import karte
from papier import Bild, Bogen, Lage, Modell, Papier, S, B, T, rgb, _maske


# ---------- Muster (Chiyogami) ----------
def _linie(d, dick):
    return np.clip((dick - d) * S + .5, 0, 1).astype(np.float32)


def wellen(r=26, dick=2.0):
    """Seigaiha"""
    def m(u, v):
        aus = np.zeros_like(u)
        for k in range(-2, 4):  # Reihe um Reihe nach unten; die nächste liegt immer über der davor
            zeile = np.floor(v / (r / 2)) + k
            y = zeile * r / 2
            x = np.round((u - (zeile % 2) * r) / (2 * r)) * 2 * r + (zeile % 2) * r
            d = np.hypot(u - x, v - y)
            bogen = sum(_linie(np.abs(d - q), dick / 2) for q in (r - dick / 2, r * .70, r * .42))
            aus = np.where(d < r, bogen, aus)
        return np.clip(aus, 0, 1)
    return m


def ringe(r=30, dick=2.0):
    """Shippō"""
    def m(u, v):
        a = 0
        w = math.sqrt(.5)
        p, q = (u + v) * w, (v - u) * w
        for x, y in ((p, q), (p + r / 1, q + r / 1)):
            gx, gy = (x + r) % (2 * r) - r, (y + r) % (2 * r) - r
            a = a + _linie(np.abs(np.hypot(gx, gy) - r), dick / 2)
        return np.clip(a, 0, 1)
    return m


def punkte(a=34, r=5):
    def m(u, v):
        zeile = np.round(v / a * 2)
        x = (u + (zeile % 2) * a / 2 + a / 2) % a - a / 2
        return _linie(np.hypot(x, v - zeile * a / 2), r)
    return m


def hanf(a=44, dick=1.8):
    """Asanoha: Sechsecke aus Rauten"""
    def m(u, v):
        h = a * math.sqrt(3) / 2
        aus = np.zeros_like(u)
        for w in (0, 60, 120):
            c, s = math.cos(math.radians(w)), math.sin(math.radians(w))
            d = u * s + v * c
            aus = np.maximum(aus, _linie(np.abs((d + h / 2) % h - h / 2), dick / 2))
        for w in (30, 90, 150):
            c, s = math.cos(math.radians(w)), math.sin(math.radians(w))
            d = u * s + v * c
            aus = np.maximum(aus, _linie(np.abs((d + a / 4) % (a / 2) - a / 4), dick / 2) * .75)
        return aus
    return m


GRUEN, TANNE, HELL = Papier("#3a6b4c", "#a8bf86"), Papier("#28503f", "#9db58a"), Papier("#6f9450", "#cfd8a4")
ROT, ROSA, ALTROSA = Papier("#c4322c", "#f0b9ab"), Papier("#ea93a8", "#fbe6e6"), Papier("#d5607c", "#f6d3d6")
LILA, FLIEDER = Papier("#64509a", "#c9bce2"), Papier("#8d79bd", "#e2d9f0")
GELB, ORANGE, BRAUN = Papier("#ecbd3f", "#f8ecc4"), Papier("#d9802f", "#f4dcb4"), Papier("#5b4435", "#a98a69")
WEISS, SCHWARZ, BLAU = Papier("#f6f2e8", "#2d2a31"), Papier("#2d2a31", "#f6f2e8"), Papier("#5f9fba", "#cfe4ea")
RINDE = Papier("#6a4f3b", "#b59572")
GOLD = Papier("#c99a3a", "#f2e2b0")
RAHMEN = Papier("#2b2530", art="washi")


# ---------- Werkzeug ----------
def pol(w, r):
    """0° oben, im Uhrzeigersinn"""
    w = math.radians(w)
    return (r * math.sin(w), -r * math.cos(w))


def netz(papier, punkte_, felder, seite=1, hoch=1.0):
    """punkte_: {"a": (x, y, z)}; felder: "a b c, b c d" """
    p = {k: tuple(v) + (0,) * (3 - len(v)) for k, v in punkte_.items()}
    return Lage([[p[k] for k in f.split()] for f in felder.split(",")], papier, seite, None, hoch)


def grat(papier, p, q, links, rechts, z=14, seite=1, hoch=1.0):
    """Vieleck mit einem Knick von p nach q; links, rechts: die Punkte dazwischen auf jeder Seite, von p nach q. z < 0: Talfalte"""
    a, b = (*p[:2], z), (*q[:2], z)
    return Lage([[a, *links, b], [a, *rechts, b]], papier, seite, None, hoch)


def kurve(p, n=16):
    p = [p[0], *p, p[-1]]
    aus = []
    for i in range(1, len(p) - 2):
        a, b, c, d = (np.array(q, float) for q in p[i - 1:i + 3])
        for t in np.linspace(0, 1, n, endpoint=False):
            aus.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(aus + [np.array(p[-2], float)])


def an(p, t):
    """Ort und Richtung (für drehen; 0 zeigt nach oben) auf einer Linie, t von 0 bis 1"""
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    d = t * s[-1]
    i = min(max(int(np.searchsorted(s, d)) - 1, 0), len(p) - 2)
    f = (d - s[i]) / (s[i + 1] - s[i] + 1e-9)
    r = p[i + 1] - p[i]
    return p[i] + r * f, math.degrees(math.atan2(r[0], -r[1]))


def drachen(papier, lang=100, breit=45):
    """Drachen: ein Quadrat, zwei Kanten zur Mitte gelegt; Spitze oben, Fuß im Ursprung. Unten schaut die Rückseite hervor"""
    w = math.tan(math.radians(22.5))
    q = Bogen(papier, [(0, -2), (1, -1), (0, 0), (-1, -1)], -1)
    q.falte((0, -2), (w * 2, 0)).falte((-w * 2, 0), (0, -2))
    m = np.array([[breit / (4 * w / (1 + w)), 0], [0, lang / 2]])
    return Modell([l.versetzt(m, np.zeros(2), 1) for l in q.modell(.8).lagen])


def blatt(papier, lang=100, breit=44, z=9, bauch=.42):
    """Schmales Blatt mit Mittelfalte, Fuß im Ursprung, Spitze oben; am Fuß ist eine Ecke umgeschlagen"""
    y = -lang * bauch
    return Modell([grat(papier, (0, -lang), (0, 0), [(-breit / 2, y, 0), (-breit * .2, -lang * .06, 0)], [(breit / 2, y, 0), (breit * .2, -lang * .06, 0)], z)])


def streifen(papier, p, breit, ende=None, z=5, hoch=1.6):
    """Ein Papierstreifen, an jeder Ecke gefaltet; an jeder Ecke wechselt er die Seite nicht, sondern liegt mit einer Gehrung übereinander"""
    p = np.array(p, float)
    n = len(p) - 1
    w = np.linspace(breit, breit if ende is None else ende, n + 1)
    aus = []
    for i in range(n):
        d = p[i + 1] - p[i]
        l = np.hypot(*d)
        d = d / l
        q = np.array([-d[1], d[0]])
        a, b = p[i] - d * (w[i] * .30 if i else 0), p[i + 1] + d * (w[i + 1] * .30 if i < n - 1 else 0)
        aus.append(Lage([[(*(a + q * w[i] / 2), 0), (*a, z), (*b, z), (*(b + q * w[i + 1] / 2), 0)], [(*(a - q * w[i] / 2), 0), (*a, z), (*b, z), (*(b - q * w[i + 1] / 2), 0)]], papier, 1, None, hoch))
    return Modell(aus)


def faecher(papier, r, von, bis, n, innen=0.0, z=11, zacken=.0, mitte=(0, 0), seite=1):
    """Ziehharmonika im Kreis: Berg- und Talfalten im Wechsel"""
    ecken = [von + (bis - von) * i / n for i in range(n + 1)]
    def pkt(i, q):
        h = z * q if i % 2 else 0
        x, y = pol(ecken[i], r * q * (1 - (zacken if i % 2 == 0 else 0)) if q == 1 else r * q)
        return (x + mitte[0], y + mitte[1], h)
    return Lage([[pkt(i, innen), pkt(i, 1), pkt(i + 1, 1), pkt(i + 1, innen)] if innen else [(*mitte, 0), pkt(i, 1), pkt(i + 1, 1)] for i in range(n)], papier, seite)


def vieleck(papier, r, n=20, z=0, falten=0):
    return Modell([faecher(papier, r, 0, 360, n, z=z)]) if z else Modell([Lage([[pol(360 * i / n, r) for i in range(n)]], papier)])


# ---------- Pflanzen ----------
def kiefer(hoehe, breit, n=9, seed=0, knospe=True):
    """Zweig aus gesteckten Dreiecken, Spitze oben, Fuß im Ursprung"""
    z = np.random.default_rng(seed)
    aus = []
    for i in range(n):  # von unten nach oben; jede Lage steckt über der darunter
        t = i / (n - 1)
        y, w, h = -hoehe * .80 * t, breit / 2 * (1 - t) ** .62 + breit * .13, hoehe / n * 2.05
        s = z.normal(0, .02)
        aus.append(Lage([[(0, y - h, 0), (-w, y + h * .10 + s * w, 0), (-w * .62, y + h * .02, 5), (0, y - h * .10, 22)], [(0, y - h, 0), (w, y + h * .10 - s * w, 0), (w * .62, y + h * .02, 5), (0, y - h * .10, 22)]], TANNE if i % 2 else Papier("#305d48", "#a8bf86"), 1, None, 1.7))
    m = Modell(aus)
    if knospe:
        m = drachen(GELB, hoehe * .115, breit * .15).bei(0, -hoehe * .985) + m
    return m


def fuenf(papier, r, kerbe=0.0, mitte=GELB, staub=5):
    """Fünfblättrige Blüte aus einem Fünfeck: jedes Blatt mit einer Bergfalte, dazwischen Täler. kerbe: Kirsche, sonst Pflaume"""
    felder = []
    for i in range(5):
        w = 72 * i
        for s in (-1, 1):
            tal, schulter = (*pol(w + s * 36, r * .56), 0), (*pol(w + s * (27 if kerbe else 25), r * .90), 5)
            aussen = (*pol(w + s * (9 if kerbe else 11), r), 13)
            spitze = (*pol(w, r * (1 - kerbe if kerbe else 1.0)), 17)
            felder.append([(0, 0, 0), tal, schulter, aussen, spitze])
    m = Modell([Lage(felder, papier)])
    ecke = []  # an jedem zweiten Blatt ist die Ecke umgeschlagen
    for i in range(5):
        w = 72 * i
        a, b, c = pol(w + 25, r * .90), pol(w + 11, r * .995), pol(w + 14, r * .80)
        ecke.append(Lage([[a, b, c]], papier, -1, None, .7))
    m = m + Modell(ecke if not kerbe else [])
    for i in range(5):  # Staubfäden: schmale Streifen
        m = m + Modell([grat(mitte, pol(72 * i + 36, r * .47), (0, 0), [(*pol(72 * i + 25, r * .28), 0)], [(*pol(72 * i + 47, r * .28), 0)], 6, hoch=.8)])
    return m + vieleck(mitte, r * .13, 5, 5)


def knospe(papier, r):
    """Eine Ecke, zweimal eingeschlagen: links über rechts, darunter der grüne Kelch"""
    m = Modell([Lage([[(0, -r * 1.15, 0), (-r * .80, -r * .10, 0), (-r * .45, r * .72, 0), (r * .45, r * .72, 0), (r * .80, -r * .10, 0)]], papier)])
    m += Modell([Lage([[(0, -r * 1.15, 3), (r * .80, -r * .10, 0), (r * .45, r * .72, 0), (-r * .28, r * .72, 9)]], papier, 1, None, .9)])
    m += Modell([Lage([[(0, -r * 1.15, 0), (-r * .80, -r * .10, 0), (-r * .45, r * .72, 0), (r * .22, r * .72, 10)]], papier, 1, None, 1.1)])
    return m + Modell([Lage([[(-r * .62, r * .22, 0), (0, r * .46, 8), (0, r * 1.02, 8), (-r * .30, r * .92, 0)], [(r * .62, r * .22, 0), (0, r * .46, 8), (0, r * 1.02, 8), (r * .30, r * .92, 0)]], GRUEN, 1, None, .9)])


def fieder(bild, p, papier, paare, lang, breit, gruen=None, von=.12, winkel=55, faden=4.2, schmal=.45, seed=1, spitze=True):
    """Stängel aus gedrehtem Papier mit Blättchen links und rechts, zur Spitze hin kleiner. papier(t) oder eins"""
    z = np.random.default_rng(seed)
    p = kurve(p)
    bild.faden(p, faden, "#5d5a3a" if gruen is None else gruen)
    for i in range(paare):
        t = von + (1 - von) * i / paares if (paares := max(1, paare)) else 0
        k = 1 - (1 - schmal) * t
        for s in (-1, 1):
            o, w = an(p, min(1, t + (.35 / paare if s > 0 else 0)))
            q = papier(t) if callable(papier) else papier
            bild.lege(drachen(q, lang * k, breit * k).bei(*o, 1, w + s * (winkel + z.normal(0, 6))), 3)
    if spitze:
        o, w = an(p, 1)
        bild.lege(drachen(papier(1) if callable(papier) else papier, lang * schmal * 1.15, breit * schmal).bei(*o, 1, w), 3)


def iris(r=100):
    """Ayame von der Seite: drei Hängeblätter mit gelbem Mal, drei aufrechte"""
    m = Modell()
    for w, l in ((-24, 1.0), (24, 1.0), (0, 1.12)):
        m += blatt(FLIEDER if w else LILA, r * l, r * .46, 12, .55).bei(0, 0, 1, w)
    for w, l in ((-112, 1.18), (112, 1.18)):
        s = 1 if w > 0 else -1
        m += Modell([Lage([[(0, 0, 8), (s * r * .55, -r * .30, 0), (s * r * 1.12, r * .12, 12)], [(0, 0, 8), (s * r * 1.12, r * .12, 12), (s * r * .95, r * .62, 0), (s * r * .42, r * .42, 0)]], LILA),
                     Lage([[(s * r * 1.12, r * .12, 6), (s * r * .95, r * .62, 0), (s * r * .84, r * .28, 0)]], LILA, -1, None, .7)])
    m += Modell([Lage([[(0, -r * .12, 10), (-r * .40, r * .40, 0), (-r * .16, r * 1.02, 6), (0, r * 1.0, 16)], [(0, -r * .12, 10), (r * .40, r * .40, 0), (r * .16, r * 1.02, 6), (0, r * 1.0, 16)]], LILA, 1, None, 1.5)])
    m += Modell([Lage([[(-r * .16, r * 1.02, 0), (0, r * 1.0, 0), (r * .16, r * 1.02, 0), (0, r * .78, 0)]], LILA, -1, None, .6)])
    return m + Modell([grat(GELB, (0, r * .02), (0, r * .66), [(-r * .085, r * .28, 0)], [(r * .085, r * .28, 0)], 6, hoch=.8)]) + Modell([grat(GELB, (s * r * .10, r * .05), (s * r * .74, r * .20), [(s * r * .36, r * .03, 0)], [(s * r * .34, r * .20, 0)], 6, hoch=.8) for s in (-1, 1)])


def halm(papier, fuss, spitze, breit, knick=None, z=9):
    """Schwertblatt; knick: an dieser Stelle (0 … 1) umgeknickt, die Rückseite schaut hervor"""
    f, s = np.array(fuss, float), np.array(spitze, float)
    d = (s - f) / np.hypot(*(s - f))
    q = np.array([-d[1], d[0]])
    l = np.hypot(*(s - f))
    def quer(t, w):
        return f + d * l * t + q * w
    if knick is None:
        return Modell([grat(papier, s, f, [(*quer(.55, breit * .5), 0), (*quer(0, breit * .42), 0)], [(*quer(.55, -breit * .5), 0), (*quer(0, -breit * .42), 0)], z)])
    a, b = quer(knick, breit * .48), quer(knick + breit * .5 / l, -breit * .48)
    m = Modell([Lage([[(*f + q * breit * .42, 0), (*a, 0), (*(a + b) / 2, z), (*f, z)], [(*f - q * breit * .42, 0), (*b, 0), (*(a + b) / 2, z), (*f, z)]], papier)])
    e = (b - a) / np.hypot(*(b - a))
    r = 2 * np.outer(e, e) - np.eye(2)
    sp = a + r @ (s - a)  # die Spitze, an der Knicklinie gespiegelt
    seite = 1 if sp[0] > a[0] else -1
    return m + Modell([Lage([[(*a, 0), (*(a + b) / 2, 6), (*sp, 6)], [(*b, 0), (*(a + b) / 2, 6), (*sp, 6)]], papier, -1, None, 1.6)])


def paeonie(r, seed=0):
    z = np.random.default_rng(seed)
    aus = []
    for ring, (n, ra, rb, w) in enumerate(((9, 1.0, .30, 27), (8, .80, .2, 29), (6, .58, .12, 37), (5, .37, .04, 42))):
        for i in range(n):
            a = 360 * i / n + ring * 17 + z.normal(0, 2)
            q = r * ra * (1 + z.normal(0, .035))
            f = [[(*pol(a, r * rb), 0), (*pol(a - w * .9, q * .80), 0), (*pol(a - w * .42, q * .99), 7), (*pol(a, q * .955), 15)], [(*pol(a, r * rb), 0), (*pol(a + w * .9, q * .80), 0), (*pol(a + w * .42, q * .99), 7), (*pol(a, q * .955), 15)]]
            aus.append(Lage(f, ROT if (i + ring) % 3 else Papier("#b32a2a", "#eeb4a8"), 1, None, 1.7))
            s = 1 if (i + ring) % 2 else -1
            aus.append(Lage([[pol(a + s * w * .42, q * .99), pol(a + s * w * .9, q * .80), pol(a + s * w * .40, q * .84)]], ROT, -1, None, .6))
    return Modell(aus) + vieleck(GELB, r * .12, 6, 6)


def laub(papier, lang, breit=None):
    """Päonien-, Chrysanthemenblatt: drei Spitzen, jede mit Mittelfalte"""
    b = breit or lang * .62
    p = {"f": (0, 0, 0), "s": (0, -lang, 0), "m": (0, -lang * .42, 17), "l": (-b, -lang * .52, 0), "r": (b, -lang * .52, 0), "u": (-b * .36, -lang * .60, 0), "v": (b * .36, -lang * .60, 0), "x": (-b * .42, -lang * .12, 0), "y": (b * .42, -lang * .12, 0)}
    return Modell([netz(papier, p, "s u m, s v m, u l m, v r m, l x m, r y m, x f m, y f m")])


def kiku(r, seed=0, halb=False, n=18):
    """Chrysantheme: Kranz über Kranz schmaler Blätter; halb: von der Seite"""
    aus = []
    for ring, (ra, k) in enumerate(((1.0, n), (.76, n - 3), (.50, n - 7))):
        for i in range(k):
            w = (360 * i / k + ring * 9) if not halb else -88 + 176 * (i + .5) / k
            l = r * ra * (1 if not halb else 1 - .25 * abs(w / 90))
            aus += [l_ for l_ in blatt(ROT if (i + ring) % 2 else GELB, l, r * ra * 2 * math.pi / k * (1.0 if not halb else .62), 8, .72).bei(0, 0, 1, w).lagen]
    m = Modell(aus)
    if halb:
        return m + Modell([Lage([[(-r * .3, 0, 0), (0, -r * .20, 9), (0, r * .16, 9)], [(r * .3, 0, 0), (0, -r * .20, 9), (0, r * .16, 9)]], GRUEN)])
    return m + vieleck(GELB, r * .15, 8, 7)


def ahorn(papier, r):
    """Siebenspitziges Blatt aus einem Stück, jede Spitze mit Bergfalte"""
    spitzen = [(-128, .52), (-88, .82), (-43, .98), (0, 1.12), (43, .98), (88, .82), (128, .52)]
    f = []
    for i, (w, l) in enumerate(spitzen):
        a = spitzen[i - 1][0] if i else -165
        b = spitzen[i + 1][0] if i < 6 else 165
        for s, n in ((-1, a), (1, b)):
            t = (w + n) / 2
            f.append([(0, 0, 9), (*pol(t, r * (.36 if abs(t) < 140 else .16)), 0), (*pol(w + s * 9, r * l * .60), 3), (*pol(w, r * l), 12)])
    stiel = Modell([Lage([[(-3, 0), (3, 0), (5, r * .62), (-1, r * .62)]], papier)])
    return stiel + Modell([Lage(f, papier)])


def paulownie(r, papier=TANNE):
    """Großes Blatt, dreilappig, vom Stiel aus gefächert; Fuß im Ursprung, Spitze unten"""
    rand = [(-128, .34), (-112, .56), (-96, .60), (-78, .74), (-60, 1.0), (-44, .80), (-30, .82), (-14, .98), (0, 1.16), (14, .98), (30, .82), (44, .80), (60, 1.0), (78, .74), (96, .60), (112, .56), (128, .34)]
    p = [(*pol(180 + w, r * l), 0 if i % 2 else r * .085) for i, (w, l) in enumerate(rand)]
    q = [(*pol(180 + w, r * l * .42), 0 if i % 2 else r * .05) for i, (w, l) in enumerate(rand)]
    m = Modell([Lage([[(0, 0, r * .03), q[i], q[i + 1]] for i in range(16)] + [[q[i], p[i], p[i + 1], q[i + 1]] for i in range(16)], papier, 1, None, 1.8)])
    return m + Modell([Lage([[p[4], p[5], (*pol(180 - 53, r * .74), 5)]], papier, -1, None, .8)])


def stern(papier, r):
    """Kleine Paulownienblüte"""
    return Modell([Lage([[(0, 0, 7), (*pol(72 * i + s * 36, r * .42), 0), (*pol(72 * i, r), 5)] for i in range(5) for s in (-1, 1)], papier)]) + vieleck(GELB, r * .16, 5, 4)


def rispe(bild, x, y, h, seed=0, neigung=0):
    """Aufrechte Paulownienblüten auf einem Stängel"""
    p = kurve([(x, y), (x + neigung * .3, y - h * .5), (x + neigung, y - h)])
    bild.faden(p, 5, "#66603c")
    for t, s in ((.42, -1), (.55, 1), (.74, -1), (.84, 1)):
        o, w = an(p, t)
        bild.lege(drachen(FLIEDER if s > 0 else LILA, h * .22, h * .11).bei(*o, 1, w + s * 52), 3)
    o, w = an(p, 1)
    bild.lege(drachen(LILA, h * .24, h * .12).bei(*o, 1, w), 3)
    o, _ = an(p, .22)
    bild.lege(stern(LILA, h * .20).bei(*o, 1, seed * 23), 6)


def huegel(bild, hoch, papier=None, mitte=488, halme=True, seed=0):
    """Hügel: ein großer Fächer, davor ein zweiter; aus den Falten wachsen Halme"""
    p1, p2 = Papier("#33383a", "#8b8f86"), Papier("#262a2e", "#8b8f86")
    r = 900
    bild.lege(Modell([faecher(p1, r, -48, 48, 26, .12, 20, mitte=(mitte + 150, 1600 - hoch * .90 + r))]), 8)
    bild.lege(Modell([faecher(p2, r, -52, 52, 28, .12, 20, mitte=(mitte - 170, 1600 - hoch * .72 + r))]), 9)
    if halme:
        z = np.random.default_rng(seed)
        for i in range(9):
            x = 90 + i * 100 + z.normal(0, 18)
            w = z.normal(0, 20)
            y = 1600 - hoch * .28 + z.normal(0, 40)
            bild.lege(halm(Papier("#8d8a63", "#d8cfa2") if i % 2 else Papier("#6f7455", "#d8cfa2"), (x, 1590), (x + w * 5.5, y - 60), 15, None if i % 3 else .62, 6), 4)


def weide(bild, x, y, lang, seed=0, bogen=40, breit=1.0):
    p = kurve([(x, y), (x + bogen, y + lang * .3), (x + bogen * .9, y + lang * .65), (x + bogen * .4, y + lang)])
    z = np.random.default_rng(seed)
    bild.faden(p, 4, "#5d6a3f")
    n = int(lang / 34)
    for i in range(n):
        t = .05 + .95 * i / n
        for s in (-1, 1):
            o, w = an(p, min(1, t + (.5 / n if s > 0 else 0)))
            k = (1 - .35 * t) * breit
            bild.lege(blatt(TANNE if (i + s) % 3 else GRUEN, 118 * k, 26 * k, 7, .45).bei(*o, 1, w + s * (27 + z.normal(0, 4))), 3)
    o, w = an(p, 1)
    bild.lege(blatt(GRUEN, 90 * breit, 24 * breit, 7).bei(*o, 1, w), 3)


def ast(bild, p, breit, ende=None, papier=RINDE):
    bild.lege(streifen(papier, p, breit, ende, z=breit * .16, hoch=2), 8)


def wolke(bild, x, y, r, von, bis, papier=ROT):
    """Rote Wolken der klassischen Karten: übereinandergesteckte Fächer in der Ecke"""
    for dx, dy, q in ((0, 0, 1.0), (-.0, 0, .72), (0, 0, .44)):
        bild.lege(Modell([faecher(papier if q != .72 else Papier("#d9503f"), r * q, von, bis, 14, .0, 13, mitte=(x + dx * r, y + dy * r))]), 6)


# ---------- Schleifen ----------
@functools.lru_cache(None)
def schrift(k):
    """Die Schrift der klassischen Schleife, gerade gestellt: Maske 0 … 1"""
    im = karte(k)
    rot = (np.abs(im - np.array((217, 31, 33))).max(2) < 40)
    rot = nd.binary_opening(rot, iterations=20)
    lab, n = nd.label(rot)
    band = lab == 1 + np.argmax(nd.sum(rot, lab, range(1, n + 1)))
    band = nd.binary_fill_holes(nd.binary_closing(np.pad(band, 60), iterations=45)[60:-60, 60:-60])
    ys = np.flatnonzero(band.any(1))
    ys = ys[40:-40]
    tinte = (im.max(2) < 70) & nd.binary_erosion(band, iterations=16)
    aus = np.zeros((len(ys), 420), np.float32)
    mitte = np.array([np.flatnonzero(band[y]).mean() for y in ys])
    mitte = np.polyval(np.polyfit(ys, mitte, 2), ys)
    for i, y in enumerate(ys):
        x = int(mitte[i]) - 210
        a, e = max(0, x), min(im.shape[1], x + 420)
        aus[i, a - x:e - x] = tinte[y, a:e]
    zeilen = np.flatnonzero(aus.any(1))
    return nd.gaussian_filter(aus[zeilen[0]:zeilen[-1] + 1], .8)


def schleife(bild, farbe, x, y, drehen, text=None):
    """Tanzaku: ein Streifen, oben umgeschlagen, dort hängt er an einer Schnur"""
    w, h, u = 214, 960, 70
    p = Papier("#c22f2b" if farbe == "rot" else "#4c4a94", "#f1e3d3" if farbe == "rot" else "#dfdcec", art="washi")
    if text:
        s = schrift(text)
        f = 640 / s.shape[0]
        def muster(a, b):
            return nd.map_coordinates(s, [(b + 300) / f, a / f + s.shape[1] / 2], order=1, mode="constant") * .94
        p.muster, p.druck = muster, rgb("#1d191c")
    k = h / 2
    m = Modell([Lage([[(-w / 2, -k, 0), (w / 2, -k, 0), (w / 2, k, 0), (-w / 2, k, 0)]], p, 1, None, 1),
                Lage([[(-w / 2, -k, 5), (w / 2, -k, 5), (w / 2, -k + u, 0), (-w / 2, -k + u, 0)]], p, -1, None, 1.4),
                Lage([[(w / 2, k, 0), (w / 2 - 78, k, 0), (w / 2, k - 78, 0)]], Papier("#efe6d2", art="washi"), 1, None, 0),
                Lage([[(w / 2 - 78, k, 0), (w / 2, k - 78, 0), (w / 2 - 74, k - 74, 6)]], p, -1, None, 1.3)])
    m.lagen.pop(2)
    # die untere Ecke ist wirklich weg: Der Streifen endet an der Falte
    m.lagen[0].felder = [np.array([(-w / 2, -k, 0), (w / 2, -k, 0), (w / 2, k - 78, 0), (w / 2 - 78, k, 0), (-w / 2, k, 0)], float)]
    bild.lege(m.bei(x, y, 1, drehen), 9)


def blattgold(bild, seed):
    """Sunago: kleine Stücke Blattgold, auf das feuchte Papier gestreut"""
    z = np.random.default_rng(seed)
    for _ in range(150):
        x, y, r = z.uniform(30, 946), z.uniform(30, 1570), abs(z.normal(0, 5)) + 2.5
        q = [(x + r * z.uniform(.6, 1.3) * math.cos(w), y + r * z.uniform(.6, 1.3) * math.sin(w), 0) for w in np.sort(z.uniform(0, math.tau, 5))]
        i = [np.array(q)]
        k = bild._kasten(i, 2)
        if not k:
            continue
        x0, y0, w, h = k
        m = _maske(i, x0, y0, w, h)[..., None] * z.uniform(.55, .95)
        bild.a[y0:y0 + h, x0:x0 + w] = bild.a[y0:y0 + h, x0:x0 + w] * (1 - m) + rgb("#c79a3d" if z.random() < .7 else "#dbb765").astype(np.float32) * m

