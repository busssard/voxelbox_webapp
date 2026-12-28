"""python3 -B tests/test_status.py. Checks what server.py understands from the status port of the box, and that nothing on
that port can hold up the pictures. Everything runs against a fake box on this computer, the real one is never asked."""
import http.client
import json
import os
import random
import socket
import subprocess
import sys
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import server

FPS = 30
LONGEST_GAP = 100 if os.environ.get("CI") else 50  # ms. The box drops a sender after 100, shared computers are less even
SECONDS = float(os.environ.get("SECONDS", 0.5))  # per case


class FakeBox:
    """Takes pictures by UDP and tells the queue by TCP like the real box, or misbehaves in one of several ways."""

    def __init__(self, others=("151.218.210.103", "10.0.0.7"), turn=30):
        self.people, self.turn, self.ends = list(others), turn, time.monotonic() + turn
        self.missing, self.me, self.mode = "none", None, "refuse"
        self.arrived, self.asked, self.open = [], [], 0
        self.udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.udp.bind(("127.0.0.1", 0))
        with socket.create_server(("127.0.0.1", 0)) as s:
            self.port = s.getsockname()[1]
        self.tcp = self.door = None
        threading.Thread(target=self._pictures, daemon=True).start()

    def _pictures(self):
        while True:
            data, (ip, _) = self.udp.recvfrom(65535)
            self.arrived.append((time.monotonic(), int.from_bytes(data[:4], "big")))
            if any(data) and ip not in self.people:
                self.people.append(ip)

    def play(self, mode):
        self.mode = None  # ends the connections
        if self.tcp:
            tcp, self.tcp = self.tcp, None
            self.door.join()
            tcp.close()
        while self.open:
            time.sleep(0.01)
        self.mode = mode
        if mode != "refuse":
            self.tcp = socket.create_server(("127.0.0.1", self.port))
            self.door = threading.Thread(target=self._accept, args=(self.tcp,), daemon=True)
            self.door.start()

    def _accept(self, tcp):
        tcp.settimeout(0.05)
        while self.tcp is tcp:
            try:
                sock, (ip, _) = tcp.accept()
            except OSError:
                continue
            self.open += 1
            threading.Thread(target=self._serve, args=(sock, ip, self.mode), daemon=True).start()

    def queue(self, ip):
        now = time.monotonic()
        if "127.0.0.1" in self.people and now - self.arrived[-1][0] > 0.3:
            self.people.remove("127.0.0.1")
        while now > self.ends:
            self.people, self.ends = self.people[1:] + self.people[:1], self.ends + self.turn
        left = int(self.ends - now) + 1
        rows = [f"{n + 1} {p} " + (f"waiting, {left + self.turn * (n - 1)} s until its turn" if n else f"active, {left} s left")
                for n, p in enumerate(self.people)]
        me = self.me or ip
        return [f"you are {me}, {'sending' if me in self.people else 'not sending'}", *rows, "OK"]

    def answer(self, command, ip):
        self.asked.append(command)
        if command == "QUEUE":
            return self.queue(ip)
        if command == "STATUS":
            return ["sharing: on", "transition: fade 1000", f"showing: {(self.people or ['nobody'])[0]}",
                    "waiting: " + " ".join(self.people[1:]), "planes connected: 0 1 2", f"planes missing: {self.missing}", "OK"]
        return ["ERR unknown command, try HELP"]

    def _serve(self, sock, ip, mode):
        def tell(lines):
            data = "".join(line + "\n" for line in lines).encode()
            for part in ([data[i:i + 9] for i in range(0, len(data), 9)] if mode == "pieces" else [data]):
                sock.sendall(part)
                time.sleep(0.01 if mode == "pieces" else 0)

        sock.settimeout(0.05)
        rest = b""
        try:
            if mode in ("works", "pieces", "answers once", "only errors"):
                tell(self.queue(ip))
            while self.mode == mode and mode != "answers once":
                if mode == "floods":
                    sock.sendall(b"1 10.0.0.7 active, 3 s left\nOK\n" * 2000)
                elif mode == "garbage":
                    sock.sendall(random.randbytes(300) + b"\nOK\n")
                    time.sleep(0.01)
                elif mode == "endless line":
                    sock.sendall(b"you are " * 5000)
                try:
                    data = sock.recv(1000)
                except socket.timeout:
                    continue
                if not data:
                    break
                *commands, rest = (rest + data).split(b"\n")
                for command in commands:
                    if mode in ("works", "pieces"):
                        tell(self.answer(command.decode(), ip))
                    else:
                        self.asked.append(command.decode())
                        if mode == "only errors":
                            tell(["ERR not now"])
        except OSError:
            pass
        sock.close()
        self.open -= 1


class Understand(unittest.TestCase):
    QUEUE = ["1 151.218.210.103 active, 14 s left", "2 127.0.0.1 waiting, 14 s until its turn", "3 127.0.0.2 waiting, 44 s until its turn"]

    def test_queue(self):
        for me, expected in {
            "178.197.184.112, not sending": {"queue": 3},
            "151.218.210.103, whatever comes here": {"queue": 3, "position": 1, "state": "active", "seconds": 14},
            "127.0.0.2": {"queue": 3, "position": 3, "state": "waiting", "seconds": 44},
            "27.0.0.1, not sending": {"queue": 3},
        }.items():
            self.assertEqual(server.understand([f"you are {me}", *self.QUEUE]), expected)
        self.assertEqual(server.understand(["you are 1.2.3.4, not sending"]), {"queue": 0})
        self.assertEqual(server.understand(["you are 1.2.3.4, sending", "1 1.2.3.4 active"]), {"queue": 1, "position": 1, "state": "active"})

    def test_layers(self):
        status = ["sharing: on", "transition: fade 1000", "showing: 1.2.3.4", "waiting: 5.6.7.8", "planes connected: 0 1 2"]
        self.assertEqual(server.understand([*status, "planes missing: none"]), {"missing": []})
        self.assertEqual(server.understand([*status, "planes missing: 3 7 19 20 123"]), {"missing": [3, 7, 19]})

    def test_unexpected(self):
        news = server.understand(["you are 1.2.3.4", "1 1.2.3.4 paused\x1b\u202e by 9.9.9.9 and fe80::1 <b>" + "x" * 500])
        self.assertEqual((news["position"], "state" in news, len(news["text"])), (1, False, 120))
        self.assertTrue(news["text"].startswith("paused by and <b>xxx"), news["text"])
        for lines in ([], [""], ["hello"], ["QUEUE"], ["1 2"], ["0"]):
            self.assertEqual(server.understand(lines), {})
        signs = ["you are ", "1.2.3.4", "1 ", "99999 ", " active", ", ", " s", "planes missing:", "\x00", "ü", "\ufffd", "{", "-1", " "]
        for _ in range(5000):
            json.dumps(server.understand(["".join(random.choices(signs, k=random.randrange(9))) for _ in range(4)]))


class Calm(unittest.TestCase):
    def test_pauses(self):  # with a clock that only runs when somebody sleeps
        clock, tries = [1000.0], []

        def sleep(seconds):
            clock[0] += seconds
            if clock[0] > 1130:
                raise KeyboardInterrupt

        def refuse(*_):
            tries.append(clock[0])
            raise ConnectionRefusedError
        box = mock.Mock(host="127.0.0.1", run=1, last=2000)
        with mock.patch("server.threading.Thread"), mock.patch("server.time", mock.Mock(monotonic=lambda: clock[0], sleep=sleep)), \
                mock.patch("server.socket.socket") as sock:
            sock.return_value.__enter__.return_value.connect = refuse
            with self.assertRaises(KeyboardInterrupt):
                server.Status(box, 1)._watch()
        pauses = [round(b - a) for a, b in zip(tries, tries[1:])]
        print("seconds between tries on a closed port:", pauses)
        self.assertEqual(pauses, [2, 4, 8, 16, 30, 30, 30])


class Sending(unittest.TestCase):
    """The real server.py in its own process, a page that sends 30 pictures per second, and a box that misbehaves."""

    def setUp(self):
        self.box = FakeBox(turn=600)  # nobody's turn ends by itself during the test
        with socket.create_server(("127.0.0.1", 0)) as s:
            self.port = s.getsockname()[1]
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.bind(("127.0.0.1", 0))
            script = s.getsockname()[1]
        quick = "import server; server.Status.FIRST = 0.2; server.Status.PATIENCE = server.Status.KEEP = 1.5; server.main()"  # to be done in seconds
        self.server = subprocess.Popen([sys.executable, "-B", "-c", quick, "--box", f"127.0.0.1:{self.box.udp.getsockname()[1]}",
                                        "--status-port", str(self.box.port), "--port", str(self.port), "--script-port", str(script),
                                        "--no-open"], cwd=ROOT, stdout=subprocess.PIPE)
        self.server.stdout.readline()  # it is ready
        self.sending, self.said, self.run_, self.posted = False, None, 0, {}

    def tearDown(self):
        self.sending = False
        self.server.kill()
        self.server.communicate()
        self.box.play("refuse")

    def ask(self, link, path, number=0, body=None):
        link.request("GET" if path == "/info" else "POST", path, body, {"X-VoxelBox": "1", "X-Run": str(self.run_), "X-Number": str(number)})
        answer = link.getresponse()
        text = answer.read()
        self.assertEqual(answer.status, 200, text)
        return json.loads(text)

    def page(self):
        link, number, picture = http.client.HTTPConnection("127.0.0.1", self.port), 0, bytes([9]) * (server.FRAME_BYTES - 4)
        self.run_ = self.ask(link, "/start")["run"]
        begin = time.monotonic()
        while self.sending:
            number += 1
            self.posted[number] = time.monotonic()
            self.said = self.ask(link, "/frame", number, number.to_bytes(4, "big") + picture).get("status")
            time.sleep(max(0, begin + number / FPS - time.monotonic()))
        self.ask(link, "/stop")
        link.close()

    def until(self, test, seconds=4):
        end = time.monotonic() + seconds
        while not test() and time.monotonic() < end:
            time.sleep(0.02)
        self.assertTrue(test(), self.said)

    def test_all(self):
        box = self.box
        self.sending = True
        page = threading.Thread(target=self.page, daemon=True)
        page.start()
        self.until(lambda: len(box.arrived) > 5)
        waiting = {"queue": 3, "position": 3, "state": "waiting"}
        worst = 0
        for mode, expected in (("refuse", None), ("hangs", None), ("garbage", None), ("floods", None), ("endless line", None), ("works", waiting),
                               ("pieces", waiting), ("answers once", waiting), ("only errors", waiting), ("refuse", None)):
            box.play(mode)
            begin = len(box.arrived)
            time.sleep(SECONDS)
            self.until(lambda: {**(self.said or {}), "seconds": 0} == {**expected, "seconds": 0} if expected else self.said is None)
            times = [t for t, _ in box.arrived[begin:]]
            through = max(t - self.posted[number] for t, number in box.arrived[begin:]) * 1000  # tells a slow server from a slow page
            gap, rate = max(b - a for a, b in zip(times, times[1:])) * 1000, (len(times) - 1) / (times[-1] - times[0])
            worst = max(worst, gap)
            print(f"{mode:13} {rate:.1f} pictures per second, longest gap {gap:.0f} ms, "
                  f"longest way through server.py {through:.0f} ms, the page is told {self.said}")
            self.assertAlmostEqual(rate, FPS, delta=1.5)
        print(f"longest gap of all {worst:.0f} ms")
        self.assertLess(worst, LONGEST_GAP)

        box.play("works")
        self.until(lambda: self.said)
        box.ends = time.monotonic()  # the next one's turn, twice
        self.until(lambda: self.said["position"] == 2)
        box.ends = time.monotonic()
        self.until(lambda: self.said["state"] == "active")
        self.assertEqual((self.said["position"], self.said["queue"], self.said["seconds"] > 500), (1, 3, True), self.said)
        box.me = "10.9.9.9"  # in mobile networks the address can differ
        self.until(lambda: self.said == {"queue": 3})
        box.missing = "3 7"
        box.play("pieces")  # a new connection asks for the layers again
        self.until(lambda: self.said == {"queue": 3, "missing": [3, 7]})
        self.sending = False
        page.join()

        link = http.client.HTTPConnection("127.0.0.1", self.port)
        box.play("works")
        self.until(lambda: self.ask(link, "/info").get("status") == {"queue": 2, "missing": [3, 7]})  # a page that does not send
        box.people = []
        self.until(lambda: self.ask(link, "/info").get("status") == {"queue": 0, "missing": [3, 7]})
        self.until(lambda: not box.open)  # nobody asks any more
        link.close()
        self.assertEqual(set(box.asked), {"QUEUE", "STATUS"})
        print(f"said to the box: {box.asked.count('QUEUE')} times QUEUE, {box.asked.count('STATUS')} times STATUS, nothing else")


if __name__ == "__main__":
    unittest.main()
