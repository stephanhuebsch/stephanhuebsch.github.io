// Spielregeln: erst das Spiel wählen, dann lesen. Die Texte stehen in index.html (#rules-<id>).
import { cardById, cardLabel } from "./cards.js";
import { renderFace } from "./designs.js";
import { setupSheet } from "./sheet.js";
import { openViewer } from "./viewer.js";

const GAMES = [{ id: "koi-koi", name: "Koi-Koi" }];

const $ = (id) => document.getElementById(id);

function show(game) {
  $("rulesTitle").textContent = game ? game.name : "Spielregeln";
  $("rulesBack").hidden = !game;
  $("rulesGames").hidden = !!game;
  for (const g of GAMES) $(`rules-${g.id}`).hidden = g !== game;
  $("rulesDialog").querySelector(".sheet-body").scrollTop = 0;
  if (game) drawCards($(`rules-${game.id}`));
}

// data-cards="id id …": Beispielkarten im gewählten Design, antippen zeigt sie groß
function drawCards(root) {
  for (const box of root.querySelectorAll("[data-cards]")) {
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
  setupSheet($("rulesDialog"), [$("rulesBtn")], () => show(null));
  $("rulesGames").replaceChildren(...GAMES.map((game) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn";
    b.textContent = game.name;
    b.addEventListener("click", () => { show(game); $("rulesBack").focus(); });
    return b;
  }));
  $("rulesBack").addEventListener("click", () => { show(null); $("rulesGames").firstChild.focus(); });
}
