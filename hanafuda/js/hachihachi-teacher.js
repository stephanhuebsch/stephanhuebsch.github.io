// Was der Lehrmeister (teacher.js) über Hachi-Hachi weiß.
import { DECK } from "./cards.js";
import { yakuName } from "./dialogs.js";
import { VALUE, halfNow, studyOn, studyPick, studyPlay } from "./hachihachi-ai.js";
import { nameOf } from "./hachihachi-dialogs.js";
import { SETS, cardPoints, yakuOf } from "./hachihachi-engine.js";

const ME = 0, WILLOW = 10;
const COUNTS = [{ id: "sevenRibbons", goal: 7, weight: 66, fits: (c) => DECK[c].type === "tanzaku" && DECK[c].month !== WILLOW }];

export const teach = {
  // Eine Runde bringt hier viel mehr Punkte als bei Koi-Koi, mit den klassischen Werten noch einmal doppelt so viele
  limits: ({ rules }) => (rules.values === "kan" ? { fine: 4, bad: 10 } : { fine: 2, bad: 5 }),
  studyPlay, studyPick,
  decision: (s, ms) => studyOn(s, ME, ms),
  half: (s) => halfNow(s, ME),
  factor: (s) => s.factor,
  yaku: yakuOf,
  sets: (rules) => Object.entries(SETS).filter(([id]) => rules.boarDeer || id !== "boarDeer").map(([id, cards]) => ({ id, cards })),
  counts: () => COUNTS,
  rivals: [1, 2],
  nameOf: (who) => nameOf(who),
  yakuName: (id) => yakuName("hachihachi", id),
  value: VALUE, precious: 7,
  worth: cardPoints,
};
