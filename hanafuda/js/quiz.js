// Quiz in der Großansicht: zu einer zufälligen Karte den Monat und den Wert antippen, in beliebiger Reihenfolge. Mit dem
// zweiten Tipp wird ausgewertet. Jede Karte kommt einmal dran, eine falsch zugeordnete nach ein paar anderen noch einmal.
// Die Karte selbst zeigt js/viewer.js, hier entsteht alles darunter.
import { MONTHS, TYPES, kindLabel, monthName, plantName, shuffled, typeName } from "./cards.js";
import { DESIGNS, currentDesign, designOf, icon, renderFace } from "./designs.js";
import { t } from "./i18n.js";
import { play } from "./sound.js";
import * as store from "./store.js";

const LATER = 5; // so viele andere Karten kommen dran, bis eine falsch zugeordnete wiederkommt
const PAUSE = 1900; // Millisekunden, die eine richtige Antwort stehen bleibt
const KINDS = Object.keys(TYPES);
const CLASSIC = DESIGNS[0]; // zum Vergleich neben der Antwort

const el = (tag, className, ...content) => {
  const e = document.createElement(tag);
  e.className = className;
  e.append(...content);
  return e;
};
const button = (className, onClick, ...content) => {
  const b = el("button", className, ...content);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
};
const kanji = (text) => {
  const k = el("span", "quiz-kanji", text);
  k.lang = "ja";
  k.setAttribute("aria-hidden", "true");
  return k;
};

let round = null; // { design, pile, all, done, row, missed }; bleibt bis zum Neuladen, damit man zwischendurch nachsehen kann

// box: Tafel mit den Stempeln · count: Zeile für den Stand · show(card) zeigt eine Karte · idle(): Niemand sieht sich
// die Karte gerade genauer an, es darf von selbst weitergehen. Liefert stop()
export function startQuiz({ box, count, cards, show, idle }) {
  let card = null, pick = {}, timer = 0;

  const stamps = (key, values, content) => values.map((value) => {
    const b = button("segment", () => choose(key, value), ...content(value));
    b.value = value;
    b.setAttribute("aria-pressed", "false");
    return b;
  });
  const pen = document.createElement("canvas").getContext("2d"); // misst die Namen der Pflanzen, s. --long in style.css
  pen.font = `450 100px ${getComputedStyle(box).fontFamily}`;
  const plants = MONTHS.map((_, month) => cards.find((c) => c.month === month));
  const months = stamps("month", MONTHS.map((_, i) => i), (i) => {
    const name = plantName(plants[i]).replace("Chrysan", "Chrysan\u00ad"), small = el("small", "", name);
    small.style.setProperty("--long", Math.max(...name.split(/[ \u00ad]/).map((part) => pen.measureText(part).width)) / 100);
    return [t("monthsShort")[i], small];
  });
  const types = stamps("type", KINDS, (type) => [kanji(TYPES[type].kanji), el("small", "", typeName({ type }))]);
  months.forEach((b, i) => b.setAttribute("aria-label", t("pair", monthName(plants[i]), plantName(plants[i]))));
  const group = (className, label, list) => {
    const g = el("div", className, ...list);
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", label);
    return g;
  };
  const foot = el("div", "quiz-foot");
  foot.setAttribute("role", "status");
  box.replaceChildren(el("div", "quiz-plate", group("quiz-months", t("quizMonth"), months), group("quiz-types", t("quizType"), types)), foot);

  const hint = (text) => foot.replaceChildren(el("p", "quiz-hint", text));

  function tally() {
    count.replaceChildren(t("countOf", round.done, round.all), ...(round.row > 1 ? [el("span", "", ` · ${t("quizRow", round.row)}`)] : []));
  }

  function next() {
    clearTimeout(timer);
    if (!round?.pile.length || round.design !== currentDesign().id) {
      round = { design: currentDesign().id, pile: shuffled(cards), all: cards.length, done: 0, row: 0, missed: new Set() };
    }
    const typing = foot.contains(document.activeElement);
    card = round.pile[0];
    pick = {};
    for (const b of [...months, ...types]) {
      b.disabled = false;
      b.setAttribute("aria-pressed", "false");
      b.classList.remove("right", "wrong");
    }
    tally();
    hint(t("quizAsk"));
    if (typing) months[0].focus({ preventScroll: true });
    show(card);
  }

  function choose(key, value) {
    if ("month" in pick && "type" in pick) return;
    pick[key] = value;
    for (const b of key === "month" ? months : types) b.setAttribute("aria-pressed", String(b.value === String(value)));
    if (!("type" in pick)) hint(t("quizAskType"));
    else if (!("month" in pick)) hint(t("quizAskMonth"));
    else judge();
  }

  function judge() {
    const right = pick.month === card.month && pick.type === card.type;
    round.pile.shift();
    if (right) { round.done++; round.row++; } else { round.row = 0; round.missed.add(card); round.pile.splice(LATER, 0, card); }
    tally();
    for (const [list, key] of [[months, "month"], [types, "type"]]) {
      for (const b of list) {
        b.classList.toggle("right", b.value === String(card[key]));
        b.classList.toggle("wrong", b.value === String(pick[key]) && pick[key] !== card[key]);
        b.setAttribute("aria-pressed", "false");
        b.disabled = true;
      }
    }
    play(right ? "nehmen" : "gehtnicht");
    const end = !round.pile.length;
    if (round.row >= 10) store.reach("quiz10");
    if (end) store.reach("quiz48");
    const mark = icon(right ? "check" : "x", `quiz-mark ${right ? "right" : "wrong"}`);
    const sign = el("span", "quiz-sign", ...(designOf(card) === CLASSIC ? [] : [renderFace(card, CLASSIC)]), mark);
    const text = el("p", "quiz-text", el("span", "unseen", `${t(right ? "quizRight" : "quizWrong")}: `), ...(end
      ? [el("strong", "", t("quizDone", round.all)), el("small", "", t("quizFirstTry", round.all - round.missed.size))]
      : [el("strong", "", t("pair", monthName(card), plantName(card))), el("small", "", kindLabel(card))]));
    const go = button("btn primary", next, t(end ? "quizAgain" : "quizNext"));
    foot.replaceChildren(sign, text, go);
    go.focus({ preventScroll: true }); // die Stempel sind jetzt gesperrt und verlören ihn
    if (right && !end) timer = setTimeout(() => { if (idle()) next(); }, PAUSE);
  }

  next();
  return () => clearTimeout(timer);
}
