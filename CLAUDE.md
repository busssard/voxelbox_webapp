# VoxelBox web app: read this first

A page on which people try animations and games in a preview and send them to a real cube with 20 x 20 x 20 LEDs. Plain JavaScript in `static/`, one Python file (`server.py`), no framework, no build step, no packages. What is in `static/` is what runs. The tiles of the page are called applets by people and **presets** in the code.

## Start it

```shell
python3 server.py                       # opens http://127.0.0.1:8020 and can send to the REAL box
python3 server.py --box 127.0.0.1:5999 --status-port 5998 --port 8030 --script-port 5997   # everything local, for trials
```

Python 3.9 or newer, and Node 22 or newer for the tests. An open page reloads by itself when a file in `static/` changes. After a change in `server.py` start it again.

## Test it

```shell
node tests/test.mjs                 # always, before every commit
node tests/<name>.mjs               # the one that belongs to what you changed, see docs/tests.md
python3 -B tests/test_status.py     # after a change in server.py
```

Tests never touch the real box, a public server, a camera or a microphone. Some measure time, so run one after the other, not all at once.

## Rules

1. **The real box is for people who look at it.** Never send to it from a test or a trial. Use a fake box, see [docs/howto-box-and-ports.md](docs/howto-box-and-ports.md#test-without-a-real-box).
2. **One sender per address.** The box tells senders apart by their IP address only. Two programs on one computer make it flicker.
3. **The page connects to public relays as soon as it opens** and publishes scores and the number of players. Automatic browser trials must replace `RELAYS` by a local relay and block all other hosts, see [here](docs/howto-applet.md#look-at-it).
4. **Nothing flashes** more than three times per second over a large area. The games and tools have tests for that.
5. **Pictures and sound stay on the device.** No other website is asked at run time, no library is added, fonts and models come with their licence in the repo or with a checksum.
6. **What comes from outside is untrusted**: relays, other players, links, files. Check shape, range and size before use, as in `readEvent()`, `peer.js` and `unpack()`.
7. **Every design becomes a preset** in `static/patterns.js`. If something works, it goes where people see it, not behind a hidden option.
8. **Simple English** in all texts, for children and for people from everywhere.
9. **Nothing private in the repo**: it is public. No addresses, no paths of your computer, no keys.

## Way of working

* `git worktree add -b my-idea ../voxelbox-my-idea main`, one folder per topic. The main folder may be the one whose page somebody has open.
* Small commits, each one finished and tested. The title says what changed for people.
* **A push to `main` publishes the page**: `.github/workflows/pages.yml` runs all tests and then puts `static/` online. A new file in `tests/` runs there by itself; one that measures time closely gets its own line, so that it runs alone.
* Texts belong to the change: a line in `docs/features.md`, more in `docs/games.md` or `docs/tools.md`, and the test in `docs/tests.md`.
* Look at the result as a visitor would: on a wide screen, on a narrow one, in every skin, and in the box itself if you have one.

## Where to look

| Task | Document |
|---|---|
| understand how it all works, find a file | [docs/architecture.md](docs/architecture.md) |
| add an applet (pattern, game, tool, camera) | [docs/howto-applet.md](docs/howto-applet.md), all fields and functions in [docs/presets.md](docs/presets.md) |
| another box, other ports, a fork with its own address | [docs/howto-box-and-ports.md](docs/howto-box-and-ports.md) |
| a cube with 40 x 40 x 40 LEDs or any other size | [docs/howto-40x40x40.md](docs/howto-40x40x40.md) |
| why something is as it is, before you change it | [docs/decisions.md](docs/decisions.md) |
| a new look | [docs/skins.md](docs/skins.md) |
| everything else | [docs/README.md](docs/README.md) |

The three files everything goes through: `static/patterns.js` (the presets), `static/engine.js` (the worker that calculates and sends), `static/app.js` (the page). Read the comments at their top first, they are short and exact.
