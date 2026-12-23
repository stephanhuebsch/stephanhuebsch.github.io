// Gemeinsames Handwerk für alles, was sich hinter den Karten bewegt: lebendige Hintergründe (js/scene.js) und Zubehör
// (js/accessory.js)
import { Spring } from "./table.js";

export const NS = "http://www.w3.org/2000/svg";
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const BUSY = "button, a, input, label, select, .card, .slot, dialog"; // hier gehört der Klick jemand anderem
export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, max) => Math.max(-max, Math.min(max, v));

// ---------- Bewegung ----------
const moving = new Set(); // Funktionen (dt) => noch in Bewegung?
let frame = 0, last = 0;
export function animate(step) {
  moving.add(step);
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}
function tick(now) {
  const dt = Math.min(.05, Math.max(.001, (now - last) / 1000));
  last = now;
  for (const step of [...moving]) if (!step(dt)) moving.delete(step);
  frame = moving.size ? requestAnimationFrame(tick) : 0;
}

// Etwas, das nach einem Stoß ausschwingt. springs: Name → [Straffheit, Dämpfung]; paint bekommt ihre Werte
export class Swinger {
  constructor(springs, paint) {
    this.springs = Object.fromEntries(Object.entries(springs).map(([name, [k, c]]) => [name, new Spring(0, k, c)]));
    this.paint = paint;
    this.step = (dt) => {
      const all = Object.values(this.springs), n = Math.ceil(dt / .012); // kleine Schritte, sonst schaukeln straffe Federn sich auf
      for (let i = 0; i < n; i++) all.forEach((s) => s.step(dt / n));
      const rest = all.every((s) => s.resting(s.eps ||= .02));
      if (rest) all.forEach((s) => s.jump(0));
      this.paint(this.values());
      return !rest;
    };
  }
  values() { return Object.fromEntries(Object.entries(this.springs).map(([name, s]) => [name, s.value])); }
  kick(speeds, delay = 0) {
    if (delay) {
      let left = delay;
      animate((dt) => (left -= dt) > 0 || (this.kick(speeds), false));
      return;
    }
    for (const [name, v] of Object.entries(speeds)) this.springs[name].velocity += v;
    animate(this.step);
  }
}

// ---------- Zeichnungen ----------
const texts = new Map(); // Datei → Versprechen auf ihren Text
export const load = (name) => {
  if (!texts.has(name)) {
    const text = fetch(new URL(`../backgrounds/${name}.svg`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(name); return r.text(); });
    text.catch(() => texts.delete(name));
    texts.set(name, text);
  }
  return texts.get(name);
};
let copies = 0;
export function drawing(text, className) {
  const id = `s${copies++}-`; // mehrere Zeichnungen im selben Dokument: ihre ids dürfen sich nicht in die Quere kommen
  const own = text.replace(/\bid="/g, `id="${id}`).replace(/url\(#/g, `url(#${id}`).replace(/href="#/g, `href="#${id}`);
  const svg = document.importNode(new DOMParser().parseFromString(own, "image/svg+xml").documentElement, true);
  svg.setAttribute("class", className);
  return svg;
}

// Klick in den Koordinaten eines Elements
export function inside(node, x, y) {
  const m = node.getScreenCTM();
  return m && new DOMPoint(x, y).matrixTransform(m.inverse());
}
// Trifft der Klick eine der Flächen? reach: so viele Pixel darf er danebenliegen
export function hits(shapes, x, y, reach) {
  const around = [[0, 0], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * Math.PI / 4) * reach, Math.sin(i * Math.PI / 4) * reach])];
  return shapes.some((shape) => around.some(([dx, dy]) => { const p = inside(shape, x + dx, y + dy); return p && shape.isPointInFill(p); }));
}
