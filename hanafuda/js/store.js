// Spielstand und Einstellungen, lokal auf dem Gerät (ein JSON-Objekt im localStorage).
const KEY = "hanafuda";
const DEFAULTS = { design: "mantia", background: "tatami", stats: {} };

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...DEFAULTS }; }
}

const state = load();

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

export function totals() {
  return Object.values(state.stats).reduce((t, s) => ({ played: t.played + s.played, won: t.won + s.won }), { played: 0, won: 0 });
}

export function resetProgress() {
  Object.assign(state, DEFAULTS, { stats: {} });
  save();
}
