#!/usr/bin/env python3
"""VoxelBox studio: simulate in the browser, send to the real box. Standard library only.

    python3 server.py                          # opens http://127.0.0.1:8020
    python3 server.py --box 192.168.1.50:5005  # another box

A browser cannot send UDP, so the page posts each frame here and this passes it on.
It also asks the box who is in the queue (TCP port 5006) and tells the page.
Scripts that send to 127.0.0.1:5005 show up live in the page, which can pass them on too.
This file also works alone, as the helper for the public page on GitHub Pages.
"""
import argparse
import errno
import json
import mimetypes
import re
import socket
import struct
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

FRAME_BYTES = 20 * 20 * 20 * 3
STATIC = Path(__file__).resolve().parent / "static"
PUBLIC_PAGE = "https://busssard.github.io/voxelbox_webapp/"
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("font/woff2", ".woff2")


class Box:
    """UDP link to the real box. Goes dark by itself if the page stops sending."""

    def __init__(self, host, port):
        self.host, self.port = host, port
        self.lock = threading.Lock()
        self.sock = None
        self.last = 0.0
        self.sent = self.run = self.newest = 0
        self.other = False
        threading.Thread(target=self._watch, daemon=True).start()

    def start(self):
        with self.lock:
            self._close()
            self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            try:  # connected, so "port unreachable" answers come back as errors
                self.sock.connect((self.host, self.port))
            except OSError:
                self._close()
                raise
            if self._other_sender():
                self._close()
                raise OSError(errno.EBUSY, "another program on this computer is already sending to the box. "
                                           "Stop that first, two at once make it flicker")
            self.other, self.sent, self.newest, self.last = False, 0, 0, time.monotonic()
            self.run += 1
            return self.run

    def send(self, run, number, frame):
        with self.lock:
            if not self.sock or run != self.run:  # one page at a time, two at once would flicker
                raise OSError(errno.EBUSY, "the box is now used from another tab")
            self.last = time.monotonic()
            if number > self.newest:  # a late frame would make the picture jump back
                self.newest = number
                self.sock.send(frame)
                self.sent += 1

    def _other_sender(self):
        """The box sorts senders by IP only, so a second program here would alternate with us. Linux only."""
        try:
            ip, port = self.sock.getpeername()
            box = "%08X:%04X" % (struct.unpack("=I", socket.inet_aton(ip))[0], port)
            rows = [line.split() for line in Path("/proc/net/udp").read_text().splitlines()[1:]]
            return any(r[2] == box and int(r[1].split(":")[1], 16) != self.sock.getsockname()[1] for r in rows)
        except OSError:
            return False

    def stop(self, run=None):
        with self.lock:
            if run not in (None, self.run):
                return
            for _ in range(3 if self.sock else 0):  # UDP can lose one, so repeat the dark frame
                try:
                    self.sock.send(bytes(FRAME_BYTES))
                except OSError:
                    pass
                time.sleep(0.03)
            self._close()

    def _close(self):
        if self.sock:
            self.sock.close()
            self.sock = None

    def _watch(self):  # the box keeps showing the last frame, so clear it when the page is gone
        while True:
            time.sleep(0.5)
            with self.lock:
                self.other = bool(self.sock) and self._other_sender()
                gone = self.sock and time.monotonic() - self.last > 2
            if gone:
                self.stop()


def understand(lines):
    """One answer from the status port of the box, as what the page may know: counts and our own place, never the
    addresses of other people. Only this function knows the format. Lines it does not know do not matter."""
    news, me, rows = {}, None, []
    for line in lines:
        you = re.match(r"you are ([^\s,]+)", line)  # you are 178.197.184.112, not sending
        row = re.match(r"(\d{1,4}) (\S+) (.+)", line)  # 2 127.0.0.1 waiting, 14 s until its turn
        missing = re.match(r"planes missing:(.*)", line)  # planes missing: 3 7
        if you:
            me = you[1]
        elif row:
            rows.append(row.groups())
        elif missing:
            news["missing"] = [int(n) for n in re.findall(r"\b1?\d\b", missing[1])]
    if me:
        news["queue"] = len(rows)
    for number, _, says in [row for row in rows if row[1] == me][:1]:
        state, seconds = says.split(",")[0], re.search(r"\b(\d{1,5}) s\b", says)
        news["position"] = int(number)
        if state in ("active", "waiting"):
            news.update({"state": state}, **({"seconds": int(seconds[1])} if seconds else {}))
        else:  # something new, the page shows it as it is, but no addresses
            words = "".join(c for c in says if c.isprintable()).split(" ")
            news["text"] = " ".join(w for w in words if not re.search(r"\d\.\d|:.*:", w))[:120]
    return news


class Status:
    """Asks the box on its status port (TCP) who is in the queue, while someone sends or a page wants to know.
    In its own thread, so that it never holds up the pictures. It only ever says QUEUE and STATUS."""
    FIRST, SLOWEST = 2, 30  # seconds until the next try, longer each time without an answer
    PATIENCE = 5  # seconds to wait for an answer, and seconds that an answer counts
    KEEP = 5  # seconds that the connection stays after the last picture, or twice that after a page asked
    MOST = 20000  # bytes after one question, whoever sends more is not the box

    def __init__(self, box, port):
        self.box, self.port = box, port
        self.asked = self.heard = -99.0  # when a page wanted to know, and when the box told the queue
        self.queue, self.missing = {}, []
        threading.Thread(target=self._watch, daemon=True).start()

    def now(self):
        if time.monotonic() - self.heard > self.PATIENCE:
            return None
        return {**self.queue, **({"missing": self.missing} if self.missing else {})}

    def _wanted(self):
        return time.monotonic() < max(self.box.last + self.KEEP, self.asked + 2 * self.KEEP)

    def _watch(self):
        pause = self.FIRST
        while True:
            if not self._wanted():
                pause = self.FIRST
                time.sleep(0.2)
                continue
            began, run = time.monotonic(), self.box.run
            try:  # IPv4 like the pictures, because the box knows people by their address
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                    sock.settimeout(self.PATIENCE)
                    sock.connect((self.box.host, self.port))
                    self._talk(sock)
            except OSError:  # not open or not reachable, the page does without
                pass
            if self.heard > began:
                pause = self.FIRST
            end = time.monotonic() + pause
            while self._wanted() and self.box.run == run and time.monotonic() < end:
                time.sleep(0.1)
            pause = min(self.SLOWEST, pause * 2) if self.box.run == run else self.FIRST

    def _talk(self, sock):
        """One connection: the box tells the queue by itself at first, then it answers one question after the other."""
        sock.settimeout(0.1)
        since = time.monotonic()
        last, waiting, size, lines, rest = {b"QUEUE": since}, True, 0, [], b""
        while self._wanted():
            now = time.monotonic()
            every = {b"STATUS": 30, b"QUEUE": 1 if now - self.box.last < 2 else 2}
            due = [question for question in every if now - last.get(question, -99) >= every[question]]
            if due and not waiting:
                sock.sendall(due[0] + b"\n")
                last[due[0]] = since = now
                waiting, size = True, 0
            if size > self.MOST or (waiting and now - since > self.PATIENCE):
                return
            try:
                data = sock.recv(4096)
            except socket.timeout:
                continue
            if not data:
                return
            size += len(data)
            *ready, rest = (rest + data).split(b"\n")
            for line in ready:
                line = line.decode("utf-8", "replace").strip()
                if line == "OK":
                    news = understand(lines)
                    self.missing = news.pop("missing", self.missing)
                    if news:
                        self.queue, self.heard = news, time.monotonic()
                if line == "OK" or line.startswith("ERR"):
                    lines, waiting = [], False
                else:
                    lines.append(line)
            time.sleep(0.02)  # a flood must not keep this computer busy


class Incoming:
    """Latest frame from a script on this computer, like the simulator in the VoxelBox repo."""

    def __init__(self, port):
        self.cond = threading.Condition()
        self.seq, self.frame, self.error = 0, b"", None
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            self.sock.bind(("127.0.0.1", port))
            threading.Thread(target=self._listen, daemon=True).start()
        except OSError as e:
            self.error = f"Local UDP port {port} is taken by another program ({e.strerror})."

    def _listen(self):
        while True:
            data = self.sock.recv(65535)
            if len(data) == FRAME_BYTES:
                with self.cond:
                    self.seq, self.frame = self.seq + 1, data
                    self.cond.notify_all()

    def wait(self, after):
        with self.cond:
            self.cond.wait_for(lambda: self.seq > after, 1.0)
            return self.seq, self.frame


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    disable_nagle_algorithm = True
    box = incoming = status = None
    hosts = ()
    origin = ""  # the one other website that may use this server

    def log_message(self, *args):
        pass

    def reply(self, status, body=b"", ctype="text/plain; charset=utf-8", seq=None):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if seq is not None:
            self.send_header("X-Seq", str(seq))
        if self.from_public_page():
            self.send_header("Access-Control-Allow-Origin", self.origin)
            self.send_header("Access-Control-Expose-Headers", "X-Seq")
            self.send_header("Vary", "Origin")
            if self.command == "OPTIONS":
                self.send_header("Access-Control-Allow-Headers", "X-VoxelBox, X-Run, X-Number, Content-Type")
                self.send_header("Access-Control-Allow-Private-Network", "true")
                self.send_header("Access-Control-Max-Age", "7200")
        self.end_headers()
        self.wfile.write(body)

    def reply_json(self, **values):
        says = self.status.now()  # what the box says about the queue, left out without an answer
        self.reply(200, json.dumps({**values, **({"status": says} if says else {})}).encode(), "application/json")

    def allowed(self):  # only this page may use the server, not other websites
        return self.headers.get("Host") in self.hosts

    def from_public_page(self):
        return self.headers.get("Origin") == self.origin

    def do_OPTIONS(self):  # browsers ask first before another website may post here
        self.reply(200 if self.allowed() and self.from_public_page() else 403)

    def do_GET(self):
        if not self.allowed():
            return self.reply(403)
        url = urlparse(self.path)
        name = url.path.lstrip("/")
        if name == "info":  # the page reloads itself when version changes
            version = max(f.stat().st_mtime for f in STATIC.rglob("*.*")) if STATIC.is_dir() else 0
            self.status.asked = time.monotonic()
            return self.reply_json(box=f"{self.box.host}:{self.box.port}", version=version, script_error=self.incoming.error)
        if name == "incoming":
            after = int(parse_qs(url.query).get("after", ["0"])[0])
            seq, frame = self.incoming.wait(after)
            return self.reply(200, frame if seq > after else b"", "application/octet-stream", seq)
        path = (STATIC / (name or "index.html")).resolve()
        if not path.is_relative_to(STATIC) or not path.is_file():
            return self.reply(404, b"not found")
        self.reply(200, path.read_bytes(), mimetypes.guess_type(path.name)[0] or "application/octet-stream")

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        # the custom header makes browsers refuse this request from any other website
        if not self.allowed() or self.headers.get("X-VoxelBox") != "1":
            return self.reply(403)
        run, number = (int(self.headers.get(h) or 0) for h in ("X-Run", "X-Number"))
        try:
            if self.path == "/frame":
                if len(body) != FRAME_BYTES:
                    return self.reply(400, f"a frame has {FRAME_BYTES} bytes, got {len(body)}".encode())
                self.box.send(run, number, body)
            elif self.path == "/start":
                run = self.box.start()
            elif self.path == "/stop":
                self.box.stop(run)
            else:
                return self.reply(404)
        except OSError as e:
            return self.reply(409 if e.errno == errno.EBUSY else 502, (e.strerror or str(e)).encode())
        self.reply_json(run=run, sent=self.box.sent, other=self.box.other, box=f"{self.box.host}:{self.box.port}")


def main():
    p = argparse.ArgumentParser(description="VoxelBox studio")
    p.add_argument("--box", default="voxelbox.coderdojo.red:5005", help="host:port of the real box")
    p.add_argument("--status-port", type=int, default=5006, help="TCP port where the box tells its queue")
    p.add_argument("--port", type=int, default=8020, help="port of this page")
    p.add_argument("--script-port", type=int, default=5005, help="local UDP port for scripts")
    p.add_argument("--public-page", default=PUBLIC_PAGE, help="website that may send through this helper")
    p.add_argument("--no-open", action="store_true", help="do not open the browser")
    a = p.parse_args()
    host, _, port = a.box.partition(":")
    Handler.box = Box(host, int(port or 5005))
    Handler.status = Status(Handler.box, a.status_port)
    Handler.incoming = Incoming(a.script_port)
    Handler.origin = "/".join(a.public_page.split("/")[:3])
    Handler.hosts = (f"127.0.0.1:{a.port}", f"localhost:{a.port}")
    server = ThreadingHTTPServer(("127.0.0.1", a.port), Handler)
    server.daemon_threads = True
    url = f"http://127.0.0.1:{a.port}" if STATIC.is_dir() else a.public_page
    print(f"VoxelBox studio on {url}, box is {host}:{port or 5005}. Keep this open, Ctrl+C to quit.", flush=True)
    if Handler.incoming.error:
        print("Scripts cannot be shown:", Handler.incoming.error, flush=True)
    if not a.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        Handler.box.stop()


if __name__ == "__main__":
    main()
