"""Ein Testskript (scripts/*.js) in Prism ausführen und das Ergebnis als JSON ausgeben.

  python tests/marionette/run.py scripts/perf.js [--keep] [--shot out.png] [--headful] [--servers]

--servers startet die lokalen Testserver (127.0.0.1:8711 bricht Verbindungen ab, :8712 nur HTTP) für blocked.js.
"""
import argparse, json, os, subprocess, sys
from prism import HERE, Prism

ap = argparse.ArgumentParser()
ap.add_argument("script")
ap.add_argument("--name", default=None)
ap.add_argument("--keep", action="store_true")
ap.add_argument("--shot")
ap.add_argument("--headful", action="store_true")
ap.add_argument("--servers", action="store_true")
ap.add_argument("--port", type=int, default=2840)  # eigener Port pro Test, damit mehrere gleichzeitig laufen
a = ap.parse_args()

servers = []
if a.servers:
    servers = [subprocess.Popen([sys.executable, "-I", os.path.join(HERE, f)]) for f in ("reset.py", "plain.py")]
try:
    script = open(os.path.join(HERE, a.script) if not os.path.isabs(a.script) else a.script, encoding="utf-8").read()
    name = a.name or os.path.splitext(os.path.basename(a.script))[0]
    with Prism(name, keep=a.keep, headless=not a.headful, port=a.port) as p:
        out = p.m.js(script)
        sys.stdout.reconfigure(encoding="utf-8")
        print(json.dumps(out, indent=1, ensure_ascii=False))
        if a.shot: p.m.shot(a.shot)
finally:
    for s in servers: s.kill()
