import { play } from "./sound.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const fades = new WeakMap(); // Dialogblatt → seine Animation

// Dialogblätter blenden ein und wachsen dabei ein kleines Stück; beim Schließen läuft das rückwärts, etwas schneller
// modal: false lässt die Seite dahinter benutzbar · sound: Klang dazu, null für keinen
export function openSheet(dialog, { modal = true, sound = "auf" } = {}) {
  if (sound) play(sound);
  fades.get(dialog)?.cancel();
  if (dialog.open) dialog.close(); // schloss sich gerade noch
  if (modal) dialog.showModal();
  else dialog.show();
  // Zeichnet das Blatt oben die rote Leiste nach (::before), steht sie sofort da, und nur was darunter liegt, blendet ein
  const below = dialog.querySelector("[data-below]"), still = below && getComputedStyle(dialog, "::before").content !== "none";
  const fade = (still ? below : dialog).animate(still ? { opacity: [0, 1] } : { opacity: [0, 1], transform: ["scale(.95)", "none"] },
    { duration: calm.matches ? 0 : 200, easing: "cubic-bezier(.33, 1, .68, 1)", fill: "backwards" });
  fades.set(dialog, fade);
  // Das erste Zeichnen dauert auf schwachen Geräten länger als die ganze Bewegung: erst danach beginnen
  fade.pause();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (fade.playState === "paused") fade.play(); }));
}

export async function closeSheet(dialog) {
  const fade = fades.get(dialog);
  if (!dialog.open || fade.playbackRate < 0) return;
  play("zu");
  if (fade.playState === "paused") { // noch gar nicht zu sehen
    dialog.close();
    fade.cancel();
    return;
  }
  fade.playbackRate = -1.4;
  fade.play(); // von da aus, wo sie gerade ist
  try { await fade.finished; } catch { return; } // abgebrochen: inzwischen wieder geöffnet
  dialog.close();
  fade.cancel();
}

// Zurücksetzen mit Rückfrage: ask ist der Knopf, box die Rückfrage mit [data-yes] und [data-no]
export function setupConfirm(ask, box, onYes) {
  const show = (asking) => { ask.hidden = asking; box.hidden = !asking; };
  ask.addEventListener("click", () => { show(true); box.querySelector("[data-no]").focus(); });
  box.querySelector("[data-no]").addEventListener("click", () => { show(false); ask.focus(); });
  box.querySelector("[data-yes]").addEventListener("click", () => {
    show(false);
    onYes(); // zeichnet neu und blendet ask aus, wenn es nichts mehr zurückzusetzen gibt
    ask.closest("dialog").querySelector("[data-close]").focus();
  });
}

// Seiten in einem Dialogblatt: Knöpfe mit data-goto öffnen .page[data-page], data-back führt zurück zu
// der Seite davor, am Ende zur Übersicht (data-page=""). Der Titel kommt aus data-title. onShow(id) füllt die Seite.
// Liefert go(id, direct); direct: Die Seite wurde aus einem anderen Dialogblatt geöffnet, zurück führt wieder dorthin
export function setupPages(dialog, onShow) {
  const pages = [...dialog.querySelectorAll(".page")];
  const back = dialog.querySelector("[data-back]");
  let current = "";
  const trail = []; // Seiten auf dem Weg hierher, null für ein anderes Dialogblatt
  function go(id, direct = false) {
    current = id;
    if (!id || direct) trail.length = 0;
    if (direct) trail.push(null);
    for (const p of pages) p.hidden = p.dataset.page !== id;
    dialog.querySelector("h2").textContent = pages.find((p) => !p.hidden).dataset.title;
    back.hidden = !id;
    onShow(id);
    dialog.querySelector(".sheet-body").scrollTop = 0;
  }
  dialog.addEventListener("click", (e) => {
    const link = e.target.closest("[data-goto]");
    if (link) { trail.push(current); go(link.dataset.goto); back.focus(); }
    else if (e.target.closest("[data-back]")) {
      if (trail.at(-1) === null) return closeSheet(dialog);
      const from = current;
      go(trail.pop() || "");
      dialog.querySelector(`.page:not([hidden]) [data-goto="${from}"]`).focus();
    }
  });
  return go;
}

// Überschriften, die beim Scrollen oben kleben (s. style.css), werfen einen Schatten auf das, was darunter durchläuft
export function stickyHeads(body, heads) {
  body.addEventListener("scroll", () => {
    const top = body.getBoundingClientRect().top;
    for (const h of body.querySelectorAll(heads)) h.classList.toggle("stuck", body.scrollTop > 0 && h.getBoundingClientRect().top < top + 1);
  }, { passive: true });
}

// Dialogblatt: öffnet per Knopf, schließt per X oder Klick daneben. render() füllt es beim Öffnen.
export function setupSheet(dialog, openers, render) {
  for (const button of openers) {
    button.addEventListener("click", () => {
      render(button);
      openSheet(dialog);
      dialog.querySelector(".sheet-body").scrollTop = 0;
    });
  }
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) closeSheet(dialog);
  });
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); closeSheet(dialog); });
}
