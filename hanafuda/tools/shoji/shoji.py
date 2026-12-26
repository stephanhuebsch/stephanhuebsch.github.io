# Zeichnet die Shoji-Türen vor der Gegnerwahl neu (js/doors.js), jede Form für Tag und Nacht.
#
#   python tools/shoji/shoji.py                 schreibt backgrounds/shoji/<form><|-nacht>.webp
#   python tools/shoji/shoji.py quer-216 …      nur diese Formen
#
# Je Form: Breite, Höhe, Auflösung. Die App nimmt die, deren Verhältnis dem Bildschirm am nächsten kommt; die Verhältnisse stehen
# auch in SHAPES in js/doors.js, die Dateien in sw.js. Quer liegen sie so dicht, dass die Sonne überall rund aussieht.
#
# Die Zeichnung steht in shoji.js daneben und benutzt das Werkzeug aus js/prints.js. Gezeichnet wird in Chrome ohne Fenster; liegt
# Chrome woanders, den Pfad in der Umgebungsvariable CHROME angeben.
import http.server, json, os, subprocess, sys, tempfile, threading

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(APP, "backgrounds", "shoji")
CHROME = os.environ.get("CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe")
SHAPES = {"hoch": (500, 894, 2.1), "tablet": (640, 889, 1.8), **{f"quer-{r}": (round(5.56 * r), 556, 1.8) for r in (140, 156, 174, 194, 216, 241)}}
JOBS = json.dumps([[name, *SHAPES[name]] for name in sys.argv[1:] or SHAPES])

PAGE = """<!DOCTYPE html><meta charset="utf-8"><script type="module">
await Promise.all(%s.flatMap(([name, W, H, k]) => [false, true].map(async (night) => {
  const worker = new Worker("/worker.js");
  const { blob } = await new Promise((done) => { worker.onmessage = (e) => done(e.data); worker.postMessage({ id: "shoji", night, W, H, k }); });
  const image = await createImageBitmap(blob), c = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
  c.getContext("2d").drawImage(image, 0, 0);
  await fetch(`/${name}${night ? "-nacht" : ""}.webp`, { method: "POST", body: await new Promise((done) => c.toBlob(done, "image/webp", .8)) });
})));
await fetch("/fertig", { method: "POST" });
</script>""" % JOBS

done = threading.Event()

class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        kind, body = "text/html", PAGE.encode()
        if self.path == "/worker.js":
            kind, body = "text/javascript", b"\n".join(open(p, "rb").read() for p in (os.path.join(APP, "js", "prints.js"), os.path.join(HERE, "shoji.js")))
        self.send_response(200)
        self.send_header("Content-Type", kind)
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
            print(f"{self.path[1:]:18} {len(body) / 1024:5.1f} KB")
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass

if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        chrome = subprocess.Popen([CHROME, "--headless=new", "--no-first-run", f"--user-data-dir={profile}", f"http://127.0.0.1:{server.server_port}/"], stderr=subprocess.DEVNULL)
        ok = done.wait(180)
        chrome.terminate()
        chrome.wait()
    if not ok:
        sys.exit("Chrome hat nicht alles gezeichnet")
