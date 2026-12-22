// Die Spiele der App; Startseite, Einstellungen und Spielregeln zeigen sie in dieser Reihenfolge.
// hash: Adresse der Ansicht · rules: s. game-rules.js · opponents: wie viele Gegner mitspielen ·
// values: Punktwerte für die Spielregeln, soweit sie von den Einstellungen abhängen. Den Ablauf am Tisch beschreiben
// game-koikoi.js und game-hachihachi.js
import { VALUES, hachihachi } from "./hachihachi-rules.js";
import { koikoi } from "./koikoi-rules.js";

export const GAMES = [
  { id: "koikoi", name: "Koi-Koi", hash: "#koi-koi", rules: koikoi, opponents: 1 },
  { id: "hachihachi", name: "Hachi-Hachi", hash: "#hachi-hachi", rules: hachihachi, opponents: 2, values: (rules) => VALUES[rules.values] },
];
