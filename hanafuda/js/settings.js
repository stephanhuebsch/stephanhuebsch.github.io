// Einstellungen: Designs und Hintergründe wählen, Fortschritt, Version.
import { cardById } from "./cards.js";
import { BACKGROUNDS, DESIGNS, applyBackground, currentBackground, currentDesign, icon, isUnlocked, renderFace } from "./designs.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const PREVIEW = ["01-hikari", "08-hikari", "07-tanzaku"].map(cardById);

const wins = (n) => (n === 1 ? "1 Sieg" : `${n} Siege`);

function choice(item, active, preview, onPick) {
  const open = isUnlocked(item);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "choice";
  b.disabled = !open;
  b.setAttribute("aria-pressed", String(active));
  const name = document.createElement("span");
  name.className = "choice-name";
  name.append(open ? item.name : icon("lock"), open ? "" : item.name);
  const note = document.createElement("span");
  note.className = "choice-note";
  if (open) { if (active) note.append(icon("check"), "Ausgewählt"); }
  else note.textContent = `Noch ${wins(item.wins - store.totals().won)}`;
  b.append(preview, name, note);
  b.addEventListener("click", () => {
    const { parentElement } = b;
    const index = [...parentElement.children].indexOf(b);
    onPick(item);
    parentElement.children[index].focus();
  });
  return b;
}

export function setupSettings({ version, onDesign }) {
  const dialog = $("settingsDialog");

  function render() {
    $("designs").replaceChildren(...DESIGNS.map((d) => {
      const cards = document.createElement("span");
      cards.className = "choice-cards";
      cards.append(...PREVIEW.map((c) => renderFace(c, d)));
      return choice(d, d.id === currentDesign().id, cards, (x) => { store.set("design", x.id); render(); onDesign(); });
    }));
    $("backgrounds").replaceChildren(...BACKGROUNDS.map((g) => {
      const swatch = document.createElement("span");
      swatch.className = "choice-swatch";
      swatch.dataset.bg = g.id;
      return choice(g, g.id === currentBackground().id, swatch, (x) => { store.set("background", x.id); render(); applyBackground(); });
    }));
    const t = store.totals();
    $("progress").textContent = t.played ? `${wins(t.won)} in ${t.played === 1 ? "einem Spiel" : `${t.played} Spielen`}` : "Noch kein Spiel beendet. Mit Siegen schaltest du Karten und Hintergründe frei.";
    $("resetBtn").hidden = !t.played;
    $("resetConfirm").hidden = true;
  }

  $("version").textContent = `Version ${version}`;
  $("settingsBtn").addEventListener("click", () => { render(); dialog.showModal(); dialog.querySelector(".sheet-body").scrollTop = 0; });
  $("resetBtn").addEventListener("click", () => { $("resetBtn").hidden = true; $("resetConfirm").hidden = false; $("resetNo").focus(); });
  $("resetNo").addEventListener("click", () => { render(); $("resetBtn").focus(); });
  $("resetYes").addEventListener("click", () => { store.resetProgress(); applyBackground(); onDesign(); render(); });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) dialog.close();
  });
}
