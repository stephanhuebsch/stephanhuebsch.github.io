// Koi-Koi für den Spieltisch (game-table.js): gegen einen Gegner, mit der Frage „Koi-Koi oder aufhören“.
import { play } from "./capture.js";
import { t } from "./i18n.js";
import { chooseKoi, choosePick, choosePlay, view } from "./koikoi-ai.js";
import { askKoi, askResume, nameOf, phrase, showCombos, showRound } from "./koikoi-dialogs.js";
import { HAND, decide, draw, newMatch, nextRound, pick, valid } from "./koikoi-engine.js";
import { measure } from "./koikoi-layout.js";
import { note } from "./record.js";
import { koikoi } from "./koikoi-rules.js";
import { teach } from "./koikoi-teacher.js";
import * as store from "./store.js";

const ME = 0;
const call = (who, s) => [`${t("koi")}!`, t(...(who === ME ? ["youCall"] : phrase(s, "theyCall", "callsOn")))]; // Ausruf beim Weiterspielen

export default {
  id: "koikoi",
  players: 2,
  moves: HAND,
  rules: { play, draw, pick, decide, nextRound },
  measure, teach, valid, showRound, askResume, countRound,
  create: (lesson, dealer) => Object.assign(newMatch(koikoi.rules(), koikoi.rounds(), dealer), { foes: lesson ? ["leicht"] : koikoi.foes() }),
  // In Vierern: der andere, der Tisch, der Geber
  dealing: (s) => [0, 4].flatMap((k) => [...s.hands[1 - s.dealer].slice(k, k + 4), ...s.field.slice(k, k + 4), ...s.hands[s.dealer].slice(k, k + 4)]),
  ai: {
    play: (s, who, level) => choosePlay(view(s, who), level),
    pick: (s, who, level) => choosePick(view(s, who), level),
  },
  name: (who, s) => (who === ME ? t("you") : nameOf(s)),
  portrait: (who, s) => (who === ME ? null : s.foes[0]),
  turn: (who, s) => (who === ME ? ["yourTurn"] : phrase(s, "theirTurn", "turnOf")),
  starts: (who, s) => (who === ME ? ["youStart"] : phrase(s, "theyStart", "startsNow")),
  round: (s) => (s.lesson ? t("lesson") : t("roundOf", s.round, s.rounds)) + (s.base > 1 ? ` · ${t("factorShort", s.base)}` : ""),
  badge: (s, who) => (s.koi[who] ? "Koi" : ""),
  plate: (s, who, taken) => showCombos(s, taken),
  ask: askKoi,
  call,
  phases: {
    async decide(s, { pause, settle, keep, shout, refreshTurn, levelOf, sound, gone, consult }) {
      const mine = s.turn === ME;
      refreshTurn(mine ? null : phrase(s, "theirTurn", "turnOf"));
      sound("kombination");
      await pause(250);
      const koi = mine ? await consult(() => askKoi(s)) : await settle(700, chooseKoi(view(s, s.turn), levelOf(s.turn)));
      if (gone()) return;
      note(s, koi);
      decide(s, koi);
      keep();
      if (koi) await shout(...call(mine ? ME : 1, s), mine ? ME : 1);
    },
  },
  outcome: ({ result }) => (result.draw ? null : result.winner === ME ? "won" : "lost"),
  // Für das Endergebnis: jeder Punkt eine Münze, bei einem Sieg mal factor des Gegners (opponents.js)
  coins: (s) => s.scores[ME],
  finalText: ({ scores: [mine, theirs] }) => t("finalScore", mine, theirs),
  markWin({ scores: [mine, theirs], result }) {
    if (!theirs) store.mark("koikoi", "weste");
    if (result.winner === ME && mine - result.total < theirs) store.mark("koikoi", "aufholen");
  },
};

// Statistik und Erfolge einer beendeten Runde. Gezählt werden nur Kombinationen, die auch Punkte gebracht haben
function countRound({ result, koi, hands, rules, base }) {
  store.count("koikoi", "rounds");
  if (koi[ME]) store.count("koikoi", "koi", koi[ME]);
  if (result.winner !== ME || result.draw) return;
  store.count("koikoi", "roundsWon");
  store.best("koikoi", "top", result.total);
  if (result.total >= 20) store.mark("koikoi", "punkte");
  if (koi[ME]) {
    store.count("koikoi", "koiWon");
    store.mark("koikoi", "ruf");
  }
  if (koi[1]) store.mark("koikoi", "konter");
  if (!hands[ME].length) store.mark("koikoi", "letzte");
  if (base > 1 && !result.instant) store.mark("koikoi", "tischlicht");
  if (result.raise >= 3) store.mark("koikoi", "dreifach");
  if (result.total >= 50) store.mark("koikoi", "punkte50");
  if (store.gameStats("koikoi").roundsWon >= 100) store.mark("koikoi", "runden100");
  if (koi[ME] >= 2) store.mark("koikoi", "nochmal");
  if (result.instant) store.mark("koikoi", "sofort");
  const ids = result.yaku.map((y) => y.id);
  for (const id of ids) store.count("koikoi", `yaku.${id}`);
  // Zusammen sind sie eine eigene Kombination, für die Erfolge aber auch jede für sich
  const all = new Set(ids.includes("poetryBlue") ? [...ids.filter((id) => id !== "poetryBlue"), "poetry", "blues"] : ids);
  all.forEach((id) => store.mark("yaku", id));
  if (all.has("boarDeer")) store.mark("koikoi", "jagd");
  if (all.has("flowerViewing") && all.has("moonViewing")) store.mark("koikoi", "schau");
  if (rules.sake && rules.rain && (all.has("flowerViewing") || all.has("moonViewing"))) store.mark("koikoi", "regen");
  if (all.has("poetry") && all.has("blues")) store.mark("koikoi", "schleifen");
  if (all.has("fiveBrights")) store.mark("koikoi", "lichter");
}
