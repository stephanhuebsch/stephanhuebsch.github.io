# Zeichnet die Profilbilder der Gegner (js/opponents.js) als fertige Bilder: Ausschnitte aus den Karten von „Klassisch“, eingefärbt mit
# ihrem Grundton. Als SVG in dieser Vergrößerung müsste sie der Browser bei jedem Wechsel neu zeichnen, und Firefox steht so lange.
#
#   python tools/profilbilder/profilbilder.py                 alle
#   python tools/profilbilder/profilbilder.py reh phoenix     nur diese
#
# Neu auszuführen, sobald sich in js/opponents.js ein face oder up ändert, eine Figur dazukommt oder sich cut() in js/portrait.js ändert.
# Schreibt backgrounds/gegner/<id>-gross.webp (Gegnerwahl) und <id>-klein.webp (Kacheln, Tisch, Erfolge …). Wo der Ausschnitt liegt,
# rechnet cut() aus. Gezeichnet wird in Chrome ohne Fenster; liegt Chrome woanders, den Pfad in der Umgebungsvariable CHROME angeben.
import http.server, json, os, subprocess, sys, tempfile, threading

APP = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(APP, "backgrounds", "gegner")
CHROME = os.environ.get("CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe")

PAGE = """<!DOCTYPE html><meta charset="utf-8"><script type="module">
import { OPPONENTS } from "/js/opponents.js";
import { BIG, cut, W, H } from "/js/portrait.js";
const only = %s;
async function draw({ id, face, up }, name, size, zoom) {
  const { card, tone, x, y, r } = cut(face, zoom, zoom < 1 ? up : 0), k = size / 2 / r;
  const svg = new DOMParser().parseFromString(await (await fetch(`/vendor/cards-mantia/${card}.svg`)).text(), "image/svg+xml").documentElement;
  svg.setAttribute("width", W * k); // sonst zeichnete der Browser es klein und vergrößerte es unscharf
  svg.setAttribute("height", H * k);
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  await image.decode();
  const c = Object.assign(document.createElement("canvas"), { width: size, height: size }), g = c.getContext("2d");
  g.fillStyle = tone;
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "multiply";
  g.drawImage(image, (r - x) * k, (r - y) * k, W * k, H * k);
  await fetch(`/${id}-${name}.webp`, { method: "POST", body: await new Promise((done) => c.toBlob(done, "image/webp", .86)) });
}
for (const o of OPPONENTS.filter(({ id }) => !only.length || only.includes(id))) {
  await draw(o, "gross", 1200, BIG);
  await draw(o, "klein", 400, 1);
}
await fetch("/fertig", { method: "POST" });
</script>"""

done = threading.Event()

class Server(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def __init__(self, *args):
        super().__init__(*args, directory=APP)

    def do_GET(self):
        if self.path != "/profilbilder":
            return super().do_GET()
        body = (PAGE % json.dumps(sys.argv[1:])).encode()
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
            os.makedirs(OUT, exist_ok=True)
            with open(os.path.join(OUT, os.path.basename(self.path)), "wb") as f:
                f.write(body)
            print(f"{self.path[1:]:26} {len(body) / 1024:5.1f} KB")
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass

if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Server)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        chrome = subprocess.Popen([CHROME, "--headless=new", "--no-first-run", f"--user-data-dir={profile}", f"http://127.0.0.1:{server.server_port}/profilbilder"], stderr=subprocess.DEVNULL)
        ok = done.wait(60)
        chrome.terminate()
        chrome.wait()
    if not ok:
        sys.exit("Chrome hat nicht alles gezeichnet")
