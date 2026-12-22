// Zubehör: zwei Tabletts mit einer Schale Matcha, vom linken und rechten Bildschirmrand oder einer Ecke abgeschnitten.
// Sie gehören zum Hintergrund und weichen allem aus: Unter einer Karte darf nie ein Tablett liegen. Darum meldet jede
// Ansicht ihre Kästen (s. boxes() in home-hand.js und koikoi-layout.js), und hier wird der beste freie Platz gesucht.
import { currentAccessory } from "./designs.js";
import { isPhone } from "./layout.js";

const GROUNDS = ["spielmatte", "tatami", "tatami-beige", "steingarten"];
const REACH = .47; // halbe Breite eines Tabletts samt Drehung, als Anteil des Bilds
const SHOWN = .56; // so viel von der Breite ist an der Seite höchstens zu sehen …
const CORNER = .74; // … und so viel in einer Ecke, wo auch oben oder unten etwas fehlt
const CUT = .3; // so viel darf oben oder unten höchstens fehlen
const LEAST = .27; // Anteil der Fläche; darunter wäre die Schale nicht mehr zu erkennen, dann lieber keines
const APART = .45; // so viel Höhenunterschied haben die beiden mindestens, als Anteil ihrer Größe
const GAP = 8; // Pixel Abstand zu Karten und Knöpfen

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
let pair = "keines"; // was gerade geladen ist
let space = null; // liefert die Kästen der aktuellen Ansicht: [{ left, top, right, bottom }]
let last = null; // wo die Tabletts gerade stehen, s. plan()

// Wie weit darf die Mitte eines Tabletts vom linken Rand hereinragen? Runde Hindernisse (Steine) haben ein r
function limit(cy, r, square, things) {
  let most = Infinity;
  for (const o of things) {
    const R = o.r ? o.r + r * (square ? 1.2 : 1) : r + GAP;
    const dy = o.r ? Math.abs(cy - o.y) : Math.max(0, o.top - cy, cy - o.bottom);
    if (dy >= R) continue;
    most = Math.min(most, (o.r ? o.x : o.left) - (square && !o.r ? R : Math.sqrt(R * R - dy * dy)));
  }
  return most;
}

// Alle Plätze an einem Rand; cy und cx sind die Mitte, area der Anteil des Tabletts, der zu sehen ist
function spots(things, { H, top, size }) {
  const r = REACH * size, square = pair === "hell", all = [];
  for (let cy = top + r - CUT * size; cy <= H - r + CUT * size; cy += 6) {
    const cut = Math.max(0, top - (cy - r), cy + r - H) / size;
    const most = SHOWN + (CORNER - SHOWN) * cut / CUT;
    const cx = Math.min((most - .5) * size, limit(cy, r, square, things));
    const shown = cx / size + .5;
    const area = shown * (1 - cut);
    if (area >= LEAST) all.push({ cx, cy, area });
  }
  return all;
}

// Möglichst viel zu sehen und auf deutlich verschiedener Höhe, am liebsten links unten und rechts oben
function rate(l, r, size, H, k) {
  const apart = l.cy - r.cy;
  if (Math.abs(apart) < APART * size) return -Infinity;
  return l.area + r.area + Math.min(1, Math.abs(apart) / (H * .4)) * .5 + (apart > 0 ? .03 : 0) + k * .5;
}

function plan(boxes, stones) {
  const W = root.clientWidth, H = $("trays").clientHeight;
  const bar = document.querySelector(".bar");
  // Am Handy schauen sie unter der roten Leiste hervor. Am Desktop ist die Leiste durchsichtig, dort weichen sie den Knöpfen aus
  const top = isPhone() ? bar.getBoundingClientRect().bottom : 0;
  const buttons = isPhone() ? [] : [...bar.children].map((e) => e.getBoundingClientRect()).filter((b) => b.width);
  const full = Math.max(165, Math.min(W * .26, H * .42, 340));
  const left = [...boxes, ...buttons, ...stones];
  const right = left.map((o) => (o.r ? { ...o, x: W - o.x } : { left: W - o.right, top: o.top, bottom: o.bottom }));
  let best = null;
  const offer = (next) => { if (!best || next.score > best.score) best = next; };
  for (const k of [1, .85, .7]) { // lieber etwas kleiner als kaum zu sehen
    const size = full * k;
    const ls = spots(left, { H, top, size }), rs = spots(right, { H, top, size });
    const set = (links, rechts, score) => offer({ score, W, H, pair, size, k, links, rechts });
    set(null, null, -9);
    for (const l of ls) set(l, null, l.area + k * .5 - 1); // eines allein nur, wenn für zwei kein Platz ist
    for (const r of rs) set(null, r, r.area + k * .5 - 1);
    for (const l of ls) for (const r of rs) set(l, r, rate(l, r, size, H, k));
  }
  // Was schon steht, bleibt stehen, solange es dort frei und nicht viel schlechter zu sehen ist
  const free = (spot, things) => limit(spot.cy, REACH * last.size, pair === "hell", things) >= spot.cx
    && spot.cy >= top + (REACH - CUT) * last.size;
  if (last?.links && last.rechts && last.W === W && last.H === H && last.pair === pair && free(last.links, left) && free(last.rechts, right)
    && rate(last.links, last.rechts, last.size, H, last.k) >= best.score - .15) return last;
  return best;
}

// Die Steine im Garten; ihre Lage steht in style.css. ring: Anteil des Bilds, der frei bleiben soll
function stones(ring) {
  if (root.dataset.bg !== "steingarten") return [];
  const css = getComputedStyle(root);
  const places = css.backgroundPosition.split(","), sizes = css.backgroundSize.split(",");
  return [0, 1].map((i) => {
    const [x, y] = places[i].trim().split(" ").map(parseFloat), size = parseFloat(sizes[i]);
    return { x: x + size * .51, y: y + size * (ring < .4 ? .48 : .5), r: size * ring };
  });
}

function place() {
  if (!space) return;
  const layer = $("trays");
  let at = null;
  if (pair !== "keines" && GROUNDS.includes(root.dataset.bg)) {
    const boxes = space();
    at = plan(boxes, stones(.49)); // möglichst auch nicht auf dem geharkten Kreis um die Steine
    if (!at.links || !at.rechts) at = plan(boxes, stones(.28));
  }
  last = at;
  for (const tray of layer.children) {
    const { side } = tray.dataset, spot = at?.[side];
    if (spot) {
      const x = side === "links" ? spot.cx : at.W - spot.cx;
      tray.style.width = `${at.size}px`;
      tray.style.translate = `${x - at.size / 2}px ${spot.cy - at.size / 2}px`;
      layer.offsetWidth; // ein verstecktes springt an seinen Platz und gleitet erst dann herein
    }
    tray.classList.toggle("away", !spot);
  }
}

// Neue Ansicht: Die Tabletts bleiben stehen und rücken nur zur Seite, wo sie im Weg wären
export function showTrays(boxes) {
  space = boxes;
  place();
}

// Lädt das gewählte Zubehör; bis die Bilder da sind, bleibt alles, wie es ist
export async function applyAccessory() {
  const { id } = currentAccessory();
  if (id === pair) return;
  if (id !== "keines") {
    const urls = [...$("trays").children].map((tray) => `backgrounds/tablett/${id}-${tray.dataset.side}.svg`);
    await Promise.allSettled(urls.map((url) => Object.assign(new Image(), { src: url }).decode()));
    if (currentAccessory().id !== id) return; // inzwischen anders gewählt
    [...$("trays").children].forEach((tray, i) => { tray.src = urls[i]; });
  }
  pair = id;
  place();
}

export function setupTrays() {
  // Nach dem Umbau der Ansicht, darum erst im nächsten Bild
  new ResizeObserver(() => requestAnimationFrame(place)).observe($("trays"));
  new MutationObserver(place).observe(root, { attributeFilter: ["data-bg"] });
  applyAccessory();
}
