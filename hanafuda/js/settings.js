// Einstellungen: Übersicht mit fünf Seiten (Spiel, Design, Sprache, Fortschritt, Über die App).
import { ACHIEVEMENTS, earned } from "./achievements.js";
import { DECK, cardById } from "./cards.js";
import { BACKGROUNDS, DESIGNS, applyBackground, currentBackground, currentDesign, icon, isUnlocked, renderFace } from "./designs.js";
import { LANGUAGES, applyLanguage, currentLanguage, t } from "./i18n.js";
import { PRESETS, ROUNDS, SWITCHES, currentPreset, currentRounds, currentRules, customRules, setRounds, setRules } from "./koikoi-rules.js";
import { setupConfirm, setupPages, setupSheet } from "./sheet.js";
import { openViewer } from "./viewer.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const PREVIEW = ["01-hikari", "08-hikari", "07-tanzaku"].map(cardById);

// Baut eine Gruppe neu auf und lässt den Fokus auf dem gedrückten Knopf
function fill(group, buttons) {
  const index = [...group.children].indexOf(document.activeElement);
  group.replaceChildren(...buttons);
  group.children[index]?.focus();
}

function choice(item, active, preview, onPick) {
  const open = isUnlocked(item);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "choice";
  b.disabled = !open;
  b.setAttribute("aria-pressed", String(active));
  const name = document.createElement("span");
  name.className = "choice-name";
  name.append(open ? item.name : icon("lock"), open ? "" : item.name);
  const note = document.createElement("span");
  note.className = "choice-note";
  if (open) { if (active) note.append(icon("check"), t("selected")); }
  else note.textContent = t("winsToGo", item.wins - store.totals().won);
  b.append(preview, name, note);
  b.addEventListener("click", () => { b.focus(); onPick(item); });
  return b;
}

function segment(label, active, onPick, disabled = false) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "segment";
  b.textContent = label;
  b.disabled = disabled;
  b.setAttribute("aria-pressed", String(active));
  b.addEventListener("click", () => { b.focus(); onPick(); });
  return b;
}

function renderGame() {
  const rules = currentRules(), preset = currentPreset(), custom = customRules();
  const apply = (next) => { setRules(next); renderGame(); };
  fill($("presets"), [
    ...PRESETS.map((p) => segment(p.name, p === preset, () => apply(p.rules))),
    segment(t("preset.eigene.name"), preset.id === "eigene", () => apply(custom), !custom),
  ]);
  fill($("rounds"), ROUNDS.map((n) => segment(String(n), n === currentRounds(), () => { setRounds(n); renderGame(); })));
  fill($("dealerPoint"), [
    segment(t("dealerNone"), !rules.dealerPoint, () => apply({ ...rules, dealerPoint: false })),
    segment(t("dealerOne"), rules.dealerPoint, () => apply({ ...rules, dealerPoint: true })),
  ]);
  for (const s of SWITCHES) $(`rule-${s.id}`).checked = rules[s.id];
}

function buildSwitches() {
  $("switches").replaceChildren(...SWITCHES.map((s) => {
    const label = document.createElement("label");
    label.className = "switch";
    const text = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = s.name;
    const note = document.createElement("span");
    note.id = `note-${s.id}`;
    note.textContent = s.note;
    text.append(name, note);
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    input.setAttribute("aria-label", s.name);
    input.setAttribute("aria-describedby", note.id);
    input.id = `rule-${s.id}`;
    input.addEventListener("change", () => { setRules({ ...currentRules(), [s.id]: input.checked }); renderGame(); });
    label.append(text, input);
    return label;
  }));
}

export function setupSettings({ version, onDesign, onLanguage, onReset }) {
  function renderDesign() {
    fill($("designs"), DESIGNS.map((d) => {
      const cards = document.createElement("span");
      cards.className = "choice-cards";
      cards.append(...PREVIEW.map((c) => renderFace(c, d)));
      return choice(d, d.id === currentDesign().id, cards, (x) => { store.set("design", x.id); renderDesign(); onDesign(); });
    }));
    fill($("backgrounds"), BACKGROUNDS.map((g) => {
      const swatch = document.createElement("span");
      swatch.className = "choice-swatch";
      swatch.style.backgroundImage = `url("${new URL(`../backgrounds/klein/${g.id}.webp`, import.meta.url)}")`;
      return choice(g, g.id === currentBackground().id, swatch, (x) => { store.set("background", x.id); renderDesign(); applyBackground(); });
    }));
  }

  function renderProgress() {
    const { won, played } = store.totals();
    const reached = ACHIEVEMENTS.some((a) => a.count());
    $("progress").textContent = played ? t("winsInGames", won, played) : t("noGames");
    $("progressEarned").textContent = t("earned", earned().length, ACHIEVEMENTS.length);
    $("resetWins").hidden = !played;
    $("resetEarned").hidden = !reached;
    $("resetAll").hidden = !played || !reached; // sonst dasselbe wie der einzelne Knopf
    for (const id of ["resetWins", "resetEarned", "resetAll"]) $(`${id}Confirm`).hidden = true;
  }

  function renderOverview() {
    $("sumGame").textContent = `Koi-Koi: ${t("presetAndRounds", currentPreset().name, currentRounds())}`;
    $("sumDesign").textContent = `${currentDesign().name}, ${currentBackground().name}`;
    $("sumLanguage").textContent = currentLanguage().name;
    $("sumProgress").textContent = t("progressShort", store.totals().won, earned().length, ACHIEVEMENTS.length);
  }

  const renderAbout = () => { $("version").textContent = t("version", version); };

  function renderLanguage() {
    fill($("languages"), LANGUAGES.map((l) => {
      const b = segment(l.name, l === currentLanguage(), () => {
        store.set("language", l.id);
        applyLanguage();
        buildSwitches();
        go("sprache"); // auch der Titel wechselt die Sprache
        onLanguage();
      });
      b.lang = l.id;
      return b;
    }));
  }

  const render = { "": renderOverview, spiel: renderGame, design: renderDesign, sprache: renderLanguage, fortschritt: renderProgress, ueber: renderAbout };
  const go = setupPages($("settingsDialog"), (id) => render[id]?.());
  buildSwitches();
  setupSheet($("settingsDialog"), [$("settingsBtn"), $("homeSettingsBtn")], () => go(""));
  // In einem anderen Fenster wurde etwas geändert
  addEventListener("storage", () => {
    applyLanguage();
    applyBackground();
    buildSwitches();
    if ($("settingsDialog").open) go(document.querySelector("#settingsDialog .page:not([hidden])").dataset.page);
    else renderGame(); // sonst stünden die neuen Schalter alle auf „aus“
    onDesign();
    onLanguage();
  });
  $("galleryBtn").addEventListener("click", () => openViewer(DECK, { browse: true }));
  for (const [id, reset] of [["resetWins", store.resetWins], ["resetEarned", store.resetAchievements], ["resetAll", store.resetProgress]]) {
    setupConfirm($(id), $(`${id}Confirm`), () => { reset(); applyBackground(); onDesign(); onReset(); renderProgress(); });
  }
}
