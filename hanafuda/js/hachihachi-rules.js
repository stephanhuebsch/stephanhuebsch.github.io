// Einstellbare Regeln für Hachi-Hachi und die Punktwerte seiner Kombinationen.
//
// Die Quellen, verglichen im Dezember 2026:
// - nintendo.com/jp/others/hanafuda_kabufuda/howtoplay/88 (Punkte dort in den Grafiken)
// - ja.wikipedia.org/wiki/八八 (nach Awaji Mamoru, „花札の遊び方“), asahi-net.or.jp/~rp9h-tkhs/hachihachi.htm
// - fudawiki.org/en/hanafuda/games/hachi-hachi, rulespal.com/hachi-hachi, houwow.vercel.app, boardgamearena.com
import { gameRules } from "./game-rules.js";

// Nintendo erklärt online eine vereinfachte Fassung: runde Punkte, von zwei Handkombinationen nur die höhere, keine
// Zusatzpunkte. „Klassisch“ ist, worin die übrigen Quellen übereinstimmen (Raum Tokyo).
const NINTENDO = { values: "nintendo", boarDeer: true, bothHands: false, handBonus: false, blowOut: false, liability: false, goOnPenalty: true };
const CLASSIC = { values: "kan", boarDeer: false, bothHands: true, handBonus: true, blowOut: true, liability: true, goOnPenalty: false };

export const hachihachi = gameRules("hachihachi", {
  opponents: 2,
  presets: [{ id: "nintendo", rules: NINTENDO }, { id: "klassisch", rules: CLASSIC }],
  switches: ["boarDeer", "bothHands", "handBonus", "blowOut", "liability", "goOnPenalty"],
  choices: [{ id: "values", options: [["nintendo", "valuesNintendo"], ["kan", "valuesKan"]] }],
});

// Die Werte in Kan. Klassisch ist 1 Kan = 12 Punkte; Nintendo rechnet mit 5 Punkten und rundet einzelne Werte
const KAN = {
  triplet: 2, standing: 3, twoTriplets: 6, tripletStanding: 7, twoStanding: 8, threePairs: 4, four: 6, tripletPairs: 7, fourPair: 8, fourTriplet: 20,
  ribbonsKasu: 2, oneRibbon: 3, oneTane: 3, oneBright: 4, onlyKasu: 4,
  fiveBrights: 12, fourBrights: 10, sevenRibbons: 10, poetry: 7, blues: 7, boarDeer: 7,
  all88: 10, points168: 10, sixteenKasu: 12, bonus: 1,
};
const kan = (list, points) => Object.fromEntries(Object.entries(list).map(([id, n]) => [id, n * points]));
export const VALUES = {
  kan: kan(KAN, 12),
  nintendo: { ...kan(KAN, 5), ribbonsKasu: 15, oneRibbon: 20, oneTane: 20, oneBright: 20, onlyKasu: 25, tripletPairs: 30, fourPair: 35, fourTriplet: 50, fiveBrights: 75, sixteenKasu: 50 },
};
// Was jeder Punkt über 168 und jede Kasu-Karte über 16 dazu bringt
export const over168 = (values, n) => (values === "kan" ? n * 12 : 0);
export const over16 = (values, n) => (values === "kan" ? n * 24 : [0, 10, 25, 50][Math.min(n, 3)]);
