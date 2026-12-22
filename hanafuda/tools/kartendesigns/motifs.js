// Formen-Bibliothek: Pflanzen der zwölf Monate und die besonderen Motive, in Kartenkoordinaten 100 × 164.
// Jede Form ruft P.c(name) für ihre Farbe; das Design entscheidet, wie .f (Fläche) und .l (Linie) aussehen.
export const W = 100, H = 164;
const n = (v) => Math.round(v * 100) / 100;
export const f = (d, c, x = "") => `<path class="f" style="--c:${c}" d="${d}" ${x}/>`;
export const l = (d, c, w = 2, x = "") => `<path class="l" style="--c:${c};--lw:${w}" d="${d}" ${x}/>`;
export const circ = (x, y, r, c, cls = "f") => `<circle class="${cls}" style="--c:${c}" cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`;
export const ell = (x, y, rx, ry, rot, c, cls = "f") => `<ellipse class="${cls}" style="--c:${c}" cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" transform="rotate(${n(rot)} ${n(x)} ${n(y)})"/>`;
export const g = (t, inner) => `<g transform="${t}">${inner}</g>`;
const rad = (a) => (a * Math.PI) / 180;
const pt = (cx, cy, r, a) => [n(cx + r * Math.cos(rad(a))), n(cy + r * Math.sin(rad(a)))];

export function rng(seed) {
  let a = seed * 2654435761 >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- Bausteine ----------
export function flower5(x, y, r, P, petal = "blossom", center = "gold") {
  let s = "";
  for (let i = 0; i < 5; i++) { const [px, py] = pt(x, y, r * 0.62, -90 + i * 72); s += circ(px, py, r * 0.55, P.c(petal)); }
  return s + circ(x, y, r * 0.32, P.c(center));
}
export function sakura(x, y, r, P, rot = 0) {
  const p = `M0 0 C${-r * .55} ${-r * .2} ${-r * .6} ${-r * .85} ${-r * .2} ${-r} L0 ${-r * .82} L${r * .2} ${-r} C${r * .6} ${-r * .85} ${r * .55} ${-r * .2} 0 0Z`;
  let s = "";
  for (let i = 0; i < 5; i++) s += f(p, P.c("pink"), `transform="translate(${n(x)} ${n(y)}) rotate(${n(rot + i * 72)})"`);
  return s + circ(x, y, r * .22, P.c("pink2"));
}
export function leaf(x, y, len, wid, rot, c) {
  return f(`M0 0 Q${wid} ${-len / 2} 0 ${-len} Q${-wid} ${-len / 2} 0 0Z`, c, `transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)})"`);
}
export function kiku(x, y, r, P, count = 18) {
  let s = "";
  for (let i = 0; i < count; i++) { const a = i * 360 / count; const [px, py] = pt(x, y, r * .55, a); s += ell(px, py, r * .45, r * .13, a, P.c("yellow")); }
  for (let i = 0; i < count - 6; i++) { const a = i * 360 / (count - 6) + 10; const [px, py] = pt(x, y, r * .3, a); s += ell(px, py, r * .28, r * .1, a, P.c("yellow2")); }
  return s + circ(x, y, r * .16, P.c("gold"));
}
export function mapleLeaf(x, y, s, rot, c) {
  const tips = [[165, .62], [-145, .86], [-90, 1], [-35, .86], [15, .62]];
  const pts = [pt(0, 0, s * .3, 125)];
  tips.forEach(([a, k], i) => { pts.push(pt(0, 0, s * k, a)); if (i < 4) pts.push(pt(0, 0, s * .34, a + (tips[i + 1][0] - a + (i === 0 ? 360 : 0)) / 2)); });
  pts.push(pt(0, 0, s * .3, 55));
  const t = `transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)})"`;
  return f(`M0 ${n(s * .18)} L` + pts.map((p) => p.join(" ")).join(" L") + "Z", c, t) + l(`M0 ${n(s * .18)} L0 ${n(s * .55)}`, c, .8, t);
}
export function heartLeaf(x, y, s, rot, P) {
  const d = `M0 0 C${-20 * s} ${-5 * s} ${-24 * s} ${-28 * s} ${-8 * s} ${-34 * s} C${-3 * s} ${-36 * s} 0 ${-32 * s} 0 ${-30 * s} C0 ${-32 * s} ${3 * s} ${-36 * s} ${8 * s} ${-34 * s} C${24 * s} ${-28 * s} ${20 * s} ${-5 * s} 0 0Z`;
  const t = `transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)})"`;
  return f(d, P.c("leaf"), t) + l(`M0 0 L0 ${-30 * s} M0 ${-12 * s} L${-9 * s} ${-20 * s} M0 ${-12 * s} L${9 * s} ${-20 * s}`, P.c("leaf2"), .8, t);
}
function clump(x, y, w, P) {
  let s = f(`M${n(x - w)} ${n(y)} Q${n(x - w)} ${n(y - w * .75)} ${n(x)} ${n(y - w * .8)} Q${n(x + w)} ${n(y - w * .75)} ${n(x + w)} ${n(y)}Z`, P.c("leaf"));
  let d = "";
  for (let i = 0; i <= 8; i++) { const a = 192 + i * 19.5; const [px, py] = pt(x, y, w * .72, a); d += `M${n(x)} ${n(y)} L${px} ${py}`; }
  return s + l(d, P.c("leaf2"), .7);
}
const ground = (P, y = 146) => f(`M0 164 V${y} Q25 ${y - 10} 50 ${y - 4} T100 ${y - 8} V164Z`, P.c("ground"));

// ---------- Pflanzen ----------
export const PLANTS = [
  // 1 Kiefer
  (P, R) => {
    const j = () => (R() - .5) * 8;
    return ground(P) + l("M62 164 C70 130 40 122 52 82", P.c("trunk"), 6) + l("M52 108 C36 102 26 96 18 99 M55 96 C70 88 80 86 88 91", P.c("trunk"), 3)
      + clump(52 + j(), 80 + j(), 24, P) + clump(20 + j(), 100 + j(), 16, P) + clump(86 + j(), 93 + j(), 15, P) + clump(36 + j(), 128, 13, P);
  },
  // 2 Pflaume
  (P, R) => {
    let s = l("M-2 150 C28 132 34 104 54 94 S80 66 104 58", P.c("trunk"), 5) + l("M42 108 C30 92 32 74 22 62 M70 76 C72 62 82 52 80 40", P.c("trunk"), 2.5);
    for (const [x, y, r] of [[22, 62, 7], [33, 86, 6], [58, 92, 7], [80, 40, 6], [76, 70, 7], [94, 60, 6], [14, 140, 6], [45, 118, 5]]) s += flower5(x + (R() - .5) * 4, y + (R() - .5) * 4, r, P);
    for (const [x, y] of [[28, 72], [72, 52], [88, 72], [52, 104]]) s += circ(x, y, 2, P.c("blossom"));
    return s;
  },
  // 3 Kirsche
  (P, R) => {
    let s = l("M104 150 C70 128 66 96 46 84 S16 60 -4 54", P.c("trunk"), 4.5) + l("M60 106 C70 88 66 70 78 58", P.c("trunk"), 2.5);
    for (let i = 0; i < 16; i++) { const x = 10 + R() * 80, y = 20 + R() * 70; s += sakura(x, y, 6 + R() * 2.5, P, R() * 72); }
    return s;
  },
  // 4 Glyzinie
  (P, R) => {
    let s = l("M-4 14 C24 24 46 6 70 16 S96 22 104 12", P.c("trunk"), 2.5);
    for (const [x, y, r] of [[10, 20, 8], [34, 16, 60], [58, 12, -30], [84, 20, 30]]) s += leaf(x, y, 12, 4, r, P.c("leaf"));
    for (const x0 of [18, 44, 70, 92]) {
      const len = 14 + Math.floor(R() * 6);
      for (let j = 0; j < len; j++) { const y = 26 + j * 5.2, x = x0 + Math.sin(j * .6) * 2.5; const rx = 4.2 - j * .16; s += ell(x, y, rx, rx * .7, 0, P.c(j % 2 ? "purple" : "purple2")); }
    }
    return s;
  },
  // 5 Schwertlilie
  (P, R) => {
    let s = "";
    for (const [x, dx, top] of [[18, -8, 70], [30, 6, 50], [44, -4, 84], [58, 8, 58], [70, -2, 76], [84, 6, 62], [94, -6, 90]]) s += f(`M${x - 3} 164 Q${x + dx * .3} 118 ${x + dx} ${top} Q${x + dx * .3 + 4} 118 ${x + 3} 164Z`, P.c(R() > .5 ? "leaf" : "leaf2"));
    for (const [x, y] of [[36, 58], [72, 46]]) {
      s += l(`M${x} ${y + 6} L${x + 2} 150`, P.c("leaf2"), 1.5);
      for (const a of [-150, -30, 90]) { const [px, py] = pt(x, y + 2, 7, a + 180); s += ell(px, py, 7, 3.6, a + 180 + 90, P.c("iris")); }
      for (const a of [-90, 30, 150]) { const [px, py] = pt(x, y - 2, 5, a); s += ell(px, py, 5, 2.4, a + 90, P.c("iris2")); }
      s += circ(x, y, 2, P.c("gold"));
    }
    return s;
  },
  // 6 Pfingstrose
  (P, R) => {
    let s = "";
    for (const [x, y, r] of [[18, 140, -40], [40, 150, -10], [70, 146, 25], [88, 132, 50], [30, 110, -60], [76, 108, 60]]) s += leaf(x, y, 26, 8, r, P.c("leaf2"));
    for (const [x, y, k] of [[38, 96, 1], [70, 64, .8]]) {
      for (let i = 0; i < 9; i++) { const [px, py] = pt(x, y, 11 * k, i * 40 + R() * 10); s += circ(px, py, 9 * k, P.c("red")); }
      for (let i = 0; i < 6; i++) { const [px, py] = pt(x, y, 6 * k, i * 60 + 20); s += circ(px, py, 7 * k, P.c("red2")); }
      s += circ(x, y, 5 * k, P.c("red")) + circ(x, y, 2.4 * k, P.c("gold"));
    }
    return s;
  },
  // 7 Buschklee
  (P, R) => {
    let s = ground(P, 150);
    for (const [x0, x1, y1] of [[10, 70, 30], [30, 96, 60], [60, 6, 50], [80, 30, 80], [50, 92, 100]]) {
      const cx = (x0 + x1) / 2, cy = y1 - 10;
      s += l(`M${x0} 156 Q${cx} ${cy} ${x1} ${y1}`, P.c("leaf2"), 1.2);
      for (let t = .2; t < 1; t += .11) {
        const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, y = (1 - t) ** 2 * 156 + 2 * (1 - t) * t * cy + t * t * y1;
        s += R() > .45 ? circ(x + (R() - .5) * 5, y + (R() - .5) * 5, 2.1, P.c("clover")) : ell(x + 3, y + 2, 3, 1.4, R() * 180, P.c("leaf"));
      }
    }
    return s;
  },
  // 8 Chinaschilf
  (P, R) => {
    let s = f("M0 164 V104 Q50 66 100 104 V164Z", P.c("hill"));
    let d = "", plume = "";
    for (let i = 0; i < 9; i++) {
      const x = 6 + i * 11 + (R() - .5) * 4, base = 104 - Math.sin((x / 100) * Math.PI) * 30, top = base - 30 - R() * 24, bend = (R() - .5) * 18;
      d += `M${n(x)} ${n(base + 6)} Q${n(x + bend * .4)} ${n((base + top) / 2)} ${n(x + bend)} ${n(top)}`;
      for (let k = 0; k < 4; k++) plume += `M${n(x + bend)} ${n(top + k * 3)} q${n(4 + k)} ${n(-3 - k)} ${n(8 + k)} ${n(-1)}`;
    }
    return s + l(d, P.c("grass"), 1.2) + l(plume, P.c("plume"), 1);
  },
  // 9 Chrysantheme
  (P, R) => {
    let s = "";
    for (const [x, y, r] of [[20, 150, -30], [50, 152, 0], [80, 148, 30]]) s += l(`M${x} 164 L${x + r * .3} ${y - 40}`, P.c("leaf2"), 1.6);
    for (const [x, y] of [[16, 126], [36, 138], [62, 132], [86, 122], [28, 104], [74, 100]]) { s += circ(x, y, 6, P.c("leaf")) + circ(x + 5, y - 3, 5, P.c("leaf")) + circ(x - 4, y - 4, 5, P.c("leaf")); }
    for (const [x, y, r] of [[34, 88, 15], [70, 74, 13], [52, 50, 11]]) s += kiku(x + (R() - .5) * 4, y, r, P);
    return s;
  },
  // 10 Ahorn
  (P, R) => {
    let s = l("M104 24 C70 30 50 50 30 54 M66 36 C60 54 64 70 56 84", P.c("trunk"), 2.5);
    for (let i = 0; i < 12; i++) s += mapleLeaf(8 + R() * 84, 14 + R() * 140, 9 + R() * 4, R() * 60 - 30, P.c(R() > .4 ? "red" : "orange"));
    return s;
  },
  // 11 Weide
  (P, R) => {
    let s = "";
    for (let i = 0; i < 7; i++) {
      const x = 6 + i * 15 + (R() - .5) * 6, sway = (R() - .5) * 20, len = 90 + R() * 60;
      s += l(`M${n(x)} -2 Q${n(x + sway)} ${n(len / 2)} ${n(x + sway * .4)} ${n(len)}`, P.c("trunk"), 1);
      for (let t = .15; t < 1; t += .12) { const y = t * len, xx = x + sway * (2 * t * (1 - t)) + sway * .4 * t * t; s += leaf(xx, y, 9, 2.2, 150 + (i % 2 ? 30 : -30), P.c("leaf")); }
    }
    return s;
  },
  // 12 Paulownie
  (P, R) => {
    let s = heartLeaf(28, 160, 1.3, -20, P) + heartLeaf(72, 162, 1.25, 22, P) + heartLeaf(50, 150, 1.1, 0, P);
    for (const [x, top] of [[30, 64], [50, 52], [70, 66]]) {
      s += l(`M${x} 112 L${x} ${top}`, P.c("leaf2"), 1.2);
      for (let j = 0; j < 4; j++) for (const dx of [-5, 0, 5]) s += circ(x + dx * (1 - j * .15), top + 6 + j * 8 + Math.abs(dx) * .3, 2.6, P.c("purple"));
    }
    return s;
  },
];

// ---------- Besondere Motive: { under, over } ----------
export const MOTIFS = {
  kranich: (P) => ({
    under: circ(70, 40, 26, P.c("sun")),
    over: f("M22 110 C14 116 12 128 20 132 C24 128 30 122 34 116Z", P.c("ink"))
      + f("M26 112 C28 100 42 96 52 102 C58 106 58 114 54 120 C46 126 32 124 26 112Z", P.c("white"))
      + f("M32 104 C38 96 48 96 54 102 C46 104 40 110 34 116Z", P.c("white2"))
      + l("M52 106 C60 96 50 80 56 66", P.c("ink"), 4.6) + l("M53 104 C58 98 54 90 54 86", P.c("white"), 3)
      + circ(57.5, 62.5, 4.2, P.c("white")) + circ(57.5, 59.6, 2.2, P.c("red")) + f("M60.5 61 L77 57 L60.8 64Z", P.c("gold")) + circ(58.6, 62, .8, P.c("ink"))
      + l("M38 123 L35 152 M35 152 L30 154 M35 152 L39 155 M46 123 L48 152 M48 152 L44 155 M48 152 L53 154", P.c("ink"), 1.6),
  }),
  buschsaenger: (P) => ({
    over: f("M48 64 L36 70 L40 62Z", P.c("bird")) + ell(56, 60, 11, 7.5, -15, P.c("bird")) + ell(57, 63, 7, 3.6, -15, P.c("belly")) + circ(66, 52, 5.2, P.c("bird"))
      + f("M70.5 51 L76 52 L70.5 54Z", P.c("ink")) + circ(67.5, 51, 1, P.c("ink")),
  }),
  vorhang: (P) => {
    let d = "M4 100 H96 V124";
    for (let i = 0; i < 9; i++) d += ` A5.1 5.1 0 0 1 ${n(96 - (i + 1) * 10.22)} 124`;
    d += " Z";
    let s = l("M2 99 H98", P.c("trunk"), 2.4) + f(d, P.c("red")) + f("M4 108 H96 V114 H4Z", P.c("white"));
    for (const x of [18, 50, 82]) s += circ(x, 111, 4, P.c("red")) + circ(x, 111, 2, P.c("gold"));
    return { over: s };
  },
  kuckuck: (P) => ({
    over: f("M78 16 A12 12 0 1 0 90 34 A9 9 0 1 1 78 16Z", P.c("moon")) + f("M56 44 C62 34 70 28 82 24 C74 32 68 40 62 46Z", P.c("bird2")) + f("M45 48 L26 57 L31 50 L44 45Z", P.c("bird2"))
      + ell(56, 46, 12, 4.4, -12, P.c("bird2")) + f("M50 45 C46 34 40 26 30 19 C44 23 54 32 60 43Z", P.c("bird2")) + circ(67, 42, 3.8, P.c("bird2")) + f("M70.5 41 L76 42 L70.5 44Z", P.c("gold")) + circ(68, 41.3, .8, P.c("ink")),
  }),
  bruecke: (P) => ({
    over: f("M0 132 Q50 122 100 134 V146 Q50 136 0 146Z", P.c("water")) + f("M4 128 L48 116 L51 124 L7 136Z", P.c("wood")) + f("M44 118 L94 132 L91 140 L41 126Z", P.c("wood2"))
      + l("M10 136 V146 M44 126 V136 M88 140 V150", P.c("wood"), 2),
  }),
  schmetterlinge: (P) => {
    const b = (x, y, s, r) => g(`translate(${x} ${y}) rotate(${r}) scale(${s})`, ell(-6, -5, 7, 5, -30, P.c("wing")) + ell(6, -5, 7, 5, 30, P.c("wing")) + ell(-4, 4, 4.5, 3.5, 30, P.c("wing2")) + ell(4, 4, 4.5, 3.5, -30, P.c("wing2"))
      + circ(-6, -5, 1.6, P.c("ink")) + circ(6, -5, 1.6, P.c("ink")) + l("M0 -8 L0 8 M0 -8 L-3 -13 M0 -8 L3 -13", P.c("ink"), 1));
    return { over: b(30, 40, 1.1, -15) + b(70, 28, .9, 20) };
  },
  eber: (P) => ({
    over: f("M20 130 C18 112 35 100 55 102 C72 104 82 112 84 122 L91 126 C89 131 85 132 80 131 C76 137 70 139 64 138 L62 148 H56 L57 138 C45 139 35 139 30 137 L28 148 H22 L23 134 C21 133 20 132 20 130Z", P.c("boar"))
      + l("M30 106 C44 98 62 98 74 106", P.c("ink"), 1.2) + f("M84 126 L90 121 L86 128Z", P.c("white")) + circ(78, 116, 1.4, P.c("ink")),
  }),
  wildgaense: (P) => {
    const b = (x, y, k) => f(`M${x - 13 * k} ${y + 2 * k} Q${x - 5 * k} ${y - 8 * k} ${x} ${y} Q${x + 5 * k} ${y - 8 * k} ${x + 13 * k} ${y + 2 * k} Q${x + 5 * k} ${y - 2 * k} ${x + 1.5 * k} ${y + 3 * k} L${x + 4 * k} ${y + 4 * k} L${x} ${y + 4.6 * k} L${x - 1.5 * k} ${y + 3 * k} Q${x - 5 * k} ${y - 2 * k} ${x - 13 * k} ${y + 2 * k}Z`, P.c("goose"));
    return { over: b(26, 48, 1) + b(52, 34, 1.15) + b(76, 22, .9) };
  },
  vollmond: (P) => ({ under: f("M0 0 H100 V108 H0Z", P.c("moonsky")) + circ(50, 54, 30, P.c("moon")) }),
  sakeschale: (P) => ({
    over: f("M30 116 Q50 142 70 116Z", P.c("cup")) + ell(50, 116, 20, 5, 0, P.c("cup2")) + f("M44 135 H56 L58 140 H42Z", P.c("cup")) + circ(50, 125, 4, P.c("gold")),
  }),
  hirsch: (P) => ({
    over: ell(52, 122, 20, 9, 0, P.c("deer")) + f("M64 118 C68 104 70 96 72 88 L78 90 C76 100 74 110 72 122Z", P.c("deer")) + ell(76, 86, 6, 3.6, 20, P.c("deer"))
      + l("M38 128 L35 152 M44 129 L44 152 M62 128 L60 152 M68 126 L70 152", P.c("deer"), 2.4) + l("M74 82 C72 72 66 68 62 64 M70 74 L64 72 M78 82 C80 72 86 68 90 66 M82 74 L88 72", P.c("antler"), 1.4)
      + circ(46, 118, 1.3, P.c("white")) + circ(54, 120, 1.3, P.c("white")) + circ(50, 125, 1.3, P.c("white")) + circ(60, 121, 1.3, P.c("white")) + circ(79, 85, 1, P.c("ink")),
  }),
  dichter: (P) => {
    let rain = "";
    for (let i = 0; i < 14; i++) rain += `M${6 + i * 7} ${8 + (i % 3) * 12} l-5 14`;
    return {
      over: l(rain, P.c("rain"), .8)
        + f("M22 80 Q45 54 68 80 Q62 77 56 80 Q50 77 45 80 Q40 77 34 80 Q28 77 22 80Z", P.c("umbrella"))
        + l("M45 60 L45 122 M45 60 L24 79 M45 60 L34 79 M45 60 L56 79 M45 60 L66 79", P.c("ink"), .8)
        + f("M38 95 C31 101 27 113 29 122 L36 119 L33 140 H57 L54 119 L61 122 C63 113 59 101 52 95Z", P.c("robe"))
        + f("M41 95 L45 103 L49 95Z", P.c("white")) + l("M45 103 L45 140", P.c("ink"), .6)
        + circ(45, 90, 4.4, P.c("skin")) + f("M41.5 88 L42.5 79 Q45 77 47.5 79 L48.5 88Z", P.c("ink"))
        + circ(44.5, 106, 2.2, P.c("skin"))
        + f("M68 146 C66 140 72 136 78 138 C82 139 84 143 82 146Z", P.c("frog")) + circ(71, 139, 1.8, P.c("frog")) + circ(76, 138, 1.8, P.c("frog"))
        + l("M68 145 L63 150 M82 145 L87 149", P.c("frog"), 1.4) + circ(71, 138.6, .6, P.c("ink")) + circ(76, 137.6, .6, P.c("ink")),
    };
  },
  schwalbe: (P) => ({
    over: f("M22 44 C36 36 52 38 64 44 L92 30 L74 50 L90 62 L68 54 C54 58 36 54 22 44Z", P.c("swallow")) + f("M44 44 C52 30 62 22 76 16 C68 30 60 40 54 46Z", P.c("swallow"))
      + circ(26, 44, 3, P.c("red")) + circ(24, 43, .9, P.c("white")),
  }),
  phoenix: (P) => ({
    over: [["tail1", "M44 78 C34 96 18 104 8 128", 3.6], ["tail2", "M46 80 C40 102 30 118 24 146", 3.6], ["tail3", "M48 80 C50 102 46 124 50 150", 3.6], ["tail4", "M42 76 C28 88 14 90 3 104", 3.2], ["tail1", "M50 78 C58 96 66 108 76 124", 3]]
        .map(([k, d, w]) => l(d, P.c(k), w)).join("")
      + circ(8, 128, 3, P.c("tail1")) + circ(24, 146, 3, P.c("tail2")) + circ(50, 150, 3, P.c("tail3")) + circ(3, 104, 2.6, P.c("tail4")) + circ(76, 124, 2.6, P.c("tail1"))
      + f("M40 78 C38 66 48 58 58 60 C64 61 66 66 64 70 C60 78 50 82 40 78Z", P.c("phoenix"))
      + f("M50 64 C44 48 38 36 24 26 C33 30 40 30 47 27 C45 36 50 44 57 58Z", P.c("gold"))
      + f("M51 62 C47 51 43 43 35 35 C43 40 48 46 55 58Z", P.c("tail2"))
      + l("M60 64 C66 56 62 46 67 39", P.c("phoenix"), 5) + circ(68, 37, 4.6, P.c("phoenix"))
      + f("M72 36 L78 38 L72 40Z", P.c("gold")) + l("M66 33 Q62 26 58 24 M68 32 Q68 24 66 20 M70 33 Q74 26 76 24", P.c("gold"), 1.1)
      + circ(58, 24, 1.3, P.c("gold")) + circ(66, 20, 1.3, P.c("gold")) + circ(76, 24, 1.3, P.c("gold")) + circ(69, 36, 1, P.c("ink")) + f("M69 41 C69 45 66 46 65 43Z", P.c("gold")),
  }),
};

// Schleife: rot mit Gedicht (poem), rot (red), blau (blue)
export function ribbon(kind, P, marks = true) {
  const c = P.c(kind === "blue" ? "ribbonBlue" : "ribbonRed");
  let s = f("M40 26 L62 32 L50 118 L45 112 L28 113Z", c);
  if (kind === "poem" && marks) s += l("M47 44 c2 2 4 2 6 1 M45 56 c3 3 5 1 7 3 M44 66 l6 1 M42 78 c2 3 5 2 7 1 M41 90 l5 2", P.c("poemInk"), 1.4);
  return s;
}
