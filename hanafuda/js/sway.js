// Neigung des Geräts, für die Großansicht (js/viewer.js; Schalter unter Einstellungen, Design). Gemeldet wird nicht, wie das Gerät
// im Raum liegt, sondern wie weit es von seiner Ruhelage abweicht: So geht es im Sitzen wie im Liegen. Die Ruhelage ist die
// Haltung am Anfang; sie wandert langsam nach, und wer weiter als REACH neigt, zieht sie mit.
//
// Gerechnet wird mit Quaternionen [w, x, y, z]: Die drei Winkel des Browsers springen, sobald man das Gerät aufrecht hält.
// iOS gibt die Daten nur mit Erlaubnis her und fragt danach nur, wenn man gerade auf etwas getippt hat; alle Browser verlangen HTTPS.
const REACH = 18 * Math.PI / 180; // so weit aus der Ruhelage ist die Karte ganz geneigt
const SETTLE = 6; // Sekunden, in denen die Ruhelage zum größten Teil nachgewandert ist
const PAUSE = 2000; // Millisekunden ohne Daten, etwa in einer anderen App: Danach gilt die neue Haltung. Nicht kürzer, still gehalten meldet Chrome nichts
const LATER = 500; // Millisekunden: So lange nach dem Tipp wird gefragt, s. begin(). Nach einer Sekunde gilt er iOS nicht mehr als Tipp
const calm = matchMedia("(prefers-reduced-motion: reduce)"), touch = matchMedia("(pointer: coarse)");

// Am Desktop gibt es die Schnittstelle meist auch, nur meldet sie nie etwas
export const canSway = () => isSecureContext && "DeviceOrientationEvent" in window && touch.matches && !calm.matches;

// true: erlaubt, false: abgelehnt, null: Fragen geht nur gleich nach einem Tipp
export async function askSway() {
  if (!DeviceOrientationEvent.requestPermission) return true;
  try { return await DeviceOrientationEvent.requestPermission() === "granted"; } catch { return null; }
}

// Ruft onSway(x, y) mit Werten von −1 bis 1 auf: x > 0, wenn der rechte Rand des Bildschirms nach hinten kippt, y > 0 beim unteren.
// onDenied: Die Erlaubnis fehlt. Gibt eine Funktion zurück, die damit aufhört
export function followSway(onSway, onDenied) {
  let stopped = false, rest = null, turned = 0, last = 0;
  function read(e) {
    if (e.beta === null || e.gamma === null) return;
    const now = performance.now(), dt = now - last, screen = window.orientation ?? window.screen.orientation?.angle ?? 0;
    last = now;
    const at = pose(e.alpha || 0, e.beta, e.gamma);
    if (!rest || dt > PAUSE || screen !== turned) rest = at;
    turned = screen;
    const far = 2 * Math.acos(Math.min(1, Math.abs(dot(rest, at))));
    rest = toward(rest, at, Math.max(1 - Math.exp(-dt / 1000 / SETTLE), far > REACH ? 1 - REACH / far : 0));
    const [right, up] = between(rest, at), a = screen * Math.PI / 180; // Drehung um die Achsen des Geräts, dann um die des Bildschirms
    onSway(limit((right * Math.sin(a) + up * Math.cos(a)) / REACH), limit((right * Math.cos(a) - up * Math.sin(a)) / REACH));
  }
  // iOS fragt mit einem Fenster. Käme das gleich beim zweiten Tipp auf eine Handkarte, hielte iOS die beiden für ein Doppeltippen und
  // vergrößerte die Seite. Darum erst, wenn das vorbei ist
  function begin() { setTimeout(ask, LATER); }
  async function ask() {
    if (stopped) return;
    const allowed = await askSway();
    if (stopped) return;
    if (allowed) addEventListener("deviceorientation", read);
    else if (allowed === null) addEventListener("click", begin, { once: true, capture: true });
    else onDenied();
  }
  begin();
  return () => {
    stopped = true;
    removeEventListener("deviceorientation", read);
    removeEventListener("click", begin, { capture: true });
  };
}

const limit = (v) => Math.max(-1, Math.min(1, v));
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

// Lage des Geräts aus den drei Winkeln in Grad, gedreht wird erst um z, dann um x, dann um y
function pose(alpha, beta, gamma) {
  const [z, x, y] = [alpha, beta, gamma].map((v) => v * Math.PI / 360);
  const cx = Math.cos(x), cy = Math.cos(y), cz = Math.cos(z), sx = Math.sin(x), sy = Math.sin(y), sz = Math.sin(z);
  return [cx * cy * cz - sx * sy * sz, sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz + sx * sy * cz];
}

// Ein Stück des Wegs von a nach b; part: 0 bis 1
function toward(a, b, part) {
  const sign = Math.sign(dot(a, b)) || 1; // q und −q sind dieselbe Lage
  const q = a.map((v, i) => v + (b[i] * sign - v) * part), length = Math.hypot(...q);
  return q.map((v) => v / length);
}

// Drehung von a nach b um die Achsen x (nach rechts) und y (nach oben) des Geräts, im Bogenmaß; genau genug für kleine Winkel
function between([w, x, y, z], [W, X, Y, Z]) {
  const sign = Math.sign(w * W + x * X + y * Y + z * Z) || 1;
  return [2 * sign * (w * X - x * W - y * Z + z * Y), 2 * sign * (w * Y + x * Z - y * W - z * X)];
}
