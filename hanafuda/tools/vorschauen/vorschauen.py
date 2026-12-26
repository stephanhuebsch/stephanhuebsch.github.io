# Zeichnet die kleinen Vorschauen der Hintergründe neu: für die Einstellungen und für die Zeit, bis das große Bild fertig ist.
#
#   python tools/vorschauen/vorschauen.py                alle
#   python tools/vorschauen/vorschauen.py fuji iris      nur diese
#
# Schreibt backgrounds/klein/<id>.webp und backgrounds/klein/nacht/<id>.webp und nennt zu jedem die Farbe am oberen Rand, für
# color und monthly in BACKGROUNDS (js/designs.js). Es zeichnet dieselbe Maschine wie in der App (js/prints.js), in Chrome ohne Fenster;
# liegt Chrome woanders, den Pfad in der Umgebungsvariable CHROME angeben.
import http.server, os, subprocess, sys, tempfile, threading

APP = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(APP, "backgrounds", "klein")
CHROME = os.environ.get("CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe")

PAGE = """<!DOCTYPE html><meta charset="utf-8"><script type="module">
import { BACKGROUNDS } from "/js/designs.js";
import { drawPrint } from "/js/backdrop.js";
const only = %s;
const jobs = BACKGROUNDS.filter(({ id }) => !only.length || only.includes(id)).flatMap(({ id, monthly }) => (monthly ? monthly.map((_, i) => `${id}-${i + 1}`) : [id])).flatMap((id) => [[id, false], [id, true]]);
async function draw(id, night) {
  const { blob } = await drawPrint({ id, night, W: 1200, H: 714, k: 1 });
  const image = await createImageBitmap(blob), c = Object.assign(document.createElement("canvas"), { width: 400, height: 238 }), g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(image, 0, 0, 400, 238);
  const top = g.getImageData(0, 0, 400, 4).data, sum = [0, 0, 0];
  top.forEach((v, i) => { if (i %% 4 < 3) sum[i %% 4] += v / (top.length / 4); });
  const color = sum.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const small = await new Promise((done) => c.toBlob(done, "image/webp", .82));
  await fetch(`/${night ? "nacht/" : ""}${id}.webp?${color}`, { method: "POST", body: small });
}
await Promise.all([1, 2, 3, 4].map(async () => { while (jobs.length) await draw(...jobs.shift()); })); // vier zugleich
await fetch("/fertig", { method: "POST" });
</script>"""

done = threading.Event()

class Server(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def __init__(self, *args):
        super().__init__(*args, directory=APP)

    def do_GET(self):
        if self.path != "/vorschau":
            return super().do_GET()
        body = (PAGE % sys.argv[1:]).encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if self.path == "/fertig":
            done.set()
        else:
            name, color = self.path[1:].split("?")
            path = os.path.join(OUT, name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as f:
                f.write(body)
            print(f"{name:28} {len(body) / 1024:5.1f} KB  #{color}")
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass

if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Server)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        chrome = subprocess.Popen([CHROME, "--headless=new", "--no-first-run", f"--user-data-dir={profile}", f"http://127.0.0.1:{server.server_port}/vorschau"], stderr=subprocess.DEVNULL)
        ok = done.wait(180)
        chrome.terminate()
        chrome.wait()
    if not ok:
        sys.exit("Chrome hat nicht alles gezeichnet")
