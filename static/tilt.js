// Steering by moving the phone. Turned like a steering wheel it goes left and right. Tipped towards you it climbs, away from you it dives, as in an aeroplane.
// Everything is measured against gravity: it is always there and does not drift, so the middle stays the middle. No browser parts in here, tests/tilt.mjs checks it.
import { clamp, steady } from './relief.js';

export const EDGE = 25; // degrees from the middle to the edge
const STILL = 0.02; // how much of the whole way the hands may tremble before the ship moves: 0.3 LEDs
const RAD = Math.PI / 180, degrees = v => Math.asin(clamp(v, -1, 1)) / RAD;

// Which way is down, from the angles of a deviceorientation event: how much of it points to the right, to the top and out of the front of the page.
// angle: how far the page is turned on the device, from screen.orientation
export function gravity({ beta, gamma }, angle = 0) {
  const b = beta * RAD, g = gamma * RAD;
  return turned([Math.cos(b) * Math.sin(g), -Math.sin(b), -Math.cos(b) * Math.cos(g)], angle);
}
function turned([x, y, out], angle) {
  const c = Math.cos(angle * RAD), s = Math.sin(angle * RAD);
  return [x * c - y * s, x * s + y * c, out];
}
function lean([right, up]) { // how far it is turned to the right. Lying flat only the lower side can tell, held upright it is the angle of the wheel, in between both count
  const upright = Math.abs(up);
  return degrees(right) * (1 - upright) + Math.atan2(right, upright) / RAD * upright;
}

export function makeTilt() {
  const calm = steady(3, 12);
  let middle = null, page, side, place; // page: the angle of the page, side: the angle at which the hands hold it, because a page can be locked
  const sideOf = (now, angle) => { // which edge is at the top. Lying flat only the page knows
    const [right, up] = turned(now, angle);
    return angle - (Math.hypot(right, up) > 0.5 ? Math.round(Math.atan2(right, -up) / RAD / 90) * 90 : 0);
  };
  return {
    centre() { middle = null; }, // from here on the middle is where it is held now
    move(event, angle, dt) { // the place for aim(), 0 to 1. dt: seconds since the last event
      const now = calm(gravity(event), Math.max(0.001, dt));
      if (!middle) {
        page = angle; side = sideOf(now, angle);
        const [right, up, out] = turned(now, side), all = Math.hypot(up, out);
        middle = { lean: lean([right, up]), up: up / all, out: out / all };
        place = null;
      } else if (page !== angle) { // from upright to sideways, or somebody steered so far that the page turned. So wait until the hands are there too
        const to = sideOf(now, angle);
        if (Math.abs(lean(turned(now, to)) - middle.lean) < 15) { page = angle; side = to; }
      }
      const g = turned(now, side), tip = degrees(g[2] * -middle.up + g[1] * middle.out); // tip: towards you, seen from the middle
      const to = [lean(g) - middle.lean, -tip].map(v => 0.5 + v / EDGE / 2);
      place = place?.map((v, i) => clamp(v, to[i] - STILL, to[i] + STILL)) ?? to;
      return { x: clamp(place[0]), y: clamp(place[1]) };
    },
  };
}
