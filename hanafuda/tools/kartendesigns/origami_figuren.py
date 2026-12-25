"""Tiere, Menschen und Dinge für das Kartendesign „Origami“, s. origami.py. Sie stehen, wo sie auf den klassischen Karten stehen."""
from origami_teile import *


def ding(papier, punkte_, felder, seite=1, hoch=1.2):
    return Modell([netz(papier, punkte_, felder, seite, hoch)])


def auge(x, y, r=8, farbe="#1f1c22"):
    """Ein Punkt aus dem Locher"""
    return vieleck(Papier(farbe), r, 14).bei(x, y)


def kranich(papier=WEISS):
    """Orizuru im Flug; das Blatt ist hinten schwarz, für Hals und Schwanz ist es gewendet. Der Scheitel ist rot"""
    m = Modell([grat(papier, (128, -388), (30, 0), [(-92, -30, 0)], [(122, -34, 0)], -30)])
    m += Modell([grat(papier, (338, -176), (40, 24), [(56, -34, 0)], [(96, 30, 0)], 12, -1, 1.6)])
    m += Modell([grat(papier, (-284, -236), (-44, 22), [(-92, 26, 0)], [(-50, -36, 0)], 12, -1, 1.6)])
    m += Modell([Lage([[(-284, -236, 7), (-376, -178, 0), (-252, -200, 0)], [(-284, -236, 7), (-252, -200, 0), (-232, -208, 0)]], papier, 1, None, 1.3)])
    m += Modell([Lage([[(-284, -236, 6), (-322, -212, 0), (-262, -207, 5), (-242, -215, 0)]], ROT, 1, None, .7)])
    m += Modell([Lage([[(-122, 2, 0), (0, -92, 8), (0, 10, 40)], [(0, -92, 8), (122, 2, 0), (0, 10, 40)], [(-122, 2, 0), (0, 10, 40), (0, 80, 0)], [(122, 2, 0), (0, 10, 40), (0, 80, 0)]], papier, 1, None, 1.8)])
    m += Modell([Lage([[(-122, 0, 0), (0, -16, 40), (-52, 372, 6)], [(122, 0, 0), (0, -16, 40), (-52, 372, 6)]], papier, 1, None, 3.2)])
    return m + Modell([Lage([[(-122, 0, 0), (0, -16, 34), (-14, 14, 30), (-103, 26, 0)], [(122, 0, 0), (0, -16, 34), (-14, 14, 30), (88, 30, 0)]], papier, 1, None, .9)])


def grasmuecke():
    """In den Maßen der klassischen Karte, 02-tane"""
    g, b = Papier("#5c9250", "#efd35a"), Papier("#efcf4b", "#f8ecc4")
    m = Modell([grat(g, (900, 940), (640, 880), [(720, 850, 0)], [(700, 930, 0)], 10), grat(g, (890, 1052), (640, 900), [(740, 910, 0)], [(700, 990, 0)], 10)])
    m += ding(b, {"s": (182, 540), "k": (330, 498), "n": (418, 540), "h": (300, 610, 26), "w": (440, 760, 24), "b": (330, 800), "u": (512, 1004), "e": (690, 940), "z": (560, 880, 20)}, "s k h, k n h, s h b, h n w b, b w z u, n z w, n e z, u z e", hoch=1.5)
    m += ding(g, {"k": (330, 498), "a": (392, 512), "n": (478, 640), "r": (770, 940), "p": (600, 900, 12), "f": (420, 700, 22), "h": (362, 590, 18)}, "k a h, a n f h, n r p f", hoch=1.5)
    m += Modell([grat(Papier("#467a40", "#cfe0a8"), (800, 962), (372, 700), [(560, 728, 0), (430, 640, 0)], [(560, 925, 0), (410, 830, 0)], 26, 1, 2.4)])
    m += Modell([grat(Papier("#467a40", "#cfe0a8"), (660, 930), (408, 742), [(560, 800, 0)], [(520, 920, 0)], 12, -1, .9)])
    return m + auge(300, 566, 11)


def vorhang(bild):
    """Zieharmonika-Vorhang vor den Kirschblüten"""
    lila, rot = Papier("#5a4a92", "#d9d0ea", ringe(38, 3), rgb("#a596cf")), Papier("#c4322c", "#f0b9ab")
    n = 14
    oben = lambda x: 720 + 150 * (1 - ((x - 1000) / 1000) ** 2) ** 1.0 * 1.0 - 0
    def bahn(papier, y0, y1, dy=0):
        f = []
        for i in range(n):
            xa, xb = 20 + 936 * i / n, 20 + 936 * (i + 1) / n
            za, zb = (0, 26) if i % 2 == 0 else (26, 0)
            sa, sb = (0 if i % 2 == 0 else 20), (20 if i % 2 == 0 else 0)
            f.append([(xa, oben(xa) + y0, za), (xb, oben(xb) + y0, zb), (xb, oben(xb) + y1 + sb, zb), (xa, oben(xa) + y1 + sa, za)])
        return Modell([Lage(f, papier)])
    bild.lege(bahn(rot, 200, 860), 9)
    bild.lege(bahn(lila, 0, 330), 8)
    bild.faden([(x, oben(x) - 6) for x in range(20, 970, 12)], 9, "#e3d2a4", 4)
    for i in range(1, 7):
        x = 20 + 936 * (i * 2) / n
        bild.lege(Modell([Lage([[(x - 17, oben(x) - 24, 0), (x, oben(x) - 24, 5), (x, oben(x) + 62, 5), (x - 17, oben(x) + 62, 0)], [(x + 17, oben(x) - 24, 0), (x, oben(x) - 24, 5), (x, oben(x) + 62, 5), (x + 17, oben(x) + 62, 0)]], ORANGE)]), 5)


def kuckuck():
    """Mit Maßen von 04-tane"""
    o, d = Papier("#dd8a33", "#f7e2ba"), Papier("#c46f22", "#f7e2ba")
    m = Modell([grat(d, (738, 300), (560, 590), [(600, 470, 0)], [(700, 440, 0)], 12), grat(d, (890, 468), (570, 610), [(720, 450, 0)], [(700, 560, 0)], 12)])
    m += Modell([grat(o, (715, 180), (440, 600), [(480, 270, 0), (330, 480, 0)], [(590, 400, 0), (560, 560, 0)], 26)])
    m += Modell([grat(o, (715, 180), (470, 590), [(560, 300, 0), (470, 460, 0)], [(590, 400, 0), (560, 560, 0)], 16, 1, .9)])
    m += Modell([faecher(d, 270, 112, 188, 8, 0, 15, .09, (452, 660)), faecher(o, 180, 112, 188, 8, 0, 10, .09, (452, 660))])
    m += ding(o, {"s": (84, 778), "k": (180, 668), "n": (320, 612), "r": (640, 560), "m": (360, 680, 30), "h": (200, 716, 20), "u": (250, 772), "b": (520, 730)}, "s k h, k n m h, n r m, s h u, h m b u, m r b", hoch=2)
    m += Modell([Lage([[(84, 778, 0), (180, 668, 0), (190, 740, 6)]], o, -1, None, .7)])
    return m + auge(212, 700, 9)


def mondsichel(bild, papier=ROT):
    """Halbmond: ein Streifen, zwölfmal schräg geknickt"""
    a, b = [], []
    for i in range(13):
        w = math.radians(-62 + 255 * i / 12)
        a.append((485 + 400 * math.cos(math.radians(200) - w * .92), 560 + 400 * math.sin(math.radians(200) - w * .92)))
    aussen = [pol(262 - 178 * i / 14, 410) for i in range(15)]
    innen = [pol(262 - 178 * i / 14, 410) for i in range(15)]
    c = np.array([500, 560])
    f = []
    for i in range(14):
        def paar(j):
            w = 262 - 178 * j / 14
            x, y = pol(w, 410)
            dick = 235 * math.sin(math.pi * j / 14) ** .8
            q = math.hypot(x, y)
            return (c[0] + x, c[1] + y), (c[0] + x * (1 - dick / q), c[1] + y * (1 - dick / q))
        (p, q), (r, s) = paar(i), paar(i + 1)
        za, zb = (0, 16) if i % 2 == 0 else (16, 0)
        f.append([(*p, za), (*r, zb), (*s, zb), (*q, za)])
    bild.lege(Modell([Lage(f, papier)]), 7)


def falter(papier, rand=ROT):
    """Schmetterling aus einem Blatt; Ursprung ist der Kopf"""
    m = Modell()
    for s in (-1, 1):
        m += Modell([grat(papier, (s * 70, 128), (0, 20), [(s * 104, 60, 0)], [(s * 20, 92, 0)], 12)])
        m += Modell([Lage([[(0, 0, 0), (s * 62, -78, 0), (s * 70, 10, 18)], [(s * 62, -78, 0), (s * 152, -66, 0), (s * 70, 10, 18)], [(s * 152, -66, 0), (s * 118, 44, 0), (s * 70, 10, 18)], [(s * 118, 44, 0), (0, 46, 0), (s * 70, 10, 18)], [(0, 46, 0), (0, 0, 0), (s * 70, 10, 18)]], papier, 1, None, 1.8)])
        m += Modell([Lage([[(s * 152, -66, 0), (s * 98, -73, 0), (s * 132, -4, 0)]], rand, 1, None, .7)])
    return m + Modell([grat(rand, (0, -26), (0, 84), [(-9, 12, 0)], [(9, 12, 0)], 8, 1, 1.4)])


def eber(bild):
    """Wildschwein im Lauf nach links, 07-tane"""
    o, d = Papier("#c9772f", "#f3dcb8", punkte(40, 3.2), rgb("#9c5620")), Papier("#a65f24", "#f3dcb8")
    m = Modell()
    for a, b, c in (((470, 1190), (560, 1200), (505, 1400)), ((770, 1130), (870, 1080), (888, 1370))):
        m += Modell([grat(d, (c[0], c[1]), ((a[0] + b[0]) / 2, a[1]), [(c[0] - 22, c[1], 0), (*a, 0)], [(c[0] + 24, c[1], 0), (*b, 0)], 12)])
    m += Modell([grat(d, (905, 1000), (830, 940), [(880, 930, 0)], [(850, 990, 0)], 6)])
    m += ding(o, {"n": (340, 900), "h": (500, 800), "i": (690, 812), "r": (862, 940), "e": (884, 1110), "u": (760, 1226), "b": (500, 1240), "k": (330, 1180), "m": (560, 1010, 46), "p": (745, 1010, 40)}, "n h m, h i p m, i r p, r e p, e u p, u b m p, b k m, k n m", hoch=2)
    m += ding(d, {"n": (340, 900), "h": (500, 800), "i": (690, 812), "r": (862, 940), "a": (520, 742), "b": (610, 760), "c": (700, 752), "e": (790, 822), "f": (870, 880), "x": (560, 802), "y": (640, 808), "z": (770, 868), "s": (420, 780), "t": (430, 848)}, "n s t, t a x h, x b y, y c i, i e z, z f r", hoch=1)
    for a, b, c in (((360, 1150), (470, 1190), (300, 1400)), ((640, 1190), (780, 1190), (745, 1410))):
        m += Modell([grat(o, (c[0], c[1]), ((a[0] + b[0]) / 2, a[1] - 40), [(c[0] - 24, c[1], 0), (*a, 0)], [(c[0] + 26, c[1], 0), (*b, 0)], 16, 1, 1.6)])
    m += ding(o, {"s": (112, 1112), "t": (124, 1186), "o": (384, 872), "a": (470, 1010), "u": (380, 1200), "m": (330, 1060, 38), "k": (250, 1030, 14)}, "s o m k, k m t s, o a m, a u m, u t m", hoch=2.2)
    m += ding(o, {"s": (112, 1112), "t": (124, 1186), "x": (170, 1090, 5), "y": (178, 1184, 5)}, "s x y t", -1, .8)
    m += Modell([grat(d, (352, 800), (420, 960), [(350, 900, 0)], [(440, 868, 0)], 12, 1, 1.8)])
    m += Modell([grat(WEISS, (182, 1052), (262, 1150), [(196, 1118, 0)], [(236, 1100, 0)], 8, 1, 1.4)])
    bild.lege(m + auge(312, 1030, 10), 9)


def gans(papier=ORANGE):
    """Fliegt nach links; etwa 360 breit"""
    d = Papier("#b96a22", "#f4dcb4")
    m = Modell([grat(d, (118, -96), (0, 10), [(20, -40, 0)], [(80, -12, 0)], 12)])
    m += Modell([grat(papier, (-190, 40), (176, 20), [(-120, 10, 0), (40, -20, 0)], [(-60, 46, 0), (60, 48, 0)], 14)])
    m += Modell([Lage([[(-190, 40, 6), (-136, 22, 0), (-134, 44, 0)]], ROT, 1, None, .7)])
    m += Modell([grat(papier, (96, -128), (-10, 26), [(-22, -76, 0), (-62, 8, 0)], [(60, -44, 0), (56, 20, 0)], 20, 1, 1.8)])
    return m + Modell([Lage([[(96, -128, 0), (50, -110, 0), (70, -82, 6)]], papier, -1, None, .6)])


@functools.lru_cache(None)
def glueck():
    """Das Zeichen auf der Schale von 09-tane"""
    im = karte("09-tane")
    y0, y1, x0, x1 = 1660, 2560, 900, 1840
    a = im[y0:y1, x0:x1]
    tinte = a.max(2) < 70
    rot = np.abs(a - np.array((217, 31, 33))).max(2) < 40
    # Zum Zeichen gehört, was rundherum an Rot grenzt, zum Umriss der Schale nicht
    lab, n = nd.label(tinte)
    rand = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    aus = np.zeros(tinte.shape, np.float32)
    for i in range(1, n + 1):
        t = lab == i
        saum = nd.binary_dilation(t, iterations=5) & ~nd.binary_dilation(t, iterations=2)
        if i not in rand and t.sum() > 200 and rot[saum].mean() > .9:
            aus[t] = 1
    ys, xs = np.where(aus > 0)
    return nd.gaussian_filter(aus[ys.min():ys.max() + 1, xs.min():xs.max() + 1], .8)


def becher():
    """Der Becher, den in Japan jedes Kind faltet, hier für Sake; Ursprung ist die Mitte, 300 breit"""
    p = Papier("#c4322c", "#f0cf7a")
    w = 150
    m = Modell([Lage([[(-w, -84, 0), (w, -84, 0), (w * .56, 130, 0), (-w * .56, 130, 0)]], p, -1)])
    m += Modell([Lage([[(-w, -84, 0), (w, -84, 0), (w * .30, -34, 6), (-w * .30, -34, 6)]], p, -1, None, .5)])
    m += Modell([Lage([[(-w, -84, 0), (0, -20, 12), (w, -84, 0), (w * .56, 130, 0), (-w * .56, 130, 0)]], p, 1, None, 2.2)])
    m += Modell([Lage([[(-w, -84, 0), (w * .80, 16, 7), (-w * .56, 130, 0)]], p, 1, None, 1.4)])
    m += Modell([Lage([[(w, -84, 0), (-w * .80, 16, 0), (-w * .72, 52, 0), (w * .56, 130, 9)]], p, 1, None, 1.6)])
    return m


def hirsch(bild):
    """10-tane"""
    o = Papier("#d98836", "#f6e4c4", punkte(74, 7), rgb("#f8ead0"))
    g, d = Papier("#d98836", "#f6e4c4"), Papier("#b46a25", "#f6e4c4")
    # hintere Beine und Geweih zuerst
    bild.lege(streifen(BRAUN, [(238, 580), (190, 470), (108, 400)], 26, 9, 5) + streifen(BRAUN, [(176, 474), (190, 392)], 18, 8, 4) + streifen(BRAUN, [(262, 566), (236, 470), (176, 382)], 26, 9, 5) + streifen(BRAUN, [(232, 474), (262, 396)], 18, 8, 4), 7)
    m = Modell([grat(d, (300, 1512), (330, 1050), [(286, 1512, 0), (292, 1080, 0)], [(330, 1512, 0), (386, 1060, 0)], 10), grat(d, (668, 1505), (690, 1190), [(652, 1505, 0), (640, 1230, 0)], [(688, 1505, 0), (760, 1160, 0)], 10)])
    m += Modell([grat(WEISS, (862, 850), (790, 930), [(800, 850, 0)], [(850, 940, 0)], 8)])
    m += ding(o, {"h": (238, 850), "r": (520, 822), "e": (800, 866), "f": (770, 1060), "u": (540, 1140), "b": (230, 1130), "k": (150, 960), "m": (420, 980, 44), "p": (660, 960, 40)}, "h r m, r e p m, e f p, f u p, u b m p, b k m, k h m", hoch=2)
    m += Modell([grat(g, (590, 1512), (690, 900), [(570, 1512, 0), (632, 1260, 0), (516, 1080, 0)], [(618, 1512, 0), (712, 1240, 0), (792, 1010, 0)], 24, 1, 2)])
    m += Modell([grat(g, (222, 1512), (250, 900), [(204, 1512, 0), (200, 1120, 0), (150, 990, 0)], [(250, 1512, 0), (270, 1140, 0), (330, 1010, 0)], 24, 1, 2)])
    m += Modell([Lage([[(204, 1512, 0), (250, 1512, 0), (246, 1470, 5), (208, 1470, 5)], [(570, 1512, 0), (618, 1512, 0), (624, 1470, 5), (580, 1470, 5)]], BRAUN, 1, None, .6)])
    m += ding(g, {"o": (246, 562), "n": (300, 650), "a": (290, 860), "k": (142, 1000), "l": (134, 760), "m": (212, 780, 30), "q": (330, 960)}, "o n m, n a m, a q k m, k l m, l o m", hoch=2)
    m += ding(WEISS, {"n": (300, 650), "a": (290, 860), "q": (330, 960), "x": (262, 800, 5)}, "n a x, a q x", 1, .8)
    m += ding(g, {"o": (232, 548), "s": (446, 632), "t": (436, 690), "k": (300, 716), "h": (214, 640), "m": (318, 636, 22)}, "o s m, s t m, t k m, k h m, h o m", hoch=2.4)
    m += Modell([Lage([[(446, 632, 0), (436, 690, 0), (408, 672, 4), (410, 622, 4)]], BRAUN, 1, None, .7)])
    m += Modell([grat(g, (132, 536), (246, 610), [(170, 600, 0)], [(204, 540, 0)], 9, 1, 1.8), grat(g, (140, 552), (226, 604), [(174, 592, 0)], [(196, 560, 0)], -4, -1, .7)])
    bild.lege(m + auge(312, 614, 9), 9)


def dichter(bild):
    """Ono no Tōfū mit Schirm: Rumpf wie eine Papierpuppe (hina), 11-hikari"""
    rot = Papier("#b92f2c", "#f3e6dc", wellen(30, 2.2), rgb("#e3a34c"))
    lila = Papier("#5f4d96", "#d9d0ea")
    bild.faden([(716, 850), (690, 700), (640, 520)], 7, "#4a3b30", 4)
    bild.lege(Modell([faecher(Papier("#35323a", "#8d8890"), 215, -82, 82, 16, .0, 13)]).bei(640, 540, 1, 7), 8)
    bild.lege(Modell([faecher(Papier("#e2b445", "#f8ecc4"), 158, -82, 82, 16, .0, 11)]).bei(640, 541, 1, 7), 3)
    m = Modell()
    f = []
    for i in range(6):  # Hakama
        xa, xb = 430 + 210 * i / 6, 430 + 210 * (i + 1) / 6
        ya, yb = (420 + 236 * i / 6), (420 + 236 * (i + 1) / 6)
        f.append([(xa, 1090, 0 if i % 2 else 14), (xb, 1090, 14 if i % 2 else 0), (yb, 1300, 14 if i % 2 else 0), (ya, 1300, 0 if i % 2 else 14)])
    m += Modell([Lage(f, lila)])
    m += ding(rot, {"a": (470, 750), "b": (550, 750), "s": (706, 852), "t": (728, 1020), "u": (590, 1010), "v": (580, 900, 14)}, "b s v, s t v, t u v", hoch=1.6)  # rechter Ärmel
    m += ding(rot, {"a": (450, 742), "b": (570, 742), "r": (640, 1150), "l": (330, 1130), "c": (508, 900, 30), "k": (412, 850)}, "a c k, k c l, a b c, b r c, l c r", hoch=1.8)
    m += ding(rot, {"k": (412, 800), "a": (450, 748), "e": (300, 1120), "f": (430, 1180), "g": (520, 960), "m": (420, 980, 24)}, "a g m, g f m, f e m, e k m, k a m", hoch=2.2)  # linker Ärmel
    m += Modell([Lage([[(446, 742, 0), (474, 734, 0), (560, 900, 4), (532, 930, 4)]], WEISS, 1, None, 1.0), Lage([[(576, 742, 0), (548, 734, 0), (470, 900, 4), (500, 930, 4)]], WEISS, 1, None, 1.2)])
    m += Modell([Lage([[(404, 1000, 0), (616, 1000, 0), (622, 1046, 5), (400, 1046, 5)]], Papier("#e2b445", "#f8ecc4"), 1, None, 1.2)])
    m += Modell([Lage([[(462, 640, 0), (512, 628, 12), (512, 752, 12), (478, 728, 0)], [(562, 640, 0), (512, 628, 12), (512, 752, 12), (546, 728, 0)]], Papier("#f7ecd9"), 1, None, 2)])
    m += ding(SCHWARZ, {"a": (454, 648), "b": (570, 648), "c": (560, 600), "d": (546, 508), "e": (478, 520), "f": (464, 600), "m": (512, 600, 14)}, "a f m, f e m, e d m, d c m, c b m, a m b", hoch=1.4)
    m += Modell([Lage([[(484, 682), (500, 680), (500, 685), (484, 687)], [(524, 680), (540, 682), (540, 687), (524, 685)]], SCHWARZ, 1, None, .1), Lage([[(506, 716), (518, 716), (512, 723)]], ROT, 1, None, .1)])
    bild.lege(m, 9)


def frosch(papier=Papier("#d98a35", "#f6e4c4")):
    """Der Springfrosch; schaut nach oben, etwa 230 hoch, Ursprung in der Mitte"""
    m = Modell()
    for s in (-1, 1):
        m += Modell([grat(papier, (s * 96, -98), (s * 10, -24), [(s * 40, -80, 0)], [(s * 60, -34, 0)], 9), Lage([[(s * 96, -98, 0), (s * 66, -88, 0), (s * 84, -66, 5)]], papier, -1, None, .7)])
        m += Modell([Lage([[(s * 10, 40, 0), (s * 112, 28, 0), (s * 60, 66, 12)], [(s * 112, 28, 0), (s * 74, 120, 0), (s * 60, 66, 12)]], papier, 1, None, 1.3), Lage([[(s * 74, 120, 0), (s * 122, 122, 0), (s * 88, 84, 5)]], papier, 1, None, 1.1)])
    m += Modell([Lage([[(0, -120, 0), (-62, -46, 0), (0, -40, 24)], [(0, -120, 0), (62, -46, 0), (0, -40, 24)], [(-62, -46, 0), (-44, 84, 0), (0, -40, 24)], [(62, -46, 0), (44, 84, 0), (0, -40, 24)], [(-44, 84, 0), (44, 84, 0), (0, -40, 24)]], papier, 1, None, 2)])
    m += Modell([Lage([[(-44, 84, 0), (44, 84, 0), (34, 46, 6), (-34, 46, 6)]], papier, -1, None, .9)])
    return m + auge(-24, -66, 8) + auge(24, -66, 8)


def schwalbe(bild):
    """11-tane"""
    r, g = ROT, GELB
    m = Modell()
    for p in ([(440, 860), (560, 1100), (690, 1300), (740, 1530)], [(420, 870), (470, 1080), (520, 1240), (505, 1420)]):
        m += streifen(r, p, 46, 8, 9)
    for von, bis, l, c in ((206, 262, 320, (350, 790)), (28, 84, 330, (380, 830))):
        m += Modell([faecher(g, l, von, bis, 8, 0, 18, .10, c), faecher(ORANGE, l * .62, von + 2, bis - 2, 7, 0, 12, .10, c)])
    m += ding(r, {"a": (206, 740), "b": (270, 690), "c": (330, 640), "d": (326, 706), "e": (440, 880), "f": (350, 850), "u": (250, 800), "m": (320, 764, 24)}, "a b m, b c d, b d m, d e m, e f m, f u m, u a m", hoch=2)
    m += Modell([Lage([[(206, 740, 4), (150, 752, 0), (218, 768, 0)]], g, 1, None, .9)])
    bild.lege(m + auge(262, 730, 9), 9)


def blitz(bild):
    """11-kasu: Gewitter. Blitz aus einem einzigen Streifen, Regen aus Schnur, die Trommel des Donnergotts"""
    z = np.random.default_rng(4)
    for i in range(24):
        x = -200 + i * 56 + z.normal(0, 10)
        y = z.uniform(300, 700)
        bild.faden([(x, y), (x + 300, y + z.uniform(500, 900))], 2.4, "#8f8a96", 2)
    bild.lege(streifen(ROT, [(900, 150), (560, 700), (760, 760), (500, 1130), (690, 1180), (470, 1530)], 130, 30, 20, 2.4), 11)
    for x, y, r, f in ((250, 0, 520, "#3a3742"), (800, -30, 480, "#2d2a34"), (520, -60, 380, "#474350")):
        bild.lege(Modell([faecher(Papier(f), r, 95, 265, 20, 0, 18, .06, (x, y))]), 9)
    bild.lege(vieleck(Papier("#2d2a34"), 190, 16, 10).bei(270, 1200) + vieleck(Papier("#efe2c4"), 146, 16).bei(270, 1200), 9)
    m = Modell()
    for i in range(3):  # Tomoe: Kopf und Schweif aus einem Streifen
        w, f = 120 * i, []
        for j in range(8):
            (a, da), (e, de) = (((w + 11 * k), 46 * (1 - k / 8) ** .8) for k in (j, j + 1))
            ra, re = 62 + 5.5 * j, 62 + 5.5 * (j + 1)
            f.append([(*pol(a, ra - da), 0), (*pol(a, ra + da * .8), 6 if j % 2 else 0), (*pol(e, re + de * .8), 0 if j % 2 else 6), (*pol(e, re - de), 0)])
        f.append([(*pol(w, 62 - 46), 0), (*pol(w - 34, 34), 0), (*pol(w - 38, 76), 5), (*pol(w, 62 + 37), 0)])
        m += Modell([Lage(f, ROT)])
    bild.lege(m.bei(270, 1200), 3)
    for i in range(3):
        bild.lege(streifen(ROT if i % 2 == 0 else ORANGE, [(-20, 1470 + i * 40), (330, 1500 + i * 30), (660, 1462 + i * 44), (1000, 1500 + i * 30)], 44, None, 7), 5)


def phoenix(bild):
    """12-hikari: aus der Grundform des Kranichs, Flügel gefächert, der Schwanz aus Streifen"""
    l, r = Papier("#5d4a97", "#cdbfe6", wellen(34, 2.2), rgb("#8f7cc4")), ROT
    for i, (w, h) in enumerate(((104, 560), (122, 640), (140, 700), (158, 640), (176, 540))):  # Schwanz: lange Federn, jede mit einem Auge
        f = ORANGE if i % 2 else ROT
        c = np.array((560, 600)) + pol(w, 40)
        bild.lege(blatt(f, h, 96, 18, .74).bei(*c, 1, w), 8)
        e = c + pol(w, h * .74)
        bild.lege(Modell([grat(LILA, pol(0, 62), pol(180, 48), [(-30, 0, 0)], [(30, 0, 0)], 9), grat(GELB, pol(0, 34), pol(180, 24), [(-16, 0, 0)], [(16, 0, 0)], 5)]).bei(*e, 1, w), 4)
    bild.lege(Modell([faecher(l, 560, -28, 62, 13, .10, 24, .07, (470, 560))]), 9)
    bild.lege(Modell([faecher(Papier("#7b67b3", "#cdbfe6"), 360, -24, 56, 11, .10, 18, .07, (470, 556))]), 5)
    m = Modell([grat(LILA, (200, 250), (520, 620), [(230, 420, 0), (330, 620, 0)], [(330, 330, 0), (520, 470, 0)], 28, 1, 2)])
    m += ding(LILA, {"a": (330, 590), "b": (520, 440), "c": (700, 540), "d": (540, 720), "m": (520, 570, 40)}, "a b m, b c m, c d m, d a m", hoch=2)
    m += Modell([Lage([[(200, 230, 10), (60, 330, 0), (238, 330, 0)], [(200, 230, 10), (238, 330, 0), (290, 260, 0)]], r, 1, None, 2)])
    m += Modell([Lage([[(60, 330, 0), (122, 287, 6), (140, 330, 0)]], GELB, 1, None, .8)])
    for w, h in ((-34, 120), (-6, 140), (22, 126), (50, 100)):
        m += blatt(r if w % 4 else ORANGE, h, 40, 8, .6).bei(222, 250, 1, w)
    m += Modell([grat(r, (170, 440), (190, 322), [(150, 370, 0)], [(200, 380, 0)], 8, 1, 1.4)])
    bild.lege(m + auge(190, 280, 11), 10)
    # vorderer Flügel
    bild.lege(Modell([faecher(l, 470, 198, 282, 11, .10, 24, .07, (540, 520))]), 11)
    bild.lege(Modell([faecher(Papier("#7b67b3", "#cdbfe6"), 290, 202, 278, 10, .10, 16, .07, (540, 516))]), 5)
