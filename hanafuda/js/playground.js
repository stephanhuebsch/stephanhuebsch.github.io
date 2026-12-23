// Spielwiese in der Großansicht: Links liegt der gemischte Stapel, verdeckt. Man zieht Karten herunter, wirft sie über den
// Tisch und dreht sie mit einem Tipp um. Nichts wird gezählt, jede Karte bleibt liegen, wo sie landet.
import { cardLabel, shuffled } from "./cards.js";
import { t } from "./i18n.js";
import { play } from "./sound.js";
import { CardSprite, RATIO, Table } from "./table.js";

const FAR = 2; // hier fliegen geworfene Karten weiter als im Spiel, dort sollen sie ihren Platz treffen
const THICK = .0011; // Dicke einer Karte im Stapel, als Anteil ihrer Breite
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const crooked = (max) => (Math.random() * 2 - 1) * max; // Grad

// root: der Tisch · shuffle: Knopf zum Einsammeln und Mischen. Liefert stop()
export function startPlayground({ root, shuffle, cards }) {
  let pile = shuffled(cards).map((card) => new CardSprite(card)); // zuoberst die letzte
  let order = [...pile]; // alle Karten von unten nach oben
  let area = null; // hier darf die Mitte einer Karte liegen
  let w = 0;

  const table = new Table(root, {
    canGrab: (s) => !pile.includes(s) || s === pile.at(-1),
    onMove(s) { if (s === pile.at(-1)) { pile.pop(); refresh(); } },
    onDrop(s, at) {
      if (!at) return table.refresh(); // nur kurz hochgehoben
      const far = Math.hypot(at.throwX - at.x, at.throwY - at.y) * FAR / w;
      const x = at.x + (at.throwX - at.x) * FAR, y = at.y + (at.throwY - at.y) * FAR;
      lay(s, x, y, crooked(3 + Math.min(14, far * 4)));
      play("ablegen", { delay: far > .5 ? 170 : 40 });
    },
    onTap(s) {
      s.flip.to = s.flip.to ? 0 : 180;
      s.painted = false;
      play("umdrehen");
      refresh();
    },
    onHover() {}, onAway() {},
  });

  // Legt eine Karte zuoberst auf den Tisch
  function lay(s, x, y, angle) {
    order = [...order.filter((c) => c !== s), s];
    s.moveTo({ ...inside(x, y), angle });
    refresh();
  }
  const inside = (x, y) => ({ x: clamp(x, area.left, area.right), y: clamp(y, area.top, area.bottom) });
  const inPile = (i) => ({ x: area.pile, y: (area.top + area.bottom) / 2 + (pile.length / 2 - i) * w * THICK, angle: 0 });

  function refresh() {
    order.forEach((s, z) => {
      if (s.z !== z) { s.z = z; s.painted = false; }
      const deep = pile.length - 1 - pile.indexOf(s), stacked = pile.includes(s), up = !s.flip.to;
      // Vom Stapel sind nur ein paar Kanten zu sehen; der Rest spart sich das Zeichnen
      s.el.classList.toggle("flat", stacked && deep < pile.length - 1);
      s.el.classList.toggle("buried", stacked && deep > 1 && deep < pile.length - 2 && deep % 5 > 0);
      s.el.tabIndex = stacked && deep ? -1 : 0;
      s.el.setAttribute("aria-hidden", String(stacked && deep > 0));
      s.el.setAttribute("aria-label", up ? cardLabel(s.card) : t("faceDown"));
    });
    table.refresh();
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
    pile = shuffled(order);
    order = [...pile];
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
    if (s === pile.at(-1)) pile.pop();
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
  return () => {
    observer.disconnect();
    root.removeEventListener("keydown", onKey);
    shuffle.removeEventListener("click", collect);
    table.destroy();
  };
}
