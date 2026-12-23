# Zeichnet die Kartenhüllen (Einstellungen, Design): je App-Icon eine, sein Motiv auf das hohe Format einer Karte erweitert.
#
#   python tools/huellen/huellen.py            schreibt backgrounds/huellen
#
# Farben, Hügel, Mond, Gänse und Blüte kommen aus icons/<id>/hell.svg; 512 Einheiten sind hier wie dort die ganze Breite.
# Die Höhe ist die der Hülle: Sie steht ringsum etwas über die Karte hinaus (--over in style.css unter .sleeve).
# Der Zufall hat einen festen Startwert, dieselbe Fassung des Skripts ergibt also immer dieselben Bilder.
import math
import os
import random

APP = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(APP, "backgrounds", "huellen")
W, H = 512, 828
RED, CREAM, INK = "#c5301f", "#fbf1dd", "#1c1716"
DEEP, DARK = "#a12617", "#6b1a12"  # hintere Hügel, zwischen Rot und Schwarz

n = lambda v: f"{v:.1f}".rstrip("0").rstrip(".") if "." in f"{v:.1f}" else f"{v:.1f}"
pt = lambda *v: " ".join(n(x) for x in v)

def path(d, fill="none", **more):
    extra = "".join(f' {k.replace("_", "-")}="{v}"' for k, v in more.items())
    return f'<path d="{d}" fill="{fill}"{extra}/>'

def line(d, color, width, **more):
    return path(d, stroke=color, stroke_width=n(width), stroke_linecap="round", stroke_linejoin="round", **more)

def circle(x, y, r, fill):
    return f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r)}" fill="{fill}"/>'

def group(content, transform):
    return f'<g transform="{transform}">{content}</g>'

ground = lambda color: path(f"M0 0h{W}v{H}H0z", color)
hill = lambda ridge, color: path(f"{ridge}V{H + 8}H-8Z", color)  # ridge: Linie von links nach rechts über das Bild

def blade(x, y, dx, dy, width, bend=.55):
    """Halm von der Wurzel (x, y) zur Spitze, unten so breit wie width, oben spitz; der Wind biegt ihn zur Spitze hin"""
    cx, cy = x + dx * (1 - bend) * .55, y + dy * (bend + .3)
    return f"M{pt(x - width / 2, y)}Q{pt(cx - width * .35, cy - width * .3)} {pt(x + dx, y + dy)}Q{pt(cx + width * .45, cy + width * .4)} {pt(x + width / 2, y)}Z"

def smooth(points):
    """Weiche geschlossene Linie durch die Mitten zwischen den Punkten"""
    mid = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(points, points[1:] + points[:1])]
    return f"M{pt(*mid[-1])}" + "".join(f"Q{pt(*p)} {pt(*m)}" for p, m in zip(points, mid)) + "Z"

# ---------- Gras im Wind ----------
def gras(rng):
    out = [ground(RED), circle(206, 246, 140, CREAM)]
    # Zwei Böen ziehen über den Mond
    for d in ("M-10 166C70 130 128 184 210 172C300 158 330 108 420 122C452 128 456 162 428 164C410 164 406 146 420 142",
              "M-10 236C60 214 120 250 196 240C280 228 340 196 398 206C424 212 424 238 404 238"):
        out.append(line(d, RED, 9))
        out.append(line(d, CREAM, 4.5))
    out.append(hill("M-8 500C110 440 236 430 330 452C410 470 470 474 520 458", DEEP))
    far = [blade(x, 512 - 34 * math.sin(max(0, x) / 420 * math.pi / 2) + rng.uniform(-6, 26), rng.uniform(60, 84), -rng.uniform(50, 70), 6) for x in range(-60, 512, 30)]
    out.append(path("".join(far), RED))
    out.append(hill("M-8 604C96 582 190 540 286 512C366 490 446 488 520 508", INK))
    near = []
    for row, (y, step, size) in enumerate([(694, 62, 1), (768, 68, 1.18), (850, 76, 1.38), (930, 84, 1.55)]):
        for i in range(-3, 10):
            x = i * step + (row % 2) * step / 2 + rng.uniform(-6, 6)
            slope = -112 * math.sin(min(1, max(0, x / 420)) * math.pi / 2) * (1 - row * .2)
            near.append(blade(x, y + slope + rng.uniform(-7, 7), 134 * size * rng.uniform(.9, 1.1), -74 * size * rng.uniform(.9, 1.1), 10 * size, .62))
    out.append(path("".join(near), CREAM))
    return out

# ---------- Mondhang ----------
def pine(x, y, s):
    """Kiefer wie auf den Januarkarten: krummer Stamm, darüber Wolken aus Nadeln"""
    trunk = "M-24 8C-8 0 -4 -16 -8 -34C-12 -54 -20 -62 -14 -84C-8 -108 14 -118 10 -150L18 -150C24 -116 2 -106 -2 -82C-6 -58 8 -44 8 -22C8 -6 14 2 28 8Z"
    limbs = "M-12 -70C-30 -78 -44 -76 -58 -84M0 -96C18 -100 34 -98 52 -108"
    pads = "".join(f"M{pt(cx - w, cy)}C{pt(cx - w, cy - h * .9)} {pt(cx - w * .55, cy - h * 1.2)} {pt(cx - w * .3, cy - h * .95)}C{pt(cx - w * .1, cy - h * 1.6)} {pt(cx + w * .4, cy - h * 1.5)} {pt(cx + w * .45, cy - h * .9)}C{pt(cx + w * .8, cy - h * 1.1)} {pt(cx + w, cy - h * .6)} {pt(cx + w, cy)}C{pt(cx + w * .5, cy + h * .35)} {pt(cx - w * .5, cy + h * .35)} {pt(cx - w, cy)}Z"
                   for cx, cy, w, h in ((-62, -84, 44, 20), (56, -108, 42, 20), (-22, -124, 34, 17), (14, -152, 46, 25)))
    return group(path(trunk + pads, INK) + line(limbs, INK, 7), f"translate({x} {y}) scale({s})")

def hang(rng):
    return [ground(RED), circle(300, 270, 156, CREAM),
            hill("M-8 356C60 340 150 366 236 420C330 478 430 506 520 500", DEEP),
            hill("M-8 604C90 560 170 470 290 452C390 438 460 462 520 480", DARK),
            pine(352, 456, 1.02),
            hill("M-8 560C70 552 150 580 236 632C338 692 430 716 520 712", INK)]

# ---------- Mond-Karte ----------
GREEN, LEAF = "#2f5d4b", "#3b6d59"

def hemp(size, color, width):
    """Hanfblatt-Muster (asanoha) über das ganze Bild: jedes Dreieck eines Gitters, von seiner Mitte aus geteilt"""
    h, d = size * math.sqrt(3) / 2, []
    for row in range(-1, int(H / h) + 2):
        for col in range(-1, int(W / size) + 2):
            x, y = col * size + (row % 2) * size / 2, row * h
            for tri in (((x, y), (x + size, y), (x + size / 2, y + h)), ((x, y), (x + size / 2, y + h), (x - size / 2, y + h))):
                cx, cy = sum(p[0] for p in tri) / 3, sum(p[1] for p in tri) / 3
                d += [f"M{pt(*p)}L{pt(cx, cy)}" for p in tri]
            d.append(f"M{pt(x + size, y)}H{n(x)}L{pt(x + size / 2, y + h)}M{pt(x, y)}L{pt(x - size / 2, y + h)}")
    return line("".join(d), color, width)

def moon_card(x, y, angle, s, phase):
    """Die Karte aus dem Icon; phase: Verschiebung des Schattens über dem Mond, None ist Vollmond"""
    shade = "" if phase is None else circle(phase, -54, 62, RED)
    card = (path("M-85 -167H85A22 22 0 0 1 107 -145V145A22 22 0 0 1 85 167H-85A22 22 0 0 1 -107 145V-145A22 22 0 0 1 -85 -167Z", "#000", opacity=".28", transform="translate(9 12)")
            + path("M-85 -167H85A22 22 0 0 1 107 -145V145A22 22 0 0 1 85 167H-85A22 22 0 0 1 -107 145V-145A22 22 0 0 1 -85 -167Z", CREAM)
            + path("M-82 -152H82A10 10 0 0 1 92 -142V142A10 10 0 0 1 82 152H-82A10 10 0 0 1 -92 142V-142A10 10 0 0 1 -82 -152Z", RED)
            + circle(0, -54, 66, CREAM) + shade
            + path("M-92 48Q0 14 92 44V142A10 10 0 0 1 82 152H-82A10 10 0 0 1 -92 142Z", INK))
    return group(card, f"translate({x} {y}) rotate({angle}) scale({s})")

def karte(rng):
    return [ground(GREEN), hemp(92, LEAF, 3),
            moon_card(146, 172, -17, .84, -26), moon_card(366, 650, 15, .84, 28), moon_card(256, 410, -5, 1.06, None)]

# ---------- Großer Mond ----------
def grossmond(rng):
    sand = "#f1dfbd"
    # Der Hase im Mond stampft Reiskuchen, wie man ihn in Japan in den Flecken des Mondes sieht
    hare = ("M-34 92C-70 84 -84 44 -66 12C-54 -10 -34 -22 -20 -30C-34 -44 -34 -66 -16 -76C-22 -104 -28 -142 -12 -152C4 -156 8 -118 6 -84"
            "C16 -114 34 -146 48 -138C60 -128 36 -90 22 -70C34 -56 30 -36 14 -28C26 -20 34 -8 38 4L74 -8C84 -10 88 4 78 8L40 26C40 46 34 60 26 70C36 72 42 84 34 92Z")
    mallet = "M70 -64L82 -66L92 64L80 65ZM46 -96L108 -104L112 -66L50 -58Z"
    mortar = "M48 74H136C134 94 122 102 112 108C112 122 122 132 132 142H52C62 132 72 122 72 108C62 102 50 94 48 74Z"
    return [ground(RED), circle(256, 388, 318, CREAM),
            group(path(hare + mallet + mortar, sand), "translate(196 330) rotate(-7) scale(1.42)"),
            hill("M-8 668C100 582 214 560 320 576C402 588 466 622 520 664", INK)]

# ---------- Susuki ----------
def plume(p0, p1, p2, size, color, width, count=17, start=.52):
    """Rispe: ein gebogener Stiel, an seiner oberen Hälfte Paare hängender Ährchen, zur Spitze hin kürzer"""
    d, at = [], lambda t: tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c for a, b, c in zip(p0, p1, p2))
    for i in range(count):
        t = start + (1 - start) * i / (count - 1)
        x, y = at(t)
        a, b = at(t - .01), at(min(1, t + .01))
        turn = math.atan2(b[1] - a[1], b[0] - a[0])
        reach = size * (.42 + .58 * math.sin(math.pi * (.16 + .74 * i / (count - 1))))
        for side in (-1, 1):
            u = turn + side * .62
            v = turn + side * 1.25
            mx, my = x + math.cos(u) * reach * .55, y + math.sin(u) * reach * .55
            d.append(f"M{pt(x, y)}Q{pt(mx, my)} {pt(mx + math.cos(v) * reach * .5, my + math.sin(v) * reach * .5 + reach * .16)}")
    return line(f"M{pt(*p0)}Q{pt(*p1)} {pt(*p2)}", color, width) + line("".join(d), color, width * .92)

def susuki(rng):
    return [ground(RED), circle(226, 262, 154, CREAM),
            hill("M-8 640C110 590 250 574 520 622", INK),
            plume((330, 840), (318, 360), (120, 232), 62, INK, 9),
            plume((392, 840), (398, 280), (262, 128), 64, INK, 9),
            plume((462, 840), (486, 520), (420, 404), 48, INK, 9, 14),
            plume((70, 850), (66, 660), (178, 604), 50, CREAM, 7.5, 13, .4),
            plume((168, 850), (170, 736), (276, 690), 48, CREAM, 7.5, 13, .4),
            plume((316, 850), (326, 716), (432, 656), 50, CREAM, 7.5, 13, .4)]

# ---------- Siegel ----------
def rough(x0, y0, x1, y1, corner, wobble, rng):
    """Von Hand geschnittenes Rechteck: runde Ecken, unruhige Kanten"""
    points = []
    for (ax, ay), (bx, by) in (((x0 + corner, y0), (x1 - corner, y0)), ((x1, y0 + corner), (x1, y1 - corner)), ((x1 - corner, y1), (x0 + corner, y1)), ((x0, y1 - corner), (x0, y0 + corner))):
        steps = max(3, int(math.hypot(bx - ax, by - ay) / 38))
        points += [(ax + (bx - ax) * i / steps + rng.uniform(-wobble, wobble), ay + (by - ay) * i / steps + rng.uniform(-wobble, wobble)) for i in range(steps + 1)]
    return smooth(points)

def siegel(rng):
    out = [ground(CREAM), path(rough(70, 72, 442, 753, 20, 3.4, rng), RED), circle(256, 262, 104, CREAM)]
    # Felder, mit dem Messer geschnitten: vorn breit und weit auseinander, zum Horizont hin fein und dicht
    y = 424
    for i in range(9):
        w, lift = 7 + i * 1.15, 50 - i * 3
        a, b = 100 + rng.uniform(-5, 6), 412 + rng.uniform(-6, 5)
        top = f"M{pt(a, y + 26)}C{pt(180, y - lift * .75)} {pt(318, y - lift)} {pt(b, y + 10)}"
        back = f"C{pt(318, y - lift + w * 1.35)} {pt(180, y - lift * .75 + w * 1.35)} {pt(a, y + 26)}Z"
        out.append(path(top + back, CREAM))
        y += 27 + i * 2.1
    # Wo die Farbe nicht ganz deckt
    spots = []
    for _ in range(46):
        side, along = rng.randrange(4), rng.random()
        depth = rng.expovariate(1 / 9)
        x, yy = [(80 + 352 * along, 78 + depth), (436 - depth, 82 + 660 * along), (80 + 352 * along, 747 - depth), (76 + depth, 82 + 660 * along)][side]
        r = rng.uniform(1.2, 4)
        spots.append(smooth([(x + math.cos(k * 1.257) * r * rng.uniform(.6, 1.5), yy + math.sin(k * 1.257) * r * rng.uniform(.6, 1.3)) for k in range(5)]))
    return out + [path("".join(spots), CREAM)]

# ---------- Blütenmond ----------
PETALS = "M256 189.4C194 123.2 183.1 46.7 234.1 42.9L256 62.1L277.9 42.9C328.9 46.7 318 123.2 256 189.4ZM275.6 203.6C319.4 124.3 388.8 90.2 408.2 137.6L396.7 164.3L421.7 179.1C433.9 228.9 357.7 242.1 275.6 203.6ZM268.1 226.7C357.1 243.8 411 299.3 371.9 332.4L342.9 329.7L336.6 358.1C293 385 256.9 316.6 268.1 226.7ZM243.9 226.7C255.1 316.6 219 385 175.4 358.1L169.1 329.7L140.1 332.4C101 299.3 154.9 243.8 243.9 226.7ZM236.4 203.6C154.3 242.1 78.1 228.9 90.3 179.1L115.3 164.3L103.8 137.6C123.2 90.2 192.6 124.3 236.4 203.6Z"
STAMENS = "M256 192L256 166M266.6 195.4L290.1 163.1M273.1 204.4L297.8 196.4M273.1 215.6L311.2 227.9M266.6 224.6L281.9 245.6M256 228L256 268M245.4 224.6L230.1 245.6M238.9 215.6L200.8 227.9M238.9 204.4L214.2 196.4M245.4 195.4L221.9 163.1"
PETAL = "M0 74C-62 8 -73 -69 -22 -73L0 -53L22 -73C73 -69 62 8 0 74Z"

def blossom(x, y, s, angle, back=RED):
    return group(path(PETALS, CREAM) + line(STAMENS, back, 7) + circle(256, 210, 15, back), f"translate({x} {y}) rotate({angle}) scale({s}) translate(-256 -210)")

def bluetenmond(rng):
    out = [ground(RED), blossom(256, 252, 1.2, 0)]
    out.append(hill("M-8 676C100 618 214 600 316 610C400 618 466 642 520 670", INK))
    # Blätter: im Fallen immer kleiner und flacher, ein paar liegen schon auf dem Hügel
    for x, y, s, angle, flat in ((438, 420, .34, 38, 1), (92, 474, .4, -52, .9), (356, 512, .36, 118, .8), (216, 548, .27, -16, .85), (462, 566, .24, 74, .7), (46, 590, .22, 20, .8),
                                 (150, 676, .3, 82, .5), (330, 700, .34, -78, .5), (240, 766, .38, 100, .52), (442, 758, .32, 70, .5), (66, 764, .3, -96, .5)):
        out.append(group(path(PETAL, CREAM), f"translate({x} {y}) scale(1 {flat}) rotate({angle}) scale({s})"))
    return out

# ---------- Wildgänse ----------
GOOSE = "M-104 22C-100 13 -90 10 -82 13C-66 14 -50 8 -34 -2C-24 -10 -12 -14 0 -15C2 -44 20 -72 54 -92C52 -66 48 -38 36 -12C50 -8 64 -4 84 -8C76 4 60 12 42 14C36 34 18 54 -10 66C-8 48 -10 32 -16 20C-36 18 -58 24 -78 26C-88 28 -96 26 -104 22Z"

def wildgaense(rng):
    goose = lambda x, y, s, color=INK, turn=-16: path(GOOSE, color, transform=f"translate({x} {y}) rotate({turn}) scale({s})")
    out = [ground(RED), circle(256, 268, 164, CREAM),
           # Ein Keil: vorn rechts die Leitgans, dahinter zwei Reihen
           goose(404, 142, .78), goose(276, 170, .62, turn=-14), goose(170, 212, .54, turn=-18), goose(76, 264, .46, turn=-15),
           goose(366, 264, .58, turn=-18), goose(306, 362, .5, turn=-15), goose(238, 446, .43, turn=-17),
           hill("M-8 584C80 536 190 528 300 560C390 584 460 584 520 562", DEEP),
           hill("M-8 640C140 632 360 632 520 640", INK)]
    # Der Mond glitzert im See: zum Ufer hin breiter
    waves, y = [], 668
    for i in range(9):
        half, x = 34 + i * 12 + rng.uniform(-14, 14), 256 + rng.uniform(-16, 16)
        waves.append(f"M{pt(x - half, y)}Q{pt(x, y - 5 - i * .5)} {pt(x + half, y)}Q{pt(x, y + 5 + i * .5)} {pt(x - half, y)}Z")
        if i % 3 == 1:
            x += (half + 44) * rng.choice((-1, 1))
            waves.append(f"M{pt(x - 20, y + 5)}Q{pt(x, y + 1)} {pt(x + 20, y + 5)}Q{pt(x, y + 9)} {pt(x - 20, y + 5)}Z")
        y += 14 + i * 1.1
    return out + [path("".join(waves), CREAM)]

# ---------- Pinselstrich ----------
def ring(cx, cy, r, width, start, sweep, color, rng, hairs=30):
    """Kreis in einem Zug: viele Borsten nebeneinander; am Ende geht jeder woanders die Farbe aus"""
    out = []
    for i in range(hairs):
        k = i / (hairs - 1)
        rr = r + (k - .5) * width
        a0 = start + rng.uniform(-.05, .03) - .1 * math.sin(k * math.pi)
        a1 = start + sweep * (1 - rng.random() ** 2.2 * .34)
        out.append((rr, a0, a1))
    d = ""
    for rr, a0, a1 in out:
        x0, y0, x1, y1 = cx + rr * math.cos(a0), cy + rr * math.sin(a0), cx + rr * math.cos(a1), cy + rr * math.sin(a1)
        d += f"M{pt(x0, y0)}A{n(rr)} {n(rr)} 0 {int(a1 - a0 > math.pi)} 1 {pt(x1, y1)}"
    return line(d, color, width / hairs * 1.7)

def stroke(p, width, color, rng, hairs=22, dry=.3):
    """Pinselzug entlang einer Kurve mit vier Punkten, rechts läuft er trocken aus"""
    at = lambda t: tuple((1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * e for a, b, c, e in zip(*p))
    d = ""
    for i in range(hairs):
        k = i / (hairs - 1) - .5
        t0, t1 = .02 * rng.random() + .05 * (2 * k) ** 2, 1 - dry * rng.random() ** 1.8
        points = []
        for j in range(9):
            t = t0 + (t1 - t0) * j / 8
            x, y = at(t)
            press = .55 + .45 * math.sin(math.pi * min(1, t * 1.15 + .12))  # in der Mitte drückt der Pinsel stärker auf
            points.append((x, y + k * width * press))
        d += f"M{pt(*points[0])}" + "".join(f"Q{pt(*a)} {pt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)}" for a, b in zip(points[1:], points[2:])) + f"L{pt(*points[-1])}"
    return line(d, color, width / hairs * 1.55)

def pinsel(rng):
    out = [ground(CREAM), ring(262, 272, 150, 50, -1.75, 6.05, RED, rng)]
    out.append(stroke(((18, 566), (130, 470), (330, 470), (500, 560)), 62, INK, rng, 26))
    out.append(stroke(((70, 640), (190, 590), (330, 596), (452, 640)), 26, INK, rng, 13, .45))
    out.append(stroke(((150, 706), (230, 680), (330, 684), (410, 706)), 13, INK, rng, 8, .5))
    # Siegel des Malers: Mond über dem Hügel
    out.append(group(path(rough(-27, -27, 27, 27, 6, 1.1, rng), RED) + circle(0, -6, 10.5, CREAM) + line("M-17 17C-8 9 8 9 17 15", CREAM, 4), "translate(408 756)"))
    return out

# ---------- Goldlack ----------
def lack(rng):
    gold = ('<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="60" y1="60" x2="460" y2="780"><stop offset="0" stop-color="#fbe6a4"/><stop offset=".32" stop-color="#e2ae45"/>'
            '<stop offset=".56" stop-color="#b27a22"/><stop offset=".78" stop-color="#ecc566"/><stop offset="1" stop-color="#a8701c"/></linearGradient>')
    out = [gold, ground("#1a1110")]
    # Goldstaub, wie beim Maki-e in den feuchten Lack gestreut: Schwaden, die schräg über den Himmel ziehen
    dust = []
    while len(dust) < 260:
        x, y = rng.uniform(0, W), rng.uniform(0, 640)
        band = math.cos((y + x * .55 - 120) / 58) * .5 + .5
        if rng.random() > band ** 3: continue
        r = rng.uniform(.9, 2.6)
        dust.append(f"M{pt(x - r, y)}L{pt(x, y - r)}L{pt(x + r, y)}L{pt(x, y + r)}Z")
    out.append(path("".join(dust), "url(#g)", opacity=".8"))
    out.append(circle(262, 292, 158, "url(#g)"))
    ridges = ("M-8 540C80 470 180 452 280 476C380 500 450 500 520 470", "M-8 640C96 618 190 576 286 548C366 526 446 524 520 544")
    out += [hill(ridges[0], "#2a1a16"), line(ridges[0], "url(#g)", 6), hill(ridges[1], "#a5231a"), line(ridges[1], "url(#g)", 9)]
    grass = []
    for x, y, s in ((36, 830, 1.2), (84, 836, 1.5), (132, 832, 1.1), (208, 838, 1.35), (262, 834, 1), (322, 838, 1.45), (374, 832, 1.15), (440, 836, 1.3)):
        grass += [blade(x + k * 5, y, (60 + k * 22) * s, -(118 - k * 20) * s, 6.5, .5) for k in range(-1, 3)]
    out.append(path("".join(grass), "url(#g)"))
    # Feiner Rahmen: Auf ganz schwarzem Tisch erkennt man die dunkle Hülle daran
    return out + [line(f"M36 18H{W - 36}A18 18 0 0 1 {W - 18} 36V{H - 36}A18 18 0 0 1 {W - 36} {H - 18}H36A18 18 0 0 1 18 {H - 36}V36A18 18 0 0 1 36 18Z", "url(#g)", 4)]

SLEEVES = [gras, hang, karte, grossmond, susuki, siegel, bluetenmond, wildgaense, pinsel, lack]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for draw in SLEEVES:
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="none">{"".join(draw(random.Random(draw.__name__)))}</svg>\n'
        with open(os.path.join(OUT, f"{draw.__name__}.svg"), "w", encoding="utf-8", newline="\n") as f:
            f.write(svg)
        print(f"{draw.__name__}: {len(svg) / 1024:.1f} KB")
