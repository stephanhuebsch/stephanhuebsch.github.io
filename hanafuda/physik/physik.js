// Testseite physik.html: dieselben 48 Karten, gerechnet von Rapier oder Box3D (engines.js).
// Gehaltene Karten führt die Seite über ihr Tempo zum Finger; alles andere, auch was auf ihnen liegt, macht die Engine.
import { ENGINES, RATIO, STEP } from "./engines.js?v=5";

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const DEPTH = 1400; // wie perspective in physik.css
const PACKED = .3; // im Stapel liegen die Karten so eng, als Anteil ihrer Dicke: Sonst wäre er höher als breit

const SLIDERS = [
  { id: "friction", name: "Reibung", min: .1, max: 1.5, step: .05, standard: .7 },
  { id: "gravity", name: "Schwerkraft", min: 40, max: 300, step: 10, standard: 150 },
  { id: "thick", name: "Dicke der Karten", min: .01, max: .08, step: .002, standard: .024 },
  { id: "lift", name: "Anheben beim Ziehen", min: 0, max: .6, step: .02, standard: .1 },
  { id: "substeps", name: "Genauigkeit", min: 2, max: 10, step: 1, standard: 6 },
];
const standard = () => ({ engine: "rapier", depth: true, ...Object.fromEntries(SLIDERS.map((s) => [s.id, s.standard])) });
const KEY = "hanafuda-physik";
let set = standard();
try { set = { ...set, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* kein Speicher */ }
if (!ENGINES[set.engine]) set.engine = "rapier";
const remember = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* kein Speicher */ } };

const month = (n) => String(n).padStart(2, "0");
const FACES = [
  ...[1, 3, 8, 11, 12].map((n) => `${month(n)}-hikari`),
  ...[2, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => `${month(n)}-tane`),
  ...[1, 2, 3, 4, 5, 6, 7, 9, 10, 11].map((n) => `${month(n)}-tanzaku`),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].flatMap((n) => [`${month(n)}-kasu-1`, `${month(n)}-kasu-2`]),
  "11-kasu", "12-kasu-3",
];

let world = null, W = 1, size = { w: 5, h: 8 };
let building = 0;
const held = new Map(); // Zeiger → { i, … }
const flips = new Map(); // Karte → { t, … }

const cards = FACES.map((face) => {
  const el = document.createElement("div"), shadow = document.createElement("div");
  el.className = "card";
  shadow.className = "shadow";
  el.innerHTML = '<div class="front"></div><div class="back"></div>';
  el.firstChild.style.backgroundImage = `url("vendor/cards-mantia/${face}.svg")`;
  $("cards").append(shadow, el);
  return { el, shadow, parked: true, pose: null, drawn: "" };
});

// ---------- Drehungen ----------
const mul = (a, b) => ({
  qw: a.qw * b.qw - a.qx * b.qx - a.qy * b.qy - a.qz * b.qz,
  qx: a.qw * b.qx + a.qx * b.qw + a.qy * b.qz - a.qz * b.qy,
  qy: a.qw * b.qy - a.qx * b.qz + a.qy * b.qw + a.qz * b.qx,
  qz: a.qw * b.qz + a.qx * b.qy - a.qy * b.qx + a.qz * b.qw,
});
const turn = (x, y, z, a) => ({ qx: x * Math.sin(a / 2), qy: y * Math.sin(a / 2), qz: z * Math.sin(a / 2), qw: Math.cos(a / 2) });
const lying = (yaw, faceDown) => (faceDown ? mul(turn(0, 0, 1, yaw), turn(0, 1, 0, Math.PI)) : turn(0, 0, 1, yaw));
// Spalten der Drehmatrix: die Achsen der Karte in Tischkoordinaten
function axes({ qx: x, qy: y, qz: z, qw: w }) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ];
}

// ---------- Welt ----------
function measure() {
  W = cards[0].el.offsetWidth || 86;
  size = { w: innerWidth / W, h: innerHeight / W };
}

// Neue Welt mit denselben Karten an derselben Stelle: beim Wechsel der Engine, eines Reglers oder der Größe
async function build() {
  const mine = ++building;
  measure();
  letGo();
  let next;
  try {
    next = await ENGINES[set.engine].make({ ...set, size });
  } catch (err) {
    if (mine === building) $("stats").textContent = `${ENGINES[set.engine].name} läuft auf diesem Gerät nicht: ${err.message}`;
    return;
  }
  if (mine !== building) return next.destroy();
  letGo();
  world?.destroy();
  world = next;
  for (const c of cards) {
    const p = c.pose;
    p.x = clamp(p.x, -size.w / 2 + .6, size.w / 2 - .6);
    p.y = clamp(p.y, -size.h / 2 + .9, size.h / 2 - .9);
    world.add(p, c.parked);
    c.drawn = "";
  }
  times.length = 0;
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

function newDeck() {
  measure();
  shuffle(cards).forEach((c, i) => {
    c.parked = true;
    c.pose = { x: -size.w / 2 + Math.max(.72, size.w * .1), y: 0, z: set.thick * (i * PACKED + .5), ...lying(0, true) };
  });
  return build();
}

function newHeap() {
  measure();
  const wide = Math.min(size.w - 1.6, 2.6), high = Math.min(size.h - 2.4, 2.6);
  shuffle(cards).forEach((c, i) => {
    c.parked = false;
    c.pose = { x: (Math.random() - .5) * wide, y: (Math.random() - .5) * high, z: .1 + i * .09, ...lying((Math.random() - .5) * 2, Math.random() < .3) };
  });
  return build();
}

// ---------- Greifen ----------
// Ein Punkt am Bildschirm, in der Höhe z über dem Tisch, in Kartenbreiten von der Mitte aus
const onTable = (x, y, z) => { const k = (DEPTH - z * W) / DEPTH / W; return { x: (x - innerWidth / 2) * k, y: (y - innerHeight / 2) * k }; };

$("room").addEventListener("pointerdown", (e) => {
  const el = e.target.closest?.(".card"), i = cards.findIndex((c) => c.el === el);
  if (i < 0 || e.button !== 0 || !world || flips.has(i) || [...held.values()].some((h) => h.i === i)) return;
  try { $("room").setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ }
  const c = cards[i], p = world.pose(i), at = onTable(e.clientX, e.clientY, p.z);
  if (c.parked) { c.parked = false; world.unpark(i); }
  const [ax, ay] = axes(p), dx = at.x - p.x, dy = at.y - p.y;
  held.set(e.pointerId, {
    i, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, time: performance.now(), moved: false,
    u: dx * ax[0] + dy * ax[1], v: dx * ay[0] + dy * ay[1], // die gefasste Stelle, in den Achsen der Karte
    from: p.z, spin: 0, vx: 0, vy: 0,
  });
  el.classList.add("held");
});
$("room").addEventListener("pointermove", (e) => {
  const h = held.get(e.pointerId);
  if (!h) return;
  h.x = e.clientX;
  h.y = e.clientY;
  if (Math.hypot(h.x - h.startX, h.y - h.startY) > 8) h.moved = true;
});
const release = (cancelled) => (e) => {
  const h = held.get(e.pointerId);
  if (!h) return;
  held.delete(e.pointerId);
  cards[h.i].el.classList.remove("held");
  if (!world) return;
  world.free(h.i);
  if (!cancelled && !h.moved && performance.now() - h.time < 350) flip(h.i);
};
$("room").addEventListener("pointerup", release(false));
$("room").addEventListener("pointercancel", release(true));
$("room").addEventListener("lostpointercapture", release(true));
addEventListener("contextmenu", (e) => e.preventDefault());

function letGo() {
  for (const h of held.values()) cards[h.i].el.classList.remove("held");
  held.clear();
  flips.clear();
}

const FOLLOW = .35 / STEP; // so schnell holt die Karte den Finger ein
const FASTEST = 45; // Kartenbreiten je Sekunde

function lead(h) {
  const p = world.pose(h.i), [ax, ay, n] = axes(p);
  // Höhe: mindestens die, in der sie lag, plus das Anheben. Erst beim Ziehen, beim Tippen bleibt sie liegen
  const z = h.from + (h.moved ? set.lift : Math.min(set.lift, .02)), to = onTable(h.x, h.y, z);
  const gx = ax[0] * h.u + ay[0] * h.v, gy = ax[1] * h.u + ay[1] * h.v; // vom Mittelpunkt zur gefassten Stelle
  let vx = (to.x - p.x - gx) * FOLLOW, vy = (to.y - p.y - gy) * FOLLOW;
  const v = Math.hypot(vx, vy), slow = v > FASTEST ? FASTEST / v : 1;
  vx *= slow;
  vy *= slow;
  h.vx += (vx - h.vx) * .3;
  h.vy += (vy - h.vy) * .3;
  // Die Luft bremst die Mitte, gehalten wird am Finger: Das dreht die Karte hinterher
  h.spin += ((-gx) * (-h.vy) - (-gy) * (-h.vx)) * 9 * STEP;
  h.spin *= Math.exp(-STEP * 9);
  h.spin = clamp(h.spin, -12, 12);
  // Neigung gegen die Bewegung, so weit die Höhe reicht
  const most = Math.min(.5, set.lift * .8), speed = Math.hypot(h.vx, h.vy), lean = h.moved && speed > .01 ? most * Math.tanh(speed / 14) / speed : 0;
  const side = n[2] < 0 ? -1 : 1, want = [h.vx * lean * side, h.vy * lean * side, side];
  const wx = n[1] * want[2] - n[2] * want[1], wy = n[2] * want[0] - n[0] * want[2];
  world.steer(h.i, { x: vx + h.spin * gy, y: vy - h.spin * gx, z: clamp((z - p.z) * FOLLOW * .5, -8, 8) }, { x: wx * 30, y: wy * 30, z: h.spin });
}

// ---------- Umdrehen ----------
const TURNS = .36; // Sekunden
function flip(i) {
  const p = world.pose(i), [, long] = axes(p);
  flips.set(i, { t: 0, from: p, axis: long });
}
function turnOver(i, f) {
  f.t += STEP;
  const u = Math.min(1, f.t / TURNS), ease = u * u * (3 - 2 * u), p = world.pose(i);
  const want = mul(turn(...f.axis, Math.PI * ease), f.from), up = f.from.z + .04 + .62 * Math.sin(Math.PI * u);
  let d = mul(want, { qx: -p.qx, qy: -p.qy, qz: -p.qz, qw: p.qw });
  const s = (d.qw < 0 ? -2 : 2) * .6 / STEP;
  world.steer(i, { x: (f.from.x - p.x) * FOLLOW, y: (f.from.y - p.y) * FOLLOW, z: (up - p.z) * FOLLOW }, { x: d.qx * s, y: d.qy * s, z: d.qz * s });
  if (u < 1) return;
  flips.delete(i);
  world.steer(i, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
  world.free(i);
}

// ---------- Zeichnen ----------
const f = (v) => v.toFixed(4), px = (v) => (v * W).toFixed(2);
function draw() {
  cards.forEach((c, i) => {
    if (c.drawn === "liegt" && (c.parked || world.asleep(i))) return;
    const still = c.parked || world.asleep(i), p = c.pose = world.pose(i), [a, b, n] = axes(p);
    c.drawn = still ? "liegt" : "bewegt";
    const turned = `matrix3d(${f(a[0])},${f(a[1])},${f(a[2])},0,${f(b[0])},${f(b[1])},${f(b[2])},0,${f(n[0])},${f(n[1])},${f(n[2])},0,`;
    c.el.style.transform = `${turned}${px(p.x)},${px(p.y)},${px(p.z)},1)`;
    // Der Schatten liegt knapp unter der Karte und neigt sich mit ihr, sonst schneidet er durch sie und ihre Nachbarn
    const high = Math.max(0, p.z - set.thick * 3), under = set.thick * (n[2] < 0 ? .5 : -.5);
    c.shadow.style.transform = `${turned}${px(p.x + n[0] * under + high * .06)},${px(p.y + n[1] * under + high * .16)},${px(p.z + n[2] * under)},1)`;
    c.shadow.style.opacity = clamp(.75 - high * .5, .15, .75).toFixed(2);
    const z = Math.round(p.z * 4000) * 2;
    c.el.style.zIndex = z + 1;
    c.shadow.style.zIndex = z;
    c.shadow.style.visibility = c.parked && i % 8 ? "hidden" : "";
  });
}

// ---------- Ablauf ----------
const times = []; // Rechenzeit je Bild
let last = performance.now(), rest = 0, frames = 0, shown = last;
function advance(dt) {
  rest = Math.min(rest + dt, STEP * 5); // nach einer Pause nicht alles nachholen
  while (rest >= STEP) {
    rest -= STEP;
    for (const h of held.values()) lead(h);
    for (const [i, x] of flips) turnOver(i, x);
    world.step();
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, (now - last) / 1000);
  last = now;
  if (!world) return;
  const from = performance.now();
  advance(dt);
  times.push(performance.now() - from);
  if (times.length > 120) times.shift();
  draw();
  frames++;
  if (now - shown > 500) {
    const mean = times.reduce((a, b) => a + b, 0) / times.length, awake = cards.filter((c, i) => !c.parked && !world.asleep(i)).length;
    $("stats").textContent = `${ENGINES[set.engine].name} · ${Math.round(frames * 1000 / (now - shown))} Bilder/s · Rechnen ${mean.toFixed(1)} ms, höchstens ${Math.max(...times).toFixed(1)} ms · ${awake} Karten in Bewegung`;
    frames = 0;
    shown = now;
  }
}

// ---------- Bedienung ----------
for (const [id, { name }] of Object.entries(ENGINES)) {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: name });
  b.dataset.engine = id;
  b.addEventListener("click", () => { if (set.engine !== id) { set.engine = id; show(); build(); } });
  $("engines").append(b);
}
for (const s of SLIDERS) {
  const label = document.createElement("label"), value = document.createElement("span"), input = document.createElement("input");
  Object.assign(input, { type: "range", id: s.id, min: s.min, max: s.max, step: s.step });
  label.append(s.name, value, input);
  input.addEventListener("input", () => { set[s.id] = +input.value; show(); });
  input.addEventListener("change", () => { if (s.id !== "lift") build(); });
  $("sliders").append(label);
}
function show() {
  for (const b of $("engines").children) b.setAttribute("aria-pressed", String(b.dataset.engine === set.engine));
  for (const s of SLIDERS) {
    $(s.id).value = set[s.id];
    $(s.id).previousElementSibling.textContent = String(set[s.id]).replace(".", ",");
  }
  $("depth").checked = set.depth;
  $("room").classList.toggle("flat", !set.depth);
  remember();
}
$("depth").addEventListener("change", () => { set.depth = $("depth").checked; show(); });
$("deck").addEventListener("click", newDeck);
$("heap").addEventListener("click", newHeap);
$("reset").addEventListener("click", () => { set = { ...standard(), engine: set.engine }; show(); build(); });
$("more").addEventListener("click", () => { $("panel").hidden = !$("panel").hidden; $("more").setAttribute("aria-expanded", String(!$("panel").hidden)); });
let wait = 0;
addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(build, 250); });

window.lab = { cards, pose: (i) => world.pose(i), asleep: (i) => world.asleep(i) }; // zum Nachmessen in der Konsole
show();
newDeck();
requestAnimationFrame(frame);
