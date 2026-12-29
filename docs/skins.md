# Skins

A skin is the look of the page and of the world behind the box. It is chosen below the logo, remembered, and part of the address: `?skin=matrix` can be shared. The address wins over the remembered choice, and only a choice is remembered.

| `?skin=` | Look | World behind the box |
|---|---|---|
| `eighties` | sunset, neon lines, the default (`app.css`) | wireframe landscape with a striped sun |
| `matrix` | green terminal | columns of signs fall all around the box |
| `win98` | grey windows on a teal desktop, a taskbar with a clock. Drawn by ourselves, it does not come from Microsoft | pipes that grow through the dark |
| `circuit` | a white circuit board: black print, gold pads, a chip for whatever is chosen | the board that drives the box. The box is its only lamp, so every part throws a shadow. 20 chips, 20 lines and 400 pads, as in the real one |
| `mainframe` | a colour terminal around 1980, on black glass. Only what counts right now is on paper: the chosen tile is a punched card, the big signs come out of a printer | a machine hall with red cabinets, lamps, tape drives and a printer. One tile of the raised floor is up, because the box is just being connected |

**Add one:** a line in `static/skins.js` and a file `static/skins/<id>.css`.

```js
night: { name: 'Night' },
```
```css
:root[data-skin=night] {
  --hall: #000; --panel: #111; --text: #eee; /* and so on, all of them are at the top of app.css */
  .quiet { border-radius: 20px; } /* everything else goes in here too */
}
```

The variables alone already make a complete skin, also for panels that are added later. The file is loaded only when the skin is chosen. Fonts go to `static/fonts` with their licence, never from another site.

A world of its own is optional: `night: { name: 'Night', world: './skins/night.js' }`. It is a module like `landscape.js` that exports

* `LINES`, the colours of the strands, rods and trusses of the box,
* `createWorld(gl, program, line, buffer)`, which returns a function that draws the background of one picture. It gets the camera, the mean colour of the LEDs (`room`) and a time that stands still for people who want less motion (`moved`),
* `dress()` if it needs something extra on the page, like the clock. It returns a function that takes it away again.

**The function keys of Mainframe.** The line at the bottom edge shows keys for buttons that the page has anyway: F2 the front view, F4 send and stop, F7 and F8 the tile before and after, F9 pause in a game. They work only in this skin and in windows that show the line, so not on phones. F1, F3, F5, F6, F11 and F12 stay with the browser. The status line below says what your job does in the queue, and in which line and column the mouse is.

**Time to draw.** Milliseconds for the world alone and for the whole picture of 1010 x 822 pixels, drawn by the processor instead of a graphics card (SwiftShader on a Core i7-12700H that had other work too, in the middle of 20 and 12 pictures). So only the comparison counts, a graphics card is much faster. The last two columns: how bright the world is while all LEDs are white, where 100 % is the brightest LED.

| Skin | World | Whole picture | In the mean | Brightest point |
|---|---|---|---|---|
| Eighties | 9.6 | 66 | 19 % | 66 % |
| Matrix | 14.8 | 71 | 7 % | 50 % |
| Windows 98 style | 17.7 | 73 | 2 % | 35 % |
| Circuit board | 11.1 | 67 | 24 % | 56 % |
| Mainframe | 10.7 | 67 | 15 % | 33 % |

A world with many kinds of surfaces is quicker with a small program for each kind than with one program that asks at every pixel what it draws: 11 instead of 32 ms for Mainframe.

**Rules for every skin**

* The LEDs are drawn after the world by `view.js` and are the same in every skin. Nothing in a skin changes what is sent. The world stays darker than the LEDs.
* The picture stays dark, also in a light skin: set light text colours on `.stage` again.
* Text has a contrast of at least 4.5 to 1, the focus of the keyboard can be seen, and nothing flashes.
* The four coloured keys of Snake keep their colours, they explain the lights around its head. The handle of the 3D model stays yellow, the text calls it that.
