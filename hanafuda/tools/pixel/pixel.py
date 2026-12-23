# Verpixelt die Karten von Louie Mantia (vendor/cards-mantia, CC BY-SA 4.0) für das Kartendesign „8-bit“.
#
#   python tools/pixel/pixel.py            schreibt die Testseite pixel-test.html: drei Karten in mehreren Pixelgrößen
#
# Braucht Pillow, numpy und Chrome (zeichnet die SVG-Dateien; anderer Ort: Umgebungsvariable CHROME).
#
# Die Vorlage hat nur wenige, flache Farben. Darum wird nicht gemittelt, das gäbe Matsch: Jedes Pixel bekommt die Farbe, die in
# seinem Feld am meisten vorkommt. Linien zählen dabei etwas mehr, sonst rissen sie ab, Papier etwas weniger. Der Rand
# ist überall gleich breit und wird eigens gesetzt.
import base64, io, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.normpath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(APP, "vendor", "cards-mantia")
CHROME = os.environ.get("CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe")
W, H = 976, 1600
FRAME = 52 # so breit ist der Rand der Vorlage
RATIO = 1.63867 # Höhe zu Breite einer Karte in der App

# Farbe: Gewicht
PALETTE = {"#000000": 1.3, "#333333": 1.1, "#ffffff": .85, "#d81e1e": 1, "#ffeb5c": 1.25, "#5d4e8c": 1.05, "#50b271": 1.05, "#80e3ed": 1.1, "#ff8db6": 1.1, "#ff970d": 1.15, "#ffb85a": 1.15}
COLORS = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in PALETTE])
WEIGHTS = np.array(list(PALETTE.values()))

def draw(name):
    # Die Vorlage als Bild, jeder Punkt auf die nächste Farbe der Palette gebracht: Nummern in PALETTE
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        png = os.path.join(tmp, "karte.png")
        url = "file:///" + os.path.join(SRC, f"{name}.svg").replace("\\", "/")
        subprocess.run([CHROME, "--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", f"--user-data-dir={tmp}", f"--window-size={W},{H}", f"--screenshot={png}", url], check=True, capture_output=True, timeout=60)
        img = np.asarray(Image.open(png).convert("RGB")).astype(int)
    assert img.shape == (H, W, 3), img.shape
    return ((img[:, :, None] - COLORS) ** 2).sum(-1).argmin(-1)

def pixels(art, width):
    # Bild mit width Pixeln Breite
    height, frame = round(width * RATIO), max(1, round(width * FRAME / W))
    cols, rows = width - 2 * frame, height - 2 * frame
    xs = np.linspace(FRAME, W - FRAME, cols + 1).round().astype(int)
    ys = np.linspace(FRAME, H - FRAME, rows + 1).round().astype(int)
    weights = WEIGHTS.copy()
    weights[0] *= max(1, min(1.6, (64 / width) ** 1.1)) # je gröber die Pixel, desto schmaler sind die Linien darin
    out = np.zeros((height, width), int)
    for r in range(rows):
        for c in range(cols):
            cell = art[ys[r]:ys[r + 1], xs[c]:xs[c + 1]]
            out[frame + r, frame + c] = (np.bincount(cell.ravel(), minlength=len(weights)) * weights).argmax()
    return Image.fromarray(COLORS[out].astype("uint8"), "RGB")

def data(img):
    buffer = io.BytesIO()
    img.quantize(len(PALETTE)).save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()

PROBE = [("01-hikari", "Kranich"), ("02-tanzaku", "Gedichtschleife"), ("11-hikari", "Dichter im Regen")]
SIZES = [24, 32, 40, 48, 64, 80]

def probe():
    arts = [(title, draw(name)) for name, title in PROBE]
    rows = []
    for n, width in enumerate(SIZES):
        shots = [(title, data(pixels(art, width))) for title, art in arts]
        big = "".join(f'<img class="gross" src="{src}" alt="{title}">' for title, src in shots)
        small = "".join(f'<img class="klein" src="{src}" alt="">' for _, src in shots)
        rows.append(f'<section><h2>{chr(65 + n)} <span>{width} × {round(width * RATIO)} Pixel</span></h2><div class="reihe">{big}</div><div class="reihe tisch">{small}<p>so groß wie am Handy auf dem Tisch</p></div></section>')
    with open(os.path.join(HERE, "vorlage.html"), encoding="utf-8") as f: page = f.read()
    with open(os.path.join(APP, "pixel-test.html"), "w", encoding="utf-8", newline="\n") as f: f.write(page.replace("<!-- PROBEN -->", "\n".join(rows)))

if __name__ == "__main__":
    probe()
