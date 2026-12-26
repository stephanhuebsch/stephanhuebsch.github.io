// Spielwiese in der Großansicht: Links liegt der gemischte Stapel, verdeckt. Man zieht Karten herunter, wirft sie über den
// Tisch und dreht sie mit einem Tipp um. Nichts wird gezählt, jede Karte bleibt liegen, wo sie landet.
// Zieht man eine Karte unter anderen hervor, nimmt sie mit, was auf ihr liegt, s. js/carry.js.
// Ist der Stapel weg und sind nur noch wenige Karten verdeckt, sagt ein Knopf, wie viele, und holt sie nach oben: Ganz unter anderen
// begraben fände man sie sonst nicht, und für den Erfolg „Alles offen“ zählt jede.
import { cardLabel, shuffled } from "./cards.js";
import { Carry } from "./carry.js";
import { t } from "./i18n.js";
import { messy } from "./layout.js";
import { play } from "./sound.js";
import * as store from "./store.js";
import { CardSprite, RATIO, Table } from "./table.js";

const FAR = 2; // hier fliegen geworfene Karten weiter als im Spiel, dort sollen sie ihren Platz treffen
const THICK = .002; // Dicke einer Karte im Stapel, als Anteil ihrer Breite
const FEW = 16; // ab so wenigen verdeckten Karten meldet sich der Knopf dafür
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const crooked = (max) => (Math.random() * 2 - 1) * max; // Grad

// root: der Tisch · shuffle: Knopf zum Einsammeln und Mischen · rest: Knopf für die letzten verdeckten. Liefert stop()
export function startPlayground({ root, shuffle, rest, cards }) {
  let pile = shuffled(cards).map((card) => new CardSprite(card)); // zuoberst die letzte
  let order = [...pile]; // alle Karten von unten nach oben
  // Wie unordentlich der Stapel liegt, von unten, wie im Spiel: Immer zwei Karten liegen gleich, nur die untere ist gezeichnet, s. refresh()
  let mess = [];
  let area = null; // hier darf die Mitte einer Karte liegen
  let w = 0;

  const table = new Table(root, {
    canGrab: (s) => !pile.includes(s) || s === pile.at(-1),
    onMove(s) { if (s === pile.at(-1)) unpile(); },
    onDrop(s, at) {
      if (!at) return table.refresh(); // nur kurz hochgehoben
      const far = Math.hypot(at.throwX - at.x, at.throwY - at.y) * FAR / w;
      const x = at.x + (at.throwX - at.x) * FAR, y = at.y + (at.throwY - at.y) * FAR;
      lay(s, x, y, crooked(3 + Math.min(14, far * 4)));
      play("ablegen", { delay: far > .5 ? 170 : 40 });
    },
    onGrab: lift,
    onStep: (dt) => carry.step(dt),
    onTap(s) {
      s.flip.to = s.flip.to ? 0 : 180;
      s.painted = false;
      play("umdrehen");
      refresh();
      if (order.every((c) => !c.flip.to)) store.reach("offen");
    },
    onHover() {}, onAway() {},
  });

  const inside = (x, y) => ({ x: clamp(x, area.left, area.right), y: clamp(y, area.top, area.bottom) });
  const carry = new Carry({
    order: () => order, width: () => w, inside,
    onJerk: () => store.reach("ruck"),
    onLeave(s, card) {
      order = order.filter((c) => c !== s);
      order.splice(order.indexOf(card), 0, s);
      refresh();
    },
  });

  function unpile() {
    pile.pop();
    store.reach("wiese");
    refresh();
  }

  // Nimmt eine Karte auf und kommt mit allem, was auf ihr liegt, nach oben
  function lift(s) {
    const group = carry.grab(s, order.slice(order.indexOf(s) + 1).filter((c) => !pile.includes(c)));
    order = [...order.filter((c) => !group.includes(c)), ...group];
    refresh();
    if (carry.lifted === order.length) store.reach("heben");
  }

  // Lässt die aufgenommene Karte samt ihrem Haufen auf den Tisch gleiten. Er rückt vom Rand weg, bis er ganz Platz hat
  function lay(s, x, y, angle) {
    const far = carry.reach(angle), within = (v, lo, hi, a, b) => (hi - b >= lo - a ? clamp(v, lo - a, hi - b) : clamp(v, lo, hi));
    s.moveTo({ x: within(x, area.left, area.right, far.left, far.right), y: within(y, area.top, area.bottom, far.top, far.bottom), angle });
    refresh();
  }
  function inPile(i) {
    const { x, y, angle } = mess[i >> 1] ||= messy();
    return { x: area.pile + x * w, y: (area.top + area.bottom) / 2 + (y + (pile.length / 2 - i) * THICK) * w, angle };
  }

  function refresh() {
    order.forEach((s, z) => {
      if (s.z !== z) { s.z = z; s.painted = false; }
      const i = pile.indexOf(s), deep = pile.length - 1 - i, stacked = i >= 0, up = !s.flip.to;
      // Vom Stapel ist nur jede zweite Karte zu sehen; der Rest spart sich das Zeichnen
      s.el.classList.toggle("flat", stacked && deep < pile.length - 1);
      s.el.classList.toggle("buried", stacked && deep > 1 && i % 2 > 0);
      s.el.tabIndex = stacked && deep ? -1 : 0;
      s.el.setAttribute("aria-hidden", String(stacked && deep > 0));
      s.el.setAttribute("aria-label", up ? cardLabel(s.card) : t("faceDown"));
    });
    table.refresh();
    const left = covered().length;
    rest.hidden = pile.length > 0 || !left || left > FEW;
    if (!rest.hidden) rest.textContent = t("stillFaceDown", left);
  }
  const covered = () => order.filter((s) => s.flip.to);
  function raise() {
    order = [...order.filter((s) => !s.flip.to), ...covered()];
    play("umdrehen");
    refresh();
  }

  function measure() {
    const W = root.clientWidth, H = root.clientHeight, css = getComputedStyle(root);
    const [top, right, bottom, left] = ["top", "right", "bottom", "left"].map((side) => parseFloat(css.getPropertyValue(`padding-${side}`)) || 0);
    w = pile[0]?.el.offsetWidth || order[0].el.offsetWidth;
    const h = w * RATIO;
    area = { left: left + w * .56, right: W - right - w * .56, top: top + h * .53, bottom: H - bottom - h * .53, pile: left + Math.max(w * .72, W * .1) };
  }

  // Alle Karten zurück auf den Stapel, neu gemischt und verdeckt
  function collect() {
    if (table.held) return;
    carry.clear();
    pile = shuffled(order);
    order = [...pile];
    mess = [];
    pile.forEach((s, i) => {
      s.flying = true;
      s.flip.to = 180;
      s.painted = false;
      s.moveTo(inPile(i));
    });
    play("stapel");
    refresh();
  }

  // Mit der Tastatur schieben die Pfeile die Karte, Eingabe und Leertaste drehen sie um (s. Table)
  function onKey(e) {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], s = table.spriteOf(e.target);
    if (!by || !s) return;
    e.preventDefault();
    if (table.held) return;
    if (s === pile.at(-1)) unpile();
    lift(s);
    lay(s, s.home.x + by[0] * w * .5, s.home.y + by[1] * w * .5, 0);
  }

  root.replaceChildren();
  pile.forEach((s) => table.add(s));
  measure();
  pile.forEach((s, i) => {
    const at = inPile(i);
    s.flip.jump(180);
    s.placeAt({ ...at, x: -w }); // der Stapel kommt von links auf den Tisch
    s.moveTo(at);
  });
  refresh();

  // Dreht man das Gerät, bleibt alles ungefähr an seinem Platz
  const observer = new ResizeObserver(() => {
    const old = area, share = (v, a, b) => (b > a ? (v - a) / (b - a) : .5);
    measure();
    if (Object.keys(area).every((k) => area[k] === old[k])) return;
    carry.clear();
    for (const s of order) {
      const i = pile.indexOf(s);
      const at = i >= 0 ? inPile(i) : {
        x: area.left + share(s.home.x, old.left, old.right) * (area.right - area.left),
        y: area.top + share(s.home.y, old.top, old.bottom) * (area.bottom - area.top), angle: s.home.angle,
      };
      if (!s.drag) s.placeAt(at);
      s.moveTo(at);
    }
    table.refresh();
  });
  observer.observe(root);
  root.addEventListener("keydown", onKey);
  shuffle.addEventListener("click", collect);
  rest.addEventListener("click", raise);
  return () => {
    observer.disconnect();
    root.removeEventListener("keydown", onKey);
    shuffle.removeEventListener("click", collect);
    rest.removeEventListener("click", raise);
    rest.hidden = true;
    table.destroy();
  };
}
