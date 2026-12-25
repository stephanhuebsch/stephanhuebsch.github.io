"""Schreibt ein Kartendesign: 48 WebP-Dateien, klein/ für Tisch und Raster, die beiden Vorschaustreifen und SOURCES.txt."""
import pathlib
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw
from figuren import KARTEN, VENDOR, rastern

W, H = 976, 1600
SCHLEIFEN = {1: "gedicht", 2: "gedicht", 3: "gedicht", 4: "rot", 5: "rot", 7: "rot", 11: "rot", 6: "blau", 9: "blau", 10: "blau"}
BESONDERS = {"01-hikari": "kranich", "02-tane": "grasmuecke", "03-hikari": "vorhang", "04-tane": "kuckuck", "05-tane": "bruecke", "06-tane": "falter", "07-tane": "eber", "08-hikari": "mond", "08-tane": "gaense", "09-tane": "schale", "10-tane": "hirsch", "11-hikari": "dichter", "11-tane": "schwalbe", "11-kasu": "gewitter", "12-hikari": "phoenix"}
PFLANZEN = [None, "kiefer", "pflaume", "kirsche", "glyzinie", "iris", "pfingstrose", "klee", "huegel", "kiku", "ahorn", "weide", "paulownie"]


def teile(k):
    """01-kasu-2 → Monat 1, Art kasu, Nummer 2, Motiv None"""
    m, art, *n = k.split("-")
    return int(m), art, int(n[0]) if n else 1, BESONDERS.get(k)


def passe(im, w=None, h=None, drehen=0, spiegeln=False):
    """Figur auf Breite oder Höhe bringen, gedreht und gespiegelt."""
    if spiegeln:
        im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    f = min(x for x in (w and w / im.width, h and h / im.height) if x)
    im = im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS)
    return im.rotate(drehen, Image.BICUBIC, expand=True) if drehen else im


def lege(auf, im, x, y):
    """Mitte der Figur auf x, y"""
    auf.alpha_composite(im, (0, 0)) if im.size == auf.size else _lege(auf, im, round(x - im.width / 2), round(y - im.height / 2))


def _lege(auf, im, x, y):
    blatt = Image.new("RGBA", auf.size)
    blatt.paste(im, (x, y))
    auf.alpha_composite(blatt)


def _streifen(ordner, namen, ziel):
    # dreifache Größe von .lights in style.css: 39 von 43 px breit, 64 hoch, Ecken rund
    maske = Image.new("L", (117 * 4, 192 * 4))
    ImageDraw.Draw(maske).rounded_rectangle((0, 0, 117 * 4 - 1, 192 * 4 - 1), 6 * 4, fill=255)
    maske = maske.resize((117, 192), Image.LANCZOS)
    aus = Image.new("RGBA", (129 * len(namen), 192))
    for i, n in enumerate(namen):
        aus.paste(Image.open(ordner / f"{n}.webp").convert("RGB").resize((117, 192), Image.LANCZOS), (129 * i + 6, 0), maske)
    aus.save(ordner / f"{ziel}.webp", "WEBP", quality=90, method=6)


def _eine(auftrag):
    k, male, ordner, guete = auftrag
    im = male(k).convert("RGB")
    im.save(ordner / f"{k}.webp", "WEBP", quality=guete, method=6)
    im.resize((400, 656), Image.LANCZOS).save(ordner / "klein" / f"{k}.webp", "WEBP", quality=guete, method=6)


def schreibe(id, male, quellen, guete=84):
    """male(karte) → Bild in 976 × 1600"""
    rastern()
    ordner = VENDOR / f"cards-{id}"
    (ordner / "klein").mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(6) as p:
        list(p.map(_eine, [(k, male, ordner, guete) for k in KARTEN]))
    _streifen(ordner, [k for k in KARTEN if k.endswith("hikari")], "lichter")
    _streifen(ordner, [k for k in KARTEN if k.endswith("tane")], "tane")
    (ordner / "SOURCES.txt").write_text(quellen, encoding="utf-8")
    for f in ordner.glob("*.svg"):
        f.unlink()  # die Fassung davor
    print(id, round(sum(f.stat().st_size for f in ordner.rglob("*.webp")) / 1024), "KiB")
