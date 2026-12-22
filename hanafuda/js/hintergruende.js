// Auswahlseite für neue Hintergründe (hintergruende.html): Übersicht und Vorschau in voller Größe,
// auf der Startseite und mit dem Testspiel.
import { NEW_BACKGROUNDS, setupChooser } from "./auswahl.js";
import { DECK, shuffled } from "./cards.js";
import { renderFace } from "./designs.js";
import { startProbe } from "./game-probe.js";
import { startHomeHand } from "./home-hand.js";

const LIGHTS = DECK.filter((c) => c.type === "hikari");
const names = NEW_BACKGROUNDS.map(({ name }, i) => `${i + 1}. ${name}`);

const $ = (id) => document.getElementById(id);
const span = (className, text = "") => Object.assign(document.createElement("span"), { className, textContent: text });
let stop = null; // beendet die laufende Szene
let scene = ""; // "start" oder "spiel"

$("tiles").append(...NEW_BACKGROUNDS.map(({ id }, i) => {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "tile";
  const frame = span("tile-frame"), screen = span("mini-screen"), title = span("mini-title", "花札");
  screen.dataset.bg = id;
  title.lang = "ja";
  frame.setAttribute("aria-hidden", "true");
  screen.append(title, ...LIGHTS.map((card, k) => {
    const box = span("mini-card");
    box.style.setProperty("--i", k - 2);
    box.append(renderFace(card));
    return box;
  }));
  frame.append(screen);
  tile.append(frame, span("tile-name", names[i]));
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
  if (at) document.documentElement.dataset.bg = $("bar").dataset.bg = NEW_BACKGROUNDS[at.index].id;
  else delete document.documentElement.dataset.bg;
  document.querySelector('meta[name="theme-color"]').content = at ? getComputedStyle($("bar")).backgroundColor : "#241f1b";
  $("home").hidden = view !== "start";
  $("table").hidden = view !== "spiel";
  if (view === scene) return; // beim Blättern läuft die Szene weiter
  scene = view;
  stop?.();
  stop = null;
  if (view === "spiel") startGame();
  else if (view === "start") stop = startHomeHand($("homeHand"), shuffled(LIGHTS), () => {}).destroy;
}

const chooser = setupChooser({ names, show });
$("playBtn").addEventListener("click", () => chooser.open(chooser.read().index, "spiel"));
