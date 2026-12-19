// Lernen – Service Worker: alles vorab cachen, damit die Seite komplett offline läuft.
// Strategie „stale-while-revalidate“: sofort aus dem Cache antworten, im Hintergrund
// frisch vom Server holen. Ein Update ist damit spätestens beim nächsten Start da.
// Bei größeren Änderungen CACHE hochzählen, dann werden alte Einträge gelöscht.
const CACHE = "lernen-v1";
const CORE = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "manifest.json",
  "fonts/jost.woff2",
  "icons/icons.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // "no-cache": am HTTP-Cache vorbei (GitHub Pages: max-age=600), sonst landen alte Dateien im SW-Cache
      .then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: "no-cache" }))))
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

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  const fresh = fetch(req.mode === "navigate" ? req : new Request(req, { cache: "no-cache" }))
    .then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    });
  e.respondWith(
    caches.match(req, { ignoreSearch: req.mode === "navigate" }).then((hit) => {
      if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
      return fresh.catch(() => (req.mode === "navigate" ? caches.match("index.html") : Response.error()));
    })
  );
});
