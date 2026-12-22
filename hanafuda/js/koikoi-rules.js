// Einstellbare Regeln für Koi-Koi, ihre Voreinstellungen und die Stärke des Gegners.
import { localize } from "./i18n.js";
import { LEVELS } from "./koikoi-ai.js";
import * as store from "./store.js";

export const ROUNDS = [3, 6, 12];

// Schalter in der Reihenfolge der Einstellungsseite. dealerPoint steht dort als eigene Auswahl
export const SWITCHES = ["sake", "extra", "double7", "doubleKoi", "instant"].map((id) => localize({ id }, "rule", ["name", "note"]));

// Nach nintendo.com/jp/others/hanafuda_kabufuda/howtoplay/koikoi (Punkte dort in der Grafik 役一覧).
// Ob sich beide Verdopplungen multiplizieren, sagt Nintendo nicht; hier tun sie es.
const NINTENDO = { sake: true, extra: true, double7: true, doubleKoi: true, instant: true, dealerPoint: false };

export const PRESETS = [
  { id: "nintendo", rules: NINTENDO },
  { id: "ohne-sake", rules: { ...NINTENDO, sake: false } },
].map((p) => localize(p, "preset"));
const CUSTOM = localize({ id: "eigene" }, "preset");

// Gespeichert als { rounds, rules, custom, level }; custom merkt sich die letzten eigenen Regeln
const saved = () => store.get("koikoi") || {};
const same = (a, b) => Object.keys(NINTENDO).every((k) => a[k] === b[k]);

export const currentRules = () => ({ ...NINTENDO, ...saved().rules });
export const currentRounds = () => (ROUNDS.includes(saved().rounds) ? saved().rounds : 12);
export const currentPreset = () => PRESETS.find((p) => same(p.rules, currentRules())) || CUSTOM;
export const customRules = () => saved().custom || null;

export const currentLevel = () => (LEVELS[saved().level] ? saved().level : "mittel");
export const setLevel = (level) => store.set("koikoi", { ...saved(), level });

export const setRounds = (rounds) => store.set("koikoi", { ...saved(), rounds });

export function setRules(rules) {
  const custom = PRESETS.some((p) => same(p.rules, rules)) ? customRules() : rules;
  store.set("koikoi", { ...saved(), rules, custom });
}
