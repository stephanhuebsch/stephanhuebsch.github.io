// Kartendesigns und Hintergründe, samt Freischaltung.
import { MONTHS, TYPES } from "./cards.js";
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

function mantiaFace(card) {
  const img = el("img");
  img.src = new URL(`../vendor/cards-mantia/${card.id}.svg`, import.meta.url);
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

function symbolFace(card) {
  const parts = [el("span", "s-number", String(card.month + 1)), icon(MONTHS[card.month].icon, "s-plant")];
  if (card.ribbon) {
    const r = icon("bookmark", "s-motif");
    r.dataset.ribbon = card.ribbon;
    parts.push(r);
  } else if (card.icon) parts.push(icon(card.icon, "s-motif"));
  return parts;
}

// wins: so viele Siege braucht es bis zur Freischaltung
export const DESIGNS = [
  { id: "mantia", wins: 0, face: mantiaFace },
  { id: "schrift", wins: 1, face: textFace },
  { id: "symbole", wins: 3, face: symbolFace },
].map((d) => localize(d, "design"));

// Aussehen in style.css unter [data-bg="…"]; color färbt am Desktop die Titelleiste der installierten App
export const BACKGROUNDS = [
  { id: "spielmatte", wins: 0, color: "#4d3121" },
  { id: "tatami", wins: 0, color: "#3a4f3c" },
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

// Nur zum Testen: true öffnet alle Designs. Vor der Veröffentlichung wieder auf false setzen.
const ALL_UNLOCKED = true;
export const isUnlocked = (item, wins = store.totals().won) => ALL_UNLOCKED || wins >= item.wins;

// Was mit genau diesem Sieg neu dazugekommen ist
export const unlockedBetween = (before, after) =>
  [...DESIGNS.map((d) => ({ wins: d.wins, label: t("newDesign", d.name) })), ...BACKGROUNDS.map((b) => ({ wins: b.wins, label: t("newBackground", b.name) }))]
    .filter((i) => !ALL_UNLOCKED && i.wins > before && i.wins <= after);

const pick = (list, id) => list.find((i) => i.id === id && isUnlocked(i)) || list[0];
export const currentDesign = () => pick(DESIGNS, store.get("design"));
export const currentBackground = () => pick(BACKGROUNDS, store.get("background"));

const PHONE = matchMedia("(hover: none) and (pointer: coarse)"); // hier ist die Kopfzeile rot, s. .bar

export function applyBackground() {
  const b = currentBackground();
  document.documentElement.dataset.bg = b.id;
  document.querySelector('meta[name="theme-color"]').content = PHONE.matches ? "#c5301f" : b.color;
}

// Vorderseite einer Karte; ihre Größe kommt aus der CSS-Variable --w (Kartenbreite)
export function renderFace(card, design = currentDesign()) {
  const face = el("div", `face front design-${design.id}`);
  face.style.setProperty("--month", MONTHS[card.month].color);
  face.append(...design.face(card));
  return face;
}
