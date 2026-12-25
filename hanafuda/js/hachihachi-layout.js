// Tischaufteilung für Hachi-Hachi zu dritt; die Bausteine stehen in layout.js. Spieler 1 sitzt rechts, Spieler 2 links.
// Hochformat, von oben: nebeneinander die beiden Gegner (Tafel, Hand, darunter in zwei Reihen ihre gewonnenen Karten), das
// Feld in drei Reihen, die eigenen gewonnenen Karten, die eigene Hand. Querformat: Die Gegner stehen links und rechts neben
// dem Feld, die eigenen gewonnenen Karten neben der Hand. Genommen wird, was die größeren Karten ergibt.
import { box, cardBox, deckBox, fieldGrid, frame, handApart, handRoom, handSpot, onScreen, pileSpots, pileZones, sideways } from "./layout.js";
import { RATIO } from "./table.js";

const HAND = 1.15, TAKEN = .62, THEIRS = .5, BACKS = .42; // Kartenbreiten im Verhältnis zum Feld
const HAND_SIZE = 7;
const PLATE = 66, SMALL = 58; // Breite der eigenen Punktetafel und der beiden anderen
const LARGEST = 132;
const COLUMN = 2.4; // Breite eines Gegners im Querformat, in Kartenbreiten
const PORTRAIT = { rows: 3, cols: 5, extra: 1 }, LANDSCAPE = { rows: 2, cols: 7, extra: 2 };

export function measure(root) {
  const { left: edge, top, w: full, h, middle, bottom, seen, gap, air } = frame(root);
  // Quer bleiben alle auf der Spielmatte, deren Rand liegt etwas weiter innen als der des Tischs
  const inset = Math.max(0, root.clientWidth * .042 - edge);
  const head = Math.max(40, Math.min(60, h * .065)); // Höhe der Tafeln der Gegner
  const tall = Math.min(LARGEST, (full - gap * 4) / 5, (h - head - air * 4 - gap * 4) / (RATIO * (THEIRS * 2 + 3 + TAKEN + HAND * seen)));
  const flat = Math.min(LARGEST, (full - inset * 2 - gap * 11) / (7.3 + COLUMN * 2), (h - air * 2 - gap) / (RATIO * (2 + HAND * seen)));
  const wide = sideways(root, flat, tall);
  const left = wide ? edge + inset : edge, w = wide ? full - inset * 2 : full;
  const { rows, cols } = wide ? LANDSCAPE : PORTRAIT;
  const field = Math.max(28, Math.floor(wide ? flat : tall)), hand = Math.round(field * HAND);
  const high = (share) => field * share * RATIO;
  root.style.setProperty("--w", `${hand}px`);

  // Feld
  const aside = wide ? field * .3 : 0;
  const fieldW = Math.min(w, field * cols + gap * (cols - 1) + aside), fieldH = field * RATIO * rows + gap * (rows - 1);
  const handH = field * HAND * RATIO * seen;
  const theirH = head + gap * 2 + high(THEIRS) * 2; // ein Gegner samt seinen Karten
  const above = wide ? top : top + theirH, below = bottom - handH - (wide ? 0 : air + high(TAKEN));
  const fieldTop = (above + below - fieldH) / 2, fieldLeft = middle - fieldW / 2;
  const grid = fieldGrid(root, wide ? LANDSCAPE : PORTRAIT, { wide, field, gap, aside, middle, area: box(fieldLeft, fieldTop, fieldW, fieldH) });

  // Die Gegner: je ein Kasten
  const slack = Math.min(24, Math.max(0, fieldTop - above - air)); // übriger Platz rückt sie näher ans Feld
  const colW = wide ? Math.min(field * 3, (w - fieldW) / 2 - gap * 2) : Math.min(field * 2.7, (w - gap * 3) / 2);
  const colTop = wide ? Math.max(top, Math.min(fieldTop, middleOf(top, below - theirH))) : top + slack * .5;
  const seats = [null, wide ? fieldLeft + fieldW + gap * 2 : Math.min(left + w, fieldLeft + fieldW) - colW, wide ? fieldLeft - gap * 2 - colW : Math.max(left, fieldLeft)]
    .map((x) => x !== null && box(x, colTop, colW, theirH));
  const backStep = Math.min(field * BACKS * .62, (colW - SMALL - gap - field * BACKS) / (HAND_SIZE - 1));

  // Die eigenen gewonnenen Karten: hoch in einer Reihe über der Hand, quer links und rechts neben ihr
  const step = Math.min(field * HAND * handApart(), ((wide ? handRoom(field * HAND, HAND_SIZE, w - 2 * (PLATE + gap + field * 2.8)) : w) - field * HAND * 1.12) / (HAND_SIZE - 1));
  const handW = field * HAND * 1.12 + step * (HAND_SIZE - 1);
  const mineH = Math.max(42, Math.min(66, high(TAKEN)));
  const mineY = below + (wide ? handH - high(TAKEN) / 2 : high(TAKEN) / 2 - Math.min(24, Math.max(0, below - fieldTop - fieldH - air)) * .5);
  const strip = Math.min(w, wide ? handW + 2 * (PLATE + gap + field * 2.8) : Math.max(fieldW, 340));
  const start = middle - strip / 2 + PLATE + gap * 2, end = middle + strip / 2, beside = (handW + (wide ? field * .25 : 0)) / 2 + gap;
  const mine = wide
    ? [{ left: start, width: middle - beside - start, y: mineY, groups: [0, 2] }, { left: middle + beside, width: end - middle - beside, y: mineY, groups: [2, 4] }]
    : [{ left: start, width: end - start, y: mineY, groups: [0, 4] }];
  const theirs = (seat) => [0, 1].map((k) => ({
    left: seat.left, width: colW, y: seat.top + head + gap * (1 + k) + high(THEIRS) * (k + .5), groups: [k * 2, k * 2 + 2],
  }));

  const rowsOf = (who) => (who ? theirs(seats[who]) : mine);
  const pile = (who) => ({ card: field * (who ? THEIRS : TAKEN), size: field * (who ? THEIRS : TAKEN) / hand, space: gap * (who ? 1 : 1.5) });

  return {
    wide, field, hand, ...grid,
    size: { field: field / hand },
    handTop: bottom - handH - field * .15, // ab hier gilt eine gezogene Karte als „über der Hand“
    mine: (i, n) => handSpot(i, n, { most: HAND_SIZE, step, card: field * HAND, wider: field * HAND * .8, middle, y: bottom - handH + field * HAND * RATIO / 2 }),
    // Die Tafel der Gegner steht außen, ihre Hand daneben
    theirs(who, i, n) {
      const off = i - (n - 1) / 2, seat = seats[who], centre = (seat.left + seat.right + (who === 1 ? -1 : 1) * (SMALL + gap)) / 2;
      return { x: centre + off * backStep, y: seat.top + head / 2 - off * off * .3, angle: -off * 1.6, z: 10 + i, size: field * BACKS / hand };
    },
    plate: (who) => (who
      ? { x: who === 1 ? seats[1].right - SMALL : seats[2].left, y: seats[who].top, w: SMALL, h: head }
      : { x: middle - strip / 2, y: mineY - mineH / 2, w: PLATE, h: mineH }),
    taken: (who, groups, zoned) => pileSpots(groups, rowsOf(who), { ...pile(who), zoned }),
    zones: (who, groups) => pileZones(groups, rowsOf(who), { ...pile(who), zoned: true }).map(({ zone, group, row }) => ({ ...zone, group, y: row.y, h: high(who ? THEIRS : TAKEN) })),
    // Alles, wo im Lauf des Spiels Karten oder Tafeln liegen können (für js/trays.js). spared: ohne die Spalte edge
    boxes(spared = false) {
      const every = Array.from({ length: HAND_SIZE }, (_, i) => i), rowH = Math.max(mineH, high(TAKEN));
      return [
        onScreen(root, box(fieldLeft - 4, fieldTop - 4, fieldW + 8 - (spared && grid.edge.length ? field * .9 + gap : 0), fieldH + 8)),
        deckBox(root, grid.deck, field),
        onScreen(root, box(middle - strip / 2, mineY - rowH / 2, strip, rowH)),
        ...[1, 2].map((who) => onScreen(root, seats[who])),
        ...every.map((i) => cardBox(root, this.mine(i, HAND_SIZE), hand, hand * RATIO * .2)),
        ...[1, 2].flatMap((who) => every.map((i) => cardBox(root, this.theirs(who, i, HAND_SIZE), field * BACKS))),
      ];
    },
  };
}

const middleOf = (from, to) => (from + to) / 2;
