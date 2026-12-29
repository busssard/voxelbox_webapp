# Play with a MIDI controller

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
| Knob 1, fader 1 | position of player 1, left and right, up and down: the paddle in Pong and Brick breaker, the piece in Block stacker, the ship in Spaceship |
| Forward, Rewind | boost and laser in Spaceship, turn and drop in Block stacker |
| M 7, R 6, R 7, R 8 | player 2 up, left, down, right. In Block stacker they tip, turn and drop the piece |
| Knob 8, fader 8 | position of player 2 |
| Cycle | pause |
| Fader 2, 3, 4 | speed (not in the games, they have their own), brightness, colour |
| Fader 5, 6 | size and turns per minute of a 3D model |
| Knob 5, 6, 7 | turn, tilt, roll a 3D model, in steps of 5 degrees |
| Track ◀ ▶ | the pattern before, the next one |
| S 1 to 8, then M 1 to 6, then R 1 to 5, then Marker set, Marker ▶ and M 8 | the first 22 patterns in the order of the page. The last ones, for people who write code, have no button: Track ▶ gets there |

**Every other device**

| Control | What it does |
|---|---|
| Keys C, D, E and the black ones between them | left, down, right and up. Below middle C for player 1, from middle C on for player 2 |
| Key G | pause |
| Keys A and B | laser and boost in Spaceship |
| Pads 36 to 51 on channel 10, four in a row from the bottom left | the first three of the bottom row are left, down, right, the fourth is pause. In the row above the second one is up, the third and fourth are laser and boost in Spaceship. The two rows above that are the same for player 2 |
| Knobs with the control numbers 1 to 8, 21 to 28 or 70 to 77, as on many small devices | position left and right, position up and down, speed, brightness, colour, size, and the position of player 2 |
| Pitch wheel | position up and down |
| Program 1, 2, 3 | the patterns in the order of the page |

**Assign a control.** Choose in the list what it should do, then move a knob or press a key. In brackets the list shows which controls do it already. "Switch a control off" is at the end of the list. This is saved in the browser for this device, "Back to the default layout" undoes all of it.

**Two players.** With one device each player has one half of it. As soon as a second one is used, the first belongs to player 1 and the second to player 2. The list next to the name of the device changes that. Whoever plays alone can use both halves. In Block stacker the first half moves the piece and the second one turns it.

**Good to know**

* A fader that stands somewhere else than the setting on the page does not jump there, it glides there in a third of a second. The paddles of Pong go straight to their place, one and a half times as fast as with keys.
* Tested in Chromium with a simulated device. A real nanoKONTROL2 was found and opened there, but nobody has moved its controls yet. Not tested in Firefox.
* However many messages arrive, everything changes at most once per picture.
* Knobs that turn without an end and send steps instead of places do not work, and the fine half of 14 bit controls is ignored. The page sends nothing to the device, so its lights stay as they are.
* While two people play Pong the buttons for patterns do nothing, so nobody ends the game by accident.
* Where the numbers come from: Korg's manuals do not list the factory numbers. The ones here are the same in two independent programs, [NanoKontrol2 for SuperCollider](https://github.com/davidgranstrom/NanoKontrol2) and [Overtone](https://github.com/overtone/overtone/blob/master/src/overtone/device/midi/nanoKONTROL2.clj), and faders, knobs, S, M and R are the same in `util/KorgKontrol2.py` of the VoxelBox repo. That one has 113 to 118 for the transport buttons, those work too.

`static/midi.js` knows about MIDI, it is loaded when somebody opens the panel or has connected a device before. The games know nothing of it: everything goes through `input(player, what, down)` in `static/app.js`.
