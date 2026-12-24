// Profilbild eines Gegners oder das eigene (AVATARS in js/designs.js): der Kopf aus dem Kartenbild von „Klassisch“, bei den Stärken eine Blume. Wie groß, sagt --p.
// Rund ist es durch style.css; zoom unter 1 zeigt mehr von der Karte um den Kopf, aber nie ihren schwarzen Rand
import { currentAvatar } from "./designs.js";
import { el } from "./dialogs.js";
import { opponentOf } from "./opponents.js";

const W = 976, H = 1600, EDGE = 50; // Maße der Kartenbilder und ihr Rand

export const portrait = (id, zoom, up) => picture(opponentOf(id).face, zoom, up);
// Das eigene; null, wenn man keines gewählt hat
export const ownPortrait = () => (currentAvatar().face ? picture(currentAvatar().face) : null);

// up: Ausschnitt um so viele Radien tiefer, das Bild rückt also nach oben
export function picture(face, zoom = 1, up = 0) {
  const box = el("span", "portrait");
  box.setAttribute("aria-hidden", "true"); // der Name steht immer daneben oder im Label
  const [card, atX, atY, head, tone] = face, r = Math.min(head / zoom, W / 2 - EDGE), inside = (at, all) => Math.max(r + EDGE, Math.min(all - EDGE - r, at));
  const x = zoom < 1 ? inside(atX, W) : atX, y = zoom < 1 ? inside(atY + up * r, H) : atY, share = (at, all) => `${(at - r) / (all - 2 * r) * 100}%`;
  box.style.background = `${tone} url("vendor/cards-mantia/${card}.svg") ${share(x, W)} ${share(y, H)} / ${W / 2 / r * 100}% auto`;
  return box;
}

// Mit Sprechblase, für das Ende einer Partie
export const speech = (id, text) => el("div", "speech", portrait(id), el("p", "", text));
