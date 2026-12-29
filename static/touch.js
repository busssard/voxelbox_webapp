// A press on the picture of the box goes to the code of the preset, if it defines touch({ from, to, on, tap }).
// from and to are the places where the line of sight goes into the box and out of it, as [x, y, z].
// on: true with the press and whenever the finger moves, false when it lets go. tap: true at the end of a short press that stayed in its place.
// Beside the box, or with two fingers, the view turns as always.
import { through } from './sandbox.js';

const WAIT = 90, SHORT = 350, STILL = 14; // milliseconds: a second finger within this time means turning, a longer press is no tap. Pixels a finger may tremble

export function createTouch({ canvas, view, send }) {
  let active = false, pending = 0, last = null, on = false, start = null; // start: when and where the press began
  const meet = e => { // the line from the eye through the pointer, as far as it is inside of the box
    const ray = view()?.ray(e.clientX, e.clientY), part = ray && through(ray.from, ray.way);
    return part && { from: ray.from.map((v, i) => v + ray.way[i] * part[0]), to: ray.from.map((v, i) => v + ray.way[i] * part[1]) };
  };
  const begin = () => { pending = 0; on = true; send({ ...last, on: true, tap: false }); };
  const grip = {
    down(e) {
      const line = meet(e);
      if (!line) return false;
      last = line; start = { at: e.timeStamp, x: e.clientX, y: e.clientY, still: true };
      if (e.pointerType === 'touch') pending = setTimeout(begin, WAIT); else begin();
      return true;
    },
    move(e) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > STILL) start.still = false;
      const line = meet(e);
      if (!line) return; // beside the box: the finger stays where it left
      last = line;
      if (on) send({ ...line, on: true, tap: false });
    },
    up(cancelled, e) {
      if (pending) { clearTimeout(pending); pending = 0; if (!cancelled) begin(); }
      if (!on) return;
      on = false;
      send({ ...last, on: false, tap: !cancelled && start.still && e.timeStamp - start.at < SHORT });
    },
    hover(e) { canvas.style.cursor = meet(e) ? 'pointer' : ''; },
    turned() {},
  };
  return {
    show(now) {
      if (active === now) return;
      active = now;
      view()?.grip(now ? grip : null); // lets go of what was held
      canvas.style.cursor = '';
    },
  };
}
