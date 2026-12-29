# Add a preset

Every design on the page is a preset. New here? Start with [CONTRIBUTING](../CONTRIBUTING.md), it takes five minutes. This page has all the details.

Every design goes into `static/patterns.js`: one entry with `id`, `name`, `group` and `code`. The code defines `voxel(x, y, z, t)` and returns `[red, green, blue]` from 0 to 1, or nothing for off. x runs left to right, y top to bottom, z front to back. `sandbox(materials, reactions, start)` returns the world of the Sandbox. `digits(text)` returns the LEDs of a filled number as a list of `[x, y]`, centred on the front, for up to four digits or ':'.

`group` is the heading on the page: `'Games'`, `'Interactive'` (something you do with your hands, your body or your voice), `'Geometry'` (shapes and movements to look at), `'Text'` or `'Dev'` (for people who build or program). Inside its group a tile stands where its entry stands in the list, and MIDI controllers and "the next one" follow the same order. Without a group, or with a misspelled one, a preset with `game: true` lands in Games and every other one in Geometry, and `node tests/test.mjs` says which line to add. A new group is one more name in `GROUPS`, on a phone about six short names fit next to each other.

`letters(text, high, broad)` draws any text, `high` LEDs high (20 if left out). It returns `wide` (how many columns), `at(column, y, colour)` (the colour of one LED of it, or nothing, and emoji keep their own colours) and `signs` (a list of `{ from, wide }`, where each letter is). Instead of a colour, `at` also takes a function that gets the number of the letter and returns its colour. Up to 12 LEDs it uses the small capitals in `static/letters.js`, there `broad` is the width of a letter, 3 or 4 LEDs (2 stands for 3 LEDs, also for M, N, W and Q). Larger letters come from BabelSans Bold. A text is drawn once and kept, so it can be called in every frame.

`pages(text, most)` puts a whole text into rows on one side, as large as it fits but not higher than `most`. It returns a list, usually with one page: `{ high, rows, at(x, y, colour) }`. More pages only if the text would be too small to read.

Keys: `key(name)` is called for left, right, up and down, again and again while the key is held, `release(name)` when it is let go. Code that mentions `'space'` also gets the Space bar. `aim({ x, y })` gets positions from 0 to 1. All three are optional.

`touch({ from, to, on, tap, swipe })` gets a finger or the mouse on the box itself. `from` and `to` are the places `[x, y, z]` where the line of sight goes into the box and out of it. `on` is true with the press and with every movement, and false when it lets go. `tap` is true at the end of a short press that stayed in its place. `swipe` is `'up'`, `'down'`, `'left'` or `'right'` at the end of a quick stroke, as one sees it on the screen, otherwise empty. A preset with `touch` keeps the presses on the box for itself, so the view is turned beside the box or with two fingers. `drag: true` in the entry is for games that are steered by dragging: a finger then counts from the first moment (otherwise after 0.09 seconds, in case a second one follows) and also beside the box, so it does not have to cover what it moves. Two fingers still turn the view, the mouse still turns it beside the box, and buttons on the picture work as always. Beside the box `from` and `to` are the part of the line of sight that is as far away as the box. Copy the way Brick breaker does it, `touch()` in `static/bricks.js`: it adds up how far the finger has moved instead of jumping to it. `act: 'Food'` in the entry adds a big key with this name below the picture, it sends `key('space')`, also from the laser button of a MIDI controller.

A MIDI controller works in every preset that has `key(name)`, without anything to add. Knobs and faders also send places: a preset that defines `aim({ x, y }, player)` gets them, from 0 left to 1 right and from 0 top to 1 bottom, one of the two may be missing.

A preset can have its own settings in `options`. The code reads for example `options.wrap` whenever it needs it, so a change works at once and nothing restarts. The page remembers it, and shows a setting only while the code uses it.

| `type` | What the page shows | Extra fields | Example |
|---|---|---|---|
| none | checkbox | | `{ id: 'wrap', label: 'Fly through walls to the opposite side', default: false }` |
| `'text'` | text field | `max` characters, `hint` in the empty field | `{ id: 'text', type: 'text', label: 'Your text', max: 60, hint: 'Write something', default: 'Hello' }` |
| `'choice'` | list to choose from | `choices`, pairs of value and name | `{ id: 'way', type: 'choice', label: 'Show it', choices: [['around', 'Around the box'], ['across', 'Across the front']], default: 'around' }` |
| `'colour'` | colour picker of its own | the code gets it as `'#rrggbb'`. For the common colour of all presets just use `colour` | `{ id: 'tint', type: 'colour', label: 'Colour of their light', default: '#adff00' }` |
| `'slider'` | slider with its value | `min`, `max`, `step` (1 if left out), `unit`, `names` for special values | `{ id: 'size', type: 'slider', label: 'Letter size', min: 6, max: 20, unit: 'LEDs', names: { 6: 'automatic' }, default: 6 }` |

`needs: { paint: ['one', 'two'] }` in a setting shows it only while the setting `paint` has one of these values, see One line. A checkbox with the id `rainbow` hides the colour picker while it is ticked. `thumb: { options, still: true }` changes the small picture on the tile: other options than the user's, and with `still` the first frame instead of the one after 1.3 seconds.

## All fields of an entry

| Field | Meaning |
|---|---|
| `id` | short, never changed again: settings, own code and MIDI layouts of visitors hang on it |
| `name` | the text on the tile |
| `group` | the heading the tile belongs to: `'Games'`, `'Interactive'`, `'Geometry'`, `'Text'` or `'Dev'` |
| `code` | the program as text. Without it the engine needs a program of its own, as for Camera, Microphone, Draw and 3D models |
| `options` | own settings, see above |
| `thumb` | how the small picture is made: `options` for it, `still: true` for the first frame, `code` for a version of the code only for the picture |
| `view` | where one looks from: `{ yaw, pitch, dist }`, the first two in radians. Left out it is `{ yaw: 0.32, pitch: 0.16, dist: 45 }`. `wide` (1.25 if left out) says from which shape of the picture on the eye steps back on narrow screens: with 1.05 the box is larger on a phone held upright |
| `game: true` | no speed slider, the game sets its own speed. A game with a leaderboard also needs [two more places](howto-applet.md#c-a-game-with-keys-score-and-leaderboard) |
| `act: 'Food'` | a big key with this name below the picture. It sends `key('space')`, and so do the Space bar and the laser button of a MIDI device |
| `drag: true` | with `touch()`: a finger steers from the first moment and anywhere on the picture, see above |
| `turns: true` | two more keys, Turn (E) and Tip (Q). They send `key('turn')` and `key('tip')`. On a MIDI device the half of player 2 sends them too |
| `fixed: true` | no speed slider either, for a clock |
| `bench: true` | only for "JavaScript" and "Python": the code window is large, always open and has examples |
| `lang: 'python'` | only for "Python" |

## All functions

Your code **may define** these, only `voxel` is needed:

| Function | Called |
|---|---|
| `voxel(x, y, z, t)` | 8000 times for every picture |
| `frame(t, dt)` | once before each picture. Work out here what is the same for many LEDs. `dt` is the time since the last picture, at most 0.1 s at full speed, and **0 during a pause** |
| `key(name, player)`, `release(name, player)` | a key goes down, or up |
| `aim({ x, y }, player)` | a position from a finger, a knob or a fader |
| `touch({ from, to, on, tap, swipe })` | a finger or the mouse on the box, see above |
| `hear(data)` | a message from a panel of the page or from the other player |

Your code **can use** these:

| Name | What it is |
|---|---|
| `hsv(h, s, v)` | a colour from hue, saturation and value, each from 0 to 1. The hue may go on beyond 1 |
| `dist(x, y, z, a, b, c)` | distance of two places |
| `colour` | the colour the visitor picked, as `[red, green, blue]`. Mention it in the code and the colour picker appears |
| `options` | the visitor's settings |
| `say(text)` | a line below the picture |
| `score(points, over)` | tells the points: `score(0)` starts a game, `score(12)` while it runs, `score(12, true)` at the end. Whole numbers |
| `digits(text)`, `letters(...)`, `pages(...)` | numbers and text, see above |
| `person` | the figure of Block dodge: `build(directions)`, `stand(joints, scale, x)`, `fill(joints, scale, put)` and the list of joints `AT`, see `static/pose.js` |
| `sandbox(materials, reactions, start)` | the world of the Sandbox |
| `tell(data)` | sends something to the other player, for Pong |
| `Math`, `Date`, `performance` | as everywhere in a worker. There is no page (`document`) in there |
