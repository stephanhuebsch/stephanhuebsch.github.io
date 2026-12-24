// Die KI für Koi-Koi; wie sie sich entscheidet, steht in ai.js.
import { best, byGut, fancy, gut, habit, judge, month, mood, moves, study, tableOf, unknownTo } from "./ai.js";
import { matches, sum } from "./capture.js";
import { DECK } from "./cards.js";
import { worth, yakuOf } from "./koikoi-engine.js";

const SPREAD = 10; // typischer Punkteunterschied einer Runde

// ---------- Schnelles Zählen ----------
// Statt der Karten selbst merkt sich ein Zähler je Spieler, wie viele er von jeder Sorte hat
const [DRY, RAIN, CURTAIN, MOON, TANE, HUNT, SAKE, RIBBON, POEM, BLUE, KASU, WILLOW] = Array(12).keys();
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
}).map((kinds, i) => (month(i) === 10 ? [...kinds, WILLOW] : kinds));
// Wie begehrt eine Karte ist
export const VALUE = DECK.map((c, i) => {
  if (i === at("09-tane")) return 9;
  if (i === at("03-hikari") || i === at("08-hikari")) return 10;
  if (i === at("11-hikari")) return 5;
  if (c.type === "hikari") return 8;
  if (KINDS[i].includes(HUNT) || KINDS[i].includes(POEM) || KINDS[i].includes(BLUE)) return 5;
  return c.type === "kasu" ? 1 : 3;
});

function tally(cards) {
  const n = new Uint8Array(12);
  for (const c of cards) take(n, c);
  return n;
}
function take(n, c) { for (const k of KINDS[c]) n[k]++; }

// Dieselben Punkte wie sum(yakuOf(…)), nur schneller
export function points(n, rules) {
  let p = 0;
  if (n[DRY] === 4) p += n[RAIN] ? 10 : 8;
  else if (n[DRY] === 3) p += n[RAIN] ? 7 : 5;
  if (rules.sake && n[SAKE] && !(rules.rain && n[WILLOW])) p += (n[CURTAIN] + n[MOON]) * 5;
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

// Ab dem Moment, in dem who gleich den Stapel aufdeckt. Liefert den Punkteunterschied aus Sicht von me
function rollout(g, who, me, rules) {
  for (;;) {
    put(g, who, g.deck[g.top++], g.want);
    g.want = -1;
    const p = points(g.count[who], rules);
    if (p > g.best[who]) {
      const left = g.hands[who].length;
      // Mit wenig in der Hand und vielen Karten vor sich lohnt es sich weiterzuspielen
      if (!left || p >= 6 || left < 4 || g.koi[1 - who] || (rules.once && g.koi[who]) || Math.random() < .55) {
        const total = worth(p, rules, { own: g.koi[who], other: g.koi[1 - who], base: g.base }).total;
        g.ended = who;
        return who === me ? total : -total;
      }
      g.koi[who]++;
      g.best[who] = p;
    } else g.best[who] = p; // s. check() in koikoi-engine.js
    who = 1 - who;
    if (!g.hands[who].length) return rules.dealerPoint ? (g.dealer === me ? 1 : -1) : 0;
    const hand = g.hands[who], i = gut(hand, g.table, VALUE), c = hand[i];
    hand[i] = hand[hand.length - 1];
    hand.pop();
    put(g, who, c);
  }
}

// ---------- Entscheidungen ----------
// Was die KI von der Partie weiß; unknown sind Handkarten des Gegners und Stapel, durcheinander
export const view = (s, me) => ({
  me, rules: s.rules, dealer: s.dealer, hand: s.hands[me], field: s.field, drawn: s.drawn, taken: s.taken, theirs: s.hands[1 - me].length,
  unknown: unknownTo(s, me), koi: s.koi, best: s.best, base: s.base,
  lead: s.scores[me] - s.scores[1 - me], left: s.rounds - s.round,
});

// Wert eines Vorsprungs: die Aussicht, damit die Partie zu gewinnen. Kurz vor Schluss zählt nur noch, vorn zu liegen
function chance(lead, left) {
  if (!left) return lead > 0 ? 1 : lead < 0 ? 0 : .5;
  return 1 / (1 + Math.exp(-1.7 * lead / (SPREAD * Math.sqrt(left))));
}

// Neue Runde für einen Verlauf: cards ist eine Mischung der unbekannten Karten
function start(v, cards) {
  const hands = [];
  hands[v.me] = [...v.hand];
  hands[1 - v.me] = cards.slice(0, v.theirs);
  return { table: tableOf(v.field), hands, deck: cards, top: v.theirs, want: -1, count: v.taken.map(tally), koi: [...v.koi], best: [...v.best], base: v.base, dealer: v.dealer };
}

// Zähler eines Spielers so, wie fancy() sie braucht
const sight = (n) => ({ lights: n[DRY] + n[RAIN], ribbons: n[RIBBON] + n[POEM] + n[BLUE], tane: n[TANE], kasu: n[KASU], wanted: 2 * (n[DRY] + n[RAIN] + n[SAKE]) + n[HUNT] + n[POEM] + n[BLUE] });
const liking = (v, level, count) => (level.wants || level.denies ? fancy(level, sight(count[v.me]), sight(count[1 - v.me])) : 0);

// run(option, runde) → Punkteunterschied; daraus wird die mittlere Aussicht auf den Sieg und bei Figuren, was ihnen noch wichtig ist
const weigh = (v, options, run, level, games = level.games) => judge(v.unknown, options, (o, cards) => {
  const g = start(v, cards);
  return chance(v.lead + run(o, g), v.left) + liking(v, level, g.count);
}, games);

// Je Möglichkeit die Runde ab da zu Ende spielen: eine Handkarte, die aufgedeckte Karte, Koi-Koi mit p Punkten
const playing = (v) => (o, g) => {
  g.hands[v.me].splice(g.hands[v.me].indexOf(o.card), 1);
  put(g, v.me, o.card, o.target ?? -1);
  return rollout(g, v.me, v.me, v.rules);
};
const picking = (v) => (target, g) => {
  g.deck = [v.drawn, ...g.deck.slice(g.top)];
  g.top = 0;
  g.want = target;
  return rollout(g, v.me, v.me, v.rules);
};
const calling = (v, p) => (_, g) => {
  g.koi[v.me]++;
  g.best[v.me] = p;
  const other = 1 - v.me, hand = g.hands[other];
  if (!hand.length) return 0;
  put(g, other, hand.splice(gut(hand, g.table, VALUE), 1)[0]);
  return rollout(g, other, v.me, v.rules);
};

// Handkarte und, wenn zwei passen, die Tischkarte dazu
export async function choosePlay(v, level) {
  level = mood(level, v.lead);
  const options = moves(v.hand, v.field);
  if (options.length === 1) return options[0];
  if (byGut(level)) {
    const card = v.hand[gut(v.hand, tableOf(v.field), VALUE, level.fog)];
    const mine = options.filter((o) => o.card === card);
    return best(mine, mine.map((o) => (o.target === null ? 0 : VALUE[o.target])));
  }
  return best(options, await weigh(v, options, playing(v), level));
}

// Aufgedeckte Karte passt zu zweien
export async function choosePick(v, level) {
  level = mood(level, v.lead);
  const options = matches(v.field, v.drawn);
  if (byGut(level)) return best(options, options.map((c) => VALUE[c]));
  return best(options, await weigh(v, options, picking(v), level));
}

const worthNow = (v, p) => worth(p, v.rules, { own: v.koi[v.me], other: v.koi[1 - v.me], base: v.base }).total;

// true: Koi-Koi
export async function chooseKoi(v, level) {
  level = mood(level, v.lead);
  const p = sum(yakuOf(v.taken[v.me], v.rules));
  if (!level.games) return p < 6 && v.hand.length >= 3 && Math.random() < .35;
  const lead = v.lead + worthNow(v, p);
  const always = habit(level, v.lead, !v.left && lead > 0);
  if (always !== undefined) return always;
  const stop = chance(lead, v.left) + liking(v, level, v.taken.map(tally));
  const [go] = await weigh(v, [null], calling(v, p), level, level.games * 3);
  return go > stop;
}

// ---------- Für den Lehrmeister ----------
// Hier zählen die Punkte der Runde; win sagt dazu, wie es damit um die Partie steht
const STUDIES = 4000;
const look = (v, options, run, ms) => study(v.unknown, options, (o, cards) => {
  const g = start(v, cards), points = run(o, g);
  return [points, g.ended === undefined ? 0 : g.ended === v.me ? 1 : -1, chance(v.lead + points, v.left)];
}, STUDIES, ms);
export const studyPlay = (s, me, options, ms) => { const v = view(s, me); return look(v, options, playing(v), ms); };
export const studyPick = (s, me, options, ms) => { const v = view(s, me); return look(v, options, picking(v), ms); };
// Weiterspielen; Aufhören bringt sichere Punkte
export async function studyKoi(s, me, ms) {
  const v = view(s, me), p = sum(yakuOf(v.taken[me], v.rules));
  return { go: await look(v, [null], calling(v, p), ms), stop: worthNow(v, p), offset: 0, win: chance(v.lead + worthNow(v, p), v.left) };
}
