// Shoji-Türen vor der Gegnerwahl. Sie schließen sich vor dem, was zu sehen ist, und wenn sie wieder aufgleiten, steht dahinter das
// andere: auf dem Hinweg die Wahl (enter), auf dem Rückweg das Hauptmenü (leave). Wischt man die Wahl nach unten weg, stehen sie schon
// geschlossen dahinter (behind). Beide Türen sind ein Bild, jede zeigt ihre Hälfte davon. Gezeichnet hat sie tools/shoji/, in
// mehreren Formen und für Tag und Nacht.
import { play } from "./sound.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
// Breite durch Höhe je Bild. Es füllt den Bildschirm ganz, auch ein wenig gestreckt: Genommen wird das nächste, damit die Sonne rund bleibt
const SHAPES = { hoch: .56, tablet: .72, "quer-140": 1.4, "quer-156": 1.56, "quer-174": 1.74, "quer-194": 1.94, "quer-216": 2.16, "quer-241": 2.41 };
const SHUT = 340, REST = 120, OPEN = 700; // Millisekunden. tuerzu.wav schlägt nach SHUT an

const pictures = new Map(); // Bild → { stage, doors, ready }
let running = null; // beendet, was gerade läuft, sofort

function shape() {
  const off = (name) => Math.abs(Math.log(innerWidth / innerHeight / SHAPES[name]));
  return Object.keys(SHAPES).reduce((best, name) => (off(name) < off(best) ? name : best));
}
function build() {
  const name = `${shape()}${document.documentElement.dataset.theme === "dark" ? "-nacht" : ""}`;
  if (pictures.has(name)) return pictures.get(name);
  const stage = document.createElement("div"), entry = { stage, ready: false };
  stage.className = "doors";
  stage.setAttribute("aria-hidden", "true");
  entry.doors = [0, 1].map(() => {
    const door = document.createElement("div"), img = new Image();
    door.className = "door";
    img.alt = "";
    img.draggable = false;
    img.src = new URL(`../backgrounds/shoji/${name}.webp`, import.meta.url).pathname;
    door.append(img);
    stage.append(door);
    return door;
  });
  stage.addEventListener("click", (e) => { e.stopPropagation(); running?.(); }); // wer nicht warten will, tippt
  Promise.all(entry.doors.map((d) => d.firstChild.decode())).then(() => { entry.ready = true; }, () => pictures.delete(name));
  pictures.set(name, entry);
  return entry;
}

// Lädt das passende Bild schon vorher, auch wenn sich danach die Größe oder das Erscheinungsbild ändert
export function prepareDoors() {
  build();
  let wait;
  addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(build, 250); }); // nicht jede Form, die beim Ziehen am Fenster vorbeikommt
  new MutationObserver(build).observe(document.documentElement, { attributeFilter: ["data-theme"] });
}

// Sind sie gezeichnet, und ist Bewegung erwünscht?
export const doorsReady = () => !calm.matches && build().ready;
export const doorsRunning = () => !!running;
export const skipDoors = () => running?.();

// Stellt die Türen in den Dialog, geschlossen, hinter oder vor seinen Inhalt. Solange er .behind trägt, ist vom Dialog nichts zu sehen.
// shut() und open() liefern, ob sie bis zum Ende liefen; end() räumt auf und ruft atEnd(), drop() räumt nur auf
function stand(dialog, atEnd, below = false) {
  running?.();
  const { stage, doors } = build();
  let moves = [], over = false;
  async function slide(from, to, options) {
    const before = moves;
    moves = doors.map((d, i) => d.animate({ transform: [from, to].map((x) => `translateX(${i ? x : -x}%)`) }, { fill: "both", ...options }));
    before.forEach((m) => m.cancel());
    try { await Promise.all(moves.map((m) => m.finished)); } catch { return false; }
    return !over;
  }
  function drop() {
    if (over) return;
    over = true;
    running = null;
    dialog.removeEventListener("close", drop);
    stage.remove();
    moves.forEach((m) => m.cancel());
  }
  function end() {
    if (over) return;
    atEnd();
    drop();
    dialog.classList.remove("behind");
  }
  stage.classList.toggle("below", below);
  dialog.append(stage);
  dialog.addEventListener("close", below ? drop : end);
  running = below ? drop : end;
  return {
    drop,
    end,
    shut() { play("tuerzu"); return slide(104, 0, { duration: SHUT, easing: "cubic-bezier(.5, 0, .75, .6)" }); },
    open() { running = end; play("tuerauf", { delay: REST }); return slide(0, 104, { duration: OPEN, delay: REST, easing: "cubic-bezier(.6, 0, .2, 1)" }); },
  };
}

// Der Dialog ist schon offen, aber bis die Türen zu sind, nicht zu sehen. onShut(): Jetzt gleiten sie auf
export async function enter(dialog, onShut) {
  let shown = false;
  const show = () => {
    if (shown) return;
    shown = true;
    dialog.classList.remove("behind");
    if (dialog.open) onShut();
  };
  const doors = stand(dialog, show);
  dialog.classList.add("behind");
  if (!await doors.shut()) return;
  show();
  if (await doors.open()) doors.end();
}

// Türen zu, Dialog weg, Türen auf. Geschlossen wird er erst zum Schluss, denn die Türen stehen in ihm
export async function leave(dialog) {
  const doors = stand(dialog, () => { if (dialog.open) dialog.close(); });
  if (!await doors.shut()) return;
  dialog.classList.add("behind");
  if (await doors.open()) doors.end();
}

// Geschlossen hinter dem Inhalt. drop(): doch nicht · open(): Der Inhalt ist weg, sie gleiten auf, und der Dialog schließt
export function behind(dialog) {
  const doors = stand(dialog, () => { if (dialog.open) dialog.close(); }, true);
  return {
    drop: doors.drop,
    async open() {
      dialog.classList.add("behind");
      if (await doors.open()) doors.end();
    },
  };
}
