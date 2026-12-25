// Einstellungen, Fortschritt, „Frühere Spiele“: die Liste aus dem Archiv (archive.js). Ein Druck auf eine Partie öffnet sie (replay.js).
import * as archive from "./archive.js";
import { icon } from "./designs.js";
import { GAMES } from "./games.js";
import { currentLanguage, t } from "./i18n.js";
import { portrait } from "./portrait.js";
import { resultOf } from "./record.js";
import { isReviewed, mistakesIn } from "./replay.js";
import { element, fill, setupConfirm } from "./sheet.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const STEP = 30; // so viele stehen auf einmal da
const wanted = { kind: "", game: "" }; // was die Liste zeigt; leer: alles
let shown = STEP;

export function setupMatches(onOpen) {
  const segment = (label, key, value) => {
    const b = element("button", { type: "button", className: "segment" }, label);
    b.setAttribute("aria-pressed", String(wanted[key] === value));
    b.addEventListener("click", () => { wanted[key] = value; shown = STEP; render(); });
    return b;
  };

  function row(record) {
    const { game, foes, at, scores, rounds, fav } = record, result = resultOf(record);
    const names = foes.map((id) => t(`level.${id}`)).reduce((a, b) => t("pair", a, b));
    const when = new Intl.DateTimeFormat(currentLanguage().id, { dateStyle: "medium", timeStyle: "short" }).format(at);
    const open = element("button", { type: "button", className: "match" },
      element("span", { className: "match-faces", ariaHidden: "true" }, ...foes.map((id) => portrait(id))),
      element("span", { className: "match-text" },
        element("strong", {}, `${t(["matches.lost", "matches.tied", "matches.won"][result + 1])} · ${GAMES.find((g) => g.id === game).name}`),
        element("span", {}, t("matches.against", names, foes.length === 1)),
        element("span", {}, `${when} · ${t("matches.rounds", rounds)}${isReviewed(record) ? ` · ${t("matches.mistakes", mistakesIn(record))}` : ""}`)),
      element("span", { className: `match-score${result > 0 ? " won" : ""}` }, scores.map((n) => String(n).replace("-", "−")).join(" : ")));
    open.addEventListener("click", () => onOpen(record.id));
    const star = element("button", { type: "button", className: "icon-btn match-star", title: t("matches.keep") }, icon(fav ? "own/stern" : "star"));
    star.setAttribute("aria-label", t("matches.keep"));
    star.setAttribute("aria-pressed", String(fav));
    star.addEventListener("click", async () => {
      await archive.put({ ...(await archive.get(record.id) || record), fav: !fav });
      if (!fav) store.reach("r-stern");
      render();
    });
    return element("li", {}, open, star);
  }

  async function render() {
    const all = await archive.all();
    fill($("matchKinds"), [["", "matches.all"], ["ai", "matches.ai"], ["human", "matches.human"]].map(([value, key]) => segment(t(key), "kind", value)));
    fill($("matchGames"), [["", t("matches.allGames")], ...GAMES.map((g) => [g.id, g.name])].map(([value, label]) => segment(label, "game", value)));
    const list = all.filter((r) => GAMES.some((g) => g.id === r.game) && (!wanted.kind || r.kind === wanted.kind) && (!wanted.game || r.game === wanted.game));
    const focus = [...$("matches").querySelectorAll("button")].indexOf(document.activeElement);
    $("matches").replaceChildren(...list.slice(0, shown).map(row));
    if (focus >= 0) $("matches").querySelectorAll("button")[focus]?.focus();
    $("matchesNote").textContent = !all.length ? t("matches.none") : !list.length ? t(wanted.kind === "human" ? "matches.noHuman" : "matches.noneSuch") : t("matches.note", archive.LIMIT);
    $("matchesMore").hidden = list.length <= shown;
    $("clearMatches").hidden = !all.some((r) => !r.fav);
    $("clearMatchesConfirm").hidden = true;
  }
  $("matchesMore").addEventListener("click", () => { shown += STEP; render(); });
  setupConfirm($("clearMatches"), $("clearMatchesConfirm"), async () => {
    await archive.remove((await archive.all()).filter((r) => !r.fav).map((r) => r.id));
    render();
  });
  return render;
}
