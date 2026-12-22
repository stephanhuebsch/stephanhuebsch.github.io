// Klänge. play(id) spielt den Klang einer Aktion; die Datei in vendor/sounds heißt wie die Aktion.
import * as store from "./store.js";

const MP3 = new Set(["mischen", "kombination", "koikoi", "rundegewonnen", "rundeverloren", "siegpartie", "niederlagepartie", "erfolg"]); // die übrigen sind .wav
const SOUNDS = [
  "knopf", "auf", "zu", "wahl", "gehtnicht", "greifen", "ablegen", "nehmen", "austeilen", "umdrehen", "mischen",
  "zurueck", "stapel", "kombination", "koikoi", "rundegewonnen", "rundeverloren", "siegpartie", "niederlagepartie",
  "muenzen", "kaufen", "erfolg",
];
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

export const isOn = () => store.get("sound") && store.get("volume") > 0;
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
  source.connect(level).connect(out);
  source.start(ctx.currentTime + Math.max(0, delay - waited) / 1000);
}

// gain: Lautstärke, 1 = normal · delay: Millisekunden bis zum Einsatz
export function play(id, options) {
  if (pressed && !options && BUTTONS.includes(id)) { pressed.ids.push(id); return; }
  const now = performance.now();
  if (now - (last.get(id) ?? -Infinity) < (id === "austeilen" ? 0 : NEAR)) return;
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

// Erfüllt, sobald der Klang gespielt werden kann oder ohnehin nicht zu hören wäre: Der Browser spielt vor der ersten
// Berührung meist gar nichts, nur etwa in einer installierten App
export function ready(id) {
  if (!isOn()) return Promise.resolve();
  return load(fileOf(id)).catch(() => {});
}

// Nur wenn der Ton an ist, wird überhaupt etwas geladen
export function loadSounds() {
  if (!isOn()) return;
  prepare();
  for (const id of SOUNDS) load(fileOf(id)).catch(() => {});
}

export function setupSound() {
  for (const type of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(type, wake, { capture: true, passive: true });
  addEventListener("click", press, true);
  document.addEventListener("visibilitychange", () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
  if (document.readyState === "complete") loadSounds();
  else addEventListener("load", loadSounds, { once: true }); // erst nach allem, was man sieht
}
