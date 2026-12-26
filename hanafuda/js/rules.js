// Spielregeln zum Lesen. Die Texte stehen in index.html, übersetzt in js/lang/; gezeigt wird, was eingestellt ist.
import { cardById, cardLabel } from "./cards.js";
import { renderFace } from "./designs.js";
import { GAMES } from "./games.js";
import { currentLanguage, t } from "./i18n.js";
import { saveFile, setupPages, setupSheet } from "./sheet.js";
import { openViewer } from "./viewer.js";

const dialog = document.getElementById("rulesDialog");

// Je Spiel ein Artikel mit data-game. Darin füllt oder zeigt das Skript nach dessen Einstellungen:
// data-rule="a !b": nur sichtbar, wenn Regel a gilt und Regel b nicht; „a=x“ vergleicht mit einem Wert
// data-preset, data-rounds: Voreinstellung und Zahl der Runden · data-points="id": Punktwert (values in games.js)
function applyRules(article) {
  const game = GAMES.find((g) => g.id === article.dataset.game), rules = game.rules.rules(), values = game.values?.(rules);
  const holds = (r) => {
    if (r[0] === "!") return !holds(r.slice(1));
    const [id, value] = r.split("=");
    return value ? rules[id] === value : rules[id];
  };
  for (const node of article.querySelectorAll("[data-rule]")) node.hidden = !node.dataset.rule.split(" ").every(holds);
  for (const node of article.querySelectorAll("[data-points]")) node.textContent = t("points", values[node.dataset.points]);
  article.querySelector("[data-preset]").textContent = t("presetAndRounds", game.rules.preset().name, game.rules.rounds());
  article.querySelector("[data-rounds]").textContent = t("roundsWord")[game.rules.rounds()];
}

// data-cards="id id …": Beispielkarten im gewählten Design, antippen zeigt sie groß. Auch das Glossar (settings.js) nimmt sie
export function drawCards(article) {
  for (const box of article.querySelectorAll("[data-cards]")) {
    const cards = box.dataset.cards.split(" ").map(cardById);
    box.replaceChildren(...cards.map((card, index) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mini";
      b.setAttribute("aria-label", t("viewLarge", cardLabel(card)));
      b.append(renderFace(card));
      b.addEventListener("click", () => openViewer(cards, { index }));
      return b;
    }));
  }
}

// Das Regelblatt zum Ausdrucken, gemacht von tools/regelblatt/. Es wird erst geholt, wenn es jemand will
async function giveSheet(button) {
  const id = button.dataset.sheet, note = button.previousElementSibling;
  button.disabled = true;
  try {
    const res = await fetch(new URL(`regeln/${id}-${currentLanguage().id}.pdf`, document.baseURI));
    if (!res.ok) throw new Error(res.status);
    await saveFile(new File([await res.blob()], `${t("sheetFile", dialog.querySelector(`[data-goto="${id}"]`).textContent)}.pdf`, { type: "application/pdf" }));
    note.textContent = t("sheetNote");
  } catch (e) {
    if (e.name !== "AbortError") note.textContent = t("sheetFailed");
  }
  button.disabled = false;
}

export function setupRules() {
  for (const button of dialog.querySelectorAll("[data-sheet]")) button.addEventListener("click", () => giveSheet(button));
  const go = setupPages(dialog, (id) => {
    if (!id) return;
    const article = dialog.querySelector(`[data-page="${id}"]`);
    applyRules(article);
    drawCards(article);
  });
  // Die Einstellungen liegen über den Spielregeln, wenn sie von hier aus geöffnet wurden
  addEventListener("rules", () => {
    const article = dialog.querySelector("article:not([hidden])");
    if (dialog.open && article) applyRules(article);
  });
  // Neben jedem Spiel auf der Startseite ein Knopf, der gleich seine Regeln aufschlägt; zurück geht es zur Spielauswahl
  setupSheet(dialog, document.querySelectorAll("[data-rules]"), (button) => go(button.dataset.rules));
}
