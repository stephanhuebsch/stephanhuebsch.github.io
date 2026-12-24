// Die KI für Hachi-Hachi; wie sie sich entscheidet, steht in ai.js. Beide Gegner spielen für sich, nicht gemeinsam.
import { best, byGut, fancy, gut, habit, judge, month, mood, moves, study, tableOf, unknownTo } from "./ai.js";
import { matches, sum } from "./capture.js";
import { DECK, TYPES } from "./cards.js";
import { PAR, canGiveUp, decide, giveUp, yakuOf } from "./hachihachi-engine.js";
import { VALUES, over16, over168 } from "./hachihachi-rules.js";

const SPREAD = { nintendo: 90, kan: 190 }; // typische Punkte einer Runde
const WILLOW = 10;
// Eine Runde schwankt viel stärker als bei Koi-Koi: Es braucht mehr Verläufe, bis sich gute von schlechten Zügen
// abheben, und mehr Unsicherheit, damit „leicht“ leicht ist
const GAMES = 3, FOG = 2;

// ---------- Schnelles Zählen ----------
// Statt der Karten selbst merkt sich ein Zähler je Spieler, wie viele er von jeder Sorte hat; POINTS sind die Kartenpunkte
const [DRY, RAIN, RIBBON, POEM, BLUE, HUNT, KASU, TANE, POINTS] = Array(9).keys();
const KINDS = DECK.map((c) => {
  if (c.month === WILLOW) return c.type === "hikari" ? [RAIN, KASU] : [KASU];
  if (c.type === "hikari") return [DRY];
  if (["07-tane", "10-tane", "06-tane"].includes(c.id)) return [HUNT, TANE];
  if (c.type === "tanzaku") return c.ribbon === "poem" ? [RIBBON, POEM] : c.ribbon === "blue" ? [RIBBON, BLUE] : [RIBBON];
  return [c.type === "kasu" ? KASU : TANE];
});
const WORTH = DECK.map((c) => TYPES[c.type].points);
// Wie begehrt eine Karte ist
export const VALUE = DECK.map((c, i) => (c.type === "hikari" ? (c.month === WILLOW ? 10 : 13) : c.type === "tane" ? (KINDS[i].includes(HUNT) ? 8 : 7) : c.type === "tanzaku" ? (c.month === WILLOW ? 3 : c.ribbon === "red" ? 4 : 6) : 1));

function take(n, c) {
  for (const k of KINDS[c]) n[k]++;
  n[POINTS] += WORTH[c];
}
function tally(cards) {
  const n = new Int16Array(9);
  for (const c of cards) take(n, c);
  return n;
}

// Dieselben Punkte wie sum(yakuOf(…)), nur schneller
function points(n, rules) {
  const value = VALUES[rules.values], both = n[POEM] === 3 && n[BLUE] === 3, seven = n[RIBBON] >= 7;
  let p = 0;
  if (n[DRY] === 4) p += n[RAIN] ? value.fiveBrights : value.fourBrights;
  if (rules.boarDeer && n[HUNT] === 3) p += value.boarDeer;
  const instead = rules.values === "nintendo" && seven;
  if (seven && !(instead && both)) p += value.sevenRibbons;
  if (!instead || both) p += (n[POEM] === 3 ? value.poetry : 0) + (n[BLUE] === 3 ? value.blues : 0);
  return p;
}
export const quickPoints = (cards, rules) => points(tally(cards), rules);

// ---------- Eine Runde zu Ende spielen ----------
function put(g, who, c, target = -1, byHand = false) {
  const m = month(c), there = g.table[m];
  if (!there.length) {
    there.push(c);
    if (byHand && g.hands[who].length) g.fed[m] = { by: who, turn: g.turn };
    return;
  }
  const { by, turn } = g.fed[m] || {};
  if (by !== undefined && by !== who && g.turn - turn < 3) g.liable = by;
  g.fed[m] = null;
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

// who beendet die Runde mit p Punkten; dieselbe Abrechnung wie in hachihachi-engine.js, die Haftung vereinfacht
function stopped(g, who, p, rules) {
  const delta = [0, 0, 0], on = [0, 1, 2].filter((o) => o !== who && g.goneOn[o]);
  const alone = rules.liability && g.liable !== null ? g.liable : on.length === 1 ? on[0] : null;
  for (let o = 0; o < 3; o++) delta[o] = o === who ? 2 * p : alone === null ? -p : o === alone ? -2 * p : 0;
  if (rules.goOnPenalty) {
    for (const o of on) {
      const half = Math.ceil(g.goneOn[o] / 2);
      for (let k = 0; k < 3; k++) delta[k] += k === o ? -2 * half : half;
    }
  }
  return delta;
}

function exhausted(g, rules) {
  const delta = [0, 0, 0], value = VALUES[rules.values];
  const pay = (who, p) => { for (let o = 0; o < 3; o++) delta[o] += o === who ? 2 * p : -p; };
  if (g.goneOn.some(Boolean)) {
    g.goneOn.forEach((p, who) => { if (p) pay(who, Math.ceil(p / 2)); });
    return delta;
  }
  const high = g.count.findIndex((n) => n[POINTS] >= 168), many = g.count.findIndex((n) => n[KASU] >= 16);
  let special = true;
  if (g.count.every((n) => n[POINTS] === PAR)) pay(g.dealer, value.all88);
  else if (high >= 0) pay(high, value.points168 + over168(rules.values, g.count[high][POINTS] - 168));
  else if (many >= 0) pay(many, value.sixteenKasu + over16(rules.values, g.count[many][KASU] - 16));
  else special = false;
  if (!special || !rules.blowOut) g.count.forEach((n, who) => { delta[who] += n[POINTS] - PAR; });
  return delta;
}

// Ab dem Moment, in dem who gleich den Stapel aufdeckt. Liefert, was jeder in dieser Runde bekommt oder zahlt
function rollout(g, who, rules) {
  for (;;) {
    put(g, who, g.deck[g.top++], g.want);
    g.want = -1;
    const p = points(g.count[who], rules);
    if (p > g.goneOn[who]) {
      const left = g.hands[who].length;
      // Weiterspielen ist gewagt; es lohnt sich höchstens früh und solange es kein anderer tut
      if (left < 4 || g.goneOn.some(Boolean) || Math.random() < .8) {
        g.ended = who;
        return stopped(g, who, p, rules);
      }
      g.goneOn[who] = p;
    }
    const next = turnTo(g, who);
    if (next === null) return exhausted(g, rules);
    who = next;
  }
}

// Der nächste spielt nach Gefühl eine Handkarte; null, wenn niemand mehr eine hat
function turnTo(g, who) {
  who = (who + 1) % 3;
  g.turn++;
  g.liable = null;
  const hand = g.hands[who];
  if (!hand.length) return null;
  const i = gut(hand, g.table, VALUE), c = hand[i];
  hand[i] = hand[hand.length - 1];
  hand.pop();
  put(g, who, c, -1, true);
  return who;
}

// ---------- Entscheidungen ----------
// Aussicht, die Partie zu gewinnen, wenn nach dieser Runde left weitere folgen; am Ende zählt nur noch, vorn zu liegen
function chance(scores, me, { rounds, round, rules }) {
  const left = rounds - round, rivals = scores.filter((_, i) => i !== me);
  if (!left) {
    const top = Math.max(...rivals);
    return scores[me] > top ? 1 : scores[me] < top ? 0 : .5;
  }
  const k = 1.7 / (SPREAD[rules.values] * Math.sqrt(left));
  return 1 / (1 + rivals.reduce((n, r) => n + Math.exp(k * (r - scores[me])), 0));
}

// Punktestand samt den Handkombinationen, die am Ende der Runde noch bezahlt werden; sie sind allen bekannt
function standing(s) {
  const base = [...s.scores];
  s.handYaku.forEach((list, who) => { for (let o = 0; o < 3; o++) base[o] += sum(list) * s.factor * (o === who ? 2 : -1); });
  return base;
}

// Neue Runde für einen Verlauf: cards ist eine Mischung der unbekannten Karten
function start(s, me, cards) {
  let top = 0;
  const fed = [];
  for (const [card, { by }] of Object.entries(s.fed)) fed[month(+card)] = { by, turn: 0 };
  const hands = s.hands.map((hand, who) => (who === me ? [...hand] : cards.slice(top, top += hand.length)));
  return { table: tableOf(s.field), hands, deck: cards, top, want: -1, count: s.taken.map(tally), goneOn: [...s.goneOn], dealer: s.dealer, fed, liable: null, turn: 0 };
}

// Zähler so, wie fancy() sie braucht; die der beiden anderen zusammen
const sight = (n) => ({ lights: n[DRY] + n[RAIN], ribbons: n[RIBBON] + n[POEM] + n[BLUE], tane: n[TANE], kasu: n[KASU], wanted: 2 * (n[DRY] + n[RAIN]) + n[HUNT] + n[POEM] + n[BLUE] });
function liking(level, me, count) {
  if (!level.wants && !level.denies) return 0;
  const seen = count.map(sight);
  return fancy(level, seen[me], { wanted: seen.reduce((n, x, who) => (who === me ? n : n + x.wanted), 0) });
}
// Vorsprung auf den besten der anderen
const leadOf = (s, me) => s.scores[me] - Math.max(...s.scores.filter((_, i) => i !== me));

// Spielt die Möglichkeiten durch; run(option, runde) liefert, was jeder bekommt
function weigh(s, me, options, run, level, games = level.games) {
  const base = standing(s);
  return judge(unknownTo(s, me), options, (o, cards) => {
    const g = start(s, me, cards), delta = run(o, g);
    return chance(base.map((n, i) => n + delta[i] * s.factor), me, s) + liking(level, me, g.count);
  }, games * GAMES);
}

const playOut = (s, me) => (o, g) => {
  g.hands[me].splice(g.hands[me].indexOf(o.card), 1);
  put(g, me, o.card, o.target ?? -1, true);
  return rollout(g, me, s.rules);
};

const picking = (s, me) => (target, g) => {
  g.deck = [s.drawn, ...g.deck.slice(g.top)];
  g.top = 0;
  g.want = target;
  return rollout(g, me, s.rules);
};
const goingOn = (s, me, p) => (_, g) => {
  g.goneOn[me] = p;
  const next = turnTo(g, me);
  return next === null ? exhausted(g, s.rules) : rollout(g, next, s.rules);
};

// Handkarte und, wenn zwei passen, die Tischkarte dazu
export async function choosePlay(s, me, level) {
  level = mood(level, leadOf(s, me));
  const hand = s.hands[me], options = moves(hand, s.field);
  if (options.length === 1) return options[0];
  if (byGut(level)) {
    const card = hand[gut(hand, tableOf(s.field), VALUE, level.fog * FOG)], mine = options.filter((o) => o.card === card);
    return best(mine, mine.map((o) => (o.target === null ? 0 : VALUE[o.target])));
  }
  return best(options, await weigh(s, me, options, playOut(s, me), level));
}

// Aufgedeckte Karte passt zu zweien
export async function choosePick(s, me, level) {
  level = mood(level, leadOf(s, me));
  const options = matches(s.field, s.drawn);
  if (byGut(level)) return best(options, options.map((c) => VALUE[c]));
  return best(options, await weigh(s, me, options, picking(s, me), level));
}

// Was die Partie wert ist, wenn end(kopie) die Runde jetzt beendet
function ended(s, me, end) {
  const copy = structuredClone(s);
  end(copy);
  return chance(copy.scores, me, s);
}

// true: weiterspielen
export async function chooseOn(s, me, level) {
  level = mood(level, leadOf(s, me));
  const left = s.hands[me].length, p = sum(yakuOf(s.taken[me], s.rules));
  if (!level.games) return left >= 4 && Math.random() < .3;
  const stop = ended(s, me, (copy) => decide(copy, false));
  const always = habit(level, leadOf(s, me), s.round === s.rounds && stop === 1);
  if (always !== undefined) return always;
  const [go] = await weigh(s, me, [null], goingOn(s, me, p), level, level.games * 2);
  return go > stop + liking(level, me, s.taken.map(tally));
}

// true: Runde vor dem Zug beenden und nur die Hälfte nehmen
export async function chooseGiveUp(s, me, level) {
  level = mood(level, leadOf(s, me));
  if (!canGiveUp(s) || level.on === "immer") return false;
  if (!level.games) return s.hands[me].length < 3 && Math.random() < .3;
  const options = moves(s.hands[me], s.field), value = await weigh(s, me, options, playOut(s, me), level, level.games / 2);
  return ended(s, me, giveUp) + liking(level, me, s.taken.map(tally)) > Math.max(...value);
}

// ---------- Für den Lehrmeister ----------
// Hier zählen die Punkte der Runde, ohne Feldfaktor und ohne die Kombinationen auf der Hand, denn die ändert kein Zug
const STUDIES = 6000;
// win sagt dazu, wie es damit um die Partie steht; da gehört beides hinein
const look = (s, me, options, run, ms) => {
  const base = standing(s);
  return study(unknownTo(s, me), options, (o, cards) => {
    const g = start(s, me, cards), delta = run(o, g);
    return [delta[me], g.ended === undefined ? 0 : g.ended === me ? 1 : -1, chance(base.map((n, i) => n + delta[i] * s.factor), me, s)];
  }, STUDIES, ms);
};
export const studyPlay = (s, me, options, ms) => look(s, me, options, playOut(s, me), ms);
export const studyPick = (s, me, options, ms) => look(s, me, options, picking(s, me), ms);
// Was end(kopie) sofort einbringt: win ist die Aussicht auf die Partie, stop zählt wie die Proberunden; mal Feldfaktor plus offset sind es die echten Punkte
function now(s, me, end) {
  const real = structuredClone(s), plain = { ...structuredClone(s), handYaku: [[], [], []] };
  end(real);
  end(plain);
  const points = plain.result.delta[me];
  return { stop: points / s.factor, offset: real.result.delta[me] - points, win: chance(real.scores, me, s) };
}
export const halfNow = (s, me) => (canGiveUp(s) ? now(s, me, giveUp) : null);
export const studyOn = async (s, me, ms) =>
  ({ go: await look(s, me, [null], goingOn(s, me, sum(yakuOf(s.taken[me], s.rules))), ms), ...now(s, me, (copy) => decide(copy, false)) });
