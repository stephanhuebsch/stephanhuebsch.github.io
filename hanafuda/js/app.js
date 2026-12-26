// Start, Ansichten und Service Worker.
import { acknowledge, earned, setupAchievements, signOf } from "./achievements.js";
import { forget, settled, setupBack } from "./back.js";
import { DECK, cardById, cardLabel } from "./cards.js";
import { applyIcon, applyTheme, applyWorn, currentAccessory, currentAvatar, currentBackground, currentDesign, currentSleeve, FINISHES, finishOf, icon, loadDesign, lookOfCards, playsOf } from "./designs.js";
import hachihachi from "./game-hachihachi.js";
import koikoi from "./game-koikoi.js";
import { savedMatch, startTable } from "./game-table.js";
import { ROUNDS } from "./game-rules.js";
import { GAMES } from "./games.js";
import { setupGarden } from "./garden.js";
import { setupClouds } from "./clouds.js";
import { setupGameDialogs } from "./dialogs.js";
import { startHomeHand } from "./home-hand.js";
import { applyLanguage, t } from "./i18n.js";
import { pickOpponents, setupOpponentPicker } from "./opponent-picker.js";
import { FIGURES, factorOf } from "./opponents.js";
import { speech } from "./portrait.js";
import { setupRules } from "./rules.js";
import * as archive from "./archive.js";
import { copyReport, note, startLog } from "./log.js";
import { recordOf } from "./record.js";
import { setupKeys } from "./keys.js";
import { startReplay } from "./replay.js";
import { setupSettings } from "./settings.js";
import { closeSheet, openSheet, setupSheet } from "./sheet.js";
import { setupShop } from "./shop.js";
import { applyVolume, musicFor, play, setupSound } from "./sound.js";
import { createLesson } from "./teacher.js";
import { leftViewer, openViewer, setupViewer } from "./viewer.js";
import { applyAccessory, renewTrays, setupTrays, showTrays } from "./trays.js";
import * as store from "./store.js";

// Die Version steht im ?v= dieser Datei: angezeigt wird also, was wirklich geladen wurde
const VERSION = new URL(import.meta.url).searchParams.get("v") || "?";

const $ = (id) => document.getElementById(id);
const PLAY = { koikoi, hachihachi }; // so läuft das Spiel am Tisch ab, s. game-table.js
let game = null; // der Tisch
let playing = null; // das Spiel daran
let lesson = null; // im Lernspiel der Lehrmeister; dann wird nichts gezählt
let homeHand = null;
const look = (sprites, index, more) => openViewer(sprites.map((s) => s.card), { index, from: sprites, springy: true, ...more });
let routed; // die Adresse, die route() zuletzt gezeigt hat; "" ist die Startseite
let reviewing = false; // am Tisch liegt eine gespielte Partie
let lastMatch = null; // die gerade beendete im Archiv, solange ihr Ergebnis dasteht
let drawn = lookOfCards(); // zuletzt gezeichnetes Aussehen der Karten
let refined = []; // Karten, die in dieser Partie eine Veredelung freigeschaltet haben: [karte, veredelung]
let since = null; // läuft die Spielzeit, der Zeitpunkt, bis zu dem sie schon gezählt ist
let shownAccessory = currentAccessory().id;
let earnedBefore = []; // Erfolge zu Beginn des Spiels, um die neuen zu erkennen

// Spielzeit: zählt, solange ein Spiel läuft und zu sehen ist
function clock(on) {
  const now = performance.now();
  if (since !== null) store.count(playing.id, "time", Math.round((now - since) / 1000));
  since = on && !lesson && !reviewing && !document.hidden ? now : null;
}

function startGame(next = playing, learn = !!lesson) {
  game?.destroy();
  if (next !== playing || learn) clock(false);
  playing = next;
  musicFor("spiel");
  lesson = learn ? createLesson(playing.teach) : null;
  $("table").dataset.game = playing.id;
  clock(true);
  earnedBefore = earned().map((a) => a.id);
  refined = [];
  game = startTable($("table"), playing, {
    onStatus(text, round) {
      $("statusText").textContent = text;
      $("statusRound").textContent = round;
    },
    lesson,
    onCard(card, thrown) {
      if (lesson) return;
      store.recordCard(card.id, thrown);
      const finish = FINISHES.find((f) => f.from === playsOf(card));
      if (finish) refined.push([card, finish]);
      if (card.month === new Date().getMonth()) store.mark("season", card.id);
    },
    onEnd: learn ? showLesson : showEnd,
    onRoom: () => game && showTrays(game.boxes),
    onRound: renewTrays,
  });
  showTrays(game.boxes);
}

// Ende eines Lernspiels: wie viele Entscheidungen gut waren
function showLesson() {
  store.reach("lernspiel");
  if (lesson.tally.all && lesson.tally.right === lesson.tally.all) store.reach("musterschueler");
  $("winTitle").textContent = t("lessonDone");
  $("winText").textContent = lesson.tally.all ? t("lessonScore", lesson.tally.right, lesson.tally.all) : "";
  $("winUnlocks").replaceChildren();
  $("winSpeech").replaceChildren();
  $("realBtn").hidden = false;
  $("reviewBtn").hidden = true;
  openSheet($("winDialog"));
}

function showEnd(s) {
  clock(false);
  $("realBtn").hidden = true;
  const record = recordOf(playing.id, s);
  lastMatch = record && archive.add(record).then(() => record.id);
  $("reviewBtn").hidden = !record;
  const mine = s.scores[0], best = Math.max(...s.scores.slice(1)), won = mine > best;
  const coins = Math.round(playing.coins(s) * (won ? factorOf(s.foes) : 1));
  const { rules } = GAMES.find((g) => g.id === playing.id);
  store.recordGame(playing.id, won, s.foes, mine < best);
  rules.setFoes(s.foes); // „Noch einmal“ ist eine Revanche
  store.earn(coins);
  if (won) {
    store.mark(playing.id, "sieg");
    playing.markWin(s);
    if (s.rounds === ROUNDS.at(-1)) store.reach("lang");
    if (currentDesign().own) store.reach("sieg-eigen");
    store.mark("grounds", currentBackground().id);
    if (currentBackground().zones) store.reach("duell");
    if (![currentDesign(), currentSleeve(), currentBackground(), currentAccessory(), currentAvatar()].some((item) => item.free && !item.own)) store.reach("stil");
  }
  if (rules.isCustom(s.rules)) store.reach("hausregeln");
  const fresh = [
    ...(coins ? [{ icon: "coins", label: t("earnedCoins", coins, store.get("coins")) }] : []),
    ...earned().filter((a) => !earnedBefore.includes(a.id)).map((a) => ({ sign: signOf(a), label: t("newAchievement", a.name) })),
    ...refined.map(([card, f]) => ({ icon: "sparkles", label: t(`refined.${f.id}`, cardLabel(card)) })),
  ];
  acknowledge(); // sie stehen gleich im Fenster
  $("winTitle").textContent = t(won ? "won" : mine < best ? "lost" : "tied");
  $("winText").textContent = playing.finalText(s);
  $("winSpeech").replaceChildren(...lastWord(s, won, mine < best));
  $("winUnlocks").replaceChildren(...fresh.map((item) => {
    const p = document.createElement("p");
    p.className = "unlock";
    p.append(item.sign || icon(item.icon), item.label);
    return p;
  }));
  openSheet($("winDialog"), { sound: null });
  if (mine !== best) play(won ? "siegpartie" : "niederlagepartie");
  const music = won ? 1500 : 2300; // Münzen und Erfolge klingen, wenn das Klavier ausklingt
  if (coins) play("muenzen", { delay: mine === best ? 200 : music });
  if (fresh.length > (coins ? 1 : 0)) play("erfolg", { delay: music + 700 });
}

// Zum Schluss sagt eine Figur etwas, die beste der Gegner. Zwei Sätze für jeden Ausgang, abwechselnd nach Zahl der Spiele
function lastWord(s, won, lost) {
  if (!won && !lost) return [];
  const [id] = s.foes.map((foe, i) => [foe, s.scores[i + 1]]).filter(([foe]) => FIGURES.includes(foe)).sort((a, b) => b[1] - a[1])[0] || [];
  // Hat ein anderer gewonnen als die Figur, passt keiner der Sätze
  if (!id || (lost && s.scores[s.foes.indexOf(id) + 1] < Math.max(...s.scores))) return [];
  const lines = t(`say.${id}`)[won ? "loses" : "wins"];
  return [speech(id, lines[store.gameStats(playing.id)[`played.${id}`] % lines.length])];
}

// Ansichten hängen an der Adresse (hash in games.js), damit die Zurück-Taste am Handy funktioniert
const REPLAY = "#partie/";
const place = () => (GAMES.some((g) => g.hash === location.hash) || location.hash.startsWith(REPLAY) ? location.hash : "");
function route() {
  const next = GAMES.find((g) => g.hash === location.hash), past = place().startsWith(REPLAY), table = !!next || past;
  routed = place();
  note("Ansicht:", routed || "Startseite");
  reviewing = past;
  forget(); // was offen war, steht im Verlauf einen Eintrag davor: Zurück führt wieder dorthin, etwa in die Liste der früheren Spiele
  document.querySelectorAll("dialog[open]").forEach((d) => (d.id === "viewer" ? d.close() : closeSheet(d)));
  document.documentElement.dataset.view = table ? "game" : "home";
  document.documentElement.toggleAttribute("data-review", past);
  $("home").hidden = table;
  $("table").hidden = $("backBtn").hidden = !table;
  $("statusText").textContent = $("statusRound").textContent = "";
  homeHand?.destroy();
  homeHand = null;
  if (next) startGame(PLAY[next.id], !!history.state?.lesson);
  else if (past) showMatch(location.hash.slice(REPLAY.length));
  else {
    clock(false);
    game?.destroy();
    game = null;
    musicFor("menue");
    homeHand = startHomeHand($("homeHand"), DECK.filter((c) => c.type === "hikari"), look);
    showTrays(() => [document.querySelector(".logo"), document.querySelector(".menu")].map((e) => e.getBoundingClientRect()).concat(homeHand.boxes()));
  }
}

// Eine gespielte Partie aus dem Archiv
async function showMatch(id) {
  clock(false);
  game?.destroy();
  game = lesson = null;
  const here = routed, record = await archive.get(id);
  if (routed !== here || game) return; // inzwischen woanders
  musicFor("menue");
  try {
    $("table").dataset.game = record.game;
    game = startReplay($("table"), PLAY[record.game], record, {
      onStatus(text, round) {
        $("statusText").textContent = text;
        $("statusRound").textContent = round;
      },
      onRoom: () => game && showTrays(game.boxes),
    });
    showTrays(game.boxes);
  } catch (e) {
    console.warn(e);
    $("table").replaceChildren();
    $("statusText").textContent = t("review.broken");
  }
}
const openMatch = (id) => {
  if (routed === REPLAY + id) return closeSheet($("settingsDialog")); // liegt schon am Tisch
  history.pushState({ fromHome: true }, "", REPLAY + id);
  route();
};

async function goHome() {
  await settled();
  if (history.state?.fromHome) history.back();
  else {
    history.replaceState(null, "", location.pathname + location.search);
    route();
  }
}

// Fokusring nur bei Tastaturbedienung (s. style.css)
addEventListener("keydown", (e) => { if (!e.key.startsWith("Arrow")) document.documentElement.dataset.keys = ""; }, true);
addEventListener("pointerdown", () => { delete document.documentElement.dataset.keys; }, true);

// Dreht man das Handy, lässt iOS die installierte App manchmal um die Höhe der Statusleiste nach oben gescrollt stehen
// (scrollY etwa -60). Zu sehen ist das nicht, aber jede Berührung trifft dann, was so weit darüber liegt: Die Knöpfe der
// Kopfzeile reagieren erst darunter. Die Seite selbst scrollt nie, also darf sie nach jeder neuen Größe an den Anfang.
// Mehrmals, weil iOS sie auch erst am Ende der Drehung verschiebt
let settling = [];
function settle() {
  settling.forEach(clearTimeout);
  settling = [0, 350, 1000].map((ms) => setTimeout(() => {
    const typing = document.activeElement?.matches(".deck-name"); // die Tastatur schiebt das Feld ins Bild
    if (!typing && !(visualViewport?.scale > 1.01)) scrollTo(0, 0); // und wer hineinzoomt, will den Ausschnitt behalten
  }, ms));
}
for (const type of ["resize", "orientationchange", "pageshow"]) addEventListener(type, settle);
visualViewport?.addEventListener("resize", settle);

// Anderes Design oder andere Veredelung: Karten auf dem Tisch und auf der Startseite neu zeichnen
function redrawCards() {
  if (drawn === lookOfCards()) return;
  drawn = lookOfCards();
  game?.redraw();
  // Verdecken Shop oder Einstellungen die Hand, fliegen die Karten erst nach dem Schließen ein
  const covering = [$("shopDialog"), $("settingsDialog")].filter((sheet) => sheet.open && homeHand?.under(sheet.getBoundingClientRect().bottom));
  homeHand?.redraw(covering.length ? Promise.all(covering.map((sheet) => new Promise((done) => sheet.addEventListener("close", done, { once: true })))) : undefined);
}

setupSound();
applyLanguage();
applyTheme();
applyWorn();
applyIcon();
const shop = setupShop({
  onDesign: redrawCards,
  async onAccessory() {
    const before = shownAccessory;
    shownAccessory = currentAccessory().id;
    if ((before === "keines") !== (shownAccessory === "keines")) game?.accessory();
    await applyAccessory();
  },
  onAvatar() { game?.avatar(); },
});
const settings = setupSettings({
  onMatch: openMatch,
  version: VERSION,
  shop,
  onHints() { game?.hints(); },
  onLanguage() { (game || homeHand)?.rename(); },
  onImport() {
    clock(false);
    game?.destroy();
    game = null;
  },
  onReset() { // sonst gälten gelöschte Erfolge im laufenden Spiel noch als schon geschafft
    const still = earned().map((a) => a.id);
    earnedBefore = earnedBefore.filter((id) => still.includes(id));
  },
});
setupKeys({
  table: () => game,
  help: () => settings.show("tasten"),
  settings: () => settings.show(""),
  music() {
    store.set("music", !store.get("music"));
    applyVolume();
    return true;
  },
});
setupAchievements();
setupRules();
setupViewer(redrawCards);
setupGameDialogs();
setupOpponentPicker();
setupTrays();
setupGarden();
setupClouds();
// Liegt noch eine Partie da: weiterspielen oder neu? Und wenn neu: gegen wen? Liefert "resume", "new", "abort" oder null.
// Die alte Partie bleibt liegen, bis der Gegner gewählt ist
async function askMatch(id) {
  const { rules } = GAMES.find((g) => g.id === id);
  const match = savedMatch(PLAY[id]);
  const answer = match ? await PLAY[id].askResume(match) : "new";
  if (answer === "new") {
    const back = musicFor("wahl"), foes = await pickOpponents(id, rules.foes());
    if (!foes) { back(); return null; }
    rules.setFoes(foes);
  }
  if (answer === "new" || answer === "abort") store.setMatch(id, null);
  return answer;
}
for (const { id, hash } of GAMES) {
  $(`${id}Btn`).addEventListener("click", async () => {
    const answer = await askMatch(id);
    if (answer === null || answer === "abort") return;
    await settled();
    history.pushState({ fromHome: true }, "", hash);
    route();
  });
  // Am Ende der Spielregeln, die sich nur von der Startseite aus öffnen lassen
  document.querySelector(`[data-lesson="${id}"]`).addEventListener("click", () => {
    history.pushState({ fromHome: true, lesson: true }, "", hash);
    route();
  });
}
// Nach dem Lernspiel gleich eine richtige Partie
$("realBtn").addEventListener("click", async () => {
  await closeSheet($("winDialog"));
  const answer = await askMatch(playing.id);
  if (answer === null) return openSheet($("winDialog"));
  if (answer === "abort") return goHome();
  await settled();
  history.replaceState({ ...history.state, lesson: false }, "");
  route();
});
$("backBtn").addEventListener("click", goHome);
$("homeBtn").addEventListener("click", goHome);
$("reviewBtn").addEventListener("click", async () => {
  const id = await lastMatch;
  await settled();
  history.replaceState({ ...history.state, lesson: false }, "", REPLAY + id);
  route();
});
$("againBtn").addEventListener("click", () => { closeSheet($("winDialog")); startGame(); });
$("winDialog").addEventListener("cancel", (e) => { e.preventDefault(); goHome(); });
document.addEventListener("visibilitychange", () => clock(!!game && !$("winDialog").open));
route();
setupBack(() => { if (place() !== routed) route(); });
reopenViewer();
offerLog();

// Ist die App beim letzten Mal abgestürzt, bietet sie das Protokoll davon an, s. log.js
async function offerLog() {
  const dialog = $("crashDialog"), standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  setupSheet(dialog, [], null);
  $("crashCopy").addEventListener("click", async () => {
    const done = await copyReport();
    $("crashText").textContent = t(done ? "logCopied" : "logFailed");
    if (done) setTimeout(() => closeSheet(dialog), 1200);
  });
  const look = [currentDesign(), currentSleeve(), currentBackground(), currentAccessory()].map((item) => item.id).join(", ");
  const crashed = await startLog([`Version ${VERSION}, ${standalone ? "installiert" : "im Browser"}, ${innerWidth} × ${innerHeight} × ${devicePixelRatio}`, navigator.userAgent, `Aussehen: ${look}; Veredelungen: ${DECK.filter(finishOf).length}; abgenutzt: ${store.get("worn")}; Neigen: ${store.get("sway")}`].join("\n"));
  if (crashed && !document.querySelector("dialog[open]")) openSheet(dialog, { sound: null });
}

// Hat iOS die App neu geladen, während die Quelle eines Kartenbilds offen war: wieder zur Karte, s. leftViewer()
function reopenViewer() {
  const left = leftViewer();
  if (!left) return;
  const { ids, index, browse, story, hand } = left, more = { story, instant: true };
  if (hand && homeHand) homeHand.show(ids[index], more);
  else openViewer(ids.map(cardById), { index, browse, ...more });
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  // Fehlende Dateien im Offline-Speicher nachladen, auch die Karten des gewählten Designs. Der Worker übernimmt damit auch eine Seite, die
  // an ihm vorbei geladen wurde
  navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ fill: currentDesign().id }));
  if (currentDesign().own) loadDesign(currentDesign()).catch(() => {}); // aus vielen Designs, die kennt der Worker nicht
}
