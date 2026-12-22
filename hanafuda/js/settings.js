// Einstellungen: Übersicht mit fünf Seiten (Spiel, Design, Sprache, Fortschritt mit Statistik, Über die App).
import { ACHIEVEMENTS, earned } from "./achievements.js";
import { DECK } from "./cards.js";
import { APP_ICONS, BACKGROUNDS, DESIGNS, applyBackground, applyIcon, currentBackground, currentDesign, currentIcon, designPreview, icon, isUnlocked, loadDesign, renderFace } from "./designs.js";
import { LANGUAGES, applyLanguage, currentLanguage, t } from "./i18n.js";
import { PRESETS, ROUNDS, SWITCHES, currentPreset, currentRounds, currentRules, customRules, setRounds, setRules } from "./koikoi-rules.js";
import { setupConfirm, setupPages, setupSheet } from "./sheet.js";
import { renderStats } from "./stats.js";
import { openViewer } from "./viewer.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const LIGHTS = DECK.filter((c) => c.type === "hikari");
const CRANE = LIGHTS[0];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const IOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPads geben sich als Mac aus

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
  if (!open) note.textContent = t("winsToGo", item.wins - store.totals().won);
  b.append(preview, name, note);
  b.addEventListener("click", () => { b.focus(); onPick(item, note); });
  return b;
}

// Bild über einem Eintrag der Auswahl
function swatch(url, className = "") {
  const s = document.createElement("span");
  s.className = `choice-swatch ${className}`;
  s.style.backgroundImage = `url("${url}")`;
  return s;
}

// Die fünf Lichter eines Designs als Band. Es bleibt über einen Neuaufbau der Auswahl hinweg dasselbe Element,
// damit es dabei nicht springt
const LOOP = 215; // Breite von fünf Karten samt Abstand, wie in style.css unter .lights
const SPEED = 50, ACCELERATION = 130; // Pixel je Sekunde (und Sekunde)
const bands = new Map();

function lights(design) {
  if (bands.has(design)) return bands.get(design);
  const box = document.createElement("span");
  box.className = "choice-cards";
  const band = document.createElement("span");
  band.className = "lights";
  const url = designPreview(design);
  if (url) band.style.backgroundImage = `url("${url}")`;
  else for (let i = 0; i < 5; i++) band.append(...LIGHTS.map((c) => renderFace(c, design)));
  box.append(band);
  bands.set(design, box);
  return box;
}

// Solange die Maus auf dem Knopf ist, zieht das Band nach links; danach läuft es bis zum Anfang weiter und bremst dort
const moving = new Set();
function wander(box) {
  if (moving.has(box) || calm.matches) return;
  moving.add(box);
  const band = box.firstChild;
  let x = 0, speed = 0, last = null;
  requestAnimationFrame(function step(now) {
    const dt = Math.min(.05, (now - (last ?? now)) / 1000);
    last = now;
    const hovered = box.closest(".choice:hover");
    const limit = hovered ? SPEED : Math.min(SPEED, Math.max(4, Math.sqrt(2 * ACCELERATION * (LOOP - x))));
    speed = Math.min(limit, speed + ACCELERATION * dt);
    x += speed * dt;
    if (x >= LOOP) {
      if (!hovered) {
        band.style.transform = "";
        moving.delete(box);
        return;
      }
      x -= LOOP;
    }
    band.style.transform = `translateX(${-x}px)`;
    requestAnimationFrame(step);
  });
}

function designChoice(design, active, onPick) {
  const box = lights(design);
  const b = choice(design, active, box, onPick);
  b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") wander(box); });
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
  let wanted = null; // zuletzt angetipptes Design; nur dieses gilt, wenn mehrere noch laden

  async function pickDesign(design, note) {
    wanted = design;
    const patience = setTimeout(() => { note.textContent = t("loading"); }, 250);
    try { await loadDesign(design); } catch {
      note.textContent = t("needsNetwork");
      return;
    } finally { clearTimeout(patience); }
    if (wanted !== design) { note.textContent = ""; return; }
    store.set("design", design.id);
    renderDesign();
    onDesign();
  }

  function renderDesign() {
    fill($("designs"), DESIGNS.map((d) => designChoice(d, d.id === currentDesign().id, pickDesign)));
    fill($("backgrounds"), BACKGROUNDS.map((g) => choice(g, g.id === currentBackground().id, swatch(new URL(`../backgrounds/klein/${g.id}.webp`, import.meta.url)),
      (x) => { store.set("background", x.id); renderDesign(); applyBackground(); })));
    fill($("icons"), APP_ICONS.map((i) => choice(i, i.id === currentIcon().id, swatch(new URL(`../icons/${i.id}/hell.svg`, import.meta.url), "app-icon"),
      (x) => { store.set("icon", x.id); renderDesign(); applyIcon(); })));
    $("iconNote").textContent = t(IOS ? "iconNoteIos" : "iconNote");
  }

  function renderProgress() {
    const { won, played } = store.totals();
    const counted = Object.keys(store.get("stats")).length || Object.keys(store.get("plays")).length;
    const reached = ACHIEVEMENTS.some((a) => a.count());
    $("progress").textContent = played ? t("winsInGames", won, played) : t("noGames");
    $("progressEarned").textContent = t("earned", earned().length, ACHIEVEMENTS.length);
    $("resetWins").hidden = !counted;
    $("resetEarned").hidden = !reached;
    $("resetAll").hidden = !counted || !reached; // sonst dasselbe wie der einzelne Knopf
    for (const id of ["resetWins", "resetEarned", "resetAll"]) $(`${id}Confirm`).hidden = true;
  }

  function renderOverview() {
    $("sumGame").textContent = `Koi-Koi: ${t("presetAndRounds", currentPreset().name, currentRounds())}`;
    $("sumDesign").textContent = `${currentDesign().name}, ${currentBackground().name}`;
    $("sumLanguage").textContent = currentLanguage().name;
    $("sumProgress").textContent = t("progressShort", store.totals().won, earned().length, ACHIEVEMENTS.length);
  }

  function renderAbout() {
    $("version").textContent = t("version", version);
    for (const item of document.querySelectorAll("#settingsDialog [data-deck]")) { // Name und Kranich jedes Kartendesigns
      const design = DESIGNS.find((d) => d.id === item.dataset.deck);
      item.querySelector("strong").textContent = design.name;
      const card = item.querySelector(".credit-card");
      if (design.type) card.style.backgroundImage = `url("${designPreview(design)}")`;
      else card.replaceChildren(renderFace(CRANE, design));
    }
  }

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

  const render = { "": renderOverview, spiel: renderGame, design: renderDesign, sprache: renderLanguage, fortschritt: renderProgress, statistik: renderStats, ueber: renderAbout };
  const go = setupPages($("settingsDialog"), (id) => render[id]?.());
  buildSwitches();
  setupSheet($("settingsDialog"), [$("settingsBtn"), $("homeSettingsBtn")], () => go(""));
  // In einem anderen Fenster wurde etwas geändert
  addEventListener("storage", () => {
    applyLanguage();
    applyBackground();
    applyIcon();
    buildSwitches();
    if ($("settingsDialog").open) go(document.querySelector("#settingsDialog .page:not([hidden])").dataset.page);
    else renderGame(); // sonst stünden die neuen Schalter alle auf „aus“
    onDesign();
    onLanguage();
  });
  $("galleryBtn").addEventListener("click", () => openViewer(DECK, { browse: true }));
  for (const [id, reset] of [["resetWins", store.resetWins], ["resetEarned", store.resetAchievements], ["resetAll", store.resetProgress]]) {
    setupConfirm($(id), $(`${id}Confirm`), () => { reset(); applyBackground(); applyIcon(); onDesign(); onReset(); renderProgress(); });
  }
}
