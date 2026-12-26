// „Zurück“ und „Vorwärts“ des Browsers, auch die Wischgeste am Handy: Jedes offene Fenster und jede Ebene darin (eine Seite der Einstellungen,
// die große Karte in der Sammlung) ist ein eigener Eintrag im Verlauf. Zurück schließt eine Ebene, Vorwärts öffnet sie wieder, wo das geht.
//
// stack sagt, was gerade offen ist: [{ name, keys }], keys sind die Ebenen, die erste das Fenster selbst. Es meldet sich mit opened() und
// left(). history.state.layers sagt, was der Browser dafür hält; sync() bringt den Verlauf auf den Stand von stack, nie umgekehrt.
// Nur wenn der Mensch im Verlauf blättert (popstate), richten sich die Fenster nach ihm.
const stack = [];
const owners = new Map(); // name → { back(): eine Ebene zurück, reopen(key): öffnet sie wieder }
let waiting = null; // unterwegs im Verlauf: bis popstate kommt, gilt history.state nicht
let blocked = false; // popstate richtet gerade die Fenster aus
let idle = []; // wer wartet, bis alles stimmt

const keys = () => stack.flatMap((o) => o.keys);
const noted = () => history.state?.layers || [];
const common = (a, b) => { let n = 0; while (n < a.length && a[n] === b[n]) n++; return n; };

export const register = (name, owner) => owners.set(name, owner);

export function opened(name, path = [name]) {
  const owner = stack.find((o) => o.name === name);
  if (owner) owner.keys = path;
  else stack.push({ name, keys: path });
  setTimeout(sync); // schließt sich eins und öffnet sich gleich das nächste, ist das ein Schritt
}
export function left(name) {
  const i = stack.findIndex((o) => o.name === name);
  if (i < 0) return;
  stack.splice(i, 1);
  setTimeout(sync);
}
// Eine andere Ansicht (route() in app.js): Was offen war, bleibt im Verlauf davor stehen
export const forget = () => { stack.length = 0; };

function sync() {
  if (waiting || blocked) return;
  const now = keys(), before = noted(), n = common(now, before);
  if (before.length > n) return travel(n - before.length);
  for (let i = n; i < now.length; i++) history.pushState({ ...history.state, layers: now.slice(0, i + 1) }, "");
  idle.splice(0).forEach((done) => done());
}
function travel(by) {
  // Käme popstate nie, stünde sonst alles. Zweimal warten: Hängt die Seite, ist die erste Frist um, bevor popstate drankommt. Ginge es dann noch
  // einmal zurück, schlösse sich ein Fenster zu viel, und man stünde plötzlich auf der Startseite
  waiting = setTimeout(() => { waiting = setTimeout(arrived, 1500); }, 1000);
  history.go(by);
}
function arrived() {
  clearTimeout(waiting);
  waiting = null;
  sync();
}

// Wartet, bis der Verlauf stimmt. Vor jedem eigenen pushState oder replaceState nötig, wenn sich davor ein Fenster geschlossen hat
export const settled = () => new Promise((done) => { idle.push(done); sync(); });

function step(name) {
  const owner = owners.get(name);
  if (owner) owner.back();
  else document.getElementById(name).dispatchEvent(new Event("cancel", { cancelable: true })); // wie Escape
}

// moved(): Zeigt die Adresse jetzt eine andere Ansicht, stellt app.js sie her
export function setupBack(moved) {
  addEventListener("popstate", () => {
    if (waiting) return arrived();
    const target = noted();
    blocked = true;
    try {
      moved();
      const n = common(keys(), target);
      while (keys().length > n) {
        const before = keys().length;
        step(stack.at(-1).name);
        if (keys().length >= before) break; // will noch nicht, etwa die Türen vor der Gegnerwahl
      }
      if (keys().length === n) {
        for (const key of target.slice(n)) {
          owners.get(key.split("/")[0])?.reopen?.(key);
          if (keys().at(-1) !== key) break; // lässt sich nicht wieder öffnen: sync() geht den Schritt zurück
        }
      }
    } finally { blocked = false; }
    sync();
  });
  // Neu geladen, während etwas offen war: Offen ist jetzt nichts mehr, also zurück an den Anfang
  sync();
}
