// Profilbild eines Gegners oder das eigene (AVATARS in js/designs.js): der Kopf aus dem Kartenbild von „Klassisch“, bei den Stärken eine Blume. Wie groß, sagt --p.
// Rund ist es durch style.css. Die der Gegner sind fertige Bilder in backgrounds/gegner/, gezeichnet von tools/profilbilder/ mit cut();
// das eigene, immer klein, ist ein Ausschnitt aus dem SVG der Karte
import { currentAvatar } from "./designs.js";
import { el } from "./dialogs.js";
import { OPPONENTS, opponentOf } from "./opponents.js";

export const W = 976, H = 1600; // Maße der Kartenbilder …
const EDGE = 50; // … und ihr Rand
export const BIG = .85; // zoom des großen Bilds in der Gegnerwahl

const file = (id, big) => new URL(`../backgrounds/gegner/${id}-${big ? "gross" : "klein"}.webp`, import.meta.url).href;
const frame = (background) => {
  const box = el("span", "portrait");
  box.setAttribute("aria-hidden", "true"); // der Name steht immer daneben oder im Label
  box.style.background = background;
  return box;
};

export const portrait = (id, big = false) => frame(`${opponentOf(id).face[4]} url("${file(id, big)}") center / cover`);
// Das eigene; null, wenn man keines gewählt hat
export const ownPortrait = () => (currentAvatar().face ? picture(currentAvatar().face) : null);

// Der Ausschnitt aus der Karte: Mitte x, y und Radius r. zoom unter 1 zeigt mehr von der Karte um den Kopf, aber nie ihren schwarzen
// Rand · up: so viele Radien tiefer, das Bild rückt also nach oben
export function cut([card, atX, atY, head, tone], zoom = 1, up = 0) {
  const r = Math.min(head / zoom, W / 2 - EDGE), inside = (at, all) => Math.max(r + EDGE, Math.min(all - EDGE - r, at));
  return { card, tone, r, x: zoom < 1 ? inside(atX, W) : atX, y: zoom < 1 ? inside(atY + up * r, H) : atY };
}
export function picture(face) {
  const { card, tone, x, y, r } = cut(face), share = (at, all) => `${(at - r) / (all - 2 * r) * 100}%`;
  const box = frame(`${tone} url("vendor/cards-mantia/${card}.svg") ${share(x, W)} ${share(y, H)} / ${W / 2 / r * 100}% auto`);
  box.style.backgroundBlendMode = "multiply";
  return box;
}

// Lädt die Bilder aller Gegner, sobald der Browser Zeit hat: Dann stehen sie in der Gegnerwahl sofort da, auch nach einem Neuladen am
// Service Worker vorbei
let loaded = null;
export function loadPortraits() {
  const start = () => { loaded ||= [false, true].flatMap((big) => OPPONENTS.map(({ id }) => Object.assign(new Image(), { fetchPriority: "low", src: file(id, big) }))); };
  setTimeout(() => (window.requestIdleCallback || setTimeout)(start), 600);
}

// Mit Sprechblase, für das Ende einer Partie
export const speech = (id, text) => el("div", "speech", portrait(id), el("p", "", text));
