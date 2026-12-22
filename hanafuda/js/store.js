// Spielstand und Einstellungen, lokal auf dem Gerät (ein JSON-Objekt im localStorage). Bleibt über
// Neustarts erhalten. Kein Cookie, nichts verlässt das Gerät.
const KEY = "hanafuda";
// cards: ids aller je gelegten Karten · throws: Würfe, die auf einem Platz gelandet sind ·
// marks: Listen mit Verschiedenem für die Erfolge, etwa Spieltage oder Designs, mit denen gewonnen wurde ·
// language: null = nach dem Browser · rev: Fassung des Formats ·
// winsBefore: Siege, die vor dem letzten Zurücksetzen der Erfolge lagen und für sie nicht mehr zählen
const DEFAULTS = { design: "mantia", background: "spielmatte", icon: "gras", stats: {}, cards: [], throws: 0, marks: {}, winsBefore: 0, koikoi: null, language: null, rev: 1 };

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const CHECKS = {
  stats: (v) => isObject(v) && Object.values(v).every((s) => isObject(s) && Number.isFinite(s.played) && Number.isFinite(s.won)),
  cards: Array.isArray,
  throws: Number.isFinite,
  winsBefore: Number.isFinite,
  marks: (v) => isObject(v) && Object.values(v).every(Array.isArray),
  koikoi: (v) => v === null || isObject(v),
};
const valid = (key, value) => !CHECKS[key] || CHECKS[key](value);

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    // Was nicht zum Format passt, weglassen: Ein beschädigter Stand soll die App nicht lahmlegen
    for (const key of Object.keys(saved)) if (!valid(key, saved[key])) delete saved[key];
    // Bis Version 15 war Tatami voreingestellt und wurde ungefragt mitgespeichert
    if (!saved.rev && saved.background === "tatami") delete saved.background;
    return { ...DEFAULTS, ...saved, rev: DEFAULTS.rev };
  } catch { return { ...DEFAULTS }; }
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
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* privater Modus: gilt nur bis zum Schließen */ }
}

export const get = (key) => state[key];

export function set(key, value) {
  state[key] = value;
  save();
}

// Je Spiel getrennt gezählt: { probe: { played, won }, … }
export function recordGame(game, won) {
  const s = state.stats[game] || { played: 0, won: 0 };
  state.stats = { ...state.stats, [game]: { played: s.played + 1, won: s.won + (won ? 1 : 0) } };
  mark("days", new Date().toDateString());
  if (won) mark("designs", state.design);
  save();
}

// Merkt sich value in einer der Listen für die Erfolge, jedes nur einmal
export function mark(list, value) {
  const old = state.marks[list] || [];
  if (old.includes(value)) return;
  state.marks = { ...state.marks, [list]: [...old, value] };
  save();
}

export function recordCard(id, thrown) {
  if (!state.cards.includes(id)) state.cards = [...state.cards, id];
  if (thrown) state.throws++;
  save();
}

export function totals() {
  return Object.values(state.stats).reduce((t, s) => ({ played: t.played + s.played, won: t.won + s.won }), { played: 0, won: 0 });
}

// Nur die Erfolge: Siege und damit freigeschaltete Designs bleiben
export function resetAchievements() {
  Object.assign(state, { cards: [], throws: 0, marks: {}, winsBefore: totals().won });
  save();
}

// Nur Siege und damit Freischaltungen. Der Erfolg „Erster Sieg“ rechnet Siege minus winsBefore; eine
// negative Zahl erhält ihm die Siege, die er schon hatte
export function resetWins() {
  const { design, background, icon } = DEFAULTS;
  Object.assign(state, { winsBefore: state.winsBefore - totals().won, stats: {}, design, background, icon });
  save();
}

// Alles, was man sich erspielt hat, samt Designs und Icon; Spieleinstellungen und Sprache bleiben
export function resetProgress() {
  const { koikoi, language } = state;
  Object.assign(state, DEFAULTS, { koikoi, language });
  save();
}
