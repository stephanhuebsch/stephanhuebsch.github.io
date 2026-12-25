// Die Kartenhand auf der Startseite: greifen, werfen und umsortieren wie im Spiel. Ablegen kann
// man nirgends, darum federt jede Karte in den Fächer zurück. Die Hand wird Karte für Karte von
// unten ausgeteilt, jede mit ihrem Klang, beim Öffnen der Seite und nach einem Wechsel des Kartendesigns. Beim ersten
// Laden bleibt das still: Vor der ersten Berührung spielt der Browser nichts (s. start() in sound.js), nach einem Spiel aber schon.
import { painted } from "./foil.js";
import { cardBox } from "./layout.js";
import { play } from "./sound.js";
import * as store from "./store.js";
import { CardSprite, RATIO, Table } from "./table.js";

const SPREAD = 11; // Grad zwischen zwei Karten
const PIVOT = 2.1; // Drehpunkt des Fächers unter der Kartenmitte, in Kartenhöhen
const DEAL_GAP = 130; // Millisekunden zwischen zwei Karten

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export function startHomeHand(root, cards, onLook) {
  let hand = cards.map((card) => new CardSprite(card));
  let sorted = hand; // Reihenfolge, bevor die Karte in der Hand gegriffen wurde
  let raised = null; // angetippt
  let hovered = null;
  let cardH = 0;
  let base = null; // Mitte der mittleren Karte
  let width = 0, height = 0;
  const waiting = new Set(); // noch nicht ausgeteilt, liegen unter dem Bildschirmrand
  let run = 0; // zählt die Austeilungen, damit eine neue die alte abbricht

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
    onDrop() {
      play("zurueck");
      layout();
      if (hand.some((s, i) => s !== sorted[i])) store.reach("hand");
      sorted = hand;
    },
    onTap(s) { // erster Tap hebt an, der zweite zeigt die Karte groß, die anderen liegen daneben
      const again = raised === s;
      raised = again ? null : s;
      if (!again) play("greifen");
      layout();
      if (again) onLook(hand, hand.indexOf(s));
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
  function spot(s, i, rest = false) {
    if (!rest && waiting.has(s)) return { x: base.x, y: base.y + cardH * 1.6, angle: 0, z: 10 + i };
    const angle = (i - (hand.length - 1) / 2) * SPREAD;
    const out = PIVOT + (rest ? 0 : s === raised ? .25 : s === hovered ? .08 : 0);
    const rad = angle * Math.PI / 180;
    return { x: base.x + Math.sin(rad) * out * cardH, y: base.y + (PIVOT - Math.cos(rad) * out) * cardH, angle, z: 10 + i };
  }

  function layout() {
    if (!base) return; // ausgeblendet
    hand.forEach((s, i) => s.moveTo(spot(s, i)));
    table.refresh();
  }

  // free: Promise, auf das die neuen Karten warten, solange noch etwas vor der Hand liegt
  async function deal(free) {
    const me = ++run;
    hand.forEach((s) => waiting.add(s));
    if (!free) hand.forEach((s, i) => { if (base) s.placeAt(spot(s, i)); s.paint(); }); // erstes Austeilen
    layout();
    if (free) { // die alten Karten sinken erst weg
      await wait(calm.matches ? 0 : 380);
      if (me !== run) return;
      hand.forEach((s) => s.redraw());
      await free;
    }
    // Ohne fertige Bilder flögen leere Karten ein; nach einer Sekunde dann eben doch
    await painted(root, 1000);
    for (const s of [...hand]) {
      if (me !== run) return;
      waiting.delete(s);
      if (!calm.matches) s.y.velocity = -cardH * 26; // Schwung: etwas zu hoch, dann in den Fächer
      layout();
      play("austeilen", { gain: .5, delay: 90 });
      if (!calm.matches) await wait(DEAL_GAP);
    }
  }

  function measure() {
    width = root.clientWidth;
    height = root.clientHeight;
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
    if (root.clientWidth === width && root.clientHeight === height) return;
    measure();
    if (!base) return;
    hand.forEach((s, i) => { if (!s.drag) s.placeAt(spot(s, i)); });
    layout();
  });
  observer.observe(root);
  deal();

  return {
    // Liegt das Blatt mit dieser Unterkante über der Hand?
    under(bottom) { return !!base && root.getBoundingClientRect().top + base.y - cardH / 2 < bottom; },
    boxes: () => (base ? hand.map((s, i) => cardBox(root, spot(s, i, true), cardH / RATIO)) : []),
    // Zeigt diese Karte groß, wie nach dem zweiten Tap; more geht an onLook
    show(id, more) {
      const s = hand.find((c) => c.card.id === id);
      if (s) onLook(hand, hand.indexOf(s), more);
    },
    rename() { hand.forEach((s) => s.rename()); },
    redraw(free = Promise.resolve()) { deal(free); },
    destroy() {
      run++;
      observer.disconnect();
      table.destroy();
      root.replaceChildren();
    },
  };
}
