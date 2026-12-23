// Rundes Profilbild eines Gegners: der Kopf aus dem Kartenbild von „Klassisch“, bei den Stärken ein Symbol. Wie groß, sagt --p.
import { icon } from "./designs.js";
import { el } from "./dialogs.js";
import { opponentOf } from "./opponents.js";

const W = 976, H = 1600; // Maße der Kartenbilder

export function portrait(id) {
  const o = opponentOf(id), box = el("span", "portrait");
  box.setAttribute("aria-hidden", "true"); // der Name steht immer daneben oder im Label
  if (o.icon) { box.append(icon(o.icon)); return box; }
  const [card, x, y, r, tone] = o.face, share = (at, all) => `${(at - r) / (all - 2 * r) * 100}%`;
  box.classList.add("face-of");
  box.style.background = `${tone} url("vendor/cards-mantia/${card}.svg") ${share(x, W)} ${share(y, H)} / ${W / 2 / r * 100}% auto`;
  return box;
}

// Mit Sprechblase, für das Ende einer Partie
export const speech = (id, text) => el("div", "speech", portrait(id), el("p", "", text));
