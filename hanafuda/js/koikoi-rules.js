// Einstellbare Regeln für Koi-Koi und ihre Voreinstellungen.
import * as store from "./store.js";

export const ROUNDS = [3, 6, 12];

// Schalter in der Reihenfolge der Einstellungsseite. dealerPoint steht dort als eigene Auswahl
export const SWITCHES = [
  { id: "sake", name: "Kirschblütenschau und Mondschau", note: "Vorhang oder Vollmond zusammen mit der Sakeschale bringt je 5 Punkte." },
  { id: "extra", name: "Weitere Karten erhöhen Kombinationen", note: "Bei Eber, Hirsch und Schmetterlingen zählt jede weitere Tane-Karte 1 Punkt mehr, bei roten und blauen Schleifen jede weitere Schleife. Fünf Tane und Fünf Schleifen zählen dann nicht zusätzlich." },
  { id: "double7", name: "Ab 7 Punkten doppelt", note: "Eine Runde mit mindestens 7 Punkten zählt doppelt." },
  { id: "doubleKoi", name: "Doppelt gegen „Koi-Koi“", note: "Beendest du die Runde, nachdem der andere „Koi-Koi“ gesagt hat, zählt sie doppelt." },
  { id: "instant", name: "Sofortpunkte", note: "Vier Karten eines Monats oder vier Paare auf der Hand bringen sofort 6 Punkte." },
];

// Nach nintendo.com/jp/others/hanafuda_kabufuda/howtoplay/koikoi (Punkte dort in der Grafik 役一覧).
// Ob sich beide Verdopplungen multiplizieren, sagt Nintendo nicht; hier tun sie es.
const NINTENDO = { sake: true, extra: true, double7: true, doubleKoi: true, instant: true, dealerPoint: false };

export const PRESETS = [
  { id: "nintendo", name: "Nintendo", rules: NINTENDO },
  { id: "ohne-sake", name: "Ohne Sake", rules: { ...NINTENDO, sake: false } },
];
const CUSTOM = { id: "eigene", name: "Eigene" };

// Gespeichert als { rounds, rules, custom }; custom merkt sich die letzten eigenen Regeln
const saved = () => store.get("koikoi") || {};
const same = (a, b) => Object.keys(NINTENDO).every((k) => a[k] === b[k]);

export const currentRules = () => ({ ...NINTENDO, ...saved().rules });
export const currentRounds = () => (ROUNDS.includes(saved().rounds) ? saved().rounds : 12);
export const currentPreset = () => PRESETS.find((p) => same(p.rules, currentRules())) || CUSTOM;
export const customRules = () => saved().custom || null;

export const setRounds = (rounds) => store.set("koikoi", { ...saved(), rounds });

export function setRules(rules) {
  const custom = PRESETS.some((p) => same(p.rules, rules)) ? customRules() : rules;
  store.set("koikoi", { ...saved(), rules, custom });
}
