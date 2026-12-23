// Einstellungen eines Spiels: Regeln mit ihren Voreinstellungen, Zahl der Runden, Stärke der Gegner. Jedes Spiel legt
// seine mit gameRules() fest (s. koikoi-rules.js); die Einstellungsseite und die Spielregeln zum Lesen lesen sie von dort.
import { localize } from "./i18n.js";
import * as store from "./store.js";

export const LEVELS = ["leicht", "mittel", "stark"];
export const WIN_FACTOR = { leicht: 1, mittel: 2, stark: 5 }; // so viel mal mehr Münzen bringt ein Sieg
export const ROUNDS = [3, 6, 12];

// key: so heißen die Einstellungen in store.js, gespeichert als { rounds, rules, custom, level }; custom merkt sich die
// letzten eigenen Regeln · presets: { id, rules }, das erste gilt von Anfang an · switches: ids der Schalter, Texte unter
// „rule.<id>.…“ · choices: Regeln mit zwei Möglichkeiten statt Schalter, { id, options: [[wert, textschlüssel], …] }
export function gameRules(key, { presets, switches, choices }) {
  const base = presets[0].rules;
  const saved = () => store.get(key) || {};
  const write = (change) => {
    store.set(key, { ...saved(), ...change });
    dispatchEvent(new Event("rules")); // die aufgeschlagenen Spielregeln ziehen nach, s. rules.js
  };
  const same = (a, b) => Object.keys(base).every((k) => a[k] === b[k]);
  const custom = localize({ id: "eigene" }, "preset");
  presets.forEach((p) => localize(p, "preset"));
  const game = {
    presets,
    choices: choices.map((c) => localize(c, "rule")),
    switches: switches.map((id) => localize({ id }, "rule", ["name", "note"])),
    rules: () => ({ ...base, ...saved().rules }),
    rounds: () => (ROUNDS.includes(saved().rounds) ? saved().rounds : 3),
    level: () => (LEVELS.includes(saved().level) ? saved().level : "leicht"),
    preset: () => presets.find((p) => same(p.rules, game.rules())) || custom,
    custom: () => saved().custom || null,
    isCustom: (rules) => !presets.some((p) => same(p.rules, { ...base, ...rules })), // Regeln einer Partie, nicht die eingestellten
    setRounds: (rounds) => write({ rounds }),
    setLevel: (level) => write({ level }),
    setRules: (rules) => write({ rules, custom: presets.some((p) => same(p.rules, rules)) ? game.custom() : rules }),
  };
  return game;
}
