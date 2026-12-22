// Kartendesigns, Hintergründe und App-Icons, samt Freischaltung.
import { DECK, MONTHS, TYPES } from "./cards.js";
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
  i.style.setProperty("--icon", `url("${new URL(`../vendor/lucide/${name}.svg`, import.meta.url)}")`);
  i.setAttribute("aria-hidden", "true");
  return i;
};

const deckFile = (design, name) => new URL(`../vendor/cards-${design.id}/${name}`, import.meta.url).href;

function imageFace(card, design) {
  const img = el("img");
  img.src = deckFile(design, `${card.id}.${design.type}`);
  img.alt = "";
  img.draggable = false;
  img.decoding = "async";
  return [img];
}

function textFace(card) {
  const m = MONTHS[card.month];
  const type = el("span", "t-type", TYPES[card.type].kanji);
  if (card.ribbon) type.dataset.ribbon = card.ribbon;
  return [el("span", "t-number", m.number), el("span", "t-plant", m.kanji), el("span", "t-motif", card.kanji || ""), type];
}

// wins: so viele Siege braucht es bis zur Freischaltung
// Mit type: Bilder aus vendor/cards-<id>/ (Quellen dort in SOURCES.txt), edge ist die Farbe von Rand und Rückseite.
// Neues Deck: hier, in js/lang/ und in sw.js (DECKS) eintragen
export const DESIGNS = [
  { id: "mantia", wins: 0, type: "svg", edge: "#000" },
  { id: "schrift", wins: 1, edge: "#000" },
  { id: "gruen", wins: 3, type: "svg", edge: "#992d17" },
  { id: "hwatu", wins: 6, type: "svg", edge: "#ef1d1e" },
  { id: "jahreszeiten", wins: 8, type: "svg", edge: "#000" },
  { id: "holzschnitt", wins: 10, type: "webp", edge: "#1d1b22" },
  { id: "rot", wins: 14, type: "svg", edge: "#992d17" },
  { id: "nachtgarten", wins: 17, type: "webp", edge: "#f40000" },
  { id: "hwatu-japan", wins: 20, type: "svg", edge: "#fc1c25" },
  { id: "showa", wins: 24, type: "webp", edge: "#11181b" },
  { id: "hwatu-schlicht", wins: 28, type: "webp", edge: "#d40000" },
].map((d) => localize(d, "design"));

// Aussehen in style.css unter [data-bg="…"]; color färbt am Desktop die Titelleiste der installierten App
export const BACKGROUNDS = [
  { id: "spielmatte", wins: 0, color: "#4d3121" },
  { id: "tatami", wins: 0, color: "#4d3121" },
  { id: "tatami-beige", wins: 0, color: "#4d3121" },
  { id: "wellen", wins: 1, color: "#1f3157" },
  { id: "hanfblatt", wins: 2, color: "#5b2338" },
  { id: "koiteich", wins: 4, color: "#0e3e46" },
  { id: "mondnacht", wins: 5, color: "#12152b" },
  { id: "kirschzweig", wins: 7, color: "#62344a" },
  { id: "bambus", wins: 9, color: "#1a3025" },
  { id: "fuji", wins: 12, color: "#1f3a5c" },
  { id: "herbstlaub", wins: 15, color: "#3a1e14" },
  { id: "pfeilfedern", wins: 18, color: "#4a2f5e" },
  { id: "steingarten", wins: 22, color: "#59564e" },
  { id: "goldrisse", wins: 26, color: "#3a4854" },
  { id: "laternen", wins: 30, color: "#28182e" },
].map((b) => localize(b, "background"));

// Bilder in icons/<id>/: hell (randvoll, für die Einstellungen), klein (vereinfacht, für den Tab), PNGs und Manifest
export const APP_ICONS = [
  { id: "gras", wins: 0 },
  { id: "hang", wins: 2 },
  { id: "karte", wins: 5 },
  { id: "grossmond", wins: 8 },
  { id: "susuki", wins: 11 },
  { id: "siegel", wins: 13 },
  { id: "bluetenmond", wins: 16 },
  { id: "wildgaense", wins: 19 },
  { id: "pinsel", wins: 21 },
  { id: "lack", wins: 25 },
].map((i) => localize(i, "icon"));

// Nur zum Testen: true öffnet alle Designs. Vor der Veröffentlichung wieder auf false setzen.
const ALL_UNLOCKED = true;
export const isUnlocked = (item, wins = store.totals().won) => ALL_UNLOCKED || wins >= item.wins;

// Was mit genau diesem Sieg neu dazugekommen ist
export const unlockedBetween = (before, after) =>
  [[DESIGNS, "newDesign"], [BACKGROUNDS, "newBackground"], [APP_ICONS, "newIcon"]]
    .flatMap(([list, key]) => list.map((i) => ({ wins: i.wins, label: t(key, i.name) })))
    .filter((i) => !ALL_UNLOCKED && i.wins > before && i.wins <= after);

const pick = (list, id) => list.find((i) => i.id === id && isUnlocked(i)) || list[0];
export const currentDesign = () => pick(DESIGNS, store.get("design"));
export const currentBackground = () => pick(BACKGROUNDS, store.get("background"));
export const currentIcon = () => pick(APP_ICONS, store.get("icon"));

const PHONE = matchMedia("(hover: none) and (pointer: coarse)"); // hier ist die Kopfzeile rot, s. .bar

export function applyBackground() {
  const b = currentBackground();
  document.documentElement.dataset.bg = b.id;
  document.querySelector('meta[name="theme-color"]').content = PHONE.matches ? "#c5301f" : b.color;
}

// Icon im Tab und für die Installation. index.html setzt es schon vor dem ersten Zeichnen; hier zählt auch die Freischaltung
export function applyIcon() {
  const { id } = currentIcon();
  for (const link of document.querySelectorAll('head link[href*="icons/"]')) {
    const href = link.getAttribute("href");
    const next = href.replace(/icons\/[a-z]+\//, `icons/${id}/`);
    if (next !== href) link.setAttribute("href", next);
  }
}

// Lädt alle Karten eines Designs; der Service Worker behält sie für offline. Scheitert ohne Verbindung
export async function loadDesign(design) {
  if (!design.type) return;
  await Promise.all(DECK.map(async (card) => {
    const res = await fetch(deckFile(design, `${card.id}.${design.type}`));
    if (!res.ok) throw new Error(`${res.url}: ${res.status}`);
  }));
}

// Kleines Bild mit den fünf Lichtern nebeneinander, auch offline da
export const designPreview = (design) => design.type && deckFile(design, "lichter.webp");

// Vorderseite einer Karte; ihre Größe kommt aus der CSS-Variable --w (Kartenbreite)
export function renderFace(card, design = currentDesign()) {
  const face = el("div", `face front design-${design.id}`);
  face.style.setProperty("--month", MONTHS[card.month].color);
  if (design.type) {
    face.classList.add("design-bild");
    face.style.setProperty("--edge", design.edge);
  }
  face.append(...(design.type ? imageFace : textFace)(card, design));
  return face;
}

// Rückseite, für alle Karten eines Designs gleich. Wie bei echten Karten: Das Papier der Rückseite ist
// nach vorn umgeschlagen und bildet dort den Rand, beide haben also dieselbe Farbe.
export function renderBack(design = currentDesign()) {
  const back = el("div", "face back");
  back.style.setProperty("--edge", design.edge);
  return back;
}
