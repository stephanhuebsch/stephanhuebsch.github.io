"""Druckt die Spielregeln auf je eine Seite A4: regeln/<spiel>-<sprache>.pdf, zum Herunterladen unter „Spielregeln“.

    python tools/regelblatt/regelblatt.py                    alle
    python tools/regelblatt/regelblatt.py koi-koi en         nur dieses

Die Texte holt es aus der App selbst, mit den voreingestellten Regeln. Ändern sich Regeln oder ihre Texte, einfach neu ausführen; was
nur auf dem Papier steht, steht unten in PAPIER. Passt etwas nicht mehr auf die Seite, sagt es das. Braucht cairosvg, Pillow, playwright mit Chromium
und eine japanische Schrift auf dem Rechner (Noto Sans CJK JP).
"""
import base64, functools, http.server, io, json, pathlib, re, sys, threading
import cairosvg
from PIL import Image
from playwright.sync_api import sync_playwright

APP = pathlib.Path(__file__).resolve().parents[2]
ADRESSE = "stephanhuebsch.github.io/hanafuda"

PAPIER = {
    "de": dict(vor="Jeder zieht eine Karte: Wer den frühesten Monat hat, wird Geber und beginnt. Der Geber teilt jedem acht Karten aus und legt acht offen auf den Tisch. Der Rest ist der verdeckte Stapel.",
               vor3="Jeder zieht eine Karte: Wer den frühesten Monat hat, wird Geber und beginnt. Der Geber teilt jedem sieben Karten aus und legt sechs offen auf den Tisch. Der Rest ist der verdeckte Stapel. Wer eine Runde gewinnt, gibt die nächste. Liegen vier Karten eines Monats auf dem Tisch, wird neu gegeben.",
               titel="Spielregeln für zwei", titel3="Spielregeln für drei", monate="Die zwölf Monate", arten=["Licht", "Tane", "Schleife", "Kasu"],
               punkte=["Kartenpunkte", "Kartenpunkt"], zaehlt="Mehrere Kombinationen zählen zusammen; von den Lichter-Kombinationen gilt nur die höchste.",
               weg="; tippe dazu auf deine Punktetafel", haus="Hausregeln", hausText="Koi-Koi wird nicht überall gleich gespielt. Vorher ausmachen, was gelten soll:",
               hausText3="Hier steht die vereinfachte Fassung des Herstellers Nintendo. Überliefert ist manches anders; vorher ausmachen, was gelten soll:",
               karten="Kartenbilder: Louie Mantia, bearbeitet von すけじょ, Wikimedia Commons, CC BY-SA 4.0. Dieses Blatt steht unter derselben Lizenz.",
               niemand="Hat in einer Runde niemand gewonnen, bekommt der Geber 1 Punkt und gibt noch einmal.", ohne="Kirschblütenschau und Mondschau zählen nicht."),
    "en": dict(vor="Each player draws a card: whoever has the earliest month becomes the dealer and goes first. The dealer gives each player eight cards and lays eight face up on the table. The rest form the face-down draw pile.",
               vor3="Each player draws a card: whoever has the earliest month becomes the dealer and goes first. The dealer gives each player seven cards and lays six face up on the table. The rest form the face-down draw pile. The winner of a round deals the next one. If four cards of one month lie on the table, the cards are dealt again.",
               titel="Rules for two players", titel3="Rules for three players", monate="The twelve months", arten=["Bright", "Tane", "Ribbon", "Kasu"],
               punkte=["card points", "card point"], zaehlt="Several combinations add up; of the bright combinations only the highest counts.",
               weg="; tap your score plate to do so", haus="House rules", hausText="Koi-Koi is not played the same everywhere. Agree beforehand on what applies:",
               hausText3="This is the simplified version by the maker Nintendo. Traditional rules differ in places; agree beforehand on what applies:",
               karten="Card pictures: Louie Mantia, edited by すけじょ, Wikimedia Commons, CC BY-SA 4.0. This sheet is under the same licence.",
               niemand="If nobody wins a round, the dealer scores 1 point and deals again.", ohne="Cherry Blossom Viewing and Moon Viewing do not count."),
    "ja": dict(vor="それぞれ札を1枚引き、月が一番早い人が親になります。親が先手です。親は8枚ずつ配り、場に8枚を表向きに並べます。残りは裏向きの山札にします。",
               vor3="それぞれ札を1枚引き、月が一番早い人が親になります。親が先手です。親は7枚ずつ配り、場に6枚を表向きに並べます。残りは裏向きの山札にします。局に勝った人が次の親です。場に同じ月の札が4枚あるときは、配り直します。",
               titel="二人で遊ぶときのルール", titel3="三人で遊ぶときのルール", monate="十二か月の札", arten=["光札", "タネ札", "短冊札", "カス札"],
               punkte=["点", "点"], zaehlt="複数の役は合計します。ただし光札の役は、いちばん高いものだけを数えます。",
               weg="その場合は自分の得点札をタップします。", haus="取り決め", hausText="こいこいのルールは地域や人によって違います。始める前に決めておきましょう。",
               hausText3="ここでは任天堂の簡略ルールを載せています。昔ながらのルールには違うところもあるので、始める前に決めておきましょう。",
               karten="札の絵：Louie Mantia、すけじょ改変、Wikimedia Commons、CC BY-SA 4.0。この用紙も同じライセンスです。",
               niemand="誰も勝たなかった局では、親に1文入り、続けて親をします。", ohne="花見で一杯と月見で一杯は数えません。"),
}
KARTEN = sorted(p.stem for p in (APP / "vendor/cards-mantia").glob("[01]*.svg"))


# ---------- Aus der App ----------
HOLEN = """async ([seite, spiel]) => {
  document.querySelector(`[data-rules="${seite}"]`).click();
  const texte = {}, artikel = document.querySelector(`article[data-page="${seite}"]`).cloneNode(true);
  artikel.querySelectorAll("[hidden]").forEach((n) => n.remove());
  for (const n of artikel.querySelectorAll("[data-t]")) texte[n.dataset.t] = n.innerHTML;
  const yaku = [...artikel.querySelectorAll(".yaku")].map((ul) => [...ul.children].map((li) => ({
    name: li.querySelector("strong").innerHTML, punkte: li.querySelector(".points").textContent, text: li.querySelector("p").innerHTML,
    karten: li.querySelector("[data-cards]")?.dataset.cards.split(" ") ?? [] })));
  const v = document.querySelector('script[type=importmap]'), map = JSON.parse(v.textContent).imports;
  const { t } = await import(new URL(map["./js/i18n.js"], location.href).href);
  const regel = {};
  for (const id of ["rain", "raise", "once", "brights", "boarDeer", "bothHands", "handBonus", "blowOut", "liability"]) regel[id] = [t(`rule.${id}.name`), t(`rule.${id}.note`)];
  return { texte, yaku, regel, monate: t("monthsShort"), pflanzen: t("plants") };
}"""


# ---------- Die Seite ----------
CSS = """
@font-face { font-family: "Yuji Syuku"; src: url(/vendor/fonts/yuji-syuku-subset.woff2); }
@font-face { font-family: "Bricolage Grotesque"; src: url(/vendor/fonts/bricolage-grotesque-variable.woff2); font-weight: 200 800; }
@page { size: 210mm 297mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html { font: 400 var(--pt)/1.36 "Bricolage Grotesque", "Noto Sans CJK JP", sans-serif; color: #221d19; -webkit-print-color-adjust: exact;
  text-rendering: geometricPrecision; /* sonst sitzt jeder Buchstabe auf ganzen Bildpunkten, und die Abstände stimmen nicht */ }
:lang(ja) { line-height: 1.5; }
body { width: 210mm; height: 297mm; padding: 8mm 11mm 6mm; display: flex; flex-direction: column; gap: var(--luecke); overflow: hidden; }
header { display: flex; align-items: flex-end; gap: 5mm; border-bottom: .5mm solid #c5301f; padding-bottom: 2mm; }
h1 { font: 700 25pt/1 "Bricolage Grotesque", "Noto Sans CJK JP"; letter-spacing: -.01em; }
header p { font-size: 11pt; line-height: 1.2; color: #655c53; }
header b { margin-left: auto; font: 400 23pt/1 "Yuji Syuku"; color: #c5301f; }
h2 { font-weight: 700; font-size: 1.22em; line-height: 1.2; color: #b3261e; margin-bottom: .7mm; }
h3 { font-weight: 700; font-size: 1em; margin: 1mm 0 .4mm; }
section + section { margin-top: var(--luecke); }
p + p, ul + p, ol + p { margin-top: .7mm; }
ul, ol { padding-left: 3.6mm; }
li + li { margin-top: .4mm; }
li::marker { color: #b3261e; font-weight: 700; }
img { display: block; width: var(--k); height: calc(var(--k) * 1.6393); border-radius: 6%; }
.monate { display: grid; grid-template-columns: repeat(6, 1fr); gap: 1.6mm 3.2mm; }
.monat > p { font-weight: 600; font-size: .95em; white-space: nowrap; margin-bottom: .4mm; }
.monat > p span { font-weight: 400; color: #655c53; }
.reihe { display: flex; gap: .6mm; }
.karte { display: grid; justify-items: center; gap: .6mm; }
.art { width: 2.1mm; height: 2.1mm; }
.legende { display: flex; gap: 5mm; align-items: center; margin-top: 1.4mm; }
.legende span { display: flex; gap: 1.2mm; align-items: center; }
.legende b { font-weight: 600; }
main { display: grid; grid-template-columns: var(--teilung); gap: 0 6mm; }
.yaku { list-style: none; padding: 0; }
.yaku li { display: grid; grid-template-columns: 1fr auto; column-gap: 2mm; padding: var(--zeile) 0; border-top: .2mm solid #d5cabb; margin: 0; break-inside: avoid; }
.yaku strong { font-weight: 600; }
.yaku .p { font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
.yaku p { font-size: .95em; line-height: 1.3; grid-column: 1; color: #453d36; margin: 0; }
.yaku .reihe { grid-column: 1 / -1; margin-top: .6mm; }
.yaku.neben li { grid-template-columns: minmax(0, 1fr) auto 14mm; align-content: center; min-height: calc(var(--k) * 1.6393 + var(--zeile) * 2 + .2mm); }
.yaku.neben .p { grid-column: 3; grid-row: 1; text-align: right; }
.yaku.neben .reihe { grid-column: 2; grid-row: 1 / 3; margin: 0; align-self: center; }
.yaku.neben img + img { margin-left: calc(var(--k) * var(--fach)); }
.yaku.knapp li { grid-template-columns: var(--namen) minmax(0, 1fr) auto; align-items: baseline; }
.yaku.knapp p { grid-column: 2; grid-row: 1; }
.yaku.knapp .p { grid-column: 3; }
.haus { list-style: none; padding: 0; columns: 2; column-gap: 6mm; margin-top: .8mm; }
.haus li { position: relative; padding-left: 4.4mm; margin: 0 0 .5mm; break-inside: avoid; }
.haus li::before { content: ""; position: absolute; left: 0; top: .5mm; width: 2.6mm; height: 2.6mm; border: .25mm solid #221d19; border-radius: .4mm; }
footer { margin-top: auto; display: flex; justify-content: space-between; gap: 6mm; font-size: 6.2pt; line-height: 1.3; color: #655c53; border-top: .2mm solid #d5cabb; padding-top: 1.4mm; }
footer b { font-weight: 600; color: #221d19; white-space: nowrap; }
"""
# Vier Zeichen statt vier Farben: Das Blatt soll auch schwarz-weiß gedruckt stimmen
FORMEN = {
    "hikari": '<path d="M5 0 6.5 3.4 10 3.8 7.4 6.2 8.1 10 5 8 1.9 10 2.6 6.2 0 3.8 3.5 3.4Z" fill="#b3261e"/>',
    "tane": '<circle cx="5" cy="5" r="4" fill="#221d19"/>',
    "tanzaku": '<path d="M3 0h4v10H3Z" fill="#221d19"/>',
    "kasu": '<circle cx="5" cy="5" r="3.2" fill="none" stroke="#221d19" stroke-width="1.3"/>',
}
art = lambda a: f'<svg class="art" viewBox="0 0 10 10">{FORMEN[a]}</svg>'


@functools.cache
def bild(k):
    """Als JPEG mit etwa 400 dpi: Als Vektor stünde jede Karte so oft in der Datei, wie sie vorkommt, das wären 2 MB"""
    png = cairosvg.svg2png(url=str(APP / f"vendor/cards-mantia/{k}.svg"), output_width=600)
    aus = io.BytesIO()
    Image.open(io.BytesIO(png)).convert("RGBA").resize((150, 246), Image.LANCZOS).convert("RGB").save(aus, "JPEG", quality=88, subsampling=0)
    return f'<img src="data:image/jpeg;base64,{base64.b64encode(aus.getvalue()).decode()}">'


reihe = lambda ks: f'<div class="reihe">{"".join(map(bild, ks))}</div>' if ks else ""


def monate(d, p, punkte=None):
    zellen = []
    rang = ["hikari", "tane", "tanzaku", "kasu"]
    for m in range(1, 13):
        ks = sorted((k for k in KARTEN if k.startswith(f"{m:02}-")), key=lambda k: (rang.index(k.split("-")[1]), k))
        name = d["monate"][m - 1] if d["lang"] == "ja" else f'{m} {d["monate"][m - 1]}'
        zellen.append(f'<div class="monat"><p>{name} <span>{d["pflanzen"][m - 1]}</span></p><div class="reihe">'
                      + "".join(f'<div class="karte">{bild(k)}{art(k.split("-")[1])}</div>' for k in ks) + "</div></div>")
    leg = "".join(f'<span>{art(a)}<b>{n}</b>{f" {w}{"" if d["lang"] == "ja" else " "}{p["punkte"][w == 1]}" if w else ""}</span>'
                  for a, n, w in zip(rang, p["arten"], punkte or [None] * 4))
    return f'<section><div class="monate">{"".join(zellen)}</div><div class="legende">{leg}</div></section>'


def yaku(liste, art="neben"):
    """neben: Karten neben dem Text · knapp: ohne Karten in einer Zeile"""
    return f'<ul class="yaku {art}">' + "".join(
        f'<li><strong>{y["name"]}</strong><span class="p">{y["punkte"]}</span><p>{y["text"]}</p>{reihe(y["karten"]) if art == "neben" else ""}</li>' for y in liste) + "</ul>"


def haus(p, text, regeln):
    return f'<section><h2>{p["haus"]}</h2><p>{text}</p><ul class="haus">' + "".join(f"<li>{r}</li>" for r in regeln) + "</ul></section>"


def teil(d, titel, *keys):
    t = d["texte"]
    return f"<section><h2>{t[titel]}</h2>" + "".join(k if k.startswith("<") else f"<p>{t[k]}</p>" for k in keys) + "</section>"


liste = lambda d, art, *keys: f"<{art}>" + "".join(f'<li>{d["texte"][k]}</li>' for k in keys) + f"</{art}>"


def koikoi(d, p):
    r = lambda i: f'<strong>{d["regel"][i][0]}:</strong> {d["regel"][i][1]}'
    links = (teil(d, "goal", "goalText") + teil(d, "setup", f'<p>{p["vor"]}</p>') + teil(d, "turn", liste(d, "ol", "turn1", "turn2"), "turnMatches")
             + teil(d, "stopOrKoi", "stopOrKoiText", liste(d, "ul", "stopText", "koiText"), "double7Text", "nextDealer")
             + teil(d, "special", liste(d, "ul", "specialSake", "specialInstant", "specialRedeal", "specialLast"))
             )
    unten = haus(p, p["hausText"], [p["ohne"], r("rain"), r("raise"), r("once"), r("brights"), p["niemand"]])
    rechts = f'<section><h2>{d["texte"]["combos"]}</h2><p style="margin-bottom:1mm">{p["zaehlt"]}</p>{yaku(d["yaku"][0])}</section>'
    return p["titel"], "花札", monate(d, p), links, rechts, unten


def hachihachi(d, p):
    t, r = d["texte"], (lambda i: f'<strong>{d["regel"][i][0]}:</strong> {d["regel"][i][1]}')
    weg = t["hhGoOn"].replace(p["weg"], "")
    assert weg != t["hhGoOn"], "PAPIER: weg passt nicht mehr zum Text hhGoOn"
    t["hhGoOn"] = weg
    faktor = f'<p>{t["hhDouble"].replace("<br>", ": " if d["lang"] != "ja" else "：")}<br>{t["hhFourfold"].replace("<br>", ": " if d["lang"] != "ja" else "：")}</p>'
    hand1, hand2, aus, besonders = d["yaku"]
    links = (teil(d, "goal", "hhGoalText") + teil(d, "setup", f'<p>{p["vor3"]}</p>') + teil(d, "hhField", "hhFieldText", faktor, "hhCarry")
             + teil(d, "turn", liste(d, "ol", "turn1", "turn2"), "turnMatches")
             + teil(d, "hhStop", "hhStopText", liste(d, "ul", "hhStopNow", "hhGoOn", "hhPayAlone")) + teil(d, "hhEnd", "hhEndText")
             + f'<section><p style="margin-bottom:1mm">{t["hhSpecialText"]}</p><div style="--namen:var(--kurz)">{yaku(besonders, "knapp")}</div></section>')
    unten = haus(p, p["hausText3"], [r(i).replace("オフのときは", "そうでなければ") for i in ("bothHands", "handBonus", "blowOut", "liability")]) # auf dem Papier gibt es keinen Schalter
    rechts = (f'<section><h2>{t["hhTaken"]}</h2><p style="margin-bottom:1mm">{t["hhTakenText"]}</p>{yaku(aus)}</section>'
              f'<section><h2>{t["hhHand"]}</h2><p>{t["hhHandText"]} {t["hhHandSum"]}</p><h3>{t["hhSameMonth"]}</h3>{yaku(hand1, "knapp")}<h3>{t["hhManyKasu"]}</h3>{yaku(hand2, "knapp")}</section>')
    return p["titel3"], "花札", monate(d, p, [20, 10, 5, 1]), links, rechts, unten


# Schriftgröße, Kartenbreiten, Abstände, Spalten: von Hand eingestellt, damit jede Sprache die Seite füllt
MASSE = {
    ("koi-koi", "de"): "--pt:8pt;--k:6.6mm;--mini:5.8mm;--luecke:2.3mm;--zeile:.5mm;--teilung:1fr 97mm;--fach:-.28",
    ("koi-koi", "en"): "--pt:8.2pt;--k:6.6mm;--mini:5.8mm;--luecke:2.6mm;--zeile:.5mm;--teilung:1fr 97mm;--fach:-.28",
    ("koi-koi", "ja"): "--pt:8.3pt;--k:6.6mm;--mini:5.9mm;--luecke:2.8mm;--zeile:.5mm;--teilung:1fr 97mm;--fach:-.28",
    ("hachi-hachi", "de"): "--pt:7.1pt;--k:6.6mm;--mini:4.8mm;--luecke:1.8mm;--zeile:.35mm;--teilung:1fr 97mm;--fach:-.4;--namen:33mm;--kurz:25mm",
    ("hachi-hachi", "en"): "--pt:7.2pt;--k:6.6mm;--mini:4.8mm;--luecke:1.9mm;--zeile:.4mm;--teilung:1fr 97mm;--fach:-.4;--namen:31mm;--kurz:25mm",
    ("hachi-hachi", "ja"): "--pt:7.5pt;--k:6.6mm;--mini:4.9mm;--luecke:2.1mm;--zeile:.45mm;--teilung:1fr 97mm;--fach:-.4;--namen:18mm;--kurz:12mm",
}
SPIELE = {"koi-koi": ("koikoi", koikoi), "hachi-hachi": ("hachihachi", hachihachi)}


class Leise(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def main(spiele, sprachen):
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Leise, directory=str(APP)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"
    (APP / "regeln").mkdir(exist_ok=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for lang in sprachen:
            stand = {"rev": 2, "language": lang, "sound": False, "music": False, "koikoi": {"rounds": 12}, "hachihachi": {"rounds": 12}}
            for seite in spiele:
                spiel, setzen = SPIELE[seite]
                c = b.new_context(service_workers="block")
                s = c.new_page()
                s.add_init_script(f"localStorage.hanafuda = {json.dumps(json.dumps(stand))}")
                s.goto(url)
                s.wait_for_timeout(500)
                d = s.evaluate(HOLEN, [seite, spiel]) | {"lang": lang}
                titel, siegel, oben, links, rechts, unten = setzen(d, PAPIER[lang])
                name = d["texte"].get("name") or {"koi-koi": {"ja": "こいこい"}.get(lang, "Koi-Koi"), "hachi-hachi": {"ja": "八八"}.get(lang, "Hachi-Hachi")}[seite]
                blatt = f"""<!DOCTYPE html><html lang="{lang}" style="{MASSE[seite, lang]}"><meta charset="utf-8"><title>{name}: {titel}</title><style>{CSS}.yaku{{--k:var(--mini)}}</style>
<header><h1>{name}</h1><p>{titel}</p><b lang="ja">{siegel}</b></header>{oben}<main><div>{links}</div><div>{rechts}</div></main>{unten}
<footer><span>{PAPIER[lang]["karten"]}</span><b>{ADRESSE}</b></footer></html>"""
                s.route("**/blatt.html", lambda r: r.fulfill(body=blatt, content_type="text/html; charset=utf-8"))
                s.goto(url + "blatt.html")
                s.evaluate("document.fonts.ready")
                frei = s.evaluate("""(() => { const m = document.querySelector("main"), y = (n, k) => n.getBoundingClientRect()[k], mm = (n) => Math.round(n / 3.78);
                    return mm(y(document.querySelector("footer"), "top") - y(m.nextElementSibling, "bottom")); })()""")
                ziel = APP / "regeln" / f"{seite}-{lang}.pdf"
                s.pdf(path=str(ziel), prefer_css_page_size=True, print_background=True, tagged=True)
                seiten = len(re.findall(rb"/Type\s*/Page\b", ziel.read_bytes()))
                print(f"{ziel.name}: {ziel.stat().st_size // 1024} KB, {seiten} Seite(n), unten {frei} mm frei")
                if frei < 1 or seiten != 1:
                    print("  passt nicht: MASSE oder Texte anpassen")
                c.close()
        b.close()
    server.shutdown()


if __name__ == "__main__":
    main([a for a in sys.argv[1:] if a in SPIELE] or list(SPIELE), [a for a in sys.argv[1:] if a in PAPIER] or list(PAPIER))
