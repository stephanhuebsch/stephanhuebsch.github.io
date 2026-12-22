// Rechnet aus, wo Plätze und Handkarten liegen, damit alles ohne Scrollen auf jeden Bildschirm
// passt. Setzt die Kartenbreite als CSS-Variable --w am Tisch.
import { RATIO } from "./table.js";

// So weit ragt die Hand nach unten, in Kartenhöhen: am Handy etwas weniger als am Desktop
const PHONE = matchMedia("(hover: none) and (pointer: coarse)");
const handDrop = () => (PHONE.matches ? .2 : .23);

// rowsFor(breit): Plätze je Reihe, z. B. [5] oder [3, 2]
export function measure(root, rowsFor) {
  const css = getComputedStyle(root);
  const pad = (side) => parseFloat(css[`padding${side}`]) || 0;
  const left = pad("Left"), top = pad("Top");
  const w = root.clientWidth - left - pad("Right");
  const h = root.clientHeight - top - pad("Bottom");
  const rows = rowsFor(w > h * .8);
  const gap = Math.max(10, Math.min(26, w * .03));
  const handGap = Math.max(18, h * .06);
  const byWidth = (w - gap * (rows[0] - 1)) / rows[0];
  const byHeight = (h - gap * (rows.length - 1) - handGap * 2) / (rows.length + 1.12) / RATIO;
  const cardW = Math.floor(Math.max(44, Math.min(byWidth, byHeight, 150)));
  const cardH = cardW * RATIO;
  root.style.setProperty("--w", `${cardW}px`);

  const drop = handDrop();
  const fieldH = rows.length * cardH + (rows.length - 1) * gap;
  const fieldTop = top + Math.max(0, (h - cardH * 1.12 - handGap - fieldH) / 2);
  const slots = rows.flatMap((n, row) => {
    const rowW = n * cardW + (n - 1) * gap;
    return Array.from({ length: n }, (_, c) => ({
      x: left + (w - rowW) / 2 + cardW / 2 + c * (cardW + gap),
      y: fieldTop + cardH / 2 + row * (cardH + gap),
    }));
  });

  return {
    cardW, cardH, slots,
    centerX: left + w / 2,
    handTop: top + h - cardH * (1.4 - drop), // ab hier gilt eine gezogene Karte als „über der Hand“
    // Platz der i-ten von n Handkarten, als leichter Fächer
    hand(i, n) {
      const step = n > 1 ? Math.min(cardW * .8, (w - cardW * 1.15) / (n - 1)) : 0;
      const off = i - (n - 1) / 2;
      return { x: left + w / 2 + off * step, y: top + h - cardH * (.56 - drop) + off * off * cardH * .012, angle: off * 3.5, z: 10 + i };
    },
  };
}

// Kasten einer gedrehten Karte im Fenster; root ist der Tisch, zu dem x und y gehören. Die Tabletts am Rand weichen
// allen Kästen aus (js/trays.js). raise: so weit kann die Karte angehoben werden
export function cardBox(root, { x, y, angle = 0 }, cardW, raise = 0) {
  const at = root.getBoundingClientRect(), a = Math.abs(angle) * Math.PI / 180, cardH = cardW * RATIO;
  const w = (Math.cos(a) * cardW + Math.sin(a) * cardH) / 2, h = (Math.cos(a) * cardH + Math.sin(a) * cardW) / 2;
  return { left: at.left + x - w, right: at.left + x + w, top: at.top + y - h - raise, bottom: at.top + y + h };
}

// Nächster freier Platz in Reichweite, sonst null
export function nearest(slots, x, y, reach, isFree) {
  let best = null, bestD = reach;
  for (const slot of slots) {
    const d = Math.hypot(slot.x - x, (slot.y - y) / RATIO);
    if (d < bestD && isFree(slot)) { best = slot; bestD = d; }
  }
  return best;
}
