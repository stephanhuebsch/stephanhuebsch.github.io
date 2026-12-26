// Shop: Karten, Hüllen, Hintergründe, Zubehör, Profilbilder und App-Icons zum Kaufen. Er zeigt nur, was man noch nicht hat; was man hat,
// steht unter Einstellungen, Design, zur Wahl, dazu die eigenen Decks, s. renderOwned(). Geöffnet wird er auf der Startseite und dort.
// Was es gibt und was es kostet, steht in designs.js
import { DECK, cardById } from "./cards.js";
import { ACCESSORIES, APP_ICONS, AVATARS, BACKGROUNDS, DESIGNS, SLEEVES, TESTING, applyBackground, applyIcon, applyTheme, applyWorn, backgroundPreview, buy, currentAccessory, currentAvatar, currentBackground, currentDesign, currentIcon, currentSleeve, icon, isBlack, isOpen, loadDesign, newDeck, openDesigns, ownDecks, renderBack, renderFace } from "./designs.js";
import { t } from "./i18n.js";
import { lights, wander, wideLights } from "./lights.js";
import { picture } from "./portrait.js";
import { IOS, closeSheet, dragRow, element, fill, openSheet, setupSheet, stickyHeads } from "./sheet.js";
import { play } from "./sound.js";
import { openViewer } from "./viewer.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const file = (path) => new URL(`../${path}`, import.meta.url);
const CRANE = cardById("01-hikari");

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
  b.addEventListener("click", () => { b.focus(); if (open) onPick(item, note, b.getAttribute("aria-pressed") === "true"); else onBuy(item, preview); });
  return b;
}

// Bild über einem Eintrag der Auswahl; mehrere liegen übereinander, das erste zuoberst
function swatch(urls, className = "") {
  const s = document.createElement("span");
  s.className = `choice-swatch ${className}`;
  s.style.backgroundImage = urls.map((url) => `url("${url}")`).join();
  return s;
}

// Hintergrund. Wechselt er jeden Monat, stehen vier Jahreszeiten nebeneinander, die laufende zuerst
function scenery(b) {
  if (!b.monthly) return swatch([...(b.zones ? [file("backgrounds/plaetze.svg")] : []), backgroundPreview(b)]);
  const s = swatch([], "seasons");
  s.append(...[0, 3, 6, 9].map((later) => { const part = document.createElement("span"); part.style.backgroundImage = `url("${backgroundPreview(b, later)}")`; return part; }));
  return s;
}

// Karte in einer Hülle: vorn die Rückseite, dahinter schaut die Vorderseite hervor; beide im gewählten Design
function sleeved(sleeve) {
  const s = swatch([backgroundPreview(currentBackground())], "sleeves");
  s.append(renderFace(CRANE, undefined, false, sleeve), renderBack(currentDesign(), sleeve));
  return s;
}

// Profilbild auf dem gewählten Hintergrund; ohne eines steht am Tisch nur „Du“
function faced(avatar) {
  const s = swatch([backgroundPreview(currentBackground())], "avatar");
  s.append(avatar.face ? picture(avatar.face) : element("span", { className: "nobody" }, t("you")));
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

// Liefert applyAll(): alles Gewählte anwenden, nachdem sich der Spielstand geändert hat · refresh(): neu zeichnen, was davon offen ist ·
// showOwned(): die Reihen unter Einstellungen, Design
export function setupShop({ onDesign, onAccessory, onAvatar }) {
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
    refresh();
    onDesign();
  }

  // Je Abschnitt: Liste, Gewähltes, Bild und was beim Wählen geschieht
  const SECTIONS = {
    sleeves: [SLEEVES, currentSleeve, sleeved, "sleeve", onDesign],
    backgrounds: [BACKGROUNDS, currentBackground, scenery, "background", applyBackground],
    accessories: [ACCESSORIES, currentAccessory, (a) => swatch([...(a.free ? [] : [file(`backgrounds/tablett/${a.id}-links.svg`)]), backgroundPreview(currentBackground())], "accessory"), "accessory", onAccessory],
    avatars: [AVATARS, currentAvatar, faced, "avatar", onAvatar],
    icons: [APP_ICONS, currentIcon, (i) => swatch([file(`icons/${i.id}/hell.svg`)], "app-icon"), "icon", applyIcon],
  };

  // Was es in einem Abschnitt noch zu kaufen gibt; nichts mehr: dann steht das da
  const allBought = () => element("p", { className: "all-bought" }, icon("check"), t("allBought"));
  const offers = (list, build) => list.filter((item) => !isOpen(item)).map(build);

  function render() {
    $("purse").replaceChildren(icon("coins"), t("coins", store.get("coins")));
    for (const group of $("designs").querySelectorAll("[data-group]")) {
      const left = offers(DESIGNS.filter((d) => d.group === group.dataset.group), (d) => designChoice(d, false, null, askBuy));
      fill(group, left);
      group.hidden = group.previousElementSibling.hidden = !left.length; // samt Überschrift
    }
    $("designsBought").replaceChildren(...(DESIGNS.every(isOpen) ? [allBought()] : []));
    for (const [id, [list, , picture]] of Object.entries(SECTIONS)) {
      const left = offers(list, (item) => choice(item, false, picture(item), null, askBuy));
      fill($(id), left.length ? left : [allBought()]);
    }
    $("testBox").hidden = !TESTING;
    $("testOpen").checked = store.get("testOpen");
  }

  // Eine Reihe behält jeden Eintrag, an dem sich nichts geändert hat als höchstens, ob er gewählt ist. Ein neuer wäre einen Augenblick lang
  // anders breit und ohne Bild; wechselte man schnell hin und her, ruckelte das ganze Fenster
  const looks = (e) => e.outerHTML.replace(/ aria-pressed="\w+"/, "");
  const press = (e, on) => { if (e?.matches("[aria-pressed]")) e.setAttribute("aria-pressed", String(on)); };
  function renew(row, choices) {
    const old = [...row.children];
    if (old.length !== choices.length) return fill(row, choices);
    const kept = choices.map((c, i) => {
      if (looks(c) !== looks(old[i])) return c;
      press(old[i], c.getAttribute("aria-pressed"));
      return old[i];
    });
    if (kept.some((c, i) => c !== old[i])) fill(row, kept);
  }
  // Reihen mit Decks: Jedes Deck hat nur ein Bild (s. js/lights.js), ein zweiter Knopf nähme es dem ersten weg. Darum erst bauen, wenn sich
  // an den Decks etwas geändert hat oder ihre Bilder inzwischen woanders gebraucht wurden
  const built = new Map(); // Reihe → woraus sie gebaut ist
  function renewDecks(row, decks, now, build) {
    const from = [t("deckNew"), openDesigns().length, ...decks, ...decks.map((d) => d.name)], before = built.get(row);
    const buttons = [...row.querySelectorAll(".choice[data-id]")];
    if (before?.length !== from.length || from.some((x, i) => x !== before[i]) || buttons.some((b) => !b.querySelector(".choice-cards"))) {
      built.set(row, from);
      return fill(row, build());
    }
    buttons.forEach((b, i) => {
      press(b, b.dataset.id === now);
      if (decks[i].complete !== false) b.querySelector(".choice-note").textContent = ""; // „Lädt“ oder „kein Netz“ von vorhin
    });
  }

  // Einstellungen, Design: je Abschnitt eine Reihe zum Wischen mit allem, was man hat. Gibt es nichts zu wählen, fehlt der Abschnitt
  function renderOwned() {
    const now = currentDesign().id, mine = ownDecks();
    for (const row of document.querySelectorAll("[data-owned]")) {
      const { owned } = row.dataset;
      if (owned === "designs") renewDecks(row, openDesigns(), now, () => openDesigns().map((d) => designChoice(d, d.id === now, pickDesign)));
      else if (owned === "own") renewDecks(row, mine, now, () => [...mine.map((d) => ownChoice(d, d.id === now, pickDesign, (design) => editDeck(design.deck))), addChoice(() => editDeck(newDeck()))]);
      else {
        const [list, current, picture, key, apply] = SECTIONS[owned], { id } = current();
        renew(row, list.filter(isOpen).map((item) => choice(item, item.id === id, picture(item), (x, _, active) => { if (active) return; store.set(key, x.id); refresh(); apply(); })));
      }
      row.hidden = row.children.length < 2 && owned !== "own";
      if (SECTIONS[owned]) row.closest("section").hidden = row.hidden; // bei den Karten steht noch mehr
    }
    $("blackNote").hidden = !isBlack();
    $("iconNote").textContent = t(IOS ? "iconNoteIos" : "iconNote");
  }
  // Beim Öffnen der Seite: das Gewählte in Sicht rücken
  function showOwned() {
    renderOwned();
    for (const row of document.querySelectorAll("[data-owned]")) {
      const on = row.querySelector("[aria-pressed='true']");
      if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    }
  }
  const ownedVisible = () => !!document.querySelector("#settingsDialog[open] [data-page='design']:not([hidden])");
  function refresh() {
    if ($("shopDialog").open) render();
    if (ownedVisible()) renderOwned();
  }

  const editDeck = (deck) => openViewer(DECK, { build: deck, onClose: refresh });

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
    $("shopNote").textContent = "";
    if (item.kind === "design") pickDesign(item, $("shopNote")); // gekauft heißt auch gleich gewählt
    else {
      const [, , , key, apply] = Object.values(SECTIONS).find(([list]) => list.includes(item));
      store.set(key, item.id);
      apply();
    }
    refresh(); // im Shop steht es jetzt nicht mehr
    $("shopDialog").querySelector("[data-close]").focus({ preventScroll: true });
  });
  $("buyCancel").addEventListener("click", () => closeSheet($("buyDialog")));
  $("buyDialog").addEventListener("click", (e) => { if (e.target === $("buyDialog")) closeSheet($("buyDialog")); });
  $("buyDialog").addEventListener("cancel", (e) => { e.preventDefault(); closeSheet($("buyDialog")); });

  function applyAll() {
    applyTheme();
    applyWorn();
    applyIcon();
    onAccessory();
    onAvatar();
    onDesign();
  }
  $("testOpen").addEventListener("change", () => { store.set("testOpen", $("testOpen").checked); render(); applyAll(); });
  $("testCoins").addEventListener("click", () => { store.earn(500); play("muenzen"); render(); });

  setupSheet($("shopDialog"), [$("shopBtn"), ...document.querySelectorAll("[data-shop]")], () => { $("shopNote").textContent = ""; render(); });
  document.querySelectorAll("[data-owned]").forEach(dragRow);
  stickyHeads($("shopDialog").querySelector(".sheet-body"), "h3");
  $("collectionBtn").addEventListener("click", () => openViewer(DECK, { browse: true })); // auf der Startseite
  return { applyAll, refresh, showOwned };
}
