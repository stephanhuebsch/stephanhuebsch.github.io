// Auswahlseite für den Schriftzug 花札 (schriftzug.html). Die Bilder in lettering/ haben alle den
// unveränderten Umriss der Schrift Yuji Syuku, nur Farbe, Muster und Beiwerk wechseln.
import { setupBackgroundPicker, setupChooser } from "./auswahl.js";
import { DECK } from "./cards.js";
import { startHomeHand } from "./home-hand.js";

const DESIGNS = [
  { name: "Bisher" },
  { id: "trocken", name: "Trockener Pinsel" },
  { id: "lasur", name: "Lasur" },
  { id: "rote-schwuenge", name: "Rote Schwünge" },
  { id: "zinnober", name: "Zinnoberstrich" },
  { id: "blattgold", name: "Blattgold" },
  { id: "lack", name: "Lack mit Goldrand" },
  { id: "kirschblueten", name: "Kirschblüten" },
  { id: "wellen", name: "Wellen" },
  { id: "mond", name: "Mond und Hügel" },
  { id: "siegel", name: "Spritzer und Siegel" },
  { id: "titel", name: "4 und 10 zusammen" },
];
const names = DESIGNS.map(({ name }, i) => (i ? `${i}. ${name}` : name));

const $ = (id) => document.getElementById(id);
let hand = null;
let background = "";

function lettering({ id }) {
  if (!id) return "花札";
  const img = new Image();
  img.src = new URL(`../lettering/${id}.svg`, import.meta.url);
  img.alt = "";
  img.className = `logo logo-${id}`;
  img.draggable = false;
  return img;
}

$("tiles").append(...DESIGNS.map((design, i) => {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "tile";
  const stage = document.createElement("span"), title = document.createElement("span"), name = document.createElement("span");
  stage.className = "tile-frame stage";
  title.className = "lettering";
  title.lang = "ja";
  title.setAttribute("aria-hidden", "true");
  title.append(lettering(design));
  stage.append(title);
  name.className = "tile-name";
  name.textContent = names[i];
  tile.append(stage, name);
  tile.addEventListener("click", () => chooser.open(i));
  return tile;
}));

function show(at) {
  if (at) {
    $("title").replaceChildren(lettering(DESIGNS[at.index]));
    document.documentElement.dataset.bg = $("bar").dataset.bg = background;
  } else delete document.documentElement.dataset.bg;
  document.querySelector('meta[name="theme-color"]').content = at ? getComputedStyle($("bar")).backgroundColor : "#241f1b";
  if (at && !hand) hand = startHomeHand($("homeHand"), DECK.filter((c) => c.type === "hikari"), () => {});
  if (!at) { hand?.destroy(); hand = null; }
}

let chooser = null;
const nextBackground = setupBackgroundPicker($("bgPicker"), (id) => {
  background = id;
  document.querySelectorAll(".stage").forEach((s) => { s.dataset.bg = id; });
  if (chooser) show(chooser.read());
});
$("bgBtn").addEventListener("click", nextBackground);
chooser = setupChooser({ names, first: 0, show });
