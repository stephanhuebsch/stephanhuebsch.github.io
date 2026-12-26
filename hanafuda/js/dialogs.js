// Die Fenster im Spiel, für alle Spiele gleich: Fragen mit Knöpfen, Kombinationen mit ihren Karten, die Übersicht.
import { DECK, cardLabel } from "./cards.js";
import { renderFace } from "./designs.js";
import { t } from "./i18n.js";
import { closeSheet, openSheet, setupSheet } from "./sheet.js";

const $ = (id) => document.getElementById(id);
export const el = (tag, className, ...content) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...content);
  return e;
};

// Die Namen der Kombinationen stehen in den Spielregeln (index.html, übersetzt über data-t)
export const yakuName = (game, id) => document.querySelector(`[data-game=${game}] .yaku strong[data-t="${id}"]`).textContent;

export const mini = (c, state = "") => {
  const box = el("span", `mini ${state}`, renderFace(DECK[c]));
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", state ? t(`card.${state}`, cardLabel(DECK[c])) : cardLabel(DECK[c]));
  return box;
};

// Frage mit Knöpfen, liefert den value des gedrückten. Ohne modal bleibt der Tisch dahinter benutzbar, und
// „Tisch ansehen“ schiebt die Frage beiseite. Mit modal schließt sie auch ein Klick daneben oder Escape, das liefert null
// note: ein kleineres Fenster am Rand, das der erste Knopf oder ein Druck irgendwo daneben schließt
let dismiss = null, beside = new AbortController();
export function ask({ title, body, buttons, modal = false, note = false, sound = modal ? "auf" : null }) { // im Spiel klingt sonst schon der Anlass
  const dialog = $("gameDialog");
  dialog.classList.remove("peek");
  dialog.classList.toggle("note", note);
  beside.abort();
  beside = new AbortController();
  $("gameTitle").textContent = title;
  $("gameBody").replaceChildren(...body);
  $("peekBtn").hidden = modal || note;
  $("peekBtn").textContent = t("showTable");
  return new Promise((answer) => {
    const close = (value) => { beside.abort(); closeSheet(dialog); answer(value); };
    dismiss = modal ? () => close(null) : note ? () => close(buttons[0].value) : null;
    if (note) document.addEventListener("pointerdown", (e) => { if (!dialog.contains(e.target)) dismiss?.(); }, { capture: true, signal: beside.signal });
    $("gameButtons").replaceChildren(...buttons.map(({ label, note, value, className = "", key }) => {
      const b = el("button", `btn ${className}`, el("span", "", label, ...(note ? [el("small", "", note)] : [])));
      b.type = "button";
      if (key) b.dataset.key = key; // Tastenkürzel, s. js/keys.js
      b.addEventListener("click", () => close(value), { once: true });
      return b;
    }));
    openSheet(dialog, { modal, sound });
    $("gameButtons").firstChild.focus({ preventScroll: true });
    $("gameBody").scrollTop = 0;
  });
}

export const row = (name, value, className = "") => el("div", className, el("dt", "", name), el("dd", "", value));

// yaku: [{ id, points, extra, cards }]; mit extra steht da „1+1 Punkte“: der Grundwert und was zusätzliche Karten bringen
export const yakuList = (game, yaku) => el("ul", "scored", ...yaku.map((y) => el("li", "",
  el("strong", "", yakuName(game, y.id)), el("span", "points", t("points", y.extra ? `${y.points - y.extra}+${y.extra}` : y.points)), el("div", "minis", ...y.cards.map((c) => mini(c))))));

// text: wie die unterbrochene Partie steht. "resume": weiterspielen, "new": neue Partie, "abort": verwerfen, null: nichts davon
export const askToResume = (text) => ask({
  modal: true,
  title: t("resumeTitle"),
  body: [el("p", "", text)],
  buttons: [
    { label: t("resume"), value: "resume", className: "primary" },
    { label: t("newMatch"), value: "new" },
    { label: t("abortMatch"), value: "abort", className: "red" },
  ],
});

// Übersicht der Kombinationen; items sind <li>
export function showOverview(items) {
  $("combos").replaceChildren(...items);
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
