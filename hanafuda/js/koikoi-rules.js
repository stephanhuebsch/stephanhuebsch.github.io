// Einstellbare Regeln für Koi-Koi.
import { gameRules } from "./game-rules.js";
import { OPPONENTS } from "./opponents.js";

// Nach nintendo.com/jp/others/hanafuda_kabufuda/howtoplay/koikoi (Punkte dort in der Grafik 役一覧).
// Ob sich beide Verdopplungen multiplizieren, sagt Nintendo nicht; hier tun sie es.
const NINTENDO = { sake: true, extra: true, double7: true, doubleKoi: true, instant: true, dealerPoint: false };

export const koikoi = gameRules("koikoi", {
  levels: OPPONENTS.map((o) => o.id),
  presets: [
    { id: "nintendo", rules: NINTENDO },
    { id: "ohne-sake", rules: { ...NINTENDO, sake: false } },
  ],
  switches: ["sake", "extra", "double7", "doubleKoi", "instant"],
  choices: [{ id: "dealerPoint", options: [[false, "dealerNone"], [true, "dealerOne"]] }],
});
