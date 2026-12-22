// Auswahlseite für Fenster-Animationen (fenster.html). Die App läuft unverändert im iframe; hier werden nur
// showModal() und close() ihrer Fenster (.sheet) um eine Bewegung ergänzt.
const $ = (id) => document.getElementById(id);
const frame = $("app");

// ---------- Bewegungskurven ----------
const smooth = (t) => (t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const out = (t) => 1 - (1 - t) ** 3.2;
const spring = (swing) => (t) => (t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * Math.cos(swing * t));
// Keyframes entlang einer Kurve; make(p) bekommt den Fortschritt von 0 bis 1, beim Federn auch darüber
const along = (curve, make, n = 40) => Array.from({ length: n + 1 }, (_, i) => make(curve(i / n), i / n));

// ---------- Animationen ----------
// enter(b) liefert [Element, Keyframes, Optionen] je Teil. b: d = Fenster, w, h = seine Größe, x, y = Mitte des
// Knopfs relativ zur Fenstermitte, bw, bh = Größe des Knopfs, vh = Bildschirmhöhe, part(klasse) = Auflage.
// Ohne leave läuft dasselbe rückwärts, etwas schneller.
const ANIMATIONS = [
  { name: "Bisher", text: "Das Fenster ist sofort da, ohne Bewegung.", ms: 0, enter: () => [] },
  { name: "Einblenden", text: "Blendet ein und wächst dabei ein kleines Stück. Sehr zurückhaltend.", ms: 200,
    enter: ({ d }) => [[d, along(out, (p) => ({ opacity: p, transform: `scale(${.95 + .05 * p})` }))]] },
  { name: "Von unten", text: "Fährt von unten herein und federt am Ende leicht nach.", ms: 480,
    enter: ({ d, vh }) => [[d, along(spring(5), (p) => ({ transform: `translateY(${(1 - p) * vh}px)` }))]],
    leave: ({ d, vh }) => [[d, along((t) => t ** 2.4, (p) => ({ transform: `translateY(${p * vh}px)` }))]], back: 240 },
  { name: "Aus dem Knopf", text: "Wächst aus dem Knopf, den du angetippt hast, und kehrt beim Schließen dorthin zurück.", ms: 320,
    enter: ({ d, w, h, x, y, bw, bh }) => [[d, along(out, (p, t) => ({ opacity: Math.min(1, t * 5), transform: `translate(${x * (1 - p)}px, ${y * (1 - p)}px) scale(${bw / w + (1 - bw / w) * p}, ${bh / h + (1 - bh / h) * p})` }))]] },
  { name: "Karte umdrehen", text: "Eine verdeckte Karte kommt vom Knopf, dreht sich um und ist das Fenster.", ms: 560,
    enter: ({ d, w, h, x, y, part }) => {
      const turn = (p) => ({ transform: `translate(${x * (1 - p)}px, ${y * (1 - p)}px) perspective(1600px) rotateY(${180 * (1 - p)}deg) scale(${90 / w + (1 - 90 / w) * p}, ${148 / h + (1 - 148 / h) * p})` });
      return [[d, along(smooth, turn)], [part("rueckseite"), [{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0, offset: .501 }, { opacity: 0 }]]];
    } },
  { name: "Geworfene Karte", text: "Fliegt schräg herein wie eine Karte aus der Hand und federt in ihre Lage.", ms: 620,
    enter: ({ d, vh }) => [[d, along(spring(6), (p) => ({ transform: `translate(${(1 - p) * -120}px, ${(1 - p) * vh}px) rotate(${(1 - p) * 16}deg)` }))]],
    leave: ({ d, vh }) => [[d, along((t) => t ** 2.2, (p) => ({ transform: `translate(${p * 120}px, ${p * vh}px) rotate(${p * 12}deg)` }))]], back: 280 },
  { name: "Schiebetür", text: "Zwei Papiertüren schieben sich auseinander und geben den Inhalt frei.", ms: 560,
    enter: ({ d, part }) => {
      const slide = (way) => along(smooth, (p) => ({ transform: `translateX(${way * 101 * p}%)` })).map((k, i, a) => ({ ...k, offset: .22 + .78 * i / (a.length - 1) }));
      const door = (way) => [{ transform: "translateX(0)", offset: 0 }, ...slide(way)];
      return [[d, [{ opacity: 0, transform: "scale(.97)" }, { opacity: 1, transform: "none", offset: .22 }, { opacity: 1, transform: "none" }]], [part("tuer links"), door(-1)], [part("tuer rechts"), door(1)]];
    } },
  { name: "Rollbild", text: "Entrollt sich von oben nach unten wie ein Hängebild, mit einem Holzstab am unteren Ende.", ms: 520,
    enter: ({ d, h, part }) => {
      const way = h - 18;
      return [[d, [...along(smooth, (p) => ({ clipPath: `inset(-30px -30px ${(way * (1 - p)).toFixed(1)}px -30px)` })).map((k, i, a) => ({ ...k, offset: .9 * i / (a.length - 1) })), { clipPath: "inset(-30px -30px -40px -30px)" }]],
        [part("stab"), [...along(smooth, (p) => ({ opacity: 1, transform: `translateY(${(way * p).toFixed(1)}px)` })).map((k, i, a) => ({ ...k, offset: .9 * i / (a.length - 1) })), { opacity: 0, transform: `translateY(${way}px)` }]]];
    } },
  { name: "Fächer", text: "Öffnet sich von der unteren Mitte nach beiden Seiten wie ein Faltfächer.", ms: 440,
    enter: ({ d, w, h }) => {
      const r = Math.hypot(w / 2, h) + 160;
      const fan = (p) => {
        const half = (4 + 106 * p) * Math.PI / 180;
        const points = Array.from({ length: 17 }, (_, i) => half * (i / 8 - 1)).map((a) => `${(w / 2 + Math.sin(a) * r).toFixed(1)}px ${(h + 4 - Math.cos(a) * r).toFixed(1)}px`);
        return { clipPath: `polygon(${w / 2}px ${h + 4 + 50 * p}px, ${points.join(", ")})` };
      };
      return [[d, along(smooth, fan)]];
    } },
  { name: "Tusche", text: "Breitet sich als Kreis vom angetippten Knopf aus, wie Tusche auf Papier.", ms: 420,
    enter: ({ d, w, h, x, y }) => {
      const r = Math.hypot(w / 2 + Math.abs(x), h / 2 + Math.abs(y)) + 40;
      return [[d, along(smooth, (p) => ({ clipPath: `circle(${(r * p).toFixed(1)}px at ${w / 2 + x}px ${h / 2 + y}px)` }))]];
    } },
  { name: "Siegel", text: "Wird wie ein Stempel aufgedrückt, und der Tisch gibt kurz nach.", ms: 340,
    enter: ({ d, table }) => [[d, [{ opacity: 0, transform: "scale(1.3) rotate(-2.5deg)", easing: "cubic-bezier(.5, 0, .9, .6)" }, { opacity: 1, transform: "scale(.982)", offset: .55, easing: "ease-out" }, { opacity: 1, transform: "scale(1.004)", offset: .8, easing: "ease-in-out" }, { opacity: 1, transform: "none" }]],
      ...table.map((e) => [e, [{ transform: "none" }, { transform: "none", offset: .5 }, { transform: "translateY(5px)", offset: .62 }, { transform: "translateY(-2px)", offset: .82 }, { transform: "none" }]])],
    leave: ({ d }) => [[d, along((t) => t * t, (p) => ({ opacity: 1 - p, transform: `scale(${1 + .12 * p})` }))]], back: 170 },
  { name: "Aufklappen", text: "Klappt von der Oberkante herunter und schwingt leicht aus.", ms: 560,
    enter: ({ d }) => [[d, along(spring(7), (p, t) => ({ opacity: Math.min(1, t * 8), transformOrigin: "50% 0", transform: `perspective(1400px) rotateX(${-95 * (1 - p)}deg)` }))]],
    leave: ({ d }) => [[d, along((t) => t ** 1.8, (p, t) => ({ opacity: Math.min(1, (1 - t) * 4), transformOrigin: "50% 0", transform: `perspective(1400px) rotateX(${-92 * p}deg)` }))]], back: 220 },
];

// ---------- Auflagen im Fenster ----------
const STYLE = `
.sheet > .auflage { position: absolute; z-index: 5; pointer-events: none; }
.rueckseite { inset: 0; border-radius: inherit; background: url("backgrounds/kartenruecken.webp") center / cover #222; box-shadow: inset 0 0 0 5px rgb(255 255 255 / .22); }
.tuer { top: 0; bottom: 0; width: 50%; border: 7px solid #4d3121; background:
  repeating-linear-gradient(90deg, transparent 0 calc(33.33% - 3px), #6b482f calc(33.33% - 3px) 33.33%),
  repeating-linear-gradient(transparent 0 calc(20% - 3px), #6b482f calc(20% - 3px) 20%), #f6eedd; }
.tuer.links { left: 0; } .tuer.rechts { right: 0; }
.stab { inset: 0 0 auto; height: 18px; border-radius: 4px; background: linear-gradient(#8a5f3d, #4d3121 55%, #2f1d12); box-shadow: 0 -5px 8px -3px rgb(0 0 0 / .35); }`;

let current = 0, pace = 1, opener = null, last = null;
const running = new Map(); // Fenster → { runs, parts, leaving, end }

function setup() {
  const app = frame.contentWindow, page = app.document, proto = app.HTMLDialogElement.prototype;
  if (!proto || proto.showModal.animated) return;
  const show = proto.showModal, hide = proto.close;
  const style = page.createElement("style");
  style.textContent = STYLE;
  page.head.append(style);
  // Womit das Fenster geöffnet wurde: Von dort gehen manche Bewegungen aus
  page.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b && !b.closest("dialog")) { opener = b; if (b.getAttribute("aria-haspopup") === "dialog") last = b; }
  }, true);
  page.addEventListener("cancel", (e) => { if (e.target.matches?.(".sheet")) { e.preventDefault(); e.target.close(); } }, true);

  function play(d, leaving, done) {
    running.get(d)?.end();
    const a = ANIMATIONS[current], box = d.getBoundingClientRect(), from = opener?.getBoundingClientRect();
    const visible = from?.width > 0;
    const parts = [];
    const b = {
      d, w: box.width, h: box.height, vh: app.innerHeight,
      x: visible ? from.left + from.width / 2 - box.left - box.width / 2 : 0,
      y: visible ? from.top + from.height / 2 - box.top - box.height / 2 : box.height / 2,
      bw: visible ? from.width : 60, bh: visible ? from.height : 60,
      table: ["home", "table"].map((id) => page.getElementById(id)).filter(Boolean),
      part(name) {
        const e = page.createElement("div");
        e.className = `auflage ${name}`;
        d.append(e);
        parts.push(e);
        return e;
      },
    };
    const own = leaving && a.leave;
    const duration = (leaving ? a.back || a.ms * .7 : a.ms) / pace;
    d.style.overflow = "hidden";
    const runs = (own ? a.leave(b) : a.enter(b)).map(([e, keyframes]) => e.animate(keyframes, { duration, fill: "both", direction: leaving && !own ? "reverse" : "normal" }));
    const state = { runs, leaving, end() {
      if (running.get(d) !== state) return;
      running.delete(d);
      done?.();
      runs.forEach((r) => r.cancel());
      parts.forEach((p) => p.remove());
      d.style.overflow = "";
    } };
    running.set(d, state);
    Promise.all(runs.map((r) => r.finished)).then(() => state.end(), () => {});
  }

  proto.showModal = function () {
    running.get(this)?.end();
    show.call(this);
    if (this.matches(".sheet")) play(this, false);
  };
  proto.showModal.animated = true;
  proto.close = function (value) {
    if (!this.open || !this.matches(".sheet")) return hide.call(this, value);
    if (running.get(this)?.leaving) return;
    play(this, true, () => hide.call(this, value));
  };
  frame.closeNow = () => {
    for (const d of page.querySelectorAll("dialog[open]")) { running.get(d)?.end(); if (d.open) hide.call(d); }
  };
}

function demo() {
  const page = frame.contentDocument;
  if (!frame.closeNow || !page) return;
  frame.closeNow();
  const button = [last, page.getElementById("homeSettingsBtn"), page.getElementById("settingsBtn")].find((b) => b?.offsetParent && b.isConnected);
  button?.click();
}

function choose(index) {
  current = index;
  [...$("list").children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
  $("about").textContent = ANIMATIONS[index].text;
}

$("list").append(...ANIMATIONS.map((a, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = `${i}. ${a.name}`;
  b.addEventListener("click", () => { choose(i); demo(); });
  return b;
}));
$("speed").addEventListener("input", (e) => { pace = e.target.value / 100; $("speedValue").textContent = `${e.target.value} %`; });
$("speed").addEventListener("change", demo);
choose(1);
frame.addEventListener("load", setup);
if (frame.contentDocument?.readyState === "complete" && frame.contentWindow.location.href !== "about:blank") setup();
