// Tischaufteilung für Koi-Koi. Hochformat, von oben: Hand des Gegners, seine gewonnenen Karten, das Feld in drei
// Reihen, die eigenen gewonnenen Karten, die eigene Hand. Querformat: Das Feld hat zwei Reihen, und die gewonnenen
// Karten liegen links und rechts neben den Händen. Genommen wird, was die größeren Karten ergibt.
//
// Alle Maße hängen an field, der Breite einer Karte im Feld. --w am Tisch ist die Breite der Handkarten; die übrigen
// Karten sind im Verhältnis dazu verkleinert (size).
import { cardBox, handDrop, isPhone } from "./layout.js";
import { RATIO } from "./table.js";

const HAND = 1.15, TAKEN = .62, BACKS = .42; // Kartenbreiten im Verhältnis zum Feld
const HAND_SIZE = 8;
const PLATE = 66; // Breite der Punktetafeln
const LARGEST = 132;
const TUCK = .1; // am Handy steckt die Hand des Gegners so weit unter der roten Leiste
const FRINGE = 8; // so weit reicht deren ausgefranste Kante in den oberen Innenabstand des Tischs

export const PORTRAIT = { rows: 3, cols: 5, extra: 1 }, LANDSCAPE = { rows: 2, cols: 7, extra: 2 };

export function measure(root) {
  const css = getComputedStyle(root);
  const pad = (side) => parseFloat(css[`padding${side}`]) || 0;
  const left = pad("Left"), top = pad("Top");
  const w = root.clientWidth - left - pad("Right"), h = root.clientHeight - top - pad("Bottom");
  const tuck = isPhone() ? TUCK : 0, up = isPhone() ? FRINGE : 0;
  const seen = 1.06 - handDrop(); // so viel ihrer Höhe ragt die mittlere Handkarte ins Bild
  const gap = Math.max(4, Math.min(14, Math.min(w, h) * .014)); // zwischen den Karten im Feld
  const air = Math.max(6, Math.min(22, h * .016)); // zwischen den Bereichen

  const handStep = (field, most) => Math.min(field * HAND * .62, (most - field * HAND * 1.12) / (HAND_SIZE - 1));
  const tall = Math.min(LARGEST, (w - gap * 4) / 5, (h + up - air * 4 - gap * 2) / (RATIO * (BACKS * (1 - tuck) + TAKEN * 2 + 3 + HAND * seen)));
  // Quer müssen neben der Hand auf jeder Seite zwei Stöße gewonnener Karten Platz haben
  const flat = Math.min(LARGEST, (w - gap * 7) / 7.3, (h - air * 2 - gap) / (RATIO * (TAKEN + 2 + HAND * seen)),
    (w - 2 * PLATE - 8 * gap) / (HAND * 4.8 + TAKEN * 3 * 2));
  const wide = flat > tall;
  const { rows, cols, extra } = wide ? LANDSCAPE : PORTRAIT;
  const field = Math.max(30, Math.floor(wide ? flat : tall)), hand = Math.round(field * HAND);
  const high = (share) => field * share * RATIO;
  root.style.setProperty("--w", `${hand}px`);

  // Feld: in der Mitte zwischen den gewonnenen Karten beider Seiten
  const middle = left + w / 2, bottom = top + h;
  const aside = wide ? field * .3 : 0; // quer hat der Stapel links eine eigene Spalte
  const fieldW = Math.min(w, field * cols + gap * (cols - 1) + aside), fieldH = field * RATIO * rows + gap * (rows - 1);
  const handH = field * HAND * RATIO * seen;
  const backsTop = top - up - high(BACKS) * tuck;
  const above = wide ? top + high(TAKEN) : backsTop + high(BACKS) + air + high(TAKEN);
  const below = bottom - handH - (wide ? 0 : air + high(TAKEN));
  const fieldTop = (above + below - fieldH) / 2, fieldLeft = middle - fieldW / 2;
  const slack = Math.min(24, Math.max(0, fieldTop - above - air)); // übriger Platz rückt die Reihen näher ans Feld
  const deck = { x: fieldLeft + field / 2, y: fieldTop + fieldH / 2 };

  // Gewonnene Karten: Mitte ihrer Reihe, dazu die Abschnitte { left, width }, auf die sich die Stöße verteilen
  const rowY = [below + (wide ? handH - high(TAKEN) / 2 : high(TAKEN) / 2 - slack * .5), above - high(TAKEN) / 2 + (wide ? 0 : slack * .5)];
  const plateH = Math.max(42, Math.min(66, high(TAKEN)));
  const step = handStep(field, wide ? field * HAND * 4.8 : w), handW = field * HAND * 1.12 + step * (HAND_SIZE - 1);
  const strip = Math.min(w, wide ? Math.max(fieldW, handW + 2 * (PLATE + gap + field * 3.4)) : Math.max(fieldW, 340));
  const start = middle - strip / 2 + PLATE + gap * 2, end = middle + strip / 2;
  const beside = (handW + (wide ? field * .25 : 0)) / 2 + gap;
  const parts = wide ? [{ left: start, width: middle - beside - start }, { left: middle + beside, width: end - middle - beside }] : [{ left: start, width: end - start }];

  const cell = (i, crowded) => {
    const n = cols + (crowded ? extra : 0), c = Math.floor(i / rows), r = i % rows;
    const first = wide ? 1 : 0, from = deck.x + (wide ? field + gap + aside : 0), to = fieldLeft + fieldW - field / 2;
    return { x: from + (c - first) * (to - from) / (n - 1 - first), y: fieldTop + field * RATIO / 2 + r * (field * RATIO + gap) };
  };
  // Quer gehört die erste Spalte dem Stapel, hoch nur ihre Mitte
  const usable = (c, r) => (wide ? c > 0 : c > 0 || r !== 1);
  const list = (from, to) => Array.from({ length: (to - from) * rows }, (_, k) => k + from * rows).filter((i) => usable(Math.floor(i / rows), i % rows));
  const centre = { x: middle + (wide ? field * .6 : field * .2), y: deck.y };
  const cells = list(0, cols).sort((a, b) => dist(cell(a), centre) - dist(cell(b), centre)); // von der Mitte nach außen
  // Am Handy reicht das Feld fast bis zum Rand. Seine letzte Spalte braucht es kaum je: Mit Zubehör bleibt sie frei dafür
  const edge = !wide && root.clientWidth - fieldLeft - fieldW < 60 ? list(cols - 1, cols) : [];
  const box = (l, t, width, height) => ({ left: l, top: t, right: l + width, bottom: t + height });

  return {
    wide, field, hand, gap, deck,
    size: { field: field / hand, taken: field * TAKEN / hand, backs: field * BACKS / hand },
    cells, edge, spare: list(cols, cols + extra), cell,
    area: box(fieldLeft, fieldTop, fieldW, fieldH),
    handTop: bottom - handH - field * .15, // ab hier gilt eine gezogene Karte als „über der Hand“
    // Platz der i-ten von n Handkarten, als leichter Fächer
    mine(i, n) {
      const off = i - (n - 1) / 2, wider = n > 1 ? Math.min(field * HAND * .8, step * (HAND_SIZE - 1) / (n - 1)) : 0;
      return { x: middle + off * wider, y: bottom - handH + field * HAND * RATIO * (.5 + off * off * .0085), angle: off * 2.7, z: 200 + i };
    },
    theirs(i, n) {
      const off = i - (n - 1) / 2;
      return { x: middle + off * field * BACKS * .62, y: backsTop + high(BACKS) / 2 - off * off * .4, angle: -off * 1.6, z: 10 + i, size: field * BACKS / hand };
    },
    plate: (who) => ({ x: middle - strip / 2, y: rowY[who] - plateH / 2, w: PLATE, h: plateH }),
    // Lage aller gewonnenen Karten einer Seite. groups: vier Stöße (Lichter, Tane, Schleifen, Kasu)
    taken(who, groups) {
      const m = field * TAKEN, spots = [];
      const sides = wide ? [groups.slice(0, 2), groups.slice(2)] : [groups];
      sides.forEach((side, k) => {
        const full = side.filter((g) => g.length), space = gap * 1.5;
        const wish = (g) => m * (g === groups[3] ? .2 : .45); // Kasu dürfen enger liegen, da zählt nur die Anzahl
        const need = full.reduce((n, g) => n + (g.length - 1) * wish(g), 0);
        const free = parts[k].width - full.length * m - (full.length - 1) * space;
        const tight = need > free ? Math.max(0, free) / need : 1;
        let x = parts[k].left + m / 2;
        for (const g of full) {
          g.forEach((card, i) => {
            if (i) x += wish(g) * tight;
            spots.push({ card, x, y: rowY[who], z: 10 + i, size: m / hand, last: i === g.length - 1, group: groups.indexOf(g) });
          });
          x += m + space;
        }
      });
      return spots;
    },
    // Alles, wo im Lauf des Spiels Karten oder Tafeln liegen können (für js/trays.js). spared: ohne die Spalte edge
    boxes(spared = false) {
      const at = root.getBoundingClientRect(), on = (b) => ({ left: at.left + b.left, right: at.left + b.right, top: at.top + b.top, bottom: at.top + b.bottom });
      const every = Array.from({ length: HAND_SIZE }, (_, i) => i);
      return [
        on(box(fieldLeft - 4, fieldTop - 4, fieldW + 8 - (spared && edge.length ? field * .9 + gap : 0), fieldH + 8)),
        ...[0, 1].map((who) => on(box(middle - strip / 2, rowY[who] - Math.max(plateH, high(TAKEN)) / 2, strip, Math.max(plateH, high(TAKEN))))),
        ...every.map((i) => cardBox(root, this.mine(i, HAND_SIZE), hand, hand * RATIO * .2)),
        ...every.map((i) => cardBox(root, this.theirs(i, HAND_SIZE), field * BACKS)),
      ];
    },
  };
}

const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) / RATIO);
