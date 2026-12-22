// Was die Tischaufteilungen aller Spiele gemeinsam haben.
import { RATIO } from "./table.js";

// So weit ragt die Hand nach unten, in Kartenhöhen: am Handy etwas weniger als am Desktop
const PHONE = matchMedia("(hover: none) and (pointer: coarse)");
export const isPhone = () => PHONE.matches;
export const handDrop = () => (PHONE.matches ? .2 : .23);

// Kasten einer gedrehten Karte im Fenster; root ist der Tisch, zu dem x und y gehören. Die Tabletts am Rand weichen
// allen Kästen aus (js/trays.js). raise: so weit kann die Karte angehoben werden
export function cardBox(root, { x, y, angle = 0 }, cardW, raise = 0) {
  const at = root.getBoundingClientRect(), a = Math.abs(angle) * Math.PI / 180, cardH = cardW * RATIO;
  const w = (Math.cos(a) * cardW + Math.sin(a) * cardH) / 2, h = (Math.cos(a) * cardH + Math.sin(a) * cardW) / 2;
  return { left: at.left + x - w, right: at.left + x + w, top: at.top + y - h - raise, bottom: at.top + y + h };
}

// Der nächste Platz in Reichweite, sonst null
export function nearest(places, x, y, reach = Infinity) {
  let best = null, bestD = reach;
  for (const place of places) {
    const d = Math.hypot(place.x - x, (place.y - y) / RATIO);
    if (d < bestD) { best = place; bestD = d; }
  }
  return best;
}
