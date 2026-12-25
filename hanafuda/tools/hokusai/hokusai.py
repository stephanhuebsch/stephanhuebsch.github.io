"""Zerlegt „Die große Welle vor Kanagawa“ von Katsushika Hokusai in ihre Druckplatten, für den Hintergrund „Große Welle“ (SCENES.hokusai in js/prints.js).

    python tools/hokusai/hokusai.py DP130155.jpg

Vorlage ist der Scan des Abzugs JP1847 im Metropolitan Museum of Art, CC0: https://images.metmuseum.org/CRDImages/as/original/DP130155.jpg
Schreibt backgrounds/hokusai.json: Breite, Höhe und je Farbe einen Pfad wie in SVG. Den Himmel samt Wolken druckt js/prints.js selbst; Titel und Signatur
bleiben weg. Dauert etwa eine Minute. Braucht numpy, scipy, pillow und potracer. Alle Orte stehen in den Maßen des Bilds bei 1500 Breite.
"""
import json, pathlib, sys
from multiprocessing import Pool
import numpy as np
import potrace
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ZIEL = pathlib.Path(__file__).resolve().parents[2] / "backgrounds" / "hokusai.json"
SIZE = 3000

# Wo sicher Meer (auch Boote und Fuji) und wo sicher Himmel ist, als Linienzüge. Die Grenze dazwischen sucht sich den Weg entlang der gedruckten Linien,
# auch dort, wo sie am Schaum offen sind
MEER = [[(5,400),(40,395),(100,375),(200,290),(300,185),(420,118),(540,97),(600,106),(640,122),(690,155),(725,162),(737,168),(741,180)],
[(690,190),(712,194)],[(700,205),(725,204),(741,208),(750,215),(752,223)],[(728,208),(727,222),(727,232),(718,239)],[(700,243),(735,248),(790,250),(805,262),(828,262),(842,266),(846,277)],
[(730,260),(780,300),(812,304),(840,297),(860,297),(864,306)],[(815,306),(845,312),(868,318),(880,328),(885,340)],[(845,312),(844,326)],[(835,335),(837,365),(852,376),(866,387),(870,402)],[(838,375),(845,384),(843,400),(836,408)],
[(815,340),(815,385),(812,400),(812,416),(818,430),(816,438),(808,441)],[(815,414),(832,420),(842,427),(845,439)],[(810,416),(800,420),(788,426)],[(800,390),(780,385),(781,393),(775,397)],[(780,340),(775,380)],
[(766,340),(766,362),(763,374),(757,381)],[(750,345),(730,362),(734,376),(738,392),(733,403)],[(730,365),(708,368),(709,380),(703,388),(696,392)],[(715,340),(700,352),(697,360),(685,365)],[(680,330),(660,335),(658,346),(650,356)],
[(560,200),(560,400),(580,500),(640,640),(690,680)],[(500,600),(600,640),(690,688),(714,688),(760,740),(800,770),(860,790),(1000,800),(1200,790)],[(810,745),(860,750),(890,765)],
[(832,700),(870,722),(920,742)],[(930,745),(1060,742),(1150,705),(1250,650),(1310,590),(1342,562),(1358,540)],[(1355,535),(1362,530)],
[(895,712),(925,690),(950,658),(980,690),(1010,712),(1035,724)],[(925,690),(950,725)],[(1000,775),(1150,742),(1300,662),(1380,545),(1430,470),(1490,415)],
[(1092,712),(1099,710)],[(1111,705),(1112,703)],[(1137,696),(1140,694)],[(1205,665),(1290,585)],[(1224,625),(1227,623)],[(1242,612),(1244,611)],[(1259,600),(1261,599)],[(1275,590),(1278,589)],[(835,735),(837,734)],[(0,372),(60,376),(100,378)],[(0,360),(20,366)]]
HIMMEL = [[(10,20),(1490,20),(1490,385),(1350,500),(1290,560),(1190,640),(1080,690),(1050,700),(1000,690),(960,640),(890,690),(850,695),(780,720),(710,670),(660,600),(615,500),(610,400),(640,365),(665,360),(675,378),(685,400),(740,412),(755,395),(768,400),(772,430),(795,436),(800,448),(850,448),(880,410),(880,360),(895,340),(890,300),(860,270),(840,245),(780,235),(760,205),(750,160),(700,140),(650,105),(560,75),(420,95),(280,185),(150,325),(60,345),(5,335),(10,20)],
[(738,218),(738,230),(745,235)],[(719,223),(719,230)],[(735,177),(730,180),(728,175)],[(840,282),(850,288),(812,283)],[(857,307),(859,309)],[(855,335),(865,330)],[(855,400),(850,396)],[(828,400),(832,403)],[(828,433),(835,440)],[(790,400),(790,412)],[(750,365),(748,375)],[(715,388),(718,400)],[(800,432),(803,434)],[(690,350),(675,350)],[(836,725),(845,718)],[(1309,560),(1313,556)],[(262,190),(272,184)],[(746,240),(752,238)],[(1346,535),(1350,530)],[(292,190),(297,184),(301,180),(304,179)]]


def farbwerte(im):
    """Helligkeit und Farbe in CIELAB"""
    g = nd.gaussian_filter(np.asarray(im).astype(np.float32), (1.3, 1.3, 0)) / 255
    g = np.where(g > .04045, ((g + .055) / 1.055) ** 2.4, g / 12.92)
    M = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]])
    x = g @ M.T / np.array([.9505, 1, 1.089])
    t = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return [v.astype(np.float32) for v in (116 * t[..., 1] - 16, 500 * (t[..., 0] - t[..., 1]), 200 * (t[..., 1] - t[..., 2]))]


def umriss(L):
    h, w = L.shape
    f = w / 1500
    s = L.copy()
    s[int(60 * f):int(325 * f), :int(145 * f)] = 90  # Titel und Signatur
    s = s[::2, ::2]
    kosten = np.clip((95 - nd.gaussian_filter(s, .7)) * 600, 0, 65535)
    kosten = np.clip(kosten + nd.gaussian_gradient_magnitude(s, 1) * 500, 0, 65535).astype(np.uint16)
    m = Image.new("L", (s.shape[1], s.shape[0]))
    d = ImageDraw.Draw(m)
    for wert, linien in ((2, HIMMEL), (1, MEER)):
        for p in linien:
            d.line([(x * f / 2, y * f / 2) for x, y in p], fill=wert, width=2)
    meer = nd.watershed_ift(kosten, np.asarray(m).astype(np.int16), structure=np.ones((3, 3))) == 1
    return nd.gaussian_filter(np.asarray(Image.fromarray((meer * 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)).astype(np.float32), 2.2) > 127


def platten(L, A, B, meer):
    h, w = L.shape
    f = w / 1500
    box = lambda x0, y0, x1, y1: np.s_[int(y0*f):int(y1*f), int(x0*f):int(x1*f)]
    op = lambda m, r: auf(nieder(m, r), r)
    nieder = lambda m, r: nd.distance_transform_edt(m) > r
    auf = lambda m, r: nd.distance_transform_edt(~m) <= r
    def gross(m, n):
        l, k = nd.label(m, np.ones((3, 3))); s = np.bincount(l.ravel()); s[0] = 0; return (s >= n)[l]
    def loecher(m, n): return ~gross(~m, n)
    nah = auf(meer, 9)
    geruest = np.zeros_like(meer); geruest[box(1285, 525, 1370, 590)] = True
    blau = B < -9
    kern = op((L > 37) & (L < 62) & (B < -20), 3.2)
    mittel = auf(kern, 2.6) & (L > 36) & (L < 66) & (B < -14)
    mittel[box(55, 865, 92, 1008)] = False
    dunkel = (L < 63) & (~mittel) & ((B < 4) | (L < 45)) & (nah | geruest)
    braun = op((L > 38) & (L < 66) & (B > -4) & meer, 2.5) & ~blau  # Schatten im Boot
    # Farben ohne die Linien geglättet: So bleibt vom Korn des Papiers nichts übrig
    frei = (~auf(dunkel | mittel, 2) & meer).astype(np.float32); gw = nd.gaussian_filter(frei, 4.5)+1e-4; gl = lambda v: nd.gaussian_filter(v*frei, 4.5)/gw
    Ls, As, Bs = gl(L), gl(A), gl(B)
    im = np.zeros_like(meer); im[box(880, 725, 1085, 775)] = True
    braun = auf(braun, 2) & im & (L < 66) & (L > 36); 
    fein = (L < 44); dunkel &= ~(braun & ~fein)
    dunkel[box(534, 668, 556, 688)] = False
    dunkel |= geruest & ~meer & (L-nd.gaussian_filter(L, 14) < -7)
    dunkel = loecher(gross(dunkel, 26), 10)
    erlaubt = np.zeros_like(meer)
    for b in (box(828, 695, 1090, 775), box(1080, 520, 1370, 745), box(610, 765, 1130, 970), box(40, 475, 370, 740)): erlaubt[b] = True
    links = np.zeros_like(meer); links[box(40, 475, 370, 745)] = True; unten = np.zeros_like(meer); unten[box(610, 765, 1130, 970)] = True
    def flaeche(*ps):
        q = Image.new('L', (w, h)); d = ImageDraw.Draw(q)
        for p, v in ps: d.polygon([(x*f, y*f) for x, y in p], fill=v)
        return np.asarray(q) > 0
    kahn = flaeche(([(44, 478), (113, 571), (100, 560), (84, 557), (75, 559), (66, 540), (45, 500)], 1), ([(112, 583), (120, 580), (143, 600), (138, 606), (122, 605)], 1), ([(160, 615), (180, 630), (245, 655), (305, 668), (365, 680), (345, 682), (330, 695), (320, 690), (305, 687), (285, 697), (275, 710), (298, 725), (262, 738), (252, 735), (205, 732), (190, 728), (160, 700), (140, 675), (150, 660), (145, 640), (155, 625)], 1), ([(232, 668), (255, 658), (310, 672), (255, 702), (215, 685)], 0))
    boot = op(((Bs > 19) & (As > 1.5) | (links & (Bs > 15.5) & (As > -.6))) & erlaubt & meer & ~dunkel & ~mittel, 2.5) & ~unten; boot = auf(boot, 3) & erlaubt & meer & ~dunkel & ~mittel
    boot = (boot & ~links) | (kahn & ~dunkel & ~mittel)
    rosa = op((As > 5.5) & (Bs > 8) & unten & meer & ~dunkel & ~mittel, 3); rosa = auf(rosa, 3) & unten & meer & ~dunkel
    hell = op((Bs < 6.8) & (As < -2) & (Ls < 93) & meer & ~dunkel & ~mittel, 3.5)
    hell &= ~kahn
    hell = gross(auf(hell, 3) & meer & ~dunkel & ~mittel & ~boot & ~rosa, 120); hell = loecher(hell | dunkel | mittel, 150) & ~dunkel & ~mittel & meer
    haut = np.zeros_like(meer)
    for b in (box(1085, 585, 1300, 720), box(1035, 865, 1210, 930), box(295, 680, 350, 715)): haut[b] = True
    koepfe = op((As > 2.6) & (Bs < 21) & haut & meer & ~dunkel & ~mittel, 2); koepfe = auf(koepfe, 3) & haut & meer & ~dunkel & ~mittel; boot &= ~koepfe
    # unter den dunklen Linien laufen die Farben ein Stück weiter, damit kein Spalt bleibt
    unter = lambda m, r = 3.2: m | (auf(m, r) & dunkel)
    base = op(meer & ~dunkel, 3.2) | (dunkel & auf(op(meer & ~dunkel, 3.2) | nieder(meer, 6), 7) & (meer | nah))
    base = (base | nieder(meer, 5)) & (meer | dunkel); base = loecher(gross(base, 60), 60) & (meer | dunkel)
    g = nd.gaussian_filter(L, 16); gischt = op((L-g > 7) & ~auf(meer, 10), 1.6); y = np.arange(h)[:, None]; gischt &= (y > 525*f) & (y < 720*f); x = np.arange(w)[None, :]; gischt &= (x > 600*f) & (x < 1040*f); gischt = gross(auf(gischt, 1.2), 18)
    return dict(schaum=base, hell=unter(hell), mittel=unter(mittel), boot=unter(boot), braun=unter(braun), rosa=unter(rosa & ~koepfe), haut=unter(koepfe), dunkel=dunkel, gischt=gischt)


def pfad(a):
    n, m = a
    b = potrace.Bitmap(nd.gaussian_filter(m.astype(np.float32), dict(hell=3.5, mittel=2.2, rosa=3, boot=2).get(n, 1.3)) <= .5)
    ps = b.trace(turdsize=dict(hell=90, mittel=40, schaum=60).get(n, 14), alphamax=1.1, opticurve=True, opttolerance=2.4)
    k = SIZE/m.shape[1]; aus = []
    for c in ps:
        x, y = round(c.start_point.x*k), round(c.start_point.y*k); aus.append(f"M{x} {y}"); art = ""
        for g in c.segments:
            pp = [g.c, g.end_point] if g.is_corner else [g.c1, g.c2, g.end_point]; q = [(round(p.x*k), round(p.y*k)) for p in pp]
            if g.is_corner:
                for u, v in q: aus.append(("l" if art != "l" else " ")+f"{u-x} {v-y}"); art = "l"; x, y = u, v
            else:
                aus.append(("c" if art != "c" else " ")+" ".join(f"{u-x} {v-y}" for u, v in q)); art = "c"; x, y = q[-1]
        aus.append("z")
    s = "".join(aus).replace(" -", "-"); print(f"{n:7} {len(ps):4} Formen {len(s) // 1024:4} KB", flush=True); return n, s


if __name__ == "__main__":
    bild = Image.open(sys.argv[1]).convert("RGB")
    L, A, B = farbwerte(bild)
    lagen = platten(L, A, B, umriss(L))
    with Pool(6) as p:  # die größte zuerst
        d = dict(p.map(pfad, sorted(lagen.items(), key=lambda t: t[0] != "dunkel"), chunksize=1))
    ZIEL.write_text(json.dumps(dict(w=SIZE, h=round(bild.height * SIZE / bild.width), **{n: d[n] for n in lagen}), separators=(",", ":")))
    print(f"{ZIEL.stat().st_size / 1024:.0f} KB")
