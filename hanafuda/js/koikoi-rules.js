// Einstellbare Regeln für Koi-Koi.
import { gameRules } from "./game-rules.js";

// Nach nintendo.com/jp/others/hanafuda_kabufuda/howtoplay/koikoi (Punkte dort in der Grafik 役一覧).
// Ob sich beide Verdopplungen multiplizieren, sagt Nintendo nicht; hier tun sie es.
// rain, raise und brights gibt es als Wahl bei boardgamearena.com (gamepanel?game=koikoi: „Rain ruins the party“, „Soft Koi“, „Bright
// base multiplier“), once nennt en.wikipedia.org/wiki/Koi-Koi; gelesen im Dezember 2026. Wie sich alle Faktoren zusammen
// verhalten, sagt niemand; hier multiplizieren sie sich.
const NINTENDO = { sake: true, extra: true, double7: true, doubleKoi: true, instant: true, dealerPoint: false, rain: false, raise: false, once: false, brights: false };

export const koikoi = gameRules("koikoi", {
  opponents: 1,
  presets: [
    { id: "nintendo", rules: NINTENDO },
    { id: "ohne-sake", rules: { ...NINTENDO, sake: false } },
  ],
  switches: ["sake", "rain", "extra", "double7", "doubleKoi", "raise", "once", "brights", "instant"],
  choices: [{ id: "dealerPoint", options: [[false, "dealerNone"], [true, "dealerOne"]] }],
});
