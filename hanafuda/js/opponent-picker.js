// Vor einer neuen Partie: gegen wen? Zu jedem Gegner stehen seine Art und wie oft man schon gegen ihn gewonnen hat.
import { cardById } from "./cards.js";
import { icon, renderFace } from "./designs.js";
import { el } from "./dialogs.js";
import { t } from "./i18n.js";
import { CHARACTERS, LEVELS, opponentOf } from "./opponents.js";
import { openSheet, closeSheet, setupSheet } from "./sheet.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
let answer = null; // wartet auf die Wahl

// last: zuletzt gewählter Gegner. Liefert die id des gewählten, null: nichts davon
export function pickOpponent(game, last) {
  const dialog = $("opponentDialog"), stats = store.gameStats(game), wins = (id) => stats[`won.${id}`] || 0;
  const all = [...LEVELS, ...CHARACTERS];
  const item = (id) => {
    const o = opponentOf(id), won = wins(id), played = stats[`played.${id}`] || 0;
    const picture = el("span", "mini", renderFace(cardById(o.card)));
    picture.setAttribute("aria-hidden", "true");
    const b = el("button", `opponent${won ? " done" : ""}`, picture, el("span", "",
      el("strong", "", t(`level.${id}`)),
      el("span", "note", t(`level.${id}.note`)),
      el("span", "state", el("span", "", ...(won ? [icon("check")] : []), t("opponentWins", won, played)), el("span", "", t("opponentCoins", o.factor)))));
    b.type = "button";
    b.dataset.id = id;
    b.addEventListener("click", () => { answer?.(id); closeSheet(dialog); });
    return b;
  };
  const section = (title, ids) => el("section", "", el("h3", "", t(title)), ...ids.map(item));
  $("opponents").replaceChildren(
    el("p", "hint", t("opponentsBeaten", all.filter(wins).length, all.length)),
    section("opponentLevels", LEVELS), section("opponentCharacters", CHARACTERS));
  answer?.(null);
  return new Promise((done) => {
    answer = done;
    openSheet(dialog);
    dialog.querySelector(".sheet-body").scrollTop = 0;
    const before = dialog.querySelector(`[data-id="${last}"]`);
    before.focus({ preventScroll: true });
    before.scrollIntoView({ block: "nearest" });
  });
}

export function setupOpponentPicker() {
  setupSheet($("opponentDialog"), []);
  $("opponentDialog").addEventListener("close", () => { answer?.(null); answer = null; });
}
