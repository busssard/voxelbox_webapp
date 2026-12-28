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
* **Pong** in 3D for two players on two computers or phones, or against the computer. Arrow keys, W A S D or the keys below the picture move the paddle, held down. The further outside the ball hits it, the more it turns away, and every hit makes it 7 % faster. First to 7. The green square on the walls is as deep in the box as the ball, its white spots are straight beside it. See [Pong against someone else](#pong-against-someone-else).
* **Sandbox**: pour sand, water, lava, seeds and more into a world of 20 x 20 x 20 cells and watch what they do to each other. See [Sandbox](#sandbox).
* **Live from a script**: any script that sends to `127.0.0.1:5005` is shown, and passed on when you press send.
* The page reloads by itself when its files change (not while it is sending).

## Add a preset

Every design goes into `static/patterns.js`: one entry with `id`, `name` and `code`. The code defines `voxel(x, y, z, t)` and returns `[red, green, blue]` from 0 to 1, or nothing for off. x runs left to right, y top to bottom, z front to back. `sandbox(materials, reactions, start)` returns the world of the Sandbox. `digits(text)` returns the LEDs of a filled number as a list of `[x, y]`, centred on the front, for up to four digits or ':'.

Keys: `key(name)` is called for left, right, up and down, again and again while the key is held, `release(name)` when it is let go. Both are optional.

A preset can have its own checkboxes: `options: [{ id: 'wrap', label: 'Fly through walls to the opposite side', default: false }]`. The code reads `options.wrap` whenever it needs it, so a tick works at once and nothing restarts. The page remembers it, and shows the checkbox only while the code uses the option.

## Players, queue and leaderboard

The corner of the picture shows how many people are in the queue for the real box. Below the settings are the players and the leaderboard of Snake. There is no server of our own behind it: the page uses several public [Nostr](https://github.com/nostr-protocol/nips) relays at the same time, which are free servers run by other people. If one fails, the others are enough.

* **Always on.** The page connects when it opens, so the relays see the visitor's IP address and the address of this page. "Switch this off" below the settings ends that, and the choice is remembered.
* **Public:** the name and the best score of each board, sent by themselves after a game, and while playing or sending a sign of life every 20 seconds: whether Snake is played, and since when the page sends to the box. Relays keep scores, perhaps for years, and nobody can promise that they delete them. Signs of life are only passed on, whoever is silent for 45 seconds is no longer shown.
* **Identity:** a random key in the browser's storage. Whoever clears it starts as a new player.
* **Two boards**, with and without walls. A game counts as without walls if the option was on at any moment. Games below normal speed, and games with changed Snake code, do not count.
* **Scores can be faked.** They come from the visitor's browser, and anyone can send a number of their choice. The page only checks that an entry is signed, has a possible score (1 to 2665, then the box is full), a sensible date and a clean name. It is a board among friends, not proof.
* **The queue** counts everyone who sends to the box from this page, whatever pattern they send, in the order they started. The box itself reports nothing, so people who send in another way are missing. The number is only a guide: the box plays one sender for 1800 frames (1 minute) and then goes on to the next, and nobody is kept from sending.
* Relays return the newest entries, not the best. Each is asked for the last 250 per board, so with many more players old good scores can drop out.

The relays are the list `RELAYS` at the top of `static/online.js`. They have to accept event kinds 38512 (scores) and 27078 (signs of life, and finding an opponent for Pong) without login. 38512 is a free number of our own, not in the [registry of kinds](https://github.com/nostr-protocol/registry-of-kinds) in December 2026. Changing the constant `SCORE` starts an empty board.

`static/online.js` is the only file that knows about relays, `static/board.js` is the panel. Another service only has to offer the same `connect()`.

A game takes part by calling `score(points, over)`: `score(0)` at the start, `score(points)` when it changes, `score(points, true)` at the end. The board itself is only for Snake.

## Pong against someone else

"Look for an opponent" is the only press. Whoever waits is paired with somebody else who waits, both see 3, 2, 1, and the game begins. Each player sees the box from behind the own paddle, orange in front, blue at the back.

**How two people find each other.** Everybody who looks says so on the relays every 8 seconds, with a new key for every search. The one with the smaller key invites, the other one says yes or no, and from then on both refuse everybody else. The one who invited confirms with an offer of a direct connection, the other one answers. When the connection is open, both say the number of the game to each other, and only then it starts. If a step takes too long (6 to 10 seconds), both go on looking.

**The game** runs over a direct connection (WebRTC). The one who invited is the host and calculates everything, the other one sends only the paddle, 30 times per second. The guest sees the ball as far ahead as the own paddle needs to get to the host and back, so the delay does not cost the guest the ball. Everything from the other side is checked for type and range, and only 60 messages per second are read.

**What others can see**

* Relays: that somebody looks for an opponent, and that two one time keys exchange about five short messages. The messages are sealed for the two players (ECDH on secp256k1, then AES-GCM), so the network addresses in them cannot be read by others. The keys do not lead to the name on the leaderboard.
* The opponent can learn your IP address, and you theirs. The page says so next to the button.
* Two STUN servers, `stun.cloudflare.com:3478` and `stun.l.google.com:19302`, tell the browser its own public address. They see that address and nothing of the game. They are the list `STUN` in `static/peer.js`.

**On the box.** Only a game between two players can be sent, from the countdown on, never the search and never practice. The box alternates between senders, so only one of the two can send: the host decides, the button of the other one is off until the first one stops. If somebody leaves, sending ends after 5 seconds, and 20 seconds after a finished game. The score stands in the box as solid figures, four LEDs deep, for 3 seconds after every point: first readable from the front, then from the back. The final score turns to all four sides. A page that does not send always shows the figures the right way round for its own player.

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

* One frame is one UDP packet of 24000 bytes, byte offset `(x + y*20 + z*400)*3`. 30 frames per second use about 44 MB per minute.
* The box sorts senders by IP address. Two programs on one computer alternate and the picture flickers, so the app refuses to start then (checked on Linux, only for programs with a connected socket).
* The box gives a turn of 1800 frames when several people send, and drops a sender after 100 ms of silence.
* Colours are corrected with gamma 2.2, because the firmware passes values on unchanged. The preview shows the corrected result.
* The box never answers. The app knows that packets left your computer, not that they were shown.

## Tests

```shell
node tests/test.mjs    # patterns, Snake, 3D files
node tests/online.mjs  # players, queue and leaderboard, with relays on this computer only
node tests/pong.mjs    # rules of Pong, pairing and refused messages, with relays on this computer only
node tests/sandbox.mjs # Sandbox: amounts, piles, levels, every reaction, light and time per step
```

## Sources

Sample models: VoxelBox repo, MIT (`static/samples/LICENSE`). Logo: drawn as outlines from the font Game Of Squids by Darrell Flood, "100% free for all use". The font file is not included. Text: BabelSans by Manfred Klein (2003), free for private and charity use, with a donation to Doctors Without Borders asked for in case of profit ([his terms](https://scancode-licensedb.aboutcode.org/manfred-klein-fonts-tos.html)).
