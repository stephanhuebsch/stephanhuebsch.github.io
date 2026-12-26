// Veredelte Karten: malt Goldrand, Milchstraße und Kintsugi (Aussehen: js/foil-glsl.js) auf eine Leinwand über dem Kartenbild.
//
// Ein einziger, unsichtbarer WebGL-Bereich malt alle Karten nacheinander, das Ergebnis wird auf die Leinwand der Karte kopiert
// (Browser erlauben nur wenige WebGL-Bereiche). Neu gemalt wird eine Karte nur, wenn sie sich neigt, und je Bild nur so viel,
// wie BUDGET erlaubt; am längsten überholte zuerst. Bis eine Leinwand gemalt ist, sieht man darunter die schlichte Karte.
//
// Im animierten Design (js/alive.js) bewegt sich außerdem das Bild: in der Großansicht immer, auf dem Tisch reihum einige wenige
// Karten für ein paar Sekunden, s. choose(). Unveredelt haben sie die Veredelung „plain“; ihre Leinwand ist leer, solange sie ruhen
import { pose } from "./alive.js";
import { note } from "./log.js";
import { FRAGMENTS, VERTEX } from "./foil-glsl.js";

const RATIO = 1.63867;
const BUDGET = 700000; // Bildpunkte je Bild; eine Karte wird immer gemalt
const STEP = .012; // Neigung in Bogenmaß, ab der es sich zu malen lohnt
const SMALL = 400, BIG = 1000; // Breite des Kartenbilds am Tisch und in der Großansicht
const KEEP = { small: 56, big: 6, info: 120 }; // so viele bleiben im Speicher der Grafikkarte, s. clean()
const STUDY = 256; // Breite der Karte in study()
const AT_ONCE = 3, PACE = 30; // so viele kleine Karten bewegen sich gleichzeitig, und so viele ms liegen zwischen ihren Bildern
const EASE = 800; // ms, bis eine Bewegung voll da ist oder wieder ruht
const REST = [.10, -.08]; // So liegt eine Karte, die niemand neigt
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// Leinwand → { canvas, finish, look, w, h, lean, drawn }; im animierten Design dazu force: wie stark es sich gerade bewegt (0 bis
// 1), left: wie lange noch (ms), at: wann zuletzt gemalt
const states = new WeakMap();
const movers = new Set(); // Leinwände im animierten Design, die auf der Seite liegen
const waiting = new Set(), seeds = new Map(), looks = new Map(), infos = new Map();
let gl, board, frame = 0, living = null, view = [innerWidth, innerHeight], quality = 1, slow = 0;

export const canFoil = () => !!context();

// Übersetzt schon alle Shader, das dauert bis zu einer Sekunde. Für Ansichten, in denen man die Veredelung wählt
export function warmUp() {
  Object.keys(FRAGMENTS).filter((f) => f !== "plain").forEach(program);
}

// Leinwand für eine Karte. look: { id, card, src, big, edge, inset, dark, glow, painted }. Gleiche id heißt gleiches Bild, das
// teilen sich alle · card: ihre Karte · src, big: Bilddatei klein und groß; Schriftdecks haben keine, dann malt write() die
// Schrift ab · alive: animiertes Design · die übrigen wie bei DESIGNS in js/designs.js, edge ist dort rim
export function foil(finish, look) {
  const canvas = document.createElement("canvas");
  canvas.className = `foil foil-${finish}`;
  canvas.width = canvas.height = 1;
  states.set(canvas, { canvas, finish, look, w: 0, h: 0, lean: REST, drawn: null, force: 0, left: 0, at: 0 });
  program(finish); // fängt schon an zu übersetzen
  sizes.observe(canvas);
  return canvas;
}

// Neigung in Grad wie in rotateY und rotateX; x, y: Ort am Bildschirm in Pixeln, jeder sieht die Lampe etwas anders
export function lean(canvas, turnY, turnX, x = view[0] / 2, y = view[1] / 2) {
  const s = states.get(canvas), rad = Math.PI / 180 * 1.5;
  s.lean = [REST[0] + turnY * rad + (x / view[0] - .5) * .5, REST[1] - turnX * rad + (y / view[1] - .5) * .4];
  if (s.finish !== "plain" && (!s.drawn || off(s) > STEP)) request(s);
}

// Bei dieser Karte wandert das Licht langsam von selbst, und im animierten Design bewegt sie sich; null: bei keiner
export function enliven(canvas) {
  const next = canvas ? states.get(canvas) : null;
  if (living && living !== next && living.force) request(living); // kommt zur Ruhe
  living = next;
  if (living) wake();
}

// Fertig, sobald unter root alle Kartenbilder geladen und alle Leinwände gemalt sind, spätestens nach most Millisekunden
export function painted(root, most) {
  const next = () => new Promise(requestAnimationFrame);
  const open = () => [...root.querySelectorAll("canvas.foil")].some((c) => { const s = states.get(c); return s?.w && !s.drawn && !s.failed; });
  const all = async () => {
    await Promise.allSettled([...root.querySelectorAll("img")].map((img) => img.decode()));
    await next(); // erst danach kennt sizes die Größen
    do await next(); while (open() && !late);
  };
  let late = false;
  return Promise.race([all(), new Promise((done) => setTimeout(done, most)).then(() => { late = true; })]);
}

// cloneNode() kopiert Leinwände leer
export function copyFoils(from, to) {
  const copies = to.querySelectorAll("canvas.foil");
  from.querySelectorAll("canvas.foil").forEach((c, i) => { if (c.width > 1) copies[i].getContext("2d").drawImage(c, 0, 0); });
}

const off = (s) => Math.hypot(s.lean[0] - s.drawn[0], s.lean[1] - s.drawn[1]);
const key = (s) => `${s.finish} ${s.look.id}`;
function request(s) { waiting.add(s); wake(); }
function wake() { frame ||= requestAnimationFrame(tick); }
addEventListener("resize", () => { view = [innerWidth, innerHeight]; });
document.addEventListener("visibilitychange", () => { if (living && !document.hidden) wake(); });

// Sobald eine Leinwand auf der Seite liegt, kennt man ihre Größe. Bis das Bild fertig ist, zeigt sie dieselbe Karte vom Tisch
const sizes = new ResizeObserver((entries) => {
  for (const { target, contentRect: r } of entries) {
    const s = states.get(target), w = Math.min(Math.round(r.width * Math.min(devicePixelRatio, 3)), BIG);
    if (s.look.alive && r.width) { movers.add(s); choosing ||= setTimeout(choose, 1500); }
    if (!r.width || w === s.w) continue;
    if (s.finish === "plain") { // liegt still: Das Kartenbild darunter genügt
      Object.assign(s, { w, h: Math.round(w * RATIO), drawn: REST });
      if (s.force) request(s);
      continue;
    }
    const had = s.canvas.width > 1 && s.drawn ? Object.assign(document.createElement("canvas"), { width: s.w, height: s.h }) : null;
    had?.getContext("2d").drawImage(s.canvas, 0, 0);
    const seed = had || seeds.get(key(s));
    Object.assign(s, { w, h: Math.round(w * RATIO), drawn: null });
    Object.assign(s.canvas, { width: w, height: s.h });
    if (seed) s.canvas.getContext("2d").drawImage(seed, 0, 0, w, s.h);
    if (s.finish === "gold" && ready(program("gold"))) draw(s, null); // braucht kein Bild und ist so nie nackt zu sehen
    else request(s);
  }
});

// ---- Animiertes Design: Welche Karte am Tisch bewegt sich als Nächste? Nur eine, die man auch sieht
let choosing = 0, tired = 0, pause = 0; // tired: So oft kam die Grafikkarte dabei nicht nach. Dann bleibt der Tisch eine Minute still
function choose() {
  for (const s of movers) if (!s.canvas.isConnected) movers.delete(s);
  choosing = movers.size ? setTimeout(choose, 500 + Math.random() * 1300) : 0;
  if (document.hidden || calm.matches || performance.now() < pause || living?.look.alive || !context()) return;
  const list = [...movers], busy = list.filter((s) => s.left > 0);
  if (busy.length >= AT_ONCE || !list.length) return; // leer: Die Karten sind inzwischen weg
  for (let tries = 0; tries < 8; tries++) {
    const s = list[Math.floor(Math.random() * list.length)];
    if (s.left > 0 || s === last || !seen(s.canvas)) continue;
    last = s;
    s.left = 4500 + Math.random() * 3500;
    program(s.finish);
    request(s);
    return;
  }
}
let last = null;
function seen(canvas) {
  const r = canvas.getBoundingClientRect();
  if (r.width < 40) return false;
  return [[.5, .5], [.2, .3], [.8, .3]].some(([x, y]) => {
    const hit = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
    return hit && (canvas.parentElement.contains(hit) || (hit.contains(canvas) && hit.offsetWidth < r.width * 1.6));
  });
}
// Führt die Bewegung ein Stück weiter; false: Sie ist zu Ende
function stir(s, dt) {
  const on = s === living || s.left > 0;
  s.left = Math.max(0, s.left - dt);
  s.force = Math.min(Math.max(s.force + (on ? dt : -dt) / EASE, 0), 1);
  return on || s.force > 0;
}

// ---- Malen
let then = 0;
function tick(now) {
  frame = 0;
  if (!context() || gl.isContextLost()) return; // die Karten zeigen so lange ihr letztes Bild
  if (living && (!living.canvas.isConnected || calm.matches)) { living.force = 0; living = null; }
  if (living) {
    if (!document.hidden) { waiting.add(living); wake(); }
    // Kommt die Grafikkarte bei der großen Karte nicht mit, malt sie gröber
    slow = now - then > 26 ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 14 && quality > .5) { quality *= .75; slow = 0; }
  }
  if (!living && now - then < 1000) for (const s of waiting) if (s.at) { tired = now - then > 70 ? tired + 1 : Math.max(0, tired - .2); break; }
  if (tired > 25) { tired = 0; pause = now + 60000; }
  const dt = Math.min(now - then, 100);
  then = now;
  let left = BUDGET, studied = false;
  const list = [...waiting].sort((a, b) => (b.drawn ? off(b) : 9) - (a.drawn ? off(a) : 9));
  for (const s of list) {
    if (left <= 0) break;
    if (!s.canvas.isConnected || !s.w || s.failed) { waiting.delete(s); continue; }
    if (!ready(program(s.finish))) continue;
    const alive = s.look.alive && (s === living || s.left > 0 || s.force > 0);
    if (s.finish === "plain" && !alive) { waiting.delete(s); continue; }
    if (alive && s !== living && s.at && now - s.at < PACE) { s.passed += dt; continue; }
    let look = null;
    if (s.finish !== "gold" || alive) {
      look = lookOf(s);
      if (look.failed) { s.failed = true; s.force = s.left = 0; waiting.delete(s); continue; } // offline: bleibt schlicht
      if (!look.art) {
        if (!look.picture || studied) continue; // lädt noch, oder: höchstens eine je Bild, sonst ruckelt es
        studied = true;
        prepare(look);
      }
    }
    waiting.delete(s);
    if (alive) {
      const on = stir(s, s.at ? dt + (s.passed || 0) : 0);
      Object.assign(s, { passed: 0, at: on ? now : 0 });
      if (on) waiting.add(s);
      else if (s.finish === "plain") { s.canvas.width = s.canvas.height = 1; continue; }
      else if (s.finish === "gold") look = null;
    }
    const at = s === living ? [Math.sin(now / 2300) * .11, Math.sin(now / 3100 + 1) * .08] : [0, 0];
    left -= draw(s, look, at, now / 1000);
  }
  if (waiting.size) wake();
}

// Auf dem Tisch in doppelter Auflösung malen und verkleinern, sonst flimmern feine Muster. Liefert, wie viel gemalt wurde
function draw(s, look, [dx, dy] = [0, 0], t = 0) {
  const finer = s.w <= 170 ? 2 : s.w <= SMALL ? 1.5 : quality, w = Math.round(s.w * finer), h = Math.round(w * RATIO);
  if (board.width < w || board.height < h) Object.assign(board, { width: Math.max(w, board.width), height: Math.max(h, board.height) });
  const { p, at } = program(s.finish), { sites, seed } = shards(s.look.card);
  gl.viewport(0, board.height - h, w, h);
  gl.useProgram(p);
  if (look) {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, look.art);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, infos.get(look.id) || null);
  }
  const moves = s.force > 0 && look && pose(s.look.card, t, s.force * s.force * (3 - 2 * s.force) * (s.w <= SMALL ? 1.35 : 1)); // klein sähe man es sonst kaum
  gl.uniform1i(at.zones, moves ? moves.count : 0); gl.uniform1f(at.flash, moves ? moves.flash : 0);
  if (moves) gl.uniform4fv(at["zone[0]"], moves.zones);
  gl.uniform1i(at.art, 0); gl.uniform1i(at.info, 1);
  gl.uniform2f(at.tilt, s.lean[0] + dx, s.lean[1] + dy);
  gl.uniform4fv(at["site[0]"], sites); gl.uniform1f(at.seed, seed);
  gl.uniform1f(at.edge, s.look.edge); gl.uniform1f(at.px, 1 / w);
  for (const flag of ["dark", "glow", "painted"]) gl.uniform1f(at[flag], +(s.look[flag] || 0));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (s.canvas.width !== s.w) Object.assign(s.canvas, { width: s.w, height: s.h });
  const g = s.canvas.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.globalCompositeOperation = "copy";
  g.drawImage(board, 0, 0, w, h, 0, 0, s.w, s.h);
  s.drawn = [...s.lean];
  if (s.w <= SMALL && !moves) {
    seeds.delete(key(s)); seeds.set(key(s), s.canvas);
    if (seeds.size > 100) seeds.delete(seeds.keys().next().value);
  }
  return w * h;
}

// ---- Bilder: je Karte und Design das Kartenbild und was study() darin erkennt, klein und groß getrennt
const kindOf = (s) => (s.w > SMALL * 1.1 ? "big" : "small");
const pictureOf = (s) => `${kindOf(s)} ${s.look.id}${s.finish === "plain" ? " plain" : ""}`;

function lookOf(s) {
  const kind = kindOf(s), id = pictureOf(s);
  let look = looks.get(id);
  if (look) looks.delete(id); // wandert ans Ende: zuletzt gebraucht
  else {
    look = { ...s.look, kind, plain: s.finish === "plain" };
    (s.look.src ? load(kind === "big" ? s.look.big : s.look.src) : write(s.canvas.parentElement, BIG)).then((picture) => { look.picture = picture; }, () => { look.failed = true; looks.delete(id); });
    clean(kind);
  }
  looks.set(id, look);
  return look;
}

// infos: Karte und Design → was study() erkannt hat. Braucht wenig Platz und bleibt darum länger als die Bilder
function forgetInfos() {
  const used = new Set([...looks.values()].map((l) => l.id));
  for (const [id, info] of infos) {
    if (infos.size <= KEEP.info) return;
    if (!used.has(id)) { gl.deleteTexture(info); infos.delete(id); }
  }
}

// Wirft die ältesten Bilder weg, aber keines, auf das noch eine Karte wartet: Sonst lüde es gleich wieder, und das ohne Ende
function clean(kind) {
  const needed = new Set([...waiting].map(pictureOf)), same = [...looks].filter(([, l]) => l.kind === kind);
  let over = same.length + 1 - KEEP[kind];
  forgetInfos();
  for (const [id, l] of same) {
    if (over <= 0) return;
    if (needed.has(id)) continue;
    gl.deleteTexture(l.art || null);
    looks.delete(id);
    over--;
  }
}

// SVG-Karten haben keine feste Größe. Auf eine Leinwand gemalt, nähme der Browser 300 × 150 an und stauchte sie
async function load(src) {
  let url = src;
  if (src.endsWith(".svg")) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`${src}: ${res.status}`);
    const svg = new DOMParser().parseFromString(await res.text(), "image/svg+xml").documentElement;
    svg.setAttribute("width", BIG);
    svg.setAttribute("height", Math.round(BIG * RATIO));
    svg.setAttribute("preserveAspectRatio", "none");
    url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  }
  const img = new Image();
  img.src = url;
  try { await img.decode(); } finally { if (url !== src) URL.revokeObjectURL(url); }
  return img;
}

// Schriftdecks haben kein Bild: malt die Zeichen dorthin, wo sie auf der Karte stehen
async function write(face, w) {
  await document.fonts.ready;
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: Math.round(w * RATIO) }), g = canvas.getContext("2d");
  const css = getComputedStyle(face), k = w / face.offsetWidth, rim = face.clientLeft * k;
  if (!face.offsetWidth) throw new Error("nicht zu sehen");
  g.fillStyle = css.borderTopColor; g.fillRect(0, 0, w, canvas.height);
  g.fillStyle = css.getPropertyValue("--sheet"); g.fillRect(rim, rim, w - 2 * rim, canvas.height - 2 * rim);
  for (const span of face.querySelectorAll("span")) {
    const own = getComputedStyle(span), size = parseFloat(own.fontSize) * k, text = [...span.textContent];
    const x = rim + (span.offsetLeft + span.offsetWidth / 2) * k, y = rim + (span.offsetTop + span.offsetHeight / 2) * k - text.length * size / 2;
    if (span.dataset.ribbon) { g.fillStyle = own.backgroundColor; g.fillRect(rim + span.offsetLeft * k, rim + span.offsetTop * k, span.offsetWidth * k, span.offsetHeight * k); }
    g.font = `${size}px ${own.fontFamily}`; g.fillStyle = own.color; g.textAlign = "center"; g.textBaseline = "alphabetic";
    text.forEach((c, i) => g.fillText(c, x, y + (i + .88) * size));
  }
  return canvas;
}

function prepare(look) {
  const paint = (w, readable) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: Math.round(w * RATIO) }), g = canvas.getContext("2d", { willReadFrequently: readable });
    g.fillStyle = "#f7f3ea"; g.fillRect(0, 0, w, canvas.height); // durchsichtiges Papier im Deck „Gold“
    g.imageSmoothingQuality = "high";
    g.drawImage(look.picture, 0, 0, w, canvas.height);
    return g;
  };
  const art = paint(look.kind === "big" ? BIG : SMALL).canvas;
  look.art = texture(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art));
  // Gilt für klein und groß, darum für sich gemerkt. Direkt aus dem Bild: Aus art zu lesen, hieße auf die Grafikkarte zu warten
  let info = infos.get(look.id);
  if (!info && look.plain) { look.picture = null; return; }
  if (!info) {
    const w = STUDY, h = Math.round(STUDY * RATIO), data = study(paint(w, true).getImageData(0, 0, w, h).data, w, h, look);
    info = texture(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data));
  }
  infos.delete(look.id); infos.set(look.id, info);
  look.picture = null; // braucht viel Speicher
}

// Was die Folie über das Bild wissen muss, liest sie aus den Farben: das Gedruckte als weiches Relief, einen Hof um alles Dunkle
// und den Hintergrund. Der ist alles, was so aussieht wie das Papier innen am Rahmen (inset) und mit ihm zusammenhängt; helle
// Flächen im Motiv, etwa Mond und Kranich, gehören nicht dazu. Farbiges Papier zählt nur, wenn es hell und blass ist
function study(pixels, w, h, { dark, edge, painted, inset = edge + .008 }) {
  const n = w * h, ink = new Float32Array(n), print = new Float32Array(n), back = new Uint8Array(n), pale = new Uint8Array(n);
  const step = (a, b, x) => { x = Math.min(Math.max((x - a) / (b - a), 0), 1); return x * x * (3 - 2 * x); };
  for (let i = 0, k = 0; i < n; i++, k += 4) {
    const r = pixels[k], g = pixels[k + 1], b = pixels[k + 2], hi = Math.max(r, g, b) / 255, strength = (hi - Math.min(r, g, b) / 255) / Math.max(hi, .2);
    ink[i] = 1 - step(.22, .5, hi);
    print[i] = Math.max(ink[i], step(.18, .36, strength) * (1 - ink[i]));
    pale[i] = dark ? ink[i] > .5 : hi > .55 && strength < .56;
  }
  const m = Math.round(w * inset), ring = [];
  for (let x = m; x < w - m; x++) ring.push(m * w + x, (h - 1 - m) * w + x);
  for (let y = m; y < h - m; y++) ring.push(y * w + m, y * w + w - 1 - m);
  const paper = painted ? null : dark ? { any: true } : paperAt(pixels, ring, pale);
  if (paper) {
    // Verläufe: Geht es von Punkt zu Punkt nur ganz sanft weiter, darf die Farbe auch weiter abweichen
    const { color: [r, g, b] = [], near, soft } = paper, stack = new Int32Array(n), FAR = 110 ** 2;
    const like = (i, from) => {
      if (!pale[i] || paper.any) return pale[i];
      const k = i * 4, d = (pixels[k] - r) ** 2 + (pixels[k + 1] - g) ** 2 + (pixels[k + 2] - b) ** 2;
      if (d < near) return true;
      const f = from * 4;
      return from >= 0 && d < FAR && (pixels[k] - pixels[f]) ** 2 + (pixels[k + 1] - pixels[f + 1]) ** 2 + (pixels[k + 2] - pixels[f + 2]) ** 2 < soft;
    };
    let top = 0;
    const visit = (x, y, from) => {
      if (x < m - 2 || y < m - 2 || x > w - m + 1 || y > h - m + 1) return;
      const i = y * w + x;
      if (!back[i] && like(i, from)) { back[i] = 1; stack[top++] = i; }
    };
    for (const i of ring) visit(i % w, (i / w) | 0, -1);
    while (top) { const i = stack[--top], x = i % w, y = (i / w) | 0; visit(x + 1, y, i); visit(x - 1, y, i); visit(x, y + 1, i); visit(x, y - 1, i); }
  }
  // Bis unter die Linien ausdehnen, damit an ihnen kein Saum bleibt. Helleres als das Papier nicht, etwa weiße Vögel ohne Umriss
  let under = back;
  const below = paper?.color ? paper.color[1] - 5 : 0;
  for (let k = 0; k < 2 && paper; k++) {
    const old = under;
    under = old.slice();
    for (let i = w; i < n - w; i++) if (!old[i] && (old[i - 1] || old[i + 1] || old[i - w] || old[i + w]) && (dark || print[i] > .3 || pixels[i * 4 + 1] < below)) under[i] = 1;
  }
  const relief = blur(print, w, h, 1), halo = blur(ink, w, h, 7), out = new Uint8Array(n * 4);
  for (let i = 0, k = 0; i < n; i++, k += 4) { out[k] = relief[i] * 255; out[k + 1] = halo[i] * 255; out[k + 2] = under[i] * 255; out[k + 3] = back[i] * 255; }
  return out;
}

// Die häufigste blasse Farbe am Rahmen, dazu als Quadrate: wie weit das Papier davon abweichen darf (near), und wie weit ein Punkt
// von seinem Nachbarn (soft). Beides hängt davon ab, wie körnig es ist: bei Zeichnungen gar nicht, bei Scans sehr
function paperAt(pixels, ring, pale) {
  const apart = (i, r, g, b) => Math.hypot(pixels[i * 4] - r, pixels[i * 4 + 1] - g, pixels[i * 4 + 2] - b);
  const mean = (list) => [0, 1, 2].map((c) => list.reduce((a, i) => a + pixels[i * 4 + c], 0) / list.length);
  const some = ring.filter((i) => pale[i]), bins = new Map();
  if (some.length < ring.length * .06) return null;
  for (const i of some) { const k = (pixels[i * 4] >> 5) << 6 | (pixels[i * 4 + 1] >> 5) << 3 | pixels[i * 4 + 2] >> 5; if (bins.has(k)) bins.get(k).push(i); else bins.set(k, [i]); }
  const most = mean([...bins.values()].reduce((a, b) => (b.length > a.length ? b : a))), same = some.filter((i) => apart(i, ...most) < 60), color = mean(same);
  if (same.length < ring.length * .2 && Math.max(...color) - Math.min(...color) > 50) return null; // nur eine Blüte am Rahmen
  const steps = same.map((i) => apart(i, ...pixels.slice(i * 4 + 4, i * 4 + 7))).filter((d) => d < 60).sort((a, b) => a - b), grain = steps[Math.floor(steps.length * .7)] || 0;
  return { color, near: Math.min(14 + 4 * grain, 64) ** 2, soft: (3 + 1.2 * grain) ** 2 };
}

// Weichzeichnen: zweimal über Kästen mitteln, erst längs, dann quer
function blur(from, w, h, r) {
  const size = 2 * r + 1;
  let a = from, b = new Float32Array(from.length);
  for (let pass = 0; pass < 2; pass++) {
    const c = new Float32Array(from.length), sum = new Float32Array(w);
    for (let y = 0; y < h; y++) {
      const o = y * w;
      let s = 0;
      for (let i = -r; i <= r; i++) s += a[o + Math.max(i, 0)];
      for (let x = 0; x < w; x++) { b[o + x] = s / size; s += a[o + Math.min(x + r + 1, w - 1)] - a[o + Math.max(x - r, 0)]; }
    }
    for (let i = -r; i <= r; i++) { const o = Math.max(i, 0) * w; for (let x = 0; x < w; x++) sum[x] += b[o + x]; }
    for (let y = 0; y < h; y++) {
      const o = y * w, add = Math.min(y + r + 1, h - 1) * w, off = Math.max(y - r, 0) * w;
      for (let x = 0; x < w; x++) { c[o + x] = sum[x] / size; sum[x] += b[add + x] - b[off + x]; }
    }
    a = c;
  }
  return a;
}

// Kintsugi: Aufschlagpunkt und darum herum Bruchstücke, nach außen immer größer. Jede Karte bricht anders, aber immer gleich
const broken = new Map();
function shards(card) {
  if (broken.has(card)) return broken.get(card);
  let s = [...card].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const random = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const seed = 1 + s % 97, x = .30 + .40 * random(), y = .50 + .60 * random(), turn = random() * 7, sites = new Float32Array(64);
  for (let i = 0; i < 16; i++) {
    const a = turn + i * 2.4 + random() * .7, r = i ? .10 + 1.02 * (i / 16) ** 1.25 : 0;
    sites.set([x + Math.cos(a) * r * .85, y + Math.sin(a) * r * 1.15, random(), random()], i * 4);
  }
  broken.set(card, { sites, seed });
  return broken.get(card);
}

// ---- WebGL
let parallel = null, programs = {};
function context() {
  if (gl !== undefined) return gl;
  board = document.createElement("canvas");
  board.width = board.height = 1;
  gl = board.getContext("webgl2", { alpha: true, antialias: false, depth: false, powerPreference: "low-power" }); // null: dann gibt es nur den schlichten Goldrand aus style.css
  if (!gl) return gl;
  setup();
  // iOS nimmt Apps im Hintergrund die Grafikkarte weg: danach alles neu
  board.addEventListener("webglcontextlost", (e) => { e.preventDefault(); note("WebGL verloren"); }); // sonst käme sie nicht wieder
  board.addEventListener("webglcontextrestored", () => {
    note("WebGL wieder da");
    programs = {};
    looks.clear();
    infos.clear();
    setup();
    for (const c of document.querySelectorAll("canvas.foil")) { const s = states.get(c); if (s?.w) { s.failed = false; if (s.finish !== "plain" || s.force) request(s); } }
  });
  return gl;
}
function setup() {
  parallel = gl.getExtension("KHR_parallel_shader_compile");
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
}
function program(finish) {
  if (!context() || programs[finish]) return programs[finish];
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENTS[finish]]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
  }
  gl.bindAttribLocation(p, 0, "at");
  gl.linkProgram(p);
  return programs[finish] = { p, at: null };
}
// Das Übersetzen dauert; wo es geht, wartet niemand darauf
function ready(prog) {
  if (!prog || prog.failed) return false;
  if (prog.at) return true;
  if (parallel && !gl.getProgramParameter(prog.p, parallel.COMPLETION_STATUS_KHR)) return false;
  if (!gl.getProgramParameter(prog.p, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) { prog.failed = true; console.error(gl.getProgramInfoLog(prog.p), ...gl.getAttachedShaders(prog.p).map((s) => gl.getShaderInfoLog(s))); }
    return false;
  }
  prog.at = Object.fromEntries(["art", "info", "tilt", "site[0]", "seed", "edge", "dark", "glow", "painted", "px", "zone[0]", "zones", "flash"].map((n) => [n, gl.getUniformLocation(prog.p, n)]));
  return true;
}
function texture(fill) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  fill();
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  return tex;
}
