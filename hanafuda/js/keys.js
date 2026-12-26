// Tastenkürzel am Desktop. Hier steht, was überall, auf der Startseite, in der Sammlung und in den Fragen am Tisch gilt; was am Spieltisch
// mit den Karten geschieht, macht key() in js/game-table.js. Die Übersicht für den Menschen steht in index.html, Einstellungen, Seite
// „tasten“; die Taste ? schlägt sie auf. Kommt hier etwas dazu, dann auch dort, in allen Sprachen.
// Buchstaben gelten in allen Sprachen gleich. Ziffern nach ihrem Platz auf der Tastatur: In Frankreich brauchen sie sonst die Umschalttaste
const $ = (id) => document.getElementById(id);
export const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
export const digit = (e) => +(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1] ?? 0);

const middle = (node) => { const { x, y, width, height } = node.getBoundingClientRect(); return [x + width / 2, y + height / 2]; };
// Das nächste Element von from aus in diese Richtung; undefined, wenn dort keines mehr ist
export function toward(from, list, [dx, dy]) {
  const [x, y] = middle(from);
  let best, least = Infinity;
  for (const node of list) {
    if (node === from) continue;
    const [u, v] = middle(node), along = (u - x) * dx + (v - y) * dy, aside = Math.abs((u - x) * dy) + Math.abs((v - y) * dx);
    if (along < 4 || aside > along * 2.5) continue;
    if (along + aside * 2 < least) { least = along + aside * 2; best = node; }
  }
  return best;
}

const HOME = { k: "koikoiBtn", h: "hachihachiBtn", c: "collectionBtn", s: "shopBtn", a: "achievementsBtn" };
const shown = (node) => node.offsetParent !== null && !node.disabled;
const typing = (node) => !!node?.matches?.("textarea, select, [contenteditable], input:not([type=checkbox], [type=radio])");

// table(): der Spieltisch oder null · help(): schlägt die Übersicht auf · settings(): öffnet die Einstellungen · music(): Musik an oder aus
export function setupKeys({ table, help, settings, music }) {
  // Pfeile gehen durch die Knöpfe; ist noch keiner dran, kommt der erste
  function roam(e, list) {
    const step = STEPS[e.key], nodes = list.filter(shown);
    if (!step || !nodes.length) return false;
    const next = nodes.includes(document.activeElement) ? toward(document.activeElement, nodes, step) : nodes[0];
    next?.focus();
    next?.scrollIntoView({ block: "nearest" });
    return true;
  }
  const press = (button) => { if (!button || !shown(button)) return false; button.click(); return true; };

  // In einem Fenster gilt nur, was dort zu sehen ist
  function inDialog(dialog, e) {
    if (dialog.id === "gameDialog" || dialog.id === "winDialog") {
      const buttons = [...dialog.querySelectorAll(".game-buttons button, .actions button")];
      return press(buttons.find((b) => b.dataset.key === e.key.toLowerCase())) || roam(e, buttons);
    }
    if (dialog.id !== "viewer") return false;
    const n = digit(e);
    if (n) return press($("viewerModes").querySelectorAll("button")[n - 1]);
    return roam(e, [...$("viewerGrid").querySelectorAll("button"), ...$("viewerQuiz").querySelectorAll("button")]);
  }

  addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || typing(e.target) || (e.repeat && !STEPS[e.key])) return;
    const open = [...document.querySelectorAll("dialog[open]")].at(-1), home = document.documentElement.dataset.view === "home", key = e.key.toLowerCase();
    let done;
    if (open) done = inDialog(open, e);
    else if (key === "?") done = help();
    else if (key === ",") done = settings();
    else if (key === "m") done = music();
    else if (home) done = press($(HOME[key])) || roam(e, [...document.querySelectorAll(".home .btn")]);
    else done = table()?.key(e);
    if (!done) return;
    e.preventDefault();
    document.documentElement.dataset.keys = ""; // Fokusring zeigen, auch nach einem Pfeil, s. app.js
  });
}
