# How the page talks to the box

Ports, the queue, the players, and what is worth knowing about the real box.

## Public page

Every push to `main` puts the page on https://busssard.github.io/voxelbox_webapp/ (`.github/workflows/pages.yml`), after the tests pass. Everything works there without installing anything, sending to the real box too, also on phones.

**Straight to the box.** "Send to the box" opens an encrypted WebSocket to `wss://voxelbox.coderdojo.red:5007` and sends 30 frames per second. Nothing is contacted before that press. If the connection breaks, the page tries again after 0.5, 1, 2, 4 and 8 seconds. On a slow network it leaves frames out instead of falling behind. When you stop, it sends one dark frame and closes the connection. `static/box.js` is the only file that knows this address.

**The second way.** If the box cannot be reached like that, the page looks for `server.py` on the visitor's own computer, which accepts only its own page and this public page, and explains how to start it. Chrome and Firefox ask the visitor for permission once. On Android the same line runs in Termux (not tested on a real phone yet). iPhones and iPads cannot do that. A page that comes from `server.py` itself always sends through it.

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

## Players, queue and leaderboard

The corner of the picture shows how many people are waiting for the real box in total, whatever program they use. The tiny line below it counts how many of all senders use this page; the pages tell each other over the relays, so it is as good as they are. The box says this only on port 5006, which a web page cannot open, so `scripts/messenger.mjs` reads it there and passes it on, signed, to every visitor. It has to run on one computer, best on one that is always on: `node scripts/messenger.mjs --new-key` once, put the key it shows into `MESSENGER` in `static/online.js`, then `node scripts/messenger.mjs`. It passes on no addresses, only when each place in the queue appeared; from that a page finds its own place, and notices when it is gone. Without a messenger the number comes from any page that is open with `server.py`, and without that the corner says that there is no news. Below the settings are the players and the leaderboards of Snake, Spaceship, Block dodge and Brick breaker. There is no server of our own behind it: the page uses several public [Nostr](https://github.com/nostr-protocol/nips) relays at the same time, which are free servers run by other people. If one fails, the others are enough.

* **Always on.** The page connects when it opens, so the relays see the visitor's IP address and the address of this page. "Switch this off" below the settings ends that, and the choice is remembered.
* **Public:** the name and the best score of each board, sent by themselves after a game, and while playing or sending a sign of life every 20 seconds: whether one of these games is played, since when the page sends to the box, and how long the real queue is, if the box told. Relays keep scores, perhaps for years, and nobody can promise that they delete them. Signs of life are only passed on, whoever is silent for 45 seconds is no longer shown.
* **Identity:** a random key in the browser's storage. Whoever clears it starts as a new player.
* **Six boards**: Snake with and without walls, Spaceship, Block dodge, Brick breaker and Block stacker. A game of Snake counts as without walls if the option was on at any moment. Games with changed code do not count.
* **Scores can be faked.** They come from the visitor's browser, and anyone can send a number of their choice. The page only checks that an entry is signed, has a possible score (1 to 2665 in Snake, then the box is full, and 1 to 9999 in the other games), a sensible date and a clean name. It is a board among friends, not proof.
* **The queue** is the real one if `server.py` runs on your computer and the box answers, see below. Everybody else, for example on a phone, sees the number that another visitor's page passes on, if one said it within the last 75 seconds. Every open page that knows the number passes it on. Without it the corner says how many are "sending from this page". It cannot be checked, so only whole numbers from 0 to 200 count. If nobody tells, the page counts everyone who sends to the box from this page, whatever pattern they send, in the order they started. People who send in another way are missing then, so that number is only a guide.
* Relays return the newest entries, not the best. Each is asked for the last 250 per board, so with many more players old good scores can drop out.

The relays are the list `RELAYS` at the top of `static/online.js`. They have to accept event kinds 38512 (scores) and 27078 (signs of life, and finding people for Pong) without login. 38512 is a free number of our own, not in the [registry of kinds](https://github.com/nostr-protocol/registry-of-kinds) in December 2026. Changing the constant `SCORE` starts an empty board.

`static/online.js` is the only file that knows about relays, `static/board.js` is the panel. Another service only has to offer the same `connect()`.

A game takes part by calling `score(points, over)`: `score(0)` at the start, `score(points)` when it changes, `score(points, true)` at the end. A preset gets its own board with one line in `BOARDS` in `static/online.js`, and its names in the first lines of `static/board.js`.

## Good to know

* **A minute for everybody.** The box changes to the next person about every 30 seconds, but whoever goes on sending joins its queue again and again. So the page makes room by itself: after a minute on the box, counted only while somebody else waits, it stops sending and says why. Alone you may stay as long as "Stop after" allows. The page knows the queue as described below. Without news from the box it only knows the others who send from this page, and shares the time among them, which is a guess.
* A big halo around the picture means that the box shows you right now, a thin frame that you wait in the queue, a cyan frame that you send but the box does not say more. When a turn begins or ends, or the box throws you out of its queue, a big sign says so; then the page makes a new connection up to three times and stops after about 17 seconds. The page knows all this from port 5006 through `server.py` (the public page asks it too if it runs on the same device: once after a press on "Show my place with server.py", from then on by itself, also after `server.py` was started again), or from the WebSocket if the box sends the answer to `QUEUE` there as text. As soon as port 5006 is a WebSocket, the public and the local page read it themselves.
* One frame has 24000 bytes, as one binary WebSocket message on port 5007 (anything else ends the connection with code 1003) or as one UDP packet on port 5005, byte offset `(x + y*20 + z*400)*3`. 30 frames per second use about 44 MB per minute.
* The box sorts senders by IP address. Two programs on one computer alternate and the picture flickers, so the app refuses to start then (checked on Linux, only for programs with a connected socket).
* When several people send, the box gives each a turn of about 30 seconds and fades to the next one within a second (seen on its status port on 28 December 2026). Keep sending while you wait: in the public code of the box, whoever is silent for 100 ms loses the place.
* Colours are corrected with gamma 2.2, because the firmware passes values on unchanged. The preview shows the corrected result.
* The box does not answer to pictures. The app knows that packets left your computer, and from the status port whose turn it is, but not that every picture was shown.
