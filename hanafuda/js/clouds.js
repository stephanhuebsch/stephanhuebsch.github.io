// Mondnacht: Am Startbildschirm ziehen die Wolken ganz langsam nach links. Was hinausgezogen ist, kommt rechts wieder herein.
// Der Hintergrund bleibt dabei das Bild aus js/backdrop.js, mit stehenden Wolken. Darüber liegt eine Ebene (.drift): der Himmel ohne Wolken und
// jede Wolkenbank einzeln, alles aus js/prints.js und anfangs genau dort, wo es auch im Bild ist. Darum springt nichts, wenn sie kommt, und wenn
// etwas nicht klappt, bleibt einfach das Bild. Am Spieltisch blendet sie sich aus.
import { drawPrint, onPicture, picture } from "./backdrop.js";
import { calm } from "./motion.js";

const SPEED = [1, .78, 1.25, .88, 1.12]; // die Bänke ziehen verschieden schnell, sonst wirkt es wie ein einziges Blatt
const pace = (W) => 2 + W / 320; // CSS-Pixel je Sekunde: am Desktop über drei Minuten für die ganze Breite, am Handy zwei

let layer = null; // { el, W, H, y, moves }
let turn = 0; // was ein älterer Auftrag noch liefert, kommt zu spät

const atHome = () => document.documentElement.dataset.view === "home";
const wanted = () => picture()?.id === "mondnacht" && !calm.matches;

function clear() {
  turn++;
  layer?.moves.forEach((m) => m.cancel());
  layer?.el.remove();
  layer = null;
}

// Zeichenfläche statt Bild: Sie ist schon fertig und braucht kein erneutes Entpacken
function plate(image, k, x, y) {
  const c = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
  c.style.cssText = `left:${x}px;top:${y}px;width:${image.width / k}px;height:${image.height / k}px`;
  c.getContext("2d").drawImage(image, 0, 0);
  image.close();
  return c;
}

async function build() {
  const at = picture(), me = ++turn;
  const parts = await drawPrint({ ...at, parts: true }).catch(() => null);
  if (!parts?.sky || me !== turn || picture() !== at) return;
  const { W, H, k, y } = at, el = Object.assign(document.createElement("div"), { className: "drift" });
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = `top:${y}px;width:${W}px;height:${parts.sky.height / k}px`;
  el.append(plate(parts.sky, k, 0, 0));
  const moves = parts.clouds.map(({ x, y, image }, i) => {
    const w = image.width / k, all = W + w, c = plate(image, k, x, y), left = (x + w) / all; // left: Anteil des Wegs bis ganz hinaus
    el.append(c);
    return c.animate([
      { transform: "translate3d(0, 0, 0)", offset: 0 }, { transform: `translate3d(${-x - w}px, 0, 0)`, offset: left },
      { transform: `translate3d(${W - x}px, 0, 0)`, offset: left }, { transform: "translate3d(0, 0, 0)", offset: 1 },
    ], { duration: all / (pace(W) * SPEED[i % SPEED.length]) * 1000, iterations: Infinity });
  });
  layer = { el, W, H, y, moves };
  document.getElementById("trays").before(el);
  el.getBoundingClientRect(); // sonst blendet sie sich nicht ein
  check();
}

// Zu sehen nur am Startbildschirm und nur, solange sie sich mit dem Bild deckt (nicht, während man das Fenster zieht); sie ruht, wenn etwas sie verdeckt
function check() {
  if (!layer) return;
  const { el, W, H, y, moves } = layer, box = document.getElementById("trays");
  const fits = Math.abs(Math.max(box.clientWidth, (box.clientHeight - y) * W / H) - W) < 1;
  el.classList.toggle("fits", fits);
  el.classList.toggle("on", fits && atHome());
  const covered = document.querySelector("#viewer[open], #opponentDialog[open]");
  moves.forEach((m) => (atHome() && fits && !covered ? m.play() : m.pause()));
}

export function setupClouds() {
  let timer = 0;
  // Erst in Ruhe, nachdem alles andere da ist, und nur, wenn man am Startbildschirm ist
  const soon = () => { clearTimeout(timer); if (!layer && wanted() && atHome()) timer = setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { if (!layer && wanted() && atHome()) build(); }), 900); };
  const renew = () => { clear(); soon(); };
  onPicture(renew);
  calm.addEventListener("change", renew);
  addEventListener("resize", check);
  new MutationObserver(() => { check(); soon(); }).observe(document.documentElement, { attributeFilter: ["data-view"] });
  for (const id of ["viewer", "opponentDialog"]) new MutationObserver(check).observe(document.getElementById(id), { attributeFilter: ["open"] });
}
