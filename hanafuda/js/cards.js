// Das Hanafuda-Deck: 12 Monate mit je 4 Karten. Die id ist zugleich der Dateiname des
// Kartenbilds in vendor/cards-mantia/.
//
// type: hikari (Licht, 20) · tane (Tier/Gegenstand, 10) · tanzaku (Schleife, 5) · kasu (1)
// ribbon: poem (rot mit Gedicht) · red · blue
import { t } from "./i18n.js";

export const TYPES = {
  hikari: { kanji: "光", points: 20 },
  tane: { kanji: "種", points: 10 },
  tanzaku: { kanji: "短", points: 5 },
  kasu: { kanji: "カス", points: 1 },
};

export const MONTHS = [
  { kanji: "松", number: "一", color: "#2f6b46", icon: "tree-pine" },
  { kanji: "梅", number: "二", color: "#b5304f", icon: "flower" },
  { kanji: "桜", number: "三", color: "#cf5d86", icon: "cherry" },
  { kanji: "藤", number: "四", color: "#6d4f9e", icon: "grape" },
  { kanji: "菖蒲", number: "五", color: "#3a55a4", icon: "sprout" },
  { kanji: "牡丹", number: "六", color: "#a8265f", icon: "flower-2" },
  { kanji: "萩", number: "七", color: "#8a4a2b", icon: "clover" },
  { kanji: "芒", number: "八", color: "#55606b", icon: "wheat" },
  { kanji: "菊", number: "九", color: "#a97400", icon: "sun" },
  { kanji: "紅葉", number: "十", color: "#bf3a1b", icon: "leaf" },
  { kanji: "柳", number: "十一", color: "#4c7a2a", icon: "leafy-green" },
  { kanji: "桐", number: "十二", color: "#54407c", icon: "tree-deciduous" },
];

// Namen stehen in den Sprachdateien (js/lang/): Motive unter „motif.…“, Monate und Pflanzen als Liste
export const monthName = (c) => t("months")[c.month];
export const plantName = (c) => t("plants")[c.month];
export const motifName = (c) => t(`motif.${c.motif}`);
export const typeName = (c) => t(`type.${c.type}`);

// Je Monat: [Typ, Motiv, Kanji, Symbol] bzw. [tanzaku, Farbe]; der Rest sind Kasu
const SPECIAL = [
  [["hikari", "kranich", "鶴", "origami"], ["tanzaku", "poem"]],
  [["tane", "buschsaenger", "鶯", "bird"], ["tanzaku", "poem"]],
  [["hikari", "vorhang", "幕", "tent"], ["tanzaku", "poem"]],
  [["tane", "kuckuck", "鵑", "feather"], ["tanzaku", "red"]],
  [["tane", "bruecke", "橋", "bridge"], ["tanzaku", "red"]],
  [["tane", "schmetterlinge", "蝶", "bug"], ["tanzaku", "blue"]],
  [["tane", "eber", "猪", "piggy-bank"], ["tanzaku", "red"]],
  [["hikari", "vollmond", "月", "moon"], ["tane", "wildgaense", "雁", "bird"]],
  [["tane", "sakeschale", "盃", "wine"], ["tanzaku", "blue"]],
  [["tane", "hirsch", "鹿", "paw-print"], ["tanzaku", "blue"]],
  [["hikari", "dichter", "雨", "umbrella"], ["tane", "schwalbe", "燕", "feather"], ["tanzaku", "red"]],
  [["hikari", "phoenix", "鳳", "flame"]],
];

export const DECK = SPECIAL.flatMap((special, i) => {
  const mm = String(i + 1).padStart(2, "0");
  const cards = special.map(([type, a, kanji, icon]) => type === "tanzaku"
    ? { id: `${mm}-tanzaku`, month: i, type, ribbon: a, motif: a }
    : { id: `${mm}-${type}`, month: i, type, motif: a, kanji, icon });
  const kasu = 4 - special.length;
  for (let n = 1; n <= kasu; n++) {
    cards.push({ id: kasu === 1 ? `${mm}-kasu` : `${mm}-kasu-${n}`, month: i, type: "kasu", motif: "kasu", icon: kasu === 1 ? "zap" : null });
  }
  return cards;
});

export const cardById = (id) => DECK.find((c) => c.id === id);

export const cardLabel = (c) => `${plantName(c)}, ${motifName(c)} (${monthName(c)})`;

// Fisher-Yates, ohne das Original zu verändern
export function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
