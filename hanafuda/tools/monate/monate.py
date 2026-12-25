"""Wandelt die Figuren der klassischen Karten in Umrisse für den Hintergrund „Zwölf Monate“ um (SCENES.monate in js/prints.js).

    python tools/monate/monate.py

Schreibt backgrounds/monate.json: je Figur [Breite, Höhe, Umriss, {Farbe: Flächen}, Linien], alles als Pfade wie in SVG, die längere
Seite ist SIZE lang. Zuerst steht die Farbe, die am meisten vorkommt; sie füllt den ganzen Umriss. Ausgeschnitten werden sie von
tools/kartendesigns/figuren.py, die Vorlagen sind von Louie Mantia (CC BY-SA 4.0). Braucht numpy, scipy, pillow und playwright.
"""
import json, pathlib, sys
from multiprocessing import Pool
import numpy as np
from scipy import ndimage as nd

HIER = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HIER.parent / "kartendesigns"))
import figuren as F

ZIEL = HIER.parent.parent / "backgrounds" / "monate.json"
SIZE = 560
NAMEN = ["kiefer", "kranich", "pflaume", "grasmuecke", "vorhang", "kirsche", "glyzinie", "kuckuckmond", "iris", "bruecke", "pfingstrose", "falter1",
         "klee", "eber", "gans1", "gans2", "kiku", "schale", "ahorn", "hirsch", "dichter", "frosch", "paulownie"]
KLEIN = {"pflaume": 300, "kirsche": 260, "kiku": 340, "ahorn": 260, "pfingstrose": 420, "glyzinie": 420, "klee": 420, "iris": 420, "paulownie": 420, "gans1": 420, "gans2": 420, "falter1": 340, "frosch": 340}
FARBEN = {**{k: v for k, v in F.FARBEN.items() if k != "blau"}, "ocker": (255, 184, 92)}


def vereinfachen(p, tol):
    """Ramer-Douglas-Peucker"""
    behalten, stapel = np.zeros(len(p), bool), [(0, len(p) - 1)]
    behalten[[0, -1]] = True
    while stapel:
        a, b = stapel.pop()
        if b - a < 2:
            continue
        d, q = p[b] - p[a], p[a + 1:b] - p[a]
        n = np.hypot(*d)
        w = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / n if n > 1e-6 else np.hypot(q[:, 0], q[:, 1])
        i = int(np.argmax(w))
        if w[i] > tol:
            behalten[a + 1 + i] = True
            stapel += [(a, a + 1 + i), (a + 1 + i, b)]
    return p[behalten]


def konturen(g):
    """Linien, an denen g den Wert .5 durchläuft (Marching Squares), jede in sich geschlossen, als Punkte (x, y)"""
    o = g > .5
    quer = {}  # Kante des Gitters → Nachbarkanten auf der Linie
    art = o[:-1, :-1] * 1 + o[:-1, 1:] * 2 + o[1:, 1:] * 4 + o[1:, :-1] * 8
    for y, x in np.argwhere((art > 0) & (art < 15)):
        oben, rechts, unten, links = (0, y, x), (1, y, x + 1), (0, y + 1, x), (1, y, x)
        a = [k for k, (p, q) in ((oben, (o[y, x], o[y, x + 1])), (rechts, (o[y, x + 1], o[y + 1, x + 1])), (unten, (o[y + 1, x], o[y + 1, x + 1])), (links, (o[y, x], o[y + 1, x]))) if p != q]
        for k, l in ([(a[0], a[1])] if len(a) == 2 else [(oben, rechts), (unten, links)] if art[y, x] == 5 else [(oben, links), (unten, rechts)]):
            quer.setdefault(k, []).append(l)
            quer.setdefault(l, []).append(k)
    while quer:
        start = k = next(iter(quer))
        weg = []
        while k in quer:
            weg.append(k)
            weiter = [l for l in quer.pop(k) if l in quer]
            if not weiter:
                break
            k = weiter[0]
        aus = []
        for r, y, x in weg + [start]:
            u, v = g[y, x], g[y + 1, x] if r else g[y, x + 1]
            t = (.5 - u) / (v - u)
            aus.append((x, y + t) if r else (x + t, y))
        yield np.array(aus, float)


def pfad(maske, f, tol=.75, klein=5):
    g = nd.zoom(nd.gaussian_filter(np.pad(maske.astype(float), 12), .55 / f), f, order=1)
    s = (np.array(maske.shape) + 24) / np.array(g.shape)
    aus = []
    for p in konturen(g):
        x, y = p[:, 0], p[:, 1]
        if abs((x[:-1] * y[1:] - x[1:] * y[:-1]).sum()) / 2 < klein:
            continue
        q = np.round(vereinfachen(np.c_[(x * s[1] - 12) * f, (y * s[0] - 12) * f], tol)).astype(int)
        q = q[np.r_[True, (np.diff(q, axis=0) != 0).any(1)]][:-1]
        if len(q) < 3:
            continue
        d = np.diff(q, axis=0)
        aus.append(f"M{q[0][0]} {q[0][1]}l" + " ".join(f"{a} {b}" for a, b in d).replace(" -", "-") + "z")
    return "".join(aus)


def umriss(name):
    im = np.array(F.figur(name)).astype(int)
    rgb, a = im[..., :3], im[..., 3] > 127
    f = KLEIN.get(name, SIZE) / max(a.shape)
    linie = a & (rgb.max(2) < 26)
    namen = list(FARBEN)
    abstand = np.stack([np.abs(rgb - np.array(FARBEN[n])).sum(2) for n in namen])
    art = np.where(a & ~linie, abstand.argmin(0), -1)
    for i in range(len(namen)):  # weiche Kanten der Linien sind keine eigene Farbe
        art[(art == i) & ~nd.binary_opening(art == i, iterations=5)] = -1
    zahl = {n: int((art == i).sum()) for i, n in enumerate(namen)}
    da = [n for n, z in sorted(zahl.items(), key=lambda t: -t[1]) if z > a.sum() * .006]
    flaechen = {da[0]: ""}
    # Linien gehören zur nächsten Farbe, so bleibt unter ihnen kein Spalt
    masken = np.stack([nd.distance_transform_edt(art != namen.index(n)) for n in da])
    naechste = masken.argmin(0)
    for i, n in enumerate(da[1:], 1):
        m = a & (naechste == i) & (masken[i] < 12)
        flaechen[n] = pfad(m, f)
    return [round(a.shape[1] * f), round(a.shape[0] * f), pfad(nd.binary_closing(np.pad(a, 9), iterations=5)[9:-9, 9:-9], f), flaechen, pfad(linie, f)]


if __name__ == "__main__":
    F.rastern()
    with Pool(4) as p:
        alle = dict(zip(NAMEN, p.map(umriss, NAMEN)))
    ZIEL.write_text(json.dumps(alle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for n, u in alle.items():
        print(f"{n:12} {u[0]:4} x {u[1]:4}  {len(json.dumps(u)) / 1024:5.1f} KB  {', '.join(u[3])}")
    print(f"{ZIEL.stat().st_size / 1024:.0f} KB")
