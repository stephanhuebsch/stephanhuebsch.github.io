// Fragen und Ergebnisse von Koi-Koi: Koi-Koi oder aufhören, Rundenende; dazu die Übersicht der
// Kombinationen, die sich mit einem Tipp auf die Punktetafeln öffnet.
import { sum } from "./capture.js";
import { DECK } from "./cards.js";
import { ask, askToResume, el, mini, row, showOverview, yakuList, yakuName } from "./dialogs.js";
import { t } from "./i18n.js";
import { FIGURES } from "./opponents.js";
import { worthFor, yakuOf } from "./koikoi-engine.js";

// Figuren heißen bei ihrem Namen, die Stärken einfach „Gegner“
export const nameOf = (s) => (FIGURES.includes(s.foes[0]) ? t(`level.${s.foes[0]}`) : t("opponent"));
// Ganzer Satz als [schlüssel, …werte]: named mit dem Namen der Figur, sonst plain
export const phrase = (s, plain, named) => (FIGURES.includes(s.foes[0]) ? [named, nameOf(s)] : [plain]);
const name = (id) => yakuName("koikoi", id);

// Von den Punkten der Kombinationen zum Ergebnis; ohne Verdopplung genügt eine Zeile
function calculation({ points, seven, koi, raise = 1, base = 1, total }, label) {
  const rows = [];
  if (seven || koi || raise > 1 || base > 1) rows.push(row(t("together"), t("points", points)));
  if (seven) rows.push(row(t("rule.double7.name"), "× 2"));
  if (koi) rows.push(row(t("rule.doubleKoi.name"), "× 2"));
  if (raise > 1) rows.push(row(t("ownKoi"), `× ${raise}`));
  if (base > 1) rows.push(row(t("tableBrights"), `× ${base}`));
  return el("dl", "facts", ...rows, row(label, t("points", total), "total"));
}

export function askKoi(s) {
  const yaku = yakuOf(s.taken[0], s.rules), now = worthFor(s, 0, sum(yaku));
  return ask({
    title: t("koiTitle"),
    body: [yakuList("koikoi", yaku), calculation(now, t("ifStop")), el("p", "hint", t(s.rules.doubleKoi ? "koiRiskDouble" : "koiRisk", s.hands[0].length))],
    buttons: [
      { label: t("stop"), note: t("points", now.total), value: false, className: "primary", key: "s" },
      { label: t("koi"), note: s.rules.raise ? t("goOnRaise", s.koi[0] + 2) : t("goOn"), value: true, className: "red", key: "k" },
    ],
  });
}

export function showRound(s) {
  const { winner, draw, instant, yaku, total } = s.result;
  const body = [];
  if (instant) body.push(el("p", "", t(`instant.${instant}`)), el("div", "minis hand", ...s.hands[winner].toSorted((a, b) => a - b).map((c) => mini(c))));
  else if (draw) body.push(el("p", "", t(winner === null ? "noneStopped" : winner ? "dealerPointThem" : "dealerPointYou")));
  else body.push(yakuList("koikoi", yaku));
  if (!draw) body.push(calculation(instant ? { total } : s.result, t("result")));
  body.push(el("p", "standing", el("span", "", t("you")), el("strong", "", `${s.scores[0]} : ${s.scores[1]}`), el("span", "", nameOf(s))));
  return ask({
    title: t(...(draw ? ["roundNone"] : winner ? phrase(s, "roundThem", "roundTheirs") : ["roundYou"])),
    body,
    buttons: [{ label: s.lesson || s.trial ? t("quizNext") : s.round === s.rounds ? t("toResult") : t("nextRound", s.round + 1, s.rounds), className: "primary" }],
  });
}

export const askResume = (s) => askToResume(t("resumeText", s.round, s.rounds, s.scores[0], s.scores[1], t(`level.${s.foes[0]}`)));

// ---------- Übersicht der Kombinationen ----------
const id = (card) => DECK.findIndex((c) => c.id === card);
const SETS = [
  ["brights", ["01-hikari", "03-hikari", "08-hikari", "12-hikari", "11-hikari"]],
  ["flowerViewing", ["03-hikari", "09-tane"]],
  ["moonViewing", ["08-hikari", "09-tane"]],
  ["boarDeer", ["07-tane", "10-tane", "06-tane"]],
  ["poetry", ["01-tanzaku", "02-tanzaku", "03-tanzaku"]],
  ["blues", ["06-tanzaku", "09-tanzaku", "10-tanzaku"]],
].map(([set, cards]) => [set, cards.map(id)]);
const COUNTS = [
  ["fiveTane", 5, (c) => DECK[c].type === "tane"],
  ["fiveRibbons", 5, (c) => DECK[c].type === "tanzaku"],
  ["tenKasu", 10, (c) => DECK[c].type === "kasu" || c === id("09-tane")],
];

export function showCombos(s, taken) {
  const sets = SETS.filter(([set]) => s.rules.sake || !set.endsWith("Viewing")).map(([set, cards]) => el("li", "",
    el("strong", "", set === "brights" ? t("brights") : name(set)),
    el("span", "points", set === "brights" ? "" : t("points", 5)),
    ...(set === "brights" ? [el("p", "", t("brightsNote"))] : set.endsWith("Viewing") && s.rules.rain ? [el("p", "", t("rainNote"))] : []),
    el("div", "minis", ...cards.map((c) => mini(c, taken[0].includes(c) ? "mine" : taken[1].includes(c) ? "theirs" : "free")))));
  const counts = COUNTS.map(([set, goal, fits]) => el("li", "",
    el("strong", "", name(set)), el("span", "points", t("points", 1)),
    el("dl", "facts", ...[t("you"), nameOf(s)].map((who, i) => row(who, t("countOf", taken[i].filter(fits).length, goal))))));
  showOverview([...sets, ...counts]);
}
