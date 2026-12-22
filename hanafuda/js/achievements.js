// Erfolge in Abschnitten: erst die, die in jedem Spiel zählen, dann je Spiel ein eigener Abschnitt.
// Alle ergeben sich allein aus dem gespeicherten Fortschritt.
import { DECK } from "./cards.js";
import { icon } from "./designs.js";
import { localize, t } from "./i18n.js";
import { setupSheet } from "./sheet.js";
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

export const SECTIONS = [
  { id: "alle", list: [
    { id: "sieg", icon: "trophy", goal: 1, count: wins },
    { id: "siege10", icon: "medal", goal: 10, count: wins },
    { id: "siege50", icon: "crown", goal: 50, count: wins },
    { id: "tage", icon: "calendar-check", goal: 7, count: () => marks("days").length },
    { id: "designs", icon: "palette", goal: 3, count: () => marks("designs").length },
    { id: "wurf", icon: "wind", goal: 1, count: () => store.get("throws") },
    { id: "wurf50", icon: "feather", goal: 50, count: () => store.get("throws") },
  ] },
  { id: "karten", list: [
    { id: "saison", icon: "flower", goal: 1, count: () => marks("season").length },
    { id: "lichter", icon: "sun", goal: 5, count: () => cards("hikari") },
    { id: "tane", icon: "bird", goal: 9, count: () => cards("tane") },
    { id: "schleifen", icon: "ribbon", goal: 10, count: () => cards("tanzaku") },
    { id: "jahr", icon: "calendar-days", goal: 12, count: () => new Set(played().map((c) => c.month)).size },
    { id: "deck", icon: "layers", goal: DECK.length, count: () => played().length },
  ] },
  { id: "koikoi", list: [
    { id: "kk-sieg", icon: "fish", goal: 1, count: koikoi("sieg") },
    { id: "kk-ruf", icon: "megaphone", goal: 1, count: koikoi("ruf") },
    { id: "kk-jagd", icon: "paw-print", goal: 1, count: koikoi("jagd") },
    { id: "kk-schau", icon: "moon", goal: 1, count: koikoi("schau") },
    { id: "kk-schleifen", icon: "scroll-text", goal: 1, count: koikoi("schleifen") },
    { id: "kk-lichter", icon: "sparkles", goal: 1, count: koikoi("lichter") },
    { id: "kk-punkte", icon: "flame", goal: 1, count: koikoi("punkte") },
    { id: "kk-weste", icon: "shield", goal: 1, count: koikoi("weste") },
    { id: "kk-alle", icon: "list-checks", goal: 12, count: () => marks("yaku").length },
  ] },
  { id: "hachihachi", list: [
    { id: "hh-sieg", icon: "own/acht", goal: 1, count: hachihachi("sieg") },
    { id: "hh-acht", icon: "chart-column", goal: 1, count: hachihachi("acht") },
    { id: "hh-hand", icon: "gallery-horizontal", goal: 1, count: hachihachi("hand") },
    { id: "hh-weiter", icon: "arrow-right", goal: 1, count: hachihachi("weiter") },
    { id: "hh-vierfach", icon: "layout-grid", goal: 1, count: hachihachi("vierfach") },
    { id: "hh-schleifen", icon: "ribbon", goal: 1, count: hachihachi("schleifen") },
    { id: "hh-lichter", icon: "sun", goal: 1, count: hachihachi("lichter") },
    { id: "hh-punkte", icon: "coins", goal: 1, count: hachihachi("punkte") },
    { id: "hh-besonders", icon: "sparkles", goal: 1, count: hachihachi("besonders") },
    { id: "hh-alle", icon: "list-checks", goal: 10, count: () => marks("hachihachiYaku").length },
  ] },
];
for (const s of SECTIONS) {
  localize(s, "achievements");
  for (const a of s.list) localize(a, "achievement", ["name", "text"]);
}
export const ACHIEVEMENTS = SECTIONS.flatMap((s) => s.list);

export const earned = () => ACHIEVEMENTS.filter((a) => a.count() >= a.goal);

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
    li.classList.toggle("done", done);
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.append(icon(a.icon));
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

export function setupAchievements() {
  setupSheet($("achievementsDialog"), [$("achievementsBtn")], render);
}
