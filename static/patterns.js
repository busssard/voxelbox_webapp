// Each pattern is plain code. voxel(x, y, z, t) gives the colour of one LED:
// [red, green, blue] from 0 to 1, or nothing for off. frame(t, dt) is optional and
// runs once before each frame. x: left to right, y: top to bottom, z: front to back.
// key(name) is optional and gets the turning keys: left, right, up, down. say(text) shows a line.
// digits(text) gives the LEDs of a filled number as a list of [x, y], centred on the front.
// letters(text) draws any text 20 LEDs high: { wide, signs, at }. at(column, y, colour) gives the colour of one LED of it, or nothing.
export const PATTERNS = [
  { id: 'model', name: '3D model or scan' },
  { id: 'sphere', name: 'Pulsing sphere', code: `// The radius swings between 2.5 and 9.5 LEDs.
function voxel(x, y, z, t) {
  const d = dist(x, y, z, 9.5, 9.5, 9.5);
  const r = 6 - 3.5 * Math.cos(t * 2.1);
  return hsv(t / 15 + d / 40, 1, r - d + 0.5);
}` },
  { id: 'tesseract', name: 'Tesseract', code: `// A cube in four dimensions: 16 corners and 32 edges, turning in two planes at once.
// The colour fades from blue to red to green and back, the inner cube a little behind.
const XW = 40, YZ = 60, FADE = 60; // seconds per turn, per turn, per colour trip
const EYE = 3, EDGE = 1.25, CORNER = 1.5; // distance of the 4D eye, line and corner size
const corners = Array.from({ length: 16 }, (_, i) => [8, 4, 2, 1].map(b => (i & b ? 1 : -1)));
const edges = [];
for (let i = 0; i < 16; i++) for (const b of [8, 4, 2, 1]) if (!(i & b)) edges.push([i, i | b]);
const light = new Float32Array(24000);

function frame(t) {
  light.fill(0);
  const a = 2 * Math.PI * t / XW, b = 2 * Math.PI * t / YZ;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  const p = corners.map(([x, y, z, w]) => {
    const f = 1 / (EYE - (x * sa + w * ca)); // nearer in the fourth dimension looks bigger
    return [(x * ca - w * sa) * f, (y * cb - z * sb) * f, (y * sb + z * cb) * f, f];
  });
  const fit = 9.5 / Math.max(...p.map(c => Math.max(Math.abs(c[0]), Math.abs(c[1]), Math.abs(c[2]))));
  for (const c of p) for (let k = 0; k < 3; k++) c[k] = 9.5 + c[k] * fit;
  for (const [i, j] of edges) line(p[i], p[j], EDGE, 0.75, 0, t);
  for (const c of p) line(c, c, CORNER, 1, 0.35, t);
}
function line(p, q, size, level, white, t) {
  const d = [0, 1, 2].map(k => q[k] - p[k]), len = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const from = k => Math.max(0, Math.ceil(Math.min(p[k], q[k]) - size));
  const to = k => Math.min(19, Math.floor(Math.max(p[k], q[k]) + size));
  for (let z = from(2); z <= to(2); z++) for (let y = from(1); y <= to(1); y++) for (let x = from(0); x <= to(0); x++) {
    const s = len ? clamp(((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / len) : 0;
    const l = level * clamp(size - dist(x, y, z, p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s));
    if (l <= 0) continue;
    const w = EYE - 1 / (p[3] + (q[3] - p[3]) * s), c = hsv(2 / 3 + t / FADE + 0.09 * w, 1, 1);
    const o = (x + y * 20 + z * 400) * 3;
    for (let k = 0; k < 3; k++) light[o + k] = Math.max(light[o + k], l * (c[k] + (1 - c[k]) * white));
  }
}
function clamp(v) { return Math.min(1, Math.max(0, v)); }
function voxel(x, y, z) {
  const o = (x + y * 20 + z * 400) * 3;
  return [light[o], light[o + 1], light[o + 2]];
}` },
  { id: 'waves', name: 'Waves', code: `// A water surface, two LEDs thick.
function voxel(x, y, z, t) {
  const h = 9.5 + 3 * Math.sin(x * 0.45 + t * 2) + 3 * Math.cos(z * 0.4 + t * 1.4);
  return hsv(0.5 + (y - 9.5) / 28, 0.9, 1.6 - Math.abs(y - h));
}` },
  { id: 'balls', name: 'Colour balls', code: `// Three balls that bounce and mix their light.
const balls = [0, 1, 2].map(c => ({
  c, p: [5 + c * 4, 6 + c * 3, 12 - c * 3], v: [7 - c * 3, 5 + c * 2, 6 - c * 4],
}));
function frame(t, dt) {
  for (const b of balls) for (let i = 0; i < 3; i++) {
    b.p[i] += b.v[i] * dt;
    if (b.p[i] < 4.5) b.v[i] = Math.abs(b.v[i]);
    if (b.p[i] > 14.5) b.v[i] = -Math.abs(b.v[i]);
  }
}
function voxel(x, y, z) {
  const out = [0, 0, 0];
  for (const b of balls) out[b.c] = 5.5 - dist(x, y, z, ...b.p);
  return out;
}` },
  { id: 'rain', name: 'Rain', code: `// 90 drops with a fading tail, in the colour you pick.
const drops = Array.from({ length: 90 }, () => ({
  x: rnd(20), z: rnd(20), y: Math.random() * 28, v: 8 + Math.random() * 9,
}));
const light = new Float32Array(8000);
function rnd(n) { return Math.floor(Math.random() * n); }
function frame(t, dt) {
  light.fill(0);
  for (const d of drops) {
    d.y += d.v * dt;
    if (d.y > 25) { d.y = 0; d.x = rnd(20); d.z = rnd(20); }
    for (let k = 0; k < 5; k++) {
      const y = Math.floor(d.y) - k;
      if (y >= 0 && y < 20) light[d.x + y * 20 + d.z * 400] = 1 - k / 5;
    }
  }
}
function voxel(x, y, z) {
  const l = light[x + y * 20 + z * 400];
  return l && colour.map(c => c * l);
}` },
  { id: 'snake', name: 'Snake', options: [{ id: 'wrap', label: 'Fly through walls to the opposite side', default: false }], code: `// Arrow keys turn the snake from its own point of view, like steering a plane.
// Lights around the head: red is its left, green its right, blue its up, cyan its down.
let body, f, up, food, wait, over, turns, grow, eaten, lit, shown;
const add = (a, b, n = 1) => a.map((v, i) => v + b[i] * n);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const inside = p => p.every(v => v >= 0 && v < 20);
const at = p => p[0] + p[1] * 20 + p[2] * 400;
const neg = a => a.map(v => -v);
const wrap = p => options.wrap ? p.map(v => (v + 20) % 20) : p; // like a donut: out on one side, in on the other

function start() {
  body = [4, 3, 2, 1].map(z => [9, 10, z]);
  f = [0, 0, 1]; up = [0, -1, 0]; // flies away from you, its up is your up
  turns = []; wait = 0; over = false; grow = 0; eaten = 0; shown = 0; score(0);
  place();
  say('0 eaten. Steer from the point of view of the snake: arrow keys, W A S D or the coloured keys.');
}
function place() { // food is a block of 2 x 2 x 2
  do food = [0, 0, 0].map(() => 1 + Math.floor(Math.random() * 17));
  while (body.some(p => hits(p)));
}
const hits = p => p.every((v, i) => v === food[i] || v === food[i] + 1);

function key(name) {
  if (over) start(); else if (turns.length < 3) turns.push(name);
}
function step() {
  if (over) return;
  const turn = turns.shift(), right = cross(f, up);
  if (turn === 'left') f = neg(right);
  if (turn === 'right') f = right;
  if (turn === 'up') [f, up] = [up, neg(f)];
  if (turn === 'down') [f, up] = [neg(up), f];
  const head = wrap(add(body[0], f));
  const rest = grow ? body : body.slice(0, -1); // the tail moves on, unless it is growing
  if (!inside(head) || rest.some(p => at(p) === at(head))) {
    over = true; shown = 0; score(eaten, true);
    return say('Game over, ' + eaten + ' eaten. Press an arrow key to play again.');
  }
  body = [head, ...rest];
  if (grow) grow--;
  if (hits(head)) { eaten++; grow += 3; place(); say(eaten + ' eaten'); score(eaten); shown = 1.2; }
}
function frame(t, dt) {
  wait += dt;
  const pace = Math.max(0.13, 0.3 - eaten * 0.01); // seconds per step
  while (wait > pace && !over) { wait -= pace; step(); }
  lit = new Map();
  const dot = (p, c) => { p = wrap(p); if (inside(p)) lit.set(at(p), c); };
  if (!over) {
    const far = options.wrap ? 12 : 20; // without walls the line would run into its own start, so it is half a box long
    for (let n = 2; n < far; n++) dot(add(body[0], f, n), [0.28, 0.28, 0.28]); // where it is heading
    const right = cross(f, up);
    dot(add(body[0], right, -1), [0.6, 0, 0]); dot(add(body[0], right), [0, 0.5, 0]); dot(add(body[0], up), [0.1, 0.2, 0.8]); dot(add(body[0], up, -1), [0, 0.75, 0.8]);
  }
  const beat = 0.7 + 0.3 * Math.sin(t * 8);
  for (let i = 0; i < 8; i++) dot(add(food, [i & 1, i >> 1 & 1, i >> 2]), [beat, 0.1 * beat, 0.5 * beat]);
  const blink = over && Math.sin(t * 9) < 0;
  shown += over ? dt : -dt;
  if (over && shown > 1.5) { // the score as a solid number, until the next game
    lit.clear();
    for (const [x, y] of digits(eaten)) for (let z = 0; z < 3; z++) lit.set(at([x, y, 7 + z]), z ? [0.75 - z * 0.15, 0.1, 0] : [1, 0.8, 0.3]); // bright in front, darker behind
    return;
  }
  if (!over && shown > 0) for (const [x, y] of digits(eaten)) dot([x, y, 19], [0.7 * shown, 0.1 * shown, 0.4 * shown]); // on the back wall after a bite
  body.forEach((p, i) => dot(p, over ? (blink ? [0.2, 0, 0] : [1, 0, 0]) : i ? hsv(Math.max(0.07, 0.13 - i * 0.003), 1, 0.95) : [1, 1, 1])); // yellow to orange
}
function voxel(x, y, z) { return lit.get(x + y * 20 + z * 400); }
start();` },
  { id: 'text', name: 'Text', thumb: { still: true, options: { text: 'Hi', way: 'across', rainbow: true } }, options: [
    { id: 'text', type: 'text', label: 'Your text', max: 60, hint: 'Write something', default: 'Hello' },
    { id: 'way', type: 'choice', label: 'Show it', choices: [['around', 'Around the box'], ['across', 'Across the front'], ['letters', 'Letter by letter']], default: 'around' },
    { id: 'rainbow', label: 'Rainbow colours', default: true },
  ], code: `// Your text in the box: around it, across the front, or one letter after the other.
const PACE = 10, FLY = 0.9, STAY = 0.7; // LEDs per second, and seconds a letter flies and stays in front
const SOLID = [1, 0.8, 0.65, 0.5]; // how bright each layer of a letter is, from its front to its back
const THIN = [1, 0.4]; // around the box the other side shines through, so less depth is easier to read
let line, way, moved = 0, loop, step, sign, near;

function frame(t, dt) {
  const now = letters(options.text ?? 'Hello'); // drawn once, then only looked up
  if (now !== line) say(now.wide ? '' : 'Write a text and it appears here.');
  if (options.way !== way) moved = 0;
  line = now; way = options.way;
  if (way === 'letters') {
    moved = (moved + dt / (FLY + STAY)) % (line.signs.length + 1); // one more, for a pause at the end
    sign = line.signs[Math.floor(moved)];
    near = Math.round(16 * Math.max(0, 1 - moved % 1 * (FLY + STAY) / FLY) ** 1.5); // slows down in front
  } else {
    loop = way === 'across' ? line.wide + 20 : Math.max(76, line.wide + 14); // 76 LEDs are once around the box
    moved = (moved + dt * PACE) % loop;
    step = Math.round(moved);
  }
}
function voxel(x, y, z, t) {
  if (way === 'letters') {
    const column = sign ? x - Math.floor((20 - sign.wide) / 2) : -1;
    return column >= 0 && column < sign.wide && light(sign.from + column, y, SOLID[z - near], t);
  }
  if (way === 'across') return light((x + step) % loop, y, SOLID[z], t);
  // One long line over the front, the right, the back and the left, so it is the right way round from every side.
  const deep = Math.min(x, z, 19 - x, 19 - z);
  const column = deep === z ? x : deep === 19 - x ? 19 + z : deep === 19 - z ? 57 - x : -z;
  return light((column + step + loop) % loop, y, THIN[deep], t);
}
function light(column, y, level, t) {
  if (level) return line.at(column, y, options.rainbow ? hsv(column / 76 + t / 20, 0.9, 1) : colour)?.map(c => c * level);
}` },
  { id: 'check', name: 'Direction check', code: `// Red edge: x, green edge: y, blue edge: z, all starting at 0, 0, 0.
// The white layer walks from front (z = 0) to back (z = 19), one step per second.
// Count the steps you can see to learn how many layers the box really has.
function voxel(x, y, z, t) {
  if (y === 0 && z === 0) return [1, 0, 0];
  if (x === 0 && z === 0) return [0, 1, 0];
  if (x === 0 && y === 0) return [0, 0, 1];
  if (z === Math.floor(t) % 20) return [0.45, 0.45, 0.45];
}` },
  { id: 'script', name: 'Live from a script' },
  { id: 'own', name: 'Your own', code: `// Write your own. Useful: hsv(h, s, v), dist(x, y, z, a, b, c), colour, Math.
function voxel(x, y, z, t) {
  const a = Math.atan2(z - 9.5, x - 9.5) + y * 0.3 + t * 2;
  const d = Math.hypot(x - 9.5, z - 9.5);
  if (d > 9.6) return;
  return hsv(y / 20 + t / 10, 1, Math.cos(a * 2) * 3 - 1.4);
}` },
];
