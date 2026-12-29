# VoxelBox web app

Make light in a cube of 8000 LEDs, from your browser or your phone.

The [VoxelBox](https://codeberg.org/VoxelBox/voxelbox) is a real cube with 20 x 20 x 20 LEDs. On this page you try out animations and games in a preview, and one press sends them to the real thing.

**Try it now, nothing to install: https://busssard.github.io/voxelbox_webapp/**

| ![A swarm of fireflies](docs/img/fireflies.jpg) | ![A flight through rocks](docs/img/spaceship.jpg) | ![The sound of a voice](docs/img/microphone.jpg) |
|---|---|---|
| Fireflies that find a common rhythm | Spaceship, with boost and laser | Your voice runs through the cube |

## What you can do

* **Play**: Snake, Pong for one, two or four people, Brick breaker, Block stacker, Spaceship, which you steer on a phone by moving the phone itself, and Block dodge, where your body is the controller.
* **Bring yourself in**: your face or your whole body through the camera, your voice through the microphone, a drawing with your finger, a sandbox with water and lava, or the first cells of a Game of life.
* **Look**: a tesseract, waves, rain, a swarm of fireflies, or your own 3D model or scan.
* **Write**: a text in big letters, or a clock that turns to every side.
* **Program**: change the code of any animation while it runs, or learn it from the start in Python with [Code the cube](https://busssard.github.io/voxelbox_webapp/learn.html), made for people from 13 on.

Everything in detail: [docs/features.md](docs/features.md)

## Join in

You have an idea for the cube? Wonderful, this page grows by such ideas. You do not have to be a professional, and small things are welcome:

* **Build an animation.** Your first one takes about five minutes, without installing anything. [CONTRIBUTING.md](CONTRIBUTING.md) shows how.
* **Tell us what is broken or missing** in an [issue](https://github.com/busssard/voxelbox_webapp/issues). A sentence and a photo are enough.
* **Try it on your device.** Reports from real phones, iPhones above all, and from MIDI controllers help a lot, because much of it was only tested on a computer.

Thank you to everybody who has added something: [cuichi23](https://github.com/cuichi23) built the fireflies.

## Run it on your computer

```shell
git clone https://github.com/busssard/voxelbox_webapp.git
cd voxelbox_webapp
python3 server.py                          # opens http://127.0.0.1:8020
python3 server.py --box 192.168.1.50:5005  # another box
```

It needs Python 3.9 or newer and a browser with WebGL2, nothing else. The server only listens on your own computer. The page reloads by itself when you change a file.

## Find your way

| You want to | Look here |
|---|---|
| add an animation, a game or a tool | [CONTRIBUTING.md](CONTRIBUTING.md), then [docs/howto-applet.md](docs/howto-applet.md) and [docs/presets.md](docs/presets.md) |
| understand how it all works | [docs/architecture.md](docs/architecture.md), and why it is so: [docs/decisions.md](docs/decisions.md) |
| use another box, other ports or your own fork | [docs/howto-box-and-ports.md](docs/howto-box-and-ports.md) |
| build a bigger cube, 40 x 40 x 40 for example | [docs/howto-40x40x40.md](docs/howto-40x40x40.md) |
| know how a game or the Game of life works | [docs/games.md](docs/games.md) |
| know how the camera, the microphone, drawing, the sandbox or Python work | [docs/tools.md](docs/tools.md) |
| send to the box from your own program, or understand the queue | [docs/box.md](docs/box.md) |
| make a new look for the page | [docs/skins.md](docs/skins.md) |
| use a MIDI controller | [docs/midi.md](docs/midi.md) |
| run the tests | [docs/tests.md](docs/tests.md) |
| know where fonts, models and ideas come from | [docs/sources.md](docs/sources.md) |
| see everything | [docs/README.md](docs/README.md) |

The code is plain JavaScript and one Python file, without a framework and without a build step. What you see in `static/` is what runs. Working with an AI assistant? Let it read [CLAUDE.md](CLAUDE.md) first.

## Good to know at the box

* The box gives everybody a turn of about 30 seconds. If somebody waits behind you, the page makes room after one minute.
* Pictures of your camera and the sound of your microphone stay on your device. Only the colours of the LEDs go to the box, and only after you press "Send to the box".
* Scores, player names and the number of players go through public servers run by others, see [docs/box.md](docs/box.md#players-queue-and-leaderboard).

## Licence

[MIT](LICENSE), the same as the [VoxelBox](https://codeberg.org/VoxelBox/voxelbox) itself: use it, change it, pass it on, as long as the licence text stays with it.

It covers our own code and texts. Fonts, 3D models and the software that finds faces and bodies come from others and keep their own licences, see [docs/sources.md](docs/sources.md). The phoenix is not covered.
