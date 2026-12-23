// Steingarten: Mit gedrückter Taste zieht man mit dem Rechen neue Spuren in den Kies. Sie bleiben, bis man den Hintergrund,
// das Erscheinungsbild oder die Größe des Fensters ändert.
// Der Garten selbst ist ein Bild wie die anderen Hintergründe (js/prints.js). Darüber liegt beim Rechen eine Ebene (.raked) aus
// einer Zeichenfläche für die Spuren und, obenauf, den Steinen, damit die Spuren unter ihnen hindurchlaufen.
import { drawPrint, layout, onPicture, picture } from "./backdrop.js";
import { BUSY, rand } from "./motion.js";
import * as store from "./store.js";

const phone = matchMedia("(hover: none) and (pointer: coarse)"); // dort ist die Kopfzeile eine deckende Leiste

// ---------- Steine ----------
// Für das Zubehör (js/trays.js): Kreise um die Steine, mit rings auch um die inneren Ringe im Kies
export function stoneCircles({ W, H, y }, rings) {
  const { s, groups } = layout(W, H);
  return groups.map((g) => ({ x: g.x + g.ox * s, y: y + g.y + .12 * s, r: s * 1.35 + (rings ? g.rings * GAP * .4 : 0) }));
}
const onStone = (x, y) => {
  const { s, groups } = layout(picture().W, picture().H);
  return groups.some((g) => g.stones.some(([, dx, dy, size]) => Math.hypot(x - g.x - dx * s, (y - g.y - dy * s) * 1.6) < size * s));
};

// ---------- Rechen ----------
const TINES = 6, GAP = 13; // Zinken und Abstand der Rillen, wie im Bild
const HANDLE = 16; // so weit wird der Rechen hinter dem Zeiger hergezogen

let raked = null; // die Ebene: { el, down(e), move(e), up() }
let building = null; // Versprechen darauf, solange sie entsteht
let waiting = null; // Zeigerbewegungen aus dieser Zeit

function clear() {
  building = null;
  raked?.el.remove();
  raked = null;
}

function build() {
  const at = picture();
  return building ||= drawPrint({ ...at, parts: true }).then((parts) => {
    if (picture() !== at) return null;
    return (raked = sand(at, parts));
  }).catch(() => { building = null; return null; });
}

function sand({ W, H, k, y: top }, { smooth, groove, edge, stones }) {
  const el = Object.assign(document.createElement("div"), { className: "raked" });
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = `top:${top}px;width:${W}px;height:${H}px`;
  const [canvas, rocks] = [0, 1].map(() => Object.assign(document.createElement("canvas"), { width: smooth.width, height: smooth.height }));
  el.append(canvas, rocks);
  const c = canvas.getContext("2d");
  // Sand, Rille und Lichtkante sind deckende Muster aus dem Bild selbst: Mit durchsichtigen Farben sähe man jede Stelle, an
  // der zwei Striche einander überlappen
  const pattern = (image) => {
    const p = c.createPattern(image, "no-repeat");
    p.setTransform(new DOMMatrix().scale(1 / k));
    image.close();
    return p;
  };
  const plain = pattern(smooth), dark = pattern(groove), light = pattern(edge);
  c.scale(k, k);
  c.lineJoin = "round";
  c.lineCap = "butt";

  let rake = null; // { x, y, poses }
  const half = TINES * GAP / 2;
  const tine = (pose, i, dx = 0, dy = 0) => { const o = (i - (TINES - 1) / 2) * GAP + pose.shake[i]; return [pose.x - pose.dy * o + dx, pose.y + pose.dx * o + dy]; };
  function pull(x, y) {
    const dx = x - rake.x, dy = y - rake.y, far = Math.hypot(dx, dy);
    if (far < HANDLE + 1.5) return;
    if (!el.isConnected) { // erst mit der ersten Spur, dann deckt sie sich mit dem Bild darunter
      rocks.getContext("2d").drawImage(stones, 0, 0);
      stones.close();
      document.getElementById("trays").before(el);
    }
    const pose = { dx: dx / far, dy: dy / far, x: x - dx / far * HANDLE, y: y - dy / far * HANDLE };
    // Jede Zinke zittert für sich ein wenig, wie von Hand gezogen
    pose.shake = Array.from({ length: TINES }, (_, i) => (rake.poses.at(-1)?.shake[i] || 0) * .82 + rand(-.6, .6));
    if (!rake.poses.length) rake.poses.push({ ...pose, x: rake.x, y: rake.y });
    rake.x = pose.x;
    rake.y = pose.y;
    rake.poses.push(pose);
    if (rake.poses.length > 4) rake.poses.shift();
    const a = rake.poses.at(-2), b = pose, side = (q, s, back = 0) => [q.x - q.dy * half * s - q.dx * back, q.y + q.dx * half * s - q.dy * back];
    c.fillStyle = plain;
    c.beginPath();
    c.moveTo(...side(a, -1, 1));
    c.lineTo(...side(b, -1));
    c.lineTo(...side(b, 1));
    c.lineTo(...side(a, 1, 1));
    c.fill();
    // Rillen über die letzten Schritte neu ziehen, damit sie an den Nähten durchgehen
    const lines = (style, width, ox, oy) => {
      c.strokeStyle = style;
      c.beginPath();
      for (let i = 0; i < TINES; i++) rake.poses.forEach((q, j) => (j ? c.lineTo(...tine(q, i, ox, oy)) : c.moveTo(...tine(q, i, ox, oy))));
      c.lineWidth = width;
      c.stroke();
    };
    lines(light, 2.5, -.6, -4);
    lines(dark, 4, 0, 0);
  }
  return {
    el,
    down(e) { rake = { x: e.clientX, y: e.clientY - top, poses: [] }; },
    move(e) {
      if (!rake) return;
      const all = e.getCoalescedEvents?.() || []; // alle Zwischenpunkte, sonst wird ein schneller Bogen eckig
      for (const m of all.length ? all : [e]) {
        const x = m.clientX, y = m.clientY - top, x0 = rake.px ?? rake.x, y0 = rake.py ?? rake.y, n = Math.ceil(Math.hypot(x - x0, y - y0) / 10);
        for (let i = 1; i <= n; i++) pull(x0 + (x - x0) * i / n, y0 + (y - y0) * i / n);
        rake.px = x;
        rake.py = y;
      }
    },
    up() {
      if (rake?.poses.length > 3) store.reach("kies"); // sonst war es nur ein Tipp
      rake = null;
    },
  };
}

// Tabletts stehen über dem Hintergrund, fangen aber keine Klicks ab
const onTray = (x, y) => [...document.querySelectorAll(".tray:not(.away)")].some((t) => {
  const b = t.getBoundingClientRect();
  return b.width && Math.hypot(x - b.left - b.width / 2, y - b.top - b.height / 2) < b.width * .47;
});

const open = () => picture()?.id === "steingarten";

export function setupGarden() {
  let held = null; // Zeiger, der gerade gedrückt ist
  document.addEventListener("pointerdown", async (e) => {
    const at = e.target;
    if (!open() || e.button !== 0 || !e.isPrimary || !(at instanceof Element) || at.closest(BUSY)) return;
    if (phone.matches && at.closest(".bar")) return;
    if (document.querySelector("dialog[open]") || onTray(e.clientX, e.clientY) || onStone(e.clientX, e.clientY - picture().y)) return;
    held = e.pointerId;
    try { at.setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ } // sonst heben sich beim Darüberziehen die Karten
    const missed = waiting = [];
    const layer = raked || await build();
    if (waiting === missed) waiting = null;
    if (!layer) return;
    layer.down(e);
    missed.forEach((m) => layer.move(m));
    if (held !== e.pointerId) layer.up();
  });
  document.addEventListener("pointermove", (e) => {
    if (held !== e.pointerId) return;
    if (waiting) waiting.push(e);
    else raked?.move(e);
  }, { passive: true });
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, (e) => {
    if (held !== e.pointerId) return;
    held = null;
    if (!waiting) raked?.up();
  });
  // Ein neues Bild löscht die Spuren. Die Teile zum Rechen entstehen gleich danach in Ruhe, damit der erste Zug sofort wirkt
  onPicture(() => {
    clear();
    const at = picture();
    if (open()) setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { if (picture() === at) build(); }), 1200);
  });
}
