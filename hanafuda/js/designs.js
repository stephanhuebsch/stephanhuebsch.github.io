// Kartendesigns, Kartenhüllen, Hintergründe, Zubehör, Profilbilder und App-Icons, samt Kauf mit Münzen.
import { showBackdrop } from "./backdrop.js";
import { DECK, MONTHS, TYPES } from "./cards.js";
import { canFoil, foil } from "./foil.js";
import { localize, t } from "./i18n.js";
import * as store from "./store.js";

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

export const icon = (name, className = "") => {
  const i = el("span", `icon ${className}`);
  i.style.setProperty("--icon", `url("${new URL(name.startsWith("own/") ? `../icons/${name}.svg` : `../vendor/lucide/${name}.svg`, import.meta.url)}")`);
  i.setAttribute("aria-hidden", "true");
  return i;
};

const deckFile = (design, name) => new URL(`../vendor/cards-${design.from || design.id}/${name}`, import.meta.url).href;

// Bilder gibt es zweimal: groß für die Großansicht, sonst 400 px breit (klein/), was auf dem Tisch auch mit dreifacher
// Pixeldichte reicht. Entpackt braucht ein großes Bild bis zu 8 MB Speicher, das Raster mit 48 Karten sonst Hunderte
const cardFile = (card, design, big) => deckFile(design, `${big || design.type === "svg" ? "" : "klein/"}${card.id}.${design.type}`);
function imageFace(card, design, big) {
  const img = el("img");
  img.src = cardFile(card, design, big);
  img.alt = "";
  img.draggable = false;
  img.decoding = "async";
  // Bis das große Bild da ist, steht dort das kleine aus dem Raster
  if (big && design.type !== "svg") {
    img.style.background = `url("${cardFile(card, design, false)}") center / 100% 100%`;
    img.decode().then(() => { img.style.background = ""; }, () => {}); // ohne Verbindung bleibt es dabei
  }
  return [img];
}

function textFace(card) {
  const m = MONTHS[card.month];
  const type = el("span", "t-type", TYPES[card.type].kanji);
  if (card.ribbon) type.dataset.ribbon = card.ribbon;
  return [el("span", "t-number", m.number), el("span", "t-plant", m.kanji), el("span", "t-motif", card.kanji || ""), type];
}

// Münzen gibt es für jeden Punkt am Ende einer Partie, auch einer verlorenen. Je Sieg kommen so im Schnitt etwa 20
// zusammen (3 Runden, die Voreinstellung, gegen einen gleich starken Gegner, Punkte aus Niederlagen dazwischen mitgezählt).
// Gegen bessere Gegner bringt der Sieg selbst ein Vielfaches (factorOf in opponents.js)
const PER_WIN = 20;
const PRICES = { design: 10 * PER_WIN, sleeve: 3 * PER_WIN, background: 3 * PER_WIN, accessory: 5 * PER_WIN, avatar: 3 * PER_WIN, icon: 3 * PER_WIN };
const offer = (kind) => (item) => localize({ ...item, kind, price: item.free ? 0 : item.price ?? PRICES[kind] }, kind);

// free: von Anfang an dabei, alles andere kostet Münzen: price oder, ohne Angabe, so viel wie in PRICES
// Mit type: Bilder aus vendor/cards-<id>/ (Quellen dort in SOURCES.txt), edge ist die Farbe von Rand und Rückseite.
// Ohne type: nur Schriftzeichen, Aussehen in style.css unter .design-schrift.
// rim: Breite eines Goldrands in Kartenbreiten, wenn nicht .056. Poker braucht den Platz für die Zeichen in den Ecken, bei
// 8-Bit sind es zwei von 32 Pixeln wie beim Rand darunter.
// inset: So weit innen beginnt das Bild, wenn der Rahmen breiter ist als rim · glow: Dunkle Schrift und Linien leuchten vor der
// Milchstraße, sonst wären sie dort nicht zu sehen; nicht für Decks mit Umrissen · painted: Gemälde ohne Umrisse und freien Hintergrund,
// 2: heller Druck, der auch vor der Milchstraße gut zu sehen bleibt
// dark: hat selbst dunkles Papier und wird im dunklen Erscheinungsbild nicht gedämpft.
// group: Abschnitt im Shop (data-group in index.html). Klassisch sind die überlieferten Motive, auch in anderen
// Farben, modern neu gezeichnete, besonders alles, was aus der Reihe fällt. Die Reihenfolge gilt auch für „in allen Designs“;
// das erste Design ist die Vorgabe.
// from: nimmt die Bilder eines anderen Decks · alive: Das Bild bewegt sich, s. js/alive.js; nur für die Karten von mantia
// Neues Deck: hier, in js/lang/ und in sw.js (DECKS) eintragen, dazu lichter.webp und tane.webp (s. designPreview)
export const DESIGNS = [
  { id: "mantia", group: "klassisch", free: true, type: "svg", edge: "#000" },
  { id: "rot", group: "klassisch", type: "svg", edge: "#992d17" },
  { id: "gruen", group: "klassisch", type: "svg", edge: "#992d17" },
  { id: "jahreszeiten", group: "klassisch", type: "svg", edge: "#000" },
  { id: "holzschnitt", group: "klassisch", type: "webp", edge: "#1d1b22", glow: true },
  { id: "ukiyoe", group: "klassisch", type: "webp", edge: "#8f3527", painted: 2 }, // aus alten Farbholzschnitten, tools/kartendesigns/ukiyoe.py
  { id: "edo", group: "klassisch", type: "webp", edge: "#3a2e28", painted: true },
  { id: "showa", group: "klassisch", type: "webp", edge: "#11181b", inset: .08 },
  { id: "hwatu", group: "klassisch", type: "svg", edge: "#ef1d1e", inset: .1 },
  { id: "hwatu-japan", group: "klassisch", type: "svg", edge: "#fc1c25" },
  { id: "hwatu-schlicht", group: "klassisch", type: "webp", edge: "#d40000", inset: .09 },
  { id: "lack", group: "klassisch", type: "webp", edge: "#f80201", dark: true },
  { id: "schiefer", group: "klassisch", type: "svg", edge: "#0f1012", dark: true }, // diese drei erzeugt tools/dunkel/dunkel.py
  { id: "nachtblau", group: "klassisch", type: "svg", edge: "#0b1020", dark: true },
  { id: "schwarz", group: "klassisch", type: "svg", edge: "#000000", dark: true },
  { id: "gold", group: "klassisch", type: "svg", edge: "#c69a3e", price: 25 * PER_WIN },
  { id: "minimal", group: "modern", type: "webp", edge: "#ee4540", glow: true },
  { id: "pop", group: "modern", type: "webp", edge: "#f2efe8" },
  { id: "klar", group: "modern", type: "webp", edge: "#1f6b5a" }, // dieses und die nächsten zeichnet tools/kartendesigns/
  { id: "scherenschnitt", group: "modern", type: "webp", edge: "#a8352a", inset: .1, glow: true },
  { id: "origami", group: "modern", type: "webp", edge: "#2b2530" },
  { id: "bauhaus", group: "modern", type: "svg", edge: "#e0a41c", glow: true },
  { id: "manga", group: "modern", type: "webp", edge: "#f9f7f1" },
  { id: "animiert", from: "mantia", group: "besonders", type: "svg", edge: "#000", alive: true },
  { id: "schrift", group: "besonders", edge: "#000", glow: true },
  { id: "schrift-schwarz", group: "besonders", edge: "#000000", dark: true },
  { id: "mon", group: "besonders", type: "webp", edge: "#1c1a24", painted: true },
  { id: "neon", group: "besonders", type: "webp", edge: "#1b1f33", dark: true },
  { id: "poker", group: "besonders", type: "svg", edge: "#ffffff", rim: .036, glow: true }, // erzeugt tools/poker/poker.py
  { id: "pixel", group: "besonders", type: "webp", edge: "#000000", rim: .0625 }, // erzeugt tools/pixel/pixel.py
].map(offer("design"));

// Kartenhüllen: hinten bedruckt, vorn durchsichtig, s. inSleeve() und renderBack(). Bilder in backgrounds/huellen/<id>.svg, gezeichnet
// von tools/huellen/huellen.py; edge ist die Farbe des feinen Rands, den man von vorn sieht. Zu jedem App-Icon gibt es eine
export const SLEEVES = [
  { id: "keine", free: true },
  { id: "gras", edge: "#c5301f" },
  { id: "hang", edge: "#c5301f" },
  { id: "karte", edge: "#43826a" },
  { id: "grossmond", edge: "#c5301f" },
  { id: "susuki", edge: "#c5301f" },
  { id: "siegel", edge: "#fbf1dd" },
  { id: "bluetenmond", edge: "#c5301f" },
  { id: "wildgaense", edge: "#c5301f" },
  { id: "pinsel", edge: "#fbf1dd" },
  { id: "lack", edge: "#b27a22" },
].map(offer("sleeve"));

// Gezeichnet von js/prints.js, gezeigt von js/backdrop.js; color färbt am Desktop die Titelleiste der installierten App
// monthly: zwölf Bilder (<id>-1 bis -12) mit je ihrer Farbe; zu sehen ist das des laufenden Monats, s. pictureOf(). index.html rechnet es für den Start selbst aus
// zones: Am Spieltisch sind die Plätze für die Karten eingezeichnet, s. js/zones.js
export const BACKGROUNDS = [
  { id: "mondnacht", free: true, color: "#1a203d" }, // das erste ist die Vorgabe, auch in DEFAULTS in js/store.js und als data-bg in index.html
  { id: "spielmatte", free: true, color: "#583b29" },
  { id: "tatami", free: true, color: "#6b754a" },
  { id: "tatami-beige", free: true, color: "#b79f70" },
  { id: "wellen", color: "#33496b" },
  { id: "hanfblatt", color: "#5e293a" },
  { id: "koiteich", color: "#17434c" },
  { id: "kirschzweig", color: "#6e4156" },
  { id: "bambus", color: "#2d4433" },
  { id: "fuji", color: "#0f1d2a" },
  { id: "herbstlaub", color: "#502c1a" },
  { id: "marmor-weiss", color: "#e6e4e0" },
  { id: "marmor-schwarz", color: "#1c1b20" },
  { id: "steingarten", color: "#656051" },
  { id: "goldrisse", color: "#41555b" },
  { id: "laternen", color: "#1f1632" },
  { id: "kiefer", color: "#af7b42" },
  { id: "vorhang", color: "#976d65" },
  { id: "iris", color: "#8a8170" },
  { id: "susuki", color: "#76261e" },
  { id: "weide", color: "#303f3e" },
  { id: "monate", color: "#4f4e44" },
  { id: "hokusai", color: "#bb9b69" },
  { id: "neonwand", color: "#2b2a3a" },
  { id: "duell", color: "#161f3d", zones: true },
  { id: "jahreslauf", monthly: ["#4a6a72", "#59445d", "#926176", "#403657", "#2f5b61", "#2c5044", "#48613e", "#652326", "#725026", "#633124", "#3d4a4b", "#352c4f"] },
].map(offer("background"));

// Bilder in icons/<id>/: hell (randvoll, für den Shop), klein (vereinfacht, für den Tab), PNGs und Manifest
export const APP_ICONS = [
  { id: "gras", free: true },
  { id: "hang" },
  { id: "karte" },
  { id: "grossmond" },
  { id: "susuki" },
  { id: "siegel" },
  { id: "bluetenmond" },
  { id: "wildgaense" },
  { id: "pinsel" },
  { id: "lack" },
].map(offer("icon"));

// Zwei Dinge am Bildschirmrand, Bilder in backgrounds/tablett/<id>-links.svg und -rechts.svg, s. js/trays.js.
// Gezeichnet in Draufsicht mit Licht von links oben; ohne Angabe passen sie in einen Kreis.
// square: hat Ecken und braucht mehr Abstand · whole: kein Tablett, sondern ein Ding, das möglichst ganz zu sehen sein soll
export const ACCESSORIES = [
  { id: "keines", free: true },
  { id: "schwarz" },
  { id: "hell", square: true },
  { id: "rot" },
  { id: "bambus" },
  { id: "pflaume" },
  { id: "nuss" },
  { id: "sushi", square: true },
  { id: "ramen" },
  { id: "suess" },
  { id: "sake", square: true },
  { id: "maneki", whole: true },
  { id: "daruma", whole: true },
  { id: "faecher", whole: true },
  { id: "kraniche", whole: true },
  { id: "temari", whole: true },
].map(offer("accessory"));

// Eigenes Profilbild, im Spiel dort zu sehen, wo die Gegner ihres haben. face: Ausschnitt wie bei ihnen, s. js/opponents.js; kein
// Motiv, das dort schon vorkommt, sonst sähen sich am Tisch zwei gleich
export const AVATARS = [
  { id: "keines", free: true },
  { id: "kiefer", free: true, face: ["01-kasu-1", 402, 1090, 280, "#d8e6cf"] },
  { id: "pflaume", face: ["02-kasu-1", 224, 1233, 170, "#f6e3e0"] },
  { id: "vorhang", face: ["03-hikari", 488, 950, 330, "#f7e6ea"] },
  { id: "glyzinie", face: ["04-kasu-1", 477, 746, 300, "#e2dcf1"] },
  { id: "iris", face: ["05-tane", 425, 631, 260, "#dbe8d3"] },
  { id: "schmetterling", face: ["06-tane", 690, 505, 200, "#d9ebee"] },
  { id: "buschklee", face: ["07-kasu-1", 402, 556, 290, "#f3ead0"] },
  { id: "mond", face: ["08-hikari", 413, 660, 360, "#fff3cf"] },
  { id: "sake", face: ["09-tane", 665, 1044, 255, "#f5e9c6"] },
  { id: "ahorn", face: ["10-kasu-1", 344, 986, 240, "#f8e1c8"] },
  { id: "blitz", face: ["11-kasu", 585, 327, 270, "#f2dcc9"] },
  { id: "paulownie", face: ["12-kasu-1", 465, 642, 260, "#e6e0f2"] },
  { id: "schleife", face: ["01-tanzaku", 373, 500, 230, "#e4ecd6"] },
].map(offer("avatar"));

// Nur zum Testen: blendet am Ende des Shops einen Schalter ein, der alles öffnet. Vor der Veröffentlichung auf false setzen.
export const TESTING = true;
const key = (item) => `${item.kind}:${item.id}`;
export const isOpen = (item) => item.free || store.get("owned").includes(key(item)) || (TESTING && store.get("testOpen"));
export const buy = (item) => store.spend(key(item), item.price);

export const openDesigns = () => DESIGNS.filter(isOpen);

// Eigene Decks: zu jeder Karte eines der Designs, die man hat. own unterscheidet sie von den fertigen. faces: Karte → Design,
// Lücken fehlen darin, auch Karten aus einem Design, das man (nach dem Zurücksetzen) nicht mehr hat. Spielen kann man nur mit
// einem vollständigen. Die Rückseite ist für alle Karten dieselbe, sonst verriete sie sie: die des häufigsten Designs
let made = { list: [] };
export function ownDecks() {
  const saved = store.get("decks"), open = openDesigns().map((d) => d.id).join();
  if (made.saved === saved && made.open === open) return made.list;
  const same = made.open === open ? made.list : [];
  // Unveränderte bleiben dasselbe Objekt; daran erkennt js/lights.js ihr Band
  made = { saved, open, list: saved.map((deck) => same.find((d) => d.deck === deck) || ownDeck(deck)) };
  return made.list;
}
function ownDeck(deck) {
  const designs = openDesigns(), faces = new Map(), often = new Map();
  for (const card of DECK) {
    const design = designs.find((d) => d.id === deck.cards[card.id]);
    if (!design) continue;
    faces.set(card.id, design);
    often.set(design, (often.get(design) || 0) + 1);
  }
  const back = [...often].reduce((a, b) => (b[1] > a[1] ? b : a), [DESIGNS[0], 0])[0];
  return { id: deck.id, kind: "design", own: true, free: true, name: deck.name, deck, faces, back, edge: back.edge, complete: faces.size === DECK.length };
}
// Neues, noch leeres Deck; gespeichert wird es erst mit der ersten Karte
export function newDeck() {
  const n = Math.max(0, ...store.get("decks").map((d) => +d.id.slice(OWN.length) || 0)) + 1;
  return { id: `${OWN}${n}`, name: t("ownDeck", n), cards: {} };
}
const OWN = "eigen-";
export function saveDeck(deck) {
  const decks = store.get("decks"), known = decks.some((d) => d.id === deck.id);
  store.set("decks", known ? decks.map((d) => (d.id === deck.id ? deck : d)) : [...decks, deck]);
}
export function removeDeck(id) {
  const own = ownDecks().find((d) => d.id === id);
  if (store.get("design") === id) store.set("design", own.back.id); // spielt man gerade damit, geht es mit dem häufigsten Design darin weiter
  store.set("decks", store.get("decks").filter((d) => d.id !== id));
}

const pick = (list, id) => list.find((i) => i.id === id && isOpen(i)) || list[0];
// Nimmt man aus dem eigenen Deck, mit dem man spielt, eine Karte heraus, gilt bis zum Auffüllen das häufigste Design darin
export function currentDesign() {
  const own = ownDecks().find((d) => d.id === store.get("design"));
  return own ? (own.complete ? own : own.back) : pick(DESIGNS, store.get("design"));
}
export const currentSleeve = () => pick(SLEEVES, store.get("sleeve"));
export const currentBackground = () => pick(BACKGROUNDS, store.get("background"));
export const currentAccessory = () => pick(ACCESSORIES, store.get("accessory"));
export const currentAvatar = () => pick(AVATARS, store.get("avatar"));
export const currentIcon = () => pick(APP_ICONS, store.get("icon"));

// Erscheinungsbild: Farben in style.css unter [data-theme="dark"]. index.html setzt es schon vor dem ersten Zeichnen
const NIGHT = matchMedia("(prefers-color-scheme: dark)");
export const isDark = () => store.get("theme") === "dunkel" || (store.get("theme") === "auto" && NIGHT.matches);
export const isBlack = () => isDark() && store.get("black");
export const onNight = (then) => NIGHT.addEventListener("change", then);
export function applyTheme() {
  const { dataset } = document.documentElement;
  if (isDark()) dataset.theme = "dark"; else delete dataset.theme;
  if (isBlack()) dataset.black = ""; else delete dataset.black;
  applyBackground();
}

const PHONE = matchMedia("(hover: none) and (pointer: coarse)"); // hier ist die Kopfzeile rot, s. .bar
const BAR = () => (isBlack() ? "#000000" : isDark() ? "#6b1f17" : "#c5301f"); // --bar-red in style.css
const dimmed = (color) => (isBlack() ? "#000000" : isDark() ? color.replace(/[0-9a-f]{2}/g, (c) => Math.round(parseInt(c, 16) * .4).toString(16).padStart(2, "0")) : color);

export function applyBackground() {
  const b = currentBackground();
  document.documentElement.dataset.bg = b.id;
  document.querySelector('meta[name="theme-color"]').content = PHONE.matches ? BAR() : dimmed(b.monthly ? b.monthly[month()] : b.color);
  showBackdrop({ id: pictureOf(b), night: isDark(), black: isBlack(), preview: backgroundPreview(b) });
}
const month = () => new Date().getMonth(); // 0 bis 11
const pictureOf = (b, later = 0) => (b.monthly ? `${b.id}-${(month() + later) % 12 + 1}` : b.id);
// Bleibt die App über den Monatswechsel offen, wechselt das Bild mit
let since = month();
const turnPage = () => { if (since !== month()) { since = month(); applyBackground(); } };
document.addEventListener("visibilitychange", turnPage);
setInterval(turnPage, 60000);
// Kleines Bild für den Shop, im dunklen Erscheinungsbild die Nachtfassung; later: so viele Monate später
export const backgroundPreview = (b, later) => new URL(`../backgrounds/klein/${isDark() ? "nacht/" : ""}${pictureOf(b, later)}.webp`, import.meta.url);

// Icon im Tab und für die Installation. index.html setzt es schon vor dem ersten Zeichnen; hier zählt auch, ob es gekauft ist
export function applyIcon() {
  const { id } = currentIcon();
  for (const link of document.querySelectorAll('head link[href*="icons/"]')) {
    const href = link.getAttribute("href");
    const next = href.replace(/icons\/[a-z]+\//, `icons/${id}/`);
    if (next !== href) link.setAttribute("href", next);
  }
}

// Das Design, das eine Karte in einem fertigen Design oder einem eigenen Deck zeigt; undefined in einer Lücke
const faceOf = (card, design) => (design?.own ? design.faces.get(card.id) : design);
const filesOf = (design, big) => DECK.map((card) => [card, faceOf(card, design)]).filter(([, d]) => d?.type && !(big && d.type === "svg")).map(([card, d]) => cardFile(card, d, big));

// Lädt die Karten eines Designs so, wie Tisch und Raster sie zeigen, und liefert die Bilder; SVGs gibt es nur in einer Größe. Der Service
// Worker behält sie für offline. Scheitert ohne Verbindung
export const loadFaces = (design) => Promise.all(filesOf(design, false).map((src) => new Promise((done, failed) => {
  const img = new Image();
  img.onload = () => done(img);
  img.onerror = () => failed(new Error(src));
  img.src = src;
})));
// Dasselbe für ein Design, das man gewählt hat. Die großen Bilder, oft viermal so viele MB, kommen danach im Hintergrund: Darauf zu
// warten, ließe jeden Wechsel stocken. Wählt man inzwischen ein anderes, bleiben die übrigen weg
let later = null;
export async function loadDesign(design) {
  const mine = later = {};
  const faces = await loadFaces(design);
  if (later === mine) setTimeout(() => keepBig(filesOf(design, true), () => later === mine), 1500);
  return faces;
}
async function keepBig(files, wanted) {
  const next = async () => {
    while (files.length && wanted()) await (await fetch(files.shift(), { priority: "low" })).blob();
  };
  await Promise.all([next(), next(), next(), next()]).catch(() => {}); // ohne Verbindung holt sie der Service Worker beim nächsten Start
}

// Kleines Bild mit den fünf Lichtern nebeneinander, auch offline da
export const designPreview = (design) => design.type && deckFile(design, "lichter.webp");
// Dasselbe mit den neun Tane-Karten, für das Kauffenster
export const designTane = (design) => deckFile(design, "tane.webp");

// Veredelung: Wer eine Karte so oft von der Hand gespielt hat (from), darf ihr einen Goldrand geben, später die Milchstraße
// (holo) und zuletzt Kintsugi. Sie gilt für die Karte in jedem Design. Gemalt wird sie in js/foil.js
export const FINISHES = [{ id: "gold", from: 100 }, { id: "holo", from: 500 }, { id: "kintsugi", from: 1000 }];
export const playsOf = (card) => store.get("plays")[card.id] || 0;
export const finishesOf = (card) => FINISHES.filter((f) => playsOf(card) >= f.from || (TESTING && store.get("testOpen")));
export const finishOf = (card) => finishesOf(card).find((f) => f.id === store.get("finish")[card.id])?.id;
function refine(face, card, design) {
  const finish = finishOf(card) || (design.alive && "plain");
  if (!finish || (finish === "plain" && !canFoil())) return;
  if (!canFoil()) return face.append(el("i", "rim")); // Browser ohne WebGL
  const file = (big) => design.type && cardFile(card, design, big);
  face.append(foil(finish, { id: `${design.id} ${card.id}`, card: card.id, src: file(false), big: file(true), alive: design.alive, edge: design.rim || .056, inset: design.inset, dark: design.dark, glow: design.glow, painted: design.painted }));
}
// Ändert sich, sobald Karten auf dem Tisch anders aussehen müssen
export const lookOfCards = () => JSON.stringify([currentDesign().id, currentDesign().deck?.cards, currentSleeve().id, DECK.map(finishOf)]);

// Abgenutzte Karten: Vorder- und Rückseite bekommen einen abgegriffenen Umriss und Spuren vom Spielen (tools/abgenutzt/abgenutzt.py),
// zu sehen nur mit data-worn an <html>, s. style.css. Jede Karte hat vorn immer denselben Rand, sie bleibt ja dieselbe Karte.
// Am Tisch darf die Rückseite sie aber nicht verraten: Ihr Rand ist zufällig, und js/table.js lost ihn neu aus, solange die Karte offen
// liegt. In der Sammlung gibt es nichts zu verraten, dort hat sie mit frayLike() immer dieselben Spuren wie ihre Vorderseite
const WORN = 12; // so viele Fassungen gibt es, jede auch gespiegelt: zusammen 48, für jede Karte eine eigene
const MIRRORED = [["", "1 1"], ["-x", "-1 1"], ["-y", "1 -1"], ["-xy", "-1 -1"]]; // Umriss, Spuren
const wornFile = (n, part) => new URL(`../backgrounds/abgenutzt/${n}${part}`, import.meta.url).href;
// i: 0 bis 47. Nach zwölf Karten, also drei Monaten, beginnen die Fassungen von vorn, gespiegelt und um fünf Plätze versetzt: So stehen
// die vier, die einander ähneln, im Raster nie untereinander
function fray(face, i) {
  const round = Math.floor(i / WORN), n = 1 + (i + round * 5) % WORN, [turned, flip] = MIRRORED[round];
  face.style.setProperty("--worn", `url("${wornFile(n, `${turned}.svg`)}")`);
  face.style.setProperty("--marks", `url("${wornFile(n, "-spuren.webp")}")`);
  face.style.setProperty("--flip", flip);
}
export const frayBack = (back) => fray(back, Math.floor(Math.random() * WORN * MIRRORED.length));
export function frayLike(back, front) {
  for (const name of ["--worn", "--marks", "--flip"]) if (front?.style.getPropertyValue(name)) back.style.setProperty(name, front.style.getPropertyValue(name));
  return back;
}
// Erst wenn alle Bilder da sind: Ohne geladene Maske wäre eine Karte unsichtbar. Fehlt eines, bleiben die Karten glatt
let wornImages = null;
export async function applyWorn() {
  if (store.get("worn")) {
    // crossOrigin: So lädt auch CSS die Masken, und der Browser nimmt dann diese hier
    wornImages ||= Array.from({ length: WORN }, (_, i) => ["-spuren.webp", ...MIRRORED.map(([turned]) => `${turned}.svg`)].map((part) => Object.assign(new Image(), { crossOrigin: "anonymous", src: wornFile(i + 1, part) }))).flat();
    try { await Promise.all(wornImages.map((img) => img.decode())); } catch { wornImages = null; }
  }
  document.documentElement.toggleAttribute("data-worn", store.get("worn") && !!wornImages);
}

// Das Design, in dem eine Karte erscheint. Karten mit eigenem design (null: noch keines) zeigt die Großansicht, s. compare()
// und build() dort
export const designOf = (card) => faceOf(card, card.design === undefined ? currentDesign() : card.design);

// Vorderseite einer Karte; ihre Größe kommt aus der CSS-Variable --w (Kartenbreite). Ohne design: so, wie man mit ihr spielt,
// samt Veredelung und Hülle. big: das Bild in voller Größe · sleeve: eine andere Hülle, für die Auswahl
export function renderFace(card, only, big = false, sleeve = only || card.design !== undefined ? SLEEVES[0] : currentSleeve()) {
  const design = only ? faceOf(card, only) : designOf(card);
  if (!design) return el("div", "face front gap");
  const face = el("div", `face front design-${design.id}`);
  face.style.setProperty("--month", MONTHS[card.month][design.dark ? "bright" : "color"]);
  face.classList.toggle("dunkel", !!design.dark);
  if (design.type) {
    face.classList.add("design-bild");
    face.style.setProperty("--edge", design.edge);
  } else face.classList.add("design-schrift");
  face.append(...(design.type ? imageFace : textFace)(card, design, big));
  if (!only) refine(face, card, design);
  fray(face, DECK.findIndex((c) => c.id === card.id));
  return sleeve.edge ? inSleeve(face, sleeve) : face;
}

// Von vorn ist die Hülle durchsichtig: Man sieht nur ringsum den feinen Rand, um den sie größer ist als die Karte
function inSleeve(face, sleeve) {
  const box = el("div", "sleeve");
  box.style.setProperty("--edge", sleeve.edge);
  box.append(face);
  return box;
}

// Rückseite, für alle Karten eines Designs gleich. Wie bei echten Karten: Das Papier der Rückseite ist
// nach vorn umgeschlagen und bildet dort den Rand, beide haben also dieselbe Farbe. Ohne design: so, wie man spielt, also mit
// der gewählten Hülle darüber
export function renderBack(design, sleeve = design ? SLEEVES[0] : currentSleeve()) {
  if (sleeve.edge) {
    const back = el("div", "back sleeve");
    back.style.setProperty("--edge", sleeve.edge);
    back.style.setProperty("--print", `url("${new URL(`../backgrounds/huellen/${sleeve.id}.svg`, import.meta.url).href}")`);
    return back;
  }
  design ||= currentDesign();
  if (design.own) return renderBack(design.back);
  const back = el("div", `face back back-${design.id}`); // eigene Rückseiten: s. style.css
  back.style.setProperty("--edge", design.edge);
  frayBack(back);
  return back;
}
