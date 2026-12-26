// Zeichnet die Hintergründe, als wären sie von Hand gemacht: mit Holzstock, Schablone, Nadel, Pinsel und Blattmetall auf Papier
// oder Stoff. Läuft als Worker ohne import; js/backdrop.js schickt ihm einen Auftrag und bekommt ein fertiges Bild, genau in
// der Größe des Bildschirms. Jeder Hintergrund ist eine Funktion in SCENES, unter seiner id aus js/designs.js. Sie legt wie ein
// Drucker eine Farbe nach der anderen auf das Blatt (Sheet), mit Maserung, Aussetzern und leicht verrutschten Platten.
// Gleiche Größe ergibt immer dasselbe Bild. Wer hier etwas ändert, zählt EDITION in js/backdrop.js hoch und zeichnet die kleinen
// Vorschauen neu (tools/vorschauen/).
"use strict";

// ---------- Handwerkszeug ----------
const TAU = Math.PI * 2, TILE = 512, MASK = TILE - 1;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const dice = (seed) => () => {
  seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
let R = dice(1); // der Zufall der Hand; jedes Bild fängt mit derselben Zahl an und sieht deshalb immer gleich aus
const between = (a, b) => a + (b - a) * R();
const hash = (i) => { let t = Math.imul(i ^ 0x9E3779B9, 0x85EBCA6B); t ^= t >>> 13; t = Math.imul(t, 0xC2B2AE35); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
const wobble = (x, s = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return mix(hash(i + s * 7919), hash(i + 1 + s * 7919), u) * 2 - 1; };
const wobble2 = (x, y, s = 0) => { const j = Math.floor(y), f = y - j, u = f * f * (3 - 2 * f); return mix(wobble(x, s + j * 57), wobble(x, s + (j + 1) * 57), u); };

// Körnung als Kachel, alle Werte 0 bis 255 gleich häufig: So heißt „10 % Aussetzer“ auch wirklich 10 %
function tile(seed, radii) {
  const r = dice(seed), n = TILE;
  let a = Float32Array.from({ length: n * n }, r), b = new Float32Array(n * n);
  for (const q of radii) for (const landscape of [true, false]) {
    for (let i = 0; i < n; i++) {
      const at = landscape ? (j) => i * n + (j & MASK) : (j) => (j & MASK) * n + i;
      let sum = 0;
      for (let j = -q; j <= q; j++) sum += a[at(j)];
      for (let j = 0; j < n; j++) { b[at(j)] = sum; sum += a[at(j + q + 1)] - a[at(j - q)]; }
    }
    [a, b] = [b, a];
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const counts = new Uint32Array(4096), f = 4095 / (hi - lo);
  for (const v of a) counts[(v - lo) * f | 0]++;
  for (let i = 1; i < 4096; i++) counts[i] += counts[i - 1];
  return Uint8Array.from(a, (v) => counts[(v - lo) * f | 0] / a.length * 255);
}
const FINE = tile(11, [1]), MEDIUM = tile(12, [2, 2]), COARSE = tile(13, [9, 9, 9]);
// Jahresringe, quer geschnitten: langsam dunkler, dann ein harter Abbruch
const RINGS = (() => {
  const a = new Float32Array(2048), r = dice(14);
  for (let p = 0; p < 2048;) {
    const n = 5 + r() ** 2 * 34 | 0, strength = .35 + r() * .65;
    for (let i = 0; i < n && p + i < 2048; i++) a[p + i] = strength * (i / n) ** 2.6;
    p += n;
  }
  return a;
})();

// ---------- Linien und Formen ----------
// Glatte Kurve durch von Hand gesetzte Punkte
function curve(p, closed = false, step = 5) {
  const n = p.length, out = [], at = (i) => (closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), m = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < m; j++) {
      const t = j / m, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  if (!closed) out.push(p[n - 1]);
  return out;
}
const trace = (c, p) => { p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); };
const area = (c, p) => { c.beginPath(); trace(c, p); c.fill(); };
const shape = (c, p) => area(c, curve(p, true));
const place = (p, x, y, s = 1, turn = 0, sy = s) => { const co = Math.cos(turn), si = Math.sin(turn); return p.map(([a, b]) => [x + a * s * co - b * sy * si, y + a * s * si + b * sy * co]); };
// Ein Kreis, wie ihn eine Hand schneidet
function disk(x, y, rx, ry = rx, z = .018, first = 0, until = TAU) {
  const s = R() * 1e4 | 0, n = Math.max(10, Math.ceil((until - first) * Math.max(rx, ry) / 6));
  return Array.from({ length: n + (until - first < TAU ? 1 : 0) }, (_, i) => {
    const a = first + (until - first) * i / n, w = 1 + z * wobble(Math.cos(a) * 1.7 + 9, s) + z * wobble(Math.sin(a) * 1.7 + 5, s + 1);
    return [x + Math.cos(a) * rx * w, y + Math.sin(a) * ry * w];
  });
}
// Geschnittene Linie: Breite schwankt, Anfang und Ende laufen aus (lead, trail: Anteil der Länge)
function line(c, points, w, { lead = .12, trail = .25, z = .22, smooth = true, closed = false } = {}) {
  const p = smooth ? curve(points, closed) : points, n = p.length;
  if (n < 2) return;
  const s = R() * 1e4 | 0, l = [], r = [];
  for (let i = 0; i < n; i++) {
    const a = p[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = p[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = i / (n - 1);
    const dx = b[0] - a[0], dy = b[1] - a[1], q = Math.hypot(dx, dy) || 1;
    let h = w / 2 * (1 + z * wobble(i * .3, s) + z * .5 * wobble(i * .9, s + 1));
    if (lead) h *= Math.min(1, .12 + (t / lead) ** .7);
    if (trail) h *= Math.min(1, .08 + ((1 - t) / trail) ** .8);
    l.push([p[i][0] - dy / q * h, p[i][1] + dx / q * h]);
    r.push([p[i][0] + dy / q * h, p[i][1] - dx / q * h]);
  }
  c.beginPath();
  if (closed) { trace(c, l); trace(c, r.reverse()); } else trace(c, [...l, ...r.reverse()]);
  c.fill("evenodd");
}
const outline = (c, p, w, o) => line(c, p, w, { lead: 0, trail: 0, closed: true, z: .4, ...o });
// Pinsel aus einzelnen Haaren: Geht die Farbe aus, reißt der Strich auf. wide(t) formt ihn, dry: 0 bis 1, loaded: so weit reicht die volle Farbe
function brush(c, points, w, { dry = .5, wide = () => 1, hair = 1.5, smooth = true, loaded = .35 } = {}) {
  const p = smooth ? curve(points, false, 6) : points, n = p.length, m = Math.max(3, Math.round(w / hair * 1.25)), s = R() * 1e4 | 0;
  const normals = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / q, (b[0] - a[0]) / q]; });
  for (let h = 0; h < m; h++) {
    const o = (h + .5) / m - .5 + between(-.4, .4) / m, charge = .5 + .5 * wobble(h * .45, s), edge = Math.abs(o) * 2;
    c.lineWidth = hair * between(.7, 1.7);
    c.beginPath();
    let lead = false;
    const trail = Math.floor(R() * n * .03), until = n - Math.floor(R() * n * (.02 + .08 * dry));
    for (let i = trail; i < until; i++) {
      const t = i / (n - 1), empty = dry * (.18 + 1.05 * clamp((t - loaded) / (1 - loaded)) ** 1.2) * (.55 + .5 * edge + .6 * (1 - charge));
      const here = .5 + .5 * wobble(i * .16 + h * 3.1, s + 3) * .8 + .1 * wobble(h * .8, s + 5) > empty, b = w * o * wide(t);
      const x = p[i][0] + normals[i][0] * b, y = p[i][1] + normals[i][1] * b;
      if (!here) lead = false;
      else if (lead) c.lineTo(x, y);
      else { c.moveTo(x, y); c.lineTo(x + .1, y); lead = true; }
    }
    c.stroke();
  }
}
// Welle, die sich am Ende einrollt; s: 1 nach oben, -1 nach unten
const curl = (x, y, r, s = 1, n = 1.35) => Array.from({ length: 20 }, (_, i) => { const t = (i + 1) / 20, a = s * (Math.PI / 2 - t * n * TAU), q = r * (1 - t * .78); return [x + r * .5 + Math.cos(a) * q * 1.2, y - s * r * .85 + Math.sin(a) * q * .85]; });
// Rechteck, freihändig geschnitten
function box(x, y, w, h, z = 1.2) {
  const s = R() * 1e4 | 0, p = [], nx = Math.max(2, Math.ceil(w / 26)), ny = Math.max(2, Math.ceil(h / 26));
  for (let i = 0; i < nx; i++) p.push([x + w * i / nx, y + z * wobble(i * .6, s)]);
  for (let i = 0; i < ny; i++) p.push([x + w + z * wobble(i * .6, s + 1), y + h * i / ny]);
  for (let i = 0; i < nx; i++) p.push([x + w - w * i / nx, y + h + z * wobble(i * .6, s + 2)]);
  for (let i = 0; i < ny; i++) p.push([x + z * wobble(i * .6, s + 3), y + h - h * i / ny]);
  return p;
}

// ---------- Das Blatt ----------
class Sheet {
  // W, H: Maße in CSS-Pixeln; k: Bildpunkte je CSS-Pixel · of, ax, ay: ein durchsichtiger Ausschnitt des Blatts of, der dort bei ax, ay (in Bildpunkten)
  // beginnt. Was man darauf druckt, sieht genauso aus wie auf dem ganzen Blatt
  constructor(W, H, k, { night = false, garden = null, of = null, ax = 0, ay = 0 } = {}) {
    Object.assign(this, { W, H, k, w: Math.round(W * k), h: Math.round(H * k), landscape: W > H, min: Math.min(W, H), garden, of, ax, ay });
    R = dice(7);
    this.image = new ImageData(this.w, this.h);
    this.c = new OffscreenCanvas(this.w, this.h).getContext("2d", { willReadFrequently: true });
    this.count = 0;
    this.glow = night ? new Uint8Array(this.w * this.h) : null; // was in der Nacht leuchtet, s. dusk()
  }
  // Nur in der Nachtfassung: ein Druck mehr, der den Zufall der übrigen nicht verschiebt
  atNight(work) {
    if (!this.glow) return;
    const r = R, count = this.count;
    R = dice(5);
    work();
    R = r;
    this.count = count;
  }
  // Nacht: alles dunkler und kühler, in der Mitte heller wie unter einer Lampe. Was mit glow gedruckt ist, bleibt hell
  dusk(bright = 1) {
    const { w, h, glow, ax, ay } = this, d = this.image.data, all = this.of || this;
    if (!glow) return;
    for (let y = 0, o = 0; y < h; y++) {
      const v = ((y + ay) / all.h - .42) / .9;
      for (let x = 0; x < w; x++, o++) {
        const u = ((x + ax) / all.w - .5) / 1.2, t = Math.min(1, u * u * 1.6 + v * v * 1.6), z = o * 4, m = glow[o] / 255, f = bright * (1 - m), a = mix(.5, .2, t) * f, b = mix(.58, .28, t) * f, i = m * .97;
        const g = (d[z] * .3 + d[z + 1] * .59 + d[z + 2] * .11) * .22;
        d[z] = d[z] * i + (d[z] * .78 + g) * a; d[z + 1] = d[z + 1] * i + (d[z + 1] * .78 + g) * a; d[z + 2] = d[z + 2] * i + (d[z + 2] * .78 + g) * b;
      }
    }
  }
  // Weiche Größe über das ganze Blatt, grob gerechnet und dazwischen gemittelt
  field(fn, reach = 14) {
    const { w, h, k } = this, s = reach * k, gw = Math.ceil(w / s) + 2, gh = Math.ceil(h / s) + 2, g = new Float32Array(gw * gh), out = new Float32Array(w * h);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = fn(i * reach, j * reach);
    for (let y = 0, o = 0; y < h; y++) {
      const j = Math.floor(y / s), fy = y / s - j, z = j * gw;
      for (let x = 0; x < w; x++, o++) {
        const i = Math.floor(x / s), fx = x / s - i, a = g[z + i] + (g[z + i + 1] - g[z + i]) * fx, b = g[z + gw + i] + (g[z + gw + i + 1] - g[z + gw + i]) * fx;
        out[o] = a + (b - a) * fy;
      }
    }
    return out;
  }
  // Maserung des Druckstocks; knots: Astlöcher [x, y, Breite, Höhe, Stärke]
  woodgrain({ dense = 3.2, knots = [], wild = 20, upright = false, seed = R() * 1e4 | 0 } = {}) {
    const { w, h, k, ax, ay } = this, s = seed, out = new Uint8Array(w * h);
    const v = this.field((x, y) => {
      x += ax / k; y += ay / k;
      if (upright) [x, y] = [y, x];
      let q = y + wild * wobble2(x * .0021, y * .006, s) + wild * .22 * wobble2(x * .009, y * .02, s + 9);
      for (const [ax, ay, b, n, st] of knots) q += st * Math.exp(-(((x - ax) / b) ** 2) - ((y - ay) / n) ** 2);
      return q + 4000;
    }, 10);
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) {
      const q = v[o] * dense, i = Math.floor(q), f = q - i, a = RINGS[i & 2047], ring = a + (RINGS[i + 1 & 2047] - a) * f;
      const lx = (upright ? y + ay : x + ax) / k, ly = (upright ? x + ax : y + ay) / k;
      out[o] = 255 * ring * (.55 + .45 * MEDIUM[((ly * 1.3 | 0) & MASK) * TILE + ((lx * .09 | 0) & MASK)] / 255);
    }
    return out;
  }
  // Spuren eines breiten Färbepinsels, Bahn neben Bahn
  strokes({ wide = 70, upright = false, wild = 9 } = {}) {
    const { w, h, k } = this, s = R() * 1e4 | 0, out = new Uint8Array(w * h);
    const v = this.field((x, y) => { if (upright) [x, y] = [y, x]; return y + wild * wobble2(x * .0032, y * .004, s) + 3000; }, 12);
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) {
      const q = v[o], l = (upright ? y : x) / k, b = q / wide, j = Math.floor(b), f = b - j;
      const fx = l * .035 + j * 40, i = Math.floor(fx), t = fx - i, z = ((q * 1.15 | 0) & MASK) * TILE, z2 = ((q * .5 + 77 | 0) & MASK) * TILE;
      const hair = MEDIUM[z + (i & MASK)] * (1 - t) + MEDIUM[z + (i + 1 & MASK)] * t, dull = MEDIUM[z2 + (i & MASK)] * (1 - t) + MEDIUM[z2 + (i + 1 & MASK)] * t;
      out[o] = clamp(hair * .42 + dull * .3 + 60 * hash(j + s) + (f < .09 ? 44 * (1 - f / .09) : 0), 0, 255);
    }
    return out;
  }
  paper(color, { grain = .05, flecks = .35, fleckColor = "#6b543a" } = {}) {
    const { w, h, k } = this, d = this.image.data, [r, g, b] = hex(color), f = 1.4 / k;
    for (let y = 0, o = 0; y < h; y++) {
      const z = ((y * f | 0) & MASK) * TILE, z2 = ((y * f * .6 | 0) & MASK) * TILE;
      for (let x = 0; x < w; x++, o += 4) {
        const q = 1 + grain * ((FINE[z + ((x * f | 0) & MASK)] * 1.5 + MEDIUM[z2 + ((x * f * .45 | 0) & MASK)] * .5) / 255 - 1);
        d[o] = r * q; d[o + 1] = g * q; d[o + 2] = b * q; d[o + 3] = 255;
      }
    }
    // Einschlüsse im Papier: Rindenstückchen, manche länglich
    if (flecks) this.print(fleckColor, { opacity: .55, rough: 1.4, edge: 0 }, (c) => {
      for (let i = this.W * this.H / 2400 * flecks; i > 0; i--) {
        const x = R() * this.W, y = R() * this.H, a = R() * TAU, l = R() < .25 ? between(3, 9) : between(.8, 2.4);
        line(c, [[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], between(.6, 1.8), { smooth: false });
      }
    });
  }
  // Stoff aus einzelnen Fäden: Jeder nimmt die Farbe etwas anders an. Merkt sich das Gewebe für Drucke darauf (onCloth)
  cloth(color, draw, { thread = 2.7, uneven = .2, deep = .3 } = {}) {
    const { w, h, k } = this, a = this.block(draw), d = this.image.data, [r, g, b] = hex(color), s = R() * 1e4 | 0;
    const weave = this.weave || (this.weave = new Uint8Array(w * h).fill(128)), p = thread * k, coarse = p < 2.4;
    const v = this.field((x, y) => 1.6 * wobble2(x * .02, y * .008, s), 20), u = this.field((x, y) => 1.6 * wobble2(x * .008, y * .02, s + 4), 20);
    const tone = (i, l) => { const f = l * .045 + i * 31, j = Math.floor(f), t = f - j, z = (i * 13 & MASK) * TILE; return ((MEDIUM[z + (j & MASK)] * (1 - t) + MEDIUM[z + (j + 1 & MASK)] * t) / 255 - .5) * 1.1 + (hash(i + s) - .5) * .9; };
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) {
      if (!a[o]) continue;
      const fx = (x / k + v[o]) / thread, fy = (y / k + u[o]) / thread, i = Math.floor(fx), j = Math.floor(fy);
      let q;
      if (coarse) q = 1 + uneven * .4 * (tone(i, y / k) + tone(j + 5000, x / k)) - deep * .3;
      else {
        const top = (i + j & 1) === 0, t = top ? fx - i : fy - j, l = top ? fy - j : fx - i;
        q = 1 + uneven * (top ? tone(i, y / k) : tone(j + 5000, x / k)) - deep * (1.7 * (t - .5) ** 2 * 1.6 + .9 * (l - .5) ** 2);
      }
      weave[o] = clamp(q * 128, 0, 255);
      const e = a[o] / 255, z = o * 4;
      d[z] += (r * q - d[z]) * e; d[z + 1] += (g * q - d[z + 1]) * e; d[z + 2] += (b * q - d[z + 2]) * e;
      if (this.glow) this.glow[o] *= 1 - e;
    }
  }
  // Zeichnet auf den leeren Druckstock und gibt zurück, wo Farbe steht; vx, vy: verrutscht aufgelegt
  block(draw, [vx, vy] = [0, 0]) {
    const { c, w, h, k, ax, ay } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    c.clearRect(0, 0, w, h);
    c.setTransform(k, 0, 0, k, vx * k - ax, vy * k - ay);
    c.fillStyle = c.strokeStyle = "#000";
    c.lineCap = c.lineJoin = "round";
    draw(c);
    if (this.dry) return null;
    this.raw = c.getImageData(0, 0, w, h).data;
    const a = new Uint8Array(w * h), d = this.raw;
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    return a;
  }
  // Druckt eine Farbe. opacity: Kraft der Farbe · multiply: lasierend wie Tinte, sonst deckend wie Gouache · hard: geschnittene
  // Kante statt Verlauf · rough: wie ausgefranst · gaps: Anteil der Stellen ohne Farbe · edge: Farbe sammelt sich an der Kante ·
  // texture, force: Maserung oder Pinselbahnen · v: verrutscht · onCloth: Farbe sitzt auf den Fäden · glow: leuchtet in der
  // Nacht, 0 bis 1 · ohne color gelten die Farben der Zeichnung · clean: genau wie gezeichnet, ohne raue Kante
  print(color, { opacity = 1, multiply = false, hard = true, rough = 1, gaps = .03, edge = .16, texture = null, force = .5, v, onCloth = 0, glow = 0, clean = false } = {}, draw) {
    const { w, h, k, ax, ay, of } = this, a = this.block(draw, v), raw = this.raw, d = this.image.data, weave = onCloth && this.weave, n = ++this.count, bright = this.glow;
    if (!a) return; // dry: nur gezeichnet, damit der Zufall der folgenden Drucke derselbe bleibt
    const [fr, fg, fb] = color ? hex(color) : [0, 0, 0];
    let y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = y * w, e = x + w; x < e; x++) if (a[x]) { if (y < y0) y0 = y; y1 = y; break; }
    if (y1 < 0) return;
    const r = Math.max(1, Math.round(k * 1.05)), soft = clean ? a : this.blur(a, r, y0, y1), inner = edge && hard && !clean ? this.blur(soft, Math.max(1, Math.round(k * 2.4)), y0, y1) : null;
    y0 = Math.max(0, y0 - r); y1 = Math.min(h - 1, y1 + r);
    const f1 = 1.7 / k, f2 = .8 / k, f3 = .5 / k, ox = n * 97, oy = n * 53, steep = k < .7 ? 1.6 : 2.4;
    const lo = gaps * 255 - 26, hi = gaps * 255 + 20;
    for (let y = y0; y <= y1; y++) {
      const v = y + ay, z1 = ((v * f1 + oy | 0) & MASK) * TILE, z2 = ((v * f2 + ox | 0) & MASK) * TILE, z3 = ((v * f3 + oy | 0) & MASK) * TILE;
      for (let x = 0, o = y * w; x < w; x++, o++) {
        let q = soft[o];
        if (!q) continue;
        q /= 255;
        const u = x + ax, fine = FINE[z1 + ((u * f1 + ox | 0) & MASK)], medium = MEDIUM[z2 + ((u * f2 + oy | 0) & MASK)];
        const m = clean ? 0 : 4 * q * (1 - q);
        q += ((fine - 128) * .0021 + (medium - 128) * (hard ? .0021 : .0004)) * rough * m * (hard ? 1 : .55);
        if (hard && !clean) q = (q - .5) * steep + .5;
        if (q <= 0) continue;
        if (q > 1) q = 1;
        // Aussetzer: feine Punkte dort, wo der Druck schwach war
        if (gaps) { const l = fine * .45 + MEDIUM[z3 + ((u * f3 + ox | 0) & MASK)] * .55; if (l < hi) q *= l <= lo ? .12 : .12 + .88 * (l - lo) / (hi - lo); }
        let s = opacity;
        if (texture) s *= 1 - force * texture[o] / 255;
        if (inner) { const i = inner[o] / 255; s *= 1 - edge + 2 * edge * (1 - i) * 1.6; }
        if (weave) s *= 1 - onCloth * (1 - clamp((weave[o] - 70) / 70));
        q *= s > 1 ? 1 : s;
        if (bright && (glow || !multiply)) bright[o] = Math.max(bright[o] * (1 - q), 255 * q * glow);
        const z = o * 4;
        let cr = fr, cg = fg, cb = fb;
        if (!color) { if (!raw[z + 3]) continue; cr = raw[z]; cg = raw[z + 1]; cb = raw[z + 2]; }
        if (of) { // auf durchsichtigem Grund
          const under = d[z + 3] / 255 * (1 - q), sum = q + under;
          d[z] = (cr * q + d[z] * under) / sum; d[z + 1] = (cg * q + d[z + 1] * under) / sum; d[z + 2] = (cb * q + d[z + 2] * under) / sum; d[z + 3] = sum * 255;
        } else if (multiply) { d[z] *= 1 - q * (1 - cr / 255); d[z + 1] *= 1 - q * (1 - cg / 255); d[z + 2] *= 1 - q * (1 - cb / 255); }
        else { d[z] += (cr - d[z]) * q; d[z + 1] += (cg - d[z + 1]) * q; d[z + 2] += (cb - d[z + 2]) * q; }
      }
    }
  }
  blur(a, r, y0, y1) {
    const { w, h } = this, b = new Uint8Array(w * h), out = new Uint8Array(w * h), n = 2 * r + 1;
    const top = Math.max(0, y0 - r), bottom = Math.min(h - 1, y1 + r);
    for (let y = y0; y <= y1; y++) {
      const z = y * w;
      let s = a[z] * (r + 1);
      for (let i = 1; i <= r; i++) s += a[z + Math.min(w - 1, i)];
      for (let x = 0; x < w; x++) { b[z + x] = s / n; s += a[z + Math.min(w - 1, x + r + 1)] - a[z + Math.max(0, x - r)]; }
    }
    const s = new Uint32Array(w);
    for (let i = -r; i <= r; i++) { const z = clamp(top + i, 0, h - 1) * w; for (let x = 0; x < w; x++) s[x] += b[z + x]; }
    for (let y = top; y <= bottom; y++) {
      const z = y * w, p = Math.min(h - 1, y + r + 1) * w, m = Math.max(0, y - r) * w;
      for (let x = 0; x < w; x++) { out[z + x] = s[x] / n; s[x] += b[p + x] - b[m + x]; }
    }
    return out;
  }
  // Von Hand gewischter Verlauf (bokashi); stops: [Stelle 0 bis 1, Deckkraft]
  gradient(c, x0, y0, x1, y1, stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const [t, a] of stops) g.addColorStop(t, `rgb(0 0 0 / ${a})`);
    c.fillStyle = g;
    c.fillRect(-20, -20, this.W + 40, this.H + 40);
    c.fillStyle = "#000";
  }
  copy() { return new ImageData(new Uint8ClampedArray(this.image.data), this.w, this.h); }
  fillAll(c) { c.fillRect(-20, -20, this.W + 40, this.H + 40); }
}

// ---------- Die Hintergründe ----------
const INK = "#2a2530", BLACK = "#1d1a24";
const SCENES = {};
// Diese Bilder haben Umrisse in backgrounds/<name>.json, die work() vorher lädt
const DRAWN = { monate: "monate", neonwand: "neonwand", hokusai: "hokusai", ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`jahreslauf-${i + 1}`, "monate"])) };
let DRAWING = null;

SCENES.fuji = (S) => {
  const { W, H, landscape } = S, px = W * (landscape ? .67 : .62), foot = H * .95, high = Math.min(H * .6, W * .98), py = foot - high;
  S.paper("#cdbb94", { grain: .08 });
  const woodgrain = S.woodgrain({ dense: 2.6, wild: 26, knots: [[W * .22, H * .2, 170, 24, 46], [W * .9, H * .55, 130, 18, -34]] });
  // Schäfchenwolken: aus dem Blau ausgespart, in Zügen von rechts oben nach links unten
  const clouds = landscape
    ? [[.03, .13, .16], [.12, .175, .2], [.29, .12, .11], [.02, .25, .1], [.17, .27, .17], [.36, .235, .13], [.27, .34, .15], [.05, .385, .19], [.31, .43, .09], [.82, .1, .13], [.88, .165, .16], [.8, .24, .07], [.91, .33, .12], [.47, .085, .12], [.42, .16, .07]]
    : [[.02, .1, .4], [.3, .135, .5], [.62, .09, .3], [.05, .19, .3], [.4, .22, .34], [.7, .2, .32], [.02, .28, .36], [.3, .315, .22], [.75, .33, .3]];
  const cloud = (c) => {
    for (const [x, y, l] of clouds) for (let i = 0; i < 5; i++) {
      const a = x * W + between(-.1, .4) * l * W, b = l * W * between(.45, 1), h = Math.max(3.4, H * .009) * between(.6, 1.5), yy = y * H + i * H * .0115;
      line(c, Array.from({ length: 9 }, (_, j) => [a + b * j / 8, yy + 2.4 * wobble(j * .8, i * 9 + (x * 99 | 0))]), h, { lead: .35, trail: .5, z: .75 });
    }
  };
  const sequence = R; // beide Blau-Stöcke haben dieselben Wolken
  const seed = 4711;
  S.print("#41688a", { opacity: .93, hard: false, texture: woodgrain, force: .42, gaps: .05, multiply: true }, (c) => {
    S.gradient(c, 0, 0, 0, H * .86, [[0, 1], [.45, .92], [.8, .35], [1, .05]]);
    c.globalCompositeOperation = "destination-out";
    R = dice(seed); cloud(c); R = sequence;
  });
  S.print("#1c3a66", { opacity: .95, hard: false, texture: woodgrain, force: .35, gaps: .04, multiply: true, v: [1.5, .8] }, (c) => {
    S.gradient(c, 0, 0, 0, H * .42, [[0, 1], [.3, .8], [1, 0]]);
    c.globalCompositeOperation = "destination-out";
    R = dice(seed); cloud(c); R = sequence;
  });
  const left = [[.01, 0], [.05, .1], [.12, .235], [.22, .4], [.36, .575], [.55, .735], [.78, .86], [1.1, .95]].map(([a, b]) => [px - a * W * (landscape ? .8 : 1.7), py + b * high]);
  const right = [[.03, .004], [.06, .09], [.13, .24], [.24, .45], [.38, .65], [.56, .83], [.8, .97]].map(([a, b]) => [px + a * W * (landscape ? .62 : 1.3) + 12, py + b * high]);
  const crater = [[px - 1, py], [px + 9, py + 4], [px + 17, py - 2], [px + 25, py + 3]];
  const mountain = [...curve([...left].reverse()), ...crater, ...curve(right), [W + 60, H + 40], [-60, H + 40]];
  S.atNight(() => {
    const mx = W * (landscape ? .36 : .26), my = H * (landscape ? .5 : .47), r = S.min * .05;
    S.print("#f1ecd8", { gaps: 0, edge: 0, opacity: .9, glow: .8 }, (c) => { for (let i = 0; i < W * H / 5200; i++) { const x = R() * W, y = R() ** 1.4 * H * .62, a = between(.5, 1.5); if (Math.hypot(x - mx, y - my) > r * 1.6) shape(c, disk(x, y, a, a, .2)); } });
    S.print("#d9d2b4", { hard: false, gaps: 0, opacity: .4, glow: .3 }, (c) => { const g = c.createRadialGradient(mx, my, r, mx, my, r * 5); g.addColorStop(0, "rgb(0 0 0 / .8)"); g.addColorStop(.4, "rgb(0 0 0 / .2)"); g.addColorStop(1, "rgb(0 0 0 / 0)"); c.fillStyle = g; c.fillRect(mx - r * 5, my - r * 5, r * 10, r * 10); });
    S.print("#efe6c4", { gaps: .04, opacity: 1.1, glow: .95 }, (c) => area(c, disk(mx, my, r, r, .01)));
  });
  const slope = S.woodgrain({ dense: 3.4, wild: 34 });
  S.print("#b0502f", { texture: slope, force: .3, gaps: .05, v: [-1.5, 1] }, (c) => area(c, mountain));
  S.print("#4b2320", { hard: false, multiply: true, texture: slope, force: .3, opacity: .9 }, (c) => {
    c.save(); c.beginPath(); trace(c, mountain); c.clip();
    S.gradient(c, 0, py, 0, py + high * .5, [[0, .95], [.35, .55], [1, 0]]);
    c.restore();
  });
  // Schneerinnen: folgen dem Hang, jede anders lang
  const gully = (o, l, b) => {
    const s = Math.sign(o || .1), a = Math.abs(o), x = px + 11 + o * 15, y = py + 2 + (a > .8 ? (a - .8) * high * .055 : 0), n = 7;
    return [Array.from({ length: n }, (_, i) => { const t = i / (n - 1) * l; return [x + s * (a * .23 + .015) * high * (t + t * t * .5) + 2.5 * wobble(i * .9, o * 31 | 0), y + t * high]; }), b];
  };
  S.print("#ece2cc", { gaps: .05, edge: 0, glow: .35 }, (c) => {
    for (const [o, l, b] of [[-1.5, .2, 5], [-1.1, .13, 6], [-.8, .3, 6], [-.45, .17, 7], [-.1, .24, 6], [.2, .13, 7], [.5, .33, 6], [.85, .2, 6], [1.15, .27, 5], [1.5, .15, 5]]) {
      const [p, w] = gully(o, l, b); line(c, p, w * (landscape ? 1 : .75), { lead: 0, trail: .75, z: .4 });
    }
  });
  S.print("#6d2c20", { gaps: .12, edge: 0, opacity: .75 }, (c) => {
    for (let i = 0; i < 17; i++) { const o = between(-1.7, 1.7), [p] = gully(o, between(.35, .72), 2); line(c, p.slice(2), between(1, 2.3), { lead: .4, trail: .5, z: .5 }); }
  });
  // Wald: am Fuß dicht, nach oben einzelne Bäume, jeder ein Druck mit der Messerspitze
  const top = (x) => { const p = x < px ? left : right; for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; if ((x - a[0]) * (x - b[0]) <= 0) return mix(a[1], b[1], (x - a[0]) / (b[0] - a[0])); } return foot; };
  const tree = (c, x, y, h) => area(c, [[x - h * .3 * between(.7, 1.2), y], [x - h * .1, y - h * .45], [x + between(-1, 1), y - h * between(.9, 1.2)], [x + h * .12, y - h * .5], [x + h * .3 * between(.7, 1.2), y]]);
  S.print("#33503f", { texture: slope, force: .25, gaps: .06 }, (c) => {
    for (let i = W * 2.6; i > 0; i--) {
      const x = R() * W, u = R() ** 1.7, y = H * .93 - u * high * .42, g = top(x) + 8;
      if (y > g) tree(c, x, y, between(5, 10) * (1 - u * .4));
    }
  });
  S.print("#22382f", { texture: slope, force: .3 }, (c) => {
    const ridge = (x) => H * .885 + H * .03 * wobble(x * .0045, 5) + (x / W - .5) ** 2 * H * -.06;
    const p = [[-20, H + 20]];
    for (let x = -20; x < W + 20; x += 8) p.push([x, ridge(x)]);
    area(c, [...p, [W + 20, H + 20]]);
    for (let x = -10; x < W + 10; x += between(5, 11)) tree(c, x, ridge(x) + 4, between(10, 21));
  });
  S.print("#121d1d", { hard: false, multiply: true, opacity: .85 }, (c) => S.gradient(c, 0, H * .9, 0, H, [[0, 0], [1, .9]]));
  S.print("#1f2c46", { gaps: .13, edge: 0, opacity: .9, v: [1, -.6] }, (c) => {
    line(c, left, 2.6, { lead: 0, trail: .5, z: .45 });
    line(c, right, 2.6, { lead: 0, trail: .4, z: .45 });
    line(c, crater, 2.2, { lead: 0, trail: 0, smooth: false });
  });
};

// Flügel: vorn eine Kante über den Bug zur Spitze, hinten n Schwungfedern
function wing(front, back, bend, tip, n, rounding = .5) {
  const rim = curve([front, bend, tip]), edge = [...rim], lines = [], m = [mix(bend[0], back[0], .55), mix(bend[1], back[1], .55)];
  const along = (t) => [mix(mix(tip[0], m[0], t), mix(m[0], back[0], t), t), mix(mix(tip[1], m[1], t), mix(m[1], back[1], t), t)];
  for (let i = 0; i < n; i++) {
    const a = along(i / n), b = along((i + 1) / n), v = rim[Math.round((1 - (i + 1) / n * .94) * (rim.length - 1))], q = Math.hypot(b[0] - v[0], b[1] - v[1]) || 1;
    const bulge = Math.hypot(b[0] - a[0], b[1] - a[1]) * rounding, r = [(b[0] - v[0]) / q * bulge, (b[1] - v[1]) / q * bulge];
    for (let j = 1; j <= 6; j++) { const t = j / 6, w = Math.sin(t * Math.PI) ** .6; edge.push([mix(a[0], b[0], t) + r[0] * w, mix(a[1], b[1], t) + r[1] * w]); }
    if (i < n - 1) lines.push([b, [mix(b[0], v[0], .45), mix(b[1], v[1], .45) - 1], [mix(b[0], v[0], .8), mix(b[1], v[1], .8)]]);
  }
  return { edge, lines, rim };
}
// Wildgänse der Augustkarte, von der Seite
const GOOSE = {
  body: curve([[-52, 9], [-34, 1], [-10, -6], [14, -6], [32, -12], [50, -21], [59, -23], [62, -18], [53, -13], [38, -1], [20, 8], [-6, 13], [-30, 13]], true),
  tail: [[-30, 5], [-56, 2], [-50, 8], [-58, 11], [-49, 14], [-52, 20], [-30, 13]],
  beak: [[58, -23], [66, -20], [75, -13], [62, -15]],
  far: wing([16, -8], [-10, -6], [6, -38], [-34, -72], 6),
  near: wing([20, -4], [-16, 6], [-20, -34], [-88, -40], 8),
};
const geese = (S, places) => {
  const all = (c, which) => { for (const [x, y, s, d] of places) for (const w of which) area(c, place(GOOSE[w].edge || GOOSE[w], x, y, s, d)); };
  S.print("#cf9440", { v: [-1.6, 1.1], gaps: .05 }, (c) => all(c, ["far", "tail", "body", "near"]));
  S.print("#8e2b22", { v: [1, 1], gaps: .05 }, (c) => {
    all(c, ["beak"]);
    for (const [x, y, s, d] of places) for (const w of ["far", "near"]) line(c, place(GOOSE[w].rim, x, y, s, d), 7 * s, { smooth: false, lead: 0, trail: .5 });
  });
  S.print(BLACK, { gaps: .06, edge: 0, opacity: .95 }, (c) => {
    for (const [x, y, s, d] of places) {
      const w = 2 * s ** .6;
      outline(c, place(GOOSE.body, x, y, s, d), w, { smooth: false });
      for (const f of ["far", "near"]) {
        c.globalCompositeOperation = "destination-out"; area(c, place(GOOSE[f].edge, x, y, s, d)); c.globalCompositeOperation = "source-over";
        outline(c, place(GOOSE[f].edge, x, y, s, d), w * 1.05, { smooth: false });
        for (const l of GOOSE[f].lines) line(c, place(l, x, y, s, d), w * .85, { lead: 0, trail: .5 });
      }
      for (const l of [[[-34, 5], [-54, 2]], [[-34, 8], [-55, 11]], [[-32, 12], [-50, 18]], [[24, 1], [36, -5], [46, -13]]]) line(c, place(l, x, y, s, d), w * .8, { lead: .1, trail: .4 });
      c.beginPath(); c.arc(...place([[55.5, -19.5]], x, y, s, d)[0], 1.5 * s, 0, TAU); c.fill();
    }
  });
};

// August: Mond über dem Susuki-Hügel
SCENES.susuki = (S) => {
  const { W, H, landscape, min } = S, r = min * (landscape ? .27 : .34), mx = W * (landscape ? .3 : .42), my = H * (landscape ? .37 : .3);
  S.paper("#dcc9a0", { grain: .05, flecks: 1.2 });
  const woodgrain = S.woodgrain({ dense: 3, wild: 16, knots: [[W * .8, H * .24, 190, 30, 60]] });
  const moon = disk(mx, my, r, r * .985, .008);
  S.print("#b23a2c", { texture: woodgrain, force: .3, gaps: .05, v: [2.5, 1.5] }, (c) => { S.fillAll(c); c.globalCompositeOperation = "destination-out"; area(c, moon); });
  S.print("#6c1f22", { hard: false, multiply: true, texture: woodgrain, force: .5, opacity: .8, v: [2.5, 1.5] }, (c) => {
    S.gradient(c, 0, 0, 0, H * .5, [[0, .85], [.35, .4], [1, 0]]);
    c.globalCompositeOperation = "destination-out"; area(c, moon);
  });
  S.atNight(() => S.print("#dcc9a0", { gaps: .02, opacity: .6, glow: .85 }, (c) => area(c, moon)));
  S.print(BLACK, { gaps: .2, edge: 0, opacity: .85 }, (c) => outline(c, moon, 3.2, { z: .5 }));
  const crest = (x) => { const t = x / W; return H * (landscape ? .6 : .58) - H * .13 * Math.sin(clamp(t * .92 + .13) * Math.PI) ** 1.2 + H * .1 * t + 1.6 * wobble(x * .03, 3); };
  const hill = [[-20, H + 20]];
  for (let x = -20; x <= W + 20; x += 10) hill.push([x, crest(x)]);
  hill.push([W + 20, H + 20]);
  S.print("#5d4d4e", { gaps: 0, edge: 0, opacity: 1.3 }, (c) => area(c, hill));
  // Susuki: Büschel gebogener Halme, aus dem Schwarz herausgeschnitten
  S.print("#211d28", { texture: S.woodgrain({ dense: 3.6, wild: 30 }), force: .12, gaps: .035, v: [1, 1.5] }, (c) => {
    area(c, hill);
    c.globalCompositeOperation = "destination-out";
    // Büschel ineinanderliegender Bögen, die der Wind alle in eine Richtung legt
    const e = landscape ? 196 : 130;
    for (let j = 0; j * e * .3 < H * .62; j++) for (let i = -1; i < W / e + 1; i++) {
      const x = (i + (j * .38) % 1) * e + between(-22, 22), y = crest(clamp(x, 0, W)) + e * .42 + j * e * .3 + between(-10, 10), n = 4 + (R() * 3 | 0), g = between(.85, 1.15);
      for (let q = 0; q < n; q++) {
        const f = 1 - q * .15, l = e * .98 * f * g, h = e * .36 * f * g, u = x + q * e * .035, o = y + q * 3;
        line(c, [[u, o], [u + l * .13, o - h * .62], [u + l * .36, o - h], [u + l * .66, o - h * .8], [u + l, o - h * .22 + q * 2]], between(2.2, 3.6), { lead: .2, trail: .6, z: .3 });
      }
    }
  });
  // Rispen vor dem roten Himmel
  const panicles = landscape ? [[.9, .5, -.16], [.935, .62, -.1], [.965, .46, -.2], [.99, .57, -.12], [1.01, .66, -.17], [.03, .4, .16], [.065, .3, .2]] : [[.9, .36, -.2], [.97, .42, -.16], [1.02, .34, -.24], [.04, .26, .2]];
  const swing = ([x, h, n]) => { const u = x * W, o = crest(clamp(u, 0, W)) + 40, l = h * H * .8 + 40, d = n * l; return [[u, o], [u + d * .12, o - l * .4], [u + d * .42, o - l * .75], [u + d, o - l]]; };
  S.print("#211d28", { gaps: .05, edge: 0 }, (c) => panicles.forEach((r) => line(c, swing(r), 3.4, { lead: 0, trail: .5 })));
  const plume = (c, w, dx) => {
    for (const r of panicles) {
      const p = curve(swing(r)), [ex, ey] = p[p.length - 1], s = Math.sign(r[2]);
      for (let i = 0; i < 15; i++) {
        const f = i / 14, q = p[Math.round((1 - f * .2) * (p.length - 1))], l = mix(30, 74, Math.sin(f * 2.6)) * (landscape ? 1 : .72), a = s * between(.75, 1.25) * (i % 4 ? 1 : -.35);
        line(c, [[q[0] + dx, q[1]], [q[0] + a * l * .35 + dx, q[1] - l * .42], [q[0] + a * l * .75 + dx, q[1] - l * .4], [q[0] + a * l * 1.1 + dx, q[1] - l * .06]], w * between(.8, 1.3), { lead: .3, trail: .5, z: .5 });
      }
    }
  };
  S.print("#e0cda6", { gaps: .08, edge: 0, v: [1.4, -1] }, (c) => plume(c, 3.6, 0));
  S.print("#211d28", { gaps: .1, edge: 0 }, (c) => plume(c, 1.5, 1));
  geese(S, landscape ? [[W * .69, H * .17, 1.15, -.1], [W * .84, H * .15, 1, -.03], [W * .64, H * .33, .82, -.14]] : [[W * .82, H * .12, .62, -.12], [W * .6, H * .085, .5, -.05]]);
};

// Seigaiha, mit der Schablone auf Indigo gedruckt: Jeder Bogen ist einzeln geschnitten
SCENES.wellen = (S) => {
  const { W, H, landscape } = S, r = landscape ? 62 : 46;
  S.paper("#2b456f", { grain: .1, flecks: 0 });
  const lane = S.strokes({ wide: 84 });
  S.print("#16284d", { hard: false, multiply: false, opacity: .85, texture: lane, force: .85, gaps: .02 }, (c) => S.fillAll(c));
  const fans = [];
  for (let j = 0; j * r * .5 < H + r * 1.6; j++) for (let i = -1; i * r * 2 < W + r * 2; i++) fans.push({ x: (i + (j % 2) * .5) * r * 2 + between(-1.4, 1.4), y: j * r * .5 + between(-1, 1) + r * .35, i, j });
  // Helle und dunkle Schuppen ziehen in Bändern durchs Bild wie Licht auf dem Wasser
  const bandOf = (f) => { const q = f.x * .0042 + f.y * .0085 + .9 * Math.sin(f.x * .0036 + 1.2); return ((q % 2.6) + 2.6) % 2.6; };
  const inScales = (draw) => (c) => {
    for (const f of fans) {
      c.globalCompositeOperation = "destination-out"; c.beginPath(); c.arc(f.x, f.y, r * 1.0, 0, TAU); c.fill();
      c.globalCompositeOperation = "source-over"; draw(c, f);
    }
  };
  const loaded = (f, q) => disk(f.x, f.y, r * q, r * q, .012);
  S.print("#3f6590", { texture: lane, force: .45, gaps: .07, opacity: .8, v: [1.2, -.8] }, inScales((c, f) => { if (bandOf(f) < .42) area(c, loaded(f, .97)); }));
  S.print("#0f1d3b", { texture: lane, force: .3, gaps: .05, opacity: .85, v: [-1, 1] }, inScales((c, f) => { const b = bandOf(f); if (b > 1.25 && b < 1.75) area(c, loaded(f, .97)); }));
  S.print("#b9c3bd", { gaps: .1, edge: 0, opacity: .64, texture: lane, force: .35 }, inScales((c, f) => {
    const b = bandOf(f), dx = between(-1, 1), glow = b < .42;
    for (const [q, w] of glow ? [[.95, 3], [.7, 3.4], [.45, 3.8]] : [[.95, 3], [.77, 2.4], [.59, 2.4], [.41, 2.6]]) {
      const p = disk(f.x + dx * (1 - q), f.y, r * q, r * q, .012, Math.PI * .97, Math.PI * 2.03);
      line(c, p, w * r / 62, { lead: .04, trail: .05, z: .38, smooth: false });
    }
    shape(c, disk(f.x + dx, f.y, r * .2, r * .2, .06));
  }));
};

// Teich: Wasser in Zügen, zwei Karpfen, Seerosen
function carp(head, points, L) {
  const p = curve([head, ...points], false, 3), n = p.length - 1;
  const at = (t) => { const i = clamp(t, 0, 1) * n, a = Math.floor(i), b = Math.min(n, a + 1), f = i - a; return [mix(p[a][0], p[b][0], f), mix(p[a][1], p[b][1], f)]; };
  const P = (t, u) => { const a = at(t - .02), b = at(t + .02), q = at(t), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / l * u * L, q[1] + (b[0] - a[0]) / l * u * L]; };
  const thick = [[0, .012], [.03, .045], [.09, .072], [.18, .094], [.3, .108], [.42, .102], [.56, .078], [.7, .05], [.82, .031], [.9, .025]];
  const wide = (t) => { for (let i = 1; i < thick.length; i++) if (t <= thick[i][0]) { const [a, b] = [thick[i - 1], thick[i]]; return mix(a[1], b[1], (t - a[0]) / (b[0] - a[0])); } return .025; };
  const body = curve([...thick.map(([t, u]) => P(t, u)), ...[...thick].reverse().map(([t, u]) => P(t, -u))], true, 4);
  // Flosse: Ansatz bei t, nach hinten abgespreizt
  const fin = (t, s, l, b) => {
    const w = P(t, s * wide(t) * .8), w2 = P(t + .07 * b, s * wide(t + .07) * .8), [hx, hy] = P(t + .1, 0).map((v, i) => v - P(t, 0)[i]), h = Math.hypot(hx, hy), ux = hx / h, uy = hy / h, nx = -uy * s, ny = ux * s;
    const q = (v, a) => [w[0] + (ux * v + nx * a) * L, w[1] + (uy * v + ny * a) * L];
    return { edge: curve([w, q(l * .25, l * .72), q(l * .62, l * .98), q(l * .95, l * .8), q(l * .85, l * .35), w2], true, 4), rays: [.28, .5, .72, .9].map((a) => [w, q(l * mix(.35, .75, a), l * mix(.72, .42, a))]) };
  };
  const tail = (() => {
    const w = P(.88, 0), e = P(1, 0), h = Math.hypot(e[0] - w[0], e[1] - w[1]), ux = (e[0] - w[0]) / h, uy = (e[1] - w[1]) / h, q = (v, a) => [w[0] + (ux * v - uy * a) * L, w[1] + (uy * v + ux * a) * L];
    return { edge: curve([q(-.02, .02), q(.09, .05), q(.19, .115), q(.285, .15), q(.25, .085), q(.185, .01), q(.24, -.05), q(.3, -.115), q(.19, -.09), q(.09, -.045), q(-.02, -.02)], false, 4), rays: [.12, .085, .05, -.04, -.07, -.095].map((a) => [q(.03, a * .2), q(.13, a * .62), q(.22, a)]) };
  })();
  const contour = curve([...[...thick].reverse().map(([t, u]) => P(t, u)), ...thick.map(([t, u]) => P(t, -u))], false, 4); // am Schwanz offen
  return { P, wide, body, contour, tail, fins: [fin(.2, 1, .15, 1), fin(.2, -1, .15, 1), fin(.52, 1, .085, .8), fin(.52, -1, .085, .8)], L };
}
SCENES.koiteich = (S) => {
  const { W, H, landscape, min } = S, L = clamp(min * .5, 210, 430);
  S.paper("#6d8f8a", { grain: .08, flecks: .2 });
  const woodgrain = S.woodgrain({ dense: 2.4, wild: 34, knots: [[W * .4, H * .5, 220, 40, 60]] });
  S.print("#1c5259", { hard: false, multiply: false, opacity: .96, texture: woodgrain, force: .2, gaps: .03 }, (c) => S.fillAll(c));
  S.print("#0b2c38", { hard: false, opacity: .9, texture: woodgrain, force: .3 }, (c) => { S.gradient(c, 0, 0, W * .1, H, [[0, .85], [.3, .15], [.62, .1], [1, .9]]); });
  // Strömung: Züge aus gleichlaufenden Linien, die sich an einer Stelle einrollen
  const streams = landscape
    ? [[[-.02, .13], [.1, .1], [.2, .15], [.31, .12], [.4, .15], [.47, .12]], [[.36, .9], [.48, .86], [.58, .92], [.7, .87], [.8, .92], [.9, .9]], [[.58, .5], [.67, .47], [.75, .52], [.84, .48], [.93, .52], [1.03, .49]], [[.2, .5], [.27, .47], [.34, .51], [.41, .48]]]
    : [[[-.05, .1], [.12, .085], [.3, .11], [.5, .09]], [[.4, .93], [.6, .905], [.8, .94], [1.05, .91]], [[.45, .5], [.64, .48], [.82, .51], [1.05, .49]], [[-.05, .4], [.12, .385], [.3, .405]]];
  S.print("#86aca6", { gaps: .14, edge: 0, opacity: .62, texture: woodgrain, force: .4 }, (c) => {
    for (const streamLines of streams) for (let i = 0; i < 5; i++) {
      const p = streamLines.map(([x, y]) => [x * W, y * H + i * 11]), first = i * .35 | 0, e = p[p.length - 1], roll = i ? [] : curl(e[0] + 10, e[1] - 2, 27);
      line(c, [...p.slice(first), ...roll], 2.6, { lead: .18, trail: .12, z: .4 });
    }
  });
  const fish = landscape
    ? [carp([W * .945, H * .1], [[W * .945 - L * .13, H * .1 + L * .2], [W * .945 - L * .2, H * .1 + L * .46], [W * .945 - L * .36, H * .1 + L * .68], [W * .945 - L * .6, H * .1 + L * .8]], L), carp([W * .045, H * .86], [[W * .045 + L * .22, H * .86 - L * .1], [W * .045 + L * .42, H * .86 - L * .28], [W * .045 + L * .5, H * .86 - L * .54], [W * .045 + L * .44, H * .86 - L * .8]], L * .94)]
    : [carp([W * .9, H * .11], [[W * .9 - L * .16, H * .11 + L * .2], [W * .9 - L * .22, H * .11 + L * .48], [W * .9 - L * .4, H * .11 + L * .7], [W * .9 - L * .62, H * .11 + L * .78]], L), carp([W * .06, H * .82], [[W * .06 + L * .22, H * .82 - L * .12], [W * .06 + L * .4, H * .82 - L * .32], [W * .06 + L * .46, H * .82 - L * .56], [W * .06 + L * .36, H * .82 - L * .8]], L)];
  const [A, B] = fish;
  // Der Mond liegt zerbrochen auf dem Wasser
  S.atNight(() => S.print("#e6e3c6", { opacity: .62, gaps: .1, edge: 0, glow: .55 }, (c) => {
    const mx = W * (landscape ? .36 : .4), my = H * (landscape ? .27 : .56), r = S.min * (landscape ? .1 : .13);
    for (let i = -7; i <= 7; i++) { const y = i / 7, b = Math.sqrt(1 - y * y * .92) * r, x = mx + r * .3 * wobble(i * .8, 3), l = b * between(.75, 1.1); line(c, [[x - l, my + y * r], [x - l * .3, my + y * r + 3], [x + l * .3, my + y * r - 2], [x + l, my + y * r + 1]], r * .11 * between(.6, 1.1), { lead: .25, trail: .25, z: .5 }); }
  }));
  S.print("#08222c", { opacity: .55, gaps: .08, v: [9, 15] }, (c) => { for (const f of fish) { area(c, f.body); area(c, f.tail.edge); f.fins.forEach((q) => area(c, q.edge)); } });
  S.print("#cfcbb4", { glow: .3, opacity: .78, gaps: .07 }, (c) => { area(c, A.tail.edge); A.fins.forEach((q) => area(c, q.edge)); });
  S.print("#d08a45", { glow: .3, opacity: .85, gaps: .07 }, (c) => { area(c, B.tail.edge); B.fins.forEach((q) => area(c, q.edge)); });
  S.print("#e6dcc2", { glow: .45, opacity: 1.1, gaps: .03 }, (c) => fish.forEach((f) => area(c, f.body)));
  const patch = (c, f, parts) => { c.save(); c.beginPath(); trace(c, f.body); c.clip(); for (const t of parts) shape(c, t.map(([a, u]) => f.P(a, u))); c.restore(); };
  S.print("#c2412a", { glow: .4, opacity: .95, gaps: .06, v: [2, -1.4], texture: woodgrain, force: .15 }, (c) => patch(c, A, [
    [[.05, -.05], [.045, .03], [.09, .065], [.15, .05], [.17, -.01], [.13, -.06]],
    [[.26, -.13], [.24, -.04], [.29, .04], [.27, .12], [.38, .13], [.42, .03], [.47, -.02], [.44, -.13]],
    [[.6, .1], [.57, .02], [.62, -.03], [.7, -.08], [.78, -.02], [.74, .08]]]));
  S.print("#cd6a24", { glow: .4, opacity: .95, gaps: .06, v: [-2, 1.2], texture: woodgrain, force: .15 }, (c) => patch(c, B, [
    [[.12, -.14], [.1, -.03], [.14, .05], [.12, .14], [.3, .14], [.34, .05], [.32, -.04], [.36, -.14]],
    [[.44, .14], [.42, .03], [.45, -.03], [.43, -.14], [.95, -.14], [.95, .14]]]));
  // Schwarze Tupfen und Zeichnung
  S.print(INK, { gaps: .07, edge: 0, opacity: .93, v: [-.8, .8] }, (c) => {
    const w = L / 170;
    for (const f of fish) {
      line(c, f.contour, 1.15 * w, { smooth: false, lead: 0, trail: 0, z: .4 });
      line(c, f.tail.edge, .9 * w, { smooth: false, lead: 0, trail: 0, z: .4 });
      for (const q of [...f.fins, f.tail]) { if (q !== f.tail) outline(c, q.edge, .9 * w, { smooth: false }); q.rays.forEach((s) => line(c, s, .75 * w, { lead: .1, trail: .5 })); }
      // Schuppen: nur auf dem Rücken, nach hinten kleiner
      for (let i = 0; i < 17; i++) for (let j = -2; j <= 2; j++) {
        const t = .22 + i * .036, b = f.wide(t), u = (j + (i % 2) * .5) * .4 * b, d = .2 * b;
        if (Math.abs(u) > b * .82 || R() < .12) continue;
        line(c, [f.P(t, u - d), f.P(t + .017, u - d * .6), f.P(t + .024, u), f.P(t + .017, u + d * .6), f.P(t, u + d)], .62 * w, { lead: .3, trail: .3, z: .4 });
      }
      line(c, [f.P(.16, -.082), f.P(.19, -.04), f.P(.2, 0), f.P(.19, .04), f.P(.16, .082)], .95 * w, { lead: .3, trail: .3 }); // Kiemendeckel
      line(c, [f.P(.27, 0), f.P(.4, .006), f.P(.55, -.004), f.P(.64, 0)], 1.8 * w, { lead: .3, trail: .6 }); // Rückenflosse
      for (const s of [-1, 1]) {
        shape(c, disk(...f.P(.075, s * .058), 2.1 * w, 2.1 * w, .1));
        line(c, [f.P(.012, s * .022), f.P(-.0, s * .05), [f.P(.02, s * .085)[0], f.P(.02, s * .085)[1]]], .8 * w, { lead: 0, trail: .7 });
      }
    }
    patch(c, A, [[[.5, .03], [.49, .07], [.54, .08], [.55, .04]], [[.2, -.03], [.215, .01], [.24, -.02]]]);
  });
  // Seerosenblätter, Adern ausgespart
  const leaf = (x, y, r, a) => ({ x, y, r, a, p: [[x, y], ...disk(x, y, r, r * .95, .03, a + .2, a + TAU - .2)] });
  const leaves = (landscape
    ? [[.93, .79, .115, 2.4], [.985, .955, .085, 3.4], [.862, .925, .062, 1.2], [.025, .43, .078, .3], [.075, .315, .05, 5.2]]
    : [[.9, .84, .15, 2.4], [1.0, .93, .11, 3.6], [.73, .92, .08, 1.1], [.02, .5, .11, .4], [.13, .445, .065, 5.4]]).map(([x, y, r, a]) => leaf(x * W, y * H, r * min, a));
  S.print("#08222c", { opacity: .5, gaps: .08, v: [6, 9] }, (c) => leaves.forEach((b) => area(c, b.p)));
  S.print("#5f7f48", { glow: .12, gaps: .05, texture: woodgrain, force: .25, opacity: 1.05 }, (c) => leaves.forEach((b) => area(c, b.p)));
  S.print("#36583c", { glow: .12, gaps: .06, v: [1.5, -1] }, (c) => {
    for (const b of leaves) {
      area(c, b.p);
      c.globalCompositeOperation = "destination-out";
      for (let i = 1; i < 11; i++) { const a = b.a + i / 11 * TAU + between(-.06, .06), l = b.r * between(.78, .95); line(c, [[b.x, b.y], [b.x + Math.cos(a + .06) * l * .5, b.y + Math.sin(a + .06) * l * .5], [b.x + Math.cos(a) * l, b.y + Math.sin(a) * l]], b.r * .05, { lead: 0, trail: .8 }); }
      c.globalCompositeOperation = "source-over";
    }
  });
  S.print(INK, { gaps: .09, edge: 0, opacity: .9, v: [-1, 1] }, (c) => leaves.forEach((b) => outline(c, b.p, 2, { smooth: false })));
  // Zwei Blüten
  const [sx, sy, sr] = [leaves[1].x - min * .06, leaves[1].y - min * .055, min * .052], [tx, ty] = [leaves[3].x + min * .055, leaves[3].y - min * .02];
  for (const [x, y, r] of [[sx, sy, sr], [tx, ty, sr * .8]]) {
    const wreath = (n, l, b, o) => Array.from({ length: n }, (_, i) => { const a = o + i / n * TAU + between(-.08, .08); return curve(place([[0, 0], [l * .45, b], [l * .85, b * .55], [l, 0], [l * .85, -b * .55], [l * .45, -b]], x, y, r, a), true, 3); });
    const outer = wreath(8, 1, .24, .2), inner = wreath(6, .62, .2, .5);
    S.print("#e3b9b4", { glow: .45, opacity: 1.1 }, (c) => outer.forEach((p) => area(c, p)));
    S.print("#f0dfd0", { glow: .5, opacity: 1.1 }, (c) => inner.forEach((p) => area(c, p)));
    S.print("#d9a53c", { v: [1, 0] }, (c) => shape(c, disk(x, y, r * .2, r * .2, .1)));
    S.print("#6b2433", { gaps: .06, edge: 0 }, (c) => {
      const stack = (l) => l.forEach((p) => { c.globalCompositeOperation = "destination-out"; area(c, p); c.globalCompositeOperation = "source-over"; outline(c, p, 1.4, { smooth: false }); });
      stack(outer); stack(inner);
    });
  }
};

// Spielmatte: indigogefärbtes Tuch auf Dielen. Das Kreismuster (shippo) ist von zwei Ecken her aufgedruckt und bricht zur Mitte hin ab.
// Ringsum bleibt Holz zu sehen; hoch am Handy unten so viel, dass die runden Bildschirmecken die Ecken des Tuchs nicht abschneiden
SCENES.spielmatte = (S) => {
  const { W, H, landscape } = S, m = clamp(W * .04 - 15, 10, 44), top = landscape ? 50 : 58, x0 = m, y0 = top, w = W - 2 * m, h = H - top - (landscape ? 2 + m / 2 : 24), board = landscape ? 104 : 84;
  S.paper("#6b4a33", { grain: .1, flecks: 0 });
  const planks = Math.ceil(H / board);
  const woodgrain = S.woodgrain({ dense: 2.1, wild: 30, knots: [[W * .1, board * .45, 90, 13, 40], [W * .72, H - board * .3, 110, 12, 36], [W * .5, board * .2, 80, 10, -26]] });
  S.print("#2f1c14", { texture: woodgrain, force: 1, opacity: .25, hard: false }, (c) => S.fillAll(c));
  S.print("#3b2418", { hard: false, multiply: false, opacity: .9, texture: Uint8Array.from(woodgrain, (v) => 255 - v), force: 1 }, (c) => S.fillAll(c));
  S.print("#8a6142", { opacity: .22, gaps: .1 }, (c) => { for (let i = 0; i < planks; i += 2) c.fillRect(-9, i * board, W + 18, board); });
  S.print("#1c110c", { gaps: .05, edge: 0 }, (c) => {
    for (let i = 0; i <= planks; i++) {
      line(c, [[-10, i * board], [W * .3, i * board + between(-1.5, 1.5)], [W * .7, i * board + between(-1.5, 1.5)], [W + 10, i * board]], 3.4, { lead: 0, trail: 0 });
      const x = W * [.33, .86, .12, .6, .95, .4, .2, .75, .5, .05][i % 10];
      line(c, [[x, i * board], [x + 1, i * board + board]], 2.6, { lead: 0, trail: 0 });
      for (const [a, b] of [[-11, .22], [-11, .78], [12, .24], [12, .76]]) shape(c, disk(x + a, i * board + board * b, 2.6, 2.6, .1));
    }
  });
  const onCloth = box(x0, y0, w, h, 2.2);
  S.print("#130b09", { opacity: .62, gaps: .04, v: [5, 8] }, (c) => area(c, onCloth));
  S.cloth("#2f4870", (c) => area(c, onCloth), { uneven: .17, deep: .32 });
  // Muster: Linsen auf den Kanten eines schrägen Quadratgitters ergeben die verschlungenen Kreise
  const d = landscape ? 50 : 38, n = Math.ceil((w + h) / d);
  const here = (x, y) => { // 1 in der Ecke, 0 in der Mitte; der Rand der Fläche ist ausgefranst
    const a = Math.hypot(x / w, (y / h) * .92), b = Math.hypot(1 - x / w, (1 - y / h) * .92);
    return Math.min(a, b) + .07 * wobble2(x * .013, y * .013, 21);
  };
  const lens = (c, x, y, l, down) => { const p = [[-l, 0], [-l * .5, l * .3], [0, l * .405], [l * .5, l * .3], [l, 0], [l * .5, -l * .3], [0, -l * .405], [-l * .5, -l * .3]].map(([a, b]) => [a + between(-.5, .5), b + between(-.5, .5)]); shape(c, place(p, x, y, 1, (down ? 1 : -1) * Math.PI / 4 + between(-.012, .012))); };
  S.print("#a3b4bd", { opacity: .5, onCloth: .75, gaps: .08, edge: .1, rough: 1.3 }, (c) => {
    c.save(); c.beginPath(); trace(c, box(x0 + 21, y0 + 21, w - 42, h - 42, 1)); c.clip();
    for (let j = -n; j <= n; j++) for (let i = 0; i <= n * 2; i++) for (const down of [false, true]) {
      const u = i * d + (down ? d / 2 : 0), v = j * d + (down ? 0 : -d / 2), x = (u - v) * Math.SQRT1_2 - d, y = (u + v) * Math.SQRT1_2, q = here(x, y);
      if (x > -d && y > -d && x < w + d && y < h + d && (q < .5 || (q < .56 && hash(i * 31 + j * 77 + down) < .5))) lens(c, x0 + 21 + x, y0 + 21 + y, d * .455, down);
    }
    c.restore();
  });
  // Liegefalten und der von Hand gestochene Saum
  S.print("#8b9db4", { opacity: .2, onCloth: .5, gaps: .2, hard: false }, (c) => { for (const f of [.25, .5, .75]) c.fillRect(x0 + w * f - 1, y0 + 4, 2.5, h - 8); c.fillRect(x0 + 4, y0 + h / 2 - 1, w - 8, 2.5); });
  S.print("#141f38", { opacity: .3, onCloth: .3, gaps: .1, hard: false }, (c) => { for (const f of [.25, .5, .75]) c.fillRect(x0 + w * f + 1.5, y0 + 4, 3, h - 8); c.fillRect(x0 + 4, y0 + h / 2 + 1.5, w - 8, 3); });
  S.print("#16223d", { opacity: .55, onCloth: .2, edge: 0 }, (c) => outline(c, box(x0 + 13, y0 + 13, w - 26, h - 26, 1), 1.6, { smooth: false }));
  stitches(S, [[[x0 + 8, y0 + 8], [x0 + w - 8, y0 + 8]], [[x0 + w - 8, y0 + 8], [x0 + w - 8, y0 + h - 8]], [[x0 + w - 8, y0 + h - 8], [x0 + 8, y0 + h - 8]], [[x0 + 8, y0 + h - 8], [x0 + 8, y0 + 8]]], { color: "#d9cdb2", long: 8, air: 5, thick: 2.1 });
};

// Vorstiche: lines sind Strecken, jede wird mit ganzen Stichen gefüllt. free hält Anfang und Ende offen
function stitches(S, lines, { color, long = 7, air = 3.6, thick = 2, free = 2, skew = .7 }) {
  const all = [];
  for (const [a, b, skip = free] of lines) { // skip: Abstand vom Anfang
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) - skip - free, n = Math.max(1, Math.round((l + air) / (long + air))), s = (l + air) / n, ux = (b[0] - a[0]) / (l + skip + free), uy = (b[1] - a[1]) / (l + skip + free);
    if (l <= 0) continue;
    let landscape = 0;
    for (let i = 0; i < n; i++) {
      landscape = landscape * .7 + between(-skew, skew) * .5;
      const v = skip + i * s + between(-.7, .7), e = v + s - air + between(-1, 1), q = landscape + between(-.3, .3);
      all.push([[a[0] + ux * v - uy * landscape, a[1] + uy * v + ux * landscape], [a[0] + ux * e - uy * q, a[1] + uy * e + ux * q]]);
    }
  }
  const pull = (c, w, dx = 0, dy = 0) => { c.lineWidth = w; c.beginPath(); for (const [a, b] of all) { c.moveTo(a[0] + dx, a[1] + dy); c.lineTo(b[0] + dx, b[1] + dy); } c.stroke(); };
  S.print("#0c0a12", { opacity: .5, hard: false, gaps: 0 }, (c) => pull(c, thick * 1.35, .5, 1.3));
  S.print(color, { opacity: .95, gaps: .015, edge: 0, rough: .7 }, (c) => pull(c, thick));
  // Der Faden ist gezwirnt: schräge dunkle Kerben
  if (S.k * thick > 1.6) S.print("#4a3a30", { opacity: .42, hard: false, gaps: 0 }, (c) => {
    c.lineWidth = .7; c.lineCap = "butt"; c.beginPath();
    for (const [a, b] of all) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
      for (let v = 1; v < l; v += 2.3) { const x = a[0] + ux * v, y = a[1] + uy * v; c.moveTo(x - ux * .8 - uy * thick * .5, y - uy * .8 + ux * thick * .5); c.lineTo(x + ux * .8 + uy * thick * .5, y + uy * .8 - ux * thick * .5); }
    }
    c.stroke();
  });
}

// Hanfblatt: Sashiko auf krapprotem Tuch, dazu zwei Flicken. Wo sich Linien treffen, bleibt nach alter Regel ein Loch
SCENES.hanfblatt = (S) => {
  const { W, H, landscape } = S, e = landscape ? 106 : 76, h = e * Math.sqrt(3) / 2;
  S.paper("#5a2236", { flecks: 0 });
  S.cloth("#6b2a40", (c) => S.fillAll(c), { uneven: .26, deep: .34 });
  const patches = landscape ? [[W * .8, H * .56, W * .24, H * .5, "#7c3a45"], [-20, -20, W * .17, H * .36, "#532034"]] : [[W * .56, H * .7, W * .5, H * .34, "#7c3a45"], [-20, -20, W * .4, H * .2, "#532034"]];
  for (const [x, y, w, hh, f] of patches) {
    const p = box(x, y, w, hh, 2.4);
    S.print("#1a0a12", { opacity: .5, v: [2, 3], gaps: .02 }, (c) => area(c, p));
    S.cloth(f, (c) => area(c, p), { uneven: .3, deep: .34, thread: 3.1 });
  }
  const lines = [], P = (i, j) => [i * e + (j & 1) * e / 2 - e * .3 + wobble(i * 3.7 + j, 8) * 1.5, j * h - h * .4 + wobble(j * 2.3 + i, 9) * 1.5];
  for (let j = 0; j * h < H + h * 2; j++) for (let i = -1; i * e < W + e; i++) {
    const u = j & 1, a = P(i, j), b = P(i + 1, j), c = P(i + u, j + 1), d = P(i + u + 1, j + 1);
    lines.push([a, b], [a, c], [b, c]);
    for (const t of [[a, b, c], [b, d, c]]) { const m = [0, 1].map((q) => (t[0][q] + t[1][q] + t[2][q]) / 3); for (const v of t) lines.push([m, v, 3]); }
  }
  stitches(S, lines.filter(([a, b]) => Math.max(a[0], b[0]) > -5 && Math.min(a[0], b[0]) < W + 5 && Math.max(a[1], b[1]) > -5 && Math.min(a[1], b[1]) < H + 5), { color: "#bfa78e", long: 7.6, air: 4.2, thick: 1.9, free: 9 });
  for (const [x, y, w, hh] of patches) {
    const q = [[x + 6, y + 6], [x + w - 6, y + 6], [x + w - 6, y + hh - 6], [x + 6, y + hh - 6]];
    stitches(S, q.map((p, i) => [p, q[(i + 1) % 4]]), { color: "#d8ab6a", long: 5.5, air: 5, thick: 2 });
  }
};

// Binsen: kurze Kerben zwischen den Halmen, dazu einzelne trockene Halme in anderem Ton
function rushes(S, fields, { dark, bright, dry, row = 5.4, warp = 18 }) {
  const eachThread = (fn) => {
    for (const [x, y, w, h, high] of fields) {
      const L = high ? h : w, B = high ? w : h, s = R() * 1e4 | 0;
      for (let j = 0; j * row < B; j++) fn({ x, y, L, B, high, j, q: j * row + row * .5 + .8 * wobble(j * .7, s), s });
    }
  };
  const stretch = (c, f, a, b, q, w) => { // Linse von a bis b auf der Höhe q
    const p = f.high ? (u, v) => [f.x + v, f.y + u] : (u, v) => [f.x + u, f.y + v], o = between(-.4, .4);
    c.moveTo(...p(a, q)); c.quadraticCurveTo(...p((a + b) / 2, q - w + o), ...p(b, q + o * .5)); c.quadraticCurveTo(...p((a + b) / 2, q + w + o), ...p(a, q));
  };
  S.print(bright, { opacity: .5, gaps: .16, edge: .1 }, (c) => { c.beginPath(); eachThread((f) => { if (hash(f.j + f.s) < .16) { const a = hash(f.j * 3 + f.s) * f.L * .5; stretch(c, f, a, Math.min(f.L, a + f.L * between(.3, 1)), f.q + row / 2, row * .8); } }); c.fill(); });
  S.print(dry, { opacity: .42, gaps: .12, edge: .1 }, (c) => { c.beginPath(); eachThread((f) => { if (hash(f.j * 7 + f.s) < .05) { const a = hash(f.j * 5 + f.s) * f.L * .7; stretch(c, f, a, Math.min(f.L, a + f.L * between(.15, .5)), f.q + row / 2, row * .75); } }); c.fill(); });
  S.print(dark, { opacity: .62, gaps: .1, edge: 0, rough: .8 }, (c) => {
    c.beginPath();
    eachThread((f) => { for (let i = -1; i * warp < f.L; i++) { const a = Math.max(0, (i + (f.j % 2) * .5) * warp + 1.6 + between(-.8, .8)), b = Math.min(f.L, a + warp - 3.4 + between(-1, 1)); if (b - a > 3 && R() > .03) stretch(c, f, a, b, f.q, between(2.1, 3.1)); } });
    c.fill();
  });
  // Kettfäden ziehen die Halme ein: ein Hauch Schatten in Reihen
  S.print(dark, { opacity: .2, gaps: .15, hard: false }, (c) => { for (const [x, y, w, h, high] of fields) for (let i = 1; i * warp * 2 < (high ? h : w); i++) { const u = i * warp * 2 + between(-1, 1); if (high) c.fillRect(x, y + u, w, 2.4); else c.fillRect(x + u, y, 2.4, h); } });
}
// Eine große Matte in der Mitte, ringsum grenzen weitere an, die Reihen darüber und darunter versetzt, so wie Matten wirklich
// verlegt werden. border: [Schatten, Stoff, Muster], pattern zeichnet ein Zeichen der Borte
function mats(S, { paper, ground, blades, border, pattern, seam }) {
  const { W, H } = S, m = clamp(W * .05 - 15, 0, 80), mb = 14 + m * .6, y = 66, w = W - 2 * m, h = H - y - mb, b = clamp(W * .022, 13, 26);
  const all = [[m, y], [m - w, y], [m + w, y], [m + w * .38, y - h], [m + w * .38 - w, y - h], [m + w * .62 - w, y + h], [m + w * .62, y + h]];
  S.paper(paper, { grain: .1, flecks: 0 });
  S.print(ground, { hard: false, opacity: .8, texture: S.strokes({ wide: 44, wild: 4 }), force: .7, gaps: .05 }, (c) => S.fillAll(c));
  rushes(S, all.map(([x, yy]) => [x, yy, w, h, false]), blades);
  const bandOf = (c) => { for (const [x, yy] of all) { for (const r of [[x, yy, w, b], [x, yy + h - b, w, b], [x, yy, b, h], [x + w - b, yy, b, h]]) area(c, box(...r, .8)); } };
  S.print(border[0], { opacity: .5, gaps: .06, v: [1.5, 3] }, bandOf);
  S.cloth(border[1], bandOf, { thread: 2.3, uneven: .3 });
  S.print(border[2], { opacity: .42, onCloth: .5, gaps: .08, edge: 0 }, (c) => {
    const n = Math.round((w - b * 2) / (b * 1.5)), nh = Math.round((h - b * 2) / (b * 1.5));
    for (const [x, yy] of all) for (const [counts, l, ox, oy, sx, sy] of [[n, w - b * 2, x + b, yy + b / 2, 1, 0], [n, w - b * 2, x + b, yy + h - b / 2, 1, 0], [nh, h - b * 2, x + b / 2, yy + b, 0, 1], [nh, h - b * 2, x + w - b / 2, yy + b, 0, 1]]) for (let i = 0; i < counts; i++) { const q = (i + .5) / counts * l; pattern(c, ox + sx * q, oy + sy * q, b * .2, i, sy); }
  });
  S.print(seam, { gaps: .04, edge: 0 }, (c) => { for (const [x, yy] of all) outline(c, box(x, yy, w, h, 1), 2.6, { smooth: false }); });
}
const angular = (c, x, y, p) => area(c, p.map(([u, v]) => [x + u + between(-.5, .5), y + v + between(-.5, .5)]));
SCENES.tatami = (S) => mats(S, {
  paper: "#848a5a", ground: "#69754a", blades: { dark: "#424c28", bright: "#b5b67c", dry: "#a8884e" }, border: ["#2c3318", "#22382f", "#a59a66"], seam: "#0d140f",
  pattern: (c, x, y, r) => angular(c, x, y, [[-r * 1.5, 0], [0, -r], [r * 1.5, 0], [0, r]]),
});
// Von der Sonne gebleicht, mit dunkelbrauner Borte; darauf abwechselnd ein Kästchen und zwei Striche
SCENES["tatami-beige"] = (S) => mats(S, {
  paper: "#d0bb8c", ground: "#bfa470", blades: { dark: "#86693a", bright: "#e6d6aa", dry: "#9b7440" }, border: ["#6d5328", "#3a2620", "#c79c5a"], seam: "#170e0b",
  pattern: (c, x, y, r, i, high) => {
    const rotated = (p) => (high ? p.map(([u, v]) => [v, u]) : p);
    if (i % 2) for (const o of [-.62, .62]) angular(c, x, y, rotated([[-r * 1.3, r * (o - .3)], [r * 1.3, r * (o - .3)], [r * 1.3, r * (o + .3)], [-r * 1.3, r * (o + .3)]]));
    else angular(c, x, y, [[-r * .95, 0], [0, -r * .95], [r * .95, 0], [0, r * .95]]);
  },
});

// Lange Dunstbänke mit runden Enden, wie auf den Karten und in alten Rollbildern
const haze = (c, x, y, l, h, strokes) => { for (const [a, b, i] of strokes) { const p = [], x0 = x + a * l, x1 = x + b * l, y0 = y + i * h, r = h / 2 + .8; for (const [mx, v] of [[x1 - r, -Math.PI / 2], [x0 + r, Math.PI / 2]]) p.push(...disk(mx, y0, r * 1.15, r, .03, v, v + Math.PI)); area(c, p); } };

// Mondnacht: der Mond ist nur Papier, das niemand bedruckt hat
SCENES.mondnacht = (S) => {
  const { W, H, landscape, min } = S, mx = W * (landscape ? .77 : .7), my = H * (landscape ? .29 : .23), r = min * (landscape ? .155 : .17), moon = disk(mx, my, r, r * .99, .006);
  S.paper("#d9cfae", { grain: .05, flecks: .8 });
  const wood = { dense: 2.7, wild: 24, knots: [[W * .25, H * .35, 200, 34, 56], [W * .6, H * .8, 160, 22, -30]], seed: R() * 1e4 | 0 }, woodgrain = S.woodgrain(wood);
  const cut = (c) => { c.globalCompositeOperation = "destination-out"; area(c, moon); };
  S.print("#3b4a73", { texture: woodgrain, force: .22, gaps: .04, v: [2, 1.2] }, (c) => { S.fillAll(c); cut(c); });
  S.print("#141a35", { hard: false, texture: woodgrain, force: .32, opacity: .95, v: [1, -.6] }, (c) => { S.gradient(c, 0, 0, 0, H, [[0, 1], [.32, .82], [.62, .3], [.8, .12], [1, .1]]); cut(c); });
  S.print("#e9d9a4", { glow: 1, hard: false, multiply: true, opacity: .6, texture: woodgrain, force: .3 }, (c) => area(c, moon));
  // Dunst: eine Bank zieht vor dem Mond vorbei. [x, y, Länge, Höhe, Streifen]
  const h = clamp(min * .032, 15, 30), l = W * (landscape ? 1 : 1.5), banks = [
    [mx - l * .4, my + r * .42, l * .62, h, [[.16, .62, 0], [0, .86, .92], [.3, 1.3, 1.84]]],
    [-W * .1, H * .34, l * .5, h, [[0, .5, 0], [0, .86, .92], [.1, .66, 1.84]]],
    [W * .28, H * .1, l * .32, h * .9, [[.2, 1, 0], [0, .7, .92]]],
    [W * .22, H * .6, l * .46, h, [[.24, .8, 0], [0, 1, .92]]],
    ...(landscape ? [] : [[-W * .2, H * .12, W * .5, h, [[0, 1, 0], [0, .7, .92]]]]),
  ];
  // Alle werden gezeichnet, damit der Zufall gleich bleibt; zu sehen sind nur die, die pick will
  const cloudBank = (c, pick) => banks.forEach((b, i) => { c.save(); if (!pick(i)) { c.beginPath(); c.rect(0, 0, 0, 0); c.clip(); } haze(c, ...b); c.restore(); });
  const clouds = (S, texture, pick) => {
    const m = R, skip = 99;
    S.print("#55648d", { texture, force: .6, gaps: .08, opacity: .9, edge: .1, rough: 1.5 }, (c) => { R = dice(skip); cloudBank(c, pick); R = m; });
    S.print("#8a93ab", { hard: false, texture, force: .35, gaps: .06, opacity: .5 }, (c) => { R = dice(skip); cloudBank(c, pick); R = m; c.globalCompositeOperation = "destination-in"; const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "rgb(0 0 0 / 0)"); g.addColorStop(.5, "rgb(0 0 0 / .15)"); g.addColorStop(.8, "#000"); c.fillStyle = g; c.fillRect(-W, -20, W * 4, H + 40); });
  };
  const range = (p) => [...curve(p.map(([x, y]) => [x * W, H * (landscape ? y : y * .72 + .28)]), false, 7).map(([x, y], i) => [x, y + 1.7 * wobble(i * .55, p.length)]), [W + 30, H + 30], [-30, H + 30]];
  const k1 = range([[-.02, .79], [.06, .74], [.13, .765], [.21, .69], [.27, .715], [.36, .77], [.46, .755], [.56, .8], [.68, .775], [.79, .8], [.9, .76], [1.02, .78]]);
  // Für den Startbildschirm (parts, s. js/clouds.js) jede Bank einzeln, der Himmel ohne sie. Reicht eine bis an die Berge, bleibt sie im Bild stehen
  const span = ([x, y, l, h, strokes]) => { const m = h * .7 + 10; return [x + l * Math.min(...strokes.map(([a]) => a)) - m, y - m, x + l * Math.max(...strokes.map(([, b]) => b)) + m, y + h * strokes.at(-1)[2] + m]; };
  const spans = banks.map(span), drifts = (i) => !!S.parts && spans[i][3] < Math.min(...k1.map(([, y]) => y));
  if (S.parts) {
    const { k, count } = S, keep = R;
    S.clouds = spans.flatMap(([x0, y0, x1, y1], i) => {
      if (!drifts(i)) return [];
      const ax = Math.floor(x0 * k), ay = Math.floor(y0 * k), part = new Sheet((x1 - x0), (y1 - y0), k, { night: !!S.glow, of: S, ax, ay });
      part.count = count;
      R = keep;
      clouds(part, part.woodgrain(wood), (j) => j === i);
      return [part];
    });
    R = keep;
    S.below = Math.ceil(Math.max(0, ...S.clouds.map((p) => p.ay + p.h)));
  }
  clouds(S, woodgrain, (i) => !drifts(i));
  S.dry = !!S.parts; // die Berge liegen unter dem, was gebraucht wird
  // Berge, nach vorn dunkler, am Fuß in Nebel gewischt
  const k2 = range([[-.02, .845], [.1, .87], [.22, .855], [.34, .9], [.48, .885], [.6, .9], [.7, .85], [.78, .805], [.84, .815], [.93, .87], [1.02, .85]]);
  const k3 = range([[-.02, .9], [.05, .885], [.12, .905], [.22, .955], [.36, .965], [.52, .945], [.68, .97], [.85, .945], [1.02, .955]]);
  S.print("#26335c", { texture: woodgrain, force: .2, gaps: .05 }, (c) => area(c, k1));
  S.print("#5b688f", { hard: false, opacity: .75, texture: woodgrain, force: .3 }, (c) => { c.save(); c.beginPath(); trace(c, k1); c.clip(); S.gradient(c, 0, H * (landscape ? .78 : .84), 0, H * (landscape ? .9 : .93), [[0, 0], [1, .9]]); c.restore(); });
  S.print("#182243", { texture: woodgrain, force: .2, gaps: .05, v: [-1, 1] }, (c) => area(c, k2));
  S.print("#434f78", { hard: false, opacity: .6, texture: woodgrain, force: .3 }, (c) => { c.save(); c.beginPath(); trace(c, k2); c.clip(); S.gradient(c, 0, H * (landscape ? .89 : .92), 0, H * (landscape ? .97 : .98), [[0, 0], [1, .9]]); c.restore(); });
  S.print("#0d1228", { texture: woodgrain, force: .15, gaps: .04 }, (c) => {
    area(c, k3);
    // Kiefern auf dem Kamm
    for (const [x, h] of landscape ? [[.03, 1], [.055, .7], [.085, 1.25], [.12, .6], [.86, .7], [.885, 1.05], [.93, .8]] : [[.04, .8], [.1, 1.1], [.17, .65], [.88, .9], [.95, .7]]) {
      const b = H * (landscape ? 1 : .72) * (x < .5 ? .905 : .955) + (landscape ? 0 : H * .28), g = min * .085 * h, u = x * W;
      line(c, [[u, b + 8], [u + g * .08, b - g * .5], [u - g * .04, b - g]], 3.4, { lead: 0, trail: .4 });
      for (const [q, l, s] of [[.42, .42, 1], [.55, .4, -1], [.72, .34, 1], [.86, .3, -1], [1, .3, .3]]) shape(c, place([[-l, 0], [-l * .5, -.09], [0, -.13], [l * .6, -.08], [l, .01], [l * .3, .04], [-l * .4, .05]], u + s * g * .16, b - g * q, g));
    }
  });
  S.dry = false;
  S.print(BLACK, { gaps: .22, edge: 0, opacity: .6 }, (c) => line(c, disk(mx, my, r, r * .99, .006, 3, 6), 2.4, { smooth: false, lead: .3, trail: .4 }));
};

// Blüten von vorn, von der Seite und als Knospe
function blossom(x, y, r, a, kind = 0) {
  const parts = [], arcs = kind === 1 ? [-1.05, -.5, 0, .5, 1.05].map((q) => q - Math.PI / 2) : [0, 1, 2, 3, 4].map((i) => i / 5 * TAU);
  for (const q of kind === 2 ? [] : arcs) {
    const l = (kind === 1 ? mix(.8, 1, Math.cos(q + Math.PI / 2)) : 1) * between(.92, 1.06), b = (kind === 1 ? .27 : .4) * between(.92, 1.08);
    parts.push(curve(place([[.08, 0], [.36, b * .8], [.7, b], [.96, b * .5], [.99, b * .2], [.87, 0], [1, -b * .24], [.95, -b * .56], [.7, -b], [.36, -b * .8]], x, y, r * l, a + q + between(-.05, .05)), true, 3));
  }
  return { x, y, r, a, kind, parts };
}
function printBlossoms(S, all, { bright, dark, lineColor, yellow = "#d9b04e", calyx = "#5a2a30" }) {
  const open = all.filter((b) => b.kind !== 2), closed = all.filter((b) => b.kind === 2);
  const tip = (b, t, w) => place([[t, w]], b.x, b.y, b.r, b.a)[0];
  S.print(bright, { glow: .55, opacity: 1.12, gaps: .03 }, (c) => open.forEach((b) => b.parts.forEach((p) => area(c, p))));
  S.print(dark, { glow: .5, opacity: .85, gaps: .05, v: [1.3, -.8] }, (c) => {
    for (const b of open) { // zur Mitte hin dunkler, mit dem Pinsel gezogen
      const n = b.kind ? 9 : 20;
      for (let i = 0; i < n; i++) { const a = b.kind ? b.a - Math.PI / 2 + mix(-1.1, 1.1, i / (n - 1)) : b.a + i / n * TAU, l = b.r * between(.3, .56); line(c, [[b.x, b.y], [b.x + Math.cos(a) * l, b.y + Math.sin(a) * l]], b.r * .1, { smooth: false, lead: 0, trail: .9 }); }
    }
    for (const b of closed) shape(c, place([[0, 0], [.3, .24], [.62, .2], [.8, 0], [.62, -.2], [.3, -.24]], b.x, b.y, b.r, b.a));
  });
  S.print(calyx, { gaps: .04 }, (c) => { for (const b of closed) shape(c, place([[-.12, 0], [.02, .17], [.28, .2], [.2, .06], [.42, 0], [.2, -.06], [.28, -.2], [.02, -.17]], b.x, b.y, b.r, b.a)); for (const b of open) if (b.kind === 1) shape(c, place([[-.2, .1], [0, .24], [.2, .1], [.16, -.08], [0, -.1], [-.16, -.08]], b.x, b.y, b.r, b.a)); });
  S.print(lineColor, { gaps: .08, edge: 0, opacity: .95, v: [-.8, .7] }, (c) => {
    for (const b of open) {
      c.globalCompositeOperation = "destination-out"; b.parts.forEach((p) => area(c, p)); c.globalCompositeOperation = "source-over";
      b.parts.forEach((p) => outline(c, p, b.r * .032 + .7, { smooth: false }));
      const n = b.kind ? 7 : 11;
      for (let i = 0; i < n; i++) {
        const a = b.kind ? b.a - Math.PI / 2 + mix(-.8, .8, i / (n - 1)) : b.a + (i + .5) / n * TAU, l = b.r * between(.36, .56), e = [b.x + Math.cos(a) * l, b.y + Math.sin(a) * l];
        line(c, [[b.x + Math.cos(a) * b.r * .1, b.y + Math.sin(a) * b.r * .1], e], b.r * .03 + .4, { smooth: false, lead: 0, trail: 0 });
      }
    }
    for (const b of closed) outline(c, place([[0, 0], [.3, .24], [.62, .2], [.8, 0], [.62, -.2], [.3, -.24]], b.x, b.y, b.r, b.a), b.r * .06 + .4);
  });
  S.print(yellow, { glow: .6, gaps: .04, opacity: 1.1 }, (c) => {
    for (const b of open) {
      const n = b.kind ? 7 : 11;
      for (let i = 0; i < n; i++) { const a = b.kind ? b.a - Math.PI / 2 + mix(-.8, .8, i / (n - 1)) : b.a + (i + .5) / n * TAU, l = b.r * between(.42, .58); shape(c, disk(b.x + Math.cos(a) * l, b.y + Math.sin(a) * l, b.r * .055 + .4, b.r * .055 + .4, .1)); }
      if (!b.kind) shape(c, disk(b.x, b.y, b.r * .1, b.r * .1, .1));
    }
  });
}

// Kirschzweig: Tusche mit trockenem Pinsel, Blüten darüber gedruckt
SCENES.kirschzweig = (S) => {
  const { W, H, landscape, min } = S, u = landscape ? clamp(W * .44, 380, 760) : W * .95, v = landscape ? u * .72 : u * .66;
  S.paper("#8a5a6b", { grain: .08, flecks: .8, fleckColor: "#3d2230" });
  S.print("#5b3048", { hard: false, opacity: .86, texture: S.strokes({ wide: 92, wild: 12 }), force: .78, gaps: .02 }, (c) => S.fillAll(c));
  S.print("#3b1f36", { hard: false, opacity: .7, texture: S.strokes({ wide: 120, wild: 10 }), force: .6 }, (c) => S.gradient(c, 0, 0, W * .15, H, [[0, .1], [.45, .1], [1, .85]]));
  const A = (p) => p.map(([x, y]) => [W + 14 - x * u, 44 + y * u]), B = (p) => p.map(([x, y]) => [x * v - 16, H - y * v]);
  const branches = [
    [A([[-.02, .03], [.1, .1], [.2, .1], [.31, .17], [.43, .16], [.56, .235], [.67, .24]]), 24], [A([[.3, .165], [.38, .1], [.47, .085], [.56, .04], [.66, .05]]), 11],
    [A([[.2, .1], [.24, .2], [.32, .28], [.35, .38], [.43, .45]]), 13], [A([[.33, .3], [.27, .37], [.26, .45]]), 7], [A([[.55, .23], [.62, .31], [.7, .33], [.75, .39]]), 7], [A([[.05, .07], [.06, .17], [.11, .25], [.1, .34]]), 9],
    [B([[-.02, .3], [.1, .27], [.2, .31], [.33, .27], [.45, .32], [.57, .3], [.68, .35]]), 17], [B([[.19, .305], [.22, .42], [.3, .5], [.31, .6]]), 9], [B([[.42, .305], [.47, .2], [.56, .14]]), 7], [B([[.08, .275], [.11, .16], [.18, .08]]), 7],
  ];
  S.print("#2a151f", { gaps: .02, edge: 0, opacity: .97 }, (c) => { for (const [p, w] of branches) { brush(c, p, w * (landscape ? 1.35 : .95), { dry: .62, wide: (t) => mix(1.05, .3, t ** .8) * (1 + .22 * Math.sin(t * 21)), hair: 1.7, loaded: .1 }); line(c, p, w * .6, { lead: 0, trail: .7, z: .5 }); } });
  S.print("#9c6a63", { opacity: .5, gaps: .16, edge: 0, v: [-1, -2] }, (c) => { for (const [p, w] of branches) if (w > 10) brush(c, p, w * .4, { dry: 1.1, wide: (t) => mix(1, .3, t), hair: 1.3, loaded: 0 }); });
  // Junge Blätter der Bergkirsche: rotbraun und noch gefaltet
  const leaf = [...A([[.47, .075], [.7, .235], [.36, .39], [.255, .46], [.69, .035], [.76, .395]]).map((p, i) => [...p, [-2.4, 2.9, 2.2, 1.8, 3.3, 2.4][i]]), ...B([[.31, .61], [.69, .36], [.57, .13], [.19, .07]]).map((p, i) => [...p, [-1.2, -.3, .5, .8][i]])];
  const bl = u * .075;
  const old = branches.flatMap(([p]) => curve(p, false, 8));
  for (const b of leaf) { const q = old.reduce((m, p) => (Math.hypot(p[0] - b[0], p[1] - b[1]) < Math.hypot(m[0] - b[0], m[1] - b[1]) ? p : m)); b[0] = mix(q[0], b[0], .3); b[1] = mix(q[1], b[1], .3); }
  S.print("#a3563c", { gaps: .06 }, (c) => { for (const [x, y, a] of leaf) for (const d of [-.32, .3]) shape(c, place([[0, 0], [.3, .13], [.65, .12], [1, 0], [.65, -.1], [.3, -.11]], x, y, bl, a + d)); });
  S.print("#321721", { gaps: .1, edge: 0 }, (c) => { for (const [x, y, a] of leaf) for (const d of [-.32, .3]) { outline(c, place([[0, 0], [.3, .13], [.65, .12], [1, 0], [.65, -.1], [.3, -.11]], x, y, bl, a + d), 1.4); line(c, place([[0, 0], [.5, .01], [.85, 0]], x, y, bl, a + d), 1.2); } });
  const g = u * .068, F = (f, l) => l.map(([x, y, s, a, kind]) => { const [[px, py]] = f([[x, y]]); return blossom(px, py, g * s, a, kind); });
  // Reihenfolge = Lage: hinten zuerst
  const all = [
    ...F(A, [[.115, .34, .62, 1.9, 2], [.09, .36, .6, 2.4, 2], [.26, .47, .6, 1.4, 2], [.445, .47, .66, 1.9, 2], [.475, .45, .6, 2.6, 2], [.765, .42, .62, 2.2, 2], [.67, .06, .62, 3.1, 2], [.7, .25, .6, 3, 2],
      [.06, .115, .95, .4], [.135, .13, 1.1, 1.2], [.09, .2, 1, 2.6], [.115, .275, .85, 3.3, 1], [.225, .06, .85, .3, 1], [.3, .13, 1.12, .9], [.245, .185, 1, 2], [.37, .195, .92, .2], [.335, .285, 1.15, 1.5], [.4, .32, .85, .3], [.275, .39, .95, 3.4, 1], [.4, .405, 1.02, .7], [.35, .37, .8, 2.2],
      [.47, .19, 1.05, 2.3], [.545, .255, 1.12, .5], [.475, .05, .9, .1, 1], [.56, .06, 1, 1.1], [.625, .025, .8, -.5, 1], [.635, .325, .95, 1.8], [.715, .345, .85, 2.9, 1], [.62, .225, .85, 1.2]]),
    ...F(B, [[.31, .64, .6, -1.6, 2], [.34, .62, .55, -1, 2], [.71, .37, .62, -.4, 2], [.585, .12, .6, .7, 2], [.2, .055, .6, .9, 2],
      [.02, .31, 1, .7], [.12, .25, .92, 2.2], [.105, .15, .85, 3.6, 1], [.205, .335, 1.12, .2], [.235, .435, .9, 1.4], [.3, .52, 1.02, 2.8], [.265, .575, .8, -.2, 1], [.35, .26, 1, 1.7], [.42, .335, .82, -.1, 1], [.48, .2, .95, .6], [.55, .32, 1.08, 2.4], [.635, .355, .85, .3, 1]]),
  ];
  // Alles hängt mit einem Stiel am nächsten Ast
  const woody = branches.flatMap(([p]) => curve(p, false, 8));
  const stalk = (x, y) => { let q = woody[0], n = Infinity; for (const p of woody) { const d = Math.hypot(p[0] - x, p[1] - y) + Math.max(0, y - p[1]) * -.12; if (d < n) { n = d; q = p; } } return [q, [mix(q[0], x, .45) + (y - q[1]) * .12, mix(q[1], y, .45) - Math.abs(x - q[0]) * .1], [x, y]]; };
  S.print("#4d2329", { gaps: .05, edge: 0 }, (c) => { for (const b of all) if (b.kind) line(c, stalk(b.x, b.y), g * .085 + .8, { lead: 0, trail: 0, z: .3 }); });
  printBlossoms(S, all, { bright: "#ecd0c8", dark: "#c0566b", lineColor: "#3c1524" });
  // Einige Blätter sind schon gefallen, alle in Windrichtung
  const falling = landscape ? [[.52, .27, .4], [.45, .4, 1.1], [.56, .52, 2], [.36, .24, .1], [.4, .71, 2.6], [.68, .64, .8], [.8, .82, 1.6], [.6, .88, .2]] : [[.3, .3, .4], [.62, .47, 1.6], [.2, .5, 2.2], [.78, .6, .3], [.7, .84, 1]];
  const fp = falling.map(([x, y, a]) => curve(place([[0, 0], [.4, .32], [.85, .3], [.96, .1], [.84, 0], [.97, -.12], [.8, -.3], [.38, -.28]], x * W, y * H, g * .82, a, g * .6), true, 3));
  S.print("#dcb0ad", { glow: .45, gaps: .06 }, (c) => fp.forEach((p) => area(c, p)));
  S.print("#3c1524", { gaps: .14, edge: 0, opacity: .8, v: [-.8, .7] }, (c) => fp.forEach((p) => outline(c, p, 1.3, { smooth: false })));
};

// Bambus: jedes Rohrstück ein Zug mit dem breiten Pinsel, an den Knoten abgesetzt
SCENES.bambus = (S) => {
  const { W, H, landscape } = S;
  S.paper("#4c6650", { grain: .08, flecks: .5, fleckColor: "#1c2a20" });
  S.print("#22392f", { hard: false, opacity: .9, texture: S.strokes({ wide: 96, wild: 14 }), force: .62, gaps: .02 }, (c) => S.fillAll(c));
  S.print("#13241f", { hard: false, opacity: .85, texture: S.strokes({ wide: 130, wild: 14 }), force: .5 }, (c) => S.gradient(c, 0, 0, 0, H, [[0, .7], [.35, .1], [.7, .15], [1, .95]]));
  const cane = (x, w, lean, reach, trail) => { const t = []; for (let y = H + 30 + trail * reach, i = 0; y > -reach; i++) { const l = reach * mix(.78, 1.12, hash(x * 1000 + i | 0)), p = (q) => x * W + lean * (H - q) + (H - q) ** 2 * lean * .00035; t.push([[p(y), y], [p(y - l * .5) + between(-1, 1), y - l * .5], [p(y - l) + between(-.6, .6), y - l], w]); y -= l + w * .16 + 2; } return t; };
  const back = (landscape ? [[.115, 20], [.245, 15], [.335, 22], [.41, 13], [.545, 18], [.625, 14], [.715, 20], [.985, 17]] : [[.2, 13], [.42, 16], [.6, 11], [.74, 15]]).map(([x, w], i) => cane(x, w, [.03, -.02, .012, .04, -.03, .02, -.012, .03][i], 150, hash(i + 5)));
  const front = (landscape ? [[.035, 50, .035], [.17, 38, -.02], [.84, 42, .022], [.925, 56, -.03]] : [[.03, 34, .02], [.93, 38, -.02], [.8, 22, .025]]).map(([x, w, n], i) => cane(x, w, n, w * 5.2, [.3, .75, .5, .1][i]));
  const wide = (t) => 1 + .16 * (2 * t - 1) ** 6 - .03;
  // Der Mond hinter dem Dunst
  S.atNight(() => {
    const mx = W * (landscape ? .69 : .56), my = H * .24, r = S.min * .085;
    S.print("#a9c2ae", { hard: false, gaps: 0, opacity: .7, glow: .35 }, (c) => { const g = c.createRadialGradient(mx, my, r * .7, mx, my, r * 5.5); g.addColorStop(0, "rgb(0 0 0 / .9)"); g.addColorStop(.35, "rgb(0 0 0 / .28)"); g.addColorStop(1, "rgb(0 0 0 / 0)"); c.fillStyle = g; c.fillRect(mx - r * 6, my - r * 6, r * 12, r * 12); });
    S.print("#dfe3c8", { gaps: .05, opacity: .95, glow: .85 }, (c) => area(c, disk(mx, my, r, r, .012)));
  });
  S.print("#4a6b52", { opacity: .62, gaps: .08, edge: 0 }, (c) => back.flat().forEach(([a, b, d, w]) => brush(c, [a, b, d], w, { dry: .55, wide, hair: 1.7, loaded: .2 })));
  S.print("#14261f", { opacity: .6, gaps: .1, edge: 0 }, (c) => back.flat().forEach(([, , d, w]) => line(c, [[d[0] - w * .55, d[1] - 1], [d[0], d[1] - 4], [d[0] + w * .55, d[1] - 1]], 2.6, { lead: .3, trail: .3 })));
  // Laub hinten zart, vorn kräftig: immer von einem Zweig aus, Spitzen nach unten
  const foliage = (c, x, y, s, n, l) => { for (let i = 0; i < n; i++) { const a = s * mix(.15, 1.35, i / (n - 1 || 1)) + between(-.12, .12), q = l * between(.7, 1.1), ex = x + Math.cos(a) * q * s * (s > 0 ? 1 : 1), ey = y + Math.abs(Math.sin(a)) * q; const nx = -(ey - y) / q, ny = (ex - x) / q, b = q * .075; shape(c, [[x, y], [mix(x, ex, .22) + nx * b, mix(y, ey, .22) + ny * b], [mix(x, ex, .5) + nx * b * .9, mix(y, ey, .5) + ny * b * .9 + 2], [ex, ey], [mix(x, ex, .5) - nx * b * .8, mix(y, ey, .5) - ny * b * .8 + 2], [mix(x, ex, .22) - nx * b, mix(y, ey, .22) - ny * b]]); } };
  const middle = landscape ? [[.035, 50, .035], [.17, 38, -.02], [.84, 42, .022], [.925, 56, -.03]] : [[.03, 34, .02], [.93, 38, -.02], [.8, 22, .025]];
  // Je Zweig: Rohr, Höhe, Seite, dann Laubbüschel [weit, tief, Blätter, Größe], gemessen in Blattlängen
  const twigs = (landscape
    ? [[0, .24, 1, [[.45, .06, 5, 1], [1.05, .3, 4, .85]]], [1, .1, 1, [[.5, .1, 5, 1], [1.15, .38, 4, .85]]], [1, .5, -1, [[.42, .08, 4, .75]]], [2, .36, -1, [[.5, .06, 5, 1.05], [1.15, .34, 4, .9]]], [3, .13, -1, [[.55, .1, 5, .95]]], [3, .52, 1, [[.4, .06, 4, .9]]], [0, .72, 1, [[.45, .08, 4, .95]]], [2, .8, -1, [[.4, .05, 3, .8]]]]
    : [[0, .18, 1, [[.45, .06, 5, 1], [1.1, .34, 3, .8]]], [1, .12, -1, [[.5, .08, 5, 1], [1.2, .36, 4, .8]]], [1, .56, -1, [[.45, .06, 4, .9]]], [0, .7, 1, [[.45, .06, 4, .9]]]]
  ).map(([i, y, s, tufts]) => { const [x, w, n] = middle[i], q = H - y * H; return { s, tufts, x: x * W + n * q + q * q * n * .00035 + s * w * .46, y: y * H }; });
  const bl = clamp(S.min * .15, 60, 130);
  S.print("#0d1a16", { opacity: .45, v: [8, 7], gaps: .08 }, (c) => front.flat().forEach(([a, , d, w]) => area(c, [[a[0] - w / 2, a[1]], [d[0] - w / 2, d[1]], [d[0] + w / 2, d[1]], [a[0] + w / 2, a[1]]])));
  S.print("#5f8048", { opacity: .98, gaps: .02, edge: 0 }, (c) => front.flat().forEach(([a, b, d, w]) => { brush(c, [a, b, d], w, { dry: .34, wide, hair: 2, loaded: .5 }); brush(c, [a, b, d], w * .96, { dry: .5, wide, hair: 2.2, loaded: .3 }); }));
  S.print("#a9b76d", { glow: .2, opacity: .8, gaps: .06, edge: 0, v: [-1, 0] }, (c) => front.flat().forEach(([a, b, d, w]) => brush(c, [a, b, d].map(([x, y]) => [x - w * .2, y]), w * .36, { dry: .95, wide, hair: 1.8, loaded: .1 })));
  S.print("#2c4a31", { opacity: .8, gaps: .06, edge: 0 }, (c) => front.flat().forEach(([a, b, d, w]) => brush(c, [a, b, d].map(([x, y]) => [x + w * .38, y]), w * .22, { dry: .7, wide, hair: 1.8, loaded: .2 })));
  S.print("#111d17", { opacity: .92, gaps: .06, edge: 0 }, (c) => front.flat().forEach(([, , d, w]) => { line(c, [[d[0] - w * .6, d[1] - 5], [d[0] - w * .45, d[1] + 1], [d[0], d[1] - 3], [d[0] + w * .45, d[1] + 1], [d[0] + w * .62, d[1] - 7]], w * .11, { lead: .2, trail: .25, z: .5 }); }));
  const eachLeaf = (c, draw) => { for (const z of twigs) z.tufts.forEach(([u, v, n, l], i) => { const q = R; R = dice(z.x * 9 + z.y * 7 + i * 13 | 0); draw(c, z.x + z.s * u * bl, z.y + v * bl, z.s, n, l * bl); R = q; }); };
  S.print("#0d1a16", { opacity: .4, v: [5, 7], gaps: .08 }, (c) => eachLeaf(c, foliage));
  S.print("#152219", { gaps: .05, edge: 0, opacity: .95 }, (c) => { for (const z of twigs) line(c, [[z.x, z.y], ...z.tufts.map(([u, v]) => [z.x + z.s * u * bl, z.y + v * bl])], 3.2, { lead: 0, trail: .4 }); });
  S.print("#7f9c50", { gaps: .04 }, (c) => eachLeaf(c, foliage));
  S.print("#152219", { gaps: .1, edge: 0, opacity: .9 }, (c) => eachLeaf(c, (_, x, y, s, n, l) => { for (let i = 0; i < n; i++) { const a = mix(.15, 1.35, i / (n - 1 || 1)), q = l * .66; line(c, [[x, y], [x + s * Math.cos(a) * q * .5, y + Math.sin(a) * q * .5 + 1], [x + s * Math.cos(a) * q, y + Math.sin(a) * q]], 1.3, { lead: 0, trail: .6 }); } }));
};

// Ahornblatt mit sieben Fingern; die Adern (veins) sind ausgespart
function maple(x, y, r, a) {
  const fingers = [[-2.25, .5], [-1.5, .82], [-.74, .97], [0, 1.04], [.74, .97], [1.5, .82], [2.25, .5]].map(([w, l]) => [w + between(-.07, .07), l * between(.93, 1.07)]), p = [[-.06, .1]], veins = [];
  fingers.forEach(([w, l], i) => {
    const d = (t, b) => { const s = Math.sin(w), c = -Math.cos(w); return [s * t - c * b, c * t + s * b]; }, b = l * .165;
    p.push(d(l * .3, -b * .75), d(l * .46, -b * 1.08), d(l * .5, -b * .86), d(l * .66, -b * .74), d(l * .69, -b * .54), d(l * .86, -b * .22), d(l, between(-.02, .02)), d(l * .86, b * .22), d(l * .69, b * .54), d(l * .66, b * .74), d(l * .5, b * .86), d(l * .46, b * 1.08), d(l * .3, b * .75));
    veins.push([[0, .03], d(l * .45, between(-.015, .015)), d(l * .88, 0)]);
    for (const s of [-1, 1]) veins.push([d(l * .4, 0), d(l * .56, s * b * .5)]);
    const n = fingers[i + 1]; if (n) { const m = (w + n[0]) / 2, t = .27 * Math.min(l, n[1]) + .03; p.push([Math.sin(m) * t, -Math.cos(m) * t]); }
  });
  p.push([.06, .1]);
  return { edge: place(p, x, y, r, a), veins: veins.map((q) => place(q, x, y, r, a)), stalk: place([[0, .06], [.05, .3], [.02, .55], [.1, .76]], x, y, r, a), r };
}
// Herbstlaub: drei Farben wie auf den Oktoberkarten, auf Papier, das mit Kakisaft gestrichen ist
SCENES.herbstlaub = (S) => {
  const { W, H, landscape, min } = S, e = landscape ? clamp(min * .145, 70, 150) : W * .17;
  S.paper("#7a4a2c", { grain: .08, flecks: 1, fleckColor: "#2c150c" });
  S.print("#4a2616", { hard: false, opacity: .85, texture: S.strokes({ wide: 110, wild: 10 }), force: .85, gaps: .02 }, (c) => S.fillAll(c));
  S.print("#32180f", { hard: false, opacity: .6, texture: S.strokes({ wide: 140, wild: 10, upright: true }), force: .9, gaps: .02 }, (c) => S.fillAll(c));
  // [x, y, Größe, Drehung, Farbe]; hinten zuerst
  const places = landscape ? [
    [.03, .1, 1.05, 2.4, 2], [.155, .055, .95, 3.5, 1], [.085, .2, 1.15, 2.9, 0], [.005, .3, .95, 1.8, 1], [.24, .14, .85, 3.9, 0], [.335, .04, .75, 2.7, 2], [.15, .315, .8, 3.3, 2], [.055, .43, .72, 2.2, 0],
    [.97, .9, 1.15, -.5, 0], [.87, .965, 1, .3, 2], [.905, .8, 1.05, -.9, 1], [.785, .9, .9, .6, 0], [.995, .7, .95, -1.3, 2], [.69, .985, .8, .1, 1], [.92, .6, .75, -1, 0],
    [.45, .2, .55, 3.6, 0], [.68, .75, .58, .9, 2], [.29, .5, .5, 2.6, 1], [.8, .3, .6, 1.2, 0], [.56, .94, .5, -.4, 0], [.73, .1, .5, 2, 1], [.13, .72, .56, .6, 0], [.93, .2, .46, 2.8, 2]]
    : [[.05, .06, 1.1, 2.4, 2], [.26, .05, 1, 3.5, 1], [.12, .15, 1.15, 2.9, 0], [.4, .12, .8, 3.9, 0], [.02, .25, .9, 1.8, 1], [.95, .92, 1.15, -.5, 0], [.72, .97, 1, .3, 2], [.82, .84, 1, -.9, 1], [.5, .95, .8, .6, 0], [1, .76, .9, -1.3, 2], [.78, .28, .6, 1.2, 0], [.15, .6, .55, .6, 0], [.65, .55, .5, 2.6, 1], [.2, .85, .6, 3.2, 2]];
  const leaf = places.map(([x, y, s, a, f]) => ({ ...maple(x * W, y * H, s * e, a), f }));
  const layers = (f, draw, air = 0) => (c) => { for (const b of leaf) { c.globalCompositeOperation = "destination-out"; area(c, b.edge); if (air) { c.lineWidth = air; c.beginPath(); trace(c, b.edge); c.stroke(); } c.globalCompositeOperation = "source-over"; if (f === undefined || b.f === f) draw(c, b); } };
  S.print("#170a07", { opacity: .5, v: [5, 7], gaps: .06 }, (c) => leaf.forEach((b) => area(c, b.edge)));
  S.print("#d9b98a", { opacity: .95, gaps: .03, edge: 0 }, (c) => leaf.forEach((b) => area(c, b.edge)));
  [["#b5361f", [1.6, -1]], ["#cf9232", [-1.2, 1.4]], ["#33222a", [.6, 1.2]]].forEach(([color, v], f) => S.print(color, { glow: f < 2 ? .22 : 0, gaps: .045, v, opacity: 1.05, texture: S.woodgrain({ dense: 3.4 }), force: .16 }, layers(f, (c, b) => {
    area(c, b.edge);
    c.globalCompositeOperation = "destination-out";
    b.veins.forEach((a, i) => line(c, a, b.r * (i % 3 ? .022 : .038) + .4, { lead: 0, trail: .8 }));
    c.globalCompositeOperation = "source-over";
  })));
  S.print("#1c0d0b", { gaps: .1, edge: 0, opacity: .92, v: [-1, .8] }, layers(undefined, (c, b) => { outline(c, b.edge, b.r * .018 + .9, { smooth: false }); line(c, b.stalk, b.r * .045 + .6, { lead: 0, trail: 0 }); }));
};

// Marmor: Risse im Stein, die sich mit der Zeit gefüllt haben. Jede Ader ist ein Weg, der wandert, sich verzweigt und
// stellenweise doppelt läuft; dazwischen liegen Bruchstücke. Dieselbe Unruhe knickt alle Linien, so wie sie im Stein
// gemeinsam verschoben wurden
const unrest = (s, steps) => ([x, y]) => steps.reduce(([u, v], [l, a], i) => [u + a * wobble2(x / l, y / l, s + i * 7), v + a * wobble2(x / l + 31, y / l + 17, s + i * 7 + 3)], [x, y]);
function veins(S, start, { crooked, twigs, splay, short = [.22, .55], thin = [.3, .6], deep = 3, steps }) {
  const e = Math.max(.62, S.min / 800), long = Math.max(S.W, S.H), kink = unrest(R() * 1e4 | 0, steps.map(([l, a]) => [l * e, a * e])), all = [];
  const grow = (x, y, a, l, w, t) => {
    const n = Math.max(6, l / 4 | 0), s = R() * 1e4 | 0, p = [];
    for (let i = 0; i < n; i++) {
      p.push([x, y]);
      const r = a + crooked * wobble(i * 4 / (90 * e), s) + crooked * .5 * wobble(i * 4 / (34 * e), s + 1);
      x += Math.cos(r) * 4; y += Math.sin(r) * 4;
    }
    all.push({ p: p.map(kink), raw: p, w, t, s });
    if (t >= deep) return;
    for (let i = l / (150 * e) * twigs * between(.6, 1.3); i > 0; i--) {
      if (R() > i) break;
      const j = n * between(.04, .92) | 0, r = a + between(...splay) * (R() < .5 ? -1 : 1);
      grow(...p[j], r, l * between(...short), w * between(...thin), t + 1);
    }
  };
  for (const [x, y, a, l, w] of start) grow(x * S.W, y * S.H, a, l * long, w * e, 0);
  return { all, e, kink };
}
// Die Ader wird breiter und dünner und setzt stellenweise fast aus
function vein(c, { p, s, t }, w, { rough = .75, reach = 26, fine = 5 } = {}) {
  const n = p.length, l = [], r = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = i / (n - 1);
    let h = w / 2 * Math.max(.12, 1 + rough * (1.25 * wobble(i / reach, s + 5) + Math.min(.5, 2.6 / w) * wobble(i / fine, s + 6)));
    h *= Math.min(1, .15 + ((1 - u) / .35) ** .8) * (t ? Math.min(1, .5 + u * 8) : 1);
    const v = Math.min(3, .35 * w) * wobble(i / fine + 40, s + 8);
    l.push([p[i][0] - (b[1] - a[1]) / q * (h + v), p[i][1] + (b[0] - a[0]) / q * (h + v)]);
    r.push([p[i][0] + (b[1] - a[1]) / q * (h - v), p[i][1] - (b[0] - a[0]) / q * (h - v)]);
  }
  area(c, [...l, ...r.reverse()]);
}
// Schleier neben der Ader, auf einer Seite stärker
function veil(c, { p, s }, r, a) {
  for (let i = 0; i < p.length; i += Math.max(1, r / 9 | 0)) {
    const m = wobble(i / 38, s + 11), o = p[Math.min(p.length - 1, i + 1)], q = p[i], l = Math.hypot(o[0] - q[0], o[1] - q[1]) || 1, g = r * (.55 + .6 * wobble(i / 16, s + 12) ** 2 + .5 * Math.max(0, m));
    const x = q[0] - (o[1] - q[1]) / l * g * .55 * Math.sign(wobble(i / 90, s + 13)), y = q[1] + (o[0] - q[0]) / l * g * .55 * Math.sign(wobble(i / 90, s + 13)), f = c.createRadialGradient(x, y, 0, x, y, g);
    const d = a * clamp(.45 + 1.1 * m);
    if (d < .004) continue;
    f.addColorStop(0, `rgb(0 0 0 / ${d})`); f.addColorStop(.5, `rgb(0 0 0 / ${d * .45})`); f.addColorStop(1, "rgb(0 0 0 / 0)");
    c.fillStyle = f; c.fillRect(x - g, y - g, g * 2, g * 2);
  }
  c.fillStyle = "#000";
}
// Wo die Ader doppelt läuft: der zweite Strang und die Bruchstücke dazwischen
function islands(S, { p, s }, wide, density) {
  const out = [], n = p.length;
  for (let i = 20; i < n - 30;) {
    if (wobble(i / 40, s + 21) < 1 - density * 2) { i += 6; continue; }
    const l = Math.min(n - i - 4, between(16, 62) | 0), side = R() < .5 ? -1 : 1, b = wide * between(.4, 1.25), q = p.slice(i, i + l), k = R() * 1e4 | 0;
    const second = q.map(([x, y], j) => {
      const a = q[Math.max(0, j - 1)], o = q[Math.min(l - 1, j + 1)], m = Math.hypot(o[0] - a[0], o[1] - a[1]) || 1, h = side * b * Math.sin(j / (l - 1) * Math.PI) ** .7 * (.75 + .5 * wobble(j / 7, k) + .22 * wobble(j / 2.5, k + 1));
      return [x - (o[1] - a[1]) / m * h, y + (o[0] - a[0]) / m * h];
    });
    const crazing = Array.from({ length: l / 9 | 0 }, () => { const j = between(2, l - 3) | 0, o = clamp(j + between(-6, 6) | 0, 0, l - 1), a = q[j], z = second[o]; return [a, [mix(a[0], z[0], .5) + between(-3, 3), mix(a[1], z[1], .5) + between(-3, 3)], z]; });
    out.push({ area: [...q, ...[...second].reverse()], second, crazing, tone: R() });
    i += l + between(10, 40) | 0;
  }
  return out;
}
// Wolken im Stein als texture für print()
const clouds = (S, reach, s, bright = .5) => Uint8Array.from(S.field((x, y) => { let q = 0, a = 1; for (let i = 0; i < 4; i++) { q += a * wobble2(x / reach * 2 ** i + i * 9, y / reach * 2 ** i, s + i * 5); a *= .55; } return clamp(bright + q * .42) * 255; }, 7));

SCENES["marmor-weiss"] = (S) => {
  const { landscape } = S;
  S.paper("#f3f2f0", { grain: .014, flecks: 0 });
  S.print("#d9dce2", { opacity: .7, multiply: true, hard: false, gaps: 0, texture: clouds(S, 420, 61, .55), force: 1 }, (c) => S.fillAll(c));
  S.print("#efe9e0", { opacity: .55, multiply: true, hard: false, gaps: 0, texture: clouds(S, 300, 88, .6), force: 1 }, (c) => S.fillAll(c));
  const { all, e } = veins(S, landscape
    ? [[-.04, .72, -.42, .62, 4.6], [.36, 1.08, -.72, .74, 5], [.56, -.06, 2.35, .3, 2.4], [.86, 1.05, -.8, .26, 2.4], [-.03, .22, -.5, .22, 2.4]]
    : [[-.08, .4, -.6, .5, 4.4], [.1, 1.05, -.95, .72, 5], [.8, -.05, 2.1, .3, 2.4], [-.05, .78, -.5, .3, 2.6]],
    { crooked: .75, twigs: .95, splay: [.25, .85], steps: [[120, 26], [36, 12], [11, 5], [4.5, 1.8]] });
  const main = all.filter((q) => q.t === 0), inner = main.flatMap((q) => islands(S, q, 26 * e, .62));
  S.print("#8f9097", { opacity: .85, multiply: true, hard: false, gaps: 0, texture: clouds(S, 60, 17, .45), force: .85 }, (c) => { for (const q of all) if (q.t < 2) { veil(c, q, (q.t ? 24 : 62) * e, q.t ? .09 : .15); if (!q.t) veil(c, q, 13 * e, .3); } });
  S.print("#a19a92", { opacity: .8, multiply: true, hard: false, gaps: 0, texture: clouds(S, 34, 23, .4), force: .8 }, (c) => { for (const i of inner) { c.globalAlpha = .35 + .65 * i.tone; area(c, i.area); } c.globalAlpha = 1; });
  // Haarrisse, die nur im Gegenlicht auffallen
  const hair = veins(S, Array.from({ length: Math.round(S.W * S.H / (52000 * e * e)) }, () => [between(-.05, 1.02), between(-.05, 1.02), (landscape ? -.6 : -.85) + between(-.5, .5) + (R() < .2 ? 1.5 : 0), between(.03, .15), between(.8, 1.7)]), { crooked: .6, twigs: .8, splay: [.3, .9], deep: 1, steps: [[60, 12], [18, 5], [6, 2]] });
  S.print("#8a8a90", { opacity: .5, multiply: true, gaps: .1, edge: 0, rough: 1.5, texture: clouds(S, 90, 41, .5), force: .9 }, (c) => { for (const q of hair.all) vein(c, q, q.w); });
  S.print("#74706d", { opacity: .75, multiply: true, gaps: .05, edge: 0, rough: 1.6, texture: clouds(S, 70, 43, .35), force: .8 }, (c) => { for (const q of all) if (q.t) vein(c, q, q.w * .8 + .4); for (const i of inner) { for (const p of i.crazing) line(c, p, 1.1 * e, { smooth: false, z: .8 }); } });
  S.print("#5a5450", { opacity: .8, multiply: true, gaps: .06, edge: 0, rough: 2, texture: clouds(S, 80, 47, .3), force: .75 }, (c) => { for (const q of main) vein(c, q, q.w); for (const i of inner) line(c, i.second, 2.2 * e, { smooth: false, z: .9, lead: .1, trail: .1 }); });
};
SCENES["marmor-schwarz"] = (S) => {
  const { landscape } = S;
  S.paper("#1b1b1f", { grain: .1, flecks: 0 });
  S.print("#0d0d11", { opacity: .8, hard: false, gaps: 0, texture: clouds(S, 340, 71, .5), force: 1 }, (c) => S.fillAll(c));
  S.print("#33343b", { opacity: .55, hard: false, gaps: 0, texture: clouds(S, 150, 72, .85), force: 1 }, (c) => S.fillAll(c));
  const steps = [[150, 22], [44, 9], [13, 4], [5, 1.6]];
  const { all, e } = veins(S, landscape
    ? [[.14, -.06, 1.92, .5, 12], [.47, -.05, 1.5, .42, 6.5], [1.03, .26, 2.45, .5, 7.5], [.36, 1.05, -1.2, .3, 6], [.8, -.05, 1.75, .3, 4.5]]
    : [[.2, -.04, 1.75, .42, 11], [1.05, .3, 2.2, .5, 9], [.3, 1.04, -1.25, .34, 8], [.75, -.04, 1.5, .22, 5]],
    { crooked: .5, twigs: .9, splay: [.3, 1], thin: [.16, .42], steps });
  const net = veins(S, Array.from({ length: landscape ? 11 : 9 }, () => { const o = R() < .5; return [o ? between(-.05, 1) : -.04, o ? -.04 : between(0, 1), o ? between(1.1, 2.1) : between(-.45, .5), between(.5, 1.1), between(1.2, 2.3)]; }), { crooked: .22, twigs: .55, splay: [.4, 1.2], deep: 2, short: [.12, .4], thin: [.45, .8], steps: steps.map(([l, a]) => [l, a * .6]) });
  const main = all.filter((q) => !q.t), inner = main.flatMap((q) => islands(S, q, 24 * e, .5));
  S.print("#6d717c", { opacity: .8, hard: false, gaps: 0, texture: clouds(S, 46, 73, .45), force: .95 }, (c) => { for (const q of all) if (q.t < 2) veil(c, q, (q.t ? 28 : 60) * e, q.t ? .07 : .13); for (const q of net.all) if (!q.t) veil(c, q, 24 * e, .06); });
  S.print("#9a9ca3", { opacity: .66, gaps: .1, edge: 0, rough: 1.6, texture: clouds(S, 60, 74, .5), force: 1 }, (c) => { for (const q of net.all) vein(c, q, q.w, { rough: .6, reach: 34 }); });
  // Splitter und Bruchstücke am Rand der großen Adern
  S.print("#777982", { opacity: .6, gaps: .16, edge: .2, rough: 2, texture: clouds(S, 18, 78, .45), force: 1 }, (c) => { for (const i of inner) { c.globalAlpha = .3 + .7 * i.tone; area(c, i.area); } c.globalAlpha = 1; });
  S.print("#b4b5bb", { opacity: .85, gaps: .08, edge: 0, rough: 1.8, texture: clouds(S, 40, 75, .4), force: .8 }, (c) => {
    for (const q of all) if (q.t) vein(c, q, q.w + .6);
    for (const i of inner) line(c, i.second, 2 * e, { smooth: false, z: .9, lead: .15, trail: .15 });
    for (const q of main) for (let i = q.p.length / 7 | 0; i > 0; i--) { const [x, y] = q.p[R() * q.p.length | 0], r = 60 * e * (R() + R() - 1), a = between(0, TAU), l = between(2, 9) * e; line(c, [[x + r, y + r * .3], [x + r + Math.cos(a) * l, y + r * .3 + Math.sin(a) * l]], between(.8, 2.6) * e, { smooth: false }); }
  });
  // Kalkspat: fleckig, mit grauen Stellen und Löchern bis auf den schwarzen Stein
  S.print("#96979c", { opacity: .95, gaps: .1, edge: 0, rough: 2.2 }, (c) => { for (const q of main) vein(c, q, q.w, { rough: .85 }); });
  S.print("#e2e0dc", { opacity: 1.1, gaps: .16, edge: 0, rough: 2.4, texture: clouds(S, 15, 76, .42), force: 1 }, (c) => { for (const q of main) vein(c, q, q.w * .96, { rough: .85 }); });
  S.print("#1c1c20", { opacity: .8, gaps: .1, edge: 0, rough: 2 }, (c) => { for (const q of main) for (let i = q.p.length / 16 | 0; i > 0; i--) { const j = 2 + R() * (q.p.length - 8) | 0, o = q.w * between(-.4, .4); line(c, q.p.slice(j, j + between(3, 7) | 0).map(([x, y]) => [x + o, y + o * .3]), between(.7, 1.9) * e, { smooth: false, z: .9 }); } });
};

// Steingarten: Der Rechen hat sechs Zinken und wackelt als Ganzes, deshalb wackeln immer sechs Rillen gemeinsam
const STONES = [
  { edge: [[-1, .3], [-.93, -.12], [-.62, -.5], [-.22, -.72], [.2, -.66], [.6, -.36], [.9, -.02], [1.02, .3], [.7, .46], [.1, .53], [-.6, .48]], glow: [[-.9, -.08], [-.6, -.45], [-.22, -.66], [.16, -.6], [.02, -.3], [-.36, -.12], [-.66, .1]], cracks: [[[.16, -.6], [.04, -.3], [.18, -.02], [.1, .3]], [[.04, -.3], [-.36, -.12], [-.6, .1]], [[.56, -.34], [.5, -.05], [.62, .2]]] },
  { edge: [[-.72, .4], [-.76, -.1], [-.5, -.66], [-.1, -.96], [.3, -.82], [.62, -.32], [.74, .2], [.6, .46], [0, .54]], glow: [[-.7, -.06], [-.46, -.6], [-.1, -.88], [.14, -.7], [-.06, -.3], [-.3, .05]], cracks: [[[.14, -.72], [-.04, -.3], [.06, .1], [0, .36]], [[-.04, -.3], [-.32, .04]]] },
  { edge: [[-1, .3], [-.8, -.12], [-.3, -.36], [.34, -.34], [.84, -.06], [1, .28], [.5, .44], [-.5, .44]], glow: [[-.8, -.04], [-.3, -.3], [.3, -.28], [0, -.06], [-.5, .06]], cracks: [[[.3, -.3], [.16, -.04], [.26, .2]]] },
];
const GROOVE = ["#37342b", { opacity: .58, gaps: .07, edge: 0, rough: 1.7 }], LIGHT_EDGE = ["#b0a78e", { opacity: .42, gaps: .16, edge: 0, rough: 1.7 }];
SCENES.steingarten = (S) => {
  const { W, H } = S, { s, groups } = S.garden, gap = 13, tines = 6;
  S.paper("#77715f", { grain: .16, flecks: 0 });
  S.print("#5c574a", { hard: false, opacity: .62, texture: S.strokes({ wide: 90, wild: 6 }), force: .3, gaps: .2 }, (c) => S.fillAll(c));
  // Einzelne Körner, von Hand getupft
  for (const [f, n] of [["#3c382f", 150], ["#aca48c", 210]]) S.print(f, { opacity: .6, edge: 0, gaps: 0, hard: false }, (c) => { for (let i = W * H / n; i > 0; i--) { const r = between(.5, 1.25); c.fillRect(R() * W, R() * H, r * 1.4, r); } });
  const egg = (g, d) => { const n = 64, q = 40 + groups.indexOf(g) * 9; return Array.from({ length: n }, (_, i) => { const a = i / n * TAU, w = 1 + .05 * wobble(Math.cos(a) * 1.4 + 3, q) + .05 * wobble(Math.sin(a) * 1.4 + 7, q + 1); return [g.x + g.ox * s + Math.cos(a) * (s * 1.22 + d) * w, g.y + .12 * s + Math.sin(a) * (s * .8 + d) * w]; }); };
  // Zum Rechen (js/garden.js): glatter Sand, Rille und Lichtkante als Muster, die Steine für obenauf
  const parts = S.parts && { smooth: S.copy() };
  if (parts) {
    const count = S.count;
    for (const [name, style] of [["groove", GROOVE], ["edge", LIGHT_EDGE]]) { S.print(...style, (c) => S.fillAll(c)); parts[name] = S.copy(); S.image.data.set(parts.smooth.data); }
    S.count = count;
  }
  const grooves = (c, w, dy) => {
    const q = R; R = dice(77);
    for (let y = -20, n = 0; y < H + 30; n++) {
      const a = 200 + n;
      for (let z = 0; z < tines; z++) { const p = []; for (let x = -10; x <= W + 20; x += 16) p.push([x, y + z * gap + 3.4 * wobble(x * .006, a) + 1.1 * wobble(x * .035, a + 50) + dy]); line(c, p, w, { smooth: false, lead: 0, trail: 0, z: .35 }); }
      y += tines * gap + 3.5;
    }
    c.globalCompositeOperation = "destination-out"; for (const g of groups) area(c, egg(g, g.rings * gap + 3)); c.globalCompositeOperation = "source-over";
    for (const g of groups) for (let i = 0; i < g.rings; i++) line(c, egg(g, 7 + i * gap + (i > 6 ? 3 : 0)).map(([x, y]) => [x, y + dy]), w, { closed: true, lead: 0, trail: 0, z: .35 });
    R = q;
  };
  S.print(...GROOVE, (c) => grooves(c, 4, 0));
  S.print(...LIGHT_EDGE, (c) => grooves(c, 2.5, -4));
  // Steine: Grundton, Lichtfläche, trockene Schraffur, dann die Tuschelinie
  const all = groups.flatMap((g) => g.stones.map(([i, x, y, m, a]) => { const l = (p) => place(p, g.x + x * s, g.y + y * s, s * m, a); return { edge: curve(l(STONES[i].edge), true, 5), glow: l(STONES[i].glow), cracks: STONES[i].cracks.map(l), x: g.x + x * s, y: g.y + y * s, m: s * m }; }));
  const shadow = parts && S.block((c) => all.forEach((q) => area(c, q.edge)), [7, 9]), stone = parts && S.block((c) => all.forEach((q) => { area(c, q.edge); c.lineWidth = q.m * .035 + 1; c.beginPath(); trace(c, q.edge); c.stroke(); }));
  if (parts) for (let i = 0, d = S.image.data; i < stone.length; i++) if (stone[i] < 255) { const z = i * 4, f = stone[i] / 255; d[z] = mix(36, d[z], f); d[z + 1] = mix(34, d[z + 1], f); d[z + 2] = mix(29, d[z + 2], f); }
  if (parts) S.count++; // die Drucke danach sollen dasselbe Korn treffen wie im Hintergrund
  else S.print("#24221d", { opacity: .7, v: [7, 9], gaps: .06 }, (c) => all.forEach((q) => area(c, q.edge)));
  S.print("#4f5355", { opacity: 1.2, gaps: .02 }, (c) => all.forEach((q) => area(c, q.edge)));
  const wipe = (c, q) => { c.globalCompositeOperation = "destination-out"; area(c, q.edge); c.globalCompositeOperation = "source-over"; }; // der vordere Stein verdeckt den hinteren
  const inside = (c, draw) => all.forEach((q) => { wipe(c, q); c.save(); c.beginPath(); trace(c, q.edge); c.clip(); draw(q); c.restore(); });
  S.print("#969688", { opacity: .8, gaps: .1, rough: 1.8 }, (c) => inside(c, (q) => { shape(c, q.glow); }));
  S.print("#22242a", { opacity: .8, gaps: .08, edge: 0 }, (c) => inside(c, (q) => { for (let i = 0; i < 9; i++) { const x = q.x + q.m * (.1 + i * .1), y = q.y + q.m * between(-.1, .1); brush(c, [[x, y - q.m * .4], [x + q.m * .1, y], [x - q.m * .02, y + q.m * .5]], q.m * .13, { dry: 1.05, hair: 1.7, loaded: 0 }); } }));
  S.print("#717f35", { opacity: .95, gaps: .05 }, (c) => inside(c, (q) => { for (let i = 0; i < 80; i++) { const u = between(-1, 1), v = .5 - R() ** 2 * .42 - Math.abs(u) * .06, r = q.m * between(.025, .055); shape(c, disk(q.x + u * q.m * .86, q.y + v * q.m, r * 1.3, r, .15)); } }));
  S.print("#b3b65c", { opacity: .85, gaps: .05, v: [-1, -1.4] }, (c) => inside(c, (q) => { for (let i = 0; i < 26; i++) { const u = between(-.8, .7), r = q.m * between(.015, .03); shape(c, disk(q.x + u * q.m * .8, q.y + (.42 - R() * .22) * q.m, r * 1.3, r, .15)); } }));
  S.print("#17171b", { gaps: .07, edge: 0, opacity: .95 }, (c) => all.forEach((q) => { wipe(c, q); outline(c, q.edge, q.m * .035 + 1, { smooth: false, z: .7 }); q.cracks.forEach((p) => line(c, p, q.m * .028 + .8, { lead: .15, trail: .5, z: .6 })); }));
  if (parts) {
    for (let i = 0, d = S.image.data; i < stone.length; i++) d[i * 4 + 3] = Math.max(stone[i], shadow[i] * .68);
    parts.stones = S.copy();
    S.parts = parts;
  }
};

// Goldrisse: ein geflicktes Gefäß (yobitsugi): Drei Scherben stammen von anderen Töpfen
SCENES.goldrisse = (S) => {
  const { W, H, min } = S, e = min / 800;
  const K = { m: [.79, .22], a1: [.89, .13], a2: [1.03, .07], b1: [.9, .35], b2: [1.03, .5], c1: [.84, .5], c2: [.8, .78], c3: [.87, 1.03], d2: [.51, .73], d3: [.42, 1.03], e1: [.55, .35], e2: [.27, .53], e3: [-.03, .66], f1: [.5, .16], f2: [.2, .17], f3: [-.03, .25], g1: [.73, .09], g2: [.7, -.03], h1: [.23, .8], h2: [.14, 1.03] };
  const sides = [["m", "a1", 8], ["a1", "a2", 7], ["m", "b1", 8], ["b1", "b2", 6], ["m", "c1", 9], ["c1", "c2", 8], ["c2", "c3", 7], ["e1", "d2", 8], ["d2", "d3", 8], ["m", "e1", 9], ["e1", "e2", 8], ["e2", "e3", 8], ["g1", "f1", 7], ["f1", "f2", 7], ["f2", "f3", 7], ["m", "g1", 6], ["g1", "g2", 6], ["f2", "e2", 6], ["d2", "c2", 6], ["e2", "h1", 6], ["h1", "h2", 5]];
  const path = {};
  sides.forEach(([a, b], i) => {
    const [x0, y0] = [K[a][0] * W, K[a][1] * H], [x1, y1] = [K[b][0] * W, K[b][1] * H], l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(3, Math.round(l / (34 * e)));
    path[a + b] = curve(Array.from({ length: n + 1 }, (_, j) => { const t = j / n, q = Math.sin(t * Math.PI) ** .6 * (13 * wobble(j * .55, i * 3 + 100) + 5 * wobble(j * 1.4, i * 3 + 101)) * e; return [mix(x0, x1, t) - (y1 - y0) / l * q, mix(y0, y1, t) + (x1 - x0) / l * q]; }), false, 5);
    path[b + a] = [...path[a + b]].reverse();
  });
  const shard = (...k) => k.flatMap((n, i) => path[n + k[(i + 1) % k.length]] || [[K[n][0] * W, K[n][1] * H]]);
  const white = shard("f2", "e2", "e3", "f3"), brown = shard("d2", "c2", "c3", "d3"), celadon = [...shard("m", "a1", "a2"), [W * 1.03, -30], ...path.g2g1, ...path.g1m];
  // Haarrisse der Glasur: große Felder reißen zuerst, kleine danach
  const crackle = (c, x, y, w, h, fine, thick) => {
    const parts = [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]];
    while (parts.length) {
      const p = parts.pop(); let f = 0, mx = 0, my = 0;
      p.forEach((a, i) => { const b = p[(i + 1) % p.length]; f += a[0] * b[1] - b[0] * a[1]; mx += a[0] / p.length; my += a[1] / p.length; });
      f = Math.abs(f) / 2;
      if (f < fine * between(.6, 1.7)) continue;
      let long = 0, angle = 0; for (const a of p) for (const b of p) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > long) { long = d; angle = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
      const w2 = angle + Math.PI / 2 + between(-.6, .6), nx = -Math.sin(w2), ny = Math.cos(w2), ox = mx + between(-.12, .12) * long * .5, oy = my + between(-.12, .12) * long * .5, A = [], B = [], S2 = [];
      p.forEach((a, i) => { const b = p[(i + 1) % p.length], here = (a[0] - ox) * nx + (a[1] - oy) * ny, db = (b[0] - ox) * nx + (b[1] - oy) * ny; (here >= 0 ? A : B).push(a); if (here * db < 0) { const t = here / (here - db), q = [mix(a[0], b[0], t), mix(a[1], b[1], t)]; A.push(q); B.push(q); S2.push(q); } });
      if (S2.length !== 2) continue;
      const [q, r] = S2, l = Math.hypot(r[0] - q[0], r[1] - q[1]), b = between(-.05, .05) * l;
      line(c, [q, [mix(q[0], r[0], .35) + nx * b, mix(q[1], r[1], .35) + ny * b], [mix(q[0], r[0], .7) + nx * b * .8, mix(q[1], r[1], .7) + ny * b * .8], r], thick * clamp(f / fine * .16, .6, 1.5), { lead: 0, trail: 0, z: .5 });
      parts.push(A, B);
    }
  };
  const within = (c, p, draw) => { c.save(); c.beginPath(); trace(c, p); c.clip(); draw(); c.restore(); };
  S.paper("#43586a", { grain: .05, flecks: 0 });
  // Glasur läuft senkrecht und steht unten dicker
  S.print("#273848", { hard: false, opacity: .8, texture: S.strokes({ wide: 120, wild: 26, upright: true }), force: .8, gaps: .015 }, (c) => S.fillAll(c));
  S.print("#192532", { hard: false, opacity: .75, texture: S.strokes({ wide: 170, wild: 30, upright: true }), force: .6 }, (c) => S.gradient(c, 0, 0, 0, H, [[0, .5], [.3, 0], [.6, .1], [1, .85]]));
  S.print("#0f1822", { opacity: .62, gaps: .03, hard: false }, (c) => crackle(c, -20, -20, W + 40, H + 40, 3600 * e * e, 2.1));
  S.print("#8a5a34", { opacity: .75, hard: false, gaps: 0 }, (c) => { for (let i = 0; i < 70; i++) { const r = between(.7, 2.4) * e; shape(c, disk(R() * W, R() * H, r, r, .2)); } }); // Eisenpunkte
  S.print("#cfc8b6", { opacity: 1.15, gaps: .01 }, (c) => area(c, white));
  S.print("#8f8a7a", { opacity: .5, gaps: .1, edge: 0 }, (c) => within(c, white, () => crackle(c, -40, H * .1, W * .4, H * .65, 2600 * e * e, 1.1)));
  // Kobaltmalerei: Ranke mit Pflaumenblüten
  S.print("#2f4f86", { opacity: .85, gaps: .04, edge: .3, rough: 1.4 }, (c) => within(c, white, () => {
    const r = min * .07, fine = e * (S.landscape ? 1 : .8), places = S.landscape ? [[.055, .33, 1], [.17, .3, .8], [.115, .46, 1.15], [.215, .42, .75], [.03, .56, .9], [.2, .535, .7]] : [[.06, .315, 1.25], [.19, .37, .9], [.1, .445, 1.35], [.03, .55, 1.1]];
    line(c, [[-.02, .5], [.03, .44], [.08, .39], [.12, .36], [.17, .37], [.22, .33], [.27, .35]].map(([x, y]) => [x * W, y * H]), 7 * e, { trail: .4, z: .5 });
    line(c, [[.08, .39], [.09, .48], [.06, .56], [.03, .6]].map(([x, y]) => [x * W, y * H]), 5 * e, { trail: .5, z: .5 });
    line(c, [[.12, .36], [.17, .45], [.2, .55]].map(([x, y]) => [x * W, y * H]), 5 * e, { trail: .5, z: .5 });
    for (const [x, y, m] of places) {
      c.globalCompositeOperation = "destination-out"; shape(c, disk(x * W, y * H, r * m * 1.05, r * m * 1.05)); c.globalCompositeOperation = "source-over";
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + m * 5; outline(c, disk(x * W + Math.cos(a) * r * m * .55, y * H + Math.sin(a) * r * m * .55, r * m * .4, r * m * .4, .05), 3.4 * fine); }
      c.globalCompositeOperation = "destination-out"; shape(c, disk(x * W, y * H, r * m * .34, r * m * .34)); c.globalCompositeOperation = "source-over";
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, l = r * m * .42; line(c, [[x * W, y * H], [x * W + Math.cos(a) * l, y * H + Math.sin(a) * l]], 2 * fine, { smooth: false, lead: 0, trail: 0 }); shape(c, disk(x * W + Math.cos(a) * l, y * H + Math.sin(a) * l, 2.6 * fine, 2.6 * fine, .1)); }
    }
  }));
  S.print("#4a2f22", { opacity: 1.1, gaps: .015 }, (c) => area(c, brown));
  S.print("#8a5a2f", { opacity: .75, hard: false, texture: S.strokes({ wide: 60, wild: 20, upright: true }), force: 1.1 }, (c) => within(c, brown, () => S.gradient(c, 0, H * .7, 0, H, [[0, 1], [.5, .5], [1, 0]])));
  S.print("#1d1210", { opacity: .7, hard: false, texture: S.strokes({ wide: 60, wild: 20, upright: true }), force: .8 }, (c) => within(c, brown, () => S.gradient(c, 0, H * .8, 0, H, [[0, 0], [1, 1]])));
  S.print("#7f9d8c", { opacity: 1.1, gaps: .015 }, (c) => area(c, celadon));
  S.print("#4c6a5c", { opacity: .6, hard: false, texture: S.strokes({ wide: 80, wild: 20, upright: true }), force: .6 }, (c) => within(c, celadon, () => S.gradient(c, 0, 0, 0, H * .24, [[0, .2], [1, 1]])));
  S.print("#3d574b", { opacity: .6, gaps: .08, edge: 0 }, (c) => within(c, celadon, () => crackle(c, W * .66, -40, W * .4, H * .35, 1900 * e * e, 1.2)));
  // Naht: roter Lack, darauf Goldpulver, oben ein Glanz. Wo das Gold dünn ist, scheint der Lack durch
  const seam = (c, multiply, o = {}) => sides.forEach(([a, b, w]) => line(c, path[a + b], w * multiply * mix(.62, 1, e), { smooth: false, lead: 0, trail: 0, z: .55, ...o }));
  const drip = (c, m) => Object.values(K).forEach(([x, y], i) => shape(c, disk(x * W, y * H, (i ? between(5, 7.5) : 12) * m * e, (i ? between(5, 7.5) : 11) * m * e, .12)));
  const same = (fn) => (c) => { const q = R; R = dice(5); fn(c); R = q; };
  S.atNight(() => { for (const [b, d] of [[9, .1], [6, .14], [3.6, .2]]) S.print("#c1923d", { hard: false, gaps: 0, edge: 0, opacity: d, glow: 1 }, same((c) => seam(c, b))); }); // das Gold schimmert
  S.print("#0c1017", { opacity: .6, v: [1.6, 3], gaps: 0 }, same((c) => { seam(c, 1.5); drip(c, 1.2); }));
  S.print("#7a2a1b", { opacity: 1.1, gaps: 0 }, same((c) => { seam(c, 1.45); drip(c, 1.2); }));
  S.print("#c1923d", { glow: .85, opacity: 1.1, gaps: .06, rough: 1.5 }, same((c) => { seam(c, 1.12); drip(c, 1); }));
  S.print("#f0d58d", { glow: 1, opacity: .85, gaps: .14, edge: 0, v: [-1, -1.6], rough: 1.5 }, same((c) => { seam(c, .36, { z: .9 }); drip(c, .4); }));
};

// Laternen am Abend des Schreinfests
SCENES.laternen = (S) => {
  const { W, H, landscape, min } = S, e = landscape ? clamp(min / 800, .62, 1.3) : .62, y0 = 44;
  S.paper("#7a4a52", { grain: .06, flecks: .6, fleckColor: "#241420" });
  const woodgrain = S.woodgrain({ dense: 2.5, wild: 22, knots: [[W * .5, H * .62, 220, 34, 54]] });
  S.print("#46294a", { texture: woodgrain, force: .28, gaps: .04, opacity: .96, hard: false }, (c) => S.gradient(c, 0, 0, 0, H, [[0, 1], [.5, .95], [.85, .5], [1, .4]]));
  S.print("#1a1430", { texture: woodgrain, force: .3, hard: false, opacity: .95 }, (c) => S.gradient(c, 0, 0, 0, H * .75, [[0, 1], [.4, .62], [1, 0]]));
  // Schnüre von Pfosten zu Pfosten; [Anteil, Größe, Form, Zeichen, hell]
  const cord = (x0, h0, x1, h1, deep) => (t) => [mix(x0, x1, t) * W, y0 + (mix(h0, h1, t) + deep * 4 * t * (1 - t)) * 100 * e];
  const front = landscape
    ? [[cord(-.04, .5, .37, -.7, 1.3), [[.17, 1.05, 0, 1], [.44, .95, 1, 0], [.72, 1, 0, 3, 1]]], [cord(.37, -.7, .79, -.65, 1.7), [[.16, .85, 1, 0, 1], [.4, 1.1, 0, 2], [.68, .95, 0, 1]]], [cord(.79, -.65, 1.05, .6, 1), [[.24, 1, 1, 0], [.62, 1.08, 0, 4]]]]
    : [[cord(-.1, .4, .58, -.8, 1.25), [[.26, 1, 0, 1], [.58, .9, 1, 0, 1]]], [cord(.58, -.8, 1.12, .5, 1.2), [[.22, 1, 0, 2], [.62, 1.05, 0, 3]]]];
  const back = landscape
    ? [[cord(-.03, -.2, .27, -.6, .85), [[.32, .5, 0], [.66, .46, 1, 0, 1]]], [cord(.27, -.6, .62, -.65, 1.1), [[.22, .48, 0], [.52, .5, 1], [.8, .46, 0]]], [cord(.62, -.65, 1.03, -.1, .9), [[.18, .5, 1, 0, 1], [.44, .46, 0], [.74, .5, 0]]]]
    : [[cord(-.05, .1, .4, -.8, .9), [[.3, .5, 0], [.7, .46, 1]]], [cord(.4, -.8, 1.05, 0, .95), [[.25, .48, 0, 0, 1], [.7, .5, 1]]]];
  const row = (r, tilt) => r.flatMap(([f, l]) => l.map(([t, g, long, z = 0, bright = 0]) => { const [x, y] = f(t), b = 96 * e * g * (long ? .78 : 1), h = 96 * e * g * (long ? 1.32 : 1); return { x, y: y + 13 * e * g, b, h, z, bright, long, a: between(-tilt, tilt) }; }));
  const part = (q, p) => place(p.map(([x, y]) => [x * q.b, y * q.h + q.h * .62]), q.x, q.y, 1, q.a);
  const belly = (q) => part(q, q.long ? [[-.33, -.5], [-.47, -.38], [-.5, 0], [-.47, .38], [-.33, .5], [.33, .5], [.47, .38], [.5, 0], [.47, -.38], [.33, -.5]] : [[-.3, -.5], [-.46, -.33], [-.53, 0], [-.46, .33], [-.3, .5], [.3, .5], [.46, .33], [.53, 0], [.46, -.33], [.3, -.5]]);
  const centre = (q) => { const l = part(q, [[0, 0]])[0]; return l; };
  const emblem = (c, q) => {
    const r = q.b * .25, [x, y] = centre(q), n = q.z;
    if (n === 1) for (let i = 0; i < 5; i++) shape(c, place([[.12, 0], [.4, .32], [.85, .34], [1, .12], [.86, 0], [1, -.12], [.85, -.34], [.4, -.32]], x, y, r * 1.12, i / 5 * TAU - Math.PI / 2 + q.a)); // Kirsche
    if (n === 2) { shape(c, disk(x, y, r * 1.05)); c.globalCompositeOperation = "destination-out"; shape(c, disk(x + r * .38, y - r * .2, r * .84)); c.globalCompositeOperation = "source-over"; } // Mond
    if (n === 3) for (const i of [-1, 0, 1]) line(c, [[x - r, y + i * r * .62], [x - r * .5, y + i * r * .62 - r * .24], [x, y + i * r * .62], [x + r * .5, y + i * r * .62 + r * .24], [x + r, y + i * r * .62]], r * .34, { lead: .2, trail: .3 }); // Wellen
    if (n === 4) for (const [u, v] of [[0, -.55], [-.52, .38], [.52, .38]]) shape(c, disk(x + u * r, y + v * r, r * .44)); // drei Sterne
  };
  const printRow = (l, f, far) => {
    S.print("#e28a4a", { glow: far ? .6 : .8, opacity: far ? .34 : .42, hard: false, gaps: .1, edge: 0, texture: woodgrain, force: .5 }, (c) => l.forEach((q) => { const [x, y] = centre(q), g = c.createRadialGradient(x, y, q.b * .3, x, y, q.b * 1.55); g.addColorStop(0, "rgb(0 0 0 / .95)"); g.addColorStop(.5, "rgb(0 0 0 / .35)"); g.addColorStop(1, "rgb(0 0 0 / 0)"); c.fillStyle = g; c.fillRect(x - q.b * 2, y - q.b * 2, q.b * 4, q.b * 4); }));
    S.print("#120c1a", { gaps: .04, edge: 0 }, (c) => { for (const [s] of f) line(c, Array.from({ length: 30 }, (_, i) => s(i / 29)), far ? 2 : 3.4, { lead: 0, trail: 0 }); });
    S.print("#f0d9a6", { glow: 1, opacity: 1.15, gaps: .02 }, (c) => l.forEach((q) => shape(c, belly(q))));
    S.print(far ? "#b4402e" : "#c23a26", { glow: far ? .8 : 1, gaps: .05, v: [1.8, -1.2], edge: .24 }, (c) => l.forEach((q) => {
      if (!q.bright) { shape(c, belly(q)); c.globalCompositeOperation = "destination-out"; emblem(c, q); c.globalCompositeOperation = "source-over"; } else emblem(c, q);
    }));
    S.print("#f0a04b", { glow: 1, opacity: .55, hard: false, gaps: .03 }, (c) => l.forEach((q) => { const [x, y] = centre(q), g = c.createRadialGradient(x, y + q.h * .12, 0, x, y + q.h * .12, q.b * .5); g.addColorStop(0, "#000"); g.addColorStop(1, "rgb(0 0 0 / 0)"); c.fillStyle = g; shape(c, belly(q)); }));
    S.print("#1a0f16", { gaps: .06, edge: 0, opacity: .95, v: [-.8, .8] }, (c) => l.forEach((q) => {
      const w = q.b / 60;
      outline(c, belly(q), 1.7 * w ** .6);
      for (let i = 1; i < (q.long ? 11 : 9); i++) { const v = -.5 + i / (q.long ? 11 : 9), u = q.long ? .5 - .17 * Math.abs(v * 2) ** 5 : .53 * Math.sqrt(1 - (v * 1.62) ** 2 * .9); line(c, part(q, [[-u, v - .012], [-u * .5, v + .018], [0, v + .03], [u * .5, v + .018], [u, v - .012]]), .95 * w ** .6, { lead: .08, trail: .08, z: .5 }); }
      for (const s of [-1, 1]) area(c, curve(part(q, [[-.33, s * .49], [-.34, s * .6], [0, s * .615], [.34, s * .6], [.33, s * .49], [0, s * .51]]), true));
      line(c, [...part(q, [[-.2, -.6]]), [q.x, q.y - 13 * e * q.b / 96], ...part(q, [[.2, -.6]])], 1.6 * w ** .5, { lead: 0, trail: 0 });
    }));
    S.print("#d19a3f", { glow: .7, gaps: .07, edge: 0 }, (c) => l.forEach((q) => { for (let i = -2; i <= 2; i++) line(c, part(q, [[i * .012, .6], [i * .02, .72], [i * .034, .9 + .03 * wobble(i, 3)]]), 1.7 * (q.b / 60) ** .5, { lead: 0, trail: .2 }); }));
  };
  printRow(row(back, .05), back, true);
  // Dächer der Buden und des Schreins
  const roof = (x, y, b, h) => [[x - b, y], [x - b * .72, y - h * .3], [x - b * .42, y - h * .75], [x - b * .34, y - h], [x + b * .34, y - h], [x + b * .42, y - h * .75], [x + b * .72, y - h * .3], [x + b, y], [x + b * .8, y + 6], [x + b * .76, H + 20], [x - b * .76, H + 20], [x - b * .8, y + 6]];
  S.print("#35203c", { texture: woodgrain, force: .2, gaps: .05 }, (c) => { for (const [x, y, b, h] of landscape ? [[.3, .95, .1, .06], [.62, .94, .12, .07], [.8, .965, .08, .05]] : [[.35, .95, .2, .03], [.75, .94, .22, .04]]) area(c, roof(x * W, y * H, b * W, h * H)); });
  S.print("#1a1224", { texture: woodgrain, force: .15, gaps: .05, v: [1, -1] }, (c) => { for (const [x, y, b, h] of landscape ? [[.08, .925, .15, .11], [.95, .93, .13, .1], [.46, .99, .1, .06]] : [[.05, .94, .3, .05], [1, .93, .28, .055]]) { area(c, roof(x * W, y * H, b * W, h * H)); c.fillRect((x - b * .36) * W, (y - h) * H - 5, b * .72 * W, 6); } });
  printRow(row(front, .07), front, false);
};

// Blattmetall: quadratische Blättchen, von Hand gelegt. An den Nähten liegen zwei übereinander, an schadhaften Stellen schaut der Grund durch
function metal(S, { ground, leaf, spread, seam, joint = .22, side = 108, dull }) {
  const { W, H } = S, [r, g, b] = hex(leaf);
  S.paper(ground, { grain: .1, flecks: 0 });
  const tiles = [];
  for (let j = -1; j * side < H + side; j++) for (let i = -1; i * side < W + side; i++) tiles.push({ x: i * side + between(-3, 3), y: j * side + between(-3, 3), t: 1 + between(-spread, spread), a: between(-.012, .012) });
  const b8 = side + 9;
  S.print(null, { opacity: 1.05, gaps: .035, edge: 0, rough: 1.8 }, (c) => { for (const q of tiles) { c.fillStyle = `rgb(${r * q.t | 0} ${g * q.t | 0} ${b * q.t | 0})`; area(c, place(box(0, 0, b8, b8, 1.6), q.x, q.y, 1, q.a)); } });
  S.print(seam, { opacity: joint, gaps: .22, hard: false, edge: 0 }, (c) => { for (const q of tiles) { area(c, place(box(0, 0, 8, b8, 1.4), q.x, q.y, 1, q.a)); area(c, place(box(0, 0, b8, 8, 1.4), q.x, q.y, 1, q.a)); } });
  S.print(dull, { opacity: .34, gaps: .3, edge: 0 }, (c) => { for (const q of tiles) { // feine Knitter
    for (let i = 0; i < 3; i++) { const x = q.x + between(8, side - 8), y = q.y + between(8, side - 8), a = R() * TAU, l = between(10, 46); line(c, [[x, y], [x + Math.cos(a) * l * .5 + between(-4, 4), y + Math.sin(a) * l * .5 + between(-4, 4)], [x + Math.cos(a) * l, y + Math.sin(a) * l]], between(.6, 1.3), { lead: .3, trail: .4 }); }
  } });
  S.print(ground, { opacity: .7, gaps: .1, edge: 0, rough: 2 }, (c) => { for (let i = W * H / 26000; i > 0; i--) { const q = tiles[R() * tiles.length | 0], x = q.x + (R() < .5 ? between(0, 8) : between(0, side)), y = q.y + between(0, side); shape(c, disk(x, y, between(1, 5), between(1, 9), .4)); } });
}

// Januar: Kiefern, Kranich und Sonne auf Blattgold, nach den gemalten Karten der Edo-Zeit
SCENES.kiefer = (S) => {
  const { W, H, landscape, min } = S, e = landscape ? min / 800 : W / 520;
  metal(S, { ground: "#7c4a2c", leaf: "#b38a43", spread: .038, seam: "#e0be74", dull: "#7d5c28" });
  const sr = min * (landscape ? .2 : .3);
  S.print("#b8392a", { glow: .4, gaps: .05, texture: S.woodgrain({ dense: 3 }), force: .15, edge: .2 }, (c) => shape(c, disk(W * (landscape ? .185 : .2), H * .045, sr, sr * .98, .012)));
  // Stamm: ein Zug vom unteren rechten Rand, dann Äste
  const T = (p) => p.map(([x, y]) => (landscape ? [W - x * 560 * e, y * H] : [W - x * W * .78, H * (.02 + y * .62)]));
  const trunk = [[T([...(landscape ? [[.02, 1.04], [.09, .9]] : [[-.2, 1.1], [.02, .94]]), [.2, .79], [.23, .67], [.13, .55], [.1, .43], [.2, .32], [.33, .27], [.42, .2]]), 58], [T([[.13, .53], [.02, .47], [-.08, .4]]), 30], [T([[.21, .72], [.34, .66], [.45, .64], [.56, .6]]), 24], [T([[.16, .34], [.08, .22], [.02, .14]]), 26], [T([[.32, .28], [.46, .33], [.58, .34], [.68, .38]]), 17]];
  S.print("#4b2a1f", { gaps: .03, edge: 0 }, (c) => { for (const [p, w] of trunk) { brush(c, p, w * e, { dry: .36, wide: (t) => mix(1.05, .42, t) * (1 + .1 * Math.sin(t * 17)), hair: 2, loaded: .3 }); brush(c, p, w * e * .86, { dry: .5, wide: (t) => mix(1.05, .42, t), hair: 2, loaded: .2 }); } });
  S.print("#1d1514", { gaps: .07, edge: 0, opacity: .85 }, (c) => { for (const [p, w] of trunk) { brush(c, p.map(([x, y]) => [x + w * e * .27, y + w * e * .1]), w * e * .5, { dry: .95, wide: (t) => mix(1, .4, t), hair: 1.8, loaded: 0 });
    const k = curve(p, false, 15 * e); k.forEach(([x, y], i) => { if (i % 2 || i > k.length * .8) return; const b = w * e * mix(.36, .13, i / k.length), o = between(-.5, .3) * b; line(c, [[x + o - b * .5, y - b * .3], [x + o - b * .15, y + b * .35], [x + o + b * .4, y + b * .2]], 2.2 * e + .4, { lead: .2, trail: .4 }); }); } });
  // Nadelpolster: flach unten, wolkig oben
  const P = landscape ? [[.45, .19, .3, .115], [.0, .12, .34, .15], [.72, .375, .24, .085], [.62, .595, .25, .09], [-.08, .39, .28, .12], [.2, .3, .2, .085], [.36, .7, .15, .055], [.5, .33, .12, .05]] : [[.42, .175, .32, .08], [.0, .11, .4, .11], [.74, .37, .26, .06], [.62, .6, .28, .065], [-.06, .4, .34, .09], [.2, .28, .24, .06]];
  const cushions = P.map(([x, y, b, h]) => {
    const [[cx, cy]] = T([[x, y]]), bw = b * (landscape ? 560 * e : W * .78), hh = h * (landscape ? H : W * 1.15), n = 4 + (bw / (52 * e) | 0), p = [];
    p.push([cx - bw * .8, cy + hh * .2], [cx - bw * .42, cy + hh * .3], [cx + bw * .05, cy + hh * .2], [cx + bw * .5, cy + hh * .3], [cx + bw * .84, cy + hh * .17]);
    for (let i = 0; i <= n; i++) for (const [t, r] of [[0, .87], [.5, 1.07]]) { if (i === n && t) break; const a = (i + t) / n * Math.PI; p.push([cx + Math.cos(a) * bw * r + between(-2, 2), cy - Math.sin(a) * hh * r + between(-2, 2)]); }
    return { cx, cy, bw, hh, edge: curve(p, true, 5) };
  });
  S.print("#2b1a12", { opacity: .4, v: [4, 7], gaps: .08 }, (c) => cushions.forEach((q) => area(c, q.edge)));
  S.print("#254a3c", { gaps: .035, opacity: 1.05 }, (c) => cushions.forEach((q) => area(c, q.edge)));
  const needles = (color, opacity, thickness, choose, short) => S.print(color, { opacity, gaps: .07, edge: 0 }, (c) => cushions.forEach((q) => {
    c.globalCompositeOperation = "destination-out"; area(c, q.edge); c.globalCompositeOperation = "source-over"; c.save(); c.beginPath(); trace(c, q.edge); c.clip();
    const nx = Math.max(3, Math.round(q.bw / (27 * e))), ny = Math.max(2, Math.round(q.hh / (23 * e)));
    for (let j = 0; j < ny; j++) for (let i = -nx; i <= nx; i++) {
      const u = (i + (j % 2) * .5) / nx, x = q.cx + u * q.bw + between(-3, 3), y = q.cy + q.hh * .3 - j / ny * q.hh * 1.12 + between(-2, 2);
      for (let k = 0; k < 7; k++) { if (k % 2 !== choose) continue; const a = -Math.PI / 2 + (k - 3) * .33 + u * .35, l = 25 * e * between(.8, 1.15) * short; line(c, [[x, y], [x + Math.cos(a) * l * .5, y + Math.sin(a) * l * .5], [x + Math.cos(a) * l, y + Math.sin(a) * l]], thickness * (e * .6 + .4), { lead: 0, trail: .7 }); }
    }
    c.restore();
  }));
  needles("#12241f", .75, 2.4, 0, 1.05);
  needles("#7ba27c", .85, 1.9, 1, 1);
  S.print("#12201c", { gaps: .12, edge: 0, opacity: .85 }, (c) => cushions.forEach((q) => { c.globalCompositeOperation = "destination-out"; area(c, q.edge); c.globalCompositeOperation = "source-over"; outline(c, q.edge, 2, { smooth: false }); }));
  // Kranich, blickt zur Mitte
  const kh = (landscape ? H * .42 : H * .22), kx = W * (landscape ? .115 : .17), ky = H * (landscape ? .955 : .965), K = (p) => place(p, kx, ky, kh);
  const body = [[.17, -.54], [.15, -.62], [.05, -.655], [-.1, -.61], [-.25, -.5], [-.31, -.42], [-.18, -.405], [0, -.41], [.11, -.45]], neck = [[.1, -.57], [.19, -.63], [.215, -.71], [.17, -.79], [.135, -.87], [.17, -.945], [.215, -.965]];
  const train = [[[-.12, -.55], [-.27, -.5], [-.4, -.39], [-.44, -.28]], [[-.1, -.52], [-.25, -.46], [-.35, -.36], [-.375, -.24]], [[-.08, -.49], [-.21, -.43], [-.29, -.34], [-.3, -.23]], [[-.06, -.46], [-.16, -.41], [-.22, -.33], [-.215, -.25]]];
  S.print("#20191b", { gaps: .05, edge: 0 }, (c) => {
    line(c, K([[.02, -.43], [.035, -.24], [.015, -.225], [.03, -.01]]), kh * .019 + .8, { smooth: false, lead: 0, trail: 0 });
    line(c, K([[-.05, -.43], [-.095, -.25], [-.075, -.235], [-.05, -.035]]), kh * .019 + .8, { smooth: false, lead: 0, trail: 0 });
    for (const [x, y] of [[.03, -.01], [-.05, -.035]]) for (const [a, b] of [[.085, .012], [.06, .034], [-.045, .014]]) line(c, K([[x, y], [x + a, y + b]]), kh * .013 + .7, { smooth: false, lead: 0, trail: .5 });
  });
  S.print("#ece4d0", { glow: .4, opacity: 1.15, gaps: .03 }, (c) => { shape(c, K(body)); line(c, K(neck), kh * .064, { lead: 0, trail: 0, z: .12 }); shape(c, K(disk(.205, -.965, .04, .03, .03))); });
  S.print("#1f1a1f", { gaps: .05, edge: 0, v: [.8, -.8] }, (c) => {
    train.forEach((p, i) => line(c, K(p), kh * (.05 - i * .005), { lead: .2, trail: .6, z: .3 }));
    line(c, K([[.225, -.66], [.215, -.74], [.185, -.8], [.16, -.86], [.18, -.925], [.21, -.945]]), kh * .034, { lead: .5, trail: .1 });
  });
  S.print("#b8392a", { v: [1, -.8] }, (c) => shape(c, K([[.175, -.985], [.205, -1.0], [.235, -.985], [.215, -.975]])));
  S.print("#5f5b45", {}, (c) => area(c, K([[.238, -.98], [.37, -.945], [.24, -.952]])));
  S.print("#1f1a1f", { gaps: .08, edge: 0, v: [-.7, .6] }, (c) => {
    const w = kh * .0065 + .8;
    line(c, K([[-.31, -.42], [-.18, -.405], [0, -.41], [.11, -.45], [.17, -.54], [.15, -.62]]), w * 1.2, { lead: .1, trail: .2 });
    line(c, K([[.14, -.61], [.05, -.655], [-.1, -.61], [-.25, -.5]]), w * 1.2, { lead: .1, trail: .2 });
    line(c, K([[.135, -.6], [.16, -.67], [.175, -.73], [.135, -.8], [.1, -.875], [.135, -.955], [.18, -.99]]), w, { lead: .1, trail: .1 });
    line(c, K([[.17, -.55], [.235, -.63], [.25, -.71], [.2, -.79], [.17, -.87], [.2, -.935]]), w, { lead: .1, trail: .1 });
    for (const [x, y, l] of [[.08, -.58, .13], [.02, -.6, .15], [-.05, -.59, .15], [.06, -.52, .13], [-.01, -.53, .15], [-.08, -.53, .14], [.03, -.47, .11], [-.05, -.47, .12]]) line(c, K([[x, y], [x - l * .5, y + .012], [x - l, y + .05]]), w, { lead: .1, trail: .5 });
    shape(c, K(disk(.222, -.968, .0065, .0065, .1)));
  });
};

// März: der Festvorhang (manmaku) unter Kirschblüten
SCENES.vorhang = (S) => {
  const { W, H, landscape, min } = S, e = landscape ? clamp(min / 800, .6, 1.4) : .66, n = landscape ? 4 : 2, top = H * (landscape ? .2 : .155), deep = 34 * e;
  S.paper("#3f5a50", { grain: .08, flecks: .4, fleckColor: "#14211d" });
  S.print("#1d3530", { hard: false, opacity: .88, texture: S.strokes({ wide: 80, wild: 12 }), force: .6 }, (c) => S.fillAll(c));
  // Zwischen den Knoten hängt der Stoff durch, je tiefer, desto weniger
  const nodes = landscape ? [-.06, .2, .47, .76, 1.05] : [-.12, .46, 1.1];
  const hem = (y, strength, s) => { const p = []; for (let x = -20; x <= W + 20; x += 7) { let i = 0; while (i < n - 1 && x / W > nodes[i + 1]) i++; const t = clamp((x / W - nodes[i]) / (nodes[i + 1] - nodes[i])); p.push([x, y + Math.sin(t * Math.PI) ** .85 * deep * strength + 2.2 * wobble(x * .016, s)]); } return p; };
  const y1 = top, y2 = H * (landscape ? .47 : .43), y3 = H * (landscape ? .79 : .77);
  const lane = (a, b) => [...a, ...[...b].reverse()], bottom = [[-20, H + 20], [W + 20, H + 20]];
  const s1 = hem(y1, 1, 1), s2 = hem(y2, .8, 2), s3 = hem(y3, .55, 3);
  S.print("#0b1412", { opacity: .6, hard: false, v: [0, -7] }, (c) => line(c, s1, 16 * e, { smooth: false, lead: 0, trail: 0 }));
  S.cloth("#443868", (c) => area(c, lane(s1, s2)), { thread: 2.6, uneven: .22, deep: .3 });
  S.cloth("#962f28", (c) => area(c, lane(s2, s3)), { thread: 2.6, uneven: .22, deep: .3 });
  S.cloth("#262334", (c) => area(c, lane(s3, bottom)), { thread: 2.6, uneven: .3, deep: .3 });
  S.print("#140d18", { gaps: .08, edge: 0, opacity: .85, onCloth: .2 }, (c) => { for (const s of [s2, s3]) line(c, s, 3, { smooth: false, lead: 0, trail: 0 }); });
  // Großes Kirschwappen, ausgespart; der Farbwechsel läuft mitten hindurch
  const crests = landscape ? [[.335, .455, 1.12], [.905, .46, 1], [.055, .49, .92]] : [[.75, .42, .8], [.14, .43, .72]];
  S.print("#d8c8a6", { glow: .15, opacity: .5, onCloth: .7, gaps: .07, edge: .1 }, (c) => {
    for (const [x, y, m] of crests) {
      const r = 104 * e * m, cx = x * W, cy = y * H;
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * TAU - Math.PI / 2;
        shape(c, place([[.2, .03], [.42, .33], [.72, .43], [.95, .28], [1, .1], [.89, 0], [1, -.1], [.95, -.28], [.72, -.43], [.42, -.33]], cx, cy, r, a));
        c.globalCompositeOperation = "destination-out";
        for (const w of [-.2, 0, .2]) { const b = a + w, l = r * (w ? .56 : .64); line(c, [[cx + Math.cos(b) * r * .22, cy + Math.sin(b) * r * .22], [cx + Math.cos(b) * l, cy + Math.sin(b) * l]], r * .024 + .6, { smooth: false, lead: 0, trail: 0 }); shape(c, disk(cx + Math.cos(b) * l, cy + Math.sin(b) * l, r * .034, r * .034, .1)); }
        c.globalCompositeOperation = "source-over";
      }
      shape(c, disk(cx, cy, r * .13, r * .13, .04));
    }
  });
  // Falten: vom Knoten fallen sie steil, dazwischen weich
  const fold = (c, side, w) => { nodes.forEach((k, i) => { for (const [d, l, m] of [[-.052, .6, .8], [-.026, .82, 1], [-.007, .97, 1.2], [.013, .9, 1.1], [.034, .7, .9], [.062, .48, .7]]) { const x = k * W + d * W * (landscape ? 1 : 2.1), y = y1 + 10 * e + Math.abs(d) * W * .12, h = (H - y1) * l; line(c, [[k * W + d * W * .25 + side, y - 4], [x * .5 + (k * W + d * W * .7) * .5 + side, y + h * .25], [x + 5 * wobble(i + d * 40, 6) + side, y + h * .62], [x + d * W * .22 + side, y + h]], w * m * e, { lead: .12, trail: .6, z: .35 }); } }); };
  S.print("#0c0812", { opacity: .36, gaps: .09, edge: 0, rough: 1.5, onCloth: .25 }, (c) => fold(c, 0, 13));
  S.print("#efe0d0", { opacity: .12, gaps: .15, edge: 0, rough: 1.5, onCloth: .3 }, (c) => fold(c, 13 * e, 6));
  // Gedrehtes Seil und Schlaufen
  const rope = s1.map(([x, y]) => [x, y - 5 * e]);
  S.print("#d3a449", { glow: .3, opacity: 1.1, gaps: .03, edge: .25 }, (c) => line(c, rope, 15 * e, { smooth: false, lead: 0, trail: 0, z: .08 }));
  S.print("#33241d", { gaps: .05, edge: 0 }, (c) => { for (let i = 2; i < rope.length - 2; i += 2) { const [x, y] = rope[i]; line(c, [[x - 5 * e, y + 7 * e], [x, y + 1], [x + 6 * e, y - 7 * e]], 2.6 * e + .4, { lead: .2, trail: .2 }); } line(c, rope.map(([x, y]) => [x, y - 7.6 * e]), 1.8, { smooth: false, lead: 0, trail: 0 }); line(c, rope.map(([x, y]) => [x, y + 7.6 * e]), 1.8, { smooth: false, lead: 0, trail: 0 }); });
  const loops = []; for (let x = W * .02; x < W; x += (landscape ? 86 : 72) * e + between(-7, 7)) { const q = rope[clamp(Math.round((x + 20) / 7), 0, rope.length - 1)]; loops.push([x, q[1]]); }
  const loop = ([x, y]) => curve([[x - 10 * e, y - 10 * e], [x + 9 * e, y - 11 * e], [x + 10 * e, y + 25 * e], [x + 1, y + 30 * e], [x - 10 * e, y + 26 * e]].map(([a, b]) => [a + between(-1, 1), b + between(-1, 1)]), true, 4), of = loops.map(loop);
  S.print("#ddc48a", { opacity: 1.1, gaps: .04 }, (c) => of.forEach((p) => area(c, p)));
  S.print("#2a1a1c", { gaps: .07, edge: 0 }, (c) => { of.forEach((p) => outline(c, p, 2, { smooth: false })); for (const [x, y] of loops) for (const s of [-1, 1]) line(c, [[x - s * 5 * e, y + 11 * e], [x + s * 5 * e, y + 22 * e]], 1.9, { smooth: false, lead: 0, trail: 0 }); });
  // Kirschkronen über dem Vorhang, dicht an dicht wie auf der Karte
  const g = (landscape ? 33 : 24) * (landscape ? e : 1), near = [], far = [], zone = top - 14 * e;
  const plant = (l, r, dense, tries) => { for (let i = 0; i < tries; i++) { const x = R() * (W + 40) - 20, y = between(-10, zone + 6), h = Math.sin(clamp(x / W) * Math.PI); if (y > zone * mix(1.02, .74, h ** .7)) continue; if (l.every((q) => Math.hypot(q[0] - x, q[1] - y) > dense)) l.push([x, y, r * between(.85, 1.12), R() * TAU]); } };
  plant(near, g, g * 1.72, 2600); plant(far, g * .9, g * 1.6, 2600);
  S.print("#33211f", { gaps: .05, edge: 0 }, (c) => { for (const p of landscape ? [[[1.02, .02], [.9, .07], [.77, .05], [.66, .1], [.57, .08]], [[-.02, .06], [.1, .04], [.2, .1], [.31, .07], [.42, .1]], [[.8, .055], [.72, .13], [.62, .15]]] : [[[1.05, .02], [.8, .06], [.55, .045], [.3, .08]], [[-.05, .07], [.15, .05], [.35, .1]]]) brush(c, p.map(([x, y]) => [x * W, y * H]), 21 * e, { dry: .5, wide: (t) => mix(1, .3, t), hair: 1.7 }); });
  const head = (l, kind = 0) => l.map(([x, y, r, a]) => blossom(x, y, r, a, kind));
  printBlossoms(S, head(far), { bright: "#a8433f", dark: "#6e2230", lineColor: "#2a1018", yellow: "#d3a449" });
  printBlossoms(S, head(near), { bright: "#e6b9b4", dark: "#b8485a", lineColor: "#33121e" });
};

// Mai: Schwertlilien am Bretterweg (yatsuhashi), auf angelaufenem Silber
SCENES.iris = (S) => {
  const { W, H, landscape, min } = S, e = landscape ? min / 800 : W / 560;
  metal(S, { ground: "#4a4643", leaf: "#7f8587", spread: .03, seam: "#a3a9a8", joint: .12, dull: "#50545a", side: 128 });
  // Wasser: blaue Pinselzüge, die sich einrollen
  const wave = (x, y, l, n, phase) => Array.from({ length: n + 1 }, (_, i) => [x + l * i / n, y + 9 * e * Math.sin(i * 2.1 + phase) + 3 * e * wobble(i, x | 0)]);
  const streams = landscape ? [[.27, .2, .25, 1], [.4, .33, .2, -1], [.1, .36, .17, 1], [.62, .5, .2, 1], [.33, .62, .22, -1], [.5, .84, .2, 1], [.78, .36, .16, -1], [.55, .1, .14, 1]] : [[.1, .3, .4, 1], [.45, .42, .4, -1], [.15, .55, .35, 1], [.5, .66, .35, 1], [.4, .17, .3, -1]];
  S.print("#2b4a86", { opacity: .85, gaps: .09, edge: 0 }, (c) => {
    for (const [x, y, l, s] of streams) for (let i = 0; i < 4; i++) {
      const q = wave(x * W + i * 13 * e, y * H + i * 14 * e, l * W * (1 - i * .13), landscape ? 6 : 5, x * W + i * .43), [ex, ey] = q[q.length - 1];
      line(c, i === (s > 0 ? 0 : 3) ? [...q, ...curl(ex + 8 * e, ey, 34 * e, s)] : q, (5 - i * .55) * (e * .6 + .4), { lead: .2, trail: .3, z: .5 });
    }
  });
  // Stauden: [x, y Fuß, Höhe, Blüten, Neigung]
  const flowers = (plants) => {
  const blades = [], stalks = [], heads = [];
  plants.forEach(([x, y, h, bl]) => {
    const X = x * W, Y = y * H, l = h * H, n = 8;
    for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) / n * 2 + between(-.12, .12), q = l * between(.62, .98) * (1 - Math.abs(s) * .18); blades.push([[[X + s * 22 * e, Y], [X + s * 34 * e, Y - q * .45], [X + s * 60 * e, Y - q * .82], [X + s * 100 * e + between(-6, 6), Y - q]], between(12, 18) * e, i]); }
    if (bl) { const t = between(-14, 14) * e, k = [X + t, Y - l * 1.08]; stalks.push([[X, Y], [X + t * .2, Y - l * .5], k]); heads.push([...k, (landscape ? 62 : 54) * e * between(.9, 1.08), between(-.14, .14)]); if (h > (landscape ? .3 : .16)) { const u = [X + (x > .5 ? -40 : 42) * e, Y - l * .8]; stalks.push([[X, Y - l * .2], [X + (u[0] - X) * .5, Y - l * .55], u]); heads.push([...u, 50 * e, between(-.2, .2), 1]); } }
  });
  S.print("#6f8f5a", { gaps: .06, edge: 0 }, (c) => stalks.forEach((p) => line(c, p, 6 * e, { lead: 0, trail: 0 })));
  S.print("#27402f", { gaps: .04, edge: 0 }, (c) => blades.forEach(([p, w]) => { brush(c, p, w, { dry: .42, wide: (t) => Math.min(1, .55 + t) * (1 - t ** 3 * .97), hair: 1.8, loaded: .3 }); line(c, p, w * .7, { lead: .1, trail: .8 }); }));
  S.print("#6e9060", { gaps: .08, edge: 0, opacity: .85 }, (c) => blades.forEach(([p, w, i]) => { if (i % 2) line(c, p.map(([x, y]) => [x - w * .16, y]), w * .22, { lead: .1, trail: .7 }); }));
  // Blüte: drei hängende und drei stehende Blätter
  const hanging = [[[-.06, .02], [-.34, -.16], [-.72, -.1], [-.96, .16], [-.98, .44], [-.76, .56], [-.46, .42], [-.2, .2]], [[.06, .02], [.34, -.16], [.72, -.1], [.96, .16], [.98, .44], [.76, .56], [.46, .42], [.2, .2]], [[-.14, 0], [-.36, .3], [-.4, .64], [-.2, .92], [.02, 1], [.24, .9], [.4, .62], [.34, .28], [.14, 0]]];
  const standing = [[[-.04, .02], [-.26, -.24], [-.42, -.62], [-.36, -.86], [-.18, -.66], [-.04, -.26]], [[.04, .02], [.26, -.24], [.42, -.62], [.36, -.86], [.18, -.66], [.04, -.26]], [[-.06, 0], [-.17, -.46], [-.12, -.86], [.02, -1.02], [.15, -.84], [.17, -.44], [.06, 0]]];
  const bud = [[0, .2], [-.13, -.1], [-.12, -.5], [.02, -.86], [.14, -.48], [.13, -.08]];
  const parts = heads.flatMap(([x, y, r, a, k]) => (k ? [{ p: curve(place(bud, x, y, r, a), true, 3), k: 1 }] : [...standing.map((p, i) => ({ p, d: 1, i })), ...hanging.map((p, i) => ({ p, i }))].map((q) => ({ ...q, x, y, r, a, p: curve(place(q.p, x, y, r, a).map(([u, v]) => [u + between(-.03, .03) * r, v + between(-.03, .03) * r]), true, 3) }))));
  S.print("#2b3a86", { glow: .4, opacity: 1.1, gaps: .04, v: [1.4, -1] }, (c) => parts.forEach((q) => area(c, q.p)));
  S.print("#5a4a9c", { glow: .45, opacity: .85, gaps: .06 }, (c) => parts.forEach((q) => { c.globalCompositeOperation = "destination-out"; area(c, q.p); c.globalCompositeOperation = "source-over"; if (q.d) area(c, q.p); }));
  S.print("#93a0d6", { glow: .4, opacity: .7, gaps: .1, edge: 0 }, (c) => parts.forEach((q) => { c.globalCompositeOperation = "destination-out"; area(c, q.p); c.globalCompositeOperation = "source-over"; if (q.k || q.d) return; const z = [[-.7, .3], [.7, .3], [0, .78]][q.i]; for (const o of [-.16, 0, .16]) line(c, place([[z[0] * .3, z[1] * .3], [z[0] * .66 + (q.i === 2 ? o : 0), z[1] * .62 + (q.i === 2 ? 0 : o)], [z[0] + (q.i === 2 ? o * 1.5 : 0), z[1] + (q.i === 2 ? 0 : o * 1.5)]], q.x, q.y, q.r, q.a), 1.5 * (e * .5 + .5), { lead: .2, trail: .6 }); }));
  S.print("#e2b64a", { glow: .55, opacity: 1.1, gaps: .04 }, (c) => parts.forEach((q) => { if (q.k || q.d) return; const z = [[-.42, .13], [.42, .13], [0, .42]][q.i]; line(c, place([[z[0] * .2, z[1] * .2], z], q.x, q.y, q.r, q.a), q.r * .13, { lead: .1, trail: .7 }); }));
  S.print("#151430", { gaps: .08, edge: 0, v: [-.8, .7] }, (c) => parts.forEach((q) => { c.globalCompositeOperation = "destination-out"; area(c, q.p); c.globalCompositeOperation = "source-over"; outline(c, q.p, 1.9 * (e * .5 + .5), { smooth: false }); }));
  };
  flowers(landscape ? [[.93, .4, .27, 1], [.995, .43, .33, 1], [.865, .39, .19, 0]] : [[.92, .33, .16, 1], [1.0, .34, .2, 1], [.8, .32, .1, 0]]);
  // Goldwolken wie auf den gemalten Karten: rund ausgeschnitten, die Kante leicht erhaben
  const clouds = (landscape
    ? [[[-.03, -.04, 1.5], [.07, .02, 1.25], [.16, -.02, 1.3], [.25, .01, .95], [.33, -.03, 1], [.02, .13, 1], [-.02, .22, .8]], [[1.03, .47, 1.1], [.945, .465, .95], [.86, .455, .8], [.795, .47, .6]], [[.44, 1.04, 1.1], [.54, 1.0, 1.15], [.64, 1.05, 1.1], [.73, 1.03, .8], [.36, 1.06, .8]]]
    : [[[-.05, .0, 1.2], [.15, .01, 1], [.33, -.01, .9], [.05, .07, .8]], [[1.03, .37, .9], [.9, .365, .8], [.78, .36, .65]], [[.45, 1.0, .9], [.6, 1.01, .8]]]).map((g) => g.map(([x, y, m]) => disk(x * W, y * H, 92 * m * e, 70 * m * e, .03)));
  S.print("#2a2622", { opacity: .4, v: [2, 5], gaps: .08 }, (c) => clouds.flat().forEach((p) => area(c, p)));
  S.print("#a98242", { opacity: 1.1, gaps: .05, edge: .2, texture: S.strokes({ wide: 60, wild: 14 }), force: .18 }, (c) => clouds.flat().forEach((p) => area(c, p)));
  S.print("#dab869", { glow: .4, opacity: .75, gaps: .16, edge: 0 }, (c) => { for (const g of clouds) { for (const p of g) outline(c, p, 3, { smooth: false }); c.globalCompositeOperation = "destination-out"; for (const p of g) { const [mx, my] = p.reduce((m, q) => [m[0] + q[0] / p.length, m[1] + q[1] / p.length], [0, 0]); area(c, p.map(([x, y]) => [mx + (x - mx) * .985, my + (y - my) * .98])); } c.globalCompositeOperation = "source-over"; } });
  // Bretterweg im Zickzack
  const jetty = landscape ? [[[1.04, .6], [.8, .67]], [[.84, .72], [.62, .77]], [[.67, .83], [.43, .94]], [[.47, 1.0], [.2, 1.03]]] : [[[1.1, .6], [.62, .68]], [[.72, .74], [.24, .8]], [[.36, .86], [-.1, .93]]];
  const boards = jetty.flatMap(([[x0, y0], [x1, y1]]) => { const A = [x0 * W, y0 * H], B = [x1 * W, y1 * H], l = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = -(B[1] - A[1]) / l, ny = (B[0] - A[0]) / l, b = 27 * e; return [0, 1].map((i) => { const o = (i - .5) * (b + 3 * e), v = between(-12, 12) * e, ux = (B[0] - A[0]) / l, uy = (B[1] - A[1]) / l, P = (t, q) => [A[0] + ux * (t * l + v) + nx * (o + q * b / 2), A[1] + uy * (t * l + v) + ny * (o + q * b / 2)]; return { P, edge: [P(0, -1), P(.5, -1.04), P(1, -1), P(1, 1), P(.5, .97), P(0, 1)] }; }); });
  const posts = jetty.flatMap(([[x0, y0], [x1, y1]]) => [.12, .88].map((t) => [mix(x0, x1, t) * W, mix(y0, y1, t) * H]));
  S.print("#1b1a1c", { opacity: .5, v: [5, 13], gaps: .08 }, (c) => boards.forEach((b) => area(c, b.edge)));
  const pf = posts.map(([x, y]) => box(x - 8 * e, y - 40 * e, 16 * e, 92 * e, 1.4));
  S.print("#4d3222", { gaps: .05 }, (c) => pf.forEach((p) => area(c, p)));
  S.print("#8b6440", { opacity: 1.1, gaps: .05, edge: .2 }, (c) => boards.forEach((b) => area(c, b.edge)));
  S.print("#2b1b16", { gaps: .1, edge: 0, opacity: .85 }, (c) => {
    pf.forEach((p) => outline(c, p, 1.8, { smooth: false }));
    for (const b of boards) { c.globalCompositeOperation = "destination-out"; area(c, b.edge); c.globalCompositeOperation = "source-over"; outline(c, b.edge, 2.2, { smooth: false }); for (let i = 0; i < 5; i++) { const q = -.7 + i * .35, a = between(0, .3); line(c, [0, .25, .5, .75, 1].map((t) => b.P(mix(a, between(.75, 1), t), q + .14 * wobble(t * 3 + i, 3))), 1.5, { lead: .2, trail: .4, z: .5 }); } }
  });
  flowers(landscape ? [[.045, 1.03, .5, 1], [.12, 1.04, .4, 1], [.19, 1.05, .3, 1], [-.01, 1.02, .36, 0], [.255, 1.06, .2, 0], [.9, 1.04, .31, 1], [.97, 1.03, .38, 1], [.83, 1.06, .22, 0]] : [[.06, 1.02, .22, 1], [.2, 1.03, .17, 1], [.34, 1.04, .1, 0], [.95, 1.02, .22, 1], [.8, 1.03, .15, 1]]);
};

// November: Regen in den Weiden, Schwalbe, Schirm und Frosch
SCENES.weide = (S) => {
  const { W, H, landscape, min } = S, e = landscape ? min / 800 : W / 540;
  S.paper("#8d9a86", { grain: .08, flecks: .9 });
  const woodgrain = S.woodgrain({ dense: 2.8, wild: 20, knots: [[W * .45, H * .5, 210, 36, 60]] });
  S.print("#5b6d63", { texture: woodgrain, force: .3, gaps: .05, hard: false, opacity: .92 }, (c) => S.fillAll(c));
  S.print("#1e2d33", { texture: woodgrain, force: .3, hard: false, opacity: .94 }, (c) => S.gradient(c, 0, 0, 0, H, [[0, 1], [.22, .72], [.55, .22], [.8, .15], [1, .6]]));
  // Pfützen: Ringe, wo Tropfen fallen
  S.print("#b5c0ac", { opacity: .5, gaps: .14, edge: 0 }, (c) => { for (const [x, y, r] of landscape ? [[.36, .9, 1], [.5, .95, .8], [.6, .86, 1.1], [.72, .95, .9], [.45, .82, .6], [.86, .9, .7]] : [[.62, .9, .8], [.8, .95, 1], [.5, .96, .7], [.88, .86, .6]]) for (const q of [1, .62, .28]) line(c, disk(x * W, y * H, 44 * r * q * e, 13 * r * q * e, .04, between(0, 1), between(5.4, 6.2)), 2, { smooth: false, lead: .1, trail: .2, z: .5 }); });
  // Stamm am rechten Rand
  const trunk = landscape ? [[1.0, 1.05], [.955, .86], [.968, .68], [.94, .5], [.962, .3], [.93, .1], [.95, -.05]] : [[1.02, 1.03], [.95, .84], [.98, .66], [.93, .48], [.97, .28], [.93, .1], [.96, -.03]];
  const pt = (p) => p.map(([x, y]) => [x * W, y * H]);
  S.print("#241d1f", { gaps: .03, edge: 0 }, (c) => { brush(c, pt(trunk), 88 * e, { dry: .3, wide: (t) => mix(1.25, .8, t) * (1 + .12 * Math.sin(t * 15)), hair: 2.2, loaded: .5 }); brush(c, pt(trunk), 74 * e, { dry: .4, wide: (t) => mix(1.25, .8, t) * (1 + .12 * Math.sin(t * 15)), hair: 2.2, loaded: .4 }); brush(c, pt([[.945, .42], [.9, .36], [.88, .27], [.84, .2]]), 28 * e, { dry: .5, wide: (t) => mix(1, .35, t) }); });
  S.print("#6b6355", { opacity: .6, gaps: .14, edge: 0 }, (c) => { brush(c, pt(trunk).map(([x, y]) => [x - 22 * e, y]), 30 * e, { dry: 1.2, hair: 1.7, loaded: 0 }); });
  // Hängende Zweige mit Blattpaaren
  const rods = [], rod = (x, l, d, f) => rods.push({ f, p: curve([[x * W, -12], [x * W + d * .12 * l * H, l * H * .3], [x * W + d * .3 * l * H, l * H * .65], [x * W + d * .28 * l * H, l * H]], false, 6) });
  for (const [x, l, d] of landscape ? [[.02, .66, .1], [.06, .5, .12], [.095, .78, .08], [.14, .42, .12], [.18, .56, .1], [.235, .34, .12], [.29, .24, .14], [.6, .2, .12], [.66, .3, .1], [.71, .24, .12], [.755, .44, .08], [.8, .36, .1], [.84, .6, .06], [.885, .48, .08], [.925, .74, .05], [.985, .58, .06]] : [[.03, .5, .06], [.1, .36, .08], [.17, .44, .06], [.25, .24, .08], [.35, .16, .1], [.66, .16, .08], [.74, .26, .07], [.82, .38, .05], [.9, .3, .06], [.97, .46, .04]]) rod(x, l, d, 1);
  for (let i = 0; i < (landscape ? 15 : 9); i++) rod(between(0, 1), between(.14, .46) * (Math.abs(i / (landscape ? 14 : 8) - .5) + .5), between(.04, .14), 0);
  // Schmale Blätter, abwechselnd links und rechts, manche fehlen, manche hängen fast gerade
  for (const r of rods) { r.leaf = []; let path = 0, until = 5, q = 1; for (let i = 1; i < r.p.length; i++) { path += Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]); if (path < until) continue; path = 0; until = between(7, 17) * e; q = R() < .82 ? -q : q; const t = i / r.p.length, l = mix(46, 27, t) * e * (r.f ? 1 : .8) * between(.62, 1.2), a = Math.PI / 2 - q * between(.12, .78); r.leaf.push([r.p[i], l, a, q]); } }
  const foliage = (c, f, w) => { for (const r of rods) if (r.f === f) for (const [[x, y], l, a, q] of r.leaf) line(c, [[x, y], [x + Math.cos(a) * l * .5 + q * 2 * e, y + Math.sin(a) * l * .42], [x + Math.cos(a) * l * .92, y + Math.sin(a) * l]], w * e, { lead: .3, trail: .75, z: .15 }); };
  S.print("#71877a", { opacity: .6, gaps: .1, edge: 0 }, (c) => { for (const r of rods) if (!r.f) line(c, r.p, 1.6, { smooth: false, lead: 0, trail: .4 }); foliage(c, 0, 5); });
  S.print("#15241f", { gaps: .05, edge: 0, v: [1.3, 1.3] }, (c) => { for (const r of rods) if (r.f) line(c, r.p, 2.6 * e + .5, { smooth: false, lead: 0, trail: .4 }); foliage(c, 1, 8); });
  S.print("#8aa876", { gaps: .06, edge: 0, opacity: .9 }, (c) => foliage(c, 1, 5));
  // Schwalbe
  const sx = W * (landscape ? .255 : .5), sy = H * (landscape ? .47 : .225), sm = (landscape ? 1.25 : 1) * e, V = (p) => place(p, sx, sy, sm, -.2);
  const body = curve([[52, -8], [40, -16], [20, -15], [-8, -8], [-34, 2], [-30, 8], [-4, 9], [22, 6], [42, 0]], true, 4), f1 = wing([24, -10], [-6, 0], [8, -46], [-58, -86], 7), f2 = wing([18, 0], [-10, 6], [-4, 36], [-74, 52], 7), tail = [[-26, -2], [-60, -10], [-112, -34], [-74, 0], [-56, 6], [-84, 12], [-118, 30], [-60, 18], [-28, 8]];
  S.print("#e7dcc0", { opacity: 1.1, gaps: .03 }, (c) => area(c, V(body)));
  S.print("#1e2238", { gaps: .04, v: [.8, -.8] }, (c) => { area(c, V(f1.edge)); area(c, V(tail)); area(c, V(f2.edge)); shape(c, V([[53, -9], [40, -17], [20, -16], [-10, -9], [-34, 1], [-8, -1], [20, -5], [38, -8]])); });
  S.print("#b8392a", { gaps: .04 }, (c) => shape(c, V([[52, -8], [44, -10], [32, -6], [28, 1], [38, 0], [47, -4]])));
  S.print("#8d97b8", { opacity: .8, gaps: .1, edge: 0 }, (c) => { for (const f of [f1, f2]) for (const l of f.lines) line(c, V(l), 1.6 * sm, { lead: 0, trail: .5 }); });
  S.print("#1e2238", {}, (c) => area(c, V([[50, -11], [63, -5], [50, -5]])));
  // Schirm (janome) von oben, vom Bildrand angeschnitten
  const ux = W * (landscape ? .115 : .13), uy = H * (landscape ? .87 : .885), ur = (landscape ? 178 : 150) * e, n = 20, ribs = Array.from({ length: n }, (_, i) => i / n * TAU + .1 + between(-.018, .018));
  const disc = (r, belly = .985) => curve(ribs.flatMap((a, i) => { const b = (a + (ribs[i + 1] ?? ribs[0] + TAU)) / 2; return [[ux + Math.cos(a) * r, uy + Math.sin(a) * r * .94], [ux + Math.cos(b) * r * belly, uy + Math.sin(b) * r * .94 * belly]]; }), true, 4);
  S.print("#141c1e", { opacity: .5, v: [9, 13], gaps: .07 }, (c) => area(c, disc(ur, .965)));
  S.print("#e2d3ae", { glow: .25, opacity: 1.15, gaps: .02 }, (c) => area(c, disc(ur, .965)));
  S.print("#b03527", { glow: .25, gaps: .045, v: [1.6, -1.2], texture: S.strokes({ wide: 40 }), force: .2 }, (c) => { area(c, disc(ur, .965)); c.globalCompositeOperation = "destination-out"; area(c, disc(ur * .72)); c.globalCompositeOperation = "source-over"; area(c, disc(ur * .46)); });
  S.print("#6b1c1c", { gaps: .1, hard: false, opacity: .5 }, (c) => { for (let i = 0; i < n; i += 2) { const a = ribs[i], b = ribs[(i + 1) % n] + (i + 1 === n ? TAU : 0); c.beginPath(); c.moveTo(ux, uy); for (const t of [0, .5, 1]) c.lineTo(ux + Math.cos(mix(a, b, t)) * ur * .97, uy + Math.sin(mix(a, b, t)) * ur * .91); c.fill(); } });
  S.print("#1f1518", { gaps: .07, edge: 0 }, (c) => { for (const a of ribs) line(c, [[ux, uy], [ux + Math.cos(a) * ur * .5, uy + Math.sin(a) * ur * .47], [ux + Math.cos(a) * ur * 1.012, uy + Math.sin(a) * ur * .952]], 2.3 * (e * .5 + .5), { lead: 0, trail: 0, z: .4 }); outline(c, disc(ur, .965), 2.6 * (e * .5 + .5), { smooth: false }); shape(c, disk(ux, uy, ur * .075, ur * .07, .05)); });
  // Frosch, schaut zur Schwalbe hinauf
  const fx = W * (landscape ? .335 : .47), fy = H * (landscape ? .8 : .905), fm = (landscape ? 1 : .8) * e, F = (p) => place(p, fx, fy, fm);
  const frog = [[44, -58], [34, -68], [22, -66], [10, -54], [-12, -42], [-34, -22], [-44, -4], [-30, 6], [-4, 4], [18, -4], [34, -20], [44, -40], [52, -52]], hind = [[-40, -8], [-30, -30], [-8, -30], [4, -14], [-6, 0], [-26, 4], [-2, 8], [6, 13], [-34, 15], [-50, 8]], front = [[22, -14], [28, 0], [24, 10], [38, 13], [40, 9], [35, 6], [38, -8], [36, -22]];
  S.print("#141c1e", { opacity: .4, gaps: .08 }, (c) => shape(c, disk(fx - 2, fy + 12 * fm, 58 * fm, 8 * fm, .05)));
  S.print("#cf8f3c", { glow: .3, gaps: .04, opacity: 1.1, v: [-1.2, 1] }, (c) => [frog, front, hind].forEach((p) => shape(c, F(p))));
  S.print("#ead9a8", { gaps: .05 }, (c) => shape(c, F([[44, -50], [50, -48], [42, -32], [30, -14], [16, -6], [30, -26]])));
  S.print("#241a18", { gaps: .07, edge: 0 }, (c) => { for (const p of [frog, front, hind]) { c.globalCompositeOperation = "destination-out"; shape(c, F(p)); c.globalCompositeOperation = "source-over"; outline(c, F(p), 2.1 * (e * .5 + .5)); } for (const [x, y] of [[-14, -33], [-3, -40], [8, -44], [-24, -22]]) shape(c, F(disk(x, y, 2.6, 2, .1))); shape(c, F(disk(36, -61, 3.6, 3.6, .08))); line(c, F([[53, -52], [44, -47], [34, -47]]), 1.7, { lead: 0, trail: .5 }); line(c, F([[-34, -4], [-22, -18], [-8, -18]]), 1.6); });
  // Regen: zwei Platten mit leicht verschiedener Neigung, wie bei Hiroshige
  for (const [f, lean, opacity, dense] of [["#0f181c", .2, .36, 21], ["#cfd8c6", .165, .3, 34]]) S.print(f, { opacity, gaps: .12, edge: 0, rough: .6 }, (c) => { for (let x = -W * .02; x < W + H * lean; x += dense * between(.55, 1.5)) { let y = between(-H * .3, 0); while (y < H) { const l = between(.25, .7) * H; line(c, Array.from({ length: 12 }, (_, i) => [x - (y + l * i / 11) * lean, y + l * i / 11]), between(1.7, 2.5), { smooth: false, lead: .1, trail: .1, z: .1 }); y += l + between(8, 40); } } });
};

// Duellmatte: Mond gegen Sonne, dazwischen ein Zug goldener Wolken, wie auf den Matten von Sammelkartenspielen. Die Plätze für die
// Karten stehen nicht im Bild, die legt js/zones.js darüber
SCENES.duell = (S) => {
  const { W, H, landscape, min } = S;
  S.paper("#1f2f59", { grain: .06, flecks: 0 });
  S.cloth("#263a68", (c) => S.fillAll(c), { uneven: .1, deep: .2, thread: 2.3 });
  const split = (x) => H * (.6 - .2 * x / W) + min * .035 * Math.sin(x / W * 7 + 1);
  const low = [[-20, H + 20]];
  for (let x = -20; x <= W + 20; x += 12) low.push([x, split(x)]);
  low.push([W + 20, H + 20]);
  const lane = S.strokes({ wide: 90, wild: 14 });
  S.print("#0c1531", { hard: false, texture: lane, force: .35, gaps: .02, opacity: .95 }, (c) => S.gradient(c, 0, 0, W * .1, H * .62, [[0, .92], [.5, .5], [1, .1]]));
  S.print("#93332b", { onCloth: .25, gaps: .03, texture: lane, force: .25 }, (c) => area(c, low));
  S.print("#430f17", { hard: false, texture: lane, force: .35, gaps: .02 }, (c) => { c.save(); c.beginPath(); trace(c, low); c.clip(); S.gradient(c, 0, H, -W * .08, H * .45, [[0, .95], [.5, .5], [1, 0]]); c.restore(); });
  // Mond und Sonne, jeweils mit zwei Ringen und zwölf Marken, für jeden Monat eine
  const moon = landscape ? [W * .12, H * .3, min * .2] : [W * .2, H * .17, min * .23], sun = landscape ? [W * .89, H * .74, min * .25] : [W * .82, H * .8, min * .28];
  const rings = (c, [x, y, r]) => {
    for (const [q, w] of [[1.16, 1.5], [1.42, 1.1], [1.47, 2]]) line(c, disk(x, y, r * q, r * q, .003), w, { closed: true, lead: 0, trail: 0, z: .2, smooth: false });
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, d = r * .075, m = r * 1.29;
      area(c, [[0, -d], [d * .62, 0], [0, d], [-d * .62, 0]].map(([u, v]) => [x + Math.sin(a) * m + u * Math.cos(a) - v * Math.sin(a), y - Math.cos(a) * m + u * Math.sin(a) + v * Math.cos(a)]));
      const b = a + TAU / 24;
      area(c, disk(x + Math.sin(b) * m, y - Math.cos(b) * m, d * .28));
    }
  };
  S.print("#c9a766", { onCloth: .3, gaps: .06, edge: 0, opacity: .8, glow: .3 }, (c) => { rings(c, moon); rings(c, sun); });
  S.print("#e2d4aa", { onCloth: .25, gaps: .05, glow: .75 }, (c) => area(c, disk(...moon)));
  S.print("#a58f62", { hard: false, opacity: .5, gaps: .1 }, (c) => { c.save(); c.beginPath(); trace(c, disk(...moon)); c.clip(); S.gradient(c, moon[0] - moon[2], moon[1], moon[0] + moon[2], moon[1] + moon[2], [[0, 0], [.5, .1], [1, 1]]); c.restore(); });
  S.print("#e08a35", { onCloth: .25, gaps: .05, glow: .5 }, (c) => area(c, disk(...sun)));
  S.print("#c23c26", { hard: false, opacity: .8, gaps: .05 }, (c) => { c.save(); c.beginPath(); trace(c, disk(...sun)); c.clip(); S.gradient(c, sun[0], sun[1] - sun[2], sun[0], sun[1] + sun[2], [[0, 0], [.35, .15], [1, 1]]); c.restore(); });
  // Goldene Wolken, wo Nacht und Tag aneinanderstoßen
  const h = clamp(min * .05, 17, 38), r0 = R, seed = 31;
  const bank = (c, dy) => {
    R = dice(seed);
    for (let i = -1, n = landscape ? 7 : 4; i <= n; i++) {
      const x = (i + between(-.25, .25)) * W / n, l = W / n * between(1.05, 1.5);
      haze(c, x, split(clamp(x + l / 2, 0, W)) + dy + between(-.9, .5) * h, l, h, [[between(.1, .3), between(.6, .8), -.92], [0, 1, 0], [between(.15, .4), between(.75, 1.15), .92]]);
    }
    R = r0;
  };
  S.print("#0b0a18", { opacity: .4, hard: false, v: [3, 7] }, (c) => bank(c, 0));
  S.print("#d6a850", { onCloth: .15, gaps: .05, edge: .2, texture: lane, force: .12, glow: .2 }, (c) => bank(c, 0));
  S.print("#f3dfa6", { onCloth: .15, gaps: .1, edge: 0, opacity: .85 }, (c) => { bank(c, 0); c.globalCompositeOperation = "destination-out"; bank(c, h * .16); });
  geese(S, landscape ? [[W * .245, H * .2, 1, -.12], [W * .175, H * .47, .8, -.05], [W * .335, H * .1, .66, -.1]] : [[W * .55, H * .1, .62, -.12], [W * .78, H * .15, .5, -.06], [W * .16, H * .3, .56, -.1]]);
  // Ahorn auf der Seite der Sonne
  const e = landscape ? clamp(min * .075, 34, 74) : W * .1;
  const leaf = (landscape ? [[.72, .9, 1.1, .4], [.785, .62, .7, 2.2], [.955, .5, .85, 1.1], [.64, .97, .75, -.8], [.97, .95, 1.05, -.4], [.3, .94, .8, 2.9], [.12, .87, 1.05, .7], [.045, .97, .8, -.9]] : [[.55, .93, 1.1, .4], [.93, .62, .9, 1.4], [.1, .75, 1, 2.6], [.28, .97, .85, -.7], [.07, .92, .75, .9], [.62, .72, .65, 2]])
    .map(([x, y, s, a]) => maple(x * W, y * H, s * e, a));
  S.print("#22070c", { opacity: .5, v: [3, 5], gaps: .06 }, (c) => leaf.forEach((b) => area(c, b.edge)));
  leaf.forEach((b, i) => S.print(["#d98a35", "#c9a04a", "#cf5a2e"][i % 3], { onCloth: .2, gaps: .05, glow: .15 }, (c) => {
    area(c, b.edge);
    c.globalCompositeOperation = "destination-out";
    b.veins.forEach((a, k) => line(c, a, b.r * (k % 3 ? .02 : .036) + .4, { lead: 0, trail: .8 }));
  }));
  S.print("#22070c", { gaps: .1, edge: 0, opacity: .85 }, (c) => leaf.forEach((b) => { outline(c, b.edge, b.r * .018 + .8, { smooth: false }); line(c, b.stalk, b.r * .045 + .6, { lead: 0, trail: 0 }); }));
  // Der genähte Rand
  const m = landscape ? 10 : 7;
  S.print("#0a0c1c", { opacity: .6, edge: 0, hard: false }, (c) => { c.beginPath(); c.rect(-20, -20, W + 40, H + 40); c.rect(m * 1.7, m * 1.7, W - m * 3.4, H - m * 3.4); c.fill("evenodd"); });
  stitches(S, [[[m, m], [W - m, m]], [[W - m, m], [W - m, H - m]], [[W - m, H - m], [m, H - m]], [[m, H - m], [m, m]]], { color: "#c9a766", long: 6, air: 2.4, thick: 2.2 });
};
// Zwölf Monate: die Blumen und Figuren der Karten wie die Zahlen auf einer Uhr rund um das Blatt, jede mit den Wurzeln am Rand,
// der Dezember also kopfüber. Farbe und Linien werden zusammen gedruckt (clean), damit an den Rändern nichts vorsteht. Die Figuren sind die der klassischen
// Karten (backgrounds/monate.json, gemacht von tools/monate/), Zweige, Blätter und der Phönix kommen dazu.
// Je Monat ein eigenes Feld: 0, 0 ist die Mitte am Rand, x geht bis ±100, y zur Mitte des Blatts bis etwa 165
const DYE = { rot: "#b5372a", gelb: "#e0b557", orange: "#cd7f35", lila: "#6a5aa3", rosa: "#e2a7ab", gruen: "#6c9158", weiss: "#efe4cc", ocker: "#d9a660", dunkel: "#2b2832" };
const LEAF = "#47704f", DARKLEAF = "#2f5442", WOOD = "#6b4531";
const { MONTHS, PARTS } = (() => {
  const up = (p) => p.map(([x, y]) => [x, -y]);
  // Ein Teil zeichnet erst seine Farben, dann (ink) seine Linien darüber. px: ein Bildpunkt in den Maßen des Felds
  const fig = (name, x, y, size, turn = 0, { flip = false, dye = {}, bare = false } = {}) => (c, ink, px, bold) => {
    const [w, h, edge, areas, lines] = DRAWING[name], s = size / Math.max(w, h);
    c.save();
    c.translate(x, -y); c.rotate(turn); c.scale(flip ? -s : s, s); c.translate(-w / 2, -h / 2);
    const around = new Path2D(edge);
    if (ink) {
      const l = new Path2D(lines);
      c.fill(l, "evenodd");
      if (bold) { c.lineWidth = bold / s; c.stroke(l); }
      if (!bare) { c.lineWidth = Math.max(1.5 * px, .9) / s; c.stroke(around); } // deckt die Kante der Farbe zu
    } else Object.entries(areas).forEach(([color, path], i) => { c.fillStyle = dye[color] || DYE[color]; c.fill(i ? new Path2D(path) : around, "evenodd"); });
    c.restore();
  };
  // Fläche aus Punkten; lines: [Punkte, Breite]
  const form = (points, color, lines = [], { smooth = true, w = 1.7 } = {}) => {
    const p = smooth ? curve(up(points), true, 3) : up(points);
    return (c, ink) => {
      if (!ink) { c.fillStyle = color; return area(c, p); }
      c.lineWidth = w * .8; c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.stroke();
      outline(c, p, w, { smooth: false, z: .3 });
      for (const [l, b] of lines) line(c, up(l), b, { lead: 0, trail: .5 });
    };
  };
  const disc = (x, y, r, color) => form(disk(x, y, r, r, .006), color, [], { smooth: false, w: 2 });
  // Zweig oder Stängel
  const twig = (points, w, color = WOOD, trail = .5) => (c, ink) => {
    const p = up(points), o = { lead: 0, trail, z: .3 };
    if (ink) { if (w > 5) line(c, p.map(([x, y]) => [x + w * .2, y + w * .14]), w * .2, { lead: .1, trail: .5, z: .6 }); return; }
    const seed = p.length * 31 + w, stroke = (b, dye) => { R = dice(seed); c.fillStyle = dye; line(c, p, b, o); }; // gleiche Würfel, gleicher Strich
    stroke(w + 2.4, BLACK);
    stroke(w, color);
  };
  // Blatt: von x, y in Richtung a (0: zur Mitte des Blatts, im Uhrzeigersinn), l lang, b breit
  const leaf = (x, y, l, a, b = .34, color = LEAF) => {
    const q = (list) => list.map(([u, v]) => [x + Math.sin(a) * u * l + Math.cos(a) * v * l, y + Math.cos(a) * u * l - Math.sin(a) * v * l]);
    return form(q([[0, 0], [.28, b * .8], [.6, b * .86], [1, 0], [.6, -b * .86], [.28, -b * .8]]), color, [[q([[.04, 0], [.5, .02], [.9, 0]]), 1.6], ...[.3, .5, .68].flatMap((t) => [1, -1].map((s) => [q([[t, 0], [t + .16, s * b * .6]]), 1.1]))], { w: 1.5 });
  };
  // Gezacktes Blatt der Chrysantheme und das große der Paulownie: n Lappen
  const lobed = (x, y, l, a, spread, color, n = 5, deep = .62) => {
    const pts = [], veins = [], q = (r, w) => [x + Math.sin(a + w) * r * l, y + Math.cos(a + w) * r * l];
    for (let i = 0; i < n; i++) {
      const w = (i / (n - 1) - .5) * 2 * spread, r = 1 - .3 * Math.abs(w / spread) ** 1.5;
      pts.push(q(r * .93, w - spread / n * .5), q(r, w), q(r * .93, w + spread / n * .5));
      if (i < n - 1) pts.push(q(deep, w + spread / (n - 1)));
      veins.push([[q(.03, w), q(r * .45, w), q(r * .86, w)], 1.7]);
    }
    return form([[x, y], ...pts], color, veins);
  };
  const flowers = (name, list, more) => list.map(([x, y, s, a = x * .7 + y]) => fig(name, x, y, s, a, more));

  const phoenix = (x, y, s, turn) => {
    const at = (p) => place(p, x, -y, s, turn).map(([u, v]) => [u, -v]);
    const far = wing([16, -10], [-12, -6], [26, -52], [4, -96], 7), near = wing([20, -4], [-20, 8], [-22, -48], [-88, -62], 9);
    const feathers = [[[-20, 6], [-60, 4], [-96, 28], [-128, 20]], [[-20, 9], [-58, 20], [-88, 50], [-122, 54]], [[-18, 12], [-44, 34], [-66, 70], [-98, 86]]];
    const w = (g, color) => form(at(g.edge), color, g.lines.map((l) => [at(l), 1.6]), { smooth: false });
    return [
      w(far, DYE.lila),
      ...feathers.flatMap((f, i) => [twig(at(f), 11 * s, [DYE.rot, DYE.gelb, DYE.rot][i], .3), form(at(place([[0, 0], [-10, -9], [-24, -7], [-31, 2], [-22, 10], [-9, 8]], ...f[3])), DYE.gelb, [[at(place([[-9, 0], [-16, -3], [-22, 1], [-15, 4], [-10, 0]], ...f[3])), 2.4]])]),
      ...[-.5, 0, .5].map((a) => form(at(place([[0, 0], [-8, -5], [-24, -4], [-30, 3], [-20, 5], [-7, 4]], 40, -48, 1, .55 + a)), DYE.gelb)),
      form(at([[-28, 8], [-10, -9], [10, -9], [24, -22], [30, -42], [40, -52], [52, -48], [54, -40], [47, -34], [42, -14], [26, 6], [4, 15], [-16, 15]]), DYE.rot, [[-8, 2], [4, 0], [16, -4], [-2, 8], [10, 6], [28, -16], [34, -28]].map(([u, v]) => [at([[u - 4, v - 3], [u, v + 2], [u + 5, v - 2]]), 1.5])),
      form(at([[53, -47], [64, -42], [70, -34], [61, -37], [52, -38]]), DYE.gelb),
      (c, ink) => { if (ink) shape(c, up(at([[45, -46], [48, -44], [46, -42], [43, -44]]))); },
      w(near, DYE.lila),
    ];
  };
  const blade = (x, h, lean, w = 9, color = LEAF) => { const t = [x + lean, h]; return form([[x - w / 2, -60], [x - w * .55 + lean * .2, h * .45], [x - w * .2 + lean * .75, h * .85], t, [x + w * .35 + lean * .72, h * .8], [x + w * .5 + lean * .16, h * .4], [x + w / 2, -60]], color, [[[[x, -40], [x + lean * .2, h * .45], [x + lean * .78, h * .86]], 1.2]], { w: 1.4 }); };
  const plank = (x0, y0, x1, y1, b) => {
    const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l * b / 2, ny = (x1 - x0) / l * b / 2, m = (t, q) => [mix(x0, x1, t) + nx * q, mix(y0, y1, t) + ny * q];
    return form([m(0, -1), m(1, -1), m(1, 1), m(0, 1)], "#c08e4e", [[[m(0, .05), m(1, .02)], 1.8], ...[[.08, .5, .5], [.4, .9, -.5], [.55, .95, .55]].map(([a, e, q]) => [[m(a, q), m((a + e) / 2, q + .1), m(e, q)], 1.1])], { smooth: false });
  };
  const post = (x, y, w, h) => form([[x - w / 2, y - h], [x - w / 2, y], [x + w / 2, y], [x + w / 2, y - h]], "#8a5a34", [], { smooth: false });
  const mound = (rx, top, color, lines) => form(disk(0, top - 150, rx, 150, .01), color, lines, { smooth: false, w: 2 });
  // Weidenzweig: ein Bogen, an dem schmale Blätter hängen
  const willow = (points, n = 13) => {
    const p = curve(up(points), false, 4), leaves = [];
    for (let i = 1; i <= n; i++) { const [x, y] = p[Math.round(i / n * (p.length - 1))], l = mix(17, 11, i / n); for (const s of [-1, 1]) leaves.push([[x, y + s], [x + s * l * .3, y + l * .45], [x + s * l * .42, y + l]]); }
    return (c, ink) => {
      const draw = (w, o) => { line(c, p, 1.6 + w, { lead: 0, trail: .3, smooth: false }); for (const l of leaves) line(c, l, 3.4 + w, { lead: .35, trail: .55, z: .2, ...o }); };
      if (ink) return;
      c.fillStyle = "#25382f"; draw(1.8); c.fillStyle = "#a3b874"; draw(0);
    };
  };

  const MONTHS = [
    // Januar: Kiefer und Kranich vor der Sonne
    { dye: "#46646f", parts: () => [disc(20, 112, 48, DYE.rot), fig("kiefer", -60, 26, 168, -.1, { dye: { dunkel: DARKLEAF } }), fig("kranich", -2, 88, 124), fig("kiefer", 56, 14, 160, .12, { dye: { dunkel: LEAF } }), fig("kiefer", -4, -30, 150, -.02, { dye: { dunkel: LEAF } })] },
    // Februar: Buschsänger in der Pflaume
    { dye: "#7c4a58", parts: () => [
      twig([[-60, -80], [-58, -10], [-28, 34], [4, 58], [44, 72], [92, 104]], 15), twig([[-46, 14], [-74, 58], [-66, 104], [-80, 136]], 8), twig([[6, 58], [10, 96], [-8, 136]], 6), twig([[30, 66], [66, 48], [92, 50]], 6), twig([[60, 80], [62, 118], [80, 146]], 6),
      ...flowers("pflaume", [[-78, 134, 26], [-6, 140, 28], [82, 148, 27], [94, 104, 34], [-70, 100, 40], [92, 48, 38], [62, 116, 32], [-82, 52, 44], [-22, 26, 46], [46, 34, 44]]), fig("grasmuecke", 8, 94, 88)] },
    // März: Kirschblüten über dem Vorhang
    { dye: "#a96a78", parts: () => [
      twig([[-64, -20], [-60, 80], [-40, 122], [-4, 150]], 10), twig([[66, -20], [62, 80], [40, 120], [16, 152]], 9), twig([[-58, 74], [-84, 104], [-92, 132]], 6), twig([[62, 82], [86, 112], [94, 128]], 6),
      fig("vorhang", -52, 24, 106, 0, { bare: true }), fig("vorhang", 52, 24, 106, 0, { bare: true, flip: true }),
      ...flowers("kirsche", [[-98, 146, 26], [98, 142, 28], [-2, 152, 36], [28, 164, 26], [-34, 134, 40], [40, 132, 40], [-68, 142, 30], [72, 150, 30], [-90, 116, 40], [92, 112, 40], [4, 114, 40], [-58, 102, 44], [62, 102, 42], [-20, 94, 32], [30, 92, 34], [-100, 82, 36], [100, 80, 34]])] },
    // April: Kuckuck im Glyzinienregen
    { dye: "#6f6696", parts: () => [
      twig([[-92, -80], [-90, 40], [-70, 108], [-20, 140], [40, 138], [84, 108], [100, 60]], 11), twig([[-60, 118], [-84, 142], [-70, 160]], 4), twig([[30, 140], [52, 164], [76, 158]], 4),
      ...[[-60, 62, 92], [-32, 86, 84], [66, 72, 88], [92, 40, 76], [38, 98, 72], [-84, 26, 74], [2, 106, 60]].map(([x, y, s]) => fig("glyzinie", x, y, s, 0, { dye: { lila: "#a591d2" } })),
      ...[[-78, 100, -2], [-48, 128, -.4], [-14, 144, .5], [14, 142, -.3], [48, 134, .6], [76, 112, 1.5], [-22, 140, 2.6], [58, 126, 2.4]].map(([x, y, a]) => leaf(x, y, 30, a, .26)),
      fig("kuckuckmond", 4, 42, 94)] },
    // Mai: Iris am Brettersteg
    { dye: "#3f7578", parts: () => [
      ...[[-86, 70, -14], [-66, 118, -16], [-44, 96, -4], [-20, 138, -10], [4, 112, 6], [26, 150, 8], [48, 104, 6], [68, 126, 18], [90, 78, 16]].map(([x, h, l], i) => blade(x, h, l, 11, i % 2 ? LEAF : DARKLEAF)),
      twig([[-38, -40], [-42, 60], [-46, 104]], 5, LEAF, 0), twig([[12, -40], [10, 70], [8, 128]], 5, LEAF, 0), twig([[58, -40], [58, 50], [62, 92]], 5, LEAF, 0),
      fig("iris", -46, 108, 66, -.06), fig("iris", 62, 96, 62, .1), fig("iris", 8, 138, 68),
      post(-76, 30, 11, 90), post(-8, 46, 11, 110), post(80, 26, 11, 90), plank(-120, 0, 8, 32, 21), plank(-22, 40, 120, 6, 21),
      ...[[-96, 34, -8], [-80, 44, 4], [98, 40, 8]].map(([x, h, l]) => blade(x, h, l, 10))] },
    // Juni: Schmetterlinge an der Pfingstrose
    { dye: "#456e4e", parts: () => [
      twig([[-30, -60], [-34, 40]], 7, DARKLEAF, 0), twig([[30, -60], [40, 70]], 7, DARKLEAF, 0),
      ...[[-52, 30, 56, -1.5], [-44, 56, 50, -.75], [-10, 60, 52, .1], [62, 50, 52, 1.5], [56, 80, 48, .8], [24, 84, 48, -.4], [-60, 4, 56, -1.9], [70, 14, 56, 1.8]].map(([x, y, l, a], i) => leaf(x, y, l, a, .36, i % 2 ? "#5f8a55" : "#335a43")),
      fig("pfingstrose", -40, 46, 86, -.1, { dye: { rot: "#c0453f" } }), fig("pfingstrose", 46, 68, 82, .12, { dye: { rot: "#d9878a" } }), fig("pfingstrose", 6, 6, 88, 0, { dye: { rot: "#b5372a" } }),
      fig("falter1", -26, 122, 62, .2), fig("falter1", 58, 142, 50, -.15, { flip: true })] },
    // Juli: Eber im Buschklee
    { dye: "#66803f", parts: () => [
      ...[[-70, 58, 122, -.16], [-34, 88, 130, -.06], [6, 100, 130, .03], [42, 88, 128, .1], [74, 60, 122, .18]].map(([x, y, s, a], i) => fig("klee", x, y, s, a, { flip: i % 2 > 0, dye: { rot: "#c4503d" } })),
      mound(150, 10, "#38583c", [[-70, 0], [-30, 4], [30, 4], [70, 0]].map(([x, y]) => [[[x - 14, y - 8], [x, y], [x + 14, y - 8]], 1.8])), fig("eber", -4, 42, 120, -.06),
      fig("klee", 66, 24, 92, .42, { dye: { rot: "#c4503d" } }), fig("klee", 40, 4, 74, .1, { dye: { rot: "#c4503d" } })] },
    // August: Mond und Wildgänse über dem Susuki-Hügel
    { dye: "#8c3a31", parts: () => [
      disc(0, 92, 62, "#efe0b8"),
      mound(126, 54, "#3b3340", []), (c, ink) => {
        if (ink) return;
        c.fillStyle = "#a89a8c";
        for (const [x, y, l, s] of [[-84, 10, 46, 1], [-46, 34, 50, 1], [-2, 46, 48, 1], [40, 32, 46, 1], [72, 8, 40, 1], [-52, 0, 46, 1], [6, 14, 50, 1]]) for (let i = 0; i < 4; i++) { const f = 1 - i * .17; line(c, up([[x + i * 3, y - i * 2], [x + l * .3 * f, y + l * .34 * f], [x + l * .7 * f, y + l * .3 * f], [x + l * f * s, y]]), 2, { lead: .2, trail: .5 }); }
      },
      fig("gans1", 24, 118, 74, .08), fig("gans2", -36, 146, 60, -.04)] },
    // September: Sakeschale mit Chrysanthemen
    { dye: "#a87d38", parts: () => [
      twig([[-40, -60], [-50, 50], [-46, 92]], 6, DARKLEAF, 0), twig([[34, -60], [28, 60], [22, 120]], 6, DARKLEAF, 0), twig([[70, -60], [78, 40], [74, 80]], 6, DARKLEAF, 0),
      ...[[-54, 48, 52, -1.4], [-44, 40, 50, .9], [26, 70, 52, -1], [28, 92, 46, 1.2], [78, 36, 46, 1.7], [-60, 6, 56, -1.1], [76, 8, 52, 1.1]].map(([x, y, l, a], i) => lobed(x, y, l, a, .8, i % 2 ? "#5f8a55" : "#335a43", 5, .6)),
      fig("kiku", -48, 100, 84, .1), fig("kiku", 76, 88, 68, .5, { dye: { gelb: "#efe0c0", rot: "#d0705c" } }), fig("kiku", 20, 130, 74, -.4, { dye: { gelb: "#efe0c0", rot: DYE.gelb } }), fig("schale", 6, 34, 108)] },
    // Oktober: Hirsch unter dem Ahorn
    { dye: "#9c5230", parts: () => [
      twig([[-96, -80], [-92, 50], [-66, 118], [-14, 142], [50, 140]], 12), twig([[-84, 82], [-100, 118], [-92, 146]], 6), twig([[-20, 140], [12, 162]], 5), twig([[48, 140], [82, 122], [96, 92]], 5),
      mound(150, 2, "#5b3324", []), fig("hirsch", 6, 58, 124),
      ...[[-92, 146, 40, 0], [-56, 142, 44, 1], [-98, 104, 42, 2], [-70, 86, 44, 0], [-24, 158, 38, 2], [14, 156, 42, 0], [-34, 118, 38, 1], [52, 148, 44, 1], [86, 128, 42, 0], [100, 88, 40, 2], [76, 96, 34, 1], [-62, 34, 36, 1], [74, 30, 36, 0], [-30, 2, 38, 2], [46, 0, 40, 1], [-84, 4, 40, 0], [92, 4, 38, 2]].map(([x, y, s, f]) => fig("ahorn", x, y, s, x * .13 + y, { dye: { gelb: ["#b5372a", "#e0b557", "#cd7332"][f] } }))] },
    // November: der Dichter im Regen
    { dye: "#5b6a6c", parts: () => [
      twig([[-98, -80], [-94, 60], [-80, 130], [-70, 170]], 17, "#4e3b33", .3), twig([[-88, 100], [-50, 146], [0, 156]], 7, "#4e3b33"), twig([[98, -80], [96, 50], [82, 110], [56, 150]], 13, "#4e3b33"),
      (c, ink) => { if (ink) return; c.fillStyle = "#a7b6b3"; for (let i = 0; i < 26; i++) { const x = between(-95, 100), y = between(0, 150), l = between(14, 34); line(c, up([[x, y], [x - l * .16, y - l]]), 1.2, { smooth: false }); } },
      ...[[[-80, 128], [-66, 140], [-56, 110], [-60, 50]], [[-66, 134], [-40, 152], [-26, 126], [-30, 78]], [[-20, 152], [4, 160], [18, 140], [16, 112]], [[62, 146], [40, 152], [34, 132], [38, 100]], [[80, 112], [64, 122], [60, 96], [62, 40]], [[92, 80], [110, 90], [112, 60], [106, 14]], [[-94, 70], [-112, 84], [-114, 50], [-108, 0]]].map((p) => willow(p)),
      mound(150, 4, "#3a4a4b", [[-60, -6], [0, -2], [56, -6]].map(([x, y]) => [[[x - 16, y], [x, y + 3], [x + 16, y]], 1.6])), fig("dichter", 8, 62, 126), fig("frosch", -58, 16, 42, -.2)] },
    // Dezember: Phönix über der Paulownie
    { dye: "#5b4a77", parts: () => [
      ...phoenix(10, 118, .66, -.18),
      twig([[0, -60], [0, 60]], 6, DARKLEAF, 0), twig([[-10, -60], [-46, 30]], 6, DARKLEAF, 0), twig([[10, -60], [46, 30]], 6, DARKLEAF, 0),
      fig("paulownie", -58, 58, 74, -.35, { dye: { lila: "#9a86cc" } }), fig("paulownie", 62, 58, 74, .55, { dye: { lila: "#9a86cc" } }), fig("paulownie", 4, 76, 80, .1, { dye: { lila: "#b09ddb" } }),
      lobed(-20, -30, 84, -.95, .95, "#335a43", 5, .74), lobed(20, -30, 84, .95, .95, "#335a43", 5, .74), lobed(0, -40, 92, 0, .85, "#5f8a55", 5, .76)] },
  ];
  // Silbergras: ein Halm, h hoch, dessen Wedel sich nach der Seite d neigt, und zwei schmale Blätter
  const susuki = (h, d) => {
    const top = [d * h * .16, h], stalk = curve(up([[0, -30], [d * h * .02, h * .5], top]), false, 4);
    const strands = Array.from({ length: 8 }, (_, i) => { const l = 62 - i * 5, a = .35 + i * .1, [x, y] = [top[0] - d * i * 1.6, top[1] - i * 5]; return up([[x, y], [x + d * l * .45, y + l * (.42 - a * .35)], [x + d * l * .82, y - l * a * .35], [x + d * l, y - l * a]]); });
    const blades = [[-d, .5], [d, .42]].map(([e, q]) => up([[0, -30], [e * h * .06, h * q * .7], [e * h * .2, h * q], [e * h * .34, h * q * .86]]));
    return [(c, ink) => {
      if (ink) return;
      for (const [more, grass, plume] of [[2.4, BLACK, BLACK], [0, "#8a8458", "#e6d9bb"]]) {
        c.fillStyle = grass;
        for (const b of blades) line(c, b, 5 + more, { lead: .1, trail: .6, z: .2 });
        line(c, stalk, 3 + more, { lead: 0, trail: .1, smooth: false, z: .2 });
        c.fillStyle = plume;
        for (const b of strands) line(c, b, 4.6 + more, { lead: .15, trail: .6, z: .2 });
      }
    }];
  };
  return { MONTHS, PARTS: { susuki, up, fig, form, disc, twig, leaf, lobed, flowers, phoenix, blade, plank, post, mound, willow } };
})();
// Druckt Gruppen solcher Teile: { x, y, turn, s, flip, parts, seed }. s: ein Schritt des Felds in CSS-Pixeln · bold: Linien so viel kräftiger
function motifs(S, groups, { bold = 0, flat = false } = {}) {
  return (c) => {
    const keep = R;
    for (const f of groups) {
      c.save();
      c.translate(f.x, f.y); c.rotate(f.turn || 0); c.scale(f.flip ? -f.s : f.s, f.s);
      f.parts.forEach((part, i) => {
        R = dice(f.seed * 100 + i);
        for (const ink of flat ? [false] : [false, true]) { c.fillStyle = c.strokeStyle = BLACK; part(c, ink, 1 / f.s / S.k, bold / f.s); }
      });
      c.restore();
    }
    R = keep;
  };
}
SCENES.monate = (S) => {
  const { W, H, landscape, min, k } = S, cx = W / 2, cy = H / 2;
  // Zwölf Plätze am Rand, vier davon in den Ecken: hochkant 1, 5, 7 und 11, quer 2, 4, 8 und 10. Dazwischen liegen die Grenzen
  const rim = (q) => { // q: Stunde, 0 bis 12, 0 ist oben in der Mitte
    const [a, b] = landscape ? [2, 4] : [1, 5], t = (q + 12) % 12, f = (u, v, x) => (x - u) / (v - u);
    if (t <= a) return [cx + cx * t / a, 0];
    if (t <= b) return [W, H * f(a, b, t)];
    if (t <= 12 - b) return [W - W * f(b, 12 - b, t), H];
    if (t <= 12 - a) return [0, H - H * f(12 - b, 12 - a, t)];
    return [cx * f(12 - a, 12, t), 0];
  };
  const u = Math.min(...(landscape ? [W / 4, H / 2] : [W / 2, H / 4])) / 2, corner = (m) => (landscape ? [2, 4, 8, 10] : [1, 5, 7, 11]).includes(m);
  const narrow = clamp(.78 * Math.sqrt(W * H / 8) / (2 * u), .78, .9); // in der Ecke ist weniger Platz
  const fields = MONTHS.map(({ dye, parts }, i) => {
    const m = i + 1, [x, y] = rim(m), [ax, ay] = corner(m) ? [Math.sign(cx - x), Math.sign(cy - y)].map((v) => v * Math.SQRT1_2) : [x === 0 ? 1 : x === W ? -1 : 0, y === 0 ? 1 : y === H ? -1 : 0];
    const p0 = rim(m - .5), p1 = rim(m + .5), far = ([a, b]) => [cx + (a - cx) * 1.05, cy + (b - cy) * 1.05];
    const shift = corner(m) ? u * .3 : 0;
    return { dye, parts: parts(), wedge: [[cx, cy], far(p0), ...(corner(m) ? [far([x, y])] : []), far(p1)], x: x + ax * shift, y: y + ay * shift, turn: Math.atan2(ax, -ay), s: u / 100 * (corner(m) ? narrow : .96), corner: corner(m), seed: m };
  });
  S.paper("#3a3438", { grain: .08, flecks: .5, fleckColor: "#2a201c" });
  S.print(null, { gaps: .02, edge: 0, texture: S.strokes({ wide: 58, wild: 12 }), force: .3 }, (c) => fields.forEach((f) => { c.fillStyle = f.dye; area(c, f.wedge); }));
  // Zur Mitte hin satter gefärbt, dort liegen die Karten
  S.print("#1c1a2b", { hard: false, gaps: 0, opacity: .93, texture: S.woodgrain({ dense: 2.6, wild: 24 }), force: .22 }, (c) => {
    c.translate(cx, cy); c.scale(cx, cy);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1.42);
    for (const [t, a] of [[0, .92], [.3, .86], [.52, .55], [.75, .18], [1, .05]]) g.addColorStop(t, `rgb(0 0 0 / ${a})`);
    c.fillStyle = g; c.fillRect(-1.1, -1.1, 2.2, 2.2);
  });
  // Das Zifferblatt
  const ring = min * .13;
  S.print("#e6d3a8", { opacity: .5, gaps: .12, edge: 0 }, (c) => {
    outline(c, disk(cx, cy, ring, ring, .005), 1.6, { smooth: false });
    outline(c, disk(cx, cy, ring * .9, ring * .9, .005), .9, { smooth: false });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = ring * 1.16; area(c, disk(cx + Math.sin(a) * r, cy - Math.cos(a) * r, i % 3 ? 1.6 : 3, i % 3 ? 1.6 : 3, .05)); }
  });
  const bold = clamp((260 - u * k) / 100) * .12; // kleine Motive brauchen kräftigere Linien, sonst bricht der Druck weg
  const sorted = [...fields].sort((a, b) => a.corner - b.corner);
  S.print("#120f1c", { opacity: .45, hard: false, gaps: 0, v: [2, 4] }, motifs(S, sorted, { bold, flat: true }));
  S.print(null, { clean: true, glow: .3, gaps: 0, texture: S.woodgrain({ dense: 3.2 }), force: .14, v: [0, 0] }, motifs(S, sorted, { bold }));
};
// Jahreslauf: zwölf Blätter, eines für jeden Monat, gezeigt wird das des laufenden (monthly in js/designs.js). Alle sind gleich gebaut: ein
// Verlauf in den Farben der Jahreszeit, etwas Fernes (Sonne, Mond, Hügel, Wasser), Dunstbänder wie auf alten Drucken und davor, klein und
// nur in den Ecken, Pflanze und Tier des Monats. Alles andere bleibt ruhige Fläche, dort liegen die Karten. Die Figuren sind die der „Zwölf Monate“.
// sky: Farben oben, unten und im Dunst · far(S, L): die Ferne · near(L, P): Gruppen [x, y in Anteilen des Blatts, Größe, Teile, mehr]; ihr
// Nullpunkt liegt meist am Rand, y zeigt nach oben. L: Querformat
const UNDER = .055; // so weit unter der Oberkante, dass Pfeil und Zahnrad in den Ecken lesbar bleiben
const CALENDAR = [
  // Januar: Kiefer und Kranich, Neujahrssonne im Schnee
  { sky: ["#3f6470", "#b9a585", "#d9cdb4"],
    far(S, L) {
      sun(S, L ? .89 : .84, L ? .17 : .15, .1, "#b8392b");
      hill(S, .88, .06, "#dcd5c6", 3, .8); hill(S, .95, .04, "#efe9da", 5, 1);
    },
    near: (L, { fig }) => [
      [L ? .02 : .03, 1, L ? .36 : .44, [fig("kiefer", 74, 34, 190, .1, { dye: { dunkel: LEAF } }), fig("kiefer", -40, 62, 250, -.06, { dye: { dunkel: DARKLEAF } }), fig("kranich", 66, 78, 150), fig("kiefer", 24, 4, 170, .02, { dye: { dunkel: "#3c6350" } }), fig("kiefer", 122, -22, 140, .1, { dye: { dunkel: DARKLEAF } })]],
      [1, 1, L ? .34 : .4, [fig("kiefer", 20, 40, 220, .08, { dye: { dunkel: DARKLEAF } }), fig("kiefer", -46, 4, 160, -.1, { dye: { dunkel: LEAF } })]],
    ], after: (S) => snow(S, .5) },
  // Februar: Buschsänger in der blühenden Pflaume, letzter Schnee
  { sky: ["#51405a", "#a8737c", "#c99a98"],
    far(S, L) { sun(S, L ? .13 : .2, L ? .2 : .15, .085, "#efdcc0", .5); hill(S, .92, .05, "#7c5566", 11, .7); },
    near: (L, { twig, fig, flowers }) => [
      [1, 1, L ? .36 : .42, [
        twig([[30, -20], [6, 60], [-40, 104], [-96, 122], [-160, 168]], 24), twig([[-36, 102], [-58, 168], [-46, 226]], 12), twig([[2, 66], [18, 150], [-4, 214]], 13), twig([[-92, 122], [-136, 104], [-184, 112]], 8), twig([[-128, 144], [-140, 196]], 6), twig([[-52, 150], [-88, 186]], 6),
        ...flowers("pflaume", [[-46, 232, 34], [-92, 190, 40], [-62, 176, 46], [-142, 202, 34], [-166, 172, 44], [-188, 112, 40], [-140, 100, 46], [-112, 138, 40], [-8, 218, 44], [14, 176, 54], [-16, 122, 58], [-34, 76, 50], [-76, 104, 52], [4, 40, 56], [-26, 196, 28], [-108, 164, 28], [-62, 218, 26]]), fig("grasmuecke", -92, 152, 92)]],
      [0, UNDER, L ? .34 : .36, [twig([[-10, -40], [44, -26], [96, -52], [150, -44]], 14), twig([[60, -34], [84, -78], [120, -96]], 8), twig([[30, -28], [40, -74]], 6),
        ...flowers("pflaume", [[154, -46, 40], [124, -98, 38], [92, -80, 46], [104, -46, 50], [62, -38, 44], [42, -80, 42], [22, -30, 52], [132, -30, 30], [74, -98, 26]])]],
    ], after: (S) => snow(S, .25) },
  // März: Festvorhang unter Kirschblüten
  { sky: ["#8c5a72", "#d3a3a0", "#e6c4b8"],
    far(S) { hill(S, .84, .07, "#a56b7c", 21, .6); },
    near: (L, { twig, form, flowers }) => {
      // Stoffbahnen von Pfosten zu Pfosten: oben hängt jede durch, darunter Falten; das Wappen ist eine Kirschblüte
      const n = L ? [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5] : [-2, -1, 0, 1, 2], b = 88;
      const swag = (x, top, sag, low) => [[-b, top], [-b * .5, top - sag * .75], [0, top - sag], [b * .5, top - sag * .75], [b, top], [b, low], [b * .5, low - sag * .75], [0, low - sag], [-b * .5, low - sag * .75], [-b, low]].map(([u, v]) => [x + u, v]);
      const bay = (x) => [
        form(swag(x, 76, 16, -60), "#a8362b", [-.8, -.42, .06, .5, .84].map((u) => [[[x + u * b, 34 - 12 * (1 - u * u)], [x + u * b * .97 + 3, 0], [x + u * b * .94, -30]], 2.2]), { smooth: false, w: 2.2 }),
        form(swag(x, 100, 16, 38), "#5d4c96", [-.72, -.2, .34, .78].map((u) => [[[x + u * b, 92 - 14 * (1 - u * u)], [x + u * b + 2, 66], [x + u * b - 1, 46 - 10 * (1 - u * u)]], 2]), { smooth: false, w: 2.2 }),
        form(swag(x, 46, 16, 36), "#efe4cc", [], { smooth: false, w: 1.8 }),
        ...flowers("kirsche", [[x, 62, 40, 0]], { dye: { rosa: "#efe4cc", rot: "#5d4c96" } }),
        form(swag(x, 108, 16, 99), "#2b2832", [], { smooth: false, w: 1.6 }),
        ...[-.75, -.38, 0, .38, .75].map((u) => { const q = x + u * b, y = 103 - 14 * (1 - u * u); return form([[q - 6, y + 8], [q + 6, y + 8], [q + 6, y - 11], [q - 6, y - 11]], "#d9a660", [], { smooth: false, w: 1.6 }); })];
      const pole = (x) => twig([[x, -30], [x, 128]], 10, "#7a4b34", 0);
      const bunch = [[8, -30, 58], [44, -56, 56], [84, -40, 60], [122, -70, 52], [70, -88, 50], [108, -104, 44], [30, -92, 46], [152, -92, 40], [150, -46, 44], [48, -120, 36], [2, -76, 50], [184, -76, 32], [126, -26, 46], [88, -128, 30], [10, -118, 34], [178, -110, 26]];
      const tree = (o) => [twig([[-20, 20], [30, -40], [92, -64], [170, -84]], 15), twig([[20, -30], [26, -84], [44, -126]], 8), twig([[78, -58], [104, -102]], 7), ...flowers("kirsche", bunch, o)];
      return [
        [.5, L ? 1.05 : 1.04, L ? .36 : .34, [...n.flatMap((i) => bay(i * 176)), ...[...n, n.at(-1) + 1].map((i) => pole(i * 176 - 88))]],
        [0, UNDER, L ? .4 : .42, tree()], [1, UNDER, L ? .3 : .34, tree(), { flip: true }],
      ];
    }, after: (S) => petals(S, "#f0cfcb", .3) },
  // April: Kuckuck vor dem Mond, Glyzinien am Spalier
  { sky: ["#35305c", "#84719c", "#a797b5"],
    far(S, L) { hill(S, .93, .05, "#4d4674", 31, .7); },
    near: (L, { twig, fig, leaf }) => {
      const xs = L ? [.01, .045, .085, .125, .875, .915, .955, .99] : [.03, .16, .29, .74, .86, .98];
      return [
        ...xs.map((x, i) => [x, 0, L ? .36 : .4, [fig("glyzinie", 0, -[104, 70, 84, 42, 40, 80, 62, 100][L ? i : [0, 2, 3, 4, 6, 7][i]], [178, 144, 156, 108, 104, 152, 134, 174][L ? i : [0, 2, 3, 4, 6, 7][i]], (i % 3 - 1) * .06, { dye: { lila: ["#a591d2", "#b9a8de", "#8f7bc4"][i % 3] } }), ...[-1.9, 1.7, 2.7, -2.7].map((a, k) => leaf(k % 2 ? 6 : -6, -10 - k * 4, 46, a, .27, k % 2 ? LEAF : "#5f8a55"))]]),
        [0, 0, L ? .36 : .42, [twig([[-30, -6], [50, -14], [140, -8], [L ? 190 : 120, -12]], 12)]], [1, 0, L ? .36 : .42, [twig([[-30, -6], [50, -14], [140, -8], [L ? 180 : 110, -12]], 12)], { flip: true }],
        [L ? .905 : .8, 1, L ? .36 : .42, [fig("kuckuckmond", 0, 78, 150)]]];
    } },
  // Mai: Iris am Zickzacksteg
  { sky: ["#27545c", "#7fa39a", "#a9c0ae"],
    far(S) { water(S, .74, "#dfe8d8"); },
    near: (L, { fig, blade, twig, plank, post }) => {
      const clump = (k) => [...[[-86, 96, -18], [-62, 150, -16], [-40, 122, -4], [-16, 176, -10], [8, 140, 6], [30, 184, 10], [52, 132, 8], [72, 156, 18], [94, 100, 18]].map(([x, h, l], i) => blade(x * k, h, l, 14, i % 2 ? LEAF : DARKLEAF)),
        twig([[-44, -40], [-48, 60], [-52, 132]], 6, LEAF, 0), twig([[14, -40], [12, 90], [8, 170]], 6, LEAF, 0), twig([[62, -40], [62, 60], [68, 118]], 6, LEAF, 0), fig("iris", -52, 138, 84, -.06), fig("iris", 70, 122, 78, .1), fig("iris", 8, 178, 86)];
      return [
        [1, 1, L ? .36 : .4, [post(-150, 44, 13, 160), post(-30, 60, 13, 160), plank(-210, 34, 60, 66, 28)]],
        [L ? .03 : .06, 1, L ? .4 : .42, clump(1)], [L ? .98 : .97, 1, L ? .34 : .36, clump(.9), { flip: true }],
      ];
    } },
  // Juni: Pfingstrosen und Schmetterlinge
  { sky: ["#264a40", "#6f9170", "#93ab80"],
    far(S) { hill(S, .9, .06, "#3f6a4e", 51, .6); },
    near: (L, { fig, leaf, twig }) => {
      const bush = [twig([[0, -30], [-30, 70]], 9, DARKLEAF, 0), twig([[20, -30], [80, 60]], 9, DARKLEAF, 0),
        ...[[-60, 60, 78, -1.4], [-50, 100, 70, -.7], [-14, 120, 72, .1], [92, 80, 74, 1.4], [84, 116, 66, .8], [36, 124, 66, -.3], [-60, 20, 80, -1.9], [106, 24, 80, 1.8], [30, 60, 70, .5], [128, 60, 70, .9], [-90, 34, 66, -.9]].map(([x, y, l, a], i) => leaf(x, y, l, a, .36, i % 2 ? "#5f8a55" : "#335a43")),
        fig("pfingstrose", -42, 84, 120, -.1, { dye: { rot: "#c0453f" } }), fig("pfingstrose", 78, 104, 112, .12, { dye: { rot: "#d9878a" } }), fig("pfingstrose", 20, 22, 124, 0, { dye: { rot: "#b5372a" } }), fig("pfingstrose", 134, 14, 104, .3, { dye: { rot: "#c0453f" } })];
      return [[0, 1, L ? .38 : .42, bush],
        [L ? .15 : .42, L ? .8 : .84, L ? .4 : .42, [fig("falter1", 0, 0, 84, .25)]], [L ? .9 : .84, L ? .2 : .18, L ? .42 : .42, [fig("falter1", 0, 0, 76, -.25, { flip: true })]]];
    } },
  // Juli: Eber im blühenden Buschklee
  { sky: ["#3e5a3a", "#b0ac67", "#c9c083"],
    far(S, L) { sun(S, L ? .11 : .84, L ? .17 : .15, .085, "#e8c778", .55); hill(S, .84, .07, "#6d8348", 61, .6); hill(S, .93, .05, "#4e6c3e", 64, .8); },
    near: (L, { fig }) => {
      const klee = (list) => list.map(([x, y, s, a], i) => fig("klee", x, y, s, a, { flip: i % 2 > 0, dye: { rot: i % 3 ? "#c4503d" : "#d0705c" } }));
      return [
        [0, 1, L ? .38 : .44, klee([[-30, 96, 220, -.12], [36, 82, 200, .1], [90, 58, 170, .26], [-10, 40, 170, .02]])],
        [1, 1, L ? .38 : .42, klee([[14, 112, 220, .1], [-34, 84, 180, -.1]])],
        [L ? .88 : .76, 1, L ? .38 : .42, [fig("eber", 0, 62, 160, -.04)]],
        [1, 1.02, L ? .34 : .36, klee([[-14, 26, 110, .1], [-60, 14, 90, -.12]])],
      ];
    } },
  // August: Vollmond und Wildgänse über dem Grashügel
  { sky: ["#5e1f25", "#b14a33", "#c86a42"],
    far(S, L) { sun(S, L ? .89 : .82, L ? .2 : .16, .13, "#f1e3bd", 1); hill(S, L ? .9 : .92, .05, "#2c2636", 71, 1, L ? -.12 : -.1); },
    near: (L, { fig, susuki }) => [
      ...(L ? [[-.01, 176, 1], [.02, 132, 1], [.05, 150, 1], [.085, 88, 1], [.92, 84, -1], [.952, 130, -1], [.982, 108, -1], [1.01, 168, -1]]
        : [[-.01, 172, 1], [.07, 124, 1], [.17, 84, 1], [.84, 80, -1], [.93, 126, -1], [1.01, 170, -1]]).map(([x, h, d]) => [x, 1, L ? .34 : .38, susuki(h, d)]),
      [L ? .11 : .24, L ? .16 : .13, L ? .34 : .36, [fig("gans1", 0, 0, 100, .06), fig("gans2", 86, 34, 86, -.04), fig("gans1", -80, 40, 76, .02)]],
    ] },
  // September: Chrysanthemen und Sakeschale
  { sky: ["#6b4a24", "#c1923f", "#d3ad62"],
    far(S) { hill(S, .92, .05, "#8f6a2f", 81, .6); },
    near: (L, { fig, lobed, twig }) => {
      const kiku = [...[[-60, 40], [-26, 118], [40, 150], [96, 84]].map(([x, y]) => twig([[x * .4, -40], [x * .8, y * .5], [x, y]], 8, DARKLEAF, 0)),
        ...[[-70, 40, 70, -1.4], [-34, 70, 70, .9], [30, 90, 72, -1], [46, 110, 64, 1.2], [104, 50, 66, 1.6], [-60, 4, 80, -1.1], [100, 6, 78, 1.1], [16, 20, 80, .2]].map(([x, y, l, a], i) => lobed(x, y, l, a, .8, i % 2 ? "#5f8a55" : "#335a43", 5, .6)),
        fig("kiku", -66, 66, 116, .1), fig("kiku", -14, 136, 100, -.3, { dye: { gelb: "#efe0c0", rot: "#d0705c" } }), fig("kiku", 102, 96, 104, .5, { dye: { gelb: "#efe0c0", rot: DYE.gelb } }), fig("kiku", 48, 166, 92, .2), fig("kiku", 30, 52, 124, -.1, { dye: { gelb: "#cd7332", rot: DYE.gelb } })];
      return [[0, 1, L ? .38 : .42, kiku], [L ? .905 : .8, 1, L ? .36 : .4, [fig("schale", 0, 68, 146)]]];
    }, after: (S) => petals(S, "#efe0c0", .2) },
  // Oktober: Hirsch unter dem Ahorn
  { sky: ["#5a2a22", "#c0763a", "#d49a58"],
    far(S) { hill(S, .84, .07, "#9a4f2c", 91, .6); hill(S, .93, .05, "#6a3524", 94, .8); },
    near: (L, { fig, twig }) => {
      const maples = (list) => list.map(([x, y, s, f]) => fig("ahorn", x, y, s, x * .13 + y, { dye: { gelb: ["#b5372a", "#e0b557", "#cd7332", "#8f2f26"][f] } }));
      const tree = [twig([[-30, 30], [30, -34], [96, -50], [178, -44]], 16), twig([[24, -30], [36, -84], [70, -118]], 9), twig([[90, -50], [124, -88]], 7),
        ...maples([[6, -22, 66, 0], [40, -58, 62, 1], [80, -34, 64, 2], [118, -58, 58, 0], [150, -28, 56, 3], [184, -50, 52, 1], [70, -92, 56, 0], [30, -100, 58, 2], [104, -98, 46, 3], [-2, -72, 58, 3], [80, -132, 40, 1], [140, -92, 40, 2], [52, -14, 48, 3], [8, -128, 38, 0], [208, -24, 36, 0]])];
      return [[0, UNDER, L ? .4 : .42, tree], [1, UNDER, L ? .3 : .34, tree, { flip: true }], [L ? .93 : .84, 1, L ? .4 : .44, [fig("hirsch", 0, 66, 170)]],
        [0, 1, L ? .36 : .4, maples([[12, 14, 52, 0], [54, 4, 44, 1], [92, 14, 36, 2], [128, 2, 40, 3]])]];
    } },
  // November: der Dichter im Regen unter der Weide
  { sky: ["#2f3d44", "#7b8c8a", "#9aa6a0"],
    far(S) { hill(S, .9, .06, "#54666a", 101, .6); rain(S); },
    near: (L, { fig, twig, willow }) => {
      const strand = (x, l, lean) => willow([[x, 10], [x + lean, -l * .35], [x + lean * 1.4, -l * .7], [x + lean * 1.2, -l]], Math.round(l / 9));
      const xs = [-8, 18, 44, 72, 102, 134], xs2 = [0, 28, 58];
      return [[0, 0, L ? .4 : .42, [twig([[-30, -300], [-12, -120], [-4, 20]], 34, "#4e3b33", 0), ...xs.map((x, i) => strand(x, [250, 190, 220, 140, 170, 90][i], 8 + i * 2))]],
        [1, 0, L ? .36 : .38, xs2.map((x, i) => strand(x, [150, 100, 70][i], 8 + i * 2)), { flip: true }],
        [L ? .92 : .83, 1, L ? .4 : .44, [fig("dichter", 0, 78, 176)]], [L ? .82 : .52, 1, L ? .36 : .4, [fig("frosch", 0, 24, 62, -.2)]]];
    } },
  // Dezember: Phönix über der Paulownie
  { sky: ["#2e2748", "#7a6592", "#a08aa6"],
    far(S, L) { sun(S, L ? .93 : .86, L ? .13 : .12, .1, "#e3c070", .7); },
    near: (L, { fig, twig, lobed, phoenix }) => {
      const kiri = [twig([[0, -40], [0, 96]], 9, DARKLEAF, 0), twig([[-10, -40], [-70, 60]], 9, DARKLEAF, 0), twig([[10, -40], [76, 60]], 9, DARKLEAF, 0),
        fig("paulownie", -84, 100, 118, -.35, { dye: { lila: "#9a86cc" } }), fig("paulownie", 90, 96, 112, .5, { dye: { lila: "#9a86cc" } }), fig("paulownie", 4, 132, 128, .06, { dye: { lila: "#b09ddb" } }),
        lobed(-26, -30, 128, -.95, .95, "#335a43", 5, .74), lobed(28, -30, 128, .95, .95, "#335a43", 5, .74), lobed(0, -44, 138, 0, .85, "#5f8a55", 5, .76)];
      return [[L ? .02 : .05, 1, L ? .38 : .42, kiri], [1, 1, L ? .32 : .34, kiri, { flip: true }], [L ? .91 : .8, L ? .17 : .15, L ? .3 : .34, phoenix(0, 0, 1.15, -.12)]];
    } },
];
// ---------- was die zwölf Blätter gemeinsam haben ----------
function sun(S, x, y, r, color, glow = .35) {
  const q = r * S.min, p = disk(x * S.W, y * S.H, q, q, .004);
  S.print(color, { opacity: .94, texture: S.woodgrain({ dense: 2.4, wild: 14 }), force: .22, gaps: .03, glow }, (c) => area(c, p));
}
// Hügelkette; at: Höhe ihrer Linie, up: wie hoch die Wellen gehen, tilt: zur Seite hin abfallend
function hill(S, at, up, color, seed, opacity = 1, tilt = 0) {
  const { W, H, min } = S, p = [[-20, H + 20]];
  for (let x = -20; x <= W + 20; x += 8) p.push([x, H * at + H * up * (.9 * wobble(x / min * 1.3, seed) + .12 * wobble(x / min * 7, seed + 1)) + tilt * H * (x / W - .5) ** 2]);
  p.push([W + 20, H + 20]);
  S.print(color, { opacity, texture: S.woodgrain({ dense: 2.8, wild: 18 }), force: .3, gaps: .03 }, (c) => area(c, p));
}
// Dunstbänder: übereinanderliegende Streifen mit runden Enden (suyari-gasumi)
function kasumi(S, color, seed) {
  const { W, H, landscape, min } = S, r = dice(seed), t = min * .034;
  S.print(color, { opacity: .24, texture: S.woodgrain({ dense: 3, wild: 10 }), force: .35, gaps: .05, edge: .1 }, (c) => {
    for (const [y, side] of landscape ? [[.2, -1], [.44, 1], [.64, -1]] : [[.15, 1], [.37, -1], [.6, 1], [.77, -1]]) {
      const rows = 3 + (r() * 2 | 0);
      for (let i = 0; i < rows; i++) {
        const l = W * mix(.22, .62, r()) * (i % 2 ? 1 : .75), x = side < 0 ? -40 : W - l + 40;
        c.beginPath(); c.roundRect(x, H * y + i * t * .96, l, t, t / 2); c.fill();
        if (r() < .5) { const d = W * mix(.08, .16, r()), g = side < 0 ? l + W * .03 : W - l - d + 10; c.beginPath(); c.roundRect(g, H * y + i * t * .96 + t * .2, d, t * .6, t * .3); c.fill(); }
      }
    }
  });
}
const scatter = (S, n, draw) => { for (let i = S.W * S.H / 9000 * n; i > 0; i--) draw(R() * S.W, R() * S.H); };
const snow = (S, n = 1) => S.print("#f4efe3", { opacity: .9, edge: 0, gaps: .05, glow: .4 }, (c) => scatter(S, n, (x, y) => shape(c, disk(x, y, between(1.1, 3.4), undefined, .2))));
const petals = (S, color, n = .6) => S.print(color, { opacity: .85, edge: .1, gaps: .05, glow: .2 }, (c) => scatter(S, n, (x, y) => shape(c, place([[0, -5], [3.4, -1], [2.2, 4], [0, 2.8], [-2.2, 4], [-3.4, -1]], x, y, between(.7, 1.25), R() * TAU))));
const rain = (S) => S.print("#c5cfca", { opacity: .3, edge: 0, gaps: .15 }, (c) => scatter(S, 1.3, (x, y) => { const l = between(26, 80); line(c, [[x, y], [x - l * .2, y + l]], between(.9, 1.6), { smooth: false }); }));
function water(S, from, color) {
  const { W, H } = S;
  S.print("#2f6a70", { opacity: .7, hard: false, gaps: .04, texture: S.woodgrain({ dense: 2.2, wild: 8 }), force: .4, multiply: true }, (c) => S.gradient(c, 0, H * (from - .06), 0, H, [[0, 0], [.2, .7], [1, .95]]));
  S.print(color, { opacity: .5, edge: 0, gaps: .12, glow: .1 }, (c) => {
    for (let y = H * from; y < H; y += H * .035) for (let n = Math.ceil(W / 300); n > 0; n--) { const x = R() * W, l = between(40, 170), yy = y + between(-6, 6); line(c, Array.from({ length: 7 }, (_, i) => [x + l * i / 6, yy + 2.2 * Math.sin(i * 1.7 + x)]), between(1.2, 2.4), { lead: .3, trail: .5 }); }
  });
}
const SMALL = (L) => (L ? .44 : .54); // Pflanzen und Tiere sind nur ein Akzent
CALENDAR.forEach(({ sky, far, near, after }, i) => {
  SCENES[`jahreslauf-${i + 1}`] = (S) => {
    const { W, H, landscape: L, min, k } = S;
    S.paper(sky[1], { grain: .07, flecks: .4 });
    S.print(sky[0], { opacity: .96, hard: false, texture: S.woodgrain({ dense: 2.6, wild: 24, knots: [[W * .2, H * .2, 170, 24, 40], [W * .85, H * .6, 130, 18, -30]] }), force: .34, gaps: .03 }, (c) => S.gradient(c, 0, 0, 0, H, [[0, 1], [.25, .85], [.62, .22], [1, 0]]));
    far?.(S, L);
    kasumi(S, sky[2], 40 + i);
    const groups = near(L, PARTS).map(([x, y, s, parts, more], j) => ({ x: x * W, y: y * H, s: s * SMALL(L) * min / 100, parts, seed: i * 20 + j + 1, ...more }));
    const bold = clamp((1.6 - min / 100 * .36 * SMALL(L) * k) / 1.2) * .3;
    S.print("#120f1c", { opacity: .32, hard: false, gaps: 0, v: [3, 5] }, motifs(S, groups, { bold, flat: true }));
    S.print(null, { clean: true, glow: .22, gaps: 0, texture: S.woodgrain({ dense: 3.2 }), force: .16 }, motifs(S, groups, { bold }));
    after?.(S, L);
  };
});
// Neonwand: Leuchtreklame an einer gekachelten Hauswand, passend zum Kartendesign „Neon“. Die Röhren sind dessen Figuren (backgrounds/neonwand.json,
// gemacht von tools/neonwand/). Ihr Licht wird wirklich gerechnet: Es fällt auf die Kacheln, die Fugen bleiben dunkel
const NEON = { rot: "#ff2b2b", pink: "#ff4fa3", orange: "#ff7a1f", gelb: "#ffc53d", gruen: "#2bff88", tuerkis: "#2be8e0", blau: "#3f7dff", weiss: "#ffe9d2" };
SCENES.neonwand = (S) => {
  const { W, H, k, w, h, landscape, min } = S, tubes = {}, caps = [], cables = [], bulbs = [];
  const add = (color, r, p) => (tubes[`${color} ${r}`] ||= []).push(p);
  const tube = (p, color, r, free = 3) => { add(color, r, p); if (free & 1) caps.push([...p[0], r]); if (free & 2) caps.push([...p.at(-1), r]); };
  // Figur aus dem Kartendesign: Mitte x, y, längere Seite size, r halbe Dicke der Röhre
  const figure = (name, x, y, size, color, r, { turn = 0, flip = false } = {}) => {
    const [a, b, all] = DRAWING[name], s = size / Math.max(a, b);
    for (const [free, x0, y0, ...d] of all) {
      const p = [[x0, y0]];
      for (let i = 0; i < d.length; i += 2) p.push([p.at(-1)[0] + d[i], p.at(-1)[1] + d[i + 1]]);
      let l = 0;
      for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      tube(curve(place(p.map(([u, v]) => [(u - a / 2) * (flip ? -1 : 1), v - b / 2]), x, y, s, turn), false, 3), color, r, l < 75 ? 0 : free); // kurze Stücke bekämen sonst mehr Kappe als Glas
    }
  };
  const arc = (x, y, r, from, to) => Array.from({ length: 73 }, (_, i) => { const a = (from + (to - from) * i / 72) * TAU / 360; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
  const cable = (...p) => cables.push(curve(p, false, 6));
  // Schild mit runden Ecken aus einer einzigen Röhre, unten offen
  const frame = (x, y, a, b, color, r) => {
    const q = Math.min(a, b) * .2, o = a * .12;
    tube([[x + o, y + b / 2], ...[[1, 1, 90], [1, -1, 0], [-1, -1, -90], [-1, 1, -180]].flatMap(([u, v, t]) => arc(x + u * (a / 2 - q), y + v * (b / 2 - q), q, t, t - 90)), [x - o, y + b / 2]], color, r);
  };
  // hanafuda, untereinander geschrieben
  const sign = (x, y, b, r) => {
    frame(x, y, b, b * 1.86, "rot", r * 1.15);
    const u = b * .64, v = b * 1.07, n = 6, m = 10; // Lauflicht wie auf den Lichtern des Kartendesigns
    for (let i = 0; i <= n; i++) for (const t of [-1, 1]) bulbs.push([x - u + 2 * u * i / n, y + t * v, r]);
    for (let i = 1; i < m; i++) for (const t of [-1, 1]) bulbs.push([x + t * u, y - v + 2 * v * i / m, r]);
    figure("hana", x, y - b * .41, b * .64, "gelb", r); figure("fuda", x, y + b * .42, b * .64, "gelb", r);
  };
  const moon = (x, y, m, r) => {
    tube(arc(x, y, m, 0, 360), "weiss", r * 1.25, 0);
    [["blau", 1], ["tuerkis", .72], ["blau", .42]].forEach(([color, l], i) => tube(arc(x, y + m * (3.4 + i * .06), m * (2.55 - i * .2), 270 - 27 * l, 270 + 27 * l), color, r));
    figure("gras", x - m * .36, y + m * .45, m * 1.25, "gruen", r * .9);
  };
  if (landscape) {
    const m = Math.min(H, W * .62), r = clamp(m * .0042, 1.7, 4), x = W * .125, y = H * .43;
    tube(arc(x + m * .075, y - m * .13, m * .205, 0, 360), "rot", r * 1.3, 0);
    figure("kranich", x, y + m * .06, m * .62, "weiss", r * 1.05);
    figure("kiefer", x + m * .16, y + m * .44, m * .2, "gruen", r * .9); figure("kiefer", x - m * .12, y + m * .485, m * .12, "gruen", r * .75);
    figure("kirsche", W * .345, H * .13, m * .17, "pink", r * .9); figure("kirsche", W * .425, H * .165, m * .1, "pink", r * .7, { turn: .5 }); figure("kirsche", W * .375, H * .29, m * .12, "pink", r * .75, { turn: 1.1 });
    figure("schwalbe", W * .68, H * .15, m * .24, "tuerkis", r * .8, { flip: true });
    sign(W * .915, H * .255, m * .155, r);
    moon(W * .865, H * .72, m * .15, r);
    figure("ahorn", W * .375, H * .87, m * .17, "orange", r * .9, { turn: .3 }); figure("ahorn", W * .46, H * .93, m * .1, "gelb", r * .7, { turn: -.5 });
    figure("iris", W * .635, H * .89, m * .2, "blau", r * .85);
    cable([-10, H * .05], [x - m * .09, H * .025], [x + m * .05, H * .03], [x + m * .075, y - m * .335]);
    cable([W * .28, -10], [W * .29, H * .03], [W * .33, H * .05]); cable([W * .34, H * .215], [W * .335, H * .27], [W * .35, H * .285]);
    cable([W * .915, -10], [W * .915, H * .08]); cable([W * .93, H * .435], [W * .945, H * .5], [W * .915, H * .54], [W * .89, H * .575]); cable([W * .7, H * .06], [W * .75, H * .035], [W * .78, -10]);
  } else {
    const m = Math.min(W, H * .62), r = clamp(m * .0056, 1.7, 4), x = W * .7, y = H * .27;
    tube(arc(x + m * .03, y - m * .13, m * .2, 0, 360), "rot", r * 1.3, 0);
    figure("kranich", x, y + m * .06, m * .62, "weiss", r * 1.05, { flip: true });
    figure("kiefer", W * .45, y + m * .27, m * .17, "gruen", r * .85);
    sign(W * .17, H * .17, m * .21, r);
    figure("kirsche", W * .16, H * .43, m * .2, "pink", r * .85); figure("kirsche", W * .33, H * .5, m * .12, "pink", r * .7, { turn: .6 });
    figure("iris", W * .82, H * .55, m * .25, "blau", r * .8);
    moon(W * .27, H * .74, m * .19, r);
    figure("ahorn", W * .8, H * .73, m * .22, "orange", r * .85, { turn: .3 }); figure("ahorn", W * .62, H * .8, m * .12, "gelb", r * .7, { turn: -.5 });
    figure("schwalbe", W * .78, H * .915, m * .28, "tuerkis", r * .8);
    cable([W * .17, -10], [W * .17, H * .075]); cable([W * .66, -10], [W * .68, H * .04], [W * .72, y - m * .34]);
    cable([W * .1, H * .27], [W * .07, H * .33], [W * .14, H * .385]);
  }
  for (const [x, y, r] of bulbs) tube([[x, y], [x + .1, y]], "gelb", r * 1.25, 0);
  const all = Object.entries(tubes).map(([key, list]) => { const [name, r] = key.split(" "); return { color: NEON[name], r: +r, list }; });
  const stroke = (c, list, width) => { c.lineWidth = width; c.beginPath(); for (const p of list) p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
  // Licht: jede Röhre leuchtet weit und schwach, nah und stark. Grob gerechnet, dazwischen gemittelt
  const cell = 3, gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2, g = new OffscreenCanvas(gw, gh).getContext("2d", { willReadFrequently: true });
  g.fillRect(0, 0, gw, gh);
  g.scale(1 / cell, 1 / cell); g.lineCap = g.lineJoin = "round"; g.globalCompositeOperation = "lighter";
  for (const { color, r, list } of all) { g.strokeStyle = color; stroke(g, list, r * 2); }
  const source = g.getImageData(0, 0, gw, gh).data, light = [0, 1, 2].map(() => new Float32Array(gw * gh)), base = all[0].r;
  for (let ch = 0; ch < 3; ch++) for (const [reach, power] of [[2.4, 1.1], [7.4, 1.5], [26, 2.3]]) {
    let a = Float32Array.from({ length: gw * gh }, (_, i) => source[i * 4 + ch] / 255), b = new Float32Array(gw * gh);
    const q = Math.max(1, Math.round(reach * base / 1.25 / cell));
    for (let pass = 0; pass < 3; pass++) for (const [n, m, step, next] of [[gh, gw, 1, gw], [gw, gh, gw, 1]]) {
      for (let j = 0; j < n; j++) {
        const o = j * next;
        let sum = 0;
        for (let i = -q; i <= q; i++) if (i >= 0 && i < m) sum += a[o + i * step];
        for (let i = 0; i < m; i++) { b[o + i * step] = sum / (2 * q + 1); if (i + q + 1 < m) sum += a[o + (i + q + 1) * step]; if (i - q >= 0) sum -= a[o + (i - q) * step]; }
      }
      [a, b] = [b, a];
    }
    for (let i = 0; i < a.length; i++) light[ch][i] += a[i] * power;
  }
  // Kacheln, schmal und hochkant, jede etwas anders gebrannt
  const shade = S.blur(S.block((c) => { c.lineCap = "round"; for (const { r, list } of all) stroke(c, list, r * 2); stroke(c, cables, base * 1.1); }, [base * 1.5, base * 2.1]), Math.max(1, Math.round(base * .8 * k)), 0, h - 1);
  const tw = clamp(min * (landscape ? .041 : .063), 21, 34), th = tw * 2.62, d = S.image.data, seed = 31;
  const stain = S.field((x, y) => .16 * wobble2(x / 90, y / 70, 3) + .1 * wobble2(x / 30, y / 120, 8), 10), lean = S.field((x, y) => .7 * wobble2(x / 110, y / 90, 21), 12);
  for (let y = 0, o = 0; y < h; y++) {
    const cy = y / k, ly = cy / cell, j0 = Math.floor(ly), fy = ly - j0;
    for (let x = 0; x < w; x++, o++) {
      const cx = x / k, u = cx + lean[o], v = cy + lean[o] * .6, i = Math.floor(u / tw), j = Math.floor(v / th), n = hash(i * 131 + j * 7 + seed);
      // jede Kachel sitzt eine Spur anders
      const fx = u - i * tw - (hash(i * 17 + j * 91) - .5) * .8, fz = v - j * th - (hash(i * 53 + j * 29) - .5) * 1.1, edge = Math.min(fx, tw - fx, fz, th - fz);
      const joint = clamp((edge - .55) / 1), bevel = .32 * clamp(1 - Math.min(fx, fz) / 3) - .24 * clamp(1 - Math.min(tw - fx, th - fz) / 3);
      const speck = FINE[((y / k * 1.3 | 0) & MASK) * TILE + ((cx * 1.3 | 0) & MASK)] / 255 - .5, streak = MEDIUM[((cy * .05 | 0) & MASK) * TILE + ((cx * .9 | 0) & MASK)] / 255 - .5;
      const tone = clamp((.7 + .4 * n + bevel + stain[o] + .1 * speck + .13 * streak) * joint + .2 * (1 - joint), .05, 1.6), gloss = ((.5 + .5 * Math.cos((fx / tw - .3) * 5)) * (1 - fz / th * .6) * joint) ** 2;
      const lx = cx / cell, i0 = Math.floor(lx), f = lx - i0, z = j0 * gw + i0, s = 1 - .5 * shade[o] / 255, height = 1.2 - .4 * y / h;
      let most = 0;
      for (let ch = 0; ch < 3; ch++) {
        const L = light[ch], p = (L[z] * (1 - f) + L[z + 1] * f) * (1 - fy) + (L[z + gw] * (1 - f) + L[z + gw + 1] * f) * fy, dark = (ch === 2 ? .125 : ch ? .08 : .078) * height;
        const lit = tone * p * .62 * s + gloss * p * .16, q = tone * dark * s + lit;
        d[o * 4 + ch] = 255 * (1 - Math.exp(-q * 1.25)) / .7135;
        most = Math.max(most, lit / (q + .02));
      }
      d[o * 4 + 3] = 255;
      if (S.glow) S.glow[o] = 235 * most ** 1.5;
    }
  }
  S.print("#0d0d13", { clean: true, gaps: 0 }, (c) => stroke(c, cables, base * 1.1));
  // Glas: außen die Farbe, innen fast weiß, rundherum ein Schein
  S.print(null, { clean: true, gaps: 0, glow: .9 }, (c) => { for (const { color, r, list } of all) { c.strokeStyle = color; c.globalAlpha = .085; for (const o of [9, 6.6, 4.8, 3.4, 2.4]) stroke(c, list, 2 * r * (1 + o * .32)); } });
  S.print(null, { clean: true, gaps: 0, glow: 1 }, (c) => {
    c.globalAlpha = 1;
    for (const { color, r, list } of all) {
      const rgb = hex(color), tint = (t) => `rgb(${rgb.map((v) => Math.round(mix(v, v * .22 + 205, t))).join(" ")})`;
      for (const [t, b] of [[0, 1], [.3, .74], [.62, .56], [.85, .38]]) { c.strokeStyle = tint(t); stroke(c, list, 2 * r * b); }
    }
  });
  S.print("#0a0a0f", { clean: true, gaps: 0 }, (c) => { for (const [x, y, r] of caps) area(c, disk(x, y, r * 1.28, r * 1.28, .02)); });
};

// Die große Welle vor Kanagawa nach Katsushika Hokusai (um 1831). Die Platten sind aus einem Abzug im Metropolitan Museum gezogen
// (backgrounds/hokusai.json, gemacht von tools/hokusai/): je Farbe ein Pfad. Himmel und Wolken kommen von hier, damit das Bild auch hoch passt
SCENES.hokusai = (S) => {
  const { W, H, k, landscape, min } = S, { w, h, ...plate } = DRAWING;
  const s = landscape ? W / w : Math.max(H * .64 / h, W / w), high = h * s, x0 = landscape ? 0 : clamp(W / 2 - .43 * w * s, W - w * s, 0);
  const y0 = landscape ? Math.max(H - high, H * .045 - high * .087) : H - high, at = (x, y) => [x0 + x * w * s, y0 + y * high]; // x, y: Anteile des Originals
  S.paper("#d9c8a1", { grain: .07, flecks: .5 });
  const sky = S.woodgrain({ dense: 2.3, wild: 18, knots: [[W * .8, H * .2, 190, 26, 40]] }), wood = S.woodgrain({ dense: 3, wild: 26, knots: [[W * .25, H * .7, 160, 24, 36]] });
  // Ocker über den Wolken; ihre Kante folgt dem Original: links ein Ballen, rechts der große, darunter alles hell
  const EDGE = [[-.02, .3], [.1, .24], [.107, .2], [.113, .178], [.135, .17], [.158, .172], [.172, .155], [.174, .133], [.195, .124], [.225, .128], [.25, .15], [.3, .19], [.42, .22], [.49, .245], [.53, .22], [.56, .196], [.567, .165], [.562, .13], [.583, .112], [.611, .123], [.64, .129], [.667, .118],
    [.684, .086], [.708, .077], [.734, .09], [.75, .124], [.777, .133], [.81, .142], [.821, .172], [.811, .203], [.78, .214], [.755, .209], [.738, .235], [.717, .25], [.714, .28], [.747, .307], [.786, .343], [.82, .325], [.86, .333], [.887, .349], [.93, .328], [.965, .336], [1.02, .33]];
  const BALE = [[-.5, .2], [-.52, -.05], [-.42, -.2], [-.3, -.16], [-.25, -.42], [-.12, -.5], [0, -.38], [.04, -.62], [.17, -.78], [.29, -.62], [.33, -.36], [.45, -.3], [.55, -.06], [.5, .16], [.36, .22], [.3, .12], [.2, .28], [.02, .24], [-.1, .34], [-.24, .18], [-.38, .3]];
  S.print("#b8894a", { multiply: true, hard: false, opacity: .56, texture: sky, force: .5, gaps: .05, rough: 1.6 }, (c) => {
    c.save();
    c.beginPath(); trace(c, [[-20, -20], ...curve(EDGE.map(([x, y]) => at(x, y))), [W + 20, -20]]); c.clip();
    S.gradient(c, 0, Math.min(0, y0), 0, y0 + high * .36, [[0, 1], [.5, .82], [1, .5]]);
    c.restore();
    c.globalCompositeOperation = "destination-out";
    if (y0 > H * .12) for (const [x, y, l, b, turn] of [[.2, .62, .5, .2, 1], [.93, .3, .42, .17, -1], [.55, .16, .24, .09, 1]]) shape(c, place(BALE, x * W, y * y0, l * W * turn, 0, b * W * .95));
  });
  S.print("#b98a7c", { multiply: true, hard: false, opacity: .3, texture: sky, force: .4, gaps: .05 }, (c) => S.gradient(c, 0, y0 + high * .1, 0, y0 + high * .75, [[0, 0], [.4, 1], [1, .4]]));
  S.print("#5b5e61", { hard: false, opacity: .93, texture: sky, force: .42, gaps: .04 }, (c) => S.gradient(c, 0, y0 + high * .42, 0, y0 + high * .74, [[0, 0], [.35, .28], [.7, .85], [1, 1]]));
  S.atNight(() => { // die Nacht ist ein Block Indigo mehr
    S.print("#39476f", { multiply: true, hard: false, opacity: .85, texture: sky, force: .25, gaps: .02 }, (c) => S.gradient(c, 0, 0, 0, y0 + high * .75, [[0, 1], [.6, .85], [1, .55]]));
    const [mx, my] = landscape ? at(.76, .27) : [W * .78, H * .2], r = min * .06;
    S.print("#f1ecd8", { gaps: 0, edge: 0, opacity: .85, glow: .8 }, (c) => { for (let i = 0; i < W * H / 5600; i++) { const x = R() * W, y = R() ** 1.3 * (y0 + high * .62), a = between(.5, 1.4); if (Math.hypot(x - mx, y - my) > r * 1.7) shape(c, disk(x, y, a, a, .2)); } });
    S.print("#d9d2b4", { hard: false, gaps: 0, opacity: .45, glow: .35 }, (c) => { const g = c.createRadialGradient(mx, my, r, mx, my, r * 4.6); g.addColorStop(0, "rgb(0 0 0 / .8)"); g.addColorStop(.4, "rgb(0 0 0 / .2)"); g.addColorStop(1, "rgb(0 0 0 / 0)"); c.fillStyle = g; c.fillRect(mx - r * 5, my - r * 5, r * 10, r * 10); });
    S.print("#efe6c4", { gaps: .04, opacity: 1.1, glow: .95 }, (c) => area(c, disk(mx, my, r, r, .01)));
  });
  const bold = clamp((1500 - w * s * k) / 900) * .9 / k / s; // klein gedruckt brauchen die Linien mehr Farbe
  const press = (name, color, o) => { const p = new Path2D(plate[name]); S.print(color, { clean: true, gaps: .035, texture: wood, force: .22, ...o }, (c) => { c.translate(x0, y0); c.scale(s, s); c.fill(p, "evenodd"); if (o?.bold && bold) { c.lineWidth = bold; c.stroke(p); } }); };
  press("schaum", "#ebdfc3", { gaps: .006, force: .1, glow: .3 });
  press("gischt", "#ebdfc3", { force: 0, glow: .3 });
  press("hell", "#9fbcbc", { glow: .12 });
  press("boot", "#cb9b5f"); press("rosa", "#c97f62"); press("haut", "#dfb795"); press("braun", "#7f786a");
  press("mittel", "#2b5d8a", { force: .34, glow: .1 });
  press("dunkel", "#182b4f", { force: .2, gaps: .025, bold: true });
};

// Wie hell ein Hintergrund in der Nacht ist, sonst 1
const BRIGHTNESS = { "marmor-weiss": .6, "tatami-beige": .72, "marmor-schwarz": 1.2, mondnacht: 1.1, bambus: 1.15, koiteich: 1.15, laternen: 1.05, steingarten: 1.1, goldrisse: 1.1, duell: 1.1, neonwand: 1.15, hokusai: 1.05 };

// ---------- Auftrag ----------
// id, night: welches Bild · W, H: Größe in CSS-Pixeln · k: Bildpunkte je CSS-Pixel · garden: wo die Steine liegen, s. layout() in js/backdrop.js.
// Antwort: { blob }, mit parts stattdessen Einzelteile. Steingarten: Sand, Rille, Lichtkante und Steine, zum Rechen · Mondnacht: der Himmel ohne
// Wolken und die Wolkenbänke { x, y, image }, für js/clouds.js
async function work({ id, night, W, H, k, garden, parts }) {
  if (DRAWN[id]) DRAWING = await (await fetch(new URL(`../backgrounds/${DRAWN[id]}.json${self.location.search}`, self.location.href))).json(); // samt ?v=
  const S = new Sheet(W, H, k, { night, garden });
  S.parts = parts;
  SCENES[id](S);
  if (!parts) {
    S.dusk(BRIGHTNESS[id]);
    S.c.putImageData(S.image, 0, 0);
    postMessage({ blob: await S.c.canvas.convertToBlob({ type: "image/jpeg", quality: .92 }) }); // WebP kann Safari nicht schreiben
    return;
  }
  if (S.clouds) {
    for (const part of [S, ...S.clouds]) part.dusk(BRIGHTNESS[id]);
    const sky = S.below ? await createImageBitmap(S.image, 0, 0, S.w, S.below) : null;
    const clouds = await Promise.all(S.clouds.map(async (p) => ({ x: p.ax / k, y: p.ay / k, image: await createImageBitmap(p.image) })));
    postMessage({ sky, clouds }, [sky, ...clouds.map((p) => p.image)].filter(Boolean));
    return;
  }
  const out = {};
  for (const [name, image] of Object.entries(S.parts)) {
    S.image = image;
    S.dusk(BRIGHTNESS[id]);
    out[name] = await createImageBitmap(image);
  }
  postMessage(out, Object.values(out));
}
// Ein Fehler soll beim Auftraggeber als solcher ankommen, auch aus dem Versprechen heraus
onmessage = ({ data }) => work(data).catch((e) => setTimeout(() => { throw e; }));
