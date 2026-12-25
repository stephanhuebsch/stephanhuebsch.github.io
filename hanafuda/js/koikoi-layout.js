// Tischaufteilung für Koi-Koi. Hochformat, von oben: Hand des Gegners, seine gewonnenen Karten, das Feld in drei
// Reihen, die eigenen gewonnenen Karten, die eigene Hand. Querformat: Das Feld hat zwei Reihen, und die gewonnenen
// Karten liegen links und rechts neben den Händen. Genommen wird, was die größeren Karten ergibt.
//
// Alle Maße hängen an field, der Breite einer Karte im Feld. --w am Tisch ist die Breite der Handkarten; die übrigen
// Karten sind im Verhältnis dazu verkleinert (size).
import { box, cardBox, deckBox, fieldGrid, frame, handApart, handRoom, handSpot, isPhone, onScreen, pileSpots, pileZones, sideways } from "./layout.js";
import { RATIO } from "./table.js";

const HAND = 1.15, TAKEN = .62, BACKS = .42; // Kartenbreiten im Verhältnis zum Feld
const HAND_SIZE = 8;
const PLATE = 66; // Breite der Punktetafeln
const LARGEST = 132;
const TUCK = .1; // am Handy steckt die Hand des Gegners so weit unter der roten Leiste
const FRINGE = 8; // so weit reicht deren ausgefranste Kante in den oberen Innenabstand des Tischs

export const PORTRAIT = { rows: 3, cols: 5, extra: 1 }, LANDSCAPE = { rows: 2, cols: 7, extra: 2 };

export function measure(root) {
  const { left, top, w, h, middle, bottom, seen, gap, air } = frame(root);
  const tuck = isPhone() ? TUCK : 0, up = isPhone() ? FRINGE : 0;

  const handStep = (field, most) => Math.min(field * HAND * handApart(), (most - field * HAND * 1.12) / (HAND_SIZE - 1));
  const tall = Math.min(LARGEST, (w - gap * 4) / 5, (h + up - air * 4 - gap * 2) / (RATIO * (BACKS * (1 - tuck) + TAKEN * 2 + 3 + HAND * seen)));
  // Quer müssen neben der Hand auf jeder Seite zwei Stöße gewonnener Karten Platz haben
  const flat = Math.min(LARGEST, (w - gap * 7) / 7.3, (h - air * 2 - gap) / (RATIO * (TAKEN + 2 + HAND * seen)),
    (w - 2 * PLATE - 8 * gap) / (HAND * 4.8 + TAKEN * 3 * 2));
  const wide = sideways(root, flat, tall);
  const { rows, cols } = wide ? LANDSCAPE : PORTRAIT;
  const field = Math.max(30, Math.floor(wide ? flat : tall)), hand = Math.round(field * HAND);
  const high = (share) => field * share * RATIO;
  root.style.setProperty("--w", `${hand}px`);

  // Feld: in der Mitte zwischen den gewonnenen Karten beider Seiten
  const aside = wide ? field * .3 : 0; // quer hat der Stapel links eine eigene Spalte
  const fieldW = Math.min(w, field * cols + gap * (cols - 1) + aside), fieldH = field * RATIO * rows + gap * (rows - 1);
  const handH = field * HAND * RATIO * seen;
  const backsTop = top - up - high(BACKS) * tuck;
  const above = wide ? top + high(TAKEN) : backsTop + high(BACKS) + air + high(TAKEN);
  const below = bottom - handH - (wide ? 0 : air + high(TAKEN));
  const fieldTop = (above + below - fieldH) / 2, fieldLeft = middle - fieldW / 2;
  const slack = Math.min(24, Math.max(0, fieldTop - above - air)); // übriger Platz rückt die Reihen näher ans Feld
  const grid = fieldGrid(root, wide ? LANDSCAPE : PORTRAIT, { wide, field, gap, aside, middle, area: box(fieldLeft, fieldTop, fieldW, fieldH) });

  // Gewonnene Karten: Mitte ihrer Reihe, dazu die Abschnitte { left, width }, auf die sich die Stöße verteilen
  const rowY = [below + (wide ? handH - high(TAKEN) / 2 : high(TAKEN) / 2 - slack * .5), above - high(TAKEN) / 2 + (wide ? 0 : slack * .5)];
  const plateH = Math.max(42, Math.min(66, high(TAKEN)));
  const step = handStep(field, wide ? handRoom(field * HAND, HAND_SIZE, w - PLATE - gap * 4 - field * (.25 + TAKEN * 3 * 2)) : w), handW = field * HAND * 1.12 + step * (HAND_SIZE - 1);
  const strip = Math.min(w, wide ? Math.max(fieldW, handW + 2 * (PLATE + gap + field * 3.4)) : Math.max(fieldW, 340));
  const start = middle - strip / 2 + PLATE + gap * 2, end = middle + strip / 2;
  const beside = (handW + (wide ? field * .25 : 0)) / 2 + gap;
  // Links steht noch die Punktetafel. Wird es dort am Desktop für die gewonnenen Karten eng, rückt die eigene Hand nach rechts, höchstens
  // bis beide Seiten gleich viel Platz haben. Die Hand des Gegners bleibt in der Mitte, unter dem Text der Kopfzeile
  const lacking = field * TAKEN * 3 - (middle - beside - start);
  const centre = middle + (wide && !isPhone() ? Math.max(0, Math.min(PLATE / 2 + gap, lacking)) : 0);
  const parts = wide ? [{ left: start, width: centre - beside - start }, { left: centre + beside, width: end - centre - beside }] : [{ left: start, width: end - start }];

  const rowsOf = (who) => parts.map((part, k) => ({ ...part, y: rowY[who], groups: wide ? [k * 2, k * 2 + 2] : [0, 4] }));
  const pile = { card: field * TAKEN, size: field * TAKEN / hand, space: gap * 1.5 };

  return {
    wide, field, hand, ...grid,
    size: { field: field / hand, taken: field * TAKEN / hand, backs: field * BACKS / hand },
    handTop: bottom - handH - field * .15, // ab hier gilt eine gezogene Karte als „über der Hand“
    mine: (i, n) => handSpot(i, n, { most: HAND_SIZE, step, card: field * HAND, wider: field * HAND * .8, middle: centre, y: bottom - handH + field * HAND * RATIO / 2 }),
    theirs(_, i, n) {
      const off = i - (n - 1) / 2;
      return { x: middle + off * field * BACKS * .62, y: backsTop + high(BACKS) / 2 - off * off * .4, angle: -off * 1.6, z: 10 + i, size: field * BACKS / hand };
    },
    plate: (who) => ({ x: middle - strip / 2, y: rowY[who] - plateH / 2, w: PLATE, h: plateH }),
    taken: (who, groups, zoned) => pileSpots(groups, rowsOf(who), { ...pile, zoned }),
    zones: (who, groups) => pileZones(groups, rowsOf(who), { ...pile, zoned: true }).map(({ zone, group, row }) => ({ ...zone, group, y: row.y, h: high(TAKEN) })),
    // Alles, wo im Lauf des Spiels Karten oder Tafeln liegen können (für js/trays.js). spared: ohne die Spalte edge
    boxes(spared = false) {
      const every = Array.from({ length: HAND_SIZE }, (_, i) => i);
      return [
        onScreen(root, box(fieldLeft - 4, fieldTop - 4, fieldW + 8 - (spared && grid.edge.length ? field * .9 + gap : 0), fieldH + 8)),
        deckBox(root, grid.deck, field),
        ...[0, 1].map((who) => onScreen(root, box(middle - strip / 2, rowY[who] - Math.max(plateH, high(TAKEN)) / 2, strip, Math.max(plateH, high(TAKEN))))),
        ...every.map((i) => cardBox(root, this.mine(i, HAND_SIZE), hand, hand * RATIO * .2)),
        ...every.map((i) => cardBox(root, this.theirs(1, i, HAND_SIZE), field * BACKS)),
      ];
    },
  };
}
