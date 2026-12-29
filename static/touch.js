// A press on the picture of the box goes to the code of the preset, if it defines touch({ from, to, on, tap, swipe }).
// from and to are the places where the line of sight goes into the box and out of it, as [x, y, z].
// on: true with the press and whenever the finger moves, false when it lets go. tap: true at the end of a short press that stayed in its place.
// swipe: 'up', 'down', 'left' or 'right' at the end of a quick stroke, as one sees it on the screen, otherwise ''.
// Beside the box, or with two fingers, the view turns as always.
// An entry with drag: true is steered by dragging: a finger counts from the first moment and also beside the box, so it does not have to cover what it moves. The mouse still turns the view there.
import { through } from './sandbox.js';

const WAIT = 90, SHORT = 350, STILL = 14; // milliseconds: a second finger within this time means turning, a longer press is no tap. Pixels a finger may tremble
const QUICK = 300, STROKE = 60; // a stroke that takes longer or is shorter is no swipe. 60 pixels are about 1 cm on a phone

export function createTouch({ canvas, view, send }) {
  let active = false, drag = false, pending = 0, last = null, on = false, start = null; // start: when and where the press began
  const meet = e => { // the line from the eye through the pointer, as far as it is inside of the box
    const ray = view()?.ray(e.clientX, e.clientY), part = ray && (through(ray.from, ray.way) ?? (drag && e.pointerType === 'touch' ? beside(ray.from) : null));
    return part && { from: ray.from.map((v, i) => v + ray.way[i] * part[0]), to: ray.from.map((v, i) => v + ray.way[i] * part[1]) };
  };
  const beside = from => { const far = Math.hypot(...from.map(v => v - 9.5)); return [far - 10, far + 10]; }; // a line that misses the box: the part that is as far away as the box
  const tell = (line, now, tap = false, swipe = '') => send({ ...line, on: now, tap, swipe });
  const begin = () => { pending = 0; on = true; tell(last, true); };
  const stroke = e => { // the direction of a swipe
    const x = e.clientX - start.x, y = e.clientY - start.y, far = Math.max(Math.abs(x), Math.abs(y));
    if (e.timeStamp - start.at > QUICK || far < STROKE || Math.min(Math.abs(x), Math.abs(y)) > far * 0.6) return ''; // too slow, too short or askew
    return far === Math.abs(x) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
  };
  const grip = {
    down(e) {
      const line = meet(e);
      if (!line) return false;
      last = line; start = { at: e.timeStamp, x: e.clientX, y: e.clientY, still: true };
      if (e.pointerType === 'touch' && !drag) pending = setTimeout(begin, WAIT); else begin();
      return true;
    },
    move(e) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > STILL) start.still = false;
      const line = meet(e);
      if (!line) return; // beside the box: the finger stays where it left
      last = line;
      if (on) tell(line, true);
    },
    up(cancelled, e) {
      if (pending) { clearTimeout(pending); pending = 0; if (!cancelled) begin(); }
      if (!on) return;
      on = false;
      tell(last, false, !cancelled && start.still && e.timeStamp - start.at < SHORT, cancelled ? '' : stroke(e));
    },
    hover(e) { canvas.style.cursor = meet(e) ? 'pointer' : ''; },
    turned() {},
  };
  return {
    show(now, drags = false) {
      drag = drags;
      if (active === now) return;
      active = now;
      view()?.grip(now ? grip : null); // lets go of what was held
      canvas.style.cursor = '';
    },
  };
}
