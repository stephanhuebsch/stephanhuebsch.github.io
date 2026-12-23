// Die fünf Lichter eines Kartendesigns als Band für die Auswahl; unter der Maus wandern sie durch. Das breite Band im
// Kauffenster zeigt dazu die neun Tane-Karten, damit sich nicht so schnell etwas wiederholt
import { DECK } from "./cards.js";
import { designPreview, designTane, renderFace } from "./designs.js";

const LIGHTS = DECK.filter((c) => c.type === "hikari");
const TANE = DECK.filter((c) => c.type === "tane");
const STEP = 43; // Breite einer Karte samt Abstand, wie in style.css unter .lights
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
  box.className = `choice-cards${design.dark ? " dunkel" : ""}`;
  const band = document.createElement("span");
  band.className = "lights";
  const url = designPreview(design);
  if (url) band.style.backgroundImage = `url("${url}")`;
  else for (let i = 0; i < 5; i++) band.append(...LIGHTS.map((c) => renderFace(c, design)));
  box.append(band);
  bands.set(design, box);
  return box;
}

// Nach Monaten gereiht; der Vorhang steht wie im schmalen Band in der Mitte, also an sechster Stelle
const WIDE = DECK.filter((c) => c.type === "hikari" || c.type === "tane");
const BEFORE = WIDE.findIndex((c) => c.motif === "vorhang") - 5;
export function wideLights(design) {
  const box = document.createElement("span");
  box.className = `choice-cards${design.dark ? " dunkel" : ""}`;
  const band = document.createElement("span");
  band.className = "lights wide";
  for (let i = 0; i < WIDE.length * 2; i++) {
    const card = WIDE.at((BEFORE + i) % WIDE.length);
    if (!design.type) { band.append(renderFace(card, design)); continue; }
    const [list, url] = card.type === "tane" ? [TANE, designTane(design)] : [LIGHTS, designPreview(design)];
    const piece = document.createElement("span");
    piece.style.background = `url("${url}") ${-list.indexOf(card) * STEP}px 0 / ${list.length * STEP}px 64px no-repeat`;
    band.append(piece);
  }
  box.append(band);
  return box;
}

const loopOf = (box) => (box.firstChild.classList.contains("wide") ? WIDE : LIGHTS).length * STEP;
const wandering = new Set();
const rewinds = new Map(); // laufende Rückspul-Animationen

function rewind(box, x) {
  const band = box.firstChild;
  band.style.transform = "";
  if (!band.offsetParent) { band.style.willChange = ""; return; } // nicht mehr zu sehen
  const back = band.animate({ transform: [`translateX(${-x}px)`, "translateX(0)"] }, {
    duration: REWIND * (1 + Math.abs(x) / loopOf(box)) / 2,
    easing: EASING,
  });
  rewinds.set(box, back);
  back.onfinish = () => { rewinds.delete(box); band.style.willChange = ""; };
}

// Wo die Maus steht. Danach, nicht nach :hover, fragt wander(): Wählt man ein Design, baut die Auswahl ihre Knöpfe
// neu auf, das Band zieht in den neuen um. Firefox gibt dem neuen Knopf sein :hover erst ein Bild später, und das Band
// spränge so lange zurück und liefe danach von vorn an. elementFromPoint kennt den neuen Knopf sofort
let mouse = null;
addEventListener("pointermove", (e) => { mouse = e.pointerType === "mouse" ? [e.clientX, e.clientY] : null; }, { capture: true, passive: true });
document.addEventListener("mouseleave", () => { mouse = null; }); // aus dem Fenster
function underMouse(box) {
  const choice = box.closest(".choice");
  return !!choice && !!mouse && document.elementFromPoint(...mouse)?.closest(".choice") === choice;
}

// Zieht das Band nach links, solange on() gilt (sonst: solange die Maus auf dem Knopf ist), und spult es dann zurück
export function wander(box, on = () => underMouse(box)) {
  if (wandering.has(box) || calm.matches) return;
  wandering.add(box);
  const band = box.firstChild, loop = loopOf(box);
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
    x = (x + speed * dt) % loop;
    band.style.transform = `translateX(${-x}px)`;
    requestAnimationFrame(step);
  });
}
