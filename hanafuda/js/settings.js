// Einstellungen: Übersicht mit sechs Seiten (Spiel, Design, Ton, Sprache, Fortschritt mit Statistik, Über die App).
import { ACHIEVEMENTS, earned } from "./achievements.js";
import { DECK, cardById } from "./cards.js";
import { ACCESSORIES, APP_ICONS, BACKGROUNDS, DESIGNS, TESTING, applyBackground, applyIcon, buy, currentAccessory, currentBackground, currentDesign, currentIcon, designPreview, icon, isOpen, loadDesign, renderFace } from "./designs.js";
import { LANGUAGES, applyLanguage, currentLanguage, t } from "./i18n.js";
import { PRESETS, ROUNDS, SWITCHES, currentLevel, currentPreset, currentRounds, currentRules, customRules, setLevel, setRounds, setRules } from "./koikoi-rules.js";
import { LEVELS } from "./koikoi-ai.js";
import { lights, wander } from "./lights.js";
import { closeSheet, openSheet, setupConfirm, setupPages, setupSheet } from "./sheet.js";
import { renderStats } from "./stats.js";
import { refreshSoundPicker } from "./sound-picker.js";
import { applyVolume, loadSounds, play } from "./sound.js";
import { openViewer } from "./viewer.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const file = (path) => new URL(`../${path}`, import.meta.url);
const CRANE = cardById("01-hikari");
const IOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPads geben sich als Mac aus

// Baut eine Gruppe neu auf und lässt den Fokus auf dem gedrückten Knopf
function fill(group, buttons) {
  const index = [...group.children].indexOf(document.activeElement);
  group.replaceChildren(...buttons);
  group.children[index]?.focus();
}

// Knopf für ein Design; ein noch nicht gekauftes zeigt den Preis und öffnet das Kauffenster
function choice(item, active, preview, onPick, onBuy) {
  const open = isOpen(item);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "choice";
  b.dataset.id = item.id;
  if (open) b.setAttribute("aria-pressed", String(active));
  else b.setAttribute("aria-haspopup", "dialog");
  const name = document.createElement("span");
  name.className = "choice-name";
  name.textContent = item.name;
  const note = document.createElement("span");
  note.className = "choice-note";
  if (!open) {
    note.classList.toggle("ready", store.get("coins") >= item.price);
    note.append(icon("coins"), t("coins", item.price));
  }
  b.append(preview, name, note);
  b.addEventListener("click", () => { b.focus(); if (open) onPick(item, note); else onBuy(item, preview); });
  return b;
}

// Bild über einem Eintrag der Auswahl; mehrere liegen übereinander, das erste zuoberst
function swatch(urls, className = "") {
  const s = document.createElement("span");
  s.className = `choice-swatch ${className}`;
  s.style.backgroundImage = urls.map((url) => `url("${url}")`).join();
  return s;
}

function designChoice(design, active, ...handlers) {
  const box = lights(design);
  const b = choice(design, active, box, ...handlers);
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
  fill($("levels"), Object.keys(LEVELS).map((id) => segment(t(`level.${id}`), id === currentLevel(), () => { setLevel(id); renderGame(); })));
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

export function setupSettings({ version, onDesign, onAccessory, onLanguage, onReset }) {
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

  // Je Abschnitt: Liste, Gewähltes, Bild und was beim Wählen geschieht
  const SECTIONS = {
    backgrounds: [BACKGROUNDS, currentBackground, (b) => swatch([file(`backgrounds/klein/${b.id}.webp`)]), "background", applyBackground],
    accessories: [ACCESSORIES, currentAccessory, (a) => swatch([...(a.free ? [] : [file(`backgrounds/tablett/${a.id}-links.svg`)]), file("backgrounds/klein/spielmatte.webp")], "accessory"), "accessory", onAccessory],
    icons: [APP_ICONS, currentIcon, (i) => swatch([file(`icons/${i.id}/hell.svg`)], "app-icon"), "icon", applyIcon],
  };

  function renderDesign() {
    $("purse").replaceChildren(icon("coins"), t("coins", store.get("coins")));
    fill($("designs"), DESIGNS.map((d) => designChoice(d, d.id === currentDesign().id, pickDesign, askBuy)));
    for (const [id, [list, current, picture, key, apply]] of Object.entries(SECTIONS)) {
      const now = current().id;
      fill($(id), list.map((item) => choice(item, item.id === now, picture(item), (x) => { store.set(key, x.id); renderDesign(); apply(); }, askBuy)));
    }
    $("iconNote").textContent = t(IOS ? "iconNoteIos" : "iconNote");
    $("testBox").hidden = !TESTING;
    $("testOpen").checked = store.get("testOpen");
  }

  // Kaufen: erst fragen, dann bezahlen und gleich verwenden
  let offered = null;
  function askBuy(item, preview) {
    offered = item;
    const coins = store.get("coins"), missing = item.price - coins;
    $("buyTitle").textContent = item.name;
    const picture = preview.cloneNode(true);
    for (const band of picture.querySelectorAll(".lights")) band.style.transform = "";
    $("buyPicture").replaceChildren(picture);
    $("buyPrice").replaceChildren(icon("coins"), t("coins", item.price));
    $("buyText").textContent = missing > 0 ? t("tooExpensive", coins, missing) : t("leftAfter", coins, -missing);
    $("buyBtn").hidden = missing > 0;
    $("buyCancel").textContent = t(missing > 0 ? "close" : "cancel");
    openSheet($("buyDialog"), { sound: missing > 0 ? "gehtnicht" : "auf" });
    if (item.kind === "design") wander(picture, () => picture.isConnected && $("buyDialog").open);
  }
  $("buyBtn").addEventListener("click", () => {
    const item = offered;
    if (!item || !buy(item)) return; // ein zweiter Druck, während sich das Fenster schließt, kauft nichts mehr
    offered = null;
    play("kaufen");
    closeSheet($("buyDialog"));
    renderDesign();
    const group = { design: "designs", background: "backgrounds", accessory: "accessories", icon: "icons" }[item.kind];
    const button = $(group).querySelector(`[data-id="${item.id}"]`);
    button.click(); // gekauft heißt auch gleich gewählt
  });
  $("buyCancel").addEventListener("click", () => closeSheet($("buyDialog")));
  $("buyDialog").addEventListener("click", (e) => { if (e.target === $("buyDialog")) closeSheet($("buyDialog")); });
  $("buyDialog").addEventListener("cancel", (e) => { e.preventDefault(); closeSheet($("buyDialog")); });

  function applyAll() {
    applyBackground();
    applyIcon();
    onAccessory();
    onDesign();
  }
  $("testOpen").addEventListener("change", () => { store.set("testOpen", $("testOpen").checked); renderDesign(); applyAll(); });
  $("testCoins").addEventListener("click", () => { store.earn(500); play("muenzen"); renderDesign(); });

  function renderProgress() {
    const { won, played } = store.totals();
    const counted = Object.keys(store.get("stats")).length || Object.keys(store.get("plays")).length;
    const reached = ACHIEVEMENTS.some((a) => a.count());
    $("progress").textContent = played ? t("winsInGames", won, played) : t("noGames");
    $("progressEarned").textContent = t("earned", earned().length, ACHIEVEMENTS.length);
    $("resetWins").hidden = !counted;
    $("resetEarned").hidden = !reached;
    for (const id of ["resetWins", "resetEarned"]) $(`${id}Confirm`).hidden = true;
  }

  function renderOverview() {
    $("sumGame").textContent = `Koi-Koi: ${t("presetAndRounds", currentPreset().name, currentRounds())}`;
    $("sumDesign").textContent = `${currentDesign().name}, ${currentBackground().name}`;
    $("sumSound").textContent = t("soundShort", store.get("sound"), store.get("volume"));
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

  function renderSound() {
    $("sound").checked = store.get("sound");
    $("volume").value = store.get("volume");
    $("volume").disabled = !store.get("sound");
    $("soundTestBox").hidden = !TESTING;
    $("soundPicker").checked = store.get("soundPicker");
  }
  $("sound").addEventListener("change", () => { store.set("sound", $("sound").checked); applyVolume(); loadSounds(); renderSound(); });
  $("volume").addEventListener("input", () => { store.set("volume", +$("volume").value); applyVolume(); });
  $("volume").addEventListener("change", () => play("ablegen"));
  $("soundPicker").addEventListener("change", () => { store.set("soundPicker", $("soundPicker").checked); refreshSoundPicker(); });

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

  const render = { "": renderOverview, spiel: renderGame, design: renderDesign, ton: renderSound, sprache: renderLanguage, fortschritt: renderProgress, statistik: renderStats, ueber: renderAbout };
  const go = setupPages($("settingsDialog"), (id) => render[id]?.());
  buildSwitches();
  setupSheet($("settingsDialog"), [$("settingsBtn"), $("homeSettingsBtn")], () => go(""));
  // In einem anderen Fenster wurde etwas geändert
  addEventListener("storage", () => {
    applyLanguage();
    applyVolume();
    applyAll();
    buildSwitches();
    if ($("settingsDialog").open) go(document.querySelector("#settingsDialog .page:not([hidden])").dataset.page);
    else renderGame(); // sonst stünden die neuen Schalter alle auf „aus“
    onLanguage();
  });
  $("galleryBtn").addEventListener("click", () => openViewer(DECK, { browse: true }));
  for (const [id, reset] of [["resetWins", store.resetWins], ["resetEarned", store.resetAchievements]]) {
    setupConfirm($(id), $(`${id}Confirm`), () => { reset(); applyAll(); onReset(); renderProgress(); });
  }
}
