// Fragen und Ergebnisse von Koi-Koi: Koi-Koi oder aufhören, Rundenende, Fortsetzen; dazu die Übersicht der
// Kombinationen, die sich mit einem Tipp auf die Punktetafeln öffnet.
import { DECK, cardLabel } from "./cards.js";
import { renderFace } from "./designs.js";
import { t } from "./i18n.js";
import { sum } from "./capture.js";
import { worth, yakuOf } from "./koikoi-engine.js";
import { closeSheet, openSheet, setupSheet } from "./sheet.js";

const $ = (id) => document.getElementById(id);
const el = (tag, className, ...content) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...content);
  return e;
};

// Die Namen stehen in den Spielregeln (index.html, übersetzt über data-t)
export const yakuName = (id) => document.querySelector(`[data-game=koikoi] .yaku strong[data-t="${id}"]`).textContent;

const mini = (c, state = "") => {
  const box = el("span", `mini ${state}`, renderFace(DECK[c]));
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", state ? t(`card.${state}`, cardLabel(DECK[c])) : cardLabel(DECK[c]));
  return box;
};

// Frage mit Knöpfen, liefert den value des gedrückten. Ohne modal bleibt der Tisch dahinter benutzbar, und
// „Tisch ansehen“ schiebt die Frage beiseite. Mit modal schließt sie auch ein Klick daneben oder Escape, das liefert null
let dismiss = null;
function ask({ title, body, buttons, modal = false }) {
  const dialog = $("gameDialog");
  dialog.classList.remove("peek");
  $("gameTitle").textContent = title;
  $("gameBody").replaceChildren(...body);
  $("peekBtn").hidden = modal;
  $("peekBtn").textContent = t("showTable");
  return new Promise((answer) => {
    dismiss = modal ? () => { closeSheet(dialog); answer(null); } : null;
    $("gameButtons").replaceChildren(...buttons.map(({ label, note, value, className = "" }) => {
      const b = el("button", `btn ${className}`, el("span", "", label, ...(note ? [el("small", "", note)] : [])));
      b.type = "button";
      b.addEventListener("click", () => { closeSheet(dialog); answer(value); }, { once: true });
      return b;
    }));
    openSheet(dialog, { modal, sound: modal ? "auf" : null }); // im Spiel klingt schon der Anlass
    $("gameButtons").firstChild.focus({ preventScroll: true });
    $("gameBody").scrollTop = 0;
  });
}

const row = (name, value, className = "") => el("div", className, el("dt", "", name), el("dd", "", value));

function yakuList(yaku) {
  return el("ul", "scored", ...yaku.map((y) => el("li", "",
    el("strong", "", yakuName(y.id)), el("span", "points", t("points", y.points)), el("div", "minis", ...y.cards.map((c) => mini(c))))));
}

// Von den Punkten der Kombinationen zum Ergebnis; ohne Verdopplung genügt eine Zeile
function calculation({ points, seven, koi, total }, label) {
  const rows = [];
  if (seven || koi) rows.push(row(t("together"), t("points", points)));
  if (seven) rows.push(row(t("rule.double7.name"), "× 2"));
  if (koi) rows.push(row(t("rule.doubleKoi.name"), "× 2"));
  return el("dl", "facts", ...rows, row(label, t("points", total), "total"));
}

export function askKoi(s) {
  const yaku = yakuOf(s.taken[0], s.rules), now = worth(sum(yaku), s.rules, s.koi[1] > 0);
  return ask({
    title: t("koiTitle"),
    body: [yakuList(yaku), calculation(now, t("ifStop")), el("p", "hint", t(s.rules.doubleKoi ? "koiRiskDouble" : "koiRisk", s.hands[0].length))],
    buttons: [
      { label: t("stop"), note: t("points", now.total), value: false, className: "primary" },
      { label: "Koi-Koi", note: t("goOn"), value: true, className: "red" },
    ],
  });
}

export function showRound(s) {
  const { winner, draw, instant, yaku, total } = s.result;
  const body = [];
  if (instant) body.push(el("p", "", t(`instant.${instant}`)), el("div", "minis hand", ...s.hands[winner].map((c) => mini(c))));
  else if (draw) body.push(el("p", "", t(winner === null ? "noneStopped" : winner ? "dealerPointThem" : "dealerPointYou")));
  else body.push(yakuList(yaku));
  if (!draw) body.push(calculation(instant ? { total } : s.result, t("result")));
  body.push(el("p", "standing", el("span", "", t("you")), el("strong", "", `${s.scores[0]} : ${s.scores[1]}`), el("span", "", t("opponent"))));
  return ask({
    title: t(draw ? "roundNone" : winner ? "roundThem" : "roundYou"),
    body,
    buttons: [{ label: s.round === s.rounds ? t("toResult") : t("nextRound", s.round + 1, s.rounds), className: "primary" }],
  });
}

// "resume": weiterspielen, "new": neue Partie, "abort": Partie verwerfen, null: nichts davon
export const askResume = (s) => ask({
  modal: true,
  title: t("resumeTitle"),
  body: [el("p", "", t("resumeText", s.round, s.rounds, s.scores[0], s.scores[1]))],
  buttons: [
    { label: t("resume"), value: "resume", className: "primary" },
    { label: t("newMatch"), value: "new" },
    { label: t("abortMatch"), value: "abort", className: "red" },
  ],
});

// ---------- Übersicht der Kombinationen ----------
const id = (name) => DECK.findIndex((c) => c.id === name);
const SETS = [
  ["brights", ["01-hikari", "03-hikari", "08-hikari", "12-hikari", "11-hikari"]],
  ["flowerViewing", ["03-hikari", "09-tane"]],
  ["moonViewing", ["08-hikari", "09-tane"]],
  ["boarDeer", ["07-tane", "10-tane", "06-tane"]],
  ["poetry", ["01-tanzaku", "02-tanzaku", "03-tanzaku"]],
  ["blues", ["06-tanzaku", "09-tanzaku", "10-tanzaku"]],
].map(([name, cards]) => [name, cards.map(id)]);
const COUNTS = [
  ["fiveTane", 5, (c) => DECK[c].type === "tane"],
  ["fiveRibbons", 5, (c) => DECK[c].type === "tanzaku"],
  ["tenKasu", 10, (c) => DECK[c].type === "kasu" || c === id("09-tane")],
];

export function showCombos(s, taken) {
  const sets = SETS.filter(([name]) => s.rules.sake || !name.endsWith("Viewing")).map(([name, cards]) => el("li", "",
    el("strong", "", name === "brights" ? t("brights") : yakuName(name)),
    el("span", "points", name === "brights" ? "" : t("points", 5)),
    ...(name === "brights" ? [el("p", "", t("brightsNote"))] : []),
    el("div", "minis", ...cards.map((c) => mini(c, taken[0].includes(c) ? "mine" : taken[1].includes(c) ? "theirs" : "free")))));
  const counts = COUNTS.map(([name, goal, fits]) => el("li", "",
    el("strong", "", yakuName(name)), el("span", "points", t("points", 1)),
    el("dl", "facts", ...["you", "opponent"].map((who, i) => row(t(who), t("countOf", taken[i].filter(fits).length, goal))))));
  $("combos").replaceChildren(...sets, ...counts);
  openSheet($("combosDialog"));
  $("combosDialog").querySelector(".sheet-body").scrollTop = 0;
}

export function setupGameDialogs() {
  const dialog = $("gameDialog");
  setupSheet($("combosDialog"), []);
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dismiss?.(); });
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); dismiss?.(); });
  $("peekBtn").addEventListener("click", () => {
    const away = dialog.classList.toggle("peek");
    $("peekBtn").textContent = t(away ? "backToQuestion" : "showTable");
  });
}
