"""Kartendesign „Mon“: Familienwappen (Kamon), weiß ausgespart auf gefärbtem Stoff wie bei Noren und Kimono, die Lichter in
schwarzem Lack auf Blattgold. Fünf Wappen sind überliefert (tools/kartendesigns/wappen), die übrigen folgen deren Regeln:
eine Farbe, Linien als Lücken, in einen Kreis gebaut.

    python tools/kartendesigns/mon.py          schreibt vendor/cards-mon
"""
import asyncio, functools, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from ausgabe import *
from figuren import BILDER, HIER, schleife
from scherenschnitt import schnitt

G = 1000  # Kantenlänge eines Wappens
STOFF = [None, "#2f5b47", "#ad3a4d", "#c96a80", "#7565a4", "#2d4f86", "#8c2a3a", "#74395c", "#2b3856", "#b57f28", "#b04a20", "#4b7168", "#523f70"]


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


@functools.lru_cache(None)
def alt(name):
    """Überliefertes Wappen als Maske, Weiß ist das Zeichen"""
    datei = BILDER / f"wappen-{name}.png"
    if not datei.exists():
        from playwright.async_api import async_playwright

        async def los():
            async with async_playwright() as p:
                b = await p.chromium.launch()
                s = await b.new_page(viewport={"width": G, "height": G})
                await s.set_content(f'<body style="margin:0;background:#fff"><img src="data:image/svg+xml;base64,{b64(name)}" style="width:{G}px;height:{G}px;object-fit:contain">')
                await s.wait_for_timeout(200)
                await s.screenshot(path=str(datei))
                await b.close()
        asyncio.run(los())
    a = np.array(Image.open(datei).convert("L"))
    if name not in ("ageha", "kiri"):  # diese beiden sind schon weiß auf schwarz
        a = 255 - a
    m = Image.fromarray(a)
    return m.crop(m.point(lambda v: 255 * (v > 60)).getbbox())


def b64(name):
    import base64
    return base64.b64encode((HIER / "wappen" / f"{name}.svg").read_bytes()).decode()


class Wappen:
    def __init__(self):
        self.m = Image.new("L", (G, G))
        self.d = ImageDraw.Draw(self.m)

    def kreis(self, x, y, r, an=True):
        self.d.ellipse((x - r, y - r, x + r, y + r), fill=255 if an else 0)
        return self

    def ring(self, r=490, dick=44):
        self.kreis(500, 500, r)
        return self.kreis(500, 500, r - dick, False)

    def setze(self, m, x=500, y=500, breit=None, hoch=None, dreh=0, sp=False, frei=0):
        if isinstance(m, str):
            m = schnitt(m, 2)
        if sp:
            m = m.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        f = min(q for q in (breit and breit / m.width, hoch and hoch / m.height) if q)
        m = m.resize((round(m.width * f), round(m.height * f)), Image.LANCZOS)
        if dreh:
            m = m.rotate(dreh, Image.BICUBIC, expand=True)
        lage = (round(x - m.width / 2), round(y - m.height / 2))
        if frei:
            b = Image.new("L", (G, G))
            b.paste(m, lage)
            nah = nd.distance_transform_edt(~nd.binary_fill_holes(np.array(b) > 128)) < frei
            a = np.array(self.m)
            a[nah] = 0
            self.m.paste(Image.fromarray(a))
        self.m.paste(255, lage, m)
        return self

    def dreh(self, n, teil):
        """teil n-mal im Kreis"""
        for i in range(n):
            self.m.paste(255, (0, 0), teil.rotate(-360 * i / n, Image.BICUBIC))
        return self

    def spiegel(self):
        a = np.array(self.m)
        self.m.paste(Image.fromarray(np.maximum(a, a[:, ::-1])))
        return self


def halm(d, p, breit, fill=255):
    """geschwungenes Blatt entlang der Punkte p"""
    p = np.array(p, float)
    t = np.linspace(0, 1, 40)[:, None]
    k = (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t ** 2 * p[2] + t ** 3 * p[3]
    r = np.gradient(k, axis=0)
    n = np.stack([-r[:, 1], r[:, 0]], 1) / np.hypot(r[:, 0], r[:, 1])[:, None]
    w = (np.sin(np.pi * t ** .75) * breit / 2) + 2
    d.polygon([tuple(q) for q in np.vstack([k + n * w, (k - n * w)[::-1]])], fill=fill)
    return k


@functools.lru_cache(None)
def pflanze(monat):
    w = Wappen()
    if monat == 1:
        return alt("matsu")
    if monat == 2:
        return Wappen().setze("pflaume", breit=960).m
    if monat == 3:
        return kirsche()
    if monat == 4:
        return alt("fuji")
    if monat == 5:
        w.ring().setze("iris", 500, 420, 640)
        for s in (-1, 1):
            for i, l in enumerate((270, 200, 120)):
                halm(w.d, [(500 + s * 18, 900), (500 + s * (60 + i * 40), 780), (500 + s * (130 + i * 80), 700 + i * 10), (500 + s * (200 + i * 78), 900 - l)], 40)
        return w.m
    if monat == 6:
        return Wappen().setze("pfingstrose", 500, 440, 860).setze(blattkranz(), 500, 760, 900, frei=0).setze("pfingstrose", 500, 410, 840, frei=20).m
    if monat == 7:
        # „Umarmender Buschklee“: zwei Zweige, die sich zum Kreis schließen
        for i in range(9):
            a = math.radians(100 + i * 18.5)
            x, y = 500 + 400 * math.cos(a), 500 + 400 * math.sin(a)
            r = 1 - i * .035
            for dw, lang, breit in ((-.95, 150, 92), (.0, 165, 96), (.95, 150, 92)):
                wi = a + math.pi / 2 + dw
                halm(w.d, [(x, y), (x + math.cos(wi) * lang * .3 * r, y + math.sin(wi) * lang * .3 * r), (x + math.cos(wi) * lang * .7 * r, y + math.sin(wi) * lang * .7 * r), (x + math.cos(wi) * lang * r, y + math.sin(wi) * lang * r)], breit * r)
        w.spiegel()
        w.setze("klee", 500, 520, hoch=520)
        return w.m
    if monat == 8:
        # Susuki-Gras im Kreis, der Mond bleibt frei
        for i, (r, dick) in enumerate(((470, 58), (385, 50), (300, 42))):
            for s in (-1, 1):
                p = [(500 + s * 20, 960), (500 + s * r * 1.02, 940 - i * 30), (500 + s * r * 1.28, 420 + i * 30), (500 + s * r * (.34 - i * .02), 70 + i * 120)]
                k = halm(w.d, p, dick)
                halm(w.d, p, 7, 0)
        for s in (-1, 1):
            for j in range(9):
                t = j / 8
                x, y = 500 + s * (150 - 145 * t), 270 + 34 * j
                halm(w.d, [(500 + s * 8, 640 - j * 38), (500 + s * 40, 600 - j * 40), (500 + s * (70 - j * 3), 560 - j * 42), (500 + s * (96 - j * 6), 520 - j * 40)], 26)
        w.d.rectangle((494, 230, 506, 960), fill=255)
        return w.m
    if monat == 9:
        # sechzehnblättrige Chrysantheme
        t = Image.new("L", (G, G))
        d = ImageDraw.Draw(t)
        b = 480 * math.tan(math.pi / 16) * .86
        d.polygon([(500 - 14, 385), (500 + 14, 385), (500 + b * .9, 105), (500 - b * .9, 105)], fill=255)
        d.ellipse((500 - b * .92, 105 - b * .95, 500 + b * .92, 105 + b * .95), fill=255)
        hinten = Image.new("L", (G, G))
        ImageDraw.Draw(hinten).ellipse((500 - 34, 6, 500 + 34, 70), fill=255)
        w.dreh(16, hinten.rotate(11.25, Image.BICUBIC))
        a = np.array(Wappen().dreh(16, t).m)
        q = np.array(w.m)
        q[nd.distance_transform_edt(a < 128) < 12] = 0
        w.m.paste(Image.fromarray(np.maximum(q, a)))
        return w.kreis(500, 500, 100).m
    if monat == 10:
        return Wappen().setze(ahorn(), breit=960).m
    if monat == 11:
        # „Umarmende Weide“
        for i in range(4):
            r = 470 - i * 92
            for j in range(11 - i):
                a = math.radians(-82 + j * 15.5 + i * 5)
                x, y = 500 + r * math.cos(a), 500 + r * math.sin(a)
                for dw in (-.5, .5):
                    wi = a + math.pi / 2 + dw
                    l = 92 - i * 6
                    halm(w.d, [(x, y), (x + math.cos(wi) * l * .3, y + math.sin(wi) * l * .3), (x + math.cos(wi) * l * .7, y + math.sin(wi) * l * .7), (x + math.cos(wi) * l, y + math.sin(wi) * l)], 24)
        w.spiegel()
        return w.m
    return alt("kiri")


def ahorn():
    """Ahornblatt, wie auf den Wappen streng symmetrisch"""
    w = Wappen()
    for wi, lang, breit in ((0, 560, 210), (46, 520, 195), (-46, 520, 195), (92, 430, 170), (-92, 430, 170), (136, 260, 110), (-136, 260, 110)):
        a = math.radians(wi - 90)
        x, y = 500, 590
        for dick, fill in ((breit + 26, 0), (breit, 255)):
            halm(w.d, [(x, y), (x + math.cos(a) * lang * .3, y + math.sin(a) * lang * .3), (x + math.cos(a) * lang * .55, y + math.sin(a) * lang * .55), (x + math.cos(a) * lang, y + math.sin(a) * lang)], dick, fill)
        halm(w.d, [(x, y), (x + math.cos(a) * lang * .3, y + math.sin(a) * lang * .3), (x + math.cos(a) * lang * .55, y + math.sin(a) * lang * .55), (x + math.cos(a) * lang * .8, y + math.sin(a) * lang * .8)], 13, 0)
    w.kreis(500, 590, 40, False).kreis(500, 590, 28)
    w.d.rectangle((488, 600, 512, 900), fill=255)
    return w.m.crop(w.m.getbbox())


def kirsche():
    """Kirschblüte: fünf Blätter mit Kerbe, Staubfäden"""
    t = Image.new("L", (G, G))
    d = ImageDraw.Draw(t)
    seite = [(500, 420), (462, 372), (398, 290), (374, 210), (392, 128), (446, 62), (470, 44), (486, 92), (500, 106)]
    p = np.array(seite, float)
    q = []
    for i in range(len(p) - 1):  # weich, nur an der Kerbe spitz
        a, b, c, e = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        q += [tuple(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u ** 3)) for u in np.linspace(0, 1, 12, endpoint=False)]
    d.polygon(q + [(1000 - x, y) for x, y in q[::-1]], fill=255)
    for dw, l in ((-.24, 215), (0, 250), (.24, 215)):
        x, y = 500 + math.sin(dw) * l, 430 - math.cos(dw) * l
        d.line([(500 + math.sin(dw) * 60, 430 - math.cos(dw) * 60), (x, y)], fill=0, width=11)
        d.ellipse((x - 17, y - 17, x + 17, y + 17), fill=0)
    w = Wappen().dreh(5, t)
    return w.kreis(500, 500, 62, False).kreis(500, 500, 44).m


def blattkranz():
    w = Wappen()
    for wi in (-78, -45, 0, 45, 78):
        a = math.radians(wi + 90)
        halm(w.d, [(500, 300), (500 + math.cos(a) * 180, 300 + math.sin(a) * 180), (500 + math.cos(a) * 330, 300 + math.sin(a) * 330), (500 + math.cos(a) * 520, 300 + math.sin(a) * 520)], 210)
        halm(w.d, [(500, 300), (500 + math.cos(a) * 180, 300 + math.sin(a) * 180), (500 + math.cos(a) * 330, 300 + math.sin(a) * 330), (500 + math.cos(a) * 480, 300 + math.sin(a) * 480)], 14, 0)
    return w.m.crop(w.m.getbbox())


def tomoe(an=True):
    w = Wappen().ring()
    yy, xx = np.mgrid[:G, :G]
    a = np.zeros((G, G), bool)
    for i in range(3):
        b = i * math.tau / 3 - .5
        a |= np.hypot(xx - 500 - 172 * math.cos(b), yy - 500 - 172 * math.sin(b)) < 118
        for j in range(120):
            t = j / 119
            wi, r = b - .2 - t * 2.1, 172 + 118 * (1 - (1 - t) ** 2)
            dick = 116 * (1 - t) ** .8 + 3
            r = min(r + (118 - dick) * .42, 392 - dick)
            a |= np.hypot(xx - 500 - r * math.cos(wi), yy - 500 - r * math.sin(wi)) < dick * .92
    w.m.paste(255, (0, 0), Image.fromarray((a * 255).astype(np.uint8)))
    return w.m


@functools.lru_cache(None)
def tier(motiv):
    w = Wappen()
    if motiv == "kranich":
        return Wappen().ring().setze("kranich", 512, 520, hoch=800, frei=22).m
    if motiv == "grasmuecke":
        # der Vogel aus dem Wappen „Spatz im Bambuskranz“, hier im Kranz aus Pflaumenblüten
        v = alt("suzume")
        v = v.crop((round(v.width * .33), round(v.height * .25), round(v.width * .73), round(v.height * .77)))
        a = np.array(v)
        lab, n = nd.label(nd.binary_dilation(a > 60, iterations=6))  # die Federn gehören zusammen, die Bambusblätter daneben fallen weg
        v = Image.fromarray(np.where(lab == 1 + np.argmax(nd.sum(lab > 0, lab, range(1, n + 1))), a, 0).astype(np.uint8))
        v = v.crop(v.getbbox())
        for i in range(8):
            a = i * math.tau / 8 - math.pi / 2
            w.setze("pflaume", 500 + 398 * math.cos(a), 500 + 398 * math.sin(a), 200, dreh=-45 * i)
        return w.setze(v, 478, 500, hoch=560).m
    if motiv == "vorhang":
        return pflanze(3)
    if motiv == "kuckuck":
        w.kreis(500, 500, 490).kreis(560, 420, 400, False)
        return w.setze("kuckuck", 520, 470, 760, frei=26).m
    if motiv == "bruecke":
        w.ring()
        maske = Wappen().kreis(500, 500, 436).m
        q = Wappen()
        for i in range(5):
            y = 640 + i * 52
            q.d.line([(x, y + 13 * math.sin(x / 34 + i * 2)) for x in range(40, 960, 6)], fill=255, width=12)
        for p in ([(40, 480), (420, 600), (420, 690), (40, 570)], [(960, 500), (330, 720), (330, 810), (960, 590)]):
            c = np.mean(p, 0)
            q.d.polygon([(x, y + (18 if y > c[1] + (x - c[0]) * (p[1][1] - p[0][1]) / (p[1][0] - p[0][0]) else -18)) for x, y in p], fill=0)
            q.d.polygon(p, fill=255)
            q.d.line([((p[0][0] + p[3][0]) / 2, (p[0][1] + p[3][1]) / 2), ((p[1][0] + p[2][0]) / 2, (p[1][1] + p[2][1]) / 2)], fill=0, width=9)
        q.setze("iris", 500, 300, 460, frei=18)
        w.m.paste(255, (0, 0), Image.fromarray(np.minimum(np.array(q.m), np.array(maske))))
        return w.m
    if motiv == "falter":
        return alt("ageha")
    if motiv == "eber":
        return Wappen().ring().setze("eber", 505, 520, 760, frei=24).m
    if motiv == "gaense":
        w.ring()
        for x, y in ((590, 265), (420, 475), (560, 690)):
            w.setze("gans2", x, y, 600, frei=16)
        return w.m
    if motiv == "mond":
        return pflanze(8)
    if motiv == "schale":
        w.ring()
        w.d.polygon([(130, 440)] + [(500 - 370 * math.cos(t), 440 + 270 * math.sin(t)) for t in np.linspace(0, math.pi, 50)], fill=255)
        w.d.polygon([(400, 722), (600, 722), (640, 820), (360, 820)], fill=255)
        w.d.rectangle((150, 462, 850, 474), fill=0)
        w.kreis(500, 580, 104, False).setze(pflanze(9), 500, 580, 184)
        for s in (-1, 1):
            w.setze(pflanze(9), 500 + s * 195, 300, 215)
        return w.setze(pflanze(9), 500, 240, 270, frei=16).m
    if motiv == "hirsch":
        return Wappen().ring().setze("hirsch", 505, 520, hoch=830, frei=22).m
    if motiv == "dichter":
        return Wappen().ring().setze("dichter", 480, 500, hoch=860, frei=22).m
    if motiv == "schwalbe":
        return Wappen().ring().setze("schwalbe", 500, 510, hoch=800, frei=22).m
    if motiv == "gewitter":
        return tomoe()
    if motiv == "phoenix":
        q = Wappen().setze("phoenix", 500, 480, 960)
        m = np.minimum(np.array(q.m), np.array(Wappen().kreis(500, 500, 424).m))
        w.ring().m.paste(255, (0, 0), Image.fromarray(m))
        return w.m


# ---- Werkstoffe ----
@functools.lru_cache(2)
def gewebe(keim=1):
    """Leinwandbindung mit unregelmäßigen Fäden"""
    r = np.random.default_rng(keim)
    yy, xx = np.mgrid[:H, :W]
    kette, schuss = r.normal(0, 1, W), r.normal(0, 1, H)
    lang = nd.gaussian_filter1d(r.normal(size=(H, W)), 14, axis=0) * 4 + nd.gaussian_filter1d(r.normal(size=(H, W)), 14, axis=1) * 4
    bindung = np.sin(xx * math.pi / 2.5) * np.sin(yy * math.pi / 2.5)
    return bindung * .045 + kette[None, :] * .022 + schuss[:, None] * .022 + lang * .022 + nd.gaussian_filter(r.normal(size=(H, W)), 60) * 3


def stoff(farbe):
    g = gewebe()
    return rgb(farbe) * (1 + g[..., None] * 1.5)


@functools.lru_cache(1)
def blattgold():
    """Quadratische Blätter, die sich am Rand überlappen, mit feinen Rissen und abgeriebenen Stellen"""
    r = np.random.default_rng(5)
    bild = np.zeros((H, W, 3))
    grund = nd.gaussian_filter(r.normal(size=(H, W)), 50) * 55
    fein = nd.gaussian_filter(r.normal(size=(H, W)), 1.2) * 1.1
    knitter = np.abs(nd.gaussian_filter(r.normal(size=(H, W)), 9)) * 12
    hell = np.zeros((H, W))
    for zeile in range(6):
        for spalte in range(4):
            x, y = spalte * 318 - 60 + r.integers(-7, 7), zeile * 318 - 90 + r.integers(-7, 7)
            q = [(max(0, y), max(0, x)), (min(H, y + 332), min(W, x + 332))]
            hell[q[0][0]:q[1][0], q[0][1]:q[1][1]] += 1
            hell[q[0][0]:q[1][0], q[0][1]:q[1][1]] += r.normal(0, .06)
    glanz = (np.clip(hell, 0, 2.2) - 1) * .13 + grund * .05 + fein * .06 - np.clip(.12 - knitter, 0, 1) * .5
    bild = rgb("#c89d45") * (1 + glanz[..., None])
    rieb = nd.gaussian_filter(r.normal(size=(H, W)), 2.2) * 9 + nd.gaussian_filter(r.normal(size=(H, W)), 30) * 60
    weg = np.clip((rieb - 3.0) * .8, 0, .75)[..., None]
    return bild * (1 - weg) + rgb("#7a3a22") * weg


def flaeche(teile_):
    """Wappen an Ort und Größe auf ein leeres Kartenblatt: (Maske, x, y, Breite, Drehung)"""
    b = Image.new("L", (W, H))
    for m, x, y, breit, dreh in teile_:
        m = m.resize((breit, round(m.height * breit / m.width)), Image.LANCZOS)
        if dreh:
            m = m.rotate(dreh, Image.BICUBIC, expand=True)
        b.paste(255, (round(x - m.width / 2), round(y - m.height / 2)), m)
    return np.array(b) / 255


def ausgespart(grund, m, farbe="#f2ead8", kraft=1.0):
    """Reserve im gefärbten Stoff: der Farbstoff läuft am Rand ein wenig in die Fäden"""
    g = gewebe()
    m = np.clip(nd.gaussian_filter(m, 1.1) * 1.25 - .12 + g * .5 * (nd.gaussian_filter(m, 3) > .05) * (m < .98), 0, 1)
    ton = rgb(farbe) * (1 + g[..., None] * .75)
    return grund * (1 - m[..., None] * kraft) + ton * m[..., None] * kraft


def streu(m, breit, spalten=3, frei=0):
    aus, dx = [], W / spalten
    dy = dx * .92
    for r in range(-1, round(H / dy) + 2):
        for s in range(-1, spalten + 2):
            x, y = (s + (.5 if r % 2 else 0)) * dx + dx * .25, r * dy + dy * .32
            if math.hypot(x - W / 2, y - H / 2) >= frei:
                aus.append((m, x, y, breit, 0))
    return flaeche(aus)


def male(k):
    monat, art, nummer, motiv = teile(k)
    p = pflanze(monat)
    if art == "hikari":
        bild = blattgold()
        m = tier(motiv)
        if motiv == "vorhang":
            return noren(bild)
        if motiv == "mond":
            mond = flaeche([(Wappen().kreis(500, 500, 498).m, W / 2, 600, 840, 0)])
            bild = bild * (1 - mond[..., None]) + stoff("#f1ead9") * mond[..., None]
        bild = lackiert(bild, flaeche([(m, W / 2, 590, 840 if motiv != "mond" else 700, 0)]))
        # unten der Stoff des Monats, mit einer Kordel gehalten
        yy, xx = np.mgrid[:H, :W]
        kante = 1150
        tuch = (yy > kante).astype(float)[..., None]
        bild = bild * (1 - .45 * nd.shift(nd.gaussian_filter(tuch[..., 0], 12), (-8, 0))[..., None])
        bild = bild * (1 - tuch) + ausgespart(stoff(STOFF[monat]), flaeche([(p, x, 1390, 300, 0) for x in (90, W / 2, W - 90)])) * tuch
        dreh = .6 + .4 * np.sin((xx + (yy - kante) * 1.2) / 6.5)
        return np.where((np.abs(yy - kante) < 15)[..., None], rgb("#efe3c6") * dreh[..., None], bild)
    grund = stoff(STOFF[monat])
    if art == "kasu" and motiv == "gewitter":
        # Blitzraute, darin das Tomoe der Donnertrommel
        yy, xx = np.mgrid[:H, :W]
        r = np.abs(xx - W / 2) / W * 2 + np.abs(yy - H / 2) / H * 2
        zick = np.abs(((xx + yy * .35) / 70) % 2 - 1) * .035
        band = ((r + zick) * 6.2 % 1 < .5) & (r > .93)
        grund = ausgespart(grund, band.astype(float), "#e6c65a")
        return ausgespart(grund, flaeche([(tomoe(), W / 2, H / 2, 640, 0)]))
    if art == "kasu":
        if nummer == 1:
            return ausgespart(grund, flaeche([(p, W / 2, H / 2, 800 if monat not in (4, 7, 8, 11) else 780, 0)]))
        if nummer == 2:
            return ausgespart(grund, streu(p, 232 if monat != 1 else 250))
        return ausgespart(grund, flaeche([(p, W / 2, y, 560, 0) for y in (330, 800, 1270)]))
    if art == "tane":
        grund = ausgespart(grund, streu(p, 170, 4, 500), kraft=.2)
        m = tier(motiv)
        return ausgespart(grund, flaeche([(m, W / 2, H / 2, 800, 0)]))
    # Schleifen: ein Banner, wie es an Stangen vor Theatern steht
    grund = ausgespart(grund, streu(p, 232 if monat != 1 else 250), kraft=.34)
    farbe = "#2f4a94" if SCHLEIFEN[monat] == "blau" else "#c22a22"
    x0, x1, y0, y1 = 300, 676, 0, 1470
    m = Image.new("L", (W, H))
    ImageDraw.Draw(m).rectangle((x0, y0, x1, y1), fill=255)
    m = np.array(m) / 255
    schatten = nd.shift(nd.gaussian_filter(m, 14), (14, 10))
    grund = grund * (1 - .5 * schatten[..., None])
    falte = 1 + .1 * np.sin(np.linspace(-1.2, 7.5, W))[None, :, None]
    grund = grund * (1 - m[..., None]) + stoff(farbe) * falte * m[..., None]
    zier = [(p, W / 2, 1210, 300 if monat != 1 else 320, 0)]
    q = Image.new("L", (W, H))
    d = ImageDraw.Draw(q)
    for y in (1415, 1437):
        d.rectangle((x0, y, x1, y + 9), fill=255)
    schrift = np.array(q) / 255
    if SCHLEIFEN[monat] == "gedicht":
        s = np.array(schleife(k))
        text = (s[..., 3] > 250) & (s[..., :3].max(2) < 28)
        lab, n = nd.label(text)
        rand = nd.distance_transform_edt(s[..., 3] > 128) < 22
        aussen = np.unique(lab[rand & text])
        text &= ~np.isin(lab, aussen[aussen > 0])
        t = Image.fromarray((text * 255).astype(np.uint8))
        t = t.crop(t.getbbox())
        zier += [(t, W / 2, 520, round(860 * t.width / t.height), 0)]
    else:
        zier += [(p, W / 2, y, 300 if monat != 1 else 320, 0) for y in (260, 735)]
    return ausgespart(grund, np.maximum(flaeche(zier), schrift))


def lackiert(bild, m):
    """schwarzer Lack, leicht erhaben"""
    schatten = nd.shift(nd.gaussian_filter(m, 5), (6, 5))
    bild = bild * (1 - .38 * schatten[..., None])
    kante = nd.gaussian_filter(m, 1.6)
    licht = np.clip(-(nd.sobel(kante, 0) + nd.sobel(kante, 1)), -1, 1) * -26 * m
    return bild * (1 - m[..., None]) + (rgb("#17110f") + np.clip(licht, 0, 60)[..., None] * np.array([1, .9, .7])) * m[..., None]


def noren(bild):
    """Vorhang der Blütenschau, vier Bahnen mit dem Kirschwappen; oben Blüten in Lack"""
    b = flaeche([(pflanze(3), x, y, g, d) for x, y, g, d in ((170, 170, 300, 0), (500, 120, 260, 20), (810, 200, 320, 40), (330, 390, 230, 10), (650, 400, 250, 55))])
    bild = lackiert(bild, b)
    yy, xx = np.mgrid[:H, :W]
    kante = 560 + 60 * np.cos((xx - W / 2) / W * math.pi)
    tuch = (yy > kante).astype(float)
    schatten = nd.shift(nd.gaussian_filter(tuch, 12), (-10, 0))
    bild = bild * (1 - .4 * schatten[..., None] * (1 - tuch[..., None]))
    welle = 1 + .13 * np.sin(xx / 61 + .6 * np.sin(yy / 500))[..., None]
    streif = np.where((((yy - kante) // 262) % 2 == 0)[..., None], stoff("#5b4a92"), stoff("#c3342b"))
    bild = bild * (1 - tuch[..., None]) + streif * welle * tuch[..., None]
    zeichen = [(pflanze(3), W / 2, 1165, 560, 0), (pflanze(3), 30, 1165, 300, 0), (pflanze(3), W - 30, 1165, 300, 0)]
    bild = ausgespart(bild, flaeche(zeichen))
    naht = np.exp(-np.minimum(np.abs(xx - W * .18), np.abs(xx - W * .82)) / 4.0) * tuch
    bild *= 1 - .55 * naht[..., None]
    seil = np.abs(yy - kante) < 19
    dreh = .55 + .45 * np.sin((xx + (yy - kante) * 1.2) / 6.5)
    bild = np.where(seil[..., None], rgb("#efe3c6") * dreh[..., None], bild)
    return bild


_male = male


def male(k):
    return Image.fromarray(np.clip(_male(k), 0, 255).astype(np.uint8))


QUELLEN = """Kartendesign „Mon“: 48 WebP-Dateien (dazu klein/), Familienwappen auf gefärbtem Stoff und Blattgold

Überlieferte Wappen, Zeichnungen aus Wikimedia Commons (in tools/kartendesigns/wappen):
Glyzinie   https://commons.wikimedia.org/wiki/File:Agari_Fuji_(No_background_and_black_color_drawing).svg
           Gameposo, vektorisiert von Marnanel, CC BY-SA 4.0
Falter     https://commons.wikimedia.org/wiki/File:Ageha_inverted.svg
           gemeinfrei
Vogel      https://commons.wikimedia.org/wiki/File:Hashio_Chikuwa_ni_Tobi_Suzume_(No_background_and_Black_color_drawing).svg
           Gameposo, vektorisiert von Marnanel, CC BY-SA 4.0; nur der Vogel, ohne den Bambuskranz
Kiefer     https://commons.wikimedia.org/wiki/File:Hitotu_Matu_(No_background_and_black_color_drawing).svg
           Gameposo, vektorisiert von Marnanel, CC BY-SA 4.0
Paulownie  https://commons.wikimedia.org/wiki/File:Japanese_Crest_Gosann_Oni_Kiri.svg
           Mukai, CC BY-SA 3.0

Übrige Wappen: für diese App gezeichnet, zum Teil nach den Karten von Louie Mantia, bearbeitet von すけじょ (CC BY-SA 4.0,
           vendor/cards-mantia, Quellen dort in SOURCES.txt)
Lizenz:    Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)
           https://creativecommons.org/licenses/by-sa/4.0/
Quelle:    erzeugt mit hanafuda/tools/kartendesigns/mon.py
"""
if __name__ == "__main__":
    schreibe("mon", male, QUELLEN, 62)
