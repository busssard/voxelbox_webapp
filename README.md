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
* **Snake**: steer with the arrow keys, W A S D or the keys below the picture, always from the point of view of the snake. The four lights around its head have the colours of these keys: red is its left, green its right, blue its up, cyan its down. P pauses. Tick "Fly through walls to the opposite side" to play without walls, also during a game.
* **Live from a script**: any script that sends to `127.0.0.1:5005` is shown, and passed on when you press send.
* The page reloads by itself when its files change (not while it is sending).

## Add a preset

Every design goes into `static/patterns.js`: one entry with `id`, `name` and `code`. The code defines `voxel(x, y, z, t)` and returns `[red, green, blue]` from 0 to 1, or nothing for off. x runs left to right, y top to bottom, z front to back.

A preset can have its own checkboxes: `options: [{ id: 'wrap', label: 'Fly through walls to the opposite side', default: false }]`. The code reads `options.wrap` whenever it needs it, so a tick works at once and nothing restarts. The page remembers it, and shows the checkbox only while the code uses the option.

## Good to know

* One frame is one UDP packet of 24000 bytes, byte offset `(x + y*20 + z*400)*3`. 30 frames per second use about 44 MB per minute.
* The box sorts senders by IP address. Two programs on one computer alternate and the picture flickers, so the app refuses to start then (checked on Linux, only for programs with a connected socket).
* The box gives a turn of 1800 frames when several people send, and drops a sender after 100 ms of silence.
* Colours are corrected with gamma 2.2, because the firmware passes values on unchanged. The preview shows the corrected result.
* The box never answers. The app knows that packets left your computer, not that they were shown.

## Tests

```shell
node tests/test.mjs
```

## Sources

Sample models: VoxelBox repo, MIT (`static/samples/LICENSE`). Font: Familjen Grotesk, SIL Open Font License (`static/font-LICENSE.txt`).
