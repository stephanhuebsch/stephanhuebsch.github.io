// Kartendesigns und Hintergründe, samt Freischaltung.
import { MONTHS, TYPES } from "./cards.js";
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
  { id: "mantia", name: "Klassisch", wins: 0, face: mantiaFace },
  { id: "schrift", name: "Schrift", wins: 1, face: textFace },
  { id: "symbole", name: "Symbole", wins: 3, face: symbolFace },
];

// Aussehen in style.css unter [data-bg="…"]; color färbt auch die Statusleiste
export const BACKGROUNDS = [
  { id: "tatami", name: "Tatami", wins: 0, color: "#3a4f3c" },
  { id: "wellen", name: "Wellen", wins: 1, color: "#1f3157" },
  { id: "hanfblatt", name: "Hanfblatt", wins: 2, color: "#5b2338" },
  { id: "mondnacht", name: "Mondnacht", wins: 5, color: "#12152b" },
];

export const isUnlocked = (item, wins = store.totals().won) => wins >= item.wins;

// Was mit genau diesem Sieg neu dazugekommen ist
export const unlockedBetween = (before, after) =>
  [...DESIGNS.map((d) => ({ ...d, kind: "Karten" })), ...BACKGROUNDS.map((b) => ({ ...b, kind: "Hintergrund" }))]
    .filter((i) => i.wins > before && i.wins <= after);

const pick = (list, id) => list.find((i) => i.id === id && isUnlocked(i)) || list[0];
export const currentDesign = () => pick(DESIGNS, store.get("design"));
export const currentBackground = () => pick(BACKGROUNDS, store.get("background"));

export function applyBackground() {
  const b = currentBackground();
  document.documentElement.dataset.bg = b.id;
  const bar = document.querySelector(".bar"); // deckt das Muster der Seite nahtlos ab
  if (bar) bar.dataset.bg = b.id;
  document.querySelector('meta[name="theme-color"]').content = b.color;
}

// Vorderseite einer Karte; ihre Größe kommt aus der CSS-Variable --w (Kartenbreite)
export function renderFace(card, design = currentDesign()) {
  const face = el("div", `face front design-${design.id}`);
  face.style.setProperty("--month", MONTHS[card.month].color);
  face.append(...design.face(card));
  return face;
}
