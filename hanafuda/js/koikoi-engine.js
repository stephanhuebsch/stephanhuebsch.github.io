// Koi-Koi: nur die Regeln, ohne Anzeige. Eine Partie ist ein einfaches Objekt, das sich speichern lässt; Karten
// sind darin Zahlen, die Stellen in DECK. Spieler 0 ist der Mensch, 1 die KI.
//
// phase: play (Handkarte spielen) → draw (Stapel aufdecken) → pick (nur wenn zwei Karten passen: eine wählen) →
// decide (nur mit neuer Kombination: Koi-Koi oder aufhören) → play (der andere) … → roundEnd → matchEnd
import { DECK } from "./cards.js";

const HAND = 8;
const INSTANT = 6; // Sofortpunkte

const at = (id) => DECK.findIndex((c) => c.id === id);
export const monthOf = (c) => DECK[c].month;
const RAIN = at("11-hikari"), CURTAIN = at("03-hikari"), MOON = at("08-hikari"), SAKE = at("09-tane");
const BOAR_DEER = ["07-tane", "10-tane", "06-tane"].map(at);

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export const matches = (field, card) => field.filter((c) => monthOf(c) === monthOf(card));

// Alle Kombinationen in den genommenen Karten: [{ id, points, cards }]; die id ist auch der Schlüssel für den Namen
// in den Spielregeln (data-t)
export function yakuOf(taken, rules) {
  const list = [];
  const add = (id, points, cards) => list.push({ id, points, cards });
  const kind = (type) => taken.filter((c) => DECK[c].type === type);
  const ribbons = kind("tanzaku"), tane = kind("tane"), brights = kind("hikari");
  const kasu = taken.filter((c) => DECK[c].type === "kasu" || c === SAKE); // die Sakeschale zählt als beides
  const dry = brights.filter((c) => c !== RAIN);

  if (brights.length === 5) add("fiveBrights", 10, brights);
  else if (dry.length === 4) add("fourBrights", 8, dry);
  else if (brights.length === 4) add("rainyBrights", 7, brights);
  else if (dry.length === 3) add("threeBrights", 5, dry);

  if (rules.sake && taken.includes(SAKE)) {
    if (taken.includes(CURTAIN)) add("flowerViewing", 5, [CURTAIN, SAKE]);
    if (taken.includes(MOON)) add("moonViewing", 5, [MOON, SAKE]);
  }

  const hunt = BOAR_DEER.every((c) => taken.includes(c));
  if (hunt) add("boarDeer", rules.extra ? 5 + tane.length - 3 : 5, rules.extra ? tane : BOAR_DEER);
  if (tane.length >= 5 && !(hunt && rules.extra)) add("fiveTane", tane.length - 4, tane);

  const poems = ribbons.filter((c) => DECK[c].ribbon === "poem"), blues = ribbons.filter((c) => DECK[c].ribbon === "blue");
  const red = poems.length === 3, blue = blues.length === 3;
  if (red && blue && rules.extra) add("poetryBlue", 10 + ribbons.length - 6, ribbons);
  else {
    if (red) add("poetry", rules.extra ? 5 + ribbons.length - 3 : 5, rules.extra ? ribbons : poems);
    if (blue) add("blues", rules.extra ? 5 + ribbons.length - 3 : 5, rules.extra ? ribbons : blues);
  }
  if (ribbons.length >= 5 && !((red || blue) && rules.extra)) add("fiveRibbons", ribbons.length - 4, ribbons);

  if (kasu.length >= 10) add("tenKasu", kasu.length - 9, kasu);
  return list;
}

export const sum = (yaku) => yaku.reduce((n, y) => n + y.points, 0);

// Was die Runde wert ist, wenn who sie jetzt mit diesen Punkten beendet
export function worth(points, rules, otherCalled) {
  const seven = rules.double7 && points >= 7, koi = rules.doubleKoi && otherCalled;
  return { points, seven, koi, total: points * (seven ? 2 : 1) * (koi ? 2 : 1) };
}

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
    s.deck = shuffle(DECK.map((_, i) => i));
    s.hands = [0, 1].map(() => s.deck.splice(0, HAND).sort((a, b) => a - b));
    s.field = s.deck.splice(0, 8);
    instant = s.hands.map((h) => s.rules.instant && instantHand(h));
    // Vier gleiche auf dem Tisch könnte niemand nehmen; haben beide Sofortpunkte, hat keiner einen Vorteil
  } while (s.field.some((c) => matches(s.field, c).length === 4) || (instant[0] && instant[1]));
  Object.assign(s, { turn: s.dealer, phase: "play", taken: [[], []], koi: [0, 0], best: [0, 0], drawn: null, result: null });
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

function expect(s, phase) { if (s.phase !== phase) throw new Error(`${phase} geht nicht in ${s.phase}`); }

export function play(s, card, target = null) {
  expect(s, "play");
  if (!s.hands[s.turn].includes(card)) throw new Error("Karte nicht auf der Hand");
  const got = resolve(s, card, target);
  s.hands[s.turn] = s.hands[s.turn].filter((c) => c !== card);
  s.phase = "draw";
  return got;
}

// Deckt die oberste Karte auf. null: Zwei Karten passen, pick() entscheidet; sonst die mitgenommenen Karten
export function draw(s) {
  expect(s, "draw");
  s.drawn = s.deck.pop();
  if (matches(s.field, s.drawn).length === 2) { s.phase = "pick"; return null; }
  return settle(s, null);
}

export function pick(s, target) {
  expect(s, "pick");
  return settle(s, target);
}

function settle(s, target) {
  const got = resolve(s, s.drawn, target);
  s.drawn = null;
  if (sum(yakuOf(s.taken[s.turn], s.rules)) <= s.best[s.turn]) next(s);
  else if (s.hands[s.turn].length) s.phase = "decide";
  else stop(s); // mit leerer Hand wäre Koi-Koi sinnlos
  return got;
}

function stop(s) {
  const yaku = yakuOf(s.taken[s.turn], s.rules);
  finish(s, { winner: s.turn, yaku, ...worth(sum(yaku), s.rules, s.koi[1 - s.turn] > 0) });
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
    const cards = [...s.deck, ...s.field, ...s.hands.flat(), ...s.taken.flat(), ...(s.drawn === null ? [] : [s.drawn])];
    return cards.length === 48 && new Set(cards).size === 48 && cards.every((c) => DECK[c])
      && ["play", "draw", "pick", "decide", "roundEnd"].includes(s.phase) && [0, 1].includes(s.turn) && [0, 1].includes(s.dealer)
      && [...s.scores, ...s.koi, ...s.best, s.round, s.rounds].every(Number.isFinite) && s.round <= s.rounds
      && !!s.rules && (s.phase === "roundEnd") === !!s.result && (s.phase === "pick") === (s.drawn !== null);
  } catch { return false; }
}
