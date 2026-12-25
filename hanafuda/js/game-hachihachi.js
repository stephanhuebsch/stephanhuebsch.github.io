// Hachi-Hachi für den Spieltisch (game-table.js): zu dritt, mit Kombinationen auf der Hand, Feldfaktor und der Wahl,
// nach einer neuen Kombination aufzuhören oder weiterzuspielen.
import { t } from "./i18n.js";
import { chooseGiveUp, chooseOn, choosePick, choosePlay } from "./hachihachi-ai.js";
import { askGiveUp, askOn, askResume, isNamed, minus, nameOf, showCombos, showHands, showRound } from "./hachihachi-dialogs.js";
import { HAND, PAR, begin, canGiveUp, decide, draw, giveUp, newMatch, nextRound, pick, play, valid, yakuOf } from "./hachihachi-engine.js";
import { measure } from "./hachihachi-layout.js";
import { hachihachi } from "./hachihachi-rules.js";
import { teach } from "./hachihachi-teacher.js";
import { note } from "./record.js";
import * as store from "./store.js";

const ME = 0;
// Hier geht es um viel mehr Punkte als bei Koi-Koi; so bringt ein Sieg etwa gleich viele Münzen
const call = (who, s) => [t("playOn"), t(who === ME ? "youCall" : "callsOn", nameOf(who, s))]; // Ausruf beim Weiterspielen
const PER_COIN = { nintendo: 3, kan: 6 };

export default {
  id: "hachihachi",
  players: 3,
  moves: HAND,
  rules: { play, draw, pick, begin, decide, giveUp, nextRound },
  measure, teach, valid, showRound, askResume, countRound,
  create: (lesson, dealer) => Object.assign(newMatch(hachihachi.rules(), hachihachi.rounds(), dealer), { foes: lesson ? ["leicht", "leicht"] : hachihachi.foes() }),
  // Reihum vier Karten für jeden und drei für den Tisch, dann noch einmal drei
  dealing: (s) => [[0, 4], [4, 7]].flatMap(([from, to], k) => [...[1, 2, 3].flatMap((i) => s.hands[(s.dealer + i) % 3].slice(from, to)), ...s.field.slice(k * 3, k * 3 + 3)]),
  ai: { play: choosePlay, pick: choosePick },
  name: nameOf,
  portrait: (who, s) => (isNamed(who, s) ? s.foes[who - 1] : null),
  turn: (who, s) => (who === ME ? ["yourTurn"] : ["turnOf", nameOf(who, s)]),
  starts: (who, s) => (who === ME ? ["youStart"] : ["startsNow", nameOf(who, s)]),
  round: (s) => (s.lesson ? t("lesson") : t("roundOf", s.round, s.rounds)) + (s.factor > 1 ? ` · ${t("factorShort", s.factor)}` : ""),
  badge: (s, who, acting) => (!s.goneOn[who] ? "" : t(acting && canGiveUp(s) ? "badgeHalf" : "badgeOn")),
  // Hat man weitergespielt, führt die eigene Tafel vor dem Zug zum vorzeitigen Ende
  async plate(s, who, taken, acting, lesson) {
    if (who !== ME || !acting || !canGiveUp(s)) { showCombos(s, taken); return false; }
    if (!await askGiveUp(s) || (lesson && !await lesson.giveUp(s))) return false;
    note(s, "half");
    giveUp(s);
    return true;
  },
  async before(s, { keep, levelOf, gone }) {
    if (!await chooseGiveUp(s, s.turn, levelOf(s.turn)) || gone()) return false;
    note(s, "half");
    giveUp(s);
    keep();
    return true;
  },
  ask: (s) => askOn(s, yakuOf(s.taken[ME], s.rules)),
  call,
  mayHalf: canGiveUp,
  askHalf: askGiveUp,
  phases: {
    async hands(s, { pause, keep, shout, refreshTurn, gone, sound }) {
      refreshTurn(["handsStatus"]);
      await pause(200);
      if (s.factor > 1) await shout(`× ${s.factor}`, t("factorShout", s.factor));
      if (s.handYaku.some((list) => list.length)) {
        sound("kombination");
        await showHands(s);
      }
      if (gone()) return;
      begin(s);
      keep();
    },
    async decide(s, { pause, settle, keep, shout, refreshTurn, levelOf, sound, gone, consult }) {
      const who = s.turn, mine = who === ME;
      refreshTurn(mine ? null : ["turnOf", nameOf(who, s)]);
      sound("kombination");
      await pause(250);
      const on = mine ? await consult(() => askOn(s, yakuOf(s.taken[ME], s.rules))) : await settle(700, chooseOn(s, who, levelOf(who)));
      if (gone()) return;
      note(s, on);
      decide(s, on);
      keep();
      if (on) await shout(...call(who, s), who);
    },
  },
  outcome: ({ result }) => (result.winner === ME ? "won" : "lost"),
  coins: (s) => Math.max(0, Math.ceil(s.scores[ME] / PER_COIN[s.rules.values])),
  finalText: (s) => t("finalScoreThree", ...s.scores.map(minus), nameOf(1, s), nameOf(2, s)),
  markWin({ scores, result }) {
    if (store.gameStats("hachihachi").won >= 10) store.mark("hachihachi", "siege10");
    const before = scores.map((n, who) => n - result.delta[who]);
    if (before[ME] < Math.max(...before)) store.mark("hachihachi", "aufholen");
  },
};

// Statistik und Erfolge einer beendeten Runde
function countRound(s) {
  const { result } = s, won = result.winner === ME, { kind, voided } = result;
  const count = (name) => store.count("hachihachi", name), mark = (name) => store.mark("hachihachi", name);
  const scored = (id) => { count(`yaku.${id}`); store.mark("hachihachiYaku", id); };
  count("rounds");
  if (won) count("roundsWon");
  if (result.points[ME] > PAR) { count("over88"); if (kind === "cards") mark("acht"); }
  store.best("hachihachi", "top", result.delta[ME]);
  if (result.delta[ME] >= 200) mark("punkte");
  if (won && s.factor === 4) mark("vierfach");
  if (!voided && s.handYaku[ME].length) {
    s.handYaku[ME].forEach((y) => scored(y.id));
    mark("hand");
  }
  if (s.goneOn[ME]) count("goneOn");
  if (kind === "half" && won && s.hands[ME].length) mark("haelfte"); // vorzeitig, nicht erst mit der letzten Karte
  // Eigene Kombinationen, die bezahlt wurden: zum Schluss alle, nach dem Weiterspielen ohne neue die Hälfte
  if ((kind === "yaku" && won) || (kind === "half" && s.goneOn[ME] && (won || !s.hands.some((hand) => hand.length)))) {
    const ids = yakuOf(s.taken[ME], s.rules).map((y) => y.id);
    ids.forEach(scored);
    if (ids.includes("sevenRibbons")) mark("schleifen");
    if (ids.includes("fourBrights") || ids.includes("fiveBrights")) mark("lichter");
    if (kind === "yaku" && s.goneOn[ME]) { count("goneOnWon"); mark("weiter"); }
  }
  if (kind === "special" && won) {
    scored(result.yaku[0].id);
    mark("besonders");
  }
}
