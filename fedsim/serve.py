#!/usr/bin/env python3
"""Local FedSim launcher. Mount the verified official offline ZIP without unpacking it."""
from __future__ import annotations

import argparse
import hashlib
import http.client
import io
import json
import mimetypes
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import webbrowser
import zipfile

APP = Path(__file__).resolve().parent
PREFIX = "/fedsim/"
SHA256 = "3cb4e961956b6ccbd274ecebac1c83268503bad0f2515f52761c6f559b5e6ce5"
DOWNLOAD = "https://hub.gameanything.cc/gamehub/downloads/" + SHA256 + ".zip"
BASE = Path.home() / "Library/Caches" if sys.platform == "darwin" else Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache"))
CACHE = BASE / "FedSim" / ("monetary-0.1.1-" + SHA256 + ".zip")
PUBLIC = {"index.html", "style.css", "app.js", "policy.js", "plans.js", "results.js",
          "outcomes.js", "README.md", "replays.csv.gz", "player.css", "player.js", "session.js"}
RUNTIME = {"app": "FedSim", "version": "0.1.1", "sha256": SHA256}
PORT = 8735


def official_package(source=None):
    if source is not None:
        data = source.read_bytes()
    elif CACHE.is_file():
        data = CACHE.read_bytes()
    else:
        data = b""
    if hashlib.sha256(data).hexdigest() != SHA256:
        if source is not None:
            raise ValueError("This ZIP does not match the official v0.1.1 release.")
        print("Downloading the official game from Game-Anything (12.8 MB).", flush=True)
        data = subprocess.check_output([
            "curl", "--proto", "=https", "--proto-redir", "=https", "--location",
            "--fail", "--silent", "--show-error", "--retry", "2", "--max-time", "90", DOWNLOAD
        ])
        if hashlib.sha256(data).hexdigest() != SHA256:
            raise ValueError("Download failed the official game file check. The server did not start.")
    game = zipfile.ZipFile(io.BytesIO(data))
    game.getinfo("game/index.html")
    if source is not None or not CACHE.is_file() or hashlib.sha256(CACHE.read_bytes()).hexdigest() != SHA256:
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=CACHE.parent, delete=False) as temp:
            temp.write(data)
        os.replace(temp.name, CACHE)
    return game


class Handler(BaseHTTPRequestHandler):
    def log_message(self, form, *args):
        if len(args) < 2 or str(args[1]) not in ("200", "302", "304"):
            super().log_message(form, *args)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        port = self.server.server_port
        if self.headers.get("Host", "").lower() not in {f"127.0.0.1:{port}", f"localhost:{port}"}:
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path in ("/", PREFIX.rstrip("/")):
            self.send_response(302)
            self.send_header("Location", PREFIX)
            self.end_headers()
            return
        if not path.startswith(PREFIX):
            self.send_error(404)
            return
        name = path[len(PREFIX):] or "index.html"
        special = {}
        if name == "runtime.json":
            # Only this constant version marker is available to other local previews.
            data = json.dumps(RUNTIME).encode()
            origin = self.headers.get("Origin", "")
            if origin == "null" or (origin.startswith("http://") and urlsplit(origin).hostname in ("127.0.0.1", "localhost")):
                special["Access-Control-Allow-Origin"] = origin
                special["Vary"] = "Origin"
        elif name in PUBLIC and (APP / name).is_file():
            data = (APP / name).read_bytes()
            if name == "replays.csv.gz":
                special["Content-Disposition"] = 'attachment; filename="replays.csv.gz"'
        elif name.startswith("official/") and name[9:] in self.server.game.namelist():
            # The game, attribution and licence files come directly from the original archive.
            data = self.server.game.read(name[9:])
        else:
            self.send_error(404)
            return
        content_type = mimetypes.guess_type(name)[0] or "application/octet-stream"
        if name.endswith(".js"):
            content_type = "text/javascript"
        elif name.endswith(".gz"):
            content_type = "application/gzip"
        elif name.endswith("/LICENSE"):
            content_type = "text/plain"
        if content_type.startswith("text/"):
            content_type += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "private, max-age=3600" if name.startswith("official/") else "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'self'; object-src 'none'; "
                         "img-src 'self' data:; font-src 'self' data:; media-src 'self' data:; "
                         "style-src 'self' 'unsafe-inline'; base-uri 'none'")
        for k, v in special.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command == "GET":
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass


def running(port):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=1)
    try:
        conn.request("GET", PREFIX + "runtime.json")
        res = conn.getresponse()
        return res.status == 200 and json.loads(res.read(1024)) == RUNTIME
    except (ValueError, OSError, http.client.HTTPException):
        return False
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--open", action="store_true", help="Open FedSim in the default browser.")
    parser.add_argument("--archive", type=Path, help="Use an existing official v0.1.1 offline ZIP.")
    parser.add_argument("--port", type=int, default=PORT)
    args = parser.parse_args()
    port = args.port
    url = f"http://127.0.0.1:{port}{PREFIX}"
    if running(port):
        print("FedSim is already running at", url)
        if args.open:
            webbrowser.open(url)
        return
    with official_package(args.archive) as game:
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        except OSError:
            if port != PORT:
                raise
            port = PORT + 1
            url = f"http://127.0.0.1:{port}{PREFIX}"
            if running(port):
                print("FedSim is already running at", url)
                if args.open:
                    webbrowser.open(url)
                return
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        with server:
            server.game = game
            print(f"FedSim is ready at {url}\nLeave this window open. Press Control-C to stop.", flush=True)
            if args.open:
                webbrowser.open(url)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                print("FedSim stopped.")


if __name__ == "__main__":
    main()
