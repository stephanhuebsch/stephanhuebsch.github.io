"""Kartendesign „Neon“: Leuchtreklame an einer gekachelten Hauswand bei Nacht. Alles sind Glasröhren von gleicher Dicke, mit
schwarzen Kappen an den Enden, und ihr Licht fällt auf die Kacheln dahinter.

Die Schriftzeichen der Pflanzen folgen den Strichen aus KanjiVG (tools/kartendesigns/kanji), die Bilder den Umrisslinien der
klassischen Karten, auf ihre Mittellinie gebracht und ausgedünnt.

    python tools/kartendesigns/neon.py          schreibt vendor/cards-neon
"""
import functools, hashlib, math, re
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from ausgabe import *
from figuren import BILDER, HIER, figur, schleife
from mon import alt

ROT, PINK, ORANGE, GELB, GRUEN, TUERKIS, BLAU, LILA, WEISS = "#ff2b2b", "#ff4fa3", "#ff7a1f", "#ffc53d", "#2bff88", "#2be8e0", "#3f7dff", "#a45cff", "#ffe9d2"
#       Kanji              Farbe    Beifarbe
MONAT = [None, ("0677e", GRUEN, ROT), ("06885", ROT, WEISS), ("0685c", PINK, WEISS), ("085e4", LILA, GRUEN), ("083d6", BLAU, GRUEN), ("07261", ROT, GRUEN),
         ("08429", PINK, GRUEN), ("08292", WEISS, BLAU), ("083ca", GELB, ORANGE), ("06953", ORANGE, GELB), ("067f3", GRUEN, TUERKIS), ("06850", LILA, GELB)]


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


# ---- Linien ----
def mittellinie(a):
    """Zhang-Suen: dünnt eine Fläche auf ihre Mittellinie aus"""
    a = np.pad(a, 1).astype(np.uint8)
    while True:
        weg = 0
        for s in (0, 1):
            p = [np.roll(a, v, (0, 1)) for v in ((1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1))]
            n = sum(p)
            w = sum(((p[i] == 0) & (p[(i + 1) % 8] == 1)).astype(np.uint8) for i in range(8))
            c = ((p[0] * p[2] * p[4] == 0) & (p[2] * p[4] * p[6] == 0)) if s == 0 else ((p[0] * p[2] * p[6] == 0) & (p[0] * p[4] * p[6] == 0))
            m = (a == 1) & (n >= 2) & (n <= 6) & (w == 1) & c
            a[m] = 0
            weg += m.sum()
        if not weg:
            return a[1:-1, 1:-1] > 0


NACHBARN = np.ones((3, 3), int)


def stutze(l, k):
    """Kurze Stummel ab, lange Enden bleiben: k-mal alle Endpunkte weg, dann von den Enden aus wieder wachsen"""
    b = l.copy()
    for _ in range(k):
        b &= ~(b & (nd.convolve(b.astype(int), NACHBARN, mode="constant") <= 2))
    ende = b & (nd.convolve(b.astype(int), NACHBARN, mode="constant") <= 2)
    w = ende
    for _ in range(k):
        w = nd.binary_dilation(w, NACHBARN) & l
    return b | w


# Wo auch kurze Linien bleiben, sonst fehlen Auge, Mund und Flecken: Kasten in Anteilen der Figur, Luft und Mindestlänge
FEIN = {
    "hirsch": [((.22, .185, .33, .225), 9, 8), ((.38, .19, .47, .25), 9, 8), ((.33, .41, .87, .505), 12, 12), ((.02, .22, .13, .37), 8, 12)],
    "kuckuck": [((.17, .6, .42, .72), 10, 12)],
    "kranich": [((.03, .08, .19, .113), 9, 8), ((.11, .115, .16, .145), 5, 1)],
    "dichter": [((.35, .245, .5, .33), 6, 5)],
}


@functools.lru_cache(None)
def linien(name, breit, luft=16, kurz=26, aussen=True):
    """Die Zeichnung einer Figur als Mittellinien, breit Bildpunkte groß. Wo Linien enger als luft liegen, bleibt nur die äußere"""
    schluessel = hashlib.md5(repr((name, breit, luft, kurz, aussen, FEIN.get(name), 6)).encode()).hexdigest()[:10]
    datei = BILDER / f"neon-{schluessel}.png"
    if datei.exists():
        return np.array(Image.open(datei)) > 0
    f = figur(name)
    rand = 24
    gross = Image.new("RGBA", (round(f.width * breit / f.width) + 2 * rand, round(f.height * breit / f.width) + 2 * rand))
    gross.paste(f.resize((breit, round(f.height * breit / f.width)), Image.LANCZOS), (rand, rand))
    a = np.array(gross).astype(int)
    voll = nd.binary_fill_holes(a[..., 3] > 128)
    voll = nd.gaussian_filter(voll.astype(float), 3.5) > .5
    lab, n = nd.label(voll)
    gr = nd.sum(voll, lab, range(1, n + 1))
    voll = np.isin(lab, 1 + np.flatnonzero(gr > max(gr) * .02))
    umriss = mittellinie(voll & ~nd.binary_erosion(voll, iterations=5)) if aussen else np.zeros_like(voll)
    tinte = (a[..., 3] > 128) & (a[..., :3].max(2) < 90)
    mitte = mittellinie(nd.gaussian_filter(tinte.astype(float), 1.2) > .5)
    innen = stutze(mitte, 7)
    fein = []
    for (x0, y0, x1, y1), l, k in FEIN.get(name, []):
        kasten = np.zeros_like(innen)
        kasten[rand + round(y0 * (a.shape[0] - 2 * rand)):rand + round(y1 * (a.shape[0] - 2 * rand)), rand + round(x0 * breit):rand + round(x1 * breit)] = True
        fein.append((mitte & kasten, l, k))
        innen &= ~kasten
    if aussen:
        innen &= nd.distance_transform_edt(~umriss) > luft
    lab, n = nd.label(innen, NACHBARN)
    laenge = nd.sum(innen, lab, range(1, n + 1))
    bleibt = umriss.copy()
    for i in np.argsort(-laenge):  # lange Linien zuerst; was danach zu nahe käme, entfällt
        if laenge[i] < kurz:
            break
        t = lab == i + 1
        if bleibt.any():
            t &= nd.distance_transform_edt(~bleibt) > luft
            l2, m = nd.label(t, NACHBARN)
            if m:
                t = np.isin(l2, 1 + np.flatnonzero(nd.sum(t, l2, range(1, m + 1)) >= kurz))
        bleibt |= t
    for t, l, k in fein:
        t &= nd.distance_transform_edt(~bleibt) > l
        l2, m = nd.label(t, NACHBARN)
        bleibt |= np.isin(l2, 1 + np.flatnonzero(nd.sum(t, l2, range(1, m + 1)) >= k)) & t
    Image.fromarray((bleibt * 255).astype(np.uint8)).save(datei)
    return bleibt


@functools.lru_cache(None)
def kanji(code, gross):
    """Striche aus KanjiVG, als Mittellinien"""
    im = Image.new("L", (gross * 2, gross * 2))
    d = ImageDraw.Draw(im)
    f = gross * 2 / 109
    for p in re.findall(r'<path[^>]* d="([^"]+)"', (HIER / "kanji" / f"{code}.svg").read_text(encoding="utf-8")):
        d.line([(x * f, y * f) for x, y in _pfad(p)], fill=255, width=5, joint="curve")
    return mittellinie(np.array(im.resize((gross, gross), Image.LANCZOS)) > 60)


def _pfad(d):
    """Punkte entlang eines Pfads aus M, C, S (auch relativ)"""
    t = re.findall(r"[MCScs]|-?\d*\.?\d+", d)
    i, art, ort, griff, aus = 0, None, np.zeros(2), np.zeros(2), []
    zahl = lambda: np.array([float(t[i]), float(t[i + 1])])
    while i < len(t):
        if t[i].isalpha():
            art = t[i]
            i += 1
        if art == "M":
            ort = zahl()
            i += 2
            aus.append(tuple(ort))
            continue
        null = ort if art.islower() else np.zeros(2)
        if art in "Cc":
            a = null + zahl()
            i += 2
        else:
            a = 2 * ort - griff
        b = null + zahl()
        i += 2
        c = null + zahl()
        i += 2
        for s in np.linspace(0, 1, 16)[1:]:
            aus.append(tuple((1 - s) ** 3 * ort + 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s * s * b + s ** 3 * c))
        ort, griff = c, b
    return aus


# ---- Schild ----
class Schild:
    """Sammelt Röhren je Farbe und Dicke, danach wird gerechnet"""

    def __init__(self):
        self.lagen = {}  # (Farbe, Dicke) → Maske der Mittellinien

    def maske(self, farbe, dick):
        return self.lagen.setdefault((farbe, dick), np.zeros((H, W), bool))

    def setze(self, l, x, y, farbe, dick=7, dreh=0, sp=False, frei=0):
        l = l[:, ::-1] if sp else l
        if dreh:
            im = Image.fromarray((nd.binary_dilation(l) * 255).astype(np.uint8)).rotate(dreh, Image.BICUBIC, expand=True)
            l = mittellinie(np.array(im) > 110)
        h, b = l.shape
        x0, y0 = round(x - b / 2), round(y - h / 2)
        q = np.zeros((H, W), bool)
        q[max(0, y0):min(H, y0 + h), max(0, x0):min(W, x0 + b)] = l[max(0, -y0):max(0, H - y0), max(0, -x0):max(0, W - x0)][:min(H, y0 + h) - max(0, y0), :min(W, x0 + b) - max(0, x0)]
        if frei:
            weg = nd.binary_dilation(nd.binary_fill_holes(nd.binary_dilation(q, iterations=2)), iterations=frei)
            for m in self.lagen.values():
                m &= ~weg
        self.maske(farbe, dick)[q] = True
        return self

    def linie(self, p, farbe, dick=7):
        im = Image.new("L", (W, H))
        ImageDraw.Draw(im).line([tuple(map(float, q)) for q in p], fill=255, width=1)
        self.maske(farbe, dick)[np.array(im) > 0] = True
        return self

    def kasten(self, x0, y0, x1, y1, farbe, dick=7, r=46, auf=60):
        """Rahmen mit runden Ecken, unten offen, wie ihn eine einzige gebogene Röhre macht"""
        p = [((x0 + x1) / 2 + auf / 2, y1)]
        for cx, cy, w in ((x1 - r, y1 - r, 90), (x1 - r, y0 + r, 0), (x0 + r, y0 + r, -90), (x0 + r, y1 - r, -180)):
            p += [(cx + r * math.cos(math.radians(w - i * 10)), cy + r * math.sin(math.radians(w - i * 10))) for i in range(10)]
        return self.linie(p + [((x0 + x1) / 2 - auf / 2, y1)], farbe, dick)

    def bogen(self, x, y, r, von, bis, farbe, dick=7):
        n = 90
        return self.linie([(x + r * math.cos(math.radians(von + (bis - von) * i / n)), y + r * math.sin(math.radians(von + (bis - von) * i / n))) for i in range(n + 1)], farbe, dick)


@functools.lru_cache(1)
def wand():
    """Schmale hochkant gesetzte Kacheln, wie an alten Barfassaden; Helligkeit und Glanz je Kachel etwas anders"""
    r = np.random.default_rng(11)
    b, h = 61, 160
    yy, xx = np.mgrid[:H, :W]
    s, z = xx // b, (yy + 0) // h
    fx, fy = (xx % b) / b, (yy % h) / h
    ton = r.uniform(.72, 1.1, (H // h + 1, W // b + 1))[z, s]
    rx, ry = np.minimum(xx % b, b - 1 - xx % b), np.minimum(yy % h, h - 1 - yy % h)
    fuge = np.clip(np.minimum(rx, ry) - 1.5, 0, 3) / 3
    kante = np.clip(1 - np.minimum(xx % b, yy % h) / 7.0, 0, 1) * .35 - np.clip(1 - np.minimum(b - xx % b, h - yy % h) / 7.0, 0, 1) * .25
    fleck = nd.gaussian_filter(r.normal(size=(H, W)), 26) * 5 + nd.gaussian_filter(r.normal(size=(H, W)), 1.3) * .12
    lauf = nd.gaussian_filter(r.normal(size=(H, W)), (60, 2)) * 1.6
    a = (ton + kante + fleck * .5 + lauf * .5) * fuge + .22 * (1 - fuge)
    glanz = (.5 + .5 * np.cos((fx - .3) * 5)) * (1 - fy * .6) * fuge
    return np.clip(a, .05, 1.6), glanz


def leuchten(sch, art):
    a, glanz = wand()
    licht = np.zeros((H, W, 3))
    schatten = np.zeros((H, W))
    roehren = []
    for (farbe, dick), l in sch.lagen.items():
        if not l.any():
            continue
        ab = nd.distance_transform_edt(~l)
        f = rgb(farbe)
        band = np.clip(dick + .8 - ab, 0, 1)
        q = band.astype(np.float32)
        klein = np.array(Image.fromarray(q).resize((W // 4, H // 4), Image.BOX))
        for sigma, k in ((4, .55), (13, .75), (42, 1.1)):
            g = nd.gaussian_filter(klein, sigma)
            licht += np.array(Image.fromarray(g).resize((W, H), Image.BICUBIC))[..., None] * f * k * 2.0
        schatten = np.maximum(schatten, nd.shift(nd.gaussian_filter(q, 5), (13, 9), order=0))
        roehren.append((ab, dick, f, band))
    boden = np.array([.075, .08, .125]) * (1.0 + .25 * np.linspace(1, -1, H)[:, None, None])
    bild = a[..., None] * (boden + licht * .62) * (1 - .45 * schatten[..., None]) + (glanz[..., None] ** 2) * licht * .16
    for ab, dick, f, band in roehren:
        kern = np.clip(1 - ab / (dick * .78), 0, 1) ** .55
        glas = f * 1.02 * (.72 + .28 * np.clip(1 - ab / dick, 0, 1))[..., None]
        voll = glas * (1 - kern[..., None] * .85) + (f * .25 + .8) * kern[..., None] * .95
        hof = np.exp(-np.maximum(ab - dick, 0) / 7.0)[..., None] * f * .5
        bild = bild + hof * (1 - band[..., None])
        bild = bild * (1 - band[..., None]) + voll * band[..., None]
    for ab, dick, f, band in roehren:
        bild = halter(bild, ab, dick)
    bild = 1 - np.exp(-bild * 1.25)
    bild = bild / (1 - math.exp(-1.25))
    # Rahmen aus Blech, damit man die Karte auch auf schwarzem Tisch sieht
    d = np.minimum.reduce([np.arange(W)[None, :] + np.zeros((H, 1)), np.arange(W)[::-1][None, :] + np.zeros((H, 1)), np.arange(H)[:, None] + np.zeros((1, W)), np.arange(H)[::-1][:, None] + np.zeros((1, W))])
    blech = np.array([.30, .33, .42]) * (1.0 + .28 * np.exp(-((d - 7) / 4) ** 2) - .5 * np.clip((d - 18) / 8, 0, 1))[..., None] + licht * .12
    m = np.clip(27 - d, 0, 1)[..., None]
    sch_ = np.clip(1 - (d - 26) / 26, 0, 1)[..., None] * .55
    bild = bild * (1 - sch_ * (1 - m))
    return Image.fromarray((np.clip(bild * (1 - m) + blech * m, 0, 1) * 255).astype(np.uint8))


def halter(bild, ab, dick):
    """Schwarze Kappen an den Enden der Röhre"""
    l = ab == 0
    n = nd.convolve(l.astype(int), NACHBARN, mode="constant")
    lab, z = nd.label(l, NACHBARN)
    kurz = np.concatenate([[True], nd.sum(l, lab, range(1, z + 1)) < 70]) if z else np.array([True])
    ys, xs = np.where(l & (n == 2) & ~kurz[lab])
    m = Image.new("L", (W, H))
    d = ImageDraw.Draw(m)
    r = dick + 1
    for x, y in zip(xs, ys):
        d.ellipse((x - r, y - r, x + r, y + r), fill=255)
    k = nd.gaussian_filter(np.array(m) / 255, .8)[..., None]
    return bild * (1 - k) + np.array([.035, .035, .045]) * k


# ---- Bilder ----
F = lambda n, b, luft=16, kurz=30, aussen=True: linien(n, b, luft, kurz, aussen)


def bild(m, breit):
    """Die Pflanze des Monats als Röhren, breit Bildpunkte: Liste von (Linien, dx, dy, Farbe, Drehung)"""
    _, a, b = MONAT[m]
    if m == 1:
        return [(kiefer_(breit), 0, 0, a, 0)]
    if m == 8:
        return [(gras(breit), 0, 0, a, 0)]
    if m == 11:
        return [(weide_(breit), 0, 0, a, 0)]
    n = {2: "pflaume", 3: "kirsche", 4: "glyzinie", 5: "iris", 6: "pfingstrose", 7: "klee", 9: "kiku", 10: "ahorn", 12: "paulownie"}[m]
    return [(F(n, breit, 15 if m not in (4, 7, 12) else 11, 24), 0, 0, a, 0)]


def _leinwand(b, h, striche):
    im = Image.new("L", (b, h))
    d = ImageDraw.Draw(im)
    for p in striche:
        d.line([tuple(map(float, q)) for q in p], fill=255, width=3, joint="curve")
    return mittellinie(np.array(im) > 128)


def kurve(*p, n=40):
    p = np.array(p, float)
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t ** 2 * p[2] + t ** 3 * p[3]


@functools.lru_cache(None)
def kiefer_(b):
    """Das Kiefernwappen aus mon.py: Umriss und Rippen"""
    m = alt("matsu")
    m = m.resize((b, round(m.height * b / m.width)), Image.LANCZOS)
    a = np.pad(np.array(m) > 128, 16)
    voll = nd.binary_fill_holes(nd.binary_closing(a, iterations=6))
    umriss = mittellinie(voll & ~nd.binary_erosion(voll, iterations=5))
    rippen = stutze(mittellinie(voll & ~nd.binary_dilation(a, iterations=1)), 5) & (nd.distance_transform_edt(~umriss) > 11)
    lab, n = nd.label(rippen, NACHBARN)
    lang = nd.sum(rippen, lab, range(1, n + 1))
    breit = 15 if b > 400 else 12
    for i in np.argsort(-lang):
        t = lab == i + 1
        if lang[i] > 22:
            t &= nd.distance_transform_edt(~umriss) > breit - 4
            umriss = umriss | t
    return umriss


@functools.lru_cache(None)
def gras(b):
    s = [kurve((.5 * b, 1.2 * b), (.5 * b, .9 * b), (.5 * b, .5 * b), (.5 * b, .1 * b))]
    for d, h in ((.2, .2), (.36, .42), (.47, .72)):
        for v in (-1, 1):
            s.append(kurve(((.5 + v * .03) * b, 1.2 * b), ((.5 + v * .06) * b, .7 * b), ((.5 + v * d * .7) * b, h * b), ((.5 + v * d) * b, (h + .12) * b)))
    for i in range(5):
        for v in (-1, 1):
            y = .16 + i * .085
            s.append(kurve(((.5 + v * .035) * b, (y + .03) * b), ((.5 + v * .06) * b, y * b), ((.5 + v * .09) * b, (y - .03) * b), ((.5 + v * .1) * b, (y - .07) * b)))
    return _leinwand(b, round(b * 1.22), s)


@functools.lru_cache(None)
def weide_(b):
    s = [kurve((.02 * b, .16 * b), (.3 * b, -.02 * b), (.7 * b, .02 * b), (.98 * b, .16 * b))]
    for i, l in enumerate((.95, 1.3, .8, 1.15, .9)):
        x, y = .1 + i * .2, .11 - .06 * math.sin((.1 + i * .2) * math.pi)
        s.append([((x + .012 * math.sin(t * 9 + i)) * b, (y + .05 + t * (l - y)) * b) for t in np.linspace(0, 1, 30)])
        for j in range(int(l / .17)):
            yy = y + .13 + j * .17
            for v in (-1, 1):
                s.append([((x + v * .028) * b, yy * b), ((x + v * .07) * b, (yy + .085) * b)])
    return _leinwand(b, round(b * 1.36), s)


def stelle(sch, m, x, y, breit, dreh=0, sp=False, dick=7, frei=0, farbe=None):
    for l, dx, dy, f, w in bild(m, breit):
        sch.setze(l, x + dx, y + dy, farbe or f, dick, dreh + w, sp, frei)
    return sch


def birnen(sch, farbe):
    """Lauflicht rundherum: kleine Lampen, nur auf den Lichtern"""
    m = sch.maske(farbe, 11)
    n1, n2 = 11, 19
    for i in range(n1):
        x = round(78 + i * (W - 156) / (n1 - 1))
        for y in (78, H - 78):
            m[y, x] = True
    for i in range(1, n2 - 1):
        y = round(78 + i * (H - 156) / (n2 - 1))
        for x in (78, W - 78):
            m[y, x] = True


def male(k):
    m, art, nummer, motiv = teile(k)
    code, a, b = MONAT[m]
    s, M = Schild(), W / 2
    if art == "kasu" and motiv == "gewitter":
        z = [(560, 130), (300, 720), (520, 690), (330, 1240), (720, 560), (500, 590), (690, 130), (560, 130)]
        s.linie(z, GELB, 9)
        for x, y, l in ((170, 260, 200), (840, 320, 230), (230, 900, 210), (800, 960, 220), (150, 1200, 180)):
            s.linie([(x, y), (x - l * .3, y + l)], BLAU, 6)
        s.bogen(M + 130, 1250, 190, 0, 359.9, ROT, 8)
        for i in range(3):
            w = math.radians(i * 120 + 20)
            s.bogen(M + 130 + 78 * math.cos(w), 1250 + 78 * math.sin(w), 52, i * 120 - 60, i * 120 + 190, ROT, 7)
        return leuchten(s, art)
    if art == "kasu":
        if nummer == 1:
            breit = {4: 330, 7: 560, 12: 560, 8: 620, 11: 700, 1: 760}.get(m, 740)
            stelle(s, m, M, 780, breit, dick=8)
        elif nummer == 2:
            s.setze(kanji(code, 640), M, 560, a, 9)
            breit = {4: 130, 7: 250, 12: 230, 8: 280, 11: 290, 1: 290}.get(m, 320)
            stelle(s, m, M, 1210, breit, farbe=b, dick=6, dreh=90 if m == 4 else 0)
        else:
            s.kasten(150, 170, W - 150, H - 170, b, 7)
            stelle(s, m, 385, 560, 330, dick=7), stelle(s, m, 610, 1060, 330, dick=7, sp=True)
        return leuchten(s, art)
    if art == "tanzaku":
        farbe = BLAU if SCHLEIFEN[m] == "blau" else ROT
        s.kasten(300, 120, W - 300, H - 120, farbe, 9, 40)
        if SCHLEIFEN[m] == "gedicht":
            f = schleife(k)
            q = np.array(f).astype(int)
            t = (q[..., 3] > 250) & (q[..., :3].max(2) < 28) & (nd.distance_transform_edt(q[..., 3] > 128) > 22)
            ys, xs = np.where(t)
            im = Image.fromarray((t * 255).astype(np.uint8)).crop((int(xs.min()) - 5, int(ys.min()) - 5, int(xs.max()) + 6, int(ys.max()) + 6))
            h = 960
            im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
            l = stutze(mittellinie(np.pad(nd.gaussian_filter(np.array(im) / 255, 2) > .5, 12)), 8)
            s.setze(l, M, 650, WEISS, 7)
            stelle(s, m, M, 1290, 220, dick=5)
        else:
            s.setze(kanji(code, 330), M, 340, WEISS, 5)
            breit = {4: 120, 7: 210, 12: 200, 11: 230}.get(m, 250)
            stelle(s, m, M, 1020 if m == 4 else 780, breit, dick=6)
            if m != 4:
                stelle(s, m, M, 1200, breit, dick=6, sp=True)
        for x, sp in ((150, False), (W - 150, True)):
            for i in range(3):
                s.linie([(x - 30, 380 + i * 420), (x, 340 + i * 420), (x + 30, 380 + i * 420)], b, 6)
        return leuchten(s, art)
    if art == "tane":
        TIERE[motiv](s, m)
        return leuchten(s, art)
    LICHT[motiv](s, m)
    birnen(s, GELB if motiv != "mond" else ORANGE)
    return leuchten(s, art)


def t_grasmuecke(s, m):
    s.linie([(70, 1120), (430, 1060), (900, 1120)], ORANGE, 7).linie([(600, 1085), (760, 1250)], ORANGE, 6)
    stelle(s, 2, 230, 1330, 250, dick=6), stelle(s, 2, 760, 1380, 240, dick=6), stelle(s, 2, 760, 260, 260, dick=6)
    s.setze(F("grasmuecke", 740, 26, 60), 470, 740, GRUEN, 8, frei=10)


def t_kuckuck(s, m):
    s.bogen(500, 860, 380, 20, 200, GELB, 9).bogen(560, 740, 330, 52, 178, GELB, 9)
    s.setze(F("kuckuck", 700, 30, 70), 520, 700, ORANGE, 8, frei=14)
    for x, h in ((190, 330), (800, 330)):
        stelle(s, 4, x, h, 140, dick=5)


def t_bruecke(s, m):
    stelle(s, 5, 480, 430, 640, dick=7)
    for p in ([(90, 880), (560, 1010), (560, 1100), (90, 970), (90, 880)], [(880, 960), (380, 1150), (380, 1240), (880, 1050), (880, 960)]):
        s.linie(p, GELB, 8)
    for i in range(3):
        s.linie([(x, 1320 + i * 60 + 14 * math.sin(x / 32 + i)) for x in range(110 + i * 60, 870 - i * 60, 6)], TUERKIS, 6)


def t_falter(s, m):
    s.setze(F("falter1", 740, 21, 60, False), 430, 420, GELB, 8)
    s.setze(F("falter2", 520, 19, 45, False), 640, 830, TUERKIS, 7)
    stelle(s, 6, 420, 1220, 520, dick=7)


def t_eber(s, m):
    stelle(s, 7, 650, 440, 380, dick=6)
    s.setze(F("eber", 780, 34, 60), 490, 960, ORANGE, 8, frei=10)
    s.linie([(100, 1330), (880, 1330)], GRUEN, 7)


def t_gaense(s, m):
    for x, y, b, f in ((600, 330, 560, ORANGE), (370, 640, 560, ORANGE), (610, 950, 560, ORANGE)):
        s.setze(F("gans2", b, 24, 60), x, y, f, 7)
    s.bogen(M_, 1900, 640, 230, 310, WEISS, 8).bogen(M_, 1900, 540, 232, 308, BLAU, 8)


M_ = W / 2


def t_schale(s, m):
    stelle(s, 9, M_, 430, 520, dick=7)
    s.linie(np.vstack([[(130, 860)], [(M_ - 358 * math.cos(t), 860 + 300 * math.sin(t)) for t in np.linspace(0, math.pi, 50)], [(130, 860)]]), ROT, 9)
    s.linie([(380, 1180), (340, 1330), (636, 1330), (596, 1180)], ROT, 9)
    s.setze(kanji("083ca", 250), M_, 1000, GELB, 5)


def t_hirsch(s, m):
    stelle(s, 10, 690, 330, 360, dick=6), stelle(s, 10, 810, 640, 190, dick=5, farbe=GELB)
    s.setze(F("hirsch", 600, 30, 60), 450, 850, ORANGE, 8, frei=10)
    s.linie([(100, 1400), (880, 1400)], GRUEN, 7)


def t_schwalbe(s, m):
    stelle(s, 11, M_, 430, 720, dick=5)
    s.setze(F("schwalbe", 620, 24, 60), 470, 900, ROT, 8, frei=16)


def l_kranich(s, m):
    s.bogen(560, 520, 330, 0, 359.9, ROT, 10)
    s.setze(F("kranich", 560, 34, 70), 440, 800, WEISS, 8, frei=14)
    stelle(s, 1, 740, 1230, 300, dick=7)


def l_vorhang(s, m):
    stelle(s, 3, 300, 350, 330, dick=7), stelle(s, 3, 690, 300, 280, dick=7), stelle(s, 3, 560, 560, 220, dick=6)
    y = lambda x: 760 + 60 * math.cos((x - M_) / 400 * 1.5) - 30
    s.linie([(x, y(x)) for x in range(140, 838, 6)], GELB, 9)
    for i in range(5):
        x0 = 150 + i * 138
        f = (ROT, LILA)[i % 2]
        s.linie([(x0 + 10, y(x0) + 50), (x0 + 10, 1330 - 20)] + [(x0 + 62 - 52 * math.cos(t), 1330 + 52 * math.sin(t)) for t in np.linspace(0, math.pi, 14)] + [(x0 + 114, y(x0 + 114) + 50)], f, 8)


def l_mond(s, m):
    s.bogen(M_, 610, 340, 0, 359.9, WEISS, 11)
    for i, f in enumerate((BLAU, TUERKIS, BLAU)):
        s.bogen(M_, 1750 + i * 30, 640 - i * 90, 236 + i * 3, 304 - i * 3, f, 8)
    s.setze(gras(430), M_ - 130, 900, GRUEN, 7)


def l_dichter(s, m):
    for x, y, l in ((190, 260, 200), (820, 700, 200), (180, 820, 190), (840, 230, 180), (800, 1000, 170), (260, 1250, 100)):
        s.linie([(x, y), (x - l * .22, y + l)], BLAU, 6)
    s.setze(F("dichter", 560, 22, 46), 500, 720, ROT, 7, frei=16)
    s.setze(F("frosch", 230, 16, 30), 700, 1370, GRUEN, 6)


def l_phoenix(s, m):
    s.setze(F("phoenix", 760, 25, 60, False), M_, 610, ORANGE, 8)
    stelle(s, 12, M_, 1240, 260, dick=6)


TIERE = dict(grasmuecke=t_grasmuecke, kuckuck=t_kuckuck, bruecke=t_bruecke, falter=t_falter, eber=t_eber, gaense=t_gaense, schale=t_schale, hirsch=t_hirsch, schwalbe=t_schwalbe)
LICHT = dict(kranich=l_kranich, vorhang=l_vorhang, mond=l_mond, dichter=l_dichter, phoenix=l_phoenix)

QUELLEN = """Kartendesign „Neon“: 48 WebP-Dateien (dazu klein/), Leuchtreklame an einer gekachelten Wand

Bilder:   nach Louie Mantia, bearbeitet von すけじょ (Fassungen "Alt"), CC BY-SA 4.0; für diese App in Leuchtröhren nachgezogen
          Vorlagen: vendor/cards-mantia, Quellen dort in SOURCES.txt
Schrift:  Strichdaten aus KanjiVG, © Ulrich Apel, CC BY-SA 3.0, https://kanjivg.tagaini.net
Lizenz:   Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)
          https://creativecommons.org/licenses/by-sa/4.0/
Quelle:   erzeugt mit hanafuda/tools/kartendesigns/neon.py
"""
if __name__ == "__main__":
    schreibe("neon", male, QUELLEN, 76)
