// The code of the preset Fish tank in patterns.js. It runs in engine.js like every other pattern and can be changed in the page.
import { WATER } from './water.js';

export const FISHTANK = `// Fish tank: a clownfish, an angelfish, a ray and a swarm of small ones. Tap on the box and food falls into the water there.
// Hold a finger still and they come to look at it. Knock three times quickly and they hide.
// Every fish swims by itself: it turns to where it wants to go, not faster than a fish can, and its tail beats as fast as it swims.
${WATER}
const TOP = 1, FLOOR = 18; // the calm water and the sand, y runs from top to bottom
const DAY = 80, NIGHT = 40, DUSK = 12; // seconds
const LOOK = 0.6, KNOCK = 0.9, AFRAID = 3, CALM = 6; // seconds: a finger that stays so long is interesting, three taps within this time are a knock, how long they hide, and how long nothing frightens them after that
const TURN = 2 * Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a);
const line = (points, u) => { // a value between the points of a list [place, value]
  let i = 1;
  while (i < points.length - 1 && points[i][0] < u) i++;
  const [a, b] = [points[i - 1], points[i]];
  return mix(a[1], b[1], clamp((u - a[0]) / (b[0] - a[0])));
};

// The kinds. All along the fish, from 0 at the end of the tail to 1 at the nose: how high and how wide it is in LEDs, counted from the middle, and how high its thin fins are.
// pace: LEDs per second. agile: turns per second. deep: where it likes to be. paint(u, v) gives the colour, v is from -1 at the belly to 1 at the back
const ORANGE = [1, 0.3, 0.02], WHITE = [0.95, 0.95, 1], BLUE = [0.1, 0.3, 1], YELLOW = [1, 0.75, 0.05], CYAN = [0.1, 0.85, 1], RED = [1, 0.1, 0.12], VIOLET = [0.55, 0.3, 1];
const KINDS = {
  clown: { long: 9.5, pace: 2, agile: 0.22, deep: [8, 13], beat: 0.9, bend: 0.1,
    high: [[0, 1.9], [0.12, 1.5], [0.2, 0.9], [0.45, 2.3], [0.68, 2.6], [0.88, 1.7], [1, 0.6]], wide: [[0, 0.5], [0.2, 0.6], [0.6, 1.6], [0.9, 1.2], [1, 0.5]], fins: [[0.28, 0], [0.42, 3.4], [0.68, 3.5], [0.8, 0]],
    paint: (u, v) => (u > 0.86 && u < 0.95 && v > 0 && v < 0.7 ? null : [0.24, 0.5, 0.77].some(at => Math.abs(u - at) < 0.055) ? WHITE : ORANGE) },
  angel: { long: 7, pace: 1.3, agile: 0.16, deep: [6, 9], beat: 0.5, bend: 0.06,
    high: [[0, 1.2], [0.12, 1], [0.2, 0.6], [0.5, 2.5], [0.68, 2.6], [0.88, 1.2], [1, 0.4]], wide: [[0, 0.45], [0.6, 1], [1, 0.45]], fins: [[0.02, 0], [0.12, 4.6], [0.35, 4], [0.62, 0]],
    paint: (u, v) => (Math.abs(v) > 1.2 ? BLUE : [0.32, 0.58, 0.84].some(at => Math.abs(u - at) < 0.07) ? BLUE : YELLOW) },
  ray: { long: 8, pace: 1.8, agile: 0.16, deep: [15.2, 16.4], beat: 0.45, bend: 0.05, wings: 4.2, high: [[0, 0.5], [1, 0.8]], fins: [[0, 0], [1, 0]],
    wide: [[0, 0.5], [0.42, 0.5], [0.52, 2.2], [0.68, 4.2], [0.85, 2.6], [1, 0.7]], paint: (u, v, w) => (u > 0.5 && (Math.round(w) + Math.round(u * 8)) % 3 === 0 ? CYAN : VIOLET) },
  small: { long: 3.4, pace: 3.4, agile: 0.55, deep: [3.5, 15.5], beat: 2, bend: 0.13,
    high: [[0, 0.8], [0.25, 0.5], [0.6, 0.85], [1, 0.5]], wide: [[0, 0.5], [1, 0.55]], fins: [[0, 0], [1, 0]], paint: u => (u < 0.4 ? RED : CYAN) },
};
const ORDER = ['clown', 'small', 'small', 'small', 'ray', 'small', 'small', 'angel', 'small', 'small', 'small', 'small', 'small', 'small', 'clown', 'small', 'small', 'small', 'small', 'small']; // who comes when there are more fish

const light = new Float32Array(24000), fish = [], food = [], bubbles = [];
const finger = { on: false, at: [9.5, 9.5, 1], still: 0, shine: 0, keys: new Set(), left: 0 }; // still: seconds it stays in its place. left: how long the keys keep it alive
let clock = 0, day = 1, taps = [], brave = 0, meal = rnd(25, 40), air = 1, told = false; // brave: until when nothing frightens them. meal: when some food falls by itself

function hatch(name, i) {
  const kind = KINDS[name], first = { clown: [7, 11, 8, 0.15], angel: [13, 7, 13, 3.3], ray: [13, 16, 11, 0.3] }[name];
  const start = i < 14 && first, [x, y, z, yaw] = start || [rnd(4, 15), rnd(...kind.deep), rnd(4, 15), rnd(0, TURN)];
  return { kind, name, at: [x, y, z], yaw, tilt: 0, turn: 0, pace: kind.pace, phase: rnd(0, TURN), swing: 1, goal: start ? [clamp(x + Math.cos(yaw) * 9, 3, 16), y, clamp(z + Math.sin(yaw) * 9, 3, 16)] : null, until: clock + 6, fear: 0, rest: 0, own: rnd(-1, 1) };
}
const nose = (f, far = f.kind.long / 2) => [f.at[0] + Math.cos(f.yaw) * Math.cos(f.tilt) * far, f.at[1] + Math.sin(f.tilt) * far, f.at[2] + Math.sin(f.yaw) * Math.cos(f.tilt) * far];

function frame(t, dt) {
  clock += dt;
  const n = Math.round(options.fish);
  while (fish.length > n) fish.pop();
  while (fish.length < n) fish.push(hatch(ORDER[fish.length % ORDER.length], fish.length));
  const inTurn = clock % (DAY + NIGHT + 2 * DUSK), want = options.light === 'day' ? 1 : options.light === 'night' ? 0 : clamp(inTurn < DAY + DUSK ? 1 - (inTurn - DAY) / DUSK : (inTurn - DAY - DUSK - NIGHT) / DUSK);
  day += clamp(want - day, -dt / 2, dt / 2);
  hand(dt);
  for (let part = Math.ceil(dt * 30), i = 0; i < part; i++) swim(dt / part);
  feed(dt);
  if (Math.random() < dt * 0.8) dent(rnd(0, 19), rnd(0, 19), rnd(-3, 3), 2.5); // a little wind
  flow(dt);
  draw();
}

// What people do
function hand(dt) {
  const [x, y] = ['left right', 'up down'].map(pair => { const [a, b] = pair.split(' '); return finger.keys.has(b) - finger.keys.has(a); });
  if (x || y) { finger.at = [clamp(finger.at[0] + x * 9 * dt, 1, 18), clamp(finger.at[1] + y * 9 * dt, 3, 17), 1]; finger.left = 5; finger.still = 0; }
  finger.left -= dt; finger.still += dt;
  const on = finger.on || finger.left > 0;
  finger.shine += clamp((on ? 1 : 0) - finger.shine, -dt * 3, dt * 3);
  if (!on) finger.still = 0;
}
function touch({ from, to, on, tap }) {
  const at = from.map((v, i) => clamp(v, i === 1 ? 3 : 1, i === 1 ? 17 : 18));
  if (!finger.on || Math.hypot(...at.map((v, i) => v - finger.at[i])) > 1.5) finger.still = 0; // it moves
  Object.assign(finger, { on, at, left: 0 });
  if (tap) drop((from[0] + to[0]) / 2, (from[2] + to[2]) / 2);
}
function aim({ x, y }) { finger.at = [x === undefined ? finger.at[0] : 1 + 17 * x, y === undefined ? finger.at[1] : 3 + 14 * y, 1]; finger.left = 5; finger.still = 0; }
function key(name) { if (name === 'space') drop(finger.left > 0 ? finger.at[0] : rnd(4, 15), rnd(5, 14)); else finger.keys.add(name); }
function release(name) { finger.keys.delete(name); }
function drop(x, z) { // food, or the third tap of a knock
  taps = [...taps.filter(t => clock - t < KNOCK), clock];
  if (taps.length > 2 && clock > brave) { taps = []; brave = clock + AFRAID + CALM; for (const f of fish) f.fear = AFRAID + rnd(0, 1.5); return; }
  for (let i = 0; i < 6 && food.length < 40; i++) food.push({ at: [clamp(x + rnd(-1.5, 1.5), 1.5, 17.5), TOP + 0.5, clamp(z + rnd(-1.5, 1.5), 1.5, 17.5)], age: rnd(-0.6, 0), way: rnd(0, TURN) });
  dent(clamp(x, 0, 19), clamp(z, 0, 19), 7);
  if (!told) say(told = '');
}
say('Tap on the box to feed the fish. Hold still and they come to look.');

function feed(dt) { // food floats for a moment, sinks slowly, and what nobody eats is gone after a while
  meal -= dt;
  if (meal < 0) { meal = rnd(40, 70); if (day > 0.5) { taps = []; drop(rnd(5, 14), rnd(5, 14)); taps = []; } }
  for (const f of food) {
    f.age += dt;
    if (f.age < 1) continue;
    f.at[1] = Math.min(FLOOR - 0.5, f.at[1] + 1.6 * dt);
    if (f.at[1] < FLOOR - 0.6) { f.at[0] += Math.sin(f.age * 2 + f.way) * 0.5 * dt; f.at[2] += Math.cos(f.age * 2 + f.way) * 0.5 * dt; }
  }
  for (const one of fish) if (!one.fear) for (const f of food) if (!f.gone && Math.hypot(...nose(one).map((v, i) => v - f.at[i])) < (one.name === 'ray' ? 2.2 : 0.9)) f.gone = true;
  for (let i = food.length; i-- > 0;) if (food[i].gone || food[i].age > 45) food.splice(i, 1);
}

// Where everybody wants to go: away from a knock, to the food, to the finger, or just around
function plan(f, place) {
  const { kind } = f, reach = kind.long / 2;
  if (f.fear) return { to: f.goal, pace: 3.2 };
  let best = null, least = 1e9;
  for (const one of food) { // the nearest that not too many others go for
    const far = Math.hypot(...f.at.map((v, i) => v - one.at[i])) + 5 * (one.claims ?? 0);
    if (one.age > 0.8 && far < least && (f.name === 'ray' ? one.at[1] > 13 : one.at[1] < 17 || f.name === 'small')) { best = one; least = far; }
  }
  if (best) { best.claims = (best.claims ?? 0) + 1; return { to: best.at, pace: 1.6, bite: true }; }
  if (finger.still > LOOK && f.name !== 'ray') { // around the finger, each in its own place, looking at it
    const a = f.name === 'small' ? place * 2.4 : place ? 0.4 : 2.7, wide = f.name === 'small' ? 2.5 + place % 3 : 4.5, mid = finger.at.map(v => 9.5 - v), long = Math.hypot(...mid) || 1; // mid: the way from the finger into the box
    const side = Math.cos(a) * wide, up = Math.sin(a) * wide, flat = Math.hypot(mid[0], mid[2]) || 1;
    const spot = [finger.at[0] + mid[0] / long * (reach + 2) - mid[2] / flat * side, finger.at[1] + mid[1] / long * (reach + 2) + up, finger.at[2] + mid[2] / long * (reach + 2) + mid[0] / flat * side];
    return { to: spot, look: finger.at, pace: 1.6 };
  }
  if (!f.goal || clock > f.until || Math.hypot(...f.at.map((v, i) => v - f.goal[i])) < 2) { // somewhere new
    f.goal = [rnd(3, 16), rnd(...kind.deep), rnd(3, 16)];
    const i = Math.random() < 0.7 ? 0 : 2;
    f.goal[i] = f.at[i] < 9.5 ? rnd(13, 17) : rnd(2, 6); // mostly once across the tank, so that one sees them from the side
    f.until = clock + rnd(5, 12);
    if (f.name !== 'small' && Math.random() < 0.3) f.rest = rnd(2, 5);
  }
  return { to: f.goal, pace: f.rest ? 0.25 : mix(0.5, 1, day) };
}
function swim(dt) {
  for (const f of food) f.claims = 0;
  const swarm = fish.filter(f => f.name === 'small');
  if (swarm.length && swarm[0].goal) for (const f of swarm) if (!f.fear) { f.goal = swarm[0].goal; f.until = swarm[0].until; } // the first one knows the way
  fish.forEach((f, place) => {
    const { kind } = f, half = kind.long / 2;
    if (f.fear && !(f.goal?.hide)) { f.goal = [f.at[0] < 9.5 ? 2 : 17, rnd(...kind.deep), f.at[2] < 9.5 ? 9 : 17]; f.goal.hide = true; }
    f.fear = Math.max(0, f.fear - dt); f.rest = Math.max(0, f.rest - dt);
    if (!f.fear && f.goal?.hide) f.goal = null;
    const { to, look, pace, bite } = plan(f, place), way = to.map((v, i) => v - f.at[i]), far = Math.hypot(...way), arrived = look && far < 2;
    const go = way.map(v => v / (far || 1)); // the way, and then the others and the walls push it aside
    if (arrived) look.forEach((v, i) => { go[i] = v - f.at[i]; });
    for (const o of fish) if (o !== f) {
      const room = (f.name === 'small' && o.name === 'small' ? 2.2 : (half + o.kind.long / 2) * 0.75), away = f.at.map((v, i) => v - o.at[i]), d = Math.hypot(...away) || 1;
      if (d < room) { const k = (1 - d / room) * (bite ? 0.7 : o.kind.long > kind.long ? 2.2 : 0.9); away.forEach((v, i) => { go[i] += v / d * k; f.at[i] += v / d * (1 - d / room) * dt * 1.2; }); }
      else if (f.name === 'small' && o.name === 'small' && d < 6) { go[0] += Math.cos(o.yaw) * 0.12; go[2] += Math.sin(o.yaw) * 0.12; } // a swarm swims the same way
    }
    const off = ((Math.atan2(go[2], go[0]) - f.yaw) % TURN + TURN * 1.5) % TURN - TURN / 2, most = kind.agile * TURN * (f.fear || bite ? 2 : 1); // how far it has to turn
    f.turn += (clamp(off * 2.5, -most, most) - f.turn) * (1 - Math.exp(-dt * 5));
    f.yaw += f.turn * dt;
    f.tilt += (clamp(Math.atan2(go[1], Math.hypot(go[0], go[2])), -0.6, 0.6) * (f.name === 'ray' ? 0.4 : arrived ? 0.5 : 1) - f.tilt) * (1 - Math.exp(-dt * 2.5));
    const wanted = arrived ? 0 : kind.pace * pace * Math.max(0.15, Math.cos(off)) * (bite || look ? clamp(far / 3, 0.35, 1) : 1);
    f.pace += (wanted - f.pace) * (1 - Math.exp(-dt * (f.fear ? 6 : 2)));
    f.phase += TURN * kind.beat * (0.45 + 0.55 * f.pace / kind.pace) * dt;
    f.swing += ((0.6 + 0.4 * f.pace / kind.pace) - f.swing) * Math.min(1, dt * 3);
    const ahead = nose(f, f.pace * dt), c = Math.abs(Math.cos(f.yaw) * Math.cos(f.tilt)), s = Math.abs(Math.sin(f.yaw) * Math.cos(f.tilt)), broad = kind.wings ?? 1.6; // the box is small, so the whole fish has to stay inside
    const tall = Math.min(5, Math.max(...kind.fins.map(p => p[1]), 2) * (f.name === 'small' ? 0.4 : 1)) * (f.name === 'ray' ? 0.6 : 1), rooms = [half * c + broad * s, half * Math.abs(Math.sin(f.tilt)) + tall, half * s + broad * c];
    f.at = ahead.map((v, i) => clamp(v, (i === 1 ? TOP + 0.7 : 0) + Math.min(9, rooms[i]), (i === 1 ? FLOOR - 0.3 : 19) - Math.min(9, rooms[i])));
  });
}

// The picture
function put(x, y, z, c, k) { // lays a colour over what is there
  if (k <= 0.02 || x < 0 || y < 0 || z < 0 || x > 19 || y > 19 || z > 19) return;
  const o = (x + y * 20 + z * 400) * 3;
  for (let i = 0; i < 3; i++) light[o + i] += (c[i] - light[o + i]) * Math.min(1, k);
}
function dot(at, c, k = 1) { // a point between the LEDs shares its light among the nearest ones
  const [a, b, d] = at.map(Math.floor);
  for (let i = 0; i < 8; i++) { const q = [a + (i & 1), b + (i >> 1 & 1), d + (i >> 2)]; put(...q, c, k * 1.4 * q.reduce((p, v, n) => p * (1 - Math.abs(v - at[n])), 1)); }
}
function draw() {
  light.fill(0);
  ground();
  plants();
  air -= 1 / 30;
  if (air < 0) { air = rnd(1.5, 6); for (let i = 0; i < 2 + rnd(0, 4); i++) bubbles.push({ x: 15.5 + rnd(-0.5, 0.5), y: 17 + i * 1.6, z: 4 + rnd(-0.5, 0.5), way: rnd(0, TURN) }); }
  for (const b of bubbles) { b.y -= 0.16; if (b.y < 17) dot([b.x + Math.sin(b.y + b.way) * 0.7, b.y, b.z + Math.cos(b.y * 0.8 + b.way) * 0.7], [0.65, 0.9, 1], 0.9); }
  while (bubbles.length && bubbles[0].y < TOP) { const b = bubbles.shift(); dent(b.x, b.z, -2); }
  if (day < 1) for (let i = 0; i < 24; i++) { // tiny things that glow at night
    const a = i * 2.4, b = clock * 0.13 + i, k = (0.5 + 0.5 * Math.sin(clock * 0.9 + a * 3)) ** 2 * (1 - day);
    dot([9.5 + 8.5 * Math.sin(b + a), 9 + 6.5 * Math.sin(b * 0.6 + a * 2), 9.5 + 8.5 * Math.cos(b * 0.8 + a * 3)], [0.2, 0.9, 0.75], k * 0.6);
  }
  fish.forEach(paint);
  for (const f of food) dot(f.at, [1, 0.55, 0.2], clamp((45 - f.age) / 3) * clamp(f.age * 2 + 1.2));
  if (finger.shine > 0) for (let i = 0; i < 27; i++) { // a soft light where the finger is
    const q = [i % 3 - 1, Math.floor(i / 3) % 3 - 1, Math.floor(i / 9) - 1].map((v, n) => Math.round(finger.at[n]) + v), d = Math.hypot(...q.map((v, n) => v - finger.at[n]));
    put(...q, [1, 0.95, 0.75], finger.shine * (1.3 - d) * 0.9);
  }
  surface();
}
function ground() { // sand with moving light on it, two stones, and pink tentacles where the clownfish feels at home
  for (let z = 0; z < 20; z++) for (let x = 0; x < 20; x++) {
    const shine = 0.3 + 0.16 * Math.max(0, Math.sin(x * 0.7 + Math.sin(z * 0.5 + clock * 0.4) * 1.6 + clock * 0.35) * Math.sin(z * 0.6 - x * 0.2 + clock * 0.27)), hill = 0.8 * Math.sin(x * 0.45 + 1) * Math.sin(z * 0.38 + 0.6);
    const c = [mix(0.15, 1, day), mix(0.32, 0.78, day), mix(0.9, 0.35, day)].map(v => v * mix(1.1, 1.3, day) * shine);
    put(x, 19, z, c, 1); put(x, 18, z, c, clamp(hill * 2));
  }
  for (const [a, b, d, r] of [[15.5, 18.4, 4, 2.2], [17.6, 18.8, 6.2, 1.5]]) for (let i = 0; i < 125; i++) {
    const x = Math.round(a) + i % 5 - 2, y = Math.round(b) - Math.floor(i / 5) % 5 + 1, z = Math.round(d) + Math.floor(i / 25) - 2, l = 0.2 + 0.1 * ((x * 7 + y * 5 + z * 3) % 4) / 3;
    put(x, y, z, [l, l * 1.05, l * 1.5].map(v => v * mix(0.6, 1.1, day)), clamp(r - Math.hypot(x - a, (y - b) * 1.2, z - d) + 0.5));
  }
  for (let i = 0; i < 9; i++) for (let k = 0; k < 4; k++) {
    const a = i * 2.4, far = 0.55 * Math.sqrt(i) * (1 + k * 0.22), sway = 0.22 * k * Math.sin(clock * 1.1 + i);
    dot([4.5 + Math.cos(a) * far + sway, 18 - k, 14.5 + Math.sin(a) * far + sway * 0.6], k === 3 ? [1, 0.7, 0.8] : [0.9, 0.15, 0.45], mix(0.45, 0.8, day));
  }
}
const PLANTS = [[2, 3, 13, 0], [3.6, 2, 9, 0], [1.2, 5.2, 7, 1], [17.5, 17.5, 14, 0], [16, 18, 10, 0], [18, 15.4, 8, 1], [10.5, 18.3, 7, 0]]; // x, z, how high, green or red
function plants() {
  for (const [x, z, tall, red] of PLANTS) for (let k = 0; k < tall; k++) {
    const sway = (k / tall) ** 1.5 * 1.8, a = clock * 0.8 + x - k * 0.28, px = x + Math.sin(a) * sway, pz = z + Math.cos(a * 0.7 + z) * sway * 0.6, c = red ? [0.8, 0.12, 0.3] : [0.12, 0.75, 0.15], l = mix(0.42, 0.75, day);
    dot([clamp(px, 0, 19), 18 - k, clamp(pz, 0, 19)], c, l);
    if (k % 2 && k < tall - 1) { const side = k % 4 > 1 ? 1 : -1; dot([clamp(px + side * 0.95, 0, 19), 17.7 - k, clamp(pz + side * 0.4, 0, 19)], c, l * 0.8); }
  }
}
function paint(f) { // every LED near the fish asks where on the fish it is
  const { kind, name } = f, [cy, sy, cp, sp] = [Math.cos(f.yaw), Math.sin(f.yaw), Math.cos(f.tilt), Math.sin(f.tilt)], half = kind.long / 2, reach = half + 1.5, glow = name === 'small' ? 1 : mix(0.7, 1, day), wings = kind.wings;
  const [x0, x1, y0, y1, z0, z1] = f.at.flatMap(v => [Math.max(0, Math.ceil(v - reach)), Math.min(19, Math.floor(v + reach))]);
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x - f.at[0], dy = y - f.at[1], dz = z - f.at[2], u = (dx * cy * cp + dy * sp + dz * sy * cp) / kind.long + 0.5; // along the fish
    const ends = clamp(Math.min(u, 1 - u) * kind.long + 0.6);
    if (!ends) continue;
    const back = 1 - u, bend = kind.bend * kind.long * f.swing * (back * back + 0.12) * Math.sin(f.phase - back * 3.2) - f.turn * back * back * half * 0.5; // a wave runs along the fish to the tail, and in a curve it bends
    let side = -dx * sy + dz * cy - bend, up = dx * cy * sp - dy * cp + dz * sy * sp; // how far beside the middle, and above it
    if (wings) up -= Math.sin(f.phase - Math.abs(side) * 0.5) * side * side * 0.13 * f.swing; // the ray beats with its wings
    const h = line(kind.high, u), w = line(kind.wide, u), fins = line(kind.fins, u), body = (1 - Math.hypot(up / h, side / w)) * Math.min(h, w) * 1.7 + 0.7; // a little more than half at the edge, or thin parts would be dim
    const k = ends * Math.max(clamp(body), Math.min(clamp(fins - Math.abs(up) + 0.5), clamp(1.4 - 1.4 * Math.abs(side)), fins ? 1 : 0));
    if (k <= 0) continue;
    const c = kind.paint(u, up / h, side);
    put(x, y, z, c ? [c[0] * glow * mix(name === 'small' ? 1 : 0.75, 1, day), c[1] * glow, c[2] * glow] : [0, 0, 0], k);
  }
}
function surface() { // bright at the glass and on the waves, dim in between, so that one can look in from above
  for (let z = 0; z < 20; z++) for (let x = 0; x < 20; x++) {
    const h = high[x + z * 20], y = TOP - h, rim = x === 0 || z === 0 || x === 19 || z === 19, l = (rim ? 0.45 : 0.17 + clamp(h * 0.5, 0, 0.4)) * mix(0.8, 1, day), up = Math.floor(y);
    for (const [row, k] of [[up, 1 - y + up], [up + 1, y - up]]) if (row >= 0) put(x, row, z, [l * 0.35, l * mix(0.55, 0.8, day), l], Math.min(1, k * 1.3));
  }
}
function voxel(x, y, z) { const o = (x + y * 20 + z * 400) * 3; return [light[o], light[o + 1], light[o + 2]]; }`;
