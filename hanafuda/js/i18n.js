// Sprachen. Neue Sprache: js/lang/en.js übersetzen, hier und in index.html (Import Map) und sw.js eintragen.
// Schrift und Umbruch für Japanisch: style.css, :lang(ja).
// Namen von Kartendesigns, Hintergründen und Icons dürfen höchstens 120 px breit sein, sonst passen sie nicht in ihre Zeile.
// Die deutschen Texte der Seite stehen in index.html; Elemente mit data-t="schlüssel" bekommen in anderen
// Sprachen den Text aus page. Alles, was die Skripte schreiben, holen sie mit t("schlüssel").
import de from "./lang/de.js";
import en from "./lang/en.js";
import ja from "./lang/ja.js";
import * as store from "./store.js";

export const LANGUAGES = [
  { id: "de", name: "Deutsch", texts: de },
  { id: "en", name: "English", texts: en },
  { id: "ja", name: "日本語", texts: ja },
];

// Ohne eigene Wahl gilt die Sprache des Geräts: Deutsch für Deutschland, Österreich und die Schweiz (Firefox
// meldet nur „de“), Japanisch für Geräte auf Japanisch, für alle anderen Englisch
const detect = () => {
  const device = navigator.languages?.[0] || navigator.language || "";
  const id = /^de(-(de|at|ch))?$/i.test(device) ? "de" : /^ja\b/i.test(device) ? "ja" : "en";
  return LANGUAGES.find((l) => l.id === id);
};
export const currentLanguage = () => LANGUAGES.find((l) => l.id === store.get("language")) || detect();

// Manche Texte sind Funktionen, etwa für Einzahl und Mehrzahl: t("wins", 3)
export function t(key, ...values) {
  const text = currentLanguage().texts[key] ?? de[key] ?? key;
  return typeof text === "function" ? text(...values) : text;
}

// Gibt item Felder wie name, die immer in der aktuellen Sprache antworten: localize({ id: "x" }, "design") liest „design.x.name“
export function localize(item, group, fields = ["name"]) {
  for (const f of fields) Object.defineProperty(item, f, { enumerable: true, get: () => t(`${group}.${item.id}.${f}`) });
  return item;
}

// data-t: Inhalt · data-t-label: aria-label und, falls vorhanden, title · data-t-title: Titel einer Dialogseite
const originals = new Map();
export function applyLanguage() {
  const { id, texts } = currentLanguage();
  document.documentElement.lang = id;
  const put = (node, slot, key, read, write) => {
    const seen = originals.get(node) || originals.set(node, {}).get(node);
    seen[slot] ??= read();
    write(texts.page?.[key] ?? seen[slot]);
  };
  for (const n of document.querySelectorAll("[data-t]")) put(n, "html", n.dataset.t, () => n.innerHTML, (v) => { n.innerHTML = v; });
  for (const n of document.querySelectorAll("[data-t-label]")) {
    put(n, "label", n.dataset.tLabel, () => n.getAttribute("aria-label"), (v) => {
      n.setAttribute("aria-label", v);
      if (n.title) n.title = v;
    });
  }
  for (const n of document.querySelectorAll("[data-t-title]")) put(n, "title", n.dataset.tTitle, () => n.dataset.title, (v) => { n.dataset.title = v; });
}
