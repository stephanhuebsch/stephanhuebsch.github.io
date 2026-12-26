# Zeichnet die Ränder und Spuren für „Abgenutzte Karten“ (Einstellungen, Design).
#
#   python tools/abgenutzt/abgenutzt.py            schreibt backgrounds/abgenutzt
#
# Braucht numpy und Pillow. Für jede Fassung entstehen diese Dateien:
#   <n>.svg           der Umriss der Karte, 1000 breit, als Maske über Vorder- oder Rückseite; dazu gespiegelt als <n>-x.svg, <n>-y.svg
#                     und <n>-xy.svg, denn eine Maske kann CSS nicht spiegeln. So sieht jede der 48 Karten anders aus
#   <n>-spuren.webp   was darauf zu sehen ist, halb durchsichtig; gespiegelt wird es in style.css
# Vorbild sind echte, jahrelang gespielte Karten: Die Kanten bleiben fast gerade und nur die Ecken werden rund. Die Farbe ist an
# den Kanten fein abgerieben, nicht in Flecken mit scharfem Rand; davor ist sie blasser, und rundum sitzt etwas Schmutz. Dazu Haarkratzer,
# matte Stellen und Knicke, die auf einer Seite Licht und auf der anderen Schatten haben. Alles liegt in Schichten übereinander, gerechnet
# aus Rauschen in vielen Größen, bis hinunter zum Korn des Papiers.
import os
import numpy as np
from PIL import Image

APP = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(APP, "backgrounds", "abgenutzt")
COUNT = 12 # so viele Fassungen; auch WORN in js/designs.js und die Liste in sw.js
W, H = 1000, 1639 # Verhältnis einer Karte in der App; alle Maße hier sind Einheiten davon
STEP = 4 # Abstand der Messpunkte für den Umriss
WIDE = 640 # Breite des Bildes mit den Spuren
PAPER, DIRT, LIGHT = (203, 186, 156), (52, 36, 22), (236, 226, 204) # Papier unter der Farbe, Schmutz, frisch gebrochene Farbe

def noise(rng, size, shape, step=STEP, stretch=1):
    """Weiches Rauschen von -1 bis 1, size: Abstand der Stützpunkte in Einheiten der Karte, stretch: so viel länger als breit"""
    h, w = shape
    gh, gw = int(h * step / size / stretch) + 3, int(w * step / size) + 3
    grid = rng.uniform(-1, 1, (gh, gw))
    y, x = np.mgrid[0:h, 0:w] * step / size
    y = y / stretch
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

def ramp(v, a, b):
    """0 bis a, 1 ab b, dazwischen weich"""
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def frame(x, y, radii):
    """Abstand zum Rand, an den Ecken rund, und die Nähe zur nächsten Ecke: 1 in der Ecke, 0 weit weg"""
    dx, dy = np.minimum(x, W - x), np.minimum(y, H - y)
    radius = np.where(y < H / 2, np.where(x < W / 2, *radii[:2]), np.where(x < W / 2, *radii[2:]))
    cx, cy = radius - dx, radius - dy
    return np.where((cx > 0) & (cy > 0), radius - np.hypot(cx, cy), np.minimum(dx, dy)), np.exp(-np.hypot(dx, dy) / 75)

def outline(rng, radii):
    shape = (H // STEP + 1, W // STEP + 1)
    y, x = np.mgrid[0:shape[0], 0:shape[1]] * float(STEP)
    edge, corner = frame(x, y, radii)
    big, mid, small, dust = (noise(rng, s, shape) for s in (330, 85, 26, 9))
    nick = np.clip(mid * .6 + small * .6 - .74, 0, None) * 60 # selten ein kleiner Stoß in der Kante
    eaten = 3 + 1.4 * big + 1.2 * mid + 1.3 * small + 1.5 * dust + nick + corner * (4 + 5 * small + 4 * dust)
    return max(contours(edge - np.clip(eaten, 1, None)), key=area)

def marks(rng, radii, bent):
    step = W / WIDE
    shape = (round(WIDE * H / W), WIDE)
    y, x = (np.mgrid[0:shape[0], 0:shape[1]] + .5) * step
    edge, corner = frame(x, y, radii)
    n = lambda size, stretch=1: noise(rng, size, shape, step, stretch)
    big, wide, mid, small, fine = n(420), n(170), n(70), n(24), n(8)
    grain = rng.uniform(-1, 1, shape) * .5 + n(3.2) * .8 # Korn des Papiers
    rgb, alpha = np.zeros((*shape, 3)), np.zeros(shape)
    def lay(color, a):
        nonlocal rgb, alpha
        a = np.clip(a, 0, 1)
        total = a + alpha * (1 - a)
        rgb = np.where(total[..., None] > 0, (np.asarray(color, float) * a[..., None] + rgb * (alpha * (1 - a))[..., None]) / np.maximum(total, 1e-6)[..., None], rgb)
        alpha = total
    # ---------- Vergilbt und angegriffen: überall ein Hauch, zum Rand hin mehr, dazu ein paar Schatten von Fingern ----------
    lay((196, 160, 98), .085 + .035 * big + .03 * wide)
    lay(DIRT, .15 * np.exp(-edge / (95 + 45 * big)) * (1 + .5 * mid) + .03 * ramp(wide + big, 0, 1.6) + .014 * grain)
    # ---------- Matte Stellen, wo die Karten aneinander reiben: nur Korn ----------
    lay(LIGHT, .34 * ramp(big * .7 + wide * .6 + small * .25, .42, 1) * ramp(grain + .5 * fine, .25, 1.1))
    # ---------- Haarkratzer ----------
    for _ in range(rng.integers(9, 16)):
        a, l, cx, cy = rng.uniform(0, np.pi), rng.uniform(50, 330), rng.uniform(0, W), rng.uniform(0, H)
        u, v = (x - cx) * np.cos(a) + (y - cy) * np.sin(a), (y - cy) * np.cos(a) - (x - cx) * np.sin(a)
        off = np.abs(v - rng.uniform(-.0006, .0006) * u * u)
        lay(LIGHT, rng.uniform(.12, .42) * np.exp(-(off / rng.uniform(.8, 1.3)) ** 2) * ramp(-np.abs(u), -l / 2, -l / 4) * ramp(grain + small, -.7, .5))
    # ---------- Knicke: gebrochene Farbe als feine Linie, daneben auf einer Seite Schatten, auf der anderen Licht ----------
    def crease(gx, gy, a, b, force):
        off = (gx / a + gy / b - 1) / np.hypot(1 / a, 1 / b) + 5 * mid + 2.5 * small + 1.2 * fine
        lay(DIRT, force * .3 * np.exp(-np.clip(off, 0, None) / 11) * (off > 0))
        lay(LIGHT, force * .2 * np.exp(np.clip(off, None, 0) / 9) * (off <= 0))
        lay(PAPER, force * .95 * np.exp(-(off / (1.5 + .9 * small + .8 * fine)) ** 2) * ramp(small + .8 * fine + .5 * grain, -.75, .35))
    for _ in range(rng.choice([0, 1, 1, 2])): # über eine Ecke
        crease(x if rng.random() < .5 else W - x, y if rng.random() < .5 else H - y, *rng.uniform(110, 300, 2), rng.uniform(.6, 1))
    if bent: # einmal quer gebogen
        crease(x * rng.choice([-1, 1]) * .1, y, 1e4, rng.uniform(.25, .75) * H, .45)
    # ---------- Abrieb: weiter innen nur blasser, zur Kante hin bis aufs Papier ----------
    rough = 5 * big + 8 * wide + 9 * mid + 8 * small + 6 * fine + 5 * grain
    reach = 12 + 36 * corner * (1 + .5 * small)
    lay(PAPER, .5 * ramp(reach * 1.9 + rough * 1.5 - edge, -4, 34) * ramp(grain + .7 * fine, -.6, 1))
    bare = ramp(reach * .8 + rough * .8 - edge, -3, 6)
    tone = np.asarray(PAPER, float) + (grain * 11 + small * 9 + wide * 9 - 22 * ramp(mid + .4 * small, .1, 1))[..., None] * np.array([1, 1, .95])
    lay(tone, .93 * bare)
    lay(DIRT, .4 * bare * ramp(small + .8 * fine + .4 * grain, .35, 1.4)) # Schmutz in den Fasern
    lay(DIRT, .42 * np.exp(-np.clip(edge - 3, 0, None) / 3.2)) # die Kante selbst ist dunkel gegriffen
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).round().astype(np.uint8), "RGBA")

def version(n):
    rng = np.random.default_rng(900 + n)
    radii = rng.uniform(52, 82, 4)
    d = path([outline(rng, radii)], .7)
    for name, turn in (("", ""), ("-x", f"matrix(-1 0 0 1 {W} 0)"), ("-y", f"matrix(1 0 0 -1 0 {H})"), ("-xy", f"matrix(-1 0 0 -1 {W} {H})")):
        with open(os.path.join(OUT, f"{n}{name}.svg"), "w", encoding="utf8", newline="\n") as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="none"><path d="{d}"' + (f' transform="{turn}"' if turn else "") + '/></svg>\n')
    marks(rng, radii, n % 6 == 4).save(os.path.join(OUT, f"{n}-spuren.webp"), quality=50, alpha_quality=60, method=6)

if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    os.makedirs(OUT, exist_ok=True)
    with ProcessPoolExecutor(4) as pool: list(pool.map(version, range(1, COUNT + 1)))
