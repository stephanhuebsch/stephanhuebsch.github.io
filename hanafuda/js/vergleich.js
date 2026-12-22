// Vergleichsseite: dieselben fünf Karten und Plätze, bewegt von verschiedenen Libraries.
//
// Die Szene kennt die Spielregeln (wo liegt was, welcher Platz ist frei), der Adapter nur die
// Bewegung. Jeder Adapter benutzt seine Library so, wie sie gedacht ist:
//   go(card, spot)  Karte dorthin gleiten lassen; spot = { x, y, angle } (Kartenmitte)
//   destroy()       aufräumen
// und meldet der Szene grab(card), hover(x, y) und release(card, { x, y, vx, vy }) → Zielplatz.
import { DECK, shuffled } from "./cards.js";
import { applyBackground, renderFace } from "./designs.js";
import { measure, nearest } from "./layout.js";
import { CardSprite, Table } from "./table.js";

const $ = (id) => document.getElementById(id);
const clamp = (v, max) => Math.max(-max, Math.min(max, v));
const swing = (vx) => clamp(vx * .008, 9); // Drehung beim Ziehen, wie im Spiel
const SPRING = { stiffness: 260, damping: 27 };
const TURN = { stiffness: 220, damping: 20 };

const vendor = (file) => new URL(`../vendor/physics/${file}`, import.meta.url).href;
const scripts = new Map();
function loadScript(file) {
  if (!scripts.has(file)) {
    scripts.set(file, new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = vendor(file);
      s.onload = resolve;
      s.onerror = () => { scripts.delete(file); reject(new Error(`${file} konnte nicht geladen werden`)); };
      document.head.append(s);
    }));
  }
  return scripts.get(file);
}

/* ---------- Adapter ---------- */

function own(scene) {
  const bySprite = new Map();
  const table = new Table(scene.root, {
    canGrab: () => true,
    onMove: (s) => { scene.grab(bySprite.get(s)); scene.hover(s.x.value, s.y.value); },
    onDrop(s, at) {
      if (at) scene.release(bySprite.get(s), { x: at.x, y: at.y, throwX: at.throwX, throwY: at.throwY });
      else scene.release(bySprite.get(s), { x: s.x.value, y: s.y.value });
    },
    onTap() {},
    onHover() {},
  });
  for (const card of scene.cards) {
    card.sprite = new CardSprite(card.data);
    card.el = card.sprite.el;
    bySprite.set(card.sprite, card);
    table.add(card.sprite);
    card.sprite.placeAt(card.spot);
    card.sprite.moveTo(card.spot);
  }
  table.refresh();
  return {
    go(card, spot) { card.sprite.moveTo(spot); table.refresh(); },
    destroy: () => table.destroy(),
  };
}

function motion(scene) {
  const { animate, drag } = window.Motion;
  const spring = { type: "spring", ...SPRING };
  const stops = scene.cards.map((card) => {
    const el = scene.build(card);
    animate(el, { x: card.spot.x, y: card.spot.y, rotate: card.spot.angle }, { duration: 0 });
    return drag(el, {
      momentum: false,
      onStart: () => scene.grab(card),
      onMove: (_, info) => {
        const c = scene.center(card);
        scene.hover(c.x, c.y);
        animate(el, { rotate: swing(info.velocity.x) }, { type: "spring", ...TURN });
      },
      onEnd: (_, info) => scene.release(card, { ...scene.center(card), vx: info.velocity.x, vy: info.velocity.y }),
    });
  });
  return {
    // Motion kennt die Geschwindigkeit der Karte und nimmt sie von selbst in die Feder mit
    go: (card, spot) => { animate(card.el, { x: spot.x, y: spot.y, rotate: spot.angle }, spring); },
    destroy: () => stops.forEach((stop) => stop()),
  };
}

function interactjs(scene) {
  const { interact } = window;
  const paint = (card) => { card.el.style.translate = `${card.x}px ${card.y}px`; };
  const TURN_CSS = "rotate .2s ease-out";
  const all = scene.cards.map((card) => {
    const el = scene.build(card);
    Object.assign(card, { x: card.spot.x, y: card.spot.y, aim: null, done: true });
    paint(card);
    el.style.rotate = `${card.spot.angle}deg`;
    const commit = () => {
      if (card.done) return;
      card.done = true;
      const target = card.aim || { x: card.x, y: card.y };
      scene.release(card, target, true);
      el.style.rotate = `${card.spot.angle}deg`;
    };
    return interact(el).draggable({
      // Schwung und Auslaufen auf den Zielpunkt übernimmt interact.js
      inertia: { resistance: 14, minSpeed: 150, endSpeed: 30, smoothEndDuration: 280 },
      modifiers: [interact.modifiers.snap({
        endOnly: true,
        targets: [(x, y) => {
          const box = scene.root.getBoundingClientRect();
          const offX = card.grabX + box.left, offY = card.grabY + box.top;
          // Erst der Platz unter der Karte, dann der, auf den der Schwung zielt
          if (!card.done) {
            const here = scene.preview(card, card.x, card.y);
            card.aim = here.slot ? here : scene.preview(card, x - offX, y - offY);
          }
          return { x: card.aim.x + offX, y: card.aim.y + offY, range: Infinity };
        }],
      })],
      listeners: {
        start(e) {
          const c = scene.center(card); // auch mitten in einer Bewegung greifbar
          const box = scene.root.getBoundingClientRect();
          Object.assign(card, { x: c.x, y: c.y, aim: null, done: false });
          card.grabX = e.clientX0 - box.left - c.x;
          card.grabY = e.clientY0 - box.top - c.y;
          el.style.transition = TURN_CSS;
          paint(card);
          scene.grab(card);
        },
        move(e) {
          card.x += e.dx;
          card.y += e.dy;
          paint(card);
          if (card.done) return;
          scene.hover(card.x, card.y);
          el.style.rotate = `${swing(e.velocityX)}deg`;
        },
        inertiastart: commit,
        end: commit,
      },
    }).on("draginertiastart", commit);
  });
  return {
    // Eigene Bewegungen kennt interact.js nicht, hier hilft eine CSS-Transition
    go(card, spot) {
      card.x = spot.x;
      card.y = spot.y;
      card.el.style.transition = `translate .35s cubic-bezier(.2,.8,.2,1), ${TURN_CSS}`;
      card.el.style.rotate = `${spot.angle}deg`;
      paint(card);
    },
    destroy: () => all.forEach((i) => i.unset()),
  };
}

// Dieselbe Feder als CSS-Kurve: Ausschlag 0 → 1 über SPRING_MS
const SPRING_MS = 700;
const springCurve = (() => {
  const decay = SPRING.damping / 2;
  const w = Math.sqrt(SPRING.stiffness - decay * decay);
  const at = (t) => 1 - Math.exp(-decay * t) * (Math.cos(w * t) + (decay / w) * Math.sin(w * t));
  return `linear(${Array.from({ length: 43 }, (_, i) => (i === 42 ? 1 : at((i / 42) * SPRING_MS / 1000)).toFixed(4)).join(", ")})`;
})();

function kinesisjs(scene) {
  const { kinesis } = window.Kinesis;
  const targets = scene.cards.map((card) => {
    // Kinesis federt immer zum Ruheort des Elements zurück. Darum zwei Ebenen: außen der
    // Ruheort (Platz oder Hand), innen die Karte, die Kinesis bewegt. Beide folgen derselben
    // Feder, zusammen ergibt das eine gerade Bewegung zum neuen Ziel.
    const el = scene.build(card, "drag");
    el.style.translate = `${card.spot.x}px ${card.spot.y}px`;
    el.style.rotate = `${card.spot.angle}deg`;
    el.style.transition = "rotate .25s ease-out";
    const target = kinesis(el.querySelector(".drag"), { drag: "both", release: "return", tilt: 12, area: "self", motion: [SPRING.stiffness, SPRING.damping] });
    // Die Ereignisse melden den Versatz zum Ruheort; „dragend“ meldet schon wieder 0
    let x = card.spot.x, y = card.spot.y;
    target.on("dragstart", () => { el.style.rotate = "0deg"; scene.grab(card); });
    target.on("drag", (d) => {
      x = card.spot.x + d.x;
      y = card.spot.y + d.y;
      scene.hover(x, y);
    });
    target.on("dragend", (d) => scene.release(card, { x, y, vx: d.velocityX, vy: d.velocityY }));
    return target;
  });
  return {
    go(card, spot) {
      const from = getComputedStyle(card.el).translate;
      const to = `${spot.x}px ${spot.y}px`;
      card.el.style.translate = to;
      card.el.style.rotate = `${spot.angle}deg`;
      card.glide?.cancel();
      card.glide = card.el.animate([{ translate: from }, { translate: to }], { duration: SPRING_MS, easing: springCurve });
    },
    destroy: () => targets.forEach((t) => t.destroy()),
  };
}

function lagrangian(scene, lib) {
  const { draggable, getValue, set } = lib;
  const drags = scene.cards.map((card) => {
    const el = scene.build(card);
    set(el, { x: card.spot.x, y: card.spot.y, rotate: card.spot.angle });
    return draggable(el, {
      inertia: false,
      onStart: () => scene.grab(card),
      onMove(info) {
        scene.hover(info.x, info.y);
        getValue(el, "rotate").to(swing(info.velocityX), TURN);
      },
      // Direkt nach onEnd startet draggable sein eigenes Auslaufen; die Feder löst es ab
      onEnd: (info) => queueMicrotask(() => {
        card.speed = [clamp(info.velocityX, 3000), clamp(info.velocityY, 3000)];
        scene.release(card, { x: info.x, y: info.y, vx: info.velocityX, vy: info.velocityY });
      }),
    });
  });
  return {
    go(card, spot) {
      const [vx, vy] = card.speed || [];
      card.speed = null;
      getValue(card.el, "x").to(spot.x, { ...SPRING, velocity: vx });
      getValue(card.el, "y").to(spot.y, { ...SPRING, velocity: vy });
      getValue(card.el, "rotate").to(spot.angle, TURN);
    },
    destroy: () => drags.forEach((d) => d.destroy()),
  };
}

function matterjs(scene) {
  const { Bodies, Body, Composite, Constraint, Engine } = window.Matter;
  const engine = Engine.create({ gravity: { x: 0, y: 0 } });
  const abort = new AbortController();
  const opt = { signal: abort.signal };
  const { cardW, cardH } = scene.size;
  const rad = Math.PI / 180;
  let hand = null; // { card, link, id, x, y, vx, vy }

  for (const card of scene.cards) {
    const el = scene.build(card);
    card.body = Bodies.rectangle(card.spot.x, card.spot.y, cardW, cardH, {
      angle: card.spot.angle * rad, frictionAir: .16, collisionFilter: { mask: 0 },
    });
    card.anchor = Constraint.create({ pointA: { x: card.spot.x, y: card.spot.y }, bodyB: card.body, length: 0, stiffness: .035, damping: .06 });
    Composite.add(engine.world, [card.body, card.anchor]);
    el.addEventListener("pointerdown", (e) => {
      if (hand || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      const box = scene.root.getBoundingClientRect();
      const x = e.clientX - box.left, y = e.clientY - box.top;
      // Die Karte hängt genau an der Stelle am Zeiger, an der man sie gegriffen hat, und pendelt
      const link = Constraint.create({ pointA: { x, y }, bodyB: card.body, pointB: { x: x - card.body.position.x, y: y - card.body.position.y }, length: 0, stiffness: .35, damping: .12 });
      Composite.remove(engine.world, card.anchor);
      Composite.add(engine.world, link);
      hand = { card, link, id: e.pointerId, left: box.left, top: box.top };
      scene.grab(card);
    }, opt);
    const move = (e) => {
      if (hand?.card !== card || e.pointerId !== hand.id) return;
      hand.link.pointA = { x: e.clientX - hand.left, y: e.clientY - hand.top };
      scene.hover(card.body.position.x, card.body.position.y);
    };
    const drop = (e) => {
      if (hand?.card !== card || e.pointerId !== hand.id) return;
      Composite.remove(engine.world, hand.link);
      Composite.add(engine.world, card.anchor);
      hand = null;
      const { position: p, velocity: v } = card.body; // Matter rechnet in px je 1/60 s
      scene.release(card, { x: p.x, y: p.y, vx: v.x * 60, vy: v.y * 60 });
    };
    el.addEventListener("pointermove", move, opt);
    el.addEventListener("pointerup", drop, opt);
    el.addEventListener("pointercancel", drop, opt);
  }

  const STEP = 1000 / 120;
  let last = performance.now(), rest = 0, frame = 0;
  const tick = (now) => {
    rest = Math.min(rest + now - last, 100);
    last = now;
    for (; rest >= STEP; rest -= STEP) {
      for (const card of scene.cards) {
        const want = hand?.card === card ? 0 : card.spot.angle * rad;
        Body.setAngularVelocity(card.body, card.body.angularVelocity * .94 + (want - card.body.angle) * .012);
      }
      Engine.update(engine, STEP);
    }
    for (const card of scene.cards) {
      const { position: p, angle } = card.body;
      card.el.style.transform = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) rotate(${angle.toFixed(4)}rad)`;
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return {
    go(card, spot) { card.anchor.pointA = { x: spot.x, y: spot.y }; },
    destroy() {
      cancelAnimationFrame(frame);
      abort.abort();
      Composite.clear(engine.world, false);
      Engine.clear(engine);
    },
  };
}

const LIBS = [
  { id: "eigenbau", name: "Eigenbau", facts: "ohne Library, js/table.js",
    text: "Karte klebt am Zeiger, neigt sich mit der Bewegung und federt mit Schwung zum Ziel. Läuft im Testspiel.",
    load: async () => own },
  { id: "motion", name: "Motion", facts: "15.0.3, MIT, 72 kB gzip",
    text: "Ziehen, Schwung und Federn aus einer Hand. Hier stecken Federn mit denselben Werten wie im Eigenbau, ohne Neigung.",
    load: async () => { await loadScript("motion-15.0.3.js"); return motion; } },
  { id: "interact", name: "interact.js", facts: "1.10.29, MIT, 29 kB gzip",
    text: "Stark bei Gesten, Einrasten und Auslaufen. Keine Federn: Rücken die anderen Karten nach, macht das CSS.",
    load: async () => { await loadScript("interact-1.10.29.min.js"); return interactjs; } },
  { id: "kinesis", name: "Kinesis", facts: "2.0.0, MIT, 16 kB gzip",
    text: "Neigung zum Zeiger und Zurückfedern fast geschenkt. Ein neues Ziel beim Loslassen ist nicht vorgesehen und braucht einen Umweg.",
    load: async () => { await loadScript("kinesis-2.0.0.global.js"); return kinesisjs; } },
  { id: "lagrangian", name: "Lagrangian", facts: "2.0.0, MIT, 19 kB gzip",
    text: "Ziehen und exakt berechnete Federn, dieselben Werte wie im Eigenbau. Sehr junges Projekt, kaum verbreitet.",
    load: async () => { const lib = await import(vendor("lagrangian-2.0.0.js")); return (scene) => lagrangian(scene, lib); } },
  { id: "matter", name: "matter.js", facts: "0.20.0, MIT, 26 kB gzip",
    text: "Echte Starrkörper-Physik: Die Karte pendelt um den Griffpunkt. Ziehen und Zeichnen muss man selbst anbinden.",
    load: async () => { await loadScript("matter-0.20.0.min.js"); return matterjs; } },
];

/* ---------- Szene ---------- */

const root = $("table");
const data = shuffled(DECK).slice(0, 5);
let scene = null;

function createScene(adapterFactory) {
  root.replaceChildren();
  const size = measure(root, (wide) => (wide ? [5] : [3, 2]));
  const slots = size.slots.map((spot) => {
    const node = document.createElement("div");
    node.className = "slot";
    node.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
    root.append(node);
    return { ...spot, node, card: null };
  });
  const cards = data.map((d) => ({ data: d, slot: null }));
  let hand = [...cards];
  let target = null;
  let adapter = null;

  const spotOf = (card) => (card.slot ? { x: card.slot.x, y: card.slot.y, angle: 0, z: 1 } : size.hand(hand.indexOf(card), hand.length));
  const find = (card, x, y) => nearest(slots, x, y, size.cardW * .85, (s) => !s.card || s.card === card);
  const handIndex = (card, x) => hand.filter((c) => c !== card && c.spot.x < x).length;

  function aim(slot) {
    if (slot === target) return;
    target?.node.classList.remove("target");
    slot?.node.classList.add("target");
    target = slot;
  }

  const self = {
    root, size, cards,

    // Kartenelement wie im Spiel; inner fügt eine Zwischenebene ein
    build(card, inner) {
      const el = document.createElement("div");
      el.className = "card lab";
      const shadow = document.createElement("div");
      shadow.className = "shadow";
      const body = document.createElement("div");
      body.className = "body";
      body.append(renderFace(card.data));
      if (inner) {
        const layer = document.createElement("div");
        layer.className = inner;
        layer.append(shadow, body);
        el.append(layer);
      } else el.append(shadow, body);
      el.style.zIndex = card.spot.z;
      root.append(el);
      card.el = el;
      return el;
    },

    // Sichtbare Kartenmitte, auch mitten in einer Animation
    center(card) {
      const a = (card.el.querySelector(".drag") || card.el).getBoundingClientRect();
      const b = root.getBoundingClientRect();
      return { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top };
    },

    grab(card) {
      if (card.held) return;
      card.held = true;
      clearTimeout(card.timer);
      if (!card.sprite) {
        card.el.classList.add("held");
        card.el.style.zIndex = 1000;
      }
    },

    hover: (x, y) => aim(find(cards.find((c) => c.held), x, y)),

    // Wohin fiele die Karte, ließe man sie hier los?
    preview(card, x, y) {
      const slot = find(card, x, y);
      if (slot) return { x: slot.x, y: slot.y, slot };
      const inHand = hand.includes(card);
      return { ...size.hand(handIndex(card, x), hand.length + (inHand ? 0 : 1)), slot: null };
    },

    // Loslassen. moved: der Adapter bringt diese Karte selbst ans Ziel.
    release(card, { x, y, vx = 0, vy = 0, throwX = x + clamp(vx, 2500) * .09, throwY = y + clamp(vy, 2500) * .09 }, moved = false) {
      card.held = false;
      aim(null);
      const slot = find(card, x, y) || find(card, throwX, throwY);
      const index = handIndex(card, x);
      if (card.slot) card.slot.card = null;
      hand = hand.filter((c) => c !== card);
      card.slot = slot;
      if (slot) slot.card = card;
      else hand.splice(index, 0, card);
      if (!card.sprite) {
        card.el.classList.remove("held");
        card.el.style.zIndex = 500;
        card.timer = setTimeout(() => { card.el.style.zIndex = card.spot.z; }, 350);
      }
      for (const c of cards) {
        const spot = spotOf(c);
        const same = c.spot.x === spot.x && c.spot.y === spot.y && c.spot.angle === spot.angle;
        c.spot = spot;
        if (c.held || (c === card ? moved : same)) continue;
        if (c !== card && !c.sprite) c.el.style.zIndex = spot.z;
        adapter.go(c, spot);
      }
    },

    destroy() {
      cards.forEach((c) => clearTimeout(c.timer));
      adapter.destroy();
      root.replaceChildren();
    },
  };
  for (const card of cards) card.spot = spotOf(card);
  adapter = adapterFactory(self);
  return self;
}

let wanted = 0;
async function show(lib) {
  const ticket = ++wanted;
  for (const b of $("tabs").children) b.setAttribute("aria-pressed", String(b.dataset.lib === lib.id));
  $("info").replaceChildren(Object.assign(document.createElement("strong"), { textContent: `${lib.name} (${lib.facts}). ` }), lib.text);
  history.replaceState(null, "", `#${lib.id}`);
  try {
    const factory = await lib.load();
    if (ticket !== wanted) return;
    scene?.destroy();
    scene = null;
    scene = createScene(factory);
  } catch (err) {
    if (ticket !== wanted) return;
    console.error(err);
    $("info").textContent = `${lib.name} ließ sich nicht starten: ${err.message}`;
  }
}

applyBackground();
for (const lib of LIBS) {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.lib = lib.id;
  b.textContent = lib.name;
  b.addEventListener("click", () => show(lib));
  $("tabs").append(b);
}
const current = () => LIBS.find((l) => `#${l.id}` === location.hash) || LIBS[0];
let timer = 0, width = root.clientWidth, height = root.clientHeight;
new ResizeObserver(() => {
  if (root.clientWidth === width && root.clientHeight === height) return;
  width = root.clientWidth;
  height = root.clientHeight;
  clearTimeout(timer);
  timer = setTimeout(() => show(current()), 150);
}).observe(root);
show(current());
