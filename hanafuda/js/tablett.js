// Auswahlseite für die Tabletts auf der Spielmatte (tablett.html): Übersicht und Vorschau in voller Größe,
// auf der Startseite und mit dem Testspiel.
import { setupChooser } from "./auswahl.js";
import { DECK } from "./cards.js";
import { renderFace } from "./designs.js";
import { startProbe } from "./game-probe.js";
import { startHomeHand } from "./home-hand.js";

const LIGHTS = DECK.filter((c) => c.type === "hikari");
const TRAYS = [
  { id: "", name: "Bisher", text: "Ohne Tablett" },
  { id: "schwarz", name: "Schwarzer Lack", text: "Roter Rand, rötliche Raku-Schale, Teebesen und Dango" },
  { id: "hell", name: "Helles Holz", text: "Eckig, weiß-graue Schale, Teebesen und Teelöffel" },
  { id: "rot", name: "Roter Lack", text: "Achteckig, schwarze Raku-Schale, Dango und Blütenkonfekt" },
  { id: "bambus", name: "Bambusgeflecht", text: "Blassgrüne Schale, Ahornblatt und Teebesen" },
  { id: "pflaume", name: "Pflaumenblüte", text: "Schwarz mit Goldzweig, weiße Schale mit Goldrissen" },
  { id: "nuss", name: "Nussholz", text: "Gerillter Rand, Oribe-Schale, Blütenkonfekt und Teelöffel" },
];
const names = TRAYS.map(({ name }, i) => `${i}. ${name}`);

const $ = (id) => document.getElementById(id);
const span = (className, text = "") => Object.assign(document.createElement("span"), { className, textContent: text });
const root = document.documentElement;
let stop = null; // beendet die laufende Szene
let scene = ""; // "start" oder "spiel"

function lay(node, id) {
  node.dataset.bg = "spielmatte";
  if (id) node.dataset.tray = id;
  else delete node.dataset.tray;
}

$("tiles").append(...TRAYS.map(({ id, text }, i) => {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "tile";
  const frame = span("tile-frame"), screen = span("mini-screen"), title = span("mini-title", "花札");
  lay(screen, id);
  title.lang = "ja";
  frame.setAttribute("aria-hidden", "true");
  screen.append(title, ...LIGHTS.map((card, k) => {
    const box = span("mini-card");
    box.style.setProperty("--i", k - 2);
    box.append(renderFace(card));
    return box;
  }));
  frame.append(screen);
  tile.append(frame, span("tile-name", names[i]), span("tile-text", text));
  tile.addEventListener("click", () => chooser.open(i));
  return tile;
}));
new ResizeObserver(() => {
  const width = $("tiles").querySelector(".tile-frame").clientWidth;
  if (width) $("tiles").style.setProperty("--scale", width / 375);
}).observe($("tiles"));

function startGame() {
  stop?.();
  stop = startProbe($("table"), { onStatus() {}, onCard() {}, onLook() {}, onWin: startGame }).destroy;
}

function show(at) {
  const view = at?.view || "";
  if (at) lay(root, TRAYS[at.index].id);
  else { delete root.dataset.bg; delete root.dataset.tray; }
  $("home").hidden = view !== "start";
  $("table").hidden = view !== "spiel";
  if (view === scene) return; // beim Blättern läuft die Szene weiter
  scene = view;
  stop?.();
  stop = null;
  if (view === "spiel") startGame();
  else if (view === "start") stop = startHomeHand($("homeHand"), LIGHTS, () => {}).destroy;
}

const chooser = setupChooser({ names, first: 0, show });
$("playBtn").addEventListener("click", () => chooser.open(chooser.read().index, "spiel"));
