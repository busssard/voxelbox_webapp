import { EXAMPLES } from './examples.js';
import { ROCKS } from './rocks.js';

// Each pattern is plain code. voxel(x, y, z, t) gives the colour of one LED:
// [red, green, blue] from 0 to 1, or nothing for off. frame(t, dt) is optional and
// runs once before each frame. x: left to right, y: top to bottom, z: front to back.
// key(name) is optional and gets the turning keys: left, right, up, down. say(text) shows a line.
// release(name) is optional too and is called when such a key is let go. aim({ x, y }) gets positions from 0 to 1, one of them may be missing.
// With two players on one device all three get the player, 1 or 2, after that.
// digits(text) gives the LEDs of a filled number as a list of [x, y], centred on the front.
// sandbox(materials, reactions, start) gives the world of the Sandbox, see sandbox.js.
// letters(text, high) draws any text, 20 LEDs high or less: { wide, signs, at }. at(column, y, colour) gives the colour of one LED of it, or nothing.
// tell(data) sends something to the other player, hear(data) is optional and gets what pong.js and the other player send.
export const PATTERNS = [
  { id: 'model', name: '3D model or scan' },
  { id: 'camera', name: 'Camera' },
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
  { id: 'pong', name: 'Pong', code: `// Pong for two (front and back, first to 7) or for four (one on each side, 3 lives each, the last one wins).
// The arrow keys or W A S D move the paddle. The further outside it hits the ball, the more the ball turns away.
// For two, the faint square on the walls is as deep in the box as the ball. Bright spots are straight beside the ball.
// Without other players the computer plays. With them, the host calculates the game, the guests send their paddles. Or two play on one device.
const WIN = 7, LIVES = 3, HALF = 3, MOVE = 16; // points for two, lives for four, half a paddle, LEDs per second of a paddle
const SLOW = 11, FAST = 28, FASTER = 1.07; // LEDs per second of the ball at first and at most, and faster with every hit
const MORE = [8, 18]; // for four: after so many seconds a second and a third ball join in
const LAST = { count: 3, ready: 0.8, point: 3, over: 1.5 }; // seconds, the last one until a key begins a new game
// The sides: 0 front, 1 right, 2 back, 3 left. For each the axis it closes, whether it is at the high end of it, and whether its player has x or z growing to the right
const AXIS = [2, 0, 2, 0], HIGH = [false, true, true, false], WAY = [1, 1, -1, -1], along = at => 2 - AXIS[at];
const NAME = ['orange', 'pink', 'blue', 'green'], PLACE = ['front', 'right side', 'back', 'left side'], ALL = [0, 1, 2, 3];
const TINT = [[1, 0.42, 0], [1, 0, 0.5], [0.1, 0.5, 1], [0, 0.75, 0.25]], WALL = [0.45, 1, 0.6], WHITE = [1, 1, 1];
const BALL = [[1, 1, 1], [1, 1, 0.1], [0.2, 1, 1], [1, 0.5, 0.9]]; // the next one after every hit on the top or the bottom: all lighter than paddles and walls, also for colour blind people
const pads = ALL.map(() => ({ x: 9.5, y: 9.5 })); // x is along the side, so it is z of the box for right and left
let role = '', four = false, side = 0, by = ['here', '', 'computer', '']; // role: host, guest, both (two players here) or nothing. by: who plays each side, here, far, computer, or nobody
let auto = true, cube = false, hold = false; // auto: nobody plays yet. cube: this goes to the real box
let count, phase, left, last, said, lit, balls = [], time = 0; // count: points or lives of each side. last: who scored, for four who lost a life or won
let held = ALL.map(() => ({})), aims = [], slip = ALL.map(() => [0, 0]); // per side: keys that are down, the place to go to, how badly the computer aims
let net = ALL.map(() => ({ newest: 0, echo: 0, age: 9 })), sent = 0, lead = 0, trail = []; // for a game over the network
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const round = v => Math.round(v * 100) / 100;
const open = at => (four ? count[at] > 0 : at % 2 === 0); // all other sides are walls
const any = list => list[Math.floor(Math.random() * list.length)];

function start() {
  count = ALL.map(() => (four ? LIVES : 0)); last = any([0, 2]); said = '';
  enter(role || cube ? 'count' : 'ready');
  serve();
}
function enter(next) { phase = next; left = four && next === 'point' ? 2.4 : LAST[next] || 0; }
function serve() { balls = [launch(balls[0]?.tone)]; time = 0; }
function launch(tone = 0) { // from the middle towards the one who just scored, for four towards anybody
  const at = four ? any(ALL.filter(open)) : last, turn = Math.random() * 2 * Math.PI, wide = SLOW * 0.35, v = [0, 0, 0];
  v[along(at)] = wide * Math.cos(turn); v[1] = wide * Math.sin(turn); v[AXIS[at]] = (HIGH[at] ? 1 : -1) * Math.sqrt(SLOW * SLOW - wide * wide);
  return { p: [9.5, 9.5, 9.5], v, tone, off: [0, 0, 0] };
}

// Moves a ball from one bounce to the next, so it never skips a wall or a paddle, however fast it is.
// Gives the side that missed, or -1. ago: how many seconds back in time this starts, for a guest.
function fly(ball, dt, ago = 0) {
  const { p, v } = ball, to = i => (i === 1 ? -1 : ALL.find(at => AXIS[at] === i && HIGH[at] === v[i] > 0)); // the side it flies to, -1 for top and bottom
  while (dt > 0) {
    let time = dt, axis = -1;
    for (let i = 0; i < 3; i++) {
      const edge = i !== 1 && open(to(i)) ? 1.5 : 1, wait = v[i] ? Math.max(0, ((v[i] > 0 ? 19 - edge : edge) - p[i]) / v[i]) : Infinity;
      if (wait <= time) { time = wait; axis = i; }
    }
    for (let i = 0; i < 3; i++) p[i] += v[i] * time;
    dt -= time; ago -= time;
    if (axis < 0) return -1;
    const at = to(axis);
    if (at >= 0 && open(at)) { if (!strike(ball, at, ago)) return at; continue; }
    v[axis] = -v[axis];
    if (axis === 1) ball.tone = (ball.tone + 1) % BALL.length;
    else if (four) drift(ball, axis);
  }
  return -1;
}
function strike({ p, v }, at, ago) { // does the paddle hit? Then the ball turns around
  const pad = (at === side && ago > 0 && trail[Math.round(ago * 30)]) || pads[at], a = along(at);
  const x = p[a] - pad.x, y = p[1] - pad.y, reach = HALF + 0.8;
  if (Math.abs(x) > reach || Math.abs(y) > reach) return false;
  const speed = Math.min(FAST, Math.hypot(...v) * FASTER);
  let across = v[a] * 0.4 + x / reach * speed * 0.5, down = v[1] * 0.4 + y / reach * speed * 0.5;
  const most = speed * 0.7 / Math.max(speed * 0.7, Math.hypot(across, down)); // always goes on to the other side
  v[a] = across *= most; v[1] = down *= most;
  v[AXIS[at]] = (HIGH[at] ? -1 : 1) * Math.sqrt(speed * speed - across * across - down * down);
  slip = slip.map(() => [0, 1].map(() => (Math.random() - 0.5) * 7.4));
  return true;
}
function drift({ p, v }, axis) { // a wall where somebody is out turns the ball a little, or it could go back and forth between two of them forever
  const other = 2 - axis, turn = 0.9 * Math.sin(p[other] * 7 + p[1] * 13), flat = Math.hypot(v[axis], v[other]), angle = clamp(Math.atan2(v[other], Math.abs(v[axis])) + turn, -1.2, 1.2);
  v[axis] = Math.sign(v[axis]) * flat * Math.cos(angle); v[other] = flat * Math.sin(angle); // the same turn for the guests, who calculate it too
}
function play(dt) { // the rules, not for a guest
  if (hold) { if (phase === 'play') enter('ready'); return; }
  if (phase === 'play') {
    time += dt;
    if (four && time > MORE[balls.length - 1]) balls.push(launch(balls.length));
    for (const ball of balls) { const missed = fly(ball, dt); if (missed >= 0) return lose(missed); }
  } else if ((left -= dt) <= 0) {
    left = 0;
    if (phase === 'over') return;
    if (phase === 'point') serve();
    enter(phase === 'ready' ? 'play' : 'ready');
  }
}
function lose(at) {
  if (four) {
    last = at; count[at]--;
    const rest = ALL.filter(open);
    if (rest.length > 1) return enter('point');
    last = rest[0];
    return enter('over');
  }
  last = 2 - at; count[last]++;
  enter(count[last] === WIN ? 'over' : 'point');
}

// paddles
const place = v => clamp(v, HALF - 0.5, 19.5 - HALF);
const seat = player => (role === 'both' ? (player - 1) * 2 : side); // the side of this player
function heading(at) { // as the player sees it, from behind the own paddle
  const { left, right, up, down } = held[at];
  return aims[at] ? [0, 0] : [((right ? 1 : 0) - (left ? 1 : 0)) * WAY[at], (down ? 1 : 0) - (up ? 1 : 0)];
}
function steer(at, dt) { // by a player here
  const pad = pads[at], [dx, dy] = heading(at);
  if (aims[at]) return reachFor(pad, aims[at].x, aims[at].y, MOVE * 1.5 * dt); // not at once, that would be unfair against keys
  pad.x = place(pad.x + dx * MOVE * dt); pad.y = place(pad.y + dy * MOVE * dt);
}
function reachFor(pad, x, y, far) { pad.x = place(pad.x + clamp(x - pad.x, -far, far)); pad.y = place(pad.y + clamp(y - pad.y, -far, far)); }
function computer(at, dt) { // goes to where the next ball is now, but not fast enough for every ball
  const a = AXIS[at], soon = b => ((HIGH[at] ? 17.5 : 1.5) - b.p[a]) / b.v[a];
  const next = phase === 'play' && balls.filter(b => b.v[a] > 0 === HIGH[at]).sort((b, c) => soon(b) - soon(c))[0];
  reachFor(pads[at], next ? next.p[along(at)] + slip[at][0] : 9.5, next ? next.p[1] + slip[at][1] : 9.5, MOVE * 0.55 * dt);
}
function follow(at, dt) { // somebody far away: goes on in the same direction until the next message, and never jumps
  const from = net[at], { goal } = from;
  if (!goal) return;
  if (from.age > 0 && from.age < 0.15) { goal.x = place(goal.x + goal.dx * MOVE * dt); goal.y = place(goal.y + goal.dy * MOVE * dt); }
  reachFor(pads[at], goal.x, goal.y, MOVE * 1.6 * dt);
}
function key(name, player = 1) {
  const at = seat(player), fresh = !held[at][name];
  held[at][name] = true; aims[at] = null;
  if (auto || (fresh && phase === 'over' && !left && !by.includes('far'))) { auto = false; start(); } // a key still held from the last ball does not count
}
function release(name, player = 1) { held[seat(player)][name] = false; }
function aim(to, player = 1) {
  const at = seat(player), goal = aims[at] ||= { ...pads[at] }, spot = v => HALF - 0.5 + v * (20 - 2 * HALF);
  if (to.x >= 0 && to.x <= 1) goal.x = spot(WAY[at] < 0 ? 1 - to.x : to.x);
  if (to.y >= 0 && to.y <= 1) goal.y = spot(to.y);
  if (auto) { auto = false; start(); }
}

function hear(m) { // from the page: a game begins or ends, somebody comes or goes, the game goes to the box. Or from another player (from: the side), already checked
  if ('role' in m) {
    role = m.role; four = Boolean(m.four); side = m.side ?? (role === 'guest' ? 2 : 0); auto = !role; cube = hold = false;
    by = m.by ?? ['here', '', role === 'both' ? 'here' : role ? 'far' : 'computer', ''];
    if (role === 'guest') by = ALL.map(at => (at === side ? 'here' : four || at === 0 ? 'far' : ''));
    net = ALL.map(() => ({ newest: 0, echo: 0, age: 9 })); sent = lead = 0; trail = []; held = ALL.map(() => ({})); aims = []; balls = [];
    for (const pad of pads) pad.x = pad.y = 9.5;
    return start();
  }
  if ('again' in m) return start();
  if ('cube' in m) { // the box gets a real game, not the computer against itself
    cube = m.cube;
    if (cube && auto && !role) { auto = false; start(); }
    return;
  }
  if ('hold' in m) { hold = m.hold; return; }
  if ('seat' in m) { by[m.seat] = m.by; return; } // somebody left, or the computer plays for a moment
  const from = net[m.from];
  if (m.n <= from.newest) return; // overtaken by a newer one
  Object.assign(from, { newest: m.n, echo: m.at, age: 0 });
  if (role === 'guest') correct(m); else from.goal = { x: m.x, y: m.y, dx: m.dx, dy: m.dy };
}
function correct(m) { // A guest sees the balls as far ahead as the own paddle needs to get to the host and back
  if (m.echo) lead += (clamp((performance.now() - m.echo) / 1000, 0, 0.4) - lead) * (lead ? 0.1 : 1);
  const now = four ? m.count : [m.points[0], 0, m.points[1], 0], same = phase === 'play' && m.phase === 'play', old = balls.map(b => b.p.map((v, i) => v + b.off[i]));
  last = four ? m.last : ALL.find(at => now[at] > count[at]) ?? last;
  phase = m.phase; left = m.left; count = now;
  (four ? m.pads : [m]).forEach((pad, at) => { if (at !== side) net[at].goal = { x: pad.x, y: pad.y, dx: pad.dx, dy: pad.dy }; net[at].age = 0; });
  balls = (four ? m.balls : [m]).map(({ p, v, tone }, n) => {
    const ball = { p, v, tone, off: [0, 0, 0] };
    if (phase === 'play') fly(ball, lead, lead);
    if (same && old[n]) ball.off = old[n].map((v, i) => v - ball.p[i]); // no jump: a difference fades away
    if (Math.hypot(...ball.off) > 5) ball.off = [0, 0, 0];
    return ball;
  });
}

function frame(t, dt) {
  const mine = pads[side];
  for (const at of ALL.filter(open)) {
    if (by[at] === 'here') (auto ? computer : steer)(at, dt);
    else if (by[at] === 'far' && !(four && role === 'host' && net[at].age > 1)) follow(at, dt);
    else computer(at, dt); // also for somebody who is silent for a moment
  }
  for (const from of net) from.age += dt;
  trail.unshift({ ...mine }); trail.length = Math.min(trail.length, 15);
  if (role !== 'guest') play(dt);
  else if (net.some(n => n.age < 0.3)) {
    if (phase === 'play') for (const ball of balls) { fly(ball, dt); ball.off = ball.off.map(v => v * 0.8); }
    else left = Math.max(0, left - dt);
  }
  report();
  speak();
  draw(t);
}
function report() { // to the page and the other players
  if (!role) return;
  if (role === 'both') return tell({ phase, points: [count[0], count[2]], aims: [0, 2].map(at => ({ x: ((WAY[at] < 0 ? 19 - pads[at].x : pads[at].x) - 2.5) / 14, y: (pads[at].y - 2.5) / 14 })) });
  const [dx, dy] = heading(side), paddle = { n: ++sent, at: Math.round(performance.now()), x: round(pads[side].x), y: round(pads[side].y), dx, dy };
  if (role === 'guest') return tell(paddle);
  const list = balls.map(({ p, v, tone }) => ({ p: p.map(round), v: v.map(round), tone })), game = { phase, left: round(left) };
  if (!four) return tell({ ...paddle, ...game, echo: net[2].echo, points: [count[0], count[2]], ...list[0] });
  const goes = at => (by[at] === 'here' ? heading(at) : by[at] === 'far' && net[at].goal ? [net[at].goal.dx, net[at].goal.dy] : [0, 0]);
  tell({ n: paddle.n, at: paddle.at, ...game, echoes: net.map(n => n.echo), count, last, balls: list, pads: pads.map((p, at) => ({ x: round(p.x), y: round(p.y), dx: goes(at)[0], dy: goes(at)[1] })) });
}
function speak() {
  const now = [phase, count, auto, last].join();
  if (now === said || (phase === 'play' && said)) return;
  said = now;
  const own = count[side], other = count[2 - side], who = NAME[last][0].toUpperCase() + NAME[last].slice(1), begun = count.some(n => n !== (four ? LIVES : 0));
  if (four) {
    if (phase === 'over') return say(last === side ? 'You won!' : who + ' wins.');
    if (phase === 'point') return say((last === side ? 'You lost a life, ' : who + ' lost a life, ') + (count[last] || 'none') + ' left.' + (count[last] ? '' : last === side ? ' You are out, your side is a wall now.' : ' That side is a wall now.'));
    if (!begun) say('You are ' + NAME[side] + ', at the ' + PLACE[side] + ' of the box. ' + LIVES + ' lives, the last one wins.');
    return;
  }
  if (role === 'both') return say(phase === 'over' ? who + ' wins ' + count[last] + ' to ' + count[2 - last] : phase === 'point' ? 'Point for ' + NAME[last] + ', ' + count[0] + ' to ' + count[2] : 'Orange against blue. First to ' + WIN + '.');
  if (phase === 'over') return say((own > other ? 'You won ' : 'You lost ') + own + ' to ' + other + (role ? '' : '. Press an arrow key to play again.'));
  if (phase === 'point') return say((last === side ? 'Your point, ' : 'Point for the other side, ') + own + ' to ' + other);
  if (auto) say('Press an arrow key to practise against the computer.');
  else if (!begun) say('You are ' + NAME[side] + ', your paddle is right in front of you. First to ' + WIN + '.');
}

// picture
function dot(x, y, z, c, level) {
  if (x < 0 || y < 0 || z < 0 || x > 19 || y > 19 || z > 19 || level <= 0) return;
  const i = x + y * 20 + z * 400, old = lit.get(i);
  lit.set(i, old ? old.map((v, k) => Math.max(v, c[k] * level)) : c.map(v => v * level));
}
function onSide(at, across, y, deep, c, level) { // across: from left to right for somebody who stands there, deep: LEDs into the box
  const u = WAY[at] < 0 ? 19 - across : across, d = HIGH[at] ? 19 - deep : deep;
  if (AXIS[at] === 2) dot(u, y, d, c, level); else dot(d, y, u, c, level);
}
function number(text, facing, tints) { // solid and four LEDs deep, to read from this side, bright there and darker behind
  for (const [across, y] of digits(text)) for (let d = 0; d < 4; d++) onSide(facing, across, y, 8 + d, tints[across < 7 ? 0 : across > 12 ? 1 : 2], d ? 0.65 - d * 0.1 : 1);
}
function draw(t) {
  const turns = cube || role === 'both', ahead = Math.ceil(left) - left; // the own preview shows numbers the right way round, the real box turns them to everybody
  lit = new Map();
  if (phase === 'count') return number(Math.max(1, Math.ceil(left)), !turns ? side : four ? Math.floor((3 - left) * 2) % 4 : ahead < 0.5 ? 0 : 2, [WHITE, WHITE, WHITE]);
  const shine = phase === 'over' ? 0.35 + 0.35 * Math.sin(t * 5) : 0, tint = at => TINT[at].map(v => (at === last ? v + (1 - v) * shine : v)); // the winner glows
  if (phase === 'point' || phase === 'over') {
    const facing = !turns ? side : phase === 'over' ? Math.floor(t / 1.5) % 4 : four ? Math.floor((2.4 - left) / 0.6) % 4 : left > 1.5 ? 0 : 2;
    if (four) return number(phase === 'over' ? 1 : count[last], facing, [tint(last), tint(last), tint(last)]); // the lives that are left, or the first place
    const near = facing < 2 ? 0 : 2;
    return number(count[near] + ':' + count[2 - near], facing, [tint(near), tint(2 - near), [0.5, 0.5, 0.5]]);
  }
  for (let i = 0; i < 20; i++) for (const a of [0, 19]) for (const b of [0, 19]) if (four) dot(a, i, b, WHITE, 0.2); else dot(a, b, i, WALL, 0.3); // the long edges
  for (const { p, off, tone } of balls) {
    const [x, y, z] = [0, 1, 2].map(i => p[i] + off[i]), deep = Math.round(z), near = (i, v) => Math.abs(i - v) < 1.1;
    for (let i = 0; i < 20; i++) for (const a of [0, 19]) {
      if (!four || near(i, x)) dot(i, a, deep, near(i, x) ? WHITE : WALL, near(i, x) ? 0.9 : 0.5);
      if (!four || near(i, y)) dot(a, i, deep, near(i, y) ? WHITE : WALL, near(i, y) ? (four ? 0.6 : 0.9) : 0.5);
      if (four && near(i, y)) dot(Math.round(x), i, a, WHITE, 0.6);
      if (four && a) { dot(i, a, deep, WALL, 0.3); dot(Math.round(x), a, i, WALL, 0.3); } // a cross on the floor under the ball
    }
    for (let k = deep - 1; k <= deep + 2; k++) for (let j = Math.floor(y) - 1; j <= y + 2; j++) for (let i = Math.floor(x) - 1; i <= x + 2; i++) {
      const away = dist(i, j, k, x, y, z), core = clamp(1.1 - away, 0, 1); // white inside, so it is always the brightest thing
      dot(i, j, k, BALL[tone].map(v => v + (1 - v) * core), Math.min(1, 2.3 - away));
    }
  }
  for (const at of ALL) {
    if (open(at)) paddle(at);
    if (four) for (let i = 0; i < count[at]; i++) onSide(at, 10 - count[at] + 2 * i, 0, 0, TINT[at], 1); // lives are lights on the upper edge
    if (four && !count[at]) for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) if ((i + j) % 4 === 0) onSide(at, i, j, 0, WALL, 0.22); // out: a wall
  }
}
function paddle(at) { // a bright frame, so the ball stays visible through the own paddle. For four each has an own pattern inside, for those who cannot tell the colours apart
  const pad = pads[at], from = Math.round(pad.x - HALF + 0.5), top = Math.round(pad.y - HALF + 0.5), end = 2 * HALF - 1, high = HIGH[at] ? 19 : 0;
  for (let j = 0; j <= end; j++) for (let i = 0; i <= end; i++) {
    const rim = i % end === 0 || j % end === 0, corner = (i < 2 || i > end - 2) && (j < 2 || j > end - 2), mark = four && at % 2 ? (at === 1 ? rim || i === j || i === end - j : corner || (i > 1 && i < end - 1 && j > 1 && j < end - 1)) : rim;
    if (AXIS[at] === 2) dot(from + i, top + j, high, TINT[at], mark ? 1 : 0.4); else dot(high, top + j, from + i, TINT[at], mark ? 1 : 0.4);
  }
}
function voxel(x, y, z) { return lit.get(x + y * 20 + z * 400); }
start();` },
  { id: 'sandbox', name: 'Sandbox', code: `// A world of 20 x 20 x 20 cells. Pour something in and watch what it does to the rest.
// Add your own material: one line here, and what it does to others in the list below.
// is: powder, liquid, gas or solid. weight: heavier things sink in liquids. slow: 0 to 1, how lazily it moves.
// lasts: how many seconds on average until it becomes something else. glow: always bright. clear: you can look through it.
// pushes: throws up what is loose around it, that many cells far, when it ends. pour: how much comes out, 1 is normal.
// drinks: grows with it, up to tall cells, with a flower on top, and dries up from the top after so many seconds.
// tint: [red, green, blue] from 0 to 1, or a list of several. tip: stays hidden until somebody makes it.
const materials = {
  sand:      { name: 'Sand', is: 'powder', weight: 16, tint: [1, 0.7, 0.15] },
  stone:     { name: 'Stone', is: 'solid', weight: 25, tint: [0.5, 0.48, 0.6] },
  wood:      { name: 'Wood', is: 'solid', weight: 7, tint: [0.55, 0.22, 0.04] },
  seed:      { name: 'Seeds', is: 'powder', weight: 12, pour: 0.15, tint: [0.25, 0.8, 0.55] },
  water:     { name: 'Water', is: 'liquid', weight: 10, tint: [0.03, 0.25, 1] },
  oil:       { name: 'Oil', is: 'liquid', weight: 8, slow: 0.3, tint: [0.42, 0.06, 0.6] },
  acid:      { name: 'Acid', is: 'liquid', weight: 11, tint: [0.6, 1, 0] },
  lava:      { name: 'Lava', is: 'liquid', weight: 26, slow: 0.8, glow: true, tint: [[1, 0.1, 0], [1, 0.16, 0], [1, 0.26, 0.02]] },
  fire:      { name: 'Fire', is: 'gas', slow: 0.75, lasts: 0.7, becomes: 'nothing', glow: true, tint: [[1, 0.42, 0.02], [1, 0.3, 0], [1, 0.6, 0.08]] },
  snow:      { name: 'Snow', is: 'powder', weight: 3, slow: 0.5, tint: [0.8, 0.92, 1] },
  salt:      { name: 'Salt', is: 'powder', weight: 14, tint: [1, 0.72, 0.78] },
  gunpowder: { name: 'Gunpowder', is: 'powder', weight: 13, tint: [0.95, 0.05, 0.55] },
  // the rest comes out when others meet
  steam:     { name: 'Steam', is: 'gas', slow: 0.4, lasts: 25, becomes: 'water', tint: [0.3, 0.34, 0.42], tip: 'Pour water on something hot.' },
  smoke:     { name: 'Smoke', is: 'gas', slow: 0.4, lasts: 2.5, becomes: 'nothing', tint: [0.24, 0.18, 0.26], tip: 'Burn some oil.' },
  ember:     { name: 'Embers', is: 'solid', lasts: 5, becomes: 'nothing', glow: true, tint: [[1, 0.2, 0], [0.85, 0.12, 0]], tip: 'Hold fire to wood.' },
  glass:     { name: 'Glass', is: 'solid', weight: 25, clear: true, tint: [0.12, 0.3, 0.34], tip: 'Pour lava on sand.' },
  ice:       { name: 'Ice', is: 'solid', weight: 9, clear: true, tint: [0.25, 0.7, 0.85], tip: 'Pour water on a lot of snow.' },
  brine:     { name: 'Salt water', is: 'liquid', weight: 12, tint: [0, 0.6, 0.6], tip: 'Pour salt into water.' },
  plant:     { name: 'Plants', is: 'solid', drinks: 'water', tall: 9, dries: 15, flower: 'flower', tint: [[0.02, 0.62, 0.1], [0.1, 0.75, 0.05]], tip: 'Water some seeds.' },
  flower:    { name: 'Flowers', is: 'solid', lasts: 60, becomes: 'seed', glow: true, tint: [[1, 0.25, 0.6], [1, 0.85, 0.1], [0.7, 0.3, 1]], tip: 'Give a plant more water.' },
  bang:      { name: 'Bang', is: 'gas', slow: 0.8, lasts: 0.4, becomes: 'smoke', pushes: 3, glow: true, tint: [1, 0.5, 0.2], tip: 'Bring gunpowder close to something hot.' },
};
const hot = ['fire', 'ember', 'lava', 'bang'];
const reactions = [
  // where these two touch, they become this, how fast (up to 100), and what else comes out
  ['lava', 'water', 'stone', 'steam', 50],
  ['lava', 'brine', 'stone', 'salt', 50, 'steam'],
  ['fire', 'water', 'nothing', 'steam', 60],
  ['ember', ['water', 'brine'], 'wood', 'same', 40],
  ['steam', 'edge', 'water', 'same', 2], // edge: the walls and the lid of the box
  ['steam', ['snow', 'ice'], 'water', 'water', 10],
  [['fire', 'bang'], 'brine', 'nothing', 'salt', 40, 'steam'],
  ['salt', 'water', 'nothing', 'brine', 8],
  ['salt', ['snow', 'ice'], 'nothing', 'brine', 15],
  [hot, ['snow', 'ice'], 'same', 'water', 25],
  ['snow', 'water', 'ice', 'ice', 2],
  [hot, 'wood', 'same', 'ember', 8],
  ['ember', 'nothing', 'same', 'fire', 12],
  [hot, 'oil', 'same', 'fire', 70, 'smoke'],
  [hot, ['plant', 'flower', 'seed'], 'same', 'fire', 25],
  [hot, 'gunpowder', 'same', 'bang', 100],
  ['lava', 'nothing', 'stone', 'same', 0.4], // it cools down where it touches the air
  ['lava', 'sand', 'same', 'glass', 6],
  ['seed', 'water', 'plant', 'nothing', 6],
  ['acid', ['sand', 'stone', 'wood', 'plant', 'flower', 'seed', 'salt', 'gunpowder', 'snow', 'ice'], 'nothing', 'smoke', 8],
  ['acid', ['water', 'brine'], 'water', 'same', 1],
  ['acid', 'lava', 'smoke', 'stone', 30],
];
// volcano, garden or hourglass. A world that is there already stays, also when you change these lists.
const world = sandbox(materials, reactions, 'volcano');
function frame(t, dt) { world.frame(t, dt); }
function voxel(x, y, z) { return world.voxel(x, y, z); }
function hear(message) { world.hear(message); }
function key(name) { world.key(name); }
function release(name) { world.release(name); }` },
  { id: 'rocks', name: 'Rock belt', view: { yaw: 0.08, pitch: 0.2, dist: 43 }, code: ROCKS },
  { id: 'text', name: 'Text', thumb: { still: true, options: { text: 'Hi', way: 'across', size: 20, rainbow: true } }, options: [
    { id: 'text', type: 'text', label: 'Your text', max: 60, hint: 'Write something', default: 'Hello' },
    { id: 'way', type: 'choice', label: 'Show it', choices: [['around', 'Around the box'], ['across', 'On the front'], ['letters', 'Letter by letter']], default: 'around' },
    { id: 'size', type: 'slider', label: 'Letter size', min: 6, max: 20, names: { 6: 'automatic' }, unit: 'LEDs', default: 6 },
    { id: 'rainbow', label: 'Rainbow colours', default: true },
  ], code: `// Your text in the box: around it, on the front, or one letter after the other.
const PACE = 10, REST = 0.8, TURN = 0.6; // LEDs per second of a long text, seconds a word stands still and moves on
const FLY = 0.9, STAY = 0.7; // seconds a letter flies and stays in front
const SOLID = [1, 0.8, 0.65, 0.5], THIN = [1, 0.4]; // how bright each layer is, from front to back. Small letters blur if they are deep
const HIGH = { around: [20, 8], across: [20, 18, 16, 14, 12, 9], letters: [20] }; // the sizes to choose from
let way, high, line, rows, sign, near, loop, step, moved = 0;

function frame(t, dt) {
  const text = options.text ?? 'Hello', now = options.way ?? 'around', size = options.size ?? 6;
  if (now !== way) { way = now; moved = 0; }
  high = size > 6 ? size : HIGH[way].find(n => fit(text, n)) ?? HIGH[way].at(-1);
  rows = fit(text, high);
  const drawn = letters(text, high); // drawn once, then only looked up
  if (drawn !== line) { line = drawn; say(line.wide ? '' : 'Write a text and it appears here.'); }
  if (way === 'letters') {
    moved = (moved + dt / (FLY + STAY)) % (line.signs.length + 1); // one more, for a pause at the end
    sign = line.signs[Math.floor(moved)];
    near = Math.round(16 * Math.max(0, 1 - moved % 1 * (FLY + STAY) / FLY) ** 1.5); // slows down in front
  } else if (rows && high < 10) { // each word stands still for a moment, then all move on by one side
    moved = (moved + dt / (REST + TURN)) % rows.length;
    const go = Math.max(0, moved % 1 * (REST + TURN) - REST) / TURN;
    step = Math.round(20 * (Math.floor(moved) + go * go * (3 - 2 * go)));
  } else {
    loop = way === 'across' || high < 10 ? line.wide + 12 : Math.max(76, line.wide + 14); // 76 LEDs are once around the box
    moved = (moved + dt * PACE) % loop;
    step = Math.round(moved);
  }
}
function fit(text, high) { // the words in rows, each as wide as one side of the box, if that is possible
  const rows = [], draw = row => [4, 3].map(broad => letters(row, high, broad)).find(r => r.wide < (way === 'around' ? 20 : 21));
  for (const word of text.trim().split(/\\s+/)) {
    if (rows.length && draw(rows.at(-1) + ' ' + word)) rows.push(rows.pop() + ' ' + word); else rows.push(word);
  }
  if (rows.every(draw) && (way !== 'across' || rows.length * (high + 2) <= 22)) return rows.map(draw);
}

function voxel(x, y, z, t) {
  const middle = Math.floor((20 - high) / 2), shade = high > 12 ? SOLID : THIN;
  if (way === 'letters') {
    const column = sign ? x - Math.floor((20 - sign.wide) / 2) : -1;
    return column >= 0 && column < sign.wide && light(line, sign.from + column, y - middle, shade[z - near], t);
  }
  if (way === 'across') {
    if (!rows) return light(line, (x + step) % loop, y - middle, shade[z], t);
    const down = y - Math.floor((22 - rows.length * (high + 2)) / 2); // it fits, so it stands still
    return centred(rows[Math.floor(down / (high + 2))], x, down % (high + 2), shade[z], t);
  }
  if (high < 10) { // above for the front and the right side, below for the back and the left. So no text is behind another
    if (y >= 20 - high) { x = 19 - x; z = 19 - z; y -= 20 - high; }
    const deep = Math.min(z, 19 - x), column = (deep === z ? x : 19 + z) + step;
    return rows ? centred(rows[Math.floor(column / 20) % rows.length], column % 20, y, THIN[deep], t) : light(line, column % loop, y, THIN[deep], t);
  }
  // one long line over the front, the right, the back and the left, so it is the right way round from every side
  const deep = Math.min(x, z, 19 - x, 19 - z);
  const column = deep === z ? x : deep === 19 - x ? 19 + z : deep === 19 - z ? 57 - x : -z;
  return light(line, (column + step + loop) % loop, y - middle, THIN[deep], t);
}
function centred(row, x, y, level, t) { return row && light(row, x - Math.floor((20 - row.wide) / 2), y, level, t); }
function light(line, column, y, level, t) { // in a rainbow every letter has its own colour
  if (level) return line.at(column, y, options.rainbow ? n => hsv(n * 0.15 + t / 20, 0.9, 1) : colour)?.map(c => c * level);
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
  { id: 'script', name: 'Live from a script', lang: 'python', code: EXAMPLES.find(e => e.id === 'breathe').code },
  { id: 'own', name: 'Your own', code: `// Write your own. Useful: hsv(h, s, v), dist(x, y, z, a, b, c), colour, Math.
function voxel(x, y, z, t) {
  const a = Math.atan2(z - 9.5, x - 9.5) + y * 0.3 + t * 2;
  const d = Math.hypot(x - 9.5, z - 9.5);
  if (d > 9.6) return;
  return hsv(y / 20 + t / 10, 1, Math.cos(a * 2) * 3 - 1.4);
}` },
];
