# Zeichnet die ausgefransten Ränder für „Abgenutzte Karten“ (Einstellungen, Design).
#
#   python tools/abgenutzt/abgenutzt.py            schreibt backgrounds/abgenutzt
#
# Braucht numpy. Für jede Fassung entstehen zwei SVG-Dateien, 1000 breit wie eine Karte:
#   <n>.svg          der Umriss der Karte, als Maske über Vorder- oder Rückseite
#   <n>-spuren.svg   was darauf zu sehen ist: Am Rand ist die Farbe ab, das Papier darunter kommt heraus, dazu ein paar Knicke
# Alle entstehen aus Rauschen: Je näher am Rand und an den Ecken, desto eher ist etwas abgerieben. Höhenlinien (marching
# squares) machen daraus Flächen mit scharfem Rand, die in jeder Größe klar bleiben.
import os
import numpy as np

APP = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(APP, "backgrounds", "abgenutzt")
COUNT = 12 # so viele Fassungen; auch WORN in js/designs.js und die Liste in sw.js
W, H = 1000, 1639 # Verhältnis einer Karte in der App
STEP = 4 # Abstand der Messpunkte
PAPER, PALE = "#a99275", "#d9c9ab" # Papier unter der Farbe: angeschmutzt und frisch aufgerissen

def noise(rng, size, shape):
    """Weiches Rauschen von -1 bis 1, size: Abstand der Stützpunkte in Einheiten der Karte"""
    h, w = shape
    gh, gw = int(h * STEP / size) + 3, int(w * STEP / size) + 3
    grid = rng.uniform(-1, 1, (gh, gw))
    y, x = np.mgrid[0:h, 0:w] * STEP / size
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = y - y0, x - x0
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a = grid[y0, x0] * (1 - fx) + grid[y0, x0 + 1] * fx
    b = grid[y0 + 1, x0] * (1 - fx) + grid[y0 + 1, x0 + 1] * fx
    return a * (1 - fy) + b * fy

def contours(field):
    """Geschlossene Linien, an denen field das Vorzeichen wechselt"""
    f = np.pad(field, 1, constant_values=-1.0)
    s = f > 0
    ends = {}
    def cut(y0, x0, y1, x1):
        a, b = f[y0, x0], f[y1, x1]
        t = a / (a - b)
        return (x0 + (x1 - x0) * t - 1) * STEP, (y0 + (y1 - y0) * t - 1) * STEP
    mixed = s[:-1, :-1].astype(int) + s[:-1, 1:] + s[1:, :-1] + s[1:, 1:]
    for y, x in zip(*np.where((mixed > 0) & (mixed < 4))):
        corners = [(y, x), (y, x + 1), (y + 1, x + 1), (y + 1, x)] # im Uhrzeigersinn
        inside = [s[c] for c in corners]
        going_in, going_out = [], []
        for i in range(4):
            a, b = corners[i], corners[(i + 1) % 4]
            if inside[i] == inside[(i + 1) % 4]: continue
            key = (min(a, b), max(a, b))
            (going_out if inside[i] else going_in).append((i, key, cut(*key[0], *key[1])))
        for i, key, p in going_in: # von der Kante, an der es hineingeht, zur nächsten, an der es hinausgeht
            j, key2, q = min(going_out, key=lambda o: (o[0] - i) % 4)
            ends[key] = (key2, p)
    lines = []
    while ends:
        start = key = next(iter(ends))
        line = []
        while key in ends:
            key2, p = ends.pop(key)
            line.append(p)
            key = key2
        if len(line) > 3: lines.append(np.array(line))
    return lines

def simplify(line, eps):
    """Douglas-Peucker für eine geschlossene Linie"""
    def go(p):
        stack, out = [p], []
        while stack:
            p = stack.pop()
            if len(p) < 3: out.append(p[0]); continue
            a, b = p[0], p[-1]
            d, n = b - a, np.hypot(*(b - a))
            far = np.abs(d[0] * (p[:, 1] - a[1]) - d[1] * (p[:, 0] - a[0])) / n if n > 1e-6 else np.hypot(*(p - a).T)
            i = int(far.argmax())
            if far[i] > eps: stack += [p[i:], p[: i + 1]]
            else: out.append(a)
        return out
    half, closed = len(line) // 2, np.vstack([line, line[:1]])
    return go(closed[: half + 1]) + go(closed[half:])

def area(line): return abs(np.dot(line[:, 0], np.roll(line[:, 1], 1)) - np.dot(line[:, 1], np.roll(line[:, 0], 1))) / 2

def path(lines, eps):
    out = []
    for line in lines:
        points = [(round(x), round(y)) for x, y in simplify(line, eps)]
        if len(points) < 3: continue
        x, y = points[0]
        d = f"M{x} {y}l"
        steps = []
        for px, py in points[1:]:
            if (px, py) == (x, y): continue
            steps.append(f"{px - x} {py - y}")
            x, y = px, py
        out.append((d + " ".join(steps)).replace(" -", "-") + "z")
    return "".join(out)

def version(n):
    rng = np.random.default_rng(700 + n)
    shape = (H // STEP + 1, W // STEP + 1)
    y, x = np.mgrid[0:shape[0], 0:shape[1]] * float(STEP)
    big, mid, small, dust = noise(rng, 330, shape), noise(rng, 85, shape), noise(rng, 26, shape), noise(rng, 9, shape)
    # Abstand zum Rand; an den Ecken rund, jede verschieden weit abgestoßen
    dx, dy = np.minimum(x, W - x), np.minimum(y, H - y)
    radius = np.where(y < H / 2, np.where(x < W / 2, *rng.uniform(75, 135, 2)), np.where(x < W / 2, *rng.uniform(75, 135, 2)))
    cx, cy = radius - dx, radius - dy
    edge = np.where((cx > 0) & (cy > 0), radius - np.hypot(cx, cy), np.minimum(dx, dy))
    corner = np.exp(-np.hypot(dx, dy) / 150) # 1 in der Ecke, 0 weit weg
    # Umriss: leicht wellig, feine Fasern, hier und da eine Kerbe
    nick = np.clip(mid * .6 + small * .5 - .52, 0, None) * 95
    eaten = 5 + 5 * big + 5 * mid + 5.5 * small + 5 * dust + nick * (1 + corner)
    shape_field = edge - np.clip(eaten, 1.5, None)
    outline = max(contours(shape_field), key=area)
    # Abrieb: Am Rand überall, zur Mitte hin nur noch Flocken
    depth = shape_field
    wear = 15 + 13 * big + 17 * mid + 15 * small + 13 * dust + 62 * corner * (1 + .6 * mid)
    rubbed = [c for c in contours(wear - depth) if area(c) > 60]
    torn = [c for c in contours(4 + 4 * mid + 7 * small + 7 * dust + 15 * corner - depth) if area(c) > 60]
    # Ein bis zwei Knicke quer über eine Ecke, unterbrochen, wo das Rauschen es will
    creases = np.full(shape, -1.0)
    for _ in range(rng.integers(1, 3)):
        a, b = rng.uniform(150, 330, 2)
        gx, gy = (x if rng.random() < .5 else W - x), (y if rng.random() < .5 else H - y)
        off = np.abs(gx / a + gy / b - 1) / np.hypot(1 / a, 1 / b) + 5 * mid
        creases = np.maximum(creases, 2.6 + 2.2 * small + 2 * dust - np.abs(off))
    creased = [c for c in contours(creases) if area(c) > 40]
    head = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="none">'
    with open(os.path.join(OUT, f"{n}.svg"), "w", encoding="utf8", newline="\n") as f:
        f.write(f'{head}<path d="{path([outline], 1.3)}"/></svg>\n')
    with open(os.path.join(OUT, f"{n}-spuren.svg"), "w", encoding="utf8", newline="\n") as f:
        f.write(f'{head}<path fill="{PAPER}" fill-rule="evenodd" d="{path(rubbed, 2)}"/><path fill="{PALE}" fill-rule="evenodd" d="{path(torn, 2)}"/>'
                f'<path fill="{PAPER}" fill-opacity=".7" d="{path(creased, 1.5)}"/></svg>\n')

os.makedirs(OUT, exist_ok=True)
for n in range(1, COUNT + 1): version(n)
