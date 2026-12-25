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

export const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
// Aus Tischkoordinaten in Fensterkoordinaten
export function onScreen(root, b) {
  const at = root.getBoundingClientRect();
  return { left: at.left + b.left, right: at.left + b.right, top: at.top + b.top, bottom: at.top + b.bottom };
}

// Der freie Platz am Tisch und die Abstände, die alle Aufteilungen verwenden
export function frame(root) {
  const css = getComputedStyle(root);
  const pad = (side) => parseFloat(css[`padding${side}`]) || 0;
  const left = pad("Left"), top = pad("Top");
  const w = root.clientWidth - left - pad("Right"), h = root.clientHeight - top - pad("Bottom");
  return {
    left, top, w, h, middle: left + w / 2, bottom: top + h,
    seen: 1.06 - handDrop(), // so viel ihrer Höhe ragt die mittlere Handkarte ins Bild
    gap: Math.max(4, Math.min(14, Math.min(w, h) * .014)), // zwischen den Karten im Feld
    air: Math.max(6, Math.min(22, h * .016)), // zwischen den Bereichen
  };
}

// Quer oder hoch: was die größeren Karten erlaubt (flat und tall sind ihre Breiten). Ein hohes schmales Handy bleibt hoch, auch wenn die
// Leiste einer gespielten Partie (js/replay.js) den Tisch fast quadratisch macht: Quer fehlt an den Seiten der Platz für die Tafeln
export const sideways = (root, flat, tall) => flat > tall && !(root.clientWidth < 500 && innerHeight > innerWidth);

// Die Plätze im Feld: rows Reihen, cols Spalten, bei Bedarf extra weitere, dann rücken alle zusammen. area ist der Kasten
// des Felds, field die Kartenbreite. Der Stapel hat links quer (wide) die erste Spalte samt aside für sich, hoch nur ihre Mitte
export function fieldGrid(root, { rows, cols, extra }, { wide, area, field, gap, aside, middle }) {
  const deck = { x: area.left + field / 2, y: (area.top + area.bottom) / 2 };
  const cell = (i, crowded) => {
    const n = cols + (crowded ? extra : 0), c = Math.floor(i / rows), r = i % rows;
    const first = wide ? 1 : 0, from = deck.x + (wide ? field + gap + aside : 0), to = area.right - field / 2;
    return { x: from + (c - first) * (to - from) / (n - 1 - first), y: area.top + field * RATIO / 2 + r * (field * RATIO + gap) };
  };
  const usable = (c, r) => (wide ? c > 0 : c > 0 || r !== 1);
  const list = (from, to) => Array.from({ length: (to - from) * rows }, (_, k) => k + from * rows).filter((i) => usable(Math.floor(i / rows), i % rows));
  const centre = { x: middle + (wide ? field * .6 : field * .2), y: deck.y };
  const cells = list(0, cols).sort((a, b) => dist(cell(a), centre) - dist(cell(b), centre)); // von der Mitte nach außen
  // Am Handy reicht das Feld fast bis zum Rand. Seine letzte Spalte braucht es kaum je: Mit Zubehör bleibt sie frei dafür
  const edge = !wide && root.clientWidth - area.right < 60 ? list(cols - 1, cols) : [];
  return { deck, area, cells, edge, spare: list(cols, cols + extra), cell };
}

// Platz der i-ten von n Handkarten, als leichter Fächer. most: so viele sind es am Anfang, step: ihr Abstand dann,
// card: Kartenbreite, y: Mitte der mittleren Karte, wider: Abstand, wenn es weniger werden
export const handSpot = (i, n, { most, step, card, wider, middle, y }) => {
  const off = i - (n - 1) / 2, apart = n > 1 ? Math.min(wider, step * (most - 1) / (n - 1)) : 0;
  return { x: middle + off * apart, y: y + card * RATIO * off * off * .0085, angle: off * 2.7, z: 200 + i };
};

// So viel vom Abstand zweier Handkarten darf es höchstens sein, in Kartenbreiten: Am Desktop sieht man mehr von den Bildern
export const handApart = () => (PHONE.matches ? .62 : .76);
// Breite der Hand im Querformat: 4,8 Karten hat sie immer, am Desktop nimmt sie sich mehr, soweit most es zulässt.
// Die Karten selbst werden dadurch nie kleiner. size: so viele sind es am Anfang
export const handRoom = (card, size, most) => (PHONE.matches ? card * 4.8 : Math.max(card * 4.8, Math.min(card * (1.12 + handApart() * (size - 1)), most)));

// Der Stapel liegt nicht ganz ordentlich: So weit ist eine Karte darin höchstens verschoben (in Kartenbreiten) und verdreht (in Grad)
const MESS = { x: .04, y: .025, angle: 3 };
export const messy = () => Object.fromEntries(Object.entries(MESS).map(([key, most]) => [key, (Math.random() * 2 - 1) * most]));
export const deckBox = (root, deck, field) => cardBox(root, { ...deck, angle: MESS.angle }, field * (1 + MESS.x * 2)); // für js/trays.js

// Lage der gewonnenen Karten eines Spielers. groups: vier Stöße (Lichter, Tane, Schleifen, Kasu) · rows: Abschnitte
// { left, width, y, groups: [von, bis] } · card: Kartenbreite · size: dieselbe im Verhältnis zu --w · space: zwischen den Stößen
// zoned: Jeder Stoß hat einen eingezeichneten Platz (js/zones.js), auch ein leerer; zusammen füllen die Plätze die Reihe
export function pileSpots(groups, rows, { card, size, space, zoned = false }) {
  const spots = [];
  for (const { row, g, group, left, step } of pileZones(groups, rows, { card, space, zoned })) {
    g.forEach((c, i) => spots.push({ card: c, x: left + card / 2 + i * step, y: row.y, z: 10 + i, size, last: i === g.length - 1, group }));
  }
  return spots;
}
// Wo jeder Stoß beginnt und wie weit seine Karten auseinanderliegen; mit zoned auch der Kasten seines Platzes (zone: { x, w })
export function pileZones(groups, rows, { card, space, zoned = false }) {
  const all = [];
  for (const row of rows) {
    const full = groups.map((g, group) => ({ g, group })).slice(...row.groups).filter(({ g }) => zoned || g.length);
    const pad = zoned ? space * .5 : 0, gaps = full.length * pad * 2 + (full.length - 1) * space * (zoned ? .5 : 1);
    const wish = ({ g, group }) => Math.max(0, g.length - 1) * card * (group === 3 ? .2 : .45); // Kasu dürfen enger liegen, da zählt nur die Anzahl
    const need = full.reduce((n, f) => n + wish(f), 0), free = row.width - full.length * card - gaps;
    const tight = need > free ? Math.max(0, free) / need : 1;
    const spare = zoned ? Math.max(0, free - need) / full.length : 0;
    let x = row.left;
    for (const f of full) {
      const w = card + wish(f) * tight + pad * 2 + spare;
      all.push({ ...f, row, left: x + pad, step: f.g.length > 1 ? wish(f) * tight / (f.g.length - 1) : 0, zone: { x, w } });
      x += w + space * (zoned ? .5 : 1);
    }
  }
  return all;
}

const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) / RATIO);

// Der nächste Platz in Reichweite, sonst null
export function nearest(places, x, y, reach = Infinity) {
  let best = null, bestD = reach;
  for (const place of places) {
    const d = Math.hypot(place.x - x, (place.y - y) / RATIO);
    if (d < bestD) { best = place; bestD = d; }
  }
  return best;
}
