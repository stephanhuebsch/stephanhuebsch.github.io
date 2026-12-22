// Das Hanafuda-Deck: 12 Monate mit je 4 Karten. Die id ist zugleich der Dateiname des
// Kartenbilds in vendor/cards-mantia/.
//
// type: hikari (Licht, 20) · tane (Tier/Gegenstand, 10) · tanzaku (Schleife, 5) · kasu (1)
// ribbon: poem (rot mit Gedicht) · red · blue

export const TYPES = {
  hikari: { name: "Licht", kanji: "光", points: 20 },
  tane: { name: "Tane", kanji: "種", points: 10 },
  tanzaku: { name: "Schleife", kanji: "短", points: 5 },
  kasu: { name: "Kasu", kanji: "カス", points: 1 },
};

export const MONTHS = [
  { name: "Januar", plant: "Kiefer", kanji: "松", number: "一", color: "#2f6b46", icon: "tree-pine" },
  { name: "Februar", plant: "Pflaume", kanji: "梅", number: "二", color: "#b5304f", icon: "flower" },
  { name: "März", plant: "Kirschblüte", kanji: "桜", number: "三", color: "#cf5d86", icon: "cherry" },
  { name: "April", plant: "Glyzinie", kanji: "藤", number: "四", color: "#6d4f9e", icon: "grape" },
  { name: "Mai", plant: "Iris", kanji: "菖蒲", number: "五", color: "#3a55a4", icon: "sprout" },
  { name: "Juni", plant: "Pfingstrose", kanji: "牡丹", number: "六", color: "#a8265f", icon: "flower-2" },
  { name: "Juli", plant: "Buschklee", kanji: "萩", number: "七", color: "#8a4a2b", icon: "clover" },
  { name: "August", plant: "Silbergras", kanji: "芒", number: "八", color: "#55606b", icon: "wheat" },
  { name: "September", plant: "Chrysantheme", kanji: "菊", number: "九", color: "#a97400", icon: "sun" },
  { name: "Oktober", plant: "Ahorn", kanji: "紅葉", number: "十", color: "#bf3a1b", icon: "leaf" },
  { name: "November", plant: "Weide", kanji: "柳", number: "十一", color: "#4c7a2a", icon: "leafy-green" },
  { name: "Dezember", plant: "Paulownie", kanji: "桐", number: "十二", color: "#54407c", icon: "tree-deciduous" },
];

// Je Monat: [Typ, Motiv, Kanji, Symbol] bzw. [tanzaku, Farbe]; der Rest sind Kasu
const SPECIAL = [
  [["hikari", "Kranich und Sonne", "鶴", "origami"], ["tanzaku", "poem"]],
  [["tane", "Buschsänger", "鶯", "bird"], ["tanzaku", "poem"]],
  [["hikari", "Vorhang", "幕", "tent"], ["tanzaku", "poem"]],
  [["tane", "Kuckuck", "鵑", "feather"], ["tanzaku", "red"]],
  [["tane", "Brücke", "橋", "bridge"], ["tanzaku", "red"]],
  [["tane", "Schmetterlinge", "蝶", "bug"], ["tanzaku", "blue"]],
  [["tane", "Eber", "猪", "piggy-bank"], ["tanzaku", "red"]],
  [["hikari", "Vollmond", "月", "moon"], ["tane", "Wildgänse", "雁", "bird"]],
  [["tane", "Sakeschale", "盃", "wine"], ["tanzaku", "blue"]],
  [["tane", "Hirsch", "鹿", "paw-print"], ["tanzaku", "blue"]],
  [["hikari", "Dichter im Regen", "雨", "umbrella"], ["tane", "Schwalbe", "燕", "feather"], ["tanzaku", "red"]],
  [["hikari", "Phönix", "鳳", "flame"]],
];

const RIBBONS = { poem: "Rote Gedichtschleife", red: "Rote Schleife", blue: "Blaue Schleife" };

export const DECK = SPECIAL.flatMap((special, i) => {
  const mm = String(i + 1).padStart(2, "0");
  const cards = special.map(([type, a, kanji, icon]) => type === "tanzaku"
    ? { id: `${mm}-tanzaku`, month: i, type, ribbon: a, motif: RIBBONS[a] }
    : { id: `${mm}-${type}`, month: i, type, motif: a, kanji, icon });
  const kasu = 4 - special.length;
  for (let n = 1; n <= kasu; n++) {
    cards.push({ id: kasu === 1 ? `${mm}-kasu` : `${mm}-kasu-${n}`, month: i, type: "kasu", motif: "Kasu", icon: kasu === 1 ? "zap" : null });
  }
  return cards;
});

export const cardById = (id) => DECK.find((c) => c.id === id);

export const cardLabel = (c) => `${MONTHS[c.month].plant}, ${c.motif} (${MONTHS[c.month].name})`;

// Fisher-Yates, ohne das Original zu verändern
export function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
