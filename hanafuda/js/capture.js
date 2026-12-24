// Was alle Sammelspiele gemeinsam haben: eine Handkarte spielen, eine vom Stapel aufdecken und dabei nehmen, was im
// Monat passt. Eine Partie ist ein einfaches Objekt, das sich speichern lässt; Karten sind darin Zahlen, die Stellen
// in DECK, und Spieler 0 ist der Mensch. Gebraucht werden deck, field, hands, taken, drawn, turn und phase:
// play (Handkarte spielen) → draw (aufdecken) → pick (nur wenn zwei Karten passen: eine wählen) → das Weitere
// entscheidet das Spiel, dafür übergibt es after.
import { DECK, TYPES } from "./cards.js";

export const at = (id) => DECK.findIndex((c) => c.id === id);
export const monthOf = (c) => DECK[c].month;
export const matches = (field, card) => field.filter((c) => monthOf(c) === monthOf(card));
export const sum = (yaku) => yaku.reduce((n, y) => n + y.points, 0);
// Vier gleiche auf dem Tisch könnte niemand nehmen
export const stuck = (field) => field.some((c) => matches(field, c).length === 4);

// Wer gibt zu Beginn einer Partie? Jeder deckt eine Karte auf, der früheste Monat wird Geber und beginnt. So steht es für Koi-Koi und
// für Hachi-Hachi bei Nintendo (howtoplay/koikoi und howtoplay/88), ebenso in ja.wikipedia.org/wiki/こいこい und /wiki/八八. Bei
// gleichem Monat gilt die Karte mit mehr Punkten (Wikipedia, zu Koi-Koi). Sind auch die gleich, sagen die Quellen nichts: Hier ziehen
// dann alle noch einmal. Gelesen im Dezember 2026.
// cards: je Spieler seine Karte. Liefert den Geber, bei Gleichstand null
export function firstDealer(cards) {
  const rank = (c) => monthOf(c) * 100 - TYPES[DECK[c].type].points; // je kleiner, desto früher
  const best = Math.min(...cards.map(rank)), first = cards.flatMap((c, who) => (rank(c) === best ? [who] : []));
  return first.length === 1 ? first[0] : null;
}

export function expect(s, phase) { if (s.phase !== phase) throw new Error(`${phase} geht nicht in ${s.phase}`); }

// Legt card auf den Tisch oder nimmt, was passt. Liefert die mitgenommenen Karten
function resolve(s, card, target) {
  const hits = matches(s.field, card);
  if (hits.length === 2 && !hits.includes(target)) throw new Error("Zwei Karten passen: eine wählen");
  const got = hits.length === 2 ? [target] : hits;
  if (!got.length) s.field.push(card);
  else {
    s.field = s.field.filter((c) => !got.includes(c));
    s.taken[s.turn].push(card, ...got);
  }
  return got;
}

export function play(s, card, target = null) {
  expect(s, "play");
  if (!s.hands[s.turn].includes(card)) throw new Error("Karte nicht auf der Hand");
  const got = resolve(s, card, target);
  s.hands[s.turn] = s.hands[s.turn].filter((c) => c !== card);
  s.phase = "draw";
  return got;
}

// Deckt die oberste Karte auf. null: Zwei Karten passen, pick() entscheidet; sonst die mitgenommenen Karten
export function draw(s, after) {
  expect(s, "draw");
  s.drawn = s.deck.pop();
  if (matches(s.field, s.drawn).length === 2) { s.phase = "pick"; return null; }
  return settle(s, null, after);
}

export function pick(s, target, after) {
  expect(s, "pick");
  return settle(s, target, after);
}

function settle(s, target, after) {
  const got = resolve(s, s.drawn, target);
  s.drawn = null;
  after(s);
  return got;
}

// Sind alle 48 Karten genau einmal da?
export function complete(s) {
  const cards = [...s.deck, ...s.field, ...s.hands.flat(), ...s.taken.flat(), ...(s.drawn === null ? [] : [s.drawn])];
  return cards.length === 48 && new Set(cards).size === 48 && cards.every((c) => DECK[c]);
}
