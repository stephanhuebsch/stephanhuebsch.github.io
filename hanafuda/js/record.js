// Aufzeichnung einer Partie: Die Regeln würfeln nur beim Austeilen und beim Geber. Darum genügen je Runde der Stand nach dem
// Austeilen und die Entscheidungen; alles dazwischen rechnen die Regeln beim Ansehen wieder aus (positions()).
//
// Solange die Partie läuft, liegt sie als log im gespeicherten Stand: { v, at, rounds: [{ start, moves }] }. Partien von vor
// Version 171 haben keins und werden nicht aufgehoben. Danach kommt sie ins Archiv (archive.js):
//   { v, id, game, kind: "ai" (gegen die KI) oder "human", at: Ende der Partie, foes, rules, rounds, scores, fav, played: [{ start, moves }], review, edition }
// moves: je nach Phase, in der sie fielen: play → [karte, getroffene] oder "half" (mit der Hälfte aufhören) · pick → genommene ·
//   decide → true für weiter
// review: was der Lehrmeister zu den eigenen Entscheidungen sagt, je Runde eine Liste mit so vielen Einträgen wie moves oder null,
//   solange sie nicht ausgewertet ist; s. judge() in teacher.js; edition: mit welcher Fassung ausgewertet
const ME = 0;
const V = 1; // Fassung des Formats. Ändern sich die Regeln so, dass alte Züge anderes bewirken, hochzählen und hier unterscheiden
const SHARED = ["log", "rules", "rounds", "round", "foes", "counted", "level"]; // steht schon in der Aufzeichnung selbst

const logRound = (s) => s.log.rounds.push({ start: structuredClone(Object.fromEntries(Object.entries(s).filter(([key]) => !SHARED.includes(key)))), moves: [] });
export function startLog(s) {
  s.log = { v: V, at: Date.now(), rounds: [] };
  logRound(s);
}
export const nextLog = (s) => { if (s.log) logRound(s); };
// Vor jeder Entscheidung, die gilt
export const note = (s, move) => s.log?.rounds.at(-1).moves.push(move);

// Die fertige Partie fürs Archiv; null, wenn sie nicht von Anfang an aufgezeichnet ist
export function recordOf(game, s) {
  const { log } = s;
  if (log?.rounds.length !== s.rounds) return null;
  return {
    v: log.v, id: `${log.at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, game, kind: "ai", at: Date.now(), foes: [...s.foes],
    rules: { ...s.rules }, rounds: s.rounds, scores: [...s.scores], fav: false, played: log.rounds, review: log.rounds.map(() => null),
  };
}

// 1: gewonnen, 0: unentschieden, −1: verloren
export const resultOf = ({ scores }) => Math.sign(scores[ME] - Math.max(...scores.slice(1)));

// Wendet eine Entscheidung an, ohne aufgedeckte Karten vom Stapel
export function decideBy(game, s, move) {
  const { rules } = game;
  if (move === "half") rules.giveUp(s);
  else if (s.phase === "play") rules.play(s, move[0], move[1] ?? null);
  else if (s.phase === "pick") rules.pick(s, move);
  else rules.decide(s, move);
}

// Alle Stellungen, in denen jemand zu entscheiden hatte, und das Ende jeder Runde: je Runde [{ s, move }], am Ende ohne move
export function positions(game, record) {
  return record.played.map(({ start, moves }, k) => {
    const s = { ...structuredClone(start), rules: record.rules, rounds: record.rounds, round: k + 1, foes: record.foes };
    if (s.phase === "hands") game.rules.begin(s);
    const list = moves.map((move) => {
      const before = structuredClone(s);
      decideBy(game, s, move);
      while (s.phase === "draw") game.rules.draw(s);
      return { s: before, move };
    });
    if (s.phase !== "roundEnd") throw new Error("Aufzeichnung unvollständig");
    return [...list, { s, move: null }];
  });
}
