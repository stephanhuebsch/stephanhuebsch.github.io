// Erfolge in Abschnitten: erst die, die in jedem Spiel zählen, dann die rund ums Spiel, dann je Spiel ein eigener Abschnitt.
// Alle ergeben sich allein aus dem gespeicherten Fortschritt. Ein neuer erscheint sofort als Einblendung (js/notice.js).
import { DECK, storyId } from "./cards.js";
import { icon } from "./designs.js";
import { localize, t } from "./i18n.js";
import { notify } from "./notice.js";
import { FIGURES, OPPONENTS } from "./opponents.js";
import { portrait } from "./portrait.js";
import { openSheet, setupSheet, stickyHeads } from "./sheet.js";
import * as store from "./store.js";

const played = () => {
  const ids = new Set(store.get("cards"));
  return DECK.filter((c) => ids.has(c.id));
};

const cards = (type) => played().filter((c) => c.type === type).length;
const wins = () => store.totals().won - store.get("winsBefore");
const marks = (list) => store.get("marks")[list] || [];
// Das Spiel meldet mit store.mark("koikoi", "sieg"), was geschafft ist, und mit store.mark("yaku", id) jede Kombination
// (Hachi-Hachi in der Liste hachihachiYaku)
const koikoi = (id) => () => Number(marks("koikoi").includes(id));
const hachihachi = (id) => () => Number(marks("hachihachi").includes(id));
const beaten = (ids) => ids.filter((id) => marks("beaten").includes(id)).length; // in irgendeinem Spiel besiegt
// Je Spiel ein Abschnitt mit allen Gegnern, jeder mit seinem Profilbild (foe) statt eines Symbols
const versus = (game) => ({ id: `${game}-gegner`, list: OPPONENTS.map(({ id: foe }) => ({ id: `${game}-${foe}`, foe, game, goal: 1, count: () => Number(marks(`beaten-${game}`).includes(foe)) })) });
// Gekauft, wie store.spend() es vermerkt: „art:id“. Zurückgesetztes zählt nicht mehr, auch wenn man es noch hat
const bought = (kind) => marks("bought").filter((item) => item.startsWith(`${kind}:`)).length;
const KINDS = ["design", "sleeve", "background", "accessory", "avatar", "icon"]; // wie offer() in js/designs.js
const STORIES = new Set(DECK.map(storyId)).size;
// Mit einem Mal geschafft; gemeldet wird es mit store.reach(id), wo es geschieht
const once = (id, icon) => ({ id, icon, goal: 1, count: () => Number(marks("done").includes(id)) });

export const SECTIONS = [
  { id: "alle", list: [
    { id: "sieg", icon: "trophy", goal: 1, count: wins },
    { id: "siege10", icon: "medal", goal: 10, count: wins },
    { id: "siege50", icon: "crown", goal: 50, count: wins },
    { id: "siege100", icon: "trophy", goal: 100, count: wins },
    { id: "siege250", icon: "crown", goal: 250, count: wins },
    { id: "tage", icon: "calendar-check", goal: 7, count: () => marks("days").length },
    { id: "tage30", icon: "calendar-days", goal: 30, count: () => marks("days").length },
    { id: "tage100", icon: "star", goal: 100, count: () => marks("days").length },
    { id: "wurf", icon: "wind", goal: 1, count: () => store.get("throws") },
    { id: "wurf50", icon: "feather", goal: 50, count: () => store.get("throws") },
    { id: "wurf250", icon: "own/hantel", goal: 250, count: () => store.get("throws") },
    once("stark", "own/hantel"),
    once("lauf", "own/lauf"),
    once("lang", "own/sanduhr"),
    once("hausregeln", "sliders-horizontal"),
    once("nacht", "moon"),
  ] },
  { id: "gegner", list: [
    { id: "g-figur", icon: "paw-print", goal: 1, count: () => beaten(FIGURES) },
    once("g-revanche", "rotate-ccw"),
    once("g-zehn", "trophy"),
    once("g-voegel", "bird"),
    { id: "g-figuren", icon: "medal", goal: FIGURES.length, count: () => beaten(FIGURES) },
    { id: "g-alle", icon: "crown", goal: OPPONENTS.length, count: () => beaten(OPPONENTS.map((o) => o.id)) },
  ] },
  { id: "karten", list: [
    { id: "saison", icon: "flower", goal: 1, count: () => marks("season").length },
    { id: "saison12", icon: "calendar-check", goal: 12, count: () => new Set(marks("season").map((id) => id.slice(0, 2))).size },
    { id: "lichter", icon: "sun", goal: 5, count: () => cards("hikari") },
    { id: "tane", icon: "bird", goal: 9, count: () => cards("tane") },
    { id: "schleifen", icon: "ribbon", goal: 10, count: () => cards("tanzaku") },
    { id: "jahr", icon: "calendar-days", goal: 12, count: () => new Set(played().map((c) => c.month)).size },
    { id: "deck", icon: "layers", goal: DECK.length, count: () => played().length },
  ] },
  { id: "lernen", list: [
    once("lernspiel", "book-open-text"),
    once("musterschueler", "own/hut"),
    once("quiz10", "circle-question-mark"),
    once("quiz48", "medal"),
  ] },
  { id: "galerie", list: [
    once("wiese", "own/karten"),
    once("offen", "images"),
    once("ruck", "own/ruck"),
    once("heben", "own/heben"),
    once("kehrseite", "own/umdrehen"),
    once("welle", "own/welle"),
    once("vergleich", "palette"),
    once("nah", "own/lupe"),
    once("hand", "own/tausch"),
    once("licht", "sun"),
    { id: "tierleben", icon: "paw-print", goal: 9, count: () => marks("alive").length },
    { id: "geschichte", icon: "book-open-text", goal: 5, count: () => marks("stories").length },
    { id: "geschichten", icon: "scroll-text", goal: STORIES, count: () => marks("stories").length },
  ] },
  { id: "rueckblick", list: [
    once("r-ansehen", "history"),
    once("r-stern", "own/stern"),
    once("r-urteil", "eye"),
    once("r-fehler", "own/lupe"),
    once("r-alle", "list-checks"),
    once("r-sauber", "medal"),
    once("r-anders", "skip-forward"),
  ] },
  { id: "tisch", list: [
    once("kies", "own/rechen"),
    once("matcha", "own/schale"),
    once("ramen", "own/nudeln"),
    once("asche", "flame"),
    { id: "zubehoer", icon: "own/tablett", goal: 5, count: () => marks("accessories").length },
  ] },
  { id: "sammlung", list: [
    { id: "kauf", icon: "own/tasche", goal: 1, count: () => marks("bought").length },
    { id: "kauf10", icon: "coins", goal: 10, count: () => marks("bought").length },
    { id: "kauf50", icon: "crown", goal: 50, count: () => marks("bought").length },
    { id: "k-designs3", icon: "palette", goal: 3, count: () => bought("design") },
    { id: "k-designs10", icon: "layers", goal: 10, count: () => bought("design") },
    { id: "k-designs20", icon: "trophy", goal: 20, count: () => bought("design") },
    { id: "k-huellen", icon: "shield", goal: 5, count: () => bought("sleeve") },
    { id: "k-hintergruende", icon: "images", goal: 5, count: () => bought("background") },
    { id: "k-zubehoer", icon: "own/schale", goal: 5, count: () => bought("accessory") },
    { id: "k-gesicht", icon: "paw-print", goal: 1, count: () => bought("avatar") },
    { id: "k-symbol", icon: "star", goal: 1, count: () => bought("icon") },
    { id: "k-quer", icon: "layout-grid", goal: KINDS.length, count: () => KINDS.filter(bought).length },
    once("muenzen1000", "coins"),
  ] },
  { id: "gestalten", list: [
    { id: "designs", icon: "palette", goal: 3, count: () => marks("designs").length },
    { id: "designs10", icon: "gallery-horizontal", goal: 10, count: () => marks("designs").length },
    { id: "orte", icon: "images", goal: 5, count: () => marks("grounds").length },
    once("duell", "own/karten"),
    once("stil", "own/hut"),
    once("deck-eigen", "own/stift"),
    once("sieg-eigen", "own/haus"),
    once("gold", "own/rahmen"),
    once("holo", "sparkles"),
    once("kintsugi", "own/riss"),
    { id: "veredelt10", icon: "own/rahmen", goal: 10, count: () => marks("finished").length },
  ] },
  { id: "koikoi", list: [
    { id: "kk-sieg", icon: "fish", goal: 1, count: koikoi("sieg") },
    { id: "kk-ruf", icon: "megaphone", goal: 1, count: koikoi("ruf") },
    { id: "kk-jagd", icon: "paw-print", goal: 1, count: koikoi("jagd") },
    { id: "kk-schau", icon: "moon", goal: 1, count: koikoi("schau") },
    { id: "kk-schleifen", icon: "scroll-text", goal: 1, count: koikoi("schleifen") },
    { id: "kk-lichter", icon: "sparkles", goal: 1, count: koikoi("lichter") },
    { id: "kk-punkte", icon: "flame", goal: 1, count: koikoi("punkte") },
    { id: "kk-nochmal", icon: "own/nochmal", goal: 1, count: koikoi("nochmal") },
    { id: "kk-sofort", icon: "own/wuerfel", goal: 1, count: koikoi("sofort") },
    { id: "kk-konter", icon: "wind", goal: 1, count: koikoi("konter") },
    { id: "kk-letzte", icon: "own/sanduhr", goal: 1, count: koikoi("letzte") },
    { id: "kk-tischlicht", icon: "sun", goal: 1, count: koikoi("tischlicht") },
    { id: "kk-dreifach", icon: "chart-column", goal: 1, count: koikoi("dreifach") },
    { id: "kk-regen", icon: "own/schirm", goal: 1, count: koikoi("regen") },
    { id: "kk-punkte50", icon: "coins", goal: 1, count: koikoi("punkte50") },
    { id: "kk-runden100", icon: "medal", goal: 1, count: koikoi("runden100") },
    { id: "kk-aufholen", icon: "rotate-ccw", goal: 1, count: koikoi("aufholen") },
    { id: "kk-weste", icon: "shield", goal: 1, count: koikoi("weste") },
    { id: "kk-alle", icon: "list-checks", goal: 12, count: () => marks("yaku").length },
  ] },
  versus("koikoi"),
  { id: "hachihachi", list: [
    { id: "hh-sieg", icon: "own/acht", goal: 1, count: hachihachi("sieg") },
    { id: "hh-acht", icon: "chart-column", goal: 1, count: hachihachi("acht") },
    { id: "hh-hand", icon: "gallery-horizontal", goal: 1, count: hachihachi("hand") },
    { id: "hh-weiter", icon: "arrow-right", goal: 1, count: hachihachi("weiter") },
    { id: "hh-haelfte", icon: "own/halb", goal: 1, count: hachihachi("haelfte") },
    { id: "hh-vierfach", icon: "layout-grid", goal: 1, count: hachihachi("vierfach") },
    { id: "hh-schleifen", icon: "ribbon", goal: 1, count: hachihachi("schleifen") },
    { id: "hh-lichter", icon: "sun", goal: 1, count: hachihachi("lichter") },
    { id: "hh-punkte", icon: "coins", goal: 1, count: hachihachi("punkte") },
    { id: "hh-siege10", icon: "medal", goal: 1, count: hachihachi("siege10") },
    { id: "hh-aufholen", icon: "rotate-ccw", goal: 1, count: hachihachi("aufholen") },
    { id: "hh-besonders", icon: "sparkles", goal: 1, count: hachihachi("besonders") },
    { id: "hh-alle", icon: "list-checks", goal: 10, count: () => marks("hachihachiYaku").length },
  ] },
  versus("hachihachi"),
];
for (const s of SECTIONS) {
  localize(s, "achievements");
  for (const a of s.list) {
    if (!a.foe) { localize(a, "achievement", ["name", "text"]); continue; }
    const say = (key) => ({ enumerable: true, get: () => t(key, t(`level.${a.foe}`), FIGURES.includes(a.foe), t(`game.${a.game}`)) });
    Object.defineProperties(a, { name: say("winOver"), text: say("winOverText") });
  }
}
export const ACHIEVEMENTS = SECTIONS.flatMap((s) => s.list);

// Symbol oder Profilbild
export const signOf = (a) => (a.foe ? portrait(a.foe) : icon(a.icon));

export const earned = () => ACHIEVEMENTS.filter((a) => a.count() >= a.goal);

// ---------- Sofort melden ----------
let known = new Set(); // was schon geschafft und gemeldet ist
let pending = 0;
// Alles bisher Geschaffte gilt als gemeldet, etwa weil es schon im Fenster am Ende der Partie steht
export function acknowledge() {
  clearTimeout(pending);
  pending = 0;
  known = new Set(earned().map((a) => a.id));
}
function announce() {
  const before = known;
  acknowledge();
  ACHIEVEMENTS.filter((a) => known.has(a.id) && !before.has(a.id)).forEach((a) => notify({ sign: signOf(a), name: a.name, open: () => showAchievement(a.id) }));
}
// Am Spieltisch zählt ein Zug schon, bevor die Karte angekommen ist: Die Meldung wartet das ab
const atTable = () => document.documentElement.dataset.view === "game" && !document.querySelector("dialog[open]");

const $ = (id) => document.getElementById(id);

function render() {
  $("achievements").replaceChildren(...SECTIONS.map((s) => {
    const section = document.createElement("section");
    const title = document.createElement("h3");
    const list = document.createElement("ul");
    title.append(s.name);
    section.append(title, list);
    const sum = document.createElement("span");
    sum.textContent = t("countOf", s.list.filter((a) => a.count() >= a.goal).length, s.list.length);
    title.append(" ", sum);
    list.append(...items(s.list));
    return section;
  }));
}

function items(list) {
  return list.map((a) => {
    const n = Math.min(a.count(), a.goal);
    const done = n >= a.goal;
    const li = document.createElement("li");
    li.className = "achievement";
    li.dataset.id = a.id;
    li.classList.toggle("done", done);
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.append(signOf(a));
    const name = document.createElement("strong");
    name.textContent = a.name;
    const text = document.createElement("p");
    text.textContent = a.text;
    const state = document.createElement("span");
    state.className = "state";
    if (done) state.append(icon("check"), t("done"));
    else if (a.goal > 1) {
      const bar = document.createElement("progress");
      bar.max = a.goal;
      bar.value = n;
      bar.setAttribute("aria-label", a.name);
      state.append(bar, t("countOf", n, a.goal));
    } else state.append(t("open"));
    li.append(badge, name, text, state);
    return li;
  });
}

// Öffnet die Erfolge an der Stelle von diesem und hebt ihn kurz hervor. Liegen schon Dialoge da, dann über ihnen
function showAchievement(id) {
  const dialog = $("achievementsDialog");
  render();
  if (!dialog.open) openSheet(dialog);
  const item = dialog.querySelector(`[data-id="${id}"]`);
  item.tabIndex = -1; // von hier aus geht es mit Tastatur und Vorlesen weiter
  item.focus({ preventScroll: true });
  item.scrollIntoView({ block: "center" });
  const gold = getComputedStyle(item).getPropertyValue("--gold");
  item.animate({ boxShadow: [`0 0 0 4px ${gold}`, `0 0 0 4px ${gold}`, "0 0 0 4px transparent"], offset: [0, .6, 1] }, { duration: 2600, easing: "ease-out" });
}

export function setupAchievements() {
  setupSheet($("achievementsDialog"), [$("achievementsBtn")], render);
  stickyHeads($("achievementsDialog").querySelector(".sheet-body"), "h3");
  acknowledge();
  addEventListener("progress", () => { pending ||= setTimeout(announce, atTable() ? 1000 : 250); });
  addEventListener("storage", acknowledge); // in einem anderen Fenster geschafft und dort gemeldet
}
