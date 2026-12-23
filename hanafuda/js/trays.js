// Zubehör: zwei Tabletts (oder Figuren, Bälle …), vom linken und rechten Bildschirmrand oder einer Ecke abgeschnitten.
// Reicht der Platz dafür nicht, stehen beide auf derselben Seite, leicht versetzt.
// Sie gehören zum Hintergrund und weichen allem aus: Unter einer Karte darf nie ein Tablett liegen. Darum meldet jede
// Ansicht ihre Kästen (s. boxes() in home-hand.js und koikoi-layout.js), und hier wird der beste freie Platz gesucht.
import { isUsed, restore, setupAccessory, warm } from "./accessory.js";
import { currentAccessory } from "./designs.js";
import { isPhone } from "./layout.js";

const REACH = .47; // halbe Breite eines Tabletts samt Drehung, als Anteil des Bilds
const SHOWN = .56; // so viel von der Breite ist an der Seite höchstens zu sehen …
const CORNER = .74; // … und so viel in einer Ecke, wo auch oben oder unten etwas fehlt
const CUT = .3; // so viel darf oben oder unten höchstens fehlen
const WHOLE = .97; // Figuren dürfen auch ganz zu sehen sein, dafür etwas kleiner:
const SMALLER = .78;
const LEAST = .27; // Anteil der Fläche; darunter wäre die Schale nicht mehr zu erkennen, dann lieber keines
const APART = .45; // so viel Höhenunterschied haben die beiden mindestens, als Anteil ihrer Größe
const SHIFT = .1; // so weit sind zwei auf derselben Seite gegeneinander versetzt, als Anteil ihrer Größe
const GAP = 8; // Pixel Abstand zu Karten und Knöpfen

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
let pair = currentAccessory(), loaded = false; // das Zubehör, das gerade zu sehen ist
let wanted = null; // … und das zuletzt gewählte
let leaving = false; // das alte gleitet gerade hinaus
let space = null; // liefert die Kästen der aktuellen Ansicht: [{ left, top, right, bottom }]
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const OUT = 350; // Millisekunden zum Hinausgleiten, wie in style.css unter .tray.away
const moves = new WeakMap(); // Tablett → Wecker, der es auf der anderen Seite wieder hereinholt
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

// Alle Plätze an einem Rand; cy und cx (vom Rand aus) sind die Mitte, area der Anteil des Tabletts, der zu sehen ist
function spots(edge, things, { H, top, size }) {
  const r = REACH * size, { square, whole } = pair, all = [];
  for (let cy = top + r - (whole ? 0 : CUT * size); cy <= H - r + CUT * size; cy += 6) {
    const cut = Math.max(0, top - (cy - r), cy + r - H) / size;
    const most = whole ? WHOLE : SHOWN + (CORNER - SHOWN) * cut / CUT;
    const cx = Math.min((most - .5) * size, limit(cy, r, square, things));
    const shown = cx / size + .5;
    const area = shown * (1 - cut);
    if (area >= LEAST) all.push({ edge, cx, cy, cut, area });
  }
  return all;
}

// Möglichst viel zu sehen und auf deutlich verschiedener Höhe, am liebsten links unten und rechts oben
function rate(l, r, size, H, k) {
  const apart = l.cy - r.cy;
  if (Math.abs(apart) < APART * size) return -Infinity;
  return l.area + r.area + Math.min(1, Math.abs(apart) / (H * .4)) * .5 + (apart > 0 ? .03 : 0) + k * .5;
}

// Beide auf derselben Seite: a oben, b unten. Eines rückt etwas weiter hinaus, damit sie nicht wie aufgereiht dastehen
function stack(a, b, size, k) {
  const gap = (b.cy - a.cy) / size - REACH * 2;
  if (gap < .04) return null;
  const pull = (s) => { const cx = Math.min(a.cx, b.cx) - SHIFT * size; return { ...s, cx, area: (cx / size + .5) * (1 - s.cut) }; };
  if (Math.abs(a.cx - b.cx) < SHIFT * size) {
    const upper = pull(a), lower = pull(b);
    if (upper.area >= lower.area) a = upper;
    else b = lower;
    if (Math.min(a.area, b.area) < LEAST) return null;
  }
  return { a, b, score: a.area + b.area + Math.min(.5, gap) * .4 + k * .5 };
}

function plan(boxes, stones, scales = [1, .85, .7]) { // lieber etwas kleiner als kaum zu sehen
  const W = root.clientWidth, H = $("trays").clientHeight;
  const bar = document.querySelector(".bar");
  // Am Handy schauen sie unter der roten Leiste hervor. Am Desktop ist die Leiste durchsichtig, dort weichen sie den Knöpfen aus
  const top = isPhone() ? bar.getBoundingClientRect().bottom : 0;
  const buttons = isPhone() ? [] : [...bar.children].map((e) => e.getBoundingClientRect()).filter((b) => b.width);
  const full = Math.max(165, Math.min(W * .26, H * .42, 340)) * (pair.whole ? SMALLER : 1);
  const left = [...boxes, ...buttons, ...stones];
  const right = left.map((o) => (o.r ? { ...o, x: W - o.x } : { left: W - o.right, top: o.top, bottom: o.bottom }));
  let best = null;
  const offer = (next) => { if (!best || next.score > best.score) best = next; };
  for (const k of scales) {
    const size = full * k;
    const ls = spots("links", left, { H, top, size }), rs = spots("rechts", right, { H, top, size });
    const set = (links, rechts, score) => offer({ score, W, H, pair, size, k, links, rechts });
    set(null, null, -9);
    for (const l of ls) for (const r of rs) set(l, r, rate(l, r, size, H, k));
    // Beide auf einer Seite nur, wenn es anders nicht geht, und eines allein nur, wenn für zwei kein Platz ist
    for (const side of [ls, rs]) {
      for (const a of side) for (const b of side) {
        const both = b.cy > a.cy && stack(a, b, size, k);
        if (both) set(both.a, both.b, both.score - 3);
      }
    }
    for (const l of ls) set(l, null, l.area + k * .5 - 6);
    for (const r of rs) set(null, r, r.area + k * .5 - 6);
  }
  // Was schon steht, bleibt stehen, solange es dort frei und nicht viel schlechter zu sehen ist
  const free = (spot) => limit(spot.cy, REACH * last.size, pair.square, spot.edge === "links" ? left : right) >= spot.cx
    && spot.cy >= top + (REACH - CUT) * last.size;
  if (last?.links && last.rechts && last.W === W && last.H === H && last.pair === pair && free(last.links) && free(last.rechts)
    && last.score >= best.score - .15) return last;
  return best;
}

// Die Steine im Garten; ihre Lage steht in style.css, dort als zweites und drittes Bild nach dem Schleier. ring: Anteil des Bilds, der frei bleiben soll
function stones(ring) {
  if (root.dataset.bg !== "steingarten" || root.dataset.black !== undefined) return []; // „Reines Schwarz“ zeigt keine Steine
  const css = getComputedStyle(root);
  const places = css.backgroundPosition.split(","), sizes = css.backgroundSize.split(",");
  return [1, 2].map((i) => {
    const [x, y] = places[i].trim().split(" ").map(parseFloat), size = parseFloat(sizes[i]);
    return { x: x + size * .51, y: y + size * (ring < .4 ? .48 : .5), r: size * ring };
  });
}

function place() {
  if (!space || leaving) return;
  const layer = $("trays");
  let at = null;
  if (loaded && pair.id !== "keines") {
    const boxes = space();
    // Möglichst auch nicht auf dem geharkten Kreis um die Steine; zuletzt lieber zwei ganz kleine als nur eines
    for (const tries of [[.49], [.28], [.28, [.55]]]) {
      const next = plan(boxes, stones(tries[0]), tries[1]);
      if (!at || next.score > at.score) at = next;
      if (at.links && at.rechts) break;
    }
  }
  last = at;
  for (const tray of layer.children) {
    const spot = at?.[tray.dataset.side], { classList } = tray;
    clearTimeout(moves.get(tray));
    if (!spot) classList.add("away");
    else if (!classList.contains("away") && tray.dataset.edge !== spot.edge) { // nicht quer über den Tisch gleiten
      classList.add("away");
      moves.set(tray, setTimeout(put, calm.matches ? 0 : OUT, tray, spot, at));
    } else put(tray, spot, at);
  }
}

function put(tray, spot, { W, size }) {
  const x = spot.edge === "links" ? spot.cx : W - spot.cx, hidden = tray.classList.contains("away");
  if (hidden) tray.style.transition = "none"; // ein verstecktes springt an seinen Platz und gleitet erst dann herein
  tray.dataset.edge = spot.edge;
  tray.style.width = `${size}px`;
  tray.style.translate = `${x - size / 2}px ${spot.cy - size / 2}px`;
  if (!hidden) return;
  tray.offsetWidth;
  tray.style.transition = "";
  tray.classList.remove("away");
}

// Neue Ansicht: Die Tabletts bleiben stehen und rücken nur zur Seite, wo sie im Weg wären
export function showTrays(boxes) {
  space = boxes;
  place();
}

// Bei jedem Wechsel gleitet das alte Zubehör hinaus, während das neue lädt, und dann das neue herein
export async function applyAccessory() {
  const next = currentAccessory();
  if (next.id === wanted) return;
  wanted = next.id;
  const urls = next.id === "keines" ? [] : [...$("trays").children].map((tray) => `backgrounds/tablett/${next.id}-${tray.dataset.side}.svg`);
  await Promise.allSettled([leave(), ...urls.map((url) => Object.assign(new Image(), { src: url }).decode())]);
  if (wanted !== next.id) return; // inzwischen anders gewählt
  [...$("trays").children].forEach(restore);
  urls.forEach((url, i) => { $("trays").children[i].firstElementChild.src = url; });
  pair = next;
  loaded = true;
  leaving = false;
  place();
  setTimeout(() => (window.requestIdleCallback || setTimeout)(warm), 1500);
}

// Neue Runde: Was ausgetrunken, aufgegessen oder verbrannt ist (s. js/accessory.js), wird abgeräumt und frisch gebracht
export async function renewTrays() {
  const used = [...$("trays").children].filter(isUsed), id = wanted;
  if (!used.length || leaving) return;
  await leave(used);
  if (wanted !== id) return; // inzwischen ein anderes gewählt, das kommt von selbst
  used.forEach(restore);
  leaving = false;
  place();
}

function leave(trays = $("trays").children) {
  if (!loaded) return null;
  leaving = true;
  for (const tray of trays) {
    clearTimeout(moves.get(tray));
    tray.classList.add("away");
  }
  return new Promise((resolve) => setTimeout(resolve, last && !calm.matches ? OUT : 0));
}

export function setupTrays() {
  // Nach dem Umbau der Ansicht, darum erst im nächsten Bild
  new ResizeObserver(() => requestAnimationFrame(place)).observe($("trays"));
  new MutationObserver(place).observe(root, { attributeFilter: ["data-bg"] });
  setupAccessory();
  applyAccessory();
}
