/* Lernen – Zahlen, Buchstaben & Formen
   Hash-Routen: #/  ·  #/zahlen  ·  #/zahlen/3  (Level 3)  ·  #/buchstaben/…   */
"use strict";

/* ---------- Einstellungen ---------- */

// Fragen pro Level: in den Einstellungen wählbar (2–10). Ein laufendes Level behält seine
// Zahl (session.total); eine Änderung gilt ab dem nächsten Start.
const QUESTIONS = { min: 2, max: 10, standard: 5 };
const clampQuestions = (n) => Math.min(QUESTIONS.max, Math.max(QUESTIONS.min, Math.round(+n) || QUESTIONS.standard));
const questionsPerLevel = () => clampQuestions(store.get("questions", QUESTIONS.standard));

/* ---------- Daten ---------- */

// Zählbare Dinge
const THINGS = [
  "house", "star", "heart", "apple", "cat", "dog",
  "fish", "bird", "flower", "car", "tree-deciduous", "cloud",
  "umbrella", "ship", "rabbit", "snail", "carrot", "cherry",
  "leaf", "egg", "duck", "turtle", "rocket", "gift",
  "cookie", "bell", "crown", "shell", "bug", "lollipop",
  "book", "pencil", "flame", "feather", "tree-palm", "rose",
  "flag", "panda", "paw-print", "milk", "tractor", "truck",
  "scooter", "plane", "bone", "droplet", "scissors", "glasses",
  "camera", "guitar", "backpack", "balloon", "egg-fried", "train-front",
].map((icon) => ({ icon }));

// Wörter mit Bild: [Wort, Icon, Synonyme]. short = kurz genug für „Kurze Wörter“ / Lückenwort.
// Synonyme sind andere Wörter, die ein Kind für dasselbe Bild sagen könnte (BERG → HÜGEL):
// ihr Anfangsbuchstabe ist bei den Anlauten keine falsche Antwort, und bei „Kurze Wörter“
// steht kein Synonym als falsche Antwort daneben (z. B. nie ROSE neben BLUME).
// Für Anlaute fallen Wörter mit Doppellaut am Anfang weg (AUTO, EI …).
const WORDS = [
  ["HAUS", "house"], ["BAUM", "tree-deciduous"], ["AUTO", "car"], ["MOND", "moon"],
  ["HUND", "dog"], ["HASE", "rabbit", ["KANINCHEN"]], ["ENTE", "duck"], ["EI", "egg"], ["BUS", "bus"],
  ["STERN", "star"], ["HERZ", "heart"], ["ZELT", "tent"], ["KEKS", "cookie"], ["OHR", "ear"],
  ["AUGE", "eye"], ["HAND", "hand"], ["EIS", "ice-cream-cone"], ["RAD", "bike", ["FAHRRAD"]],
  ["SONNE", "sun"], ["FISCH", "fish"], ["KATZE", "cat"], ["BLUME", "flower"],
  ["KRONE", "crown"], ["PIZZA", "pizza"], ["WOLKE", "cloud"], ["BLATT", "leaf"],
  ["APFEL", "apple"], ["ANKER", "anchor"], ["BANANE", "banana"], ["GLOCKE", "bell"],
  ["KUCHEN", "cake", ["TORTE"]], ["RAKETE", "rocket"], ["TROMMEL", "drum"], ["TRAUBE", "grape", ["WEINTRAUBE"]],
  ["MUSCHEL", "shell"], ["GESCHENK", "gift", ["PAKET"]], ["KAROTTE", "carrot", ["MÖHRE"]], ["LUTSCHER", "lollipop"],
  ["TÜR", "door-closed"], ["KÄSE", "cheese"], ["KÄFER", "bug"], ["SCHLÜSSEL", "key"],
  ["BERG", "mountain", ["HÜGEL"]], ["BETT", "bed"], ["BUCH", "book"], ["BURG", "castle", ["SCHLOSS"]],
  ["SOFA", "sofa", ["COUCH"]], ["LAMPE", "lamp", ["LICHT"]], ["MILCH", "milk", ["FLASCHE"]], ["SUPPE", "soup"],
  ["FEUER", "flame", ["FLAMME"]], ["FEDER", "feather"], ["PALME", "tree-palm", ["BAUM"]], ["ROSE", "rose", ["BLUME"]],
  ["REGEN", "cloud-rain", ["WOLKE"]], ["STIFT", "pencil", ["BLEISTIFT"]], ["FAHNE", "flag", ["FLAGGE"]],
  ["POKAL", "trophy"], ["PANDA", "panda", ["BÄR"]], ["PFOTE", "paw-print", ["TATZE"]], ["ZUG", "train-front", ["BAHN"]],
  ["TRAKTOR", "tractor", ["BULLDOG"]], ["LASTER", "truck", ["LKW"]], ["ROLLER", "scooter"],
  ["FLUGZEUG", "plane", ["FLIEGER"]], ["KNOCHEN", "bone"], ["TROPFEN", "droplet", ["WASSER"]],
  ["SCHERE", "scissors"], ["PINSEL", "paintbrush"], ["LINEAL", "ruler"], ["BRILLE", "glasses"],
  ["KAMERA", "camera", ["FOTOAPPARAT"]], ["TELEFON", "phone"], ["GITARRE", "guitar"], ["RUCKSACK", "backpack"],
  ["BALLON", "balloon", ["LUFTBALLON"]], ["REGENBOGEN", "rainbow"], ["BADEWANNE", "bath", ["WANNE"]],
  ["SPIEGELEI", "egg-fried", ["EI"]],
].map(([word, icon, syn = []]) => ({ word, icon, syn, avoid: syn.map((s) => s[0]), short: word.length <= 5 }));
// Zwei Wörter sind für dasselbe Bild austauschbar, wenn eines das andere als Synonym nennt
const synonyms = (a, b) => a.syn.includes(b.word) || b.syn.includes(a.word);
const ANLAUT_WORDS = WORDS.filter((w) => !/^(EI|EU|AU)/.test(w.word));

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");      // Alphabet-Reihenfolge (ABC-Reihe)
const LETTERS = [...ABC, "Ä", "Ö", "Ü"];                     // alle Buchstaben, mit Umlauten
const VOWELS = ["A", "E", "I", "O", "U"];
/* Bekannte Buchstaben: in den Einstellungen wählbar. Kennt ein Kind erst einige Buchstaben,
   verwenden die Buchstaben-Levels nur diese (Bilder ohne Schrift dürfen auch andere zeigen).
   Reicht die Auswahl für ein Level oder eine Stufe nicht, ist es ausgegraut: ok() = false.
   Gespeichert als Liste großer Buchstaben; kein Eintrag = alle. */
const knownLetters = () => { const k = store.get("letters", null); return Array.isArray(k) ? LETTERS.filter((l) => k.includes(l)) : LETTERS; };
const knownWord = (w, K) => [...w.word].every((c) => K.includes(c));
// Leicht verwechselbare Buchstaben
const LOOKALIKES = [
  ["b", "d", "p", "q"], ["M", "W", "N"], ["E", "F", "L"], ["O", "Q", "C", "G"],
  ["n", "u", "m"], ["i", "l", "j"], ["P", "R", "B"], ["V", "W", "Y"], ["h", "n", "k"], ["S", "Z", "N"],
  ["a", "ä", "o", "ö"], ["U", "Ü", "O", "Ö"],
];

/* ---------- Hilfen ---------- */

const $ = (sel, el = document) => el.querySelector(sel);
const rnd = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const icon = (id, attrs = "") => `<svg ${attrs} aria-hidden="true"><use href="#${id}"/></svg>`;
const objColor = () => `var(--obj-${rnd(1, 4)})`;

// Antwortzahlen: richtige + nahe Ablenker im Bereich [min,max]
function numberOptions(answer, min, max, count) {
  const pool = [];
  // etwas mehr nahe Kandidaten sammeln, damit die richtige Zahl nicht immer in der Mitte liegt
  for (let d = 1; pool.length < count + 1 && d <= max - min; d++) {
    if (answer - d >= min) pool.push(answer - d);
    if (answer + d <= max) pool.push(answer + d);
  }
  return shuffle([answer, ...shuffle(pool).slice(0, count - 1)]);
}
function letterOptions(answer, count, pool = LETTERS) {
  const others = shuffle(pool.filter((l) => l.toUpperCase() !== answer.toUpperCase())).slice(0, count - 1);
  return shuffle([answer, ...others]);
}
const caseOf = (l, lower) => (lower ? l.toLowerCase() : l.toUpperCase());
// Groß und klein sehen im Wesentlichen gleich aus (nur die Größe unterscheidet sich): beim
// Zuordnen von groß und klein zu leicht, darum dort („A → a“, „a → A“, Memory) nur ein Zehntel des Gewichts
const SAME_SHAPE = new Set(["C", "O", "S", "U", "V", "W", "X", "Z", "Ö", "Ü"]);
// Buchstaben gewichtet gemischt (Efraimidis–Spirakis): vorne landen seltener die gleichförmigen
const caseShuffle = (pool = LETTERS) => pool.map((l) => ({ l, k: Math.random() ** (SAME_SHAPE.has(l) ? 10 : 1) }))
  .sort((a, b) => b.k - a.k).map((x) => x.l);
// Großes I und kleines l sind in Jost zwei gleiche Striche: nie zusammen anzeigen
const confusable = (shown) => shown.includes("I") && shown.includes("l");

// Gezählte Icons: Reihen à 5, alle Reihen gleich weit auseinander
function countHTML(n, thing, color) {
  const size = n <= 3 ? "clamp(64px, 21vw, 112px)" : n <= 5 ? "clamp(52px, 15vw, 88px)" : n <= 10 ? "clamp(44px, 13vw, 76px)" : "clamp(36px, 10.5vw, 60px)";
  let html = `<div class="count" style="--s:${size};color:${color}">`;
  for (let r = 0; r < n; r += 5) {
    html += `<div class="count-row">`;
    for (let i = r; i < Math.min(r + 5, n); i++) {
      html += icon(thing.icon, `style="--i:${i}"`);
    }
    html += `</div>`;
  }
  return html + `</div>`;
}
function groupHTML(n, thing, color, size = "clamp(26px, 8vw, 40px)") {
  let html = `<div class="group" style="color:${color};--s:${size}">`;
  for (let i = 0; i < n; i++) html += icon(thing.icon);
  return html + `</div>`;
}
const DIE = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function dieHTML(n) {
  let html = `<div class="die">`;
  for (let i = 0; i < 9; i++) html += `<i class="${DIE[n].includes(i) ? "on" : ""}"></i>`;
  return html + `</div>`;
}
// Rechenaufgabe „3 + 1 = ?“ in Zahlen, unter jeder Zahl ihre Icons (je Reihe zwei). Bei Minus
// sind unter a die letzten b durchgestrichen (die weggenommenen); unter b stehen sie normal.
function calcHTML(a, op, b, thing, color, size = null) {
  let n = 0; // fortlaufend für die Einblend-Verzögerung
  const icons = (count, crossFrom) => {
    let html = `<div class="calc-icons">`;
    for (let r = 0; r < count; r += 2) {
      html += `<span>`;
      for (let i = r; i < Math.min(r + 2, count); i++) {
        const svg = icon(thing.icon, `style="--i:${n++}"`);
        html += i >= crossFrom ? `<span class="crossed">${svg}</span>` : svg;
      }
      html += `</span>`;
    }
    return html + `</div>`;
  };
  const minus = op === "−";
  const said = `${a} ${minus ? "minus" : "plus"} ${b} gleich wie viel?`;
  return `<div class="calc" role="img" aria-label="${said}" style="color:${color}${size ? `;--s:${size}` : ""}">
    <b class="calc-num">${a}</b><b class="calc-op">${op}</b><b class="calc-num">${b}</b><b class="calc-op">=</b><b class="calc-num q">?</b>
    ${icons(a, minus ? a - b : Infinity)}<i></i>${icons(b, Infinity)}</div>`;
}
const card = (inner, cls = "") => `<div class="prompt-card ${cls}" style="color:${objColor()}">${inner}</div>`;
const glyph = (t, cls = "") => `<div class="glyph ${cls}">${esc(t)}</div>`;

/* ---------- Formen ---------- */

const SHAPES = {
  circle:   { name: "Kreis",   acc: "den Kreis",     plural: "Kreise",   corners: 0, turns: [0] },
  square:   { name: "Quadrat", acc: "das Quadrat",   plural: "Quadrate", corners: 4, turns: [0] },
  triangle: { name: "Dreieck", acc: "das Dreieck",   plural: "Dreiecke", corners: 3, turns: [90, 180, -90] },
  star:     { name: "Stern",   acc: "den Stern",     plural: "Sterne",   corners: 10, turns: [180, 20] },
  heart:    { name: "Herz",    acc: "das Herz",      plural: "Herzen",   corners: 0, turns: [90, 180, -90] },
  diamond:  { name: "Raute",   acc: "die Raute",     plural: "Rauten",   corners: 4, turns: [0] },
  pentagon: { name: "Fünfeck", acc: "das Fünfeck",   plural: "Fünfecke", corners: 5, turns: [180, 36] },
  hexagon:  { name: "Sechseck", acc: "das Sechseck", plural: "Sechsecke", corners: 6, turns: [0] },
  octagon:  { name: "Achteck", acc: "das Achteck",   plural: "Achtecke", corners: 8, turns: [0] },
};
const BASIC = ["circle", "square", "triangle"];
const SIX = ["circle", "square", "triangle", "star", "heart", "diamond"];
const OBJ_COLORS = ["var(--obj-1)", "var(--obj-2)", "var(--obj-3)", "var(--obj-4)"];
// Gegenstände, die ausgefüllt als Schatten gut erkennbar sind (Icon → Name für Screenreader)
const SILHOUETTES = {
  apple: "Apfel", house: "Haus", fish: "Fisch", cat: "Katze", bird: "Vogel", car: "Auto", "tree-pine": "Tanne",
  "tree-deciduous": "Baum", umbrella: "Schirm", rabbit: "Hase", duck: "Ente", bell: "Glocke", crown: "Krone",
  rocket: "Rakete", carrot: "Karotte", cherry: "Kirsche", key: "Schlüssel", gift: "Geschenk", snail: "Schnecke",
  "ice-cream-cone": "Eis", mountain: "Berg", lamp: "Lampe", milk: "Milch", flame: "Feuer", feather: "Feder",
  flag: "Fahne", trophy: "Pokal", plane: "Flugzeug", bone: "Knochen", droplet: "Tropfen", phone: "Telefon",
  balloon: "Ballon", "tree-palm": "Palme", scissors: "Schere", glasses: "Brille", guitar: "Gitarre",
  truck: "Laster", scooter: "Roller", sofa: "Sofa", soup: "Suppe", rose: "Rose",
};
// Gegenstand → Grundform
const EVERYDAY = [
  ["clock", "circle"], ["cookie", "circle"], ["citrus", "circle"], ["volleyball", "circle"], ["life-buoy", "circle"],
  ["donut", "circle"], ["disc-3", "circle"], ["dice-5", "square"], ["gift", "square"],
  ["pizza", "triangle"], ["tent", "triangle"], ["traffic-cone", "triangle"], ["pyramid", "triangle"], ["sailboat", "triangle"],
];
const EASY_PAIRS = [["circle", "square"], ["circle", "triangle"], ["square", "triangle"], ["star", "heart"], ["heart", "circle"], ["star", "square"]];
const HARD_PAIRS = [["pentagon", "hexagon"], ["hexagon", "octagon"], ["circle", "octagon"], ["square", "diamond"], ["triangle", "diamond"]];
const PATTERNS = [[0, 1], [0, 0, 1], [0, 1, 1], [0, 1, 2]];

const shapeSVG = (f, color, style = "", cls = "") =>
  `<svg class="shape ${cls}" style="color:${color};${style}" aria-hidden="true"><use href="#${f}"/></svg>`;
const shapeOpts = (forms, colorOf) => forms.map((f, i) => ({ value: f, label: SHAPES[f].name, html: shapeSVG(f, colorOf(f, i), "", "shape-opt") }));
const withAnswer = (f, pool, count) => shuffle([f, ...shuffle(pool.filter((x) => x !== f)).slice(0, count - 1)]);

/* ---------- Level ----------
   make(used) liefert eine Frage:
   { key, text, textHTML?, prompt (HTML), options: [{ html, value, label? }], answer, cols, layout? }
   label: Name für Screenreader, wenn der Button nur ein Bild zeigt
   layout: "stack" (untereinander), "words", "tall" (2 hohe Buttons), "quad" (2×2)
   `used` ist ein Set, damit sich innerhalb eines Levels nichts wiederholt. */

// Erst noch nicht gestellte Fragen; sind alle Varianten verbraucht (z. B. 3 Formen bei
// 5 Fragen), ist eine Wiederholung erlaubt – aber nie dieselbe Frage direkt hintereinander.
const unique = (used, gen) => {
  let q;
  for (let t = 0; t < 40; t++) { q = gen(); if (!used.has(q.key)) break; }
  for (let t = 0; t < 40 && q.key === used.last; t++) q = gen();
  used.add(q.key); used.last = q.key;
  return q;
};
const textOpts = (values) => values.map((v) => ({ html: esc(v), value: v }));

function countLevel(min, max, cols) {
  return (used) => unique(used, () => {
    const n = rnd(min, max), thing = pick(THINGS);
    return {
      key: n, text: "Wie viele?",
      prompt: countHTML(n, thing, objColor()),
      options: textOpts(numberOptions(n, Math.max(1, min - 2), max, cols)), answer: n, cols,
    };
  });
}

/* ---------- Memory (jeweils das letzte Level) ----------
   memory(n) liefert n Paare: [{ a: { html, label }, b: { html, label } }]. Immer MEMORY_PAIRS
   Paare (3 × 4 Karten), unabhängig von „Fragen pro Level“. */
const MEMORY_PAIRS = 6;

// Icons in Reihen, so dass die Gruppe ungefähr quadratisch ist (passt auf eine Karte)
const MEM_ROWS = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [4, 3], 8: [4, 4], 9: [3, 3, 3], 10: [5, 5] };
function memDotsHTML(n, thing, color) {
  const rows = MEM_ROWS[n];
  return `<span class="mem-dots" style="color:${color};--c:${rows[0]};--r:${rows.length}">${rows.map((r) =>
    `<span>${icon(thing.icon).repeat(r)}</span>`).join("")}</span>`;
}
const memText = (t) => `<b class="mem-text">${esc(t)}</b>`;

const memoryPairs = {
  zahlen: (n) => {
    const things = shuffle(THINGS);
    return shuffle(Array.from({ length: 10 }, (_, i) => i + 1)).slice(0, n).map((k, i) => ({
      a: { html: memText(k), label: `Zahl ${k}` },
      b: { html: memDotsHTML(k, things[i], objColor()), label: `${k} Dinge` },
    }));
  },
  buchstaben: (n) => {
    // Großes I und kleines l nie gemeinsam (in Jost zwei gleiche Striche)
    let pool = caseShuffle(knownLetters());
    if (pool.slice(0, n).includes("I") && pool.slice(0, n).includes("L")) pool = pool.filter((l) => l !== "L");
    return pool.slice(0, n).map((l) => ({
      a: { html: memText(l), label: `großes ${l}` },
      b: { html: memText(l.toLowerCase()), label: `kleines ${l}` },
    }));
  },
  formen: (n) => shuffle(Object.keys(SHAPES)).slice(0, n).map((f) => {
    const color = pick(OBJ_COLORS); // beide Karten eines Paars in derselben Farbe
    return {
      a: { html: shapeSVG(f, color, "", "mem-shape"), label: `${SHAPES[f].name}, ausgefüllt` },
      b: { html: shapeSVG(f, color, "", "mem-shape outline"), label: `${SHAPES[f].name}, leer` },
    };
  }),
};
const memoryLevel = (game, desc) => ({ name: "Memory", icon: "brain", desc, memory: memoryPairs[game] });

// Mit wenigen bekannten Buchstaben gibt es weniger Antworten (mindestens zwei): MIN_OPTIONS
const MIN_OPTIONS = 2;
const enoughLetters = () => knownLetters().length >= MIN_OPTIONS;
// Bekannt genug für Memory: sechs Paare, I und L zählen zusammen nur einmal (s. memoryPairs)
const memoryLetterCount = () => { const K = knownLetters(); return K.length - (K.includes("I") && K.includes("L") ? 1 : 0); };

// Gleichen Buchstaben finden, alles groß bzw. alles klein
function sameCase(lower) {
  return (used) => { const K = knownLetters(); return unique(used, () => {
    const l = caseOf(pick(K), lower);
    const opts = letterOptions(l, 3, K).map((x) => caseOf(x, lower));
    return { key: l, text: `Finde das ${l}`, prompt: glyph(l), options: textOpts(opts), answer: l, cols: opts.length };
  }); };
}
// Zum gezeigten Buchstaben den anderen finden: lower = gezeigt groß, gesucht klein (und umgekehrt)
function otherCase(lower) {
  return (used) => { const K = knownLetters(); return unique(used, () => {
    let L, opts, t = 0;
    do {
      L = caseShuffle(K)[0]; opts = letterOptions(L, 4, K);
    } while (confusable([caseOf(L, !lower), ...opts.map((v) => caseOf(v, lower))]) && ++t < 100);
    return { key: L, text: lower ? "Welcher ist der kleine?" : "Welcher ist der große?",
      prompt: glyph(caseOf(L, !lower)), answer: L, cols: opts.length,
      options: opts.map((v) => ({ html: esc(caseOf(v, lower)), value: v })) };
  }); };
}

// Gleiche Form finden aus pool, mit count Antworten
function sameShape(pool, count) {
  return (used) => unique(used, () => {
    const f = pick(pool), c = objColor();
    return { key: f, text: `Finde ${SHAPES[f].acc}`, prompt: card(shapeSVG(f, c), "shape-big"),
      options: shapeOpts(withAnswer(f, pool, count), () => c), answer: f, cols: count };
  });
}
// Stufe mit genau diesen Formen; die Beschriftung zeigt sie als Umrisse
const shapeTier = (forms, label) => ({ label, html: forms.map((f) => icon(f, 'class="tier-icon"')).join(""), make: sameShape(forms, forms.length) });

// Zahlenreihe: zwei aufeinanderfolgende Zahlen aus min–max, gesucht die dritte
function nextNumber(min, max) {
  return (used) => unique(used, () => {
    const s = rnd(min, max - 2);
    return { key: s, text: "Welche Zahl kommt danach?",
      prompt: `<div class="seq"><span>${s}</span><span>${s + 1}</span><span class="q">?</span></div>`,
      options: textOpts(numberOptions(s + 2, min, max, 3)), answer: s + 2, cols: 3 };
  });
}

// Rechnen bis max: jede Aufgabe gleich wahrscheinlich (nicht jede Zahl), Ergebnis höchstens max
// bzw. bei Minus Startzahl höchstens max; ab 6 kleinere Icons, damit bis zu 10 in die Spalte passen
const pairs = (max, ok) => Array.from({ length: max }, (_, a) => Array.from({ length: max }, (_, b) => [a + 1, b + 1])).flat().filter(ok);
const calcSize = (max) => (max > 5 ? "clamp(24px, 8vw, 44px)" : null);
function plusLevel(max) {
  const all = pairs(max, ([a, b]) => a + b <= max);
  return (used) => unique(used, () => {
    const [a, b] = pick(all), thing = pick(THINGS);
    return { key: `${a}+${b}`, text: "Wie viele zusammen?",
      prompt: calcHTML(a, "+", b, thing, objColor(), calcSize(max)),
      options: textOpts(numberOptions(a + b, 1, max + 1, 3)), answer: a + b, cols: 3 };
  });
}
function minusLevel(max) {
  const all = pairs(max, ([a, b]) => b < a);
  return (used) => unique(used, () => {
    const [a, b] = pick(all), thing = pick(THINGS);
    return { key: `${a}-${b}`, text: "Wie viele bleiben?",
      prompt: calcHTML(a, "−", b, thing, objColor(), calcSize(max)),
      options: textOpts(numberOptions(a - b, 0, max, 3)), answer: a - b, cols: 3 };
  });
}

// Zahlenreihe mit Lücke in der Mitte: s, ?, s + 2
function missingNumber(min, max) {
  return (used) => unique(used, () => {
    const s = rnd(min, max - 2);
    return { key: s, text: "Welche Zahl fehlt?",
      prompt: `<div class="seq"><span>${s}</span><span class="q">?</span><span>${s + 2}</span></div>`,
      options: textOpts(numberOptions(s + 1, min, max, 3)), answer: s + 1, cols: 3 };
  });
}

// Mehr oder weniger: zwei Mengen (mit Icons und Zahl) bzw. nur zwei Zahlen
const moreWithIcons = (used) => unique(used, () => {
  const a = rnd(1, 8); let b; do { b = rnd(1, 8); } while (Math.abs(a - b) < 2);
  const thing = pick(THINGS), color = objColor();
  return { key: `${a}-${b}`, text: "Wo sind mehr?",
    prompt: "", answer: Math.max(a, b), cols: 2, layout: "tall",
    options: [a, b].map((v) => ({ value: v, label: String(v),
      // Zahl oben, Icons mittig: unten ein unsichtbarer Zwilling der Zahl als Gegengewicht
      html: `<div class="group-num"><b>${v}</b>${groupHTML(v, thing, color, "clamp(34px, 10vw, 52px)")}<b class="ghost" aria-hidden="true">${v}</b></div>` })) };
});
const moreDigits = (used) => unique(used, () => {
  const a = rnd(1, 10); let b; do { b = rnd(1, 10); } while (a === b);
  return { key: `${a}-${b}`, text: "Welche Zahl ist größer?",
    prompt: "", answer: Math.max(a, b), cols: 2, layout: "tall",
    options: [a, b].map((v) => ({ value: v, label: String(v), html: `<span class="big-num">${v}</span>` })) };
});

// Dieselbe Form in drei Größen; gesucht die größte (biggest) bzw. die kleinste
const SIZES = [0.42, 0.7, 1];
function sizeShape(biggest) {
  return (used) => unique(used, () => {
    const f = pick(SIX), c = objColor(), { acc, name } = SHAPES[f];
    const art = acc.split(" ")[0], adj = biggest ? "größte" : "kleinste";
    const answer = biggest ? SIZES.length - 1 : 0;
    return { key: f, text: `Finde ${art} ${art === "den" ? adj + "n" : adj} ${name}`, prompt: "",
      options: shuffle(SIZES.map((sc, i) => ({ value: i, label: `${name}, ${["klein", "mittel", "groß"][i]}`,
        html: shapeSVG(f, c, `transform: scale(${sc})`, "shape-opt size-opt") }))),
      answer, cols: 3, layout: "tall" };
  });
}

// Bild zum Buchstaben: Buchstabe gezeigt, gesucht das Bild, das damit anfängt. Falsche Bilder
// fangen anders an und haben auch kein Synonym mit diesem Buchstaben (BERG/HÜGEL).
// Nur Wörter, die mit einem bekannten Buchstaben anfangen; die falschen Bilder dürfen mit
// jedem anderen Buchstaben anfangen (es steht ja keiner da)
const pictureWords = () => { const K = knownLetters(); return ANLAUT_WORDS.filter((w) => K.includes(w.word[0])); };
const pictureForLetter = (used) => { const words = pictureWords(); return unique(used, () => {
  const w = pick(words), l = w.word[0];
  const others = shuffle(ANLAUT_WORDS.filter((o) => o.word[0] !== l && !o.avoid.includes(l) && o.icon !== w.icon)).slice(0, 2);
  return { key: l, text: `Was fängt mit ${l} an?`, prompt: glyph(l), answer: w.word, cols: 3,
    options: shuffle([w, ...others]).map((o) => ({ value: o.word, label: o.word, html: icon(o.icon, 'class="pic-opt"') })) };
}); };

// Die übrigen Buchstaben-Levels: was mit den bekannten Buchstaben möglich ist
const knownVowels = () => { const K = knownLetters(); return VOWELS.filter((v) => K.includes(v)); };
// Ähnliche Buchstaben: je Gruppe nur die bekannten, mindestens zwei
const knownLookalikes = () => { const K = knownLetters(); return LOOKALIKES.map((s) => s.filter((c) => K.includes(c.toUpperCase()))).filter((s) => s.length >= MIN_OPTIONS); };
// ABC-Reihe: Startstellen, an denen alle drei gezeigten bzw. gesuchten Buchstaben bekannt sind
const abcStarts = () => { const K = knownLetters(); return Array.from({ length: 24 }, (_, s) => s).filter((s) => [0, 1, 2].every((d) => K.includes(ABC[s + d]))); };
// Anlaute: bekannter erster Buchstabe und noch mindestens ein anderer bekannter als falsche Antwort
const anlautWords = () => {
  const K = knownLetters();
  return ANLAUT_WORDS.filter((w) => K.includes(w.word[0]) && K.filter((x) => x !== w.word[0] && !w.avoid.includes(x)).length >= MIN_OPTIONS - 1);
};
// Kurze Wörter: nur aus bekannten Buchstaben, je mit mindestens einem passenden falschen Wort
const shortWordChoices = () => {
  const K = knownLetters(), shorts = WORDS.filter((w) => w.short && knownWord(w, K));
  return shorts.map((w) => ({ w, others: shorts.filter((o) => o.word !== w.word && o.icon !== w.icon && !synonyms(w, o)) }))
    .filter((c) => c.others.length >= MIN_OPTIONS - 1);
};
const gapWords = () => { const K = knownLetters(); return WORDS.filter((x) => x.short && x.word.length >= 3 && knownWord(x, K)); };

const LEVELS = {
  zahlen: [
    {
      section: "Zahlen",
      name: "Zählen", icon: "hand", desc: "Dinge zählen",
      tiers: [
        { label: "1–5", make: countLevel(1, 5, 3) },
        { label: "1–9", make: countLevel(1, 9, 4) },
        { label: "10–20", make: countLevel(10, 20, 3) },
        { label: "1–20", make: countLevel(1, 20, 4) },
      ],
    },
    {
      name: "Würfelbilder", icon: "dice-5", desc: "Augen zählen",
      make: (used) => unique(used, () => {
        const n = rnd(1, 6);
        return { key: n, text: "Wie viele Punkte?",
          prompt: card(dieHTML(n)), options: textOpts(numberOptions(n, 1, 6, 3)), answer: n, cols: 3 };
      }),
    },
    {
      name: "Menge finden", icon: "apple", desc: "Passende Menge",
      make: (used) => unique(used, () => {
        const n = rnd(1, 6), thing = pick(THINGS), color = objColor();
        const values = numberOptions(n, 1, 6, 3);
        return { key: n, text: n === 1 ? "Wo ist nur 1?" : `Wo sind ${n}?`,
          prompt: glyph(n), answer: n, cols: 1, layout: "stack",
          options: values.map((v) => ({ value: v, label: String(v), html: groupHTML(v, thing, color) })) };
      }),
    },
    {
      name: "Mehr oder weniger", icon: "scale", desc: "Was ist mehr?",
      tiers: [
        { label: "mit Bildern", make: moreWithIcons },
        { label: "nur Zahlen", make: moreDigits },
      ],
    },
    {
      name: "Was kommt danach?", icon: "train-front", desc: "Reihe fortsetzen",
      tiers: [
        { label: "1–10", make: nextNumber(1, 10) },
        { label: "10–20", make: nextNumber(10, 20) },
        { label: "1–20", make: nextNumber(1, 20) },
        { label: "1–99", make: nextNumber(1, 99) },
      ],
    },
    {
      name: "Was fehlt?", icon: "search", desc: "Lücke in der Reihe",
      tiers: [
        { label: "1–10", make: missingNumber(1, 10) },
        { label: "10–20", make: missingNumber(10, 20) },
        { label: "1–20", make: missingNumber(1, 20) },
        { label: "1–99", make: missingNumber(1, 99) },
      ],
    },
    {
      section: "Rechnen",
      name: "Plus", icon: "plus", desc: "Zusammenzählen",
      tiers: [
        { label: "bis 5", make: plusLevel(5) },
        { label: "bis 10", make: plusLevel(10) },
      ],
    },
    {
      name: "Minus", icon: "minus", desc: "Was bleibt übrig?",
      tiers: [
        { label: "bis 5", make: minusLevel(5) },
        { label: "bis 10", make: minusLevel(10) },
      ],
    },
    { section: "Spiele", ...memoryLevel("zahlen", "Zahl und Menge") },
  ],

  buchstaben: [
    {
      section: "Buchstaben",
      name: "Vokale", icon: "crown", desc: "A, E, I, O, U", ok: () => knownVowels().length > 0 && enoughLetters(),
      make: (used) => { const K = knownLetters(), vowels = knownVowels(); return unique(used, () => {
        // gefragt nur Vokale; falsche Antworten erst andere Vokale, fehlen die, andere bekannte Buchstaben
        const l = pick(vowels);
        const others = [...shuffle(vowels.filter((v) => v !== l)), ...shuffle(K.filter((x) => !VOWELS.includes(x)))].slice(0, 2);
        const opts = shuffle([l, ...others]);
        return { key: l, text: `Finde das ${l}`, prompt: glyph(l), options: textOpts(opts), answer: l, cols: opts.length };
      }); },
    },
    {
      name: "Paare finden", icon: "case-sensitive", desc: "Passende Buchstaben",
      tiers: [
        { label: "A ↔ A", make: sameCase(false), ok: enoughLetters },
        { label: "a ↔ a", make: sameCase(true), ok: enoughLetters },
        { label: "A → a", make: otherCase(true), ok: enoughLetters },
        { label: "a → A", make: otherCase(false), ok: enoughLetters },
      ],
    },
    {
      name: "Ähnliche Buchstaben", icon: "eye", desc: "b, d, p, q …", ok: () => knownLookalikes().length > 0,
      make: (used) => { const sets = knownLookalikes(); return unique(used, () => {
        const set = pick(sets), l = pick(set);
        const opts = shuffle(set).slice(0, 3); if (!opts.includes(l)) opts[0] = l;
        return { key: l, text: `Finde das ${l}`,
          prompt: glyph(l), options: textOpts(shuffle(opts)), answer: l, cols: opts.length };
      }); },
    },
    {
      name: "ABC-Reihe", icon: "train-front", desc: "Was kommt danach?", ok: () => abcStarts().length > 0,
      make: (used) => { const K = knownLetters(), starts = abcStarts(); return unique(used, () => {
        const s = pick(starts), next = ABC[s + 2];
        // falsche Antworten aus der Nähe im Alphabet, nur bekannte (die drei gezeigten sind es immer)
        const near = ABC.slice(Math.max(0, s - 3), s + 6).filter((l) => K.includes(l));
        return { key: s, text: "Was kommt danach?",
          prompt: `<div class="seq"><span>${ABC[s]}</span><span>${ABC[s + 1]}</span><span class="q">?</span></div>`,
          options: textOpts(letterOptions(next, 3, near)), answer: next, cols: 3 };
      }); },
    },
    {
      section: "Lesen",
      name: "Anlaute", icon: "ear", desc: "Erster Buchstabe", ok: () => anlautWords().length > 0,
      make: (used) => { const K = knownLetters(), words = anlautWords(); return unique(used, () => {
        const w = pick(words), l = w.word[0], opts = letterOptions(l, 3, K.filter((x) => !w.avoid.includes(x)));
        return { key: w.word, text: "Womit fängt es an?",
          prompt: card(icon(w.icon), "object-big"), options: textOpts(opts), answer: l, cols: opts.length };
      }); },
    },
    { name: "Bild zum Buchstaben", icon: "image", desc: "Was fängt so an?", ok: () => pictureWords().length > 0, make: pictureForLetter },
    {
      name: "Kurze Wörter", icon: "book-open", desc: "Bild und Wort", ok: () => shortWordChoices().length > 0,
      make: (used) => { const choices = shortWordChoices(); return unique(used, () => {
        const { w, others } = pick(choices);
        return { key: w.word, text: "Welches Wort passt?",
          prompt: card(icon(w.icon), "object-big"), options: textOpts(shuffle([w.word, ...shuffle(others).slice(0, 2).map((o) => o.word)])),
          answer: w.word, cols: 1, layout: "stack words" };
      }); },
    },
    {
      name: "Lückenwort", icon: "pencil", desc: "Was fehlt?", ok: () => gapWords().length > 0 && enoughLetters(),
      make: (used) => { const K = knownLetters(), words = gapWords(); return unique(used, () => {
        const w = pick(words), i = rnd(0, w.word.length - 1), l = w.word[i];
        const shown = w.word.split("").map((c, j) => (j === i ? "<b>_</b>" : esc(c))).join("");
        return { key: w.word, text: "Welcher Buchstabe fehlt?",
          prompt: card(`<div>${icon(w.icon)}<div class="word-gap">${shown}</div></div>`, "object-big"),
          options: textOpts(letterOptions(l, 3, K)), answer: l, cols: Math.min(3, K.length) };
      }); },
    },
    { section: "Spiele", ...memoryLevel("buchstaben", "Groß und klein"), ok: () => memoryLetterCount() >= MEMORY_PAIRS },
  ],
  formen: [
    {
      section: "Formen",
      name: "Gleiche Form", icon: "shapes", desc: "Form wiederfinden",
      tiers: [
        shapeTier(["circle", "square", "triangle"], "Kreis, Quadrat, Dreieck"),
        shapeTier(["star", "heart", "diamond"], "Stern, Herz, Raute"),
        shapeTier(["pentagon", "hexagon", "octagon"], "Fünfeck, Sechseck, Achteck"),
        { label: "alle", make: sameShape(Object.keys(SHAPES), 4) },
      ],
    },
    {
      name: "Andere Farbe", icon: "palette", desc: "Nur die Form zählt",
      make: (used) => unique(used, () => {
        const f = pick(SIX), [c1, c2, c3] = shuffle(OBJ_COLORS);
        const opts = withAnswer(f, SIX, 3);
        // Falle: eine falsche Form in der Farbe der Vorlage
        const colors = opts.map((o) => (o === f ? c2 : null));
        colors[colors.indexOf(null)] = c1;
        return { key: f, text: "Welche Form ist gleich?", prompt: card(shapeSVG(f, c1), "shape-big"),
          options: shapeOpts(opts, (o, i) => colors[i] || c3), answer: f, cols: 3 };
      }),
    },
    {
      name: "Groß, klein, gedreht", icon: "rotate-3d", desc: "Egal wie sie liegt",
      make: (used) => unique(used, () => {
        // kein Kreis: an ihm sieht man keine Drehung
        const f = pick(["triangle", "star", "heart", "pentagon", "square"]), c = objColor();
        const turn = pick(SHAPES[f].turns), scale = pick([0.55, 0.7, 1]);
        const style = `transform: rotate(${turn}deg) scale(${scale})`;
        return { key: f, text: "Welche Form ist gleich?", prompt: card(shapeSVG(f, c, style), "shape-big"),
          options: shapeOpts(withAnswer(f, SIX.filter((x) => x !== "diamond" || f !== "square"), 3), () => c), answer: f, cols: 3 };
      }),
    },
    {
      name: "Schatten", icon: "lamp", desc: "Passender Schatten",
      make: (used) => unique(used, () => {
        const all = Object.keys(SILHOUETTES), o = pick(all), others = shuffle(all.filter((x) => x !== o)).slice(0, 2);
        return { key: o, text: "Welcher Schatten passt?", prompt: card(icon(o), "object-big"),
          options: shuffle([o, ...others]).map((v) => ({ value: v, label: SILHOUETTES[v], html: icon(v, 'class="silhouette"') })), answer: o, cols: 3 };
      }),
    },
    {
      name: "Formen im Alltag", icon: "traffic-cone", desc: "Welche Form hat es?",
      make: (used) => unique(used, () => {
        const [thing, f] = pick(EVERYDAY);
        return { key: thing, text: "Welche Form hat das?", prompt: card(icon(thing), "object-big"),
          options: shapeOpts(shuffle(BASIC), () => "var(--obj-2)"), answer: f, cols: 3 };
      }),
    },
    {
      name: "Formen zählen", icon: "hash", desc: "Wie viele Kreise?",
      make: (used) => unique(used, () => {
        const f = pick(BASIC), n = rnd(1, 5);
        const rest = BASIC.filter((x) => x !== f);
        const items = shuffle([...Array(n).fill(f), ...Array.from({ length: rnd(2, 4) }, () => pick(rest))]);
        return { key: `${f}${n}`, text: `Wie viele ${SHAPES[f].plural}?`,
          textHTML: `Wie viele ${shapeSVG(f, "var(--muted)", "", "inline-shape")}?`,
          prompt: `<div class="shape-mix">${items.map((x) => shapeSVG(x, objColor())).join("")}</div>`,
          options: textOpts(numberOptions(n, 1, 6, 3)), answer: n, cols: 3 };
      }),
    },
    {
      name: "Ecken zählen", icon: "pentagon", desc: "Wie viele Ecken?",
      make: (used) => unique(used, () => {
        const f = pick(["circle", "triangle", "square", "diamond", "pentagon", "hexagon", "octagon"]), n = SHAPES[f].corners;
        const others = shuffle([0, 3, 4, 5, 6, 8].filter((x) => x !== n)).slice(0, 2);
        return { key: f, text: "Wie viele Ecken?", prompt: card(shapeSVG(f, objColor(), "", "outline"), "shape-big"),
          options: textOpts(shuffle([n, ...others])), answer: n, cols: 3 };
      }),
    },
    {
      name: "Größte und kleinste", icon: "ruler", desc: "Groß oder klein?",
      tiers: [
        { label: "größte", make: sizeShape(true) },
        { label: "kleinste", make: sizeShape(false) },
      ],
    },
    {
      section: "Muster",
      name: "Was passt nicht?", icon: "duck", desc: "Eine ist anders",
      make: (used) => unique(used, () => {
        const [same, odd] = shuffle(pick(Math.random() < 0.5 ? EASY_PAIRS : HARD_PAIRS)), c = objColor();
        const opts = shuffle([odd, same, same, same]);
        return { key: same + odd, text: "Welche Form ist anders?", prompt: "",
          options: opts.map((v, i) => ({ value: v === odd ? "odd" : `same${i}`, label: SHAPES[v].name, html: shapeSVG(v, c, "", "shape-opt") })),
          answer: "odd", cols: 2, layout: "quad" };
      }),
    },
    {
      name: "Muster fortsetzen", icon: "rainbow", desc: "Wie geht es weiter?",
      make: (used) => unique(used, () => {
        const pattern = pick(PATTERNS), kinds = shuffle(SIX).slice(0, 3);
        const color = Object.fromEntries(kinds.map((k, i) => [k, `var(--obj-${i + 1})`]));
        const seq = Array.from({ length: 6 }, (_, i) => kinds[pattern[i % pattern.length]]);
        const f = seq[5], shown = seq.slice(0, 5);
        const opts = shuffle([f, ...shuffle(kinds.filter((k) => k !== f)).slice(0, 2)]);
        return { key: pattern.join("") + kinds.join(), text: "Was kommt als Nächstes?",
          prompt: `<div class="seq seq-shapes">${shown.map((x) => `<span>${shapeSVG(x, color[x])}</span>`).join("")}<span class="q">?</span></div>`,
          options: shapeOpts(opts, (o) => color[o]), answer: f, cols: 3 };
      }),
    },
    { section: "Spiele", ...memoryLevel("formen", "Voll und leer") },
  ],
};

const GAMES = {
  zahlen: { title: "Zahlen", glyphs: ["1", "2", "3"] },
  buchstaben: { title: "Buchstaben", glyphs: ["A", "b", "C"] },
  formen: { title: "Formen", shapes: ["circle", "triangle", "square"] },
};

// Level eines Spiels mit ihrer Nummer (id, 1-basiert; auch Schlüssel für die Sterne)
/* Schwierigkeitsstufen: Ein Level kann statt make eine Liste tiers: [{ label, make }] haben
   (label auch als Vorlesetext; optional html für die Beschriftung, z. B. mit Icon).
   Die Kachel zeigt dann je Stufe einen Knopf; Adresse #/spiel/level/stufe (Stufe ab 1).
   Gespeichert wird je Stufe (Schlüssel "spiel/level/stufe"); die Kachel zeigt den Stern, sobald
   irgendeine Stufe geschafft ist. */
const levelsOf = (game) => LEVELS[game].map((l, i) => ({ ...l, id: i + 1 }));
// Spielbar mit den bekannten Buchstaben? Level und Stufen ohne ok() immer.
const usable = (x) => !x.ok || x.ok();
const wonKey = (game, id, tier) => (tier ? `${game}/${id}/${tier}` : `${game}/${id}`);

/* ---------- Speicher ---------- */

const store = {
  get(k, d) { try { const v = localStorage.getItem("lernen." + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("lernen." + k, JSON.stringify(v)); } catch (e) {} },
};

// Sterne umschreiben, wenn Level umnummeriert oder zu Stufen wurden (je Version einmal).
// maps: { spiel: { alt: neu | [neu, …] } }, Schlüssel ohne Spiel, z. B. "3" oder "2/1". Ein
// Schlüssel mit Stufe, der selbst nicht vorkommt, folgt seinem Level (neu + "/stufe").
function migrateStars(version, maps) {
  if (store.get("schema", 1) >= version) return;
  const won = store.get("won", {}), next = {};
  for (const k of Object.keys(won)) {
    const [game, id, ...tier] = k.split("/"), m = maps[game] || {}, rest = [id, ...tier].join("/");
    const to = m[rest] ?? (tier.length && m[id] !== undefined ? [].concat(m[id]).map((n) => `${n}/${tier.join("/")}`) : rest);
    for (const n of [].concat(to)) next[`${game}/${n}`] = won[k];
  }
  store.set("won", next);
  store.set("schema", version);
}
// 2: Zahlen 3, 7, 8 wurden Stufen von Level 1, die übrigen rückten auf
migrateStars(2, { zahlen: { 1: "1/1", 3: "1/2", 7: "1/3", 8: "1/4", 2: "2", 4: "3", 5: "4", 6: "5", 9: "6", 10: "7", 11: "8" } });
// 3: Buchstaben 2, 3, 5 wurden Stufen von „Paare finden“; die alte 5 hatte beide Richtungen
// gemischt, ihr Stern gilt für beide Richtungsstufen
migrateStars(3, { buchstaben: { 2: "2/1", 3: "2/2", 5: ["2/3", "2/4"], 4: "3", 6: "4", 7: "5", 8: "6", 9: "7", 10: "8", 11: "9" } });
// 4: Zahlen 3 bekam Stufen (bisher „Ziffer → Icon“ = Stufe 2); Abschnitte: Buchstaben ABC-Reihe
// 8 → 5, Formen „Ecken zählen“ 10 → 8 (die dazwischen rücken je eins weiter)
migrateStars(4, {
  zahlen: { 3: "3/2" },
  buchstaben: { 8: "5", 5: "6", 6: "7", 7: "8" },
  formen: { 10: "8", 8: "9", 9: "10" },
});
// 5: Buchstaben 3 „Groß und klein“ gestrichen (zufällige Mischung aus „Paare finden“); die übrigen rücken auf
migrateStars(5, { buchstaben: { 3: [], 4: "3", 5: "4", 6: "5", 7: "6", 8: "7", 9: "8" } });
// 6: Formen 1 „Gleiche Form“ und 2 „Mehr Formen“ wurden Stufen eines Levels; die übrigen rücken auf
migrateStars(6, { formen: { 1: "1/1", 2: "1/2", 3: "2", 4: "3", 5: "4", 6: "5", 7: "6", 8: "7", 9: "8", 10: "9", 11: "10" } });
// 7: „Gleiche Form“ hat vier Stufen; die alte Stufe 2 (sechs Formen gemischt) entspricht am ehesten „alle“
migrateStars(7, { formen: { "1/2": "1/4" } });
// 8: Zahlen 5 „Was kommt danach?“ hat Stufen; bisher war es 1–10
migrateStars(8, { zahlen: { 5: "5/1" } });
// 9: „Menge finden“ verliert die Stufe „Bild → Zahl“ (wie „Zählen“); „Zahl → Bild“ ist jetzt das ganze Level
migrateStars(9, { zahlen: { "3/1": [], "3/2": "3" } });
// 10: „Plus bis 5“ und „Minus bis 5“ wurden Stufe 1 von „Plus“ bzw. „Minus“ (Stufe 2: bis 10)
migrateStars(10, { zahlen: { 6: "6/1", 7: "7/1" } });
// 11: Zahlen 4 „Mehr oder weniger“ bekam Stufen (bisher = „mit Bildern“), nach 5 kam „Was fehlt?“;
// Buchstaben „Bild zum Buchstaben“ nach „Anlaute“ (5); Formen „Größte und kleinste“ nach „Ecken zählen“ (7)
migrateStars(11, {
  zahlen: { 4: "4/1", 6: "7", 7: "8", 8: "9" },
  buchstaben: { 6: "7", 7: "8", 8: "9" },
  formen: { 8: "9", 9: "10", 10: "11" },
});

/* ---------- Ton: sanfte Klänge (in den Einstellungen lautlos schaltbar) ---------- */

let audioCtx = null;
// Roh gespeichert wie theme/design: "off" = lautlos, kein Eintrag = laut
const soundOn = () => { try { return localStorage.getItem("lernen.sound") !== "off"; } catch (e) { return true; } };
function audio() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function tone(freqs, { type = "sine", dur = 0.22, gap = 0.11, vol = 0.12 } = {}) {
  if (!soundOn()) return;
  try {
    audio();
    freqs.forEach((f, i) => {
      const t = audioCtx.currentTime + i * gap, o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(t); o.stop(t + dur + 0.05);
    });
  } catch (e) {}
}
const chime = () => tone([659, 784, 1047], { dur: 0.35, gap: 0.1 });
const boop = () => tone([220, 196], { type: "triangle", dur: 0.18, gap: 0.12, vol: 0.08 });
const fanfare = () => tone([523, 659, 784, 1047, 784, 1047], { dur: 0.4, gap: 0.13 });
// Dezenter Klick für Menüpunkte: ein kurzer Ton, dessen Höhe in wenigen ms von f0 nach f1 gleitet
const CLICK = { type: "sine", f0: 900, f1: 250, dur: 0.05, vol: 0.1 }; // „Pop“: abwärts wie eine kleine Blase
function clickSound() {
  if (!soundOn()) return;
  try {
    const ctx = audio(), t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = CLICK.type;
    o.frequency.setValueAtTime(CLICK.f0, t);
    o.frequency.exponentialRampToValueAtTime(CLICK.f1, t + CLICK.dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(CLICK.vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + CLICK.dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + CLICK.dur + 0.02);
  } catch (e) {}
}

/* ---------- Hell / Dunkel ---------- */
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
// Startwert setzt das Script im <head>; hier nur umschalten und merken.
// Gespeichert wird roh (nicht über store/JSON), weil das Script im <head> den Rohwert liest.
const themeMeta = $('meta[name="theme-color"]');
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
const raw = {
  get(k) { try { return localStorage.getItem("lernen." + k); } catch (e) { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem("lernen." + k) : localStorage.setItem("lernen." + k, v); } catch (e) {} },
};
const savedMode = () => { const t = raw.get("theme"); return t === "light" || t === "dark" ? t : "auto"; };
const modeTheme = (m) => (m === "auto" ? (darkQuery.matches ? "dark" : "light") : m);
// Statusleiste (Android) in der Grundfarbe des aktuellen Designs
const syncThemeColor = () => { themeMeta.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#f6f7f2"; };
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  syncThemeColor();
}
// Alles gleichzeitig umfärben: Übergänge der einzelnen Elemente aus, die ganze Seite
// blendet einheitlich über (wo der Browser View Transitions kann, sonst sofortiger Wechsel).
function restyle(change) {
  const root = document.documentElement;
  root.classList.add("theme-switching");
  const done = () => requestAnimationFrame(() => root.classList.remove("theme-switching"));
  // Nicht bei offenem Einstellungsdialog: Die View Transition zeigt während der Überblendung
  // nur ein flaches Standbild, der Blur hinter dem Dialog fiele so lange weg. Dort sofort wechseln.
  if (document.startViewTransition && !reduceMotion.matches && !document.getElementById("settingsDialog")?.open) {
    document.startViewTransition(change).finished.finally(done);
  } else {
    change();
    done();
  }
}
const switchTheme = (t) => { if (document.documentElement.dataset.theme !== t) restyle(() => applyTheme(t)); };
// Ohne eigene Wahl der Geräteeinstellung live folgen
darkQuery.addEventListener("change", (e) => { if (savedMode() === "auto") switchTheme(e.matches ? "dark" : "light"); });
applyTheme(document.documentElement.dataset.theme || "light");

/* ---------- Designs ---------- */
// Farben je Design stehen in style.css ([data-design="…"]); hier nur Name und Auswahl.
const DESIGNS = [
  { id: "salbei", name: "Salbei" },
  { id: "bonbon", name: "Bonbon" },
  { id: "meer", name: "Meer" },
  { id: "erde", name: "Erde" },
  { id: "lavendel", name: "Lavendel" },
  { id: "wald", name: "Wald" },
  { id: "papier", name: "Papier" },
  { id: "herbst", name: "Herbst" },
  { id: "fjord", name: "Fjord" },
  { id: "pfirsich", name: "Pfirsich" },
];
const currentDesign = () => document.documentElement.dataset.design;
function applyDesign(id) {
  document.documentElement.dataset.design = id;
  syncThemeColor();
}
// Unbekanntes gespeichertes Design (z. B. später entfernt) → Standard
if (!DESIGNS.some((d) => d.id === currentDesign())) applyDesign("salbei");

/* ---------- Einstellungen (Dialog hinter dem Zahnrad) ---------- */

/* ---------- Rückfrage (eigener Dialog statt alert/confirm, sieht aus wie die App) ----------
   ask(text) zeigt nur „OK“; mit cancel zusätzlich einen Abbrechen-Knopf. Liefert ein Promise:
   true nur für den OK-Knopf (Abbrechen, Tipp daneben und Escape ergeben false). */
const askBox = $("#askDialog");
function ask(text, { ok = "OK", cancel = null, danger = false } = {}) {
  return new Promise((resolve) => {
    $("#askText").textContent = text;
    const no = askBox.querySelector('[data-answer="no"]'), yes = askBox.querySelector('[data-answer="yes"]');
    no.hidden = !cancel;
    no.textContent = cancel || "";
    yes.textContent = ok;
    yes.classList.toggle("danger", danger);
    askBox.returnValue = "";
    askBox.addEventListener("close", () => resolve(askBox.returnValue === "yes"), { once: true });
    askBox.showModal();
  });
}
askBox.addEventListener("click", (e) => {
  if (e.target === askBox) return askBox.close("no"); // Tipp neben das Fenster
  const b = e.target.closest("[data-answer]");
  if (b) askBox.close(b.dataset.answer);
});

// Alle Sterne aller Kategorien löschen (mit Rückfrage); offene Levelliste neu zeichnen
async function resetAllStars() {
  if (!Object.keys(store.get("won", {})).length) return ask("Es gibt noch keine Sterne.");
  if (!await ask("Alle Sterne in allen Kategorien löschen?", { ok: "Löschen", cancel: "Abbrechen", danger: true })) return;
  store.set("won", {});
  if (!document.documentElement.classList.contains("fixed")) route(); // nur die Levelliste zeigt Sterne
}

// Version: das ?v= dieses Scripts, also die tatsächlich geladene Fassung (zum Prüfen von Updates)
$("#appVersion").textContent = new URL(document.currentScript.src).searchParams.get("v") || "–";
const settings = $("#settingsDialog"); // nicht #settings: so heißt das Zahnrad-Icon im Sprite
function syncSettings() {
  const mode = savedMode();
  for (const b of settings.querySelectorAll("[data-mode]")) b.setAttribute("aria-checked", b.dataset.mode === mode);
  for (const b of settings.querySelectorAll("[data-sound]")) b.setAttribute("aria-checked", (b.dataset.sound === "on") === soundOn());
  const n = questionsPerLevel();
  $("#questionCount").textContent = n;
  settings.querySelector('[data-step="-1"]').disabled = n <= QUESTIONS.min;
  settings.querySelector('[data-step="1"]').disabled = n >= QUESTIONS.max;
  for (const b of settings.querySelectorAll("[data-design]")) b.setAttribute("aria-checked", b.dataset.design === currentDesign());
  const K = knownLetters();
  for (const b of settings.querySelectorAll("[data-letter]")) b.setAttribute("aria-pressed", K.includes(b.dataset.letter));
  settings.querySelector('[data-letters="all"]').disabled = K.length === LETTERS.length;
  settings.querySelector('[data-letters="none"]').disabled = !K.length;
}
// Bekannte Buchstaben speichern (alle = kein Eintrag, dann gelten auch später hinzukommende);
// eine offene Levelliste zeigt sofort, was jetzt geht
function setKnownLetters(list) {
  store.set("letters", list.length === LETTERS.length ? null : LETTERS.filter((l) => list.includes(l)));
  if (document.documentElement.classList.contains("fixed")) return;
  const y = scrollY;
  route();
  scrollTo(0, y);
}
$("#letterGrid").innerHTML = LETTERS.map((l) => `<button class="letter" type="button" data-letter="${l}" aria-pressed="true">${l}</button>`).join("");
// Vorschaukarten: tragen selbst data-design und zeigen so die Farben des jeweiligen Designs
$("#designs").innerHTML = DESIGNS.map((d) => `
  <button class="design" type="button" role="radio" data-design="${d.id}">
    <span class="design-tiles">${[1, 2, 3, 4].map((i) => `<i style="background:var(--tile-${i});color:var(--obj-${i})"></i>`).join("")}</span>
    <span class="design-name">${icon("check")}${esc(d.name)}</span>
  </button>`).join("");
// Einstellungen öffnen, optional gleich bei einem Abschnitt (id seiner Überschrift)
function openSettings(at = null) {
  syncSettings();
  settings.showModal();
  settings.scrollTop = 0;
  // unter die schwebende Kopfzeile des Dialogs: deren Höhe abziehen
  if (at) settings.scrollTop = $("#" + at).offsetTop - $(".sheet-head", settings).offsetHeight - 8;
}
$("#settingsBtn").addEventListener("click", () => openSettings());
// Ausgegrautes Level angetippt: sagen, warum es nicht geht, und den Weg zur Auswahl anbieten
async function explainOff() {
  if (await ask("Für dieses Spiel sind nicht genug Buchstaben ausgewählt.", { ok: "Einstellungen", cancel: "Schließen" })) openSettings("lettersLabel");
}
settings.addEventListener("click", (e) => {
  if (e.target === settings) return settings.close(); // Tipp neben das Fenster
  const b = e.target.closest("button");
  if (!b) return;
  if (b.hasAttribute("data-close")) return settings.close();
  if (b.dataset.mode) {
    raw.set("theme", b.dataset.mode === "auto" ? null : b.dataset.mode);
    switchTheme(modeTheme(b.dataset.mode));
  }
  if (b.dataset.design && b.dataset.design !== currentDesign()) {
    const id = b.dataset.design;
    raw.set("design", id === "salbei" ? null : id);
    restyle(() => { applyDesign(id); syncSettings(); });
  }
  if (b.dataset.sound) {
    raw.set("sound", b.dataset.sound === "off" ? "off" : null);
    clickSound(); // erst nach dem Umschalten: „Laut“ klickt hörbar, „Lautlos“ nicht mehr
  }
  if (b.hasAttribute("data-reset-all")) return resetAllStars();
  if (b.dataset.step) store.set("questions", clampQuestions(questionsPerLevel() + +b.dataset.step));
  if (b.dataset.letter) {
    const K = knownLetters(), l = b.dataset.letter;
    setKnownLetters(K.includes(l) ? K.filter((x) => x !== l) : [...K, l]);
  }
  if (b.dataset.letters) setKnownLetters(b.dataset.letters === "all" ? LETTERS : []);
  syncSettings();
});

/* ---------- Konfetti (ruhig: langsam fallend, sanftes Schaukeln) ---------- */

const canvas = $("#confetti"), ctx = canvas.getContext("2d");
let pieces = [], confettiRAF = 0;

function confetti(originEl) {
  if (reduceMotion.matches) return;
  canvas.classList.add("on"); // vorher display: none (s. CSS)
  const dpr = window.devicePixelRatio || 1;
  // tatsächliche Größe der Leinwand (kann in der iOS-App höher sein als innerHeight, s. CSS)
  canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = getComputedStyle(document.documentElement).getPropertyValue("--confetti").split(",").map((s) => s.trim()).filter(Boolean);
  const r = originEl ? originEl.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  const ox = r.left + r.width / 2, oy = r.top + r.height / 2;
  for (let i = 0; i < 70; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9, v = 5 + Math.random() * 6;
    pieces.push({
      x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2,
      w: 7 + Math.random() * 7, h: 5 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.15,
      sway: Math.random() * 6, color: pick(colors), life: 0, round: Math.random() < 0.35,
    });
  }
  if (!confettiRAF) confettiRAF = requestAnimationFrame(tick);
}
function tick() {
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  pieces = pieces.filter((p) => p.life < 150 && p.y < canvas.clientHeight + 30);
  for (const p of pieces) {
    p.life++;
    p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.16;
    p.x += p.vx + Math.sin((p.life + p.sway * 10) / 14) * 0.6; p.y += p.vy; p.rot += p.vr;
    ctx.globalAlpha = Math.min(1, (150 - p.life) / 40);
    ctx.fillStyle = p.color;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.h / 2 + 1, 0, Math.PI * 2); ctx.fill(); }
    else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  confettiRAF = pieces.length ? requestAnimationFrame(tick) : 0;
  if (!pieces.length) { ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight); canvas.classList.remove("on"); }
}

/* ---------- Bildschirme ---------- */

const app = $("#app");
let current = null;   // aktuelle Frage
let session = null;   // { game, id, level, index, used, timer }

function setBar({ title = "", back = false, progress = null }) {
  $("#barTitle").textContent = title;
  $("#backBtn").hidden = !back;
  const p = $("#progress");
  p.innerHTML = progress ? Array.from({ length: session.total }, (_, i) =>
    `<i class="${i < progress.done ? "done" : i === progress.done ? "now" : ""}${session?.missed.has(i) ? " bad" : ""}"></i>`).join("") : "";
}

function show(html) {
  app.innerHTML = `<section class="screen">${html}</section>`;
  window.scrollTo(0, 0);
}

function renderHome() {
  document.documentElement.classList.add("fixed", "home");
  setBar({ title: "" });
  show(`
    <h1 class="hello">Was möchtest du lernen?</h1>
    <div class="choices">
      ${Object.entries(GAMES).map(([id, g]) => `
        <button class="card" type="button" data-go="#/${id}">
          <span class="card-glyphs">${g.glyphs ? g.glyphs.map((c) => `<span>${c}</span>`).join("")
            : g.shapes.map((f, i) => shapeSVG(f, `var(--obj-${i + 1})`, "", "outline")).join("")}</span>
          <span class="card-label">${g.title}</span>
        </button>`).join("")}
    </div>`);
}

function renderLevels(game) {
  setBar({ title: GAMES[game].title, back: true });
  const won = store.get("won", {});
  // Nicht spielbar (zu wenige bekannte Buchstaben): ausgegraut, mit Hinweis statt Beschreibung;
  // Antippen startet nichts, sondern erklärt es (data-off)
  const desc = (l, on) => on ? esc(l.desc) : "Mehr Buchstaben nötig";
  const target = (on, hash) => on ? `data-go="${hash}"` : `data-off aria-disabled="true"`;
  const tile = (l) => {
    if (l.tiers) {
      const on = l.tiers.map(usable), any = on.some(Boolean);
      return `
    <div class="level tiered ${l.tiers.some((t, i) => won[wonKey(game, l.id, i + 1)]) ? "won" : ""}${any ? "" : " off"}">
      <span class="level-num">${icon(l.icon)}</span>
      <span class="level-text"><span class="level-name">${esc(l.name)}</span><span class="level-desc">${desc(l, any)}</span>
        <span class="tiers${l.tiers.length === 2 ? " two" : ""}">${l.tiers.map((t, i) => `
          <button class="tier${on[i] ? "" : " off"}" type="button" ${target(on[i], `#/${game}/${l.id}/${i + 1}`)}
            aria-label="${esc(l.name)} ${esc(t.label)}">${(t.html ?? esc(t.label)).replace(/[↔→]/g, '<span class="tier-arrow">$&</span>')}</button>`).join("")}
        </span>
      </span>
      <span class="level-star">${icon("star")}</span>
    </div>`;
    }
    const on = usable(l);
    return `
    <button class="level ${won[wonKey(game, l.id)] ? "won" : ""}${on ? "" : " off"}" type="button" ${target(on, `#/${game}/${l.id}`)}>
      <span class="level-num">${icon(l.icon)}</span>
      <span class="level-text"><span class="level-name">${esc(l.name)}</span><span class="level-desc">${desc(l, on)}</span></span>
      <span class="level-star">${icon("star")}</span>
    </button>`;
  };
  // Abschnitte: ein Level mit section beginnt einen neuen (Überschrift + eigene Masonry-Liste)
  const groups = [];
  for (const l of levelsOf(game)) {
    if (l.section || !groups.length) groups.push({ title: l.section, levels: [] });
    groups.at(-1).levels.push(l);
  }
  // Gar keine Buchstaben ausgewählt: oben ein Hinweis, wo man das ändert
  const hint = game === "buchstaben" && !knownLetters().length ? `
    <div class="letters-hint">
      <p>Es sind keine Buchstaben ausgewählt. In den Einstellungen kannst du unter „Bekannte Buchstaben“ welche aktivieren.</p>
      <button type="button" data-open-letters>${icon("settings")}Buchstaben auswählen</button>
    </div>` : "";
  show(`${hint}${groups.map((g) => `
    ${g.title ? `<h3 class="level-section">${esc(g.title)}</h3>` : ""}
    <div class="levels">${g.levels.map(tile).join("")}</div>`).join("")}
    ${Object.keys(won).some((k) => k.startsWith(`${game}/`))
      ? `<button class="reset-stars" type="button" data-reset="${game}">${icon("rotate-ccw")}Sterne zurücksetzen</button>` : ""}`);
  layoutLevels();
}

// Sterne einer Kategorie löschen (mit Rückfrage, damit Kinder das nicht aus Versehen tun)
async function resetStars(game) {
  if (!await ask(`Alle Sterne bei „${GAMES[game].title}“ zurücksetzen?`, { ok: "Zurücksetzen", cancel: "Abbrechen", danger: true })) return;
  const won = store.get("won", {});
  for (const k of Object.keys(won)) if (k.startsWith(`${game}/`)) delete won[k];
  store.set("won", won);
  renderLevels(game);
}

function startLevel(game, id, tier = 0) {
  let level = LEVELS[game][id - 1];
  if (!level) return go(`#/${game}`, true);
  if (level.tiers) {
    // ohne oder mit ungültiger Stufe: die leichteste
    if (!level.tiers[tier - 1]) tier = 1;
    level = { ...level, make: level.tiers[tier - 1].make, ok: level.tiers[tier - 1].ok };
  } else tier = 0;
  // Ausgegraut (z. B. über eine gespeicherte Adresse erreicht): zurück zur Levelliste
  if (!usable(level)) return go(`#/${game}`, true);
  clearTimeout(session?.timer);
  session = { game, id, tier, level, index: 0, total: questionsPerLevel(), used: new Set(), missed: new Set() }; // missed: Fragen mit Fehlversuch
  if (level.memory) return startMemory();
  nextQuestion();
}

function nextQuestion() {
  const s = session;
  if (s.index >= s.total) return renderDone();
  // Bekannte Buchstaben mitten im Level so geändert, dass es nicht mehr geht: zur Levelliste
  if (!usable(s.level)) return go(`#/${s.game}`, true);
  current = s.level.make(s.used);
  setBar({ title: "", back: true, progress: { done: s.index } });
  const cls = `answers ${current.layout || ""}`;
  show(`
    <div class="stage">
      <div class="prompt-text">${current.textHTML || esc(current.text)}</div>
      ${current.prompt}
    </div>
    <div class="${cls}" style="--cols:${current.cols || 3}">
      ${current.options.map((o, i) => `<button class="answer" type="button" data-i="${i}"${o.label ? ` aria-label="${esc(o.label)}"` : ""}>${o.html}</button>`).join("")}
    </div>`);
}

function answer(btn) {
  const o = current.options[+btn.dataset.i];
  const box = btn.parentElement;
  if (o.value === current.answer) {
    box.classList.add("locked");
    btn.classList.add("right");
    box.querySelectorAll(".answer:not(.right)").forEach((b) => b.classList.add("dim"));
    chime(); confetti(btn);
    session.index++;
    $("#progress").children[session.index - 1]?.classList.replace("now", "done");
    session.timer = setTimeout(nextQuestion, 1500);
  } else {
    btn.classList.remove("wrong"); void btn.offsetWidth; btn.classList.add("wrong");
    boop();
    // Ein Fehlversuch genügt, damit die Frage als falsch zählt (auch wenn danach die richtige kommt)
    session.missed.add(session.index);
    $("#progress").children[session.index]?.classList.add("bad");
    setTimeout(() => { btn.classList.remove("wrong"); btn.classList.add("dim"); }, 700);
  }
}

/* ---------- Memory-Spiel ----------
   Ein Paar zählt für die Sterne als Fehler, wenn das Kind es „vergessen“ hat: Es deckte eine
   Karte auf, deren Partner es schon gesehen hatte, und griff daneben. Einfaches Danebengreifen
   gehört zum Memory und zählt nicht. */

function startMemory() {
  const s = session;
  const pairs = s.level.memory(MEMORY_PAIRS);
  s.total = pairs.length;
  s.cards = shuffle(pairs.flatMap((p, i) => [{ pair: i, ...p.a }, { pair: i, ...p.b }]));
  s.open = []; s.seen = new Set(); s.forgot = new Set();
  setBar({ title: "", back: true }); // keine Punkte oben: Memory hat kein Richtig/Falsch je Zug
  show(`
    <div class="prompt-text mem-prompt">Finde die Paare!</div>
    <div class="memory">${s.cards.map((c, i) => `
      <button class="mem" type="button" data-c="${i}" aria-label="Karte ${i + 1}, verdeckt">
        <span class="mem-in"><span class="mem-back"></span><span class="mem-front">${c.html}</span></span>
      </button>`).join("")}</div>`);
  layoutMemory();
}

// 3 × 4 oder 4 × 3: was die Karten größer macht (hochkant 3 Spalten, quer 4)
function layoutMemory() {
  const grid = $(".memory");
  if (!grid) return;
  const n = grid.children.length, { width: W, height: H } = grid.getBoundingClientRect();
  let best = { size: 0, cols: 3 };
  for (const cols of [3, 4]) {
    const rows = Math.ceil(n / cols), size = Math.min(W / cols, (H / rows) * 1.15);
    if (size > best.size + 1) best = { size, cols };
  }
  grid.style.setProperty("--cols", best.cols);
  grid.style.setProperty("--rows", Math.ceil(n / best.cols));
}
window.addEventListener("resize", layoutMemory);

// Levelliste im Raster: jede Kachel bekommt so viele Einheiten (--unit) Höhe, wie sie braucht.
// Breit zwei Spalten, spaltenweise gefüllt, so ausgeglichen wie möglich (links bei Gleichstand länger).
function layoutLevels() {
  for (const list of document.querySelectorAll(".levels")) {
    const tiles = [...list.children];
    list.classList.add("measuring");
    const cs = getComputedStyle(list), unit = parseFloat(cs.getPropertyValue("--unit")), gap = parseFloat(cs.rowGap);
    const spans = tiles.map((t) => Math.max(1, Math.ceil((t.offsetHeight + gap) / (unit + gap) - 0.01)));
    list.classList.remove("measuring");
    tiles.forEach((t, i) => t.style.setProperty("--span", spans[i]));
    const total = spans.reduce((a, b) => a + b, 0);
    // ausgeglichenste Teilung (Reihenfolge bleibt); bei Gleichstand die mit der längeren linken Spalte
    let left = total, sum = 0;
    for (const n of spans) {
      sum += n;
      const d = Math.abs(2 * sum - total), best = Math.abs(2 * left - total);
      if (d < best || (d === best && sum > left)) left = sum;
    }
    // Kacheln bis zur Teilung in Spalte 1, die übrigen in Spalte 2 (CSS nutzt --col nur breit)
    let acc = 0;
    tiles.forEach((t, i) => { t.style.setProperty("--col", acc < left ? 1 : 2); acc += spans[i]; });
  }
}
window.addEventListener("resize", layoutLevels);
document.fonts?.ready.then(layoutLevels); // Jost lädt nach: Höhen ändern sich

function flip(btn) {
  const s = session, i = +btn.dataset.c, c = s.cards[i];
  if (btn.classList.contains("open") || s.open.length >= 2) return;
  btn.classList.add("open");
  btn.setAttribute("aria-label", c.label);
  s.open.push(i);
  if (s.open.length < 2) return s.seen.add(i);
  const [x, y] = s.open, a = s.cards[x], buttons = s.open.map((k) => $(`.mem[data-c="${k}"]`));
  s.seen.add(i);
  if (a.pair === c.pair) {
    s.open = [];
    buttons.forEach((b) => b.classList.add("found"));
    chime(); confetti(btn);
    if (s.forgot.has(a.pair)) s.missed.add(s.index);
    s.index++;
    if (s.index >= s.total) s.timer = setTimeout(renderDone, 1300);
  } else {
    // Partner der ersten Karte war schon bekannt → vergessen
    const partner = s.cards.findIndex((k, j) => j !== x && k.pair === a.pair);
    if (s.seen.has(partner) && partner !== y) s.forgot.add(a.pair);
    s.timer = setTimeout(() => {
      buttons.forEach((b, j) => { b.classList.remove("open"); b.setAttribute("aria-label", `Karte ${s.open[j] + 1}, verdeckt`); });
      s.open = [];
    }, 1100);
  }
}

function renderDone() {
  const { game, id, tier } = session;
  const won = store.get("won", {}); won[wonKey(game, id, tier)] = true; store.set("won", won);
  current = null;
  setBar({ title: "", back: true, progress: session.level.memory ? null : { done: session.total } });
  // Sterne im Verhältnis der richtig (ohne Fehlversuch) beantworteten Fragen, von fünf
  const stars = Math.round(5 * (session.total - session.missed.size) / session.total);
  show(`
    <div class="done">
      <div class="done-stars" role="img" aria-label="${stars} von 5 Sternen">${Array.from({ length: 5 }, (_, i) =>
        icon("star", `style="--i:${i}"${i < stars ? "" : ` class="off"`}`)).join("")}</div>
      <h2>${stars === 5 ? "Super gemacht!" : stars >= 3 ? "Gut gemacht!" : "Schön geübt!"}</h2>
      <div class="done-actions">
        <button class="answer" type="button" data-again>${icon("rotate-ccw")}Noch mal</button>
        <button class="answer" type="button" data-up="#/${game}">${icon("house")}Übersicht</button>
      </div>
    </div>`);
  fanfare();
  setTimeout(() => confetti(), 200); setTimeout(() => confetti(), 900);
}

/* ---------- Routing ---------- */

// Jeder Verlaufseintrag merkt sich, von wo man kam (state.prev). So kann „nach oben“
// (Zurück-Button, „Übersicht“) echt zurückgehen, statt einen neuen Eintrag anzulegen –
// sonst führt die Zurück-Taste am Handy wieder ins Level statt aus der App.
function go(hash, replace = false) {
  if (replace) history.replaceState({ prev: history.state?.prev ?? null }, "", hash);
  else history.pushState({ prev: location.hash }, "", hash);
  route();
}
function up(target) {
  if (history.state?.prev === target) history.back();
  else go(target, true);
}

function route() {
  clearTimeout(session?.timer);
  const [, game, id, tier] = (location.hash.replace(/^#\/?/, "#/").match(/^#\/([a-z]*)\/?(\d*)\/?(\d*)/) || []);
  // Startseite und Spiel scrollen nicht, nur die Levelliste
  document.documentElement.classList.remove("home");
  document.documentElement.classList.toggle("fixed", !!(game && id));
  document.documentElement.classList.toggle("game", !!(game && id));
  current = null;
  if (game && GAMES[game] && id) return startLevel(game, +id, +tier || 0);
  if (game && GAMES[game]) return renderLevels(game);
  if (game) return go("#/", true);
  renderHome();
}

window.addEventListener("popstate", route);

$("#backBtn").addEventListener("click", () => {
  const [, game, id] = location.hash.match(/^#\/([a-z]*)\/?(\d*)/) || [];
  up(id ? `#/${game}` : "#/");
});

app.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.go) return go(t.dataset.go);
  if (t.hasAttribute("data-off")) return explainOff();
  if (t.hasAttribute("data-open-letters")) return openSettings("lettersLabel");
  if (t.dataset.up) return up(t.dataset.up);
  if (t.classList.contains("answer") && t.dataset.i !== undefined) return answer(t);
  if (t.classList.contains("mem")) return flip(t);
  if (t.hasAttribute("data-again")) return startLevel(session.game, session.id, session.tier);
  if (t.dataset.reset) return resetStars(t.dataset.reset);
});

/* ---------- Wackelfreies Tippen ----------
   Kinder verrutschen oft mit dem Finger, bevor sie loslassen; der Browser wertet das dann
   als Wischen und löst keinen Klick aus. Deshalb bei den Antwort-Buttons und Memory-Karten im Spiel selbst
   entscheiden: Beginnt eine Berührung in einem solchen Button, bleibt der Finger die ganze Zeit
   innerhalb dieses Buttons und endet sie dort, ist das ein Klick – egal wie weit er sich darin
   bewegt hat. Den Klick, den der Browser bei kleiner Bewegung zusätzlich schickt, verschlucken
   wir dann. Alle anderen Buttons behalten das normale Verhalten des Browsers.
   Voraussetzung: touch-action: none auf diesen Buttons (CSS), sonst bricht der Browser die
   Berührung beim ersten Verrutschen mit pointercancel ab. Die Mausbedienung bleibt unberührt. */
const WOBBLE_TAP = ".answer[data-i], .mem";
let tap = null;              // { id, btn, rect, inside }
let swallowClicksUntil = 0;
const within = (r, e) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
document.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" || !e.isPrimary) return;
  const btn = e.target.closest(WOBBLE_TAP);
  tap = btn && !btn.disabled ? { id: e.pointerId, btn, rect: btn.getBoundingClientRect(), inside: true } : null;
});
document.addEventListener("pointermove", (e) => {
  if (tap && e.pointerId === tap.id && !within(tap.rect, e)) tap.inside = false;
});
document.addEventListener("pointerup", (e) => {
  const t = tap; tap = null;
  if (!t || e.pointerId !== t.id || !t.inside || !within(t.rect, e)) return;
  // Ist der Button inzwischen gesperrt (z. B. Antwort schon gewertet), nichts tun
  if (!t.btn.isConnected || getComputedStyle(t.btn).pointerEvents === "none") return;
  swallowClicksUntil = performance.now() + 600;
  t.btn.click();
  // Nach dem Klick neu stempeln: Blockiert der Klick (z. B. ein alert()), wäre die Frist danach
  // abgelaufen, der echte Klick käme durch und die Aktion liefe doppelt.
  swallowClicksUntil = performance.now() + 600;
});
document.addEventListener("pointercancel", () => { tap = null; });
window.addEventListener("click", (e) => {
  if (e.isTrusted && performance.now() < swallowClicksUntil) { e.stopPropagation(); e.preventDefault(); }
}, true);

/* ---------- Klick-Ton ----------
   Für jeden Button außer Antworten und Memory-Karten (die haben eigene Klänge). Läuft in der
   Capture-Phase nach dem Verschlucken doppelter Klicks oben, klickt also nur einmal. */
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled || b.matches(".mem, .answer[data-i], [data-sound]")) return;
  clickSound();
}, true);

/* ---------- Kein Zoomen ----------
   Kinder vergrößern sonst oft aus Versehen. Android: Viewport-Meta + touch-action im CSS.
   iOS ignoriert beides absichtlich, dort die Zwei-Finger-Geste selbst abfangen. */
for (const type of ["gesturestart", "gesturechange"]) document.addEventListener(type, (e) => e.preventDefault());
document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

/* ---------- Start ---------- */

if (!location.hash) history.replaceState(null, "", "#/");
route();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {}));
}
