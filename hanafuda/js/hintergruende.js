// Auswahlseite für neue Hintergründe (hintergruende.html): Übersicht und Vorschau in voller Größe,
// auf der Startseite und mit dem Testspiel. Adressen: #3 und #3-spiel
import { DECK, shuffled } from "./cards.js";
import { renderFace } from "./designs.js";
import { startProbe } from "./game-probe.js";
import { startHomeHand } from "./home-hand.js";

const CHOICES = [
  { id: "spielmatte", name: "Spielmatte" },
  { id: "koiteich", name: "Koiteich" },
  { id: "fuji", name: "Roter Fuji" },
  { id: "bambus", name: "Bambushain" },
  { id: "kirschzweig", name: "Kirschzweig" },
  { id: "herbstlaub", name: "Herbstlaub" },
  { id: "steingarten", name: "Steingarten" },
  { id: "goldrisse", name: "Goldrisse" },
  { id: "pfeilfedern", name: "Pfeilfedern" },
  { id: "laternen", name: "Laternen" },
];
const LIGHTS = DECK.filter((c) => c.type === "hikari");

const $ = (id) => document.getElementById(id);
const span = (className, text = "") => Object.assign(document.createElement("span"), { className, textContent: text });
let current = null; // laufende Vorschau: { stop() }, sonst null
let scene = ""; // "start" oder "spiel"

$("tiles").append(...CHOICES.map((choice, i) => {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "tile";
  const frame = span("tile-frame"), screen = span("mini-screen"), title = span("mini-title", "花札");
  screen.dataset.bg = choice.id;
  title.lang = "ja";
  frame.setAttribute("aria-hidden", "true");
  screen.append(title, ...LIGHTS.map((card, k) => {
    const box = span("mini-card");
    box.style.setProperty("--i", k - 2);
    box.append(renderFace(card));
    return box;
  }));
  frame.append(screen);
  tile.append(frame, span("tile-name", `${i + 1}. ${choice.name}`));
  tile.addEventListener("click", () => { location.hash = `#${i + 1}`; });
  return tile;
}));
new ResizeObserver(() => {
  const width = $("tiles").querySelector(".tile-frame").clientWidth;
  if (width) $("tiles").style.setProperty("--scale", width / 375);
}).observe($("tiles"));

function read() {
  const [, number, play] = location.hash.match(/^#(\d+)(-spiel)?$/) || [];
  return CHOICES[number - 1] ? { index: number - 1, view: play ? "spiel" : "start" } : null;
}

function startGame() {
  current?.stop();
  const game = startProbe($("table"), { onStatus() {}, onCard() {}, onLook() {}, onWin: startGame });
  current = { stop: () => game.destroy() };
}

function show() {
  const at = read();
  $("overview").hidden = !!at;
  $("preview").hidden = !at;
  const view = at?.view || "";
  if (view !== scene) { // beim Blättern läuft die Szene weiter
    current?.stop();
    current = null;
  }
  $("home").hidden = view !== "start";
  $("table").hidden = view !== "spiel";
  if (at) {
    const { id, name } = CHOICES[at.index];
    document.documentElement.dataset.bg = $("bar").dataset.bg = id;
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle($("bar")).backgroundColor;
    $("name").textContent = `${at.index + 1}. ${name}`;
    if (view !== scene) {
      if (view === "spiel") startGame();
      else {
        const hand = startHomeHand($("homeHand"), shuffled(LIGHTS), () => {});
        current = { stop: () => hand.destroy() };
      }
    }
  } else {
    delete document.documentElement.dataset.bg;
    document.querySelector('meta[name="theme-color"]').content = "#241f1b";
  }
  scene = view;
}

const address = (index, view) => `#${index + 1}${view === "spiel" ? "-spiel" : ""}`;
function step(by) {
  const at = read();
  if (!at) return;
  history.replaceState(null, "", address((at.index + by + CHOICES.length) % CHOICES.length, at.view));
  show();
}
$("prevBtn").addEventListener("click", () => step(-1));
$("nextBtn").addEventListener("click", () => step(1));
$("playBtn").addEventListener("click", () => { location.hash = address(read().index, "spiel"); });
function back() {
  const at = read();
  if (!at) return;
  history.replaceState(null, "", at.view === "spiel" ? address(at.index, "start") : location.pathname + location.search);
  show();
}
$("backBtn").addEventListener("click", back);
addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") step(-1);
  else if (e.key === "ArrowRight") step(1);
  else if (e.key === "Escape") back();
  else document.documentElement.dataset.keys = "";
});
addEventListener("pointerdown", () => { delete document.documentElement.dataset.keys; }, true);
addEventListener("hashchange", show);
show();
