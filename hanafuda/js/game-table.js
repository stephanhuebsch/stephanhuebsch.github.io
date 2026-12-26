// Der Spieltisch für alle Sammelspiele: zeigt eine Partie, nimmt die Züge des Menschen an und lässt die KI ziehen.
// Was ein Spiel ausmacht, bringt es selbst mit (s. game-koikoi.js und game-hachihachi.js):
//   id, players · create(lernspiel, geber): neue Partie, ohne geber gibt irgendwer · valid(partie) · rules mit play, draw, pick, nextRound
//   measure(root): Aufteilung, s. koikoi-layout.js · dealing(partie): Reihenfolge der ausgeteilten Karten, Tisch inbegriffen
//   ai: { play, pick } → Promise · name(wer, partie) · turn, starts(wer, partie): Text als [schlüssel, …werte]
//   portrait(wer, partie): id des Gegners, dessen Profilbild auf der Tafel steht, oder null; das eigene kommt aus designs.js
//   round(partie): Text der Rundenanzeige · badge(partie, wer, amZug): Fähnchen an der Tafel oder "" · plate(partie, wer, taken): Tafel angetippt
//   before?(partie, werkzeug): vor jedem Zug; true, wenn sie die Partie verändert hat · phases: { name: async (partie, werkzeug) }
//   teach: was der Lehrmeister wissen muss, s. teacher.js
//   ask(partie): fragt den Menschen in der Phase decide, true für weiter · askHalf?(partie): ob er mit der Hälfte aufhört
//   call(wer, partie): [titel, text] des Ausrufs beim Weiterspielen
//   outcome(partie): "won", "lost" oder null · showRound(partie) · countRound(partie): Statistik und Erfolge
//
// Die Regeln sind der Anzeige immer einen Schritt voraus; was gerade zu sehen ist, steht in shown. Nach jedem
// Schritt wird gespeichert, darum geht eine unterbrochene Partie später genau dort weiter.
import { firstDealer, matches } from "./capture.js";
import { DECK, cardLabel, monthName, shuffled } from "./cards.js";
import { currentAccessory, currentAvatar } from "./designs.js";
import { painted } from "./foil.js";
import { t } from "./i18n.js";
import { STEPS, digit, toward } from "./keys.js";
import { messy, nearest } from "./layout.js";
import { foesIn, opponentOf } from "./opponents.js";
import { ownPortrait, portrait } from "./portrait.js";
import { decideBy, nextLog, note, startLog } from "./record.js";
import { play as sound } from "./sound.js";
import { CardSprite, Table } from "./table.js";
import { openViewer } from "./viewer.js";
import { Zones, hasZones } from "./zones.js";
import * as store from "./store.js";

const TYPE_ORDER = ["hikari", "tane", "tanzaku", "kasu"];
const ME = 0;
const SPREAD = 7; // so viele verdeckte Karten liegen da, wenn gezogen wird, wer gibt

// Gespeicherte Partie, falls sie sich fortsetzen lässt
export function savedMatch(game) {
  const s = store.match(game.id);
  const foes = foesIn(s, game.players - 1);
  return foes && game.valid(s) ? { ...s, foes } : null;
}

// onStatus(text, runde) · onCard(karte, geworfen): der Mensch hat eine Karte gelegt · onEnd(partie): zu Ende gespielt
// scene: eine Stellung aus einer gespielten Partie (js/replay.js). Dann läuft nichts von selbst: Was geschieht, sagen show(), act(), quiz(), take() und play()
// lesson: der Lehrmeister (createLesson in teacher.js). Dann ist es ein Lernspiel: eine Runde, die nirgends gespeichert oder gezählt wird
export function startTable(root, game, { onStatus, onCard, onEnd, onRoom, onRound, lesson = null, scene = null }) {
  let s = scene || (lesson ? null : savedMatch(game));
  const resumed = !!s;
  s = s ? structuredClone(s) : game.create(!!lesson);
  if (lesson) {
    while (s.phase === "roundEnd") s = game.create(true); // mit Sofortpunkten gäbe es nichts zu lernen
    Object.assign(s, { rounds: 1, lesson: true });
  }
  const levelOf = (who) => opponentOf(s.foes[who - 1]);
  const everyone = Array.from({ length: game.players }, (_, who) => who), others = everyone.slice(1);
  const lists = () => everyone.map(() => []);

  const sprites = DECK.map((card) => new CardSprite(card));
  const number = (sprite) => sprites.indexOf(sprite);
  // cells: Platz im Feld → Karten darauf (drei gleiche vom Austeilen liegen übereinander) · over: gespielte Karten, die
  // kurz auf der getroffenen liegen, [karte, getroffene] · tilt: wie schief eine Karte im Feld liegt ·
  // move: der wievielte Zug des Spielers, der dran ist, 0 vor dem ersten · hidden: So viele Karten unten im Stapel bleiben
  // unsichtbar, bis auf ein paar Kanten; die obersten zwei sind immer zu sehen ·
  // lots: Vor der ersten Runde wird gezogen, wer gibt: { fan: verdeckte Karten zur Wahl, cards: je Spieler seine, up: aufgedeckte,
  // best: Karte des Gebers, note: was unter der Kopfzeile steht, take: nimmt die Wahl des Menschen entgegen, solange er gefragt ist }, s. drawLots()
  let shown = { hands: lists(), cells: new Map(), taken: lists(), deck: [], drawn: null, over: [], scores: everyone.map(() => 0), turn: null, move: 0, open: false, hidden: 0, lots: null };
  const tilt = new Map();
  // Wie unordentlich der Stapel liegt, von unten; jede Runde neu. Immer zwei Karten liegen gleich: Von ihnen ist nur die untere gezeichnet
  // (s. buried), so springt keine Kante hervor, wenn die andere nach oben kommt. Es hängt am Platz, nicht an der Karte: Das verriete sie
  let mess = [];
  const untidy = (deep) => (mess[deep >> 1] ||= messy());
  let L = null; // Aufteilung, s. koikoi-layout.js
  let selected = null, hovered = null, dragged = null, spot = null; // spot: freier Platz, auf dem die Karte landen würde
  let torn = false; // zur gewählten Karte passen zwei, und der Mensch hat noch nicht gesagt, welche er nimmt
  let busy = true; // etwas läuft gerade, der Mensch kann nicht ziehen
  let plan = null; // während des Austeilens: Platz → Karten, wie das ganze Feld am Ende liegt
  let waiting = null; // { c, x, y }: Karte, zu der der Lehrmeister noch überlegt, auch beim Üben; sie bleibt, wo sie losgelassen wurde
  let advised = []; // Karten des Zugs, den er vorschlägt
  let message = null; // was in der Kopfzeile steht: [schlüssel, …werte]
  const say = (text) => t(...text);
  let offered = null; // der Platz im Feld, auf den die Karte dabei gelegt wurde
  let quiz = null; // nimmt in einer gespielten Partie den Zug entgegen, nach dem dort gefragt ist

  // ---------- Zeit ----------
  const timers = new Set();
  let gone = false;
  let runs = 0; // der wievielte Ablauf gerade gilt, s. run()
  // Nach destroy() läuft keine Pause mehr ab, und der Ablauf dahinter endet einfach
  const pause = (ms) => new Promise((done) => {
    const id = setTimeout(() => { timers.delete(id); done(); }, ms);
    timers.add(id);
  });

  // ---------- Tisch ----------
  root.replaceChildren();
  const slot = document.createElement("button"); // zeigt, wo eine Karte ohne Partner hinkommt
  slot.type = "button";
  slot.className = "slot";
  slot.hidden = true;
  slot.addEventListener("click", () => { if (selected !== null && spot !== null) lay(selected, spot); });
  root.append(slot);
  const zones = new Zones(root);
  const repaint = new MutationObserver(() => layout()); // anderer Hintergrund: mit eingezeichneten Plätzen liegen die Stöße anders
  repaint.observe(document.documentElement, { attributeFilter: ["data-bg", "data-black"] });
  const plates = everyone.map((who) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "plate btn";
    for (const part of ["name", "score", "badge"]) b.append(Object.assign(document.createElement("span"), { className: `plate-${part}` }));
    b.addEventListener("click", () => tapPlate(who));
    root.append(b);
    return b;
  });
  const tallies = everyone.map(() => TYPE_ORDER.map(() => {
    const n = document.createElement("span");
    n.className = "tally";
    n.setAttribute("aria-hidden", "true");
    root.append(n);
    return n;
  }));
  // Wie viele Karten im Stapel sind und in jeder Sammlung: zu sehen, solange die Maus darauf zeigt, nach einem Tap kurz. Jedes hat sein
  // eigenes Schild, damit eins ausblenden kann, während das nächste schon einblendet. Schlüssel: "deck" oder spieler-sorte
  const signs = new Map(["deck", ...everyone.flatMap((who) => TYPE_ORDER.map((type) => `${who}-${type}`))].map((key) => {
    const sign = document.createElement("p");
    sign.className = "pile-sign";
    sign.setAttribute("aria-hidden", "true");
    root.append(sign);
    return [key, sign];
  }));
  const piles = new Map(); // Schlüssel → { x, y, n }: wo das Schild steht und wie viele Karten dort liegen, s. layout()
  let pointed = null, tapped = null; // worauf die Maus zeigt und was zuletzt angetippt wurde
  const log = document.createElement("p"); // Züge zum Vorlesen
  log.className = "unseen";
  log.setAttribute("role", "log");
  root.append(log);

  // Zeigt eine Karte groß; von einer Handkarte aus kann man zu den anderen in der Hand blättern
  const enlarge = (sp) => {
    const hand = shown.hands[ME], c = number(sp), from = hand.includes(c) ? hand.map((x) => sprites[x]) : [sp];
    store.reach("nah");
    openViewer(from.map((x) => x.card), { index: from.indexOf(sp), from, springy: true });
  };
  const table = new Table(root, {
    canGrab: (sp) => shown.hands[ME].includes(number(sp)) || (number(sp) === shown.drawn && choosing()),
    onMove(sp) {
      const c = number(sp), before = [dragged, selected, spot, shown.hands[ME]];
      dragged = c;
      selected = null;
      advised = [];
      const at = { x: sp.x.value, y: sp.y.value };
      spot = hints() && canPlay() && c !== shown.drawn && !matches(s.field, c).length && inside(at) ? freeCell(at) : null;
      if (c !== shown.drawn && sp.y.value > L.handTop) reorder(c, sp.x.value);
      if ([dragged, selected, spot, shown.hands[ME]].some((x, i) => x !== before[i])) layout(); // kommt in jedem Bild
    },
    onDrop(sp, at) {
      const c = number(sp);
      dragged = spot = null;
      if (at && c === shown.drawn) dropDrawn(at);
      else if (at && canPlay()) dropHand(c, at);
      if (c !== waiting?.c && (c === shown.drawn || shown.hands[ME].includes(c))) sound("zurueck");
      layout();
    },
    onTap(sp, byKeyboard) {
      const c = number(sp);
      if (c === shown.drawn || selected === c) { // zweiter Tap: groß ansehen
        select(null);
        enlarge(sp);
        return;
      }
      select(c);
      if (byKeyboard) toTarget();
    },
    onLook(sp, byKeyboard) {
      const c = number(sp);
      if (shown.lots) return shown.lots.fan.includes(c) ? shown.lots.take?.(c) : undefined;
      const key = pileOf(c), seen = !!key && signs.get(key).classList.contains("on");
      if (key === "deck") tapPile(key);
      if (choosing() && marked().includes(c)) return choose(c);
      if (choosing() && !hints() && cellOf(c) !== undefined) return sound("gehtnicht"); // daneben geraten
      if (selected !== null && canPlay() && marked().includes(c)) return human(selected, c);
      if (selected !== null) {
        if (canPlay() && cellOf(c) !== undefined) sound("gehtnicht"); // passt nicht zur gewählten
        return select(null);
      }
      const pile = shown.taken.find((cards) => cards.includes(c));
      if (pile) {
        if (!seen && !byKeyboard) return tapPile(key); // mit dem Finger zeigt erst der zweite Tap die Karten groß; unter der Maus steht das Schild schon
        const cards = groups(pile).flat();
        store.reach("nah");
        openViewer(cards.map((x) => DECK[x]), { index: cards.indexOf(c) });
      } else if (faceUp(c)) enlarge(sp);
    },
    onAway(node) { if (node !== slot) select(null); },
    onHover(sp) {
      const key = sp && pileOf(number(sp));
      if (key !== pointed) { pointed = key; showSigns(); }
      const c = sp && shown.hands[ME].includes(number(sp)) ? number(sp) : null;
      if (c === hovered) return;
      hovered = c;
      layout();
    },
  });
  sprites.forEach((sp) => table.add(sp));

  const canPlay = () => !busy && s.phase === "play" && s.turn === ME;
  const choosing = () => !busy && s.phase === "pick" && s.turn === ME;
  const faceUp = (c) => (shown.lots?.up.includes(c) || !shown.lots?.cards.concat(shown.lots.fan).includes(c)) && !shown.deck.includes(c) && (shown.open || !others.some((who) => shown.hands[who].includes(c)));
  const groups = (cards) => TYPE_ORDER.map((type) => cards.filter((c) => DECK[c].type === type));
  const cellOf = (c) => [...shown.cells].find(([, cards]) => cards.includes(c))?.[0];

  // Ob passende Karten hervorgehoben werden (Einstellungen, Spiel). Wenn nicht, darf auch sonst nichts verraten, was passt:
  // weder der freie Platz noch die Kopfzeile noch, wohin die Tastatur springt
  const hints = () => store.get("hints");

  // Karten im Feld, die zur gewählten passen
  function marked() {
    if (choosing()) return matches(s.field, shown.drawn);
    const c = dragged ?? selected ?? hovered;
    return canPlay() && c !== null && shown.hands[ME].includes(c) ? matches(s.field, c) : [];
  }
  // Wo die Tastatur im Feld weitermacht
  const reachable = () => (hints() ? marked() : [...shown.cells.values()].flat());

  // ---------- Plätze im Feld ----------
  // Mit Zubehör kommt die Randspalte erst dran, wenn sonst nichts mehr frei ist; dann weichen die Tabletts
  const kept = () => (currentAccessory().id === "keines" ? [] : L.edge);
  const inner = () => L.cells.filter((i) => !kept().includes(i));
  const spared = () => ![...L.edge, ...L.spare].some((i) => shown.cells.has(i));
  let wasSpared = true;
  const crowded = () => L.spare.some((i) => shown.cells.has(i));
  const place = (i) => ({ i, ...L.cell(i, crowded()) });
  function freeCell(at = null) {
    const free = (list) => list.filter((i) => !shown.cells.has(i));
    const list = [inner(), kept(), L.spare].map(free).find((l) => l.length);
    return at ? nearest(list.map(place), at.x, at.y).i : list[0];
  }
  const inside = ({ x, y }) => {
    const m = L.field * .35, a = L.area;
    return x > a.left - m && x < a.right + m && y > a.top - m && y < a.bottom + m;
  };

  // Legt die Karten eines ganzen Felds aus, in der Reihenfolge, in der sie dorthin kamen, nichts sortiert. Drei gleiche liegen übereinander,
  // die wertvollste zuoberst; beim Austeilen (single) hat noch jede ihren eigenen Platz, s. gather()
  const stacked = (cards) => cards.toSorted((a, b) => b - a);
  function spread(field, single = false) {
    const groups = [];
    for (const c of field) {
      const same = matches(field, c);
      if (single || same.length !== 3) groups.push([c]);
      else if (same[0] === c) groups.push(stacked(same));
    }
    const free = [...inner(), ...kept(), ...L.spare].slice(0, groups.length).sort((a, b) => a - b);
    return new Map(groups.map((cards, i) => [free[i], cards]));
  }

  // ---------- Anzeigen ----------
  function pileOf(c) {
    if (shown.deck.includes(c)) return "deck";
    const who = shown.taken.findIndex((cards) => cards.includes(c));
    return who < 0 ? null : `${who}-${DECK[c].type}`;
  }
  function tapPile(key) {
    const tap = tapped = { key };
    showSigns();
    pause(2000).then(() => { if (tapped === tap) { tapped = null; showSigns(); } });
  }
  function showSigns() {
    for (const [key, sign] of signs) {
      const pile = piles.get(key), hidden = key === "deck" && (shown.lots || shown.drawn !== null); // die aufgedeckte läge darunter
      const on = (pointed === key || tapped?.key === key) && !!pile && !hidden;
      sign.classList.toggle("on", on);
      if (!on) continue; // beim Ausblenden bleibt alles, wie es war
      const { x, y, n } = pile, text = key === "deck" ? t("deckLeft", n) : t(`pile.${key.split("-")[1]}`, n);
      sign.replaceChildren(Object.assign(document.createElement("strong"), { textContent: n }), text);
      const half = sign.offsetWidth / 2 + 4; // am Rand des Tischs nicht hinaus
      sign.style.transform = `translate(${Math.max(half, Math.min(root.clientWidth - half, x))}px, ${y}px) translate(-50%, -50%)`;
    }
  }

  function layout() {
    if (!L) return;
    const zoned = hasZones();
    if (zoned) {
      const used = L.cells.filter((i) => !kept().includes(i) || !spared()).concat(crowded() ? L.spare : []);
      zones.draw(L, used.map(place), everyone.map((who) => L.zones(who, groups(shown.taken[who]))));
    } else zones.clear();
    const marks = hints() ? marked() : [], put = (c, at) => sprites[c].moveTo(at);
    piles.clear();
    if (shown.deck.length) piles.set("deck", { x: L.deck.x, y: L.deck.y - shown.deck.length * L.field * .003, n: shown.deck.length });
    shown.deck.forEach((c, i) => {
      const { x, y, angle } = untidy(i);
      put(c, { x: L.deck.x + x * L.field, y: L.deck.y + (y - i * .003) * L.field, angle, z: 100 + i, size: L.size.field });
    });
    others.forEach((who) => shown.hands[who].forEach((c, i) => put(c, L.theirs(who, i, shown.hands[who].length))));
    shown.hands[ME].forEach((c, i) => {
      const at = L.mine(i, shown.hands[ME].length);
      if (c === selected) { at.y -= L.field * .38; at.angle = 0; }
      else if (c === hovered || advised.includes(c)) at.y -= L.field * .15;
      put(c, at);
    });
    for (const [i, cards] of shown.cells) {
      const at = L.cell(i, crowded());
      cards.forEach((c, k) => {
        const off = k - (cards.length - 1) / 2;
        put(c, { x: at.x + off * L.field * .13, y: at.y + off * L.field * .13, angle: (tilt.get(c) || 0) + off * 3, z: 20 + k, size: L.size.field });
      });
    }
    for (const [c, target] of shown.over) {
      const { x, y } = sprites[target].home;
      put(c, { x: x + L.field * .14, y: y + L.field * .3, angle: (tilt.get(c) || 0) + 3, z: 60, size: L.size.field });
    }
    if (shown.drawn !== null) put(shown.drawn, { x: L.deck.x, y: L.deck.y - L.field * .12, z: 190, size: L.size.field });
    if (shown.lots) layLots(put);
    if (waiting) put(waiting.c, { x: waiting.x, y: waiting.y, z: 300 });
    for (const who of everyone) {
      const sums = tallies[who];
      sums.forEach((n) => { n.hidden = true; });
      for (const { card, last, group, ...at } of L.taken(who, groups(shown.taken[who]), zoned)) {
        put(card, at);
        const key = `${who}-${TYPE_ORDER[group]}`, pile = piles.get(key) || { from: at.x, n: 0 };
        piles.set(key, { ...pile, x: (pile.from + at.x) / 2, y: at.y, n: pile.n + 1 });
        if (!last) continue;
        const n = sums[group];
        n.hidden = false;
        n.textContent = shown.taken[who].filter((c) => DECK[c].type === TYPE_ORDER[group]).length;
        n.style.transform = `translate(${at.x + L.hand * at.size / 2}px, ${at.y + L.hand * at.size * .8}px) translate(-70%, -70%)`;
      }
    }

    sprites.forEach((sp, c) => {
      const inHand = shown.hands[ME].includes(c), up = faceUp(c), deep = shown.deck.indexOf(c);
      sp.flip.to = up ? 0 : 180;
      if (sp !== table.held) sp.lift.to = c === shown.drawn ? .8 : marks.includes(c) || advised.includes(c) || c === shown.lots?.best ? .25 : 0;
      const { classList } = sp.el;
      const lot = !!shown.lots?.take && shown.lots.fan.includes(c); // eine davon soll der Mensch ziehen
      classList.toggle("match", marks.includes(c) || c === shown.lots?.best);
      classList.toggle("lot", lot);
      classList.toggle("advised", advised.includes(c));
      classList.toggle("placed", !inHand && up);
      classList.toggle("down", !up);
      // Vom Stapel ist nur jede zweite Karte zu sehen; der Rest spart sich das Zeichnen
      classList.toggle("flat", deep > 0);
      classList.toggle("buried", deep > 0 && deep < Math.min(shown.hidden, shown.deck.length - 2) && deep % 2 > 0);
      const known = inHand || (up && !shown.taken.some((cards) => cards.includes(c)));
      sp.el.tabIndex = known || lot ? 0 : -1;
      sp.el.setAttribute("aria-hidden", String(!known && !lot));
      if (inHand) sp.el.setAttribute("aria-pressed", String(c === selected));
      else sp.el.removeAttribute("aria-pressed");
    });

    showSigns();
    slot.hidden = spot === null;
    if (spot !== null) {
      const { x, y } = L.cell(spot, crowded());
      slot.style.setProperty("--w", `${L.field}px`);
      slot.style.transform = `translate(${x}px, ${y}px)`;
      slot.classList.toggle("target", dragged !== null);
    }
    table.refresh();
    if (spared() !== wasSpared) { wasSpared = !wasSpared; onRoom(); }
  }

  function drawPlates() {
    plates.forEach((b, who) => {
      const { x, y, w, h } = L.plate(who);
      b.style.cssText = `transform: translate(${x}px, ${y}px); width: ${w}px; height: ${h}px`;
      const [name, score, badge] = b.querySelectorAll("[class^=plate-]");
      name.textContent = game.name(who, s);
      const face = (who === ME ? currentAvatar().id : game.portrait(who, s)) || "";
      if (b.dataset.face !== face) {
        b.dataset.face = face;
        b.querySelector(".portrait")?.remove();
        const picture = who === ME ? ownPortrait() : face && portrait(face);
        if (picture) b.prepend(picture);
      }
      score.textContent = String(shown.scores[who]).replace("-", "−");
      badge.textContent = shown.turn === null ? "" : game.badge(s, who, who === ME && canPlay());
      badge.hidden = !badge.textContent;
      b.classList.toggle("active", shown.turn === who);
      b.setAttribute("aria-label", t("plateLabel", name.textContent, shown.scores[who], shown.taken[who].length, badge.textContent));
    });
    slot.setAttribute("aria-label", t("freePlace"));
    root.classList.toggle("small-plates", Math.min(...everyone.map((who) => L.plate(who).h)) < 52);
  }

  // Je Zug geht eine Karte aus der Hand; ist sie noch nicht gespielt, zählt der Zug schon mit
  const moveOf = () => game.moves - s.hands[s.turn].length + (s.phase === "play" ? 1 : 0);

  function status(text = message) {
    message = text;
    const task = () => (hints() ? (marked().length ? "takeMarked" : "putDown") : torn ? "twoMatch" : "takeOrPut");
    const now = canPlay() && selected !== null ? [task()] : message;
    if (shown.lots) return onStatus(now ? say(now) : "", say(shown.lots.note)); // die Runde ist noch gar nicht gegeben
    onStatus(now ? say(now) : "", game.round(s) + (shown.move ? ` · ${t("moveOf", shown.move, game.moves)}` : ""));
  }

  function refresh() {
    drawPlates();
    layout();
    status();
  }

  // ---------- Züge des Menschen ----------
  // Wohin die gewählte Karte käme, wenn sie zu keiner passt. Ohne Hervorheben steht der Platz immer da
  const placeFor = (c) => (c !== null && canPlay() && (hints() ? !matches(s.field, c).length : !torn) ? freeCell() : null);

  function select(c) {
    if (selected === c) return;
    selected = c;
    torn = false;
    if (c !== null) {
      sound("greifen");
      advised = [];
    }
    spot = placeFor(c);
    layout();
    status();
  }

  // Zwei passen: antippen, welche
  function askWhich(c) {
    const byKeyboard = document.documentElement.dataset.keys !== undefined;
    select(c);
    torn = true;
    spot = placeFor(c);
    layout();
    status();
    if (byKeyboard) sprites[reachable()[0]].el.focus();
  }

  // Freien Platz angetippt. Passt die Karte doch zu etwas, nimmt sie es, so sind die Regeln
  function lay(c, cell) {
    const hits = matches(s.field, c);
    if (hits.length === 2) askWhich(c);
    else human(c, hits[0] ?? null, hits.length ? null : cell);
  }

  // Zieht man eine Karte über die Hand, machen die anderen Platz
  function reorder(c, x) {
    const hand = shown.hands[ME], rest = hand.filter((o) => o !== c);
    rest.splice(rest.filter((o) => sprites[o].home.x < x).length, 0, c);
    if (rest.every((o, i) => o === hand[i])) return;
    shown.hands[ME] = rest;
    s.hands[ME] = rest.filter((o) => s.hands[ME].includes(o));
  }

  const flown = (at) => Math.hypot(at.throwX - at.x, at.throwY - at.y) > L.field * .5;
  // Welche der passenden Karten ist gemeint: die unter der losgelassenen Karte oder die, auf die der Wurf zielt
  function aimed(options, at) {
    const places = options.map((c) => ({ c, ...sprites[c].home }));
    return (nearest(places, at.x, at.y, L.field * .9) || nearest(places, at.throwX, at.throwY, L.field * 1.1))?.c ?? null;
  }

  function dropHand(c, at) {
    const thrown = { x: at.throwX, y: at.throwY };
    const goal = inside(thrown) ? thrown : inside(at) ? at : null;
    if (!goal) return;
    const hits = matches(s.field, c);
    if (!hits.length) return human(c, null, freeCell(goal), flown(at));
    const target = hits.length === 2 ? aimed(hits, at) : hits[0];
    if (target === null) return askWhich(c);
    human(c, target, null, flown(at));
  }

  function dropDrawn(at) {
    const target = aimed(marked(), at);
    if (target !== null) choose(target);
  }

  async function human(c, target, cell = null, thrown = false) {
    if (!canPlay()) return;
    if (quiz) return answer(target === null ? [c] : [c, target], c, cell);
    const { cells } = shown;
    const said = lesson && await advice(c, target);
    if (said === "again") return;
    if (shown.cells !== cells) cell = null; // inzwischen gedreht: Der Platz ist vielleicht nicht mehr frei
    selected = hovered = spot = dragged = null;
    navigator.vibrate?.(10);
    onCard(DECK[c], thrown);
    await playCard(c, target, cell);
    await said?.show();
    run();
  }

  async function choose(target) {
    if (quiz) return answer(target, shown.drawn);
    const said = lesson && await advice(shown.drawn, target);
    if (said === "again") return;
    busy = true;
    await takePicked(target);
    await said?.show();
    run();
  }

  // Der Lehrmeister sieht sich den Zug an, bevor er gilt. "again": Der Mensch wählt neu; sonst, was es danach zu sagen gibt, oder null
  async function advice(card, target) {
    const before = message, { x, y } = sprites[card];
    busy = true;
    selected = hovered = spot = dragged = null;
    advised = [];
    waiting = { c: card, x: x.value, y: y.value };
    layout();
    status(["teacherThinks"]);
    const said = await lesson.check(s, { card, target });
    if (gone) return "again";
    waiting = null;
    message = before;
    if (!said?.bad) return said;
    sprites[card].flying = true;
    advised = said.better;
    refresh();
    const anyway = await said.show();
    if (gone) return "again";
    busy = false;
    if (anyway) { advised = []; return null; }
    refresh();
    focusHand();
    return "again";
  }

  // ---------- Ablauf ----------
  // Nach jedem Schritt der Regeln: Rundenende zählen und speichern
  function keep() {
    if (lesson || scene) return;
    if (s.phase === "roundEnd" && s.counted !== s.round) {
      s.counted = s.round;
      game.countRound(s);
    }
    store.setMatch(game.id, s);
  }

  const without = (cards, c) => cards.filter((x) => x !== c);
  function send(c) { sprites[c].flying = true; }

  // Klang, wenn Karte c an ihrem Platz ankommt: aus der Hand gelegt sofort, sonst nach dem Flug
  function arrive(id, c, options) {
    const { x, y } = sprites[c];
    const far = Math.hypot(x.to - x.value, y.to - y.value) > L.field * .8;
    sound(id, { delay: far ? 190 : 50, ...options });
  }

  // Karte c trifft auf got (genommene Karten) oder bleibt auf einem freien Platz liegen
  async function land(who, c, got, target, cell) {
    send(c);
    tilt.set(c, (Math.random() - .5) * 4); // von Hand hingelegt, nicht ausgerichtet
    log.textContent = t(got.length ? "logTakes" : "logPlaces", game.name(who, s), cardLabel(DECK[c]), got.length ? got.map((x) => cardLabel(DECK[x])).reduce((a, b) => t("pair", a, b)) : "");
    if (!got.length) {
      shown.cells.set(cell ?? freeCell(), [c]);
      layout();
      arrive("ablegen", c);
      return pause(380);
    }
    shown.over = [[c, target ?? got[0]]];
    layout();
    arrive("nehmen", c);
    await pause(430);
    shown.over = [];
    for (const x of got) {
      const i = cellOf(x), rest = without(shown.cells.get(i), x);
      if (rest.length) shown.cells.set(i, rest);
      else shown.cells.delete(i);
    }
    shown.taken[who] = [...shown.taken[who], c, ...got];
    [c, ...got].forEach(send);
    refresh();
    sound("stapel", { gain: .7, delay: 100 });
    await pause(330);
  }

  async function playCard(c, target, cell) {
    busy = true;
    note(s, target === null ? [c] : [c, target]);
    const who = s.turn, got = game.rules.play(s, c, target);
    keep();
    shown.hands[who] = without(shown.hands[who], c);
    status();
    await land(who, c, got, target, cell);
  }

  async function drawCard() {
    const who = s.turn, c = s.deck.at(-1), got = game.rules.draw(s);
    keep();
    shown.deck = without(shown.deck, c);
    shown.drawn = c;
    layout();
    sound("umdrehen", { delay: 60 });
    await pause(720);
    if (!got) return; // zwei passen
    shown.drawn = null;
    await land(who, c, got);
  }

  async function takePicked(target) {
    note(s, target);
    const got = game.rules.pick(s, target), who = shown.turn, c = shown.drawn;
    keep();
    shown.drawn = null;
    await land(who, c, got, target);
  }

  const settle = (min, answer) => Promise.all([answer, pause(min)]).then(([a]) => a);

  // Was ein Spiel für seine eigenen Phasen braucht. over(): Der Ablauf, zu dem es gehört, ist abgebrochen
  const toolsFor = (over) => ({ pause, settle, keep, shout, refreshTurn, levelOf, sound, redraw: refresh, gone: over,
    // Eine Entscheidung des Menschen: question() fragt ihn; im Lernspiel spricht der Lehrmeister mit
    consult: (question) => (lesson ? lesson.decide(s, question) : question()) });

  // Führt die Partie bis zu dem Punkt, an dem der Mensch gefragt ist
  async function run() {
    const id = ++runs, over = () => gone || id !== runs, tools = toolsFor(over);
    for (;;) {
      if (over()) return;
      const who = s.turn, mine = who === ME;
      if (s.phase !== "roundEnd") {
        shown.turn = who;
        shown.move = moveOf();
      }
      if (s.phase === "play") {
        busy = !mine;
        if (selected !== null) spot = placeFor(selected); // schon während des Zugs der anderen gewählt
        refreshTurn(game.turn(who, s));
        if (!mine && await game.before?.(s, tools)) continue;
        if (mine) {
          lesson?.think(s);
          return focusHand();
        }
        const { card, target } = await settle(750, game.ai.play(s, who, levelOf(who)));
        if (over()) return;
        await playCard(card, target);
      } else if (s.phase === "draw") await drawCard();
      else if (s.phase === "pick") {
        busy = !mine;
        refreshTurn(mine ? ["whichCard"] : game.turn(who, s));
        if (mine) {
          lesson?.think(s);
          return focusHand();
        }
        const target = await settle(450, game.ai.pick(s, who, levelOf(who)));
        if (over()) return;
        await takePicked(target);
      } else if (s.phase === "roundEnd") {
        busy = true;
        shown.turn = null;
        shown.open = true; // zum Schluss decken alle auf
        shown.scores = [...s.scores];
        refreshTurn(null);
        await pause(s.result.instant ? 1100 : 700);
        const outcome = game.outcome(s);
        if (outcome) sound(outcome === "won" ? "rundegewonnen" : "rundeverloren");
        await game.showRound(s);
        if (over()) return;
        if (scene) return onEnd(s);
        game.rules.nextRound(s);
        if (s.phase === "matchEnd") {
          if (!lesson) store.setMatch(game.id, null);
          return onEnd(s);
        }
        nextLog(s);
        keep();
        onRound();
        await deal(true);
      } else {
        busy = true;
        await game.phases[s.phase](s, tools);
      }
    }
  }

  // Tafeln zeigen die Kombinationen; ein Spiel kann der eigenen zeitweise eine andere Aufgabe geben
  async function tapPlate(who) {
    const acting = who === ME && canPlay();
    if (quiz && acting && game.mayHalf?.(s)) {
      if (await game.askHalf(s)) answer("half");
      return;
    }
    if (acting) busy = true; // sonst ginge noch ein Zug, während der Lehrmeister überlegt
    const changed = await game.plate(s, who, shown.taken, acting, lesson);
    if (gone) return;
    if (acting) busy = false;
    if (!changed) return acting ? refresh() : undefined;
    select(null);
    keep();
    run();
  }

  function refreshTurn(text) {
    message = text;
    refresh();
  }

  // Mit der Tastatur geht es dort weiter, wo man etwas tun kann
  function focusHand() {
    if (document.documentElement.dataset.keys === undefined || document.querySelector("dialog[open]")) return;
    sprites[choosing() ? reachable()[0] : shown.hands[ME][0]]?.el.focus();
  }

  // ---------- Tastatur ----------
  // Ist eine Karte gewählt, geht es dort weiter, wo man sie hinlegen kann
  const toTarget = () => { if (canPlay()) (spot === null ? sprites[reachable()[0]].el : slot).focus(); };
  // Die Karte unter dem Fokus hebt sich wie die unter der Maus
  function reach(c) {
    if (c === undefined) return;
    hovered = shown.hands[ME].includes(c) ? c : null;
    layout();
    sprites[c].el.focus();
  }
  // Zweimal dieselbe Ziffer spielt die Karte, wenn klar ist, wohin. Ohne Hervorheben verrät es nicht mehr als ein Tipp auf den freien Platz
  function numbered(n) {
    if (shown.lots) return shown.lots.take?.(shown.lots.fan[n - 1] ?? shown.lots.fan.at(-1));
    const c = shown.hands[ME][n - 1];
    if (c === undefined || choosing()) return;
    if (selected !== c) {
      hovered = null;
      select(c);
      sprites[c].el.focus();
      toTarget();
    } else if (canPlay()) {
      if (spot !== null) lay(c, spot);
      else if (reachable().length === 1) human(c, reachable()[0]);
      else sound("gehtnicht"); // zwei passen: mit den Pfeilen wählen
    }
  }
  function arrow(step) {
    const now = document.activeElement, on = sprites.findIndex((sp) => sp.el === now), hand = shown.hands[ME], i = hand.indexOf(on);
    const nodes = (cards) => cards.map((c) => sprites[c].el), go = (list) => (list.includes(now) ? toward(now, list, step) : list[0])?.focus();
    if (shown.lots) return shown.lots.take && go(nodes(shown.lots.fan));
    if (choosing()) return go(nodes(reachable()));
    if (selected !== null && canPlay() && i < 0) {
      const goals = [...nodes(reachable()), ...(spot === null ? [] : [slot])], next = goals.includes(now) ? toward(now, goals, step) : goals[0];
      if (next) return next.focus();
      if (step[1] > 0) { const c = selected; select(null); reach(c); }
      return;
    }
    if (step[1] < 0 && i >= 0) { if (selected !== on) select(on); return toTarget(); }
    if (step[0]) reach(hand[i < 0 ? (step[0] > 0 ? 0 : hand.length - 1) : i + step[0]]);
    else if (i < 0) reach(hand[0]);
  }
  // Liefert, ob die Taste hier etwas bedeutet, s. js/keys.js. In einer gespielten Partie nur, wenn nach einem Zug gefragt ist: Sonst blättern die Pfeile
  function key(e) {
    if (scene && !canPlay() && !choosing()) return false;
    if (digit(e)) numbered(digit(e));
    else if (STEPS[e.key]) arrow(STEPS[e.key]);
    else if (e.key === "Escape") {
      if (selected === null) return false;
      const c = selected;
      select(null);
      reach(c);
    } else if (e.key.toLowerCase() === "l") {
      const sp = table.spriteOf(document.activeElement) || (selected !== null && sprites[selected]);
      if (!sp || shown.lots || !faceUp(number(sp))) return false;
      select(null);
      enlarge(sp);
    } else if (e.key.toLowerCase() === "c") {
      if (shown.lots) return false;
      game.plate(s, others[0], shown.taken, false, lesson); // die Tafel eines Gegners zeigt immer die Übersicht
    } else return false;
    return true;
  }

  // Kurzer Ausruf quer über dem Feld. small: klein und ohne Bild, damit die gezogenen Karten (s. layLots()) zu sehen bleiben: hoch
  // steht er zwischen ihnen, quer daneben
  async function shout(title, text, who = ME, id = "koikoi", small = false) {
    const box = document.createElement("div");
    box.className = `shout${small ? " small" : ""}`;
    box.append(Object.assign(document.createElement("strong"), { textContent: title }), Object.assign(document.createElement("span"), { textContent: text }));
    const picture = small ? null : who === ME ? ownPortrait() : portrait(s.foes[who - 1]);
    if (picture) box.prepend(picture);
    box.setAttribute("role", "status");
    root.append(box);
    sound(id);
    box.style.left = `${(L.area.left + L.area.right) / 2 + (small && L.wide ? L.field * 2.1 + 110 : 0)}px`;
    box.style.top = `${(L.area.top + L.area.bottom) / 2}px`;
    drawPlates();
    await pause(1500);
    box.remove();
  }

  // ---------- Wer gibt? ----------
  // Zu Beginn einer Partie zieht jeder eine verdeckte Karte, der Mensch zuerst; der früheste Monat gibt und beginnt, s. firstDealer().
  // Bei Gleichstand ziehen alle noch einmal. Gespeichert wird davon nichts: Wer mittendrin geht, hat noch keine Partie begonnen
  async function drawLots() {
    for (;;) {
      const fan = shown.deck.slice(-SPREAD), lots = shown.lots = { fan, cards: [], up: [], best: null, note: ["lotsRule"], take: null };
      shown.deck = shown.deck.slice(0, -SPREAD);
      fan.forEach((c) => { send(c); sprites[c].el.setAttribute("aria-label", t("faceDown")); }); // sonst verriete der Name die Karte
      refreshTurn(["drawCard"]);
      sound("austeilen");
      const mine = await new Promise((done) => {
        lots.take = done;
        layout();
        if (document.documentElement.dataset.keys !== undefined) sprites[fan[0]].el.focus();
      });
      lots.take = null;
      for (const who of everyone) {
        const c = who === ME ? mine : lots.fan[Math.floor(Math.random() * lots.fan.length)];
        lots.fan = without(lots.fan, c);
        lots.cards = [...lots.cards, c];
        send(c);
        if (who === ME) refreshTurn(null);
        else refreshTurn(["drawsCard", game.name(who, s)]);
        sound("nehmen");
        await pause(330);
        lots.up = [...lots.up, c];
        layout();
        sprites[c].rename();
        sound("umdrehen", { delay: 60 });
        log.textContent = `${game.name(who, s)}: ${cardLabel(DECK[c])}`;
        await pause(650);
      }
      // Die übrigen zurück in den Stapel; in ihm sind jetzt alle zu sehen, sonst verschwänden sie im Flug
      lots.fan.forEach(send);
      shown.deck = [...shown.deck, ...lots.fan];
      lots.fan = [];
      shown.hidden = 0;
      const dealer = firstDealer(lots.cards), months = lots.cards.map((c) => DECK[c].month);
      if (dealer !== null) {
        lots.best = lots.cards[dealer];
        shown.turn = dealer;
        const card = DECK[lots.best], month = monthName(card);
        if (months.filter((m) => m === card.month).length > 1) lots.note = ["lotsValue", month];
        refreshTurn(game.starts(dealer, s));
        await pause(450);
        await shout(month, say(message), dealer, "kombination", true);
      } else {
        await pause(450);
        await shout(t("lotsTie"), t("lotsAgain"), ME, "zurueck", true);
      }
      sprites.forEach((sp) => sp.rename());
      lots.cards.forEach(send);
      shown.deck = shuffled([...lots.cards, ...shown.deck]);
      shown.lots = null;
      shown.turn = null;
      if (dealer !== null) return dealer;
      refresh();
      await pause(400);
    }
  }

  // Zur Wahl liegen sie als Reihe in der Mitte des Felds; gezogene liegen bei dem, der sie gezogen hat: die eigene unten, die der anderen oben
  function layLots(put) {
    const { fan, cards, best } = shown.lots, places = inner().map((i) => L.cell(i)), xs = places.map((p) => p.x), ys = places.map((p) => p.y);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys), middle = (left + right) / 2;
    const from = Math.max(left, L.deck.x + L.field * 1.15), step = Math.min(L.field * .75, (right - from) / (SPREAD - 1)); // rechts vom Stapel
    fan.forEach((c, i) => {
      const off = i - (fan.length - 1) / 2;
      put(c, { x: (from + right) / 2 + off * step, y: (top + bottom) / 2 + off * off * L.field * .012, angle: off * 2, z: 120 + i, size: L.size.field });
    });
    cards.forEach((c, who) => {
      const side = who === ME || others.length < 2 ? 0 : who === 1 ? 1 : -1; // Spieler 1 sitzt rechts, 2 links
      put(c, { x: middle + side * L.field * 1.3, y: who === ME ? bottom : top, angle: side * 3, z: 200 + who + (c === best ? 20 : 0), size: L.size.field });
    });
  }

  // ---------- Austeilen ----------
  // Die Tabulatortaste geht durch die Hand, wie sie liegt: Sie folgt der Reihenfolge im Dokument
  const inOrder = () => root.append(...s.hands[ME].map((c) => sprites[c].el));

  // Der Stapel kommt von oben auf den Tisch. Was darin nicht zu sehen ist, liegt schon dort, das spart Rechenzeit
  async function enter() {
    refresh();
    sprites.forEach((sp) => {
      sp.placeAt({ x: L.deck.x, y: sp.el.classList.contains("buried") ? sp.home.y : -L.field * 2.5, size: L.size.field });
      sp.flip.jump(180);
      sp.paint();
    });
    layout();
    // Ohne fertige Bilder drehten sich leere Karten um; nach anderthalb Sekunden dann eben doch
    await Promise.all([pause(500), painted(root, 1500)]);
  }

  // Neue Partie: ziehen, wer gibt, und dann erst geben. Im Lernspiel, das nur eine Runde hat, geht es gleich los
  async function begin() {
    if (lesson) return deal(false);
    Object.assign(shown, { deck: shuffled(DECK.map((_, c) => c)), hidden: Infinity });
    message = ["drawCard"];
    await enter();
    s = game.create(false, await drawLots());
    startLog(s);
    keep();
    await deal(true);
  }

  // Alle Karten liegen im Stapel, die ausgeteilten zuoberst; dann reihum an alle Spieler und den Tisch
  async function deal(again) {
    busy = true;
    mess = [];
    Object.assign(shown, { hands: lists(), cells: new Map(), taken: lists(), drawn: null, over: [], turn: null, move: 0, open: false, hidden: again ? 0 : Infinity });
    const order = game.dealing(s);
    inOrder();
    shown.deck = [...s.deck, ...order.toReversed()];
    message = game.starts(s.dealer, s);
    if (again) {
      sprites.forEach((sp) => { sp.flying = true; });
      refresh();
      await pause(620);
    } else await enter();
    plan = spread(s.field, true);
    shown.hidden = s.deck.length; // die auszuteilenden zeigt er schon jetzt, damit jede rechtzeitig gezeichnet ist
    for (const c of order) {
      if (gone) return;
      shown.deck = without(shown.deck, c);
      const who = s.hands.findIndex((hand) => hand.includes(c));
      if (who >= 0) shown.hands[who] = s.hands[who].filter((x) => x === c || shown.hands[who].includes(x));
      else {
        const [i, pile] = [...plan].find(([, cards]) => cards.includes(c));
        shown.cells.set(i, pile.filter((x) => x === c || shown.cells.get(i)?.includes(x)));
        tilt.set(c, (Math.random() - .5) * 4);
      }
      send(c);
      layout();
      sound("austeilen", { gain: .55, delay: 60 });
      await pause(who < 0 ? 130 : 55); // auf den Tisch etwas langsamer: Dort will man sehen, was kommt
    }
    plan = null;
    shown.hidden = Infinity;
    layout();
    await pause(420);
    await gather();
  }

  // Liegen drei Karten eines Monats da, wandern sie nach dem Austeilen auf einen Stapel: Wer die vierte hat, bekommt alle
  async function gather() {
    const threes = s.field.filter((c) => matches(s.field, c).length === 3 && matches(s.field, c)[0] === c).map((c) => matches(s.field, c));
    for (const three of threes) {
      if (hints()) advised = three; // kurz zeigen, welche zusammengehören
      layout();
      await pause(hints() ? 520 : 200);
      if (gone) return;
      advised = [];
      const home = middle(three);
      for (const c of three.filter((x) => x !== home)) {
        const from = cellOf(c), to = cellOf(home);
        if (from === to) continue; // inzwischen gedreht: Da liegen sie schon beisammen
        shown.cells.delete(from);
        shown.cells.set(to, stacked([...shown.cells.get(to), c]));
        send(c);
        layout();
        sound("ablegen", { delay: 170 });
        await pause(260);
        if (gone) return;
      }
      sound("stapel", { gain: .7 });
      await pause(300);
    }
    layout();
  }
  // Die mittlere von dreien, wie sie im Feld liegen: Zu ihr haben es die anderen beiden am kürzesten
  const middle = (three) => three.toSorted((a, b) => cellOf(a) - cellOf(b))[1];

  // Alles sofort so hinlegen, wie es im gespeicherten Stand steht
  function restore() {
    inOrder();
    shown = {
      hands: s.hands.map((h) => [...h]), cells: spread(s.field), taken: s.taken.map((x) => [...x]), deck: [...s.deck], drawn: s.drawn, over: [],
      scores: [...s.scores], turn: s.turn, move: 0, open: s.phase === "roundEnd", hidden: Infinity,
    };
    refresh();
    sprites.forEach((sp) => {
      sp.placeAt({ ...sp.home, size: sp.size.to });
      sp.flip.jump(sp.flip.to);
      sp.paint();
    });
  }

  // Hoch und quer haben andere Plätze: Karten im Feld neu verteilen. Beim Austeilen bleiben die Plätze für die frei, die noch kommen
  function turned() {
    const lying = [...shown.cells.values()].flat();
    if (plan) plan = spread(s.field, true);
    const piles = [...(plan || spread(lying))].map(([i, cards]) => [i, cards.filter((c) => lying.includes(c))]);
    shown.cells = new Map(piles.filter(([, cards]) => cards.length));
    if (waiting) Object.assign(waiting, { x: (L.area.left + L.area.right) / 2, y: (L.area.top + L.area.bottom) / 2 }); // die alte Stelle liegt vielleicht außerhalb
  }

  function resize() {
    if (!root.clientWidth) return;
    const { wide } = L;
    L = game.measure(root);
    if (L.wide !== wide) turned();
    spot = null;
    selected = null;
    refresh();
  }

  L = game.measure(root);
  const observer = new ResizeObserver(resize);
  if (resumed) restore();
  else {
    drawPlates();
    onRound();
  }
  observer.observe(root);
  if (!scene) (resumed ? Promise.resolve() : begin()).then(run);

  // ---------- Eine gespielte Partie ansehen ----------
  // Bricht ab, was gerade läuft. Pausen, die nicht mehr ablaufen, beenden auch den Ablauf dahinter
  function halt() {
    runs++;
    timers.forEach(clearTimeout);
    timers.clear();
    root.querySelectorAll(".shout").forEach((box) => box.remove());
    busy = true;
    if (waiting) send(waiting.c);
    quiz = offered = waiting = plan = tapped = selected = hovered = dragged = spot = null;
    torn = false;
  }

  // c: die Karte dazu. Sie bleibt liegen, bis das Urteil da ist: Danach spielt take() sie aus, oder quiz() und show() holen sie zurück
  function answer(move, c = null, cell = null) {
    const tell = quiz;
    quiz = null;
    offered = cell;
    if (c !== null) waiting = { c, x: sprites[c].x.value, y: sprites[c].y.value };
    busy = true;
    selected = hovered = spot = dragged = null;
    refresh();
    tell(move);
  }

  // Wer liegen bleibt, behält seinen Platz; ist es eine andere Runde (fresh), wird das Feld neu ausgelegt
  function cellsFor(field, fresh) {
    if (fresh) return spread(field);
    const kept = new Map([...shown.cells].map(([i, cards]) => [i, cards.filter((c) => field.includes(c))]).filter(([, cards]) => cards.length));
    shown.cells = kept;
    for (const c of field.filter((x) => ![...kept.values()].flat().includes(x))) {
      const same = matches(field, c), i = same.length === 3 ? same.map(cellOf).find((x) => x !== undefined) : undefined;
      if (i === undefined) kept.set(freeCell(), [c]);
      else kept.set(i, [...kept.get(i), c]);
    }
    return kept;
  }

  // Zeigt eine Stellung; die Karten gleiten dorthin, wo sie dann liegen. light: hervorgehobene Karten
  function show(state, { open = false, fresh = false, light = [] } = {}) {
    halt();
    const before = new Map(sprites.map((_, c) => [c, whereIs(c)]));
    s = structuredClone(state);
    const ended = s.phase === "roundEnd";
    Object.assign(shown, {
      hands: s.hands.map((h) => [...h]), cells: cellsFor(s.field, fresh), taken: s.taken.map((x) => [...x]), deck: [...s.deck], drawn: s.drawn, over: [],
      scores: [...s.scores], turn: ended ? null : s.turn, move: ended ? 0 : moveOf(), open: open || ended, hidden: Infinity, lots: null,
    });
    advised = light;
    sprites.forEach((_, c) => { if (before.get(c) !== whereIs(c)) send(c); });
    inOrder();
    refreshTurn(ended ? null : game.turn(s.turn, s));
  }
  const whereIs = (c) => pileOf(c) ?? (c === shown.drawn ? "drawn" : cellOf(c) ?? `hand${shown.hands.findIndex((h) => h.includes(c))}`);

  const review = {
    show,
    // Spielt den Zug vor, samt dem, was danach ohne Entscheidung kommt
    async act(move) {
      halt();
      advised = [];
      if (s.phase === "play" && move !== "half") await playCard(move[0], move[1] ?? null);
      else if (s.phase === "pick") await takePicked(move);
      else {
        const who = s.turn, { phase } = s;
        decideBy(game, s, move);
        if (phase === "decide" && move) await shout(...game.call(who, s), who);
      }
      while (s.phase === "draw") await drawCard();
    },
    // Fragt den Menschen nach einem Zug. In der Phase decide fragt stattdessen das Spiel selbst (ask)
    quiz() {
      halt();
      advised = [];
      busy = false;
      const said = new Promise((done) => { quiz = done; });
      refresh();
      focusHand();
      return said;
    },
    // Spielt den Zug aus, den quiz() gerade geliefert hat: nur diese eine Karte, der Stapel bleibt zu
    async take(move) {
      const cell = offered !== null && !shown.cells.has(offered) ? offered : null;
      halt();
      advised = [];
      if (s.phase === "play") await playCard(move[0], move[1] ?? null, cell);
      else await takePicked(move);
    },
    // Von hier an wirklich weiterspielen, bis zum Ende der Runde (onEnd)
    play() {
      halt();
      advised = [];
      shown.open = false;
      s.trial = true;
      run();
    },
  };

  return {
    ...review,
    key,
    boxes: () => L.boxes(currentAccessory().id !== "keines" && spared()),
    accessory() { if (L.edge.length) { turned(); spot = null; selected = null; refresh(); } }, // Zubehör gewechselt: Die Randspalte wird frei oder wieder gebraucht
    hints() { spot = placeFor(selected); refresh(); }, // Hervorheben ein- oder ausgeschaltet
    avatar: drawPlates, // eigenes Profilbild gewechselt
    redraw() { sprites.forEach((sp) => sp.redraw()); },
    rename() { sprites.forEach((sp) => sp.rename()); refresh(); }, // nach einem Sprachwechsel
    destroy() {
      gone = true;
      observer.disconnect();
      repaint.disconnect();
      timers.forEach(clearTimeout);
      table.destroy();
      root.replaceChildren();
    },
  };
}
