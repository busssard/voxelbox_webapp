// node tests/tilt.mjs. Checks steering by moving the phone: the directions however it is held, the middle, trembling hands, no jumps, the delay.
import { ROCKS } from '../static/rocks.js';
import { makeTilt, gravity, EDGE } from '../static/tilt.js';

let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const HZ = 60, RAD = Math.PI / 180;

// A phone in the hands of somebody. The room: x to the right, y away from the player, z up. The phone lying flat has the same axes.
const times = (a, b) => a.map(row => [0, 1, 2].map(j => row.reduce((s, v, k) => s + v * b[k][j], 0)));
const spin = ([i, j], d) => { const m = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], c = Math.cos(d * RAD), s = Math.sin(d * RAD); m[i][i] = m[j][j] = c; m[i][j] = -s; m[j][i] = s; return m; };
// up: 0 lies flat, 90 stands upright, more leans towards the player. wheel: turned like a steering wheel. roll: the right side goes down. page: turned to the left by this, and the page along with it
const hold = ({ up = 55, wheel = 0, roll = 0, page = 0 }) => times(spin([2, 0], roll), times(spin([1, 2], up), spin([0, 1], page - wheel)));
function angles(m) { // what the browser says about it: beta and gamma, by the rules of the W3C
  const [a, b, c] = m[2], s = Math.sign(c) || 1;
  return { beta: Math.atan2(b, s * Math.hypot(a, c)) / RAD, gamma: Math.atan2(-a * s, Math.abs(c)) / RAD };
}
function hands(from, page = from.page ?? 0) { // somebody who takes the phone into the hands like this. do() moves them, for some seconds, and gives the last place
  const tilt = makeTilt(), go = (how, angle = page) => tilt.move(angles(hold(how)), angle, 1 / HZ);
  go(from);
  return { tilt, go, do: (how, seconds = 1, angle = page) => { let to; for (let i = 0; i < seconds * HZ; i++) to = go(how, angle); return to; } };
}
const show = ({ x, y }) => `${x.toFixed(2)} ${y.toFixed(2)}`, near = (a, x, y, most = 0.03) => Math.abs(a.x - x) < most && Math.abs(a.y - y) < most;
const HELD = [0, 20, 40, 55, 70, 90, 110], PAGES = [0, 90, 180, 270]; // flat on the hand to leaning over the head, and the four ways a page can be turned

// 1. Directions
{
  const wrong = [], ways = { 'right side down': [{ roll: EDGE }, 1, 0.5], 'left side down': [{ roll: -EDGE }, 0, 0.5], 'towards you': [{ tip: EDGE }, 0.5, 0], 'away from you': [{ tip: -EDGE }, 0.5, 1] };
  for (const up of HELD) for (const page of PAGES) for (const name in ways) {
    const [{ roll = 0, tip = 0 }, x, y] = ways[name], to = hands({ up, page }).do({ up: up + tip, roll, page });
    if (!near(to, x, y)) wrong.push(`${name}, held at ${up}, page at ${page}: ${show(to)}`);
  }
  check(`${EDGE} degrees reach each edge, however it is held`, !wrong.length, wrong.length ? wrong.slice(0, 5).join('; ') : `${HELD.length} ways to hold it, page turned by ${PAGES.join(', ')}`);
  const wheel = up => hands({ up }).do({ up, wheel: EDGE }), need = up => { let d = 0; while (hands({ up }).do({ up, wheel: d }).x < 0.97 && d < 90) d++; return d; };
  check('the steering wheel too, from a phone held at 40 degrees on', PAGES.every(page => near(hands({ page, up: 90 }).do({ up: 90, page, wheel: EDGE }), 1, 0.5) && near(hands({ page, up: 90 }).do({ up: 90, page, wheel: -EDGE }), 0, 0.5)) && [40, 55, 70].every(up => wheel(up).x > 0.88),
    `degrees to the edge: ${[90, 70, 55, 40, 30].map(up => `${need(up)} held at ${up}`).join(', ')}`);
  const half = hands({}).do({ up: 55 + EDGE / 2, roll: -EDGE / 2 });
  check('half the angle is half the way, both at once', near(half, 0.25, 0.25, 0.05), show(half));
  const [right, up, out] = gravity(angles(hold({ up: 0 })));
  check('lying flat, down is behind the phone', Math.abs(right) < 1e-9 && Math.abs(up) < 1e-9 && Math.abs(out + 1) < 1e-9);
}

// 2. The middle
{
  const wrong = [];
  for (const up of HELD) for (const roll of [-20, -8, 0, 15]) for (const page of PAGES) { const at = { up, roll, page }, to = hands(at).do(at); if (!near(to, 0.5, 0.5, 1e-6)) wrong.push(`${up} ${roll} ${page}: ${show(to)}`); }
  check('the middle is how it was held at the start', !wrong.length, wrong[0] ?? `${HELD.length * 16} ways to hold it, also crooked`);
  const h = hands({}), off = h.do({ up: 70, roll: 12 }); h.tilt.centre(); const again = h.do({ up: 70, roll: 12 }), right = h.do({ up: 70, roll: 12 + EDGE });
  check('it can be set again', off.x > 0.7 && off.y < 0.25 && near(again, 0.5, 0.5, 1e-6) && near(right, 1, 0.5), `${show(off)}, then ${show(again)}`);
  const locked = [90, 270].every(side => { const l = hands({ up: 60, page: side }, 0); return near(l.do({ up: 60, page: side, roll: EDGE }), 1, 0.5) && near(l.do({ up: 60 + EDGE, page: side }), 0.5, 0); });
  check('held sideways while the page is locked upright, right is still right', locked);
}

// 3. From upright to sideways while playing. The page follows half a second later
{
  const turnTo = (page, from, h) => { let to; for (let i = 0; i <= 30; i++) to = h.go({ up: 55, page: page * i / 30 }, from); return to; };
  const ends = [90, -90].map(page => { const h = hands({}); turnTo(page, 0, h); h.do({ up: 55, page }, 0.5, 0); const mid = h.do({ up: 55, page }, 0.5, (page + 360) % 360); return near(mid, 0.5, 0.5) && near(h.do({ up: 55, page, roll: EDGE }, 1, (page + 360) % 360), 1, 0.5) && near(h.do({ up: 55 + EDGE, page }, 1, (page + 360) % 360), 0.5, 0); });
  check('turned from upright to sideways while flying', ends.every(Boolean), 'to both sides, the middle stays');
  const h = hands({}), far = h.do({ up: 55, wheel: 55 }), turned = h.do({ up: 55, wheel: 55 }, 0.5, 270), back = h.do({ up: 55 }, 0.5, 270), last = h.do({ up: 55 }, 0.5);
  check('the ship stays where it is if the page turns because somebody steers too far', far.x === 1 && turned.x === 1 && near(back, 0.5, 0.5) && near(last, 0.5, 0.5), [far, turned, back, last].map(show).join(', '));
}

// 4. No jumps, and always a place
{
  let most = 0, where = '';
  for (const up of HELD) for (const page of PAGES) for (const turn of ['up', 'wheel', 'roll']) for (const more of [0, 20]) { // once around, a degree at a time, straight and crooked
    const h = hands({ up, page }); let was = h.do({ up, page, roll: more });
    for (let d = 0; d <= 360; d++) {
      const how = { up, page, roll: more }; how[turn] = (how[turn] ?? 0) + d;
      const to = h.go(how), step = Math.max(Math.abs(to.x - was.x), Math.abs(to.y - was.y));
      if (!(step <= most)) { most = step; where = `${turn} ${d} from ${up}, page ${page}`; } // also if it is no number
      was = to;
    }
  }
  check('once around in every direction, and no jump', most < 0.12, `at most ${most.toFixed(3)} of the way per degree (${where}), one degree is ${(1 / EDGE / 2).toFixed(3)}`);
  let seed = 5, bad = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 2000; i++) { const h = hands({ up: rnd() * 360, wheel: rnd() * 360, roll: rnd() * 360 }), to = h.tilt.move({ beta: rnd() * 360 - 180, gamma: rnd() * 180 - 90 }, PAGES[i % 4], i % 3 / 100); if (!(to.x >= 0 && to.x <= 1 && to.y >= 0 && to.y <= 1)) bad++; }
  check('any angles give a place in the box', !bad, '2000 wild ones, some at the same moment');
}

// 5. Trembling hands and the delay, in the real game
{
  const game = () => new Function('dist', 'say', 'score', 'digits', ROCKS + ';return { start, frame, aim, ship, MOVE, clear() { things = []; end = 1e9; } };')((x, y, z, a, b, c) => Math.hypot(x - a, y - b, z - c), () => {}, () => {}, () => []);
  let jumps = 0, places = 0;
  for (let k = 0; k < 24; k++) { // a hand trembles 9 to 11 times per second. A whole second per place, two LEDs are gone through in steps
    const g = game(), h = hands({}); g.start(true, 7); g.clear(); let led = null;
    for (let i = 0; i < 4 * HZ; i++) {
      const t = i / HZ, shake = 0.6 * Math.sin(t * 57 + k) + 0.4 * Math.sin(t * 69), calm = 0.02 * Math.sin(i * i);
      g.aim(h.go({ up: 55 + k / 4 + shake, roll: k / 4 - 3 + shake + calm }));
      if (i % 2) g.frame(t, 2 / HZ);
      const now = Math.round(g.ship.x) + Math.round(g.ship.y) * 20;
      if (t > 1) { jumps += now !== led; places++; }
      led = now;
    }
  }
  check('trembling by a degree does not move the ship', !jumps, `${jumps} steps in ${places / HZ} seconds, at 24 places, one LED is ${(EDGE * 2 / 15).toFixed(1)} degrees`);

  const soft = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u)), later = [], filter = [];
  for (const leds of [2, 4, 7]) for (const seconds of [0.15, 0.2, 0.3]) { // a hand that takes this long, against a key pressed at the moment it begins
    const g = game(), h = hands({}), deg = leds / 15 * 2 * EDGE; g.start(true, 7); g.clear(); g.aim({ x: 0.5, y: 0.5 }); let there = null, half = null;
    for (let i = 0; there === null; i++) { const p = h.go({ roll: deg * soft(i / HZ / seconds) }); if (half === null && (p.x - 0.5) * EDGE * 2 >= deg / 2) half = i / HZ - seconds / 2; g.aim(p); g.frame(0, 1 / HZ); if (g.ship.x >= 9.5 + leds - 0.5) there = (i + 1) / HZ; }
    filter.push(half * 1000); later.push((there - (leds - 0.5) / g.MOVE) * 1000);
  }
  check('little delay', Math.max(...filter) <= 50 && Math.max(...later) <= 200, `the calculation takes ${Math.round(Math.min(...filter))} to ${Math.round(Math.max(...filter))} ms. The ship arrives ${Math.round(Math.min(...later))} to ${Math.round(Math.max(...later))} ms later than with a key, because hands need 150 to 300 ms`); // tests/rocks.mjs leaves this much time
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
