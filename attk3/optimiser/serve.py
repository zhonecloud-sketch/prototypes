#!/usr/bin/env python3
"""Run the Liu Bei optimiser and the local ATTK III board on loopback."""
from __future__ import annotations

import argparse
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import mimetypes
from pathlib import Path
import sys
from urllib.parse import urlsplit
import webbrowser

APP = Path(__file__).resolve().parent
GAME = APP.parent
PORT = 8745
ID = b"attk3-liu-bei-6"
APP_FILES = {"index.html", "style.css", "app.js", "policy.js", "campaign.js", "frame.css",
             "results/games.csv", "results/manifest.json", "results/summary.json", "results/replay.json", "README.md"}
# Check the UI hook and the version of the rules used for the benchmark.
DIGESTS = {
    "game.js": "a6bf7f49143abb9b527b3655e2cbece9fde820f8e0728d38866da9f606b449c2",
    "engine.js": "0e1a9452361cfc5616603beeee60aeae6c978f5231e3d9f7b538d92d273e1ac7",
    "council.js": "6091736efc0f6780c7df425037303cbf734df1201b9eb33c6b3c781ef50a2c8c",
    "world.js": "d654ff28129cbd3a62b9c3d9e3b67443c9340622edf858a131955b65fc59aa34"
}


def board_files(folder):
    files = {}
    for name, digest in DIGESTS.items():
        data = (folder / name).read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f"{name} has changed. Check the game version and run the benchmark again.")
        files[name] = data
    for name in ("map.js", "han.css", "voyages.js"):
        files[name] = (folder / name).read_bytes()
    for pattern in ("*.webp", "portraits/officers-*.webp"):
        for path in folder.glob(pattern):
            if not path.is_symlink():
                files[path.relative_to(folder).as_posix()] = path.read_bytes()

    # Reuse the original UI and map. The adapter exists only in this response.
    # Its storage is private to the frame. No load, autosave or pagehide can
    # reach an existing campaign. The two optional audio/wake services stay off.
    ui = files["game.js"].rstrip()
    end = b"})();"
    if not ui.endswith(end):
        raise ValueError("Unrecognised game UI.")
    files["game.js"] = (b"((localStorage) => {\n" + ui[:-len(end)] + b"\n" +
                        (APP / "bridge.js").read_bytes() + end +
                        b"\n})({getItem(){return null},setItem(){}});")
    html = (folder / "index.html").read_text()
    for name in ("sound", "awake"):
        html = html.replace(f'<script defer src="{name}.js?v=2093"></script>', '')
    files["index.html"] = html.replace("</head>", '<link rel="stylesheet" href="/frame.css"></head>').encode()
    return files


class Handler(BaseHTTPRequestHandler):
    def log_message(self, form, *args):
        if len(args) < 2 or str(args[1]) != "200":
            super().log_message(form, *args)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        port = self.server.server_port
        if self.headers.get("Host", "").lower() not in {f"127.0.0.1:{port}", f"localhost:{port}"}:
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        name = path[1:] or "index.html"
        if name == "runtime":
            data = ID
        elif name in APP_FILES and (APP / name).is_file():
            data = (APP / name).read_bytes()
        elif name.startswith("game/") and (name[5:] or "index.html") in self.server.board:
            name = name[5:] or "index.html"
            data = self.server.board[name]
        else:
            self.send_error(404)
            return
        media_type = "text/javascript" if name.endswith(".js") else mimetypes.guess_type(name)[0] or "text/plain"
        if media_type.startswith("text/"):
            media_type += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", media_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'self'; "
                         "style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; "
                         "base-uri 'none'; form-action 'self'")
        if name == "runtime" and self.headers.get("Origin") == "null":
            self.send_header("Access-Control-Allow-Origin", "null")
        self.end_headers()
        if self.command == "GET":
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass


def running(port):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=1)
    try:
        conn.request("GET", "/runtime")
        response = conn.getresponse()
        return response.status == 200 and response.read(256) == ID
    except (OSError, http.client.HTTPException):
        return False
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--open", action="store_true", help="Open the default browser.")
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--game", type=Path, default=GAME, help="Path to the local attk3 folder.")
    args = parser.parse_args()
    board = board_files(args.game)
    ports = [PORT, PORT + 1] if args.port == PORT else [args.port]
    for port in ports:
        url = f"http://127.0.0.1:{port}/"
        if running(port):
            print("Already running at", url)
            if args.open:
                webbrowser.open(url)
            return
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        except OSError:
            if port == ports[-1]:
                raise
            continue
        with server:
            server.board = board
            url = f"http://127.0.0.1:{server.server_port}/"
            print(f"Liu Bei optimiser ready at {url}\nKeep this window open. Press Control-C to stop.", flush=True)
            if args.open:
                webbrowser.open(url)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                print("Stopped.")
        return


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as exc:
        sys.exit(f"Could not start the Liu Bei optimiser. {exc}")
