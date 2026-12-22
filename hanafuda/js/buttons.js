// Auswahlseite für Button-Designs (buttons.html). Aussehen in buttons.css unter .set-<id>
import { setupBackgroundPicker } from "./auswahl.js";

const SETS = [
  { id: "jetzt", name: "Wie jetzt" },
  { id: "karten", name: "1. Karten" },
  { id: "siegel", name: "2. Siegel" },
  { id: "pinsel", name: "3. Pinselstrich" },
  { id: "holz", name: "4. Holztafel" },
  { id: "lack", name: "5. Lack und Gold" },
  { id: "stoff", name: "6. Vorhang und Stoff" },
  { id: "schlicht", name: "7. Schlicht" },
  { id: "bild", name: "8. Bilder" },
];

const $ = (id) => document.getElementById(id);

$("sets").append(...SETS.map(({ id, name }) => {
  const set = $("setTemplate").content.firstElementChild.cloneNode(true);
  set.classList.add(`set-${id}`);
  set.querySelector("h2").textContent = name;
  return set;
}));

$("sets").addEventListener("click", (e) => {
  const seg = e.target.closest(".seg");
  if (seg) for (const b of seg.parentElement.children) b.setAttribute("aria-pressed", String(b === seg));
});
$("moreGames").addEventListener("change", (e) => {
  document.querySelectorAll(".hana, .hachi").forEach((b) => { b.hidden = !e.target.checked; });
});
setupBackgroundPicker($("bgPicker"), (id) => {
  document.querySelectorAll(".stage").forEach((s) => { s.dataset.bg = id; });
});
