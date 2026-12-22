// Erfolge: fünf Ziele, die sich allein aus dem gespeicherten Fortschritt ergeben.
import { DECK } from "./cards.js";
import { icon } from "./designs.js";
import { localize, t } from "./i18n.js";
import { setupConfirm, setupSheet } from "./sheet.js";
import * as store from "./store.js";

const played = () => {
  const ids = new Set(store.get("cards"));
  return DECK.filter((c) => ids.has(c.id));
};

export const ACHIEVEMENTS = [
  { id: "sieg", icon: "trophy", goal: 1, count: () => store.totals().won - store.get("winsBefore") },
  { id: "wurf", icon: "wind", goal: 1, count: () => store.get("throws") },
  { id: "lichter", icon: "sun", goal: 5, count: () => played().filter((c) => c.type === "hikari").length },
  { id: "jahr", icon: "calendar-days", goal: 12, count: () => new Set(played().map((c) => c.month)).size },
  { id: "deck", icon: "layers", goal: DECK.length, count: () => played().length },
].map((a) => localize(a, "achievement", ["name", "text"]));

export const earned = () => ACHIEVEMENTS.filter((a) => a.count() >= a.goal);

const $ = (id) => document.getElementById(id);

function render() {
  $("achievements").replaceChildren(...ACHIEVEMENTS.map((a) => {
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
  }));
  $("achievementsReset").hidden = ACHIEVEMENTS.every((a) => !a.count());
  $("achievementsConfirm").hidden = true;
}

export function setupAchievements() {
  setupSheet($("achievementsDialog"), [$("achievementsBtn")], render);
  setupConfirm($("achievementsReset"), $("achievementsConfirm"), () => { store.resetAchievements(); render(); });
}
