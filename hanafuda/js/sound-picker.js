// Nur zum Testen, solange TESTING in js/designs.js gilt: Klänge im laufenden Spiel auswählen. Das Fenster liegt über
// dem Tisch, lässt sich verschieben und zeigt, was zuletzt zu hören war. Nur auf Deutsch.
import { icon } from "./designs.js";
import { SOUNDS, choose, chosen, onPlay, undecided } from "./sound.js";
import * as store from "./store.js";

const NAMES = {
  greifen: "Karte greifen", ablegen: "Karte ablegen", nehmen: "Karten einsammeln", stapel: "Gewonnene zur Seite legen", zurueck: "Karte gleitet zurück",
  austeilen: "Karte austeilen", umdrehen: "Karte aufdecken", koikoi: "Koi-Koi!", muenzen: "Münzen bekommen", erfolg: "Erfolg geschafft", kaufen: "Etwas kaufen",
  knopf: "Knopf drücken", auf: "Fenster öffnen", zu: "Fenster schließen", wahl: "Auswählen, umschalten", gehtnicht: "Geht nicht",
  mischen: "Karten mischen", kombination: "Neue Kombination", rundegewonnen: "Runde gewonnen", rundeverloren: "Runde verloren",
  siegpartie: "Partie gewonnen", niederlagepartie: "Partie verloren",
};
const RECENT = 5; // so viele zuletzt gehörte Klänge stehen zur Auswahl

const el = (tag, className, ...content) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...content);
  return e;
};
const button = (className, label, onClick, ...content) => {
  const b = el("button", className, ...content);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
};

let opener, panel, select, numbers, name, recentRow;
let recent = [];

function show(id) {
  select.value = id;
  const list = SOUNDS[id], now = chosen(id);
  numbers.replaceChildren(...[...list, ["Kein Ton"]].map(([label], i) => {
    const n = i === list.length ? 0 : i + 1;
    const b = button("", n ? `${n}, ${label}` : label, () => { choose(id, n); show(id); numbers.querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); }, n ? String(n) : "aus");
    b.setAttribute("aria-pressed", String(n === now));
    return b;
  }));
  name.textContent = now ? list[now - 1][0] : "Kein Ton";
  drawRecent();
}

function drawRecent() {
  recentRow.replaceChildren(...recent.map((id) => {
    const b = button("", "", () => show(id), NAMES[id]);
    b.setAttribute("aria-pressed", String(id === select.value));
    return b;
  }));
}

const text = () => Object.keys(NAMES).filter(undecided).map((id) => `${NAMES[id]}: ${chosen(id) ? `${chosen(id)} (${SOUNDS[id][chosen(id) - 1][0]})` : "kein Ton"}`).join("\n");

async function copy(e) {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(text()); b.textContent = "Kopiert"; } catch { prompt("Meine Auswahl", text()); }
  setTimeout(() => { b.textContent = "Kopieren"; }, 1500);
}

function open(yes) {
  panel.hidden = !yes;
  opener.hidden = yes || !store.get("soundPicker");
  if (yes) show(select.value);
}

// An jeder Stelle ohne Knopf anfassen und verschieben; das Fenster bleibt ganz im Bild
function movable() {
  let grip = null;
  panel.addEventListener("pointerdown", (e) => {
    e.stopPropagation(); // sonst gilt es am Tisch als Klick daneben, und die gewählte Karte legt sich wieder hin
    if (e.target.closest("button, select") || e.button !== 0) return;
    const r = panel.getBoundingClientRect();
    grip = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top };
    panel.setPointerCapture(e.pointerId);
  });
  const put = (x, y) => {
    panel.style.left = `${Math.max(4, Math.min(innerWidth - panel.offsetWidth - 4, x))}px`;
    panel.style.top = `${Math.max(4, Math.min(innerHeight - panel.offsetHeight - 4, y))}px`;
    panel.style.right = "auto";
  };
  panel.addEventListener("pointermove", (e) => { if (grip?.id === e.pointerId) put(e.clientX - grip.x, e.clientY - grip.y); });
  for (const type of ["pointerup", "pointercancel"]) panel.addEventListener(type, () => { grip = null; });
  addEventListener("resize", () => { if (panel.style.left && !panel.hidden) put(panel.offsetLeft, panel.offsetTop); });
}

export const refreshSoundPicker = () => { if (panel) open(!panel.hidden && store.get("soundPicker")); };

export function setupSoundPicker() {
  // Was auf der früheren Testseite sounds.html gewählt war, gilt als Anfang
  if (!Object.keys(store.get("soundChoice")).length) {
    try {
      const old = JSON.parse(localStorage.getItem("hanafuda-sounds")) || {};
      store.set("soundChoice", Object.fromEntries(Object.entries(old).filter(([id, n]) => SOUNDS[id] && undecided(id) && Number.isInteger(n))));
    } catch { /* dann eben die Voreinstellung */ }
  }
  const ids = Object.keys(NAMES).filter(undecided);
  select = el("select", "", ...ids.map((id) => new Option(NAMES[id], id)));
  select.setAttribute("aria-label", "Aktion");
  select.addEventListener("change", () => show(select.value));
  numbers = el("div", "sound-numbers");
  name = el("p", "sound-name");
  recentRow = el("div", "sound-recent");
  const copyBtn = button("sound-copy", "", copy, "Kopieren");
  panel = el("aside", "sound-picker",
    el("div", "sound-head", select, copyBtn, button("icon-btn", "Schließen", () => open(false), icon("x"))),
    numbers, name, el("p", "sound-label", "Zuletzt gehört"), recentRow);
  panel.setAttribute("aria-label", "Klänge auswählen");
  opener = button("icon-btn sound-picker sound-opener", "Klänge auswählen", () => open(true), icon("volume-2"));
  opener.addEventListener("pointerdown", (e) => e.stopPropagation());
  document.body.append(opener, panel);
  movable();
  open(false);
  onPlay((id) => {
    if (!undecided(id) || recent[0] === id) return;
    recent = [id, ...recent.filter((x) => x !== id)].slice(0, RECENT);
    if (!panel.hidden) drawRecent();
  });
}
