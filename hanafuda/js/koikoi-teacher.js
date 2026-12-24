// Was der Lehrmeister (teacher.js) über Koi-Koi weiß.
import { at } from "./capture.js";
import { DECK } from "./cards.js";
import { yakuName } from "./dialogs.js";
import { VALUE, studyKoi, studyPick, studyPlay } from "./koikoi-ai.js";
import { yakuOf } from "./koikoi-engine.js";

const ME = 0, SAKE = at("09-tane"), RAIN = at("11-hikari");
const SETS = [
  { id: "flowerViewing", cards: ["03-hikari", "09-tane"] },
  { id: "moonViewing", cards: ["08-hikari", "09-tane"] },
  { id: "boarDeer", cards: ["07-tane", "10-tane", "06-tane"] },
  { id: "poetry", cards: ["01-tanzaku", "02-tanzaku", "03-tanzaku"] },
  { id: "blues", cards: ["06-tanzaku", "09-tanzaku", "10-tanzaku"] },
].map(({ id, cards }) => ({ id, cards: cards.map(at) }));
const COUNTS = [
  { id: "threeBrights", goal: 3, weight: 72, fits: (c) => DECK[c].type === "hikari" && c !== RAIN },
  { id: "fiveTane", goal: 5, weight: 48, fits: (c) => DECK[c].type === "tane" },
  { id: "fiveRibbons", goal: 5, weight: 48, fits: (c) => DECK[c].type === "tanzaku" },
  { id: "tenKasu", goal: 10, weight: 46, fits: (c) => DECK[c].type === "kasu" || c === SAKE },
];

export const teach = {
  limits: () => ({ fine: .3, bad: 1 }),
  studyPlay, studyPick,
  decision: (s, ms) => studyKoi(s, ME, ms),
  yaku: yakuOf,
  // Wem es geregnet hat, dem nützt eine Schau nichts mehr
  open: (rules, id, taken) => !(rules.rain && id.endsWith("Viewing") && taken.some((c) => DECK[c].month === 10)),
  sets: (rules) => SETS.filter(({ id }) => rules.sake || !id.endsWith("Viewing")),
  counts: () => COUNTS,
  rivals: [1],
  nameOf: () => null, // „der Gegner“
  yakuName: (id) => yakuName("koikoi", id),
  value: VALUE, precious: 8,
};
