// Die KI für Koi-Koi. Sie sieht nur, was auch ein Mensch an ihrer Stelle sähe: Handkarten des Gegners und Stapel
// kennt sie nicht. Für jeden möglichen Zug mischt sie die unbekannten Karten viele Male neu, spielt die Runde
// jeweils schnell zu Ende und nimmt den Zug, der im Schnitt am weitesten führt.
import { DECK } from "./cards.js";
import { matches, sum } from "./capture.js";
import { worth, yakuOf } from "./koikoi-engine.js";

// games: durchgespielte Verläufe je Entscheidung · slip: so oft spielt sie stattdessen nach Gefühl ·
// fog: wie unsicher dieses Gefühl ist, gemessen am Wert der Karten
export const LEVELS = {
  leicht: { games: 0, slip: 1, fog: 12 },
  mittel: { games: 40, slip: .1, fog: 2 },
  stark: { games: 400, slip: 0, fog: 0 },
};
const TIME = 1200; // Millisekunden, länger denkt sie auch auf langsamen Geräten nicht nach
const SLICE = 6; // Millisekunden am Stück, damit die Anzeige nicht stockt
const SPREAD = 10; // typischer Punkteunterschied einer Runde

// ---------- Schnelles Zählen ----------
// Statt der Karten selbst merkt sich ein Zähler je Spieler, wie viele er von jeder Sorte hat
const [DRY, RAIN, CURTAIN, MOON, TANE, HUNT, SAKE, RIBBON, POEM, BLUE, KASU] = Array(11).keys();
const at = (id) => DECK.findIndex((c) => c.id === id);
const KINDS = DECK.map((c) => {
  if (c.id === "11-hikari") return [RAIN];
  if (c.id === "03-hikari") return [DRY, CURTAIN];
  if (c.id === "08-hikari") return [DRY, MOON];
  if (c.type === "hikari") return [DRY];
  if (c.id === "09-tane") return [TANE, SAKE, KASU];
  if (["07-tane", "10-tane", "06-tane"].includes(c.id)) return [TANE, HUNT];
  if (c.type === "tane") return [TANE];
  if (c.ribbon === "poem") return [RIBBON, POEM];
  if (c.ribbon === "blue") return [RIBBON, BLUE];
  return [c.type === "tanzaku" ? RIBBON : KASU];
});
// Wie begehrt eine Karte ist
const VALUE = DECK.map((c, i) => {
  if (i === at("09-tane")) return 9;
  if (i === at("03-hikari") || i === at("08-hikari")) return 10;
  if (i === at("11-hikari")) return 5;
  if (c.type === "hikari") return 8;
  if (KINDS[i].includes(HUNT) || KINDS[i].includes(POEM) || KINDS[i].includes(BLUE)) return 5;
  return c.type === "kasu" ? 1 : 3;
});
const month = (c) => c >> 2; // vier Karten je Monat hintereinander

function tally(cards) {
  const n = new Uint8Array(11);
  for (const c of cards) take(n, c);
  return n;
}
function take(n, c) { for (const k of KINDS[c]) n[k]++; }

// Dieselben Punkte wie sum(yakuOf(…)), nur schneller
export function points(n, rules) {
  let p = 0;
  if (n[DRY] === 4) p += n[RAIN] ? 10 : 8;
  else if (n[DRY] === 3) p += n[RAIN] ? 7 : 5;
  if (rules.sake && n[SAKE]) p += (n[CURTAIN] + n[MOON]) * 5;
  const hunt = n[HUNT] === 3, red = n[POEM] === 3, blue = n[BLUE] === 3;
  if (hunt) p += rules.extra ? n[TANE] + 2 : 5;
  if (n[TANE] >= 5 && !(hunt && rules.extra)) p += n[TANE] - 4;
  if (rules.extra && (red || blue)) p += red && blue ? n[RIBBON] + 4 : n[RIBBON] + 2;
  else {
    if (red) p += 5;
    if (blue) p += 5;
    if (n[RIBBON] >= 5) p += n[RIBBON] - 4;
  }
  if (n[KASU] >= 10) p += n[KASU] - 9;
  return p;
}
export const quickPoints = (cards, rules) => points(tally(cards), rules);

// ---------- Eine Runde zu Ende spielen ----------
// table: je Monat eine Liste der Karten auf dem Tisch
function gain(table, c) {
  const there = table[month(c)];
  let best = 0, all = 0;
  for (const x of there) { all += VALUE[x]; if (VALUE[x] > best) best = VALUE[x]; }
  return there.length === 3 ? all : best;
}

function put(g, who, c, target = -1) {
  const there = g.table[month(c)];
  if (!there.length) { there.push(c); return; }
  take(g.count[who], c);
  if (there.length !== 2) {
    for (const x of there) take(g.count[who], x);
    there.length = 0;
    return;
  }
  const i = target >= 0 ? there.indexOf(target) : VALUE[there[0]] >= VALUE[there[1]] ? 0 : 1;
  take(g.count[who], there[i]);
  there.splice(i, 1);
}

// Zug nach Gefühl: das Wertvollste nehmen, sonst das Entbehrlichste ablegen
function gut(hand, table, fog = 2) {
  let best = 0, score = -Infinity;
  for (let i = 0; i < hand.length; i++) {
    const c = hand[i], there = table[month(c)].length;
    const s = (there ? 6 + VALUE[c] + gain(table, c) : -VALUE[c]) + Math.random() * fog;
    if (s > score) { score = s; best = i; }
  }
  return best;
}

// Ab dem Moment, in dem who gleich den Stapel aufdeckt. Liefert den Punkteunterschied aus Sicht von me
function rollout(g, who, me, rules) {
  for (;;) {
    put(g, who, g.deck[g.top++], g.want);
    g.want = -1;
    const p = points(g.count[who], rules);
    if (p > g.best[who]) {
      const left = g.hands[who].length;
      // Mit wenig in der Hand und vielen Karten vor sich lohnt es sich weiterzuspielen
      if (!left || p >= 6 || left < 4 || g.koi[1 - who] || Math.random() < .55) {
        const total = worth(p, rules, g.koi[1 - who]).total;
        return who === me ? total : -total;
      }
      g.koi[who] = 1;
      g.best[who] = p;
    }
    who = 1 - who;
    if (!g.hands[who].length) return rules.dealerPoint ? (g.dealer === me ? 1 : -1) : 0;
    const hand = g.hands[who], i = gut(hand, g.table), c = hand[i];
    hand[i] = hand[hand.length - 1];
    hand.pop();
    put(g, who, c);
  }
}

// ---------- Entscheidungen ----------
// Was die KI von der Partie weiß; unknown sind Handkarten des Gegners und Stapel, durcheinander
export function view(s, me) {
  const seen = new Set([...s.hands[me], ...s.field, ...s.taken[0], ...s.taken[1], ...(s.drawn === null ? [] : [s.drawn])]);
  return {
    me, rules: s.rules, dealer: s.dealer, hand: s.hands[me], field: s.field, drawn: s.drawn, taken: s.taken, theirs: s.hands[1 - me].length,
    unknown: DECK.map((_, i) => i).filter((c) => !seen.has(c)), koi: s.koi, best: s.best,
    lead: s.scores[me] - s.scores[1 - me], left: s.rounds - s.round,
  };
}

// Wert eines Vorsprungs: die Aussicht, damit die Partie zu gewinnen. Kurz vor Schluss zählt nur noch, vorn zu liegen
function chance(lead, left) {
  if (!left) return lead > 0 ? 1 : lead < 0 ? 0 : .5;
  return 1 / (1 + Math.exp(-1.7 * lead / (SPREAD * Math.sqrt(left))));
}

function sample(v) {
  const cards = [...v.unknown];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

// Neue Runde für einen Verlauf: cards ist eine Mischung der unbekannten Karten
function start(v, cards) {
  const table = Array.from({ length: 12 }, () => []);
  for (const c of v.field) table[month(c)].push(c);
  const hands = [];
  hands[v.me] = [...v.hand];
  hands[1 - v.me] = cards.slice(0, v.theirs);
  return { table, hands, deck: cards, top: v.theirs, want: -1, count: v.taken.map(tally), koi: [...v.koi], best: [...v.best], dealer: v.dealer };
}

// Spielt für jede Möglichkeit dieselben Mischungen durch und liefert die mittlere Aussicht. run(option, runde) → Punkteunterschied
async function judge(v, options, run, games) {
  const value = options.map(() => 0);
  const stop = performance.now() + TIME;
  let pause = performance.now() + SLICE;
  let n = 0;
  while (n < games) {
    const cards = sample(v);
    options.forEach((o, i) => { value[i] += chance(v.lead + run(o, start(v, cards)), v.left); });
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
const best = (options, value) => options[value.indexOf(Math.max(...value))];
const byGut = (level) => !level.games || Math.random() < level.slip;

// Handkarte und, wenn zwei passen, die Tischkarte dazu
export async function choosePlay(v, level) {
  const options = v.hand.flatMap((card) => {
    const hits = matches(v.field, card);
    return hits.length === 2 ? hits.map((target) => ({ card, target })) : [{ card, target: null }];
  });
  if (options.length === 1) return options[0];
  if (byGut(level)) {
    const { table } = start(v, v.unknown), card = v.hand[gut(v.hand, table, level.fog)];
    const mine = options.filter((o) => o.card === card);
    return best(mine, mine.map((o) => (o.target === null ? 0 : VALUE[o.target])));
  }
  const run = (o, g) => {
    g.hands[v.me].splice(g.hands[v.me].indexOf(o.card), 1);
    put(g, v.me, o.card, o.target ?? -1);
    return rollout(g, v.me, v.me, v.rules);
  };
  return best(options, await judge(v, options, run, level.games));
}

// Aufgedeckte Karte passt zu zweien
export async function choosePick(v, level) {
  const options = matches(v.field, v.drawn);
  if (byGut(level)) return best(options, options.map((c) => VALUE[c]));
  const run = (target, g) => {
    g.deck = [v.drawn, ...g.deck.slice(g.top)];
    g.top = 0;
    g.want = target;
    return rollout(g, v.me, v.me, v.rules);
  };
  return best(options, await judge(v, options, run, level.games));
}

// true: Koi-Koi
export async function chooseKoi(v, level) {
  const p = sum(yakuOf(v.taken[v.me], v.rules));
  if (!level.games) return p < 6 && v.hand.length >= 3 && Math.random() < .35;
  const stop = chance(v.lead + worth(p, v.rules, v.koi[1 - v.me] > 0).total, v.left);
  const run = (_, g) => {
    g.koi[v.me] = 1;
    g.best[v.me] = p;
    const other = 1 - v.me, hand = g.hands[other];
    if (!hand.length) return 0;
    put(g, other, hand.splice(gut(hand, g.table), 1)[0]);
    return rollout(g, other, v.me, v.rules);
  };
  const [go] = await judge(v, [null], run, level.games * 3);
  return go > stop;
}
