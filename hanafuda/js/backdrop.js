// Zeigt den Hintergrund. Er wird genau in der Größe des Bildschirms gezeichnet (js/prints.js, in einem Worker), das dauert beim
// ersten Mal etwa eine Sekunde; so lange steht dort die kleine Vorschau aus backgrounds/klein/. Danach liegt das Bild im
// Speicher des Browsers und ist beim nächsten Start sofort da: sw.js liefert es unter backgrounds/druck/<name>.jpg aus, und das
// Skript oben in index.html setzt es schon vor dem ersten Zeichnen ein.
// style.css legt das Bild (--bild) über die Vorschau (--klein); --y ist die Oberkante, s. dort.
const EDITION = 3; // hochzählen, sobald js/prints.js etwas anders zeichnet
const CACHE = "hanafuda-bilder"; // sw.js darf ihn beim Update nicht löschen
const NAMES = "hanafuda-bilder"; // in localStorage: die Namen der gespeicherten Bilder, zuletzt gezeigte zuerst
const KEPT = 12;
const MOST = 4e6; // Bildpunkte; mehr sieht man nicht, es dauert nur länger

const root = document.documentElement;
const touch = matchMedia("(hover: none) and (pointer: coarse)");
const listeners = [];
let wish = null; // { id, night, black, preview }
let shown = null; // das Bild, das zu sehen ist: { id, night, W, H, k, y, name }
let planned = null; // … und das, das zu sehen sein soll
let url = null; // seine Adresse, falls sie wieder freizugeben ist
let work = null; // der laufende Auftrag: { name, stop }; was ein älterer noch liefert, kommt zu spät

export const picture = () => shown;
export const onPicture = (fn) => listeners.push(fn);
export const frame = () => planned; // Maße des Hintergrunds, auch wenn er noch entsteht

// ---------- Namen und Speicher ----------
const nameOf = ({ id, night, W, H, k }) => `${id}${night ? "-nacht" : ""}-${W}x${H}@${k}-${EDITION}`;
function parse(name) {
  const [, id, night, W, H, k, edition] = /^(.+?)(-nacht)?-(\d+)x(\d+)@([\d.]+)-(\d+)$/.exec(name) || [];
  return { id, night: !!night, W: +W, H: +H, k: +k, edition: +edition, name };
}
const address = (name) => new URL(`../backgrounds/druck/${name}.jpg`, import.meta.url).href;
function names() {
  try { return JSON.parse(localStorage.getItem(NAMES)) || []; } catch { return []; }
}
const stored = async (name) => {
  try { return await (await (await caches.open(CACHE)).match(address(name)))?.blob(); } catch { return undefined; }
};
// Merkt sich, dass dieses Bild zuletzt zu sehen war, und wirft die ältesten hinaus
async function keep(name, blob) {
  try {
    const cache = await caches.open(CACHE);
    if (blob) await cache.put(address(name), new Response(blob, { headers: { "Content-Type": blob.type } }));
    const all = [name, ...names().filter((n) => n !== name && parse(n).edition === EDITION)].slice(0, KEPT);
    localStorage.setItem(NAMES, JSON.stringify(all));
    const known = new Set(all.map(address));
    for (const r of await cache.keys()) if (!known.has(r.url)) await cache.delete(r);
  } catch { /* kein Speicher: beim nächsten Mal neu zeichnen */ }
}

// ---------- Wo im Steingarten die Steine liegen ----------
// W, H: Maße des Bilds in CSS-Pixeln. s: Größe der Steine · groups: Mitte, Zahl der geharkten Ringe, deren Versatz ox und die Steine
// [Form, x, y, Größe, Drehung], von hinten nach vorn, in Anteilen von s
export function layout(W, H) {
  const s = Math.min(132, Math.max(58, Math.min(W, H) * .15));
  const groups = W > H
    ? [
      { x: W * .91, y: H * .25, rings: 12, ox: .2, stones: [[0, 0, 0, 1, 0], [2, .98, .5, .5, .1]] },
      { x: W * .065, y: H * .7, rings: 12, ox: .35, stones: [[1, .62, -.3, .86, 0], [0, -.12, .28, 1.08, -.05], [2, 1.25, .62, .42, 0]] },
    ]
    : [
      { x: W * .88, y: H * .13, rings: 7, ox: -.2, stones: [[0, 0, 0, 1, 0], [2, -.95, .5, .46, .1]] },
      { x: W * .1, y: H * .85, rings: 8, ox: .35, stones: [[1, .6, -.3, .86, 0], [0, -.1, .3, 1, -.05], [2, 1.2, .66, .4, 0]] },
    ];
  return { s, groups };
}

// ---------- Zeichnen ----------
// Jeder Auftrag bekommt einen eigenen Worker, der danach endet und seinen Speicher freigibt
export function drawPrint({ id, night, W, H, k, parts }, started) {
  return new Promise((done, failed) => {
    const worker = new Worker(import.meta.resolve("./prints.js")); // resolve: samt ?v= aus der Import Map
    worker.onmessage = ({ data }) => { worker.terminate(); done(data); };
    worker.onerror = (e) => { worker.terminate(); failed(e); };
    started?.(worker);
    worker.postMessage({ id, night, W, H, k, parts, garden: layout(W, H) });
  });
}

// ---------- Zeigen ----------
function measure() {
  const box = document.getElementById("trays"), W = box.clientWidth, y = parseFloat(getComputedStyle(root).backgroundPositionY) || 0;
  const H = Math.round(box.clientHeight - y);
  return { W, H, y, k: Math.floor(Math.min(2, devicePixelRatio || 1, Math.sqrt(MOST / (W * H))) * 100) / 100 };
}
function plan() {
  const { id, night } = wish, now = measure();
  if (!now.W || !now.H) return null; // noch nicht zu sehen; das nächste „resize“ holt es nach
  const same = names().map(parse).filter((p) => p.id === id && p.night === night && p.W === now.W && p.edition === EDITION);
  // Am Handy ändern Adressleiste und Tastatur nur die Höhe: Ein etwas höheres Bild passt dann auch und bleibt stehen
  const found = same.find((p) => p.H === now.H && p.k === now.k) || (touch.matches && same.find((p) => p.H > now.H && p.H < now.H * 1.3));
  const { W, H, k } = found || now;
  return { id, night, W, H, k, y: now.y, name: nameOf({ id, night, W, H, k }) };
}

function put(next, address) {
  const { style } = root, old = url;
  url = address?.startsWith("blob:") ? address : null;
  if (next) {
    style.setProperty("--bild", `url("${address}")`);
    style.setProperty("--ratio", next.W / next.H);
  } else style.removeProperty("--bild");
  shown = next;
  if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
  listeners.forEach((fn) => fn());
}

// Friert iOS die App ein, bleiben Antworten manchmal für immer aus: nie unbegrenzt warten
const within = (ms, promise) => Promise.race([promise, new Promise((_, failed) => setTimeout(failed, ms, new Error("dauert zu lange")))]);
const loads = (image) => within(5000, image.decode()).then(() => true, () => false);
const TRIES = 4;
// Ging etwas schief: ein wenig später noch einmal, wenn dann nicht schon etwas anderes läuft
const again = (tries) => { if (tries < TRIES) setTimeout(() => { if (!work) update(tries + 1); }, 400 * 2 ** tries); };

async function update(tries = 0) {
  const next = planned = wish.black ? null : plan();
  if (next) root.style.setProperty("--klein", `url("${wish.preview}")`);
  if (work && work.name === next?.name) return; // entsteht schon
  work?.stop?.();
  work = null;
  if (!next) { if (wish.black) put(null); else again(tries); return; }
  if (shown?.name === next.name) return;
  const me = work = { name: next.name };
  let blob = await within(3000, stored(next.name)).catch(() => undefined);
  if (work !== me) return;
  // Das Skript in index.html war schneller. Es gilt nur, wenn sein Bild auch angekommen ist: Nach langer Pause klappt das nicht immer
  if (blob && !shown && root.style.getPropertyValue("--bild").includes(address(next.name)) && window.earlyPicture) {
    const there = await loads(window.earlyPicture);
    if (work !== me) return;
    if (there) {
      work = null;
      put(next, address(next.name));
      keep(next.name);
      return;
    }
  }
  const known = !!blob;
  if (!known) {
    // Dasselbe Bild in anderer Größe darf stehen bleiben, bis das neue fertig ist
    const alike = shown && shown.id === next.id && shown.night === next.night && (shown.W > shown.H) === (next.W > next.H);
    if (!alike) put(null);
    try {
      ({ blob } = await within(20000, drawPrint(next, (worker) => { me.stop = () => worker.terminate(); })));
    } catch { // bis es klappt, bleibt die Vorschau
      if (work !== me) return;
      me.stop?.();
      work = null;
      again(tries);
      return;
    }
  }
  const fresh = URL.createObjectURL(blob);
  await loads(Object.assign(new Image(), { src: fresh })); // sonst zeigt es sich beim Zeichnen
  keep(next.name, known ? undefined : blob);
  if (work !== me) { URL.revokeObjectURL(fresh); return; }
  work = null;
  put(next, fresh);
}

// Zurück in der App: Was beim Weggehen noch in Arbeit war, kommt vielleicht nie an, also neu beginnen. Auch ein fertiges Bild kann
// iOS inzwischen verworfen haben. Und wer unsichtbar gestartet ist, hat noch gar keins
async function comeBack() {
  if (document.hidden || !wish) return;
  if (work?.left) { work.stop?.(); work = null; }
  if (url && !work) {
    const seen = url;
    if (!(await loads(Object.assign(new Image(), { src: seen }))) && url === seen) shown = null;
  }
  update();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) comeBack(); else if (work) work.left = true; });
addEventListener("pageshow", (e) => { if (e.persisted) comeBack(); });

export function showBackdrop(next) {
  wish = next;
  update();
}

let timer = 0;
addEventListener("resize", () => {
  clearTimeout(timer);
  timer = setTimeout(() => { if (wish) update(); }, 250);
});
