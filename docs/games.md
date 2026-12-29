# The games

Rules, ideas and numbers behind the games and the Game of life.

## Spaceship

The front of the cube is your window. Rocks, walls with a gap, tunnels that bend, a turning bar and a slow giant come towards you, always at full speed, 12 LEDs per second or 20 with the boost, and closer together with every wave. Every ring is 10 points, 5 LEDs of flight are 1. Three hits and the ship is lost, five rings repair one. After a hit nothing can touch you for 2 seconds. The three light blue pairs at the bottom are the shield.

**Boost.** Hold Shift, or the button Boost. Within a quarter of a second the ship flies at 20 LEDs per second instead of 12, and just as softly it gets slower again. The stars become long lines and the wings burn too. The way counts, so points come 1.7 times as fast, but you see everything only 0.85 seconds before it arrives instead of 1.4. A simulated player who reacts after 0.3 seconds got about 300 points per flight with and without the boost, only in 54 seconds instead of 91 (58 flights).

**Laser.** Space, or the button Laser, shoots straight ahead from the nose. The first rock in the way breaks, also if the beam passes one LED beside it. The slow giant only gets smaller. Rings let the beam through, walls, tunnels and the turning bar stop it. After every shot, also one that hits nothing, it loads for 5 seconds. The yellow green bar on the right side of the box shows how far it is, and blinks once per second when the laser is ready.

**Steering by moving the phone.** On a phone or tablet with motion sensors, press "Steer by moving the phone" below the keys, hold it the way you like and tap the picture. Turned like a steering wheel it goes left and right, tipped towards you the ship climbs, away from you it dives. "Swap up and down" is for everybody who wants it the other way round. How you hold the phone when the flight begins is the middle, another tap on the picture sets it again. The keys still work and win while they are held, Boost and Laser stay under the thumbs.

* **25 degrees to each side reach the edge.** The angle is the place of the ship, not its speed: a hand that is still means a ship that is still, and you know without looking where it is. The ship gets there with 18 LEDs per second, as with the keys. In [a study](https://www.yorku.ca/mack/gi2014.html) 16 people pointed at targets by tilting a tablet, and were about twice as fast this way.
* Only gravity counts, so nothing drifts, and you can walk around the cube. But a phone that lies flat cannot feel the steering wheel: hold it up a little, from 40 degrees on 30 degrees of turning are enough, or let its left or right side sink.
* Trembling by a degree does not move the ship. The calculation takes at most about 35 ms. The ship arrives 0.06 to 0.15 seconds later than with a key, because hands need time to turn.
* It works upright and sideways. If the page turns because somebody steers too far, the ship stays where it is. The screen stays on.
* iPhones ask for permission once you press the button, Android phones do not ask. What the sensors say stays in the page and is not kept. Tested only with simulated sensors.

The calculation is `static/tilt.js`, the browser part `static/motion.js`.

**How to read the depth.** Things are dark blue far away, then red, and orange in front of you. A beam from the nose shows where you are heading, up to the first thing in the way. 0.8 seconds before something arrives, its outline appears around the ship. The colours stay apart for colour blind people, and `tests/rocks.mjs` measures that.

**Always a way through**, at the normal speed and without the laser. The way depends only on a random number at the start, not on the boost. The test flies 2000 waves, looks at every place where the ship can be, and checks that whoever is safe when something comes into sight, and reacts within 0.45 seconds, can still get past it. That is a quarter of a second to see it, and time for hands that move a phone. It takes about 15 seconds. `node tests/rocks.mjs 36000` flies more. The boost is your own risk: whoever holds it can be too late for a gap. Whoever lets go of it within 0.25 seconds when something comes into sight still gets through in all but about 1 of 250 waves.

The code is `static/rocks.js`. A preset can also take positions instead of keys, from a knob for example: `aim({ x, y })` with values from 0 to 1. `view: { yaw, pitch, dist }` next to its `code` is the place of the camera.

## Block dodge

**Punch the yellow ones, dodge the red ones.** Press Start, allow the camera and step back until it sees you, 2 to 3 metres are good. Hold both hands above your head for a second and the game begins, and so does the next one, so nobody has to walk to the computer in between. Start, Space and the arrow keys work too.

* **Step** to the side, to the front or to the back, and the figure does it too, like in a mirror: nearer to the camera is nearer to the front of the cube. The place where you begin is the middle. About 1.5 m to the side and 1.2 m from front to back bring the figure from one end to the other. Who goes further takes the middle along.
* **Yellow blocks** break when a green hand punches them, that is 5 points. The hand has to move, with at least 1 metre per second, and is whiter while it is quick enough. Hands that are held still above the head are no roof.
* **Red blocks** do not break. The hand bounces off and is grey for a moment. They are frames that one can look into, yellow ones are full.
* **Three lives**, the three hearts at the top. A block that hits head, body or legs costs one, whatever its colour, then nothing can hit you for 2 seconds and the figure pulses. Arms cannot be hit. A second is 1 point.
* **How to see the depth.** 0.8 seconds before a block comes in at the top, its mark appears on the floor, in its colour, and fills up until the block is there. The ring on the floor is around your own feet. It turns white as soon as something comes down there.
* The blocks fall with 4 LEDs per second at first and never faster than 7.
* If you leave the picture, the game waits for 15 seconds.
* "Only to the left and right, for small rooms" switches front and back off. The blocks are deeper than any step then. These games count on the same leaderboard.

**Always a way out.** Before the game drops something, it works out from which places one can still get past everything in the air, with steps alone or with steps and one punch at a yellow block that comes down on the body. If the new blocks would close the last way for anybody who has one, with half an LED to spare, it drops others or none. It counts with 0.6 seconds until the first step, 6 LEDs per second to the side and the front, 4.5 to the back, and 0.7 seconds from one punch to the next. In the room these are 0.6, 0.5 and 0.4 metres per second. Red blocks never cover more than a third of the floor at once.

`tests/pose.mjs` measures the same again with the real figure, twice as fine in place and time, in 4 minutes of play at all levels. `node tests/pose.mjs 24` plays longer: about 1900 blocks, and not once was the last way closed. The test also lets somebody play who steps and punches with human delays, for two minutes. Such a player also gets through with 0.8 seconds of delay or with punches that come 0.2 seconds too early or too late. With 1 second, or half as fast on their feet, one of three games ended early, and without any punch it is over after about 45 seconds.

**How the distance is measured.** The camera tells it from the size of the person: the page looks for the place in the room from which head, shoulders, hips and legs all fall on their spots in the picture. Of eleven ways that were compared on a drawn person this was the best, 3.5 cm off on average and 11 cm at worst. The width of the shoulders is useless for somebody who turns, the height of the feet for somebody who crouches or stands behind a desk. In the game the figure was off by less than one layer on average and by up to 1.7 during a step, because it follows a little later. It trembles by less than 0.2 layers. This was not measured with a real person.

**The delay** from a picture of the camera to the picture at the box is about 100 ms on a laptop (Core i7-12700H) and 160 ms with only two of its slow cores, as a stand-in for a weaker device. The camera itself adds some time, which was not measured.

Red, yellow and green are hard to tell apart for about one man in twelve. So yellow is much lighter than red, the green has a little blue in it, the hands are round, and the test measures all colours as colour blind people see them. No part of the picture that is large enough to be a danger flashes more than three times per second, also in the test. The code is `static/dodge.js`. The page gives the preset the figure with `hear({ figure, glide })`: its joints, its place to the side and its distance from the camera.

## Brick breaker

The paddle is right in front of you, the bricks are at the back. Keep the ball in the box and break all bricks. Eight layouts follow each other: wall, pyramid, checkerboard, heart, towers, cube, spiral, crater. After the last one the first comes again.

* **Three balls.** The white lights at the bottom are the balls you have, the one in play too. Space, the button Start or a tap starts the ball, after 8 seconds it starts by itself, so nobody blocks the box by waiting.
* **Points.** The first brick after the paddle is 10 points, the next one of the same flight 20, then 30, 40 and 50 for all others. So it is worth getting the ball behind the wall.
* **Aim.** Where the ball hits the paddle decides where it goes: in the middle straight ahead, at the edge up to 48 degrees to that side.
* **Speed.** A new ball flies 11 LEDs per second and gets faster evenly with time, by 0.3 every second, up to 36. After a lost ball it starts slowly again, a new level does not change it.
* **Extras.** Now and then a pink sign flies out of a brick to the front, catch it with the paddle. Plus: a wider paddle for 20 seconds (9 LEDs instead of 7). Minus: a slower ball. Two dots: a second ball, and only the last one that you lose counts.

**How to see where the ball arrives.** Depth is hard to judge, so 1.5 seconds before the ball is there, four corners appear in the plane of the paddle and close in on the place. When they meet, the ball is there. Bounces off walls and bricks are already counted in, so the corners never move to another place, except if a second ball breaks a brick on the way. The paddle is only a frame, so nothing is hidden behind it.

**Why the paddle is in front and not at the bottom.** A finger that is 8 pixels off is 0.7 LEDs off in the front plane, but 2.5 LEDs on the floor of the box. Seen from the height of the cube, as in front of the real one, it is 5.8 LEDs on the floor. This was calculated for a phone 412 pixels wide.

**Touch.** Drag anywhere on the picture. The paddle moves as the finger does, 1.35 LEDs for each LED, and does not have to be under it: on a phone a finger would cover most of the paddle. It follows with up to 45 LEDs per second, the keys move it with 18. At the edge it turns around at once. Two fingers turn the view, as everywhere.

**Always possible.** A ball that breaks no brick is drawn to one: a little after the first such flight, more after the second, and after three it always hits. So a ball never goes back and forth forever, and every level ends, also for somebody who does not aim at all. No brick is nearer to the paddle than 8 LEDs. So up to 14 LEDs per second every ball can be reached with the keys, wherever it was hit, by somebody who reacts within 0.4 seconds. Later it gets hard: at 24 LEDs per second about one flight in eight is too far away, at 36 one in three, unless you go for the middle of the paddle. `tests/bricks.mjs` checks all of this.

The code is `static/bricks.js`.

## Block stacker

Pieces of three and four blocks sink into a well of 5 x 5 blocks, 6 layers high. Fill a whole layer and it is gone, everything above moves down. When the next piece finds no room at the top, the game is over.

* **Move**: the arrow keys or W A S D. Up is away from you, down is towards you. Hold a key and it goes on.
* **Turn**: E, or the button Turn, turns the piece like on a table, clockwise from above. **Tip**: Q, or the button Tip, tips it over to the back. If there is no room, it moves aside by one block.
* **Drop**: Space, or the button Drop. A piece that sinks by itself can still be moved for 0.6 seconds after it has landed, a dropped one cannot.
* **On the picture**: drag to move, tap to turn, a quick swipe down to drop. The piece goes as far as the finger goes, wherever the finger began, so the hand does not cover it. A line that is a little askew is meant to be straight. The mouse does the same.
* **MIDI**: the half for player 1 moves the piece, the half for player 2 turns it (left and right), tips it (up) and drops it (down). Boost turns and laser drops.
* **Points**: every piece is 1, a full layer 10, two at once 30, three at once 60. 9999 is the most.
* **Speed**: the first piece sinks with 1.6 LEDs per second, every next one is 0.03 faster. That is 3 after 50 pieces and 4.6 after 100.
* **Nine pieces in eight colours**: bar, corner, square, L, T, step, tripod, and a screw with its mirror image in the same colour. The first six are the flat ones, once each. After that every kind comes once before any comes again.

**Why two keys to turn.** An L has 24 positions. With one key that walks through all of them it takes up to 23 presses, 11.5 on average. With Turn and Tip it takes at most 5, 3.1 on average. The flat pieces can be played with Turn alone.

**How to see where it lands.** A white outline shows the place. From above that is enough. From the front, at the height of the cube, as people stand before the real one, three different depths looked almost the same. So the blocks that are as deep in the well as the piece shine, the ones in front of it and behind it step back, and marks in the colour of the piece on the upper and lower edges at the left and right show how deep it is. The shining slice is about four times as bright as the rest.

**Why 5 x 5.** One block is 4 LEDs wide and 3 high, with one dark LED between two pieces. With 6 x 6 and smaller blocks the stack became a jumble from the front, with 4 x 4 there is little to choose.

**How long a game lasts.** Measured with the computer at the controls, 10 games each, with hands that need some time to think for each piece and for each key:

| Hands | Thinking, one key | Pieces | Layers | Points | Minutes |
|---|---|---|---|---|---|
| slow | 2.5 s, 0.4 s | 58 | 6 | 118 | 3.6 |
| average | 1.5 s, 0.3 s | 103 | 12 | 223 | 4.7 |
| quick | 0.8 s, 0.2 s | 175 | 23 | 405 | 5.2 |
| very quick | 0.3 s, 0.12 s | 372 | 51 | 882 | 6.3 |

The best of these games had 1028 points. The computer knows a good place for every piece, so people who play for the first time will be faster at the end. This was not measured with people.

**Calm picture.** A full layer fades in 0.7 seconds, nothing flashes. Whoever hammers on two opposite keys is slowed down to about three steps per second, or the picture would flicker. The colours and the outline can be told apart by colour blind people, `tests/stack.mjs` measures that.

The code is `static/stack.js`.

## Two players on one device

"Two players on this device" splits the picture: each player sees the box from behind the own paddle, orange left and blue right. Orange plays with W A S D, blue with the arrow keys, both at the same time. On a phone or tablet each player drags a finger on the own half. In portrait format the halves lie above each other and the upper one is turned, so two people can sit opposite each other with the device in between. Nothing goes over a network. The game can be sent to the box like every other preset, the figures there turn to the front and to the back.

All controls go through one function, `input(player, what, down)` in `static/app.js`: directions that are pressed and let go, or a position from 0 to 1. Other devices can use it too. A finger, a mouse or any other position moves the paddle at up to 24 LEDs per second, keys at 16.

## Pong for four

One player on each side of the box: orange in front, pink on the right, blue at the back, green on the left. At the real box, stand where your paddle is. Everybody has three lives and loses one when the ball leaves on the own side. A side without lives becomes a wall, the last one wins. If a round takes longer, a second ball joins after 8 seconds and a third one after 18. The lights on the upper edge are the lives. After a lost life the box shows how many are left, in the colour of that side and turned to each side in turn. The number 1 in the colour of the winner ends the game. Each paddle has its own pattern too, for those who cannot tell the colours apart.

"Look for a game of four" leads into the waiting room. Everybody reads "3 of 4 are here, you are number 2", and with four the game begins by itself. "My side of the box" is a wish, the first one gets it. After 3 seconds there is also a button like "Fill the last place with AI": whoever presses it begins the game for all who are there, and the computer plays the empty sides. It also plays for somebody who has hidden the page, is silent for a second or has left, and gives the paddle back when that person returns. If the player who calculates the game leaves, it is over. Only one of the four can send to the box.

**The place in the waiting room** depends on nobody else and on no connection. Everybody tells the relays every 6 seconds since when they have been waiting, and every page sorts the same list by that. A place is lost only by leaving. After 25 seconds without a sign of life somebody is left out, and is back at the old place with the next one. Also somebody who starts the page again within a minute and presses the button again has the old place (the time and the one time key of the search stay in the tab, `sessionStorage`).

**The seats.** The first one in the list offers a seat to the next three. If all three answer, the game begins, otherwise the next ones are asked, or everybody is back in the list, at the same place. If the first one does not do anything for 7 seconds, the second one deals. `static/room.js` is all of that without any network, so `tests/pong.mjs` can let people come, go and fall silent at random.

**The connection.** The game begins at once over the relays (`static/relayed.js`). The host sends one message for the whole table, sealed with a key that came with the seat, 8 times per second, and each guest sends the own paddle as often. In a trial with four pages that were 34 messages per second for all together, spread over the relays. Meanwhile each guest and the host try a direct connection, and use it as long as it works, with 30 messages per second. So the three others can learn the IP address of the host and the host theirs, but the guests not of each other. `static/four.js` has the connections, the sides and who sends.

## Pong against someone else

**Steering.** The arrow keys or W A S D, or a finger or the mouse on the box: the paddle goes to where one points, 1.5 times as fast as with keys, but it never jumps. Beside the box a finger turns the view as always.

"Look for an opponent" is the only press. Whoever waits is paired with somebody else who waits, both see 3, 2, 1, and the game begins. Each player sees the box from behind the own paddle, orange in front, blue at the back.

**How two people find each other.** Everybody who looks says so on the relays every 8 seconds, with a new key for every search. The one with the smaller key invites, the other one says yes or no, and from then on both refuse everybody else. The one who invited confirms with an offer of a direct connection, the other one answers. When the connection is open, both say the number of the game to each other, and only then it starts. If a step takes too long (6 to 10 seconds), both go on looking.

**Nobody waits in vain.** Everybody with another applet open sees "1 person is waiting in Pong. Play" on the picture (`#waits`), one press leads into the search. Whoever looks for one opponent while only somebody for a game of four is there gets the button "Join the game of four". An opponent who does not answer, leaves before the start or does not come to the page does not end the search, it goes on by itself. It also goes on in a hidden page, with a timer in a worker, because browsers slow down the timers of hidden pages. The title of the page then says "Opponent found".

**Wrong clocks.** Relays and other pages refuse what is more than a minute old. So the page asks its own server for the time when it connects (`setClock()` in `online.js`), and corrects its messages if its clock is more than 3 seconds off.

**The game** runs over a direct connection (WebRTC). The one who invited is the host and calculates everything, the other one sends only the paddle, 30 times per second. The guest sees the ball as far ahead as the own paddle needs to get to the host and back, so the delay does not cost the guest the ball. Everything from the other side is checked for type and range, and only 60 messages per second are read.

**Without a direct connection** the game goes over the relays (`static/relayed.js`): if the direct one is not there 5 seconds after both have agreed, or breaks during a game for 2.5 seconds. Both change over as soon as one of them does. Each player sends 8 messages per second instead of 30, each one to two of the five relays in turn, so about 3 per second and relay. They are sealed like the messages of the search. In the tests, with 80 to 250 ms each way and one of twenty messages lost, the ball hardly jumps for the guest, and the paddle of the other one is about one LED behind. Signing a message takes about 6 ms on a laptop, that is why there are not more.

**What others can see**

* Relays: that somebody looks for an opponent, and that two one time keys exchange about five short messages, or 16 per second during a game without a direct connection. The messages are sealed for the two players (ECDH on secp256k1, then AES-GCM), so the network addresses in them cannot be read by others. The keys do not lead to the name on the leaderboard.
* The opponent can learn your IP address, and you theirs. The page says so next to the button.
* Two STUN servers, `stun.cloudflare.com:3478` and `stun.l.google.com:19302`, tell the browser its own public address. They see that address and nothing of the game. They are the list `STUN` in `static/peer.js`.

**On the box.** A game against the computer can be sent like every other preset. If nobody plays yet, "Send to the box" begins one, so the box never shows the computer against itself or the search. Of two players only one can send, because the box alternates between senders: the host decides, the button of the other one is off until the first one stops. Whoever sends a game against the computer while looking goes on sending when an opponent is found, now with the real game. If both were sending, the host goes on and the other page stops. After a game between two people sending goes on too, 5 seconds later with a new game against the computer, until the player stops it or the time is over. The score stands in the box as solid figures, four LEDs deep, for 3 seconds after every point: first readable from the front, then from the back. The final score turns to all four sides. A page that does not send always shows the figures the right way round for its own player.

**What does not work**

* There is no server of our own (TURN) that passes on the game. Two players behind strict networks, often mobile ones, company networks or a guest WLAN that keeps its visitors apart, play over the relays, a little less smoothly. If the relays refuse that many messages, the game ends after 5 seconds of silence.
* During a game the page has to stay in front. If it is hidden, the game waits 20 seconds and then ends. Two tabs of one window can therefore not play against each other, two windows can.
* The host could cheat, because it calculates the game. Pong has no leaderboard.
* Changes to the Pong code count only against the computer. Two players always use the original, so that both have the same rules.

`static/pair.js` is the pairing without any network, `static/peer.js` the direct connection and the check of its messages, `static/relayed.js` the way over the relays, `static/pong.js` the bar below the picture. A preset talks to the other player with `tell(data)` and `hear(data)`.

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

Choose "My drawing" at "Start with". The drawing area is the one of [Draw](tools.md#draw), "Paint in space", with the same tools: brush, eraser, fill, two mirrors, undo and redo. It begins with the first layer, and the slider goes through the box from front to back, from top to bottom or from right to left. A frame in the box shows the layer in hand. You can also draw straight on the box in the picture.

* A tap or a stroke makes cells, and if it begins on a living cell it takes them away. While you draw nothing moves.
* "Let it live" starts the world, "Draw" goes back to the drawing, and so does the next stroke. After the end the same drawing starts again by itself.
* The brush is 2 LEDs wide at the start, because a cell needs neighbours. Measured with rings, hearts and other shapes in the first layer: with 1 LED most drawings are gone after 1 to 5 generations, except in Coral, with 2 LEDs they live for 5 to 22.
* The drawing stays in the browser's storage. It is not sent anywhere, except as light to the box.

The page tells the preset with `hear({ cells, frame, lives })`: the numbers of the living cells, x + 20 y + 400 z, the LEDs of the frame, and whether the world lives.
