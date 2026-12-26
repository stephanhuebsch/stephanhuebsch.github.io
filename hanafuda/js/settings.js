// Einstellungen: Übersicht mit sechs Seiten (Spiel mit einer Seite je Spiel, Design mit allem, was man schon hat, und dem Weg zum Shop, Ton, Sprache, Fortschritt mit Statistik, Über die App mit Quellen und Glossar).
import { forget, settled } from "./back.js";
import { ACHIEVEMENTS, earned } from "./achievements.js";
import { replaceAll } from "./archive.js";
import { pack, unpack } from "./backup.js";
import { cardById } from "./cards.js";
import { DESIGNS, applyTheme, applyWorn, designPreview, icon, isDark, onNight, renderFace } from "./designs.js";
import { LANGUAGES, applyLanguage, currentLanguage, t } from "./i18n.js";
import { copyReport } from "./log.js";
import { ROUNDS } from "./game-rules.js";
import { GAMES } from "./games.js";
import { setupMatches } from "./matches.js";
import { drawCards } from "./rules.js";
import { IOS, element, fill, openSheet, setupConfirm, setupPages, setupSheet, stickyHeads } from "./sheet.js";
import { renderStats } from "./stats.js";
import { applyVolume, loadSounds, play } from "./sound.js";
import * as store from "./store.js";
import { askSway, canSway } from "./sway.js";

const $ = (id) => document.getElementById(id);
const CRANE = cardById("01-hikari");
const LOADED = "hanafuda-geladen"; // Merker über das Neuladen nach dem Import hinweg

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

// Seite „Spiel“: was für alle Spiele gilt, dann je Spiel ein Eintrag, der seine Seite öffnet
function renderGames(onHints) {
  const hints = switchRow("hints", { name: t("hints"), note: t("hintsNote") }, (on) => { store.set("hints", on); onHints(); });
  hints.querySelector("input").checked = store.get("hints");
  $("games").replaceChildren(hints, element("nav", { className: "nav", ariaLabel: t("games") }, ...GAMES.map((g) => {
    const b = element("button", { type: "button", className: "nav-item plain" },
      element("span", {}, element("strong", {}, g.name), element("span", {}, t("presetAndRounds", g.rules.preset().name, g.rules.rounds()))), icon("chevron-right"));
    b.dataset.goto = gamePage(g);
    return b;
  }), ...(DESK.matches ? [keysEntry()] : [])));
}
// Tastenkürzel gibt es nur, wo wohl auch eine Tastatur ist
const DESK = matchMedia("(any-hover: hover) and (any-pointer: fine)");
function keysEntry() {
  const b = element("button", { type: "button", className: "nav-item plain" },
    element("span", {}, element("strong", {}, t("shortcuts")), element("span", {}, t("shortcutsNote"))), icon("chevron-right"));
  b.dataset.goto = "tasten";
  return b;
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
  fill(part(g, "rounds"), ROUNDS.map((n) => segment(String(n), n === game.rounds(), () => { game.setRounds(n); renderGame(g); })));
  for (const c of game.choices) fill(part(g, c.id), c.options.map(([value, text]) => segment(t(text), rules[c.id] === value, () => apply({ ...rules, [c.id]: value }))));
  for (const s of game.switches) part(g, s.id).checked = rules[s.id];
}

const buildGames = () => GAMES.forEach((g) => { buildGame(g); renderGame(g); });

// shop: s. setupShop() · onImport: Gleich wird der Spielstand ersetzt und die Seite neu geladen; bis dahin darf niemand mehr etwas speichern
export function setupSettings({ version, shop, onHints, onLanguage, onReset, onImport, onMatch }) {
  function renderTheme() {
    fill($("themes"), ["hell", "dunkel", "auto"].map((id) => segment(t(`theme.${id}`), id === store.get("theme"), () => setTheme("theme", id))));
    $("blackRow").hidden = !isDark();
    $("black").checked = store.get("black");
  }
  function setTheme(key, value) {
    store.set(key, value);
    applyTheme();
    renderDesign();
    shop.refresh();
  }
  $("black").addEventListener("change", () => setTheme("black", $("black").checked));
  $("worn").addEventListener("change", () => { store.set("worn", $("worn").checked); applyWorn(); });
  $("sway").addEventListener("change", async () => {
    const on = $("sway").checked, allowed = !on || !!(await askSway()); // iOS fragt nach
    store.set("sway", on && allowed);
    $("sway").checked = store.get("sway");
    $("swayDenied").hidden = allowed;
    if (!allowed) $("swayDenied").scrollIntoView({ block: "nearest" }); // steht sonst oft unter dem Rand
  });
  onNight(() => { applyTheme(); renderDesign(); shop.refresh(); }); // das Gerät wechselt zwischen hell und dunkel

  function renderDesign() {
    renderTheme();
    $("worn").checked = store.get("worn");
    $("swayRow").hidden = !canSway();
    $("sway").checked = store.get("sway");
    $("swayDenied").hidden = true;
    $("sumShop").textContent = t("coins", store.get("coins"));
  }

  $("shopDialog").addEventListener("close", () => { renderDesign(); shop.refresh(); }); // dort gekauft und gewählt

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
      incoming = saved;
    } catch (e) {
      play("gehtnicht");
      return renderBackup(t(/^backup/.test(e.message) ? e.message : "backupFailed"));
    }
    $("backupRow").hidden = true;
    $("importConfirm").hidden = false;
    $("importConfirm").querySelector("[data-no]").focus();
  });
  $("importConfirm").querySelector("[data-no]").addEventListener("click", () => { renderBackup(); $("importBtn").focus(); });
  $("importConfirm").querySelector("[data-yes]").addEventListener("click", async () => {
    if (!incoming) return;
    const { state, matches } = incoming;
    incoming = null;
    onImport();
    try { store.restore(state); } catch { return renderBackup(t("backupFailed")); }
    if (matches) await replaceAll(matches); // ältere Sicherungen wissen davon nichts, dann bleiben die hiesigen
    try { sessionStorage.setItem(LOADED, "1"); } catch { /* dann eben ohne Meldung */ }
    forget();
    await settled();
    history.replaceState(null, "", location.pathname + location.search); // zur Startseite, der Tisch gehört zum alten Stand
    location.reload();
  });

  function renderOverview() {
    $("sumGame").textContent = GAMES.map((g) => g.name).reduce((a, b) => t("pair", a, b));
    $("sumDesign").textContent = store.get("worn") ? t("pair", t(`theme.${store.get("theme")}`), document.querySelector("[data-t=worn]").textContent) : t(`theme.${store.get("theme")}`);
    $("sumSound").textContent = t("soundShort", store.get("music"), store.get("sound"), store.get("volume"));
    $("sumLanguage").textContent = currentLanguage().name;
    $("sumProgress").textContent = t("progressShort", store.totals().won, earned().length, ACHIEVEMENTS.length);
  }

  function renderAbout() {
    $("version").textContent = t("version", version);
    $("logStatus").textContent = "";
  }

  function renderSources() {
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

  $("logBtn").addEventListener("click", async () => { $("logStatus").textContent = t(await copyReport() ? "logCopied" : "logFailed"); });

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

  const render = { "": renderOverview, spiel: () => renderGames(onHints), ...Object.fromEntries(GAMES.map((g) => [gamePage(g), () => renderGame(g)])), design: () => { renderDesign(); shop.showOwned(); }, ton: renderSound, sprache: renderLanguage, fortschritt: renderProgress, statistik: renderStats, spiele: setupMatches(onMatch), ueber: renderAbout, quellen: renderSources, glossar: () => drawCards($("settingsDialog").querySelector("[data-page=glossar]")) };
  const go = setupPages($("settingsDialog"), (id) => {
    render[id]?.();
    // Jede Seite beginnt ganz oben, da klebt noch nichts. Eine zuvor gescrollte wüsste das nicht: Verborgen meldet sie kein Scrollen
    for (const h of $("settingsDialog").querySelectorAll(".stuck")) h.classList.remove("stuck");
  });
  buildGames();
  // data-settings: Knopf in einem anderen Dialogblatt, der gleich diese Seite öffnet, auch vom Shop aus, der selbst über den Einstellungen liegen kann
  setupSheet($("settingsDialog"), [$("settingsBtn"), $("homeSettingsBtn"), ...document.querySelectorAll("[data-settings]")],
    ({ dataset: { settings } }) => go(settings || "", !!settings));
  stickyHeads($("settingsDialog").querySelector(".sheet-body"), ".page:not([hidden]) h3");
  // In einem anderen Fenster wurde etwas geändert
  addEventListener("storage", () => {
    applyLanguage();
    applyVolume();
    shop.applyAll();
    shop.refresh();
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
  for (const [id, reset] of [["resetWins", store.resetWins], ["resetEarned", store.resetAchievements]]) {
    setupConfirm($(id), $(`${id}Confirm`), () => { reset(); shop.applyAll(); onReset(); renderProgress(); });
  }
  // Schlägt eine Seite von außen auf, für die Tastenkürzel (js/keys.js)
  return { show(id) { go(id, !!id); openSheet($("settingsDialog")); return true; } };
}
