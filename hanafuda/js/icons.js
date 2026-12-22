// Auswahlseite für das App-Icon. Die Bilder liegen fertig in icons/<id>/:
// hell, dunkel (randvoll, iOS und Android schneiden zu), klein(-dunkel) (vereinfacht, für Favicons),
// einfarbig (nur Deckkraft, für die Design-Icons von Android), 180.png (Homescreen auf iOS)
const DESIGNS = [
  ["Mond und Hang", "Die Karte aufs Nötigste gekürzt: roter Himmel, heller Mond, schwarzer Hang."],
  ["Großer Mond", "Der Mond füllt fast das ganze Icon und geht hinter dem Hügel auf."],
  ["Mond-Karte", "Die ganze Karte, leicht gedreht auf grünem Grund. Zeigt sofort, dass es ein Kartenspiel ist."],
  ["Susuki", "Silbergras vor dem Mond, die Pflanze des Monats August."],
  ["Gras im Wind", "Die geschwungenen Linien vom Hügel der Originalkarte."],
  ["Wildgänse", "Mond und Gänse: Hier treffen sich die beiden wertvollen August-Karten."],
  ["Lack und Gold", "Goldener Mond auf schwarzem Lack, wie eine Maki-e-Dose."],
  ["Siegel", "Mond und Hügel als roter Stempel auf Papier, passend zu den Knöpfen."],
  ["Pinselstrich", "Der Mond als Kreis aus einem Zug, darunter der Hügel in Tusche."],
  ["Blütenmond", "Statt des Mondes geht eine Kirschblüte auf: „Hana“ heißt Blume."],
];
const HINTS = {
  "ios-hell": "So liegt das Icon normalerweise auf dem iPhone.",
  "ios-dunkel": "Mein Entwurf für das dunkle Aussehen. iOS erlaubt Web-Apps bisher kein eigenes dunkles Icon, sondern färbt das helle selbst um. Das Ergebnis kann abweichen.",
  "ios-getoent": "Nur angenähert: Die Tönung berechnet iOS selbst.",
  "android": "Android schneidet je nach Gerät einen Kreis oder ein abgerundetes Quadrat aus.",
  "android-einfarbig": "Für die einfarbigen Design-Icons von Android. Die Farben kommen vom Hintergrundbild des Geräts.",
};
const $ = (id) => document.getElementById(id);
const chosen = Number(document.documentElement.dataset.icon);
const IDS = "hang grossmond karte susuki gras wildgaense lack siegel pinsel bluetenmond".split(" ");
const version = new URL(import.meta.url).search;
const bild = (i, art) => new URL(`icons/${IDS[i]}/${art}.svg${version}`, document.baseURI).href;

// Umriss der iOS-Icons: Superellipse statt einfacher runder Ecken
const points = Array.from({ length: 120 }, (_, k) => {
  const a = (k / 120) * 2 * Math.PI;
  const f = (v) => (50 + 50 * Math.sign(v) * Math.abs(v) ** (2 / 5)).toFixed(2);
  return `${f(Math.cos(a))} ${f(Math.sin(a))}`;
});
const squircle = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M${points.join("L")}Z"/></svg>`;
document.documentElement.style.setProperty("--squircle", `url("data:image/svg+xml,${encodeURIComponent(squircle)}")`);

function setImages(el, i) {
  el.style.setProperty("--hellbild", `url("${bild(i, "hell")}")`);
  el.style.setProperty("--dunkelbild", `url("${bild(i, "dunkel")}")`);
  el.style.setProperty("--einfarbig", `url("${bild(i, "einfarbig")}")`);
}

DESIGNS.forEach(([name, text], i) => {
  const a = document.createElement("a");
  a.href = `#d${i + 1}`;
  a.append(Object.assign(document.createElement("i"), { className: "ic" }), `${i + 1} ${name}`);
  setImages(a, i);
  $("phone").append(a);

  const section = $("designTemplate").content.cloneNode(true).firstElementChild;
  section.id = `d${i + 1}`;
  setImages(section, i);
  section.querySelector("h2").textContent = `${i + 1} ${name}`;
  section.querySelector("header p").textContent = text;
  const link = section.querySelector(".try");
  link.href = `?icon=${i + 1}#d${i + 1}`;
  link.textContent = i + 1 === chosen ? "Ist gerade das Icon dieser Seite" : "Als Icon dieser Seite setzen";
  if (i + 1 === chosen) link.setAttribute("aria-current", "true");
  for (const dark of [false, true]) {
    const theme = dark ? ".dark" : ".light";
    const src = bild(i, dark ? "klein-dunkel" : "klein");
    section.querySelector(`.tabs${theme} img`).src = src;
    for (const size of [16, 24, 32, 48]) {
      const img = new Image(size, size);
      img.src = src;
      img.alt = "";
      section.querySelector(`.sizes${theme}`).append(img);
    }
  }
  $("designs").append(section);
});

const modes = [...$("modes").children];
function setMode(mode) {
  $("phone").dataset.mode = mode;
  for (const ic of $("phone").querySelectorAll(".ic")) ic.className = `ic ${mode}`;
  for (const b of modes) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  $("modeHint").textContent = HINTS[mode];
}
for (const b of modes) b.addEventListener("click", () => setMode(b.dataset.mode));
setMode("ios-hell");
// Die Abschnitte entstehen erst hier, deshalb selbst zur Adresse #d3 springen
document.getElementById(location.hash.slice(1))?.scrollIntoView();
