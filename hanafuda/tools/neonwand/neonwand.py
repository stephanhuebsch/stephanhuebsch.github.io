"""Holt die Leuchtröhren des Kartendesigns „Neon“ als Linienzüge für den Hintergrund „Neonwand“ (SCENES.neonwand in js/prints.js).

    python tools/neonwand/neonwand.py

Schreibt backgrounds/neonwand.json: je Figur [Breite, Höhe, [Röhre, …]]. Eine Röhre ist [Enden, x, y, dx, dy, …]; Enden: 1 der Anfang
ist frei, 2 das Ende (dort sitzt eine schwarze Kappe), 3 beide, 0 keins. Gezeichnet werden die Figuren von tools/kartendesigns/neon.py nach
Karten von Louie Mantia (CC BY-SA 4.0), die Schriftzeichen folgen KanjiVG (CC BY-SA 3.0). Braucht dasselbe wie neon.py.
"""
import json, pathlib, sys
import numpy as np

HIER = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HIER.parent / "kartendesigns"))
import neon as N

ZIEL = HIER.parent.parent / "backgrounds" / "neonwand.json"
FIGUREN = {
    "kranich": lambda: N.F("kranich", 560, 34, 70), "phoenix": lambda: N.F("phoenix", 760, 25, 60, False), "hirsch": lambda: N.F("hirsch", 600, 30, 60),
    "schwalbe": lambda: N.F("schwalbe", 620, 24, 60), "falter": lambda: N.F("falter1", 740, 21, 60, False), "kirsche": lambda: N.F("kirsche", 330, 15, 24),
    "ahorn": lambda: N.F("ahorn", 360, 15, 24), "iris": lambda: N.F("iris", 640, 15, 24), "kiku": lambda: N.F("kiku", 520, 15, 24), "kiefer": lambda: N.kiefer_(300),
    "gras": lambda: N.gras(430), "hana": lambda: N.kanji("082b1", 400), "fuda": lambda: N.kanji("0672d", 400),
}


def vereinfachen(p, tol):
    if len(p) < 3:
        return p
    d, q = p[-1] - p[0], p[1:-1] - p[0]
    n = np.hypot(*d)
    w = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / n if n > 2 else np.hypot(q[:, 0], q[:, 1])
    i = int(w.argmax())
    return p[[0, -1]] if w[i] <= tol else np.vstack([vereinfachen(p[:i + 2], tol)[:-1], vereinfachen(p[i + 1:], tol)])


def roehren(l):
    """Verfolgt die Mittellinien. An einer Gabelung läuft die Röhre möglichst gerade weiter, die andere stößt an sie"""
    da = {(int(x), int(y)) for y, x in np.argwhere(l)}
    gerade, schraeg = [(1, 0), (-1, 0), (0, 1), (0, -1)], [(1, 1), (1, -1), (-1, 1), (-1, -1)]

    def nachbarn(p):
        a = [(p[0] + x, p[1] + y) for x, y in gerade if (p[0] + x, p[1] + y) in da]
        # schräg nur, wo es nicht auch über Eck ginge
        return a + [(p[0] + x, p[1] + y) for x, y in schraeg if (p[0] + x, p[1] + y) in da and (p[0] + x, p[1]) not in da and (p[0], p[1] + y) not in da]

    netz = {p: nachbarn(p) for p in da}
    offen = {frozenset((p, q)) for p in da for q in netz[p]}
    enden = [p for p in da if len(netz[p]) == 1]
    aus = []

    def lauf(p, q):
        weg = [p, q]
        offen.discard(frozenset((p, q)))
        while True:
            r = [n for n in netz[weg[-1]] if frozenset((weg[-1], n)) in offen]
            if not r:
                return weg
            v = np.subtract(weg[-1], weg[max(0, len(weg) - 9)])
            n = max(r, key=lambda n: np.dot(np.subtract(n, weg[-1]), v) / np.hypot(*np.subtract(n, weg[-1])))
            offen.discard(frozenset((weg[-1], n)))
            weg.append(n)

    for p in enden + sorted(da):
        for q in netz[p]:
            if frozenset((p, q)) in offen:
                aus.append(lauf(p, q))
    for weg in sorted(aus, key=len, reverse=True):
        if len(weg) < 9:
            continue
        frei = (len(netz[weg[0]]) == 1) + 2 * (len(netz[weg[-1]]) == 1)
        w = np.array(weg, float)
        g = w.copy()
        for _ in range(6):  # die Treppen der Bildpunkte glätten
            g[1:-1] = (g[:-2] + 2 * g[1:-1] + g[2:]) / 4
        yield frei, vereinfachen(g, .8)


if __name__ == "__main__":
    alle = {}
    for name, f in FIGUREN.items():
        l = f()
        ys, xs = np.where(l)
        l = l[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        r = []
        for frei, p in roehren(l):
            q = np.round(p).astype(int)
            r.append([frei, *map(int, q[0]), *map(int, np.diff(q, axis=0).ravel())])
        alle[name] = [l.shape[1], l.shape[0], r]
        print(f"{name:9} {l.shape[1]:4} x {l.shape[0]:4}  {len(r):3} Röhren  {len(json.dumps(r)) / 1024:5.1f} KB")
    ZIEL.write_text(json.dumps(alle, separators=(",", ":")), encoding="utf-8")
    print(f"{ZIEL.stat().st_size / 1024:.0f} KB")
