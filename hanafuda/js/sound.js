// Klänge. play(id) spielt den Klang einer Aktion; welche Datei das ist, steht in SOUNDS. Aktionen mit mehreren
// Dateien sind noch nicht entschieden und lassen sich zum Testen umschalten (js/sound-picker.js).
import * as store from "./store.js";

// Aktion → [Name, Datei in vendor/sounds] je Auswahl, die erste ist voreingestellt
export const SOUNDS = {
  knopf: [
    ["Helles Holz", "knopf-1.wav"], ["Dumpfes Holz", "knopf-2.wav"], ["Klangholz, leise", "knopf-3.wav"], ["Schlitztrommel", "knopf-4.wav"], ["Tropfen", "knopf-5.wav"], ["Karton", "knopf-6.wav"],
  ],
  auf: [
    ["Holz", "auf-1.wav"], ["Buch", "auf-2.wav"], ["Sanftes Wischen", "auf-3.wav"], ["Weicher Ton aufwärts", "auf-4.wav"], ["Papier", "auf-5.wav"],
  ],
  zu: [
    ["Holz", "zu-1.wav"], ["Buch", "zu-2.wav"], ["Sanftes Wischen", "zu-3.wav"], ["Weicher Ton abwärts", "zu-4.wav"], ["Papier", "zu-5.wav"],
  ],
  wahl: [
    ["Schlitztrommel, hoch", "wahl-1.wav"], ["Klangholz", "wahl-2.wav"], ["Kurzer Ton", "wahl-3.wav"], ["Schalter", "wahl-4.wav"], ["Leiser Klick", "wahl-5.wav"],
  ],
  gehtnicht: [
    ["Holz", "gehtnicht-1.wav"], ["Zwei tiefe Schläge", "gehtnicht-2.wav"], ["Dumpfer Ton", "gehtnicht-3.wav"], ["Ratsche", "gehtnicht-4.wav"], ["Kurzer Doppelton", "gehtnicht-5.wav"],
  ],
  greifen: [
    ["Ziehen, kurz", "greifen-1.wav"], ["Ziehen, weich", "greifen-2.wav"], ["Ziehen, hell", "greifen-3.wav"], ["Blatt", "greifen-4.wav"], ["Leder", "greifen-5.wav"],
  ],
  ablegen: [
    ["Karte, dumpf", "ablegen-1.wav"], ["Karte, hell", "ablegen-2.wav"], ["Karte, mittel", "ablegen-3.wav"], ["Karte gleitet und fällt", "ablegen-4.wav"], ["Kräftig auf Holz", "ablegen-5.wav"],
  ],
  nehmen: [
    ["Zwei Karten", "nehmen-1.wav"], ["Klatscht auf", "nehmen-2.wav"], ["Mit Klangholz", "nehmen-3.wav"], ["Harter Schlag", "nehmen-4.wav"], ["Mit Harfenton", "nehmen-5.wav"],
  ],
  austeilen: [
    ["Gleiten, dumpf", "austeilen-1.wav"], ["Gleiten, mittel", "austeilen-2.wav"], ["Schnappen, leicht", "austeilen-3.wav"], ["Schnappen, kurz", "austeilen-4.wav"], ["Gleiten, hell", "austeilen-5.wav"],
  ],
  umdrehen: [
    ["Blatt, kurz", "umdrehen-1.wav"], ["Blatt, lang", "umdrehen-2.wav"], ["Karte, schnappt", "umdrehen-3.wav"], ["Karte, aufgezogen", "umdrehen-4.wav"], ["Karte dreht und fällt", "umdrehen-5.wav"],
  ],
  mischen: [["Mischen, kurz", "mischen-2.mp3"]],
  zurueck: [
    ["Schieben", "zurueck-1.wav"], ["Schnappen", "zurueck-2.wav"], ["Luftzug", "zurueck-3.wav"], ["Stoff", "zurueck-4.wav"],
  ],
  stapel: [
    ["Schieben, hell", "stapel-1.wav"], ["Schieben, dumpf", "stapel-2.wav"], ["Gleiten", "stapel-3.wav"], ["Fächer schließt sich", "stapel-4.wav"],
  ],
  kombination: [["Harfe, vier Töne", "kombination-1.mp3"]],
  koikoi: [
    ["Trommel, drei Schläge", "koikoi-1.wav"], ["Klanghölzer, schneller werdend", "koikoi-2.mp3"], ["Ein Schlag mit Klangholz", "koikoi-3.wav"], ["Gong", "koikoi-4.mp3"], ["Schlitztrommeln", "koikoi-5.wav"],
  ],
  rundegewonnen: [["Harfe aufwärts", "rundegewonnen-1.mp3"]],
  rundeverloren: [["Harfe abwärts", "rundeverloren-1.mp3"]],
  siegpartie: [["Klavier", "siegpartie-2.mp3"]],
  niederlagepartie: [["Klavier", "niederlagepartie-2.mp3"]],
  muenzen: [
    ["Handvoll Münzen", "muenzen-1.wav"], ["Münzen, kurz", "muenzen-2.wav"], ["Eine Münze fällt", "muenzen-3.wav"], ["Spielmarken", "muenzen-4.wav"], ["Münzen nacheinander", "muenzen-5.wav"],
  ],
  kaufen: [
    ["Münzen und Holz", "kaufen-1.wav"], ["Marken und Schlitztrommel", "kaufen-2.wav"], ["Harfe, zwei Töne", "kaufen-3.mp3"], ["Weicher Ton", "kaufen-4.wav"], ["Münzen und Harfe", "kaufen-5.mp3"],
  ],
  erfolg: [
    ["Glöckchen", "erfolg-1.mp3"], ["Triangel und Harfe", "erfolg-2.mp3"], ["Glockenbaum", "erfolg-3.mp3"], ["Marimba, hoch", "erfolg-4.wav"], ["Klangstäbe", "erfolg-5.mp3"],
  ],
};
const VARIED = new Set(["greifen", "ablegen", "nehmen", "austeilen", "umdrehen", "zurueck", "stapel"]); // klingen jedes Mal ein wenig anders
// Von den Klängen, die ein Druck auf einen Knopf auslöst, ist nur einer zu hören: der erste aus dieser Liste
const BUTTONS = ["kaufen", "muenzen", "gehtnicht", "auf", "knopf", "zu", "wahl"];
const NEAR = 60; // Millisekunden: Derselbe Klang so kurz danach entfällt
const LATE = 250; // so spät darf ein Klang kommen, der noch geladen werden musste

let ctx = null, out = null;
let touched = -Infinity; // letzte Berührung
const last = new Map(); // Aktion → wann sie zuletzt zu hören war
const buffers = new Map(); // Datei → Versprechen auf den fertigen Klang
let pressed = null; // Knopfdruck, der gerade verarbeitet wird: { button, ids }
let listener = null; // für js/sound-picker.js

export const onPlay = (f) => { listener = f; };
export const isOn = () => store.get("sound") && store.get("volume") > 0;
export const undecided = (id) => SOUNDS[id].length > 1;

// Gewählte Nummer ab 1, 0 = kein Ton
export function chosen(id) {
  const n = store.get("soundChoice")[id];
  return undecided(id) && n >= 0 && n <= SOUNDS[id].length ? n : 1;
}
export function choose(id, n) {
  store.set("soundChoice", { ...store.get("soundChoice"), [id]: n });
  start(id);
}
const fileOf = (id) => SOUNDS[id][chosen(id) - 1]?.[1];

function load(file) {
  if (!buffers.has(file)) {
    const buffer = fetch(new URL(`../vendor/sounds/${file}`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error(file); return r.arrayBuffer(); })
      .then((data) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(data));
    buffer.catch(() => buffers.delete(file)); // offline: später noch einmal versuchen
    buffers.set(file, buffer);
  }
  return buffers.get(file);
}

// Die Tonausgabe entsteht schon beim Laden: Das hält die Seite spürbar an, und mitten im ersten Griff ginge der verloren.
// Zu hören ist sie erst nach einer Berührung, vorher erlaubt es der Browser nicht
function prepare() {
  if (ctx || !isOn()) return;
  if (navigator.audioSession) navigator.audioSession.type = "ambient"; // iOS: Musik anderer Apps läuft weiter
  ctx = new AudioContext({ latencyHint: "interactive" });
  out = ctx.createGain();
  out.connect(ctx.destination);
  applyVolume();
}

function wake() {
  touched = performance.now();
  prepare();
  if (ctx && ctx.state !== "running" && isOn()) ctx.resume().catch(() => {});
}

export function applyVolume() { if (out) out.gain.value = store.get("sound") ? (store.get("volume") / 80) ** 1.5 : 0; }

async function start(id, { gain = 1, delay = 0 } = {}) {
  const file = fileOf(id), asked = performance.now();
  if (!file || !ctx || !isOn() || document.hidden) return;
  if (ctx.state !== "running" && asked - touched > 1000) return; // sonst käme später alles auf einmal
  let buffer;
  try { buffer = await load(file); } catch { return; }
  const waited = performance.now() - asked;
  if (waited > LATE + delay) return;
  const source = ctx.createBufferSource(), level = ctx.createGain(), varied = VARIED.has(id);
  source.buffer = buffer;
  source.playbackRate.value = varied ? .94 + Math.random() * .12 : 1;
  level.gain.value = gain * (varied ? .85 + Math.random() * .15 : 1);
  source.connect(level).connect(out);
  source.start(ctx.currentTime + Math.max(0, delay - waited) / 1000);
}

// gain: Lautstärke, 1 = normal · delay: Millisekunden bis zum Einsatz
export function play(id, options) {
  if (pressed && !options && BUTTONS.includes(id)) { pressed.ids.push(id); return; }
  const now = performance.now();
  if (now - (last.get(id) ?? -Infinity) < (id === "austeilen" ? 0 : NEAR)) return;
  last.set(id, now);
  listener?.(id);
  start(id, options);
}

// Knöpfe klingen von selbst. Erst wenn alle Ereignisse des Drucks verarbeitet sind, steht fest, was dabei geschah
function press(e) {
  if (!e.isTrusted) return;
  const button = e.target.closest?.("button, .switch");
  if (!button || button.closest(".sound-picker, .slot")) return;
  if (!pressed) setTimeout(release);
  pressed ??= { ids: [] };
  pressed.ids.push(button.matches(".choice, .segment, .switch") ? "wahl" : button.matches("[data-close]") ? "zu" : "knopf");
}
function release() {
  const { ids } = pressed;
  pressed = null;
  play(BUTTONS.find((id) => ids.includes(id)));
}

// Nur wenn der Ton an ist, wird überhaupt etwas geladen
export function loadSounds() {
  if (!isOn()) return;
  prepare();
  for (const id of Object.keys(SOUNDS)) if (fileOf(id)) load(fileOf(id)).catch(() => {});
}

export function setupSound() {
  for (const type of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(type, wake, { capture: true, passive: true });
  addEventListener("click", press, true);
  document.addEventListener("visibilitychange", () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
  if (document.readyState === "complete") loadSounds();
  else addEventListener("load", loadSounds, { once: true }); // erst nach allem, was man sieht
}
