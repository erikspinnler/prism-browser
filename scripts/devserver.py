"""
Kleiner Webserver für die Design-Vorschau (nur localhost).
Wie "python -m http.server", aber ohne Browser-Cache: jede Änderung an ui/ ist nach F5 sichtbar.

Aufruf:  python -I scripts/devserver.py [port]
"""
import functools
import http.server
import os
import sys

UI_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ui")


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    handler = functools.partial(NoCacheHandler, directory=os.path.abspath(UI_DIR))
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"Prism Vorschau: http://localhost:{port}/dev/preview.html  (beenden mit Ctrl+C)")
        server.serve_forever()
