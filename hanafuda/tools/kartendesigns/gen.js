// Erzeugt die SVG-Kartendecks Klar, Mon, Scherenschnitt, Neon und Bauhaus aus motifs.js und designs.js.
// Aufruf aus diesem Ordner:  node gen.js            schreibt ../../vendor/cards-<id>/<karte>.svg
//                            node gen.js vorschau   schreibt vorschau.html, alle Decks auf einer Seite
const fs = require("fs"), path = require("path");
const here = __dirname;
const src = ["motifs.js", "designs.js"].map((f) => fs.readFileSync(path.join(here, f), "utf8")
  .replace(/^import .*?;\n/gm, "").replace(/^export /gm, "")).join("\n");
const { DESIGNS, DECK, DEFS } = new Function(src + "\nreturn { DESIGNS, DECK, DEFS };")();
const ID = { kirie: "scherenschnitt" };   // Name des Ordners, wo er vom kurzen Namen im Code abweicht

if (process.argv[2] === "vorschau") {
  const page = fs.readFileSync(path.join(here, "vorschau.template.html"), "utf8").replace("/*CODE*/", () => src);
  fs.writeFileSync(path.join(here, "vorschau.html"), page);
  process.exit(0);
}
// Jede Datei bekommt nur die defs, auf die sie verweist
const defs = [...DEFS.matchAll(/^  (<(\w+) id="([^"]+)"[\s\S]*?<\/\2>)$/gm)].map((m) => ({ id: m[3], text: m[1] }));
let total = 0;
for (const d of DESIGNS) {
  const dir = path.join(here, "../../vendor", `cards-${ID[d.id] || d.id}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const c of DECK) {
    let s = d.card(c);
    const used = defs.filter((x) => s.includes(`url(#${x.id})`));
    // Muster in Mustern (keine) und Filter brauchen nichts weiter; die Karte selbst ist ohne Seite drumherum gültig
    s = s.replace("<svg ", '<svg preserveAspectRatio="none" ').replace(/(<svg[^>]*>)/, `$1${used.length ? `<defs>${used.map((x) => x.text).join("")}</defs>` : ""}`);
    fs.writeFileSync(path.join(dir, `${c.id}.svg`), s);
    total += s.length;
  }
  console.log(d.id, "->", path.relative(here, dir));
}
console.log(Math.round(total / 1024), "KiB insgesamt");
