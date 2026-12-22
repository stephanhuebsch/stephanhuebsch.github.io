// Schriftprobe: mit ← und → (oder in den Einstellungen) durch die Schriften schalten.
// Vorübergehend, bis eine Schrift feststeht. Die Schriften selbst stehen oben in style.css.
import * as store from "./store.js";

const FONTS = [
  { id: "geist", name: "Geist" },
  { id: "figtree", name: "Figtree" },
  { id: "bricolage", name: "Bricolage Grotesque" },
  { id: "alegreya", name: "Alegreya Sans" },
  { id: "zenmaru", name: "Zen Maru Gothic" },
  { id: "fraunces", name: "Fraunces" },
];

const $ = (id) => document.getElementById(id);
const index = () => Math.max(0, FONTS.findIndex((f) => f.id === store.get("font")));
const label = () => `${FONTS[index()].name} (${index() + 1} von ${FONTS.length})`;
let timer = 0;

function apply() {
  document.documentElement.style.setProperty("--sans", `"${FONTS[index()].name}", system-ui, sans-serif`);
  $("fontName").textContent = label();
}

function step(by) {
  store.set("font", FONTS[(index() + by + FONTS.length) % FONTS.length].id);
  apply();
}

// Kurz den Namen einblenden; als Popover liegt er auch über offenen Dialogen
function announce() {
  const toast = $("fontToast");
  toast.textContent = label();
  if (toast.matches(":popover-open")) toast.hidePopover();
  toast.showPopover?.();
  clearTimeout(timer);
  timer = setTimeout(() => toast.hidePopover?.(), 1800);
}

export function setupFonts() {
  apply();
  $("fontPrev").addEventListener("click", () => step(-1));
  $("fontNext").addEventListener("click", () => step(1));
  addEventListener("keydown", (e) => {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -1 : 1);
    announce();
  });
}
