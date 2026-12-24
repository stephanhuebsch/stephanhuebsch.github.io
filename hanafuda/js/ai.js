// Was die KI in allen Spielen gleich macht. Sie sieht nur, was auch ein Mensch an ihrer Stelle sähe. Für jeden möglichen
// Zug mischt sie die unbekannten Karten viele Male neu, spielt die Runde jeweils schnell zu Ende und nimmt den Zug,
// der im Schnitt am weitesten führt.
import { matches } from "./capture.js";
import { DECK, shuffled } from "./cards.js";

// Wie gut sie spielt, steht je Gegner in opponents.js, hier überall als level:
// games: durchgespielte Verläufe je Entscheidung · slip: so oft spielt sie stattdessen nach Gefühl ·
// fog: wie unsicher dieses Gefühl ist, gemessen am Wert der Karten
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

// Für den Lehrmeister (teacher.js): wie judge, nur mit viel mehr Verläufen und genauerem Ergebnis. run(option, karten) →
// [punkte, wer die Runde beendet hat: 1 = der Mensch, −1 = ein anderer, 0 = niemand, aussicht: damit die Partie zu gewinnen, 0 bis 1]. Liefert je Möglichkeit value (Punkte
// im Schnitt), mine und theirs (Anteil der Runden, die der Mensch oder ein anderer beendet) und gap(i, j): so viel bringt
// i mehr als j, abzüglich dessen, was noch Zufall sein kann. win: die Aussicht im Schnitt · byWin(k): dasselbe wie value, top und gap,
// nur gemessen an der Aussicht; ein Punkt zählt dabei so viel wie k davon
const STUDY = 2500; // Millisekunden, wenn nichts anderes verlangt ist
export async function study(unknown, options, run, games, ms = STUDY) {
  const all = options.map(() => new Float32Array(games)), won = options.map(() => new Float32Array(games)), mine = options.map(() => 0), theirs = options.map(() => 0);
  const stop = performance.now() + ms;
  let pause = performance.now() + SLICE;
  let n = 0;
  while (n < games) {
    const cards = shuffled(unknown);
    options.forEach((o, i) => {
      const [points, ended, chance] = run(o, cards);
      all[i][n] = points;
      won[i][n] = chance;
      if (ended > 0) mine[i]++;
      else if (ended < 0) theirs[i]++;
    });
    n++;
    const now = performance.now();
    if (now > stop) break;
    if (now > pause) {
      await new Promise((go) => setTimeout(go));
      pause = performance.now() + SLICE;
    }
  }
  const mean = (of) => { let x = 0; for (let k = 0; k < n; k++) x += of(k); return x / n; };
  const measured = (of) => { // of(i, k): was Möglichkeit i im Verlauf k gebracht hat
    const value = options.map((_, i) => mean((k) => of(i, k)));
    return {
      value, top: value.indexOf(Math.max(...value)),
      gap(i, j) {
        const diff = value[i] - value[j], spread = mean((k) => (of(i, k) - of(j, k) - diff) ** 2);
        return Math.max(0, diff - Math.sqrt(spread / n));
      },
    };
  };
  return {
    ...measured((i, k) => all[i][k]), mine: mine.map((x) => x / n), theirs: theirs.map((x) => x / n), win: won.map((list) => mean((k) => list[k])),
    byWin: (share) => measured((i, k) => won[i][k] + share * all[i][k]),
  };
}
export const best = (options, value) => options[value.indexOf(Math.max(...value))];
// Die Art einer Figur, s. opponents.js. Liegt sie zurück, gilt auch behind
export const mood = (level, lead) => (level.behind && lead < 0 ? { ...level, ...level.behind } : level);
// Spielt sie nach einer Kombination immer oder nie weiter? undefined: Sie überlegt. safe: Aufhören gewinnt jetzt die Partie
export function habit({ on }, lead, safe) {
  if (on === "nie") return false;
  if (on === "immer" || (on === "vorn" && lead > 0)) return !safe;
}
// Was ihr die gewonnenen Karten wert sind. mine, theirs: { lights, ribbons, tane, kasu, wanted }
export function fancy({ wants, denies }, mine, theirs) {
  let x = 0;
  for (const kind in wants) x += wants[kind] * mine[kind];
  return denies ? x - denies * theirs.wanted : x;
}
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
