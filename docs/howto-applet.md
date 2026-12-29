# Add an applet, step by step

"Applet" is what people call a tile of the page. In the code it is a **preset**, one entry of the list in `static/patterns.js`. Never built one? Start with [CONTRIBUTING.md](../CONTRIBUTING.md), it takes five minutes. All fields and functions are in [presets.md](presets.md). This page says which files belong to each kind of applet, which existing one to copy, and where people stumble.

| You want | Kind | Copy from | Files besides docs and test |
|---|---|---|---|
| something that moves by itself | [a](#a-a-pattern) | `waves`, `rain` | `patterns.js` |
| the same with sliders or lists | [b](#b-a-pattern-with-settings) | `pipes`, `fireflies` | `patterns.js` |
| a game | [c](#c-a-game-with-keys-score-and-leaderboard) | `snake`, long ones: `rocks.js` | `patterns.js`, `online.js`, `board.js` |
| something with its own buttons or its own input | [d](#d-a-tool-with-its-own-panel) | `mic.js` (small), `draw-bar.js` (large) | also `engine.js`, `app.js`, `index.html`, styles |
| something that needs heavy work, or a model | [e](#e-one-with-a-worker-or-a-model) | `near-worker.js` and `camera.js` | also the worker, `camera-files.js`, licences |

Always the simplest kind that is enough. Most ideas are a or b.

## a) A pattern

1. Add an entry to `PATTERNS` in `static/patterns.js`, with the `group` it belongs to, where the tile should stand: the order of the list is the order on the page and of the MIDI buttons. The tile, its small picture, the code window and the speed slider come by themselves.
2. Code of more than about 80 lines gets its own file, `` export const NAME = `...`; ``, and an `import` at the top of `patterns.js`, as `fireflies.js` does.
3. One line in `docs/features.md`.
4. `node tests/test.mjs` runs every preset of the list: it has to compile, light something and take less than 25 ms per picture. A pattern without rules needs no test of its own.

## b) A pattern with settings

As a), plus `options`. The code reads `options.<id>` whenever it needs it, usually in `frame()`, so a change works at once.

* **A field appears only if the code contains `options.` and its id as text.** `const { count } = options` hides it.
* Another pattern for One line is a function in `static/line.js` that returns a list of places `[x, y, z]`, each one right beside the last (`through(points)` makes that from any curve). Add it to `WAYS` there and to the choices of `line` in `static/patterns.js`.
* Give the tile a good small picture with `thumb: { options: { ... } }` if the default looks poor.
* A setting that needs a fresh start (another number of fireflies) compares the old value with the new one in `frame()`.
* Things that react to a finger on the box need no panel: define `touch({ from, to, on, tap })`, and `act: 'Food'` in the entry gives a big key. `fishtank`, `bathtub` and `cage` are the examples, `tests/animals.mjs` is their test.
* Test the setting that can go wrong, for example the most and the least of every slider. `tests/fireflies.mjs` is a good example.

## c) A game with keys, score and leaderboard

1. The entry gets `game: true`. The code defines `key(name)`, and `release(name)` if keys are held. The keys below the picture, W A S D, P for pause and MIDI come by themselves. If knobs should work, add `aim({ x, y })`.
2. Report the points: `score(0)` at every start, `score(points)` when they change, `score(points, true)` at the end. For the solid number in the box use `digits()`, it has room for four digits, so the limit is 9999.
3. A leaderboard needs a few lines: `BOARDS` in `static/online.js` (a name that nobody else uses on the relays, and the highest possible score, more is refused as a lie), then `GAMES`, `TITLES` and `UNITS` at the top of `static/board.js`. The board has the same name as the preset. Games with changed code do not count, the page takes care of that.
4. Other keys than the four directions: `'space'` is passed on if the code contains the word in quotes. `turns: true` in the entry gives two more, `'turn'` and `'tip'`. Everything beyond that is special treatment in `app.js` (`EXTRA`, `nameOf()`, `showPad()`), with buttons in `index.html`, and names in `midi.js`. Avoid it if you can.
5. Write what it is and its rules into `docs/games.md`.
6. The test plays the game. It runs the code with `new Function(...)` and a door to its inside, see the first lines of `tests/rocks.mjs`. Check at least: hits and points, the end and the new start, that there is always a way out, that the picture stays calm (no flashes), and the colours for colour blind people. Then add the test to `docs/tests.md`. The workflow `.github/workflows/pages.yml` finds a new file in `tests/` by itself. If it measures time closely, give it a line of its own there and add its name to the ones left out, so that it runs alone.

The first game in the list of a visitor should play by itself until somebody presses a key (`rocks`, `dodge`, `pong` do). A box that shows a waiting game is dark.

## d) A tool with its own panel

There are two ways. **With `code` in the list** when the picture is a normal preset that only gets extra messages: the panel sends plain data, the code gets it in `hear(data)`. `dodge` (the camera) and `life` (the drawing) do that. **Without `code`** when the picture needs modules or big tables: then the engine has a program of its own. `mic`, `draw` and `camera` do that. For the second way:

| File | What to add | See |
|---|---|---|
| `static/<name>.js` | `createX($, { say, send, ... })` with a function `show(on)`. It knows the panel, not the engine. It also draws the small picture on the tile | `createMic()` in `mic.js` |
| `static/<something>.js` | the calculation, plain numbers without page or worker, so that a test can use it | `sound.js`, `draw-body.js` |
| `static/engine.js` | `import`, a function that returns `{ render, hear }`, and a line in `onmessage` that makes it the `program`. Call `pythonOff()` there like the others | `micProgram()` |
| `static/patterns.js` | an entry without `code`. `options` work here too | `mic` |
| `static/app.js` | `createX(...)`, and in `choose()` the message that starts the program and `x.show(p.id === 'x')` | search for `mic` |
| `static/index.html` | the panel, hidden at first | `#micBox` |
| `static/app.css` or an own style sheet | use the variables at the top of `app.css` only, then every skin fits | `draw.css` |
| `docs/tools.md` | what it does, what stays on the device, what was measured and what was not tested | |

Traps:

* `choose()` runs at every change of the code and of the tile. The engine then has a **new** program that knows nothing, so `show(true)` has to send everything again.
* Whatever needs a permission (camera, microphone, motion) may be asked for only in the press on a button. Say before what happens with the data. Switch it off when another tile is chosen.
* Pointing at the box itself goes through `touch()` if that is enough, else through `view.grip()` and `view.ray()`, see `sandbox-bar.js`. Give it back with `view.grip(null)`.
* `say()` lines belong to whoever spoke last. A hint that stays forever hides the news.

## e) One with a worker or a model

As d), plus the worker. `camera.js` starts it, gives it one picture at a time (`busy`), and ends it when the tile is left.

1. The worker answers `{ type: 'progress' }`, `{ type: 'ready' }`, `{ type: 'error', text }` and its results. Transfer big things (`postMessage(m, [bitmap])`) instead of copying them.
2. Models and runtimes are not in the repo. Add each file to `static/camera-files.js` with a fixed version, its size and SHA-256, and its licence to `LICENCES`. `node scripts/get-camera-files.mjs` downloads and checks them, the workflow does the same, `load()` in `camera-load.js` checks once more in the browser and keeps them.
3. Look into a new version before you take it: does it send anything to anybody? See [decisions.md](decisions.md#mediapipe-stays-at-01035).
4. Name the source in `docs/sources.md`.
5. The test uses the part after the model, with made up input: no real person, no camera. `tests/camera.mjs` and `tests/pose.mjs` do that.
6. Measure on a weak device too and write the numbers down. The box needs a frame every 33 ms, but the model may be slower: `relief.js` glides between two results.

## Look at it

```shell
python3 server.py --box 127.0.0.1:5999 --status-port 5998 --port 8030 --script-port 5997
```

This cannot reach the real box. The page itself still connects to the public relays, so before you play a new game press "Switch off queue, players and leaderboard" below "Privacy", or your trials become scores of the public board.

**With a script** you can look at every tile in seconds. The tests in this repo do not use a browser. This one needs `npm install playwright-core` in some other folder, never in the repo, and a Chromium. It replaces the relays by a local one and reaches nothing else:

```js
// node look.mjs <folder of the repo> <port of server.py> <path to chromium> <id of the preset>
import { chromium } from 'playwright-core';
const [,, repo, port, executablePath, id] = process.argv;
const { startRelay } = await import(repo + '/tests/relay.mjs'), relay = await startRelay();
const browser = await chromium.launch({ executablePath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
const context = await browser.newContext({ viewport: { width: 1100, height: 760 } });
await context.route('**/online.js', async route => {
  const answer = await route.fetch(), text = await answer.text();
  await route.fulfill({ response: answer, body: text.replace(/export const RELAYS = \[.*?\];/, `export const RELAYS = ['${relay.url}'];`) });
});
const page = await context.newPage();
page.on('pageerror', e => console.log('error:', e.message));
await page.goto(`http://127.0.0.1:${port}/`);
await page.click(`[data-id=${id}]`);
await page.waitForTimeout(3000);
console.log('line:', await page.textContent('#say'), '| code:', await page.textContent('#codeStatus'));
await page.screenshot({ path: id + '.png' });
await browser.close();
process.exit(0);
```

Look at the picture, at the tile, at a narrow window (`viewport: { width: 390, height: 844 }`), and in another skin (`/?skin=matrix`).

## Traps for all kinds

* **The code is text inside a template literal.** Write `\\s` for `\s`, no backticks, and no `${` unless it should be filled in when the page loads.
* **The code is started more often than you think**: once more for the small picture (40 frames), and again after every change in the code window. Every start makes one picture at `t = 0` before it goes live. So keep what stands outside of the functions quick.
* **`dt` can be 0** (pause, speed 0) or three times as long as usual (speed slider at 3). Never divide by it, and move fast things in small steps (`for (let left = dt; ...)` in `rocks.js`), or they jump through walls.
* **Draw into a table in `frame()`, look it up in `voxel()`.** Everything inside `voxel()` runs 8000 times. An array for each LED is all right, a loop over all things is not.
* **No own gamma.** The engine does it, 0.5 is meant as half as bright for the eye. At 80 % brightness a value of 0.1 becomes 1 of 255, and everything below 0.07 becomes 0, so there is not much between dim and off.
* **Read the code as the page does**: words like `colour`, `'space'`, `function key(`, `options.x` switch things on, see [architecture.md](architecture.md#how-things-get-into-a-preset).
* **Visitors keep changed copies** of the code (`code:<id>` in their browser). These run with the new engine, so a helper that exists once must stay.
* **MIDI buttons follow the order of the list.** The nanoKONTROL2 has 22 of them (`NANO_PATTERNS` in `static/midi.js`), the presets after that are reached with "next". `tests/midi.mjs` fails if a game or a preset with `act` is one of those, so put it further up.
