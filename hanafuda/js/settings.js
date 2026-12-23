// Einstellungen: Übersicht mit sechs Seiten (Spiel mit einer Seite je Spiel, Design, Ton, Sprache, Fortschritt mit Statistik, Über die App).
import { ACHIEVEMENTS, earned } from "./achievements.js";
import { pack, unpack } from "./backup.js";
import { DECK, cardById } from "./cards.js";
import { ACCESSORIES, APP_ICONS, BACKGROUNDS, DESIGNS, SLEEVES, TESTING, applyBackground, applyIcon, applyTheme, applyWorn, backgroundPreview, buy, currentAccessory, currentBackground, currentDesign, currentIcon, currentSleeve, designPreview, icon, isBlack, isDark, isOpen, loadDesign, newDeck, onNight, openDesigns, ownDecks, renderBack, renderFace } from "./designs.js";
import { LANGUAGES, applyLanguage, currentLanguage, t } from "./i18n.js";
import { ROUNDS } from "./game-rules.js";
import { LEVELS } from "./opponents.js";
import { GAMES } from "./games.js";
import { lights, wander, wideLights } from "./lights.js";
import { closeSheet, openSheet, setupConfirm, setupPages, setupSheet, stickyHeads } from "./sheet.js";
import { renderStats } from "./stats.js";
import { applyVolume, loadSounds, play } from "./sound.js";
import { openViewer } from "./viewer.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const file = (path) => new URL(`../${path}`, import.meta.url);
const CRANE = cardById("01-hikari");
const LOADED = "hanafuda-geladen"; // Merker über das Neuladen nach dem Import hinweg
const IOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPads geben sich als Mac aus

// Baut eine Gruppe neu auf und lässt den Fokus auf dem gedrückten Knopf
function fill(group, buttons) {
  const index = [...group.children].findIndex((e) => e.contains(document.activeElement));
  group.replaceChildren(...buttons);
  const now = group.children[index];
  (now?.matches("button") ? now : now?.querySelector("button"))?.focus();
}

// Knopf für ein Design; ein noch nicht gekauftes zeigt den Preis und öffnet das Kauffenster.
// onPick bekommt active mit: Das schon Gewählte noch einmal anzutippen lädt nichts und baut nichts neu auf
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
  b.addEventListener("click", () => { b.focus(); if (open) onPick(item, note, active); else onBuy(item, preview); });
  return b;
}

// Bild über einem Eintrag der Auswahl; mehrere liegen übereinander, das erste zuoberst
function swatch(urls, className = "") {
  const s = document.createElement("span");
  s.className = `choice-swatch ${className}`;
  s.style.backgroundImage = urls.map((url) => `url("${url}")`).join();
  return s;
}

// Karte in einer Hülle: vorn die Rückseite, dahinter schaut die Vorderseite hervor; beide im gewählten Design
function sleeved(sleeve) {
  const s = swatch([backgroundPreview(currentBackground())], "sleeves");
  s.append(renderFace(CRANE, undefined, false, sleeve), renderBack(currentDesign(), sleeve));
  return s;
}

function designChoice(design, active, ...handlers) {
  const box = lights(design);
  const b = choice(design, active, box, ...handlers);
  b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") wander(box); });
  return b;
}

// Eigenes Deck: wie ein fertiges Design, dazu ein Knopf zum Bearbeiten. Hat es noch Lücken, öffnet es sich selbst zum Bearbeiten
function ownChoice(design, active, onPick, onEdit) {
  const box = document.createElement("div");
  box.className = "own-choice";
  const b = designChoice(design, active, design.complete ? onPick : () => onEdit(design));
  if (!design.complete) b.querySelector(".choice-note").textContent = t("deckCount", design.faces.size, DECK.length);
  const edit = element("button", { type: "button", className: "icon-btn", ariaLabel: t("deckEdit", design.name), title: t("deckEdit", design.name) }, icon("own/stift"));
  edit.addEventListener("click", () => onEdit(design));
  box.append(b, edit);
  return box;
}

function addChoice(onAdd) {
  const few = openDesigns().length < 2;
  const b = element("button", { type: "button", className: "choice add", disabled: few },
    element("span", { className: "choice-swatch" }, icon("own/plus")),
    element("span", { className: "choice-name" }, t("deckNew")),
    element("span", { className: "choice-note" }, t(few ? "deckNeedsDesigns" : "deckNewNote")));
  b.addEventListener("click", onAdd);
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

const element = (tag, props, ...content) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...content);
  return e;
};

// Seite „Spiel“: was für alle Spiele gilt, dann je Spiel ein Eintrag, der seine Seite öffnet
function renderGames(onHints) {
  const hints = switchRow("hints", { name: t("hints"), note: t("hintsNote") }, (on) => { store.set("hints", on); onHints(); });
  hints.querySelector("input").checked = store.get("hints");
  $("games").replaceChildren(hints, element("nav", { className: "nav", ariaLabel: t("games") }, ...GAMES.map((g) => {
    const b = element("button", { type: "button", className: "nav-item plain" },
      element("span", {}, element("strong", {}, g.name), element("span", {}, t("presetAndRounds", g.rules.preset().name, g.rules.rounds()))), icon("chevron-right"));
    b.dataset.goto = gamePage(g);
    return b;
  })));
}

const gamePage = (g) => `spiel-${g.id}`;
const part = (g, name) => $(`${g.id}-${name}`);

// Seite eines Spiels mit leeren Gruppen; renderGame füllt sie
function buildGame(g) {
  const group = (name, className, Title, title) => {
    const id = `${g.id}-${name}`;
    const box = element("div", { id, className });
    box.dataset.part = name;
    box.setAttribute("role", "group");
    box.setAttribute("aria-labelledby", `${id}-label`);
    return [element(Title, { id: `${id}-label` }, title), box];
  };
  const { rules } = g;
  $("settingsDialog").querySelector(`[data-page="${gamePage(g)}"]`).replaceChildren(
    element("p", { className: "hint" }, t("gameNote")),
    ...(g.choose ? [] : [element("section", {}, ...group("levels", "segments", "h3", t("level")),
      element("p", { className: "hint below" }, t("levelNote")))]),
    element("section", {}, ...group("rounds", "segments", "h3", t("rounds"))),
    element("section", {},
      ...group("presets", "segments", "h3", t("rules")),
      element("p", { className: "hint below" }, t("customNote")),
      element("div", { className: "switches" }, ...rules.switches.map((s) => switchRow(`${g.id}-${s.id}`, s, (on) => { rules.setRules({ ...rules.rules(), [s.id]: on }); renderGame(g); }))),
      ...rules.choices.flatMap((c) => group(c.id, "segments two", "h4", c.name))),
  );
}

function switchRow(id, { name, note }, onChange) {
  const input = element("input", { type: "checkbox", id });
  input.setAttribute("role", "switch");
  input.setAttribute("aria-label", name);
  input.setAttribute("aria-describedby", `${id}-note`);
  input.addEventListener("change", () => onChange(input.checked));
  return element("label", { className: "switch" },
    element("span", {}, element("strong", {}, name), element("span", { id: `${id}-note` }, note)), input);
}

function renderGame(g) {
  const { rules: game } = g, rules = game.rules(), preset = game.preset(), custom = game.custom();
  const apply = (next) => { game.setRules(next); renderGame(g); };
  fill(part(g, "presets"), [
    ...game.presets.map((p) => segment(p.name, p === preset, () => apply(p.rules))),
    segment(t("preset.eigene.name"), preset.id === "eigene", () => apply(custom), !custom),
  ]);
  if (!g.choose) fill(part(g, "levels"), LEVELS.map((id) => segment(t(`level.${id}`), id === game.level(), () => { game.setLevel(id); renderGame(g); })));
  fill(part(g, "rounds"), ROUNDS.map((n) => segment(String(n), n === game.rounds(), () => { game.setRounds(n); renderGame(g); })));
  for (const c of game.choices) fill(part(g, c.id), c.options.map(([value, text]) => segment(t(text), rules[c.id] === value, () => apply({ ...rules, [c.id]: value }))));
  for (const s of game.switches) part(g, s.id).checked = rules[s.id];
}

const buildGames = () => GAMES.forEach((g) => { buildGame(g); renderGame(g); });

// onImport: Gleich wird der Spielstand ersetzt und die Seite neu geladen; bis dahin darf niemand mehr etwas speichern
export function setupSettings({ version, onHints, onDesign, onAccessory, onLanguage, onReset, onImport }) {
  let wanted = null; // zuletzt angetipptes Design; nur dieses gilt, wenn mehrere noch laden

  async function pickDesign(design, note, active) {
    wanted = design;
    if (active) return; // hebt nur ein noch ladendes anderes auf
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
    sleeves: [SLEEVES, currentSleeve, sleeved, "sleeve", onDesign],
    backgrounds: [BACKGROUNDS, currentBackground, (b) => swatch([backgroundPreview(b)]), "background", applyBackground],
    accessories: [ACCESSORIES, currentAccessory, (a) => swatch([...(a.free ? [] : [file(`backgrounds/tablett/${a.id}-links.svg`)]), backgroundPreview(currentBackground())], "accessory"), "accessory", onAccessory],
    icons: [APP_ICONS, currentIcon, (i) => swatch([file(`icons/${i.id}/hell.svg`)], "app-icon"), "icon", applyIcon],
  };

  function renderTheme() {
    fill($("themes"), ["hell", "dunkel", "auto"].map((id) => segment(t(`theme.${id}`), id === store.get("theme"), () => setTheme("theme", id))));
    $("blackRow").hidden = !isDark();
    $("black").checked = store.get("black");
    $("blackNote").hidden = !isBlack();
  }
  function setTheme(key, value) {
    store.set(key, value);
    applyTheme();
    renderDesign();
  }
  $("black").addEventListener("change", () => setTheme("black", $("black").checked));
  $("worn").addEventListener("change", () => { store.set("worn", $("worn").checked); applyWorn(); });
  onNight(() => { applyTheme(); if ($("settingsDialog").open) renderDesign(); }); // das Gerät wechselt zwischen hell und dunkel

  function renderDesign() {
    renderTheme();
    $("worn").checked = store.get("worn");
    $("purse").replaceChildren(icon("coins"), t("coins", store.get("coins")));
    const now = currentDesign().id;
    for (const group of $("designs").querySelectorAll("[data-group]:not([data-group='eigene'])")) {
      fill(group, DESIGNS.filter((d) => d.group === group.dataset.group).map((d) => designChoice(d, d.id === now, pickDesign, askBuy)));
    }
    fill($("designs").querySelector("[data-group='eigene']"), [
      ...ownDecks().map((d) => ownChoice(d, d.id === now, pickDesign, (design) => editDeck(design.deck))),
      addChoice(() => editDeck(newDeck())),
    ]);
    for (const [id, [list, current, picture, key, apply]] of Object.entries(SECTIONS)) {
      const now = current().id;
      fill($(id), list.map((item) => choice(item, item.id === now, picture(item), (x, _, active) => { if (active) return; store.set(key, x.id); renderDesign(); apply(); }, askBuy)));
    }
    $("iconNote").textContent = t(IOS ? "iconNoteIos" : "iconNote");
    $("testBox").hidden = !TESTING;
    $("testOpen").checked = store.get("testOpen");
  }

  const editDeck = (deck) => openViewer(DECK, { build: deck, onClose: () => $("settingsDialog").open && renderDesign() });

  // Kaufen: erst fragen, dann bezahlen und gleich verwenden
  let offered = null;
  function askBuy(item, preview) {
    offered = item;
    const coins = store.get("coins"), missing = item.price - coins;
    $("buyTitle").textContent = item.name;
    const picture = item.kind === "design" ? wideLights(item) : preview.cloneNode(true);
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
    const group = { design: "designs", sleeve: "sleeves", background: "backgrounds", accessory: "accessories", icon: "icons" }[item.kind];
    const button = $(group).querySelector(`[data-id="${item.id}"]`);
    button.click(); // gekauft heißt auch gleich gewählt
  });
  $("buyCancel").addEventListener("click", () => closeSheet($("buyDialog")));
  $("buyDialog").addEventListener("click", (e) => { if (e.target === $("buyDialog")) closeSheet($("buyDialog")); });
  $("buyDialog").addEventListener("cancel", (e) => { e.preventDefault(); closeSheet($("buyDialog")); });

  function applyAll() {
    applyTheme();
    applyWorn();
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
    renderBackup();
  }

  // Sicherung: Datei schreiben, Datei lesen, nach Rückfrage ersetzen
  let incoming = null; // gelesene Datei, die auf die Antwort wartet
  function renderBackup(status = "") {
    incoming = null;
    $("backupRow").hidden = false;
    $("importConfirm").hidden = true;
    $("backupStatus").textContent = status;
  }
  $("exportBtn").addEventListener("click", async () => {
    try {
      const file = await pack();
      // Die installierte App am iPhone kann nichts herunterladen, dort sichert man über das Teilen-Menü („In Dateien sichern“)
      if (IOS && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else {
        const link = element("a", { href: URL.createObjectURL(file), download: file.name });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }
      renderBackup(t("backupSaved", file.name));
    } catch (e) {
      renderBackup(e.name === "AbortError" ? "" : t("backupFailed")); // AbortError: im Teilen-Menü abgebrochen
    }
  });
  $("importBtn").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", async () => {
    const [file] = $("importFile").files;
    $("importFile").value = ""; // dieselbe Datei noch einmal zu wählen soll auch zählen
    if (!file) return;
    renderBackup();
    try {
      const saved = await unpack(file), when = new Intl.DateTimeFormat(currentLanguage().id, { dateStyle: "long", timeStyle: "short" }).format(saved.at);
      const sum = ({ stats, coins }) => [store.totals(stats).won, coins];
      $("importAsk").textContent = t("importAsk", when, ...sum({ stats: {}, coins: 0, ...saved.state }), ...sum({ stats: store.get("stats"), coins: store.get("coins") }));
      incoming = saved.state;
    } catch (e) {
      play("gehtnicht");
      return renderBackup(t(/^backup/.test(e.message) ? e.message : "backupFailed"));
    }
    $("backupRow").hidden = true;
    $("importConfirm").hidden = false;
    $("importConfirm").querySelector("[data-no]").focus();
  });
  $("importConfirm").querySelector("[data-no]").addEventListener("click", () => { renderBackup(); $("importBtn").focus(); });
  $("importConfirm").querySelector("[data-yes]").addEventListener("click", () => {
    if (!incoming) return;
    onImport();
    try { store.restore(incoming); } catch { return renderBackup(t("backupFailed")); }
    try { sessionStorage.setItem(LOADED, "1"); } catch { /* dann eben ohne Meldung */ }
    history.replaceState(null, "", location.pathname + location.search); // zur Startseite, der Tisch gehört zum alten Stand
    location.reload();
  });

  function renderOverview() {
    $("sumGame").textContent = GAMES.map((g) => g.name).reduce((a, b) => t("pair", a, b));
    const sleeve = currentSleeve(), accessory = currentAccessory();
    const look = [currentDesign(), ...(sleeve.edge ? [sleeve] : []), currentBackground(), ...(accessory.id === "keines" ? [] : [accessory])];
    $("sumDesign").textContent = look.map((item) => item.name).reduce((a, b) => t("pair", a, b));
    $("sumSound").textContent = t("soundShort", store.get("music"), store.get("sound"), store.get("volume"));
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
    // Jeder Abschnitt der Quellen nach dem Alphabet der gewählten Sprache; die Reihenfolge in index.html zählt nicht
    const { compare } = new Intl.Collator(currentLanguage().id), title = (item) => item.querySelector("strong").textContent;
    for (const list of document.querySelectorAll("#settingsDialog .credits")) list.append(...[...list.children].sort((a, b) => compare(title(a), title(b))));
  }

  function renderSound() {
    $("music").checked = store.get("music");
    $("sound").checked = store.get("sound");
    $("volume").value = store.get("volume");
    $("volume").disabled = !store.get("sound") && !store.get("music");
  }
  $("music").addEventListener("change", () => { store.set("music", $("music").checked); applyVolume(); renderSound(); });
  $("sound").addEventListener("change", () => { store.set("sound", $("sound").checked); applyVolume(); loadSounds(); renderSound(); });
  $("volume").addEventListener("input", () => { store.set("volume", +$("volume").value); applyVolume(); });
  $("volume").addEventListener("change", () => { if (store.get("sound")) play("ablegen"); });

  function renderLanguage() {
    fill($("languages"), LANGUAGES.map((l) => {
      const b = segment(l.name, l === currentLanguage(), () => {
        store.set("language", l.id);
        applyLanguage();
        buildGames();
        go("sprache"); // auch der Titel wechselt die Sprache
        onLanguage();
      });
      b.lang = l.id;
      return b;
    }));
  }

  const render = { "": renderOverview, spiel: () => renderGames(onHints), ...Object.fromEntries(GAMES.map((g) => [gamePage(g), () => renderGame(g)])), design: renderDesign, ton: renderSound, sprache: renderLanguage, fortschritt: renderProgress, statistik: renderStats, ueber: renderAbout };
  const go = setupPages($("settingsDialog"), (id) => {
    render[id]?.();
    // Jede Seite beginnt ganz oben, da klebt noch nichts. Eine zuvor gescrollte wüsste das nicht: Verborgen meldet sie kein Scrollen
    for (const h of $("settingsDialog").querySelectorAll(".stuck")) h.classList.remove("stuck");
  });
  buildGames();
  // data-settings: Knopf in einem anderen Dialogblatt, der gleich diese Seite öffnet
  setupSheet($("settingsDialog"), [$("settingsBtn"), $("homeSettingsBtn"), ...document.querySelectorAll("[data-settings]")],
    ({ dataset: { settings } }) => go(settings || "", !!settings));
  stickyHeads($("settingsDialog").querySelector(".sheet-body"), ".page:not([hidden]) h3");
  // In einem anderen Fenster wurde etwas geändert
  addEventListener("storage", () => {
    applyLanguage();
    applyVolume();
    applyAll();
    buildGames();
    if ($("settingsDialog").open) go(document.querySelector("#settingsDialog .page:not([hidden])").dataset.page);
    onLanguage();
  });
  // Nach dem Import und dem Neuladen geht es dort weiter, wo man war
  let loaded = false;
  try {
    loaded = !!sessionStorage.getItem(LOADED);
    sessionStorage.removeItem(LOADED);
  } catch { /* kein Speicher */ }
  if (loaded) {
    go("fortschritt");
    renderBackup(t("backupLoaded"));
    addEventListener("load", () => openSheet($("settingsDialog"), { sound: null }), { once: true }); // route() in app.js schließt vorher alle Dialoge
  }
  $("galleryBtn").addEventListener("click", () => openViewer(DECK, { browse: true }));
  for (const [id, reset] of [["resetWins", store.resetWins], ["resetEarned", store.resetAchievements]]) {
    setupConfirm($(id), $(`${id}Confirm`), () => { reset(); applyAll(); onReset(); renderProgress(); });
  }
}
