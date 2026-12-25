// Eine gespielte Partie ansehen (Adresse #partie/<id>): Schritt für Schritt am Spieltisch, mit einer Leiste zum Blättern.
// Der Lehrmeister wertet sie auf Wunsch aus, und dann gibt es drei Dinge zu tun:
//   ansehen: Bei jeder eigenen Entscheidung steht, was gespielt wurde und wie gut es war
//   üben: die Fehler der Reihe nach; er zeigt die Stellung, und der Mensch sucht selbst den besseren Zug
//   weiterspielen: ab jeder Stellung bis zum Ende der Runde, ohne dass es zählt
// Die Stellungen rechnet positions() in record.js aus, den Tisch bewegt show(), act(), quiz(), take() und play() in game-table.js.
import * as archive from "./archive.js";
import { matches } from "./capture.js";
import { ask, el } from "./dialogs.js";
import { icon } from "./designs.js";
import { startTable } from "./game-table.js";
import { t } from "./i18n.js";
import { positions } from "./record.js";
import { closeSheet } from "./sheet.js";
import * as store from "./store.js";
import { play as sound } from "./sound.js";
import { EDITION, GRADES, assess, because, consider, moveMinis } from "./teacher.js";

const ME = 0;
const { FINE, INEXACT, MISTAKE } = GRADES;
const SIGNS = { [FINE]: "✓", [INEXACT]: "?!", [MISTAKE]: "?" };
const $ = (id) => document.getElementById(id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const mistakesIn = (record) => record.review.flat().filter((mark) => mark?.grade === MISTAKE).length;
export const isReviewed = (record) => record.edition === EDITION && record.review.every(Boolean);

// options: { onStatus, onRoom } wie bei startTable(). Wirft, wenn sich die Partie nicht mehr nachspielen lässt
export function startReplay(root, game, record, options) {
  const rounds = positions(game, record);
  if (record.edition !== EDITION) Object.assign(record, { edition: EDITION, review: rounds.map(() => null) }); // noch gar nicht oder anders ausgewertet
  let k = 0, i = 0; // Runde und Stellung darin
  let mode = "look"; // look, learn (üben) oder trial (weiterspielen)
  let open = false; // Karten der Gegner offen
  let gone = false, turn = 0; // turn: Jeder Wechsel der Stellung macht ungültig, was noch auf eine Antwort wartet
  let working = null; // Fortschritt der Auswertung, 0 bis 1
  let lessons = [], at = 0; // die Fehler zum Üben, [runde, stelle], und bei welchem wir sind
  let solved = null; // beim Üben: der Schlüssel für das, was nach der Antwort dasteht
  const found = new Set(), peeked = new Set(); // für die Erfolge: Fehler, zu denen man selbst einen besseren Zug fand, und solche, deren Lösung man sah
  const table = startTable(root, game, { ...options, scene: rounds[0][0].s, onCard() {}, onRound() {}, onEnd: () => leaveTrial() });
  const { teach } = game;

  const here = () => rounds[k][i];
  const markAt = (r, n) => record.review[r]?.[n];
  const mine = (step) => step.move !== null && step.s.turn === ME;
  const lit = ({ s, move }) => (Array.isArray(move) ? [move[0]] : s.phase === "pick" && move !== null ? [move] : []);

  // ---------- Leiste ----------
  const bar = $("review");
  const button = (label, onClick, { className = "", symbol, hidden = false, pressed, disabled = false } = {}) => {
    const b = el("button", symbol ? "icon-btn" : `btn ${className}`, symbol ? icon(symbol) : label);
    b.type = "button";
    if (symbol) b.setAttribute("aria-label", b.title = label);
    if (pressed !== undefined) b.setAttribute("aria-pressed", String(pressed));
    Object.assign(b, { hidden, disabled });
    b.addEventListener("click", onClick);
    return b;
  };
  const draw = () => {
    const name = (b) => b.getAttribute("aria-label") || b.textContent, focus = bar.contains(document.activeElement) ? name(document.activeElement) : null;
    bar.replaceChildren(caption(), ...(mode === "look" ? [strip(), steps()] : []), actions());
    bar.dataset.mode = mode;
    if (focus !== null) [...bar.querySelectorAll("button")].find((b) => name(b) === focus)?.focus(); // derselbe Knopf, auch wenn andere dazukommen
  };

  const played = (label, s, move, className = "") => el("div", `review-move ${className}`, el("strong", "", label), moveMinis(s, move));
  function caption() {
    const box = el("div", "review-caption"), { s, move } = here(), mark = markAt(k, i);
    box.setAttribute("role", "status");
    if (mode === "trial") box.append(el("p", "", t("review.trial")));
    else if (mode === "learn") {
      box.append(el("p", "", el("strong", "", t("review.mistakeOf", at + 1, lessons.length)), " ", t(solved || (game.mayHalf?.(s) ? "review.findHalf" : "review.find"))), played(t("review.yours"), s, move));
    } else if (move === null) box.append(el("p", "", t("review.roundOver", s.result.winner === null ? null : game.name(s.result.winner, s), s.result.winner)));
    else {
      box.append(played(mine(here()) ? t("review.yours") : t("review.theirs", game.name(s.turn, s)), s, move));
      if (mark?.best !== undefined) {
        const why = button(t("review.why"), explainMark, { className: "small" });
        box.append(el("div", `review-move grade-${mark.grade}`, el("strong", "", t(mark.grade === MISTAKE ? "review.mistake" : "review.inexact")), moveMinis(s, mark.best)), why);
      } else if (mark) box.append(el("p", "grade-0", `${SIGNS[FINE]} ${t("review.good")}`));
    }
    return box;
  }

  // Die eigenen Entscheidungen der Runde, mit dem Urteil darüber
  function strip() {
    const list = el("div", "review-strip"), own = rounds[k].map((step, n) => [step, n]).filter(([step]) => mine(step));
    let number = 0;
    list.append(...own.map(([{ s }, n]) => {
      if (s.phase === "play") number++;
      const mark = markAt(k, n), judged = !!record.review[k];
      const b = el("button", `review-dot${mark ? ` grade-${mark.grade}` : ""}`, mark && mark.grade !== FINE ? SIGNS[mark.grade] : s.phase === "play" ? String(number) : "·");
      b.type = "button";
      b.setAttribute("aria-label", t("review.jump", number, judged && mark ? t(["review.good", "review.inexactShort", "review.mistakeShort"][mark.grade]) : ""));
      if (n === i) b.setAttribute("aria-current", "step");
      b.addEventListener("click", () => go(k, n));
      return b;
    }));
    return list;
  }

  const steps = () => el("div", "review-steps",
    button(t("review.roundBack"), () => (i > 0 ? go(k, 0) : go(Math.max(0, k - 1), 0)), { symbol: "skip-back", disabled: !k && !i }),
    button(t("review.back"), back, { symbol: "arrow-left", disabled: !k && !i }),
    button(t("review.next"), next, { symbol: "arrow-right", disabled: atEnd() }),
    button(t("review.roundNext"), () => (k + 1 < rounds.length ? go(k + 1, 0) : go(k, rounds[k].length - 1)), { symbol: "skip-forward", disabled: atEnd() }),
    button(t("review.openCards"), () => { open = !open; sound("umdrehen"); show(); }, { symbol: "eye", pressed: open }));

  function actions() {
    const box = el("div", "review-actions"), n = mistakesIn(record);
    if (mode === "trial") box.append(button(t("review.leaveTrial"), () => leaveTrial(), { className: "primary" }));
    else if (mode === "learn") {
      box.append(
        ...(solved ? [button(t(at + 1 < lessons.length ? "review.nextMistake" : "review.finish"), () => lesson(at + 1), { className: "primary" })]
          : [button(t("review.solution"), solution), button(t("review.skip"), () => lesson(at + 1))]),
        button(t("review.stopLearning"), () => endLearning()));
    } else {
      if (working !== null) box.append(el("p", "review-progress", t("review.working", Math.round(working * 100))));
      else if (!isReviewed(record)) box.append(button(t("review.analyse"), analyse, { className: "primary" }));
      else if (n) box.append(button(t("review.learn", n), () => learn(), { className: "primary" }));
      else box.append(el("p", "review-progress", t("review.noMistakes")));
      box.append(here().move !== null ? button(t("review.playHere"), trial) : button(t("review.result"), () => game.showRound({ ...here().s, trial: true })));
    }
    return box;
  }

  // ---------- Blättern ----------
  let moving = false; // ein Zug wird gerade vorgespielt
  const atEnd = () => k === rounds.length - 1 && i === rounds[k].length - 1;
  const closeAsk = () => { if ($("gameDialog").open) closeSheet($("gameDialog")); };
  function show(fresh = false) {
    turn++;
    moving = false;
    closeAsk();
    lay(fresh);
  }
  function lay(fresh) {
    table.show(here().s, { open, fresh, light: mode === "look" && (open || mine(here())) ? lit(here()) : [] });
    draw();
  }
  function go(round, n) {
    const fresh = round !== k || (n === 0 && i > 1);
    [k, i] = [round, n];
    show(fresh);
  }
  const back = () => {
    if (moving) show(); // zurück an den Anfang des Zugs, der gerade läuft
    else if (i) go(k, i - 1);
    else if (k) go(k - 1, rounds[k - 1].length - 1);
  };
  // Vorwärts wird der Zug vorgespielt; so lange steht in der Leiste noch, was er war. Wer währenddessen weiterdrückt, überspringt den Rest
  async function next() {
    if (moving) go(k, i + 1);
    if (atEnd()) return;
    if (here().move === null) return go(k + 1, 0);
    const { move } = here(), id = ++turn;
    moving = true;
    await table.act(move);
    if (gone || id !== turn) return;
    moving = false;
    i++;
    lay(); // ohne ein Fenster zu schließen, das inzwischen offen ist
  }

  function explainMark() {
    const { s, move } = here(), { grade, best, than } = markAt(k, i);
    ask({ title: t(grade === MISTAKE ? "review.mistakeTitle" : "review.inexactTitle"), body: because(teach, s, best, move, than, true), note: true, buttons: [{ label: t("quizNext"), className: "primary" }] });
  }

  // ---------- Auswerten ----------
  async function analyse() {
    try {
      await assessAll();
      if (gone) return;
      sound("erfolg");
      store.reach("r-urteil");
      if (!mistakesIn(record)) store.reach("r-sauber");
    } catch (e) { console.warn(e); } // dann steht der Knopf wieder da
    working = null;
    if (!gone && mode === "look") draw();
  }
  async function assessAll() {
    const todo = rounds.map((list, r) => [r, list]).filter(([r]) => !record.review[r]);
    const all = todo.reduce((n, [, list]) => n + list.filter(mine).length, 0);
    let done = 0;
    working = 0;
    draw();
    for (const [r, list] of todo) {
      const marks = [];
      for (const step of list.slice(0, -1)) {
        marks.push(mine(step) ? await assess(teach, step.s, step.move) : null);
        if (gone) return;
        if (!mine(step)) continue;
        working = ++done / all;
        const text = bar.querySelector(".review-progress");
        if (text && mode === "look") text.textContent = t("review.working", Math.round(working * 100));
      }
      record.review[r] = marks;
      save(); // Runde für Runde: Wer mittendrin geht, macht dort weiter
      if (gone) return;
      if (r === k && mode === "look") draw();
    }
  }
  // In der Liste könnte die Partie inzwischen gemerkt worden sein
  const save = async () => { const now = await archive.get(record.id); if (now) await archive.put({ ...record, fav: now.fav }); };

  // ---------- Üben ----------
  function learn() {
    lessons = record.review.flatMap((marks, r) => marks.flatMap((mark, n) => (mark?.grade === MISTAKE ? [[r, n]] : [])));
    lesson(0);
  }
  function lesson(n) {
    if (n >= lessons.length) return endLearning(true);
    mode = "learn";
    at = n;
    solved = null;
    open = false;
    go(...lessons[at]);
    question();
  }
  function endLearning(done = false) {
    mode = "look";
    if (done) sound("erfolg");
    show();
  }
  async function question() {
    const { s, move } = here(), mark = markAt(k, i), id = turn;
    const thinking = consider(teach, s);
    const stale = () => gone || id !== turn;
    for (;;) {
      const tried = s.phase === "decide" ? await game.ask(s) : await table.quiz();
      if (stale()) return;
      const given = normal(s, tried);
      let right = same(given, mark.best), than = mark.than, grade = FINE;
      if (!right && !same(given, normal(s, move))) {
        const verdict = await thinking;
        if (stale()) return;
        grade = verdict.grade(given);
        right = grade !== MISTAKE;
        if (right) than = verdict.compare(given, move);
      }
      if (right) {
        sound("rundegewonnen");
        solved = "review.solved";
        if (!peeked.has(at)) {
          found.add(at);
          store.reach("r-fehler");
          if (lessons.length >= 3 && found.size === lessons.length) store.reach("r-alle");
        }
        draw();
        if (held(given).length) await table.take(tried);
        else table.show(s);
        if (stale()) return;
        const best = same(given, mark.best);
        await ask({ title: t(best ? "review.right" : grade === FINE ? "review.rightToo" : "review.almost"), body: because(teach, s, given, move, than), note: true, buttons: [{ label: t("quizNext"), className: "primary" }] });
        return;
      }
      const again = await ask({
        title: t(same(given, normal(s, move)) ? "review.sameAgain" : "review.wrong"), body: [el("p", "", t("review.wrongText"))], note: true, sound: "gehtnicht",
        buttons: [{ label: t("review.tryAgain"), value: true, className: "primary" }, { label: t("review.solution"), value: false }],
      });
      if (stale()) return;
      if (!again) return solution();
    }
  }
  // Bei nur einer passenden Karte steht sie einmal dabei und einmal nicht
  const normal = (s, move) => (Array.isArray(move) && matches(s.field, move[0]).length !== 2 ? [move[0]] : move);
  const held = (move) => [move].flat().filter((c) => typeof c === "number"); // Karten eines Zugs
  function solution() {
    const { s, move } = here(), { best, than } = markAt(k, i);
    solved = "review.solutionTitle";
    peeked.add(at);
    turn++;
    closeAsk();
    table.show(s, { light: held(best) });
    draw();
    ask({ title: t("review.solutionTitle"), body: because(teach, s, best, move, than, true), note: true, buttons: [{ label: t("quizNext"), className: "primary" }] });
  }

  // ---------- Von hier weiterspielen ----------
  function trial() {
    mode = "trial";
    store.reach("r-anders");
    show();
    table.play();
  }
  function leaveTrial() {
    if (gone || mode !== "trial") return;
    mode = "look";
    show(true);
  }

  // ---------- Tastatur ----------
  const keys = new AbortController();
  addEventListener("keydown", (e) => {
    if (mode !== "look" || document.querySelector("dialog[open]") || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") next();
    else if (e.key === "ArrowLeft") back();
  }, { signal: keys.signal });

  bar.hidden = false;
  store.reach("r-ansehen");
  show(true);
  return {
    ...table,
    boxes: () => [...table.boxes(), bar.getBoundingClientRect()],
    rename() { table.rename(); draw(); },
    redraw() { table.redraw(); draw(); },
    destroy() {
      gone = true;
      keys.abort();
      bar.hidden = true;
      bar.replaceChildren();
      table.destroy();
    },
  };
}

