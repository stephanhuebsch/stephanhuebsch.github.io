// Vor einer neuen Partie: gegen wen? Zu jedem Gegner stehen seine Art und wie oft man schon gegen ihn gewonnen hat. Bei einem
// Gegner gilt der erste Tipp. Bei mehreren stehen unten die Plätze: Wen man antippt, der kommt auf den
// markierten; ein anderer Platz ist erst markiert, wenn man ihn selbst antippt.
import { icon } from "./designs.js";
import { el } from "./dialogs.js";
import { t } from "./i18n.js";
import { FIGURES, LEVELS, factorOf, opponentOf } from "./opponents.js";
import { portrait } from "./portrait.js";
import { closeSheet, openSheet, setupSheet } from "./sheet.js";
import { play } from "./sound.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const ARTICLE = /^(Der|Die|Das|The) /; // auf den Plätzen ist es eng
let answer = null; // wartet auf die Wahl

const button = (className, onClick, ...content) => {
  const b = el("button", className, ...content);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
};

// last: die zuletzt gewählten. Liefert die ids der gewählten, null: nichts davon
export function pickOpponents(game, last) {
  const dialog = $("opponentDialog"), stats = store.gameStats(game), wins = (id) => stats[`won.${id}`] || 0;
  const all = [...LEVELS, ...FIGURES], several = last.length > 1, seats = [...last];
  let next = 0; // der markierte Platz
  const done = (foes) => { answer?.(foes); answer = null; closeSheet(dialog); };

  function choose(id) {
    if (!several) return done([id]);
    // Jede Figur gibt es nur einmal: Sitzt sie schon auf dem anderen Platz, tauschen die beiden
    const other = seats.indexOf(id);
    if (FIGURES.includes(id) && other >= 0) seats[other] = seats[next];
    seats[next] = id;
    play("wahl");
    renderSeats();
  }
  function renderSeats() {
    $("opponentSeats").replaceChildren(
      ...seats.map((id, i) => {
        const b = button("seat", () => { next = i; renderSeats(); $("opponentSeats").children[i].focus(); }, portrait(id), el("span", "", t(`level.${id}`).replace(ARTICLE, "")));
        b.setAttribute("aria-pressed", String(i === next));
        b.setAttribute("aria-label", t("seat", i + 1, t(`level.${id}`)));
        return b;
      }),
      button("btn primary", () => done(seats), el("span", "", t("startMatch"), el("small", "", t("opponentCoins", factorOf(seats))))));
    for (const b of $("opponents").querySelectorAll(".opponent")) b.classList.toggle("chosen", seats.includes(b.dataset.id));
  }
  const item = (id) => {
    const won = wins(id), played = stats[`played.${id}`] || 0;
    const b = button(`opponent${won ? " done" : ""}`, () => choose(id), portrait(id), el("span", "",
      el("strong", "", t(`level.${id}`)),
      el("span", "note", t(`level.${id}.note`)),
      el("span", "state", el("span", "", ...(won ? [icon("check")] : []), t("opponentWins", won, played)), el("span", "", t("opponentCoins", opponentOf(id).factor)))));
    b.dataset.id = id;
    return b;
  };
  const section = (title, ids) => el("section", "", el("h3", "", t(title)), ...ids.map(item));

  answer?.(null);
  $("opponentTitle").textContent = t("chooseOpponents", last.length);
  $("opponents").replaceChildren(
    el("p", "hint", `${t("opponentsBeaten", all.filter(wins).length, all.length)}${several ? ` ${t("seatsNote")}` : ""}`),
    section("opponentLevels", LEVELS), section("opponentFigures", FIGURES));
  $("opponentSeats").hidden = !several;
  if (several) renderSeats();
  return new Promise((resolve) => {
    answer = resolve;
    openSheet(dialog);
    $("opponents").scrollTop = 0;
    const before = several ? $("opponentSeats").lastChild : dialog.querySelector(`[data-id="${last[0]}"]`);
    before.focus({ preventScroll: true });
    if (!several) before.scrollIntoView({ block: "nearest" });
  });
}

export function setupOpponentPicker() {
  setupSheet($("opponentDialog"), []);
  $("opponentDialog").addEventListener("close", () => { answer?.(null); answer = null; });
}
