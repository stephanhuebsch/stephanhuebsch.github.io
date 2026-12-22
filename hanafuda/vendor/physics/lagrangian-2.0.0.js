// src/spring.ts
function springParams(options = {}) {
  const mass = options.mass ?? 1;
  if (options.duration !== void 0 || options.bounce !== void 0) {
    const duration = Math.max(options.duration ?? 0.5, 0.01);
    const bounce = Math.min(Math.max(options.bounce ?? 0, -0.99), 1);
    const omega = 2 * Math.PI / duration;
    const zeta = bounce >= 0 ? 1 - bounce : 1 / (1 + bounce);
    return { stiffness: mass * omega * omega, damping: 2 * mass * zeta * omega, mass };
  }
  return { stiffness: options.stiffness ?? 170, damping: options.damping ?? 26, mass };
}
function dampingRatio(options = {}) {
  const { stiffness, damping, mass } = springParams(options);
  return damping / (2 * Math.sqrt(stiffness * mass));
}
function restThresholds(from, to, options = {}) {
  const span = Math.max(Math.abs(to - from), Math.abs(to) * 0.01, 1e-3);
  const restDelta = options.restDelta ?? Math.min(Math.max(span * 1e-3, 1e-4), 0.5);
  return { restDelta, restSpeed: options.restSpeed ?? restDelta * 10 };
}
function spring(from, to, velocity = 0, options = {}) {
  const { stiffness: k, damping: c, mass: m } = springParams(options);
  const { restDelta, restSpeed } = restThresholds(from, to, options);
  const d0 = from - to;
  const v0 = velocity;
  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  let displacement;
  if (zeta < 1 - 1e-6) {
    const a = zeta * w0;
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const B = (v0 + a * d0) / wd;
    displacement = (t) => {
      const e = Math.exp(-a * t);
      const cos = Math.cos(wd * t);
      const sin = Math.sin(wd * t);
      return [e * (d0 * cos + B * sin), e * ((B * wd - a * d0) * cos - (a * B + d0 * wd) * sin)];
    };
  } else if (zeta <= 1 + 1e-6) {
    const B = v0 + w0 * d0;
    displacement = (t) => {
      const e = Math.exp(-w0 * t);
      return [e * (d0 + B * t), e * (v0 - w0 * B * t)];
    };
  } else {
    const s = Math.sqrt(zeta * zeta - 1);
    const r1 = -w0 * (zeta - s);
    const r2 = -w0 * (zeta + s);
    const c1 = (v0 - r2 * d0) / (r1 - r2);
    const c2 = d0 - c1;
    displacement = (t) => {
      const e1 = Math.exp(r1 * t);
      const e2 = Math.exp(r2 * t);
      return [c1 * e1 + c2 * e2, c1 * r1 * e1 + c2 * r2 * e2];
    };
  }
  return (t) => {
    const [x, v] = displacement(Math.max(t, 0));
    if (Math.abs(x) <= restDelta && Math.abs(v) <= restSpeed) {
      return { value: to, velocity: 0, done: true };
    }
    return { value: to + x, velocity: v, done: false };
  };
}
function settleTime(motion, limit = 30) {
  for (let t = 0; t <= limit; t += 1 / 1e3) {
    if (motion(t).done) return t;
  }
  return Number.POSITIVE_INFINITY;
}
function restValue(motion, limit = 30) {
  for (let t = 0; t <= limit; t += 1 / 60) {
    const state = motion(t);
    if (state.done) return state.value;
  }
  return motion(limit).value;
}

// src/decay.ts
var EDGE_SPRING = { stiffness: 400, damping: 40 };
function timeConstant(deceleration = 0.998) {
  const rate = Math.min(Math.max(deceleration, 0.5), 0.99999);
  return -1 / (1e3 * Math.log(rate));
}
function projectRest(from, velocity, deceleration = 0.998) {
  return from + velocity * timeConstant(deceleration);
}
function nearest(points, value2) {
  let best = value2;
  let distance = Number.POSITIVE_INFINITY;
  for (const point of points) {
    const d = Math.abs(point - value2);
    if (d < distance) {
      distance = d;
      best = point;
    }
  }
  return best;
}
function resolveSnap(snap, value2) {
  return typeof snap === "function" ? snap(value2) : nearest(snap, value2);
}
function friction(from, v0, tau, end, restDelta) {
  return (t) => {
    const e = Math.exp(-Math.max(t, 0) / tau);
    const value2 = from + v0 * tau * (1 - e);
    const velocity = v0 * e;
    if (Math.abs(end - value2) <= restDelta) return { value: end, velocity: 0, done: true };
    return { value: value2, velocity, done: false };
  };
}
function decay(from, options = {}) {
  const v0 = options.velocity ?? 0;
  const tau = timeConstant(options.deceleration);
  const restDelta = options.restDelta ?? 0.5;
  const min = options.min ?? Number.NEGATIVE_INFINITY;
  const max = options.max ?? Number.POSITIVE_INFINITY;
  const edge = { ...EDGE_SPRING, restDelta, ...options.bounce };
  const clamp = (x) => Math.min(Math.max(x, min), max);
  if (from < min || from > max) return spring(from, clamp(from), v0, edge);
  const natural = from + v0 * tau;
  if (options.snap !== void 0) {
    const target = clamp(resolveSnap(options.snap, natural));
    const distance = target - from;
    const fitted = v0 !== 0 ? distance / v0 : -1;
    if (fitted > tau / 4 && fitted < tau * 4) return friction(from, v0, fitted, target, restDelta);
    return spring(from, target, v0, { ...edge, ...options.bounce });
  }
  if (natural >= min && natural <= max) return friction(from, v0, tau, natural, restDelta);
  const bound = natural < min ? min : max;
  const crossing = -tau * Math.log(1 - (bound - from) / (v0 * tau));
  const glide = friction(from, v0, tau, natural, 0);
  const vAtEdge = v0 * Math.exp(-crossing / tau);
  const catcher = spring(bound, bound, vAtEdge, edge);
  return (t) => t < crossing ? glide(t) : catcher(t - crossing);
}
function rubberband(distance, dimension, constant = 0.55) {
  if (dimension <= 0 || constant <= 0) return 0;
  const sign = Math.sign(distance);
  const d = Math.abs(distance);
  return sign * (1 - 1 / (d * constant / dimension + 1)) * dimension;
}
function rubberClamp(value2, min, max, dimension, constant = 0.55) {
  if (value2 < min) return min + rubberband(value2 - min, dimension, constant);
  if (value2 > max) return max + rubberband(value2 - max, dimension, constant);
  return value2;
}

// src/loop.ts
var MAX_DT = 1 / 20;
var tasks = /* @__PURE__ */ new Set();
var scheduled = false;
var manual = false;
var last = -1;
var clock = 0;
var hasRaf = () => typeof requestAnimationFrame === "function";
function schedule() {
  if (scheduled || manual || tasks.size === 0) return;
  scheduled = true;
  if (hasRaf()) requestAnimationFrame(frame);
  else setTimeout(() => frame(now()), 16);
}
function frame(time) {
  scheduled = false;
  if (manual) return;
  const dt = last < 0 ? 1 / 60 : Math.min(Math.max((time - last) / 1e3, 0), MAX_DT);
  last = time;
  run(dt, time);
  if (tasks.size > 0) schedule();
  else last = -1;
}
function run(dt, time) {
  for (const task of [...tasks]) {
    if (tasks.has(task)) task(dt, time);
  }
}
function now() {
  if (manual) return clock;
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
var loop = {
  /** Runs `task` on every frame until the returned function is called. */
  add(task) {
    tasks.add(task);
    schedule();
    return () => {
      tasks.delete(task);
    };
  },
  /**
   * Switches to manual stepping (for tests, server rendering or video export) or back to
   * requestAnimationFrame.
   */
  manual(on = true) {
    manual = on;
    last = -1;
    if (!on) schedule();
  },
  /** Advances the manual clock by `ms` and runs one frame. Only has an effect in manual mode. */
  step(ms = 1e3 / 60) {
    if (!manual) return;
    clock += ms;
    run(Math.min(ms / 1e3, MAX_DT), clock);
  },
  /** Number of running tasks. */
  get size() {
    return tasks.size;
  }
};

// src/reduced-motion.ts
var mode = "user";
function setReducedMotion(value2) {
  mode = value2;
}
function reducedMotion() {
  if (mode !== "user") return mode === "always";
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// src/velocity.ts
var WINDOW = 100;
var STALE = 60;
var VelocityTracker = class {
  #samples = [];
  /** Adds a sample: `time` in milliseconds, `value` in any unit. */
  add(time, value2) {
    const samples = this.#samples;
    const last2 = samples[samples.length - 1];
    if (last2 && time <= last2.t) {
      last2.x = value2;
      return;
    }
    samples.push({ t: time, x: value2 });
    while (samples.length > 2 && samples[0].t < time - WINDOW) samples.shift();
  }
  /** Velocity in units per second at `time` (ms). 0 when the pointer has been resting. */
  velocity(time) {
    const samples = this.#samples;
    const last2 = samples[samples.length - 1];
    if (!last2 || samples.length < 2) return 0;
    if (time !== void 0 && time - last2.t > STALE) return 0;
    const recent = samples.filter((s) => s.t >= last2.t - WINDOW);
    if (recent.length < 2) return 0;
    let mt = 0;
    let mx = 0;
    for (const s of recent) {
      mt += s.t;
      mx += s.x;
    }
    mt /= recent.length;
    mx /= recent.length;
    let num = 0;
    let den = 0;
    for (const s of recent) {
      num += (s.t - mt) * (s.x - mx);
      den += (s.t - mt) * (s.t - mt);
    }
    return den === 0 ? 0 : num / den * 1e3;
  }
  reset() {
    this.#samples = [];
  }
};

// src/value.ts
function settled(value2) {
  const finished = Promise.resolve(value2);
  return { finished, stop() {
  } };
}
var PhysicsValue = class {
  #value;
  #velocity = 0;
  #tracked = false;
  #listeners = /* @__PURE__ */ new Set();
  #tracker = new VelocityTracker();
  #cancel = null;
  #resolve = null;
  constructor(initial2 = 0) {
    this.#value = initial2;
  }
  get() {
    return this.#value;
  }
  /** Units per second, from the running motion or from recent `set` calls. */
  get velocity() {
    return this.#tracked ? this.#tracker.velocity(now()) : this.#velocity;
  }
  get animating() {
    return this.#cancel !== null;
  }
  /** Sets the value directly (e.g. while dragging). Stops any motion and tracks the velocity. */
  set(value2) {
    this.#halt(false);
    this.#tracked = true;
    this.#tracker.add(now(), value2);
    this.#velocity = this.#tracker.velocity();
    this.#emit(value2);
  }
  /** Sets the value and drops all momentum. */
  jump(value2) {
    this.#halt(false);
    this.#tracker.reset();
    this.#tracked = false;
    this.#velocity = 0;
    this.#emit(value2);
  }
  /** Springs to `target`, starting from the current position and velocity. */
  to(target, options = {}) {
    const from = this.#value;
    return this.start(spring(from, target, options.velocity ?? this.velocity, options));
  }
  /** Throws the value with friction, optionally into bounds or onto snap points. */
  throw(options = {}) {
    return this.start(
      decay(this.#value, { ...options, velocity: options.velocity ?? this.velocity })
    );
  }
  /** Runs any motion. Elapsed time starts at 0 on the next frame. */
  start(motion) {
    this.#halt(false);
    if (reducedMotion()) {
      this.jump(restValue(motion));
      return settled(true);
    }
    let elapsed = 0;
    let resolve;
    const finished = new Promise((r) => {
      resolve = r;
    });
    this.#resolve = resolve;
    const remove = loop.add((dt) => {
      elapsed += dt;
      const state = motion(elapsed);
      this.#velocity = state.velocity;
      this.#emit(state.value);
      if (state.done) this.#halt(true);
    });
    this.#cancel = remove;
    this.#tracked = false;
    this.#tracker.reset();
    return {
      finished,
      stop: () => {
        if (this.#resolve === resolve) this.#halt(false);
      }
    };
  }
  /** Stops where it is. The velocity is kept, so a following `to` or `throw` continues it. */
  stop() {
    this.#halt(false);
  }
  /** Calls `listener` on every change. Returns the unsubscribe function. */
  on(listener) {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
  #emit(value2) {
    this.#value = value2;
    for (const listener of [...this.#listeners]) listener(value2, this.#velocity);
  }
  #halt(completed) {
    const cancel = this.#cancel;
    const resolve = this.#resolve;
    this.#cancel = null;
    this.#resolve = null;
    if (cancel) {
      cancel();
      if (completed) this.#velocity = 0;
    }
    resolve?.(completed);
  }
};
function value(initial2 = 0) {
  return new PhysicsValue(initial2);
}

// src/animate.ts
var TRANSFORMS = ["x", "y", "z", "rotate", "scale", "scaleX", "scaleY"];
var registry = /* @__PURE__ */ new WeakMap();
function initial(element, prop) {
  if (prop === "scale" || prop === "scaleX" || prop === "scaleY") return 1;
  if (prop === "opacity") {
    const style = element.style;
    const inline = style ? Number.parseFloat(style.opacity) : Number.NaN;
    if (!Number.isNaN(inline)) return inline;
    if (typeof getComputedStyle !== "function") return 1;
    const computed = Number.parseFloat(getComputedStyle(element).opacity);
    return Number.isNaN(computed) ? 1 : computed;
  }
  if (prop.startsWith("--") && typeof getComputedStyle === "function") {
    const computed = Number.parseFloat(getComputedStyle(element).getPropertyValue(prop));
    return Number.isNaN(computed) ? 0 : computed;
  }
  return 0;
}
function render(element, values) {
  const style = element.style;
  if (!style) return;
  const get = (prop) => values.get(prop)?.get();
  const parts = [];
  const x = get("x");
  const y = get("y");
  const z = get("z");
  if (x !== void 0 || y !== void 0 || z !== void 0) {
    parts.push(`translate3d(${x ?? 0}px, ${y ?? 0}px, ${z ?? 0}px)`);
  }
  const rotate = get("rotate");
  if (rotate !== void 0) parts.push(`rotate(${rotate}deg)`);
  const scale = get("scale");
  if (scale !== void 0) parts.push(`scale(${scale})`);
  const scaleX = get("scaleX");
  if (scaleX !== void 0) parts.push(`scaleX(${scaleX})`);
  const scaleY = get("scaleY");
  if (scaleY !== void 0) parts.push(`scaleY(${scaleY})`);
  if (TRANSFORMS.some((prop) => values.has(prop))) style.transform = parts.join(" ");
  const opacity = values.get("opacity");
  if (opacity) style.opacity = String(Math.min(Math.max(opacity.get(), 0), 1));
  for (const [prop, value2] of values) {
    if (prop.startsWith("--")) style.setProperty(prop, String(value2.get()));
  }
}
function getValue(element, prop) {
  let values = registry.get(element);
  if (!values) {
    values = /* @__PURE__ */ new Map();
    registry.set(element, values);
  }
  let v = values.get(prop);
  if (!v) {
    const map = values;
    v = new PhysicsValue(initial(element, prop));
    let queued = false;
    v.on(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        render(element, map);
      });
    });
    values.set(prop, v);
  }
  return v;
}
function elements(target) {
  if (typeof target === "string") {
    return typeof document === "undefined" ? [] : [...document.querySelectorAll(target)];
  }
  if (typeof Element !== "undefined" && target instanceof Element) return [target];
  return Array.from(target);
}
function group(animations) {
  const finished = Promise.all(animations.map((a) => a.finished)).then((all) => all.every(Boolean));
  return {
    finished,
    stop: () => {
      for (const a of animations) a.stop();
    }
  };
}
function delayed(seconds, start) {
  if (seconds <= 0) return start();
  let inner = null;
  let stopped = false;
  let resolve;
  const finished = new Promise((r) => {
    resolve = r;
  });
  const timer = setTimeout(() => {
    if (stopped) return;
    inner = start();
    inner.finished.then(resolve);
  }, seconds * 1e3);
  return {
    finished,
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      if (inner) inner.stop();
      else resolve(false);
    }
  };
}
function animate(target, props, options = {}) {
  const { velocity, delay = 0, stagger = 0, ...spring2 } = options;
  const animations = elements(target).map(
    (element, index) => delayed(
      delay + index * stagger,
      () => group(
        Object.keys(props).map(
          (prop) => getValue(element, prop).to(props[prop], {
            ...spring2,
            ...velocity?.[prop] !== void 0 ? { velocity: velocity[prop] } : {}
          })
        )
      )
    )
  );
  return group(animations);
}
function set(target, props) {
  for (const element of elements(target)) {
    for (const prop of Object.keys(props)) {
      getValue(element, prop).jump(props[prop]);
    }
  }
}

// src/drag.ts
var FREE = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
function ranges(element, x, y, bounds) {
  const b = typeof bounds === "function" ? bounds() : bounds;
  if (!b) return { x: FREE, y: FREE };
  if (typeof Element !== "undefined" && b instanceof Element) {
    const outer = b.getBoundingClientRect();
    const inner = element.getBoundingClientRect();
    const left = inner.left - x;
    const top = inner.top - y;
    return {
      x: [outer.left - left, outer.right - left - inner.width],
      y: [outer.top - top, outer.bottom - top - inner.height]
    };
  }
  const box = b;
  return {
    x: [box.left ?? FREE[0], box.right ?? FREE[1]],
    y: [box.top ?? FREE[0], box.bottom ?? FREE[1]]
  };
}
function draggable(element, options = {}) {
  const axis = options.axis ?? "both";
  const x = getValue(element, "x");
  const y = getValue(element, "y");
  const moveX = axis !== "y";
  const moveY = axis !== "x";
  let pointer = null;
  let start = { px: 0, py: 0, x: 0, y: 0 };
  let range = { x: FREE, y: FREE };
  const info = () => ({
    x: x.get(),
    y: y.get(),
    velocityX: x.velocity,
    velocityY: y.velocity
  });
  const previousTouchAction = element.style.touchAction;
  element.style.touchAction = axis === "x" ? "pan-y" : axis === "y" ? "pan-x" : "none";
  const place = (value2, [min, max], dimension) => {
    if (options.rubberband === false) return Math.min(Math.max(value2, min), max);
    return rubberClamp(value2, min, max, dimension, options.rubberband ?? 0.55);
  };
  const down = (event) => {
    if (pointer !== null || event.pointerType === "mouse" && event.button !== 0) return;
    pointer = event.pointerId;
    element.setPointerCapture?.(event.pointerId);
    x.stop();
    y.stop();
    start = { px: event.clientX, py: event.clientY, x: x.get(), y: y.get() };
    range = ranges(element, start.x, start.y, options.bounds);
    x.jump(start.x);
    y.jump(start.y);
    if (moveX) x.set(start.x);
    if (moveY) y.set(start.y);
    options.onStart?.(info());
  };
  const move = (event) => {
    if (event.pointerId !== pointer) return;
    const viewport = typeof window !== "undefined" ? window : { innerWidth: 1e3, innerHeight: 1e3 };
    if (moveX) x.set(place(start.x + event.clientX - start.px, range.x, viewport.innerWidth));
    if (moveY) y.set(place(start.y + event.clientY - start.py, range.y, viewport.innerHeight));
    options.onMove?.(info());
  };
  const release = (value2, [min, max], snap) => {
    const throwOptions = {
      min,
      max,
      bounce: options.spring,
      ...options.deceleration !== void 0 ? { deceleration: options.deceleration } : {},
      ...snap !== void 0 ? { snap } : {}
    };
    if (options.inertia !== false) {
      value2.throw(throwOptions);
      return;
    }
    value2.throw({ ...throwOptions, velocity: 0 });
  };
  const up = (event) => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    element.releasePointerCapture?.(event.pointerId);
    options.onEnd?.(info());
    if (moveX) release(x, range.x, options.snap?.x);
    if (moveY) release(y, range.y, options.snap?.y);
  };
  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", up);
  return {
    x,
    y,
    get dragging() {
      return pointer !== null;
    },
    destroy() {
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
      element.style.touchAction = previousTouchAction;
    }
  };
}

// src/integrate.ts
function rk4(state, t, dt, f) {
  const n = state.length;
  const add = (k, h) => state.map((s, i) => s + (k[i] ?? 0) * h);
  const k1 = f(state, t);
  const k2 = f(add(k1, dt / 2), t + dt / 2);
  const k3 = f(add(k2, dt / 2), t + dt / 2);
  const k4 = f(add(k3, dt), t + dt);
  const next = new Array(n);
  for (let i = 0; i < n; i++) {
    next[i] = (state[i] ?? 0) + dt / 6 * ((k1[i] ?? 0) + 2 * (k2[i] ?? 0) + 2 * (k3[i] ?? 0) + (k4[i] ?? 0));
  }
  return next;
}
function system(f, initial2, step = 1 / 240) {
  let state = [...initial2];
  let time = 0;
  let pending = 0;
  return {
    get state() {
      return state;
    },
    get time() {
      return time;
    },
    advance(seconds) {
      pending += seconds;
      while (pending >= step) {
        state = rk4(state, time, step, f);
        time += step;
        pending -= step;
      }
      return state;
    },
    reset(next) {
      state = [...next];
      pending = 0;
    }
  };
}

// src/scroller.ts
var LINE = 16;
var WHEEL_IDLE = 120;
var DEFAULT_SPRING = { duration: 0.5, bounce: 0 };
function scroller(viewport, options = {}) {
  const axis = options.axis ?? "y";
  const content = options.content ?? viewport.firstElementChild;
  if (!content) throw new Error("A scroller needs a content element inside the viewport.");
  const spring2 = options.spring ?? DEFAULT_SPRING;
  const tx = getValue(content, "x");
  const ty = getValue(content, "y");
  const moveX = axis !== "y";
  const moveY = axis !== "x";
  const max = { x: 0, y: 0 };
  let wheelTimer = null;
  const measure = () => {
    max.x = Math.max(0, Math.max(content.scrollWidth, content.offsetWidth) - viewport.clientWidth);
    max.y = Math.max(
      0,
      Math.max(content.scrollHeight, content.offsetHeight) - viewport.clientHeight
    );
  };
  measure();
  const clamp = (value2, limit) => Math.min(Math.max(value2, 0), limit);
  const flip = (snap) => {
    if (snap === void 0) return void 0;
    if (typeof snap === "function") return (p) => -snap(-p);
    return snap.map((p) => -p);
  };
  const previousOverflow = viewport.style.overflow;
  viewport.style.overflow = "hidden";
  const drag = draggable(content, {
    axis,
    rubberband: options.rubberband ?? 0.55,
    ...options.deceleration !== void 0 ? { deceleration: options.deceleration } : {},
    spring: options.spring ?? { stiffness: 400, damping: 40 },
    bounds: () => {
      measure();
      return { left: -max.x, right: 0, top: -max.y, bottom: 0 };
    },
    snap: {
      ...moveX && options.snap?.x ? { x: flip(options.snap.x) } : {},
      ...moveY && options.snap?.y ? { y: flip(options.snap.y) } : {}
    }
  });
  const read = () => ({ x: 0 - tx.get(), y: 0 - ty.get() });
  const report = () => options.onScroll?.(read());
  const stopX = tx.on(report);
  const stopY = ty.on(report);
  const settle = (value2, limit, snap) => {
    value2.throw({
      velocity: 0,
      min: -limit,
      max: 0,
      bounce: spring2,
      ...snap !== void 0 ? { snap: flip(snap) } : {}
    });
  };
  const wheel = (event) => {
    measure();
    const unit = event.deltaMode === 1 ? LINE : event.deltaMode === 2 ? viewport.clientHeight : 1;
    const dx = moveX ? event.deltaX * unit : 0;
    const dy = moveY ? event.deltaY * unit : 0;
    const nx = clamp(-tx.get() + dx, max.x);
    const ny = clamp(-ty.get() + dy, max.y);
    if (nx === -tx.get() && ny === -ty.get()) return;
    event.preventDefault();
    if (dx) {
      tx.stop();
      tx.set(-nx);
    }
    if (dy) {
      ty.stop();
      ty.set(-ny);
    }
    if (wheelTimer !== null) window.clearTimeout(wheelTimer);
    if (options.snap) {
      wheelTimer = window.setTimeout(() => {
        wheelTimer = null;
        if (moveX) settle(tx, max.x, options.snap?.x);
        if (moveY) settle(ty, max.y, options.snap?.y);
      }, WHEEL_IDLE);
    }
  };
  if (options.wheel ?? true) viewport.addEventListener("wheel", wheel, { passive: false });
  const scrollTo = (position, to = spring2) => {
    measure();
    if (position.x !== void 0 && moveX) tx.to(-clamp(position.x, max.x), to);
    if (position.y !== void 0 && moveY) ty.to(-clamp(position.y, max.y), to);
  };
  const scrollBy = (delta, to) => scrollTo({ x: -tx.get() + (delta.x ?? 0), y: -ty.get() + (delta.y ?? 0) }, to);
  const key = (event) => {
    if (event.target !== viewport || event.altKey || event.ctrlKey || event.metaKey) return;
    const page = moveY ? viewport.clientHeight : viewport.clientWidth;
    const step = LINE * 3;
    const along = (n) => moveY ? { y: n } : { x: n };
    let to = null;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        to = { x: -tx.get() + (moveY ? 0 : step), y: -ty.get() + (moveY ? step : 0) };
        break;
      case "ArrowUp":
      case "ArrowLeft":
        to = { x: -tx.get() - (moveY ? 0 : step), y: -ty.get() - (moveY ? step : 0) };
        break;
      case "PageDown":
        to = along((moveY ? -ty.get() : -tx.get()) + page * 0.9);
        break;
      case "PageUp":
        to = along((moveY ? -ty.get() : -tx.get()) - page * 0.9);
        break;
      case " ":
        to = along((moveY ? -ty.get() : -tx.get()) + (event.shiftKey ? -page : page) * 0.9);
        break;
      case "Home":
        to = { x: moveX ? 0 : void 0, y: moveY ? 0 : void 0 };
        break;
      case "End":
        to = { x: moveX ? max.x : void 0, y: moveY ? max.y : void 0 };
        break;
    }
    if (!to) return;
    event.preventDefault();
    scrollTo(to);
  };
  if (options.keys ?? true) {
    if (!viewport.hasAttribute("tabindex")) viewport.tabIndex = 0;
    viewport.addEventListener("keydown", key);
  }
  let observer = null;
  const refresh = () => {
    measure();
    if (moveY && -ty.get() > max.y) ty.to(-max.y, spring2);
    if (moveX && -tx.get() > max.x) tx.to(-max.x, spring2);
  };
  if (typeof ResizeObserver === "function") {
    observer = new ResizeObserver(refresh);
    observer.observe(viewport);
    observer.observe(content);
  }
  return {
    get position() {
      return read();
    },
    max,
    x: tx,
    y: ty,
    scrollTo,
    scrollBy,
    refresh,
    destroy() {
      drag.destroy();
      stopX();
      stopY();
      observer?.disconnect();
      if (wheelTimer !== null) window.clearTimeout(wheelTimer);
      viewport.removeEventListener("wheel", wheel);
      viewport.removeEventListener("keydown", key);
      viewport.style.overflow = previousOverflow;
    }
  };
}

// src/world.ts
var SLEEP_DISTANCE = 4;
var SLEEP_TIME = 1;
var WAKE_SPEED = 60;
var BOX_SLOP = 1e-3;
var STICK_SPEED = 3;
var BOX_REST_DAMPING = 0.9;
function corner(body, k) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const lx = (k === 0 || k === 3 ? -1 : 1) * (body.width / 2);
  const ly = (k < 2 ? -1 : 1) * (body.height / 2);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}
function vertex(body, k) {
  if (body.shape === "box") return corner(body, k);
  const v = body.local[k];
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + v.x * c - v.y * s, y: body.y + v.x * s + v.y * c };
}
function corners(body) {
  return body.shape === "box" ? 4 : body.local.length;
}
function outline(body) {
  return Array.from({ length: corners(body) }, (_, k) => vertex(body, k));
}
function measurePolygon(points) {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const cross = p.x * q.y - q.x * p.y;
    area += cross / 2;
    cx += (p.x + q.x) * cross / 6;
    cy += (p.y + q.y) * cross / 6;
  }
  cx /= area;
  cy /= area;
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const px = p.x - cx;
    const py = p.y - cy;
    const qx = q.x - cx;
    const qy = q.y - cy;
    const cross = Math.abs(px * qy - qx * py);
    numerator += cross * (px * px + py * py + (px * qx + py * qy) + (qx * qx + qy * qy));
    denominator += cross;
  }
  return { area: Math.abs(area), cx, cy, inertia: numerator / (6 * denominator) };
}
function convexHull(points) {
  const sorted = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
  const turn = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const build = (input) => {
    const out = [];
    for (const p of input) {
      while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0)
        out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...build(sorted), ...build([...sorted].reverse())];
}
function regularPolygon(sides, radius, rotation = 0) {
  return Array.from({ length: sides }, (_, i) => {
    const a = rotation + i / sides * Math.PI * 2;
    return { x: Math.cos(a) * radius, y: Math.sin(a) * radius };
  });
}
function reach(body, nx, ny) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return body.width / 2 * Math.abs(c * nx + s * ny) + body.height / 2 * Math.abs(-s * nx + c * ny);
}
function toLocal(body, p) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const dx = p.x - body.x;
  const dy = p.y - body.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}
var World = class {
  constructor(options = {}) {
    this.bodies = [];
    this.links = [];
    this.joints = [];
    this.bounds = null;
    this.#container = null;
    this.#grabs = /* @__PURE__ */ new Set();
    this.#stopLoop = null;
    this.#pending = 0;
    this.#busy = true;
    this.#steps = 0;
    this.#observer = null;
    this.#running = false;
    /** Speed that gravity adds per step along the normal of a floor contact, in px/s. */
    this.#weight = 0;
    this.#down = { x: 0, y: 1 };
    /** Bounce speed of each face contact, set in the first solver pass of a step. */
    this.#bounce = /* @__PURE__ */ new Map();
    this.#options = options;
    this.gravity = options.gravity ?? { x: 0, y: 9.81 };
    this.pixelsPerMeter = options.pixelsPerMeter ?? 500;
    this.airDrag = options.airDrag ?? 0.05;
    this.rollingResistance = options.rollingResistance ?? 0.05;
    this.iterations = options.iterations ?? 4;
    this.#rate = options.rate ?? 240;
    this.#random = (options.seed ?? 1) >>> 0;
    this.#legacy = options.legacyStepping ?? false;
    this.setBounds(options.bounds ?? null);
  }
  #rate;
  #options;
  #container;
  #grabs;
  #stopLoop;
  #pending;
  #busy;
  #steps;
  #random;
  #legacy;
  #observer;
  #running;
  #weight;
  #down;
  #bounce;
  /** Sets the walls. With an element, they follow its size. */
  setBounds(bounds) {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#container = null;
    if (bounds && typeof HTMLElement !== "undefined" && bounds instanceof HTMLElement) {
      this.#container = bounds;
      const read = () => {
        this.bounds = { left: 0, top: 0, right: bounds.clientWidth, bottom: bounds.clientHeight };
        this.wake();
      };
      read();
      if (typeof ResizeObserver === "function") {
        this.#observer = new ResizeObserver(read);
        this.#observer.observe(bounds);
      }
    } else {
      this.bounds = bounds ?? null;
      this.wake();
    }
  }
  add(options) {
    const ppm = this.pixelsPerMeter;
    const polygon = options.vertices !== void 0;
    const box = !polygon && options.width !== void 0 && options.height !== void 0;
    let w = options.width ?? 0;
    let h = options.height ?? 0;
    let local = [];
    let centre = { x: options.x, y: options.y };
    let spread = 0;
    let moment = 0;
    let shapeArea = 0;
    if (polygon) {
      const given = convexHull(options.vertices);
      if (given.length < 3) throw new Error("A polygon needs at least three vertices.");
      const m = measurePolygon(given);
      if (!(m.area > 0)) throw new Error("The vertices of a polygon must enclose an area.");
      const signed = given.reduce((sum, p, i) => {
        const q = given[(i + 1) % given.length];
        return sum + (p.x * q.y - q.x * p.y);
      }, 0);
      const ordered = signed < 0 ? [...given].reverse() : [...given];
      local = ordered.map((p) => ({ x: p.x - m.cx, y: p.y - m.cy }));
      centre = { x: options.x + m.cx, y: options.y + m.cy };
      spread = Math.max(...local.map((p) => Math.hypot(p.x, p.y)));
      const xs = local.map((p) => p.x);
      const ys = local.map((p) => p.y);
      w = Math.max(...xs) - Math.min(...xs);
      h = Math.max(...ys) - Math.min(...ys);
      moment = m.inertia;
      shapeArea = m.area;
    }
    const r = polygon ? spread : box ? Math.hypot(w, h) / 2 : options.radius ?? 0;
    if (!polygon && !box && !(r > 0)) {
      throw new Error("A body needs a radius, a width and a height, or vertices.");
    }
    const area = polygon ? shapeArea / ppm ** 2 : box ? w / ppm * (h / ppm) : Math.PI * (r / ppm) ** 2;
    const mass = options.fixed ? Number.POSITIVE_INFINITY : options.mass ?? area * (options.density ?? 1);
    const body = {
      x: centre.x,
      y: centre.y,
      vx: options.vx ?? 0,
      vy: options.vy ?? 0,
      angle: options.angle ?? 0,
      spin: options.spin ?? 0,
      shape: polygon ? "polygon" : box ? "box" : "circle",
      radius: r,
      width: w,
      height: h,
      mass,
      restitution: options.restitution ?? 0.5,
      friction: options.friction ?? 0.4,
      fixed: options.fixed ?? false,
      sleeping: false,
      element: options.element ?? null,
      sensor: options.sensor ?? false,
      onEnter: options.onEnter,
      onLeave: options.onLeave,
      inside: /* @__PURE__ */ new Set(),
      local,
      invMass: options.fixed ? 0 : 1 / mass,
      // Solid disc: I = ½·m·r², solid box: I = m·(w² + h²)/12, with lengths in pixels so
      // impulses stay in pixel units.
      invInertia: options.fixed ? 0 : polygon ? 1 / (mass * moment) : box ? 12 / (mass * (w * w + h * h)) : 2 / (mass * r * r),
      rest: { x: centre.x, y: centre.y, a: 0, time: 0 }
    };
    if (polygon && options.element) {
      const minX = Math.min(...local.map((p) => p.x));
      const minY = Math.min(...local.map((p) => p.y));
      options.element.style.transformOrigin = `${-minX}px ${-minY}px`;
    }
    this.bodies.push(body);
    this.#draw(body);
    this.#busy = true;
    this.#run();
    return body;
  }
  remove(body) {
    const index = this.bodies.indexOf(body);
    if (index >= 0) this.bodies.splice(index, 1);
    this.wake();
    for (let i = this.links.length - 1; i >= 0; i--) {
      const link = this.links[i];
      if (link.a === body || link.b === body) this.links.splice(i, 1);
    }
    for (let i = this.joints.length - 1; i >= 0; i--) {
      const joint = this.joints[i];
      if (joint.a === body || joint.b === body) this.joints.splice(i, 1);
    }
    for (const other of this.bodies) {
      if (other.inside.delete(body)) other.onLeave?.(body);
    }
    for (const grab of this.#grabs) if (grab.body === body) this.#grabs.delete(grab);
  }
  /**
   * Fixes a point of a body to a point of the page: the body can still turn around it, like a
   * pendulum on a nail. `at` defaults to the body's centre; a `motor` turns it.
   */
  pin(body, at = { x: body.x, y: body.y }, motor = null) {
    const joint = {
      kind: "pin",
      a: body,
      b: null,
      localA: toLocal(body, at),
      localB: { x: 0, y: 0 },
      point: { x: at.x, y: at.y },
      length: 0,
      motor
    };
    this.joints.push(joint);
    this.wake(body);
    return joint;
  }
  /** Joins two bodies at a point so they can turn against each other: a hinge or an elbow. */
  hinge(a, b, at, motor = null) {
    const joint = {
      kind: "pin",
      a,
      b,
      localA: toLocal(a, at),
      localB: toLocal(b, at),
      point: { x: at.x, y: at.y },
      length: 0,
      motor
    };
    this.joints.push(joint);
    this.wake(a);
    this.wake(b);
    return joint;
  }
  /** A rigid rod of fixed length between two bodies, or between a body and a point of the page. */
  rod(a, b, options = {}) {
    const other = "mass" in b ? b : null;
    const from = options.from ?? { x: a.x, y: a.y };
    const to = options.to ?? (other ? { x: other.x, y: other.y } : b);
    const joint = {
      kind: "rod",
      a,
      b: other,
      localA: toLocal(a, from),
      localB: other ? toLocal(other, to) : { x: 0, y: 0 },
      point: other ? { x: 0, y: 0 } : { x: to.x, y: to.y },
      length: options.length ?? Math.hypot(to.x - from.x, to.y - from.y),
      motor: null
    };
    this.joints.push(joint);
    this.wake(a);
    if (other) this.wake(other);
    return joint;
  }
  unjoin(joint) {
    const index = this.joints.indexOf(joint);
    if (index >= 0) this.joints.splice(index, 1);
    this.wake(joint.a);
    if (joint.b) this.wake(joint.b);
  }
  /** The bodies that overlap a sensor right now. */
  touching(sensor) {
    return Array.from(sensor.inside);
  }
  /** Connects two bodies with a damped spring. */
  link(a, b, options = {}) {
    const link = {
      a,
      b,
      length: options.length ?? Math.hypot(b.x - a.x, b.y - a.y),
      frequency: options.frequency ?? 4,
      damping: options.damping ?? 0.3
    };
    this.links.push(link);
    this.wake(a);
    this.wake(b);
    return link;
  }
  unlink(link) {
    const index = this.links.indexOf(link);
    if (index >= 0) this.links.splice(index, 1);
  }
  /** Body under a point, if any. */
  bodyAt(x, y) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const body = this.bodies[i];
      if (body.shape === "box") {
        const c = Math.cos(body.angle);
        const s = Math.sin(body.angle);
        const lx = (x - body.x) * c + (y - body.y) * s;
        const ly = -(x - body.x) * s + (y - body.y) * c;
        if (Math.abs(lx) <= body.width / 2 && Math.abs(ly) <= body.height / 2) return body;
      } else if (body.shape === "polygon") {
        const points = outline(body);
        const inside = points.every((p, i2) => {
          const q = points[(i2 + 1) % points.length];
          return (x - p.x) * (q.y - p.y) - (y - p.y) * (q.x - p.x) <= 0;
        });
        if (inside) return body;
      } else if ((body.x - x) ** 2 + (body.y - y) ** 2 <= body.radius ** 2) return body;
    }
    return null;
  }
  /** Pulls a body towards a moving point with a stiff spring. Released bodies keep their speed. */
  grab(body, x, y) {
    const grab = { body, target: { x, y } };
    this.#grabs.add(grab);
    this.wake(body);
    return {
      move: (nx, ny) => {
        grab.target = { x: nx, y: ny };
        this.wake(body);
      },
      release: () => {
        this.#grabs.delete(grab);
      }
    };
  }
  /** Adds an impulse in kg·px/s at the centre (or `at` a point on the body for spin). */
  push(body, impulse, at) {
    body.vx += impulse.x * body.invMass;
    body.vy += impulse.y * body.invMass;
    if (at)
      body.spin += ((at.x - body.x) * impulse.y - (at.y - body.y) * impulse.x) * body.invInertia;
    this.wake(body);
  }
  /**
   * Lets the pointer grab and throw bodies inside `element` (default: the bounds element).
   * Returns a function that removes the listeners.
   */
  bindPointer(element = this.#container) {
    if (!element) return () => {
    };
    const active = /* @__PURE__ */ new Map();
    const local = (event) => {
      const rect = element.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const down = (event) => {
      const p = local(event);
      const body = this.bodyAt(p.x, p.y);
      if (!body || body.fixed) return;
      event.preventDefault();
      element.setPointerCapture?.(event.pointerId);
      active.set(event.pointerId, this.grab(body, p.x, p.y));
    };
    const move = (event) => {
      const grab = active.get(event.pointerId);
      if (!grab) return;
      const p = local(event);
      grab.move(p.x, p.y);
    };
    const up = (event) => {
      active.get(event.pointerId)?.release();
      active.delete(event.pointerId);
    };
    const touchAction = element.style.touchAction;
    element.style.touchAction = "none";
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    return () => {
      for (const grab of active.values()) grab.release();
      element.style.touchAction = touchAction;
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
    };
  }
  /** Starts the simulation on the shared frame loop. */
  start() {
    this.#running = true;
    this.#run();
    return this;
  }
  /** Pauses the simulation. */
  stop() {
    this.#running = false;
    this.#stopLoop?.();
    this.#stopLoop = null;
    return this;
  }
  /** True while the world runs and something moves. A world at rest uses no CPU. */
  get awake() {
    return this.#stopLoop !== null;
  }
  /**
   * Wakes one resting body, or all of them, e.g. after you changed bodies by hand. Bodies
   * sleep one by one, so a big pile stays calm while a single ball keeps rolling.
   */
  wake(body) {
    for (const b of body ? [body] : this.bodies) {
      b.sleeping = false;
      b.rest = { x: b.x, y: b.y, a: b.angle * b.radius, time: 0 };
    }
    this.#busy = true;
    this.#run();
  }
  #run() {
    this.#busy = true;
    if (!this.#running || this.#stopLoop) return;
    this.#stopLoop = loop.add((dt) => this.#frame(dt));
  }
  destroy() {
    this.stop();
    this.#observer?.disconnect();
    this.bodies.length = 0;
    this.links.length = 0;
    this.joints.length = 0;
    this.#grabs.clear();
  }
  #frame(dt) {
    const h = 1 / this.#rate;
    this.#pending = Math.min(this.#pending + dt, h * 32);
    while (this.#pending >= h) {
      this.step(h);
      this.#pending -= h;
    }
    if (this.#legacy) {
      this.#sense();
      this.#busy = this.#settle(dt);
    }
    for (const body of this.bodies) this.#draw(body);
    this.#options.onFrame?.(this);
    if (!this.#busy) {
      this.#stopLoop?.();
      this.#stopLoop = null;
    }
  }
  /**
   * A body sleeps when it has not moved more than a pixel for a second. Measuring displacement
   * instead of speed ignores the tiny velocity that gravity adds to resting bodies every step.
   * Returns false when nothing is left that moves.
   */
  #settle(dt) {
    let busy = this.#grabs.size > 0;
    for (const { body } of this.#grabs) body.rest.time = 0;
    for (const body of this.bodies) {
      if (body.fixed || body.sleeping) continue;
      const rest = body.rest;
      const arc = body.angle * body.radius;
      if (Math.abs(body.x - rest.x) > SLEEP_DISTANCE || Math.abs(body.y - rest.y) > SLEEP_DISTANCE || Math.abs(arc - rest.a) > SLEEP_DISTANCE) {
        body.rest = { x: body.x, y: body.y, a: arc, time: 0 };
      } else {
        rest.time += dt;
      }
      if (rest.time >= SLEEP_TIME && !this.#isGrabbed(body)) {
        body.sleeping = true;
        body.vx = 0;
        body.vy = 0;
        body.spin = 0;
      } else busy = true;
    }
    return busy;
  }
  /** Simulated seconds since the world was created. Counts steps, not frames. */
  get time() {
    return this.#steps / this.#rate;
  }
  /** A deterministic random number in [0, 1), from the world's seed. */
  random() {
    this.#random = this.#random + 1831565813 >>> 0;
    let t = this.#random;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  /**
   * Simulates `seconds` right now, without the frame loop and without touching the page: no
   * drawing and no `onFrame`. Use it for tests, server-side runs and replays. Returns the number
   * of steps that ran.
   */
  advance(seconds) {
    const h = 1 / this.#rate;
    this.#pending += seconds;
    let n = 0;
    while (this.#pending >= h - 1e-12) {
      this.step(h);
      this.#pending -= h;
      n++;
    }
    if (this.#pending < 0) this.#pending = 0;
    return n;
  }
  /** The state of every body, the clock and the random generator, to store or compare. */
  snapshot() {
    return {
      version: 1,
      time: this.time,
      pending: this.#pending,
      random: this.#random,
      bodies: this.bodies.map((b) => ({
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        angle: b.angle,
        spin: b.spin,
        sleeping: b.sleeping,
        rest: { ...b.rest }
      }))
    };
  }
  /**
   * Puts the world back to a snapshot. The world must hold the same bodies in the same order
   * (joints, links and bounds are not part of a snapshot).
   */
  restore(snapshot) {
    if (snapshot.bodies.length !== this.bodies.length) {
      throw new Error("The snapshot has a different number of bodies than the world.");
    }
    snapshot.bodies.forEach((state, i) => {
      const body = this.bodies[i];
      Object.assign(body, state, { rest: { ...state.rest } });
      this.#draw(body);
    });
    this.#steps = Math.round(snapshot.time * this.#rate);
    this.#pending = snapshot.pending;
    this.#random = snapshot.random;
    this.#busy = true;
    this.#run();
  }
  /** A short hash of the state of all bodies. Two runs agree exactly when their hashes do. */
  hash() {
    let h = 2166136261;
    const view = new DataView(new ArrayBuffer(8));
    const add = (n) => {
      view.setFloat64(0, n);
      for (let i = 0; i < 8; i++) h = Math.imul(h ^ view.getUint8(i), 16777619) >>> 0;
    };
    for (const b of this.bodies) {
      add(b.x);
      add(b.y);
      add(b.vx);
      add(b.vy);
      add(b.angle);
      add(b.spin);
      add(b.sleeping ? 1 : 0);
    }
    return h.toString(16).padStart(8, "0");
  }
  #isGrabbed(body) {
    for (const grab of this.#grabs) if (grab.body === body) return true;
    return false;
  }
  #draw(body) {
    const el = body.element;
    if (!el) return;
    let w = body.shape === "box" ? body.width / 2 : body.radius;
    let h = body.shape === "box" ? body.height / 2 : body.radius;
    if (body.shape === "polygon") {
      w = -Math.min(...body.local.map((p) => p.x));
      h = -Math.min(...body.local.map((p) => p.y));
    }
    el.style.transform = `translate3d(${body.x - w}px, ${body.y - h}px, 0) rotate(${body.angle}rad)`;
  }
  /** Advances the simulation by `dt` seconds. Called for you while the world runs. */
  step(dt) {
    this.#stepBodies(dt);
    this.#steps++;
    if (!this.#legacy) {
      this.#sense();
      this.#busy = this.#settle(dt);
    }
  }
  #stepBodies(dt) {
    const ppm = this.pixelsPerMeter;
    const gx = this.gravity.x * ppm;
    const gy = this.gravity.y * ppm;
    const drag = Math.exp(-this.airDrag * dt);
    this.#weight = Math.hypot(gx, gy) * dt;
    if (this.#weight > 0) this.#down = { x: gx * dt / this.#weight, y: gy * dt / this.#weight };
    for (const body of this.bodies) {
      if (body.fixed || body.sleeping) continue;
      body.vx = (body.vx + gx * dt) * drag;
      body.vy = (body.vy + gy * dt) * drag;
      body.spin *= drag;
    }
    for (const link of this.links) this.#spring(link, dt);
    for (const { body, target } of this.#grabs) {
      const w = 2 * Math.PI * 8;
      const k = w * w;
      const c = 2 * w;
      const den = 1 + dt * c + dt * dt * k;
      body.vx = (body.vx + dt * k * (target.x - body.x)) / den;
      body.vy = (body.vy + dt * k * (target.y - body.y)) / den;
      body.spin *= 0.9;
    }
    for (const body of this.bodies) {
      if (body.fixed || body.sleeping) continue;
      body.x += body.vx * dt;
      body.y += body.vy * dt;
      body.angle += body.spin * dt;
    }
    this.#bounce.clear();
    const bodies = [...this.bodies].sort((a, b) => a.x - a.radius - (b.x - b.radius));
    const restingSpeed = 0.5 * ppm;
    for (let pass = 0; pass < this.iterations; pass++) {
      for (const joint of this.joints) this.#joint(joint, dt);
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < bodies.length; j++) {
          const b = bodies[j];
          if (b.x - b.radius > a.x + a.radius) break;
          if ((a.fixed || a.sleeping) && (b.fixed || b.sleeping)) continue;
          if (a.sensor || b.sensor) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const sum = a.radius + b.radius;
          const d2 = dx * dx + dy * dy;
          if (d2 >= sum * sum) continue;
          this.#collide(a, b, restingSpeed, pass === 0);
        }
        if (this.bounds && !a.fixed && !a.sleeping && !a.sensor) {
          this.#walls(a, this.bounds, restingSpeed, pass === 0);
        }
      }
    }
  }
  /** Finds the contacts of two bodies whose circles around them overlap and resolves them. */
  #collide(a, b, restingSpeed, report) {
    if (a.shape === "circle" && b.shape === "circle") {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const nx2 = d > 1e-9 ? dx / d : 1;
      const ny2 = d > 1e-9 ? dy / d : 0;
      this.#contact(
        a,
        b,
        nx2,
        ny2,
        a.radius + b.radius - d,
        nx2 * a.radius,
        ny2 * a.radius,
        -nx2 * b.radius,
        -ny2 * b.radius,
        restingSpeed,
        report,
        1
      );
      return;
    }
    const flip = a.shape === "circle" || a.shape === "box" && b.shape === "polygon";
    const first = flip ? b : a;
    const second = flip ? a : b;
    const m = this.#manifold(first, second);
    if (!m) return;
    const share = m.points.length > 1 ? 0.5 : 1;
    const nx = flip ? -m.nx : m.nx;
    const ny = flip ? -m.ny : m.ny;
    let goal;
    if (m.points.length > 1) {
      const inner = this.#bounce.get(a) ?? /* @__PURE__ */ new Map();
      this.#bounce.set(a, inner);
      if (report) {
        const mx = m.points.reduce((sum, p) => sum + p.x, 0) / m.points.length;
        const my = m.points.reduce((sum, p) => sum + p.y, 0) / m.points.length;
        const speed = (body, o) => o === "x" ? body.vx - body.spin * (my - body.y) : body.vy + body.spin * (mx - body.x);
        const vn = (speed(b, "x") - speed(a, "x")) * nx + (speed(b, "y") - speed(a, "y")) * ny;
        goal = -vn < restingSpeed ? 0 : -Math.min(a.restitution, b.restitution) * vn;
        inner.set(b, goal);
      } else goal = inner.get(b) ?? 0;
    }
    const rounds = m.points.length > 1 ? 4 : 1;
    const given = m.points.map(() => ({ jn: 0 }));
    for (let round = 0; round < rounds; round++) {
      for (const [index, p] of m.points.entries()) {
        const ra = flip ? { x: p.x - b.x, y: p.y - b.y } : { x: p.x - a.x, y: p.y - a.y };
        const rb = flip ? { x: p.x - a.x, y: p.y - a.y } : { x: p.x - b.x, y: p.y - b.y };
        const depth = round === 0 ? p.depth : 0;
        this.#contact(
          a,
          b,
          nx,
          ny,
          depth,
          ra.x,
          ra.y,
          rb.x,
          rb.y,
          restingSpeed,
          report && round === 0,
          share,
          goal,
          m.points.length > 1 ? given[index] : void 0
        );
      }
    }
  }
  /** Contact between a box or polygon and a second body, normal from the first to the second. */
  #manifold(first, second) {
    if (second.shape === "circle") {
      return first.shape === "polygon" ? this.#polyCircle(first, second) : this.#boxCircle(first, second);
    }
    return first.shape === "box" && second.shape === "box" ? this.#boxBox(first, second) : this.#polyPoly(first, second);
  }
  #polyCircle(poly, circle) {
    const points = outline(poly);
    let inside = true;
    let deepest = Number.NEGATIVE_INFINITY;
    let face = { x: 0, y: 0 };
    let nearest2 = Number.POSITIVE_INFINITY;
    let near = { x: 0, y: 0 };
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const q = points[(i + 1) % points.length];
      const ex = q.x - p.x;
      const ey = q.y - p.y;
      const length = Math.hypot(ex, ey) || 1e-9;
      const nx2 = ey / length;
      const ny2 = -ex / length;
      const side = (circle.x - p.x) * nx2 + (circle.y - p.y) * ny2;
      if (side > 0) inside = false;
      if (side > deepest) {
        deepest = side;
        face = { x: nx2, y: ny2 };
      }
      const t = Math.max(
        0,
        Math.min(1, ((circle.x - p.x) * ex + (circle.y - p.y) * ey) / (length * length))
      );
      const cx = p.x + ex * t;
      const cy = p.y + ey * t;
      const d = Math.hypot(circle.x - cx, circle.y - cy);
      if (d < nearest2) {
        nearest2 = d;
        near = { x: cx, y: cy };
      }
    }
    if (inside) {
      const depth = circle.radius - deepest;
      const qx = circle.x - face.x * deepest;
      const qy = circle.y - face.y * deepest;
      return { nx: face.x, ny: face.y, points: [{ x: qx, y: qy, depth }] };
    }
    if (nearest2 >= circle.radius) return null;
    const nx = nearest2 > 1e-9 ? (circle.x - near.x) / nearest2 : face.x;
    const ny = nearest2 > 1e-9 ? (circle.y - near.y) / nearest2 : face.y;
    return { nx, ny, points: [{ x: near.x, y: near.y, depth: circle.radius - nearest2 }] };
  }
  /** Separating axis test on the edge normals of both shapes, then the corners inside the other. */
  #polyPoly(a, b) {
    const pa = outline(a);
    const pb = outline(b);
    const normals = (points) => points.map((p, i) => {
      const q = points[(i + 1) % points.length];
      const length = Math.hypot(q.x - p.x, q.y - p.y) || 1e-9;
      return { x: (q.y - p.y) / length, y: -(q.x - p.x) / length };
    });
    const along = (points, n2) => {
      let lo = Number.POSITIVE_INFINITY;
      let hi = Number.NEGATIVE_INFINITY;
      for (const p of points) {
        const d = p.x * n2.x + p.y * n2.y;
        if (d < lo) lo = d;
        if (d > hi) hi = d;
      }
      return { lo, hi };
    };
    let best = Number.POSITIVE_INFINITY;
    let n = { x: 1, y: 0 };
    for (const m of normals(pa)) {
      const depth = along(pa, m).hi - along(pb, m).lo;
      if (depth <= 0) return null;
      if (depth < best - 0.05) {
        best = depth;
        n = m;
      }
    }
    for (const m of normals(pb)) {
      const depth = along(pb, m).hi - along(pa, m).lo;
      if (depth <= 0) return null;
      if (depth < best - 0.05) {
        best = depth;
        n = { x: -m.x, y: -m.y };
      }
    }
    const inside = (points, p) => points.every((v, i) => {
      const q = points[(i + 1) % points.length];
      const length = Math.hypot(q.x - v.x, q.y - v.y) || 1e-9;
      return ((p.x - v.x) * (q.y - v.y) - (p.y - v.y) * (q.x - v.x)) / length <= BOX_SLOP + 0.5;
    });
    const maxA = along(pa, n).hi;
    const minB = along(pb, n).lo;
    const found = [];
    for (const p of pb) {
      if (inside(pa, p)) {
        const depth = maxA - (p.x * n.x + p.y * n.y);
        if (depth > 0) found.push({ ...p, depth });
      }
    }
    for (const q of pa) {
      if (inside(pb, q)) {
        const depth = q.x * n.x + q.y * n.y - minB;
        if (depth > 0) found.push({ ...q, depth });
      }
    }
    found.sort((p, q) => q.depth - p.depth);
    if (found.length === 0) {
      let support = pa[0];
      for (const p of pa)
        if (p.x * n.x + p.y * n.y > support.x * n.x + support.y * n.y) support = p;
      found.push({ x: support.x, y: support.y, depth: best });
    }
    return { nx: n.x, ny: n.y, points: found.slice(0, 2) };
  }
  #boxCircle(box, circle) {
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    const dx = circle.x - box.x;
    const dy = circle.y - box.y;
    const lx = dx * c + dy * s;
    const ly = -dx * s + dy * c;
    const hw = box.width / 2;
    const hh = box.height / 2;
    const px = Math.max(-hw, Math.min(hw, lx));
    const py = Math.max(-hh, Math.min(hh, ly));
    let nlx = lx - px;
    let nly = ly - py;
    let dist = Math.hypot(nlx, nly);
    let depth;
    let qx = px;
    let qy = py;
    if (dist > 1e-9) {
      depth = circle.radius - dist;
      if (depth <= 0) return null;
      nlx /= dist;
      nly /= dist;
    } else {
      const gx = hw - Math.abs(lx);
      const gy = hh - Math.abs(ly);
      if (gx < gy) {
        nlx = lx < 0 ? -1 : 1;
        nly = 0;
        qx = nlx * hw;
        dist = -gx;
      } else {
        nlx = 0;
        nly = ly < 0 ? -1 : 1;
        qy = nly * hh;
        dist = -gy;
      }
      depth = circle.radius - dist;
    }
    return {
      nx: nlx * c - nly * s,
      ny: nlx * s + nly * c,
      points: [{ x: box.x + qx * c - qy * s, y: box.y + qx * s + qy * c, depth }]
    };
  }
  /** Separating axis test on the four face normals, then the corners inside the other box. */
  #boxBox(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const axes = [
      [Math.cos(a.angle), Math.sin(a.angle)],
      [-Math.sin(a.angle), Math.cos(a.angle)],
      [Math.cos(b.angle), Math.sin(b.angle)],
      [-Math.sin(b.angle), Math.cos(b.angle)]
    ];
    let best = Number.POSITIVE_INFINITY;
    let bx = 1;
    let by = 0;
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = axes[k];
      const overlap = reach(a, ax, ay) + reach(b, ax, ay) - Math.abs(dx * ax + dy * ay);
      if (overlap <= 0) return null;
      if (overlap < best - 0.05) {
        best = overlap;
        const sign = dx * ax + dy * ay < 0 ? -1 : 1;
        bx = ax * sign;
        by = ay * sign;
      }
    }
    const ra = reach(a, bx, by);
    const rb = reach(b, bx, by);
    const points = [];
    const inside = (box, p) => {
      const c = Math.cos(box.angle);
      const s = Math.sin(box.angle);
      const lx = (p.x - box.x) * c + (p.y - box.y) * s;
      const ly = -(p.x - box.x) * s + (p.y - box.y) * c;
      return Math.abs(lx) <= box.width / 2 + BOX_SLOP + 0.5 && Math.abs(ly) <= box.height / 2 + BOX_SLOP + 0.5;
    };
    for (let k = 0; k < 4; k++) {
      const p = corner(b, k);
      if (inside(a, p)) {
        const depth = ra - ((p.x - a.x) * bx + (p.y - a.y) * by);
        if (depth > 0) points.push({ ...p, depth });
      }
      const q = corner(a, k);
      if (inside(b, q)) {
        const depth = rb + ((q.x - b.x) * bx + (q.y - b.y) * by);
        if (depth > 0) points.push({ ...q, depth });
      }
    }
    points.sort((p, q) => q.depth - p.depth);
    if (points.length === 0) {
      points.push({ x: a.x + bx * ra, y: a.y + by * ra, depth: best });
    }
    return { nx: bx, ny: by, points: points.slice(0, 2) };
  }
  /** Solves one joint with impulses, and pulls the anchors together by 20% of the gap per pass. */
  #joint(joint, dt) {
    const { a, b } = joint;
    if (a.sleeping && (!b || b.sleeping)) return;
    if (b && a.sleeping !== b.sleeping) this.wake(a.sleeping ? a : b);
    const ca = Math.cos(a.angle);
    const sa = Math.sin(a.angle);
    const rax = joint.localA.x * ca - joint.localA.y * sa;
    const ray = joint.localA.x * sa + joint.localA.y * ca;
    let rbx = 0;
    let rby = 0;
    let pbx = joint.point.x;
    let pby = joint.point.y;
    if (b) {
      const cb = Math.cos(b.angle);
      const sb = Math.sin(b.angle);
      rbx = joint.localB.x * cb - joint.localB.y * sb;
      rby = joint.localB.x * sb + joint.localB.y * cb;
      pbx = b.x + rbx;
      pby = b.y + rby;
    }
    const ima = a.invMass;
    const iia = a.invInertia;
    const imb = b ? b.invMass : 0;
    const iib = b ? b.invInertia : 0;
    const bias = 0.2 / dt;
    const vax = a.vx - a.spin * ray;
    const vay = a.vy + a.spin * rax;
    const vbx = b ? b.vx - b.spin * rby : 0;
    const vby = b ? b.vy + b.spin * rbx : 0;
    const gapX = pbx - (a.x + rax);
    const gapY = pby - (a.y + ray);
    let px;
    let py;
    if (joint.kind === "pin") {
      const rvx = vbx - vax + bias * gapX;
      const rvy = vby - vay + bias * gapY;
      const k11 = ima + imb + ray * ray * iia + rby * rby * iib;
      const k12 = -rax * ray * iia - rbx * rby * iib;
      const k22 = ima + imb + rax * rax * iia + rbx * rbx * iib;
      const det = k11 * k22 - k12 * k12;
      if (det === 0) return;
      px = -(k22 * rvx - k12 * rvy) / det;
      py = -(-k12 * rvx + k11 * rvy) / det;
    } else {
      const d = Math.hypot(gapX, gapY) || 1e-9;
      const nx = gapX / d;
      const ny = gapY / d;
      const stretch = d - joint.length;
      const rv = (vbx - vax) * nx + (vby - vay) * ny + bias * stretch;
      const ca2 = rax * ny - ray * nx;
      const cb2 = rbx * ny - rby * nx;
      const k = ima + imb + ca2 * ca2 * iia + cb2 * cb2 * iib;
      if (k === 0) return;
      const j = -rv / k;
      px = j * nx;
      py = j * ny;
    }
    a.vx -= px * ima;
    a.vy -= py * ima;
    a.spin -= (rax * py - ray * px) * iia;
    if (b) {
      b.vx += px * imb;
      b.vy += py * imb;
      b.spin += (rbx * py - rby * px) * iib;
    }
    const motor = joint.motor;
    if (motor && joint.kind === "pin") {
      const ppm = this.pixelsPerMeter;
      const limit = (motor.torque ?? 5) * ppm * ppm * dt;
      const k = b ? iia + iib : iia;
      if (k > 0) {
        const relative = b ? b.spin - a.spin : a.spin;
        const j = Math.max(-limit, Math.min(limit, (motor.speed - relative) / k));
        if (b) {
          a.spin -= j * iia;
          b.spin += j * iib;
        } else a.spin += j * iia;
      }
    }
  }
  /** Reports which bodies enter and leave each sensor. */
  #sense() {
    for (const sensor of this.bodies) {
      if (!sensor.sensor) continue;
      for (const other of this.bodies) {
        if (other === sensor || other.sensor) continue;
        const overlap = this.#overlaps(sensor, other);
        const was = sensor.inside.has(other);
        if (overlap && !was) {
          sensor.inside.add(other);
          sensor.onEnter?.(other);
        } else if (!overlap && was) {
          sensor.inside.delete(other);
          sensor.onLeave?.(other);
        }
      }
    }
  }
  #overlaps(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const sum = a.radius + b.radius;
    if (dx * dx + dy * dy >= sum * sum) return false;
    if (a.shape === "circle" && b.shape === "circle") return true;
    const flip = a.shape === "circle" || a.shape === "box" && b.shape === "polygon";
    return this.#manifold(flip ? b : a, flip ? a : b) !== null;
  }
  #spring(link, dt) {
    const { a, b } = link;
    if (a.sleeping !== b.sleeping) {
      this.wake(a.sleeping ? a : b);
    }
    const inv = a.invMass + b.invMass;
    if (inv === 0) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1e-9;
    const nx = dx / d;
    const ny = dy / d;
    const m = 1 / inv;
    const w = 2 * Math.PI * link.frequency;
    const k = m * w * w;
    const c = 2 * m * link.damping * w;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    const force = -k * (d - link.length) - c * vn;
    const j = force * dt;
    a.vx -= j * nx * a.invMass;
    a.vy -= j * ny * a.invMass;
    b.vx += j * nx * b.invMass;
    b.vy += j * ny * b.invMass;
  }
  // Resolves one contact. n points from a to b; a may be a wall (null). ra and rb are the
  // vectors from the centres to the contact point. `share` splits the push apart between the
  // points of one collision.
  #contact(a, b, nx, ny, depth, rax, ray, rbx, rby, restingSpeed, report, share, bounce, given) {
    const speed = (body, rx, ry, o) => body ? o === "x" ? body.vx - body.spin * ry : body.vy + body.spin * rx : 0;
    let ima = a ? a.invMass : 0;
    let iia = a ? a.invInertia : 0;
    let imb = b.invMass;
    let iib = b.invInertia;
    const approach = (speed(b, rbx, rby, "x") - speed(a, rax, ray, "x")) * nx + (speed(b, rbx, rby, "y") - speed(a, rax, ray, "y")) * ny;
    if (a?.sleeping) {
      if (-approach > WAKE_SPEED) this.wake(a);
      else ima = iia = 0;
    }
    if (b.sleeping) {
      if (-approach > WAKE_SPEED) this.wake(b);
      else imb = iib = 0;
    }
    const inv0 = ima + imb;
    if (inv0 === 0) return;
    const correction = Math.max(depth - 0.01, 0) * share / inv0;
    if (a) {
      a.x -= nx * correction * ima;
      a.y -= ny * correction * ima;
    }
    b.x += nx * correction * imb;
    b.y += ny * correction * imb;
    const relative = () => ({
      x: speed(b, rbx, rby, "x") - speed(a, rax, ray, "x"),
      y: speed(b, rbx, rby, "y") - speed(a, rax, ray, "y")
    });
    let rv = relative();
    const vn = rv.x * nx + rv.y * ny;
    const crossAn = rax * ny - ray * nx;
    const crossBn = rbx * ny - rby * nx;
    const kn = inv0 + crossAn * crossAn * iia + crossBn * crossBn * iib;
    let jn = 0;
    const goal = bounce !== void 0 ? bounce : vn < 0 ? -(-vn < restingSpeed ? 0 : Math.min(a ? a.restitution : 1, b.restitution)) * vn : 0;
    if (given) {
      const next = Math.max(given.jn + (goal - vn) / kn, 0);
      jn = next - given.jn;
      given.jn = next;
    } else if (vn < goal || bounce === void 0 && vn < 0) {
      jn = (goal - vn) / kn;
    }
    if (jn !== 0) {
      if (a) {
        a.vx -= jn * nx * ima;
        a.vy -= jn * ny * ima;
        a.spin -= jn * crossAn * iia;
      }
      b.vx += jn * nx * imb;
      b.vy += jn * ny * imb;
      b.spin += jn * crossBn * iib;
      if (report && -vn > restingSpeed) this.#options.onCollide?.(b, a, -vn);
    }
    const tx = -ny;
    const ty = nx;
    rv = relative();
    const vt = rv.x * tx + rv.y * ty;
    const crossAt = rax * ty - ray * tx;
    const crossBt = rbx * ty - rby * tx;
    const kt = inv0 + crossAt * crossAt * iia + crossBt * crossBt * iib;
    const mu = Math.sqrt((a ? a.friction : 1) * b.friction);
    const pushed = given ? given.jn : jn;
    const support = pushed > 0 ? pushed : this.#weight * Math.abs(nx * this.#down.x + ny * this.#down.y) / kn;
    const jt = Math.abs(vt) < STICK_SPEED ? -vt / kt : Math.max(Math.min(-vt / kt, mu * support), -mu * support);
    if (a) {
      a.vx -= jt * tx * ima;
      a.vy -= jt * ty * ima;
      a.spin -= jt * crossAt * iia;
    }
    b.vx += jt * tx * imb;
    b.vy += jt * ty * imb;
    b.spin += jt * crossBt * iib;
    if (-vn < restingSpeed) {
      if (a && a.shape !== "circle" && Math.abs(a.spin) < 2) a.spin *= BOX_REST_DAMPING;
      if (b.shape !== "circle" && Math.abs(b.spin) < 2) b.spin *= BOX_REST_DAMPING;
    }
    if (vn >= 0) return;
    const brake = (body, invInertia) => {
      if (body.shape !== "circle") return;
      const limit = this.rollingResistance * jn * body.radius * invInertia;
      body.spin = Math.abs(body.spin) <= limit ? 0 : body.spin - Math.sign(body.spin) * limit;
    };
    if (a) brake(a, iia);
    brake(b, iib);
  }
  #walls(body, walls, restingSpeed, report) {
    if (body.shape !== "circle") {
      for (let k = 0; k < corners(body); k++) {
        const wall2 = (nx, ny, depth, p2) => this.#contact(
          null,
          body,
          nx,
          ny,
          depth,
          0,
          0,
          p2.x - body.x,
          p2.y - body.y,
          restingSpeed,
          report,
          0.5
        );
        let p = vertex(body, k);
        if (p.y > walls.bottom) wall2(0, -1, p.y - walls.bottom, p);
        p = vertex(body, k);
        if (p.y < walls.top) wall2(0, 1, walls.top - p.y, p);
        p = vertex(body, k);
        if (p.x < walls.left) wall2(1, 0, walls.left - p.x, p);
        p = vertex(body, k);
        if (p.x > walls.right) wall2(-1, 0, p.x - walls.right, p);
      }
      return;
    }
    const r = body.radius;
    const wall = (nx, ny, depth) => this.#contact(null, body, nx, ny, depth, 0, 0, -nx * r, -ny * r, restingSpeed, report, 1);
    if (body.y + r > walls.bottom) wall(0, -1, body.y + r - walls.bottom);
    if (body.y - r < walls.top) wall(0, 1, walls.top - (body.y - r));
    if (body.x - r < walls.left) wall(1, 0, walls.left - (body.x - r));
    if (body.x + r > walls.right) wall(-1, 0, body.x + r - walls.right);
  }
};
function world(options = {}) {
  return new World(options);
}
export {
  PhysicsValue,
  VelocityTracker,
  World,
  animate,
  dampingRatio,
  decay,
  draggable,
  getValue,
  loop,
  nearest,
  now,
  projectRest,
  reducedMotion,
  regularPolygon,
  restValue,
  rk4,
  rubberClamp,
  rubberband,
  scroller,
  set,
  setReducedMotion,
  settleTime,
  spring,
  springParams,
  system,
  timeConstant,
  value,
  world
};
