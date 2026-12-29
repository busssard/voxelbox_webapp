# Why it is like this

Decisions that are easy to undo by accident. Each with its reason, taken from comments in the code, commit messages and the other documents. Where no reason is written down, it says so. If you change one, change it here too.

## The page

### No framework, no build step, no packages
What is in `static/` is what runs. Anybody can read it, change a file and see it, also on a computer without internet, and the page can be served by GitHub Pages or by `server.py` alike. `server.py` uses the standard library only, so a visitor can load that single file and start it (head of `server.py`). Libraries that nobody can replace (signatures, MicroPython) lie unchanged in the repo with their licence. Why it was decided is not written down, it was so from the first commit on.

### Everything in a worker, one program at a time
A worker keeps its pace when the tab is in the background, and an endless loop in somebody's code cannot freeze the page (`engine.js`, `app.js`). Python has the same MicroPython for all programs, because two at the same time crashed the browser tab (commit 4ce025a).

### Gamma 2.2
The firmware passes values on unchanged, LEDs are linear, and eyes are not. So presets work in the brightness people see, and the engine corrects it once (`GAMMA` in `engine.js`). Two corrections, for example in a preset, make everything too dark.

### The preview shows what is sent
Skins change the page and the world behind the box, never the LEDs (`docs/skins.md`). The preview shows numbers the right way round for its own player only while nothing is sent.

### Changed code does not count for the leaderboard, and two players always use the original
Otherwise everybody would play by other rules (`choose()` in `app.js`, `docs/games.md`).

## The box

### One sender per address, and a check for it
The box sorts senders by IP address only. Two programs on one computer alternate and the picture flickers: in a test it changed 179 times in 3 seconds. So `server.py` refuses to start if another program on the same computer sends already, and only one page at a time may use it. Of two players of Pong only one sends.

### Never silent for 100 ms
In the public code of the box, whoever sends nothing for 100 ms loses the place (`last_seen` in `player.py`). So the engine sends during a pause too, and the page warns when a picture takes longer than that. The frames never wait in a queue: a late frame is worthless.

### One minute for everybody
The box gives turns of about 30 seconds, but whoever goes on sending joins the queue again and again. So the page itself stops after a minute on the box, counted only while others wait (`FAIR` and `used()` in `box.js`). Alone one may stay. "Stop after" is 5 minutes at the start.

### Dark at the end
The box keeps showing the last frame. So every way of stopping sends a dark one, `server.py` three times, because UDP can lose one, and also by itself 2 seconds after the page is gone.

### Port 5006 only ever hears QUEUE and STATUS
It is somebody else's box. `server.py` asks in a thread of its own, slower each time without an answer, so nothing on that port can hold up the pictures (`tests/test_status.py`). Addresses of other people are never passed on to the page or the relays.

## Other people

### No server of our own, public relays instead
Leaderboard, queue and pairing need a place where pages meet. Public Nostr relays are free servers run by other people and need no login (`docs/box.md`), so there is nothing for us to run. That this was the reason is a guess, it is not written down. The price: scores can be faked, relays may forget or keep things, and they see the visitor's address. That is said openly in `docs/box.md` and below "Privacy". Several relays at once, because any of them may fail.

### Own number for scores, 38512
At first the scores used kind 30078. Relays may hide entries of that kind from others since the rules (NIP-78) changed (commit ef43bc7).

### Always on, with a switch
The first version connected only after a press. Since commit 4149917 the page connects when it opens and sends every new best score by itself. The commit gives no reason. The switch to turn it off stays, and the choice is remembered.

### Pong runs directly between the players
Each side sends 30 messages per second over WebRTC, the relays only bring the players together. Two STUN servers tell a browser its own address. There is no server that passes on the game itself (TURN), somebody would have to run and pay for it. Until December 2026 the search simply ended in networks without direct connections. Since then such a game goes over the relays with 8 messages per second (`docs/games.md`).

A game of four was gathered over direct connections until then: groups grew and melted into each other, and whoever could not be reached fell back from "3 of 4" to "1 of 4". Now waiting needs no connection at all, only a common list by the time of arrival.

### A new key for every search
Looking for an opponent uses a fresh key each time, so it does not lead to the name on the leaderboard (`meet()` in `online.js`).

## What people see

### Three flashes per second at most
Fast flashing of large areas can harm people with photosensitive epilepsy, and the box is large. The limit is the one of the web accessibility guidelines (WCAG 2.3.1). Game of life, Block dodge, Spaceship, the Sandbox and the microphone have tests for it.

### Colours that colour blind people can tell apart
Things that matter in a game differ in lightness or shape too, not only in red and green (`tests/rocks.mjs`, `tests/pose.mjs`).

### Always a way out
Spaceship and Block dodge prove that no wave is impossible. A change of speeds or sizes needs these tests again.

### Block dodge has depth, and the distance comes from the whole body
From the front one can hardly see how deep a block is, so its mark on the floor comes first and a ring shows the own feet. The distance to the camera is the one at which head, shoulders, hips and legs fit their spots in the picture (`makePose()` in `pose.js`). The width of the shoulders or the height of the feet alone is wrong as soon as somebody turns or crouches.

### Pictures and sound stay on the device
Camera and microphone are worked out in the browser. No picture is kept or sent. The face has its own colour and brightness: only the light of the room is corrected, measured on the whole picture, so that dark skin is not taken for a dark room (`exposure()` in `relief.js`).

### MediaPipe stays at 0.10.35
From 1.0.0 on it reports its use to Google (`camera-files.js`, `docs/tools.md`). All models have a fixed version and a checksum. They are not in the repo, the workflow loads them.

### No code from Sandboxels
The Sandbox was inspired by [Sandboxels](https://github.com/R74nCom/sandboxels), but everything is written from scratch, no code, texts, data or pictures (`docs/tools.md`). Keep it so. The skin "Windows 98 style" is drawn by ourselves too and does not come from Microsoft (`docs/skins.md`).

### MIT licence
The same as the VoxelBox itself.

## Tried and changed

| What | What happened | Where to read |
|---|---|---|
| Sending only through `server.py` | the box got a WebSocket on port 5007, so the public page sends directly. `server.py` stayed as the second way | commit a671d74 |
| The queue as HTTPS with JSON on port 5006 | was proposed, the port became plain text over TCP. So `server.py` reads it, and the page waits for a WebSocket there | `watchQueue()` in `box.js` |
| Believing the queue of other visitors for 30 seconds | too short, now 75 | commits 9e28651, 7c1f527 |
| "The box plays 1800 frames, one minute" | was read from the public code and wrong for the real box, whose turns are about 30 seconds | commit 946a7c0 |
| Snake in all colours of the rainbow | a long snake had the colours of the lights around its head, now it runs from yellow to orange | commit b7b7ca3 |
| Speed slider for games | before, games below normal speed did not count for the leaderboard. Now every game sets its own speed | commit bf9ba79 |
| Pong that gets faster with every hit | now evenly with time | commit bf9ba79 |
| A first layer of the Game of life filled at random | died out after 4 to 11 seconds, so it has stripes with holes | `docs/games.md`, commit a55e4d1 |
| The larger model for the body | better in crowds, but too slow on weak devices | `docs/tools.md` |
| Soft edges, half covered LEDs for drawn lines | dim dots and gaps, so the brush is put on whole LEDs | `docs/tools.md` |

## Not written down

For these no reason was found, so they may be free to change: the five relays in `RELAYS`, the values of `SHIP`, `FAST` and the like in the games beyond what their tests prove, 30 frames per second (the box plays what arrives, its public code counts a minute as `30*60` frames), 80 % as the first brightness, and port 8020.
