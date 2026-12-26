// Klänge und Hintergrundmusik. play(id) spielt den Klang einer Aktion; die Datei in vendor/sounds heißt wie die Aktion.
// Die Musik (js/music.js) läuft, sobald der Browser Ton erlaubt und store.music an ist. Welches Stück, sagt musicFor().
import { pieceFor, startMusic } from "./music.js";
import * as store from "./store.js";

const MP3 = new Set(["kombination", "koikoi", "rundegewonnen", "rundeverloren", "siegpartie", "niederlagepartie", "erfolg"]); // die übrigen sind .wav
const SOUNDS = [
  "knopf", "auf", "zu", "wahl", "gehtnicht", "greifen", "ablegen", "nehmen", "austeilen", "umdrehen",
  "zurueck", "stapel", "kombination", "koikoi", "rundegewonnen", "rundeverloren", "siegpartie", "niederlagepartie",
  "muenzen", "kaufen", "erfolg", "ueber", "tuerzu", "tuerauf", "blaettern-1", "blaettern-2", "blaettern-3", "blaettern-4",
];
const VARIED = new Set(["ueber", "greifen", "ablegen", "nehmen", "austeilen", "umdrehen", "zurueck", "stapel", "blaettern-1", "blaettern-2", "blaettern-3", "blaettern-4"]); // klingen jedes Mal ein wenig anders
// Von den Klängen, die ein Druck auf einen Knopf auslöst, ist nur einer zu hören: der erste aus dieser Liste
const BUTTONS = ["tuerzu", "kaufen", "muenzen", "gehtnicht", "auf", "knopf", "zu", "wahl"];
const NEAR = 60; // Millisekunden: Derselbe Klang so kurz danach entfällt
const LATE = 250; // so spät darf ein Klang kommen, der noch geladen werden musste

const MUSIC_LEVEL = .5; // leiser als die Klänge, gegenüber der Gesamtlautstärke

let ctx = null, out = null, sfx = null, bgm = null; // Ausgabe: Gesamtlautstärke, darunter Klänge und Musik
let song = null; // laufende Musik, s. js/music.js
let piece = pieceFor("menue"); // welches Stück gerade dran ist
let touched = -Infinity; // letzte Berührung
const last = new Map(); // Aktion → wann sie zuletzt zu hören war
const buffers = new Map(); // Datei → Versprechen auf den fertigen Klang
let pressed = null; // Knopfdruck, der gerade verarbeitet wird: { button, ids }

export const isOn = () => store.get("sound") && store.get("volume") > 0; // Klänge
const musicOn = () => store.get("music") && store.get("volume") > 0;
const anyOn = () => isOn() || musicOn();
const fileOf = (id) => `${id}.${MP3.has(id) ? "mp3" : "wav"}`;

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
  if (ctx || !anyOn()) return;
  if (navigator.audioSession) navigator.audioSession.type = "ambient"; // iOS: Musik anderer Apps läuft weiter
  ctx = new AudioContext({ latencyHint: "interactive" });
  out = ctx.createGain();
  out.connect(ctx.destination);
  sfx = ctx.createGain();
  sfx.connect(out);
  bgm = ctx.createGain();
  bgm.gain.value = MUSIC_LEVEL;
  bgm.connect(out);
  applyVolume();
}

function wake() {
  touched = performance.now();
  prepare();
  if (ctx && ctx.state !== "running" && anyOn()) ctx.resume().catch(() => {});
}

// Nach jeder Änderung an Klängen, Musik oder Lautstärke
export function applyVolume() {
  prepare();
  if (!out) return;
  out.gain.value = (store.get("volume") / 80) ** 1.5;
  sfx.gain.value = store.get("sound") ? 1 : 0;
  if (ctx.state !== "running" && anyOn() && performance.now() - touched < 1000) ctx.resume().catch(() => {});
  syncMusic();
}

// Startet oder blendet die Musik aus, je nach Einstellung
function syncMusic() {
  if (!ctx) return;
  if (musicOn() && !song) song = startMusic(ctx, bgm, piece);
  else if (!musicOn() && song) { song.stop(); song = null; }
}

// Wo man gerade ist: "menue", "wahl" (Gegnerwahl) oder "spiel". Wechselt das Stück, blendet eins ins andere über.
// Liefert eine Funktion, die zum Stück davor zurückkehrt
export function musicFor(place) {
  const before = piece;
  change(pieceFor(place));
  return () => change(before);
}
function change(next) {
  if (next === piece) return;
  piece = next;
  song?.stop();
  song = null;
  syncMusic();
}

async function start(id, { gain = 1, delay = 0 } = {}) {
  const file = fileOf(id), asked = performance.now();
  if (!id || !ctx || !isOn() || document.hidden) return;
  if (ctx.state !== "running" && asked - touched > 1000) return; // sonst käme später alles auf einmal
  let buffer;
  try { buffer = await load(file); } catch { return; }
  const waited = performance.now() - asked;
  if (waited > LATE + delay) return;
  const source = ctx.createBufferSource(), level = ctx.createGain(), varied = VARIED.has(id);
  source.buffer = buffer;
  source.playbackRate.value = varied ? .94 + Math.random() * .12 : 1;
  level.gain.value = gain * (varied ? .85 + Math.random() * .15 : 1);
  source.connect(level).connect(sfx);
  source.start(ctx.currentTime + Math.max(0, delay - waited) / 1000);
}

// gain: Lautstärke, 1 = normal · delay: Millisekunden bis zum Einsatz · each: auch kurz hintereinander jedes Mal
export function play(id, options) {
  if (pressed && !options && BUTTONS.includes(id)) { pressed.ids.push(id); return; }
  const now = performance.now();
  if (now - (last.get(id) ?? -Infinity) < (id === "austeilen" || options?.each ? 0 : NEAR)) return;
  last.set(id, now);
  start(id, options);
}

// Knöpfe klingen von selbst. Erst wenn alle Ereignisse des Drucks verarbeitet sind, steht fest, was dabei geschah
function press(e) {
  if (!e.isTrusted) return;
  const button = e.target.closest?.("button, .switch");
  if (!button || button.closest(".slot")) return;
  if (!pressed) setTimeout(release);
  pressed ??= { ids: [] };
  pressed.ids.push(button.matches(".choice, .segment, .switch") ? "wahl" : button.matches("[data-close]") ? "zu" : "knopf");
}
function release() {
  const { ids } = pressed;
  pressed = null;
  play(BUTTONS.find((id) => ids.includes(id)));
}

// Fährt die Maus auf der Startseite über einen Knopf, klingt er ganz leise. Nicht, wenn sich nur die Seite unter ihr bewegt hat, etwa
// weil sich ein Fenster schließt: Dann steht der Zeiger noch dort, wo er war
let spot = "";
function hover(e) {
  const at = `${e.clientX} ${e.clientY}`, still = at === spot;
  spot = at;
  const button = e.type === "pointerover" && e.pointerType === "mouse" && !e.buttons && e.target.closest?.(".home .btn");
  if (button && !still && !button.contains(e.relatedTarget)) play("ueber");
}

// Nur was an ist, wird überhaupt geladen
export function loadSounds() {
  prepare();
  syncMusic();
  if (isOn()) for (const id of SOUNDS) load(fileOf(id)).catch(() => {});
}

export function setupSound() {
  for (const type of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(type, wake, { capture: true, passive: true });
  addEventListener("click", press, true);
  for (const type of ["pointerover", "pointermove"]) addEventListener(type, hover, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
  if (document.readyState === "complete") loadSounds();
  else addEventListener("load", loadSounds, { once: true }); // erst nach allem, was man sieht
}
