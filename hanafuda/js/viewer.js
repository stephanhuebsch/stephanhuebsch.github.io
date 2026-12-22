// Großansicht: eine einzelne Karte, die aus der Hand heranfliegt, oder eine Galerie zum Durchwischen.
// Statt die Seite abzudunkeln, liegt der App-Hintergrund deckend dahinter (s. .sheet in style.css).
import { MONTHS, monthName, motifName, plantName, typeName } from "./cards.js";
import { currentBackground, renderFace } from "./designs.js";
import { t } from "./i18n.js";
import { Spring } from "./table.js";

const TILT = 14; // Grad, um die sich die Karte zum Zeiger neigt
const $ = (id) => document.getElementById(id);
const clamp = (v, max) => Math.max(-max, Math.min(max, v));
const calm = matchMedia("(prefers-reduced-motion: reduce)");

let view = null; // { cards, from, slides, shown, goal, stepped, press, closing }
let frame = 0, last = 0;
const tiltX = new Spring(0, 200, 20);
const tiltY = new Spring(0, 200, 20);

// from: CardSprite, aus dem die Karte kommt und in den sie zurückkehrt (nur bei einer Karte)
export function openViewer(cards, { index = 0, from = null } = {}) {
  const viewer = $("viewer");
  if (viewer.open) return;
  const gallery = cards.length > 1;
  view = { cards, from, shown: -1, goal: index, stepped: 0, press: null, closing: false, slides: cards.map(() => {
    const slide = document.createElement("div");
    slide.className = "slide";
    const big = document.createElement("div");
    big.className = "big-card";
    slide.append(big);
    return slide;
  }) };
  tiltX.jump(0);
  tiltY.jump(0);
  viewer.classList.toggle("gallery", gallery);
  $("viewerBg").dataset.bg = currentBackground().id;
  $("viewerPrev").hidden = $("viewerNext").hidden = $("viewerCount").hidden = !gallery;
  $("viewerTrack").replaceChildren(...view.slides);
  viewer.showModal();
  $("viewerTrack").scrollLeft = index * view.slides[0].offsetWidth;
  paint();

  const ms = calm.matches ? 0 : 380;
  $("viewerBg").animate({ opacity: [0, 1] }, { duration: ms * .6, easing: "ease-out" });
  $("viewerInfo").animate({ opacity: [0, 1] }, { duration: ms, easing: "ease-in" });
  if (from) {
    view.slides[0].animate({ transform: [flight(), "none"] }, { duration: ms, easing: "cubic-bezier(.2, 1.12, .35, 1)" });
    from.el.style.visibility = "hidden";
  } else {
    $("viewerTrack").animate({ opacity: [0, 1], transform: ["scale(.92)", "none"] }, { duration: ms * .7, easing: "ease-out" });
  }
}

// Lage der Karte auf dem Tisch, ausgedrückt als Transformation der großen
function flight() {
  const a = view.from.el.getBoundingClientRect(), b = view.slides[0].getBoundingClientRect();
  const x = a.left + a.width / 2 - b.left - b.width / 2, y = a.top + a.height / 2 - b.top - b.height / 2;
  const scale = view.from.el.offsetWidth / view.slides[0].firstChild.offsetWidth;
  return `translate(${x}px, ${y}px) rotate(${view.from.angle.value}deg) scale(${scale})`;
}

async function close() {
  if (!view || view.closing) return;
  view.closing = true;
  tiltX.to = tiltY.to = 0;
  wake();
  const opt = { duration: calm.matches ? 0 : 260, easing: "ease-in-out", fill: "forwards" };
  const runs = [$("viewerBg"), $("viewerInfo")].map((e) => e.animate({ opacity: 0 }, opt));
  runs.push(view.from
    ? view.slides[0].animate({ transform: flight() }, opt)
    : $("viewerTrack").animate({ opacity: 0 }, opt));
  await Promise.allSettled(runs.map((r) => r.finished));
  $("viewer").close();
  runs.forEach((r) => r.cancel());
}

const position = () => $("viewerTrack").scrollLeft / view.slides[0].offsetWidth;

// Nur die Karten in Sichtweite tragen ein Bild
function paint() {
  const track = $("viewerTrack");
  const pos = position();
  const reach = Math.ceil(track.clientWidth / view.slides[0].offsetWidth / 2) + 1;
  const near = clamp(Math.round(pos), view.cards.length - 1);
  view.slides.forEach((slide, i) => {
    const big = slide.firstChild;
    const off = i - pos;
    if (Math.abs(off) > reach) { if (big.firstChild) big.replaceChildren(); return; }
    if (!big.firstChild) big.append(renderFace(view.cards[i]));
    const side = clamp(off, 1.5);
    const rx = i === near ? tiltX.value : 0, ry = i === near ? tiltY.value : 0;
    big.style.transform = `perspective(1200px) rotateX(${rx.toFixed(2)}deg) rotateY(${(ry - side * 26).toFixed(2)}deg) scale(${(1 - Math.abs(side) * .12).toFixed(3)})`;
    big.style.setProperty("--shine-x", `${50 + ry * 3.2}%`);
    big.style.setProperty("--shine-y", `${50 - rx * 3.2}%`);
    big.style.setProperty("--shine", Math.min(1, Math.hypot(rx, ry) / TILT).toFixed(2));
  });
  if (near !== view.shown) {
    view.shown = near;
    view.slides.forEach((slide, i) => slide.classList.toggle("near", i === near));
    const c = view.cards[near];
    $("viewerKanji").textContent = MONTHS[c.month].kanji;
    $("viewerName").textContent = `${plantName(c)}, ${monthName(c)}`;
    $("viewerType").textContent = c.type === "kasu" ? t("plainCard") : c.ribbon ? motifName(c) : `${motifName(c)} · ${typeName(c)}`;
    $("viewerCount").textContent = t("countOf", near + 1, view.cards.length);
  }
}

function wake() {
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function tick(now) {
  frame = 0;
  if (!view) return;
  const dt = Math.min(.05, Math.max(.001, (now - last) / 1000));
  last = now;
  const steps = Math.ceil(dt / .004);
  for (const s of [tiltX, tiltY]) for (let i = 0; i < steps; i++) s.step(dt / steps);
  paint();
  if (!tiltX.resting(.05) || !tiltY.resting(.05)) frame = requestAnimationFrame(tick);
}

function tiltTo(e) {
  if (e.pointerType === "mouse" && e.target.closest("#viewerInfo")) return level(); // Maus liest oder blättert
  const box = view.slides[view.shown].getBoundingClientRect();
  const big = view.slides[view.shown].firstChild;
  tiltY.to = clamp((e.clientX - box.left - box.width / 2) / (big.offsetWidth / 2), 1) * TILT;
  tiltX.to = clamp(-(e.clientY - box.top - box.height / 2) / (big.offsetHeight / 2), 1) * TILT;
  wake();
}

function level() {
  tiltX.to = tiltY.to = 0;
  if (view) wake();
}

// Am Ende geht es vorn weiter. Schnelles Weiterschalten zählt vom Ziel aus, nicht vom Zwischenstand
function step(by) {
  const n = view.cards.length, start = heading();
  const goal = (start + by + n) % n;
  scrollToCard(goal, Math.abs(goal - start) === 1);
}

const heading = () => (performance.now() - view.stepped < 500 ? view.goal : view.shown);

function scrollToCard(index, smooth = true) {
  view.goal = index;
  view.stepped = performance.now();
  $("viewerTrack").scrollTo({ left: index * view.slides[0].offsetWidth, behavior: smooth && !calm.matches ? "smooth" : "instant" });
}

// Mausrad: eine Raste, eine Karte. Touchpads melden viele kleine Schritte, darum wird gesammelt und das
// Tempo begrenzt. Seitliches Wischen auf dem Touchpad scrollt der Browser selbst.
const wheel = { sum: 0, at: 0 };
function onWheel(e) {
  if (!view || view.cards.length < 2 || e.ctrlKey) return;
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.shiftKey) return;
  e.preventDefault();
  if (view.closing) return;
  const now = performance.now();
  const delta = (e.deltaY || e.deltaX) * [1, 40, 800][e.deltaMode];
  if (now - wheel.at > 300 || delta * wheel.sum < 0) wheel.sum = 0;
  wheel.sum += delta;
  wheel.at = now;
  if (Math.abs(wheel.sum) < 50 || now - view.stepped < 80) return;
  const goal = heading() + Math.sign(wheel.sum);
  wheel.sum = 0;
  if (view.cards[goal]) scrollToCard(goal); // an den Enden ist Schluss, anders als bei den Pfeilen
}

export function setupViewer() {
  const viewer = $("viewer");
  const gallery = () => view?.cards.length > 1;
  $("viewerPrev").addEventListener("click", () => step(-1));
  $("viewerNext").addEventListener("click", () => step(1));
  $("viewerTrack").addEventListener("scroll", () => { if (view) wake(); }, { passive: true });
  new ResizeObserver(() => {
    if (!view) return;
    $("viewerTrack").scrollLeft = Math.max(0, view.shown) * view.slides[0].offsetWidth;
    wake();
  }).observe($("viewerTrack"));

  viewer.addEventListener("wheel", onWheel, { passive: false });
  viewer.addEventListener("pointerdown", (e) => {
    view.press = { x: e.clientX, y: e.clientY, moved: false };
    if (!gallery()) tiltTo(e);
  });
  viewer.addEventListener("pointermove", (e) => {
    if (!view || view.closing) return;
    const p = view.press;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) p.moved = true;
    if (e.pointerType === "mouse" || !gallery()) tiltTo(e);
  });
  viewer.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") level(); });
  viewer.addEventListener("pointercancel", level);
  viewer.addEventListener("pointerleave", level);
  viewer.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) return close();
    // Ohne press stammt der Klick noch von dem Tap, der die Ansicht geöffnet hat
    if (!view?.press || view.press.moved) return;
    if (!gallery()) return close();
    const index = view.slides.indexOf(e.target.closest(".big-card")?.parentElement);
    if (index >= 0 && index !== view.shown) scrollToCard(index);
  });
  viewer.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  viewer.addEventListener("close", () => {
    if (view?.from) view.from.el.style.visibility = "";
    $("viewerTrack").replaceChildren();
    view = null;
  });
  addEventListener("keydown", (e) => {
    if (!gallery() || (e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -1 : 1);
  }, true);
}
