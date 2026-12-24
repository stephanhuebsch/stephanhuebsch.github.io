// Der Lehrmeister: begleitet ein Lernspiel. Für jeden Zug lässt er die Runde mit allen Möglichkeiten viele Male zufällig zu
// Ende spielen (study in ai.js) und vergleicht, was sie im Schnitt bringen. Er weiß dabei nur, was auch der Mensch sieht.
// Ein deutlich schwächerer Zug wird angehalten, bevor er zählt; zu allen anderen sagt er, wie gut sie waren.
//
// Die Zahlen sagen nur, dass ein Zug besser ist. Warum, liest er aus der Stellung ab: Jeder Grund ist etwas, das dort
// stimmt, und er nennt nur Gründe, zu denen auch die Zahlen passen. Findet er keinen, sagt er das.
//
// Was ein Spiel beiträgt (s. koikoi-teacher.js und hachihachi-teacher.js):
//   limits(s): { fine, bad } in Punkten: bis fine gilt ein Zug als gleich gut, ab bad wird er angehalten
//   studyPlay, studyPick(s, wer, möglichkeiten) · decision(s): { go, stop, offset } · half?(s): { stop, offset } oder null, was die
//   Hälfte sofort brächte · factor?(s): Feldfaktor; mal ihn plus offset werden aus den Proberunden die echten Punkte
//   yaku(genommen, regeln) · sets(regeln): [{ id, cards }] · counts(regeln): [{ id, goal, fits, weight }] ·
//   open?(regeln, id, genommen): ob die Kombination noch zu haben ist ·
//   rivals: [spieler] · nameOf(wer) · yakuName(id) · value: wie begehrt jede Karte ist · precious: ab diesem Wert wertvoll ·
//   worth?(karten): Kartenpunkte
import { moves } from "./ai.js";
import { matches, sum } from "./capture.js";
import { DECK } from "./cards.js";
import { ask, el, mini } from "./dialogs.js";
import { currentLanguage, t } from "./i18n.js";

const ME = 0;
const number = (n) => n.toLocaleString(currentLanguage().id, { maximumFractionDigits: Math.abs(n) < 10 ? 1 : 0 }).replace("-", "−");
// Kann wer diese Kombination in der Runde noch bekommen?
const open = (kit, rules, id, taken) => kit.open?.(rules, id, taken) ?? true;
const named = (kit, id) => t("quoted", kit.yakuName(id));
const share = (x) => Math.round(x * 100);

// ---------- Gründe ----------
// Ein Grund: { text, cards: [[karte, zustand]], weight: wie wichtig, side: "mine" (hilft mir), "theirs" (hindert andere) oder "" }
const taken = (s, { card, target }) => {
  const hits = matches(s.field, card);
  return hits.length === 2 ? [target] : hits;
};

// Was für den Zug spricht, das Wichtigste zuerst
function reasonsFor(kit, s, move) {
  const { rules } = s, got = taken(s, move), list = [], hand = s.hands[ME];
  const add = (weight, side, text, cards = []) => list.push({ weight, side, text, cards });
  const theirs = kit.rivals.flatMap((who) => s.taken[who]);

  if (!got.length) {
    // Die anderen drei des Monats: Wo könnten sie noch sein?
    const { month } = DECK[move.card], same = DECK.map((_, c) => c).filter((c) => DECK[c].month === month && c !== move.card);
    const seen = [...s.taken.flat(), ...hand], hidden = same.filter((c) => !seen.includes(c)), kept = same.filter((c) => hand.includes(c));
    if (!hidden.length) add(60, "", t("why.safe"), same.map((c) => [c]));
    else if (kept.length) add(45, "", t("why.keep"), kept.map((c) => [c]));
    if (kit.value[move.card] === Math.min(...hand.map((c) => kit.value[c]))) add(35, "", t(moves(hand, s.field).some((m) => taken(s, m).length) ? "why.cheap" : "why.mustLay"));
    return list;
  }

  const fresh = [move.card, ...got], mine = s.taken[ME], after = [...mine, ...fresh];
  const had = kit.yaku(mine, rules), have = kit.yaku(after, rules);
  const done = have.filter((y) => !had.some((h) => h.id === y.id));
  if (done.length) add(100, "mine", t("why.done", new Intl.ListFormat(currentLanguage().id).format(done.map((y) => named(kit, y.id)))), done[0].cards.map((c) => [c]));
  else if (sum(have) > sum(had)) add(80, "mine", t("why.more", sum(have) - sum(had)), fresh.map((c) => [c]));

  for (const { id, cards } of kit.sets(rules)) {
    const hit = cards.some((c) => fresh.includes(c));
    if (!hit) continue;
    const lack = cards.filter((c) => !after.includes(c)), shown = cards.map((c) => [c, after.includes(c) ? "mine" : "free"]);
    if (lack.length && open(kit, rules, id, after) && !lack.some((c) => theirs.includes(c))) {
      if (lack.length === 1) add(70, "mine", t("why.oneLeft", named(kit, id)), shown);
      else add(cards.length - lack.length > 1 ? 40 : 28, "mine", t("why.collect", named(kit, id), lack.length), shown);
    }
    for (const who of kit.rivals.filter((w) => open(kit, rules, id, s.taken[w]))) {
      const need = cards.filter((c) => !s.taken[who].includes(c)), others = cards.filter((c) => s.taken[who].includes(c)).map((c) => [c, "theirs"]);
      if (need.some((c) => mine.includes(c))) continue; // die bekommt er ohnehin nicht mehr
      const block = need.filter((c) => fresh.includes(c)).map((c) => [c]);
      if (need.length === 1) add(90, "theirs", t("why.block", named(kit, id), kit.nameOf(who)), [...others, ...block]);
      else if (others.length && block.length) add(38, "theirs", t("why.hinder", named(kit, id), kit.nameOf(who)), [...others, ...block]);
    }
  }
  for (const { id, goal, fits, weight } of kit.counts(rules)) {
    const more = fresh.filter(fits);
    if (!more.length) continue;
    const n = after.filter(fits).length;
    if (n === goal - 1) add(weight, "mine", t("why.oneLeft", named(kit, id)), after.filter(fits).slice(-goal).map((c) => [c, "mine"]));
    for (const who of kit.rivals) if (s.taken[who].filter(fits).length === goal - 1) add(weight + 2, "theirs", t("why.blockCount", named(kit, id), kit.nameOf(who)), more.map((c) => [c]));
  }

  const best = fresh.filter((c) => kit.value[c] >= kit.precious);
  if (kit.worth) {
    const points = (m) => { const g = taken(s, m); return g.length ? kit.worth([m.card, ...g]) : 0; };
    const now = points(move), all = s.phase === "pick" ? matches(s.field, s.drawn).map((target) => ({ card: s.drawn, target })) : moves(hand, s.field);
    if (now >= 10) add(all.every((m) => points(m) <= now) ? 50 : 30, "", t(all.every((m) => (m.card === move.card && m.target === move.target) || points(m) < now) ? "why.mostPoints" : "why.points", now), fresh.map((c) => [c]));
  } else if (best.length) add(36, "", t("why.precious", best.length), best.map((c) => [c]));
  if (got.length === 3) add(32, "", t("why.all"), fresh.map((c) => [c]));
  if (s.phase === "play" && moves(hand, s.field).some((m) => !taken(s, m).length)) add(12, "", t("why.take"));
  return list;
}

// Was gegen den Zug spricht, verglichen mit dem besseren
function reasonsAgainst(kit, s, move, better) {
  const got = taken(s, move), gain = taken(s, better), list = [];
  const add = (weight, side, text, cards = []) => list.push({ weight, side, text, cards });
  if (!got.length) {
    const seen = [...s.taken.flat(), ...s.hands[ME]], { month } = DECK[move.card];
    const hidden = DECK.some((d, c) => d.month === month && !seen.includes(c));
    for (const { id, cards } of kit.sets(s.rules)) {
      for (const who of kit.rivals.filter((w) => open(kit, s.rules, id, s.taken[w]))) {
        const need = cards.filter((c) => !s.taken[who].includes(c));
        if (need.length !== 1 || DECK[need[0]].month !== month || !hidden) continue;
        const shown = cards.map((c) => [c, c === need[0] ? "free" : "theirs"]);
        if (need[0] === move.card) add(95, "theirs", t("but.gift", named(kit, id), kit.nameOf(who)), shown);
        else if (!seen.includes(need[0])) add(85, "theirs", t("but.chance", named(kit, id), kit.nameOf(who)), shown);
      }
    }
    if (kit.value[move.card] >= kit.precious && hidden) add(50, "", t("but.precious"), [[move.card]]);
    if (gain.length) add(30, "", t("but.nothing"));
  } else if (move.card === better.card && kit.value[better.target] > kit.value[move.target]) add(40, "", t("but.lesser"), []);
  else if (kit.worth && gain.length && kit.worth([better.card, ...gain]) > kit.worth([move.card, ...got])) add(25, "", t("but.fewer", kit.worth([move.card, ...got]), kit.worth([better.card, ...gain])));
  return list;
}

// Gründe, zu denen die Proberunden passen: i soll gegenüber j öfter gewinnen lassen oder die anderen seltener
const backed = (study, i, j) => ({ side }) =>
  !side || (side === "mine" ? study.mine[i] >= study.mine[j] - .01 : study.theirs[i] <= study.theirs[j] + .01);
const strongest = (list) => {
  const sorted = list.toSorted((a, b) => b.weight - a.weight);
  return sorted.filter((r, i) => (!i || r.weight >= 45) && sorted.findIndex((o) => o.text === r.text) === i).slice(0, 2);
};

// Was die Proberunden sagen, in einem Satz
function numbers(study, i, j, factor) {
  if (matters(study)) return t("trial.match", share(study.match[i]), share(study.match[j]));
  const more = share(study.mine[i]) - share(study.mine[j]), less = share(study.theirs[j]) - share(study.theirs[i]);
  if (more >= 3 && more >= less) return t("trial.win", share(study.mine[i]), share(study.mine[j]));
  if (less >= 3) return t("trial.lose", share(study.theirs[i]), share(study.theirs[j]));
  return t("trial.points", number((study.value[i] - study.value[j]) * factor));
}

// ---------- Anzeige ----------
// seen: Karten, die das Fenster schon zeigt; besteht ein Grund nur aus ihnen, kommt er ohne Bild aus
const line = ({ text, cards }, seen = []) => el("div", "why", el("p", "", text), ...(cards.some(([c]) => !seen.includes(c)) ? [el("div", "minis", ...cards.map(([c, state]) => mini(c, state)))] : []));
const hint = (text) => el("p", "hint", text);
// Karte → was sie nimmt, oder „hinlegen“
function moveLine(label, s, move) {
  const got = taken(s, move);
  return el("div", "advice", el("strong", "", label), el("div", "minis", mini(move.card), el("span", "arrow", got.length ? "→" : t("layDown")), ...got.map((c) => mini(c))));
}
const note = (title, body) => ask({ title, body, note: true, buttons: [{ label: t("quizNext"), className: "primary" }] });
// true: trotzdem so spielen
const objection = (title, body, anyway = "playAnyway") => ask({
  title, body, note: true, sound: "gehtnicht",
  buttons: [{ label: t("chooseAgain"), value: false, className: "primary" }, { label: t(anyway), value: true }],
});

// ---------- Ein Lernspiel ----------
export function createLesson(kit) {
  let turn = null; // { options, study: Promise, tried } für die Stellung, in der der Mensch gerade gefragt ist
  const tally = { all: 0, right: 0 }; // Entscheidungen und wie viele davon im ersten Anlauf gut waren
  const real = (s, points, offset = 0) => number(points * (kit.factor?.(s) ?? 1) + offset);
  const trial = (s, study, i, j) => hint(numbers(study, i, j, kit.factor?.(s) ?? 1));
  const first = (good) => {
    if (!turn.tried) { tally.all++; if (good) tally.right++; }
    turn.tried = true;
  };

  return {
    tally,

    // Der Mensch ist dran: schon rechnen, während er überlegt
    think(s) {
      const pick = s.phase === "pick";
      const options = pick ? matches(s.field, s.drawn).map((target) => ({ card: s.drawn, target })) : moves(s.hands[ME], s.field);
      turn = { options, tried: false, study: options.length < 2 ? null : pick ? kit.studyPick(s, ME, options.map((o) => o.target)) : kit.studyPlay(s, ME, options) };
    },

    // Bevor ein Zug gilt. null: nichts zu sagen; sonst { better, bad, show() }: better sind die Karten des Vorschlags, bad: anhalten.
    // show() öffnet das Fenster; bei bad liefert es true, wenn trotzdem so gespielt werden soll
    async check(s, move) {
      if (!turn.study) return null;
      const { options } = turn, study = await turn.study, { fine, bad } = kit.limits(s), { top } = study;
      const two = matches(s.field, move.card).length === 2;
      const i = options.findIndex((o) => o.card === move.card && (!two || o.target === move.target));
      const loss = study.gap(top, i), better = options[top], light = [better.card, ...taken(s, better)];
      first(loss < bad);
      if (loss >= fine) {
        const pro = strongest(reasonsFor(kit, s, better).filter(backed(study, top, i)));
        const advice = moveLine(t(loss >= bad ? "betterMove" : "evenBetter"), s, better), so = trial(s, study, top, i);
        if (loss < bad) return { better: light, bad: false, show: () => note(t("teacher.good"), [advice, ...pro.map((r) => line(r, light)), so]) };
        const con = strongest(reasonsAgainst(kit, s, move, better).filter(backed(study, top, i))).slice(0, 1);
        return { better: light, bad: true, show: () => objection(t("teacher.stop"), [...con.map((r) => line(r, [move.card])), advice, ...pro.map((r) => line(r, light)), so]) };
      }
      const worst = study.value.indexOf(Math.min(...study.value));
      const next = study.value.reduce((k, v, j) => (j !== i && (k < 0 || v > study.value[k]) ? j : k), -1);
      const same = study.gap(top, worst) < fine;
      const pro = strongest(reasonsFor(kit, s, move).filter(backed(study, i, worst)));
      const half = s.phase === "play" ? kit.half?.(s) : null; // Hachi-Hachi: vorzeitig aufhören wäre noch besser gewesen
      const body = [
        ...(same ? [el("p", "", t("allSame"))] : pro.length ? pro.map((r) => line(r)) : [el("p", "", t("noReason"))]),
        ...(half && half.stop - study.value[top] >= bad ? [el("p", "", t("halfBetter", real(s, half.stop, half.offset), real(s, study.value[top], half.offset)))] : []),
        ...(same ? [] : [i === top && study.gap(i, next) >= fine ? trial(s, study, i, next) : hint(t("trial.even"))]),
      ];
      return { better: light, bad: false, show: () => note(t(same ? "teacher.any" : i === top ? "teacher.best" : "teacher.fine"), body) };
    },

    // Aufhören oder weiterspielen: question() fragt den Menschen und liefert true für weiter
    async decide(s, question) {
      turn = { tried: false, study: kit.decision(s) };
      for (;;) {
        const on = await question(), { go, stop, offset } = await turn.study, { fine, bad } = kit.limits(s);
        const [average] = go.value, gain = average - stop, loss = on ? -gain : gain;
        first(loss < bad);
        const why = [
          el("p", "", t("decide.numbers", real(s, stop, offset), real(s, average, offset))),
          el("p", "", t("decide.risk", share(go.theirs[0]), kit.rivals.length)),
          ...decisionReasons(kit, s, gain > 0).map((r) => line(r)),
        ];
        if (loss < bad) {
          await note(t(loss < fine ? (Math.abs(gain) < fine ? "decide.either" : "decide.right") : "decide.close"), why);
          return on;
        }
        if (await objection(t(on ? "decide.betterStop" : "decide.betterGo"), why, "stayWithIt")) return on;
      }
    },

    // Mit der Hälfte vorzeitig aufhören; true: Es bleibt dabei
    async giveUp(s) {
      const { stop, offset } = kit.half(s), { value, top } = turn.study ? await turn.study : await kit.studyPlay(s, ME, turn.options), { bad } = kit.limits(s);
      first(value[top] - stop < bad);
      return value[top] - stop < bad
        || objection(t("decide.betterGo"), [el("p", "", t("decide.numbers", real(s, stop, offset), real(s, value[top], offset))), ...decisionReasons(kit, s, true).map((r) => line(r))], "stayWithIt");
    },
  };
}

// Fürs Weiterspielen spricht, was mir fast gelingt, dagegen, was einem anderen fast gelingt
function decisionReasons(kit, s, go) {
  const list = [], theirs = kit.rivals.flatMap((who) => s.taken[who]);
  for (const { id, cards } of kit.sets(s.rules)) {
    for (const who of (go ? [ME] : kit.rivals).filter((w) => open(kit, s.rules, id, s.taken[w]))) {
      const lack = cards.filter((c) => !s.taken[who].includes(c)), blocked = who === ME ? theirs : s.taken.flatMap((x, o) => (o === who ? [] : x));
      if (lack.length !== 1 || blocked.includes(lack[0])) continue;
      const shown = cards.map((c) => [c, c === lack[0] ? "free" : who === ME ? "mine" : "theirs"]);
      list.push({ weight: 70, text: who === ME ? t("why.almost", named(kit, id)) : t("why.theyAlmost", named(kit, id), kit.nameOf(who)), cards: shown });
    }
  }
  return strongest(list).slice(0, 1);
}

// ---------- Eine gespielte Partie ----------
// Züge stehen hier so da wie in record.js: [karte, getroffene] oder "half", beim Aufdecken die genommene, bei der Frage true oder false
const FINE = 0, INEXACT = 1, MISTAKE = 2;
export const GRADES = { FINE, INEXACT, MISTAKE };
const QUICK = 450; // Millisekunden je Entscheidung beim ersten Durchgang
const asMove = (s, move) => (s.phase === "pick" ? { card: s.drawn, target: move } : { card: move[0], target: move[1] ?? null });
const brief = (x) => Math.round(x * 1000) / 1000;

// Rechnet eine Entscheidung des Menschen durch. null: Es gab nichts zu wählen. Sonst { best, grade(zug), close(zug), compare(zug, anderer) };
// close: sieht nach einem Fehler aus, oder beinahe · compare: die Zahlen, aus denen because() seine Begründung nimmt
//
// Sonst zählen die Punkte der Runde. In der letzten entscheidet, ob man die Partie damit gewinnt: Ein Punkt, der den Sieg sichert, ist mehr
// wert als die Aussicht auf sechs. Ist sie schon so gut wie entschieden, zählen doch wieder die Punkte, aber ein Fehler ist dann keiner mehr
const DECIDED = .03, BY_WIN = { fine: .03, bad: .1 }, SMALL = .002; // Aussicht auf die Partie; so viel davon zählt dabei der Bruchteil bad an Punkten
async function judge(kit, s, ms) {
  const points = kit.limits(s), last = s.round === s.rounds;
  const spread = (list) => Math.max(...list) - Math.min(...list);
  const rate = (loss, { fine, bad }, worst) => Math.min(worst, loss >= bad ? MISTAKE : loss >= fine ? INEXACT : FINE);
  if (s.phase === "decide") {
    const { go, stop, offset, win } = await kit.decision(s, ms), [average] = go.value, [chance] = go.win;
    const open = last && spread([chance, win]) >= DECIDED, sure = last && !open && win === 1;
    const gain = open ? chance - win : average - stop, best = gain > 0 && !sure, limits = open ? BY_WIN : points;
    const loss = (on) => (on === best || sure ? 0 : Math.abs(gain));
    return {
      best, grade: (on) => rate(loss(on), limits, last && !open ? INEXACT : MISTAKE), close: (on) => loss(on) >= limits.bad * .7,
      compare: () => ({ go: average, stop, offset, theirs: go.theirs[0], ...(last ? { match: [chance, win].map(brief) } : {}) }),
    };
  }
  const pick = s.phase === "pick", half = pick ? null : kit.half?.(s);
  const options = pick ? matches(s.field, s.drawn).map((target) => ({ card: s.drawn, target })) : moves(s.hands[ME], s.field);
  if (options.length < 2 && !half) return null;
  const study = pick ? await kit.studyPick(s, ME, options.map((o) => o.target), ms) : await kit.studyPlay(s, ME, options, ms);
  const open = last && spread([...study.win, ...(half ? [half.win] : [])]) >= DECIDED, limits = open ? BY_WIN : points;
  const perPoint = SMALL / points.bad, { value, top, gap } = open ? study.byWin(perPoint) : study;
  const stop = half && (open ? half.win + perPoint * half.stop : half.stop);
  const stopping = !!half && stop - value[top] >= limits.fine; // nur wenn es sich merklich lohnt, sonst geht es um die Karte
  const index = (move) => {
    const { card, target } = asMove(s, move), two = matches(s.field, card).length === 2;
    return options.findIndex((o) => o.card === card && (!two || o.target === target));
  };
  const loss = (move) => (move === "half" ? Math.max(0, value[top] - stop) : Math.max(gap(top, index(move)), stopping ? stop - value[index(move)] : 0));
  const { card, target } = options[top];
  return {
    best: stopping ? "half" : pick ? target : target === null ? [card] : [card, target],
    grade: (move) => rate(loss(move), limits, last && !open ? INEXACT : MISTAKE), close: (move) => loss(move) >= limits.bad * .7,
    compare(move, other) {
      if (move === "half" || other === "half") return { go: study.value[top], stop: half.stop, offset: half.offset, theirs: study.theirs[top], ...(last ? { match: [study.win[top], half.win].map(brief) } : {}) };
      const both = [index(move), index(other)], of = (list) => both.map((i) => brief(list[i]));
      return { value: of(study.value), mine: of(study.mine), theirs: of(study.theirs), ...(last ? { match: of(study.win) } : {}) };
    },
  };
}

// Urteil über den gespielten Zug, so wie es im Archiv steht: { grade }, ist etwas daran auszusetzen, dazu best und than (Zahlen zum
// Vergleich). null: Es gab nichts zu wählen. Was nach einem Fehler aussieht, wird noch einmal genauer gerechnet
export const EDITION = 2; // Fassung der Urteile: Rechnet judge() anders, hochzählen, dann wertet replay.js alte Partien neu aus
export async function assess(kit, s, move) {
  let verdict = await judge(kit, s, QUICK);
  if (!verdict) return null;
  if (verdict.close(move)) verdict = await judge(kit, s);
  const grade = verdict.grade(move);
  return grade === FINE ? { grade } : { grade, best: verdict.best, than: verdict.compare(verdict.best, move) };
}
export const consider = (kit, s) => judge(kit, s);

const matters = ({ match }) => !!match && share(match[0]) - share(match[1]) >= 3; // die Partie hängt daran; im Lernspiel gibt es das nicht
const onTable = (move) => Array.isArray(move) || typeof move === "number";
// Warum move besser ist als other: Zeilen für ein Fenster. Mit advice steht zuerst da, was besser war und was gegen other spricht
export function because(kit, s, move, other, than, advice = false) {
  if ("go" in than) {
    const real = (points) => number(points * (kit.factor?.(s) ?? 1) + than.offset);
    return [
      ...(advice ? [el("p", "", el("strong", "", t(move === true || onTable(move) ? "review.goOnBetter" : "review.stopBetter")))] : []),
      ...(than.match ? [el("p", "", t("decide.match", share(than.match[1]), share(than.match[0])))] : []),
      el("p", "", t("decide.numbers", real(than.stop), real(than.go))), el("p", "", t("decide.risk", share(than.theirs), kit.rivals.length)),
      ...decisionReasons(kit, s, move === true || onTable(move)).map((r) => line(r)),
    ];
  }
  const good = asMove(s, move), weak = asMove(s, other), light = [good.card, ...taken(s, good)], fits = backed(than, 0, 1);
  const pro = strongest(reasonsFor(kit, s, good).filter(fits)), con = advice ? strongest(reasonsAgainst(kit, s, weak, good).filter(fits)).slice(0, 1) : [];
  return [
    ...con.map((r) => line(r, [weak.card])), ...(advice ? [moveLine(t("betterMove"), s, good)] : []), ...pro.map((r) => line(r, light)),
    ...(than.value[0] > than.value[1] || matters(than) ? [hint(numbers(than, 0, 1, kit.factor?.(s) ?? 1))] : []),
  ];
}
// Die Karten eines Zugs als kleine Bilder, oder was er sonst war
export function moveMinis(s, move) {
  if (move === "half" || typeof move === "boolean") return el("span", "review-word", t(move === "half" ? "review.half" : move ? "review.on" : "review.stopped"));
  const { card, target } = asMove(s, move), got = taken(s, { card, target });
  return el("span", "minis", mini(card), el("span", "arrow", got.length ? "→" : t("layDown")), ...got.map((c) => mini(c)));
}
