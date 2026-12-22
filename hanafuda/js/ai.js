// Was die KI in allen Spielen gleich macht. Sie sieht nur, was auch ein Mensch an ihrer Stelle sähe. Für jeden möglichen
// Zug mischt sie die unbekannten Karten viele Male neu, spielt die Runde jeweils schnell zu Ende und nimmt den Zug,
// der im Schnitt am weitesten führt.
import { matches } from "./capture.js";
import { DECK, shuffled } from "./cards.js";

// games: durchgespielte Verläufe je Entscheidung · slip: so oft spielt sie stattdessen nach Gefühl ·
// fog: wie unsicher dieses Gefühl ist, gemessen am Wert der Karten
export const LEVELS = {
  leicht: { games: 0, slip: 1, fog: 12 },
  mittel: { games: 40, slip: .1, fog: 2 },
  stark: { games: 400, slip: 0, fog: 0 },
};
const TIME = 1200; // Millisekunden, länger denkt sie auch auf langsamen Geräten nicht nach
const SLICE = 6; // Millisekunden am Stück, damit die Anzeige nicht stockt

export const month = (c) => c >> 2; // vier Karten je Monat hintereinander

// Karten, die me nicht sehen kann: die Hände der anderen und der Stapel
export function unknownTo(s, me) {
  const seen = new Set([...s.hands[me], ...s.field, ...s.taken.flat(), ...(s.drawn === null ? [] : [s.drawn])]);
  return DECK.map((_, i) => i).filter((c) => !seen.has(c));
}

// Je Monat eine Liste der Karten auf dem Tisch
export function tableOf(field) {
  const table = Array.from({ length: 12 }, () => []);
  for (const c of field) table[month(c)].push(c);
  return table;
}

// Spielt für jede Möglichkeit dieselben Mischungen durch und liefert den mittleren Wert. run(option, karten) → Wert
export async function judge(unknown, options, run, games) {
  const value = options.map(() => 0);
  const stop = performance.now() + TIME;
  let pause = performance.now() + SLICE;
  let n = 0;
  while (n < games) {
    const cards = shuffled(unknown);
    options.forEach((o, i) => { value[i] += run(o, cards); });
    n++;
    const now = performance.now();
    if (now > stop) break;
    if (now > pause) {
      await new Promise((go) => setTimeout(go));
      pause = performance.now() + SLICE;
    }
  }
  return value.map((x) => x / n);
}
export const best = (options, value) => options[value.indexOf(Math.max(...value))];
export const byGut = (level) => !level.games || Math.random() < level.slip;

// Alle Züge: Handkarte und, wenn zwei passen, die Tischkarte dazu
export const moves = (hand, field) => hand.flatMap((card) => {
  const hits = matches(field, card);
  return hits.length === 2 ? hits.map((target) => ({ card, target })) : [{ card, target: null }];
});

// Zug nach Gefühl: das Wertvollste nehmen, sonst das Entbehrlichste ablegen. value: wie begehrt jede Karte ist.
// Liefert die Stelle in hand
export function gut(hand, table, value, fog = 2) {
  let at = 0, score = -Infinity;
  for (let i = 0; i < hand.length; i++) {
    const c = hand[i], there = table[month(c)];
    let top = 0, all = 0;
    for (const x of there) { all += value[x]; if (value[x] > top) top = value[x]; }
    const s = (there.length ? 6 + value[c] + (there.length === 3 ? all : top) : -value[c]) + Math.random() * fog;
    if (s > score) { score = s; at = i; }
  }
  return at;
}
