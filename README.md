# VoxelBox web app

Simulate animations for the [VoxelBox](https://codeberg.org/VoxelBox/voxelbox) (20 x 20 x 20 LEDs) in the browser and send them to the real box.

```shell
python3 server.py                          # opens http://127.0.0.1:8020
python3 server.py --box 192.168.1.50:5005  # another box
```

It needs Python 3.9 or newer and a browser with WebGL2, nothing to install. The server only listens on your own computer.

## Public page

Every push to `main` puts the page on https://busssard.github.io/voxelbox_webapp/ (`.github/workflows/pages.yml`), after the tests pass. Everything works there without installing anything, sending to the real box too, also on phones.

**Straight to the box.** "Send to the box" opens an encrypted WebSocket to `wss://voxelbox.coderdojo.red:5007` and sends 30 frames per second. Nothing is contacted before that press. If the connection breaks, the page tries again after 0.5, 1, 2, 4 and 8 seconds. On a slow network it leaves frames out instead of falling behind. When you stop, it sends one dark frame and closes the connection. `static/box.js` is the only file that knows this address.

**The second way.** If the box cannot be reached like that, the page looks for `server.py` on the visitor's own computer, which accepts only its own page and this public page, and explains how to start it. Chrome and Firefox ask the visitor for permission once. On Android the same line runs in Termux (not tested on a real phone yet). iPhones and iPads cannot do that. A page that comes from `server.py` itself always sends through it.

## What it does

* **Patterns** with live code: change the code, the preview and the box follow as you type.
* **Game of life**: Conway's Game of Life in three dimensions. Every LED is a cell with 26 neighbours, and what leaves on one side comes back in on the other. New cells are yellow and turn pink, violet and blue with age. A world starts with a random cloud, a cloud with mirrors, five gliders or only the first layer. Or you draw the first cells yourself, see [below](#draw-your-own-world). When it has died out, stands still or repeats itself, it fades out and the next one comes by itself, so it can run for hours. Space or a game key starts a new one at once. See [Rules of the Game of life](#rules-of-the-game-of-life).
* **Fireflies**: up to 600 lights wander through the box. Each one blinks once a second by itself, sees the others within its range and tries to blink when they do. After a while the whole swarm blinks together, or not: that depends on the sliders. **Coupling strength** is how hard they pull each other. **Range** is how far a firefly sees, in LEDs. **Time delay** is how long the light needs for each LED of the way, so far neighbours are seen later than near ones, and a long delay takes a swarm apart again. **Inertia** makes them slow to change their rhythm. **Diffusion** is how fast they wander: with a short range, a swarm that moves finds a common rhythm where one that sits still cannot. The line below the picture says how much they blink together. A dark firefly keeps a faint glow, so black always means empty. With very many fireflies and a long range the swarm gets slower instead of the picture. The model is a swarm of Kuramoto oscillators with inertia, see the head of `static/fireflies.js`.
* **3D models and scans**: STL, OBJ, PLY (meshes, point clouds, splats) and GLB, by button or by dropping the file on the page. Drag the yellow handle to turn the model in steps of 5 degrees. Colours from the file are used. GLB with Draco or Meshopt compression and USDZ are not supported.
* **Snake**: steer with the arrow keys, W A S D or the keys below the picture, always from the point of view of the snake. The four lights around its head have the colours of these keys: red is its left, green its right, blue its up, cyan its down. P pauses. Tick "Fly through walls to the opposite side" to play without walls, also during a game. The score appears in the cube itself as a solid number: on the back wall after a bite, and big in front after the game.
* **Pong** in 3D for two players on two computers or phones, for four, one on each side of the box, for two on one device, or against the computer. Arrow keys, W A S D or the keys below the picture move the paddle, held down. The further outside the ball hits it, the more it turns away. The ball starts slowly, with 8 LEDs per second, and gets faster evenly with time, by 0.5 every second up to 28. After a point it starts slowly again. It changes its colour whenever it touches the top or the bottom. First to 7. The green square on the walls is as deep in the box as the ball, its white spots are straight beside it. See [Pong against someone else](#pong-against-someone-else).
* **Rock belt**: fly through space and dodge what comes out of the depth. Arrow keys, W A S D or the keys below the picture move the ship, held down. Shift is the boost, Space fires the laser. It plays by itself until somebody presses an arrow key. See [below](#rock-belt).
* **Block dodge**: your body plays. The camera puts you into the cube as a small figure, red blocks fall from the top, and you step aside or punch them with your green hands. Without a camera it plays by itself. See [below](#block-dodge).
* **Sandbox**: pour sand, water, lava, seeds and more into a world of 20 x 20 x 20 cells and watch what they do to each other. See [Sandbox](#sandbox).
* **Text**: type a text of up to 60 characters and it appears in the box at once. **All at once** (the standard): the whole text stands still in front, in up to three rows and as large as possible, and gets smaller as it gets longer. About 15 letters fit. A longer text turns page by page over the front and the right side, and the page says so. A word with more than about 5 letters is cut, at a hyphen or a capital if it has one. **Around the box**: every side shows one word at a time, the front and the right side above, the back and the left side below, so that no text shines through behind another. If a word is too long for one side, the text runs like a news ticker. **Across the front**: runs from right to left. **Letter by letter**: from the back to the front. The letter size is automatic (as large as whole words can be seen) or set by hand from 7 to 20 LEDs, for "All at once" that is the largest size allowed. Up to 12 LEDs the letters are always capitals. In one colour or as a rainbow. Umlauts, accents and emoji work, languages written from right to left do not.
* **Clock**: hours and minutes of this device in the middle of the box. Every 10 seconds it turns by 90 degrees to the next side: front, right, back, left. In these 10 seconds the colour goes from green over yellow to red, so it also tells when the next turn comes.
* **Camera**: your face in the cube, live and in relief, like a mirror. Or your whole body as a small figure that moves like you, or everything that is near the camera, cut out by its distance. See [below](#camera).
* **Microphone**: speak, clap or play music, and the waveform runs through the cube from the front to the back. Also as a spectrum or as a tube. See [below](#microphone).
* **Draw**: draw with the finger, a pen or the mouse, and it lights up in the box at once. The drawing turns around its middle, becomes a round body on the potter's wheel, or you paint in space, layer by layer. See [below](#draw).
* **MIDI controllers**: play the games with keys, pads, knobs and faders, and use the page as an instrument: speed, brightness, colour and patterns by hand. See [Play with a MIDI controller](#play-with-a-midi-controller).
* **Live from a script**: write Python in the page and see it at once, see [Python in the page](#python-in-the-page). Any script on your computer that sends to `127.0.0.1:5005` is shown too, and wins over the window while it sends. Both are passed on when you press send.
* The page reloads by itself when its files change (not while it is sending).

## Add a preset

Every design goes into `static/patterns.js`: one entry with `id`, `name` and `code`. The code defines `voxel(x, y, z, t)` and returns `[red, green, blue]` from 0 to 1, or nothing for off. x runs left to right, y top to bottom, z front to back. `sandbox(materials, reactions, start)` returns the world of the Sandbox. `digits(text)` returns the LEDs of a filled number as a list of `[x, y]`, centred on the front, for up to four digits or ':'.

`letters(text, high, broad)` draws any text, `high` LEDs high (20 if left out). It returns `wide` (how many columns), `at(column, y, colour)` (the colour of one LED of it, or nothing, and emoji keep their own colours) and `signs` (a list of `{ from, wide }`, where each letter is). Instead of a colour, `at` also takes a function that gets the number of the letter and returns its colour. Up to 12 LEDs it uses the small capitals in `static/letters.js`, there `broad` is the width of a letter, 3 or 4 LEDs (2 stands for 3 LEDs, also for M, N, W and Q). Larger letters come from BabelSans Bold. A text is drawn once and kept, so it can be called in every frame.

`pages(text, most)` puts a whole text into rows on one side, as large as it fits but not higher than `most`. It returns a list, usually with one page: `{ high, rows, at(x, y, colour) }`. More pages only if the text would be too small to read.

Keys: `key(name)` is called for left, right, up and down, again and again while the key is held, `release(name)` when it is let go. Code that mentions `'space'` also gets the Space bar. `aim({ x, y })` gets positions from 0 to 1. All three are optional.

A MIDI controller works in every preset that has `key(name)`, without anything to add. Knobs and faders also send places: a preset that defines `aim({ x, y }, player)` gets them, from 0 left to 1 right and from 0 top to 1 bottom, one of the two may be missing.

A preset can have its own settings in `options`. The code reads for example `options.wrap` whenever it needs it, so a change works at once and nothing restarts. The page remembers it, and shows a setting only while the code uses it.

| `type` | What the page shows | Extra fields | Example |
|---|---|---|---|
| none | checkbox | | `{ id: 'wrap', label: 'Fly through walls to the opposite side', default: false }` |
| `'text'` | text field | `max` characters, `hint` in the empty field | `{ id: 'text', type: 'text', label: 'Your text', max: 60, hint: 'Write something', default: 'Hello' }` |
| `'choice'` | list to choose from | `choices`, pairs of value and name | `{ id: 'way', type: 'choice', label: 'Show it', choices: [['around', 'Around the box'], ['across', 'Across the front']], default: 'around' }` |
| `'slider'` | slider with its value | `min`, `max`, `step` (1 if left out), `unit`, `names` for special values | `{ id: 'size', type: 'slider', label: 'Letter size', min: 6, max: 20, unit: 'LEDs', names: { 6: 'automatic' }, default: 6 }` |

A checkbox with the id `rainbow` hides the colour picker while it is ticked. `thumb: { options, still: true }` changes the small picture on the tile: other options than the user's, and with `still` the first frame instead of the one after 1.3 seconds.

## Rules of the Game of life

The first numbers say with how many living neighbours a cell stays alive, the second with how many a new one is born. The flat original is 2,3/3. How long worlds live is measured in 200 random clouds each (the middle one, and the range of 8 out of 10), at 3 generations per second.

| Name | Rule | A cloud lives for | The first layer lives for | Why it is here |
|---|---|---|---|---|
| Sparks | 4,5/5 | 40 generations (29 to 50) | 20 (15 to 30) | Carter Bays, 1987 |
| Blocks | 5,6,7/6 | 24 generations (19 to 31) | 26 (20 to 34) | Carter Bays, 1987. Conway's glider, two layers thick, flies here too. Often leaves small blocks |
| Embers | 4,5,10/5 | 80 generations (56 to 114) | 26 (17 to 40) | Sparks, but crowded cells with 10 neighbours survive, so it lives twice as long |
| Coral | 2,5,6,7/6,9 | 93 generations (74 to 129) | 58 (34 to 99) | Blocks with two more numbers. Half of the worlds leave a shape that stands still |

Bays looked for rules that have a glider and do not grow forever ([Candidates for the Game of Life in Three Dimensions](https://wpmedia.wolfram.com/sites/13/2018/02/01-3-1.pdf), [later rules](https://content.wolfram.com/sites/13/2018/02/16-4-7.pdf)). The other two come from trying several hundred variations of his rules in this box and keep his gliders. In all four a glider of 10 cells moves by one LED along two axes every 4 generations, and is back where it started after 80.

**Only the first layer.** The world starts flat, at the front, and has to grow into the depth by itself. The box is closed like a donut, so it always grows to the back side in the same way, and both halves meet in the middle. A layer filled at random soon dies out, however full it is. Tried from 10 % to 100 % of the cells, and with the best of them, measured in 200 worlds each, Sparks lives for 15 generations, Blocks for 11, Embers for 23 and Coral for 34. That is 4 to 11 seconds. So the layer has stripes with a gap of 2 LEDs, 3 wide, for Blocks 2 wide, and one cell in ten is missing. They live longer with every rule, and the Blocks get through 17 of the 20 layers instead of 5. The holes matter: without them Sparks and Embers are gone after 2 generations, and with the Blocks half of the box lights up at the same time.

A world that is still busy after 600 generations also has to go. There are never more than 6 generations per second, whatever the speed slider says, so that nothing flashes more than 3 times per second. To try your own rule, change the numbers in `RULES` in the code.

### Draw your own world

Choose "My drawing" at "Start with". The drawing area is the one of [Draw](#draw), "Paint in space", with the same tools: brush, eraser, fill, two mirrors, undo and redo. It begins with the first layer, and the slider goes through the box from front to back, from top to bottom or from right to left. A frame in the box shows the layer in hand. You can also draw straight on the box in the picture.

* A tap or a stroke makes cells, and if it begins on a living cell it takes them away. While you draw nothing moves.
* "Let it live" starts the world, "Draw" goes back to the drawing, and so does the next stroke. After the end the same drawing starts again by itself.
* The brush is 2 LEDs wide at the start, because a cell needs neighbours. Measured with rings, hearts and other shapes in the first layer: with 1 LED most drawings are gone after 1 to 5 generations, except in Coral, with 2 LEDs they live for 5 to 22.
* The drawing stays in the browser's storage. It is not sent anywhere, except as light to the box.

The page tells the preset with `hear({ cells, frame, lives })`: the numbers of the living cells, x + 20 y + 400 z, the LEDs of the frame, and whether the world lives.

## Rock belt

The front of the cube is your window. Rocks, walls with a gap, tunnels that bend, a turning bar and a slow giant come towards you, always at full speed, 12 LEDs per second or 20 with the boost, and closer together with every wave. Every ring is 10 points, 5 LEDs of flight are 1. Three hits and the ship is lost, five rings repair one. After a hit nothing can touch you for 2 seconds. The three light blue pairs at the bottom are the shield.

**Boost.** Hold Shift, or the button Boost. Within a quarter of a second the ship flies at 20 LEDs per second instead of 12, and just as softly it gets slower again. The stars become long lines and the wings burn too. The way counts, so points come 1.7 times as fast, but you see everything only 0.85 seconds before it arrives instead of 1.4. A simulated player who reacts after 0.3 seconds got about 300 points per flight with and without the boost, only in 54 seconds instead of 91 (58 flights).

**Laser.** Space, or the button Laser, shoots straight ahead from the nose. The first rock in the way breaks, also if the beam passes one LED beside it. The slow giant only gets smaller. Rings let the beam through, walls, tunnels and the turning bar stop it. After every shot, also one that hits nothing, it loads for 5 seconds. The yellow green bar on the right side of the box shows how far it is, and blinks once per second when the laser is ready.

**How to read the depth.** Things are dark blue far away, then red, and orange in front of you. A beam from the nose shows where you are heading, up to the first thing in the way. 0.8 seconds before something arrives, its outline appears around the ship. The colours stay apart for colour blind people, and `tests/rocks.mjs` measures that.

**Always a way through**, at the normal speed and without the laser. The way depends only on a random number at the start, not on the boost. The test flies 2000 waves, looks at every place where the ship can be, and checks that whoever is safe when something comes into sight, and reacts within 0.25 seconds, can still get past it. It takes about 15 seconds. `node tests/rocks.mjs 36000` flies more. The boost is your own risk: whoever holds it can be too late for a gap. Whoever lets go of it within 0.25 seconds when something comes into sight still gets through in all but about 1 of 250 waves.

The code is `static/rocks.js`. A preset can also take positions instead of keys, from a knob for example: `aim({ x, y })` with values from 0 to 1. `view: { yaw, pitch, dist }` next to its `code` is the place of the camera.

## Skins

A skin is the look of the page and of the world behind the box. It is chosen below the logo, remembered, and part of the address: `?skin=matrix` can be shared. The address wins over the remembered choice, and only a choice is remembered.

| `?skin=` | Look | World behind the box |
|---|---|---|
| `eighties` | sunset, neon lines, the default (`app.css`) | wireframe landscape with a striped sun |
| `matrix` | green terminal | columns of signs fall all around the box |
| `win98` | grey windows on a teal desktop, a taskbar with a clock. Drawn by ourselves, it does not come from Microsoft | pipes that grow through the dark |
| `circuit` | a white circuit board: black print, gold pads, a chip for whatever is chosen | the board that drives the box. The box is its only lamp, so every part throws a shadow. 20 chips, 20 lines and 400 pads, as in the real one |

**Add one:** a line in `static/skins.js` and a file `static/skins/<id>.css`.

```js
night: { name: 'Night' },
```
```css
:root[data-skin=night] {
  --hall: #000; --panel: #111; --text: #eee; /* and so on, all of them are at the top of app.css */
  .quiet { border-radius: 20px; } /* everything else goes in here too */
}
```

The variables alone already make a complete skin, also for panels that are added later. The file is loaded only when the skin is chosen. Fonts go to `static/fonts` with their licence, never from another site.

A world of its own is optional: `night: { name: 'Night', world: './skins/night.js' }`. It is a module like `landscape.js` that exports

* `LINES`, the colours of the strands, rods and trusses of the box,
* `createWorld(gl, program, line, buffer)`, which returns a function that draws the background of one picture. It gets the camera, the mean colour of the LEDs (`room`) and a time that stands still for people who want less motion (`moved`),
* `dress()` if it needs something extra on the page, like the clock. It returns a function that takes it away again.

**Rules for every skin**

* The LEDs are drawn after the world by `view.js` and are the same in every skin. Nothing in a skin changes what is sent. The world stays darker than the LEDs.
* The picture stays dark, also in a light skin: set light text colours on `.stage` again.
* Text has a contrast of at least 4.5 to 1, the focus of the keyboard can be seen, and nothing flashes.
* The four coloured keys of Snake keep their colours, they explain the lights around its head. The handle of the 3D model stays yellow, the text calls it that.

## Block dodge

Press Start, allow the camera and step back until it sees you, 2 to 3 metres are good. Hold both hands above your head for a second and the game begins, and so does the next one, so nobody has to walk to the computer in between. Start, Space and the arrow keys work too.

* **Step to the side** and the figure does it too. About 1.5 m bring it from one end to the other, less if you stand close to the camera. How near you are to the camera makes no difference: from the front one can hardly see how deep a block is, so the blocks are deeper than an arm is long.
* **Punch** a block with a green hand and it breaks, that is 5 points. The hand has to move, with at least 1 metre per second, and is whiter while it is quick enough. Hands that are held still above the head are no roof.
* **Three lives**, the three hearts at the top. A block that hits head, body or legs costs one, then nothing can hit you for 2 seconds and the figure pulses. Arms cannot be hit. A second is 1 point.
* A red line on the floor shows where a block comes down, half a second before it appears at the top. The blocks fall with 5 LEDs per second at first and never faster than 9.5.
* If you leave the picture, the game waits for 15 seconds.

**Always a way out.** Before the game drops a block, it works out from which places one can still get past everything in the air. If the block would close the last way of anybody who has one now, with half an LED to spare, it drops another one or none. It counts with 0.6 seconds until the first step and 6 LEDs per second, which is 0.6 metres per second in the room. `tests/pose.mjs` measures the same again with the real figure and finer steps, in 12 minutes of play at all levels, and lets a player who only steps aside go on for two minutes. `node tests/pose.mjs 60` plays longer.

**The delay** from a picture of the camera to the picture at the box is about 100 ms on a laptop (Core i7-12700H) and 160 ms with only two of its slow cores, as a stand-in for a weaker device. The camera itself adds some time, which was not measured.

Red and green are hard to tell apart for about one man in twelve. So the hands are also much lighter than the blocks, and round, and the test measures the colours as colour blind people see them. No part of the picture that is large enough to be a danger flashes more than three times per second, also in the test. The code is `static/dodge.js`. The page gives the preset the figure with `hear({ figure, glide })`.

## Python in the page

The tile "Live from a script" has a code window with Python, made for people from 13 on. The page [Code the cube](https://busssard.github.io/voxelbox_webapp/learn.html) (`static/learn.html`) teaches it step by step, from one lamp to snow. It is linked in the tile and can be printed.

* The program defines `voxel(x, y, z, t)` and returns three numbers from 0 to 255, or nothing for off. `frame(t)` is optional and runs once before each picture. `distance(x, y, z, a, b, c)`, `rainbow(h, light)`, everything from `math`, and `random` and `randint` are already there.
* **Mistakes** are explained in plain words, and the line is marked. The last version that worked keeps running. A program that never ends is stopped after 3 seconds, one that needs more than 100 MB of memory gets an error, and one that is too slow for the box (100 ms per picture) is told so.
* **Nothing gets lost.** Before an example replaces a program of your own, it goes on the list "My own programs" in the browser's storage.
* **Keys:** Tab and Shift+Tab move lines, Ctrl+Z also takes back a loaded example. Escape and then Tab leaves the window.
* **"Save as a file"** gives a program for normal Python 3 that sends to `server.py`, or with `python3 my_visual.py voxelbox.coderdojo.red` straight to the box.
* `./?example=sea` opens the app with this example.

Inside runs [MicroPython](https://micropython.org) in the engine's worker (`static/python.js`). It is loaded only when the tile is used: 560 KB, about 230 KB compressed. There is one for all programs, because two at the same time crashed the browser tab. An empty program takes about 7 ms per picture on a laptop, the examples 8 to 35 ms.

**Add an example:** one entry in `static/examples.js` with `id`, `name`, `code`, and `answer` for the task on the learning page. It is then in the list of the app and in the test, which runs it in the page's Python and in normal Python and compares every LED. For the learning page, copy a section in `static/learn.html`, put the `id` into `data-code`, `data-answer` and the link, and add a picture to `static/learn/`. The code on that page always comes from `static/examples.js`, the test fails if an example is missing there.

## Camera

Press "Start camera". There are three ways to use it. For the face and for everything near, a second picture next to the camera picture shows the depth: near is pink, far is cyan. With "Paint: Depth in colours" the cube gets these colours too.

* **My face**: look into the camera. The page follows the largest face and builds a relief from it: the nose comes forward, and when you turn, tilt or nod, the head in the cube does the same, mirrored. Eyes, brows and mouth are drawn larger and with more contrast than they are, uneven light on the face is evened out, and hair and outline come from the picture. Skin keeps its own colour and brightness: only the exposure of the room is corrected, measured on the whole picture. Very dark skin is shown a little lighter, or its LEDs would look like switched off. Without a face the cube fades to dark.
* **My body**: step back until the camera sees you. A small person stands in the cube and does what you do, mirrored, also when you turn, crouch or walk to the side. It has the same average proportions for everybody: only the directions of your limbs are used, not your shape or your clothes. Legs that the camera does not see, under a desk for example, stand straight, and a hand outside of the picture is where its arm points to. It follows one person.
* **Everything near**: people, hands and things, whatever is near stands in front, what is farther away lies deeper, and beyond a limit it is dark. "Depth of the room" moves this limit. The picture slowly follows what is near, so that it fills the cube.
* **Turn left or right** and **Tilt around z** set the side of the box the face looks to: 90 degrees is the right side, -90 the left, 180 the back. Z runs from front to back. Both work while the camera runs, for all three ways to use it.

**Pictures stay on the device.** They go from the camera to a worker of the same page and are gone after that. Nothing is saved, nobody is recognised or compared, and only the colours of the 8000 LEDs go to the cube, when you press send. No other website is asked while it runs, except that a local page without its own copy of the files takes them from the public page.

| | My face | My body | Everything near |
|---|---|---|---|
| Finds | 478 points in 3D (MediaPipe Face Landmarker) and the hair (Selfie Segmenter) | 33 points in 3D (MediaPipe Pose Landmarker, lite) | how near each pixel is (Depth Anything V2 Small, with ONNX Runtime) |
| Loads at the first start | 7 MB, later from the browser's storage | 8 MB, or 5 MB after the face | 25 MB, or 33 MB if the graphics chip has no half precision |
| Runs on | processor | processor | graphics chip through WebGPU, else processor |
| Files | `static/face-worker.js`, `static/face.js` | `static/pose-worker.js`, `static/pose.js` | `static/near-worker.js`, `static/near.js` |
| Time per picture | 17 ms for the points, 5 ms to cut out the head, 9 ms for the hair (every second picture), 1 ms for the relief: 30 per second | 18 ms for the points, below 1 ms for the figure: 30 per second | 37 ms for the depth, 6 ms to cut, 5 ms for the relief: 21 per second. Without WebGPU 240 ms for the depth: 4 per second |

Measured in Chromium on a laptop (Core i7-12700H with its Intel graphics, camera at 640 x 480). With all processor cores busy with other work it was 15 and 9 per second. Type `cameraTimes` in the browser's console to see the numbers of your own device. The depth model gets a picture of 196 x 196 pixels: 97 % of the cells of a drawn person came out right (95 % with 140 pixels in 30 ms, all with 252 pixels in 52 ms or more). The depth of a still person with camera noise stayed within 0.8 LEDs over 8 seconds, averaged over the cells. The face and everything near give a colour and a depth for each of the 20 x 20 LEDs of the front, `static/relief.js` shows them and glides between two pictures. The body gives 17 joints.

**Which model for the body.** There is a small one (lite) and a larger one (full, 3 MB more to load, 27 ms instead of 18 ms per picture). On a drawn person whose joints are known, both were less than one LED off, also in a dark room, 3.4 m away or at a desk. On five NASA pictures, compared with the largest model, full was better where people stood close together or hid their hands, and lite did not find a person who was only half in the picture. The page uses lite, because slower devices need longer for each picture (31 ms with lite and 49 ms with full on two slow cores of the laptop), and a late figure is worse than a slightly wrong one.

**What does not work**: the figure follows one person, and with several people close together it can mix them up. A face has to be near, at least about an eighth of the width of the picture (1 m in front of the test camera). Turned by 70 degrees or nodding by 45 it is lost. The depth is only nearer and farther, not centimetres, and flat pictures of things can fool it. A tab in the background gets no camera pictures, so the cube goes dark there. Tested with drawn scenes in Chromium, the face also once with a real camera, the body only with a drawn person and with pictures. Not tested in Firefox or Safari and not measured on a phone.

The files are not in the repo. The workflow downloads them in fixed versions, checks their SHA-256 and publishes them with the page. The local page takes them from there too, or from its own copy after `node scripts/get-camera-files.mjs`. The list is `static/camera-files.js`. MediaPipe stays at version 0.10.35, because from 1.0.0 on it reports its use to Google.

## Microphone

Press "Start microphone". The newest sound is at the front and runs to the back, 8 layers per second, so the depth is time and the box shows the last 2.5 seconds. In silence the picture is flat and calm.

| Show it as | What you see |
|---|---|
| **Waveform** (the standard) | the line of the sound, 20 columns wide. A held note stands still and makes ridges that run straight back |
| **Spectrum** | low tones on the left, high ones on the right, as bars in front and a landscape behind them. The 20 columns are 100 Hz to 8 kHz in thirds of an octave, the steps sound engineers use |
| **Tube** | the louder, the wider. It looks the same from all sides, and from the side it is the waveform of a sound editor |

**Colours** follow the loudness (cyan, violet, pink), the pitch (low is red, high is violet), or are one colour.

**Loud and quiet rooms** look alike without touching anything. What is there all the time, like a fan, becomes flat: after a few seconds if it runs when the microphone starts, after half a minute if it begins later. The loudest sound of the last seconds fills the height. "Sensitivity" is only for special cases.

**Sound stays on the device.** It goes from the microphone to a worker of the same page and is gone after that. Nothing is saved or understood, and only the colours of the 8000 LEDs go to the cube, when you press send. Choosing another preset switches the microphone off. The page asks the browser for the plain sound, without the filters for phone calls, because they swallow music and claps.

**Not a measuring device.** The line is 1 to 3 waves wide, whatever the pitch, or high notes would be nothing but noise on 20 LEDs. So the shape is true and the number of waves is not the pitch.

**No flashes.** A height that has risen stays for 0.35 seconds before it sinks, and the pictures glide to the back. `tests/mic.mjs` plays speech, claps, applause, music and hard beats up to 14 times per second in all nine combinations and looks from three sides: at most 15 % of the picture flashes more than 3 times per second, 25 % would be too much (WCAG 2.3.1).

**Delay.** From the browser's audio thread to the picture on the page it took 5 to 44 ms (Chromium on a laptop, two runs with 21 sounds each, 17 and 33 ms in the middle). The microphone itself comes on top, this browser says 10 ms for it, and then the way to the box. A picture takes 0.5 ms to work out.

The sound goes from `static/mic-worklet.js` in the audio thread straight to the engine, so a busy page cannot hold it up. `static/sound.js` does all the work and knows nothing of browsers. `node tests/mic.mjs <folder>` writes the test sounds as WAV files, for a browser with a fake microphone. Tested with those in Chromium. Not tested: a real microphone, a real phone, Safari, and in Firefox only the buttons and texts.

The idea of a landscape of pitches that runs away comes from the waterfall of [Audizr](https://alternativeto.net/software/audizr/), a spectrum analyser for Android and Windows, and from `examples/audio_waterfall.py` by Alexander Becker in the VoxelBox repo (branch `feature/audio-waterfall`, MIT). No code of either is in here.

## Play with a MIDI controller

Open "MIDI controller" in the sidebar and press "Connect a MIDI device". The browser asks once, the page remembers it and connects by itself next time. Devices can be plugged in and out at any time. The line below the name of the device shows what you just moved and what it does.

| Browser | MIDI |
|---|---|
| Chrome, Edge, Opera on a computer | yes |
| Chrome, Samsung Internet on Android | should work with a USB adapter, not tested on a phone yet |
| Firefox on a computer | yes, but Firefox wants a small add-on for each page, which it offers itself. Without a device plugged in it says no by itself |
| Firefox on Android | no |
| Safari, and every browser on iPhone and iPad | no |

**Korg nanoKONTROL2**, the one the people of the VoxelBox use. It has to be in its CC mode: hold SET MARKER and CYCLE while you plug it in, it remembers that.

| Control | What it does |
|---|---|
| Marker ◀, Stop, Play, Record | player 1 up, left, down, right. They lie like the arrow keys of a computer |
| Knob 1, fader 1 | position of player 1, left and right, up and down: the paddle in Pong, the ship in Rock belt |
| Forward, Rewind | boost and laser in Rock belt |
| M 7, R 6, R 7, R 8 | player 2 up, left, down, right |
| Knob 8, fader 8 | position of player 2 |
| Cycle | pause |
| Fader 2, 3, 4 | speed (not in the games, they have their own), brightness, colour |
| Fader 5, 6 | size and turns per minute of a 3D model |
| Knob 5, 6, 7 | turn, tilt, roll a 3D model, in steps of 5 degrees |
| Track ◀ ▶ | the pattern before, the next one |
| S 1 to 8, then M 1 to 6, then R 1 to 5, then Marker set and Marker ▶ | the patterns in the order of the page |

**Every other device**

| Control | What it does |
|---|---|
| Keys C, D, E and the black ones between them | left, down, right and up. Below middle C for player 1, from middle C on for player 2 |
| Key G | pause |
| Keys A and B | laser and boost in Rock belt |
| Pads 36 to 51 on channel 10, four in a row from the bottom left | the first three of the bottom row are left, down, right, the fourth is pause. In the row above the second one is up, the third and fourth are laser and boost in Rock belt. The two rows above that are the same for player 2 |
| Knobs with the control numbers 1 to 8, 21 to 28 or 70 to 77, as on many small devices | position left and right, position up and down, speed, brightness, colour, size, and the position of player 2 |
| Pitch wheel | position up and down |
| Program 1, 2, 3 | the patterns in the order of the page |

**Assign a control.** Choose in the list what it should do, then move a knob or press a key. In brackets the list shows which controls do it already. "Switch a control off" is at the end of the list. This is saved in the browser for this device, "Back to the default layout" undoes all of it.

**Two players.** With one device each player has one half of it. As soon as a second one is used, the first belongs to player 1 and the second to player 2. The list next to the name of the device changes that. Whoever plays alone can use both halves.

**Good to know**

* A fader that stands somewhere else than the setting on the page does not jump there, it glides there in a third of a second. The paddles of Pong go straight to their place, one and a half times as fast as with keys.
* Tested in Chromium with a simulated device. A real nanoKONTROL2 was found and opened there, but nobody has moved its controls yet. Not tested in Firefox.
* However many messages arrive, everything changes at most once per picture.
* Knobs that turn without an end and send steps instead of places do not work, and the fine half of 14 bit controls is ignored. The page sends nothing to the device, so its lights stay as they are.
* While two people play Pong the buttons for patterns do nothing, so nobody ends the game by accident.
* Where the numbers come from: Korg's manuals do not list the factory numbers. The ones here are the same in two independent programs, [NanoKontrol2 for SuperCollider](https://github.com/davidgranstrom/NanoKontrol2) and [Overtone](https://github.com/overtone/overtone/blob/master/src/overtone/device/midi/nanoKONTROL2.clj), and faders, knobs, S, M and R are the same in `util/KorgKontrol2.py` of the VoxelBox repo. That one has 113 to 118 for the transport buttons, those work too.

`static/midi.js` knows about MIDI, it is loaded when somebody opens the panel or has connected a device before. The games know nothing of it: everything goes through `input(player, what, down)` in `static/app.js`.

## Draw

The idea comes from [voxelbox-draw](https://frauzufall.github.io/voxelbox-draw/), where a drawing turns in the box. This is our own code.

* **Turning**: the flat drawing, 1 to 10 LEDs thick, or blown up like a balloon, thickest in the middle. Closed outlines are filled then. While you draw it faces the front, and 1.2 seconds later it turns on.
* **Potter's wheel**: one side of the drawing is spun around the middle, so one stroke makes a vase. A band of light runs around it, or nobody would see it turn. Both ways share one drawing.
* **Paint in space** is a painting of its own. You paint on a sheet of glass inside the box: a thin frame shows where it is, the other layers are darker meanwhile. The slider or the mouse wheel moves it, and it stands in front, lies flat or stands sideways. In the drawing area the layers behind it shine through like on tracing paper, the one in front of it shows as rings. You can also paint straight on the glass in the picture of the box, beside it you turn the view, with two fingers too. The brush goes through 1 to 10 layers, and the mirror works in depth as well. 3 seconds after the last stroke the frame goes out and the painting turns, or stands still at 0 turns. If its corners would leave the box, it gets a little smaller while it turns.
* **Lines to LEDs**: the brush is put down on whole LEDs, 1, 2 or 4 wide, without doubled corners, so that a line is equally thick everywhere. A line that trembles between two rows stays in one. Compared with three other ways (soft edges, half covered, centre near the line) this had no dim dots and no gaps.
* **Fill** closes gaps of one or two LEDs in an outline by itself, and says so if a shape is open.
* **Show again how it was drawn** repeats the strokes in a loop.
* **Links** hold the drawing itself, after the `#`, so it reaches no server. A normal drawing takes 100 to 300 characters, the example tree in space about 490. If the strokes do not fit into 1500, the link holds the finished picture. A link that is not exactly what the page would write is refused.
* The last drawing and the shelf stay in the browser's storage. Ctrl+Z and Ctrl+Y undo and redo, also after "Clear" and after opening another drawing.

`static/draw.js` turns strokes into LEDs and links, `static/draw-body.js` makes the bodies in the worker, `static/draw-bar.js` is the drawing area. The [Game of life](#draw-your-own-world) uses it too.

## Players, queue and leaderboard

The corner of the picture shows how many people are waiting for the real box in total, whatever program they use. The tiny line below it counts how many of all senders use this page; the pages tell each other over the relays, so it is as good as they are. The box says this only on port 5006, which a web page cannot open, so `scripts/messenger.mjs` reads it there and passes it on, signed, to every visitor. It has to run on one computer, best on one that is always on: `node scripts/messenger.mjs --new-key` once, put the key it shows into `MESSENGER` in `static/online.js`, then `node scripts/messenger.mjs`. It passes on no addresses, only when each place in the queue appeared; from that a page finds its own place, and notices when it is gone. Without a messenger the number comes from any page that is open with `server.py`, and without that the corner says that there is no news. Below the settings are the players and the leaderboards of Snake, Rock belt and Block dodge. There is no server of our own behind it: the page uses several public [Nostr](https://github.com/nostr-protocol/nips) relays at the same time, which are free servers run by other people. If one fails, the others are enough.

* **Always on.** The page connects when it opens, so the relays see the visitor's IP address and the address of this page. "Switch this off" below the settings ends that, and the choice is remembered.
* **Public:** the name and the best score of each board, sent by themselves after a game, and while playing or sending a sign of life every 20 seconds: whether one of these games is played, since when the page sends to the box, and how long the real queue is, if the box told. Relays keep scores, perhaps for years, and nobody can promise that they delete them. Signs of life are only passed on, whoever is silent for 45 seconds is no longer shown.
* **Identity:** a random key in the browser's storage. Whoever clears it starts as a new player.
* **Four boards**: Snake with and without walls, Rock belt and Block dodge. A game of Snake counts as without walls if the option was on at any moment. Games with changed code do not count.
* **Scores can be faked.** They come from the visitor's browser, and anyone can send a number of their choice. The page only checks that an entry is signed, has a possible score (1 to 2665 in Snake, then the box is full, and 1 to 9999 in Rock belt and Block dodge), a sensible date and a clean name. It is a board among friends, not proof.
* **The queue** is the real one if `server.py` runs on your computer and the box answers, see below. Everybody else, for example on a phone, sees the number that another visitor's page passes on, if one said it within the last 75 seconds. Every open page that knows the number passes it on. Without it the corner says how many are "sending from this page". It cannot be checked, so only whole numbers from 0 to 200 count. If nobody tells, the page counts everyone who sends to the box from this page, whatever pattern they send, in the order they started. People who send in another way are missing then, so that number is only a guide.
* Relays return the newest entries, not the best. Each is asked for the last 250 per board, so with many more players old good scores can drop out.

The relays are the list `RELAYS` at the top of `static/online.js`. They have to accept event kinds 38512 (scores) and 27078 (signs of life, and finding people for Pong) without login. 38512 is a free number of our own, not in the [registry of kinds](https://github.com/nostr-protocol/registry-of-kinds) in December 2026. Changing the constant `SCORE` starts an empty board.

`static/online.js` is the only file that knows about relays, `static/board.js` is the panel. Another service only has to offer the same `connect()`.

A game takes part by calling `score(points, over)`: `score(0)` at the start, `score(points)` when it changes, `score(points, true)` at the end. A preset gets its own board with one line in `BOARDS` in `static/online.js`, and its names in the first lines of `static/board.js`.

## What the box says

The box tells its queue on TCP port 5006 (`--status-port` changes the number). A browser cannot open such a connection, so `server.py` asks and puts the answer into the replies the page gets anyway.

* While you send, the status line says whether the box is playing your picture or which number you are, and for how many seconds. The corner of the picture shows the real queue, on your own computer also before you send.
* `server.py` asks `QUEUE` every second while you send and every 2 seconds while a page is open, and `STATUS` every 30 seconds for layers that are not connected. It says nothing else to the box, and hangs up when nobody sends and no page is open.
* The box knows people by their address. In mobile networks pictures and questions can come from two different addresses, then the box does not find you in its list although your picture arrives.
* The page gets the length of the queue, your own place, seconds and dark layers, never the addresses of other people.
* Without an answer the page works as before and says that the box does not tell. The next tries come after 2, 4, 8, 16 and then every 30 seconds. Nothing on this port can hold up the pictures, it has its own thread.

The answers look like this. `understand()` in `server.py` is the only place that knows them:

```
you are 178.197.184.112, not sending          sharing: on
1 151.218.210.103 active, 14 s left           transition: fade 1000
2 127.0.0.1 waiting, 14 s until its turn      planes missing: none
OK                                            OK
```

## Two players on one device

"Two players on this device" splits the picture: each player sees the box from behind the own paddle, orange left and blue right. Orange plays with W A S D, blue with the arrow keys, both at the same time. On a phone or tablet each player drags a finger on the own half. In portrait format the halves lie above each other and the upper one is turned, so two people can sit opposite each other with the device in between. Nothing goes over a network. The game can be sent to the box like every other preset, the figures there turn to the front and to the back.

All controls go through one function, `input(player, what, down)` in `static/app.js`: directions that are pressed and let go, or a position from 0 to 1. Other devices can use it too. A finger, a mouse or any other position moves the paddle at up to 24 LEDs per second, keys at 16.

## Pong for four

One player on each side of the box: orange in front, pink on the right, blue at the back, green on the left. At the real box, stand where your paddle is. Everybody has three lives and loses one when the ball leaves on the own side. A side without lives becomes a wall, the last one wins. If a round takes longer, a second ball joins after 8 seconds and a third one after 18. The lights on the upper edge are the lives. After a lost life the box shows how many are left, in the colour of that side and turned to each side in turn. The number 1 in the colour of the winner ends the game. Each paddle has its own pattern too, for those who cannot tell the colours apart.

"Look for a game of four" gathers people, everybody sees "3 of 4 found". "My side of the box" is a wish, the first one gets it. After 20 seconds "Start now" appears, the computer plays the empty sides then. It also plays for somebody who has hidden the page, is silent for a second or has left. If the player who calculates the game leaves, it is over. Only one of the four can send to the box.

Everybody begins as the host of a group of one and invites others over the relays, with the same sealed messages as for two. If two hosts meet, the group with more people goes on, with equal numbers the one with the smaller key, and the other one dissolves into it. The host has a direct connection to each guest, so the three others learn the IP address of the host and the host learns theirs, but the guests not of each other. Somebody who cannot be reached directly does not hold up the others. `static/group.js` is the gathering without any network, `static/four.js` the connections, the sides and who sends.

## Pong against someone else

"Look for an opponent" is the only press. Whoever waits is paired with somebody else who waits, both see 3, 2, 1, and the game begins. Each player sees the box from behind the own paddle, orange in front, blue at the back.

**How two people find each other.** Everybody who looks says so on the relays every 8 seconds, with a new key for every search. The one with the smaller key invites, the other one says yes or no, and from then on both refuse everybody else. The one who invited confirms with an offer of a direct connection, the other one answers. When the connection is open, both say the number of the game to each other, and only then it starts. If a step takes too long (6 to 10 seconds), both go on looking.

**The game** runs over a direct connection (WebRTC). The one who invited is the host and calculates everything, the other one sends only the paddle, 30 times per second. The guest sees the ball as far ahead as the own paddle needs to get to the host and back, so the delay does not cost the guest the ball. Everything from the other side is checked for type and range, and only 60 messages per second are read.

**What others can see**

* Relays: that somebody looks for an opponent, and that two one time keys exchange about five short messages. The messages are sealed for the two players (ECDH on secp256k1, then AES-GCM), so the network addresses in them cannot be read by others. The keys do not lead to the name on the leaderboard.
* The opponent can learn your IP address, and you theirs. The page says so next to the button.
* Two STUN servers, `stun.cloudflare.com:3478` and `stun.l.google.com:19302`, tell the browser its own public address. They see that address and nothing of the game. They are the list `STUN` in `static/peer.js`.

**On the box.** A game against the computer can be sent like every other preset. If nobody plays yet, "Send to the box" begins one, so the box never shows the computer against itself or the search. Of two players only one can send, because the box alternates between senders: the host decides, the button of the other one is off until the first one stops. Whoever sends a game against the computer while looking goes on sending when an opponent is found, now with the real game. If both were sending, the host goes on and the other page stops. After a game between two people sending goes on too, 5 seconds later with a new game against the computer, until the player stops it or the time is over. The score stands in the box as solid figures, four LEDs deep, for 3 seconds after every point: first readable from the front, then from the back. The final score turns to all four sides. A page that does not send always shows the figures the right way round for its own player.

**What does not work**

* There is no relay server (TURN) for the game itself. Two players behind strict networks, often mobile ones or company networks, cannot connect. The page says so after 15 seconds. Another network usually helps.
* Browsers hide local addresses behind names that only work inside one network. In a guest WLAN that keeps its visitors apart, two players next to each other may not connect.
* The page has to stay in front. If it is hidden, the game waits 20 seconds and then ends. Two tabs of one window can therefore not play against each other, two windows can.
* The host could cheat, because it calculates the game. Pong has no leaderboard.
* Changes to the Pong code count only against the computer. Two players always use the original, so that both have the same rules.

`static/pair.js` is the pairing without any network, `static/peer.js` the direct connection and the check of its messages, `static/pong.js` the bar below the picture. A preset talks to the other player with `tell(data)` and `hear(data)`.

## Sandbox

**Pouring.** Choose a material and hold the mouse or a finger on the box. What falls comes down from the top onto the place you point at, on the floor or on whatever lies there. Fire, steam and smoke start right at that place, because they rise. The coloured patch on top and the white light below show where it goes. As long as you hold still, the place stays the same, also when the pile grows. To turn the view, drag beside the box, or use two fingers. The box itself shows the same picture.

* By keys: arrow keys or W A S D move the place, Space pours, P pauses. "Keys" shows them on the screen.
* Three brush sizes, an eraser, and up to four taps that go on pouring when you let go. Press on a tap again to close it.
* "Shake" throws up everything loose, "Turn over" turns the world like an hourglass, "Pause" and "One step" let you look closely. While it is paused you can still pour.
* On a phone, "Tilt the device" lets everything flow to where the phone leans. How you hold it when you press the button counts as upright. Tested only with simulated sensors.
* Three worlds to start with: a volcano in the sea, a rainy garden, and an hourglass that turns itself over. The world stays while you look at another pattern, until the page is closed.
* Twelve materials are there from the beginning, nine more come out when others meet. Press a question mark for a hint.

**Add your own material.** Choose the Sandbox, open "Edit the code", and write one line into the first list:

```js
honey: { name: 'Honey', is: 'liquid', weight: 14, slow: 0.9, tint: [1, 0.6, 0] },
```

It appears in the palette while you type, and the world goes on. Then say in the second list what happens when it touches something else: the two materials, what each of them becomes, how fast (up to 100), and, if you like, what else comes out.

```js
['honey', 'water', 'nothing', 'water', 10],         // honey dissolves in water
[hot, 'honey', 'same', 'sand', 5, 'smoke'],         // heat turns it into sugar
```

`same` stays what it is, `nothing` is an empty cell, `edge` are the walls of the box, and `hot` stands for fire, embers, lava and bang together. The words you can use for a material (weight, slow, lasts, becomes, glow, clear, drinks, pushes, tip) are explained above the lists. To keep a material for everybody, change `static/patterns.js`. The starting worlds are in `static/worlds.js`.

**How it works.** 30 times per second every cell has its turn, layer by layer from below, in a new random order each time, so nothing drifts to one side. Cells only change places, or change in one of the ways in the list, so nothing gets lost by accident. Surfaces are bright and the inside of a pile is dim, so that a full box can still be looked into. `static/sandbox.js` is the world and knows nothing about the page. All that people do reaches it as plain messages with the name of a hand, so two people could pour into the same world later. `static/sandbox-bar.js` is the palette and the pointing.

**Inspiration:** [Sandboxels](https://github.com/R74nCom/sandboxels) by R74n, a falling sand game in two dimensions with hundreds of elements. No code, texts, data or pictures were taken from it, everything here is written from scratch.

## Good to know

* **A minute for everybody.** The box changes to the next person about every 30 seconds, but whoever goes on sending joins its queue again and again. So the page makes room by itself: after a minute on the box, counted only while somebody else waits, it stops sending and says why. Alone you may stay as long as "Stop after" allows. The page knows the queue as described below. Without news from the box it only knows the others who send from this page, and shares the time among them, which is a guess.
* A big halo around the picture means that the box shows you right now, a thin frame that you wait in the queue, a cyan frame that you send but the box does not say more. When a turn begins or ends, or the box throws you out of its queue, a big sign says so; then the page makes a new connection up to three times and stops after about 17 seconds. The page knows all this from port 5006 through `server.py` (the public page asks it too if it runs on the same device: once after a press on "Show my place with server.py", from then on by itself, also after `server.py` was started again), or from the WebSocket if the box sends the answer to `QUEUE` there as text. As soon as port 5006 is a WebSocket, the public and the local page read it themselves.
* One frame has 24000 bytes, as one binary WebSocket message on port 5007 (anything else ends the connection with code 1003) or as one UDP packet on port 5005, byte offset `(x + y*20 + z*400)*3`. 30 frames per second use about 44 MB per minute.
* The box sorts senders by IP address. Two programs on one computer alternate and the picture flickers, so the app refuses to start then (checked on Linux, only for programs with a connected socket).
* When several people send, the box gives each a turn of about 30 seconds and fades to the next one within a second (seen on its status port on 28 December 2026). Keep sending while you wait: in the public code of the box, whoever is silent for 100 ms loses the place.
* Colours are corrected with gamma 2.2, because the firmware passes values on unchanged. The preview shows the corrected result.
* The box does not answer to pictures. The app knows that packets left your computer, and from the status port whose turn it is, but not that every picture was shown.

## Tests

```shell
node tests/test.mjs    # patterns, Snake, Game of life, text, 3D files
node tests/python.mjs  # every Python example against normal Python, error messages, learning page
node tests/camera.mjs  # from a face or a depth map to the LEDs
node tests/pose.mjs    # from a body to the figure in the box, and Block dodge: hits, punches, always a way out, no flicker, colours
node tests/mic.mjs     # from sounds to LEDs: pitches, shapes, silence, loud rooms, no flashes
node tests/draw.mjs    # strokes to LEDs, the bodies they become, undo, links
node tests/send.mjs    # sending straight to the box, with a fake box that has the rules of the real one
node tests/fireflies.mjs # Fireflies: every step as in the Python program it comes from, who sees whom, the delay, the walk, colours, time per picture
node tests/rocks.mjs   # Rock belt: always a way through, hits, rings, boost, laser, no flicker, colours
node tests/online.mjs  # players, queue and leaderboard, with relays on this computer only
python3 -B tests/test_status.py  # what the box says, and 30 pictures per second whatever happens on that port, with a fake box
node tests/skins.mjs   # every skin has its files, the address wins, the main colours can be read
node tests/midi.mjs    # MIDI messages, layouts, assigning, places and players, without a device
node tests/pong.mjs    # rules of Pong, pairing and refused messages, with relays on this computer only
node tests/sandbox.mjs # Sandbox: amounts, piles, levels, every reaction, light and time per step
```

## Sources

Sample models: heart, rocket and Fairydust from the VoxelBox repo, MIT (`static/samples/LICENSE`). The phoenix is not from there and not under that licence; it was made smaller for this page, from 800,000 to 25,014 triangles. Logo: drawn as outlines from the font Game Of Squids by Darrell Flood, "100% free for all use". The font file is not included. Text, also in the box: BabelSans by Manfred Klein (2003), free for private and charity use, with a donation to Doctors Without Borders asked for in case of profit ([his terms](https://scancode-licensedb.aboutcode.org/manfred-klein-fonts-tos.html)). Signatures: [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1) 3.3.0, unchanged, MIT (`static/secp256k1-LICENSE.txt`). Python: [MicroPython](https://github.com/micropython/micropython) 1.29.0-6 (npm package `@micropython/micropython-webassembly-pyscript`), unchanged, MIT (`static/python/LICENSE`). Camera: [MediaPipe](https://github.com/google-ai-edge/mediapipe) 0.10.35 with its models Face Landmarker, Selfie Segmenter and Pose Landmarker lite (all float16, version 1), unchanged, Apache 2.0 (`camera/mediapipe-LICENSE.txt` on the page), and its canonical face model in `tests/face.json`. [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) in 4 bits, unchanged, Apache 2.0, and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1, unchanged, MIT (`camera/onnxruntime-LICENSE.txt` on the page). Test vectors: [BIP-340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki).

Fonts of the skins, packed as WOFF2, licences beside them in `static/fonts`: [VT323](https://github.com/phoikoi/VT323) by Peter Hull (SIL Open Font License 1.1), [Pixel Operator](https://www.dafont.com/pixel-operator.font) by Jayvee Enaguas (CC0 1.0), [Routed Gothic](https://webonastick.com/fonts/routed-gothic/) by Darren Embry (SIL Open Font License 1.1), and the digit 1 of [National Park](https://github.com/benhoepner/National-Park) by The National Park Project Authors (SIL Open Font License 1.1).
