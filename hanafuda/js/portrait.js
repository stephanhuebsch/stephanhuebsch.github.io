// Profilbild eines Gegners: der Kopf aus dem Kartenbild von „Klassisch“, bei den Stärken ein Symbol. Wie groß, sagt --p.
// Rund ist es durch style.css; zoom unter 1 zeigt mehr von der Karte um den Kopf, aber nie ihren schwarzen Rand
import { icon } from "./designs.js";
import { el } from "./dialogs.js";
import { opponentOf } from "./opponents.js";

const W = 976, H = 1600, EDGE = 50; // Maße der Kartenbilder und ihr Rand

export function portrait(id, zoom = 1) {
  const o = opponentOf(id), box = el("span", "portrait");
  box.setAttribute("aria-hidden", "true"); // der Name steht immer daneben oder im Label
  if (o.icon) { box.append(icon(o.icon)); return box; }
  const [card, atX, atY, head, tone] = o.face, r = Math.min(head / zoom, W / 2 - EDGE), inside = (at, all) => Math.max(r + EDGE, Math.min(all - EDGE - r, at));
  const x = zoom < 1 ? inside(atX, W) : atX, y = zoom < 1 ? inside(atY, H) : atY, share = (at, all) => `${(at - r) / (all - 2 * r) * 100}%`;
  box.classList.add("face-of");
  box.style.background = `${tone} url("vendor/cards-mantia/${card}.svg") ${share(x, W)} ${share(y, H)} / ${W / 2 / r * 100}% auto`;
  return box;
}

// Mit Sprechblase, für das Ende einer Partie
export const speech = (id, text) => el("div", "speech", portrait(id), el("p", "", text));
