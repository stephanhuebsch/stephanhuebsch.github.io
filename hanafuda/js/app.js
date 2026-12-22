// Start, Ansichten und Service Worker.
import { DECK } from "./cards.js";
import { applyBackground, icon, renderFace, unlockedBetween } from "./designs.js";
import { startProbe } from "./game-probe.js";
import { setupSettings } from "./settings.js";
import * as store from "./store.js";

// Die Version steht im ?v= dieser Datei: angezeigt wird also, was wirklich geladen wurde
const VERSION = new URL(import.meta.url).searchParams.get("v") || "?";

const $ = (id) => document.getElementById(id);
let game = null;

function drawHome() {
  $("homeFan").replaceChildren(...DECK.filter((c) => c.type === "hikari").map((c) => renderFace(c)));
}

function startGame() {
  game?.destroy();
  game = startProbe($("table"), {
    onStatus: (text) => { $("status").textContent = text; },
    onWin: showWin,
  });
}

function showWin() {
  const before = store.totals().won;
  store.recordGame("probe", true);
  const fresh = unlockedBetween(before, before + 1);
  $("winText").textContent = fresh.length ? "Alle fünf Karten liegen. Neu freigeschaltet:" : "Alle fünf Karten liegen.";
  $("winUnlocks").replaceChildren(...fresh.map((item) => {
    const p = document.createElement("p");
    p.className = "unlock";
    p.append(icon("trophy"), `${item.kind} „${item.name}“`);
    return p;
  }));
  $("winDialog").showModal();
}

// Ansichten hängen an der Adresse (#koi-koi), damit die Zurück-Taste am Handy funktioniert
function route() {
  const playing = location.hash === "#koi-koi";
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  document.documentElement.dataset.view = playing ? "game" : "home";
  $("home").hidden = playing;
  $("table").hidden = !playing;
  $("backBtn").hidden = !playing;
  $("status").textContent = "";
  if (playing) startGame();
  else {
    game?.destroy();
    game = null;
    drawHome();
  }
}

function goHome() {
  if (history.state?.fromHome) history.back();
  else {
    history.replaceState(null, "", location.pathname + location.search);
    route();
  }
}

applyBackground();
setupSettings({
  version: VERSION,
  onDesign() {
    drawHome();
    game?.redraw();
  },
});
$("koikoiBtn").addEventListener("click", () => {
  history.pushState({ fromHome: true }, "", "#koi-koi");
  route();
});
$("backBtn").addEventListener("click", goHome);
$("homeBtn").addEventListener("click", goHome);
$("againBtn").addEventListener("click", () => { $("winDialog").close(); startGame(); });
$("winDialog").addEventListener("cancel", (e) => { e.preventDefault(); goHome(); });
window.addEventListener("popstate", route);
route();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  // Fehlende Dateien im Offline-Speicher nachladen, falls er von außen geleert wurde
  navigator.serviceWorker.ready.then((r) => r.active?.postMessage("fill"));
}
