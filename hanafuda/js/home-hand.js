// Die Kartenhand auf der Startseite: greifen, werfen und umsortieren wie im Spiel. Ablegen kann
// man nirgends, darum federt jede Karte in den Fächer zurück.
import { CardSprite, RATIO, Table } from "./table.js";

const SPREAD = 11; // Grad zwischen zwei Karten
const PIVOT = 2.1; // Drehpunkt des Fächers unter der Kartenmitte, in Kartenhöhen

export function startHomeHand(root, cards, onLook) {
  let hand = cards.map((card) => new CardSprite(card));
  let raised = null; // angetippt
  let hovered = null;
  let cardH = 0;
  let base = null; // Mitte der mittleren Karte

  const table = new Table(root, {
    canGrab: () => true,
    onMove(s) {
      raised = null;
      if (s.y.value < base.y - cardH) return;
      const rest = hand.filter((c) => c !== s);
      const index = rest.filter((c) => c.home.x < s.x.value).length;
      if (hand.indexOf(s) === index) return;
      rest.splice(index, 0, s);
      hand = rest;
      layout();
    },
    onDrop: layout,
    onTap(s) { // erster Tap hebt an, der zweite zeigt die Karte groß
      const again = raised === s;
      raised = again ? null : s;
      layout();
      if (again) onLook(s);
    },
    onAway() {
      if (!raised) return;
      raised = null;
      layout();
    },
    onHover(s) {
      if (s === hovered) return;
      hovered = s;
      layout();
    },
  });

  // Fächer um einen Drehpunkt unterhalb des Bildschirms; hervorgehobene Karten rücken nach außen
  function spot(s, i) {
    const angle = (i - (hand.length - 1) / 2) * SPREAD;
    const out = PIVOT + (s === raised ? .25 : s === hovered ? .08 : 0);
    const rad = angle * Math.PI / 180;
    return { x: base.x + Math.sin(rad) * out * cardH, y: base.y + (PIVOT - Math.cos(rad) * out) * cardH, angle, z: 10 + i };
  }

  function layout() {
    if (!base) return; // ausgeblendet
    hand.forEach((s, i) => s.moveTo(spot(s, i)));
    table.refresh();
  }

  function measure() {
    const cardW = hand[0].el.offsetWidth;
    if (!cardW) return; // ausgeblendet (sehr niedriger Bildschirm)
    cardH = cardW * RATIO;
    const safeB = parseFloat(getComputedStyle(root).paddingBottom) || 0;
    base = { x: root.clientWidth / 2, y: root.clientHeight - safeB - cardH * .085 };
  }

  for (const s of hand) {
    table.add(s);
    s.el.tabIndex = -1; // Spielerei: für Tastatur und Screenreader ohne Bedeutung
  }
  measure();
  const observer = new ResizeObserver(() => {
    measure();
    if (!base) return;
    hand.forEach((s, i) => { if (!s.drag) s.placeAt(spot(s, i)); });
    layout();
  });
  observer.observe(root);

  return {
    redraw() { hand.forEach((s) => s.redraw()); },
    destroy() {
      observer.disconnect();
      table.destroy();
      root.replaceChildren();
    },
  };
}
