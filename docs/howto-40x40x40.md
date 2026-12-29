# A cube with 40 x 40 x 40 LEDs

What it takes to use this page with a bigger cube. 40 is the example, everything here is true for other sizes too. Written in December 2026 after a trial in a separate copy: the size was changed for real, and every preset was run and measured. What was tried and what was only read is said [at the end](#how-this-was-checked).

**The short answer.** In the software of this page it is a job of small steps. The first one that shows something is tiny: four files, and every preset fills the big cube, with each old LED as a block of 2 x 2 x 2. After that each preset can move to the full resolution one by one. The real hurdle is not here but in the box: a frame of this size does not fit into one UDP packet, and one LED board has pins for 20 strands.

## First: what the box has to say

| | 20 | 40 | Factor |
|---|---|---|---|
| LEDs | 8000 | 64,000 | 8 |
| Bytes per frame (3 per LED) | 24,000 | 192,000 | 8 |
| Bytes per layer | 1200 | 4800 | 4 |
| Data at 30 frames per second | 5.8 Mbit/s | 46 Mbit/s | 8 |
| Per minute, with 3 % for the network | 44 MB | 356 MB | 8 |
| UDP packets per frame (65,507 bytes are the most) | 1 | 3 or more | |

* **The byte order** is `(x + y*20 + z*400)*3`, red, green, blue, x to the right, y down, z to the back. The natural continuation is `(x + y*40 + z*1600)*3`. Whoever builds the box decides that, so ask before you write code.
* **UDP cannot carry it in one piece.** Tried on one computer: a packet of 192,000 bytes is refused before it leaves ("Message too long"), 65,507 is the most. So the box needs a new format, for example one packet per layer (4800 bytes) with the number of the frame and of the layer in front.
* **The public code of the box** (`player.py` in `voxelbox-controller`) reads 24,000 bytes per packet. A longer one is **cut there without an error** and shown as if it were right, so the picture is wrong and nobody says why.
* **The WebSocket on port 5007** can carry it in one message. Today the box ends the connection if a message has not exactly 24,000 bytes. The software of that port is not public, so whether it accepts more has to be asked.
* **46 Mbit/s per person is a lot**, 356 MB per minute too much for most mobile contracts. The best help would be a box that takes both sizes: 24,000 bytes and it doubles every LED itself, 192,000 bytes for full resolution. Then every old program, script and phone goes on working.
* **The boards** (`voxelbox-fimrware`, `led_main.c`): one board drives one layer, 20 strands on 20 pins, 20 LEDs each. The code has 20 in `setxy20()`, `strip_table`, `DMA_BUF_SIZE`, the command `L` (1200 bytes) and `M` (20 bytes). 40 LEDs on a strand fit (the two buffers grow from 6 to 12 KB, and 40 LEDs take about 1.2 ms of the 4 ms it waits), but 40 strands need two boards per layer, so 80 boards, or another chip. In `player.py` also the loops over 20 positions, the slices of 1200 bytes and `mapping`.

## What happens to the presets

Three trials, up to 115 pictures of each preset. "Only N": 40 in `engine.js`, nothing else. "Doubled": the preset still makes 20 x 20 x 20, the engine doubles it. "Numbers replaced": 20 became N, 19 became N - 1, 9.5 became (N - 1) / 2, 400 became N * N and so on, by a script, without thinking. Times are in ms per picture on a busy laptop, compare them only with each other. 33 ms is the time between two frames.

| Preset | Only N | Doubled | Numbers replaced | Time 20 → 40 | Left to do for full resolution |
|---|---|---|---|---|---|
| Direction check | right, but the white layer turns back at 20 | right | right | 0.1 → 1.5 | nothing |
| Tesseract | torn | right | **right, fills the box** | 1.2 → 7 | nothing, it fits itself to the box |
| Fireflies | torn | right | runs, 8 times emptier | 5.7 → 10 | more of them, `range` up to 20, `way()` and `DEEP` have half the box (10) in them |
| Rain | torn | right | lower part empty | 0.2 → 2 | drops, speed, `d.y > 25` |
| Waves | thin, upper half | right | right place, too flat | 0.9 → 12 | height and wave length |
| Pulsing sphere, JavaScript | small, front corner | right | in the middle, half as big | 1.5 → 6 to 20 | radius |
| Colour balls | small, front corner | right | front corner | 1.7 → 30 | walls (4.5, 14.5), radius, speed |
| Pipes | torn | right | front corner | 0.1 → 0.7 | `PLACES` 10, `FULL`, `SPEED` |
| Fish tank, Rubber ducks | torn | right | not tried | 1.3 → 3 | sizes and speeds of the animals, `water.js` (one height for each of 400 columns) |
| Game of life | torn | right | small in the middle | 0.4 → 9 | size of the first cloud, gliders. Its table of neighbours just fits: `Uint16Array`, so 40 is the largest size |
| Snake | torn | right | runs, everything smaller | 0.2 → 5 | speed, length of the line ahead, score and board |
| Pong | torn | right | runs, half as fast, small paddle | 0.3 → 4 | all constants at the top, and `peer.js` |
| Sandbox | torn | right | runs, small worlds | 1 → 15 | `worlds.js`, brush sizes, limits of 800 and 3000 cells, falls half as fast |
| Spaceship (`rocks`) | torn | right | runs, but **no longer always a way through** | 1.1 → 9 | all speeds and sizes, then prove the way again |
| Block dodge | torn | right | figure too small | 0.5 → 4 | `SCALE`, `WAY`, `NEAR`, `FAR`, block sizes, `ways()` |
| Brick breaker | torn | right | not tried | not measured | `LEVELS`, all constants at the top, places of the lights |
| Block stacker | not tried | not tried | not tried | not measured | `WIDE`, `TALL` and `TOP` at the top, `put()` and `voxel()`, the number at the end |
| Text | small, front corner | right | small, in the middle | 0.4 → 3 | sizes, `SOLID` layers, 76 and 57 (once around the box) |
| Clock | small, front corner | right | small, beside the middle | 0.3 → 2.5 | `LEFT`, `TOP`, `HIGH`, `MIDDLE` |
| Python | small, front corner | right | small, front corner | 42 → **330** | too slow by far, see below |
| 3D model | | right | right | 2 → 37 | at the limit: fewer than 27 samples per LED, finer grid in `mesh.js` |
| Camera, Microphone, Draw | | right | see the table below | | |

**"Torn"** means: the code writes LED (x, y, z) to `x + y*20 + z*400`. With x beyond 19 this is the place of another LED, so the picture appears twice and shifted.

**Doubled is right for everything**, also for the code that visitors changed and keep in their browser, for their Python programs, for scripts that send 24,000 bytes, for the rules of all games and for the leaderboards. That is why it is the first step and not a makeshift.

## Every place

Sorted by what has to happen. Constants and functions are named, because line numbers move.

### Must change before anything works

| Place | Assumes | What to do |
|---|---|---|
| `static/engine.js`, `N`, `LEDS` | 20 | the size of the box. Keep a second one for presets that still think in 20 |
| `static/engine.js`, `tick()` | a picture is a frame | double small pictures here, see step 2 |
| `static/view.js`, `N` and `at()` | 20, 9.5 | positions of the LEDs. With `(x - (N - 1) / 2) * 20 / N` the big box is as large on the screen as the old one. Then all cameras, zoom limits, towers, floors and worlds of the skins still fit |
| `static/view.js`, `ledVao` loop | `i % 20`, `/ 20`, `/ 400` | N and N * N |
| `static/view.js`, `drawLines()` | -0.7, 19.7, 19.6, -1, towers at 12.6 and 11.2 | rods and strands to N, towers stay if `at()` scales |
| `static/view.js`, `ray()` | 9.5, and one LED is one unit | the way back from the screen to LEDs. Must be the exact opposite of `at()`, or pouring and painting miss |
| `static/box.js`, `FRAME` | 24000 | bytes of a frame, also for the dark one at the end and for leaving frames out |
| `server.py`, `FRAME_BYTES`, `Box.send()`, `Box.stop()` | 20 * 20 * 20 * 3, one packet | size, and the new packet format |
| `server.py`, `Incoming._listen()` | a script sends one packet with a whole frame | both sizes, or the new format |
| `tests/box.mjs`, `FRAME`, `RULE` | 24000 | the fake box |

### Changes how it looks or plays

| Place | Assumes | What to do |
|---|---|---|
| `static/patterns.js`, `rocks.js`, `dodge.js`, `bricks.js`, `stack.js`, `fireflies.js`, `fishtank.js`, `bathtub.js`, `cage.js`, `water.js` | everything, more than 300 numbers | see the table above |
| `static/engine.js`, `digits()` | 20 wide, 3 x 3 LEDs per dot, begins in row 2 | bigger dots |
| `static/engine.js`, `modelProgram()` | `i / 400`, rainbow over 22 LEDs | N |
| `static/engine.js`, `flatten()` and `static/app.js`, `drawThumb()`, tile `canvas` | small pictures of 20 x 20 | N, or keep 20 and take the brightest of each block |
| `static/view.js`, sizes 0.36, 0.13, 1.9 in `paint()` | distance of two LEDs is 1 | times 20 / N. 64,000 unlit dots and 1600 strands cover the background: make them fainter |
| `static/model.js` | 8000, 20, 400, 9.5, `return 10 / ...` | N. 27 samples for each LED become slow |
| `static/mesh.js`, `V`, `INNER` | 64, 60 | 3 cells per LED become 1.5. 128 is finer and needs 8 times the memory |
| `static/relief.js`, `N`, `S`, `G` | 20, 4, 80 | N is enough for the code, but the pictures get 160 x 160 pixels, so 4 times the work. Perhaps `S = 2` |
| `static/face.js`, `LED`, `AXIS`, `hair()` | 0.95 LEDs per cm, depth 10.5, at most 17 | times 2 |
| `static/near.js`, `between()` | steps of 4 and 1 LEDs | times 2. The model sees 196 x 196 pixels, enough for 40 |
| `static/pose.js`, `SCALE`, `ASIDE`, `SHAPE` | 9.2 LEDs per metre, 7 aside, least thickness | times 2 |
| `static/sound.js`, `PITCH` | one third of an octave per column, 20 columns | **with 40 columns the last one stands for 819 kHz.** Use sixths: `2 ** (k / 6)`, also in `wave()` (`pitch / 3`, `pitch / 10`) |
| `static/sound.js`, `LOOKS`, `PACE`, `draw()` | 9, 10, 18, 19, 8.5, 9.5, 8 layers per second | N |
| `static/letters.js` | 20 in `letters()`, `pages()`, `page()`, `createPen()`, `SMALL` 12 | N, and new limits for rows and sizes |
| `static/sandbox.js`, `N`, `newHand()`, `step()`, `spring()` | 20, start at 9, 19, 9, limits of 800 and 3000 cells | N. One cell per step, so everything falls half as fast |
| `static/worlds.js` | all numbers | new worlds, or the old ones times 2 |
| `static/draw.js`, `N`, `SIZES`, `THICK` | 20, brushes of 1, 2, 4 | N, bigger brushes |
| `static/draw.js`, `pack()`, `unpack()`, `VERSION` | a point of a stroke fits into one byte (at most 208) | **with 40 it goes up to 368 and making a link fails.** The place of the layer is packed as `side * N + deep`, so old links would be read wrong too. New version of the format, and convert the old ones |
| `static/draw-bar.js`, `EXAMPLES`, first layer 9, `thumb()` with 400 | packed with 20 | convert or draw again. The drawings that visitors keep (`draw`, `draw:shelf`) as well |
| `static/draw-body.js` | 400 in four places, `balloon()` compares 400 x 400 pairs | N * N. 16 times the work for a full drawing, measure it |
| `static/python.js`, `LOOP`, `compilePython()`, `asFile()` | 20, 96000, 24000 | N, 12 * N^3, 3 * N^3. 64,000 calls of `voxel` took 330 ms, the box allows 100. So leave Python at 20 and double it |
| `static/examples.js`, `static/learn.html`, `static/learn.js`, `static/learn/` | 19, 20, 9.5, `x * 13`, sliders up to 19, "8000 lamps", ten pictures | stay right as long as Python stays at 20. Otherwise write the page again |
| `static/app.js`, `labels`, handle of the model | "x 19", places 19 to 21 | N |
| `static/app.js`, `PACKET_MB` | 24000 | shown as "MB per minute" |
| `static/peer.js`, `LIMITS`, `readBall()` | paddles from 0 to 19, balls from -5 to 25, speed up to 60 | N, or every message of Pong is refused |
| `static/online.js`, `MAX_SCORE`, `BOARDS` | 2665 is a full box | 21332. Scores of two sizes are not comparable, so new names for the boards |
| `static/online.js`, `readEvent()`, `n < 20` | 20 layers | N |
| `server.py` and `static/box.js` (`understand()`, `watchQueue()`), `scripts/messenger.mjs`, `1?\d` | dark layers have numbers from 0 to 19 | `\d+` |
| `static/skins/circuit.js` | 20 chips, 20 lines, 400 pads | the story of this skin is the real wiring, so draw the new one |
| `scripts/pulsating_sphere.py`, `scripts/tesseract.py` | `N = 20`, one packet per frame | N and the new packet format. The second one is compared with the preset in `tests/test.mjs` |
| `tests/` | see below | |
| texts: `README.md`, `CONTRIBUTING.md`, `docs/`, the description in `index.html`, `codeStatus()` in `app.js`, option texts | "20", "8000", "24000 bytes", "19" | last |

### Can stay

`editor.js`, `loader.js`, `camera.js`, `camera-load.js`, `camera-files.js`, the three camera workers, `mic.js`, `mic-worklet.js`, `midi.js`, `pair.js`, `room.js`, `relayed.js`, `four.js`, `pong.js`, `board.js`, `touch.js`, `motion.js`, `tilt.js` (keys, positions from 0 to 1 and texts only), `landscape.js`, `skins/win98.js`, `skins/matrix.js` and all style sheets, as long as the box stays as large on the screen as it is.

### The tests

With N = 40 these fail, because their numbers are those of a 20 cube: `test`, `rocks`, `pong`, `sandbox`, `draw`, `camera`. `pose`, `mic`, `fireflies`, `animals` and `python` have such numbers too. Some of them only take longer than before. `skins`, `midi`, `online` and `messenger` know no size apart from a layer number and the best score. `send` passed with frames of 192,000 bytes as soon as `FRAME` in `box.js` and `box.mjs` was changed.

## The order of work

Each step can be tested and published by itself, and nothing breaks for the box with 20.

1. **One constant, still 20.** Make `static/size.js` with `export const N = 20`, use it in all modules of the tables, and hand `N` to the presets in `compile()` of `engine.js`, in the list with `digits` and `letters`. Replace the numbers preset by preset, by hand: not every 20 is a size. **All tests must stay green.** Many tests run the code of presets by themselves with `new Function` (`git grep -l "new Function" tests`), they need `N` too (`globalThis.N = 20` is enough). In the trial everything passed like this.
2. **The big box, doubled.** Two sizes in `engine.js`: `N` for the program, `BOX` for the box. This function in front of sending and showing is enough, together with `view.js`, `box.js` and `server.py`:

   ```js
   const BOX = 40, F = BOX / N;
   function enlarge(small) { // each LED of a small picture becomes a block
     if (small.length === BOX ** 3 * 3) return small;
     const big = new Uint8Array(BOX ** 3 * 3);
     let o = 0;
     for (let z = 0; z < BOX; z++) for (let y = 0; y < BOX; y++) for (let x = 0; x < BOX; x++, o += 3) {
       const i = (Math.floor(x / F) + Math.floor(y / F) * N + Math.floor(z / F) * N * N) * 3;
       big[o] = small[i]; big[o + 1] = small[i + 1]; big[o + 2] = small[i + 2];
     }
     return big;
   }
   ```

   In the trial the page then showed the big box in the browser, with Pulsing sphere and Snake filling it by their old rules. Six more presets were measured without a browser and filled it too. It costs about 0.5 to 1 ms per picture.
3. **Sending**, once the format is agreed: `box.js` for the WebSocket, `Box.send()` in `server.py` for UDP, and the fakes in `tests/` first. If the box can double small frames itself, let the page send 24,000 bytes for all doubled presets.
4. **The drawing of the box**: brightness and size of the dots, labels, `ray()`. Look at it on a phone, 64,000 LEDs are drawn three times per picture. That was not measured.
5. **Presets one by one** to the full resolution, with a field like `size: 40` in their entry, so that the engine knows which ones it may leave as they are. Begin with Tesseract, Direction check, Pulsing sphere and Waves. Then games, each with its test. A game in full size is another game, so give it its own leaderboard.
6. **Python and the learning page** stay at 20 and are doubled. Texts at the end.

## How this was checked

In a separate copy of December 2026, thrown away after that:

* **Done:** the trials of the table with every preset that has code (doubled only for eight of them, it does not depend on the preset), the doubled box in a browser with Pulsing sphere and Snake, frames of 192,000 bytes over a WebSocket against the fake box (`tests/send.mjs`, all passed), the same through `server.py` over UDP (fails, "Message too long"), what a program that reads 24,000 bytes gets from a longer packet, a 3D model, Python, the tests with the numbers replaced at N = 20 (`test`, `rocks`, `sandbox`, `draw`, `fireflies`, `pong`, `camera`, `pose`, `python`, `mic`: all passed) and `test`, `sandbox`, `draw`, `rocks`, `pong`, `camera` at N = 40 (all fail as described).
* **Only read, not tried:** camera and microphone at 40, `ray()`, the skins in detail, a phone, the learning page, everything about the box, its boards and its network. Nobody has a cube of this size yet.
* **To find what this list has missed or what has been added since:**

  ```shell
  git grep -nE '(^|[^.#0-9a-zA-Z])(9\.5|19|19\.5|20|21|57|76|400|8000|24000|96000)([^.0-9%a-zA-Z]|$)' -- 'static/*.js' server.py scripts tests ':!static/secp256k1.js' ':!static/python/'
  ```
