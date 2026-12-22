// Vorübergehend: Regler für das Zurückspulen in der Design-Auswahl, nur mit „?tuning“ in der Adresse
import { MOTION, wander } from "./lights.js";

const KEY = "hanafuda-tuning";
const DEFAULTS = { ...MOTION };
const CONTROLS = [ // Schlüssel, Name, kleinster und größter Wert, Schritt, Einheit
  ["duration", "Dauer", 80, 1500, 10, "ms"],
  ["shorter", "Kurzer Weg schneller", 0, 1, .05, "%"],
  ["start", "Sanfter Start", 0, 1, .05, "%"],
  ["end", "Sanftes Ende", 0, 1, .05, "%"],
  ["overshoot", "Überschwingen", 0, 1, .05, "%"],
  ["pause", "Pause davor", 0, 600, 10, "ms"],
  ["speed", "Tempo beim Wandern", 20, 250, 5, "px/s"],
];
const shown = (value, unit) => `${unit === "%" ? Math.round(value * 100) : value} ${unit}`;

try { Object.assign(MOTION, JSON.parse(localStorage.getItem(KEY))); } catch { /* Voreinstellung */ }

const css = document.createElement("style");
css.textContent = `
.tuning { position: fixed; z-index: 9; right: 12px; bottom: 12px; width: 270px; padding: 0 14px 12px; border-radius: 10px; background: #221d19; color: #fff6e6; font: .85rem/1.35 var(--sans); box-shadow: 0 8px 30px rgb(0 0 0 / .5); }
.tuning header { display: flex; justify-content: space-between; margin: 0 -14px; padding: 9px 14px; font-weight: 600; cursor: move; touch-action: none; user-select: none; -webkit-user-select: none; }
.tuning label { display: grid; grid-template-columns: 1fr auto; margin-top: 5px; }
.tuning input { grid-column: 1 / -1; width: 100%; height: 20px; margin: 0; accent-color: #e0503f; }
.tuning output { font-variant-numeric: tabular-nums; }
.tuning footer { display: flex; gap: 6px; margin-top: 10px; }
.tuning button { flex: 1; padding: 7px 4px; border: 0; border-radius: 6px; background: #fff6e6; color: #221d19; font: 600 .82rem var(--sans); cursor: pointer; }
.tuning p { margin: 9px 0 0; user-select: text; -webkit-user-select: text; }`;
document.head.append(css);

const box = document.createElement("div");
box.className = "tuning";
box.innerHTML = `<header>Zurückspulen<span>⠿</span></header>
${CONTROLS.map(([key, name, min, max, step]) => `<label>${name}<output></output><input type="range" name="${key}" min="${min}" max="${max}" step="${step}"></label>`).join("")}
<footer><button type="button" data-do="play">Vorspielen</button><button type="button" data-do="copy">Kopieren</button><button type="button" data-do="reset">Anfang</button></footer><p></p>`;
document.getElementById("settingsDialog").append(box); // im Dialog, sonst wäre es nicht bedienbar

const summary = () => CONTROLS.map(([key, name, , , , unit]) => `${name} ${shown(MOTION[key], unit)}`).join(", ");
function show() {
  for (const [key, , , , , unit] of CONTROLS) {
    const input = box.querySelector(`[name="${key}"]`);
    input.value = MOTION[key];
    input.previousElementSibling.textContent = shown(MOTION[key], unit);
  }
  box.querySelector("p").textContent = summary();
}

// Lässt das erste Design kurz wandern und dann zurückspulen
let playing;
function play() {
  const button = document.querySelector("#designs .choice");
  button.dataset.play = "";
  wander(button.querySelector(".choice-cards"));
  clearTimeout(playing);
  playing = setTimeout(() => { delete button.dataset.play; }, 1600);
}

box.addEventListener("input", (e) => {
  MOTION[e.target.name] = Number(e.target.value);
  localStorage.setItem(KEY, JSON.stringify(MOTION));
  show();
});
box.addEventListener("change", play);
box.addEventListener("click", async (e) => {
  const action = e.target.dataset.do;
  if (action === "play") play();
  if (action === "reset") { Object.assign(MOTION, DEFAULTS); localStorage.removeItem(KEY); show(); play(); }
  if (action === "copy") {
    try { await navigator.clipboard.writeText(summary()); e.target.textContent = "Kopiert"; } catch { getSelection().selectAllChildren(box.querySelector("p")); }
    setTimeout(() => { e.target.textContent = "Kopieren"; }, 1500);
  }
});

// An der Titelzeile verschieben
box.firstChild.addEventListener("pointerdown", (e) => {
  const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
  const move = (m) => Object.assign(box.style, { left: `${m.clientX - dx}px`, top: `${m.clientY - dy}px`, right: "auto", bottom: "auto" });
  e.target.setPointerCapture(e.pointerId);
  e.target.addEventListener("pointermove", move);
  e.target.addEventListener("lostpointercapture", () => e.target.removeEventListener("pointermove", move), { once: true });
});
show();
