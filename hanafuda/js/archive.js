// Archiv der gespielten Partien (Aufbau s. record.js): in einer eigenen Datenbank im Browser, nicht im Spielstand, der bei jedem
// Zug neu geschrieben wird. Aufgehoben werden die letzten LIMIT und dazu alle gemerkten (fav).
// Gibt es keine Datenbank, gilt alles nur, bis die App geschlossen wird.
export const LIMIT = 200;
const NAME = "hanafuda", STORE = "partien";
const memory = new Map();

let opened = null;
const open = () => (opened ??= new Promise((done) => {
  try {
    const wish = indexedDB.open(NAME, 1);
    wish.onupgradeneeded = () => wish.result.createObjectStore(STORE, { keyPath: "id" });
    wish.onsuccess = () => {
      wish.result.onversionchange = () => { wish.result.close(); opened = null; };
      wish.result.onclose = () => { opened = null; }; // iOS schließt sie manchmal von sich aus
      done(wish.result);
    };
    wish.onerror = wish.onblocked = () => { opened = null; done(null); }; // beim nächsten Mal wieder versuchen
  } catch { opened = null; done(null); }
}));

// work(ablage) in einer Transaktion; liefert das Ergebnis der Anfrage, die work zurückgibt. Ist die Verbindung tot (iOS kappt sie im
// Hintergrund und meldet das mit wechselnden Fehlern), einmal mit einer neuen
async function run(mode, work, again = true) {
  const db = await open();
  if (!db) {
    if (again) return run(mode, work, false);
    throw new Error("keine Datenbank");
  }
  try {
    return await new Promise((done, fail) => {
      const change = db.transaction(STORE, mode), wish = work(change.objectStore(STORE));
      change.oncomplete = () => done(wish?.result);
      change.onerror = change.onabort = () => fail(change.error);
    });
  } catch (e) {
    if (!again) throw e;
    try { db.close(); } catch { /* schon zu */ }
    opened = null;
    return run(mode, work, false);
  }
}

const valid = (r) => !!r && typeof r.id === "string" && typeof r.game === "string" && Number.isFinite(r.at) && Array.isArray(r.foes) && Array.isArray(r.scores) && Array.isArray(r.played) && Array.isArray(r.review);

// Alle, die neueste zuerst
export async function all() {
  let list;
  try { list = await run("readonly", (box) => box.getAll()); } catch { list = []; }
  return [...list.filter((r) => !memory.has(r.id)), ...memory.values()].filter(valid).sort((a, b) => b.at - a.at);
}
export async function get(id) {
  if (memory.has(id)) return memory.get(id);
  try { return (await run("readonly", (box) => box.get(id))) || null; } catch { return null; }
}
export async function put(record) {
  try {
    const waiting = [...memory.values()].filter((r) => r.id !== record.id); // was zuvor nicht ging, gleich mit
    await run("readwrite", (box) => { [record, ...waiting].forEach((r) => box.put(r)); });
    [record, ...waiting].forEach((r) => memory.delete(r.id));
  } catch { memory.set(record.id, record); }
}
export async function remove(ids) {
  ids.forEach((id) => memory.delete(id));
  try { await run("readwrite", (box) => { ids.forEach((id) => box.delete(id)); }); } catch { /* nur im Speicher gewesen */ }
}
export async function add(record) {
  await put(record);
  const old = (await all()).filter((r) => !r.fav).slice(LIMIT);
  if (old.length) await remove(old.map((r) => r.id));
}
// Aus einer Sicherung
export async function replaceAll(records) {
  memory.clear();
  const list = records.filter(valid);
  try { await run("readwrite", (box) => { box.clear(); list.forEach((r) => box.put(r)); }); } catch { list.forEach((r) => memory.set(r.id, r)); }
}
