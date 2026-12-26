// Karten, die aufeinanderliegen (Spielwiese): Wer eine Karte wegzieht, nimmt mit, was auf ihr liegt.
//
// Zwischen den Karten wirkt Reibung. Solange sie reicht, haftet eine Karte fest auf der unteren. Bei einem Ruck reicht sie
// nicht mehr: Die obere rutscht, bis beide wieder gleich schnell sind oder sie herunterfällt und auf dem Tisch ausläuft.
// Liegt eine Karte großteils auf anderen, die liegen bleiben, dann bleibt sie auch liegen.
// Alle Karten eines Haufens neigen sich als eine Fläche um die Mitte der gegriffenen (frame in js/table.js).
// Längen zählen in Kartenbreiten, damit es sich am Handy und am Desktop gleich anfühlt.
import { RATIO } from "./table.js";

const HOLDS = 130; // so stark darf die untere Karte beschleunigen, bis die obere rutscht (Breiten je Sekunde²) …
const DRAGS = 80; // … und so stark zieht sie eine rutschende noch mit
const FLIGHT = 3; // losgelassen fliegt der Haufen gemeinsam: So viel fester hält er dann zusammen
const TABLE = 130; // so stark bremst der Tisch eine heruntergefallene Karte
const ON_TABLE = .15; // so viel zählt der Teil einer Karte, der auf keiner anderen liegt …
const ON_OTHERS = .6; // … und der auf Karten, die liegen bleiben, im Vergleich zu dem auf der gezogenen
const LIFTED = .5; // nach so vielen Breiten ist eine mitgenommene Karte von den anderen abgehoben
const SMOOTH = 25; // glättet das Tempo der Hand; der Zeiger meldet es in ungleichen Schritten
const TURN = .5; // Hebel, an dem die Reibung eine Drehung bremst
const STEP = .006; // Sekunden: Aus kürzeren Bildern ließe sich kein Tempo ablesen
const STAYED = 1; // höchstens so viele Breiten ist eine Karte mitgekommen, unter der eine mit einem Ruck hervorgezogen wurde
const RAD = Math.PI / 180;

// Messpunkte auf der Karte, als Anteil ihrer halben Seiten: Auf welcher Karte liegt sie dort?
const POINTS = [-.8, -.27, .27, .8].flatMap((x) => [-.85, -.51, -.17, .17, .51, .85].map((y) => [x, y]));

const calm = matchMedia("(prefers-reduced-motion: reduce)");

// Lage einer Karte. Drehrichtungen ihrer Seiten: (cos, sin) quer und (-sin, cos) längs
function poseOf(s) {
  const a = s.angle.value * RAD;
  return { x: s.x.value, y: s.y.value, cos: Math.cos(a), sin: Math.sin(a) };
}
function covers(p, x, y, w) {
  const dx = x - p.x, dy = y - p.y;
  return Math.abs(dx * p.cos + dy * p.sin) < w / 2 && Math.abs(dy * p.cos - dx * p.sin) < w * RATIO / 2;
}
// Zwei Rechtecke überlappen, wenn keine ihrer Seiten sie trennt
function overlap(a, b, w) {
  const dx = b.x - a.x, dy = b.y - a.y, half = w / 2 - .5, tall = w * RATIO / 2 - .5;
  if (Math.hypot(dx, dy) > 2 * Math.hypot(half, tall)) return false;
  const reach = (p, x, y) => half * Math.abs(p.cos * x + p.sin * y) + tall * Math.abs(p.cos * y - p.sin * x);
  return [[a.cos, a.sin], [-a.sin, a.cos], [b.cos, b.sin], [-b.sin, b.cos]].every(([x, y]) => Math.abs(dx * x + dy * y) < reach(a, x, y) + reach(b, x, y));
}

// order(): alle Karten von unten nach oben · width(): Kartenbreite · inside(x, y): der nächste Punkt am Tisch ·
// onLeave(sprite, unterste): eine Karte ist vom Haufen gefallen und liegt jetzt unter ihm ·
// onJerk(): Die gezogene Karte ist mit einem Ruck unter allen hervorgekommen, die sonst mitgefahren wären
export class Carry {
  constructor({ order, width, inside, onLeave, onJerk }) {
    Object.assign(this, { order, width, inside, onLeave, onJerk });
    this.card = null; // die gezogene Karte
    this.riders = []; // was auf ihr liegt, von unten nach oben: { s, vx, vy, spin, locked, base, moving, … }
    this.free = []; // heruntergefallen, rutscht noch
  }

  // Nimmt eine Karte auf und mit ihr alles, was direkt oder über andere auf ihr liegt. Liefert diese Karten
  grab(card, on) {
    this.settle();
    this.drop(card);
    const w = this.width(), group = [card], poses = [poseOf(card)];
    for (const s of on) {
      const p = poseOf(s);
      if (!poses.some((q) => overlap(p, q, w))) continue;
      group.push(s);
      poses.push(p);
    }
    this.card = card;
    this.raise = card.drag?.raise || 0;
    this.wait = 0;
    this.jerked = false;
    this.motion = { s: card, vx: 0, vy: 0, spin: 0, moving: true };
    this.last = { x: card.x.value, y: card.y.value - this.raise, angle: card.angle.value };
    this.riders = group.slice(1).map((s) => {
      this.drop(s, true);
      return { s, vx: 0, vy: 0, spin: 0, locked: false, moving: false, fromX: s.x.value, fromY: s.y.value };
    });
    // Schon hier festhalten, wo jede liegt: Im ersten Bild ist die gezogene Karte bereits ein Stück weiter
    const table = this.order().map((s) => ({ s, pose: poseOf(s), rider: s === card ? this.motion : null }));
    for (const r of this.riders) {
      const { share, base } = this.contact(r, table, w);
      r.moving = r.locked = r.along = share > 0;
      if (r.moving) this.attach(r, base);
      table.find((c) => c.s === r.s).rider = r;
    }
    for (const s of group) { s.carried = true; s.flying = false; s.painted = false; }
    return group;
  }

  get cards() { return this.riders.map((r) => r.s); }
  // Wie viele Karten gerade gemeinsam in der Luft sind; was nur anliegt und liegen bleibt, zählt nicht
  get lifted() { return this.card ? 1 + this.riders.filter((r) => r.moving).length : 0; }

  // So weit ragen die Mitten der haftenden Karten über die der gezogenen hinaus, wenn diese auf angle gedreht liegt
  reach(angle) {
    const a = (angle - this.card.angle.value) * RAD, cos = Math.cos(a), sin = Math.sin(a), out = { left: 0, right: 0, top: 0, bottom: 0 };
    for (const { s, locked, moving } of this.riders) {
      if (!locked || !moving) continue;
      const dx = s.x.value - this.card.x.value, dy = s.y.value - this.card.y.value, x = dx * cos - dy * sin, y = dx * sin + dy * cos;
      out.left = Math.min(out.left, x);
      out.right = Math.max(out.right, x);
      out.top = Math.min(out.top, y);
      out.bottom = Math.max(out.bottom, y);
    }
    return out;
  }

  // Der Haufen liegt: Was noch rutscht, läuft auf dem Tisch aus
  settle() {
    if (!this.card) return;
    this.card.carried = this.card.painted = false;
    for (const r of this.riders) this.release(r);
    this.riders = [];
    this.card = null;
  }

  release(r) {
    r.s.carried = r.s.painted = false;
    this.free.push(r);
  }

  // Eine rutschende Karte wird gegriffen oder anders bewegt
  drop(s, keepFrame = false) {
    this.free = this.free.filter((r) => r.s !== s);
    if (!keepFrame) s.frame = null;
  }

  // Alles bleibt auf der Stelle liegen
  clear() {
    this.settle();
    for (const { s } of this.free) { s.frame = null; s.painted = false; }
    this.free = [];
  }

  step(dt) {
    if (this.card) this.ride(dt);
    this.free = this.free.filter((r) => this.slide(r, dt));
    return !!this.card || this.free.length > 0;
  }

  ride(dt) {
    const { card, motion, last } = this, held = !!card.drag, w = this.width();
    // Am Touchscreen rutscht die Karte unter dem Finger hoch. Das ist keine Bewegung der Hand, da rutscht nichts
    const raise = held ? card.drag.raise : this.raise, shift = raise - this.raise;
    this.raise = raise;
    this.wait += dt;
    const time = this.wait >= STEP ? this.wait : 0;
    if (time) {
      const ease = 1 - Math.exp(-time * SMOOTH), y = card.y.value - raise;
      motion.vx += ((card.x.value - last.x) / time - motion.vx) * ease;
      motion.vy += ((y - last.y) / time - motion.vy) * ease;
      motion.spin += ((card.angle.value - last.angle) * RAD / time - motion.spin) * ease;
      this.last = { x: card.x.value, y, angle: card.angle.value };
      this.wait = 0;
    }

    const grip = (held ? 1 : FLIGHT) * w, stay = [poseOf(card)], left = [];
    // Alle Karten von unten nach oben; die des Haufens bekommen ihre neue Lage, sobald sie an der Reihe waren
    const table = this.order().map((s) => ({ s, pose: poseOf(s), rider: s === card ? motion : null }));
    for (const r of this.riders) {
      const { s } = r;
      if (r.moving && !r.locked) s.y.jump(s.y.value + shift);
      if (time) {
        const { share, base } = this.contact(r, table, w);
        r.moving = share > 0;
        if (!r.moving) r.locked = false;
        if (r.locked && r.base !== base) { this.follow(r); this.attach(r, base); }
        this.pull(r, base, share, grip, time, w);
      }
      if (r.locked) this.follow(r);
      if (!held && !r.locked) this.keepIn(s, dt);
      const pose = poseOf(s);
      Object.assign(table.find((c) => c.s === s), { pose, rider: r });
      this.tilt(r, dt);
      s.home = { x: pose.x, y: pose.y, angle: s.angle.value };
      s.painted = false;
      if (stay.some((q) => overlap(pose, q, w))) stay.push(pose);
      else left.push(r);
    }
    if (left.length) {
      this.riders = this.riders.filter((r) => !left.includes(r));
      for (const r of left) {
        this.jerked ||= r.along && Math.hypot(r.s.x.value - r.fromX, r.s.y.value - r.fromY) < STAYED * w;
        this.release(r);
        this.onLeave(r.s, card);
      }
      if (held && this.jerked && !this.riders.length) this.onJerk();
    }
    if (!held && card.resting) this.settle();
  }

  // Worauf liegt die Karte? share: 1 = ganz auf Karten, die sich bewegen, unter 0 = mehr auf solchen, die liegen bleiben
  contact(r, table, w) {
    const { s } = r, p = poseOf(s), far = w * Math.hypot(1, RATIO), below = [];
    for (let i = table.findIndex((c) => c.s === s) - 1; i >= 0; i--) {
      const { pose, rider } = table[i];
      if (Math.hypot(pose.x - p.x, pose.y - p.y) < far) below.push({ pose, rider, n: 0 });
    }
    let bare = 0;
    for (const [u, v] of POINTS) {
      const a = u * w / 2, b = v * w * RATIO / 2, x = p.x + a * p.cos - b * p.sin, y = p.y + a * p.sin + b * p.cos;
      const hit = below.find((c) => covers(c.pose, x, y, w)); // die oberste zuerst
      if (hit) hit.n++;
      else bare++;
    }
    let pulls = 0, base = null, others = 0;
    for (const c of below) {
      if (!c.rider?.moving) { others += c.n; continue; }
      pulls += c.n;
      if (c.n && (!base || c.n > base.n)) base = c;
    }
    const near = Math.max(0, 1 - Math.hypot(p.x - r.fromX, p.y - r.fromY) / (LIFTED * w));
    const stays = others * ON_OTHERS * near + bare * ON_TABLE;
    return { share: base ? (pulls - stays) / (pulls + stays) : -1, base: base?.rider };
  }

  // Reibung über die Zeit t
  pull(r, base, share, grip, t, w) {
    const { s } = r, to = { vx: 0, vy: 0, spin: 0 }, lever = TURN * w;
    if (r.moving) { // Tempo der unteren Karte an dieser Stelle
      const dx = s.x.value - base.s.x.value, dy = s.y.value - base.s.y.value;
      Object.assign(to, { vx: base.vx - base.spin * dy, vy: base.vy + base.spin * dx, spin: base.spin });
    }
    const gap = Math.hypot(to.vx - r.vx, to.vy - r.vy, (to.spin - r.spin) * lever), force = grip * t * Math.abs(share);
    if (r.locked) {
      if (gap <= force * HOLDS || calm.matches) { Object.assign(r, to); return; }
      r.locked = false;
    }
    const part = gap <= force * DRAGS || calm.matches ? 1 : force * DRAGS / gap;
    r.vx += (to.vx - r.vx) * part;
    r.vy += (to.vy - r.vy) * part;
    r.spin += (to.spin - r.spin) * part;
    this.advance(r, t);
    if (part === 1 && r.moving) { r.locked = true; this.attach(r, base); }
  }

  advance({ s, vx, vy, spin }, t) {
    s.x.jump(s.x.value + vx * t);
    s.y.jump(s.y.value + vy * t);
    s.angle.jump(s.angle.value + spin / RAD * t);
  }

  // Haftet ab jetzt genau an dieser Stelle der unteren Karte
  attach(r, base) {
    const { s } = r, b = base.s;
    Object.assign(r, { base, x: s.x.value - b.x.value, y: s.y.value - b.y.value, angle: s.angle.value - b.angle.value, from: b.angle.value });
  }
  follow(r) {
    const b = r.base.s, a = (b.angle.value - r.from) * RAD, cos = Math.cos(a), sin = Math.sin(a);
    r.s.x.jump(b.x.value + r.x * cos - r.y * sin);
    r.s.y.jump(b.y.value + r.x * sin + r.y * cos);
    r.s.angle.jump(b.angle.value + r.angle);
  }

  // Neigung und Höhe der gezogenen Karte; on blendet sie aus, sobald die Karte nicht mehr mitfährt
  tilt(r, dt) {
    const { card } = this, { s } = r, lift = card.lift.value;
    r.on ??= s.frame || !r.moving ? 0 : 1;
    r.on += ((r.moving ? 1 : 0) - r.on) * (1 - Math.exp(-dt * 16));
    s.frame = {
      x: s.x.value - card.x.value, y: s.y.value - card.y.value, angle: card.angle.value,
      tiltX: card.tiltX.value * r.on, tiltY: card.tiltY.value * r.on, lift: lift * r.on,
    };
  }

  keepIn(s, dt) {
    const at = this.inside(s.x.value, s.y.value), ease = 1 - Math.exp(-dt * 12), dx = at.x - s.x.value, dy = at.y - s.y.value;
    if (!dx && !dy) return true;
    const near = calm.matches || Math.hypot(dx, dy) < .5;
    s.x.jump(near ? at.x : s.x.value + dx * ease);
    s.y.jump(near ? at.y : s.y.value + dy * ease);
    return near;
  }

  // Auf dem Tisch ausrutschen. false, wenn die Karte liegt
  slide(r, dt) {
    const { s } = r, w = this.width(), v = Math.hypot(r.vx, r.vy, r.spin * TURN * w), brake = TABLE * w * dt;
    const part = v <= brake || calm.matches ? 0 : 1 - brake / v;
    r.vx *= part;
    r.vy *= part;
    r.spin *= part;
    this.advance(r, dt);
    const inside = this.keepIn(s, dt), f = s.frame;
    if (f) {
      const fade = Math.exp(-dt * 16);
      for (const k of ["tiltX", "tiltY", "lift"]) f[k] *= fade;
      if (calm.matches || (Math.abs(f.tiltX) + Math.abs(f.tiltY) < .05 && f.lift < .002)) s.frame = null;
    }
    s.home = { x: s.x.value, y: s.y.value, angle: s.angle.value };
    s.painted = false;
    return !!part || !inside || !!s.frame;
  }
}
