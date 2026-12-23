# Verpixelt die Karten von Louie Mantia (vendor/cards-mantia, CC BY-SA 4.0) für das Kartendesign „8-bit“.
#
#   python tools/pixel/pixel.py            schreibt vendor/cards-pixel
#
# Braucht Pillow, numpy und Chrome (zeichnet die SVG-Dateien; anderer Ort: Umgebungsvariable CHROME).
#
# Die Vorlage hat nur wenige, flache Farben. Darum wird nicht gemittelt, das gäbe Matsch: Jedes Pixel bekommt die Farbe, die in
# seinem Feld am meisten vorkommt. Linien zählen dabei etwas mehr, sonst rissen sie ab, Papier etwas weniger. Der Rand
# ist überall gleich breit und wird eigens gesetzt.
import os, re, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.normpath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(APP, "vendor", "cards-mantia")
OUT = os.path.join(APP, "vendor", "cards-pixel")
CHROME = os.environ.get("CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe")
W, H = 976, 1600
FRAME = 52 # so breit ist der Rand der Vorlage
RATIO = 1.63867 # Höhe zu Breite einer Karte in der App
WIDTH = 32 # Pixel in der Breite, das macht 52 in der Höhe
ABOUT = """Kartendesign „8-bit“: 48 WebP-Dateien, verpixelte Fassung der Karten „Klassisch“ (vendor/cards-mantia)

Urheber:  Louie Mantia; bearbeitet von すけじょ (Fassungen "Alt"); verpixelt für diese App
Lizenz:   Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)
          https://creativecommons.org/licenses/by-sa/4.0/
          Wie die Vorlage.
Änderung: erzeugt mit hanafuda/tools/pixel/pixel.py aus den Dateien in vendor/cards-mantia:
          32 × 52 Pixel je Karte, jedes in der vorherrschenden Farbe der Vorlage.

Vorlagen, je Datei gleichnamig:
"""

# Farbe: Gewicht
PALETTE = {"#000000": 1.3, "#333333": 1.1, "#ffffff": .85, "#d81e1e": 1, "#ffeb5c": 1.25, "#5d4e8c": 1.05, "#50b271": 1.05, "#80e3ed": 1.1, "#ff8db6": 1.1, "#ff970d": 1.15, "#ffb85a": 1.15}
COLORS = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in PALETTE])
WEIGHTS = np.array(list(PALETTE.values()))
# Glyzinie und Buschklee haben winzige Blüten mit dickem Umriss, von deren Farbe sonst fast nichts bliebe
BLOSSOMS = {"04": ("#5d4e8c", 4.5), "07": ("#d81e1e", 3)} # Monat: Farbe, wievielfach sie zählt

def draw(name):
    # Die Vorlage als Bild, jeder Punkt auf die nächste Farbe der Palette gebracht: Nummern in PALETTE
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        png = os.path.join(tmp, "karte.png")
        url = "file:///" + os.path.join(SRC, f"{name}.svg").replace("\\", "/")
        subprocess.run([CHROME, "--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", f"--user-data-dir={tmp}", f"--window-size={W},{H}", f"--screenshot={png}", url], check=True, capture_output=True, timeout=60)
        img = np.asarray(Image.open(png).convert("RGB")).astype(int)
    assert img.shape == (H, W, 3), img.shape
    return ((img[:, :, None] - COLORS) ** 2).sum(-1).argmin(-1)

def pixels(art, width, month=None):
    # Bild mit width Pixeln Breite
    height, frame = round(width * RATIO), max(1, round(width * FRAME / W))
    cols, rows = width - 2 * frame, height - 2 * frame
    xs = np.linspace(FRAME, W - FRAME, cols + 1).round().astype(int)
    ys = np.linspace(FRAME, H - FRAME, rows + 1).round().astype(int)
    weights = WEIGHTS.copy()
    weights[0] *= max(1, min(1.6, (64 / width) ** 1.1)) # je gröber die Pixel, desto schmaler sind die Linien darin
    if month in BLOSSOMS:
        color, times = BLOSSOMS[month]
        weights[list(PALETTE).index(color)] *= times
    out = np.zeros((height, width), int)
    for r in range(rows):
        for c in range(cols):
            cell = art[ys[r]:ys[r + 1], xs[c]:xs[c + 1]]
            out[frame + r, frame + c] = (np.bincount(cell.ravel(), minlength=len(weights)) * weights).argmax()
    return Image.fromarray(COLORS[out].astype("uint8"), "RGB")

def save(img, *path, size):
    file = os.path.join(OUT, *path)
    os.makedirs(os.path.dirname(file), exist_ok=True)
    img.resize(size, Image.NEAREST).save(file, "WEBP", lossless=True, method=6)

def strip(cards, name):
    # Vorschau: Karten nebeneinander, in dreifacher Größe von .lights in style.css (39 von 43 px breit, 64 hoch), Ecken rund
    mask = Image.new("L", (117 * 4, 192 * 4))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 117 * 4 - 1, 192 * 4 - 1), 6 * 4, fill=255)
    mask = mask.resize((117, 192), Image.LANCZOS)
    out = Image.new("RGBA", (129 * len(cards), 192))
    for i, card in enumerate(cards):
        big = card.resize((WIDTH * 12, card.height * 12), Image.NEAREST).resize((117, 192), Image.LANCZOS)
        out.paste(big, (129 * i + 6, 0), mask)
    out.save(os.path.join(OUT, f"{name}.webp"), "WEBP", quality=90, method=6)

if __name__ == "__main__":
    names = sorted(f[:-4] for f in os.listdir(SRC) if f.endswith(".svg"))
    assert len(names) == 48, len(names)
    with ThreadPoolExecutor(4) as pool: arts = list(pool.map(draw, names))
    cards = {name: pixels(art, WIDTH, name[:2]) for name, art in zip(names, arts)}
    for name, card in cards.items():
        # Ganze Vielfache, damit alle Pixel gleich groß sind; klein/ für Tisch und Raster, s. imageFace() in js/designs.js
        save(card, f"{name}.webp", size=(WIDTH * 30, card.height * 30))
        save(card, "klein", f"{name}.webp", size=(WIDTH * 13, card.height * 13))
    strip([c for n, c in cards.items() if n.endswith("hikari")], "lichter")
    strip([c for n, c in cards.items() if n.endswith("tane")], "tane")
    with open(os.path.join(SRC, "SOURCES.txt"), encoding="utf-8") as f: sources = re.findall(r"^(\S+)\.svg\s+(https://\S+)", f.read(), re.M)
    assert len(sources) == 48, len(sources)
    with open(os.path.join(OUT, "SOURCES.txt"), "w", encoding="utf-8", newline="\n") as f:
        f.write(ABOUT + "".join(f"{name}.webp".ljust(19) + f"{url}\n" for name, url in sources))
