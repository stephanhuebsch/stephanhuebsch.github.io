// Statistik unter Einstellungen, Fortschritt. Gezählt wird in store.js: store.count("koikoi", "koi") erhöht einen Zähler.
import { cardById, cardLabel } from "./cards.js";
import { renderFace } from "./designs.js";
import { LEVELS } from "./game-rules.js";
import { t } from "./i18n.js";
import { openViewer } from "./viewer.js";
import * as store from "./store.js";

const FAVORITES = 4;

const $ = (id) => document.getElementById(id);
const element = (tag, className, ...content) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...content);
  return e;
};
const rate = (part, all) => (all ? t("percent", Math.round((part / all) * 100)) : "–");
const list = (rows, className = "facts") => element("dl", className, ...rows.map(([name, value]) => element("div", "", element("dt", "", name), element("dd", "", String(value)))));

const basics = (s) => [
  [t("stat.played"), s.played],
  [t("stat.won"), s.won],
  [t("stat.rate"), rate(s.won, s.played)],
  [t("stat.best"), s.best || 0],
  [t("stat.time"), t("duration", s.time || 0)],
];

// Siege gegen jede Stärke, von wie vielen Spielen. Bis Version 51 wurde das nicht mitgezählt
function levels(s) {
  const rows = LEVELS.map((id) => [t(`level.${id}`), t("wonOf", s[`won.${id}`] || 0, s[`played.${id}`] || 0)]);
  const before = s.won - LEVELS.reduce((n, id) => n + (s[`won.${id}`] || 0), 0);
  if (before > 0) rows.push([t("stat.before"), t("winsOnly", before)]);
  return [element("h4", "", t("stat.levels")), list(rows)];
}

const yakuRows = (names, s) => list(names.map((n) => [n.textContent, s[`yaku.${n.dataset.t}`] || 0]));

// Gezählt in game-koikoi.js: rounds, roundsWon, koi, koiWon (danach die Runde gewonnen),
// top (meiste Punkte in einer Runde) und yaku.<Kombination>; deren Namen stehen in den Spielregeln
function koikoi(s) {
  const names = [...document.querySelectorAll("[data-game=koikoi] .yaku strong[data-t]")];
  return [
    list([
      ...basics(s),
      [t("stat.rounds"), s.rounds || 0],
      [t("stat.roundsWon"), s.roundsWon || 0],
      [t("stat.koi"), s.koi || 0],
      [t("stat.koiWon"), s.koiWon || 0],
      [t("stat.top"), s.top || 0],
    ]),
    ...levels(s),
    element("h4", "", t("stat.yaku")),
    yakuRows(names, s),
  ];
}

// Gezählt in game-hachihachi.js: rounds, roundsWon, over88, goneOn, goneOnWon (danach mit einer neuen Kombination
// beendet), top und yaku.<Kombination>
function hachihachi(s) {
  const names = (part) => [...document.querySelectorAll(`[data-game=hachihachi] [data-part=${part}] .yaku strong[data-t]`)];
  return [
    list([
      ...basics(s),
      [t("stat.rounds"), s.rounds || 0],
      [t("stat.roundsWon"), s.roundsWon || 0],
      [t("stat.over88"), s.over88 || 0],
      [t("stat.goneOn"), s.goneOn || 0],
      [t("stat.goneOnWon"), s.goneOnWon || 0],
      [t("stat.top"), s.top || 0],
    ]),
    ...levels(s),
    element("h4", "", t("stat.yakuHand")),
    yakuRows(names("hand"), s),
    element("h4", "", t("stat.yakuTaken")),
    yakuRows([...names("taken"), ...names("special")], s),
  ];
}

const SECTIONS = [
  { id: "koikoi", content: koikoi },
  { id: "hachihachi", content: hachihachi },
];

function favorites(plays) {
  const cards = Object.entries(plays).sort((a, b) => b[1] - a[1]).slice(0, FAVORITES).map(([id, n]) => ({ card: cardById(id), n })).filter((x) => x.card);
  return element("div", "favorites", ...cards.map(({ card, n }, index) => {
    const b = element("button", "mini", renderFace(card));
    b.type = "button";
    b.setAttribute("aria-label", t("viewLarge", cardLabel(card)));
    b.addEventListener("click", () => openViewer(cards.map((x) => x.card), { index }));
    return element("div", "", b, element("span", "", t("times", n)));
  }));
}

export function renderStats() {
  const all = store.totals(), plays = store.get("plays");
  const laid = Object.values(plays).reduce((a, b) => a + b, 0);
  const section = (title, ...content) => element("section", "", element("h3", "", title), ...content);
  $("stats").replaceChildren(
    section(t("stat.all"), list([
      [t("stat.played"), all.played],
      [t("stat.won"), all.won],
      [t("stat.rate"), rate(all.won, all.played)],
      [t("stat.time"), t("duration", all.time)],
    ], "tiles")),
    section(t("stat.cards"), list([
      [t("stat.laid"), laid],
      [t("stat.thrown"), store.get("thrown")],
      [t("stat.different"), t("countOf", Object.keys(plays).length, 48)],
    ]), ...(laid ? [element("h4", "", t("stat.favorites")), favorites(plays)] : [])),
    ...SECTIONS.map((g) => section(t(`game.${g.id}`),
      ...g.content(store.gameStats(g.id)))),
  );
}
