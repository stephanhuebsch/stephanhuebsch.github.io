// Lebendige Hintergründe: Ein Klick auf Koi, Wasser, Blüten, Wolken oder Laternen bewegt sie kurz, im Steingarten
// zieht man mit gedrückter Taste neue Spuren in den Kies.
// Die Hintergründe sind Bilder in style.css. Erst beim ersten Klick tritt an die Stelle der beweglichen Bilder eine
// Ebene mit denselben Zeichnungen als echte Elemente (.scene): data-scene an <html> nimmt sie dort aus dem Hintergrund.
// Wo sie sitzen, steht deshalb in style.css zweimal: bei [data-bg="…"] und bei .scene.
import { Spring } from "./table.js";

const NS = "http://www.w3.org/2000/svg";
const root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const phone = matchMedia("(hover: none) and (pointer: coarse)"); // dort ist die Kopfzeile eine deckende Leiste
const BUSY = "button, a, input, label, select, .card, .slot, dialog"; // hier gehört der Klick jemand anderem
const texts = new Map(); // Datei → Versprechen auf ihren Text
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, max) => Math.max(-max, Math.min(max, v));

let scene = null; // { el, down(e), move?(e), up?(e) }
let building = null; // Versprechen auf die Ebene, solange sie entsteht
let waiting = null; // Zeigerbewegungen aus dieser Zeit

// ---------- Bewegung ----------
const moving = new Set(); // Funktionen (dt) => noch in Bewegung?
let frame = 0, last = 0;
function animate(step) {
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
class Swinger {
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
const load = (name) => {
  if (!texts.has(name)) {
    const text = fetch(new URL(`../backgrounds/${name}.svg`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(name); return r.text(); });
    text.catch(() => texts.delete(name));
    texts.set(name, text);
  }
  return texts.get(name);
};
let copies = 0;
function drawing(text, className) {
  const id = `s${copies++}-`; // mehrere Zeichnungen im selben Dokument: ihre ids dürfen sich nicht in die Quere kommen
  const own = text.replace(/\bid="/g, `id="${id}`).replace(/url\(#/g, `url(#${id}`).replace(/href="#/g, `href="#${id}`);
  const svg = document.importNode(new DOMParser().parseFromString(own, "image/svg+xml").documentElement, true);
  svg.setAttribute("class", className);
  return svg;
}
const veil = () => Object.assign(document.createElement("div"), { className: "veil" });
const groups = (svg) => [...svg.children].filter((n) => n.localName === "g" && n.hasAttribute("transform"));

// Klick in den Koordinaten eines Elements
function inside(node, x, y) {
  const m = node.getScreenCTM();
  return m && new DOMPoint(x, y).matrixTransform(m.inverse());
}
// Trifft der Klick eine der Flächen? reach: so viele Pixel darf er danebenliegen
function hits(shapes, x, y, reach) {
  const around = [[0, 0], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * Math.PI / 4) * reach, Math.sin(i * Math.PI / 4) * reach])];
  return shapes.some((shape) => around.some(([dx, dy]) => { const p = inside(shape, x + dx, y + dy); return p && shape.isPointInFill(p); }));
}

// ---------- Koiteich ----------
const LASTS = 2.4; // Sekunden, bis ein Ring verlaufen ist
// Ein Koi liegt in seiner Gruppe mit dem Kopf bei y = 0 und der Schwanzflosse bei etwa 300. Beim Schwimmen läuft eine
// Welle vom Kopf zum Schwanz durch alle Punkte seiner Zeichnung, dazu schlagen die vier Flossen um ihren Ansatz
class Koi {
  constructor(group) {
    this.group = group;
    this.base = group.getAttribute("transform");
    const paths = [...group.querySelectorAll("path")];
    // Körper und Flossen; ohne Schatten, Flecken und Glanzlicht
    this.shapes = paths.filter((p) => p.parentNode === group && p.getAttribute("fill") !== "none" && !p.hasAttribute("transform"));
    this.parts = paths.map((node) => {
      const d = node.getAttribute("d"), numbers = d.match(/-?(?:\d+\.?\d*|\.\d+)/g).map(Number);
      const fin = node.getAttribute("fill-opacity") === ".66" ? numbers.slice(0, 2) : null;
      return { node, d, numbers, gaps: d.split(/-?(?:\d+\.?\d*|\.\d+)/), fin };
    });
    const middle = this.parts.filter((p) => p.fin).reduce((sum, p) => sum + p.fin[0], 0) / 4;
    for (const p of this.parts) if (p.fin) p.side = p.fin[0] < middle ? -1 : 1;
    this.power = 0;
    this.phase = 0;
    this.rush = new Swinger({ y: [16, 5.5] }, ({ y }) => group.setAttribute("transform", y ? `${this.base} translate(0 ${(-y).toFixed(2)})` : this.base));
    this.step = (dt) => {
      this.time += dt;
      this.power += ((this.time < .7 ? 1 : 0) - this.power) * (1 - Math.exp(-dt * (this.time < .7 ? 9 : 2.2)));
      this.phase += dt * (6 + 9 * this.power);
      const on = this.time < .7 || this.power > .01;
      this.draw(on ? this.power : 0);
      return on;
    };
  }
  swim() {
    this.time = 0;
    this.rush.kick({ y: 85 });
    animate(this.step);
  }
  draw(power) {
    for (const { node, d, numbers, gaps, fin, side } of this.parts) {
      if (!power) { node.setAttribute("d", d); continue; }
      let out = gaps[0];
      const a = fin ? side * power * (.12 + .3 * Math.sin(this.phase * 1.25 + fin[1] * .012)) : 0, cos = Math.cos(a), sin = Math.sin(a);
      for (let i = 0; i < numbers.length; i += 2) {
        let x = numbers[i], y = numbers[i + 1];
        if (fin) {
          const dx = x - fin[0], dy = y - fin[1];
          x = fin[0] + dx * cos - dy * sin;
          y = fin[1] + dx * sin + dy * cos;
        }
        const far = Math.max(0, y) / 300;
        x += power * (2 + 26 * far * far) * Math.sin(y * .017 - this.phase);
        out += `${x.toFixed(1)}${gaps[i + 1] || " "}${y.toFixed(1)}${gaps[i + 2] || " "}`;
      }
      node.setAttribute("d", out);
    }
  }
}

// Ringe im Wasser: gezeichnete Kreise wie die um die Koi, die größer und dabei flacher werden. Jeder Tropfen hat seine
// eigene kleine Zeichenfläche: Eine so groß wie der Bildschirm müsste das Gerät in jedem Bild ganz neu übertragen
class Water {
  constructor(layer) {
    this.layer = layer;
    this.drops = [];
    this.step = (dt) => this.draw(dt);
  }
  drop(x, y, strength = 1) {
    if (this.drops.length > 11) this.drops.shift().canvas.remove();
    const size = .55 + .45 * strength, half = Math.ceil(Water.reach(LASTS) * size * 1.03) + 10, dpr = Math.min(2, devicePixelRatio || 1);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = half * 2 * dpr;
    canvas.style.cssText = `width:${half * 2}px;height:${half * 2}px;left:${Math.round(x) - half}px;top:${Math.round(y) - half}px`;
    this.layer.append(canvas);
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);
    c.lineCap = "round";
    this.drops.push({ canvas, c, x: half, y: half, size, strength, age: 0, turn: rand(0, 7), wave: rand(0, 7), gaps: Array.from({ length: 5 }, () => [rand(.7, 1.7), rand(.05, .22)]) });
    animate(this.step);
  }
  draw(dt) {
    for (const d of this.drops) {
      d.age += dt;
      d.c.clearRect(0, 0, d.x * 2, d.y * 2);
      for (let i = 0; i < 4; i++) {
        const t = d.age - i * .2;
        if (t <= 0 || t > LASTS) continue;
        const high = d.strength * (1 - i * .2) * Math.exp(-t * 1.55) * Math.min(1, t * 9) * Math.min(1, (LASTS - t) * 3);
        if (high > .008) this.ring(d.c, d, Water.reach(t) * d.size, i, high);
      }
      if (d.age > LASTS + .6) d.canvas.remove();
    }
    this.drops = this.drops.filter((d) => d.canvas.isConnected);
    return this.drops.length > 0;
  }
  // Wie weit die Welle nach t Sekunden ist: anfangs schnell, dann gemächlicher
  static reach(t) { return 6 + 210 * (1 - Math.exp(-t * .85)); }
  ring(c, d, r, i, high) {
    const at = (a, k) => { const q = (r + k) * (1 + .014 * Math.sin(3 * a + d.wave + i) + .009 * Math.sin(5 * a - d.wave)); return [d.x + Math.cos(a) * q, d.y + Math.sin(a) * q]; };
    const arc = (from, to, k) => {
      const n = Math.max(3, Math.ceil((to - from) * (5 + r / 14)));
      c.beginPath();
      for (let j = 0; j <= n; j++) c.lineTo(...at(from + (to - from) * j / n, k));
      c.stroke();
    };
    const wide = 1.6 + r * .011; // beim Ausbreiten breiter und blasser: Die Welle verläuft
    c.strokeStyle = `rgb(2 19 24 / ${(high * .5).toFixed(3)})`;
    c.lineWidth = wide * 1.7;
    arc(0, Math.PI * 2, -wide * 1.5);
    c.strokeStyle = `rgb(205 244 236 / ${(high * .8).toFixed(3)})`;
    c.lineWidth = wide;
    let a = d.turn + i * 1.9;
    const total = d.gaps.reduce((sum, [on, off]) => sum + on + off, 0), full = Math.PI * 2 / total;
    for (const [on, off] of d.gaps) {
      arc(a, a + on * full, 0);
      a += (on + off) * full;
    }
  }
}

function pond(el, [upper, lower, lilies]) {
  const svgs = [drawing(upper, "koi-oben"), drawing(lower, "koi-unten"), drawing(lilies, "seerosen")];
  const rings = Object.assign(document.createElement("div"), { className: "rings" });
  el.append(...svgs, rings, veil());
  const all = svgs.flatMap(groups);
  const fish = all.filter((g) => g.querySelector("clipPath")).map((g) => new Koi(g));
  const pads = all.filter((g) => !g.querySelector("clipPath")).map((g) => {
    const base = g.getAttribute("transform");
    return { g, swing: new Swinger({ x: [46, 2.6], y: [46, 2.6], turn: [30, 2.2] }, ({ x, y, turn }) => g.setAttribute("transform", x || y || turn ? `translate(${x.toFixed(2)} ${y.toFixed(2)}) ${base} rotate(${turn.toFixed(2)})` : base)) };
  });
  const water = new Water(rings);
  // Die Welle schaukelt Seerosen, an denen sie vorbeikommt
  const rock = (x, y, strength) => {
    for (const { g, swing } of pads) {
      const m = g.getScreenCTM(), dx = m.e - x, dy = m.f - y, far = Math.hypot(dx, dy);
      if (far > 190) continue;
      const push = strength * 34 * (1 - far / 210), delay = far < 12 ? 0 : -Math.log(1 - Math.min(.97, (far - 6) / 210)) / .85;
      swing.kick({ x: dx / (far || 1) * push, y: dy / (far || 1) * push, turn: clamp(dx, 1) * push * .7 }, delay);
    }
  };
  let trail = null;
  return {
    down(e) {
      const koi = fish.find((k) => hits(k.shapes, e.clientX, e.clientY, 9));
      if (koi) return koi.swim();
      water.drop(e.clientX, e.clientY);
      rock(e.clientX, e.clientY, 1);
      trail = [e.clientX, e.clientY];
      return true;
    },
    // Finger durchs Wasser ziehen
    move(e) {
      if (!trail || Math.hypot(e.clientX - trail[0], e.clientY - trail[1]) < 46) return;
      trail = [e.clientX, e.clientY];
      water.drop(...trail, .5);
      rock(...trail, .3);
    },
    up() { trail = null; },
  };
}

// ---------- Kirschzweig ----------
function blossoms(el, [upper, lower]) {
  const svgs = [drawing(upper, "zweig-oben"), drawing(lower, "zweig-unten")];
  const air = Object.assign(document.createElement("div"), { className: "petals" });
  el.append(...svgs, air, veil());
  const flowers = svgs.flatMap(groups).map((g) => {
    const base = g.getAttribute("transform");
    return { g, swing: new Swinger({ turn: [210, 5], size: [260, 9] }, ({ turn, size }) => g.setAttribute("transform", turn || size ? `${base} rotate(${turn.toFixed(2)}) scale(${(1 + size / 100).toFixed(4)})` : base)) };
  });
  const place = ({ g }) => { const m = g.getScreenCTM(); return { x: m.e, y: m.f, r: Math.hypot(m.a, m.b) }; };

  // Ein Blütenblatt löst sich und schaukelt zu Boden
  function shed(flower, { x, y, r }) {
    if (air.childElementCount > 8) return;
    const petal = document.createElementNS(NS, "svg"), side = Math.random() < .5 ? -1 : 1, fall = rand(130, 210);
    petal.setAttribute("viewBox", "-.6 -1.1 1.2 1.2");
    petal.append(...[...flower.g.querySelector("g").children].map((n) => n.cloneNode()));
    petal.style.cssText = `left:${x - r * .5}px;top:${y - r * .5}px;width:${r}px;height:${r}px`;
    air.append(petal);
    const steps = Array.from({ length: 9 }, (_, i) => {
      const f = i / 8;
      return {
        transform: `translate(${side * (40 * f + 20 * Math.sin(f * 9))}px, ${fall * f * (.55 + .45 * f)}px) rotate(${side * (200 * f + 35 * Math.sin(f * 9))}deg) scale(${.8 - .15 * f}, ${.8 - .35 * Math.abs(Math.sin(f * 7))})`,
        opacity: f < .7 ? 1 : (1 - f) / .3,
      };
    });
    petal.animate(steps, { duration: rand(2400, 3200), easing: "linear" }).finished.catch(() => {}).then(() => petal.remove());
  }

  return {
    down(e) {
      const near = flowers.map((f) => ({ f, at: place(f) })).map((n) => ({ ...n, far: Math.hypot(n.at.x - e.clientX, n.at.y - e.clientY) }));
      const hit = near.filter((n) => n.far < Math.max(18, n.at.r * 1.05)).sort((a, b) => a.far - b.far)[0];
      if (!hit) return;
      const side = e.clientX < hit.at.x ? 1 : -1;
      hit.f.swing.kick({ turn: side * 300, size: 150 });
      shed(hit.f, hit.at);
      // Der Zweig gibt den Stoß weiter
      for (const n of near) {
        const far = Math.hypot(n.at.x - hit.at.x, n.at.y - hit.at.y);
        if (n !== hit && far < hit.at.r * 4) n.f.swing.kick({ turn: side * 110 * (1 - far / (hit.at.r * 4)) }, far / 700);
      }
    },
  };
}

// ---------- Roter Fuji ----------
function sky(el, [text]) {
  const svg = drawing(text, "berg");
  el.append(svg, veil());
  const layer = svg.querySelector('g[fill="#f2ece0"], g[fill="#5b6a98"]'); // alle Wolken, je eine Form mit drei Streifen
  const paths = [...layer.children], clouds = [];
  for (let i = 0; i < paths.length; i += 4) {
    const parts = paths.slice(i, i + 4), box = parts[0].getBBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    clouds.push({
      parts, cx, cy,
      // Die Streifen hinken der Wolke etwas nach
      swings: parts.map((p, j) => new Swinger({ x: [5.5 - j * .7, 2.9 - j * .15], stretch: [9, 3.4] }, ({ x, stretch }) => {
        if (x || stretch) p.setAttribute("transform", `translate(${(x + cx).toFixed(2)} ${cy}) scale(${(1 + stretch / 100).toFixed(4)} ${(1 - stretch / 260).toFixed(4)}) translate(${-cx} ${-cy})`);
        else p.removeAttribute("transform");
      })),
    });
  }
  const mountain = [...svg.querySelectorAll('path[fill^="url(#"]')].at(-1);
  const blow = (cloud, side, force, delay = 0) => cloud.swings.forEach((s, j) => s.kick({ x: side * force * (1 + j * .12), stretch: force * .16 }, delay + j * .05));
  return {
    down(e) {
      if (mountain && hits([mountain], e.clientX, e.clientY, 0)) return;
      const hit = clouds.findLast((c) => hits([c.parts[0]], e.clientX, e.clientY, 12));
      if (!hit) return;
      const p = inside(hit.parts[0], e.clientX, e.clientY), side = p.x > hit.cx ? -1 : 1;
      blow(hit, side, 190);
      for (const c of clouds) { // ein Hauch davon erreicht die Nachbarn
        const far = Math.hypot(c.cx - hit.cx, (c.cy - hit.cy) * 2.5);
        if (c !== hit && far < 260) blow(c, side, 70 * (1 - far / 260), far / 1100);
      }
    },
  };
}

// ---------- Laternen ----------
function lanterns(el, [front, back]) {
  const all = [];
  const row = (text, className, width, shift) => {
    const byPlace = new Map();
    for (let i = 0; i * width + shift < innerWidth; i++) {
      const svg = drawing(text, className);
      svg.style.left = `${i * width + shift}px`;
      el.append(svg);
      for (const g of groups(svg)) {
        const base = g.getAttribute("transform"), x = parseFloat(base.slice(10)) + i * width;
        const cord = Math.abs(parseFloat(g.querySelector('path[stroke="#120a12"]').getAttribute("d").slice(3)));
        // Die Laterne an der Naht ist in beiden Bildern gezeichnet und schwingt in beiden gleich
        const key = [...byPlace.keys()].find((k) => Math.abs(k - x) < 2) ?? x;
        if (!byPlace.has(key)) byPlace.set(key, []);
        byPlace.get(key).push({ g, base, cord });
      }
    }
    for (const [x, copies] of byPlace) {
      const big = copies[0].cord / 46.2;
      all.push({
        x: x + shift, copies, big, className,
        swing: new Swinger({ turn: [44 / Math.sqrt(big), 1.5] }, ({ turn }) => copies.forEach(({ g, base, cord }) => g.setAttribute("transform", turn ? `${base} rotate(${turn.toFixed(2)} 0 ${-cord})` : base))),
      });
    }
  };
  row(back, "laternen-hinten", 1170, -58);
  el.append(veil());
  row(front, "laternen-vorn", 1404, 0);
  return {
    down(e) {
      const hit = all.findLast((l) => l.copies.some(({ g, cord }) => {
        const p = inside(g, e.clientX, e.clientY), r = cord * .75; // so breit ist der Papierschirm
        return p && p.y < r + cord * .7 && p.y > -cord && Math.hypot(p.x, Math.max(0, Math.abs(p.y) - cord * .5)) < Math.max(r * 1.15, 17);
      }));
      if (!hit) return;
      const side = e.clientX < hit.x ? -1 : 1;
      hit.swing.kick({ turn: side * 125 });
      // Alle hängen an derselben Schnur: Der Stoß läuft nach beiden Seiten weiter und wird schwächer
      for (const l of all) {
        const far = Math.abs(l.x - hit.x);
        if (l !== hit && l.className === hit.className && far < 420 * hit.big + 60) l.swing.kick({ turn: side * 42 * (1 - far / (430 * hit.big + 60)) }, far / 900);
      }
    },
  };
}

// ---------- Steingarten ----------
const TINES = 5, GAP = 13.2; // Zinken und Abstand der Rillen, wie im Kies
const HANDLE = 16; // so weit wird der Rechen hinter dem Zeiger hergezogen
async function sand(el, [upper, lower]) {
  const image = async (name) => { const i = new Image(); i.src = new URL(`../backgrounds/${name}.webp`, import.meta.url); await i.decode(); return i; };
  const [spots, grain] = await Promise.all([image("struktur-flecken"), image("struktur-korn")]);
  const stones = [];
  const split = (text, className) => { // unten die geharkten Ringe, über den neuen Spuren die Steine
    const ground = drawing(text, className), rocks = drawing(text, className);
    groups(ground).forEach((g) => g.remove());
    [...rocks.children].forEach((n) => { if (n.localName !== "defs" && !(n.localName === "g" && n.hasAttribute("transform"))) n.remove(); });
    stones.push(...rocks.querySelectorAll('path[fill^="url(#"]'));
    return [ground, rocks];
  };
  const [lowGround, lowRocks] = split(lower, "steine-unten"), [upGround, upRocks] = split(upper, "steine-oben");
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1);
  // Am Handy ändert die Adressleiste die Höhe; so hoch wie der Bildschirm bleibt die Fläche, wie sie ist
  const w = innerWidth, h = Math.max(innerHeight, Math.min(screen.height, innerHeight * 1.3));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.cssText = `width:${w}px;height:${h}px`;
  el.append(lowGround, upGround, canvas, lowRocks, upRocks, veil());

  // Glatter Kies, Rille und Lichtkante als deckende Muster mit derselben Körnung wie der Hintergrund:
  // Mit durchsichtigen Farben sähe man jede Stelle, an der zwei Striche einander überlappen
  const plain = document.createElement("canvas"), p = plain.getContext("2d");
  plain.width = canvas.width;
  plain.height = canvas.height;
  p.scale(dpr, dpr);
  p.fillStyle = "#59564e";
  p.fillRect(0, 0, w, h);
  const tile = (img, size, x0, y0) => { for (let x = x0 % size; x < w; x += size) for (let y = y0 % size; y < h; y += size) p.drawImage(img, x, y, size, size); };
  tile(spots, 1260, -700, -640);
  tile(grain, 400, 0, 0);
  const pattern = (tint) => {
    if (tint) { p.fillStyle = tint; p.fillRect(0, 0, w, h); }
    const pat = c.createPattern(plain, "no-repeat");
    pat.setTransform(new DOMMatrix().scale(1 / dpr));
    return pat;
  };
  const smooth = pattern();
  const copy = document.createElement("canvas"); // die Lichtkante liegt auf dem glatten Kies, nicht auf der Rille
  copy.width = plain.width;
  copy.height = plain.height;
  copy.getContext("2d").drawImage(plain, 0, 0);
  const groove = pattern("rgb(47 45 40 / .47)");
  p.setTransform(1, 0, 0, 1, 0, 0);
  p.drawImage(copy, 0, 0);
  p.setTransform(dpr, 0, 0, dpr, 0, 0);
  const light = pattern("rgb(255 255 255 / .15)");
  copy.width = plain.width = 0;
  c.scale(dpr, dpr);
  c.lineJoin = "round";

  let rake = null; // { x, y, poses }
  const half = TINES * GAP / 2;
  const tine = (pose, i, dx = 0, dy = 0) => { const o = (i - (TINES - 1) / 2) * GAP; return [pose.x - pose.dy * o + dx, pose.y + pose.dx * o + dy]; };
  function pull(x, y) {
    const dx = x - rake.x, dy = y - rake.y, far = Math.hypot(dx, dy);
    if (far < HANDLE + 1.5) return;
    const pose = { dx: dx / far, dy: dy / far, x: x - dx / far * HANDLE, y: y - dy / far * HANDLE };
    if (!rake.poses.length) rake.poses.push({ ...pose, x: rake.x, y: rake.y });
    rake.x = pose.x;
    rake.y = pose.y;
    rake.poses.push(pose);
    if (rake.poses.length > 4) rake.poses.shift();
    const a = rake.poses.at(-2), b = pose, side = (q, s, back = 0) => [q.x - q.dy * half * s - q.dx * back, q.y + q.dx * half * s - q.dy * back];
    c.fillStyle = smooth;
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
    lines(light, 1.9, -.6, -3);
    lines(groove, 3, 0, 0);
  }
  return {
    down(e) {
      if (hits(stones, e.clientX, e.clientY, 0)) return;
      rake = { x: e.clientX, y: e.clientY, poses: [] };
      return true;
    },
    move(e) {
      if (!rake) return;
      for (const m of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { // alle Zwischenpunkte, sonst wird ein schneller Bogen eckig
        const n = Math.ceil(Math.hypot(m.clientX - rake.x, m.clientY - rake.y) / 10), x0 = rake.px ?? rake.x, y0 = rake.py ?? rake.y;
        for (let i = 1; i <= n; i++) pull(x0 + (m.clientX - x0) * i / n, y0 + (m.clientY - y0) * i / n);
        rake.px = m.clientX;
        rake.py = m.clientY;
      }
    },
    up() { rake = null; },
  };
}

// ---------- Welcher Hintergrund ----------
const SCENES = {
  koiteich: { files: ["koi-oben", "koi-unten", "seerosen"], make: pond },
  kirschzweig: { files: ["kirschzweig", "kirschzweig-unten"], make: blossoms },
  fuji: { files: () => [root.dataset.theme === "dark" ? "fuji-nacht" : "fuji"], make: sky },
  laternen: { files: ["laternen-vorn", "laternen-hinten"], make: lanterns },
  steingarten: { files: ["steine-oben", "steine-unten"], make: sand, still: true }, // bewegt sich nicht von selbst
};
const current = () => (root.dataset.black === undefined ? SCENES[root.dataset.bg] : null);
const filesOf = ({ files }) => (typeof files === "function" ? files() : files);

function clear() {
  building = null;
  build.latest = null;
  scene?.el.remove();
  scene = null;
  moving.clear();
  delete root.dataset.scene;
}

function build() {
  const spec = current();
  building ||= (async () => {
    const me = {};
    build.latest = me;
    const parts = await Promise.all(filesOf(spec).map(load));
    const el = Object.assign(document.createElement("div"), { className: "scene" });
    el.setAttribute("aria-hidden", "true");
    if (build.latest !== me || current() !== spec) return null;
    el.style.visibility = "hidden";
    document.getElementById("trays").before(el);
    const made = await spec.make(el, parts);
    if (build.latest !== me || current() !== spec) { el.remove(); return null; }
    el.style.visibility = "";
    root.dataset.scene = ""; // im selben Bild: Der Hintergrund gibt die Bilder ab, die Ebene zeigt sie
    return (scene = { el, ...made });
  })().catch(() => { building = null; return null; });
  return building;
}

// Tabletts stehen über dem Hintergrund, fangen aber keine Klicks ab
const onTray = (x, y) => [...document.querySelectorAll(".tray:not(.away)")].some((t) => {
  const b = t.getBoundingClientRect();
  return b.width && Math.hypot(x - b.left - b.width / 2, y - b.top - b.height / 2) < b.width * .47;
});

export function setupScene() {
  let held = null; // Zeiger, der gerade gedrückt ist
  document.addEventListener("pointerdown", async (e) => {
    const spec = current(), at = e.target;
    if (!spec || (calm.matches && !spec.still) || e.button !== 0 || !e.isPrimary || !(at instanceof Element) || at.closest(BUSY)) return;
    if (phone.matches && at.closest(".bar")) return;
    if (document.querySelector("dialog[open]") || onTray(e.clientX, e.clientY)) return;
    held = e.pointerId;
    const missed = waiting = [];
    const s = scene || await build();
    waiting = null;
    if (!s) return;
    if (s.down(e) && held === e.pointerId) {
      try { at.setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ } // sonst heben sich beim Darüberziehen die Karten
    }
    missed.forEach((m) => s.move?.(m));
    if (held !== e.pointerId) s.up?.(e);
  });
  document.addEventListener("pointermove", (e) => {
    if (held !== e.pointerId) return;
    if (waiting) waiting.push(e);
    else scene?.move?.(e);
  }, { passive: true });
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, (e) => {
    if (held !== e.pointerId) return;
    held = null;
    scene?.up?.(e);
  });
  new MutationObserver(clear).observe(root, { attributeFilter: ["data-bg", "data-theme", "data-black"] });
  let width = innerWidth;
  addEventListener("resize", () => { if (width !== innerWidth) { width = innerWidth; clear(); } }); // nur die Höhe: Am Handy bewegt sich die Adressleiste, da bleiben die Spuren im Kies
  // Die Zeichnungen in Ruhe vorab holen, damit der erste Klick sofort wirkt
  const warm = () => { const spec = current(); if (spec) filesOf(spec).forEach((f) => load(f).catch(() => {})); };
  setTimeout(() => (window.requestIdleCallback || setTimeout)(warm), 2500);
}
