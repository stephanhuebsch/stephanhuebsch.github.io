// Shoji-Türen vor der Gegnerwahl: Sie schließen sich vor der Startseite, und wenn sie wieder aufgleiten, steht dahinter die Wahl.
// Beide Türen sind ein Bild, jede zeigt ihre Hälfte davon. Gezeichnet hat sie tools/shoji/, hoch und quer, für Tag und Nacht.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const upright = matchMedia("(orientation: portrait)");
const SHUT = 340, REST = 120, OPEN = 700; // Millisekunden

const pictures = new Map(); // Bild → { stage, doors, ready }
let running = null; // beendet den laufenden Auftritt sofort

function build() {
  const name = `${upright.matches ? "hoch" : "quer"}${document.documentElement.dataset.theme === "dark" ? "-nacht" : ""}`;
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

// Lädt das passende Bild schon vorher, auch nach dem Drehen und wenn das Erscheinungsbild wechselt
export function prepareDoors() {
  build();
  upright.addEventListener("change", build);
  new MutationObserver(build).observe(document.documentElement, { attributeFilter: ["data-theme"] });
}

// Sind sie gezeichnet, und ist Bewegung erwünscht?
export const doorsReady = () => !calm.matches && build().ready;

// Der Dialog ist schon offen, aber bis die Türen zu sind, nicht zu sehen (.behind). onShut(): Jetzt gleiten sie auf
export async function slideDoors(dialog, onShut) {
  running?.();
  const { stage, doors } = build();
  let moves = [], over = false;
  const slide = (from, to, options) => {
    moves = doors.map((d, i) => d.animate({ transform: [from, to].map((x) => `translateX(${i ? x : -x}%)`) }, { fill: "both", ...options }));
    return Promise.all(moves.map((m) => m.finished));
  };
  const show = () => { if (dialog.classList.contains("behind")) { dialog.classList.remove("behind"); if (dialog.open) onShut(); } };
  const end = () => {
    if (over) return;
    over = true;
    running = null;
    dialog.removeEventListener("close", end);
    show();
    stage.remove();
    moves.forEach((m) => m.cancel());
  };
  running = end;
  dialog.classList.add("behind");
  dialog.append(stage);
  dialog.addEventListener("close", end);
  try {
    await slide(104, 0, { duration: SHUT, easing: "cubic-bezier(.5, 0, .75, .6)" });
    if (over) return;
    show();
    const before = moves;
    const opening = slide(0, 104, { duration: OPEN, delay: REST, easing: "cubic-bezier(.6, 0, .2, 1)" });
    before.forEach((m) => m.cancel());
    await opening;
    end();
  } catch { /* abgebrochen, s. end() */ }
}
