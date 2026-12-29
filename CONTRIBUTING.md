# Join in

Nice that you are here. This page explains how your idea gets into the cube. Questions are welcome too: open an [issue](https://github.com/busssard/voxelbox_webapp/issues) and just ask.

## Your first animation in five minutes

You need nothing but a browser.

1. Open https://busssard.github.io/voxelbox_webapp/ and choose the tile **JavaScript** in the group Dev.
2. Replace the code in the window with this, or load an example from the list above it:

   ```js
   // A floor of light that goes up and down.
   function voxel(x, y, z, t) {
     const floor = 9.5 + 9 * Math.sin(t);
     if (Math.abs(y - floor) < 1) return hsv(x / 20 + t / 10, 1, 1);
   }
   ```

3. Change something and watch. The picture follows while you type.

That is all there is to it: the page asks your function for each of the 8000 LEDs, 30 times per second, which colour it has.

* `x` goes from left to right, `y` from top to bottom, `z` from front to back, each from 0 to 19. `t` is the time in seconds.
* You return `[red, green, blue]`, each from 0 to 1, or nothing for a dark LED. `hsv(hue, saturation, value)` makes a colour of the rainbow.

All other tiles show their code as well. Changing one of them is a good way to learn, "Undo my changes" brings it back.

## Make it part of the page

1. **Fork** this repo on GitHub and clone your fork.
2. Start it with `python3 server.py`. It opens the page, and the page reloads by itself when you save a file.
3. Add your animation to the list in `static/patterns.js`:

   ```js
   { id: 'lift', name: 'Lift', group: 'Geometry', code: `// A floor of light that goes up and down.
   function voxel(x, y, z, t) {
     const floor = 9.5 + 9 * Math.sin(t);
     if (Math.abs(y - floor) < 1) return hsv(x / 20 + t / 10, 1, 1);
   }` },
   ```

   `group` is the heading its tile stands under: `Games`, `Interactive`, `Geometry`, `Text` or `Dev`. The tile with its small picture appears by itself. Sliders, lists, text fields, colours, keys and scores are possible too, see [docs/presets.md](docs/presets.md).
4. Run the main test, it checks that every animation works and is fast enough: `node tests/test.mjs` (Node 22 or newer).
5. Commit, push, and open a **pull request**. A sentence about what it shows is enough, a picture is even better.

Long code gets its own file, as in `static/rocks.js` or `static/fireflies.js`. A game with a leaderboard, a tool with its own buttons, or something with a camera: [docs/howto-applet.md](docs/howto-applet.md) goes through every kind step by step.

## What helps to get it in quickly

None of this is a hurdle. If something is missing, we finish it together.

* **One idea per pull request.** Small ones are looked at first.
* **It looks good on the real cube**: 20 LEDs are few, so big shapes and clear colours win. Black is empty air.
* **Mind the light.** Quick flashing of large areas can harm people. Try to stay at three flashes per second or below.
* **It is fast enough**: 30 pictures per second, also on a phone. The test tells you.
* **No other servers and no libraries**, please. The page should work anywhere, and nobody's data should go anywhere.
* **Simple English** in all texts, so that children and people from everywhere can follow.
* A test of your own is great for games and for anything with rules. `tests/fireflies.mjs` is a good example.

If a test fails and you do not know why, open the pull request anyway and say so.

## Your name stays with it

You stay the author in the history of the repo, and new contributors are thanked in the [README](README.md).

The page is under the [MIT licence](LICENSE). With a pull request you agree that your part is under the same licence. If you bring something made by others, a font or a model for example, say where it comes from and what its licence is.

## No code, but still useful

* Try the page on your phone, above all on an iPhone, and tell us what is awkward.
* Take a photo or a video of your animation in the real cube.
* Suggest a game, a look or a word that is easier to understand.
