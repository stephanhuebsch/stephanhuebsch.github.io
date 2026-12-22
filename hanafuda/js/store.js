// Spielstand und Einstellungen, lokal auf dem Gerät (ein JSON-Objekt im localStorage). Bleibt über
// Neustarts erhalten. Kein Cookie, nichts verlässt das Gerät.
const KEY = "hanafuda";
// cards: ids aller je gelegten Karten · throws: Würfe, die auf einem Platz gelandet sind ·
// winsBefore: Siege, die vor dem letzten Zurücksetzen der Erfolge lagen und für sie nicht mehr zählen
const DEFAULTS = { design: "mantia", background: "tatami", stats: {}, cards: [], throws: 0, winsBefore: 0, koikoi: null };

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...DEFAULTS }; }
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
  Object.assign(state, { cards: [], throws: 0, winsBefore: totals().won });
  save();
}

// Nur Siege und damit Freischaltungen. Der Erfolg „Erster Sieg“ rechnet Siege minus winsBefore; eine
// negative Zahl erhält ihm die Siege, die er schon hatte
export function resetWins() {
  const { design, background } = DEFAULTS;
  Object.assign(state, { winsBefore: state.winsBefore - totals().won, stats: {}, design, background });
  save();
}

// Alles außer den Spieleinstellungen
export function resetProgress() {
  Object.assign(state, DEFAULTS, { koikoi: state.koikoi });
  save();
}
