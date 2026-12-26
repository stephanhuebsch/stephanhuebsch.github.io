// Zeichnet die Shoji-Türen, die sich vor der Gegnerwahl schließen (js/doors.js). Wird von shoji.py an js/prints.js angehängt und
// benutzt dessen Werkzeug: Papier mit Fasern, dahinter die rote Sonne und die Schatten von Bambus, davor Leisten und Rahmen aus Holz.
// Beide Türen stehen auf einem Blatt, geteilt genau in der Mitte: So geht die Sonne auseinander, wenn sie aufgleiten.
// Quer wären zwei Türen fast quadratisch: Dort besteht jede aus zwei schmalen Flügeln, wie bei den vierteiligen Shoji eines
// breiten Zimmers. Wie viele Felder nebeneinander passen, richtet sich nach der Breite
SCENES.shoji = (S) => {
  const { W, H, landscape } = S, half = W / 2, f = landscape ? 21 : 17, bar = landscape ? 5.2 : 4.6, thick = 8.5;
  const board = H * (landscape ? .15 : .135), rows = landscape ? 4 : 7;
  const top = f * 1.15, bottom = H - f * 1.3, rail = bottom - board, doors = [0, half];
  const flank = (half - 3 * f) / 2; // quer: Breite des Papiers in einem Flügel
  const panes = doors.flatMap((x) => (landscape ? [[x + f, flank], [x + 2 * f + flank, flank]] : [[x + f, half - 2 * f]])); // [links, Breite]
  const ph = (rail - top) / rows, columns = landscape ? Math.round(flank / (ph / 1.4)) : 3;
  // ---------- Papier, von hinten beleuchtet ----------
  S.paper("#f1e7cf", { grain: .07, flecks: .25, fleckColor: "#b79c6c" });
  S.print("#fff8e6", { hard: false, gaps: 0, opacity: .8, glow: .5 }, (c) => S.fillAll(c));
  S.print("#c9a877", { hard: false, multiply: true, gaps: 0, opacity: .5, texture: S.strokes({ wide: 120, wild: 20 }), force: .5 }, (c) => S.gradient(c, 0, 0, 0, H, [[0, .55], [.35, .06], [.65, .16], [1, .8]]));
  S.atNight(() => S.print("#efb865", { hard: false, gaps: 0, glow: .74, texture: S.strokes({ wide: 120, wild: 20 }), force: .2 }, (c) => S.fillAll(c))); // Lampenlicht
  S.print("#a98c5c", { gaps: .2, edge: 0, opacity: .3, rough: 1.5 }, (c) => { // lange Fasern im Washi
    for (let i = W * H / 1100; i > 0; i--) { const x = R() * W, y = R() * H, a = R() * TAU, l = between(8, 26), b = between(-.9, .9); line(c, [[x, y], [x + Math.cos(a) * l * .5, y + Math.sin(a) * l * .5], [x + Math.cos(a + b) * l, y + Math.sin(a + b) * l]], between(.5, 1.1), { lead: .4, trail: .4 }); }
  });
  // ---------- Sonne ----------
  const sx = half, sy = H * (landscape ? .4 : .33), r = landscape ? H * .25 : W * .275;
  S.print("#e9795a", { hard: false, gaps: 0, opacity: .4, multiply: true }, (c) => { const g = c.createRadialGradient(sx, sy, r * .9, sx, sy, r * 1.6); g.addColorStop(0, "rgb(0 0 0 / .8)"); g.addColorStop(1, "rgb(0 0 0 / 0)"); c.fillStyle = g; c.fillRect(0, 0, W, H); });
  S.print("#cf3a24", { gaps: .05, opacity: .94, texture: S.strokes({ wide: 34, wild: 6 }), force: .3, glow: .72 }, (c) => area(c, disk(sx, sy, r, r, .012)));
  // ---------- Schatten von Bambus: hinten weich und blass, vorn näher am Papier ----------
  const leaf = (c, x, y, a, l) => { const at = (t, b) => [x + Math.cos(a) * l * t - Math.sin(a) * l * b, y + Math.sin(a) * l * t + Math.cos(a) * l * b]; shape(c, [at(0, 0), at(.2, .06), at(.5, .06), at(1, between(-.05, .05)), at(.5, -.055), at(.2, -.055)]); };
  const tuft = (c, x, y, s, l) => { for (const a of [.12, .5, .88, 1.3]) leaf(c, x, y, s > 0 ? a + between(-.12, .12) : Math.PI - a + between(-.12, .12), l * between(.75, 1.1)); };
  const cane = (c, x, w, lean, l) => { for (let y = H + 20, i = 0; y > -l; i++) { const q = l * between(.88, 1.1), at = (v) => x + (H - v) * lean + (H - v) ** 2 * lean * .0006; line(c, [[at(y), y], [at(y - q / 2), y - q / 2], [at(y - q), y - q]], w, { lead: 0, trail: 0, z: .06 }); line(c, [[at(y - q) - w * .68, y - q], [at(y - q) + w * .68, y - q]], w * .3, { smooth: false }); y -= q + w * .12; } };
  const grove = (c, canes, twigs, size) => {
    for (const [x, w, lean] of canes) cane(c, x * W, w, lean, w * 9);
    for (const [x, y, s, n] of twigs) { const p = Array.from({ length: n + 1 }, (_, i) => [x * W + s * i * size * .62, y * H + i * i * size * .09]); line(c, p, 2.4, { lead: 0, trail: .5 }); p.slice(1).forEach(([a, b], i) => tuft(c, a, b, s, size * (1 - i * .1))); }
  };
  const far = landscape ? [[[.13, 12, .03], [.79, 11, -.03], [.9, 14, .02]], [[.15, .2, 1, 2], [.78, .5, -1, 2], [.9, .16, -1, 2]]] : [[[.2, 9, .03], [.83, 10, -.03]], [[.24, .13, 1, 2], [.8, .47, -1, 2], [.21, .62, 1, 2]]];
  const near = landscape ? [[[.055, 21, .035], [.955, 23, -.04]], [[.08, .34, 1, 3], [.93, .3, -1, 3], [.07, .62, 1, 2], [.95, .66, -1, 2]]] : [[[.07, 15, .035], [.95, 16, -.035]], [[.13, .29, 1, 2], [.88, .2, -1, 2], [.1, .5, 1, 3], [.9, .62, -1, 3], [.09, .74, 1, 2]]];
  S.print("#6d6a58", { hard: false, multiply: true, gaps: 0, opacity: .42, edge: 0 }, (c) => grove(c, ...far, landscape ? 46 : 42));
  S.print("#3a3c34", { multiply: true, gaps: .05, opacity: .74, edge: .05, rough: .6, texture: S.strokes({ wide: 50, wild: 8, upright: true }), force: .35 }, (c) => grove(c, ...near, landscape ? 66 : 58));
  // ---------- Holz ----------
  const lattice = (c) => { for (const [x, w] of panes) {
    for (let i = 1; i < columns; i++) area(c, box(x + w / columns * i - bar / 2, top, bar, rail - top, .3));
    for (let i = 1; i < rows; i++) area(c, box(x, top + ph * i - bar / 2, w, bar, .3));
  } };
  const panel = (c) => { for (const [x, w] of panes) area(c, box(x - 1, rail, w + 2, bottom - rail, .4)); };
  const stiles = (c) => { for (const x of doors) {
    area(c, box(x + .5, -20, f, H + 40, .6)); area(c, box(x + half - f - .5, -20, f, H + 40, .6));
    if (landscape) area(c, box(x + f + flank, -20, f, H + 40, .6));
  } };
  const rails = (c) => { for (const [x, w] of panes) for (const [y, h] of [[-4, top + 4], [rail - thick / 2, thick], [bottom, H - bottom + 4]]) area(c, box(x - 1, y, w + 2, h, .6)); };
  const wide = S.woodgrain({ dense: 2.2, wild: 30, knots: [[W * .21, rail + board * .5, 60, 14, 26], [W * .7, rail + board * .4, 80, 12, -22]] }), along = S.woodgrain({ dense: 2.6, wild: 10, upright: true }), across = S.woodgrain({ dense: 2.8, wild: 8 });
  const shade = (draw, v, o, blur = false) => S.print("#4a3420", { multiply: true, hard: !blur, opacity: o, gaps: 0, edge: 0, v }, draw);
  // Erst deckend, dann die Maserung: Sonne und Bambus sind hinter dem Holz
  const timber = (color, texture, force, draw) => { S.print(color, { gaps: 0, edge: 0, rough: .5 }, draw); S.print("#2e1a0e", { multiply: true, opacity: .62, gaps: .02, edge: .1, rough: .5, texture: texture.map((v) => 255 - v), force }, draw); };
  shade(lattice, [2.4, 3.4], .3, true);
  timber("#8f5f38", across, .95, lattice);
  S.print("#d9a870", { gaps: .2, edge: 0, opacity: .55 }, (c) => { for (const [x, w] of panes) { // Lichtkanten, links und oben
    for (let i = 1; i < columns; i++) line(c, [[x + w / columns * i - bar * .32, top + 2], [x + w / columns * i - bar * .32, rail - 2]], 1.1, { smooth: false, z: .5 });
    for (let i = 1; i < rows; i++) line(c, [[x + 2, top + ph * i - bar * .32], [x + w - 2, top + ph * i - bar * .32]], 1.1, { smooth: false, z: .5 });
  } });
  timber("#b98652", wide, .97, panel);
  S.print("#5a3820", { multiply: true, hard: false, gaps: 0, opacity: .5 }, (c) => { c.save(); c.beginPath(); for (const [x, w] of panes) c.rect(x, rail, w, board); c.clip(); S.gradient(c, 0, rail, 0, bottom, [[0, .9], [.25, .1], [1, .45]]); c.restore(); });
  shade(rails, [1, 4], .4, true);
  timber("#7d5030", across, .95, rails);
  shade(stiles, [3.5, 0], .4, true);
  timber("#875733", along, .95, stiles);
  S.print("#c98f58", { gaps: .18, edge: 0, opacity: .6 }, (c) => {
    for (const x of doors) for (const a of [x + 2.4, ...(landscape ? [x + f + flank + 1.8] : []), x + half - f + 1.6]) line(c, [[a, 0], [a, H]], 1.4, { smooth: false, z: .5, lead: 0, trail: 0 });
    for (const [x, w] of panes) for (const y of [rail - thick / 2 + 1.4, bottom + 1.6]) line(c, [[x, y], [x + w, y]], 1.3, { smooth: false, z: .5 });
  });
  S.print("#22130c", { gaps: .01, edge: 0, opacity: .85, rough: .5 }, (c) => { // Fugen und die Kante zwischen den Türen
    for (const [x, w] of panes) {
      for (const a of [x, x + w]) line(c, [[a, 0], [a, H]], 1.5, { smooth: false, lead: 0, trail: 0 });
      for (const y of [top, rail - thick / 2, rail + thick / 2, bottom]) line(c, [[x, y], [x + w, y]], 1.4, { smooth: false, lead: 0, trail: 0 });
    }
    for (const x of doors) line(c, [[x, 0], [x, H]], x ? 2.6 : 1.6, { smooth: false, lead: 0, trail: 0 });
  });
  // Griffmulden neben der Mitte
  const hy = H * (landscape ? .58 : .55), hh = landscape ? 46 : 40, hw = f * .5;
  for (const x of [half - f / 2, half + f / 2]) {
    S.print("#22130c", { gaps: .02 }, (c) => area(c, box(x - hw / 2 - 1.4, hy - hh / 2 - 1.4, hw + 2.8, hh + 2.8, .6)));
    S.print("#4a2c19", { gaps: .05, texture: along, force: .4 }, (c) => area(c, box(x - hw / 2 + 1.2, hy - hh / 2 + 2.4, hw - 1.2, hh - 3, .5)));
    S.print("#d9a870", { gaps: .15, edge: 0, opacity: .8 }, (c) => line(c, [[x - hw / 2, hy + hh / 2 + 1], [x + hw / 2 + 1, hy + hh / 2 + 1]], 1.4, { smooth: false }));
  }
};
