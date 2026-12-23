// Der Tisch: Karten, die man greifen, ziehen und werfen kann.
//
// Jede Karte ist ein normales DOM-Element. Beim Ziehen klebt sie 1:1 am Zeiger; alles andere
// (Zurückgleiten, Neigung, Anheben, Umdrehen) läuft über gedämpfte Federn. Beim Loslassen
// übernimmt die Feder die Geschwindigkeit der Hand, deshalb reißt die Bewegung nie ab.
// Dabei drückt die Luft gegen die Karte: Je schneller sie ist, desto stärker neigt sie sich, auch im Flug.
// Koordinaten: Kartenmitte in Pixeln, relativ zum Tisch.
import { cardLabel } from "./cards.js";
import { frayBack, renderBack, renderFace } from "./designs.js";
import { play } from "./sound.js";

export const RATIO = 839 / 512; // Höhe : Breite der Kartenbilder

// Luftwiderstand. Tempo zählt in Kartenbreiten je Sekunde, damit es sich am Handy und am Desktop gleich anfühlt
const AIR = .3; // Neigung, die mit dem Quadrat des Tempos wächst …
const STEADY = 1.4; // … und die schon bei ruhiger Bewegung dazukommt, in Grad je Kartenbreite pro Sekunde
const STEEPEST = 56; // Grad, in denen die Neigung weich ausläuft
const EDGE_ON = 74; // weiter kippt sie auch beim Überschwingen nie, sonst blitzt die andere Seite auf
const IN_FLIGHT = .9; // Anteil der Neigung bei einer Karte, die niemand hält
const STIFF = 190, SWAY = .55; // die Feder der Neigung, und wie stark sie nachschwingt (0 = gar nicht, 1 = ewig)
const SWING = 20; // Grad: An einer Ecke gefasst, schwenkt die Karte höchstens so weit hinterher

const TAP_DISTANCE = 8;
const HOLD_TIME = 200; // ab hier gilt ein ruhender Finger als Halten: Die Karte wird aufgenommen
const TAP_TIME = 350; // so lange zählt Loslassen ohne Bewegung noch als Tap
const clamp = (v, max) => Math.max(-max, Math.min(max, v));
// Gemerkt statt jedes Mal gefragt: Firefox und Safari berechnen bei jeder Abfrage erst alle Stile neu
const calmQuery = matchMedia("(prefers-reduced-motion: reduce)");
let calm = calmQuery.matches;
calmQuery.addEventListener("change", () => { calm = calmQuery.matches; });

export class Spring {
  constructor(value, stiffness, damping) {
    Object.assign(this, { value, to: value, velocity: 0, stiffness, damping });
  }
  jump(value) { this.value = this.to = value; this.velocity = 0; }
  step(dt) {
    if (calm) return this.jump(this.to);
    this.velocity += ((this.to - this.value) * this.stiffness - this.velocity * this.damping) * dt;
    this.value += this.velocity * dt;
  }
  resting(eps) { return Math.abs(this.to - this.value) < eps && Math.abs(this.velocity) < eps * 20; }
}

export class CardSprite {
  constructor(card) {
    this.card = card;
    this.x = new Spring(0, 260, 27);
    this.y = new Spring(0, 260, 27);
    this.angle = new Spring(0, 220, 20);
    this.lift = new Spring(0, 420, 32); // 0 = liegt, 1 = in der Hand
    this.flip = new Spring(0, 120, 17); // 0 = Vorderseite, 180 = Rückseite
    this.tiltX = new Spring(0, STIFF, 2 * Math.sqrt(STIFF) * (1 - SWAY));
    this.tiltY = new Spring(0, STIFF, 2 * Math.sqrt(STIFF) * (1 - SWAY));
    this.size = new Spring(1, 200, 25); // Anteil an der Kartenbreite --w: Im Feld und bei den gewonnenen liegen sie kleiner
    this.springs = [this.x, this.y, this.angle, this.lift, this.flip, this.tiltX, this.tiltY, this.size];
    this.z = 0;
    this.drag = null;
    this.flying = false; // unterwegs zu einem neuen Ort: über allen anderen Karten
    this.carried = false; // gehört zu einem Haufen, den man gerade bewegt: mit ihm über allen anderen, s. js/carry.js
    this.frame = null; // liegt auf einer Karte, die sich neigt, und neigt sich mit ihr: { x, y, angle, tiltX, tiltY, lift }

    this.el = document.createElement("div");
    this.el.className = "card";
    this.el.tabIndex = 0;
    this.el.setAttribute("role", "button");
    this.rename();
    this.shadow = document.createElement("div");
    this.shadow.className = "shadow";
    this.body = document.createElement("div");
    this.body.className = "body";
    this.redraw();
    this.el.append(this.shadow, this.body);
  }

  rename() { this.el.setAttribute("aria-label", cardLabel(this.card)); }

  redraw() {
    this.back = renderBack();
    this.body.replaceChildren(renderFace(this.card), this.back);
    this.foil = this.body.querySelector(".foil"); // veredelt: Der Folienglanz wandert mit dem Neigen
  }

  moveTo({ x, y, angle = 0, z = this.z, size = 1 }) {
    this.home = { x, y, angle };
    if (z !== this.z) this.painted = false;
    this.z = z;
    if (this.drag) return;
    this.x.to = x;
    this.y.to = y;
    this.angle.to = angle;
    this.size.to = size;
  }

  placeAt({ x, y, angle = 0, size = 1 }) {
    this.painted = false;
    this.x.jump(x);
    this.y.jump(y);
    this.angle.jump(angle);
    this.size.jump(size);
  }

  get resting() {
    return !this.drag && this.x.resting(.1) && this.y.resting(.1) && [this.angle, this.flip, this.tiltX, this.tiltY].every((s) => s.resting(.05)) && this.lift.resting(.002) && this.size.resting(.002);
  }

  paint() {
    const lift = this.lift.value;
    const angle = this.angle.value;
    if (Math.abs(this.x.to - this.x.value) + Math.abs(this.y.to - this.y.value) < 12) this.flying = false;
    // Nur wer losgelassen, gelegt oder ausgeteilt wurde, fliegt über den anderen. Rückt eine Karte
    // bloß zurecht (Überfahren, Platz machen), behält sie ihre Ebene und bleibt im Fächer stecken.
    this.el.style.zIndex = this.carried ? 1000 + this.z : this.drag ? 1000 : (this.flying || lift > .3 ? 500 : 0) + this.z;
    this.el.style.transform = `translate3d(${this.x.value.toFixed(2)}px, ${this.y.value.toFixed(2)}px, 0) scale(${this.size.value.toFixed(4)})`;
    // Wer mitfährt, kippt nicht um die eigene Mitte, sondern mit der ganzen Fläche um die der unteren Karte
    const f = this.frame;
    const view = f ? `translate(${(-f.x).toFixed(2)}px, ${(-f.y).toFixed(2)}px) perspective(700px) rotateZ(${f.angle.toFixed(2)}deg) rotateX(${f.tiltX.toFixed(2)}deg) rotateY(${f.tiltY.toFixed(2)}deg) scale(${(1 + f.lift * .1).toFixed(4)}) rotateZ(${(-f.angle).toFixed(2)}deg) translate(${f.x.toFixed(2)}px, ${f.y.toFixed(2)}px)` : "perspective(700px)";
    this.body.style.transform = `${view} rotateZ(${angle.toFixed(2)}deg) rotateX(${this.tiltX.value.toFixed(2)}deg) rotateY(${(this.flip.value + this.tiltY.value).toFixed(2)}deg) scale(${(1 + lift * .1).toFixed(4)})`;
    if (this.foil) {
      this.foil.style.setProperty("--shine-x", `${(50 + (this.tiltY.value + (f?.tiltY || 0)) * 1.6 + this.x.value * .05).toFixed(1)}%`);
      this.foil.style.setProperty("--shine-y", `${(50 - (this.tiltX.value + (f?.tiltX || 0)) * 1.6 + this.y.value * .05).toFixed(1)}%`);
    }
    const flip = this.flip.value; // ganz auf- oder zugedeckt ist nur eine Seite zu zeichnen
    if (flip !== this.paintedFlip) {
      this.body.classList.toggle("up", flip === 0);
      this.body.classList.toggle("under", flip === 180);
      if (flip === 0) frayBack(this.back); // beim nächsten Mal verdeckt sieht ihr niemand an, welche Karte das war
      this.paintedFlip = flip;
    }
    this.shadow.style.transform = `${f ? view : ""} translate(${(lift * 6).toFixed(1)}px, ${(2 + lift * 20).toFixed(1)}px) rotateZ(${angle.toFixed(2)}deg) scale(${(1 + lift * .06).toFixed(3)})`;
    this.shadow.style.opacity = (.75 - lift * .3).toFixed(2);
  }
}

// Rückrufe: canGrab(sprite), onMove(sprite), onDrop(sprite, wurfziel), onTap(sprite, perTastatur),
// onHover(sprite | null), onLook(sprite, perTastatur): eine Karte angetippt, die man nicht greifen kann,
// onGrab(sprite): aufgenommen, onStep(sekunden): in jedem Bild vor dem Zeichnen; liefert true, solange sich noch etwas bewegt,
// onAway(element): irgendwo neben die Karten gedrückt, auch außerhalb des Tisches
export class Table {
  constructor(root, callbacks) {
    this.root = root;
    this.on = callbacks;
    this.sprites = [];
    this.press = null; // gedrückt, aber noch nicht aufgenommen
    this.held = null;
    this.look = null;
    this.hovered = null; // Karte unter der Maus …
    this.rest = null; // … und wo sie lag, bevor sie dafür hochgerutscht ist
    this.frame = 0;
    this.abort = new AbortController();
    const opt = { signal: this.abort.signal };
    root.addEventListener("pointerdown", (e) => this.down(e), opt);
    // pointerdown statt click: Den meldet iOS für einfache Flächen nicht bis zum document
    document.addEventListener("pointerdown", (e) => { if (e.button === 0 && !this.spriteOf(e.target)) this.on.onAway(e.target); }, opt);
    root.addEventListener("pointermove", (e) => { this.hover(e); this.move(e); }, opt);
    root.addEventListener("pointerup", (e) => this.up(e), opt);
    root.addEventListener("pointercancel", (e) => this.up(e, true), opt);
    root.addEventListener("lostpointercapture", (e) => this.up(e, true), opt);
    root.addEventListener("contextmenu", (e) => e.preventDefault(), opt);
    root.addEventListener("pointerover", (e) => this.hover(e), opt);
    root.addEventListener("pointerleave", () => {
      if (this.held) return;
      this.hovered = null;
      this.on.onHover(null);
    }, opt);
    root.addEventListener("keydown", (e) => {
      const s = this.spriteOf(e.target);
      if (!s || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      if (this.on.canGrab(s)) this.on.onTap(s, true);
      else this.on.onLook?.(s, true);
    }, opt);
  }

  destroy() {
    this.abort.abort();
    clearTimeout(this.press?.timer);
    cancelAnimationFrame(this.frame);
    this.destroyed = true;
  }

  add(sprite) {
    this.sprites.push(sprite);
    this.root.append(sprite.el);
  }

  spriteOf(target) {
    const node = target instanceof Element ? target.closest(".card") : null;
    return node ? this.sprites.find((s) => s.el === node) || null : null;
  }

  // Welche Karte der Zeiger meint. Jede fängt ihn auch noch knapp neben ihrem Rand (Schatten, ::after und das gerade
  // Rechteck um eine schräge Karte). Ist dort aber eine andere Karte zu sehen, gilt die
  spriteAt(e) {
    const s = this.spriteOf(e.target);
    if (!s || e.target.closest(".body")) return s;
    const under = document.elementsFromPoint(e.clientX, e.clientY), h = this.hovered;
    // Die Karte unter der Maus behält den Platz, von dem sie hochgerutscht ist, sonst flattert sie an der Unterkante
    if (h && this.rest && e.pointerType === "mouse" && this.covers(h, this.rest, e) && under.some((node) => h.el.contains(node))) return h;
    const other = this.spriteOf(under.find((node) => node.closest(".body")));
    // Verdeckte Karten, mit denen man nichts tun kann, zählen nicht: Am Stapel trifft man weiter die oberste
    return other && (other.flip.to === 0 || this.on.canGrab(other)) ? other : s;
  }

  // Läge die Karte an diesem Platz, wäre sie dann unter dem Zeiger? Ein Pixel Zugabe, so genau trifft der Browser
  covers(s, { x, y, angle }, e) {
    const box = this.root.getBoundingClientRect(), a = angle * Math.PI / 180, w = s.el.offsetWidth * s.size.value;
    const dx = e.clientX - box.left - x, dy = e.clientY - box.top - y;
    return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= w / 2 + 1 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= w * RATIO / 2 + 1;
  }

  // Auch bei jeder Bewegung, nicht nur beim Wechsel des Elements: Der Rand einer Karte kann über zwei anderen liegen
  hover(e) {
    if (e.pointerType !== "mouse" || this.held || this.press) return;
    const s = this.spriteAt(e);
    if (s !== this.hovered) {
      this.hovered = s;
      this.rest = s?.home;
    }
    this.on.onHover(s);
  }

  down(e) {
    if (this.held || this.press || e.button !== 0) return;
    const s = this.spriteAt(e);
    if (!s) return;
    if (!this.on.canGrab(s)) {
      this.look = { s, pointer: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    // Erst einmal nur merken: Bei einem Tap bleibt die Karte auf ihrer Ebene im Fächer. Nach vorn
    // kommt sie, wenn man sie hält oder zieht.
    this.press = {
      s, pointer: e.pointerId, mouse: e.pointerType === "mouse", startTime: e.timeStamp,
      startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
      timer: setTimeout(() => this.pickUp(false), HOLD_TIME),
    };
    try { s.el.setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ }
  }

  pickUp(moved) {
    const { s, pointer, mouse, startTime, startX, startY, x, y, timer } = this.press;
    clearTimeout(timer);
    this.press = null;
    const box = this.root.getBoundingClientRect();
    s.drag = {
      pointer, left: box.left, top: box.top, startX, startY, startTime, moved,
      px: x - box.left, py: y - box.top,
      grabX: s.x.value - (x - box.left), grabY: s.y.value - (y - box.top),
      // Am Touchscreen rutscht die Karte etwas nach oben, damit der Finger sie nicht verdeckt
      raise: 0, raiseTo: mouse ? 0 : -s.el.offsetHeight * .22,
      lastX: s.x.value, lastY: s.y.value, vx: 0, vy: 0,
    };
    this.held = s;
    this.hovered = null; // sie kann woanders landen
    play("greifen");
    s.lift.to = 1;
    if (moved) s.angle.to = 0;
    s.el.classList.add("held");
    this.on.onGrab?.(s);
    this.wake();
  }

  move(e) {
    const p = this.press;
    if (p?.pointer === e.pointerId) {
      p.x = e.clientX;
      p.y = e.clientY;
      if (Math.hypot(p.x - p.startX, p.y - p.startY) > (p.mouse ? 4 : TAP_DISTANCE)) this.pickUp(true);
      return;
    }
    const s = this.held;
    if (!s || s.drag.pointer !== e.pointerId) return;
    const d = s.drag;
    d.px = e.clientX - d.left;
    d.py = e.clientY - d.top;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > TAP_DISTANCE) {
      d.moved = true;
      s.angle.to = 0;
    }
    this.wake();
  }

  up(e, cancelled = false) {
    const look = this.look;
    if (look?.pointer === e.pointerId) {
      this.look = null;
      if (!cancelled && Math.hypot(e.clientX - look.x, e.clientY - look.y) < TAP_DISTANCE) this.on.onLook?.(look.s);
      return;
    }
    const p = this.press;
    if (p?.pointer === e.pointerId) {
      clearTimeout(p.timer);
      this.press = null;
      if (!cancelled) this.on.onTap(p.s, false);
      return;
    }
    const s = this.held;
    if (!s || s.drag.pointer !== e.pointerId) return;
    const d = s.drag;
    this.held = null;
    s.drag = null;
    s.flying = true;
    s.lift.to = 0;
    s.x.velocity = clamp(d.vx, 3000);
    s.y.velocity = clamp(d.vy, 3000);
    s.el.classList.remove("held");
    s.moveTo(s.home);
    if (!cancelled && d.moved) {
      const x = s.x.value, y = s.y.value;
      // Wurf: ein Stück in Bewegungsrichtung weiterdenken
      this.on.onDrop(s, { x, y, throwX: x + clamp(d.vx, 2500) * .09, throwY: y + clamp(d.vy, 2500) * .09 });
    } else if (!cancelled && e.timeStamp - d.startTime < TAP_TIME) {
      this.on.onTap(s, false);
    } else {
      this.on.onDrop(s, null);
    }
    this.wake();
  }

  // Gibt einer ruhenden Karte Schwung; sie schießt etwas über ihren Platz hinaus und federt zurück
  push(s, speed) {
    for (const [name, v] of Object.entries(speed)) s[name].velocity = v;
    s.painted = false;
    this.wake();
  }

  wake() {
    if (this.frame || this.destroyed) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((t) => this.tick(t));
  }

  // frame bleibt bis zum Schluss gesetzt: Ein wake() aus onMove heraus darf kein zweites Bild anfordern, sonst
  // verdoppeln sich die Durchläufe mit jedem Bild
  tick(now) {
    const dt = Math.min(.05, Math.max(.001, (now - this.last) / 1000));
    this.last = now;
    this.width = this.sprites[0]?.el.offsetWidth || 1; // alle Karten eines Tisches sind gleich breit (--w); gelesen, bevor sich etwas bewegt
    if (this.held) this.follow(this.held, dt);
    const steps = Math.ceil(dt / .004);
    for (const s of this.sprites) {
      if (s.resting && s.painted) continue;
      s.painted = false;
      if (!s.drag) this.lean(s, s.x.velocity, s.y.velocity, IN_FLIGHT);
      for (const spring of s.springs) {
        if (s.drag && (spring === s.x || spring === s.y)) continue;
        for (let i = 0; i < steps; i++) spring.step(dt / steps);
      }
      for (const tilt of [s.tiltX, s.tiltY]) {
        if (Math.abs(tilt.value) <= EDGE_ON) continue;
        tilt.value = clamp(tilt.value, EDGE_ON);
        tilt.velocity *= -.2;
      }
    }
    let busy = !!this.on.onStep?.(dt) || !!this.held;
    for (const s of this.sprites) {
      if (s.painted) continue;
      s.painted = s.resting;
      if (s.painted) for (const spring of s.springs) spring.jump(spring.to);
      else busy = true;
      s.paint();
    }
    this.frame = busy && !this.destroyed ? requestAnimationFrame((t) => this.tick(t)) : 0;
  }

  // Die Luft neigt die Karte gegen die Bewegung; vx, vy in Pixeln je Sekunde
  lean(s, vx, vy, share = 1) {
    const v = Math.hypot(vx, vy), u = v / this.width;
    if (calm || v < 3) { s.tiltX.to = s.tiltY.to = 0; return; }
    const a = STEEPEST * Math.tanh((STEADY * u + AIR * u * u) / STEEPEST) * share;
    s.tiltY.to = a * vx / v;
    s.tiltX.to = -a * vy / v;
  }

  follow(s, dt) {
    const d = s.drag;
    if (d.moved) d.raise += (d.raiseTo - d.raise) * (1 - Math.exp(-dt * 14));
    s.x.value = d.px + d.grabX;
    s.y.value = d.py + d.grabY + d.raise;
    const ease = 1 - Math.exp(-dt * 18);
    d.vx += ((s.x.value - d.lastX) / dt - d.vx) * ease;
    d.vy += ((s.y.value - d.lastY) / dt - d.vy) * ease;
    d.lastX = s.x.value;
    d.lastY = s.y.value;
    if (!d.moved) return;
    this.lean(s, d.vx, d.vy);
    // Die Luft greift in der Mitte der Karte an, gehalten wird sie am Finger: Das dreht sie hinterher
    const v = Math.hypot(d.vx, d.vy), w = this.width, u = v / w;
    const torque = v ? (d.grabY * d.vx - d.grabX * d.vy) / w / v * Math.tanh(.05 * u + .006 * u * u) : 0;
    s.angle.to = calm ? 0 : clamp(torque * SWING * 1.6, SWING) + clamp(d.vx * .008, 9) * .4;
    // Der Punkt unter dem Finger bleibt unter dem Finger, auch wenn sich die Karte dreht. Das Tempo oben zählt ohne diese Drehung
    const a = (s.angle.value - (d.angle ??= s.angle.value)) * Math.PI / 180;
    s.x.value = d.px + d.grabX * Math.cos(a) - d.grabY * Math.sin(a);
    s.y.value = d.py + d.grabX * Math.sin(a) + d.grabY * Math.cos(a) + d.raise;
    this.on.onMove(s);
  }

  // Nach Änderungen an Zielen. Ruhende Karten zeichnet tick() nicht neu, das hält viele Karten auf dem Tisch flüssig
  refresh() { this.wake(); }
}
