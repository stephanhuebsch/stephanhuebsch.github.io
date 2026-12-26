// Fragen und Ergebnisse von Hachi-Hachi: Kombinationen auf der Hand, aufhören oder weiterspielen, aufgeben, Rundenende
// mit Abrechnung; dazu die Übersicht der Kombinationen.
import { DECK } from "./cards.js";
import { ask, askToResume, el, mini, row, showOverview, yakuList, yakuName } from "./dialogs.js";
import { SETS, cardPoints, decide, giveUp, kasuOf } from "./hachihachi-engine.js";
import { VALUES } from "./hachihachi-rules.js";
import { t } from "./i18n.js";
import { FIGURES } from "./opponents.js";
import { ownPortrait, portrait } from "./portrait.js";

const PLAYERS = [0, 1, 2];
// Figuren heißen bei ihrem Namen, die Stärken Aki und Haru: So sind auch zwei gleiche zu unterscheiden. Im Lernspiel fehlt s
export const isNamed = (who, s) => who > 0 && FIGURES.includes(s?.foes[who - 1]);
export const nameOf = (who, s) => t(isNamed(who, s) ? `level.${s.foes[who - 1]}` : ["you", "player1", "player2"][who]);
const name = (id) => (["caughtFourth", "escaped", "goOnPenalty"].includes(id) ? t(`item.${id}`) : yakuName("hachihachi", id));
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
export const minus = (n) => String(n).replace("-", "−");

// Was der Mensch bekäme, wenn end(kopie) die Runde jetzt beendet
function outcome(s, end) {
  const copy = structuredClone(s);
  end(copy);
  return copy.result.delta[0];
}

// Kombinationen auf der Hand nach dem Austeilen, von allen Spielern
export const showHands = (s) => ask({
  title: t("handsTitle"),
  body: [
    ...PLAYERS.filter((who) => s.handYaku[who].length).flatMap((who) => [el("h3", "", nameOf(who, s)), yakuList("hachihachi", s.handYaku[who])]),
    el("p", "hint", t("handsNote", s.factor)),
  ],
  buttons: [{ label: t("startRound"), className: "primary" }],
});

export function askOn(s, yaku) {
  const others = PLAYERS.slice(1).filter((who) => s.goneOn[who]);
  return ask({
    title: t("koiTitle"),
    body: [
      el("dl", "facts", ...(s.factor > 1 ? [row(t("factorRow"), `× ${s.factor}`)] : []), row(t("ifStop"), t("points", signed(outcome(s, (copy) => decide(copy, false)))), "total")),
      yakuList("hachihachi", yaku),
      el("p", "hint", t(others.length ? "onRiskBoth" : "onRisk", s.hands[0].length)),
    ],
    buttons: [
      { label: t("stop"), note: t("endRound"), value: false, className: "primary", key: "s" },
      { label: t("playOn"), note: t("goOn"), value: true, className: "red", key: "k" },
    ],
  });
}

export const askGiveUp = (s) => ask({
  modal: true,
  title: t("giveUpTitle"),
  body: [el("p", "", t("giveUpText")), el("dl", "facts", row(t("ifStop"), t("points", signed(outcome(s, giveUp))), "total"))],
  buttons: [
    { label: t("giveUp"), value: true, className: "primary" },
    { label: t("playOn"), value: false },
  ],
});

// Die Posten der Abrechnung, je Kombination und Empfänger eine Zeile
function bill(items, s) {
  const rows = new Map();
  for (const { id, from, to, amount } of items) {
    const key = `${id} ${to}`, old = rows.get(key) || { id, to, amount: 0, from: [] };
    rows.set(key, { ...old, amount: old.amount + amount, from: [...old.from, from] });
  }
  return [...rows.values()].map(({ id, to, amount, from }) =>
    row(el("span", "", `${nameOf(to, s)}: ${name(id)}`, ...(from.length === 1 ? [el("small", "", t("paidBy", from[0], nameOf(from[0], s)))] : [])), `+${amount}`));
}

// In der Tabelle ist es eng: Wer ein Profilbild hat, steht dort damit
function face(who, s) {
  const picture = isNamed(who, s) ? portrait(s.foes[who - 1]) : who ? null : ownPortrait();
  return picture ? el("th", "", picture, el("span", "unseen", nameOf(who, s))) : el("th", "", nameOf(who, s));
}

export function showRound(s) {
  const { kind, winner, points, delta, items, yaku } = s.result;
  const cell = (tag, text, className = "") => el(tag, className, text);
  const table = el("table", "round-table",
    el("thead", "", el("tr", "", cell("th", ""), cell("th", t("cardPoints")), cell("th", t("thisRound")), cell("th", t("total")))),
    el("tbody", "", ...PLAYERS.map((who) => el("tr", who === winner ? "winner" : "",
      face(who, s), cell("td", points[who]), cell("td", signed(delta[who])), cell("td", minus(s.scores[who]))))));
  const lines = bill(items, s), early = kind === "half" && s.hands.some((hand) => hand.length); // vorzeitig mit der Hälfte aufgehört
  return ask({
    title: t(winner ? "roundTheirs" : "roundYou", nameOf(winner, s)),
    body: [
      el("p", "", t(early ? "end.early" : `end.${kind}`, winner, nameOf(winner, s))),
      table, // vor den Kombinationen, damit sie quer am Handy ohne Scrollen zu sehen ist
      ...(yaku.length && kind !== "cards" ? [yakuList("hachihachi", yaku)] : []),
      ...(lines.length ? [el("h3", "", t("billTitle", s.factor)), el("dl", "facts", ...lines)] : []),
    ],
    buttons: [{ label: s.lesson || s.trial ? t("quizNext") : s.round === s.rounds ? t("toResult") : t("nextRound", s.round + 1, s.rounds), className: "primary" }],
  });
}

export const askResume = (s) => askToResume(t("resumeTextThree", s.round, s.rounds, ...s.scores.map(minus), nameOf(1, s), nameOf(2, s)));

// ---------- Übersicht der Kombinationen ----------
const RIBBONS = DECK.map((c, i) => i).filter((i) => DECK[i].type === "tanzaku" && DECK[i].month !== 10);
export function showCombos(s, taken) {
  const value = VALUES[s.rules.values];
  const holder = (c) => taken.findIndex((cards) => cards.includes(c));
  const state = (c) => ["free", "mine", "theirs", "theirs"][holder(c) + 1];
  const sets = [
    ["fourBrights", SETS.fourBrights], ["sevenRibbons", RIBBONS], ["poetry", SETS.poetry], ["blues", SETS.blues],
    ...(s.rules.boarDeer ? [["boarDeer", SETS.boarDeer]] : []),
  ].map(([id, cards]) => el("li", "",
    el("strong", "", name(id)), el("span", "points", t("points", value[id])), el("div", "minis", ...cards.map((c) => mini(c, state(c))))));
  const count = (title, points, of) => el("li", "", el("strong", "", title), el("span", "points", points), el("dl", "facts", ...PLAYERS.map((who) => row(nameOf(who, s), of(taken[who])))));
  showOverview([
    count(t("cardPoints"), "", (cards) => cardPoints(cards)),
    ...sets,
    count(name("sixteenKasu"), t("points", value.sixteenKasu), (cards) => t("countOf", kasuOf(cards).length, 16)),
  ]);
}
