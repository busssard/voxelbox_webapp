# How it works

The big picture: who does what, how a frame gets from a preset into the box, and which file holds what. Functions and constants are named instead of line numbers, search for them.

## The parts

```mermaid
flowchart LR
  subgraph Browser
    page["page: app.js and its panels"]
    engine["worker: engine.js"]
    cam["worker of the camera mode"]
    audio["audio thread: mic-worklet.js"]
    view["view.js, WebGL2"]
  end
  server["server.py on the visitor's computer"]
  box["the box"]
  relays["public Nostr relays"]
  other["other players"]
  messenger["scripts/messenger.mjs"]
  page -- "set, code, key, hear" --> engine
  engine -- "frame, say, score" --> page
  page --> view
  cam -- relief --> page
  audio -- samples --> engine
  engine -- "WebSocket 5007" --> box
  engine -- "POST /frame" --> server
  server -- "UDP 5005" --> box
  server -- "TCP 5006, QUEUE" --> box
  messenger -- "TCP 5006, QUEUE" --> box
  messenger -- signed news --> relays
  page <-- "scores, players, queue" --> relays
  page <-- "WebRTC, Pong" --> other
```

* **The page** (`app.js`) holds the settings, the tiles, the keys and the send button. It never calculates a picture.
* **The engine** (`engine.js`) is a worker, because a worker keeps its pace in a hidden tab and an endless loop in somebody's code cannot freeze the page. It runs one program at a time, 30 times per second, and it sends the frames. If no frame comes for 3 seconds, the page ends the worker and starts a new one.
* **Other workers** start only when they are needed: `loader.js` for a 3D file, `face-worker.js`, `pose-worker.js` or `near-worker.js` for the camera.
* **`server.py`** is needed only for sending from your own computer, or as the second way of the public page. There is no server of our own on the internet.

Two situations decide a lot. `PUBLIC` in `app.js` is true when the page came over https (GitHub Pages). Then it sends straight to the box and asks `server.py` only as a second way. A page from `server.py` itself (http) always sends through `server.py`.

## The way of one frame

1. `tick()` in `engine.js` runs every 1/30 second. A script that sends to `server.py` right now wins (`fromScript()`), otherwise the current program makes the picture (`render()`).
2. A preset has a function `voxel(x, y, z, t)`. The engine calls `frame(t, dt)` once and then `voxel()` 8000 times, z outside, x inside, and gets `[red, green, blue]` from 0 to 1 as an eye would see them.
3. `table` turns each value into a byte: brightness slider times value, to the power of 2.2 (`GAMMA`), times 255. From here on the numbers are light, not what the eye sees.
4. The result is a `Uint8Array` with 24000 bytes. LED (x, y, z) begins at `(x + y*20 + z*400)*3`, in the order red, green, blue. x goes to the right, y down, z to the back.
5. If the page sends, the frame goes to `box.send()` (WebSocket, `box.js`) or as `POST /frame` to `server.py`, which passes it on as one UDP packet. If the network is slow, frames are left out (3 waiting in the WebSocket, 4 open requests). Nothing is queued, a late frame is worthless.
6. The same frame goes to the page as `{ type: 'frame' }`, and `view.show()` draws it. The shader takes the gamma out again, so the preview looks as the box does.

The small pictures on the tiles are made by the engine too (`thumbs`): 40 frames without showing them, then the brightest LED along the depth.

## Messages between page and engine

Page to engine (`onmessage` at the end of `engine.js`):

| `type` | Fields | Meaning |
|---|---|---|
| `set` | `values`: `fps`, `speed`, `paused`, `brightness`, `colour` (3 numbers), `options`, `sending`, `run`, `server`, `model` (`size`, `spin`, `look`, `paint`, `turn`, `tilt`) | settings, at any time, only the ones that changed are needed |
| `code` | `code`, `restart` | run a JavaScript preset. `restart` puts the time back to 0 |
| `python` | `code`, `restart`, `listen` | the same with Python. `listen`: also show scripts that send to `server.py` |
| `model` | `vol` from `loader.js` | show a 3D model |
| `camera`, `mic`, `draw` | | start the built in program for this tile |
| `relief` | `relief`, `glide` (seconds) | what the camera saw, `null` if nothing |
| `key`, `release` | `name`, `player` | a game key goes down or up |
| `aim` | `x`, `y` (0 to 1, one may be missing), `player` | a position from a finger, knob or fader |
| `touch` | `from`, `to`, `on`, `tap` | a finger or the mouse on the box itself |
| `hear` | `data` | anything for the function `hear()` of the running program |
| `turn`, `hold`, `reset` | `axis`, `degrees` / `on` | the yellow handle of a 3D model |
| `box` | `on` | open or close the direct connection to the box |
| `thumbs` | `list` of `{ id, code, options, still }` | make the small pictures |

Engine to page (`onEngine()` in `app.js`):

| `type` | Fields | Meaning |
|---|---|---|
| `frame` | `data`, `ms` | a picture and how long it took |
| `thumb` | `id`, `flat` | small picture of a tile, 20 x 20 with 4 bytes each |
| `say`, `print` | `text` | line below the picture, line below the code |
| `score` | `points`, `over`, `used` | see below. `used`: the options that were on at any moment |
| `tell` | `data` | for the other player, goes to `pong.tell()` |
| `sandbox` | `palette`, `found`, `taps`, `say` | news from the Sandbox |
| `codeOk`, `codeError` | `text`, `line` | the new code runs, or not. Then the last good version goes on |
| `box` | `box` or `error`, `text` | the direct connection is there, or not |
| `sent` | `sent`, `other`, `status` | a frame has left. `status` only from `server.py` |
| `queue` | `status` | the box told its queue on the direct connection |
| `again`, `sendError` | `text` | connecting again, or given up |

## How things get into a preset

`compile()` in `engine.js` makes a function out of the code of a preset. It hands in the helpers and looks for the functions the preset defines. [presets.md](presets.md) lists all of them.

* **Options**: the page shows the fields in `options`, saves them in `settings.options[id]`, and sends them with `set`. The code reads `options.<id>` whenever it wants.
* **Keys, touch buttons, MIDI** all go through `input(player, what, down)` in `app.js`. During a pause `key` is dropped and `release` is not, or a key would hang.
* **`say(text)`** shows a line, **`score(points, over)`** reports to `board.report()`, **`tell(data)`** goes to the other player.
* **`hear(data)`** gets what a panel or the other player sends, as plain data. The panels never call the code directly.

The page also **reads the code as text** to decide what to show. `function key(` brings the keys, `function release(` changes their names to "Move", `function touch(` gives presses on the box to the preset instead of turning the view, `options.x` shows the field x, the word `colour` shows the colour picker, `'space'` lets the Space bar through, `letters(` or `pages(` makes the small picture wait for the font.

## What the browser keeps

All in `localStorage` as JSON, except `skin`, which is plain text. It belongs to the address of the page, so a fork starts empty.

| Key | What | File |
|---|---|---|
| `settings` | chosen preset, sliders, `options` of each preset, chosen Python example | `app.js` |
| `code:<preset id>` | code of a preset that the visitor changed. It stays when the preset is updated | `app.js` |
| `code:mine` | own Python programs, the newest first | `app.js` |
| `near` | `server.py` answered once, so ask it by itself from now on | `app.js` |
| `online` | false: queue, players and leaderboard are switched off | `board.js` |
| `online:name`, `online:secret`, `online:best` | name, random key that is the identity, best score per board and what is published | `board.js` |
| `skin` | chosen skin | `skins.js` |
| `cameraMode` | `face`, `body` or `near` | `camera.js` |
| `draw`, `draw:tool`, `draw:shelf`, `life:tool` | drawings, brush, kept drawings, brush of the Game of life | `draw-bar.js` |
| `sandbox:found` | materials found so far | `sandbox-bar.js` |
| `side` | wished side in Pong for four | `pong.js` |
| `mic` | the microphone somebody chose | `mic.js` |
| `motionSwap` | up and down swapped when the Spaceship is steered by moving the phone | `motion.js` |
| `midi`, `midi:<device>` | connect by itself, own layout of a device | `midi.js` |

The models of the camera are in the cache storage `voxelbox-camera`, named by their checksum (`camera-load.js`).

## The relays

`online.js` is the only file that knows about [Nostr](https://github.com/nostr-protocol/nips). It connects to all relays in `RELAYS` at once and merges what they say. Everything sent is signed with the visitor's random key.

| Kind | Name (`d` tag) | Content | Sent by, when |
|---|---|---|---|
| 38512, kept by the relay | one per board, see `BOARDS` | `name`, `score` | the page after a new best score |
| 27078, only passed on | `voxelbox-snake` (constant `APP`, for all games) | `playing`, `sending` (since when), `box` (length of the real queue, if known) | the page while playing or sending, every 20 s |
| 27078 | `voxelbox-pong`, `voxelbox-pong-four` | `looking`, for four also `since` | whoever looks for players, every 8 s |
| 27078 | `voxelbox-pong-call` | sealed for one receiver (ECDH, then AES-GCM) | the two who are about to connect |
| 27078 | `voxelbox-box` | `now`, `rows`, `missing` | only the messenger, its key is `MESSENGER` |

`readEvent()` checks shape, length, kind, time, values, id and signature, and returns `null` if anything is wrong. Per relay only a limited number of messages is read (`afford()`). Pong runs over WebRTC (`peer.js`), and over the relays only if no direct connection is possible (`relayed.js`), `pair.js` and `room.js` decide who plays with whom.

## How a page hears about the queue

The box tells its queue as text on TCP port 5006, which a browser cannot open. So there are several ways. The first one in this list that works wins:

1. **On the direct connection.** If the box sends the answer to `QUEUE` as text over the WebSocket on port 5007, `openBox()` reads it (`told` in `app.js`).
2. **Port 5006 as a WebSocket.** `watchQueue()` in `box.js` tries it when the page opens and then every five minutes. In December 2026 the port was plain TCP, so this failed quietly.
3. **`server.py`** asks the port and puts the answer into `/info` and into the replies to `/start` and `/frame`. The public page asks `server.py` on the same device only after a press or a permission (`askNear()`).
4. **The messenger**, a small program on some computer that is always on, passes the queue on over the relays without addresses. The page finds its own place by the time when it appeared (`ownPlace()`). As long as `MESSENGER` in `online.js` is 64 zeros, no messenger is believed and this way is off.

Without any of these the corner shows the number that another visitor's page knows (`boxQueue()`), or a question mark. The words of the box are understood in three places that have to stay the same: `understand()` in `server.py`, `understand()` in `box.js`, and `places()` in `scripts/messenger.mjs`.

## Camera and microphone

* **Camera**: `camera.js` asks for the camera and gives each picture to the worker of the chosen way. That worker loads its model through `camera-load.js` and answers with a relief (a colour and a depth for each of the 20 x 20 LEDs of the front) or, for the body, 17 joints, the place to the side and the distance from the camera. The page passes it to the engine, as `relief` for the tile Camera or as `hear` for Block dodge. `relief.js` and `pose.js` put it into the box.
* **Microphone**: `mic.js` asks for it, `mic-worklet.js` in the audio thread sends pieces of 256 samples through a `MessageChannel` straight to the engine, and `sound.js` makes the picture. The page is not in between, so it cannot hold up the sound.

Both stop when another tile is chosen.

## Skins

`skins.js` runs in the head of the page before anything is painted. A skin is a style sheet and, if it wants, a world behind the box: a module with `createWorld()` and `LINES` that `view.js` draws before the LEDs. See [skins.md](skins.md).

## Python and the learning page

`python.js` runs MicroPython inside the engine. It adds the helpers, checks and explains mistakes, and calls the visitor's `voxel` 8000 times per picture in a loop written in Python. `asFile()` writes the same program as a file for normal Python. `examples.js` holds all examples. `learn.html` takes their code from there, so page and app always show the same. It has its own small script, `learn.js`, and uses `view.js` for the cube in which one looks for a lamp.

## Every file

| File | What it does |
|---|---|
| **`server.py`** | local web server, sends UDP to the box, reads the queue, receives local scripts. Also works alone as a helper for the public page |
| **`static/index.html`**, `app.css` | the page and its look. The colours at the top of `app.css` are what a skin changes |
| `app.js` | the page: tiles, settings, keys, sending, queue |
| `engine.js` | the worker that calculates and sends every frame |
| `patterns.js` | the list of all presets, most with their code |
| `fireflies.js`, `rocks.js`, `dodge.js`, `bricks.js`, `stack.js`, `fishtank.js`, `bathtub.js`, `cage.js` | the code of Fireflies, Spaceship (`rocks`), Block dodge, Brick breaker (`bricks`), Block stacker (`stack`), Fish tank, Rubber ducks, and Tiger and lion. `water.js` is the water surface that Fish tank and Rubber ducks share |
| `examples.js` | Python examples and answers |
| `javascript.js` | JavaScript examples, and mistakes in plain words. `slips.js` finds words that are nearly right, for both languages |
| `view.js` | draws the box, turns and zooms, finds what a pointer meets (`ray()`) |
| `landscape.js` | the world of the skin Eighties |
| `skins.js`, `skins/` | list of the skins, their styles and worlds |
| `box.js` | direct connection to the box, the queue as text, the rule of one minute |
| `board.js`, `online.js` | panel of players and leaderboards, and the relays below it |
| `secp256k1.js` | signatures, a library, unchanged |
| `pong.js`, `four.js` | Pong for two and for four: bar, connections, who sends |
| `pair.js`, `room.js`, `peer.js`, `relayed.js` | finding one opponent, the waiting room for four, the direct connection and the check of its messages, the way over the relays without one |
| `camera.js`, `camera-load.js`, `camera-files.js` | camera panel, loading and checking the models, list of the files with checksums |
| `face-worker.js`, `face.js` | my face: model, and from points to a relief |
| `pose-worker.js`, `pose.js` | my body: model, joints, the figure in the box |
| `near-worker.js`, `near.js` | everything near: model, and from depth to a relief |
| `relief.js` | what the three have in common, and how a relief stands in the box |
| `mic.js`, `mic-worklet.js`, `sound.js` | microphone: panel, audio thread, picture |
| `draw-bar.js`, `draw.js`, `draw-body.js`, `draw.css` | drawing: area and tools, strokes to LEDs and links, turning bodies |
| `sandbox.js`, `sandbox-bar.js`, `worlds.js`, `sandbox.css` | Sandbox: the world, palette and pointing, starting worlds |
| `loader.js`, `mesh.js`, `model.js` | 3D files: worker, reading and filling a grid of 64 x 64 x 64, turning it in the box |
| `letters.js` | text as LEDs |
| `touch.js` | a finger on the box, for presets with `touch()` |
| `motion.js`, `tilt.js` | steering the Spaceship by moving the phone: sensors and buttons, and from gravity to a position |
| `midi.js` | MIDI controllers, loaded on demand |
| `python.js`, `python/` | Python in the page, MicroPython itself |
| `editor.js`, `code.css` | the code window |
| `learn.html`, `learn.js`, `learn.css`, `learn/` | the learning page and its pictures |
| `samples/`, `fonts/`, `logo.svg` | sample models, fonts, logo |
| **`scripts/messenger.mjs`** | passes the queue on, see above |
| `update.js`, `scripts/version.mjs` | the public page looks for a newer version of itself: `version.json` (written when it is published) has a checksum of every file, what changed is loaded again, then the page starts once more if nobody has touched it yet |
| `scripts/get-camera-files.mjs` | downloads the camera models into `static/camera/`, which is not in the repo |
| `scripts/pulsating_sphere.py`, `scripts/tesseract.py` | send to the box without the page. The second one is also the reference for the preset in `tests/test.mjs` |
| **`tests/`** | see [tests.md](tests.md). `box.mjs`, `websocket.mjs` and `relay.mjs` are fakes that the tests use |
| **`.github/workflows/pages.yml`** | tests and publishes every push to `main` |
