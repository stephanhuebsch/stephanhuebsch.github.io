import { left, opened, register } from "./back.js";
import { play } from "./sound.js";

export const IOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPads geben sich als Mac aus
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const fades = new WeakMap(); // Dialogblatt → seine Animation
const paths = new WeakMap(); // Dialogblatt mit Seiten → die Ebenen darin, s. back.js
const known = new WeakSet();

// Meldet ein Fenster für die Zurück-Taste an. data-no-back: Es gehört zur Ansicht selbst, zurück führt gleich aus ihr hinaus
function enter(dialog) {
  if (dialog.hasAttribute("data-no-back")) return;
  opened(dialog.id, paths.get(dialog)?.());
  if (known.has(dialog)) return;
  known.add(dialog);
  dialog.addEventListener("close", () => { if (!dialog.open) left(dialog.id); }); // ohne closeSheet() geschlossen, etwa weggewischt
}

export const element = (tag, props, ...content) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...content);
  return e;
};

// Baut eine Gruppe neu auf und lässt den Fokus auf dem gedrückten Knopf
export function fill(group, buttons) {
  const index = [...group.children].findIndex((e) => e.contains(document.activeElement));
  group.replaceChildren(...buttons);
  const now = group.children[index];
  (now?.matches("button") ? now : now?.querySelector("button"))?.focus();
}

// Dialogblätter blenden ein und wachsen dabei ein kleines Stück; beim Schließen läuft das rückwärts, etwas schneller
// modal: false lässt die Seite dahinter benutzbar · sound: Klang dazu, null für keinen · fade: false steht sofort da
export function openSheet(dialog, { modal = true, sound = "auf", fade: fading = true } = {}) {
  if (sound) play(sound);
  fades.get(dialog)?.cancel();
  if (dialog.open) dialog.close(); // schloss sich gerade noch
  if (modal) { dialog.showModal(); enter(dialog); }
  else dialog.show();
  // Zeichnet das Blatt oben die rote Leiste nach (::before), steht sie sofort da, und nur was darunter liegt, blendet ein
  const below = dialog.querySelector("[data-below]"), still = below && getComputedStyle(dialog, "::before").content !== "none";
  const rises = dialog.classList.contains("from-below"); // fährt von unten herein statt aufzugehen
  const fade = (still ? below : dialog).animate(still ? { opacity: [0, 1] } : rises ? { transform: ["translateY(100%)", "none"] } : { opacity: [0, 1], transform: ["scale(.95)", "none"] },
    { duration: calm.matches ? 0 : rises ? 300 : 200, easing: "cubic-bezier(.33, 1, .68, 1)", fill: "backwards" });
  fades.set(dialog, fade);
  if (!fading) return fade.finish(); // beim Schließen läuft sie trotzdem rückwärts
  // Das erste Zeichnen dauert auf schwachen Geräten länger als die ganze Bewegung: erst danach beginnen
  fade.pause();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (fade.playState === "paused") fade.play(); }));
}

export async function closeSheet(dialog) {
  const fade = fades.get(dialog);
  if (!dialog.open || fade.playbackRate < 0) return;
  left(dialog.id);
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

// Füllt das Blatt den Bildschirm, lässt es sich an grip nach unten wegwischen: moving folgt dem Finger, und was dahinter liegt, kommt zum
// Vorschein. Weit genug oder schnell genug, dann schließt es, sonst federt es zurück. backdrop() stellt beim ersten Zug etwas dahinter, oder null:
// { drop(): federt zurück, open(): Das Blatt ist weg; schließt den Dialog }, s. behind() in js/doors.js
export function swipeDown(dialog, grip, moving, backdrop) {
  let from = null; // { id, y, last, at, speed }
  const settle = (to, ms) => {
    const now = moving.style.translate || "0 0";
    moving.style.translate = "";
    return moving.animate({ translate: [now, to] }, { duration: calm.matches ? 0 : ms, easing: "cubic-bezier(.33, 1, .68, 1)", fill: "forwards" });
  };
  grip.addEventListener("pointerdown", (e) => {
    if (from || e.pointerType === "mouse" || !e.isPrimary || dialog.clientWidth < innerWidth) return;
    from = { id: e.pointerId, y: e.clientY, last: e.clientY, at: e.timeStamp, speed: 0 };
    grip.setPointerCapture(e.pointerId); // der Finger darf das Bild verlassen
  });
  grip.addEventListener("pointermove", (e) => {
    if (e.pointerId !== from?.id) return;
    const ms = e.timeStamp - from.at;
    if (!from.back && e.clientY > from.y) from.back = backdrop?.() || null;
    if (ms > 0) from.speed = from.speed * .4 + (e.clientY - from.last) / ms * .6; // Pixel je Millisekunde
    Object.assign(from, { last: e.clientY, at: e.timeStamp });
    moving.style.translate = `0 ${Math.max(0, e.clientY - from.y)}px`;
  });
  const end = async (e) => {
    if (e.pointerId !== from?.id) return;
    const { back } = from, way = from.last - from.y, speed = e.timeStamp - from.at > 90 ? 0 : from.speed; // zuletzt stillgehalten: kein Schwung
    from = null;
    if (way <= 0) { moving.style.translate = ""; back?.drop(); return; }
    const away = e.type === "pointerup" && dialog.open && speed > -.2 && (way > Math.min(130, innerHeight * .25) || (way > 24 && speed > .5));
    if (away && !back) play("zu");
    const slide = settle(away ? "0 100%" : "0 0", away ? 220 : 260);
    await slide.finished.catch(() => {});
    if (!away) back?.drop();
    else if (back) await back.open();
    if (away && dialog.open) dialog.close();
    slide.cancel();
  };
  for (const type of ["pointerup", "pointercancel"]) grip.addEventListener(type, end);
}

// Reihe zum Wischen auch mit der Maus greifen und ziehen; losgelassen läuft sie mit dem Schwung aus. Finger kann der Browser selbst
export function dragRow(row) {
  let from = null; // { id, x, left, last, at, speed, moved }
  let frame = 0, dragged = false;
  row.addEventListener("pointerdown", (e) => {
    cancelAnimationFrame(frame);
    dragged = false;
    const { bottom } = row.getBoundingClientRect(), bar = row.offsetHeight - row.clientHeight; // unten der Rollbalken
    if (e.pointerType !== "mouse" || e.button || row.scrollWidth <= row.clientWidth || e.clientY > bottom - bar) return;
    from = { id: e.pointerId, x: e.clientX, left: row.scrollLeft, last: e.clientX, at: e.timeStamp, speed: 0, moved: false };
  });
  row.addEventListener("pointermove", (e) => {
    if (e.pointerId !== from?.id) return;
    if (!e.buttons) return end(e); // außerhalb losgelassen
    if (!from.moved) {
      if (Math.abs(e.clientX - from.x) < 5) return; // noch ein Klick
      from.moved = true;
      row.setPointerCapture(e.pointerId);
      row.classList.add("dragging");
    }
    const ms = e.timeStamp - from.at;
    if (ms > 0) from.speed = from.speed * .4 + (from.last - e.clientX) / ms * .6; // Pixel je Millisekunde
    Object.assign(from, { last: e.clientX, at: e.timeStamp });
    row.scrollLeft = from.left + from.x - e.clientX;
  });
  function end(e) {
    if (e.pointerId !== from?.id) return;
    let speed = e.timeStamp - from.at > 90 || calm.matches ? 0 : from.speed; // zuletzt stillgehalten: kein Schwung
    dragged = from.moved;
    from = null;
    row.classList.remove("dragging");
    if (!dragged) return;
    let last = performance.now(), at = row.scrollLeft;
    frame = requestAnimationFrame(function roll(now) {
      const ms = Math.min(50, Math.max(0, now - last));
      last = now;
      at += speed * ms;
      speed *= Math.exp(-ms / 260);
      row.scrollLeft = at;
      if (Math.abs(speed) > .02) frame = requestAnimationFrame(roll);
    });
  }
  for (const type of ["pointerup", "pointercancel"]) row.addEventListener(type, end);
  row.addEventListener("wheel", () => cancelAnimationFrame(frame), { passive: true });
  // Nach dem Ziehen ist das Loslassen keine Wahl
  row.addEventListener("click", (e) => { if (dragged && e.detail) { e.stopPropagation(); e.preventDefault(); } dragged = false; }, true);
}

// Gibt eine Datei her. Die installierte App am iPhone kann nichts herunterladen, dort geht es über das Teilen-Menü („In Dateien sichern“, „Drucken“).
// Bricht man dort ab, wirft es einen AbortError
export async function saveFile(file) {
  if (IOS && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] });
  const link = element("a", { href: URL.createObjectURL(file), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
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
  // Die erste gezeigte Seite ist das Blatt selbst, jede weitere eine Ebene tiefer
  paths.set(dialog, () => [dialog.id, ...[...trail.filter((id) => id !== null), current].slice(1).map((id) => `${dialog.id}/${id}`)]);
  function go(id, direct = false) {
    current = id;
    if (!id || direct) trail.length = 0;
    if (direct) trail.push(null);
    for (const p of pages) p.hidden = p.dataset.page !== id;
    dialog.querySelector("h2").textContent = pages.find((p) => !p.hidden).dataset.title;
    back.hidden = !id;
    onShow(id);
    dialog.querySelector(".sheet-body").scrollTop = 0;
    if (dialog.open) enter(dialog);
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

// Dialogblatt: öffnet per Knopf, schließt per X oder Klick daneben. render() füllt es beim Öffnen, close() schließt es.
export function setupSheet(dialog, openers, render, close = () => closeSheet(dialog)) {
  let opener = openers[0];
  const open = () => {
    render(opener);
    openSheet(dialog);
    dialog.querySelector(".sheet-body").scrollTop = 0;
  };
  for (const button of openers) button.addEventListener("click", () => { opener = button; open(); });
  register(dialog.id, {
    back() {
      if (paths.get(dialog)?.().length > 1) dialog.querySelector("[data-back]").click();
      else close();
    },
    reopen(key) {
      if (key !== dialog.id) dialog.querySelector(`.page:not([hidden]) [data-goto="${key.slice(dialog.id.length + 1)}"]`)?.click();
      else if (opener) open();
    },
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) close();
  });
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
}
