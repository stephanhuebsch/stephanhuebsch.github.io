// Die fünf Lichter eines Kartendesigns als Band für die Auswahl; unter der Maus und im Kauffenster wandern sie durch
import { DECK } from "./cards.js";
import { designPreview, renderFace } from "./designs.js";

const LIGHTS = DECK.filter((c) => c.type === "hikari");
const LOOP = 215; // Breite von fünf Karten samt Abstand, wie in style.css unter .lights
const ACCELERATION = 130; // Pixel je Sekunde und Sekunde
const SPEED = 50; // Pixel je Sekunde beim Wandern
const REWIND = 450; // Millisekunden für das Zurückspulen über eine ganze Runde, kurze Wege dauern bis zur Hälfte
const EASING = "cubic-bezier(.3, 0, .2, 1.3)"; // läuft kurz an, bremst sanft und schwingt etwas über den Anfang hinaus
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// Das Band bleibt über einen Neuaufbau der Auswahl hinweg dasselbe Element, damit es dabei nicht springt
const bands = new Map();
export function lights(design) {
  if (bands.has(design)) return bands.get(design);
  const box = document.createElement("span");
  box.className = "choice-cards";
  const band = document.createElement("span");
  band.className = "lights";
  const url = designPreview(design);
  if (url) band.style.backgroundImage = `url("${url}")`;
  else for (let i = 0; i < 5; i++) band.append(...LIGHTS.map((c) => renderFace(c, design)));
  box.append(band);
  bands.set(design, box);
  return box;
}

const wandering = new Set();
const rewinds = new Map(); // laufende Rückspul-Animationen

function rewind(box, x) {
  const band = box.firstChild;
  band.style.transform = "";
  if (!band.offsetParent) { band.style.willChange = ""; return; } // nicht mehr zu sehen
  const back = band.animate({ transform: [`translateX(${-x}px)`, "translateX(0)"] }, {
    duration: REWIND * (1 + Math.abs(x) / LOOP) / 2,
    easing: EASING,
  });
  rewinds.set(box, back);
  back.onfinish = () => { rewinds.delete(box); band.style.willChange = ""; };
}

// Zieht das Band nach links, solange on() gilt (sonst: solange die Maus auf dem Knopf ist), und spult es dann zurück
export function wander(box, on = () => box.closest(".choice:hover")) {
  if (wandering.has(box) || calm.matches) return;
  wandering.add(box);
  const band = box.firstChild;
  band.style.willChange = "transform"; // eine eigene Ebene nur, solange es sich bewegt
  let x = 0, speed = 0, last = null;
  if (rewinds.has(box)) { // mitten im Zurückspulen wieder darüber: von dort weiter
    x = -new DOMMatrix(getComputedStyle(band).transform).m41;
    rewinds.get(box).cancel();
    rewinds.delete(box);
  }
  requestAnimationFrame(function step(now) {
    if (!on()) {
      wandering.delete(box);
      rewind(box, x);
      return;
    }
    const dt = Math.min(.05, (now - (last ?? now)) / 1000);
    last = now;
    speed = Math.min(SPEED, speed + ACCELERATION * dt);
    x = (x + speed * dt) % LOOP;
    band.style.transform = `translateX(${-x}px)`;
    requestAnimationFrame(step);
  });
}
