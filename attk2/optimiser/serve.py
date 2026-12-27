#!/usr/bin/env python3
"""Serve the optimiser and the local ATTK2 game on loopback only."""
import argparse
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import urlsplit
import webbrowser

ROOT = Path(__file__).resolve().parent
GAME = ROOT.parent
PREFIX = "/prototypes/attk2/"
PORT = 8747
PUBLIC = {"index.html", "app.mjs", "session.mjs", "policy.mjs", "dynamic.mjs", "engine.mjs",
          "worker.mjs", "style.css", "embed.css", "results.json", "README.md"}
ASSETS = {"app.mjs", "boot.js", "atlas.css", "earth-historical.json", "earth-provinces.json",
          "earth-hillshade.webp", "earth-terrain.webp", "event-display.mjs", "geography.mjs",
          "js-yaml.js", "js-yaml.LICENSE", "map-view.mjs", "military.mjs", "relief.mjs",
          "simulation.mjs", "strategy.mjs", "story.mjs"}
YAML = "countries leaders provinces territories scenarios eras events presentation story".split()
FILES = {"index.html"} | {"assets/" + f for f in ASSETS} | {"attributes/" + f + ".yaml" for f in YAML}
TYPES = {".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css",
         ".html": "text/html", ".json": "application/json", ".webp": "image/webp"}


def source_version():
    digest = sha256()
    paths = [GAME / "assets" / name for name in (
        "simulation.mjs", "strategy.mjs", "geography.mjs", "military.mjs", "js-yaml.js",
        "earth-provinces.json", "earth-historical.json")]
    paths.extend(GAME / "attributes" / (name + ".yaml") for name in YAML)
    paths.extend(ROOT / name for name in ("policy.mjs", "dynamic.mjs", "session.mjs", "engine.mjs"))
    for path in paths:
        digest.update(path.read_bytes().replace(b"\r\n", b"\n"))
    return digest.hexdigest()


def resource(path):
    if path == "/runtime.json":
        return json.dumps({"app": "North Song", "game": PREFIX, "version": source_version()}).encode(), ".json"
    # The optimiser runs at /, so its ../assets/ imports resolve to /assets/.
    if path.startswith("/assets/"):
        path = PREFIX + path[1:]
    if path.startswith(PREFIX):
        name = path[len(PREFIX):] or "index.html"
        if name not in FILES:
            raise FileNotFoundError
        file = GAME / name
        return file.read_bytes(), file.suffix
    name = path[1:] or "index.html"
    if name not in PUBLIC:
        raise FileNotFoundError
    file = ROOT / name
    return file.read_bytes(), file.suffix


class Handler(BaseHTTPRequestHandler):
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        try:
            data, suffix = resource(urlsplit(self.path).path)
        except FileNotFoundError:
            self.send_error(404)
            return
        self.send_response(200)
        mime = TYPES.get(suffix, "text/plain")
        self.send_header("Content-Type", mime if suffix == ".webp" else mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        if self.path == "/runtime.json":
            self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.end_headers()
        if self.command == "GET":
            self.wfile.write(data)

    def log_message(self, *args):
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--open", action="store_true")
    parser.add_argument("--port", type=int, default=PORT)
    args = parser.parse_args()
    missing = [name for name in FILES if not (GAME / name).is_file()]
    if missing:
        raise SystemExit(f"Missing ATTK2 files in {GAME}. Check {', '.join(sorted(missing))}.")
    for port in range(args.port, args.port + 10):
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            if port == args.port + 9:
                raise
    url = f"http://127.0.0.1:{server.server_port}/"
    print(f"North Song  {url}\nKeep this window open. Press Control-C to stop.", flush=True)
    if args.open:
        webbrowser.open(url + "?autoplay=1")
    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
