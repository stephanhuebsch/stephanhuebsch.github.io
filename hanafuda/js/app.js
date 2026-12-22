// Start, Ansichten und Service Worker.
import { earned, setupAchievements } from "./achievements.js";
import { DECK } from "./cards.js";
import { applyBackground, applyIcon, currentDesign, icon, unlockedBetween } from "./designs.js";
import { startProbe } from "./game-probe.js";
import { startHomeHand } from "./home-hand.js";
import { applyLanguage, t } from "./i18n.js";
import { setupRules } from "./rules.js";
import { setupSettings } from "./settings.js";
import { closeSheet, openSheet } from "./sheet.js";
import { openViewer, setupViewer } from "./viewer.js";
import { setupTrays, showTrays } from "./trays.js";
import * as store from "./store.js";

// Die Version steht im ?v= dieser Datei: angezeigt wird also, was wirklich geladen wurde
const VERSION = new URL(import.meta.url).searchParams.get("v") || "?";

const $ = (id) => document.getElementById(id);
let game = null;
let homeHand = null;
const look = (sprite) => openViewer([sprite.card], { from: sprite });
let design = currentDesign().id; // zuletzt gezeichnetes Kartendesign
let since = null; // läuft die Spielzeit, der Zeitpunkt, bis zu dem sie schon gezählt ist
let earnedBefore = []; // Erfolge zu Beginn des Spiels, um die neuen zu erkennen

// Spielzeit: zählt, solange ein Spiel läuft und zu sehen ist
function clock(on) {
  const now = performance.now();
  if (since !== null) store.count("probe", "time", Math.round((now - since) / 1000));
  since = on && !document.hidden ? now : null;
}

function startGame() {
  game?.destroy();
  clock(true);
  earnedBefore = earned().map((a) => a.id);
  game = startProbe($("table"), {
    onStatus: (text) => { $("status").textContent = text; },
    onCard(card, thrown) {
      store.recordCard(card.id, thrown);
      if (card.month === new Date().getMonth()) store.mark("season", card.id);
    },
    onLook: look,
    onWin: showWin,
  });
  showTrays(game.boxes);
}

function showWin() {
  clock(false);
  const before = store.totals().won;
  store.recordGame("probe", true);
  const fresh = [
    ...earned().filter((a) => !earnedBefore.includes(a.id)).map((a) => ({ icon: a.icon, label: t("newAchievement", a.name) })),
    ...unlockedBetween(before, before + 1).map((i) => ({ icon: "lock-open", label: i.label })),
  ];
  $("winText").textContent = t(fresh.length ? "wonNew" : "won");
  $("winUnlocks").replaceChildren(...fresh.map((item) => {
    const p = document.createElement("p");
    p.className = "unlock";
    p.append(icon(item.icon), item.label);
    return p;
  }));
  openSheet($("winDialog"));
}

// Ansichten hängen an der Adresse (#koi-koi), damit die Zurück-Taste am Handy funktioniert
function route() {
  const playing = location.hash === "#koi-koi";
  document.querySelectorAll("dialog[open]").forEach((d) => (d.id === "viewer" ? d.close() : closeSheet(d)));
  document.documentElement.dataset.view = playing ? "game" : "home";
  $("home").hidden = playing;
  $("table").hidden = !playing;
  $("backBtn").hidden = !playing;
  $("status").textContent = "";
  homeHand?.destroy();
  homeHand = null;
  if (playing) startGame();
  else {
    clock(false);
    game?.destroy();
    game = null;
    homeHand = startHomeHand($("homeHand"), DECK.filter((c) => c.type === "hikari"), look);
    showTrays(() => [document.querySelector(".logo"), document.querySelector(".menu")].map((e) => e.getBoundingClientRect()).concat(homeHand.boxes()));
  }
}

function goHome() {
  if (history.state?.fromHome) history.back();
  else {
    history.replaceState(null, "", location.pathname + location.search);
    route();
  }
}

// Fokusring nur bei Tastaturbedienung (s. style.css)
addEventListener("keydown", (e) => { if (!e.key.startsWith("Arrow")) document.documentElement.dataset.keys = ""; }, true);
addEventListener("pointerdown", () => { delete document.documentElement.dataset.keys; }, true);

applyLanguage();
applyBackground();
applyIcon();
setupSettings({
  version: VERSION,
  onDesign() {
    if (design === currentDesign().id) return;
    design = currentDesign().id;
    game?.redraw();
    const sheet = $("settingsDialog"); // verdeckt sie die Hand, fliegen die Karten erst nach dem Schließen ein
    const covered = sheet.open && homeHand?.under(sheet.getBoundingClientRect().bottom);
    homeHand?.redraw(covered ? new Promise((done) => sheet.addEventListener("close", done, { once: true })) : undefined);
  },
  onLanguage() { (game || homeHand)?.rename(); },
  onReset() { // sonst gälten gelöschte Erfolge im laufenden Spiel noch als schon geschafft
    const still = earned().map((a) => a.id);
    earnedBefore = earnedBefore.filter((id) => still.includes(id));
  },
});
setupAchievements();
setupRules();
setupViewer();
setupTrays();
$("koikoiBtn").addEventListener("click", () => {
  history.pushState({ fromHome: true }, "", "#koi-koi");
  route();
});
$("backBtn").addEventListener("click", goHome);
$("homeBtn").addEventListener("click", goHome);
$("againBtn").addEventListener("click", () => { closeSheet($("winDialog")); startGame(); });
$("winDialog").addEventListener("cancel", (e) => { e.preventDefault(); goHome(); });
document.addEventListener("visibilitychange", () => clock(!!game && !$("winDialog").open));
window.addEventListener("popstate", route);
route();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  // Fehlende Dateien im Offline-Speicher nachladen, auch die Karten des gewählten Designs
  navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ fill: currentDesign().id }));
}
