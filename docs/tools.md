# The tools

JavaScript, Python, camera, microphone, drawing and the sandbox in detail.

## JavaScript in the page

The tile "JavaScript" is for your own ideas in the language of the page. Its window is the same as the one for Python: large, always open, with colours, line numbers and a list of examples.

* The program defines `voxel(x, y, z, t)` and returns `[red, green, blue]` from 0 to 1, or nothing for off. "What you can use" below the window shows the most important helpers, [presets.md](presets.md) all of them. Such a program can become a preset of the page, see [CONTRIBUTING](../CONTRIBUTING.md).
* **Examples**: the ones of Python in JavaScript, with the same pictures, so that one can compare the two languages. And some that only work here: a rainbow, a ball to steer with the arrow keys, and light where one touches the box. `./?example=js-sea` opens the app with one of them.
* **Mistakes** are explained in plain words, and the line is marked, also in the code of all other tiles. The last version that worked keeps running. `static/javascript.js` turns what Chrome, Firefox and Safari say into the same sentences. Where the code cannot be read at all, the browser tells the line only for a whole script, so the page lets it read the code once more in a worker, without running it. Tested in Chromium. The sentences of Firefox and Safari come from their documentation, and Safari may not tell the line.
* `console.log(text)` shows up below the window.
* **Nothing gets lost.** Before an example replaces a program of your own, it goes on the list "My own programs". JavaScript and Python have a list each.

**Add an example:** one entry in `JS_EXAMPLES` in `static/javascript.js`. Its id starts with `js-`. If there is a Python example with the same name, `tests/javascript.mjs` compares every light.

## Python in the page

The tile "Python" has a code window with Python, made for people from 13 on. The page [Code the cube](https://busssard.github.io/voxelbox_webapp/learn.html) (`static/learn.html`) teaches it step by step, from one lamp to snow. It is linked in the tile and can be printed.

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

`static/draw.js` turns strokes into LEDs and links, `static/draw-body.js` makes the bodies in the worker, `static/draw-bar.js` is the drawing area. The [Game of life](games.md#draw-your-own-world) uses it too.

## Fish tank

The cube is an aquarium with sand, plants that sway, stones, bubbles and a surface that makes rings. It runs by itself, with day and night in turn, and about once a minute some food falls in.

| What you do | What happens |
|---|---|
| Tap on the box | food falls into the water there, and whoever is near comes and eats it |
| Hold a finger or the mouse still | after a moment they gather around it and look at it |
| Knock three times quickly | they dash away and hide for a few seconds. After that they are brave for six seconds, so hammering does not frighten them all the time |

Beside the box you turn the view, with two fingers too. The arrow keys, W A S D or a knob of a MIDI controller move the finger as a small light on the front, and Space or the key "Food" feeds.

**The fish.** The clownfish swims slowly and with its whole body, the angelfish glides, the ray beats its wings close to the ground and picks up what lies there, and the small ones follow the first of them. "How many fish" goes from 3 to 20, the first ones are always a clownfish and small ones. Each fish turns to where it wants to go, not faster than its kind can, and its tail beats as fast as it swims. That is why nothing jumps. At night they swim slower, the sand gets blue, and the small ones and tiny things in the water glow.

**Your own fish.** Open "Edit the code": each kind is one entry with how high and how wide it is along its body, its colours, its speed and the depth it likes. `static/fishtank.js` has the code, `static/water.js` the water.

## Rubber ducks

A bathtub on golden feet, with a tap, foam, soap bubbles and one to five rubber ducks. The first one is big, the others are small.

| What you do | What happens |
|---|---|
| Tap on the water | a dent, and the waves run through the whole tub |
| Drag over the water | it piles up in front of the finger and takes ducks and foam along |
| Press on a duck and hold it | it goes under and follows the finger. Let go, and it jumps out and rights itself |
| Tap on the water tap | it runs for seven seconds, another tap closes it |
| Arrow keys, W A S D, or two knobs of a MIDI controller | tilt the tub. A knob keeps it tilted, a key only while it is held |
| Space, or the key "Splash" | a big wave from one of the four sides |

**How it works.** The water is one height for each of the 20 x 20 columns, and each column is pulled to the middle of its four neighbours. That alone makes waves that run and come back from the walls. What goes down in one place comes up around it, so the amount of water stays the same. The ducks know nothing but the water: it lifts them, its slopes push and tilt them, and a duck that bobs makes waves itself. `static/bathtub.js` has the code, `static/water.js` the water, the fish tank uses it for its surface.

## Tiger and lion

A tiger or a lion lives in the cube, on grass, with a bone and a pool of water. By itself it does one thing after the other: it lies down, falls asleep and wakes up again, walks in circles, walks back and forth, gnaws on the bone and drinks. "What it does" keeps it at one of these.

| What you do | What happens |
|---|---|
| Tap on a place | the cat gets up, comes there and looks up. If you keep the finger down and move it, the cat follows |
| Tap on the bone | it goes there, lies down, holds the bone and gnaws |
| Tap on the water | it goes to the pool, lowers its head and laps |
| Drag the bone | the bone goes along, and the cat after it |
| Arrow keys, W A S D or two knobs of a MIDI controller | move a light on the ground. Space, or the key "Call", calls the cat there. On the bone or the water it eats or drinks |

"Bars of the cage" switches the bars off.

**How it works.** There are no finished pictures of the cat, only a skeleton. The body runs along a way on the ground, made of curves and straight lines that keep the whole cat in the cage. If there is no such way, it takes a few steps backwards first. Each paw that stands stays exactly where it is, and in turn each one is lifted and put down where the body will be: back left, front left, back right, front right, as real cats walk. The legs bend so that they reach the paws, and no bone ever gets longer. All heights and angles swing softly to where they should be, so every change is a movement, also when something new comes in the middle of another movement. It lies down with the back first and gets up with the front first. Then the skeleton gets its thickness and its coat.

**How 20 LEDs become a tiger.** Black is empty air here, so the stripes are gaps, one LED wide, with two LEDs of orange between them, and the white belly holds them together. The body is dim inside, or the light from behind would fill the gaps. The lion has its mane and the tuft on its tail. From the side both are easy to recognise. From the front or from above the tiger is only an orange cat, because its stripes lie behind each other there.

The code is in `static/cage.js`. A new animal is a new coat: `COAT`, `BELLY`, and how thick the parts are in `draw()`.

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
