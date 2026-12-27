#!/usr/bin/env python3
"""Serve SkySim and a pinned, unmodified Game-Anything release over loopback."""
from __future__ import annotations

import argparse
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import mimetypes
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit
import webbrowser
import zipfile

APP = Path(__file__).resolve().parent
PREFIX = "/skysim/"
PORT = 8741
DIGEST = "5d9248d47025cbdf7d5069feebeb3bd8811eed68219b64c2f3234263a317b894"
DOWNLOAD = "https://hub.gameanything.cc/gamehub/downloads/" + DIGEST + ".zip"
CACHE = APP / "offline" / "weather-0.1.1.zip"
PUBLIC = {"index.html", "style.css", "app.js", "examples.js", "policy.js", "session.js",
          "player.js", "player.css", "README.md", "rules-and-strategy.md", "14-games.md"}
RUNTIME = {"app": "SkySim", "version": "0.1.1", "sha256": DIGEST}


def official_package(source=None):
    path = source or CACHE
    data = path.read_bytes() if source or path.is_file() else b""
    save = source is not None
    if hashlib.sha256(data).hexdigest() != DIGEST:
        if source:
            raise ValueError("The ZIP does not match the official weather v0.1.1 release.")
        print("Downloading Tomorrow’s Sky from Game-Anything (11 MB)…", flush=True)
        data = subprocess.check_output([
            "curl", "--proto", "=https", "--proto-redir", "=https", "--location",
            "--fail", "--silent", "--show-error", "--retry", "2", "--max-time", "90", DOWNLOAD
        ])
        if hashlib.sha256(data).hexdigest() != DIGEST:
            raise ValueError("The download failed verification. No file was installed.")
        save = True
    game = zipfile.ZipFile(io.BytesIO(data))
    for member in ["game/index.html", "game/ga-kernel.js", "game/rules.js", "LICENSE"]:
        game.getinfo(member)
    if save:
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
        if name == "runtime.json":
            data = json.dumps(RUNTIME).encode()
        elif name in PUBLIC:
            data = (APP / name).read_bytes()
        elif name.startswith("official/") and name[9:] in self.server.game.NameToInfo:
            data = self.server.game.read(name[9:])
        else:
            self.send_error(404)
            return
        media_type = mimetypes.guess_type(name)[0] or "application/octet-stream"
        if name.endswith(".js"):
            media_type = "text/javascript"
        if name.endswith((".md", "/LICENSE")):
            media_type = "text/plain"
        if media_type.startswith("text/"):
            media_type += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", media_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "private, max-age=3600" if name.startswith("official/") else "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'self'; object-src 'none'; "
                         "img-src 'self' data:; font-src 'self' data:; media-src 'self' data:; "
                         "style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'")
        if name == "runtime.json":
            origin = self.headers.get("Origin", "")
            if origin == "null" or origin.startswith(("http://127.0.0.1:", "http://localhost:")):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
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
    parser.add_argument("--open", action="store_true", help="Open SkySim in the default browser.")
    parser.add_argument("--archive", type=Path, help="Use the official local v0.1.1 ZIP.")
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--prepare", action="store_true", help="Verify and cache the game without starting the server.")
    args = parser.parse_args()
    if args.prepare:
        with official_package(args.archive):
            print(CACHE)
        return
    ports = (PORT, PORT + 1) if args.port == PORT else (args.port,)
    for port in ports:
        url = f"http://127.0.0.1:{port}{PREFIX}"
        if running(port):
            print("SkySim is already running at", url)
            if args.open:
                webbrowser.open(url)
            return
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        except OSError:
            if port == ports[-1]:
                raise
            continue
        with server, official_package(args.archive) as game:
            server.game = game
            print(f"SkySim is ready at {url}\nLeave this window open. Press Control-C to stop.", flush=True)
            if args.open:
                webbrowser.open(url)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                print("SkySim stopped.")
        return


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError, zipfile.BadZipFile) as exc:
        sys.exit(f"Could not start SkySim. {exc}\nYou can still open index.html for the six saved seasons.")
