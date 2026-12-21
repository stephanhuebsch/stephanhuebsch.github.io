// Lernen – Service Worker
//
// Updates: Bei jeder Änderung VERSION hier UND das ?v= in index.html (style.css, icons.js,
// app.js, manifest.json) auf dieselbe Zahl setzen. Dann gilt:
//  - Die Seite selbst (index.html) wird immer zuerst frisch vom Server geholt
//    (network-first, am HTTP-Cache vorbei); nur offline kommt sie aus dem Cache.
//  - Die neue index.html verweist auf neue ?v=-Adressen, die noch in keinem Cache liegen
//    und deshalb frisch geladen werden. So kommt jede Änderung beim nächsten Start an,
//    ohne dass man die PWA neu installieren muss.
//  - Die neue VERSION macht sw.js byte-verschieden; der Browser installiert den neuen
//    Worker, der alles neu vorab lädt und den alten Cache löscht.
const VERSION = 68;
const CACHE = `lernen-v${VERSION}`;
const V = `?v=${VERSION}`;
const CORE = [
  "./",
  "style.css" + V,
  "icons.js" + V,
  "app.js" + V,
  "manifest.json" + V,
  "fonts/jost.woff2",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
];

// Adressen, unter denen die Startseite geladen wird (Start-URL der PWA ist "./")
const START = /\/(index\.html)?$/;

// "no-cache" heißt: beim Server nachfragen (304 ist billig), nie blind den HTTP-Cache
// nehmen. GitHub Pages liefert alles mit max-age=600 aus.
const fresh = (url) => fetch(new Request(url, { cache: "no-cache", credentials: "same-origin" }));

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(CORE.map((u) => fresh(u).then((res) => {
        if (!res.ok) throw new Error(`${u}: ${res.status}`);
        return c.put(u, res);
      }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("lernen-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Netz mit Zeitlimit: bei schlechtem Empfang nicht ewig auf eine leere Seite warten
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

async function page(req) {
  const cache = await caches.open(CACHE);
  try {
    let res = await withTimeout(fresh(req.url), 4000);
    // Eine umgeleitete Antwort darf eine Navigation nicht beantworten: dann normal laden
    if (res.redirected) res = await fetch(req);
    // Nur die Startseite selbst merken (nicht z. B. ein direkt geöffnetes Bild)
    if (res.ok && !res.redirected && START.test(new URL(req.url).pathname)) cache.put("./", res.clone());
    return res;
  } catch (err) {
    return (await cache.match("./")) || Response.error();
  }
}

// ignoreVary: GitHub Pages schickt „Vary: Accept-Encoding“; der Treffer soll nicht an
// Kopfzeilen der Anfrage scheitern (z. B. Schrift per preload mit crossorigin).
const MATCH = { ignoreVary: true };

async function asset(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, MATCH);
  if (hit) return hit; // versionierte Adressen ändern sich nie → Cache genügt
  try {
    const res = await fresh(req.url);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    // Offline und nicht im Cache: notfalls dieselbe Datei mit anderem ?v=
    return (await cache.match(req, { ...MATCH, ignoreSearch: true })) || Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (req.mode === "navigate") return e.respondWith(page(req));
  e.respondWith(asset(req));
});
