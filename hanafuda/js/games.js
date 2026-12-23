// Die Spiele der App; Startseite, Einstellungen und Spielregeln zeigen sie in dieser Reihenfolge.
// hash: Adresse der Ansicht · rules: s. game-rules.js · opponents: wie viele Gegner mitspielen ·
// choose: Den Gegner wählt man vor jeder Partie (opponent-picker.js), sonst steht seine Stärke in den Einstellungen ·
// values: Punktwerte für die Spielregeln, soweit sie von den Einstellungen abhängen. Den Ablauf am Tisch beschreiben
// game-koikoi.js und game-hachihachi.js
import { t } from "./i18n.js";
import { VALUES, hachihachi } from "./hachihachi-rules.js";
import { koikoi } from "./koikoi-rules.js";

export const GAMES = [
  { id: "koikoi", get name() { return t("game.koikoi"); }, hash: "#koi-koi", rules: koikoi, opponents: 1, choose: true },
  { id: "hachihachi", get name() { return t("game.hachihachi"); }, hash: "#hachi-hachi", rules: hachihachi, opponents: 2, values: (rules) => VALUES[rules.values] },
];
