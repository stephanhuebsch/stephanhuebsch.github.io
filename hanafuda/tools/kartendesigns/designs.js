// Fünf Kartendesigns. Jedes liefert card(c) und back(), beide als SVG-Text mit viewBox 0 0 100 164.
import { W, H, f, l, circ, ell, g, rng, PLANTS, MOTIFS, ribbon, flower5, sakura, kiku, mapleLeaf, heartLeaf, leaf } from "./motifs.js";

// ---------- Deck (wie js/cards.js der App) ----------
const SPECIAL = [
  [["hikari", "kranich"], ["tanzaku", "poem"]], [["tane", "buschsaenger"], ["tanzaku", "poem"]], [["hikari", "vorhang"], ["tanzaku", "poem"]],
  [["tane", "kuckuck"], ["tanzaku", "red"]], [["tane", "bruecke"], ["tanzaku", "red"]], [["tane", "schmetterlinge"], ["tanzaku", "blue"]],
  [["tane", "eber"], ["tanzaku", "red"]], [["hikari", "vollmond"], ["tane", "wildgaense"]], [["tane", "sakeschale"], ["tanzaku", "blue"]],
  [["tane", "hirsch"], ["tanzaku", "blue"]], [["hikari", "dichter"], ["tane", "schwalbe"], ["tanzaku", "red"]], [["hikari", "phoenix"]],
];
export const DECK = SPECIAL.flatMap((sp, m) => {
  const mm = String(m + 1).padStart(2, "0");
  const cards = sp.map(([type, a]) => type === "tanzaku" ? { id: `${mm}-tanzaku`, month: m, type, ribbon: a } : { id: `${mm}-${type}`, month: m, type, motif: a });
  const k = 4 - sp.length;
  for (let i = 1; i <= k; i++) cards.push({ id: k === 1 ? `${mm}-kasu` : `${mm}-kasu-${i}`, month: m, type: "kasu", n: i });
  return cards;
});
export const MONTH_NAMES = ["Januar · Kiefer", "Februar · Pflaume", "März · Kirsche", "April · Glyzinie", "Mai · Schwertlilie", "Juni · Pfingstrose",
  "Juli · Buschklee", "August · Chinaschilf", "September · Chrysantheme", "Oktober · Ahorn", "November · Weide", "Dezember · Paulownie"];
const MONTH_COLOR = ["#2f6b46", "#b5304f", "#cf5d86", "#6d4f9e", "#3a55a4", "#a8265f", "#8a4a2b", "#55606b", "#a97400", "#bf3a1b", "#4c7a2a", "#54407c"];
const seedOf = (c) => c.month * 10 + (c.n || 0) + (c.type === "kasu" ? 0 : c.type.length);

const BASE = {
  leaf: "#3f8a4a", leaf2: "#2a5e34", trunk: "#6b4a32", ground: "#c9a24a", hill: "#2b2b2b", blossom: "#d8344f", pink: "#f2a7bd", pink2: "#d9567c",
  purple: "#8a62c4", purple2: "#b796e6", iris: "#5b4bb3", iris2: "#7f70d6", gold: "#e8b931", red: "#d63a2f", red2: "#f06a5a", clover: "#b8336a",
  grass: "#6f8f3a", plume: "#efe6cf", yellow: "#f2c230", yellow2: "#f7dc6f", orange: "#ee7d2b", sun: "#e0402f", ink: "#1d1b1b", white: "#fbfaf5",
  bird: "#8a9a3a", white2: "#e9e6dc", belly: "#d9d48a", bird2: "#6e7680", moon: "#f6e7a8", moonsky: "#c9452f", water: "#3d7ec2", wood: "#9b6a3c", wood2: "#b98552",
  wing: "#f4d24b", wing2: "#f6efe0", boar: "#8a5a34", goose: "#3b3b46", cup: "#c8322b", cup2: "#e8574b", deer: "#c7883f", antler: "#6b4a32",
  rain: "#8fa1b3", umbrella: "#e3b23c", robe: "#c33a2e", skin: "#f2d3b0", frog: "#57a64a", swallow: "#24365e", phoenix: "#d6372b",
  tail1: "#e8b931", tail2: "#3aa35a", tail3: "#3a6fc4", tail4: "#d6372b", ribbonRed: "#d4352c", ribbonBlue: "#2f55b5", poemInk: "#1d1b1b",
};
const pal = (over = {}) => { const p = { ...BASE, ...over }; return { c: (k) => p[k] ?? "#f0f" }; };
const mono = (col) => ({ c: () => col });
const svg = (id, inner) => `<svg class="d-${id}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${inner.replace(/<style>(.*?)<\/style>/, (m, css) => `<style>${css.replace(/\.(f|l)\{/g, `.d-${id} .$1{`)}</style>`)}</svg>`;
const art = (c, P, opts = {}) => {
  const R = rng(seedOf(c) + 7);
  const mot = c.motif ? MOTIFS[c.motif](P) : {};
  let plant = PLANTS[c.month](P, R);
  if (c.type === "kasu" && c.n % 2 === 0) plant = g("translate(100 0) scale(-1 1)", plant);
  return (opts.noUnder ? "" : mot.under || "") + plant + (c.type === "tanzaku" ? ribbon(c.ribbon, P, opts.marks !== false) : "") + (mot.over || "");
};
const text = (x, y, s, size, fill, weight = 800, anchor = "middle") => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif">${s}</text>`;

// ============ 1. Klar: für Anfänger ============
const POINTS = { hikari: 20, tane: 10, tanzaku: 5, kasu: 1 };
const TRIO = ["schmetterlinge", "eber", "hirsch"], SAKE = ["vorhang", "vollmond", "sakeschale"];
function starPath(cx, cy, r1, r2, k) {
  let d = "";
  for (let i = 0; i < k * 2; i++) { const a = (i * Math.PI) / k - Math.PI / 2, r = i % 2 ? r2 : r1; d += (i ? "L" : "M") + (cx + r * Math.cos(a)).toFixed(2) + " " + (cy + r * Math.sin(a)).toFixed(2); }
  return d + "Z";
}
const klar = {
  id: "klar", name: "Klar",
  about: "Für Anfänger: ganz ohne Kanji. Oben links steht der Monat als Zahl, oben rechts der Wert der Karte (20, 10, 5 oder 1). Die Form des Werts zeigt die Art: Stern für Lichter, Kreis für Tiere und Dinge, Schleife für Bänder in ihrer Farbe (rot mit weißer Welle = Gedichtband), grauer Punkt für einfache Karten. Unten zeigen kleine Zeichen, wer zusammen eine Kombination ergibt: Becher für Mond, Vorhang und Sakeschale, drei Punkte für Eber, Hirsch und Schmetterlinge. Ein farbiger Rand in der Monatsfarbe hilft beim Zuordnen.",
  edge: "#f6f1e4",
  card(c) {
    const P = pal(), mc = MONTH_COLOR[c.month];
    let s = `<rect width="100" height="164" fill="#fffaf0"/>` + `<g clip-path="url(#clipCard)">${art(c, P, { marks: false })}</g>`;
    s += `<rect x="2" y="2" width="96" height="160" rx="4" fill="none" stroke="${mc}" stroke-width="3.2"/>`;
    s += circ(15, 15, 11.5, "#fffaf0", "") + `<circle cx="15" cy="15" r="10" fill="${mc}"/>` + text(15, 19.6, c.month + 1, c.month >= 9 ? 11 : 13, "#fff");
    const v = POINTS[c.type];
    if (c.type === "hikari") s += `<path d="${starPath(85, 15, 13.5, 9, 10)}" fill="#f2c230" stroke="#fffaf0" stroke-width="1.5"/>` + text(85, 19, v, 11, "#3a2a00");
    else if (c.type === "tane") s += `<circle cx="85" cy="15" r="11" fill="#1f8a7a" stroke="#fffaf0" stroke-width="1.5"/>` + text(85, 19, v, 11, "#fff");
    else if (c.type === "tanzaku") {
      const rc = c.ribbon === "blue" ? "#2f55b5" : "#d4352c";
      s += `<path d="M77 3 H93 V27 L85 22 L77 27Z" fill="${rc}" stroke="#fffaf0" stroke-width="1.5"/>` + text(85, 17, v, 11, "#fff");
      if (c.ribbon === "poem") s += `<path d="M79 21.5 q1.5 -1.6 3 0 t3 0 t3 0 t3 0" fill="none" stroke="#fff" stroke-width="1.1"/>`;
    } else s += `<circle cx="85" cy="15" r="9" fill="#8b8f98" stroke="#fffaf0" stroke-width="1.5"/>` + text(85, 18.8, v, 10, "#fff");
    const badges = [];
    if (SAKE.includes(c.motif)) badges.push(`<path d="M-6 -3 H6 Q5 4 0 4 Q-5 4 -6 -3Z M-2 4 H2 V6 H-2Z" fill="#c8322b"/>`);
    if (TRIO.includes(c.motif)) badges.push(`<circle cx="-4.5" cy="0" r="2" fill="#7a4fb3"/><circle cx="0" cy="0" r="2" fill="#7a4fb3"/><circle cx="4.5" cy="0" r="2" fill="#7a4fb3"/>`);
    if (c.motif === "dichter") badges.push(`<path d="M-6 1 Q0 -7 6 1Z M0 -3 V6" fill="#e3b23c" stroke="#5a4a2a" stroke-width=".8"/>`);
    badges.forEach((b, i) => { const x = 50 + (i - (badges.length - 1) / 2) * 20; s += `<rect x="${x - 9}" y="146" width="18" height="12" rx="6" fill="#fffaf0" stroke="#d9d0bc" stroke-width=".8"/>` + g(`translate(${x} 152)`, b); });
    return svg("klar", `<style>.f{fill:var(--c);stroke:#0000003a;stroke-width:.45;stroke-linejoin:round}.l{fill:none;stroke:var(--c);stroke-width:var(--lw);stroke-linecap:round;stroke-linejoin:round}</style>` + s);
  },
  back() {
    let s = `<rect width="100" height="164" rx="5" fill="#f6f1e4"/><rect x="6" y="6" width="88" height="152" rx="3" fill="#1f8a7a"/>`;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; s += `<circle cx="${50 + 26 * Math.cos(a)}" cy="${82 + 26 * Math.sin(a)}" r="5.5" fill="${MONTH_COLOR[i]}" stroke="#f6f1e4" stroke-width="1.2"/>` + text(50 + 26 * Math.cos(a), 84.3 + 26 * Math.sin(a), i + 1, 6, "#fff"); }
    return svg("klar", s + `<circle cx="50" cy="82" r="12" fill="#f6f1e4"/><path d="${starPath(50, 82, 8, 5, 10)}" fill="#f2c230"/>`);
  },
};

// ============ 2. Mon: Familienwappen ============
function crest(m, col, hole) {
  const C = { c: () => col };
  const F = (d, x = "") => f(d, col, x);
  let s = "";
  switch (m) {
    case 0: for (let i = 0; i < 3; i++) s += g(`rotate(${i * 120})`, F("M-15 -4 Q-15 -20 0 -22 Q15 -20 15 -4Z") + l("M0 -4 L-11 -14 M0 -4 L-5 -19 M0 -4 L0 -21 M0 -4 L5 -19 M0 -4 L11 -14", hole, 1)); s += circ(0, 0, 5, col); break;
    case 1: for (let i = 0; i < 5; i++) { const a = (i * 72 - 90) * Math.PI / 180; s += circ(13 * Math.cos(a), 13 * Math.sin(a), 10, col); } s += circ(0, 0, 6, hole); for (let i = 0; i < 5; i++) { const a = (i * 72 - 54) * Math.PI / 180; s += circ(3.5 * Math.cos(a), 3.5 * Math.sin(a), 1.2, col); } break;
    case 2: s += sakura(0, 0, 25, { c: (k) => (k === "pink2" ? hole : col) }); break;
    case 3: for (const side of [-1, 1]) for (let j = 0; j < 9; j++) { const a = (-70 + j * 17) * Math.PI / 180; const r = 5.4 - j * .4; s += ell(side * 20 * Math.cos(a), 20 * Math.sin(a) + 2, r, r * .72, 0, col); } s += l("M-16 -20 Q0 -28 16 -20", col, 2.4) + circ(0, -25, 2.6, col); break;
    case 4: for (const r of [-28, 0, 28]) s += leaf(0, 24, 30, 5, r, col); for (const a of [210, 330, 90]) { const rr = a * Math.PI / 180; s += ell(9 * Math.cos(rr), -8 + 9 * Math.sin(rr), 8, 4.2, a + 90, col); } s += circ(0, -8, 3, hole); break;
    case 5: for (let i = 0; i < 8; i++) { const a = i * 45 * Math.PI / 180; s += circ(12 * Math.cos(a), -4 + 12 * Math.sin(a), 8, col); } s += circ(0, -4, 7, hole) + circ(0, -4, 4, col) + leaf(-10, 20, 16, 6, -50, col) + leaf(10, 20, 16, 6, 50, col); break;
    case 6: for (let i = 0; i < 16; i++) { const a = i * 22.5; s += leaf(0, 0, 9, 3, 0, col).replace('transform="', `transform="rotate(${a}) translate(0 -20) `); } s += circ(0, 0, 6, col); for (let i = 0; i < 6; i++) { const a = i * 60 * Math.PI / 180; s += circ(11 * Math.cos(a), 11 * Math.sin(a), 2.4, col); } break;
    case 7: s += F("M-4 -26 A26 26 0 1 0 22 10 A20 20 0 1 1 -4 -26Z"); s += l("M-14 24 Q-6 0 8 -18 M-4 24 Q4 6 20 -8 M-20 18 Q-18 0 -10 -12", col, 2.2); break;
    case 8: for (let i = 0; i < 16; i++) s += g(`rotate(${i * 22.5})`, f("M-3.6 -6 L-4.6 -24 A4.6 4.6 0 0 1 4.6 -24 L3.6 -6Z", col)); s += circ(0, 0, 7, col) + circ(0, 0, 4.5, hole); break;
    case 9: s += mapleLeaf(0, 2, 28, 0, col); break;
    case 10: for (let i = 0; i < 7; i++) { const x = -18 + i * 6; s += l(`M${x} -24 Q${x + (i % 2 ? 4 : -4)} 0 ${x + 2} ${18 - Math.abs(i - 3) * 3}`, col, 1.8); } s += l("M-22 -24 Q0 -30 22 -24", col, 3); break;
    case 11: {
      const leafK = (rot) => g(`rotate(${rot} 0 6)`, f("M0 28 C-11 24 -14 12 -8 7 C-5 5 -2 6 0 8 C2 6 5 5 8 7 C14 12 11 24 0 28Z", col) + l("M0 9 L0 26 M0 16 L-5 12 M0 16 L5 12 M0 21 L-6 18 M0 21 L6 18", hole, .9));
      s += leafK(-52) + leafK(52) + leafK(0);
      for (const [x, k, top] of [[-13, 3, -12], [0, 5, -24], [13, 3, -12]]) { s += l(`M${x} 5 L${x} ${top}`, col, 1.4); for (let j = 0; j < k; j++) s += circ(x, top + j * 4.2 + 1, 2.3, col); }
      break;
    }
  }
  return s;
}
const mon = {
  id: "mon", name: "Mon",
  about: "Jeder Monat als Familienwappen (Mon), wie es in Japan auf Kimonos und Laternen steht. Die Pflanze wird zum Zeichen im Kreis, das man auch klein am Tisch sofort erkennt. Lichter haben Blattgold als Grund, Tiere und Dinge erscheinen als Scherenschnitt, Bänder laufen als breiter Streifen hinter dem Wappen. Ruhig, edel, zweifarbig.",
  edge: "#1c1a24",
  card(c) {
    const mc = MONTH_COLOR[c.month], cream = "#f4ead2", gold = "#c9a23a";
    const bg = c.type === "hikari" ? gold : mc, ink = c.type === "hikari" ? "#2a2018" : cream;
    let s = `<rect width="100" height="164" fill="${bg}"/>`;
    if (c.type === "hikari") s += `<rect width="100" height="164" fill="url(#goldLeaf)"/>`;
    if (c.type === "kasu" && c.n === 2) s += `<rect width="100" height="164" fill="url(#monDots)" opacity=".35"/>`;
    if (c.type === "kasu" && c.n === 3) s += `<rect width="100" height="164" fill="url(#monLines)" opacity=".3"/>`;
    s += `<rect x="4" y="4" width="92" height="156" rx="3" fill="none" stroke="${ink}" stroke-width=".8" opacity=".7"/>`;
    const ring = (x, y, r, sc) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${ink}" stroke-width="${2.2 * sc}"/>` + g(`translate(${x} ${y}) scale(${sc})`, crest(c.month, ink, bg));
    if (c.type === "tanzaku") {
      const rc = c.ribbon === "blue" ? "#2b4aa0" : "#c8322b";
      s += `<rect x="36" y="0" width="28" height="164" fill="${rc}"/><rect x="36" y="0" width="28" height="164" fill="none" stroke="${cream}" stroke-width="1.2"/>`;
      if (c.ribbon === "poem") s += l("M44 16 h12 M44 22 h8 M44 136 h12 M44 142 h9 M44 148 h12", cream, 1.6);
      s += `<circle cx="50" cy="82" r="31" fill="${bg}"/>` + ring(50, 82, 30, 1);
    } else if (c.type === "kasu") s += ring(50, 82, 33, 1.1);
    else {
      const P = mono(ink);
      s += `<g opacity=".14">${ring(50, 100, 34, 1.12)}</g>` + ring(20, 20, 11, .36) + `<g clip-path="url(#clipInner)">${(c.motif === "vollmond" ? `<circle cx="50" cy="70" r="30" fill="${cream}" stroke="${ink}" stroke-width="2"/>` : "") + (MOTIFS[c.motif](P).over || "")}</g>`;
      if (c.motif === "kranich") s += `<circle cx="76" cy="30" r="12" fill="none" stroke="${ink}" stroke-width="2"/>`;
    }
    return svg("mon", `<style>.f{fill:var(--c)}.l{fill:none;stroke:var(--c);stroke-width:var(--lw);stroke-linecap:round;stroke-linejoin:round}</style>` + s);
  },
  back() {
    let s = `<rect width="100" height="164" rx="5" fill="#1c1a24"/><rect width="100" height="164" fill="url(#monDots)" opacity=".25"/>`;
    s += `<circle cx="50" cy="82" r="24" fill="none" stroke="#c9a23a" stroke-width="2"/>` + g("translate(50 82) scale(.75)", crest(8, "#c9a23a", "#1c1a24"));
    return svg("mon", `<style>.f{fill:var(--c)}.l{fill:none;stroke:var(--c);stroke-width:var(--lw)}</style>` + s);
  },
};

// ============ 3. Scherenschnitt ============
const PAPER = ["#e9efe2", "#f6e3e3", "#fbe8ef", "#ece6f5", "#e3e9f6", "#f7e2ea", "#f3e8dc", "#e8e4dd", "#f6eed6", "#f7e4d9", "#e4eedd", "#ebe5f0"];
const kirie = {
  id: "kirie", name: "Scherenschnitt",
  about: "Wie aus farbigem Papier geschnitten und übereinandergelegt: weiche Pastellfarben, jede Lage wirft einen feinen Schatten. Ein cremefarbenes Passepartout rahmt das Bild, bei den Lichtern ist es golden. Verspielt und ruhig zugleich.",
  edge: "#efe6d2",
  card(c) {
    const P = pal({ leaf: "#7fb08a", leaf2: "#5d8f6b", trunk: "#8b6b55", ground: "#d9c08a", hill: "#5a5560", blossom: "#e07a8a", pink: "#f4c2d0", pink2: "#e595ad",
      purple: "#a48fd0", purple2: "#c9b8ea", iris: "#7b77c9", iris2: "#a3a0e0", red: "#e0675e", red2: "#f2948a", yellow: "#f2cf6b", yellow2: "#f8e3a0",
      orange: "#f0a060", sun: "#e8735f", moonsky: "#e8a27f", moon: "#fbf3d2", ink: "#3c3a44", white: "#fffdf8", goose: "#5a5560", water: "#8fb4d9" });
    let s = `<rect width="100" height="164" fill="${PAPER[c.month]}"/>` + `<g clip-path="url(#clipCard)" filter="url(#paperShadow)">${art(c, P)}</g>`;
    const frame = c.type === "hikari" ? "url(#goldPaper)" : "#f7f0e0";
    s += `<path fill-rule="evenodd" d="M0 0 H100 V164 H0Z M9 9 H91 V155 H9Z" fill="${frame}" filter="url(#frameShadow)"/>`;
    s += `<path fill-rule="evenodd" d="M0 0 H100 V164 H0Z M9 9 H91 V155 H9Z" fill="none"/>`;
    for (let i = 0; i <= c.month; i++) s += `<circle cx="${50 - c.month * 2.6 + i * 5.2}" cy="160" r="1.3" fill="${c.type === "hikari" ? "#7a5a12" : "#bba98a"}"/>`;
    return svg("kirie", `<style>.f{fill:var(--c)}.l{fill:none;stroke:var(--c);stroke-width:calc(var(--lw) * 1.2);stroke-linecap:round;stroke-linejoin:round}</style>` + s);
  },
  back() {
    let s = `<rect width="100" height="164" rx="5" fill="#efe6d2"/><g filter="url(#paperShadow)">`;
    for (let i = 0; i < 6; i++) s += `<circle cx="50" cy="82" r="${40 - i * 6}" fill="${["#e8b9c4", "#f4d3a8", "#bcd6c0", "#c9c0e6", "#f2c4b0", "#fdf6e6"][i]}"/>`;
    return svg("kirie", s + "</g>" + sakura(50, 82, 9, { c: (k) => (k === "pink2" ? "#e595ad" : "#f4c2d0") }).replace(/class="f" style="--c:([^"]*)"/g, 'fill="$1"'));
  },
};

// ============ 4. Neon ============
const neon = {
  id: "neon", name: "Neon",
  about: "Leuchtschrift in der Nacht: Alle Motive als feine Lichtlinien auf fast schwarzem Grund, mit sanftem Glühen. Jeder Monat hat seinen Rahmen in eigener Farbe, die Lichter einen doppelten goldenen. Modern und auffällig, besonders schön im dunklen Raum.",
  edge: "#0c0f22",
  card(c) {
    const P = pal({ leaf: "#3cf5a6", leaf2: "#22c98a", trunk: "#ff9b52", ground: "#ffcf5a", hill: "#5ad1ff", blossom: "#ff4d8d", pink: "#ff8ad8", pink2: "#ff4db8",
      purple: "#b77cff", purple2: "#d6a8ff", iris: "#7c8cff", iris2: "#a8b4ff", gold: "#ffe35a", red: "#ff4d6a", red2: "#ff8a9a", clover: "#ff5fb0",
      grass: "#9dff5a", plume: "#fff6c8", yellow: "#ffe35a", yellow2: "#fff09a", orange: "#ffa24d", sun: "#ff4d6a", ink: "#9fdcff", white: "#eaf8ff",
      bird: "#c8ff5a", belly: "#fff6a8", bird2: "#9fdcff", moon: "#fff3a8", moonsky: "#ff4d6a", water: "#5ad1ff", wood: "#ffb36b", wood2: "#ffcf9a",
      wing: "#ffe35a", wing2: "#ffffff", boar: "#ffb36b", goose: "#eaf8ff", cup: "#ff4d6a", cup2: "#ff8a9a", deer: "#ffcf5a", antler: "#ffb36b",
      rain: "#5ad1ff", umbrella: "#ffe35a", robe: "#ff4d6a", skin: "#ffd9b8", frog: "#3cf5a6", swallow: "#7cc4ff", phoenix: "#ff4d6a", ribbonRed: "#ff3d5a", ribbonBlue: "#4d8cff", poemInk: "#ffffff" });
    const NEON = ["#3cf5a6", "#ff4d8d", "#ff8ad8", "#b77cff", "#7c8cff", "#ff4db8", "#ff5fb0", "#5ad1ff", "#ffe35a", "#ff7a4d", "#9dff5a", "#c08cff"];
    let s = `<rect width="100" height="164" fill="#0c0f22"/><rect width="100" height="164" fill="url(#neonGrid)"/>`;
    s += `<g clip-path="url(#clipNeon)"><g filter="url(#glow)">${art(c, P)}</g></g>`;
    const fc = c.type === "hikari" ? "#ffe35a" : NEON[c.month];
    s += `<g filter="url(#glow)"><rect x="4" y="4" width="92" height="156" rx="5" fill="none" stroke="${fc}" stroke-width="1.2"/>` + (c.type === "hikari" ? `<rect x="7" y="7" width="86" height="150" rx="3.5" fill="none" stroke="${fc}" stroke-width=".7"/>` : "") + `</g>`;
    return svg("neon", `<style>.f{fill:var(--c);fill-opacity:.14;stroke:var(--c);stroke-width:.9;stroke-linejoin:round}.l{fill:none;stroke:var(--c);stroke-width:calc(var(--lw) * .55);stroke-linecap:round;stroke-linejoin:round}</style>` + s);
  },
  back() {
    const s = `<rect width="100" height="164" rx="5" fill="#0c0f22"/><rect width="100" height="164" fill="url(#neonGrid)"/><g filter="url(#glow)" fill="none" stroke-width="1.2">`
      + `<rect x="6" y="6" width="88" height="152" rx="5" stroke="#ff4d8d"/><circle cx="50" cy="82" r="22" stroke="#5ad1ff"/><circle cx="50" cy="82" r="15" stroke="#ffe35a"/>`
      + `<path d="M50 60 V104 M28 82 H72" stroke="#ff4d8d" stroke-width=".7"/></g>`;
    return svg("neon", s);
  },
};

// ============ 5. Bauhaus ============
const BH = { red: "#d8322a", blue: "#1f4fa8", yellow: "#f2c12e", black: "#161616", cream: "#f1ebdd", green: "#2f7d4f", pink: "#e98aa4", purple: "#6a4aa6", orange: "#e8742a" };
const tri = (x, y, w, h, c) => `<path d="M${x - w / 2} ${y} L${x} ${y - h} L${x + w / 2} ${y}Z" fill="${c}"/>`;
const cc = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const rect = (x, y, w, h, c, rot = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"/>`;
const BH_PLANTS = [
  () => rect(46, 96, 8, 68, BH.black) + tri(50, 70, 56, 40, BH.green) + tri(50, 96, 72, 44, BH.green) + tri(50, 124, 84, 46, BH.green) + `<path d="M0 164 A50 22 0 0 1 100 164Z" fill="${BH.yellow}"/>`,
  () => rect(-10, 100, 130, 7, BH.black, -32) + rect(30, 60, 70, 4, BH.black, -60) + [[22, 116, 9], [44, 98, 7], [64, 82, 10], [82, 62, 6], [54, 50, 6], [78, 108, 5], [30, 140, 6]].map(([x, y, r]) => cc(x, y, r, BH.red) + cc(x, y, r * .35, BH.yellow)).join(""),
  () => rect(-10, 120, 130, 6, BH.black, 28) + [[20, 40, 16], [52, 30, 18], [80, 48, 15], [36, 70, 14], [68, 78, 16], [18, 100, 11], [86, 92, 10]].map(([x, y, r]) => cc(x, y, r, BH.pink) + cc(x, y, r * .3, BH.red)).join(""),
  () => rect(0, 12, 100, 6, BH.black) + [16, 38, 62, 84].map((x, i) => Array.from({ length: 8 + (i % 2) * 2 }, (_, j) => cc(x, 26 + j * 10, 5.6 - j * .4, j % 2 ? BH.purple : BH.blue)).join("")).join(""),
  () => [[14, 164, 10, 90], [30, 164, 10, 120], [48, 164, 10, 74], [64, 164, 10, 110], [80, 164, 10, 84], [94, 164, 10, 100]].map(([x, y, w, h]) => tri(x, y, w, h, BH.green)).join("") + [[34, 54], [70, 66]].map(([x, y]) => `<rect x="${x - 9}" y="${y - 9}" width="18" height="18" fill="${BH.blue}" transform="rotate(45 ${x} ${y})"/>` + cc(x, y, 3, BH.yellow)).join(""),
  () => tri(24, 164, 30, 60, BH.green) + tri(76, 164, 30, 66, BH.green) + tri(50, 164, 26, 40, BH.black) + [[40, 96, 22], [70, 62, 17]].map(([x, y, r]) => cc(x, y, r, BH.red) + cc(x, y, r * .66, BH.pink) + cc(x, y, r * .33, BH.red)).join(""),
  () => `<path d="M0 164 A50 18 0 0 1 100 164Z" fill="${BH.yellow}"/>` + [[0, 160, 80], [20, 160, 60], [40, 160, 90]].map(([x, y, r]) => `<path d="M${x} ${y} A${r} ${r} 0 0 1 ${x + r} ${y - r}" fill="none" stroke="${BH.black}" stroke-width="2"/>`).join("") + Array.from({ length: 16 }, (_, i) => cc(10 + (i * 37) % 84, 40 + (i * 53) % 110, 3, i % 3 ? BH.red : BH.purple)).join(""),
  () => `<path d="M0 164 V110 A50 40 0 0 1 100 110 V164Z" fill="${BH.black}"/>` + Array.from({ length: 9 }, (_, i) => rect(8 + i * 10.5, 40 + (i % 3) * 10, 1.6, 70, BH.cream, (i % 2 ? 8 : -8))).join(""),
  () => { let s = ""; for (let i = 0; i < 16; i++) s += `<path d="M50 80 L${50 + 40 * Math.cos((i * 22.5 - 5) * Math.PI / 180)} ${80 + 40 * Math.sin((i * 22.5 - 5) * Math.PI / 180)} L${50 + 40 * Math.cos((i * 22.5 + 5) * Math.PI / 180)} ${80 + 40 * Math.sin((i * 22.5 + 5) * Math.PI / 180)}Z" fill="${i % 2 ? BH.yellow : BH.orange}"/>`; return s + cc(50, 80, 12, BH.red) + tri(30, 164, 22, 44, BH.green) + tri(70, 164, 22, 50, BH.green); },
  () => rect(10, 30, 90, 4, BH.black, -14) + [[20, 50], [44, 40], [70, 34], [32, 80], [62, 74], [84, 92], [24, 118], [52, 110], [76, 132], [40, 146]].map(([x, y], i) => `<rect x="${x - 8}" y="${y - 8}" width="16" height="16" fill="${i % 3 ? BH.red : BH.orange}" transform="rotate(45 ${x} ${y})"/>`).join(""),
  () => rect(0, 0, 100, 8, BH.black) + Array.from({ length: 8 }, (_, i) => rect(6 + i * 12.5, 8, 2.2, 70 + (i * 29) % 70, BH.green) + `<path d="M${7 + i * 12.5 - 5} ${78 + (i * 29) % 70} A6 6 0 0 0 ${7 + i * 12.5 + 7} ${78 + (i * 29) % 70}Z" fill="${BH.green}"/>`).join(""),
  () => [[22, 164, 26], [50, 150, 30], [78, 164, 26]].map(([x, y, r]) => `<path d="M${x - r} ${y} A${r} ${r} 0 0 1 ${x + r} ${y}Z" fill="${BH.green}"/>`).join("") + [[30, 70], [50, 56], [70, 70]].map(([x, top]) => rect(x - 1, top, 2, 60, BH.black) + Array.from({ length: 4 }, (_, j) => cc(x, top + 4 + j * 9, 4.5, BH.purple)).join("")).join(""),
];
const BH_BG = [BH.cream, BH.cream, BH.blue, BH.cream, BH.yellow, BH.cream, BH.cream, BH.red, BH.blue, BH.cream, BH.yellow, BH.cream];
const bauhaus = {
  id: "bauhaus", name: "Bauhaus",
  about: "Die Pflanzen zurückgeführt auf Kreis, Dreieck und Quadrat, in kräftigem Rot, Blau, Gelb und Schwarz. Kiefer als gestapelte Dreiecke, Chrysantheme als Sonnenrad, Glyzinie als Perlenschnur. Lichter tragen ein gelbes Feld, Tiere und Dinge stehen als schwarze Silhouette davor, Bänder als farbiger Balken quer über der Karte. Grafisch, klar und sehr gut aus der Ferne lesbar.",
  edge: "#161616",
  card(c) {
    let s = `<rect width="100" height="164" fill="${BH_BG[c.month]}"/>`;
    if (c.type === "hikari") s += rect(0, 0, 100, 70, BH.yellow) + cc(c.motif === "vollmond" ? 50 : 72, 36, 24, c.motif === "vollmond" ? BH.cream : BH.red);
    s += `<g clip-path="url(#clipCard)">${c.type === "kasu" && c.n % 2 === 0 ? g("translate(100 0) scale(-1 1)", BH_PLANTS[c.month]()) : BH_PLANTS[c.month]()}</g>`;
    if (c.type === "tanzaku") {
      const rc = c.ribbon === "blue" ? BH.blue : BH.red;
      s += rect(-20, 70, 140, 16, rc, -24) + (c.ribbon === "poem" ? rect(-20, 76, 140, 4, BH.black, -24) : "");
    } else if (c.motif) s += `<g clip-path="url(#clipCard)">${MOTIFS[c.motif](mono(BH.black)).over || ""}</g>`;
    if (c.type === "kasu" && c.n === 2) s += `<path d="M100 0 V24 A24 24 0 0 1 76 0Z" fill="${BH.black}"/>`;
    if (c.type === "kasu" && c.n === 3) s += rect(80, 4, 16, 16, BH.red);
    s += `<rect x="0" y="0" width="100" height="164" fill="none" stroke="${BH.black}" stroke-width="5"/>`;
    s += rect(4, 144, 16, 16, BH.black) + text(12, 156, c.month + 1, 10, BH.cream, 800);
    return svg("bauhaus", `<style>.f{fill:var(--c)}.l{fill:none;stroke:var(--c);stroke-width:var(--lw);stroke-linecap:butt}</style>` + s);
  },
  back() {
    return svg("bauhaus", `<rect width="100" height="164" rx="5" fill="${BH.black}"/>` + rect(10, 10, 80, 144, BH.cream) + cc(50, 60, 22, BH.red) + rect(28, 92, 44, 44, BH.blue) + tri(50, 140, 50, 36, BH.yellow));
  },
};

export const DESIGNS = [klar, mon, kirie, neon, bauhaus];

// Gemeinsame defs für alle Karten auf der Seite (Muster, Filter, Masken)
export const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <clipPath id="clipCard" clipPathUnits="userSpaceOnUse"><rect width="100" height="164"/></clipPath>
  <clipPath id="clipNeon" clipPathUnits="userSpaceOnUse"><rect x="4.6" y="4.6" width="90.8" height="154.8" rx="4.6"/></clipPath>
  <clipPath id="clipInner" clipPathUnits="userSpaceOnUse"><rect x="5" y="5" width="90" height="154"/></clipPath>
  <pattern id="goldLeaf" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="#c9a23a"/><rect width="9" height="9" fill="#d4b04a"/><rect x="9" y="9" width="9" height="9" fill="#bd9530"/></pattern>
  <pattern id="monDots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1" fill="#000"/></pattern>
  <pattern id="monLines" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.4" height="6" fill="#000"/></pattern>
  <pattern id="neonGrid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0 H0 V10" fill="none" stroke="#1c2347" stroke-width=".4"/></pattern>
  <linearGradient id="goldPaper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9c96a"/><stop offset=".5" stop-color="#f6e2a0"/><stop offset="1" stop-color="#c9a23a"/></linearGradient>
  <filter id="paperShadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx=".6" dy="1" stdDeviation=".7" flood-color="#3a2a1a" flood-opacity=".35"/></filter>
  <filter id="frameShadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="0" stdDeviation="1.4" flood-color="#3a2a1a" flood-opacity=".45"/></filter>
  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs></svg>`;
