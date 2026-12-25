// Spielstand und Einstellungen, lokal auf dem Gerät (ein JSON-Objekt im localStorage). Bleibt über
// Neustarts erhalten. Kein Cookie, nichts verlässt das Gerät.
const KEY = "hanafuda";
export const REV = 2; // Fassung des Formats
// cards: ids aller je gelegten Karten · throws: Würfe, die auf einem Platz gelandet sind ·
// marks: Listen mit Verschiedenem für die Erfolge, etwa Spieltage oder Designs, mit denen gewonnen wurde; done: Erfolge, die
// mit einem Mal geschafft sind, s. reach() ·
// plays: wie oft jede Karte gelegt wurde · thrown: wie viele davon geworfen; beides für die Statistik ·
// lostTo: je Spiel die Gegner der letzten Partie, wenn sie verloren ging, für den Erfolg „Revanche“ ·
// koikoi, hachihachi: Regeln und Gegner je Spiel · matches: laufende Partie je Spiel ·
// theme: hell, dunkel oder auto (wie das Gerät) · black: im Dunkeln alles ganz schwarz · worn: abgenutzte Karten ·
// sway: In der Großansicht neigt sich die Karte mit dem Gerät ·
// hints: passende Karten hervorheben, in allen Spielen ·
// language: null = nach dem Browser · rev: s. REV ·
// coins: Münzen · owned: Gekauftes als „art:id“ · sleeve: Kartenhülle · accessory: Tabletts · avatar: eigenes Profilbild · testOpen: zum Testen alles offen (s. js/designs.js) ·
// decks: selbst zusammengestellte Decks, [{ id, name, cards: { karte: design } }] ·
// finish: Veredelung je Karte, „gold“, „holo“ (die Milchstraße) oder „kintsugi“ (s. FINISHES in js/designs.js) ·
// sound, music, volume: Klänge an, Musik an, Lautstärke 0 bis 100 ·
// winsBefore: Siege, die vor dem letzten Zurücksetzen der Erfolge lagen und für sie nicht mehr zählen
const DEFAULTS = { theme: "hell", black: false, worn: false, sway: false, hints: true, design: "mantia", sleeve: "keine", background: "spielmatte", icon: "gras", accessory: "keines", avatar: "keines", coins: 0, owned: [], decks: [], finish: {}, testOpen: true, sound: true, music: true, volume: 80, stats: {}, cards: [], throws: 0, marks: {}, winsBefore: 0, plays: {}, thrown: 0, koikoi: null, hachihachi: null, matches: {}, lostTo: {}, language: null, rev: REV };

const STREAK = 5; // Siege hintereinander für den Erfolg „Lauf“
const WELCOME = 250; // Münzen zur Begrüßung: nur wenn es noch gar keinen Spielstand gibt, nach dem Zurücksetzen nicht noch einmal

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const numbers = (v) => isObject(v) && Object.values(v).every(Number.isFinite);
const CHECKS = {
  stats: (v) => isObject(v) && Object.values(v).every((s) => numbers(s) && "played" in s && "won" in s),
  plays: numbers,
  thrown: Number.isFinite,
  cards: Array.isArray,
  coins: (v) => Number.isInteger(v) && v >= 0,
  owned: Array.isArray,
  decks: (v) => Array.isArray(v) && v.every((d) => isObject(d) && typeof d.id === "string" && typeof d.name === "string" && isObject(d.cards)),
  finish: (v) => isObject(v) && Object.values(v).every((f) => typeof f === "string"),
  throws: Number.isFinite,
  winsBefore: Number.isFinite,
  marks: (v) => isObject(v) && Object.values(v).every(Array.isArray),
  volume: (v) => Number.isFinite(v) && v >= 0 && v <= 100,
  koikoi: (v) => v === null || isObject(v),
  hachihachi: (v) => v === null || isObject(v),
  matches: isObject,
  lostTo: isObject,
  theme: (v) => ["hell", "dunkel", "auto"].includes(v),
  black: (v) => typeof v === "boolean",
  worn: (v) => typeof v === "boolean",
  sway: (v) => typeof v === "boolean",
  hints: (v) => typeof v === "boolean",
};
const valid = (key, value) => !CHECKS[key] || CHECKS[key](value);

// Bis Version 119 gab es das Design „Nachtgarten“ mit denselben Bildern wie „Lack“: Wer es hatte, hat jetzt Lack; wer beide
// gekauft hatte, bekommt den Preis zurück. Die Siege damit (marks.designs) bleiben, sonst ginge ein Erfolg verloren
function withoutNightGarden(saved) {
  const now = (id) => (id === "nachtgarten" ? "lack" : id);
  if (saved.design) saved.design = now(saved.design);
  if (saved.decks) saved.decks = saved.decks.map((d) => ({ ...d, cards: Object.fromEntries(Object.entries(d.cards).map(([card, id]) => [card, now(id)])) }));
  if (!saved.owned?.includes("design:nachtgarten")) return;
  if (saved.owned.includes("design:lack")) saved.coins = (saved.coins || 0) + 200;
  saved.owned = [...new Set(saved.owned.map((item) => (item === "design:nachtgarten" ? "design:lack" : item)))];
}

// Bis Version 152 wurde nicht vermerkt, wer schon besiegt ist: Es steht in der Statistik. resetAchievements() lässt eine leere Liste
// stehen, damit es danach nicht noch einmal zählt. beaten: in irgendeinem Spiel, beaten-<spiel>: in diesem
function creditBeaten(saved) {
  if (!isObject(saved.stats)) return;
  const counts = (id) => !saved.marks?.beaten || saved.marks.beaten.includes(id); // in Version 153 zurückgesetzt: bleibt es
  const lists = Object.entries(saved.stats).map(([game, s]) => [`beaten-${game}`, Object.keys(s || {}).filter((k) => k.startsWith("won.") && s[k] > 0).map((k) => k.slice(4)).filter(counts)]);
  saved.marks = { beaten: [...new Set(lists.flatMap(([, foes]) => foes))], ...Object.fromEntries(lists), ...saved.marks };
}

// Bis Version 136 gab es die Erfolge rund um Einkäufe, Gestaltung und starke Gegner noch nicht: Was sich aus dem Spielstand
// ablesen lässt, zählt nachträglich
function creditOld(saved) {
  if (saved.rev >= 2) return;
  const stats = Object.values(saved.stats || {}), finishes = Object.values(saved.finish || {});
  const done = Object.entries({
    stark: stats.some((s) => s["won.stark"]), lauf: stats.some((s) => s.best >= STREAK),
    gold: finishes.length, holo: finishes.includes("holo"),
    "deck-eigen": saved.decks?.some((d) => Object.keys(d.cards).length === 48),
  }).filter(([, yes]) => yes).map(([id]) => id);
  saved.marks = { ...saved.marks, done, bought: saved.owned || [] };
}

// Bis Version 181 wurde nicht vermerkt, welche Karten veredelt sind. Auch hier lässt resetAchievements() eine leere Liste stehen
function creditFinished(saved) {
  if (isObject(saved.finish) && !saved.marks?.finished) saved.marks = { ...saved.marks, finished: Object.keys(saved.finish) };
}

// Prüft einen gespeicherten Stand, aus dem Browser oder aus einer Sicherung, und bringt ihn auf die heutige Fassung
function read(saved) {
  // Was nicht zum Format passt, weglassen: Ein beschädigter Stand soll die App nicht lahmlegen
  for (const key of Object.keys(saved)) if (!valid(key, saved[key])) delete saved[key];
  // Bis Version 15 war Tatami voreingestellt und wurde ungefragt mitgespeichert
  if (!saved.rev && saved.background === "tatami") delete saved.background;
  // Bis Version 40 gab es ein kleines Übungsspiel; seine Siege zählen nicht
  const practice = saved.stats?.probe;
  if (practice) {
    if (saved.winsBefore > 0) saved.winsBefore = Math.max(0, saved.winsBefore - practice.won);
    delete saved.stats.probe;
  }
  // Bis Version 51 gab es nur Koi-Koi und nur eine gespeicherte Partie
  if (isObject(saved.match)) saved.matches = { koikoi: saved.match, ...saved.matches };
  delete saved.match;
  // Bis Version 57 ließen sich die Klänge zum Testen auswählen
  delete saved.soundChoice;
  delete saved.soundPicker;
  withoutNightGarden(saved);
  creditOld(saved);
  creditBeaten(saved);
  creditFinished(saved);
  return { ...DEFAULTS, ...saved, rev: REV };
}

function load() {
  try {
    localStorage.removeItem("hanafuda-sounds");
    return read(JSON.parse(localStorage.getItem(KEY)) || { coins: WELCOME });
  } catch { return { ...DEFAULTS, coins: WELCOME }; }
}

const state = load();

// Zweiter Tab oder installierte App daneben: deren Stand übernehmen, statt ihn zu überschreiben
addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) Object.assign(state, load()); });

// Den Browser bitten, den Speicher auch bei Platzmangel nicht zu leeren. Chrome und Safari
// entscheiden das still; Firefox würde den Nutzer fragen, darum dort nicht.
if (!navigator.userAgent.includes("Firefox/")) {
  navigator.storage?.persisted?.().then((yes) => yes || navigator.storage.persist()).catch(() => {});
}

function save() {
  dispatchEvent(new Event("progress")); // vielleicht ist damit ein Erfolg geschafft, s. achievements.js
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* privater Modus: gilt nur bis zum Schließen */ }
}

export const get = (key) => state[key];

// Für die Sicherung (js/backup.js). restore() schreibt den Stand nur in den Browser; wer es aufruft, lädt danach die Seite neu
export const snapshot = () => structuredClone(state);
export function restore(saved) { localStorage.setItem(KEY, JSON.stringify(read(saved))); }

export function set(key, value) {
  state[key] = value;
  save();
}

// Laufende Partie eines Spiels; null löscht sie
export const match = (game) => state.matches[game] || null;
export function setMatch(game, s) {
  state.matches = { ...state.matches, [game]: s };
  save();
}

// Je Spiel getrennt gezählt: { koikoi: { played, won, streak, best, time, … }, … }; streak und best sind die
// laufende und die längste Siegesserie, time die Spielzeit in Sekunden
export const gameStats = (game) => ({ played: 0, won: 0, ...state.stats[game] });
const setStats = (game, s) => { state.stats = { ...state.stats, [game]: { ...gameStats(game), ...s } }; };

export function count(game, name, n = 1) {
  setStats(game, { [name]: (gameStats(game)[name] || 0) + n });
  save();
}

// Bestwert: bleibt der höchste, der je vorkam
export function best(game, name, value) {
  setStats(game, { [name]: Math.max(gameStats(game)[name] || 0, value) });
  save();
}

// foes: die Gegner, s. opponents.js; je Gegner werden Spiele und Siege extra gezählt, als played.<id> und won.<id>
export function recordGame(game, won, foes, lost) {
  const s = gameStats(game);
  const streak = won ? (s.streak || 0) + 1 : 0;
  setStats(game, { played: s.played + 1, won: s.won + (won ? 1 : 0), streak, best: Math.max(streak, s.best || 0) });
  for (const id of new Set(foes)) {
    count(game, `played.${id}`);
    if (!won) continue;
    count(game, `won.${id}`);
    mark("beaten", id);
    mark(`beaten-${game}`, id);
    if (gameStats(game)[`won.${id}`] >= 10) reach("g-zehn");
  }
  const them = [...foes].sort().join();
  if (won && state.lostTo[game] === them) reach("g-revanche");
  state.lostTo = { ...state.lostTo, [game]: lost ? them : null };
  if (won && foes.includes("schwalbe") && foes.includes("wildgans")) reach("g-voegel");
  const now = new Date();
  mark("days", now.toDateString());
  if (now.getHours() < 4) reach("nacht");
  if (won && foes.includes("stark")) reach("stark");
  if (streak >= STREAK) reach("lauf");
  if (won && !state.decks.some((d) => d.id === state.design)) mark("designs", state.design); // eigene Decks sind kein weiteres Design
  save();
}

export function earn(coins) {
  state.coins += coins;
  if (state.coins >= 1000) reach("muenzen1000");
  save();
}

// Bezahlt und merkt sich den Kauf; false, wenn die Münzen nicht reichen
export function spend(item, price) {
  if (state.owned.includes(item)) return true;
  if (state.coins < price) return false;
  state.coins -= price;
  state.owned = [...state.owned, item];
  mark("bought", item);
  save();
  return true;
}

// Veredelt eine Karte; null nimmt es zurück
export function setFinish(card, finish) {
  const { [card]: _, ...rest } = state.finish;
  state.finish = finish ? { ...rest, [card]: finish } : rest;
  if (finish) { reach("gold"); mark("finished", card); }
  if (finish && finish !== "gold") reach(finish);
  save();
}

// Merkt sich value in einer der Listen für die Erfolge, jedes nur einmal
export function mark(list, value) {
  const old = state.marks[list] || [];
  if (old.includes(value)) return;
  state.marks = { ...state.marks, [list]: [...old, value] };
  save();
}

// Ein Erfolg, der mit einem Mal geschafft ist; id wie in achievements.js
export const reach = (id) => mark("done", id);

export function recordCard(id, thrown) {
  if (!state.cards.includes(id)) state.cards = [...state.cards, id];
  state.plays = { ...state.plays, [id]: (state.plays[id] || 0) + 1 };
  if (thrown) { state.throws++; state.thrown++; }
  save();
}

export function totals(stats = state.stats) {
  return Object.values(stats).reduce((t, s) => ({ played: t.played + s.played, won: t.won + s.won, time: t.time + (s.time || 0) }), { played: 0, won: 0, time: 0 });
}

// Nur die Erfolge: Siege, Münzen und Gekauftes bleiben
export function resetAchievements() {
  const beaten = Object.fromEntries(["beaten", ...Object.keys(state.stats).map((game) => `beaten-${game}`)].map((list) => [list, []]));
  Object.assign(state, { cards: [], throws: 0, marks: { ...beaten, finished: [] }, lostTo: {}, winsBefore: totals().won });
  save();
}

// Siege, Statistik, Münzen, Gekauftes und die Veredelungen, die am Zähler der Karten hängen. Der Erfolg „Erster Sieg“ rechnet Siege minus winsBefore; eine
// negative Zahl erhält ihm die Siege, die er schon hatte
export function resetWins() {
  const { design, sleeve, background, icon, accessory, avatar, coins, owned } = DEFAULTS;
  Object.assign(state, { winsBefore: state.winsBefore - totals().won, stats: {}, plays: {}, finish: {}, thrown: 0, design, sleeve, background, icon, accessory, avatar, coins, owned });
  save();
}
