"""Kartendesign „Klar“, für Anfänger: Der Monat füllt als riesige Ziffer die Karte, davor steht das Motiv in natürlichen Farben.
Kasu zeigen ihre Pflanze so oft, wie ihre Nummer sagt. Unten der Wert, daneben kleine Zeichen: Schale (Blumen- und Mondschau),
drei Punkte (Eber, Hirsch, Falter), Schirm (Regenmann).

    python tools/kartendesigns/klar.py          schreibt vendor/cards-klar
"""
import functools, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
from ausgabe import *
from figuren import FARBEN, figur, schleife

SCHRIFT = VENDOR / "fonts" / "bricolage-grotesque-variable.woff2"
#          Papier    Ziffer
TOENE = [None, ("#f3efdc", "#8fb58a"), ("#fbeee6", "#e79a94"), ("#fdf0ef", "#f3b3c2"), ("#f3f0f6", "#b3a5d6"), ("#eef3ee", "#8fbcc4"), ("#fbefe9", "#f0a58c"),
         ("#f5f1e0", "#cdb765"), ("#e9edf2", "#7f94b3"), ("#fbf3da", "#efc24e"), ("#faeede", "#eb9a55"), ("#edf1e8", "#93a98d"), ("#f0edf5", "#a594c4")]
GRUEN = [None, "#1f5f45", "#5b4636", "#5b4636", "#3d7a4b", "#2f7050", "#2c6a48", "#4a7f45", "#5d7f4a", "#2f6b46", "#b5502c", "#3f7f52", "#3a7a52"]
ROT = {4: "#7d63b8", 7: "#b8478f", 12: "#7d63b8"}


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


@functools.lru_cache(None)
def ziffer(t, hoch):
    """Ziffern in der Hausschrift, fett, auf die Höhe gebracht"""
    f = ImageFont.truetype(str(TTF()), 1000)
    f.set_variation_by_axes([800])
    x0, y0, x1, y1 = f.getbbox(t)
    m = Image.new("L", (x1 - x0, y1 - y0))
    ImageDraw.Draw(m).text((-x0, -y0), t, font=f, fill=255)
    return m.resize((round(m.width * hoch / m.height), hoch), Image.LANCZOS)


@functools.lru_cache(None)
def TTF():
    import tempfile, pathlib, os
    from fontTools.ttLib import TTFont
    z = pathlib.Path(tempfile.gettempdir()) / f"hanafuda-bricolage-{os.getpid()}.ttf"
    s = TTFont(SCHRIFT)
    s.flavor = None
    s.save(z)
    return z


def umgefaerbt(im, von, nach):
    a = np.array(im).astype(float)
    a[np.abs(a[..., :3] - FARBEN[von]).max(2) < 40, :3] = rgb(nach)
    return Image.fromarray(a.astype(np.uint8))


def natur(im, monat):
    """Das Dunkelgrau der Vorlage wird zur Farbe des Laubs, einzelne Rottöne zur Farbe der Blüte"""
    a = np.array(im).astype(float)
    for von, nach in [("dunkel", GRUEN[monat])] + ([("rot", ROT[monat])] if monat in ROT else []):
        d = np.abs(a[..., :3] - FARBEN[von]).max(2)
        a[d < 26, :3] = rgb(nach)
    return Image.fromarray(a.astype(np.uint8))


def aufkleber(im, papier, rand=13):
    """Rand in Papierfarbe, damit sich die Figur von der Ziffer abhebt"""
    p = rand + 4
    gross = Image.new("RGBA", (im.width + 2 * p, im.height + 2 * p))
    gross.paste(im, (p, p))
    a = np.array(gross.getchannel("A")) > 90
    r = np.clip(rand + .5 - nd.distance_transform_edt(~a), 0, 1) * 255
    unten = Image.new("RGBA", gross.size, papier)
    unten.putalpha(Image.fromarray(r.astype(np.uint8)))
    unten.alpha_composite(gross)
    return unten


def buehne(monat):
    papier, farbe = TOENE[monat]
    im = Image.new("RGBA", (W, H), papier)
    def setze(t, hoch, x, y):
        z = ziffer(t, hoch)
        im.paste(Image.new("RGBA", z.size, farbe), (round(x - z.width / 2), round(y - z.height / 2)), z)
    if monat < 10:
        setze(str(monat), 1330 if monat != 1 else 1380, W / 2, 790)
    else:
        setze("1", 800, 215, 455)
        setze(str(monat - 10), 800, 655 if monat != 11 else 610, 1010)
    return im


def pflanze(monat, rot=True):
    if monat == 10 and rot:
        return umgefaerbt(figur("ahorn"), "gelb", "#d8391f")
    return natur(figur(PFLANZEN[monat]), monat)


# Lage der Pflanzen auf den Kasu: x, y, Breite, Drehung, gespiegelt
KASU = {
    (4, 1): [(488, 660, 380, 0, 0)], (4, 2): [(310, 560, 300, 4, 0), (690, 760, 300, -4, 1)],
    (7, 1): [(500, 780, 620, 0, 0)], (7, 2): [(330, 680, 470, 8, 0), (690, 940, 470, -10, 1)],
    (1, 1): [(530, 1100, 520, 0, 0)], (1, 2): [(730, 1150, 470, 0, 0), (380, 1330, 290, 0, 0)],
    (5, 1): [(488, 820, 860, 0, 0)], (5, 2): [(400, 560, 640, 6, 0), (570, 1060, 640, -5, 1)],
    (9, 1): [(488, 800, 820, 0, 0)], (6, 1): [(488, 800, 860, 0, 0)], (6, 2): [(350, 540, 560, 0, 0), (620, 1060, 560, 10, 1)], (9, 2): [(350, 540, 540, 0, 0), (620, 1060, 540, 20, 1)],
    (10, 1): [(488, 790, 830, -20, 0)], (10, 2): [(340, 540, 560, 14, 0), (620, 1060, 560, -30, 1)],
    (2, 1): [(488, 800, 800, 0, 0)], (2, 2): [(330, 560, 520, 0, 0), (640, 1060, 520, 30, 0)],
    (3, 1): [(488, 800, 820, 0, 0)], (3, 2): [(330, 560, 520, 0, 0), (640, 1060, 520, 34, 0)],
    (12, 1): [(500, 780, 700, 0, 0)], (12, 2): [(320, 700, 440, 0, 0), (690, 880, 440, 0, 1)], (12, 3): [(250, 850, 340, 0, 0), (520, 560, 340, 0, 1), (745, 960, 340, 0, 0)],
}


def male(k):
    monat, art, nummer, motiv = teile(k)
    papier = TOENE[monat][0]
    im = gewitter() if motiv == "gewitter" else buehne(monat)
    setze = lambda f, x, y, breit=None, hoch=None, dreh=0, sp=False: lege(im, aufkleber(passe(f, breit, hoch, dreh, sp), papier), x, y)
    F = lambda n: natur(figur(n), monat)
    if motiv == "kranich":
        setze(pflanze(1), 830, 1300, 330)
        setze(figur("kranich"), 420, 800, hoch=1130)
    elif motiv == "grasmuecke":
        setze(figur("pflaume"), 215, 1180, 330, dreh=-12)
        setze(figur("pflaume"), 800, 330, 250, dreh=20)
        setze(figur("grasmuecke"), 480, 740, 860)
    elif motiv == "vorhang":
        for x, y, b in ((215, 330, 330), (530, 250, 280), (790, 420, 320), (440, 560, 260)):
            setze(figur("kirsche"), x, y, b, dreh=x % 50)
        v = passe(umgefaerbt(figur("vorhang"), "rosa", "#ffffff"), 1000)
        lege(im, v.crop((0, 0, v.width, v.height - 90)).resize((1000, 1150)), 488, 1026)
    elif motiv == "kuckuck":
        setze(pflanze(4), 800, 1010, 210, dreh=-4)
        setze(figur("kuckuckmond"), 470, 640, 860)
    elif motiv == "bruecke":
        setze(pflanze(5), 470, 520, 780)
        setze(figur("bruecke"), 500, 1080, 900)
    elif motiv == "falter":
        setze(pflanze(6), 640, 1120, 560)
        setze(figur("falter1"), 360, 420, 640)
        setze(figur("falter2"), 620, 800, 480, dreh=-10)
    elif motiv == "eber":
        setze(pflanze(7), 730, 560, 420, dreh=-12, sp=True)
        setze(figur("eber"), 470, 940, 880)
    elif motiv == "mond":
        h = passe(F("huegel"), W)
        lege(im, passe(figur("mond"), 660), 488, 560)
        lege(im, h, 488, 1600 - h.height / 2)
    elif motiv == "gaense":
        h = passe(F("huegel"), W)
        lege(im, h, 488, 1700 - h.height / 2)
        setze(figur("gans2"), 610, 270, 560)
        setze(figur("gans2"), 330, 560, 560)
        setze(figur("gans2"), 650, 830, 560)
    elif motiv == "schale":
        setze(pflanze(9), 330, 470, 560)
        setze(figur("schale"), 560, 1000, 760)
    elif motiv == "hirsch":
        setze(pflanze(10), 700, 330, 470, dreh=10)
        setze(figur("ahorn"), 850, 1330, 260, dreh=60)
        setze(figur("hirsch"), 430, 850, hoch=1080)
    elif motiv == "dichter":
        setze(natur(figur("weide"), 11), 150, 470, 270)
        setze(figur("dichter"), 520, 720, hoch=1080)
        setze(figur("frosch"), 775, 1290, 300, sp=True)
    elif motiv == "schwalbe":
        setze(natur(figur("weide"), 11), 760, 420, 320, sp=True)
        setze(figur("schwalbe"), 470, 800, 780)
    elif motiv == "gewitter":
        pass
    elif motiv == "phoenix":
        setze(pflanze(12), 250, 1170, 300)
        p = aufkleber(passe(figur("phoenix"), 1000), papier)
        lege(im, p, 492, p.height / 2 - 40)
    elif art == "tanzaku":
        p = pflanze(monat) if monat != 8 else F("huegel")
        breit = {1: 330, 4: 250, 7: 420, 11: 330, 12: 330}.get(monat, 520)
        band = passe(schleife(k), None, 1120)
        links = schleife(k).getpixel((60, 60))[3] > 0
        if monat == 1:
            setze(p, 770, 1210, 420)
            setze(p, 380, 1380, 250)
        else:
            setze(p, 660 if links else 316, 420, breit, dreh=8, sp=not links)
            setze(p, 330 if links else 646, 1110, round(breit * .8), dreh=-14, sp=links)
        lege(im, band, 488, 730)
    elif monat == 8:
        h = passe(F(f"0{monat}-kasu-{nummer}"), W + 60)
        lege(im, h, 488, 1620 - h.height / 2)
    else:
        for i, (x, y, b, d, sp) in enumerate(KASU[monat, nummer]):
            setze(pflanze(monat, i == 0), x, y, b, dreh=d, sp=bool(sp))
    fuss(im, k)
    return im


def gewitter():
    """November-Kasu: Das Unwetter der Vorlage ist nur durch die Ziffer zu sehen"""
    im = Image.new("RGBA", (W, H), "#f3e3d6")
    szene = passe(natur(figur("11-kasu"), 11), 1010)
    bild = Image.new("RGBA", (W, H))
    bild.paste(szene.resize((1010, 1640)), (-17, -20))
    for x, y in ((250, 560), (690, 960)):
        z = ziffer("1", 1060)
        maske, rand = Image.new("L", (W, H)), Image.new("L", (W, H))
        maske.paste(z, (round(x - z.width / 2), round(y - z.height / 2)))
        rand = Image.fromarray(((nd.distance_transform_edt(np.array(maske) < 128) < 13) * 255).astype(np.uint8))
        im.paste(Image.new("RGBA", (W, H), "#111"), (0, 0), rand)
        im.paste(bild, (0, 0), maske)
    return im


def fuss(im, k):
    """Wert der Karte und Zeichen für die Kombinationen"""
    monat, art, _, motiv = teile(k)
    wert = {"hikari": 20, "tane": 10, "tanzaku": 5, "kasu": 1}[art]
    farbe = {"hikari": "#c8102e", "tane": "#111111", "kasu": "#ffffff"}.get(art) or {"gedicht": "#d8201f", "rot": "#d8201f", "blau": "#5d508f"}[SCHLEIFEN[monat]]
    d = ImageDraw.Draw(im)
    x, y = 136, 1462
    if art == "tanzaku":
        d.polygon([(x - 80, y - 96), (x + 80, y - 96), (x + 80, y + 96), (x, y + 58), (x - 80, y + 96)], fill=farbe, outline="#111", width=9)
        y -= 18
    else:
        d.ellipse((x - 92, y - 92, x + 92, y + 92), fill=farbe, outline="#111", width=9)
    z = ziffer(str(wert), 84 if wert < 10 else 78)
    im.paste(Image.new("RGBA", z.size, "#111" if art == "kasu" else "#fff"), (round(x - z.width / 2), round(y - z.height / 2)), z)
    x, y = 296, 1462
    if motiv in ("vorhang", "mond", "schale"):
        lege(im, passe(aufkleber(figur("schale"), "#fff", 24), 150, None, 28), x, y)
    if motiv in ("eber", "hirsch", "falter"):
        for i in range(3):
            d.ellipse((x - 62 + i * 46, y - 18, x - 26 + i * 46, y + 18), fill="#111", outline="#fff", width=4)
    if motiv == "dichter":
        s = figur("dichter")
        s = s.crop((round(s.width * .22), 0, s.width, round(s.height * .163)))  # der Schirm
        lege(im, passe(aufkleber(s, "#fff", 24), 170), x, y)


QUELLEN = """Kartendesign „Klar“: 48 WebP-Dateien (dazu klein/), für Anfänger: der Monat als große Ziffer, davor das Motiv, unten der Wert der Karte

Urheber:  Louie Mantia; bearbeitet von すけじょ (Fassungen "Alt"); für diese App freigestellt, umgefärbt und neu zusammengestellt
Lizenz:   Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), wie die Vorlage
          https://creativecommons.org/licenses/by-sa/4.0/
Vorlagen: vendor/cards-mantia, Quellen dort in SOURCES.txt
Ziffern:  Bricolage Grotesque, SIL Open Font License 1.1, s. vendor/fonts/LICENSE-BricolageGrotesque.txt
Quelle:   erzeugt mit hanafuda/tools/kartendesigns/klar.py
"""
if __name__ == "__main__":
    schreibe("klar", male, QUELLEN)
