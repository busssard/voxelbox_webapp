# Add a preset

Every design on the page is a preset. New here? Start with [CONTRIBUTING](../CONTRIBUTING.md), it takes five minutes. This page has all the details.

Every design goes into `static/patterns.js`: one entry with `id`, `name`, `group` and `code`. The code defines `voxel(x, y, z, t)` and returns `[red, green, blue]` from 0 to 1, or nothing for off. x runs left to right, y top to bottom, z front to back. `sandbox(materials, reactions, start)` returns the world of the Sandbox. `digits(text)` returns the LEDs of a filled number as a list of `[x, y]`, centred on the front, for up to four digits or ':'.

`group` is the heading on the page: `'Games'`, `'Interactive'` (something you do with your hands, your body or your voice), `'Geometry'` (shapes and movements to look at), `'Text'` or `'Dev'` (for people who build or program). Inside its group a tile stands where its entry stands in the list, and MIDI controllers and "the next one" follow the same order. Without a group, or with a misspelled one, a preset with `game: true` lands in Games and every other one in Geometry, and `node tests/test.mjs` says which line to add. A new group is one more name in `GROUPS`, on a phone about six short names fit next to each other.

`letters(text, high, broad)` draws any text, `high` LEDs high (20 if left out). It returns `wide` (how many columns), `at(column, y, colour)` (the colour of one LED of it, or nothing, and emoji keep their own colours) and `signs` (a list of `{ from, wide }`, where each letter is). Instead of a colour, `at` also takes a function that gets the number of the letter and returns its colour. Up to 12 LEDs it uses the small capitals in `static/letters.js`, there `broad` is the width of a letter, 3 or 4 LEDs (2 stands for 3 LEDs, also for M, N, W and Q). Larger letters come from BabelSans Bold. A text is drawn once and kept, so it can be called in every frame.

`pages(text, most)` puts a whole text into rows on one side, as large as it fits but not higher than `most`. It returns a list, usually with one page: `{ high, rows, at(x, y, colour) }`. More pages only if the text would be too small to read.

Keys: `key(name)` is called for left, right, up and down, again and again while the key is held, `release(name)` when it is let go. Code that mentions `'space'` also gets the Space bar. `aim({ x, y })` gets positions from 0 to 1. All three are optional.

`touch({ from, to, on, tap })` gets a finger or the mouse on the box itself. `from` and `to` are the places `[x, y, z]` where the line of sight goes into the box and out of it. `on` is true with the press and with every movement, and false when it lets go. `tap` is true at the end of a short press that stayed in its place. A preset with `touch` keeps the presses on the box for itself, so the view is turned beside the box or with two fingers. `act: 'Food'` in the entry adds a big key with this name below the picture, it sends `key('space')`, also from the laser button of a MIDI controller.

A MIDI controller works in every preset that has `key(name)`, without anything to add. Knobs and faders also send places: a preset that defines `aim({ x, y }, player)` gets them, from 0 left to 1 right and from 0 top to 1 bottom, one of the two may be missing.

A preset can have its own settings in `options`. The code reads for example `options.wrap` whenever it needs it, so a change works at once and nothing restarts. The page remembers it, and shows a setting only while the code uses it.

| `type` | What the page shows | Extra fields | Example |
|---|---|---|---|
| none | checkbox | | `{ id: 'wrap', label: 'Fly through walls to the opposite side', default: false }` |
| `'text'` | text field | `max` characters, `hint` in the empty field | `{ id: 'text', type: 'text', label: 'Your text', max: 60, hint: 'Write something', default: 'Hello' }` |
| `'choice'` | list to choose from | `choices`, pairs of value and name | `{ id: 'way', type: 'choice', label: 'Show it', choices: [['around', 'Around the box'], ['across', 'Across the front']], default: 'around' }` |
| `'colour'` | colour picker of its own | the code gets it as `'#rrggbb'`. For the common colour of all presets just use `colour` | `{ id: 'tint', type: 'colour', label: 'Colour of their light', default: '#adff00' }` |
| `'slider'` | slider with its value | `min`, `max`, `step` (1 if left out), `unit`, `names` for special values | `{ id: 'size', type: 'slider', label: 'Letter size', min: 6, max: 20, unit: 'LEDs', names: { 6: 'automatic' }, default: 6 }` |

A checkbox with the id `rainbow` hides the colour picker while it is ticked. `thumb: { options, still: true }` changes the small picture on the tile: other options than the user's, and with `still` the first frame instead of the one after 1.3 seconds.
