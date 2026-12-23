// Lebendiges Zubehör: Ein Klick leert die Schale, nimmt eine Süßigkeit vom Spieß, malt dem Daruma ein Auge …
// Solange niemand etwas anklickt, sind die Tabletts Bilder (js/trays.js). Beim ersten Klick tritt an ihre Stelle dieselbe
// Zeichnung als SVG im Dokument. Welche Teile darin zusammengehören, steht unten bei PIECES: Es sind die Nummern der
// Elemente in backgrounds/tablett/<name>.svg, von hinten nach vorn. Was gegessen, getrunken oder verbrannt ist, bleibt weg,
// bis js/trays.js zur nächsten Runde frisches Zubehör bringt.
// Maße: Jede Zeichnung ist 400 × 400 groß.
import { BUSY, NS, Swinger, animate, calm, clamp, drawing, load, rand } from "./motion.js";
import * as store from "./store.js";

const REACH = 9; // so viele Pixel darf ein Klick neben einem kleinen Ding liegen
const FINGER = 20; // … und mit dem Finger: Am Handy ragt oft nur ein Streifen ins Bild
const pieces = new WeakMap(); // Tablett → Versprechen auf sein Piece

// ---------- Werkzeug ----------
const soft = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const part = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from))); // welcher Anteil dieses Abschnitts vorbei ist

// Ruft fn mit 0 bis 1 auf; mit reduzierter Bewegung gleich mit dem Ende
function tween(seconds, fn, delay = 0) {
  return new Promise((done) => {
    if (calm.matches) { fn(1); done(); return; }
    let t = -delay;
    fn(0);
    animate((dt) => {
      t += dt;
      if (t < 0) return true;
      fn(Math.min(1, t / seconds));
      if (t < seconds) return true;
      done();
      return false;
    });
  });
}

function make(tag, attributes, parent, before = null) {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent?.insertBefore(node, before);
  return node;
}

// Fasst Elemente zu einer Gruppe zusammen, an der Stelle des ersten
function group(nodes) {
  const g = make("g", {}, nodes[0].parentNode, nodes[0]);
  g.append(...nodes);
  return g;
}

function center(g) {
  const b = g.getBBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: Math.max(b.width, b.height) / 2 };
}

// Verschiebt, dreht und vergrößert eine Gruppe um den Punkt c
function pose(g, { x = 0, y = 0, r = 0, s = 1, sx = s, sy = s }, c) {
  g.setAttribute("transform", `translate(${(c.x + x).toFixed(2)} ${(c.y + y).toFixed(2)}) rotate(${r.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(${-c.x} ${-c.y})`);
}

const isShadow = (n) => n.getAttribute("fill") === "#050814" && n.childElementCount > 0;
const shadows = (g) => [...g.querySelectorAll('g[fill="#050814"]')];

// ---------- Ein Tablett ----------
class Piece {
  constructor(tray, svg, name) {
    this.tray = tray;
    this.svg = svg;
    this.right = name.endsWith("rechts");
    this.things = new Map(); // Gruppe → was ein Klick darauf tut
    for (const s of shadows(svg)) s.setAttribute("pointer-events", "none");
    this.swing = new Swinger({ turn: [120, 7], x: [150, 11], y: [150, 11] }, ({ turn, x, y }) => {
      svg.style.transform = turn || x || y ? `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${turn.toFixed(2)}deg)` : "";
    });
    const [id] = name.split("-");
    this.kind = id;
    PIECES[id](this, [...svg.children]);
  }
  id(name) { return this.svg.querySelector(`[id$="-${name}"]`); }
  thing(g, tap) { this.things.set(g, tap); return g; }
  // Ab jetzt ist etwas verbraucht oder verändert, das zur nächsten Runde erneuert wird
  spend() { this.tray.dataset.used = ""; }

  // Was liegt unter dem Zeiger? Der Browser sieht nur nach, wenn das SVG Klicks fängt
  find(x, y, reach = [REACH]) {
    const { svg } = this;
    svg.style.pointerEvents = "auto";
    let any = false;
    try {
      for (let i = -1; i < 8 * reach.length; i++) {
        const far = i < 0 ? 0 : reach[Math.floor(i / 8)], dx = Math.cos(i * Math.PI / 4) * far, dy = Math.sin(i * Math.PI / 4) * far;
        for (const node of document.elementsFromPoint(x + dx, y + dy)) {
          if (node === svg || !svg.contains(node)) continue;
          if (i < 0) any = true;
          for (let n = node; n !== svg; n = n.parentNode) if (this.things.has(n)) return this.things.get(n);
        }
      }
    } finally { svg.style.pointerEvents = ""; }
    return any ? () => {} : null;
  }

  down(e) {
    const tap = this.find(e.clientX, e.clientY, e.pointerType === "touch" ? [REACH, FINGER] : [REACH]);
    if (!tap) return;
    store.mark("accessories", this.kind);
    const m = this.svg.getScreenCTM(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    if (tap(p) === undefined && !calm.matches) this.nudge(p);
  }
  // Das ganze Tablett gibt unter dem Finger ein wenig nach
  nudge(p) { this.swing.kick({ turn: clamp((p.x - 200) / 160, 1) * 14, x: clamp((200 - p.x) / 160, 1) * 14, y: clamp((200 - p.y) / 160, 1) * 14 }); }

  // Aufheben und verspeisen
  eat(g, { side = Math.random() < .5 ? -1 : 1 } = {}) {
    if (!this.things.delete(g)) return true;
    this.spend();
    g.setAttribute("pointer-events", "none");
    const c = center(g), dark = shadows(g);
    return tween(.46, (t) => {
      const up = soft(part(t, 0, .4)), off = part(t, .4, 1) ** 1.6;
      pose(g, { y: -12 * up - 16 * off, s: 1 + .17 * up - .8 * off, r: side * 14 * off }, c);
      g.style.opacity = (1 - off ** 2).toFixed(3);
      for (const s of dark) s.style.opacity = (1 - up).toFixed(3);
    }).then(() => g.remove());
  }

  // Ein Windstoß trägt etwas Leichtes davon
  blow(g) {
    if (!this.things.delete(g)) return true;
    this.spend();
    g.setAttribute("pointer-events", "none");
    this.svg.append(g);
    const c = center(g), dark = shadows(g), far = this.beyond(), side = (this.tray.dataset.edge === "links" ? 1 : -1), climb = rand(.25, .6), spin = rand(380, 620) * side;
    tween(1.1 + far / 520, (t) => {
      const go = t ** 1.5;
      pose(g, {
        x: side * far * go + 16 * Math.sin(t * 13) * t, y: -far * climb * go - 26 * Math.sin(Math.min(1, t * 5) * Math.PI / 2) + 20 * Math.sin(t * 17) * t,
        r: spin * go + 22 * Math.sin(t * 15) * Math.min(1, t * 5), sx: 1 + .12 * Math.min(1, t * 6), sy: (1 + .12 * Math.min(1, t * 6)) * (1 - .55 * Math.min(1, t * 4) * Math.sin(t * 19) ** 2),
      }, c);
      for (const s of dark) s.style.opacity = Math.max(0, 1 - t * 7).toFixed(3);
    }).then(() => g.remove());
    return true;
  }
  // So weit ist es, in Einheiten der Zeichnung, bis etwas sicher aus dem Bild ist
  beyond() { return (Math.hypot(innerWidth, innerHeight) + 200) / (this.svg.getBoundingClientRect().width / 400 || 1); }

  wobbler(g, c, springs = {}) {
    const swing = new Swinger({ r: [150, 5], s: [240, 9], x: [150, 8], y: [150, 8], ...springs }, ({ r, s, x, y }) => {
      if (r || s || x || y) pose(g, { r, x, y, s: 1 + s / 100 }, c);
      else g.removeAttribute("transform");
    });
    return (speeds) => { if (!calm.matches) swing.kick(speeds); return true; };
  }

  // Blitzt kurz auf: vierstrahlige Sterne rund um einen Punkt
  sparkle(x, y, r, n = 6, fill = "#ffe9a6") {
    if (calm.matches) return;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + rand(-.3, .3), far = r * rand(.75, 1.25), size = rand(5, 11);
      const star = make("path", { d: "M0 -1Q.12 -.12 1 0Q.12 .12 0 1Q-.12 .12 -1 0Q-.12 -.12 0 -1Z", fill, "pointer-events": "none" }, this.svg);
      tween(rand(.45, .75), (t) => star.setAttribute("transform", `translate(${x + Math.cos(a) * far * (.7 + .4 * t)} ${y + Math.sin(a) * far * (.7 + .4 * t)}) rotate(${t * 60}) scale(${Math.max(.001, Math.sin(t * Math.PI) * size)})`), i * .05).then(() => star.remove());
    }
  }
}

// ---------- Trinken ----------
// Eine Schale voll Tee, Suppe oder Sake. surface: die Flüssigkeit und was in ihr schwimmt · stain: Farbe dessen, was am
// Rand zurückbleibt · body: die ganze Schale, sie wird beim Trinken ein wenig gekippt
class Drink {
  constructor(piece, { surface, body, stain, sips = 3, low = .3, over = [] }) {
    Object.assign(this, { piece, surface, body, stain, sips, low, over, full: true });
    this.c = center(surface);
    this.tilt = body && piece.wobbler(body, center(body));
  }
  // Der leere Boden: unten eine Mulde, darin ein letzter Rest
  floor() {
    const { c, piece, surface, stain } = this, id = `boden${Math.random().toString(36).slice(2)}`, g = make("g", { "pointer-events": "none" }, surface.parentNode, surface);
    const shade = make("radialGradient", { id }, g);
    for (const [at, color, opacity] of [[0, "#fff", .1], [.4, "#fff", .04], [.47, "#000", .26], [.56, "#000", .1], [1, "#000", 0]]) make("stop", { offset: at, "stop-color": color, "stop-opacity": opacity }, shade);
    make("circle", { cx: c.x + 1, cy: c.y + 2, r: c.r, fill: `url(#${id})` }, g);
    if (!stain) return g;
    make("ellipse", { cx: c.x + 4, cy: c.y + 5, rx: c.r * .2, ry: c.r * .15, fill: stain, opacity: .7, transform: `rotate(-20 ${c.x} ${c.y})` }, g);
    for (let i = 0; i < 34; i++) {
      const a = rand(0, Math.PI * 2), far = c.r * (i < 22 ? rand(.8, .97) : rand(.08, .5));
      make("circle", { cx: (c.x + Math.cos(a) * far).toFixed(1), cy: (c.y + Math.sin(a) * far).toFixed(1), r: (rand(.013, .041) * Math.min(c.r, 80)).toFixed(1), fill: stain, opacity: rand(.35, .8).toFixed(2) }, g);
    }
    return g;
  }
  async empty() {
    if (!this.full) return this.tilt?.({ r: rand(-1, 1) < 0 ? -40 : 40, s: 20 });
    this.full = false;
    this.piece.spend();
    const { surface, c } = this;
    this.ground ||= this.floor();
    let level = 1;
    for (let i = 1; i <= this.sips; i++) {
      const from = level, to = level = i === this.sips ? this.low : 1 - (1 - this.low) * i / this.sips * .8, last = i === this.sips;
      this.tilt?.({ r: i % 2 ? 26 : -26, s: 26, y: -30 });
      const sip = tween(last ? .5 : .36, (t) => {
        const s = lerp(from, to, soft(t));
        pose(surface, { s, x: 1.5 * (1 - s), y: 3 * (1 - s) }, c);
        surface.style.opacity = last ? (1 - part(t, .45, 1)).toFixed(3) : 1;
        for (const g of this.over) { pose(g, { s: lerp(s, 1, .25) }, c); if (last) g.style.opacity = (1 - part(t, .3, .9)).toFixed(3); }
      }, i > 1 ? .13 : 0);
      if (i === 1) sip.catch(() => {});
      await sip;
    }
    surface.style.display = "none";
    for (const g of this.over) g.style.display = "none";
  }
  async fill() {
    if (this.full) return;
    this.full = true;
    const { surface, c } = this;
    surface.style.display = "";
    await tween(.8, (t) => { pose(surface, { s: lerp(this.low, 1, soft(t)) }, c); surface.style.opacity = part(t, 0, .25).toFixed(3); });
  }
}

// Ringe auf einer Flüssigkeit
function ripple(piece, x, y, r, color = "#fff", parent = piece.svg) {
  if (calm.matches) return;
  for (let i = 0; i < 2; i++) {
    const ring = make("circle", { cx: x, cy: y, fill: "none", stroke: color, "pointer-events": "none" }, parent);
    tween(.8, (t) => { ring.setAttribute("r", (r * (.15 + .85 * t)).toFixed(1)); ring.setAttribute("stroke-width", (2.4 * (1 - t) + .4).toFixed(2)); ring.style.opacity = ((1 - t) * .7 * Math.min(1, t * 8)).toFixed(3); }, i * .18).then(() => ring.remove());
  }
}

// Die Matcha-Schale: sieben Elemente ab Nummer i, zuletzt der Tee, sein Schaum und der Glanz der Schale
function matcha(piece, nodes, i) {
  const parts = nodes.slice(i, i + 8), surface = group(parts.slice(5, 7));
  const bowl = group([...parts.slice(0, 5), surface, parts[7]]);
  const drink = new Drink(piece, { surface, body: bowl, stain: "#6f9430" });
  piece.thing(bowl, () => {
    if (drink.full) drink.empty().then(() => store.reach("matcha"));
    else drink.empty();
    return true;
  });
  return drink;
}

// ---------- Was neben dem Matcha liegt ----------
const at = (g, x, y) => new DOMPoint(x, y).matrixTransform(g.transform.baseVal.consolidate().matrix);

function skewer(piece, g) {
  const parts = [...g.children], balls = [3, 5, 7].map((i) => group(parts.slice(i, i + 2)));
  const alone = (node, attributes) => { // der gemeinsame Schatten passt nicht mehr, wenn eine Kugel fehlt
    const s = make("g", { fill: "#050814", stroke: "#050814", "pointer-events": "none", transform: parts[0].getAttribute("transform") });
    for (let i = 0; i < 5; i++) make(node, { ...attributes, "fill-opacity": .07, "stroke-opacity": .07, "stroke-width": (attributes["stroke-width"] || 0) + 1.2 + i * 2.4 }, s);
    return s;
  };
  let split = false;
  const wobble = piece.wobbler(group([g]), center(g));
  for (const ball of balls) {
    piece.thing(ball, () => {
      if (!split) {
        split = true;
        parts[0].replaceWith(alone("path", { d: "M-92 0H52", "stroke-width": 3 }));
        for (const b of balls) b.prepend(alone("circle", { cx: b.querySelector("circle").getAttribute("cx"), r: 17 }));
      }
      wobble({ r: 30 });
      piece.eat(ball);
      return true;
    });
  }
  piece.thing(g, () => wobble({ r: rand(-1, 1) < 0 ? -90 : 90 }));
}

function sweet(piece, g) {
  const parts = [...g.children], flower = group(parts.slice(3));
  const wobble = piece.wobbler(group([g]), center(g));
  piece.thing(flower, () => { piece.eat(flower); return true; });
  piece.thing(g, () => wobble({ r: 80, s: 20 }));
}

// Der Bambusbesen schlägt den Tee schaumig
function whisk(piece, g, drink) {
  const w = group([g]), tip = at(g, 34, 0), c = drink.c, wobble = piece.wobbler(w, center(g));
  let busy = false;
  piece.thing(w, () => {
    if (busy) return true;
    if (!drink.full || calm.matches) return wobble({ r: 110, s: 20 });
    busy = true;
    piece.svg.append(w);
    const to = { x: c.x - tip.x, y: c.y - tip.y }, foam = make("g", { "pointer-events": "none", opacity: 0 }, drink.surface);
    for (let i = 0; i < 60; i++) {
      const a = rand(0, Math.PI * 2), far = Math.sqrt(Math.random()) * c.r * .86;
      make("circle", { cx: (c.x + Math.cos(a) * far).toFixed(1), cy: (c.y + Math.sin(a) * far).toFixed(1), r: rand(1.5, 6).toFixed(1), fill: Math.random() < .5 ? "#d3e58d" : "#c3d977", opacity: rand(.35, .8).toFixed(2) }, foam);
    }
    tween(2.3, (t) => {
      const there = soft(part(t, 0, .17)) * (1 - soft(part(t, .82, 1))), beat = part(t, .17, .24) * (1 - part(t, .74, .82)), k = t * 2.3 * 30;
      pose(w, { x: to.x * there + beat * 30 * Math.sin(k), y: to.y * there - 26 * Math.sin(Math.PI * part(t, 0, .17)) - 26 * Math.sin(Math.PI * part(t, .82, 1)) + beat * 11 * Math.cos(k * .53), r: beat * 7 * Math.cos(k), s: 1 + .1 * there }, tip);
      if (!drink.full) return; // inzwischen ausgetrunken
      foam.setAttribute("opacity", (soft(part(t, .2, .75)) * .9).toFixed(3));
      pose(drink.surface, { r: beat * 5 * Math.sin(k - .8), s: 1 + .006 * beat * Math.sin(k * 1.7) }, c);
    }).then(() => { busy = false; piece.spend(); });
    return true;
  });
}

// Der Löffel streut noch etwas Pulver in die Schale
function scoop(piece, g, drink) {
  const w = group([g]), tip = at(g, 64, 0), c = drink.c, wobble = piece.wobbler(w, center(g));
  let busy = false;
  const powder = () => {
    const a = rand(0, Math.PI * 2), far = Math.sqrt(Math.random()) * 20, grain = make("circle", { r: rand(1, 2.6).toFixed(1), fill: Math.random() < .5 ? "#4f7a1d" : "#6b9a2c", "pointer-events": "none" }, piece.svg);
    const x = c.x + Math.cos(a) * far, y = c.y + Math.sin(a) * far;
    tween(.4, (t) => { grain.setAttribute("cx", lerp(c.x + 4 * Math.cos(a), x, t).toFixed(1)); grain.setAttribute("cy", (lerp(c.y - 24, y, t * t)).toFixed(1)); }).then(() => tween(1.6, (t) => { grain.style.opacity = (1 - t).toFixed(3); }, .5)).then(() => grain.remove());
  };
  piece.thing(w, () => {
    if (busy) return true;
    if (calm.matches) return true;
    busy = true;
    piece.svg.append(w);
    let grains = 0;
    const tap = (t) => part(t, .34, .4) * (1 - part(t, .66, .72));
    tween(1.9, (t) => {
      const there = soft(part(t, 0, .3)) * (1 - soft(part(t, .74, 1)));
      pose(w, { x: (c.x - tip.x) * there, y: (c.y - 26 - tip.y) * there - 18 * Math.sin(Math.PI * part(t, 0, .3)), r: 10 * there + 9 * tap(t) * Math.abs(Math.sin(t * 38)), s: 1 + .1 * there }, tip);
      while (grains < part(t, .36, .68) * 34) { grains++; powder(); }
    }).then(() => { busy = false; if (drink.full) ripple(piece, c.x, c.y, c.r * .8, "#d9ea9c"); });
    return true;
  });
  return wobble;
}

// ---------- Feuer ----------
// Flammen, Funken und Rauch: weiche Lichtpunkte auf einer eigenen Zeichenfläche, die über das Tablett hinausreicht
class Fire {
  constructor(piece) {
    this.piece = piece;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "fire";
    const k = this.k = piece.svg.getBoundingClientRect().width / 400 * Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(600 * k); // 100 Einheiten Rand links und rechts, 260 oben, 40 unten
    this.canvas.height = Math.round(700 * k);
    piece.tray.append(this.canvas);
    this.c = this.canvas.getContext("2d");
    this.c.setTransform(k, 0, 0, k, 100 * k, 260 * k);
    this.bits = [];
    this.dots = Object.fromEntries(Object.entries({ hot: "255 236 170", warm: "255 150 40", red: "214 52 14", smoke: "120 112 108" }).map(([name, rgb]) => {
      const dot = document.createElement("canvas"), d = dot.getContext("2d"), shade = d.createRadialGradient(32, 32, 0, 32, 32, 32);
      dot.width = dot.height = 64;
      for (const [o, a] of [[0, 1], [.35, .55], [.7, .14], [1, 0]]) shade.addColorStop(o, `rgb(${rgb} / ${a})`);
      d.fillStyle = shade;
      d.fillRect(0, 0, 64, 64);
      return [name, dot];
    }));
  }
  add(kind, x, y, options = {}) {
    const flame = kind === "flame";
    this.bits.push({ kind, x, y, vx: rand(-16, 16), vy: flame ? rand(-300, -150) : kind === "smoke" ? rand(-70, -40) : rand(-260, -120), age: 0, lasts: flame ? rand(.4, .95) : kind === "smoke" ? rand(1.4, 2.4) : rand(.7, 1.5), size: flame ? rand(26, 50) : kind === "smoke" ? rand(30, 55) : rand(1.5, 3), sway: rand(0, 7), ...options });
  }
  // Liefert, ob noch etwas brennt oder raucht
  step(dt) {
    const { c, dots } = this;
    c.clearRect(-100, -260, 600, 700);
    this.bits = this.bits.filter((b) => (b.age += dt) < b.lasts);
    for (const layer of ["smoke", "flame", "spark"]) {
      c.globalCompositeOperation = layer === "smoke" ? "source-over" : "lighter";
      for (const b of this.bits) {
        if (b.kind !== layer) continue;
        const t = b.age / b.lasts;
        b.x += (b.vx + 34 * Math.sin(b.age * 9 + b.sway) * (layer === "spark" ? 1.6 : 1)) * dt;
        b.y += b.vy * dt * (layer === "smoke" ? 1 : 1 + t * .4);
        const dot = (name, size, a) => { c.globalAlpha = Math.max(0, Math.min(1, a)); c.drawImage(dots[name], b.x - size * .5, b.y - size * .62, size, size * (layer === "flame" ? 1.35 : 1)); };
        if (layer === "smoke") dot("smoke", b.size * (1 + t * 2.2), .2 * Math.sin(t * Math.PI));
        else if (layer === "spark") dot("warm", b.size * 3, 1 - t);
        else {
          const size = b.size * (1.1 - t * .75);
          dot("red", size * 1.25, .5 * (1 - t));
          dot("warm", size, .6 * (1 - t));
          if (t < .55) dot("hot", size * .6, .75 * (1 - t / .55));
        }
      }
    }
    c.globalAlpha = 1;
    return this.bits.length > 0;
  }
}

// Der Daruma verbrennt, wie es sich am Jahresende gehört. Alles ist von oben zu sehen: Das Feuer frisst sich von unten her
// über die liegende Figur, und wo sie lag, bleibt ein flacher Fleck Asche auf dem Tisch
const BODY = { x: 200, y: 196, rx: 158, ry: 178 };
// Asche als Bild: ein flaches Relief aus Rauschen, von links oben beleuchtet. Zum Rand hin wird die Schicht dünner und
// bricht in Flocken und Staub auf
function powder(size) {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d"), picture = c.createImageData(size, size), px = picture.data;
  canvas.width = canvas.height = size;
  const grid = Array.from({ length: 4096 }, Math.random), at = (x, y) => grid[(x & 63) + (y & 63) * 64];
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = soft(x - i), v = soft(y - j);
    return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
  };
  const cloud = (x, y, n) => { let sum = 0, high = .5; for (let k = 0; k < n; k++) { sum += high * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 5; high *= .5; } return sum / (1 - high * 2); };
  const high = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = x / size * 2 - 1, b = y / size * 2 - 1, far = Math.hypot(a, b) + (cloud(a * 2.2 + 9, b * 2.2 + 9, 3) - .5) * .62;
    high[y * size + x] = Math.max(0, 1.02 - far * 1.28) * .9 + (cloud(a * 7 + 30, b * 7 + 30, 5) - .5) * .85;
  }
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    const i = y * size + x, h = high[i], a = x / size * 2 - 1, b = y / size * 2 - 1, grain = Math.random();
    const cover = Math.max(0, Math.min(1, (h - .06 + (grain - .5) * .12) * 7)) * Math.max(0, Math.min(1, (1 - Math.hypot(a, b)) * 6));
    const light = ((high[i + 1] - high[i - 1]) + (high[i + size] - high[i - size])) * size / 300;
    const coal = part(cloud(a * 5 + 50, b * 5 + 50, 4), .56, .68); // hier ist es nur verkohlt statt ganz verbrannt
    const tone = (100 + 80 * Math.min(1, h) + light * 210 + (grain - .5) * 40) * (1 - .62 * coal);
    px[i * 4] = tone + 3;
    px[i * 4 + 1] = tone - 1;
    px[i * 4 + 2] = tone - 5;
    px[i * 4 + 3] = cover * 255;
  }
  c.putImageData(picture, 0, 0);
  return canvas.toDataURL();
}
function ashes(parent, before) {
  const key = Math.random().toString(36).slice(2), g = make("g", { "pointer-events": "visiblePainted" }, parent, before);
  // Ruß auf dem Tisch
  const soot = make("radialGradient", { id: `russ${key}` }, g);
  for (const [o, a] of [[0, .55], [.5, .42], [.75, .16], [.9, .04], [1, 0]]) make("stop", { offset: o, "stop-color": "#0b0807", "stop-opacity": a }, soot);
  make("circle", { r: 158, fill: `url(#${soot.id})`, "pointer-events": "none" }, g);
  make("image", { href: powder(340), x: -150, y: -150, width: 300, height: 300 }, g);
  const spread = (reach) => { const a = rand(0, Math.PI * 2), far = reach * Math.sqrt(Math.random()); return [Math.cos(a) * far, Math.sin(a) * far]; };
  const flake = ([x, y], size) => `M${x.toFixed(1)} ${y.toFixed(1)}${Array.from({ length: 4 }, (_, i) => { const a = i * 1.57 + rand(-.5, .5), l = size * rand(.4, 1); return `l${(Math.cos(a) * l).toFixed(1)} ${(Math.sin(a) * l).toFixed(1)}`; }).join("")}Z`;
  // Flocken, die beim Brennen davongeflogen sind, und verkohlte Reste der Schale; je Farbe ein einziger Pfad
  const flakes = (color, count, reach, small, big) => make("path", { d: Array.from({ length: count }, () => flake(spread(reach), rand(small, big))).join(""), fill: color, opacity: .8 }, g);
  flakes("#8d8782", 34, 148, 1.5, 5);
  flakes("#2a2523", 40, 140, 1.5, 6);
  flakes("#d6d1cc", 46, 105, 1.2, 4.5);
  flakes("#191412", 15, 88, 6, 14);
  const embers = Array.from({ length: 22 }, () => make("path", { d: flake(spread(88), rand(3, 7)), fill: "#ff7a1f" }, g));
  return { g, embers };
}

function burn(piece, whole, inner, outline) {
  piece.spend();
  piece.things.clear();
  const { svg } = piece, parent = whole.parentNode, key = Math.random().toString(36).slice(2);
  const lying = make("g", {}, parent, whole), { g: ash, embers } = ashes(lying), middle = { x: 0, y: 0 }, spot = `translate(${BODY.x} ${BODY.y + 6})`;
  const place = make("g", { transform: spot }, lying);
  place.append(ash);
  const puff = () => { // ein Klick wirbelt Asche auf, von oben gesehen nach allen Seiten
    if (calm.matches) return true;
    for (let i = 0; i < 18; i++) {
      const size = rand(1.2, 3.6), bit = make("circle", { r: size, fill: i % 3 ? "#a9a4a0" : "#5d5753", "pointer-events": "none" }, svg);
      const a = rand(0, Math.PI * 2), from = rand(5, 70), far = rand(35, 95);
      tween(rand(.7, 1.3), (t) => {
        const d = from + far * (1 - (1 - t) ** 2);
        bit.setAttribute("cx", (BODY.x + Math.cos(a) * d).toFixed(1));
        bit.setAttribute("cy", (BODY.y + 6 + Math.sin(a) * d).toFixed(1));
        bit.setAttribute("r", (size * (1 + .7 * Math.sin(t * Math.PI))).toFixed(2)); // näher am Auge
        bit.style.opacity = (1 - t * t).toFixed(3);
      }).then(() => bit.remove());
    }
    return true;
  };
  piece.thing(ash, puff);
  if (calm.matches) { whole.remove(); embers.forEach((b) => b.remove()); return; }

  // Die Brandstelle wächst als unregelmäßiger Kreis vom unteren Rand aus. Darin fehlt die Figur und die Asche liegt frei, am
  // Rand glüht es, davor ist alles verkohlt
  const start = { x: 200, y: 376 };
  const burned = make("g", { "clip-path": `url(#rest${key})` }, parent, whole);
  const rest = make("path", { "clip-rule": "evenodd" }, make("clipPath", { id: `rest${key}` }, svg));
  const bare = make("path", {}, make("clipPath", { id: `frei${key}` }, svg));
  lying.setAttribute("clip-path", `url(#frei${key})`);
  burned.append(whole);
  const char = make("radialGradient", { id: `kohle${key}`, gradientUnits: "userSpaceOnUse" }, svg);
  const stops = [[0, 1], [0, 1], [0, .8], [1, 0]].map(([o, a]) => make("stop", { offset: o, "stop-color": "#140804", "stop-opacity": a }, char));
  const shape = make("clipPath", { id: `form${key}` }, svg);
  outline.forEach((d) => make("path", { d }, shape));
  const black = make("g", { "clip-path": `url(#form${key})` }, inner), turned = make("g", {}, black);
  make("rect", { x: -100, y: -100, width: 600, height: 600, fill: `url(#kohle${key})` }, turned);
  const glow = ["#ff5a12", "#ffd257"].map((stroke, i) => make("path", { fill: "none", stroke, "stroke-width": i ? 3 : 10, opacity: i ? 1 : .6, "stroke-linejoin": "round" }, turned));
  const dark = shadows(whole), fire = new Fire(piece);
  const onBody = (x, y, k = 1) => ((x - BODY.x) / BODY.rx) ** 2 + ((y - BODY.y) / BODY.ry) ** 2 < k;
  const far = (a, r, time) => r + Math.min(1, r / 60) * (10 * Math.sin(a * 5 + time * 1.1) + 6 * Math.sin(a * 13 - time * 1.7) + 3 * Math.sin(a * 31 + 1));
  let time = 0, feed = 0;
  animate((dt) => {
    if (!svg.isConnected) return false;
    time += dt;
    const p = part(time, .4, 4.4), r = lerp(0, 385, p ** .9), over = p >= 1;
    if (!over) {
      let edge = "";
      for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2, q = far(a, r, time); edge += `${edge ? "L" : "M"}${(start.x + Math.cos(a) * q).toFixed(1)} ${(start.y + Math.sin(a) * q).toFixed(1)}`; }
      edge += "Z";
      rest.setAttribute("d", `M-300 -300H700V700H-300Z${edge}`);
      bare.setAttribute("d", edge);
      const wide = r + 20 + 120 * Math.min(1, time * .7), m = turned.parentNode.getScreenCTM().inverse().multiply(burned.getScreenCTM());
      turned.setAttribute("transform", `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`); // die Figur liegt etwas gedreht
      for (const [name, v] of Object.entries({ cx: start.x, cy: start.y, r: wide })) char.setAttribute(name, v);
      stops[1].setAttribute("offset", (r / wide).toFixed(3));
      stops[2].setAttribute("offset", ((r + (wide - r) * .3) / wide).toFixed(3));
      for (const line of glow) line.setAttribute("d", edge);
      for (const s of dark) s.style.opacity = (1 - part(p, .1, .8)).toFixed(3);
    } else if (burned.isConnected) { burned.remove(); lying.removeAttribute("clip-path"); for (const n of [rest, bare]) n.parentNode.remove(); shape.remove(); char.remove(); }
    // Was gerade verbrannt ist, fällt noch etwas in sich zusammen
    pose(ash, { s: lerp(1.28, 1, soft(part(time, 1.6, 5.4))) }, middle);
    const strong = over ? Math.max(0, 1 - (time - 4.4) / 1.3) : Math.min(1, .25 + time * .55);
    feed += dt * strong * (over ? 90 : 45 + Math.min(r, 160) * .8);
    while (feed > 1) {
      feed--;
      // Meist brennt es am Rand der Brandstelle, dahinter züngelt es noch nach
      let x, y, tries = 0;
      do {
        const a = -Math.PI / 2 + rand(-1.6, 1.6), q = over ? 0 : far(a, r, time) * (Math.random() < .75 ? rand(.94, 1.01) : rand(.55, .95));
        [x, y] = over ? [BODY.x + rand(-85, 85), BODY.y + rand(-80, 90)] : [start.x + Math.cos(a) * q, start.y + Math.sin(a) * q];
      } while (!onBody(x, y) && ++tries < 8);
      if (tries > 7) continue;
      fire.add("flame", x, y, { size: rand(30, 66) * (.45 + .55 * strong), vy: rand(-170, -60) * (.5 + .5 * strong), vx: rand(-34, 34) });
      if (Math.random() < .07) fire.add("spark", x, y, { vx: rand(-90, 90), vy: rand(-190, 40) });
      if (Math.random() < .09) fire.add("smoke", x, y - 20);
    }
    if (over && time < 8.5 && Math.random() < dt * 5) fire.add("smoke", rand(140, 260), rand(150, 250), { size: rand(18, 30) });
    embers.forEach((b, i) => { b.style.opacity = (Math.max(0, 1 - Math.max(0, time - 5.5 - i * .17) / 2.5) * (.65 + .35 * Math.sin(time * 5 + i * 2))).toFixed(2); });
    const burning = fire.step(dt);
    if (time < 12 || burning) return true;
    embers.forEach((b) => b.remove());
    fire.canvas.remove();
    return false;
  });
}

// ---------- Die fünfzehn Zubehöre ----------
const PIECES = {
  schwarz(p, n) { const drink = matcha(p, n, 3); if (p.right) whisk(p, n[2], drink); else skewer(p, n[2]); },
  hell(p, n) { const drink = matcha(p, n, 3); (p.right ? whisk : scoop)(p, n[2], drink); },
  rot(p, n) { matcha(p, n, 3); (p.right ? skewer : sweet)(p, n[2]); },
  bambus(p, n) {
    const drink = matcha(p, n, 3);
    if (!p.right) return whisk(p, n[2], drink);
    const leaf = group([n[2]]);
    p.thing(leaf, () => p.blow(leaf));
  },
  nuss(p, n) { const drink = matcha(p, n, 3); if (p.right) sweet(p, n[2]); else scoop(p, n[2], drink); },

  // Von den gemalten Zweigen auf dem Tablett rieseln goldene Blütenblätter
  pflaume(p, n) {
    matcha(p, n, 2);
    const buds = [[70, 212], [128, 132], [160, 88], [240, 86], [282, 141], [334, 213]];
    p.thing(n[1], ({ x, y }) => {
      if (calm.matches) return;
      const near = buds.map((b) => [Math.hypot(b[0] - x, b[1] - y), b]).sort((a, b) => a[0] - b[0]);
      near.forEach(([far, [bx, by]], i) => {
        for (let k = 0; k < (i ? 1 : 4); k++) {
          const petal = make("path", { d: "M0 0C-7 -5 -7 -13 0 -15C7 -13 7 -5 0 0Z", fill: k % 2 ? "#f0cf74" : "#dcae45", stroke: "#9a7424", "stroke-width": .6, "pointer-events": "none" }, p.svg);
          const side = rand(-1, 1), fall = rand(90, 170), spin = rand(-1, 1) * 300, size = rand(.7, 1.1), wave = rand(0, 7);
          tween(rand(1.6, 2.6), (t) => {
            petal.setAttribute("transform", `translate(${(bx + side * 60 * t + 13 * Math.sin(t * 9 + wave) * t).toFixed(1)} ${(by - 24 * Math.sin(Math.min(1, t * 4) * Math.PI) + fall * t * t).toFixed(1)}) rotate(${(spin * t).toFixed(1)}) scale(${size} ${(size * (1 - .6 * Math.sin(t * 11 + wave) ** 2)).toFixed(3)})`);
            petal.style.opacity = (Math.min(1, t * 9) * (1 - part(t, .75, 1))).toFixed(3);
          }, far / 900 + k * .06).then(() => petal.remove());
        }
      });
    });
  },

  sushi(p, n) {
    if (!p.right) {
      for (const piece of [...n[2].children]) { const g = group([piece]); p.thing(g, () => { p.eat(g); return true; }); }
      const ginger = Array.from({ length: 8 }, (_, i) => group([n[3 + i * 2], n[4 + i * 2]])), wasabi = group(n.slice(19));
      for (const g of [...ginger, wasabi]) p.thing(g, () => { p.eat(g); return true; });
      return;
    }
    // Maki wird erst in die Sojasauce getunkt. Nach drei Schlucken ist die Schale leer
    const starts = [47, 56, 65, 74, 83, 92, 101, 110], maki = starts.slice(0, 7).map((from, i) => group(n.slice(from, starts[i + 1])));
    const surface = group([n[113]]), soy = group([n[110], n[111], n[112], surface, n[114]]), drink = new Drink(p, { surface, body: soy, stain: "#3a160a", low: .25 }), c = drink.c;
    p.thing(soy, () => { drink.empty(); return true; });
    for (const g of maki) {
      p.thing(g, () => {
        if (!drink.full || calm.matches) { p.eat(g); return true; }
        p.things.delete(g);
        p.spend();
        p.svg.append(g);
        g.setAttribute("pointer-events", "none");
        const from = center(g), dark = shadows(g);
        let wet = false;
        tween(1.25, (t) => {
          const go = soft(part(t, 0, .36)), dip = Math.sin(Math.PI * part(t, .36, .6)), off = part(t, .68, 1) ** 1.5;
          if (t > .44 && !wet) { wet = true; ripple(p, c.x, c.y, c.r, "#d08a5a"); drink.tilt({ s: 14, r: 12 }); }
          pose(g, { x: (c.x - from.x) * go, y: (c.y - 16 - from.y) * go - 34 * Math.sin(Math.PI * part(t, 0, .36)) + 20 * dip - 46 * part(t, .6, .75) - 10 * off, s: 1 + .12 * go - .2 * dip - .75 * off, r: 16 * go }, from);
          for (const s of dark) s.style.opacity = (1 - go).toFixed(3);
          g.style.opacity = (1 - off ** 2).toFixed(3);
        }).then(() => g.remove());
        return true;
      });
    }
  },

  ramen(p, n) {
    if (!p.right) {
      const strands = [...n[26].children], noodles = Array.from({ length: 34 }, (_, i) => strands.slice(i * 3, i * 3 + 3)).sort(() => Math.random() - .5);
      const broth = group([n[24]]), soup = group([n[25], n[26]]), onions = group(n.slice(45));
      const fat = group(strands.slice(102).filter((s) => s.localName === "circle"));
      const drink = new Drink(p, { surface: broth, stain: "#c98a3a", low: .5, over: [fat, onions] });
      onions.setAttribute("pointer-events", "none");
      // Die Nudeln verschwinden in drei Portionen, danach wird die Brühe getrunken
      const slurp = () => {
        if (!noodles.length) {
          if (drink.full) drink.empty().then(() => store.reach("ramen"));
          return true;
        }
        p.spend();
        noodles.splice(0, 12).forEach((lines, i) => {
          const length = lines[0].getTotalLength(), way = Math.random() < .5 ? 1 : -1;
          lines.forEach((l) => l.setAttribute("stroke-dasharray", `${length} ${length}`));
          tween(rand(.45, .75), (t) => lines.forEach((l) => l.setAttribute("stroke-dashoffset", (way * length * soft(t)).toFixed(1))), i * .05).then(() => lines.forEach((l) => l.remove()));
        });
        return true;
      };
      p.thing(soup, slurp);
      p.thing(broth, slurp);
      for (const g of [group([n[27], n[28], n[29]]), group(n.slice(30, 35)), group(n.slice(35, 40)), group([n[40]]), group([n[41]]), group(n.slice(42, 45))]) p.thing(g, () => { p.eat(g); return true; });
      return;
    }
    const inside = [...n[7].children], broth = group([n[5]]), clouds = group(inside.slice(0, 12)), onions = group(n.slice(15, 43)), weed = group(inside.slice(12));
    onions.setAttribute("pointer-events", "none");
    const drink = new Drink(p, { surface: broth, stain: "#b87f3a", low: .55, over: [clouds, onions, weed] });
    const sip = () => { drink.empty(); return true; };
    p.thing(broth, sip);
    p.thing(n[7], sip);
    for (const cube of n.slice(8, 15)) { const g = group([cube]); p.thing(g, () => { p.eat(g); ripple(p, center(g).x, center(g).y, 44, "#f1d9a8", broth); return true; }); }
    // Die Stäbchen klappern
    const sticks = [...n[45].children], pair = [group(sticks.slice(0, 5)), group(sticks.slice(5))], rest = { x: 0, y: 0 };
    let busy = false;
    p.thing(n[45], () => {
      if (busy || calm.matches) return true;
      busy = true;
      tween(1.1, (t) => {
        const up = Math.sin(Math.PI * part(t, 0, 1)), snap = Math.abs(Math.sin(t * Math.PI * 4)) * Math.min(1, up * 2);
        pose(pair[0], { r: -5.5 * snap - 1.5 * up, y: -9 * up }, rest);
        pose(pair[1], { r: 5.5 * snap + 1.5 * up, y: -9 * up }, rest);
      }).then(() => { busy = false; });
      return true;
    });
  },

  suess(p, n) {
    const treat = (g) => p.thing(g, () => { p.eat(g); return true; });
    if (!p.right) {
      for (const g of n.slice(12, 15)) {
        const parts = [...g.children], wobble = p.wobbler(group([g]), center(g));
        for (const i of [2, 5, 8]) { const ball = group(parts.slice(i, i + 3)); p.thing(ball, () => { wobble({ r: 24 }); p.eat(ball); return true; }); }
        p.thing(g, () => wobble({ r: rand(-1, 1) < 0 ? -80 : 80 }));
      }
      for (const g of [group(n.slice(15, 41)), group(n.slice(41, 67))]) p.thing(g, () => p.blow(g));
      return;
    }
    const treats = [[6, 18], [18, 63], [63, 123], [123, 186]].map(([a, b]) => treat(group(n.slice(a, b))));
    // Der Holzspieß sticht eine Süßigkeit auf
    const pick = group([n[186]]), tip = { x: 310, y: 213 }, wobble = p.wobbler(pick, center(pick));
    let busy = false;
    p.thing(pick, () => {
      const next = treats.filter((g) => p.things.has(g));
      if (busy) return true;
      if (!next.length || calm.matches) return wobble({ r: 120 });
      busy = true;
      const g = next[Math.floor(Math.random() * next.length)], c = center(g);
      p.svg.append(pick);
      let hit = false;
      tween(1.2, (t) => {
        const there = soft(part(t, 0, .4)) * (1 - soft(part(t, .62, 1)));
        if (t > .42 && !hit) { hit = true; p.eat(g, { side: 1 }); }
        pose(pick, { x: (c.x - tip.x) * there, y: (c.y - tip.y) * there - 24 * Math.sin(Math.PI * part(t, 0, .4)) - 22 * part(t, .42, .52) * there, r: -26 * there, s: 1 + .12 * there }, tip);
      }).then(() => { busy = false; });
      return true;
    });
  },

  sake(p, n) {
    if (!p.right) {
      const box = [...n[9].children], surface = group(box.slice(21, 27)), drink = new Drink(p, { surface, low: .84 });
      drink.floor = () => { // ein eckiger Boden, noch etwas nass
        const g = make("g", { "pointer-events": "none" }, surface.parentNode, surface);
        make("path", { d: "M-20 10C-4 -6 26 0 34 14C44 30 14 40 -6 34C-26 30 -32 22 -20 10Z", fill: "#fff", opacity: .22 }, g);
        make("circle", { cx: 46, cy: -34, r: 5, fill: "#fff", opacity: .25 }, g);
        return g;
      };
      p.thing(n[9], () => {
        if (!drink.full) return;
        drink.empty();
        return true;
      });
      for (const g of [group(n.slice(10, 36)), group(n.slice(36, 62))]) p.thing(g, () => p.blow(g));
      const salt = group(n.slice(62));
      p.thing(salt, () => { p.eat(salt); return true; });
      return;
    }
    const cups = [25, 33].map((i) => {
      const surface = group([n[i + 3]]), g = group([n[i], n[i + 1], n[i + 2], surface, ...n.slice(i + 4, i + 8)]), drink = new Drink(p, { surface, body: g, sips: 2, low: .4 });
      p.thing(g, () => { drink.empty(); return true; });
      return drink;
    });
    // Die Flasche schenkt nach, solange eine Schale leer ist
    const body = group([...n.slice(2, 18)]), neck = group(n.slice(18, 25)), bottle = group([body, neck]), mouth = { x: 165, y: 168 };
    const nod = p.wobbler(bottle, mouth);
    let busy = false;
    p.thing(bottle, () => {
      const cup = cups.find((c) => !c.full);
      if (busy) return true;
      if (!cup) return nod({ r: 60, s: 12 });
      if (calm.matches) { cup.fill(); return true; }
      busy = true;
      const dx = cup.c.x - mouth.x, dy = cup.c.y - mouth.y, stream = make("path", { fill: "none", stroke: "#f3e7bd", "stroke-width": 5, "stroke-linecap": "round", "pointer-events": "none", opacity: 0 }, p.svg);
      let poured = false;
      tween(1.9, (t) => {
        const lean = soft(part(t, 0, .24)) * (1 - soft(part(t, .78, 1))), flow = part(t, .24, .3), stop = part(t, .68, .78);
        pose(body, { x: dx * .14 * lean, y: dy * .14 * lean, s: 1 + .03 * lean }, mouth);
        pose(neck, { x: dx * .42 * lean, y: dy * .42 * lean, s: 1 + .08 * lean }, mouth); // von oben gesehen kippt sie zur Schale
        const x = mouth.x + dx * .5, y = mouth.y + dy * .5, ex = cup.c.x, ey = cup.c.y;
        const point = (k) => [lerp(x, ex, k), lerp(y, ey, k) - 10 * Math.sin(Math.PI * k)];
        stream.setAttribute("d", `M${point(stop).join(" ")}Q${point((stop + flow) / 2).join(" ")} ${point(Math.max(flow, stop)).join(" ")}`);
        stream.setAttribute("opacity", flow > 0 && stop < 1 ? .92 : 0);
        if (flow >= 1 && !poured) { poured = true; cup.fill(); ripple(p, ex, ey, cup.c.r, "#fff8dc"); }
      }).then(() => { busy = false; stream.remove(); });
      return true;
    });
  },

  // Die Katze winkt, das Glöckchen klingelt, die Münze dreht sich
  maneki(p, n) {
    const cat = p.right ? n[1].firstElementChild : n[1], all = [...cat.children], k = p.right ? 3 : 0;
    const coin = group([all[p.right ? 19 : 20]]), bell = group(all.slice(47 + k, 52 + k));
    const eyes = p.right ? [group(all.slice(34, 38)), group(all.slice(38, 42))] : [];
    const arm = group(all.slice(52 + k)), paw = group(all.slice(54 + k)), shoulder = { x: 286, y: 268 }, wrist = { x: 318, y: 158 };
    const ring = p.wobbler(bell, { x: 200, y: 216 }, { r: [190, 3.4] }), at = center(coin);
    const seen = (x, y) => new DOMPoint(x, y).matrixTransform(p.svg.getScreenCTM().inverse().multiply(cat.getScreenCTM()));
    let waving = false, turning = false;
    p.thing(cat, () => {
      if (waving || calm.matches) return true;
      waving = true;
      ring({ r: 50 });
      tween(1.9, (t) => {
        const on = Math.min(1, t * 8) * (1 - part(t, .85, 1)), beat = (1 - Math.cos(t * Math.PI * 6)) / 2;
        pose(arm, { r: on * (4 - 9 * beat) }, shoulder);
        pose(paw, { r: on * -20 * beat, sy: 1 - .17 * on * beat }, wrist);
        const shut = Math.max(0, 1 - Math.abs(t - .3) / .05, 1 - Math.abs(t - .72) / .05);
        for (const eye of eyes) pose(eye, { sx: 1, sy: 1 - .92 * shut }, eye.middle ||= center(eye));
      }).then(() => { waving = false; });
      return true;
    });
    p.thing(bell, () => ring({ r: 260 }));
    p.thing(coin, () => {
      if (turning || calm.matches) return true;
      turning = true;
      const s = seen(at.x, at.y);
      p.sparkle(s.x, s.y, 58, 9);
      tween(1.3, (t) => pose(coin, { sx: Math.cos(Math.PI * 4 * (1 - (1 - t) ** 2.2)) || .001, sy: 1 + .05 * Math.sin(t * Math.PI) }, at)).then(() => { coin.removeAttribute("transform"); turning = false; });
      return true;
    });
  },

  // Erst ein Auge für den Wunsch, das zweite, wenn er in Erfüllung ging, dann dankt man ihm und verbrennt ihn
  daruma(p, n) {
    const whole = group([n[1]]), inner = n[1].firstElementChild, eyes = ["auge1", "auge2"].map((name) => p.id(name));
    const rock = p.wobbler(whole, { x: 200, y: 372 }, { r: [70, 3] });
    let step = 0, painting = false;
    p.thing(whole, ({ x }) => {
      if (painting) return true;
      p.spend();
      const eye = eyes[step++];
      if (!eye) {
        burn(p, whole, inner, [inner.children[1].getAttribute("d")]);
        store.reach("asche");
        return true;
      }
      painting = true;
      const [pupil, light] = eye.children;
      eye.removeAttribute("display");
      const c = center(pupil);
      light.style.opacity = 0;
      // Der Pinsel setzt an und malt das Auge kreisend aus
      tween(.55, (t) => { const a = (1 - t) * 9; pose(pupil, { x: Math.cos(a) * 5 * (1 - t), y: Math.sin(a) * 5 * (1 - t), s: .12 + .88 * soft(t), r: a * 30 }, c); })
        .then(() => tween(.2, (t) => { light.style.opacity = t; })).then(() => { painting = false; });
      rock({ r: x > 200 ? 34 : -34 });
      return true;
    });
  },

  faecher(p, n) {
    if (p.right) return uchiwa(p, [...n[1].children]);
    // Der Faltfächer klappt zu und wieder auf. Er besteht dabei aus schmalen Streifen, die sich übereinanderlegen. Jeder zeigt
    // einen Ausschnitt aus einem fertigen Bild des Fächers: 15-mal die ganze Zeichnung wäre viel zu langsam
    const pivot = { x: 34, y: 206 }, FROM = -46, TO = 40.9, MID = -2.5, FOLDS = 15, FAR = 285;
    const edges = [{ g: group(n.slice(39, 42)), a: FROM }, { g: group(n.slice(42, 45)), a: TO }];
    const open = group(n.slice(2, 39)), folds = make("g", {}, open.parentNode, open), slices = [];
    const tassel = group(n.slice(46)), fan = group([n[1], folds, open, ...edges.map((e) => e.g), n[45]]);
    const swing = p.wobbler(tassel, { x: 27, y: 206 }, { r: [60, 1.8] });
    folds.style.display = "none";
    const ready = (async () => {
      const canvas = document.createElement("canvas"), size = canvas.width = canvas.height = Math.round((p.svg.getBoundingClientRect().width || 300) * Math.min(2, devicePixelRatio || 1) * 1.2);
      canvas.getContext("2d").drawImage(p.tray.querySelector("img"), 0, 0, size, size);
      const picture = Object.assign(new Image(), { src: canvas.toDataURL() });
      await picture.decode();
      const key = `falte${Math.random().toString(36).slice(2)}-`, wide = (TO - FROM) / FOLDS / 2 + .35;
      const ray = (deg) => `${(pivot.x + Math.cos(deg * Math.PI / 180) * FAR).toFixed(1)} ${(pivot.y + Math.sin(deg * Math.PI / 180) * FAR).toFixed(1)}`;
      for (let i = 0; i < FOLDS; i++) {
        const a = lerp(FROM, TO, (i + .5) / FOLDS), g = make("g", {}, folds);
        make("path", { d: `M${pivot.x} ${pivot.y}L${ray(a - wide)}A${FAR} ${FAR} 0 0 1 ${ray(a + wide)}Z` }, make("clipPath", { id: key + i }, g));
        make("image", { href: picture.src, width: 400, height: 400, "clip-path": `url(#${key + i})` }, g);
        slices.push({ g, a });
      }
    })();
    ready.catch(() => {});
    let shut = 0, busy = false;
    const draw = (q) => {
      folds.style.display = q ? "" : "none";
      open.style.display = q ? "none" : "";
      for (const { g, a } of [...edges, ...slices]) g.setAttribute("transform", `rotate(${((MID - a) * q).toFixed(2)} ${pivot.x} ${pivot.y})`);
      n[1].style.opacity = (1 - q).toFixed(3);
    };
    p.thing(tassel, () => swing({ r: 170 }));
    p.thing(fan, () => {
      if (busy) return true;
      busy = true;
      p.spend();
      const from = shut;
      shut = shut ? 0 : 1;
      swing({ r: shut ? -120 : 150 });
      ready.then(() => tween(shut ? .75 : .6, (t) => draw(lerp(from, shut, shut ? soft(t) : 1 - (1 - t) ** 3)))).then(() => { busy = false; }, () => { shut = from; busy = false; });
      return true;
    });
  },

  // Kraniche schlagen mit den Flügeln und fliegen davon
  kraniche(p, n) {
    for (const g of n.slice(1, 3)) {
      const base = g.getAttribute("transform"), turn = +base.match(/rotate\((-?[\d.]+)/)[1] * Math.PI / 180, dark = [...g.children].filter(isShadow);
      const offset = dark.map((s) => s.getAttribute("transform"));
      p.thing(g, () => {
        p.things.delete(g);
        p.spend();
        if (calm.matches) { g.remove(); return true; }
        p.svg.append(g);
        const far = p.beyond(), lasts = 1.5 + far / 620, bend = rand(-.25, .25);
        tween(lasts, (t) => {
          const s = t * lasts, start = .55, go = Math.max(0, s - start) / (lasts - start), way = far * go ** 1.7, up = soft(Math.min(1, s / 1.1));
          const flap = (1 - Math.cos(s * (s < start ? 15 : 12.5))) / 2;
          const a = turn + bend * go, x = Math.sin(a) * way, y = -Math.cos(a) * way - 5 * flap * up;
          g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) ${base} rotate(${(bend * go * 57).toFixed(2)}) scale(${((1 - .42 * flap) * (1 + .22 * up)).toFixed(4)} ${(1 + .22 * up).toFixed(4)})`);
          dark.forEach((d, i) => { d.setAttribute("transform", `translate(${(16 * up).toFixed(1)} ${(38 * up).toFixed(1)}) ${offset[i]}`); d.style.opacity = (1 - .45 * up).toFixed(3); });
        }).then(() => g.remove());
        return true;
      });
    }
  },

  // Temari hüpfen vom Finger weg, drehen sich dabei und rollen zurück
  temari(p, n) {
    for (const i of [1, 5]) {
      const g = group(n.slice(i, i + 4)), [shadow, , pattern] = g.children, c = center(g.children[1]), at = shadow.getAttribute("transform");
      const spin = group([...pattern.childNodes].filter((m) => m.nodeType === 1)), ball = group([...g.children].slice(1));
      const pos = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, w: 0, turn: 0 };
      let rolling = false;
      const step = (dt) => {
        const k = Math.ceil(dt / .008), h = dt / k;
        for (let j = 0; j < k; j++) {
          pos.vx += (-pos.x * 15 - pos.vx * 2.4) * h;
          pos.vy += (-pos.y * 15 - pos.vy * 2.4) * h;
          pos.vz -= 7 * h;
          pos.z += pos.vz * h;
          if (pos.z < 0) { pos.z = 0; pos.vz = pos.vz < -.35 ? -pos.vz * .56 : 0; }
          pos.x += pos.vx * h;
          pos.y += pos.vy * h;
          pos.w *= Math.exp(-h * (pos.z ? .4 : 1.5));
          pos.turn += pos.w * h;
        }
        rolling = pos.z > 0 || Math.hypot(pos.x, pos.y) > .3 || Math.hypot(pos.vx, pos.vy) > 2 || Math.abs(pos.w) > 1.5;
        if (!rolling) pos.x = pos.y = 0; // die Drehung bleibt
        pose(ball, { x: pos.x - pos.z * 14, y: pos.y - pos.z * 40, s: 1 + pos.z * .22 }, c);
        shadow.setAttribute("transform", `translate(${(pos.x + pos.z * 22).toFixed(2)} ${(pos.y + pos.z * 34).toFixed(2)}) ${at}`);
        shadow.style.opacity = (1 - pos.z * .5).toFixed(3);
        spin.setAttribute("transform", `rotate(${pos.turn.toFixed(2)} ${c.x} ${c.y})`);
        return rolling;
      };
      p.thing(g, ({ x, y }) => {
        if (calm.matches) return true;
        const far = Math.hypot(c.x - x, c.y - y) || 1;
        pos.vx += (c.x - x) / far * 170;
        pos.vy += (c.y - y) / far * 170;
        pos.vz = Math.max(pos.vz, 0) + 2.5;
        pos.w = clamp(pos.w + (x > c.x ? 1 : -1) * 300, 620);
        if (!rolling) animate(step);
        rolling = true;
        return true;
      });
    }
  },
};

// Der runde Fächer: Die Goldfische schwimmen eine Runde, die Seerosen schaukeln, der Fächer selbst wedelt
function uchiwa(p, n) {
  const pads = [group(n.slice(8, 17)), group(n.slice(17, 26))];
  for (const [g, x, y, turn, small] of [[n[6], 186, 128, -62, .98], [n[7], 254, 150, -118, .7]]) {
    const w = group([g]), a = turn * Math.PI / 180, r = 46 * small, middle = { x: 176, y: 158 }; // Mitte des Papiers
    const side = [-1, 1].sort((s, t) => Math.hypot(x - Math.sin(a) * r * s - middle.x, y + Math.cos(a) * r * s - middle.y) - Math.hypot(x - Math.sin(a) * r * t - middle.x, y + Math.cos(a) * r * t - middle.y))[0];
    let busy = false;
    p.thing(w, () => {
      if (busy || calm.matches) return true;
      busy = true;
      tween(2.6, (t) => {
        const on = Math.min(1, t * 7) * Math.min(1, (1 - t) * 5), f = Math.PI * 2 * (.35 * (1 - (1 - t) ** 2) + .65 * soft(t)), u = r * Math.sin(f), v = side * r * (1 - Math.cos(f));
        pose(w, { x: Math.cos(a) * u - Math.sin(a) * v, y: Math.sin(a) * u + Math.cos(a) * v, r: side * f * 180 / Math.PI + on * 7 * Math.sin(t * 34), sy: 1 }, { x, y });
      }).then(() => { w.removeAttribute("transform"); busy = false; });
      return true;
    });
  }
  for (const g of pads) { const bob = p.wobbler(g, center(g), { r: [34, 2.2], x: [40, 2.4], y: [40, 2.4] }); p.thing(g, () => bob({ r: 70, x: 30, y: -24, s: 12 })); }
  const [root] = p.svg.querySelectorAll(":scope > g"), fan = group([root]);
  // Um das Ende des Griffs, mit etwas Tiefe
  const swing = new Swinger({ r: [58, 2.3] }, ({ r }) => (r ? pose(fan, { r, sx: 1 - Math.abs(r) * .004, sy: 1 }, { x: 314, y: 346 }) : fan.removeAttribute("transform")));
  p.thing(fan, ({ x }) => { if (!calm.matches) swing.kick({ r: x > 170 ? -130 : 130 }); return true; });
}

// ---------- Anschluss an js/trays.js ----------
const file = (img) => img.getAttribute("src")?.match(/tablett\/([\w-]+)\.svg/)?.[1];

// Tauscht das Bild gegen die Zeichnung
function wake(tray) {
  if (!pieces.has(tray)) {
    const img = tray.querySelector("img"), name = file(img);
    const making = load(`tablett/${name}`).then((text) => {
      if (pieces.get(tray) !== making) return null; // inzwischen wieder ein anderes
      const svg = drawing(text, "tray-live");
      tray.append(svg);
      const piece = new Piece(tray, svg, name);
      img.style.visibility = "hidden";
      return piece;
    });
    making.catch(() => pieces.delete(tray));
    pieces.set(tray, making);
  }
  return pieces.get(tray);
}

// Wieder das unberührte Bild
export function restore(tray) {
  pieces.delete(tray);
  delete tray.dataset.used;
  const img = tray.querySelector("img");
  img.style.visibility = "";
  for (const n of [...tray.children]) if (n !== img) n.remove();
}
export const isUsed = (tray) => tray.dataset.used !== undefined;

// Die Zeichnungen in Ruhe vorab holen, damit der erste Klick sofort wirkt
export function warm() {
  for (const img of document.querySelectorAll(".tray:not(.away) img")) if (file(img)) load(`tablett/${file(img)}`).catch(() => {});
}

export function setupAccessory() {
  document.addEventListener("pointerdown", async (e) => {
    if (e.button !== 0 || !e.isPrimary || !(e.target instanceof Element) || e.target.closest(BUSY) || document.querySelector("dialog[open]")) return;
    for (const tray of document.querySelectorAll(".tray:not(.away)")) {
      const b = tray.getBoundingClientRect();
      if (!b.width || e.clientX < b.left - REACH || e.clientX > b.right + REACH || e.clientY < b.top - REACH || e.clientY > b.bottom + REACH) continue;
      (await wake(tray).catch(() => null))?.down(e);
    }
  });
}
