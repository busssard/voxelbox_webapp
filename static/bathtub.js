// The code of the preset Rubber ducks in patterns.js. It runs in engine.js like every other pattern and can be changed in the page.
import { WATER } from './water.js';

export const BATHTUB = `// Rubber ducks in a bathtub. Tap on the water and it makes waves, drag and you push water and ducks along.
// Press on a duck and hold it: it goes under. Let go and it jumps out again. A tap on the water tap opens it. The arrow keys tilt the tub.
// The ducks know nothing but the water: it carries them, its slopes push and tilt them, and they make waves themselves.
${WATER}
const LEVEL = 12, RIM = 10, FLOOR = 18; // the calm water, the edge and the bottom of the tub, y runs from top to bottom
const LIFT = 55, CALM = 4.5, FALL = 38, SLIDE = 13; // how strongly the water lifts a duck, how soon it stops bobbing, how fast it falls through the air, and how fast it slides down a wave
const SIZES = [1, 0.7, 0.64, 0.6, 0.56], PLACES = [[8, 11.5, -0.35], [14.6, 4.6, 2.6], [4.2, 4.4, 0.9], [15, 15, 3.8], [4, 15.5, 5.2]]; // x, z, and where it looks
const SPOUT = [3.2, 4, 15.8]; // where the water comes out of the tap
const YELLOW = [1, 0.74, 0.02], WING = [1, 0.55, 0], BEAK = [1, 0.4, 0], METAL = [0.62, 0.68, 0.8], GOLD = [0.9, 0.6, 0.15], WHITE = [0.85, 0.88, 1];
const TURN = 2 * Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a);

const light = new Float32Array(24000), ducks = [], drops = [], soap = [], held = new Set();
const foam = Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, far = Math.sqrt(i % 11) * 0.95, [x, z] = i < 11 ? [15.5, 11.5] : [4, 8]; return { x: x + Math.cos(a) * far, z: z + Math.sin(a) * far, vx: 0, vz: 0, home: i < 11 ? 0 : 1, big: rnd(0.8, 1.3) }; });
const lean = [0, 0], goal = [0, 0]; // how the tub is tilted, and how it should be
let clock = 0, finger = null, open = 0, drip = 1.5, puff = 1, alone = 0; // finger: where it is on the water, and the duck it holds. open: seconds the tap still runs

function add(i) {
  const size = SIZES[i], [x, z, yaw] = PLACES[i];
  ducks.push({ size, x, z, vx: 0, vz: 0, y: i ? 3 : 0, vy: 0, yaw, spin: rnd(-0.1, 0.1), nod: 0, nodding: 0, roll: 0, rolling: 0, r: 4 * size, under: false }); // y: how high above the calm water. nod and roll: how it is tilted
}
function frame(t, dt) {
  clock += dt; alone += dt;
  const n = Math.round(options.ducks);
  while (ducks.length > n) ducks.pop();
  while (ducks.length < n) add(ducks.length);
  const [x, z] = ['left right', 'down up'].map(pair => { const [a, b] = pair.split(' '); return held.has(b) - held.has(a); });
  for (const [i, v] of [x, z].entries()) {
    if (v) goal[i] = v * 0.28; else if (goal.keys) goal[i] = 0;
    lean[i] += clamp(goal[i] - lean[i], -dt * 0.7, dt * 0.7);
  }
  if (!held.size) goal.keys = false;
  tap(dt);
  const parts = Math.ceil(dt * 60);
  for (let i = 0; i < parts; i++) { for (const d of ducks) float(d, dt / parts); bump(dt / parts); }
  flow(dt, ...lean);
  drift(dt);
  draw();
}

// The ducks
function float(d, dt) {
  const c = Math.cos(d.yaw), s = Math.sin(d.yaw), far = 2.2 * d.size, wide = 1.6 * d.size;
  const front = level(d.x + c * far, d.z + s * far), back = level(d.x - c * far, d.z - s * far), left = level(d.x + s * wide, d.z - c * wide), right = level(d.x - s * wide, d.z + c * wide);
  const water = (front + back + left + right) / 4, over = d.y - water, mine = finger?.duck === d;
  let up = over > 1.2 ? -FALL : -LIFT * over - CALM * (d.vy - (over > 0.6 ? 0 : 0.3 * rising(d.x, d.z))); // in the air it falls, in the water it is carried
  if (mine) up = (-3.2 - 1.8 * d.size - d.y) * 45 - d.vy * 11; // held under water
  else if (over < -1.5) up = Math.min(up, 95) - d.vy * 1.5; // the way up is fast, but not endlessly
  d.vy += up * dt;
  d.y += d.vy * dt;
  const wet = clamp(1 - over / 1.5); // 0 in the air
  dent(d.x, d.z, -d.vy * wet * dt * 2.2 * d.size, 2.2 * d.size); // it takes water along, up and down
  const tiltTo = [mine ? 0.25 : wet * clamp((back - front) / (2 * far), -0.6, 0.6), mine ? -0.2 : wet * clamp((left - right) / (2 * wide), -0.6, 0.6)]; // as the water under it, or upright
  d.nodding += ((tiltTo[0] - d.nod) * 40 - d.nodding * 6) * dt; d.nod += d.nodding * dt;
  d.rolling += ((tiltTo[1] - d.roll) * 40 - d.rolling * 5) * dt; d.roll += d.rolling * dt;
  const push = [slope(d.x + 1.5, d.z, d.x - 1.5, d.z) - lean[0], slope(d.x, d.z + 1.5, d.x, d.z - 1.5) - lean[1]], drag = Math.exp(-0.9 * dt); // down the slope
  if (mine) { d.vx += ((finger.x - finger.aside[0] - d.x) * 30 - d.vx * 9) * dt; d.vz += ((finger.z - finger.aside[1] - d.z) * 30 - d.vz * 9) * dt; } else {
    d.vx = (d.vx - push[0] * SLIDE * wet * dt) * drag + rnd(-1, 1) * 0.06 * Math.sqrt(dt); d.vz = (d.vz - push[1] * SLIDE * wet * dt) * drag + rnd(-1, 1) * 0.06 * Math.sqrt(dt); // and a little wind
  }
  d.spin += (0.12 * Math.sin(clock * 0.11 + d.size * 40) - d.spin) * 0.5 * dt;
  const quick = Math.hypot(d.vx, d.vz);
  if (quick > 14) { d.vx *= 14 / quick; d.vz *= 14 / quick; }
  d.x += d.vx * dt; d.z += d.vz * dt; d.yaw += d.spin * dt;
}
const slope = (a, b, c, d) => (level(a, b) - level(c, d)) / 3;
const rising = (x, z) => rise[Math.round(clamp(x, 0, 19)) + Math.round(clamp(z, 0, 19)) * 20];
function bump(dt) { // softly against the walls and each other
  const shove = (d, nx, nz, deep, share = 1) => {
    const k = deep * 120 * share * dt, turn = (Math.cos(d.yaw) * nz - Math.sin(d.yaw) * nx) * deep * dt * 2;
    d.vx += nx * k; d.vz += nz * k; d.spin = clamp(d.spin + turn, -1.5, 1.5);
  };
  ducks.forEach((d, i) => {
    const out = [1 + d.r - d.x, d.x + d.r - 18, 1 + d.r - d.z, d.z + d.r - 18];
    out.forEach((deep, side) => { if (deep > 0) shove(d, [1, -1, 0, 0][side], [0, 0, 1, -1][side], deep); });
    const room = d.r + 1; // the wall gives way by one LED at the most
    if (d.x < room - 0.5 || d.x > 19.5 - room) { d.x = clamp(d.x, room - 0.5, 19.5 - room); d.vx *= 0.5; }
    if (d.z < room - 0.5 || d.z > 19.5 - room) { d.z = clamp(d.z, room - 0.5, 19.5 - room); d.vz *= 0.5; }
    for (const o of ducks.slice(i + 1)) {
      const x = d.x - o.x, z = d.z - o.z, far = Math.hypot(x, z) || 0.01, deep = d.r + o.r - far;
      if (deep <= 0) continue; // also while one is under water, or it would come up below another one
      const heavy = d.size ** 3 / (d.size ** 3 + o.size ** 3); // the big one hardly moves
      shove(d, x / far, z / far, deep, 1 - heavy); shove(o, -x / far, -z / far, deep, heavy);
    }
  });
}

// What people do
function where(from, to) { // the place on the water that a line of sight meets, or comes nearest to
  const k = clamp((LEVEL - from[1]) / (to[1] - from[1] || 1e-6));
  return [0, 2].map(i => clamp(mix(from[i], to[i], k), 1, 18));
}
function touch({ from, to, on }) {
  if (!on) { finger = null; return; }
  const [x, z] = where(from, to);
  alone = 0;
  if (!finger) {
    say('');
    const beside = p => { const way = to.map((v, i) => v - from[i]), k = clamp(way.reduce((s, v, i) => s + v * (p[i] - from[i]), 0) / way.reduce((s, v) => s + v * v, 0)); return Math.hypot(...p.map((v, i) => v - from[i] - way[i] * k)); }; // how far the line passes from a place
    const duck = ducks.filter(d => Math.min(beside([d.x, LEVEL - d.y - 0.5 * d.size, d.z]), beside([d.x + Math.cos(d.yaw) * 2 * d.size, LEVEL - d.y - 4 * d.size, d.z + Math.sin(d.yaw) * 2 * d.size])) < 2.4 * d.size + 0.3).sort((a, b) => Math.hypot(a.x - from[0], a.z - from[2]) - Math.hypot(b.x - from[0], b.z - from[2]))[0];
    if (!duck && Math.min(...[[2, 6, 18], [2, 4, 17], SPOUT, [2, 8, 18]].map(beside)) < 1.6) { open = open > 0 ? 0.01 : 7; finger = { x, z, tap: true }; return; }
    finger = { x, z, duck, aside: duck && [x - duck.x, z - duck.z] };
    if (!duck) dent(x, z, 28, 1.6);
    return;
  }
  if (finger.tap) return;
  const vx = clamp((x - finger.x) * 30, -40, 40), vz = clamp((z - finger.z) * 30, -40, 40), fast = Math.hypot(vx, vz);
  Object.assign(finger, { x, z });
  if (finger.duck || !fast) return;
  dent(x + vx / fast * 1.5, z + vz / fast * 1.5, -fast * 0.16, 1.7); dent(x - vx / fast * 1.5, z - vz / fast * 1.5, fast * 0.16, 1.7); // it piles up in front of the finger
  for (const d of [...ducks, ...foam]) { const near = clamp(1.6 - Math.hypot(d.x - x, d.z - z) / ((d.r ?? 1) + 1.5)); d.vx += (vx * 0.5 - d.vx) * near * 0.3; d.vz += (vz * 0.5 - d.vz) * near * 0.3; if (d.spin !== undefined) d.spin = clamp(d.spin + (Math.cos(d.yaw) * vz - Math.sin(d.yaw) * vx) * near * 0.004, -1.5, 1.5); }
}
function key(name) {
  alone = 0; say('');
  if (name !== 'space') { held.add(name); goal.keys = true; return; }
  const at = rnd(0, 4) | 0; // a big wave from one of the four sides
  for (let i = 1; i < 19; i += 2) dent(...[[1, i], [18, i], [i, 1], [i, 18]][at], -15, 2);
}
function release(name) { held.delete(name); }
function aim({ x, y }) { if (x !== undefined) goal[0] = (x - 0.5) * 0.56; if (y !== undefined) goal[1] = (0.5 - y) * 0.56; }
say('Tap on the water, press a duck under, or tilt the tub with the arrow keys.');

// The tap, the foam and the soap bubbles
function tap(dt) {
  if (alone > 45) { alone = rnd(0, 20); open = 4; } // when nobody is there, it runs for a moment now and then
  open = Math.max(0, open - dt); drip -= dt;
  if (drip < 0) { drops.push({ y: SPOUT[1] + 1, v: 3 }); drip = open > 0 ? 0.07 : rnd(2.5, 6); }
  for (const d of drops) { d.v += FALL * dt; d.y += d.v * dt; }
  while (drops.length && drops[0].y > LEVEL - level(SPOUT[0], SPOUT[2])) { drops.shift(); dent(SPOUT[0], SPOUT[2], open > 0 ? 2.5 : 9, 1.2); }
}
function drift(dt) {
  for (const f of foam) {
    let ax = -slope(f.x + 1.5, f.z, f.x - 1.5, f.z) * 5 + lean[0] * 5, az = -slope(f.x, f.z + 1.5, f.x, f.z - 1.5) * 5 + lean[1] * 5;
    for (const o of foam) if (o !== f) { const x = o.x - f.x, z = o.z - f.z, d = Math.hypot(x, z) || 0.01; if (d < 4) { const k = d < 1.3 ? (d - 1.3) * 4 : o.home === f.home ? 0.12 : 0; ax += x / d * k; az += z / d * k; } } // it sticks together
    for (const d of ducks) { const x = f.x - d.x, z = f.z - d.z, far = Math.hypot(x, z) || 0.01; if (far < d.r + 0.6) { ax += x / far * (d.r + 0.6 - far) * 14; az += z / far * (d.r + 0.6 - far) * 14; } }
    f.vx = (f.vx + ax * dt) * Math.exp(-1.2 * dt); f.vz = (f.vz + az * dt) * Math.exp(-1.2 * dt);
    f.x += f.vx * dt; f.z += f.vz * dt;
    if (f.x < 1.3 || f.x > 17.7) { f.x = clamp(f.x, 1.3, 17.7); f.vx *= -0.3; }
    if (f.z < 1.3 || f.z > 17.7) { f.z = clamp(f.z, 1.3, 17.7); f.vz *= -0.3; }
  }
  puff -= dt;
  if (puff < 0 && options.foam) { const f = foam[rnd(0, foam.length) | 0]; puff = open > 0 ? 0.7 : rnd(2, 5); soap.push({ x: f.x, z: f.z, y: LEVEL - 1, way: rnd(0, TURN), hue: rnd(0, 1), end: rnd(0.5, 5), age: 0 }); }
  for (const b of soap) { b.age += dt; b.y -= 1.7 * dt; b.x += Math.sin(clock * 1.3 + b.way) * 0.6 * dt; b.z += Math.cos(clock * 1.1 + b.way) * 0.6 * dt; }
  for (let i = soap.length; i-- > 0;) if (soap[i].y < soap[i].end - 0.6) soap.splice(i, 1);
}

// The picture
function put(x, y, z, c, k) { // lays a colour over what is there
  if (k <= 0.02 || x < 0 || y < 0 || z < 0 || x > 19 || y > 19 || z > 19) return;
  const o = (x + y * 20 + z * 400) * 3;
  for (let i = 0; i < 3; i++) light[o + i] += (c[i] - light[o + i]) * Math.min(1, k);
}
function ball(at, r, c, k = 1) {
  const [x0, y0, z0] = at.map(v => Math.ceil(v - r - 1)), n = Math.ceil(r * 2 + 2);
  for (let z = z0; z < z0 + n; z++) for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) put(x, y, z, c, k * clamp(r + 0.5 - Math.hypot(x - at[0], y - at[1], z - at[2])));
}
function draw() {
  light.fill(0);
  tub();
  const foamy = new Float32Array(400);
  if (options.foam) for (const f of foam) for (let i = 0; i < 25; i++) {
    const x = Math.round(f.x) + i % 5 - 2, z = Math.round(f.z) + Math.floor(i / 5) - 2, k = clamp(f.big + 0.5 - Math.hypot(x - f.x, z - f.z));
    if (k > 0 && x > 0 && x < 19 && z > 0 && z < 19) foamy[x + z * 20] = Math.max(foamy[x + z * 20], k);
  }
  for (let z = 1; z < 19; z++) for (let x = 1; x < 19; x++) { // the water: dim inside, bright on top, brighter where a wave is high
    const i = x + z * 20, h = clamp(high[i], -4, 5), top = LEVEL - h, crest = clamp(0.45 + h * 0.16 + (rise[i] > 0 ? rise[i] * 0.02 : 0), 0.2, 0.85), white = clamp(h * 0.25 - 0.1) * 0.6;
    for (let y = Math.max(0, Math.floor(top)); y < FLOOR; y++) {
      const k = clamp(y - top + 1), skin = clamp(1.5 - Math.abs(y - top)), l = mix(0.17, crest, skin);
      put(x, y, z, [l * mix(0.12, 0.7, white * skin), l * mix(0.42, 0.95, skin * (0.4 + white)), l], k);
    }
    if (foamy[i]) for (const y of [Math.floor(top), Math.floor(top) - 1]) put(x, y, z, [0.75, 0.72, 0.85], foamy[i] * clamp(1.4 - Math.abs(y - top + 0.4)));
  }
  ducks.forEach(paint);
  for (const d of drops) ball([SPOUT[0], d.y, SPOUT[2]], 0.45, [0.6, 0.9, 1]);
  if (options.foam) for (const b of soap) ball([b.x, b.y, b.z], 0.7, hsv(b.hue + b.age * 0.1, 0.45, 0.9), 0.85 * clamp(b.age * 2) * clamp((b.y - b.end) * 2 + 1.2));
}
function tub() { // only its edge, the lines of the bottom, golden feet, and the tap
  const corner = (x, z) => Math.hypot(Math.max(0, 3 - x, x - 16), Math.max(0, 3 - z, z - 16)); // 3 on the edge of a square with round corners
  for (let z = 0; z < 20; z++) for (let x = 0; x < 20; x++) {
    const d = corner(x, z), k = clamp(1.2 - Math.abs(d - 3) * 1.4);
    put(x, RIM, z, WHITE, k * 0.9);
    put(x, FLOOR, z, WHITE.map(v => v * 0.35), clamp(1.2 - Math.abs(d - 2) * 1.4));
    if (d > 2 && d < 3.6 && (x < 3 || x > 16) && (z < 3 || z > 16)) for (let y = RIM + 1; y < FLOOR; y++) put(x, y, z, WHITE.map(v => v * 0.3), k);
  }
  for (const x of [2, 17]) for (const z of [2, 17]) { put(x, 19, z, GOLD, 1); put(x + (x < 9 ? -1 : 1), 19, z, GOLD, 0.7); put(x, 19, z + (z < 9 ? -1 : 1), GOLD, 0.7); }
  for (let y = 4; y < RIM; y++) put(2, y, 18, METAL, 1);
  for (const [x, y, z] of [[2, 4, 17], [2, 3, 17], [2, 3, 18], [3, 4, 16], [3, 3, 16], [2, 4, 16]]) put(x, y, z, METAL, 1);
  put(1, 6, 18, [1, 0.15, 0.1], 1); put(3, 6, 18, [0.1, 0.4, 1], 1); // hot and cold
}
function paint(d) { // every LED near the duck asks what of the duck is there. In its own directions: a to the front, b up, c to the side, for a duck 8 LEDs long
  const [cy, sy, cn, sn, cr, sr] = [d.yaw, d.nod, d.roll].flatMap(v => [Math.cos(v), Math.sin(v)]), mid = [d.x, LEVEL - d.y - 0.7 * d.size, d.z], reach = 6.4 * d.size;
  const [x0, x1, y0, y1, z0, z1] = mid.flatMap(v => [Math.max(0, Math.ceil(v - reach)), Math.min(19, Math.floor(v + reach))]);
  const round = (a, b, c, ra, rb, rc) => (1 - Math.hypot(a / ra, b / rb, c / rc)) * Math.min(ra, rb, rc) * d.size * 1.5 + 0.75; // how much of an LED is inside of an egg
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = (x - mid[0]) / d.size, up = (mid[1] - y) / d.size, dz = (z - mid[2]) / d.size, ahead = dx * cy + dz * sy, aside = -dx * sy + dz * cy;
    const a = ahead * cn - up * sn, lift = ahead * sn + up * cn, b = lift * cr + aside * sr, c = aside * cr - lift * sr;
    const body = round(a, b, c, 3.7, 2.2, 2.7), tail = round(a + 3.5, b - 1.7, c, 1.4, 1.2, 1.2), head = round(a - 1.9, b - 3.7, c, 2.05, 2.05, 2.05), beak = round(a - 4.6, b - 3.3, c, 1.6, 0.95, 1.3), k = Math.max(body, tail, head, beak);
    if (k <= 0) continue;
    let tint = beak > 0.4 && a > 3.7 ? BEAK : Math.abs(c) > 1.8 && Math.hypot((a + 0.6) / 1.9, (b - 0.2) / 1.1) < 1 ? WING : YELLOW, shade = clamp(0.86 + b * 0.05, 0.6, 1);
    if (y > LEVEL - level(x, z) + 0.5) tint = [tint[0] * 0.5, tint[1] * 0.55, tint[2] * 0.5 + 0.2]; // under water
    put(x, y, z, tint.map(v => v * shade), clamp(k));
  }
  for (const c of [-2, -1.2, -0.4, 0.4, 1.2, 2]) { // the eyes: a dark tunnel through the head, one LED wide, so that nothing yellow shines through
    const lift = 4.4 * cr - c * sr, aside = c * cr + 4.4 * sr, ahead = 2.8 * cn + lift * sn, up = lift * cn - 2.8 * sn;
    put(...[mid[0] + (ahead * cy - aside * sy) * d.size, mid[1] - up * d.size, mid[2] + (ahead * sy + aside * cy) * d.size].map(Math.round), [0, 0, 0], 1);
  }
}
function voxel(x, y, z) { const o = (x + y * 20 + z * 400) * 3; return [light[o], light[o + 1], light[o + 2]]; }`;
