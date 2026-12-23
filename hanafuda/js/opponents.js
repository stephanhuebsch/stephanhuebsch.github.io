// Die Gegner. Die ersten drei sind nur verschieden stark und spielen in jedem Spiel mit; die Figuren haben eine eigene Art
// und gibt es nur bei Koi-Koi, wo man den Gegner vor jeder Partie wählt (js/opponent-picker.js).
//
// id: steht als level in der Partie, im Spielstand und in den Zählern played.<id> und won.<id>, darum nie ändern; Name und
// Beschreibung heißen level.<id> und level.<id>.note · card: Karte als Bild · factor: so viel mal mehr Münzen bringt ein Sieg ·
// games, slip, fog: wie gut er spielt, s. ai.js
// Nur Figuren, ausgewertet in koikoi-ai.js: koi: „immer“ oder „nie“ · eye(eigene, fremde): was ihm die gewonnenen Karten am
// Ende der Runde wert sind, zusätzlich zur Aussicht auf den Sieg (0 bis 1). Beides sind Zähler von Lichtern (lights) und
// begehrten Karten (wanted)
import { t } from "./i18n.js";

export const OPPONENTS = [
  { id: "leicht", card: "01-kasu-1", factor: 1, games: 0, slip: 1, fog: 12 },
  { id: "mittel", card: "01-tanzaku", factor: 2, games: 40, slip: .1, fog: 2 },
  { id: "stark", card: "01-hikari", factor: 5, games: 400, slip: 0, fog: 0 },
  { id: "isamu", card: "07-tane", factor: 1, games: 150, slip: .05, fog: 2, koi: "immer" },
  { id: "shizuka", card: "10-tane", factor: 2, games: 150, slip: .05, fog: 2, koi: "nie" },
  { id: "hikari", card: "08-hikari", factor: 2, games: 150, slip: .05, fog: 2, eye: (mine) => .3 * mine.lights },
  { id: "mamoru", card: "11-hikari", factor: 3, games: 150, slip: .05, fog: 2, eye: (_, theirs) => -.05 * theirs.wanted },
];
export const LEVELS = ["leicht", "mittel", "stark"]; // die Stärken, für Spiele ohne Figuren
export const CHARACTERS = OPPONENTS.map((o) => o.id).filter((id) => !LEVELS.includes(id));
// Textschlüssel: Figuren heißen am Tisch bei ihrem Namen, sonst gilt other
export const called = (id, other) => (CHARACTERS.includes(id) ? `level.${id}` : other);
// Ganzer Satz am Tisch, als [schlüssel, …werte]: named mit dem Namen der Figur, sonst plain
export const phrase = (id, plain, named) => (CHARACTERS.includes(id) ? [named, t(`level.${id}`)] : [plain]);
export const opponentOf = (id) => OPPONENTS.find((o) => o.id === id);
