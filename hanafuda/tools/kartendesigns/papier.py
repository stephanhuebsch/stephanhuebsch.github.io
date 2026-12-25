"""Gefaltetes Papier, für origami.py: Lagen aus Papier mit Knicken, von links oben beleuchtet.

Eine Lage ist ein Stück Papier, das offen daliegt, geteilt in Felder, die an Knicken zusammenstoßen. Jeder Punkt hat eine Höhe (z);
daraus ergibt sich, wie hell ein Feld ist. Eine Lage wirft Schatten auf alles, was unter ihr liegt. Ein Modell ist eine Liste von Lagen,
von unten nach oben. Maße in Hundertsteln der Kartenbreite von 976.

Bogen faltet wirklich: Man nimmt ein Blatt, legt Teile an Linien um, und die Rückseite kommt zum Vorschein.
"""
import functools, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

S = 2  # gezeichnet wird doppelt so groß
B, T = 976 * S, 1600 * S
LICHT = np.array([-.42, -.58, .70]) / np.linalg.norm([-.42, -.58, .70])


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255


@functools.lru_cache(None)
def faser(art="glatt"):
    """Struktur des Papiers, 2048 × 2048, um 0: glatt (Origamipapier) oder washi (lange Kozo-Fasern)"""
    z = np.random.default_rng(7 if art == "glatt" else 8)
    n = 2048
    f = sum(nd.zoom(z.normal(size=(n // k, n // k)), k, order=1, mode="grid-wrap", grid_mode=True)[:n, :n] * g for k, g in ((1, .004), (2, .006), (4, .005), (64, .005), (256, .007)))
    if art == "washi":
        im = Image.new("L", (n, n), 128)
        d = ImageDraw.Draw(im)
        for _ in range(1500):
            x, y, w, l, k = z.uniform(0, n), z.uniform(0, n), z.uniform(0, math.tau), z.uniform(40, 260), z.normal(0, .02)
            p = []
            for _ in range(int(l / 6)):
                p.append((x, y))
                x, y, w = x + 6 * math.cos(w), y + 6 * math.sin(w), w + k + z.normal(0, .05)
            d.line(p, fill=int(128 + z.choice([-1, 1, 1]) * z.uniform(14, 60)), width=int(z.choice([1, 1, 2, 3])))
        f = f * 1.5 + nd.gaussian_filter(np.array(im, float) - 128, .8) / 128 * .13
    return f.astype(np.float32)


class Papier:
    """vorn, hinten: Farben der beiden Seiten; muster(u, v) → Deckung 0…1 für die Farbe druck (wie von rgb()), u und v in Einheiten des Blatts"""

    def __init__(self, vorn, hinten="#f3eee2", muster=None, druck=None, art="glatt"):
        self.vorn, self.hinten, self.muster, self.druck, self.art = rgb(vorn), rgb(hinten), muster, druck, art


def dreh(w):
    w = math.radians(w)
    return np.array([[math.cos(w), -math.sin(w)], [math.sin(w), math.cos(w)]])


class Lage:
    """felder: [[(x, y, z), …], …]; seite: 1 vorn, -1 hinten; uv: 2×3, Punkt → Stelle auf dem Blatt; hoch: Abstand zu dem, was darunter liegt"""

    def __init__(self, felder, papier, seite=1, uv=None, hoch=1.0):
        self.felder = [np.array([tuple(p) + (0,) * (3 - len(p)) for p in f], float) for f in felder]
        self.papier, self.seite, self.hoch = papier, seite, hoch
        self.uv = np.array([[1, 0, 0], [0, 1, 0]], float) if uv is None else uv

    def versetzt(self, m, t, gross):
        neu = Lage([], self.papier, self.seite, None, self.hoch * gross ** .5)
        neu.felder = [np.column_stack([f[:, :2] @ m.T + t, f[:, 2] * gross]) for f in self.felder]
        r = np.linalg.inv(m)
        neu.uv = np.column_stack([self.uv[:, :2] @ r, self.uv[:, 2] - self.uv[:, :2] @ r @ t])
        return neu


class Modell:
    def __init__(self, lagen=()):
        self.lagen = list(lagen)

    def __add__(self, o):
        return Modell(self.lagen + o.lagen)

    def bei(self, x=0, y=0, gross=1.0, drehen=0, spiegeln=False):
        m = dreh(drehen) * gross
        if spiegeln:
            m = m @ np.diag([-1, 1])
        return Modell([l.versetzt(m, np.array([x, y], float), gross) for l in self.lagen])


# ---------- Falten ----------
def _teile(p, a, b):
    """Vieleck an der Geraden a→b teilen: (links davon, rechts davon)"""
    a, b = np.array(a, float), np.array(b, float)
    n = np.array([-(b - a)[1], (b - a)[0]]) / np.hypot(*(b - a))
    s = (p - a) @ n
    links, rechts = [], []
    for i in range(len(p)):
        j = (i + 1) % len(p)
        if s[i] <= 1e-9:
            links.append(p[i])
        if s[i] >= -1e-9:
            rechts.append(p[i])
        if s[i] * s[j] < -1e-12:
            q = p[i] + (p[j] - p[i]) * s[i] / (s[i] - s[j])
            links.append(q)
            rechts.append(q)
    return [np.array(t) if len(t) > 2 and _flaeche(t) > 1e-4 else None for t in (links, rechts)]


def _flaeche(p):
    p = np.array(p)
    return abs(np.dot(p[:, 0], np.roll(p[:, 1], 1)) - np.dot(p[:, 1], np.roll(p[:, 0], 1))) / 2


class Bogen:
    """Ein Blatt; falte(a, b) legt um, was links von a→b liegt (y zeigt nach unten: auf dem Bild also rechts, wenn man nach unten blickt)"""

    def __init__(self, papier, ecken, seite=1):
        self.papier = papier
        self.lagen = [(np.array(ecken, float), np.eye(2, 3), seite)]

    def falte(self, a, b, nach="vorn", oben=None):
        """oben: nur so viele der obersten Lagen"""
        a_, b_ = np.array(a, float), np.array(b, float)
        d = (b_ - a_) / np.hypot(*(b_ - a_))
        r = 2 * np.outer(d, d) - np.eye(2)
        t = a_ - r @ a_
        fest = len(self.lagen) - oben if oben else 0
        bleibt, um = list(self.lagen[:fest]), []
        for p, uv, seite in self.lagen[fest:]:
            links, rechts = _teile(p, a, b)
            if rechts is not None:
                bleibt.append((rechts, uv, seite))
            if links is not None:
                um.append((links @ r.T + t, np.column_stack([uv[:, :2] @ r, uv[:, 2] + uv[:, :2] @ t]), -seite))
        um.reverse()
        self.lagen = bleibt + um if nach == "vorn" else um + bleibt
        return self

    def modell(self, hoch=1.0, wolbung=0.0):
        """wolbung: die oberste Lage hebt sich in der Mitte etwas"""
        aus = []
        for p, uv, seite in self.lagen:
            aus.append(Lage([np.column_stack([p, np.zeros(len(p))])], self.papier, seite, uv, hoch))
        return Modell(aus)


# ---------- Zeichnen ----------
def _maske(felder, x0, y0, w, h, q=2):
    im = Image.new("L", (w * q, h * q))
    d = ImageDraw.Draw(im)
    for f in felder:
        d.polygon([((x * S - x0) * q, (y * S - y0) * q) for x, y in f[:, :2]], fill=255)
    return np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255


class Bild:
    def __init__(self, grund):
        """grund: Papier, auf dem alles liegt"""
        self.z = np.random.default_rng(11)
        f = faser(grund.art)
        self.a = np.ones((T, B, 3), np.float32) * grund.vorn.astype(np.float32)
        yy, xx = np.mgrid[0:T, 0:B].astype(np.float32)
        if grund.muster:
            m = grund.muster(xx / S, yy / S)[..., None]
            self.a = self.a * (1 - m) + grund.druck.astype(np.float32) * m
        licht = 1.035 - .075 * (xx / B * .45 + yy / T * .55)
        self.a *= (licht + np.tile(f, (2, 1))[:T, :B])[..., None]

    def lege(self, modell, hoch=5.0):
        """hoch: So weit liegt das ganze Modell über dem Untergrund"""
        alle = [f for l in modell.lagen for f in l.felder]
        self._schatten(alle, hoch, .34)
        self._schatten(alle, hoch * .28, .30)
        for i, l in enumerate(modell.lagen):
            if i:
                self._schatten(l.felder, 2.2 * l.hoch, .30, innen=alle)
                self._schatten(l.felder, .8 * l.hoch, .22, innen=alle)
            self._lage(l)
        return self

    def _kasten(self, felder, rand):
        p = np.concatenate(felder)[:, :2] * S
        x0, y0 = np.maximum(np.floor(p.min(0) - rand), 0).astype(int)
        x1, y1 = np.ceil(p.max(0) + rand).astype(int)
        x1, y1 = min(int(x1), B), min(int(y1), T)
        return (int(x0), int(y0), x1 - int(x0), y1 - int(y0)) if x1 - x0 > 1 and y1 - y0 > 1 else None

    def _schatten(self, felder, hoch, stark, innen=None):
        weit = hoch * S
        k = self._kasten(felder, weit * 4 + 4)
        if not k:
            return
        x0, y0, w, h = k
        m = _maske([f + np.array([hoch * .62, hoch * .85, 0]) for f in felder], x0, y0, w, h, 1)
        m = nd.gaussian_filter(m, weit * .75)
        if innen is not None:
            m = m * _maske(innen, x0, y0, w, h, 1)
        farbe = np.array([.80, .92, .90], np.float32)  # Schatten sind bläulich, nicht grau
        self.a[y0:y0 + h, x0:x0 + w] *= 1 - m[..., None] * stark * farbe

    def _lage(self, l):
        k = self._kasten(l.felder, 3)
        if not k:
            return
        x0, y0, w, h = k
        ganz = _maske(l.felder, x0, y0, w, h)
        pa = l.papier
        farbe = pa.vorn if l.seite > 0 else pa.hinten
        yy, xx = np.mgrid[y0:y0 + h, x0:x0 + w].astype(np.float32) / S
        blatt = np.ones((h, w, 3), np.float32) * farbe.astype(np.float32)
        if pa.muster and l.seite > 0:
            u, v = (l.uv[i, 0] * xx + l.uv[i, 1] * yy + l.uv[i, 2] for i in (0, 1))
            m = pa.muster(u, v)[..., None]
            blatt = blatt * (1 - m) + pa.druck.astype(np.float32) * m
        hell = np.ones((h, w), np.float32)
        knick = np.zeros((h, w), np.float32)
        for f in l.felder:
            m = _maske([f], x0, y0, w, h) if len(l.felder) > 1 else ganz
            n = self._normale(f)
            s = .56 + .44 * max(0, n @ LICHT) / LICHT[2]
            # Papier liegt nie ganz eben: je Feld ein sanfter Verlauf quer zum Licht, dazu eine kleine Eigenheit
            p = f[:, :2]
            lang = np.ptp(p @ LICHT[:2]) + 1e-6
            lauf = (xx * LICHT[0] + yy * LICHT[1] - (p @ LICHT[:2]).mean()) / lang
            s = s * (1 + self.z.normal(0, .008)) + .085 * lauf
            hell = hell * (1 - m) + s * m
        if len(l.felder) > 1:  # Knicke: abgeriebene Farbe, dort ist das Papier heller
            q = nd.gaussian_filter(np.abs(nd.sobel(hell, 0)) + np.abs(nd.sobel(hell, 1)), .7) * nd.minimum_filter(ganz, 5)
            knick = np.clip(q * 1.6, 0, 1) * .22
        ox, oy = self.z.integers(0, 2048 - 1, 2)
        f = faser(pa.art)
        korn = f[np.ix_((np.arange(h) + oy) % 2048, (np.arange(w) + ox) % 2048)]
        # Schnittkante: Das Papier ist innen weiß; zum Licht hin leuchtet sie, gegenüber liegt sie im Schatten
        gx, gy = nd.gaussian_filter(nd.sobel(ganz, 1), .5), nd.gaussian_filter(nd.sobel(ganz, 0), .5)
        kante = (gx * LICHT[0] + gy * LICHT[1]) * -.25
        blatt = blatt * (hell + korn)[..., None]
        blatt = blatt + (1 - blatt) * (knick + np.clip(kante, 0, 1) * .5)[..., None]
        blatt = blatt * (1 - np.clip(-kante, 0, 1) * .30)[..., None]
        a = ganz[..., None]
        self.a[y0:y0 + h, x0:x0 + w] = self.a[y0:y0 + h, x0:x0 + w] * (1 - a) + blatt * a

    @staticmethod
    def _normale(f):
        q = f - f.mean(0)
        n = np.zeros(3)
        for i in range(len(q)):
            n += np.cross(q[i], q[(i + 1) % len(q)])
        n = n / (np.linalg.norm(n) + 1e-9)
        return n if n[2] >= 0 else -n

    def faden(self, p, dick=3.0, farbe="#6d5640", hoch=2.0):
        """Papierschnur: ein Streifen Washi, zusammengedreht"""
        p = np.array(p, float)
        k = self._kasten([p], dick * S * 2 + hoch * S * 4)
        if not k:
            return self
        x0, y0, w, h = k

        def strich(d, dx=0, dy=0):
            im = Image.new("L", (w * 2, h * 2))
            z = ImageDraw.Draw(im)
            q = [(((x + dx) * S - x0) * 2, ((y + dy) * S - y0) * 2) for x, y in p[:, :2]]
            z.line(q, fill=255, width=max(1, round(d * S * 2)), joint="curve")
            r = d * S
            for x, y in (q[0], q[-1]):
                z.ellipse((x - r, y - r, x + r, y + r), fill=255)
            return np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255
        feld = self.a[y0:y0 + h, x0:x0 + w]
        feld *= 1 - nd.gaussian_filter(strich(dick, hoch * .6, hoch * .85), hoch * S * .6)[..., None] * .38
        m, licht = strich(dick), strich(dick * .45, -dick * .18, -dick * .2)
        lang = np.arange(h)[:, None] * .9 + np.arange(w)[None] * .55
        dreh_ = .06 * np.sin(lang / S * 1.1)
        c = rgb(farbe).astype(np.float32) * (.82 + nd.gaussian_filter(licht, 1.2 * S * .5) * .42 + dreh_)[..., None]
        feld[:] = feld * (1 - m[..., None]) + c * m[..., None]
        return self

    def rahmen(self, papier, breit=30):
        """Passepartout: liegt auf allem und wirft Schatten nach innen"""
        b, w, h = breit, 976, 1600
        felder = [np.array(f, float) for f in ([(0, 0, 0), (w, 0, 0), (w, b, 0), (0, b, 0)], [(0, h - b, 0), (w, h - b, 0), (w, h, 0), (0, h, 0)], [(0, 0, 0), (b, 0, 0), (b, h, 0), (0, h, 0)], [(w - b, 0, 0), (w, 0, 0), (w, h, 0), (w - b, h, 0)])]
        self._schatten(felder, 9, .34)
        self._schatten(felder, 2.5, .34)
        l = Lage([], papier)
        l.felder = felder
        k = np.ones((T, B), np.float32)
        k[b * S:-b * S, b * S:-b * S] = 0
        blatt = papier.vorn.astype(np.float32) * (1 + np.tile(faser(papier.art), (2, 1))[:T, :B] * 1.6)[..., None]
        kante = np.zeros((T, B), np.float32)
        kante[-b * S:-b * S + 3, b * S:-b * S] = .28
        kante[b * S:-b * S, -b * S:-b * S + 3] = .20
        blatt = blatt + (1 - blatt) * kante[..., None]
        self.a = self.a * (1 - k[..., None]) + blatt * k[..., None]
        return self

    def fertig(self):
        return Image.fromarray((self.a.clip(0, 1) * 255).astype(np.uint8)).resize((976, 1600), Image.LANCZOS)
