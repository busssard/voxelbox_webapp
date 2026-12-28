// Each pattern is plain code. voxel(x, y, z, t) gives the colour of one LED:
// [red, green, blue] from 0 to 1, or nothing for off. frame(t, dt) is optional and
// runs once before each frame. x: left to right, y: top to bottom, z: front to back.
// key(name) is optional and gets the turning keys: left, right, up, down. say(text) shows a line.
// release(name) is optional too and is called when such a key is let go.
// digits(text) gives the LEDs of a filled number as a list of [x, y], centred on the front.
// letters(text) draws any text 20 LEDs high: { wide, signs, at }. at(column, y, colour) gives the colour of one LED of it, or nothing.
// tell(data) sends something to the other player, hear(data) is optional and gets what pong.js and the other player send.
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
  { id: 'life', name: 'Game of life', options: [
    { id: 'rule', type: 'choice', label: 'Rule', choices: [['sparks', 'Sparks, short and wild'], ['blocks', 'Blocks, closest to the original'], ['embers', 'Embers, glow for longer'], ['coral', 'Coral, leaves shapes behind']], default: 'embers' },
    { id: 'start', type: 'choice', label: 'Start with', choices: [['turns', 'All three in turn'], ['cloud', 'A random cloud'], ['mirror', 'A cloud with mirrors'], ['gliders', 'Gliders']], default: 'turns' },
  ], code: `// Conway's Game of Life in 3D. Every LED is a cell with 26 neighbours, and the box is closed like a donut:
// what leaves on one side comes back in on the other. New cells are yellow and turn pink, violet and blue with age.
// Space or a game key starts a new world. If a world dies out, stands still or repeats itself, a new one comes by itself.
const RING = ['.##. #..# .##.', '.... #..# .##.'], CONWAY = ['.#. ..# ###', '.#. ..# ###']; // gliders: two layers, each row by row
const RULES = { // with how many living neighbours a cell stays alive, with how many a new one is born, and a glider for this rule
  sparks: [[4, 5], [5], RING], // Carter Bays, 1987
  blocks: [[5, 6, 7], [6], CONWAY], // Carter Bays, 1987. A flat glider of Conway, two layers thick, flies here too
  embers: [[4, 5, 10], [5], RING],
  coral: [[2, 5, 6, 7], [6, 9], CONWAY],
};
const STARTS = ['cloud', 'mirror', 'gliders'];
const PACE = 3, MOST = 6; // generations per second, and the most at any speed, because fast flashing can harm people
const STAY = 4, FADE = 0.8, OLD = 600; // seconds a finished world stays and fades, and after how many generations a world has to go anyway
const COLOURS = [[1, 0.9, 0.5], [1, 0.15, 0.45], [0.55, 0.12, 1], [0.1, 0.25, 1]]; // from new to old
const at = (x, y, z) => (x + 20) % 20 + (y + 20) % 20 * 20 + (z + 20) % 20 * 400;
const clamp = v => Math.min(1, Math.max(0, v)), rnd = n => Math.floor(Math.random() * n);
const around = new Uint16Array(8000 * 26); // where the neighbours of every cell are
for (let i = 0, n = 0; i < 8000; i++) for (let k = 0; k < 27; k++) {
  if (k !== 13) around[n++] = at(i % 20 + k % 3 - 1, Math.floor(i / 20) % 20 + Math.floor(k / 3) % 3 - 1, Math.floor(i / 400) + Math.floor(k / 9) - 1);
}
let cells = new Uint8Array(8000), rule, start, generation, seen, wait, frames = 0, worlds = 0;
let rest = 0, level = 0; // seconds until this world fades out, and how bright it is
const age = new Float32Array(8000), glow = new Float32Array(8000); // in generations, and from 0 to 1

function begin() {
  rule = options.rule; start = options.start;
  cells.fill(0); glow.fill(0);
  const kind = STARTS.includes(start) ? start : STARTS[worlds++ % 3];
  if (kind === 'gliders') gliders(5); else cloud(kind === 'mirror');
  generation = 0; seen = new Map(); rest = Infinity;
  wait = -2; age.fill(-2); // the first picture stands for a moment
  say('Press Space or a game key for a new world.');
}
function cloud(mirror) { // a ball in the middle, a quarter of it alive
  for (let z = 0; z < 20; z++) for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
    cells[at(x, y, z)] = dist(x, y, z, 9.5, 9.5, 9.5) < (mirror ? 9 : 8) && Math.random() < 0.25;
    if (mirror) cells[at(x, y, z)] = cells[at(Math.min(x, 19 - x), y, Math.min(z, 19 - z))]; // left like right, front like back
  }
}
function gliders(count) { // each in its own corner of the box, turned and mirrored at random
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => Math.random() - 0.5).slice(0, count);
  for (const c of corners) {
    const from = [c & 1, c >> 1 & 1, c >> 2].map(v => v * 10 + 2 + rnd(4)), turn = rnd(3), flip = [rnd(2), rnd(2), rnd(2)];
    for (const p of shape(law()[2])) cells[at(...from.map((v, i) => v + (flip[i] ? 3 - p[(i + turn) % 3] : p[(i + turn) % 3])))] = 1;
  }
}
const shape = layers => layers.flatMap((l, z) => l.split(' ').flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [[x, y, z]] : []))));
const law = () => RULES[rule] ?? RULES.embers; // the numbers in use

function neighbours(i, world) {
  let n = 0;
  for (let k = i * 26; k < i * 26 + 26; k++) n += world[around[k]];
  return n;
}
function next() {
  const [stays, born] = law(), before = cells, alive = [];
  cells = before.map((cell, i) => (cell ? stays : born).includes(neighbours(i, before)));
  cells.forEach((cell, i) => { if (cell) alive.push(i); if (cell && !before[i]) age[i] = 0; });
  generation++;
  if (rest < Infinity) return; // finished already, it only goes on until it is dark
  const picture = alive.join(), last = generation - seen.get(picture);
  seen.set(picture, generation);
  if (!alive.length) finish('died out after ' + generation + ' generations', 1);
  else if (last === 1) finish('stands still after ' + (generation - 1) + ' generations', STAY);
  else if (last) finish('repeats itself every ' + last + ' generations', STAY);
  else if (generation === OLD) finish('is ' + OLD + ' generations old', STAY);
}
function finish(why, seconds) { rest = seconds; say('This world ' + why + '. A new one comes by itself.'); }
function key(name) { if (level === 1) rest = 0; } // 'space' or a game key

function frame(t, dt) {
  if (options.rule !== rule || options.start !== start) rest = 0;
  rest -= dt;
  level = clamp(level + (rest > 0 ? dt : -dt) / FADE);
  if (rest <= 0 && !level) begin();
  wait += dt * PACE; frames++;
  if (wait >= 1 && frames >= 30 / MOST) { wait = Math.min(1, wait - 1); frames = 0; next(); }
  for (let i = 0; i < 8000; i++) {
    age[i] += (cells[i] ? 1 : 3) * dt * PACE;
    glow[i] = clamp(glow[i] + (cells[i] ? 2.5 : -0.8) * dt * PACE); // nothing goes on or off at once
  }
}
function voxel(x, y, z) {
  const i = x + y * 20 + z * 400;
  if (!glow[i]) return;
  const old = Math.min(2.99, Math.log2(1 + Math.max(0, age[i] - 0.5))), c = Math.floor(old); // changes quickly at first, slowly later
  return COLOURS[c].map((v, k) => (v + (COLOURS[c + 1][k] - v) * (old - c)) * glow[i] * level);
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
  { id: 'pong', name: 'Pong', code: `// Pong for two: one player is behind the front (orange), the other one behind the back (blue). First to 7.
// The arrow keys or W A S D move the paddle. The further outside it hits the ball, the more the ball turns away.
// The faint square on the walls is as deep in the box as the ball, its bright spots are straight beside the ball.
// Without an opponent the computer plays. With one, the host calculates the game, the guest sends its paddle.
const WIN = 7, HALF = 3, MOVE = 16; // points, half a paddle, LEDs per second of a paddle
const SLOW = 11, FAST = 28, FASTER = 1.07; // LEDs per second of the ball at first and at most, and faster with every hit
const LOW = [1, 1, 1.5], HIGH = [18, 18, 17.5]; // where the middle of the ball turns around
const TINT = [[1, 0.42, 0], [0.08, 0.35, 1]], NAME = ['orange', 'blue'], WALL = [0.45, 1, 0.6];
const LAST = { count: 3, ready: 0.8, point: 3 }; // seconds
const pads = [{ x: 9.5, y: 9.5 }, { x: 9.5, y: 9.5 }], ball = { p: [9.5, 9.5, 9.5], v: [0, 0, 0] };
let role = '', side = 0, auto = true, cube = false, hold = false; // role: host, guest or nothing. auto: nobody has pressed a key yet. cube: this goes to the real box
let points, phase, left, scorer, said, lit, held = {}, slip = [0, 0];
let sent = 0, newest = 0, echo = 0, goal, age, lead = 0, off = [0, 0, 0], trail = []; // for a game over the network
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const round = v => Math.round(v * 100) / 100;

function start() {
  points = [0, 0]; scorer = Math.random() < 0.5 ? 0 : 1; said = '';
  enter(role ? 'count' : 'ready');
  serve();
}
function enter(next) { phase = next; left = LAST[next] || 0; }
function serve() { // towards the player who just scored
  const turn = Math.random() * 2 * Math.PI, wide = SLOW * 0.35;
  ball.p = [9.5, 9.5, 9.5];
  ball.v = [wide * Math.cos(turn), wide * Math.sin(turn), (scorer ? 1 : -1) * Math.sqrt(SLOW * SLOW - wide * wide)];
}

// Moves the ball from one bounce to the next, so it never skips a wall or a paddle, however fast it is.
// Gives the side that missed, or -1. ago: how many seconds back in time this starts, for the guest.
function fly(dt, ago = 0) {
  const { p, v } = ball;
  while (dt > 0) {
    let time = dt, axis = -1;
    for (let i = 0; i < 3; i++) {
      const wait = v[i] ? Math.max(0, ((v[i] > 0 ? HIGH : LOW)[i] - p[i]) / v[i]) : Infinity;
      if (wait <= time) { time = wait; axis = i; }
    }
    for (let i = 0; i < 3; i++) p[i] += v[i] * time;
    dt -= time; ago -= time;
    if (axis < 0) return -1;
    if (axis < 2) v[axis] = -v[axis];
    else if (!strike(v[2] > 0 ? 1 : 0, ago)) return v[2] > 0 ? 1 : 0;
  }
  return -1;
}
function strike(at, ago) { // does the paddle hit? Then the ball turns around
  const { p, v } = ball, pad = (at === side && ago > 0 && trail[Math.round(ago * 30)]) || pads[at];
  const x = p[0] - pad.x, y = p[1] - pad.y, reach = HALF + 0.8;
  if (Math.abs(x) > reach || Math.abs(y) > reach) return false;
  const speed = Math.min(FAST, Math.hypot(...v) * FASTER);
  let across = v[0] * 0.4 + x / reach * speed * 0.5, down = v[1] * 0.4 + y / reach * speed * 0.5;
  const most = speed * 0.7 / Math.max(speed * 0.7, Math.hypot(across, down)); // always goes on to the other side
  across *= most; down *= most;
  v.splice(0, 3, across, down, (at ? -1 : 1) * Math.sqrt(speed * speed - across * across - down * down));
  slip = [0, 1].map(() => (Math.random() - 0.5) * 7.4); // how well the computer aims next time
  return true;
}
function play(dt) { // the rules, not for the guest
  if (hold) { if (phase === 'play') enter('ready'); return; }
  if (phase === 'play') {
    const missed = fly(dt);
    if (missed < 0) return;
    scorer = 1 - missed; points[scorer]++;
    enter(points[scorer] === WIN ? 'over' : 'point');
  } else if (phase !== 'over' && (left -= dt) <= 0) {
    left = 0;
    if (phase === 'point') serve();
    enter(phase === 'ready' ? 'play' : 'ready');
  }
}

// paddles
const place = v => clamp(v, HALF - 0.5, 19.5 - HALF);
function heading() { // from behind the box right is left
  const across = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  return [side ? -across : across, (held.down ? 1 : 0) - (held.up ? 1 : 0)];
}
function reachFor(pad, x, y, far) { pad.x = place(pad.x + clamp(x - pad.x, -far, far)); pad.y = place(pad.y + clamp(y - pad.y, -far, far)); }
function computer(at, dt) {
  const coming = (ball.v[2] > 0) === (at === 1) && phase === 'play';
  reachFor(pads[at], coming ? ball.p[0] + slip[0] : 9.5, coming ? ball.p[1] + slip[1] : 9.5, MOVE * 0.55 * dt);
}
function follow(pad, dt) { // the opponent: goes on in the same direction until the next message, and never jumps
  if (!goal) return;
  if (age > 0 && age < 0.15) { goal.x = place(goal.x + goal.dx * MOVE * dt); goal.y = place(goal.y + goal.dy * MOVE * dt); }
  age += dt;
  reachFor(pad, goal.x, goal.y, MOVE * 1.6 * dt);
}
function key(name) {
  held[name] = true;
  if (role) return;
  if (auto || phase === 'over') { auto = false; start(); }
}
function release(name) { held[name] = false; }

function hear(m) { // from the page: a game begins or ends, stands still, or goes to the box. Or from the opponent, already checked
  if ('role' in m) {
    role = m.role; side = role === 'guest' ? 1 : 0; auto = !role; cube = hold = false;
    sent = newest = echo = lead = 0; goal = null; trail = []; held = {};
    for (const pad of pads) pad.x = pad.y = 9.5;
    return start();
  }
  if ('again' in m) return start();
  if ('cube' in m) { cube = m.cube; return; }
  if ('hold' in m) { hold = m.hold; return; }
  if (m.n <= newest) return; // overtaken by a newer one
  newest = m.n; echo = m.at; age = 0;
  goal = { x: m.x, y: m.y, dx: m.dx, dy: m.dy };
  if (role === 'guest') correct(m);
}
function correct(m) { // The guest sees the ball as far ahead as its own paddle needs to get to the host and back
  if (m.echo) lead += (clamp((performance.now() - m.echo) / 1000, 0, 0.4) - lead) * (lead ? 0.1 : 1);
  const old = ball.p.map((v, i) => v + off[i]), same = phase === 'play' && m.phase === 'play';
  if (m.points[0] > points[0]) scorer = 0; else if (m.points[1] > points[1]) scorer = 1;
  phase = m.phase; left = m.left; points = m.points;
  ball.p = m.p; ball.v = m.v;
  if (phase === 'play') fly(lead, lead);
  off = old.map((v, i) => v - ball.p[i]); // no jump: a difference fades away
  if (!same || Math.hypot(...off) > 5) off = [0, 0, 0];
}

function frame(t, dt) {
  const mine = pads[side], [dx, dy] = heading();
  if (auto) computer(side, dt);
  else { mine.x = place(mine.x + dx * MOVE * dt); mine.y = place(mine.y + dy * MOVE * dt); }
  if (role) follow(pads[1 - side], dt); else computer(1 - side, dt);
  trail.unshift({ x: mine.x, y: mine.y }); trail.length = Math.min(trail.length, 15);
  if (role !== 'guest') play(dt);
  else if (age < 0.3) {
    if (phase === 'play') fly(dt); else left = Math.max(0, left - dt);
    off = off.map(v => v * 0.8);
  }
  if (role) {
    const paddle = { n: ++sent, at: Math.round(performance.now()), x: round(mine.x), y: round(mine.y), dx, dy };
    tell(role === 'guest' ? paddle : { ...paddle, echo, phase, left: round(left), points, p: ball.p.map(round), v: ball.v.map(round) });
  }
  speak();
  draw(t);
}
function speak() {
  const own = points[side], other = points[1 - side], now = [phase, own, other, auto].join();
  if (now === said || (phase === 'play' && said)) return;
  said = now;
  if (phase === 'over') return say((own > other ? 'You won ' : 'You lost ') + own + ' to ' + other + (role ? '' : '. Press an arrow key to play again.'));
  if (phase === 'point') return say((scorer === side ? 'Your point, ' : 'Point for the other side, ') + own + ' to ' + other);
  if (auto) say('Press an arrow key to practise against the computer.');
  else if (!own && !other) say('You are ' + NAME[side] + ', your paddle is right in front of you. First to ' + WIN + '.');
}

// picture
function dot(x, y, z, c, level) {
  if (x < 0 || y < 0 || z < 0 || x > 19 || y > 19 || z > 19 || level <= 0) return;
  const i = x + y * 20 + z * 400, old = lit.get(i);
  lit.set(i, old ? old.map((v, k) => Math.max(v, c[k] * level)) : c.map(v => v * level));
}
function number(text, facing, tints) { // solid and four LEDs deep. facing: readable from the front, right, back or left
  for (const [across, y] of digits(text)) for (let d = 0; d < 4; d++) {
    const c = tints[across < 7 ? 0 : across > 12 ? 1 : 2], level = d ? 0.65 - d * 0.1 : 1; // bright on the side to read, darker behind
    if (facing === 0) dot(across, y, 8 + d, c, level);
    if (facing === 1) dot(11 - d, y, across, c, level);
    if (facing === 2) dot(19 - across, y, 11 - d, c, level);
    if (facing === 3) dot(8 + d, y, 19 - across, c, level);
  }
}
function draw(t) {
  const white = [1, 1, 1], own = side * 2; // the own preview shows numbers the right way round, the real box turns them to everybody
  lit = new Map();
  if (phase === 'count') return number(String(Math.max(1, Math.ceil(left))), cube ? 0 : own, [white, white, white]);
  if (phase === 'point' || phase === 'over') {
    const facing = !cube ? own : phase === 'over' ? Math.floor(t / 1.5) % 4 : left > 1.5 ? 0 : 2, near = facing === 1 ? 0 : facing === 3 ? 1 : facing / 2;
    const shine = phase === 'over' ? 0.35 + 0.35 * Math.sin(t * 5) : 0; // the winner glows
    const tint = [near, 1 - near].map(who => TINT[who].map(v => (who === scorer ? v + (1 - v) * shine : v)));
    return number(points[near] + ':' + points[1 - near], facing, [...tint, [0.5, 0.5, 0.5]]);
  }
  const p = ball.p.map((v, i) => v + off[i]), deep = Math.round(p[2]), beside = (i, a) => Math.abs(i - p[a]) < 1.1;
  for (let i = 0; i < 20; i++) for (const a of [0, 19]) {
    for (const b of [0, 19]) dot(a, b, i, WALL, 0.3); // the long edges
    dot(i, a, deep, beside(i, 0) ? white : WALL, beside(i, 0) ? 0.9 : 0.5);
    dot(a, i, deep, beside(i, 1) ? white : WALL, beside(i, 1) ? 0.9 : 0.5);
  }
  pads.forEach((pad, at) => { // a bright frame, so the ball stays visible through the own paddle
    for (let j = 0; j < 2 * HALF; j++) for (let i = 0; i < 2 * HALF; i++) {
      const rim = i % (2 * HALF - 1) === 0 || j % (2 * HALF - 1) === 0;
      dot(Math.round(pad.x - HALF + 0.5) + i, Math.round(pad.y - HALF + 0.5) + j, at * 19, TINT[at], rim ? 1 : 0.4);
    }
  });
  for (let z = deep - 1; z <= deep + 2; z++) for (let y = Math.floor(p[1]) - 1; y <= p[1] + 2; y++) for (let x = Math.floor(p[0]) - 1; x <= p[0] + 2; x++) dot(x, y, z, white, Math.min(1, 2.3 - dist(x, y, z, ...p)));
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
