// Die Spiele der App; Einstellungen und Spielregeln zum Lesen zeigen sie in dieser Reihenfolge.
// rules: s. game-rules.js · opponents: wie viele Gegner mitspielen · ready: lässt sich schon spielen ·
// values: Punktwerte für die Spielregeln, soweit sie von den Einstellungen abhängen
import { VALUES, hachihachi } from "./hachihachi-rules.js";
import { koikoi } from "./koikoi-rules.js";

export const GAMES = [
  { id: "koikoi", name: "Koi-Koi", rules: koikoi, opponents: 1, ready: true },
  { id: "hachihachi", name: "Hachi-Hachi", rules: hachihachi, opponents: 2, ready: false, values: (rules) => VALUES[rules.values] },
];
