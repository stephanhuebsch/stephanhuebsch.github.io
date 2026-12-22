// Zwei Tabletts mit einer Schale Matcha, vom linken und rechten Bildschirmrand abgeschnitten. Sie gehören zum
// Hintergrund und weichen allem aus: Unter einer Karte darf nie ein Tablett liegen. Darum meldet jede Ansicht
// ihre Kästen (s. boxes() in home-hand.js und game-probe.js), und hier wird der beste freie Platz am Rand gesucht.
const PAIRS = ["schwarz", "hell", "rot", "bambus", "pflaume", "nuss"]; // backgrounds/tablett/<id>-links.svg und -rechts.svg
const GROUNDS = ["spielmatte", "tatami", "tatami-beige", "steingarten"];
const REACH = .47; // halbe Breite eines Tabletts samt Drehung, als Anteil des Bilds
const SHOWN = .56; // so viel vom Bild ist höchstens zu sehen
const LEAST = .2; // darunter wäre die Schale nicht mehr zu erkennen, dann lieber keines
const GAP = 8; // Pixel Abstand zu Karten und Knöpfen

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
let pair = "";
let space = null; // liefert die Kästen der aktuellen Ansicht: [{ left, top, right, bottom }]
let run = 0;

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

// Bester Platz an einem Rand: möglichst viel zu sehen, möglichst nah an der gewünschten Höhe
function spot(things, { H, top, size, wish }) {
  const r = REACH * size, square = pair === "hell";
  let best = null;
  for (let cy = top + r; cy <= H - r; cy += 4) {
    const cx = Math.min((SHOWN - .5) * size, limit(cy, r, square, things));
    const score = cx / size - Math.abs(cy - wish) / H * .15;
    if (!best || score > best.score) best = { cx, cy, score, shown: cx / size + .5 };
  }
  return best && best.shown >= LEAST ? best : null;
}

function plan(boxes, stones) {
  const W = root.clientWidth, H = $("trays").clientHeight;
  const top = document.querySelector(".bar").getBoundingClientRect().bottom + 12;
  const full = Math.max(165, Math.min(W * .26, H * .42, 340));
  const left = [...boxes, ...stones];
  const right = left.map((o) => (o.r ? { ...o, x: W - o.x } : { left: W - o.right, top: o.top, bottom: o.bottom }));
  let best = null;
  for (const k of [1, .85, .7]) { // lieber etwas kleiner als kaum zu sehen
    const size = full * k;
    const l = spot(left, { H, top, size, wish: H * .8 }), r = spot(right, { H, top, size, wish: top + H * .05 + size / 2 });
    const score = (l?.score ?? -1) + (r?.score ?? -1) + k * .5;
    if (!best || score > best.score) best = { score, size, links: l && { x: l.cx, y: l.cy }, rechts: r && { x: W - r.cx, y: r.cy } };
  }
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
  const layer = $("trays");
  let at = null;
  if (space && GROUNDS.includes(root.dataset.bg)) {
    const boxes = space();
    at = plan(boxes, stones(.49)); // möglichst auch nicht auf dem geharkten Kreis um die Steine
    if (!at.links || !at.rechts) at = plan(boxes, stones(.28));
  }
  for (const tray of layer.children) {
    const spot = at?.[tray.dataset.side];
    if (spot) {
      tray.style.width = `${at.size}px`;
      tray.style.translate = `${spot.x - at.size / 2}px ${spot.y - at.size / 2}px`;
      layer.offsetWidth; // ein verstecktes springt an seinen Platz und gleitet erst dann herein
    }
    tray.classList.toggle("away", !spot);
  }
}

// Neue Ansicht oder neues Spiel: Die alten Tabletts gleiten hinaus, ein anderes Paar herein
export async function showTrays(boxes) {
  const me = ++run, layer = $("trays"), first = !pair;
  space = null;
  place();
  const rest = PAIRS.filter((id) => id !== pair);
  pair = rest[Math.floor(Math.random() * rest.length)];
  if (!first) await new Promise((done) => setTimeout(done, 360));
  if (me !== run) return;
  await Promise.allSettled([...layer.children].map((tray) => {
    tray.src = `backgrounds/tablett/${pair}-${tray.dataset.side}.svg`;
    return tray.decode();
  }));
  if (me !== run) return;
  space = boxes;
  place();
}

export function setupTrays() {
  // Nach dem Umbau der Ansicht, darum erst im nächsten Bild
  new ResizeObserver(() => requestAnimationFrame(place)).observe($("trays"));
  new MutationObserver(place).observe(root, { attributeFilter: ["data-bg"] });
}
