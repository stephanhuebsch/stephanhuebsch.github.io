// Gemeinsam für die Auswahlseiten: Liste aller Hintergründe, Blättern zwischen Übersicht und Vorschau.
import { BACKGROUNDS } from "./designs.js";

// Vorschläge, noch nicht in der App. Aussehen in hintergruende.css
export const NEW_BACKGROUNDS = [
  { id: "spielmatte", name: "Spielmatte" },
  { id: "koiteich", name: "Koiteich" },
  { id: "fuji", name: "Roter Fuji" },
  { id: "bambus", name: "Bambushain" },
  { id: "kirschzweig", name: "Kirschzweig" },
  { id: "herbstlaub", name: "Herbstlaub" },
  { id: "steingarten", name: "Steingarten" },
  { id: "goldrisse", name: "Goldrisse" },
  { id: "pfeilfedern", name: "Pfeilfedern" },
  { id: "laternen", name: "Laternen" },
];

const $ = (id) => document.getElementById(id);

// Runde Knöpfe für alle Hintergründe. Gibt eine Funktion zurück, die zum nächsten wechselt
export function setupBackgroundPicker(box, onPick) {
  const all = [...BACKGROUNDS, ...NEW_BACKGROUNDS];
  let index = 0;
  const buttons = all.map(({ id, name }, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.bg = id;
    b.title = name;
    b.setAttribute("aria-label", `Hintergrund ${name}`);
    b.addEventListener("click", () => pick(i));
    return b;
  });
  function pick(i) {
    index = i;
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    onPick(all[i].id);
  }
  box.append(...buttons);
  pick(0);
  return () => pick((index + 1) % all.length);
}

// Übersicht (#overview) und Vorschau (#preview) hängen an der Adresse: #3 oder #3-spiel.
// show({ index, view }) zeichnet die Vorschau, show(null) räumt sie weg. first: Nummer des ersten Eintrags
export function setupChooser({ names, first = 1, show }) {
  function read() {
    const [, number, play] = location.hash.match(/^#(\d+)(-spiel)?$/) || [];
    return names[number - first] ? { index: number - first, view: play ? "spiel" : "start" } : null;
  }
  const address = (index, view) => `#${index + first}${view === "spiel" ? "-spiel" : ""}`;
  function update() {
    const at = read();
    $("overview").hidden = !!at;
    $("preview").hidden = !at;
    if (at) $("name").textContent = names[at.index];
    show(at);
  }
  function step(by) {
    const at = read();
    if (!at) return;
    history.replaceState(null, "", address((at.index + by + names.length) % names.length, at.view));
    update();
  }
  function back() {
    const at = read();
    if (!at) return;
    history.replaceState(null, "", at.view === "spiel" ? address(at.index, "start") : location.pathname + location.search);
    update();
  }
  $("prevBtn").addEventListener("click", () => step(-1));
  $("nextBtn").addEventListener("click", () => step(1));
  $("backBtn").addEventListener("click", back);
  addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "Escape") back();
  });
  addEventListener("hashchange", update);
  update();
  return { open: (index, view) => { location.hash = address(index, view); }, read };
}

// Fokusring nur bei Tastaturbedienung (s. style.css)
addEventListener("keydown", (e) => { if (!e.key.startsWith("Arrow")) document.documentElement.dataset.keys = ""; }, true);
addEventListener("pointerdown", () => { delete document.documentElement.dataset.keys; }, true);
