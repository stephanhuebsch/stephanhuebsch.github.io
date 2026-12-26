// Die Gegner, für alle Spiele dieselben; gewählt werden sie vor jeder Partie (js/opponent-picker.js). Die ersten drei sind nur
// verschieden stark, die Figuren stammen von den Karten und haben eine eigene Art.
//
// id: steht in der Partie und in den Einstellungen des Spiels (foes, je Gegner eine) und in den Zählern played.<id> und
// won.<id>, darum nie ändern. Texte: level.<id>, level.<id>.note und bei Figuren say.<id> (was sie am Ende einer Partie sagen) ·
// factor: so viel mal mehr Münzen bringt ein Sieg · games, slip, fog: wie gut er spielt, s. ai.js ·
// up: So viel höher sitzt der Kopf im großen Bild der Gegnerwahl, in Radien, damit ihn der Text darunter nicht verdeckt ·
// face: Profilbild (js/portrait.js): [karte, x, y, radius, grundton], ein Kreis im Kartenbild von „Klassisch“. Die Stärken sind Blumen,
// je stärker, desto üppiger: Kirschblüte, Chrysantheme, Pfingstrose; die Figuren sind Tiere und Personen. Ändert sich hier etwas an
// face oder up, zeichnet tools/profilbilder/ die Bilder neu
//
// Eigene Art, ausgewertet in ai.js, koikoi-ai.js und hachihachi-ai.js:
// on: spielt nach einer Kombination weiter („Koi-Koi“): "immer", "nie" oder "vorn" (immer, wenn er führt) ·
// behind: was sich ändert, wenn er zurückliegt · wants, denies: was ihm Karten am Ende der Runde wert sind, zusätzlich zur
// Aussicht auf den Sieg (0 bis 1): eigene je Sorte und begehrte in fremder Hand
const FIGURE = { games: 150, slip: .05, fog: 2 };
export const OPPONENTS = [
  { id: "leicht", face: ["03-kasu-1", 408, 600, 175, "#f9dbe4"], factor: 1, games: 0, slip: 1, fog: 12 },
  { id: "mittel", face: ["09-kasu-2", 568, 904, 270, "#e6e0c8"], factor: 2, games: 40, slip: .1, fog: 2 },
  { id: "stark", face: ["06-kasu-2", 472, 1032, 350, "#d5e3cf"], factor: 5, games: 400, slip: 0, fog: 0 },
  { id: "wildschwein", face: ["07-tane", 312, 960, 260, "#ffd9b0"], factor: 1, ...FIGURE, on: "immer" },
  { id: "reh", face: ["10-tane", 300, 600, 215, "#f7d9c4"], factor: 2, ...FIGURE, on: "nie" },
  { id: "buschsaenger", face: ["02-tane", 310, 580, 210, "#f8d3dc"], factor: 2, ...FIGURE, on: "vorn" },
  { id: "kranich", face: ["01-hikari", 262, 430, 195, "#cfe3d2"], up: .4, factor: 2, ...FIGURE, wants: { lights: .3 } },
  { id: "dichter", face: ["11-hikari", 510, 672, 135, "#cfe6ef"], up: .3, factor: 2, ...FIGURE, wants: { ribbons: .12 } },
  { id: "schwalbe", face: ["11-tane", 275, 735, 175, "#d5e6c3"], factor: 2, ...FIGURE, wants: { tane: .15 } },
  { id: "wildgans", face: ["08-tane", 640, 585, 215, "#d9dde6"], factor: 1, ...FIGURE, wants: { kasu: .08 } },
  { id: "kuckuck", face: ["04-tane", 300, 650, 230, "#dcd3ef"], factor: 3, ...FIGURE, denies: .05 },
  { id: "phoenix", face: ["12-hikari", 300, 440, 240, "#ffffff"], factor: 3, games: 40, slip: .15, fog: 2, behind: { games: 400, slip: 0 } },
];
export const LEVELS = ["leicht", "mittel", "stark"];
export const FIGURES = OPPONENTS.map((o) => o.id).filter((id) => !LEVELS.includes(id));
export const opponentOf = (id) => OPPONENTS.find((o) => o.id === id);
// Münzen: gegen mehrere der Schnitt
export const factorOf = (foes) => foes.reduce((n, id) => n + opponentOf(id).factor, 0) / foes.length;

// Bis Version 152 stand statt foes nur level da, eine Stärke für alle. Liefert null, wenn etwas nicht stimmt
export function foesIn(saved, count) {
  const foes = saved?.foes || (saved?.level ? Array(count).fill(saved.level) : null);
  return Array.isArray(foes) && foes.length === count && foes.every(opponentOf) ? foes : null;
}
