// Die fünf Lichter eines Kartendesigns als Band für die Auswahl; unter der Maus wandern sie durch
import { DECK } from "./cards.js";
import { designPreview, renderFace } from "./designs.js";

const LIGHTS = DECK.filter((c) => c.type === "hikari");
const LOOP = 215; // Breite von fünf Karten samt Abstand, wie in style.css unter .lights
const ACCELERATION = 130; // Pixel je Sekunde und Sekunde
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// Tempo beim Wandern in Pixeln je Sekunde, danach das Zurückspulen: Dauer und Pause davor in Millisekunden, der Rest
// von 0 bis 1. shorter: wie stark ein kurzer Weg die Dauer verkürzt · start, end: wie sanft es anläuft und bremst ·
// overshoot: wie weit es über den Anfang hinausschwingt
export const MOTION = { speed: 50, duration: 450, shorter: .5, start: .3, end: .8, overshoot: 0, pause: 0 };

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
  const { duration, shorter, start, end, overshoot, pause } = MOTION;
  const band = box.firstChild;
  band.style.transform = "";
  const back = band.animate({ transform: [`translateX(${-x}px)`, "translateX(0)"] }, {
    duration: duration * (1 - shorter + shorter * Math.abs(x) / LOOP),
    delay: pause,
    easing: `cubic-bezier(${start}, 0, ${1 - end}, ${1 + overshoot})`,
    fill: "backwards",
  });
  rewinds.set(box, back);
  back.onfinish = () => rewinds.delete(box);
}

// Zieht das Band nach links, solange die Maus auf dem Knopf ist, und spult es dann zurück
export function wander(box) {
  if (wandering.has(box) || calm.matches) return;
  wandering.add(box);
  const band = box.firstChild;
  let x = 0, speed = 0, last = null;
  if (rewinds.has(box)) { // mitten im Zurückspulen wieder darüber: von dort weiter
    x = -new DOMMatrix(getComputedStyle(band).transform).m41;
    rewinds.get(box).cancel();
    rewinds.delete(box);
  }
  requestAnimationFrame(function step(now) {
    if (!box.closest(".choice:is(:hover, [data-play])")) {
      wandering.delete(box);
      rewind(box, x);
      return;
    }
    const dt = Math.min(.05, (now - (last ?? now)) / 1000);
    last = now;
    speed = Math.min(MOTION.speed, speed + ACCELERATION * dt);
    x = (x + speed * dt) % LOOP;
    band.style.transform = `translateX(${-x}px)`;
    requestAnimationFrame(step);
  });
}
