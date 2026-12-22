// Spielregeln zum Lesen. Die Texte stehen in index.html; gezeigt wird, was eingestellt ist.
import { cardById, cardLabel } from "./cards.js";
import { renderFace } from "./designs.js";
import { currentPreset, currentRounds, currentRules } from "./koikoi-rules.js";
import { setupPages, setupSheet } from "./sheet.js";
import { openViewer } from "./viewer.js";

const dialog = document.getElementById("rulesDialog");

// data-rule="a !b": nur sichtbar, wenn Regel a gilt und Regel b nicht
function applyRules() {
  const rules = currentRules();
  for (const node of dialog.querySelectorAll("[data-rule]")) {
    node.hidden = !node.dataset.rule.split(" ").every((r) => (r[0] === "!" ? !rules[r.slice(1)] : rules[r]));
  }
  dialog.querySelector("#rulesPreset").textContent = `${currentPreset().name}, ${currentRounds()} Runden`;
  dialog.querySelector("#rulesRounds").textContent = { 3: "drei", 6: "sechs", 12: "zwölf" }[currentRounds()];
}

// data-cards="id id …": Beispielkarten im gewählten Design, antippen zeigt sie groß
function drawCards() {
  for (const box of dialog.querySelectorAll("[data-cards]")) {
    const cards = box.dataset.cards.split(" ").map(cardById);
    box.replaceChildren(...cards.map((card, index) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mini";
      b.setAttribute("aria-label", `${cardLabel(card)}, groß ansehen`);
      b.append(renderFace(card));
      b.addEventListener("click", () => openViewer(cards, { index }));
      return b;
    }));
  }
}

export function setupRules() {
  const go = setupPages(dialog, (id) => {
    if (!id) return;
    applyRules();
    drawCards();
  });
  setupSheet(dialog, [document.getElementById("rulesBtn")], () => go(""));
}
