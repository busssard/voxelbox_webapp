# Tests

They run on this computer only: no real box, no public server, no camera.

```shell
node tests/test.mjs    # patterns, Snake, Game of life, text, 3D files
node tests/python.mjs  # every Python example against normal Python, error messages, learning page
node tests/javascript.mjs # every JavaScript example against its Python twin, mistakes in plain words with their line
node tests/camera.mjs  # from a face or a depth map to the LEDs
node tests/pose.mjs    # from a body to the figure in the box, and Block dodge: hits, punches, always a way out, no flicker, colours
node tests/mic.mjs     # from sounds to LEDs: pitches, shapes, silence, loud rooms, no flashes
node tests/draw.mjs    # strokes to LEDs, the bodies they become, undo, links
node tests/send.mjs    # sending straight to the box, with a fake box that has the rules of the real one
node tests/fireflies.mjs # Fireflies: every step as in the Python program it comes from, who sees whom, the delay, the walk, colours, time per picture
node tests/line.mjs    # One line: every pattern is one connected line inside the box, no LED twice where that is promised, the end and the next one, no jumps of light, settings, time per picture
node tests/rocks.mjs   # Spaceship: always a way through, hits, rings, boost, laser, no flicker, colours
node tests/bricks.mjs  # Brick breaker: the ball never skips a brick, a wall or the paddle, points, balls, every level can be finished, extras, keys, finger, knobs, no flicker, colours
node tests/stack.mjs   # Block stacker: pieces, walls, turning where there is no room, landing, full layers, points, the end, finger, knobs, plays by itself, no flicker, colours
node tests/touch.mjs   # a finger or the mouse on the box: taps, swipes, dragging, and that presets without drag get the same as ever
node tests/tilt.mjs    # steering the Spaceship by moving the phone: directions, the middle, trembling hands, no jumps, the delay
node tests/animals.mjs # Fish tank, Rubber ducks, Tiger and lion: everybody stays whole and inside, fish eat, come and hide, the water keeps its amount, ducks come up again, the cat gets from everything to everything else, its paws do not slide and its bones keep their length, nothing jumps, no flashes
node tests/online.mjs  # players, queue and leaderboard, with relays on this computer only
python3 -B tests/test_status.py  # what the box says, and 30 pictures per second whatever happens on that port, with a fake box
node tests/skins.mjs   # every skin has its files, the address wins, the main colours can be read
node tests/midi.mjs    # MIDI messages, layouts, assigning, places and players, without a device
node tests/pong.mjs    # rules of Pong, pairing and refused messages, with relays on this computer only
node tests/sandbox.mjs # Sandbox: amounts, piles, levels, every reaction, light and time per step
```
