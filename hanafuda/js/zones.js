// Zeichnet am Spieltisch die Plätze ein, auf denen Karten liegen: das Feld, den Stapel und je Spieler die vier Stöße der gewonnenen
// Karten. Nur auf Hintergründen mit zones (js/designs.js), im reinen Schwarz nicht. Wo die Plätze sind, sagt die Aufteilung des
// Spiels (*-layout.js); darum stimmt es bei jedem Spiel, hoch wie quer, und auch dann, wenn das Feld eine Spalte mehr braucht.
import { currentBackground, isBlack } from "./designs.js";
import { RATIO } from "./table.js";

const SIGNS = ["光", "種", "短", "カス"]; // wie TYPE_ORDER
const AIR = 1.9; // so weit steht der Rahmen über die Karte hinaus

export const hasZones = () => !!currentBackground().zones && !isBlack();

export class Zones {
  constructor(root) {
    this.box = document.createElement("div");
    this.box.className = "zones";
    this.box.setAttribute("aria-hidden", "true");
    root.prepend(this.box);
    this.all = new Map(); // Schlüssel → Element; sie bleiben, damit sie sich weich verschieben
  }
  // cells: Mitten der Plätze im Feld · piles: je Spieler die Kästen seiner Stöße · area: das Feld samt Stapel
  draw(L, cells, piles) {
    const seen = new Set();
    const put = (key, className, { x, y, w, h }, sign = "") => {
      seen.add(key);
      let e = this.all.get(key);
      if (!e) {
        e = document.createElement("div");
        e.className = `zone ${className}`;
        e.textContent = sign;
        this.box.append(e);
        this.all.set(key, e);
      }
      e.style.cssText = `transform: translate(${x.toFixed(1)}px, ${y.toFixed(1)}px); width: ${w.toFixed(1)}px; height: ${h.toFixed(1)}px; font-size: ${(Math.min(w, h * .6) * (sign.length > 1 ? .42 : .6)).toFixed(1)}px`;
    };
    const w = L.field + AIR * 2, h = L.field * RATIO + AIR * 2;
    const spot = ({ x, y }) => ({ x: x - w / 2, y: y - h / 2, w, h });
    cells.forEach(({ i, ...at }) => put(`feld-${i}`, "cell", spot(at)));
    put("deck", "deck", spot(L.deck), "札");
    piles.forEach((zones, who) => zones.forEach(({ x, y, w, h, group }) => put(`${who}-${group}`, `pile pile-${group}`, { x, y: y - h / 2 - AIR, w, h: h + AIR * 2 }, SIGNS[group])));
    for (const [key, e] of this.all) if (!seen.has(key)) { e.remove(); this.all.delete(key); }
  }
  clear() {
    this.box.replaceChildren();
    this.all.clear();
  }
}
