"""Werkzeug für ukiyoe.py: Ausschnitte aus Scans alter Drucke, Schrift und Siegel tilgen, Papierton angleichen, Figuren umsetzen, Bänder, Rahmen.

Braucht numpy, scipy und pillow; Real-ESRGAN (realesrgan-ncnn-vulkan) nur, wo ein Scan zu klein ist.
"""
import fcntl, hashlib, os, pathlib, subprocess
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

Q = pathlib.Path(os.environ.get("UKIYOE", "."))       # die Scans, je <Nummer>.jpg
ESR = pathlib.Path(os.environ.get("ESRGAN", ""))      # Ordner mit realesrgan-ncnn-vulkan; ohne ihn entsteht nur ein Entwurf
AKADA = pathlib.Path(__file__).resolve().parent.parent.parent / "vendor/cards-holzschnitt"
TEIL = {"vorhang": ("110739", (.16, .03, .51, .47)), "hirsch": ("103330", (.76, 0, 1, 1)), "schale": ("m63359", (.6, .03, .99, .37))}
W, H, RAND = 1098, 1800, 46
IW, IH = W - 2 * RAND, H - 2 * RAND
PAPIER = np.array([240, 227, 198.])
Image.MAX_IMAGE_PIXELS = None


def lade(n):
    if n[0] == "a": return Image.open(AKADA / f"{n[1:]}-tanzaku.webp").convert("RGB")
    if n in TEIL:
        im = lade(TEIL[n][0]); return im.crop([int(v * g) for v, g in zip(TEIL[n][1], im.size * 2)])
    return Image.open(Q / f"{n}.jpg").convert("RGB")



def feld(im): return np.asarray(im, dtype=np.float32)
def bild(a): return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def hell(a): return a @ np.array([.3, .59, .11], np.float32)


def flaeche(gr, poly, weich=0):
    m = Image.new("L", gr, 0); ImageDraw.Draw(m).polygon([tuple(p) for p in poly], fill=255)
    m = feld(m) / 255
    return nd.gaussian_filter(m, weich) if weich else m


def grund(a, prozent=50, fenster=25):
    """Farbe des Grunds an jeder Stelle, ohne Linien und Blätter"""
    aus = np.zeros_like(a)
    for k in range(3):
        g = nd.percentile_filter(nd.zoom(a[..., k], .25, order=1), prozent, fenster); g = nd.zoom(g, (a.shape[0] / g.shape[0], a.shape[1] / g.shape[1]), order=1); aus[..., k] = g[:a.shape[0], :a.shape[1]]
    return aus


def fuelle(a, m):
    """Lücken m aus der Umgebung füllen: weicher Verlauf aus dem freien Grund daneben, darauf dessen Körnung"""
    m = m.astype(np.float32); frei = m < .5
    innen = np.array([np.median(a[..., k][frei]) for k in range(3)], np.float32); b = np.where(frei[..., None], a, innen)
    glatt = nd.gaussian_filter(b, (1.5, 1.5, 0)); fern = np.abs(glatt - grund(b)).max(-1); frei &= ~nd.binary_dilation(fern > 20, iterations=3)
    fr = frei.astype(np.float32); tief = np.broadcast_to(innen, a.shape).copy()
    for f in (260, 120, 60, 30, 14):
        kl = max(1, f // 12); g = nd.gaussian_filter(fr[::kl, ::kl], f / kl); n = np.dstack([nd.gaussian_filter((a[..., k] * fr)[::kl, ::kl], f / kl) for k in range(3)]) / np.maximum(g, 1e-4)[..., None]
        z = (a.shape[0] / g.shape[0], a.shape[1] / g.shape[1]); g = nd.zoom(g, z, order=1)[..., None]; n = np.dstack([nd.zoom(n[..., k], z, order=1) for k in range(3)])
        w = np.clip((g - .02) / .25, 0, 1); w = w * w * (3 - 2 * w); tief = tief * (1 - w) + n * w
    g = np.maximum(nd.gaussian_filter(fr, 3), 1e-3)[..., None]; korn = (a - np.dstack([nd.gaussian_filter(a[..., k] * fr, 3) for k in range(3)]) / g).clip(-16, 16) * fr[..., None]
    gut = nd.binary_erosion(frei, iterations=4); aus = np.zeros_like(a); fehlt = np.ones(m.shape, bool); z = np.random.default_rng(3)
    for _ in range(60):
        dx, dy = int(z.integers(-a.shape[1], a.shape[1])), int(z.integers(-60, 60)); ok = np.roll(gut, (dy, dx), (0, 1)) & fehlt
        aus[ok] = np.roll(korn, (dy, dx), (0, 1))[ok]; fehlt &= ~ok
    w = np.maximum(nd.gaussian_filter(m, 2), m)[..., None]
    return a * (1 - w) + (tief + aus) * w


def tilge(a, kaesten):
    """Kästen in Bruchteilen: (x0, y0, x1, y1[, schwelle]); schwelle 0 füllt den ganzen Kasten"""
    h, w = a.shape[:2]
    for x0, y0, x1, y1, *t in kaesten:
        if t == ["zeile"]:  # für waagrecht gewischte Verläufe: jede Zeile von links nach rechts überblenden, Körnung von nebenan
            X0, Y0, X1, Y1 = int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h); b = 24
            li, re_ = (nd.gaussian_filter1d(np.median(a[Y0:Y1, u], axis=1), 2, axis=0)[:, None] for u in (slice(X0 - b, X0), slice(X1, X1 + b)))
            v = np.linspace(0, 1, X1 - X0)[None, :, None]; k = a[Y0:Y1, X1:X1 + 60]; k = np.concatenate([k, k[:, ::-1]], 1); k = k - np.median(k, axis=1, keepdims=True)
            a[Y0:Y1, X0:X1] = li * (1 - v) + re_ * v + np.tile(k, (1, (X1 - X0) // k.shape[1] + 1, 1))[:, :X1 - X0].clip(-14, 14); continue
        p = 140; X0, Y0, X1, Y1 = int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)
        ax, ay, bx, by = max(0, X0 - p), max(0, Y0 - p), min(w, X1 + p), min(h, Y1 + p)
        s = a[ay:by, ax:bx].copy(); innen = np.zeros(s.shape[:2], np.float32); innen[Y0 - ay:Y1 - ay, X0 - ax:X1 - ax] = 1
        t = t[0] if t else 16
        if t:
            m = (grund(s, 75) - nd.gaussian_filter(s, (.7, .7, 0))).max(-1) > t
            m = nd.binary_dilation(m, iterations=4) & (innen > 0)
        else: m = innen > 0
        a[ay:by, ax:bx] = fuelle(s, m.astype(np.float32))
    return a


def groesser(im, breite):
    """Reicht die Auflösung nicht, mit Real-ESRGAN vergrößern; in den Flächen bleibt das Original"""
    f = breite / im.width; hoehe = round(im.height * f)
    glatt = im.resize((breite, hoehe), Image.LANCZOS)
    if f < 1.6 or not ESR.name: return glatt
    d = pathlib.Path(os.environ.get("TMPDIR", "/tmp")) / "ukiyoe-gross"; d.mkdir(exist_ok=True)
    n = hashlib.sha1(im.tobytes()).hexdigest()[:16]; ein, aus = d / f"{n}-ein.png", d / f"{n}.png"
    with open(d / "sperre", "w") as sperre:  # eine nach der anderen, sonst stehen sich die Aufträge auf der Grafikkarte im Weg
        fcntl.flock(sperre, fcntl.LOCK_EX)
        if not aus.exists():
            im.save(ein); neu = aus.with_name(f"{n}-neu.png")
            subprocess.run(["./realesrgan-ncnn-vulkan", "-g", "0", "-n", "realesrgan-x4plus", "-s", "4", "-i", str(ein.resolve()), "-o", str(neu.resolve())], cwd=ESR, capture_output=True, check=True); neu.rename(aus)
    e = feld(Image.open(aus).convert("RGB").resize((breite, hoehe), Image.LANCZOS)); g = feld(glatt)
    kante = nd.gaussian_filter(nd.gaussian_gradient_magnitude(hell(e), 1.2), 3); w = np.clip((kante - 1.5) / 5, .35, 1)[..., None]
    return bild(e * w + g * (1 - w))


def papierton(a, anteil=88):
    l = hell(a); s = np.percentile(l, anteil); m = (l > s - 7) & (l < s + 7)
    return np.median(a[m], axis=0)


def blattrand(im):
    a = feld(im.resize((400, round(400 * im.height / im.width)))); return np.median(np.r_[a[3:7].reshape(-1, 3), a[-7:-3].reshape(-1, 3), a[:, 3:7].reshape(-1, 3), a[:, -7:-3].reshape(-1, 3)], axis=0)


def stimme(a, papier=None, satt=1.15, tief=6, staerke=.9):
    """gemeinsamer Papierton, gleiche Tiefe der schwarzen Linien, Farben etwas auffrischen"""
    p = papierton(a) if papier is None else np.array(papier, float)
    a = a * (1 + (PAPIER / p - 1) * staerke)
    s = np.percentile(hell(a), .7); f = np.clip((PAPIER.mean() - 24) / (PAPIER.mean() - s), 1, 1.5); a = PAPIER - (PAPIER - a) * (1 + (f - 1) * tief / 10)
    l = hell(a)[..., None]
    return np.clip(l + (a - l) * satt, 0, 255)


def violett(a, l0=95, l1=205):
    """Verblasstes Violett (auf alten Drucken heute braun) wieder violett"""
    l = hell(a); d = a[..., 0] - a[..., 2]; w = np.clip((l - l0 + 15) / 15, 0, 1) * np.clip((l1 - l) / 14, 0, 1) * np.clip((d - 14) / 18, 0, 1); w = nd.gaussian_filter(w, 1)[..., None] * .8
    return a * (1 - w) + np.clip(l[..., None] * (1.03, .92, 1.22), 0, 255) * w


def schnitt(n, x, y, w, weg=(), spiegeln=False, oben=0, papier=None, lila=False, **kw):
    """Ausschnitt in Bildgröße; x, y, w in Bruchteilen des Blatts, die Höhe ergibt sich"""
    im = lade(n); papier = blattrand(im) if papier == "rand" else papier
    if weg: im = bild(tilge(feld(im).copy(), weg))
    if oben:  # Blatt nach oben mit seinem eigenen Papier verlängern
        a = feld(im); o = round(oben * im.height); st = round(.02 * im.height); a = np.concatenate([np.repeat(a[st:st + 1], o, 0), a[st:]]); m = np.zeros(a.shape[:2]); m[:o] = 1
        a[:o + 500] = fuelle(a[:o + 500], m[:o + 500]); im = bild(a)
    h = w * im.width / im.height * IH / IW
    assert x >= 0 and y >= 0 and x + w <= 1.001 and y + h <= 1.001, (n, x + w, y + h)
    im = groesser(im.crop((round(x * im.width), round(y * im.height), round((x + w) * im.width), round((y + h) * im.height))), IW).resize((IW, IH), Image.LANCZOS)
    if spiegeln: im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    a = stimme(feld(im), papier, **kw)
    if lila:  # erst unterhalb von lila, darüber liegt der Himmel
        o = round(lila * IH); a[o:] = violett(a)[o:]
    return a


def figur(n, kasten, breite, poly=None, schluessel=(18, 60), papier=None, spiegeln=False, drehen=0, satt=1.15, voll=False, weg=(), nurfarbe=None, dunkel=None, gruen=None, lokal=None, tief=6, lila=False):
    """Figur frei auf RGBA: Abstand zum Papierton ergibt die Deckung; voll: Papier innerhalb der Umrisse bleibt"""
    im = lade(n)
    if weg: im = bild(tilge(feld(im).copy(), weg))
    x0, y0, x1, y1 = kasten; im = im.crop((round(x0 * im.width), round(y0 * im.height), round(x1 * im.width), round(y1 * im.height)))
    im = groesser(im, breite); a = feld(im); p = papierton(a) if papier is None else np.array(papier, float)
    d = np.sqrt((((a - p) * (1, 1, 1.0)) ** 2).sum(-1)); al = np.clip((d - schluessel[0]) / (schluessel[1] - schluessel[0]), 0, 1)
    if nurfarbe:
        c = a.max(-1) - a.min(-1); al = np.clip((c - nurfarbe[0]) / (nurfarbe[1] - nurfarbe[0]), 0, 1)
    if dunkel: al = np.clip((dunkel[1] - hell(a)) / (dunkel[1] - dunkel[0]), 0, 1)
    if gruen:  # grüne Blätter vor Blau, mit ihren Umrisslinien
        g = nd.gaussian_filter(a, (1, 1, 0)); k = np.clip((g[..., 1] - np.maximum(g[..., 2], g[..., 0] - 12) - gruen[0]) / (gruen[1] - gruen[0]), 0, 1) > .5; k = nd.binary_opening(nd.binary_closing(k, iterations=5), iterations=5); al = np.clip(nd.gaussian_filter(nd.binary_dilation(k, iterations=2).astype(np.float32), 1.2) * 1.3, 0, 1)
    if lokal:
        t = nd.zoom(nd.median_filter(nd.zoom(hell(a), .1, order=1), 21), 10, order=1); t = np.pad(t, [(0, max(0, a.shape[i] - t.shape[i])) for i in (0, 1)], mode="edge")[:a.shape[0], :a.shape[1]]; d = np.abs(hell(a) - t); al = np.clip((d - lokal[0]) / (lokal[1] - lokal[0]), 0, 1)
    if voll:
        zu = nd.binary_closing(np.pad(al > .4, 30), iterations=voll)[30:-30, 30:-30]; lab, k = nd.label(~zu); r = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])
        in_ = ~np.isin(lab, r[r > 0]); in_ = nd.binary_opening(in_, iterations=2); lab, k = nd.label(in_)
        if k > 1: in_ = lab == 1 + np.argmax(nd.sum(in_, lab, range(1, k + 1)))
        al = np.maximum(nd.gaussian_filter(in_.astype(np.float32), .8), al * nd.binary_dilation(in_, iterations=14))
    if poly: al = al * flaeche(im.size, [(px * im.width, py * im.height) for px, py in poly], 1.5)
    f = stimme(a, p, satt, tief); f = violett(f) if lila else f
    r = Image.fromarray(np.dstack([np.clip(f, 0, 255), al * 255]).astype(np.uint8), "RGBA")
    if spiegeln: r = r.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return r.rotate(drehen, Image.BICUBIC, expand=True) if drehen else r


def auf(a, f, x, y, mal=False):
    """Figur drucken, x und y = linke obere Ecke; mal: durchscheinend wie eine Druckfarbe"""
    b = Image.new("RGBA", (a.shape[1], a.shape[0])); b.paste(f, (round(x), round(y))); b = feld(b); al = b[..., 3:] / 255
    neu = a * b[..., :3] / PAPIER if mal else b[..., :3]
    return a * (1 - al) + neu * al


BAND = {  # Umriss des Bands auf den Karten der Werkstatt Akada
 "gedicht": ("a01", [(.145, .155), (.455, .142), (.45, .25), (.475, .36), (.545, .52), (.66, .665), (.815, .775), (.47, .785), (.37, .69), (.255, .55), (.19, .42), (.155, .28)]),
 "yoshino": ("a03", [(.36, .21), (.635, .21), (.625, .36), (.60, .50), (.55, .64), (.43, .832), (.115, .83), (.225, .70), (.30, .55), (.345, .38)]),
 "rot": ("a04", [(.195, .222), (.482, .2), (.50, .28), (.55, .405), (.65, .55), (.765, .65), (.90, .747), (.587, .806), (.44, .705), (.325, .59), (.248, .465), (.21, .34)]),
 "rot2": ("a11", [(.19, .165), (.48, .152), (.505, .3), (.55, .43), (.65, .6), (.80, .738), (.465, .742), (.36, .6), (.265, .44), (.21, .3)]),
 "blau": ("a10", [(.175, .218), (.462, .206), (.475, .34), (.53, .5), (.64, .65), (.80, .782), (.45, .802), (.34, .665), (.235, .51), (.185, .36)]),
 "blau2": ("a06", [(.372, .277), (.642, .272), (.637, .42), (.60, .56), (.525, .69), (.405, .83), (.10, .797), (.235, .68), (.33, .52), (.372, .4)]),
}


def band(a, art, x, y, hoehe, drehen=0):
    """Schriftband auflegen: echter Druck der Werkstatt Akada, Farbe an die Drucke angeglichen, feine Umrisslinie"""
    n, poly = BAND[art]; im = lade(n); w, h = im.size
    P = np.array(poly) * (w, h); gross = 4
    t = np.linspace(0, 1, 400, endpoint=False); m = flaeche((w, h), P); b = feld(im).copy()
    l = hell(b)
    if art.startswith("blau"):
        s = np.clip((b - b[m > .5].mean(0)) @ np.array([.3, .4, .3]), -25, 22)[..., None]; f = np.array([38, 62, 112.]) + s * 1.1
    else:
        f = np.array([188, 62, 44.]) * np.clip(l / np.median(l[m > .5]), .35, 1.25)[..., None] ** 1.15
    m = nd.gaussian_filter(m, 1.6); m = np.clip((m - .5) * 2.2 + .5, 0, 1)
    innen = nd.gaussian_filter(nd.binary_erosion(m > .5, iterations=6).astype(np.float32), 1.0)[..., None]
    f = f * innen + np.array([44, 36, 34.]) * (1 - innen)
    r = Image.fromarray(np.dstack([np.clip(f, 0, 255), m * 255]).astype(np.uint8), "RGBA")
    x0, y0, x1, y1 = P[:, 0].min() - 8, P[:, 1].min() - 8, P[:, 0].max() + 8, P[:, 1].max() + 8
    r = r.crop(tuple(int(v) for v in (x0, y0, x1, y1))); z = hoehe / r.height
    r = r.resize((round(r.width * z), round(hoehe)), Image.LANCZOS)
    if drehen: r = r.rotate(drehen, Image.BICUBIC, expand=True)
    return auf(a, r, x, y)


def rahmen(a, saat):
    """Papierrand, schwarze Linie mit eingezogenen Ecken wie bei Hiroshiges Hochformaten"""
    z = np.random.default_rng(saat); S = 3; r = 34
    m = Image.new("L", (IW * S, IH * S), 255); d = ImageDraw.Draw(m)
    for x in (0, IW * S):
        for y in (0, IH * S): d.ellipse((x - r * S, y - r * S, x + r * S, y + r * S), fill=0)
    m = np.pad(feld(m.resize((IW, IH), Image.LANCZOS)) / 255, RAND)
    zittern = nd.gaussian_filter(z.normal(size=m.shape), 7); zittern /= zittern.std()
    dist = nd.distance_transform_edt(m > .5) - nd.distance_transform_edt(m <= .5) + zittern * .45
    innen = np.clip(dist + .5, 0, 1)[..., None]; linie = np.clip(6.5 - np.abs(dist - 4) * 2, 0, 1)[..., None] * (.9 - .12 * np.clip(zittern, 0, 1))[..., None]
    korn = nd.gaussian_filter(z.normal(size=m.shape), (.8, 2.2)); wolke = nd.gaussian_filter(z.normal(size=m.shape), 40)
    pap = PAPIER + (korn / korn.std() * 2.2 + wolke / wolke.std() * 1.8)[..., None]
    g = np.pad(a, ((RAND, RAND), (RAND, RAND), (0, 0)), mode="edge")
    k = pap * (1 - innen) + g * innen
    return bild(k * (1 - linie) + np.array([40, 33, 31.]) * linie)
