// Start, Ansichten und Service Worker.
import { earned, setupAchievements } from "./achievements.js";
import { DECK } from "./cards.js";
import { TESTING, applyBackground, applyIcon, currentAccessory, currentDesign, icon } from "./designs.js";
import { savedMatch, startKoikoi } from "./game-koikoi.js";
import { startHomeHand } from "./home-hand.js";
import { applyLanguage, t } from "./i18n.js";
import { askResume, setupGameDialogs } from "./koikoi-dialogs.js";
import { setupRules } from "./rules.js";
import { setupSettings } from "./settings.js";
import { closeSheet, openSheet } from "./sheet.js";
import { setupSoundPicker } from "./sound-picker.js";
import { play, setupSound } from "./sound.js";
import { openViewer, setupViewer } from "./viewer.js";
import { applyAccessory, setupTrays, showTrays } from "./trays.js";
import * as store from "./store.js";

// Die Version steht im ?v= dieser Datei: angezeigt wird also, was wirklich geladen wurde
const VERSION = new URL(import.meta.url).searchParams.get("v") || "?";

const $ = (id) => document.getElementById(id);
let game = null;
let homeHand = null;
const look = (sprite) => openViewer([sprite.card], { from: sprite });
let design = currentDesign().id; // zuletzt gezeichnetes Kartendesign
let since = null; // läuft die Spielzeit, der Zeitpunkt, bis zu dem sie schon gezählt ist
let shownAccessory = currentAccessory().id;
let earnedBefore = []; // Erfolge zu Beginn des Spiels, um die neuen zu erkennen

// Spielzeit: zählt, solange ein Spiel läuft und zu sehen ist
function clock(on) {
  const now = performance.now();
  if (since !== null) store.count("koikoi", "time", Math.round((now - since) / 1000));
  since = on && !document.hidden ? now : null;
}

function startGame() {
  game?.destroy();
  clock(true);
  earnedBefore = earned().map((a) => a.id);
  game = startKoikoi($("table"), {
    onStatus(text, round) {
      $("statusText").textContent = text;
      $("statusRound").textContent = round;
    },
    onCard(card, thrown) {
      store.recordCard(card.id, thrown);
      if (card.month === new Date().getMonth()) store.mark("season", card.id);
    },
    onEnd: showEnd,
    onRoom: () => game && showTrays(game.boxes),
  });
  showTrays(game.boxes);
}

function showEnd({ scores: [mine, theirs] }) {
  clock(false);
  const won = mine > theirs;
  store.recordGame("koikoi", won);
  store.earn(mine); // jeder Punkt eine Münze
  if (won) store.mark("koikoi", "sieg");
  if (won && !theirs) store.mark("koikoi", "weste");
  const fresh = [
    ...(mine ? [{ icon: "coins", label: t("earnedCoins", mine, store.get("coins")) }] : []),
    ...earned().filter((a) => !earnedBefore.includes(a.id)).map((a) => ({ icon: a.icon, label: t("newAchievement", a.name) })),
  ];
  $("winTitle").textContent = t(won ? "won" : mine < theirs ? "lost" : "tied");
  $("winText").textContent = t("finalScore", mine, theirs);
  $("winUnlocks").replaceChildren(...fresh.map((item) => {
    const p = document.createElement("p");
    p.className = "unlock";
    p.append(icon(item.icon), item.label);
    return p;
  }));
  openSheet($("winDialog"), { sound: null });
  if (mine !== theirs) play(won ? "siegpartie" : "niederlagepartie");
  const music = won ? 1500 : 2300; // Münzen und Erfolge klingen, wenn das Klavier ausklingt
  if (mine) play("muenzen", { delay: mine === theirs ? 200 : music });
  if (fresh.length > (mine ? 1 : 0)) play("erfolg", { delay: music + 700 });
}

// Ansichten hängen an der Adresse (#koi-koi), damit die Zurück-Taste am Handy funktioniert
function route() {
  const playing = location.hash === "#koi-koi";
  document.querySelectorAll("dialog[open]").forEach((d) => (d.id === "viewer" ? d.close() : closeSheet(d)));
  document.documentElement.dataset.view = playing ? "game" : "home";
  $("home").hidden = playing;
  $("table").hidden = !playing;
  $("backBtn").hidden = !playing;
  $("statusText").textContent = $("statusRound").textContent = "";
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

setupSound();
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
  async onAccessory() {
    const before = shownAccessory;
    shownAccessory = currentAccessory().id;
    if ((before === "keines") !== (shownAccessory === "keines")) game?.accessory();
    await applyAccessory();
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
setupGameDialogs();
setupTrays();
if (TESTING) setupSoundPicker();
$("koikoiBtn").addEventListener("click", async () => {
  const match = savedMatch();
  const answer = match ? await askResume(match) : "new";
  if (answer === null) return;
  if (answer !== "resume") store.set("match", null);
  if (answer === "abort") return;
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
