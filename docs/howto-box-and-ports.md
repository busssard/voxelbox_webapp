# Another box, other ports, another address

## What each port does

| Port | On | Protocol | What for |
|---|---|---|---|
| **5005** | the box | UDP | one packet of 24000 bytes per frame. `server.py` and scripts send here |
| **5006** | the box | TCP, plain text, one command per line | tells the queue: `QUEUE`, `STATUS`. Read by `server.py` and `scripts/messenger.mjs`, the page tries it as an encrypted WebSocket |
| **5007** | the box | encrypted WebSocket (`wss`) | one binary message of 24000 bytes per frame, anything else ends the connection with code 1003. The public page sends here |
| **8020** | your computer | HTTP | the page and the replies of `server.py`, only for this computer |
| **5005** | your computer | UDP | scripts of yours send here, the page shows them |

The code of the box itself is on [Codeberg](https://codeberg.org/VoxelBox) (`voxelbox-controller`). The public version knows port 5005 only, the box runs a newer one.

## Only for a try: options of server.py

```shell
python3 server.py --box 192.168.1.50:5005 --status-port 5006 --port 8020 --script-port 5005 --no-open
```

`--box` and the rest change everything a **local** page does, because it sends through `server.py`. The **public** page does not know these options: it looks for `server.py` at `127.0.0.1:8020`, so for that one leave `--port` alone. `--public-page` names the one website that may use this `server.py` besides its own page.

## For good: every place

| Where | What stands there |
|---|---|
| `static/box.js`, `BOX` and `STATUS` | `wss` addresses of port 5007 and 5006. The only place for the public page |
| `static/app.js`, `SERVER` | where the public page looks for `server.py`: `http://127.0.0.1:8020` |
| `server.py`, `main()` and `PUBLIC_PAGE` | defaults of all options, and the address of the public page. Also examples in the text at the top |
| `scripts/messenger.mjs`, `[host = ..., port = 5006]` | host and port of the queue, also as arguments |
| `scripts/pulsating_sphere.py`, `scripts/tesseract.py` | defaults of `--host` and `--port` |
| `static/python.js`, `asFile()` | the file that visitors save: port 5005, and the name of the box in its first lines |
| `static/index.html`, `#helper` | the line to copy that loads `server.py` |
| `tests/send.mjs` | one check compares `STATUS` with the address |
| texts | `README.md`, `docs/box.md`, `docs/tools.md`, `docs/features.md`, `docs/architecture.md`, `CLAUDE.md` and this page |

The tests use free ports of this computer and need no change. To be sure that nothing is left:

```shell
git grep -nE 'coderdojo\.red|\b(5005|5006|5007|8020)\b'
```

## What must be true for a page on https

* A page on https may only open `wss`, not `ws`, and plain `http` only on the visitor's own computer. So a box for the public page needs a **certificate for its name**. An address of numbers or a certificate that the visitor would have to accept first will not do.
* The box must not refuse the address of the page, which the browser sends as `Origin`. Whether the real one looks at it is not known here.
* A box in your own network without a certificate works through `server.py --box`, for that page on that computer.
* The public page may use `server.py` only because it answers with `Access-Control-Allow-Origin` for exactly one website (`PUBLIC_PAGE` or `--public-page`), and because every request has the header `X-VoxelBox`. The browser asks the visitor for permission once.

## If port 5006 becomes a WebSocket

The page is ready for it. `watchQueue()` in `static/box.js` tries `STATUS` when the page opens and every five minutes. As soon as it opens as `wss` and answers `QUEUE` with the same words, every page knows the queue and its own place, one message per answer or one per line, both work. `tests/send.mjs` checks that with a fake one.

* **If plain TCP stops then**, `server.py` and the messenger get no answer any more. A page does not need them for the queue then: the local page reads the port itself too, and the messenger can be switched off.
* If the words change, change `understand()` in `server.py`, `understand()` and `watchQueue()` in `static/box.js`, and `places()` in `scripts/messenger.mjs` together. Numbers of dark layers are read with `1?\d`, so only 0 to 19.

## Test without a real box

**The tests** bring their own: `tests/box.mjs` is a box on port 5007 with the rule of 24000 bytes, `FakeBox` in `tests/test_status.py` is one with UDP and the queue, which can also misbehave, and `tests/messenger.mjs` has a small port 5006. All use free ports of `127.0.0.1`.

**By hand**, with the page: a box that only counts. Save this as `fake_box.py` somewhere outside of the repo:

```python
import socket
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
s.bind(("127.0.0.1", 5999))
n = 0
while True:
    data = s.recv(65535)
    n += 1
    if n % 30 == 1:
        print(n, "frames,", len(data), "bytes,", "light" if any(data) else "dark", flush=True)
```

```shell
python3 fake_box.py
python3 server.py --box 127.0.0.1:5999 --status-port 5998 --port 8030 --script-port 5997   # in a second window
python3 scripts/pulsating_sphere.py --host 127.0.0.1 --port 5997 --seconds 5               # a script that shows up in the page
```

Press "Send to the box" on http://127.0.0.1:8030 and the first window prints a line every second. After "Stop sending" it falls silent, and the last thing it got is a dark frame. Nobody listens on 5998, so the page says that the box does not tell whose turn it is, as it should.

The direct way of the public page (`wss`) cannot be tried like this, because a page on http does not use it. `tests/send.mjs` runs the same code (`openBox()` and the real `engine.js`) against `tests/box.mjs`.

## Publish a fork under another address

1. Fork the repo. In its settings choose **Pages, Source: GitHub Actions**. Every push to `main` then runs the tests and publishes. A private repo is skipped, see the first lines of the job in `.github/workflows/pages.yml`.
2. Put your address in place of `busssard.github.io/voxelbox_webapp`:

   | Where | What happens if you forget it |
   |---|---|
   | `server.py`, `PUBLIC_PAGE` | your page may not use `server.py`, the browser refuses it |
   | `static/index.html`, the line in `#helper` | visitors load the original `server.py`, which only trusts the original page |
   | `static/draw-bar.js`, `HOME` | links to drawings made on a local page lead to the original |
   | `static/camera-load.js`, `HOMES` | a local page without its own copy loads the camera models from the original page. That works, but it is their traffic |
   | `static/learn.html`, `README.md`, `CONTRIBUTING.md`, `docs/` | links |

   `git grep -n busssard` finds all of them. Leave the thanks to the people in the README.
3. **Your own leaderboards.** With the same names on the relays, scores and players of both pages are mixed. For your own, change the names in `BOARDS` and the constants `APP`, `LOOK`, `FOUR`, `CALL` and `NEWS` at the top of `static/online.js`.
4. **The messenger.** Each page believes exactly one key, the constant `MESSENGER` in `static/online.js`. 64 zeros mean nobody, then the queue comes only on the other [ways](architecture.md#how-a-page-hears-about-the-queue). For your own: `node scripts/messenger.mjs --new-key` once on a computer that is always on, put the public key it shows into `MESSENGER`, publish, then let `node scripts/messenger.mjs` run there. The secret key stays in `~/.config/voxelbox/messenger.key` (or where the variable `MESSENGER_KEY` says) and never goes into the repo.
5. Settings and names of visitors are kept per address, so everybody starts new on your page.
