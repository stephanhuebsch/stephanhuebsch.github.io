// Leiste unten im Raster der Kartensammlung: Pfeile zum Deck davor und danach, ein Tipp auf den Namen öffnet die Auswahl mit allen
// Decks, die man hat. Gewechselt wird überall, also auch am Spieltisch. Die Karten im Raster dreht js/viewer.js um
import { currentDesign, loadDesign, loadFaces, openDesigns, ownDecks } from "./designs.js";
import { t } from "./i18n.js";
import { isPhone } from "./layout.js";
import { lights, wander } from "./lights.js";
import { load, note } from "./log.js";
import { closeSheet, element, fill, setupSheet, stickyHeads, swipeDown } from "./sheet.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const FAR = 10; // Pixel: So weit rollt das Raster, bis die Leiste geht oder kommt

const own = () => ownDecks().filter((d) => d.complete); // mit Lücken kann man nicht spielen
const decks = () => [...openDesigns(), ...own()];

// onDeck(dir): Das neue Deck gilt; dir: 1 vorwärts, −1 zurück. Liefert show(on)
export function setupDeckBar(onDeck) {
  const bar = $("deckBar"), grid = $("viewerGrid"), dialog = $("deckDialog");
  let wanted = null; // zuletzt gewähltes Deck, solange es noch lädt; nur dieses gilt
  let last = 0; // wo das Raster stand, als sich die Leiste zuletzt entschied

  function label(deck, note = "") {
    const list = decks();
    $("deckName").textContent = deck.name;
    $("deckNote").textContent = note || t("countOf", list.findIndex((d) => d.id === deck.id) + 1, list.length);
  }

  async function change(deck, dir) {
    wanted = deck;
    note("Deck", deck.id, "gewünscht");
    label(deck);
    if (!calm.matches) $("deckName").animate({ opacity: [0, 1], transform: [`translateX(${dir * 18}px)`, "none"] }, { duration: 220, easing: "cubic-bezier(.2, .9, .3, 1)" });
    const patience = setTimeout(() => { if (wanted === deck) label(deck, t("loading")); }, 250);
    try { await loadDesign(deck); } catch {
      if (wanted !== deck) return;
      wanted = null;
      label(currentDesign(), t("needsNetwork"));
      return;
    } finally { clearTimeout(patience); }
    if (wanted !== deck) return; // inzwischen ein anderes gewählt oder das Raster verlassen
    wanted = null;
    label(deck);
    if (deck.id === currentDesign().id) return;
    store.set("design", deck.id);
    onDeck(dir);
    prepare(true);
    note("Deck", deck.id, "liegt auf", load());
  }

  // Das Deck davor und danach; am Ende geht es vorn weiter
  const beside = (dir) => {
    const list = decks(), at = list.findIndex((d) => d.id === (wanted || currentDesign()).id);
    return list[(at + dir + list.length) % list.length];
  };
  const step = (dir) => change(beside(dir), dir);

  // Liegt das Raster still, kommen schon die beiden Decks daneben, damit die Pfeile nicht warten lassen. Am Desktop auch entpackt, am Handy
  // wäre das zu viel Speicher (etwa 50 MB je Deck)
  let timer = 0, near = []; // near: Solange jemand die Bilder hält, bleiben sie entpackt
  function prepare(on) {
    clearTimeout(timer);
    near = [];
    if (!on || navigator.connection?.saveData) return;
    timer = setTimeout(async () => {
      const mine = near;
      for (const dir of [1, -1]) {
        const faces = await loadFaces(beside(dir)).catch(() => []);
        if (near !== mine) return;
        if (isPhone()) continue;
        near.push(...faces);
        await Promise.allSettled(faces.map((img) => img.decode()));
      }
    }, 1000);
  }
  $("deckPrev").addEventListener("click", () => step(-1));
  $("deckNext").addEventListener("click", () => step(1));

  // Auswahl mit allen Decks
  function choice(deck) {
    const box = lights(deck), now = currentDesign().id;
    const b = element("button", { type: "button", className: "choice" }, box, element("span", { className: "choice-name" }, deck.name));
    b.setAttribute("aria-pressed", String(deck.id === now));
    b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") wander(box); });
    b.addEventListener("click", () => {
      const list = decks().map((d) => d.id);
      closeSheet(dialog);
      change(deck, list.indexOf(deck.id) < list.indexOf(now) ? -1 : 1);
    });
    return b;
  }
  setupSheet(dialog, [$("deckNow")], () => {
    fill($("deckChoices"), openDesigns().map(choice));
    fill($("deckOwn"), own().map(choice));
    $("deckOwn").hidden = $("deckOwnTitle").hidden = !own().length;
  });
  $("deckNow").addEventListener("click", () => { // nach dem Öffnen: das Gewählte in Sicht
    const on = dialog.querySelector("[aria-pressed='true']");
    on?.scrollIntoView({ block: "center" });
    on?.focus({ preventScroll: true });
  });
  stickyHeads(dialog.querySelector(".sheet-body"), "h4");
  swipeDown(dialog, $("deckTitle"), dialog);

  // Beim Hinunterscrollen macht die Leiste den Karten Platz, beim Hinaufscrollen und ganz unten ist sie wieder da
  grid.addEventListener("scroll", () => {
    const end = grid.scrollHeight - grid.clientHeight, at = Math.max(0, Math.min(end, grid.scrollTop)); // iOS federt über die Enden hinaus
    if (at < 8 || at > end - 8) bar.classList.remove("away");
    else if (Math.abs(at - last) < FAR) return;
    else bar.classList.toggle("away", at > last);
    last = at;
  }, { passive: true });
  bar.addEventListener("focusin", () => { if (bar.querySelector(":focus-visible")) bar.classList.remove("away"); });

  $("viewer").addEventListener("close", () => prepare(false)); // gibt den Speicher frei

  // Mit nur einem Deck gibt es nichts zu wechseln
  return function show(on) {
    on &&= decks().length > 1;
    wanted = null;
    $("viewer").classList.toggle("with-decks", on);
    bar.classList.remove("away");
    last = grid.scrollTop;
    if (on) label(currentDesign());
    prepare(on);
  };
}
