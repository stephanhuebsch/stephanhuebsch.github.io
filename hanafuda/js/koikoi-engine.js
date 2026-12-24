// Koi-Koi: nur die Regeln, ohne Anzeige. Wie eine Partie gespeichert ist und wie ein Zug abläuft, steht in capture.js.
// Spieler 1 ist die KI.
//
// phase: play → draw → pick → decide (nur mit neuer Kombination: Koi-Koi oder aufhören) → play (der andere) … →
// roundEnd → matchEnd
import { at, complete, expect, monthOf, stuck, sum } from "./capture.js";
import * as turn from "./capture.js";
import { DECK, shuffled } from "./cards.js";

export const HAND = 8; // Karten für jeden, also auch Züge je Runde
const INSTANT = 6; // Sofortpunkte

const RAIN = at("11-hikari"), CURTAIN = at("03-hikari"), MOON = at("08-hikari"), SAKE = at("09-tane"), WILLOW = monthOf(RAIN);
const BOAR_DEER = ["07-tane", "10-tane", "06-tane"].map(at);

// Alle Kombinationen in den genommenen Karten: [{ id, points, extra, cards }]; die id ist auch der Schlüssel für den Namen
// in den Spielregeln (data-t). extra: wie viele der points von zusätzlichen Karten kommen
export function yakuOf(taken, rules) {
  const list = [];
  const add = (id, base, cards, extra = 0) => list.push({ id, points: base + extra, extra, cards });
  const kind = (type) => taken.filter((c) => DECK[c].type === type);
  const ribbons = kind("tanzaku"), tane = kind("tane"), brights = kind("hikari");
  const kasu = taken.filter((c) => DECK[c].type === "kasu" || c === SAKE); // die Sakeschale zählt als beides
  const dry = brights.filter((c) => c !== RAIN);

  if (brights.length === 5) add("fiveBrights", 10, brights);
  else if (dry.length === 4) add("fourBrights", 8, dry);
  else if (brights.length === 4) add("rainyBrights", 7, brights);
  else if (dry.length === 3) add("threeBrights", 5, dry);

  // Regen verdirbt beide Schauen: dem, der eine Karte der Weide hat, egal ob vorher oder nachher genommen
  if (rules.sake && taken.includes(SAKE) && !(rules.rain && taken.some((c) => monthOf(c) === WILLOW))) {
    if (taken.includes(CURTAIN)) add("flowerViewing", 5, [CURTAIN, SAKE]);
    if (taken.includes(MOON)) add("moonViewing", 5, [MOON, SAKE]);
  }

  const hunt = BOAR_DEER.every((c) => taken.includes(c));
  if (hunt) add("boarDeer", 5, rules.extra ? tane : BOAR_DEER, rules.extra ? tane.length - 3 : 0);
  if (tane.length >= 5 && !(hunt && rules.extra)) add("fiveTane", 1, tane, tane.length - 5);

  const poems = ribbons.filter((c) => DECK[c].ribbon === "poem"), blues = ribbons.filter((c) => DECK[c].ribbon === "blue");
  const red = poems.length === 3, blue = blues.length === 3;
  if (red && blue && rules.extra) add("poetryBlue", 10, ribbons, ribbons.length - 6);
  else {
    if (red) add("poetry", 5, rules.extra ? ribbons : poems, rules.extra ? ribbons.length - 3 : 0);
    if (blue) add("blues", 5, rules.extra ? ribbons : blues, rules.extra ? ribbons.length - 3 : 0);
  }
  if (ribbons.length >= 5 && !((red || blue) && rules.extra)) add("fiveRibbons", 1, ribbons, ribbons.length - 5);

  if (kasu.length >= 10) add("tenKasu", 1, kasu, kasu.length - 10);
  return list;
}

// Was die Runde wert ist, wenn jemand sie jetzt mit diesen Punkten beendet. own, other: wie oft er selbst und der andere
// „Koi-Koi“ gesagt haben · base: Faktor der Runde (s. deal)
export function worth(points, rules, { own, other, base = 1 }) {
  const seven = rules.double7 && points >= 7, koi = rules.doubleKoi && other > 0, raise = rules.raise ? 1 + own : 1;
  return { points, seven, koi, raise, base, total: points * (seven ? 2 : 1) * (koi ? 2 : 1) * raise * base };
}
// Dasselbe für who in dieser Partie
export const worthFor = (s, who, points) => worth(points, s.rules, { own: s.koi[who], other: s.koi[1 - who], base: s.base });

// Vier Karten eines Monats oder vier Paare auf der Hand
export function instantHand(hand) {
  const count = Array(12).fill(0);
  for (const c of hand) count[monthOf(c)]++;
  if (count.includes(4)) return "month";
  return count.filter((n) => n === 2).length === 4 ? "pairs" : null;
}

function deal(s) {
  let instant;
  do {
    s.deck = shuffled(DECK.map((_, i) => i));
    s.hands = [0, 1].map(() => s.deck.splice(0, HAND)); // unsortiert, wie sie in die Hand kommen
    s.field = s.deck.splice(0, 8);
    instant = s.hands.map((h) => s.rules.instant && instantHand(h));
    // Haben beide Sofortpunkte, hat keiner einen Vorteil
  } while (stuck(s.field) || (instant[0] && instant[1]));
  Object.assign(s, { turn: s.dealer, phase: "play", taken: [[], []], koi: [0, 0], best: [0, 0], drawn: null, result: null,
    base: s.rules.brights ? Math.max(1, s.field.filter((c) => DECK[c].type === "hikari").length) : 1 }); // Lichter auf dem Tisch vervielfachen die Runde
  const winner = instant.findIndex(Boolean);
  if (winner >= 0) finish(s, { winner, instant: instant[winner], yaku: [], points: INSTANT, total: INSTANT });
  return s;
}

function finish(s, result) {
  if (result.winner !== null) s.scores[result.winner] += result.total;
  s.result = result;
  s.phase = "roundEnd";
}

export const newMatch = (rules, rounds, dealer = Math.random() < .5 ? 0 : 1) =>
  deal({ rules: { ...rules }, rounds, round: 1, dealer, scores: [0, 0] });

export const draw = (s) => turn.draw(s, check);
export const pick = (s, target) => turn.pick(s, target, check);

function check(s) {
  const now = sum(yakuOf(s.taken[s.turn], s.rules));
  if (now <= s.best[s.turn]) {
    s.best[s.turn] = now; // weniger wird es nur, wenn der Regen eine Schau verdirbt; dann zählt jede neue Kombination wieder
    next(s);
  } else if (s.hands[s.turn].length && !(s.rules.once && s.koi[s.turn])) s.phase = "decide";
  else stop(s); // mit leerer Hand wäre Koi-Koi sinnlos, und mit once darf man es nur einmal sagen
}

function stop(s) {
  const yaku = yakuOf(s.taken[s.turn], s.rules);
  finish(s, { winner: s.turn, yaku, ...worthFor(s, s.turn, sum(yaku)) });
}

function next(s) {
  if (s.hands[0].length || s.hands[1].length) {
    s.turn = 1 - s.turn;
    s.phase = "play";
  } else if (s.rules.dealerPoint) finish(s, { winner: s.dealer, draw: true, yaku: [], points: 1, total: 1 });
  else finish(s, { winner: null, draw: true, yaku: [], points: 0, total: 0 });
}

export function decide(s, koi) {
  expect(s, "decide");
  if (!koi) return stop(s);
  s.koi[s.turn]++;
  s.best[s.turn] = sum(yakuOf(s.taken[s.turn], s.rules));
  next(s);
}

// Der Sieger gibt; ohne Sieger wechselt der Geber (mit Geberpunkt ist er selbst der Sieger)
export function nextRound(s) {
  expect(s, "roundEnd");
  if (s.round === s.rounds) { s.phase = "matchEnd"; return s; }
  s.dealer = s.result.winner ?? 1 - s.dealer;
  s.round++;
  return deal(s);
}

// Lässt sich mit diesem gespeicherten Stand weiterspielen?
export function valid(s) {
  try {
    return complete(s) && ["play", "draw", "pick", "decide", "roundEnd"].includes(s.phase) && [0, 1].includes(s.turn) && [0, 1].includes(s.dealer)
      && [...s.scores, ...s.koi, ...s.best, s.base ?? 1, s.round, s.rounds].every(Number.isFinite) && s.round <= s.rounds
      && !!s.rules && (s.phase === "roundEnd") === !!s.result && (s.phase === "pick") === (s.drawn !== null);
  } catch { return false; }
}
