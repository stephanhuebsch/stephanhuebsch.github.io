"""Kartendesign „Ukiyo-e“: 48 Karten aus echten Farbholzschnitten von Hiroshige, Hokusai und ihren Zeitgenossen.

Nichts ist nachgezeichnet: Jede Karte ist ein Ausschnitt aus dem Scan eines gemeinfreien Drucks (Art Institute of Chicago, The Met, beide CC0),
manche mit einer Figur aus einem zweiten Druck. Gedichte, Signaturen und Siegel sind mit dem Papier daneben überdeckt, Papierton und Farbtiefe
sind angeglichen. Die Schriftbänder sind die der Werkstatt Akada (vendor/cards-holzschnitt/). Die Arbeit macht drucke.py.

Aufruf:  UKIYOE=<Ordner mit den Scans> ESRGAN=<Ordner mit realesrgan-ncnn-vulkan> python3 ukiyoe.py          alle Karten schreiben
         UKIYOE=… python3 ukiyoe.py --probe <Ordner> 04 11-hikari                                             einzelne als PNG ansehen
Die Scans heißen <Nummer>.jpg wie in QUELLEN. AIC: https://www.artic.edu/iiif/2/<Bild>/full/3000,/0/default.jpg (kleinere in voller Breite),
eins nach dem anderen laden. Met (m…): das Originalbild von der Seite des Werks.
"""
import concurrent.futures as cf, inspect, pathlib, re, sys, zlib
import numpy as np
from PIL import Image
from drucke import IH, IW, TEIL, auf, band, bild, blattrand, feld, figur, flaeche, groesser, lade, rahmen, schnitt, stimme, tilge

QUELLEN = {  # Nummer: Künstler, Titel, Bild beim AIC oder Seite beim Met
 "3645": ("Utagawa Hiroshige", "Cuckoo, Pine Brach, and Full Moon", "002f1cf2-a500-4dd6-30f8-2dc44e2ad397"),
 "13229": ("Utagawa Hiroshige II (Shigenobu)", "Night Rain at the Paulownia Grove at Akasaka (Akasaka Kiribatake uchu yukei), from the series \"One Hundred Famous Views of Edo (Meisho Edo hyakkei)\"", "24c732cd-dad6-7d5a-a034-238169c1d790"),
 "20985": ("Suzuki Harunobu", "Bush Clover (Hagi), from an untitled series of Flowers", "e592d08e-1c4a-ef35-eac3-9945d6d5a84d"),
 "21337": ("Isoda Koryusai", "Phoenix Flying Over Waves in front of Morning Sun", "b908d97c-44f8-06fc-74b0-618ebae55d91"),
 "22820": ("Utagawa Hiroshige", "A Cuckoo Against the Moon", "ce9d0c00-a7fe-c773-bcf5-f069ad2d1e69"),
 "23589": ("Totoya Hokkei", "Ono no Tofu, from the series \"A Gathering of the Elders of Poetry (Shoshikai bantsuzuki)\"", "5a7cc215-42bb-d093-6abd-fb93c3afda3a"),
 "25091": ("Katsushika Hokusai", "Canary and Peony, from an untitled series", "90683f60-b8f8-f8d7-2e2f-4c4b8efe7b74"),
 "25093": ("Katsushika Hokusai", "Bullfinch and Weeping Cherry (Uso, shidarezakura), from an untitled series of flowers and birds", "9d3c9469-898a-d574-b633-50bd9bbf928d"),
 "25110": ("Katsushika Hokusai", "Chrysanthemum and Horsefly, from an untitled series of Large Flowers", "e81e632c-2e27-d79c-527d-365519796f9f"),
 "25113": ("Katsushika Hokusai", "Peonies and Butterfly, from an untitled series of large flowers", "0ca42060-6e7c-7565-4745-9b396731b53e"),
 "25117": ("Katsushika Hokusai", "Hydrangea and Swallow, from an untitled series of large flowers", "9bc87079-663c-f320-2da5-29dcd86c68f4"),
 "25178": ("Katsushika Hokusai", "Ancient View of the Eight-planked Bridge in Mikawa Province (Mikawa no Yatsuhashi no kozu), from the series \"Unusual Views of Famous Bridges in Various Provinces (Shokoku meikyo kiran)\"", "e85fb4d8-f243-74d9-2364-8b8bc001d9bf"),
 "25961": ("Utagawa Hiroshige", "White heron and iris", "294dcf67-3315-4d12-98b5-d8d66323ef36"),
 "26000": ("Utagawa Hiroshige II (Shigenobu)", "Canary and wisteria", "0bed7592-7078-8cab-94c4-88bf38688863"),
 "26210": ("Utagawa Hiroshige", "Bush warbler and plum", "2987363c-d0a9-f72d-c2ff-062ddf53efa6"),
 "26735": ("Utagawa Hiroshige", "Sparrows and wisteria", "2d966c23-9b3f-603f-ecab-7392f93678ae"),
 "26736": ("Utagawa Hiroshige", "Warbler on plum branch", "ee1e638a-8b76-d076-b00b-aa4a5228a754"),
 "32276": ("Katsushika Hokusai", "Iris and Grasshopper, from an untitled series of large flowers", "5d26ec26-2cb5-fbe8-ff34-acc4a9b5765b"),
 "33398": ("Katsushika Hokusai", "Iris, from The Picture Book of Realistic Paintings of Hokusai (Hokusai shashin gafu)", "db2d0fbb-ad75-b038-cb41-add27d395175"),
 "34079": ("Utagawa Hiroshige", "The Paulownia Grove at Akasaka (Akasaka Kiribatake), from the series \"One Hundred Famous Views of Edo (Meisho Edo hyakkei)\"", "e2824a83-4d4a-4905-104e-9b48c68cfd51"),
 "47675": ("Utagawa Hiroshige", "Chrysanthemums", "aed78ce0-72a8-021c-5acf-8d014b0f1ef1"),
 "56198": ("Utagawa Hiroshige", "Swallow and wisteria", "c7987590-455e-eebd-d124-0b40e74542a0"),
 "57703": ("Niwa Tokei", "A Pine Tree and Camellias", "9052e70a-ec86-f79e-94db-a2f5151d38d6"),
 "77320": ("Utagawa Hiroshige", "Crane, waves, and rising sun", "26c90033-8ef6-0c22-5570-6f3dbe84a033"),
 "77331": ("Katsushika Hokusai", "Shower Below the Summit (Sanka hakuu), from the series \"Thirty-Six Views of Mount Fuji (Fugaku sanjurokkei)\"", "d00ee3ae-f8f1-6a79-d912-cf5dc8ba1701"),
 "80860": ("Utagawa Hiroshige", "Flying geese and full moon", "2db114c2-3360-cd01-9fa9-6e0e76486ce1"),
 "88426": ("Utagawa Hiroshige", "Blossoming plum branches", "00a6b62b-53fe-f952-9d48-b3ce733fb8a4"),
 "88525": ("Utagawa Hiroshige", "Bird on maple branch", "e78e852d-da95-88b1-51f3-5336d0802486"),
 "88531": ("Utagawa Hiroshige", "Java sparrow on plum branch", "0f21deda-c41f-a167-3aec-0c18bd1c8a96"),
 "88848": ("Utagawa Hiroshige", "Sparrows and bush clover", "e7217821-6fb7-44bf-f68f-bc3eb79c351b"),
 "88853": ("Utagawa Hiroshige", "Great tit on cherry blossom branch", "1cdad7a6-c9c8-7c00-90a8-4ed12f400f06"),
 "103330": ("Baien Nozato", "Deer in Autumn Grasses under the Full Moon", "c1cfa5b4-8c26-6ca6-9297-3ee0f6e23a5c"),
 "105935": ("Ogata Gekko", "Full Moon and Autumn Flowers by the Stream", "41587c9a-8b39-fdbb-c30f-d3ddd2a15610"),
 "110739": ("Kitagawa Utamaro", "Cherry Blossom Banquet (Oka no utage)", "527893b5-ccaa-df64-618d-fb68e9cc0ecf"),
 "127734": ("Kamisaka Sekka", "Autumn Color, from the series \"Worlds of Things (Momoyogusa)\"", "795a45a6-54b2-1aee-54d4-2693a1416e45"),
 "127736": ("Kamisaka Sekka", "Moon over Musashino, from the series \"Worlds of Things (Momoyogusa)\"", "01fa56d9-63c4-6b6c-2fb9-73e87538e870"),
 "127739": ("Kamisaka Sekka", "Willow and Cherry Branches, from the series \"Worlds of Things (Momoyogusa)\"", "4cb160a5-97e3-a652-3fef-3b268db1fcb1"),
 "m36741": ("Utagawa Hiroshige", "A Peacock Perched on a Maple Tree", "https://www.metmuseum.org/art/collection/search/36741"),
}


def sakeschale(breite):
    """Trinkschale aus Toyoshiges Blatt, aufgestellt; statt des Schauspielers roter Lack und eine Chrysantheme von Hokusai"""
    im = lade("schale"); w, h = im.size; a = feld(im).copy()
    innen = [(.435, .058), (.49, .11), (.557, .2), (.6, .3), (.632, .42), (.638, .52), (.622, .62), (.59, .72), (.55, .81), (.48, .893), (.44, .895), (.36, .865), (.275, .77), (.215, .64), (.195, .5), (.21, .37), (.255, .24), (.325, .14), (.4, .075)]
    aussen = [(.43, .046), (.47, .055), (.53, .1), (.6, .185), (.665, .29), (.71, .286), (.742, .39), (.755, .5), (.745, .58), (.73, .627), (.685, .615), (.655, .69), (.605, .78), (.545, .86), (.48, .902), (.44, .903), (.355, .872), (.265, .775), (.205, .64), (.182, .5), (.197, .365), (.245, .235), (.317, .13), (.4, .062)]
    P = lambda p: [(x * w, y * h) for x, y in p]
    mi, ma = flaeche((w, h), P(innen), 1.5), flaeche((w, h), P(aussen), 1.5); yy, xx = np.mgrid[0:h, 0:w]
    rot = np.median(a[int(.1 * h):int(.22 * h), int(.36 * w):int(.46 * w)].reshape(-1, 3), axis=0); st = a[int(.12 * h):int(.215 * h), int(.35 * w):int(.47 * w)]
    k = st - np.median(st.reshape(-1, 3), axis=0); k = np.concatenate([k, k[::-1]]); k = np.concatenate([k, k[:, ::-1]], 1); k = np.tile(k, (h // k.shape[0] + 1, w // k.shape[1] + 1, 1))[:h, :w]
    unten = np.clip((yy / h - .2) / .05, 0, 1) * mi; lack = rot + k - 26 * np.clip((xx / w - .3) / .3, 0, 1)[..., None]
    a = a * (1 - unten[..., None]) + lack * unten[..., None]
    f = np.clip((a - 128) * 1.12 + 118, 0, 255) * (1, .82, .78)
    r = Image.fromarray(np.dstack([np.clip(f, 0, 255), ma * 255]).astype(np.uint8), "RGBA").rotate(-90, expand=True)
    b = figur("25110", (.49, .42, .755, .70), 470, [(.5 + .47 * np.cos(t), .5 + .47 * np.sin(t)) for t in np.linspace(0, 6.28, 40)], (22, 60), voll=5, satt=1.3, tief=10).crop((0, 0, 470, 330 * 470 // 330)).resize((520, 285), Image.LANCZOS)
    r.alpha_composite(b, (round(r.width * .5 - 260), round(r.height * .40 - 142)))
    bx = r.getchannel("A").getbbox(); r = r.crop(bx); return r.resize((breite, round(breite * r.height / r.width)), Image.LANCZOS)


def k01h():
    a = schnitt("77320", .02, .005, .95, [(.84, .54, .97, .84, 10)], satt=1.35)
    f = figur("57703", (.33, 0, .70, .385), 640, [(0, 0), (1, 0), (1, .25), (.93, .62), (.6, .45), (.4, .98), (0, 1)], (14, 60), tief=10)
    return auf(a, f, IW - 440, -170)


def k01t():
    return band(schnitt("57703", .60, .015, .27), "gedicht", 70, 330, 1030)


def k01a():
    return schnitt("3645", .045, .43, .815, [(.78, .61, .97, .84, 10)])


def k01b():
    return schnitt("57703", .325, .014, .185, [(.32, .375, .45, .50, 12)], spiegeln=True)


def k02h():
    return schnitt("26736", .02, .075, .95, [(.08, .55, .26, .82, 10), (.80, .82, .93, .89, 10)])


def k02t():
    return band(schnitt("88426", .03, .42, .93, [(.82, .77, .97, .92, 10)]), "gedicht", 80, 200, 1030)


def k02a():
    return schnitt("26210", .05, .50, .85, [(.05, .62, .262, .86, 0), (.24, .75, .302, .83, 9)])


def k02b():
    return schnitt("88531", .025, .565, .37, satt=1.0, staerke=.35)


def k03h():
    return schnitt("vorhang", .115, .055, .33, satt=1.5, tief=10)


def k03t():
    return band(schnitt("88853", .665, .18, .322, [(.60, .04, .80, .49, 10), (.80, .04, .92, .41, 10)]), "yoshino", 60, 120, 1040)


def k03a():
    return schnitt("25093", .03, .02, .42)


def k03b():
    return schnitt("25093", .5, .4, .46, [(.49, .385, .73, .59, 0), (.73, .385, .87, .545, 0), (.485, .57, .56, .625, 0)])


def k04h():
    im = lade("22820"); q = tilge(feld(im).copy(), [(.17, .5, .23, .86, 0), (.225, .745, .70, .985, 0)]); h, w = q.shape[:2]  # Signatur und Fächergriff
    a = q[int(.02 * h):int(.02 * h) + round(.41 * w * IH / IW), int(.285 * w):int(.695 * w)]
    a = stimme(feld(groesser(bild(a), IW).resize((IW, IH), Image.LANCZOS)), blattrand(im))
    f = figur("26735", (.13, .1, .70, .73), 760, [(.44, .115), (.62, .11), (.74, .13), (1, .16), (1, .46), (.72, .54), (.37, .56), (.34, 1), (0, 1), (0, .5)], (26, 70), voll=5, satt=1.5, tief=10, spiegeln=True, lila=True)
    return auf(a, f, -70, 940)


def k04t():
    return band(schnitt("26000", .05, .45, .9, [(.05, .72, .26, .99, 18)]), "rot", 250, 330, 1030)


def k04a():
    return schnitt("56198", .555, .015, .42, satt=1.4)


def k04b():
    return schnitt("26735", .12, .035, .5, lila=.24)


def k05h():
    a = schnitt("25178", .60, .274, .285)
    f = figur("33398", (.045, .36, .46, .945), 1120, None, (22, 60), voll=6)
    return auf(a, f, -30, IH - f.height + 60)


def k05t():
    return band(schnitt("32276", .48, .1, .355, [(.83, .22, .92, .54, 0)]), "rot", 90, 90, 1030)


def k05a():
    return schnitt("33398", .455, .068, .335)


def k05b():
    return schnitt("25961", .40, .50, .57)


def k06h():
    return schnitt("25113", .565, .04, .38)


def k06t():
    return band(schnitt("25113", .355, .47, .205), "blau2", 90, 80, 1030)


def k06a():
    return schnitt("25091", .12, .02, .4)


def k06b():
    return schnitt("25091", .32, .597, .31)


def klee(breite, x, y):
    """Buschklee vom Sperlingsblatt, ohne Vögel und Gedicht"""
    a = schnitt("88848", .012, .03, .385, [(.19, .0, .32, .205, "zeile"), (.08, .19, .32, .72, 10), (.30, .35, .42, .75, 14), (.0, .955, .065, .995, 0)])
    k = figur("88848", (.72, .015, .985, .56), breite, [(0, 0), (1, 0), (1, .74), (.9, .8), (.8, .86), (.55, .82), (.4, .66), (.4, .52), (.62, .5), (.62, .4), (.3, .36), (0, .3)], dunkel=(70, 110))
    return auf(a, k, x, y)


def k07h():
    e = figur("bairei", (.05, .09, .95, .92), 1120, [(0, 0), (1, 0), (1, .62), (.95, .75), (.8, .73), (.8, 1), (0, 1)], (16, 60), voll=9, tief=10)
    return auf(klee(800, IW - 740, -20), e, -10, 660)


def k07t():
    return band(schnitt("88848", .585, .365, .245, [(.82, .5, .92, .92, 0)]), "rot2", 90, 90, 1030)


def k07a():
    return klee(1240, -210, -30)


def k07b():
    return schnitt("20985", .06, .53, .33, papier=(214, 208, 180), satt=1.45, tief=12)


def k08h():
    a = schnitt("105935", .41, .06, .46, [(.765, .6, .88, .82, 0)], papier=(232, 228, 206), satt=1.3, tief=10)
    f = figur("127736", (.36, .03, .86, 1), 1500, None, lokal=(9, 24), papier=(205, 203, 202), satt=1)
    return auf(a, f, -90, IH - f.height + 260)


def k08t():
    return schnitt("80860", .02, .2, .95, [(.05, .02, .35, .3, 10), (.5, .7, .7, .8, 10)], tief=10)


def k08a():
    return schnitt("127736", .02, .1, .33, staerke=.5)


def k08b():
    return schnitt("127736", .46, .02, .36, staerke=.5)


def k09h():
    a = schnitt("47675", .235, .02, .28)
    return auf(a, sakeschale(880), 60, 1010)


def k09t():
    return band(schnitt("25110", .37, .05, .24), "blau2", 90, 480, 1030)


def k09a():
    return schnitt("25110", .045, .385, .24)


def k09b():
    return schnitt("47675", .565, .08, .28)


def k10h():
    a = schnitt("hirsch", .13, .19, .72, [(.0, .2, .125, .8, 8), (.84, .44, .96, .62, 6)], satt=1.6, tief=12)
    f = figur("m36741", (.42, .012, .985, .155), 900, [(.1, 0), (1, 0), (1, 1), (.3, 1), (.1, .6)], (0, 1), nurfarbe=(50, 80), satt=1.2)
    return auf(a, f, IW - 860, -60)


def k10t():
    return band(schnitt("88525", .02, .16, .355, satt=1.5), "blau", 330, 330, 1030)


def k10a():
    return schnitt("88525", .6, .54, .37, satt=1.6)


def k10b():
    return schnitt("127734", .005, .01, .3, satt=1.0)


def k11h():
    a = schnitt("23589", .165, .0, .80, [(.02, .02, .175, .63, 10), (.55, .02, .80, .285, 5), (.80, .02, .93, .18, 5), (.18, .76, .3, .87, 8), (.815, .68, .91, .915, 0)], oben=.19, papier="rand", satt=1.35, tief=12)
    f = figur("127739", (.5, .012, .95, .72), 820, [(0, 0), (1, 0), (1, 1), (.75, 1), (.62, .8), (.3, .78), (0, .78)], dunkel=(95, 135), satt=1.2); g = figur("23589", (.1, .47, .185, .59), 230, None, (14, 50), papier=None, satt=1.7, tief=14)
    return auf(auf(a, f, -210, -150), g, 20, 1140)


def k11s():
    a = schnitt("127739", .53, .015, .212)
    f = figur("25117", (.70, .1, .95, .48), 640, None, (45, 90), spiegeln=True)
    return auf(a, f, 50, 900)


def k11t():
    return band(schnitt("127739", .285, .015, .19), "rot2", 330, 300, 1030)


def k11a():
    return schnitt("77331", .64, .185, .315, papier="rand")


def k12h():
    return schnitt("21337", .10, .01, .77, [(.88, .47, .97, .62, 0)], satt=1.5, tief=14)


def k12a():
    return schnitt("34079", .27, .025, .43, papier="rand")


def k12b():
    return schnitt("34079", .5, .215, .46, papier="rand")


def k12c():
    return schnitt("13229", .17, .38, .5, papier="rand")

KARTEN = {"01-hikari": k01h, "01-tanzaku": k01t, "01-kasu-1": k01a, "01-kasu-2": k01b, "02-tane": k02h, "02-tanzaku": k02t, "02-kasu-1": k02a, "02-kasu-2": k02b,
 "03-hikari": k03h, "03-tanzaku": k03t, "03-kasu-1": k03a, "03-kasu-2": k03b, "04-tane": k04h, "04-tanzaku": k04t, "04-kasu-1": k04a, "04-kasu-2": k04b,
 "05-tane": k05h, "05-tanzaku": k05t, "05-kasu-1": k05a, "05-kasu-2": k05b, "06-tane": k06h, "06-tanzaku": k06t, "06-kasu-1": k06a, "06-kasu-2": k06b,
 "07-tane": k07h, "07-tanzaku": k07t, "07-kasu-1": k07a, "07-kasu-2": k07b, "08-hikari": k08h, "08-tane": k08t, "08-kasu-1": k08a, "08-kasu-2": k08b,
 "09-tane": k09h, "09-tanzaku": k09t, "09-kasu-1": k09a, "09-kasu-2": k09b, "10-tane": k10h, "10-tanzaku": k10t, "10-kasu-1": k10a, "10-kasu-2": k10b,
 "11-hikari": k11h, "11-tane": k11s, "11-tanzaku": k11t, "11-kasu": k11a, "12-hikari": k12h, "12-kasu-1": k12a, "12-kasu-2": k12b, "12-kasu-3": k12c}


def male(k):
    return rahmen(KARTEN[k](), zlib.crc32(k.encode()))


def drucke_von(k):
    """Nummern der Drucke, aus denen eine Karte besteht"""
    text = inspect.getsource(KARTEN[k])
    for f in (sakeschale, klee):
        if f.__name__ + "(" in text: text += inspect.getsource(f)
    namen = [TEIL[n][0] if n in TEIL else n for n in re.findall(r'(?:schnitt|figur|lade)\("(\w+)"', text)]
    return list(dict.fromkeys(namen))


def quellen():
    z = ["Hanafuda aus Farbholzschnitten von Hiroshige, Hokusai und ihren Zeitgenossen", "",
         "Bilder:   Scans des Art Institute of Chicago (www.artic.edu) und des Metropolitan Museum of Art (www.metmuseum.org)",
         "Lizenz:   gemeinfrei (CC0). Der Eber ist gemeinfrei (Wikimedia Commons)",
         "Änderung: Ausschnitte im Kartenformat, einige mit einer Figur aus einem zweiten Druck. Gedichte, Signaturen und Siegel mit dem Papier daneben überdeckt,",
         "          Papierton und Farben angeglichen, verblasstes Violett der Glyzinie aufgefrischt, zu kleine Ausschnitte mit Real-ESRGAN (realesrgan-x4plus) vergrößert, Rahmen neu.",
         "          In der Sakeschale steht statt eines Schauspielers eine Chrysantheme.",
         "Bänder:   Hanafuda der Werkstatt Akada, Kyoto (gemeinfrei), siehe cards-holzschnitt/SOURCES.txt", "",
         "Drucke je Karte:"]
    z += [f"{k + '.webp':18} {', '.join(drucke_von(k))}" for k in KARTEN] + ["", "Verzeichnis:"]
    for n, (wer, was, wo) in QUELLEN.items():
        z.append(f"{n:8} {wer}: {was}\n         " + (wo if n[0] == "m" else f"https://www.artic.edu/artworks/{n}"))
    z.append("bairei   Kōno Bairei: Wild Boar, aus der Reihe Bairei Gadan\n         https://commons.wikimedia.org/wiki/File:Wild_Boar_by_K%C5%8Dno_Bairei.jpg")
    return "\n".join(z) + "\n"


def _probe(a):
    male(a[0]).save(pathlib.Path(a[1]) / f"{a[0]}.png")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--probe"]:
        ks = [k for k in KARTEN if any(k.startswith(x) for x in sys.argv[3:] or [""])]
        with cf.ProcessPoolExecutor(5) as p:
            list(p.map(_probe, [(k, sys.argv[2]) for k in ks]))
    else:
        from ausgabe import schreibe
        schreibe("ukiyoe", male, quellen(), 78)
