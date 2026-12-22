// Testspiel: fünf Karten auf der Hand, fünf Plätze auf dem Tisch. Liegt alles, ist gewonnen.
// Es dient dazu, die Handhabung der Karten auszuprobieren; Koi-Koi baut später auf table.js auf.
import { DECK, cardLabel, shuffled } from "./cards.js";
import { t } from "./i18n.js";
import { cardBox, measure, nearest } from "./layout.js";
import { CardSprite, Table } from "./table.js";

const COUNT = 5;

export function startProbe(root, { onStatus, onCard, onLook, onWin }) {
  const slots = [];
  let hand = [];
  let selected = null, hovered = null, target = null;
  let size = null;
  let over = false;
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  root.replaceChildren();
  for (let i = 0; i < COUNT; i++) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "slot";
    root.append(node);
    const slot = { node, sprite: null, x: 0, y: 0 };
    node.addEventListener("click", () => { if (selected && !slot.sprite) place(selected, slot); });
    slots.push(slot);
  }

  const table = new Table(root, {
    canGrab: (s) => !over && hand.includes(s),
    onMove(s) {
      select(null);
      aim(nearestSlot(s.x.value, s.y.value));
      if (!target) reorder(s);
    },
    onDrop(s, at) {
      aim(null);
      const under = at && nearestSlot(at.x, at.y);
      const slot = under || (at && nearestSlot(at.throwX, at.throwY));
      if (slot) place(s, slot, !under);
      else layoutHand();
    },
    onTap(s, byKeyboard) {
      if (selected === s) { // zweiter Tap: groß ansehen
        select(null);
        onLook(s);
        return;
      }
      select(s);
      if (byKeyboard && selected) slots.find((x) => !x.sprite)?.node.focus();
    },
    onLook(s) {
      if (selected) select(null);
      else if (!over) onLook(s);
    },
    onAway(node) { // freie Plätze nehmen die gewählte Karte an, alles andere legt sie zurück
      if (!slots.some((slot) => slot.node === node && !slot.sprite)) select(null);
    },
    onHover(s) {
      const next = s && hand.includes(s) ? s : null;
      if (next === hovered) return;
      hovered = next;
      layoutHand();
    },
  });

  function layout() {
    size = measure(root, (wide) => (wide ? [5] : [3, 2]));
    slots.forEach((slot, i) => {
      Object.assign(slot, size.slots[i]);
      slot.node.style.transform = `translate(${slot.x}px, ${slot.y}px)`;
      slot.sprite?.moveTo({ x: slot.x, y: slot.y, angle: slot.angle, z: 1 });
    });
    layoutHand();
  }

  function layoutHand() {
    hand.forEach((s, i) => {
      const spot = size.hand(i, hand.length);
      if (s === selected) { spot.y -= size.cardH * .2; spot.angle = 0; }
      else if (s === hovered) spot.y -= size.cardH * .08;
      s.moveTo(spot);
      s.el.setAttribute("aria-pressed", String(s === selected));
    });
    table.refresh();
  }

  // Zieht man eine Karte über die Hand, machen die anderen Platz
  function reorder(s) {
    if (s.y.value < size.handTop) return;
    const rest = hand.filter((c) => c !== s);
    const index = rest.filter((c) => c.home.x < s.x.value).length;
    if (hand.indexOf(s) === index) return;
    rest.splice(index, 0, s);
    hand = rest;
    layoutHand();
  }

  const nearestSlot = (x, y) => nearest(slots, x, y, size.cardW * .85, (slot) => !slot.sprite);

  function aim(slot) {
    if (slot === target) return;
    target?.node.classList.remove("target");
    slot?.node.classList.add("target");
    target = slot;
  }

  function select(s) {
    if (selected === s) return;
    selected = s;
    root.classList.toggle("choosing", !!s);
    status();
    layoutHand();
  }

  function place(s, slot, thrown = false) {
    if (over || slot.sprite) return;
    const keyboard = document.activeElement === slot.node;
    hand = hand.filter((c) => c !== s);
    if (hovered === s) hovered = null;
    slot.sprite = s;
    slot.angle = (Math.random() - .5) * 3; // von Hand hingelegt, nicht ausgerichtet
    slot.node.classList.add("filled");
    slot.node.disabled = true;
    nameSlots();
    s.el.classList.add("placed");
    s.el.tabIndex = -1;
    s.el.removeAttribute("aria-pressed");
    s.el.setAttribute("aria-hidden", "true"); // der Platz nennt die Karte schon
    s.moveTo({ x: slot.x, y: slot.y, angle: slot.angle, z: 1 });
    s.flying = true;
    selected = null;
    root.classList.remove("choosing");
    layoutHand();
    navigator.vibrate?.(10);
    onCard(s.card, thrown);
    if (keyboard) hand[0]?.el.focus();
    status();
    if (slots.every((x) => x.sprite)) finish();
  }

  function nameSlots() {
    slots.forEach(({ node, sprite }, i) => node.setAttribute("aria-label", sprite ? t("slotTaken", cardLabel(sprite.card)) : t("slotEmpty", i + 1)));
  }

  function status() {
    if (selected) return onStatus(t("tapAgain"));
    const n = slots.filter((x) => !x.sprite).length;
    onStatus(n === COUNT ? t("placeAll") : n ? t("cardsLeft", n) : t("allPlaced"));
  }

  function finish() {
    over = true;
    slots.forEach(({ sprite }, i) => {
      later(() => { sprite.lift.to = 1; table.refresh(); }, 450 + i * 90);
      later(() => { sprite.lift.to = 0; table.refresh(); }, 640 + i * 90);
    });
    later(onWin, 1500);
  }

  function deal() {
    hand = shuffled(DECK).slice(0, COUNT).map((card) => new CardSprite(card));
    const deck = { x: size.centerX, y: -size.cardH * 1.2 - 60 };
    hand.forEach((s, i) => {
      table.add(s);
      s.placeAt(deck);
      s.flip.jump(180);
      s.moveTo({ ...deck, z: 10 + i });
      s.paint();
    });
    const all = hand;
    hand = [];
    all.forEach((s, i) => later(() => {
      hand.push(s);
      s.flip.to = 0;
      s.flying = true;
      layoutHand();
    }, 120 + i * 110));
    status();
  }

  const observer = new ResizeObserver(layout);
  nameSlots();
  layout();
  deal();
  observer.observe(root);

  return {
    // Alles, wo Karten liegen können; dort darf kein Tablett sein
    boxes: () => [
      ...size.slots.map((slot) => cardBox(root, slot, size.cardW)),
      ...Array.from({ length: COUNT }, (_, i) => cardBox(root, size.hand(i, COUNT), size.cardW, size.cardH * .2)),
    ],
    redraw() { table.sprites.forEach((s) => s.redraw()); },
    rename() { table.sprites.forEach((s) => s.rename()); nameSlots(); status(); }, // nach einem Sprachwechsel
    destroy() {
      observer.disconnect();
      timers.forEach(clearTimeout);
      table.destroy();
      root.replaceChildren();
    },
  };
}
