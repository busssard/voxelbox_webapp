# VoxelBox web app

Simulate animations for the [VoxelBox](https://codeberg.org/VoxelBox/voxelbox) (20 x 20 x 20 LEDs) in the browser and send them to the real box.

```shell
python3 server.py                          # opens http://127.0.0.1:8020
python3 server.py --box 192.168.1.50:5005  # another box
```

It needs Python 3.9 or newer and a browser with WebGL2, nothing to install. The server only listens on your own computer.

## Public page

Every push to `main` puts the page on https://busssard.github.io/voxelbox_webapp/ (`.github/workflows/pages.yml`), after the tests pass. Simulating, Snake and 3D files work there without installing anything. A website cannot send UDP, so sending to the box goes through `server.py` on the visitor's own computer, which accepts only its own page and this public page. Chrome and Firefox ask the visitor for permission once. On Android the same line runs in Termux (not tested on a real phone yet). iPhones and iPads cannot send.

## What it does

* **Patterns** with live code: change the code, the preview and the box follow as you type.
* **3D models and scans**: STL, OBJ, PLY (meshes, point clouds, splats) and GLB, by button or by dropping the file on the page. Drag the yellow handle to turn the model in steps of 5 degrees. Colours from the file are used. GLB with Draco or Meshopt compression and USDZ are not supported.
* **Snake**: steer with the arrow keys, W A S D or the keys below the picture, always from the point of view of the snake. The four lights around its head have the colours of these keys: red is its left, green its right, blue its up, cyan its down. P pauses. Tick "Fly through walls to the opposite side" to play without walls, also during a game. The score appears in the cube itself as a solid number: on the back wall after a bite, and big in front after the game.
* **Camera**: your face in the cube, live and in relief, like a mirror. See [below](#camera).
* **Live from a script**: any script that sends to `127.0.0.1:5005` is shown, and passed on when you press send.
* The page reloads by itself when its files change (not while it is sending).

## Add a preset

Every design goes into `static/patterns.js`: one entry with `id`, `name` and `code`. The code defines `voxel(x, y, z, t)` and returns `[red, green, blue]` from 0 to 1, or nothing for off. x runs left to right, y top to bottom, z front to back. `digits(text)` returns the LEDs of a filled number as a list of `[x, y]`, centred on the front, for up to four digits or ':'.

A preset can have its own checkboxes: `options: [{ id: 'wrap', label: 'Fly through walls to the opposite side', default: false }]`. The code reads `options.wrap` whenever it needs it, so a tick works at once and nothing restarts. The page remembers it, and shows the checkbox only while the code uses the option.

## Camera

Press "Start camera" and look into it. The page follows the largest face in the picture and builds a relief from it: the nose comes forward, and when you turn, tilt or nod, the head in the cube does the same, mirrored. Eyes, brows and mouth are drawn larger and with more contrast than they are, uneven light is evened out, and hair and outline come from the picture. Without a face the cube fades to dark.

* **Pictures stay on the device.** They go from the camera to a worker of the same page and are gone after that. Nothing is saved, nobody is recognised or compared, and only the colours of the 8000 LEDs go to the cube, when you press send. No other website is asked while it runs.
* **Loaded only after "Start camera"**: about 8 MB the first time (16 MB unpacked), then from the browser's storage.
* **How it works**: MediaPipe Face Landmarker finds 478 points in 3D (`static/face-worker.js`), the selfie segmenter finds the hair, and `static/face.js` makes a colour and a depth for each of the 20 x 20 LEDs of the front. `static/relief.js` shows it and glides between two pictures.
* **Speed**, measured in Chromium on a laptop (Core i7-12700H with its Intel graphics, camera at 640 x 480): 30 updates per second. One picture takes 17 ms for the points, 5 ms to cut out the head, 9 ms for the hair (only every second picture), 1 ms for the relief, and less than 1 ms each for the box and the drawing. With all processor cores busy with other work it was 15 updates per second, and the cube glides between them. Start 0.8 s without the download. Type `cameraTimes` in the browser's console to see the numbers of your own device
* **What does not work**: glasses with thick frames hide the eyes, faces turned more than about 60 degrees are lost, and a tab in the background gets no camera pictures, so the cube goes dark there. Tested with a drawn face in Chromium only, not yet with a real camera, on a phone, in Firefox or in Safari.

The files are not in the repo. The workflow downloads them in fixed versions, checks their SHA-256 and publishes them with the page. The local page takes them from there too, or from its own copy after `node scripts/get-camera-files.mjs`. The list is `static/camera-files.js`. MediaPipe stays at version 0.10.35, because from 1.0.0 on it reports its use to Google.

## Players, queue and leaderboard

The corner of the picture shows how many people are in the queue for the real box. Below the settings are the players and the leaderboard of Snake. There is no server of our own behind it: the page uses several public [Nostr](https://github.com/nostr-protocol/nips) relays at the same time, which are free servers run by other people. If one fails, the others are enough.

* **Always on.** The page connects when it opens, so the relays see the visitor's IP address and the address of this page. "Switch this off" below the settings ends that, and the choice is remembered.
* **Public:** the name and the best score of each board, sent by themselves after a game, and while playing or sending a sign of life every 20 seconds: whether Snake is played, and since when the page sends to the box. Relays keep scores, perhaps for years, and nobody can promise that they delete them. Signs of life are only passed on, whoever is silent for 45 seconds is no longer shown.
* **Identity:** a random key in the browser's storage. Whoever clears it starts as a new player.
* **Two boards**, with and without walls. A game counts as without walls if the option was on at any moment. Games below normal speed, and games with changed Snake code, do not count.
* **Scores can be faked.** They come from the visitor's browser, and anyone can send a number of their choice. The page only checks that an entry is signed, has a possible score (1 to 2665, then the box is full), a sensible date and a clean name. It is a board among friends, not proof.
* **The queue** counts everyone who sends to the box from this page, whatever pattern they send, in the order they started. The box itself reports nothing, so people who send in another way are missing. The number is only a guide: the box plays one sender for 1800 frames (1 minute) and then goes on to the next, and nobody is kept from sending.
* Relays return the newest entries, not the best. Each is asked for the last 250 per board, so with many more players old good scores can drop out.

The relays are the list `RELAYS` at the top of `static/online.js`. They have to accept event kinds 38512 (scores) and 27078 (signs of life) without login. 38512 is a free number of our own, not in the [registry of kinds](https://github.com/nostr-protocol/registry-of-kinds) in December 2026. Changing the constant `SCORE` starts an empty board.

`static/online.js` is the only file that knows about relays, `static/board.js` is the panel. Another service only has to offer the same `connect()`.

A game takes part by calling `score(points, over)`: `score(0)` at the start, `score(points)` when it changes, `score(points, true)` at the end. The board itself is only for Snake.

## Good to know

* One frame is one UDP packet of 24000 bytes, byte offset `(x + y*20 + z*400)*3`. 30 frames per second use about 44 MB per minute.
* The box sorts senders by IP address. Two programs on one computer alternate and the picture flickers, so the app refuses to start then (checked on Linux, only for programs with a connected socket).
* The box gives a turn of 1800 frames when several people send, and drops a sender after 100 ms of silence.
* Colours are corrected with gamma 2.2, because the firmware passes values on unchanged. The preview shows the corrected result.
* The box never answers. The app knows that packets left your computer, not that they were shown.

## Tests

```shell
node tests/test.mjs    # patterns, Snake, 3D files
node tests/camera.mjs  # from a face to the LEDs
node tests/online.mjs  # players, queue and leaderboard, with relays on this computer only
```

## Sources

Sample models: VoxelBox repo, MIT (`static/samples/LICENSE`). Font: Familjen Grotesk, SIL Open Font License (`static/font-LICENSE.txt`). Signatures: [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1) 3.3.0, unchanged, MIT (`static/secp256k1-LICENSE.txt`). Camera: [MediaPipe](https://github.com/google-ai-edge/mediapipe) 0.10.35 with its models Face Landmarker (float16, version 1) and Selfie Segmenter (float16, version 1), unchanged, Apache 2.0 (`camera/mediapipe-LICENSE.txt` on the page), and its canonical face model in `tests/face.json`. Test vectors: [BIP-340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki).
