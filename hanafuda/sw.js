// Hanafuda – Service Worker
//
// Update veröffentlichen: VERSION hier und alle ?v= in index.html auf dieselbe Zahl setzen.
//  - Die App startet immer sofort aus dem Speicher und wartet nie auf den Server.
//  - Bei jedem Start sieht der Browser im Hintergrund nach, ob es diese Datei in neuer Fassung gibt.
//    Die neue VERSION lässt ihn den Worker neu installieren; er lädt alles vorab und löscht den
//    alten Speicher. Der nächste Start zeigt dann die neue Version.
//  - Eine Version wird nur vollständig übernommen: Passt index.html (noch) nicht zu VERSION, weil der
//    Server gerade erst umstellt, bricht die Installation ab und der Browser versucht es später wieder.
// Dateien in vendor/ ändern sich nie und behalten über Updates hinweg ihren eigenen Speicher;
// was die neue Version nicht mehr braucht, fliegt beim Update raus.
// Wird doch eine ausgetauscht: neuen Dateinamen vergeben oder VENDOR hochzählen.
const VERSION = 240;
const VENDOR = 6;
const APP_CACHE = `hanafuda-app-v${VERSION}`;
const VENDOR_CACHE = `hanafuda-vendor-v${VENDOR}`;
const DRAWN = "hanafuda-bilder"; // gezeichnete Hintergründe; die verwaltet js/backdrop.js

const APP_ICONS = ["gras", "hang", "karte", "grossmond", "susuki", "siegel", "bluetenmond", "wildgaense", "pinsel", "lack"];
const APP_FILES = [
  "./",
  ...[
    "style.css",
    "js/app.js", "js/accessory.js", "js/ai.js", "js/alive.js", "js/achievements.js", "js/archive.js", "js/back.js", "js/backdrop.js", "js/backup.js", "js/capture.js", "js/cards.js", "js/carry.js", "js/clouds.js", "js/deck-bar.js", "js/designs.js", "js/dialogs.js", "js/doors.js", "js/foil.js", "js/foil-glsl.js", "js/game-hachihachi.js", "js/game-table.js", "js/hachihachi-ai.js", "js/hachihachi-dialogs.js", "js/hachihachi-engine.js", "js/hachihachi-layout.js", "js/game-koikoi.js", "js/game-rules.js", "js/games.js", "js/garden.js", "js/hachihachi-rules.js", "js/hachihachi-teacher.js", "js/home-hand.js", "js/keys.js", "js/i18n.js", "js/lang/de.js", "js/lang/en.js", "js/lang/ja.js", "js/matches.js", "js/motion.js", "js/music.js", "js/notice.js", "js/koikoi-ai.js", "js/koikoi-dialogs.js", "js/koikoi-engine.js", "js/koikoi-layout.js", "js/koikoi-rules.js", "js/koikoi-teacher.js", "js/koto.js", "js/layout.js", "js/lights.js", "js/log.js", "js/opponent-picker.js", "js/opponents.js", "js/playground.js", "js/portrait.js", "js/prints.js", "js/quiz.js", "js/record.js", "js/replay.js", "js/rules.js", "js/settings.js", "js/sheet.js", "js/shop.js", "js/sound.js", "js/stats.js", "js/store.js", "js/sway.js", "js/table.js", "js/teacher.js", "js/trays.js", "js/viewer.js", "js/zones.js",
    "backgrounds/monate.json", "backgrounds/hokusai.json", "backgrounds/neonwand.json", "icons/gras/manifest.json", "icons/gras/192.png",
    ...APP_ICONS.map((id) => `icons/${id}/klein.svg`),
  ].map((f) => `${f}?v=${VERSION}`),
  // aus style.css, dort ohne ?v=
  "backgrounds/kartenruecken.webp", "backgrounds/kartenschatten.webp",
  ...["hoch", "tablet", "quer-140", "quer-156", "quer-174", "quer-194", "quer-216", "quer-241"].flatMap((id) => [`backgrounds/shoji/${id}.webp`, `backgrounds/shoji/${id}-nacht.webp`]), // wie SHAPES in js/doors.js
  ...Array.from({ length: 12 }, (_, i) => [".svg", "-x.svg", "-y.svg", "-xy.svg", "-spuren.webp"].map((part) => `backgrounds/abgenutzt/${i + 1}${part}`)).flat(),
  ...["spielmatte", "tatami", "tatami-beige", "wellen", "hanfblatt", "koiteich", "mondnacht", "kirschzweig", "bambus", "fuji", "herbstlaub", "marmor-weiss", "marmor-schwarz", "steingarten", "goldrisse", "laternen", "kiefer", "vorhang", "iris", "susuki", "weide", "monate", "hokusai", "neonwand", "duell", ...Array.from({ length: 12 }, (_, i) => `jahreslauf-${i + 1}`)].flatMap((id) => [`backgrounds/klein/${id}.webp`, `backgrounds/klein/nacht/${id}.webp`]),
  ...["schwarz", "hell", "rot", "bambus", "pflaume", "nuss", "sushi", "ramen", "suess", "sake", "maneki", "daruma", "faecher", "kraniche", "temari"].flatMap((id) => [`backgrounds/tablett/${id}-links.svg`, `backgrounds/tablett/${id}-rechts.svg`]),
  ...["gras", "hang", "karte", "grossmond", "susuki", "siegel", "bluetenmond", "wildgaense", "pinsel", "lack"].map((id) => `backgrounds/huellen/${id}.svg`),
  ...["leicht", "mittel", "stark", "wildschwein", "reh", "buschsaenger", "kranich", "dichter", "schwalbe", "wildgans", "kuckuck", "phoenix"].flatMap((id) => [`backgrounds/gegner/${id}-gross.webp`, `backgrounds/gegner/${id}-klein.webp`]), // wie OPPONENTS in js/opponents.js
  ...APP_ICONS.map((id) => `icons/${id}/hell.svg`),
  "backgrounds/plaetze.svg", "lettering/mond.svg",
  "icons/own/acht.svg", "icons/own/export.svg", "icons/own/halb.svg", "icons/own/hantel.svg", "icons/own/haus.svg", "icons/own/heben.svg", "icons/own/hut.svg", "icons/own/import.svg", "icons/own/karten.svg", "icons/own/lauf.svg", "icons/own/lupe.svg", "icons/own/nochmal.svg", "icons/own/nudeln.svg", "icons/own/plus.svg", "icons/own/rahmen.svg", "icons/own/riss.svg", "icons/own/rechen.svg", "icons/own/ruck.svg", "icons/own/sanduhr.svg", "icons/own/schale.svg", "icons/own/schirm.svg", "icons/own/stern.svg", "icons/own/stift.svg", "icons/own/tablett.svg", "icons/own/tasche.svg", "icons/own/tausch.svg", "icons/own/umdrehen.svg", "icons/own/welle.svg", "icons/own/wuerfel.svg",
  "stamps/leiste.svg", "stamps/leiste-nacht.svg", "stamps/tafel.svg", "stamps/tafel-schmal.svg", "stamps/schild.svg",
  ...["breit-1", "breit-2", "breit-3", "breit-4", "schmal-1", "schmal-2", "schmal-3", "schmal-4", "schmal-5", "schmal-6", "schmal-7", "schmal-8"]
    .flatMap((f) => [`stamps/${f}.svg`, `stamps/${f}-rahmen.svg`]),
];

const month = (n) => String(n).padStart(2, "0");
const CARDS = [
  ...[1, 3, 8, 11, 12].map((n) => `${month(n)}-hikari`),
  ...[2, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => `${month(n)}-tane`),
  ...[1, 2, 3, 4, 5, 6, 7, 9, 10, 11].map((n) => `${month(n)}-tanzaku`),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].flatMap((n) => [`${month(n)}-kasu-1`, `${month(n)}-kasu-2`]),
  "11-kasu", "12-kasu-3",
];
// Weitere Kartendesigns: vorab nur die Vorschau und die Quellen. Die Karten lädt die App erst, wenn man das Design
// wählt; dann bleiben sie im Speicher
const DECKS = { gruen: "svg", hwatu: "svg", jahreszeiten: "svg", holzschnitt: "webp", ukiyoe: "webp", rot: "svg", "hwatu-japan": "svg", showa: "webp", "hwatu-schlicht": "webp", edo: "webp", minimal: "webp", lack: "webp", pop: "webp", klar: "webp", mon: "webp", scherenschnitt: "webp", origami: "webp", neon: "webp", bauhaus: "svg", manga: "webp", poker: "svg", gold: "svg", schiefer: "svg", nachtblau: "svg", schwarz: "svg", pixel: "webp" };
// Bild-Decks dazu in klein/ mit 400 px Breite für Tisch und Raster, s. imageFace() in js/designs.js
const deckFiles = (id) => (DECKS[id] ? CARDS.flatMap((c) => [`vendor/cards-${id}/${c}.${DECKS[id]}`, ...(DECKS[id] === "svg" ? [] : [`vendor/cards-${id}/klein/${c}.${DECKS[id]}`])]) : []);
const ICONS = [
  "arrow-left", "arrow-right", "bird", "book-open-text", "calendar-check", "calendar-days", "chart-column", "check",
  "chevron-right", "circle-question-mark", "coins", "crown", "eye", "feather", "fish", "flame", "flower", "gallery-horizontal", "history", "images", "info",
  "languages", "layers", "layout-grid", "list-checks", "medal", "megaphone", "moon",
  "palette", "paw-print", "ribbon", "rotate-ccw", "scroll-text", "settings", "shield", "skip-back", "skip-forward", "sliders-horizontal",
  "sparkles", "star", "sun", "trophy", "volume-2", "wind", "x",
];
// wie in js/sound.js
const SOUNDS = [
  "knopf.wav", "auf.wav", "zu.wav", "wahl.wav", "gehtnicht.wav", "greifen.wav", "ablegen.wav", "nehmen.wav",
  "austeilen.wav", "umdrehen.wav", "zurueck.wav", "stapel.wav", "kombination.mp3", "koikoi.mp3",
  "rundegewonnen.mp3", "rundeverloren.mp3", "siegpartie.mp3", "niederlagepartie.mp3", "muenzen.wav", "kaufen.wav", "erfolg.mp3", "ueber.wav", "tuerzu.wav", "tuerauf.wav",
  "blaettern-1.wav", "blaettern-2.wav", "blaettern-3.wav", "blaettern-4.wav",
];
const VENDOR_FILES = [
  "vendor/fonts/yuji-syuku-subset.woff2",
  "vendor/fonts/bricolage-grotesque-variable.woff2",
  "vendor/fonts/LICENSE-YujiSyuku.txt",
  "vendor/fonts/LICENSE-BricolageGrotesque.txt",
  "vendor/lucide/LICENSE.txt",
  ...["mantia", ...Object.keys(DECKS)].flatMap((id) => [`vendor/cards-${id}/lichter.webp`, `vendor/cards-${id}/SOURCES.txt`]),
  ...["mantia", ...Object.keys(DECKS)].map((id) => `vendor/cards-${id}/tane.webp`),
  ...CARDS.map((c) => `vendor/cards-mantia/${c}.svg`),
  "vendor/cards-poker/rueckseite.webp", "vendor/cards-manga/rueckseite.webp", "vendor/cards-gold/glitzer.svg", "vendor/cards-gold/rueckseite.svg", // aus style.css
  "vendor/sounds/SOURCES.txt",
  ...SOUNDS.map((f) => `vendor/sounds/${f}`),
  ...ICONS.map((i) => `vendor/lucide/${i}.svg`),
];

// ignoreVary: GitHub Pages schickt „Vary: Accept-Encoding“
const MATCH = { ignoreVary: true };

// „no-cache“: beim Server nachfragen, nie blind den HTTP-Cache nehmen (GitHub Pages: max-age=600)
const fresh = (url) => fetch(new Request(url, { cache: "no-cache", credentials: "same-origin" }));

async function fill(name, files) {
  const cache = await caches.open(name);
  await Promise.all(files.map(async (file) => {
    if (await cache.match(file, MATCH)) return;
    const res = await fresh(file);
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    if (file === "./" && !(await res.clone().text()).includes(`js/app.js?v=${VERSION}"`)) throw new Error("index.html gehört zu einer anderen Version");
    await cache.put(file, res);
  }));
}
// Zuerst index.html: Passt sie, stammen auch die übrigen Dateien aus derselben Veröffentlichung
async function fillAll() {
  await fill(APP_CACHE, ["./"]);
  await Promise.all([fill(APP_CACHE, APP_FILES), fill(VENDOR_CACHE, VENDOR_FILES)]);
}

self.addEventListener("install", (e) => e.waitUntil(fillAll().then(() => self.skipWaiting())));

async function prune() {
  const cache = await caches.open(VENDOR_CACHE);
  const keep = new Set([...VENDOR_FILES, ...Object.keys(DECKS).flatMap(deckFiles)].map((f) => new URL(f, location.href).href));
  await Promise.all((await cache.keys()).filter((r) => !keep.has(r.url)).map((r) => cache.delete(r)));
}

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("hanafuda-") && ![APP_CACHE, VENDOR_CACHE, DRAWN].includes(k)).map((k) => caches.delete(k))))
      .then(prune)
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (!e.data?.fill) return;
  e.waitUntil(self.clients.claim()); // nach Strg+Shift+R lädt der Browser die Seite am Worker vorbei; ab hier kommt wieder alles aus dem Speicher
  e.waitUntil(fillAll().then(() => fill(VENDOR_CACHE, deckFiles(e.data.fill))).catch(() => {}));
});

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
const START = /\/(index\.html)?$/;

async function page(req) {
  const cache = await caches.open(APP_CACHE);
  const start = await cache.match("./", MATCH);
  if (start && START.test(new URL(req.url).pathname)) return start;
  try {
    const res = await withTimeout(fresh(req.url), 4000);
    // Eine umgeleitete Antwort darf keine Navigation beantworten
    return res.redirected ? await fetch(req) : res;
  } catch {
    // Offline: Lizenztexte und Ähnliches direkt, sonst die Startseite
    return (await caches.match(req, MATCH)) || start || Response.error();
  }
}

async function asset(req) {
  const hit = await caches.match(req, MATCH);
  if (hit) return hit;
  try {
    const res = await fresh(req.url);
    if (res.ok) {
      const isVendor = new URL(req.url).pathname.includes("/vendor/");
      const cache = await caches.open(isVendor ? VENDOR_CACHE : APP_CACHE);
      await cache.put(req, res.clone());
    }
    return res;
  } catch {
    // Offline und nicht gespeichert: notfalls dieselbe Datei mit anderem ?v=
    return (await caches.match(req, { ...MATCH, ignoreSearch: true })) || Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(req.mode === "navigate" ? page(req) : asset(req));
});
