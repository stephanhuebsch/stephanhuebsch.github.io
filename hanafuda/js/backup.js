// Sicherung: der ganze Spielstand als Datei, zum Aufheben oder für ein anderes Gerät (Einstellungen, Fortschritt).
//
// Die Datei ist verschlüsselt (AES-GCM): Man kann darin nichts lesen, und schon ein geändertes Zeichen fällt beim Laden auf.
// So gibt sich niemand mit einem Texteditor Münzen. Mehr geht ohne Server nicht: Der Schlüssel steht hier im Quelltext, wer
// ihn sucht, kann auch eine Sicherung fälschen.
// Aufbau: HEAD, 12 zufällige Bytes, dann verschlüsselt das JSON { at: Zeitpunkt, state: Spielstand wie in store.js,
// matches: gespielte Partien wie in archive.js, seit Version 171 }
import * as archive from "./archive.js";
import * as store from "./store.js";

const HEAD = new TextEncoder().encode("HANAFUDA1"); // Kennung und Fassung des Formats
const SECRET = "松梅桜藤菖蒲牡丹萩芒菊紅葉柳桐 · hanafuda-sicherung-1"; // nie ändern, sonst lädt keine alte Sicherung mehr
const IV = 12;
const LIMIT = 4e7; // Bytes; so viel wird es nie

const key = async (use) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SECRET)), "AES-GCM", false, [use]);
const method = (iv) => ({ name: "AES-GCM", iv, additionalData: HEAD });

export async function pack() {
  const iv = crypto.getRandomValues(new Uint8Array(IV)), now = new Date();
  const text = new TextEncoder().encode(JSON.stringify({ at: now.getTime(), state: store.snapshot(), matches: await archive.all() }));
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  return new File([HEAD, iv, await crypto.subtle.encrypt(method(iv), await key("encrypt"), text)], `hanafuda-${day}.hanafuda`, { type: "application/octet-stream" });
}

// Liefert { at, state, matches }; matches fehlt in Sicherungen von vor Version 171. Sonst ein Fehler, dessen message der Schlüssel zum Text für den Nutzer ist
export async function unpack(file) {
  if (file.size > LIMIT) throw new Error("backupWrong");
  const bytes = new Uint8Array(await file.arrayBuffer()), start = HEAD.length + IV;
  if (bytes.length <= start || HEAD.some((b, i) => bytes[i] !== b)) throw new Error("backupWrong");
  const secret = await key("decrypt");
  let saved;
  try {
    saved = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(method(bytes.slice(HEAD.length, start)), secret, bytes.slice(start))));
  } catch { throw new Error("backupDamaged"); }
  if (saved.state.rev > store.REV) throw new Error("backupNewer");
  return saved;
}
