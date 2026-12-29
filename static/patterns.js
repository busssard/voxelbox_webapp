import { EXAMPLES } from './examples.js';
import { JS_EXAMPLES } from './javascript.js';
import { ROCKS } from './rocks.js';
import { DODGE } from './dodge.js';
import { BRICKS } from './bricks.js';
import { STACK, STACK_TILE } from './stack.js';
import { FIREFLIES } from './fireflies.js';
import { FISHTANK } from './fishtank.js';
import { BATHTUB } from './bathtub.js';
import { CAGE } from './cage.js';
import { LINE } from './line.js';

// Each pattern is plain code. voxel(x, y, z, t) gives the colour of one LED:
// [red, green, blue] from 0 to 1, or nothing for off. frame(t, dt) is optional and
// runs once before each frame. x: left to right, y: top to bottom, z: front to back.
// key(name) is optional and gets the turning keys: left, right, up, down. say(text) shows a line.
// release(name) is optional too and is called when such a key is let go. aim({ x, y }) gets positions from 0 to 1, one of them may be missing.
// With two players on one device all three get the player, 1 or 2, after that.
// digits(text) gives the LEDs of a filled number as a list of [x, y], centred on the front.
// sandbox(materials, reactions, start) gives the world of the Sandbox, see sandbox.js.
// letters(text, high) draws any text, 20 LEDs high or less: { wide, signs, at }. at(column, y, colour) gives the colour of one LED of it, or nothing.
// pages(text, most) draws a whole text in rows, as large as it fits on one side but not higher than most: a list of { high, at }.
// person makes the figure of the camera from the directions of its limbs, see pose.js: build(directions), stand(joints, scale, x), fill(joints, scale, put).
// touch({ from, to, on, tap, swipe }) is optional and gets a finger or the mouse on the box: where its line of sight goes in and out, see touch.js. act: 'Food' gives the preset a big key with this name, it sends key('space').
// tell(data) sends something to the other player, hear(data) is optional and gets what pong.js and the other player send.
// bench: true is for the two tiles to write programs in: the code window is large, always open, and has examples.
// group is the heading above its tile, one of GROUPS. The page shows the groups in this order, and the tiles of a group in the order of this list.
export const GROUPS = ['Games', 'Interactive', 'Geometry', 'Text', 'Dev'];
export const groupOf = p => (GROUPS.includes(p.group) ? p.group : p.game ? 'Games' : 'Geometry'); // a forgotten group must not hide a tile
export const PATTERNS = [
  { id: 'snake', name: 'Snake', group: 'Games', game: true, options: [{ id: 'wrap', label: 'Fly through walls to the opposite side', default: false }], code: `// Arrow keys turn the snake from its own point of view, like steering a plane.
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
  { id: 'pong', name: 'Pong', group: 'Games', game: true, code: `// Pong for two (front and back, first to 7) or for four (one on each side, 3 lives each, the last one wins).
// The arrow keys or W A S D move the paddle, or a finger or the mouse on the box. The further outside it hits the ball, the more the ball turns away.
// For two, the faint square on the walls is as deep in the box as the ball. Bright spots are straight beside the ball.
// Without other players the computer plays. With them, the host calculates the game, the guests send their paddles. Or two play on one device.
const WIN = 7, LIVES = 3, HALF = 3, MOVE = 16; // points for two, lives for four, half a paddle, LEDs per second of a paddle
const SLOW = 8, FAST = 28, FASTER = 0.5; // LEDs per second of a ball at first and at most, and how many more it gets in every second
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
function quicken({ v }, dt) { // evenly with time, not with the hits
  const now = Math.hypot(...v), next = Math.min(FAST, now + FASTER * dt);
  for (let i = 0; i < 3; i++) v[i] *= next / now;
}
function strike({ p, v }, at, ago) { // does the paddle hit? Then the ball turns around
  const pad = (at === side && ago > 0 && trail[Math.round(ago * 30)]) || pads[at], a = along(at);
  const x = p[a] - pad.x, y = p[1] - pad.y, reach = HALF + 0.8;
  if (Math.abs(x) > reach || Math.abs(y) > reach) return false;
  const speed = Math.hypot(...v);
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
    for (const ball of balls) { quicken(ball, dt); const missed = fly(ball, dt); if (missed >= 0) return lose(missed); }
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
let pressed = false; // a finger or the mouse is on the box
function touch({ from, to, on }) { // the paddle goes to where the line of sight meets the own side of the box, and stays there
  const fresh = on && !pressed, a = AXIS[side], part = ((HIGH[side] ? 19 : 0) - from[a]) / (to[a] - from[a]);
  pressed = on;
  if (auto || (fresh && phase === 'over' && !left && !by.includes('far'))) { auto = false; start(); }
  if (!on || !Number.isFinite(part)) return;
  const [x, y] = [along(side), 1].map(i => from[i] + (to[i] - from[i]) * clamp(part, 0, 1));
  aims[side] = { x: place(x), y: place(y) };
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
    if (phase === 'play') { quicken(ball, lead); fly(ball, lead, lead); }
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
    if (phase === 'play') for (const ball of balls) { quicken(ball, dt); fly(ball, dt); ball.off = ball.off.map(v => v * 0.8); }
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
  if (auto) say('Press an arrow key or drag on the box to practise against the computer.');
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
  { id: 'rocks', name: 'Spaceship', group: 'Games', game: true, view: { yaw: 0.08, pitch: 0.2, dist: 43 }, code: ROCKS },
  { id: 'bricks', name: 'Brick breaker', group: 'Games', game: true, act: 'Start', drag: true, view: { yaw: 0.2, pitch: 0.16, dist: 43, wide: 1.05 }, code: BRICKS },
  { id: 'dodge', name: 'Block dodge', group: 'Games', game: true, view: { yaw: 0.08, pitch: 0.42, dist: 43 }, options: [{ id: 'flat', label: 'Only to the left and right, for small rooms', default: false }], code: DODGE },
  { id: 'stack', name: 'Block stacker', group: 'Games', game: true, act: 'Drop', turns: true, drag: true, view: { yaw: 0.2, pitch: 0.55, dist: 45, wide: 1.05 }, thumb: { still: true, code: STACK_TILE }, code: STACK },
  { id: 'camera', name: 'Camera', group: 'Interactive' },
  { id: 'mic', name: 'Microphone', group: 'Interactive', view: { yaw: 0.42, pitch: 0.27, dist: 45 }, options: [ // the code is in sound.js
    { id: 'look', type: 'choice', label: 'Show it as', choices: [['wave', 'Waveform'], ['bands', 'Spectrum'], ['tube', 'Tube']], default: 'wave' },
    { id: 'paint', type: 'choice', label: 'Colours', choices: [['loud', 'By loudness'], ['pitch', 'By pitch'], ['one', 'One colour']], default: 'loud' },
    { id: 'more', type: 'slider', label: 'Sensitivity', min: 25, max: 400, step: 25, unit: '%', names: { 100: 'automatic' }, default: 100 },
  ] },
  { id: 'draw', name: 'Draw', group: 'Interactive', view: { yaw: 0.32, pitch: 0.16, dist: 37 } },
  { id: 'sandbox', name: 'Sandbox', group: 'Interactive', code: `// A world of 20 x 20 x 20 cells. Pour something in and watch what it does to the rest.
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
  { id: 'fishtank', name: 'Fish tank', group: 'Interactive', act: 'Food', view: { yaw: 0.32, pitch: 0.16, dist: 46 }, thumb: { options: { light: 'day', fish: 1 } }, options: [
    { id: 'fish', type: 'slider', label: 'How many fish', min: 3, max: 20, default: 13 },
    { id: 'light', type: 'choice', label: 'Light', choices: [['turns', 'Day and night in turn'], ['day', 'Day'], ['night', 'Night']], default: 'turns' },
  ], code: FISHTANK },
  { id: 'bathtub', name: 'Rubber ducks', group: 'Interactive', act: 'Splash', view: { yaw: 0.4, pitch: 0.3, dist: 47 }, thumb: { options: { ducks: 1, foam: false } }, options: [
    { id: 'ducks', type: 'slider', label: 'How many ducks', min: 1, max: 5, default: 3 },
    { id: 'foam', label: 'Foam and soap bubbles', default: true },
  ], code: BATHTUB },
  { id: 'cage', name: 'Tiger and lion', group: 'Interactive', act: 'Call', view: { yaw: 0.14, pitch: 0.17, dist: 44 }, thumb: { options: { animal: 'lion', does: 'circle', bars: false } }, options: [
    { id: 'animal', type: 'choice', label: 'Animal', choices: [['tiger', 'Tiger'], ['lion', 'Lion']], default: 'tiger' },
    { id: 'does', type: 'choice', label: 'What it does', choices: [['self', 'What it likes'], ['rest', 'Lie down'], ['circle', 'Walk in circles'], ['pace', 'Walk back and forth'], ['eat', 'Gnaw on the bone'], ['drink', 'Drink']], default: 'self' },
    { id: 'bars', label: 'Bars of the cage', default: true },
  ], code: CAGE },
  { id: 'life', name: 'Game of life', group: 'Interactive', thumb: { options: { start: 'cloud' } }, options: [
    { id: 'rule', type: 'choice', label: 'Rule', choices: [['sparks', 'Sparks, short and wild'], ['blocks', 'Blocks, closest to the original'], ['embers', 'Embers, glow for longer'], ['coral', 'Coral, leaves shapes behind']], default: 'embers' },
    { id: 'start', type: 'choice', label: 'Start with', choices: [['turns', 'All four in turn'], ['cloud', 'A random cloud'], ['mirror', 'A cloud with mirrors'], ['gliders', 'Gliders'], ['layer', 'Only the first layer'], ['mine', 'My drawing']], default: 'turns' },
  ], code: `// Conway's Game of Life in 3D. Every LED is a cell with 26 neighbours, and the box is closed like a donut:
// what leaves on one side comes back in on the other. New cells are yellow and turn pink, violet and blue with age.
// Space or a game key starts a new world. If a world dies out, stands still or repeats itself, a new one comes by itself.
// With "My drawing" you make the first cells yourself, and the same drawing starts again and again.
const RING = ['.##. #..# .##.', '.... #..# .##.'], CONWAY = ['.#. ..# ###', '.#. ..# ###']; // gliders: two layers, each row by row
const RULES = { // with how many living neighbours a cell stays alive, with how many a new one is born, a glider for this rule, and how wide the stripes of a flat start are
  sparks: [[4, 5], [5], RING, 3], // Carter Bays, 1987
  blocks: [[5, 6, 7], [6], CONWAY, 2], // Carter Bays, 1987. A flat glider of Conway, two layers thick, flies here too
  embers: [[4, 5, 10], [5], RING, 3],
  coral: [[2, 5, 6, 7], [6, 9], CONWAY, 3],
};
const STARTS = ['cloud', 'mirror', 'gliders', 'layer'];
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
let drawing = { cells: [], frame: [], lives: false }; // My drawing, see hear()
const age = new Float32Array(8000), glow = new Float32Array(8000); // in generations, and from 0 to 1
const edge = new Float32Array(8000); // light of the frame around the layer in hand

function begin() {
  rule = options.rule; start = options.start;
  cells.fill(0);
  const kind = start === 'mine' || STARTS.includes(start) ? start : STARTS[worlds++ % 4];
  if (kind === 'mine') for (const i of drawing.cells) cells[i] = 1;
  else if (kind === 'gliders') gliders(5); else if (kind === 'layer') layer(); else cloud(kind === 'mirror');
  generation = 0; seen = new Map(); rest = Infinity;
  wait = -2; // the first picture stands for a moment
}
function hint() {
  say(start !== 'mine' ? 'Press Space or a game key for a new world.' : drawing.lives ? 'Space starts your drawing again.'
    : drawing.cells.length ? '' : 'Draw living cells, here on the box too, then let them live. Thick lines live longer than thin ones.');
}
function hear(news) { // My drawing comes from the page: the living cells, the frame around the layer in hand, and whether the world lives
  const { lives: lived, cells: { length } } = drawing;
  drawing = { ...drawing, ...news };
  if (start !== 'mine' || (lived && drawing.lives)) return;
  begin();
  if (lived !== drawing.lives || !length !== !drawing.cells.length) hint();
}
const still = () => start === 'mine' && !drawing.lives; // somebody draws, so nothing moves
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
function layer() { // only the front one, in stripes: they live longer than a layer filled at random. One cell in ten is missing, or all stripes would do the same at the same time
  const wide = law()[3], upright = rnd(2), from = rnd(20);
  for (let i = 0; i < 400; i++) cells[i] = ((upright ? i % 20 : Math.floor(i / 20)) + from) % (wide + 2) < wide && Math.random() < 0.9;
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
function finish(why, seconds) { rest = seconds; say('This world ' + why + '. ' + (start === 'mine' ? 'Your drawing starts again' : 'A new one comes') + ' by itself.'); }
function key(name) { if (level === 1 && !still()) rest = 0; } // 'space' or a game key

function frame(t, dt) {
  const draws = still(), frame = new Set(draws ? drawing.frame : []);
  if (draws) dt = 1 / 30; // at any speed the light follows the hand
  if (options.rule !== rule || options.start !== start) rest = 0;
  rest -= dt;
  level = clamp(level + (rest > 0 ? dt : -dt) / FADE);
  if (rest <= 0 && !level) { begin(); hint(); glow.fill(0); age.fill(-2); }
  if (!draws) { wait += dt * PACE; frames++; }
  if (!draws && wait >= 1 && frames >= 30 / MOST) { wait = Math.min(1, wait - 1); frames = 0; next(); }
  for (let i = 0; i < 8000; i++) {
    age[i] = draws ? Math.min(age[i], 8) * 0.8 : age[i] + (cells[i] ? 1 : 3) * dt * PACE; // what somebody draws is new
    glow[i] = clamp(glow[i] + (cells[i] ? 2.5 : -0.8) * dt * PACE); // nothing goes on or off at once
    edge[i] = clamp(edge[i] + (frame.has(i) ? 3 : -3) * dt);
  }
}
function voxel(x, y, z) {
  const i = x + y * 20 + z * 400;
  if (!glow[i]) return edge[i] && [0, 0.6 * edge[i], 0.63 * edge[i]];
  const old = Math.min(2.99, Math.log2(1 + Math.max(0, age[i] - 0.5))), c = Math.floor(old); // changes quickly at first, slowly later
  return COLOURS[c].map((v, k) => (v + (COLOURS[c + 1][k] - v) * (old - c)) * glow[i] * level);
}` },
  { id: 'sphere', name: 'Pulsing sphere', group: 'Geometry', code: `// The radius swings between 2.5 and 9.5 LEDs.
function voxel(x, y, z, t) {
  const d = dist(x, y, z, 9.5, 9.5, 9.5);
  const r = 6 - 3.5 * Math.cos(t * 2.1);
  return hsv(t / 15 + d / 40, 1, r - d + 0.5);
}` },
  { id: 'tesseract', name: 'Tesseract', group: 'Geometry', code: `// A cube in four dimensions: 16 corners and 32 edges, turning in two planes at once.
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
  { id: 'waves', name: 'Waves', group: 'Geometry', code: `// A water surface, two LEDs thick.
function voxel(x, y, z, t) {
  const h = 9.5 + 3 * Math.sin(x * 0.45 + t * 2) + 3 * Math.cos(z * 0.4 + t * 1.4);
  return hsv(0.5 + (y - 9.5) / 28, 0.9, 1.6 - Math.abs(y - h));
}` },
  { id: 'balls', name: 'Colour balls', group: 'Geometry', code: `// Three balls that bounce and mix their light.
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
  { id: 'rain', name: 'Rain', group: 'Geometry', code: `// 90 drops with a fading tail, in the colour you pick.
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
  { id: 'fireflies', name: 'Fireflies', group: 'Geometry', options: [
    { id: 'tint', type: 'colour', label: 'Colour of their light', default: '#adff00' },
    { id: 'count', type: 'slider', label: 'Fireflies', min: 20, max: 600, step: 20, default: 400 },
    { id: 'coupling', type: 'slider', label: 'Coupling strength', min: 0, max: 3, step: 0.05, default: 1 },
    { id: 'range', type: 'slider', label: 'Range', min: 0.5, max: 10, step: 0.5, unit: 'LEDs', default: 4 },
    { id: 'delay', type: 'slider', label: 'Time delay for each LED of distance', min: 0, max: 0.5, step: 0.01, unit: 's', default: 0.02 },
    { id: 'inertia', type: 'slider', label: 'Inertia', min: 0.05, max: 2, step: 0.05, default: 0.3 },
    { id: 'diffusion', type: 'slider', label: 'Diffusion', min: 0, max: 5, step: 0.05, default: 0.05 },
  ], code: FIREFLIES },
  { id: 'pipes', name: 'Pipes', group: 'Geometry', thumb: { options: { count: 5 } }, options: [
    { id: 'joint', type: 'choice', label: 'Joints', choices: [['mixed', 'Mixed'], ['ball', 'Balls'], ['elbow', 'Elbows']], default: 'mixed' },
    { id: 'count', type: 'slider', label: 'Pipes at once', min: 1, max: 5, default: 3 },
  ], code: `// Pipes grow through the box, turn at random and never cross, in the spirit of old screen savers.
// There are 5 x 5 x 5 places, 4 LEDs apart. A pipe is 2 LEDs thick and goes from place to place.
const PLACES = 5, STEP = 4, SPEED = 1.7, FULL = 45; // places per side, LEDs from one to the next, places per second, and how many are taken when the last pipe begins
const REST = 3, FADE = 1.5; // seconds the finished pipes stand still, and fade out
const PAINT = [[1, 0.1, 0.06], [0.1, 0.9, 0.2], [0.12, 0.3, 1], [1, 0.75, 0], [0, 0.85, 0.9], [0.9, 0.15, 0.9], [0.85, 0.85, 0.85]];
const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const goal = new Float32Array(24000), now = new Float32Array(24000); // the light each LED should have, and has. New pieces glow up softly
const any = list => list[Math.floor(Math.random() * list.length)], move = (p, w) => p.map((v, i) => v + w[i]);
let pipes = [], taken = new Set(), next = 0, resting = 0;

const free = p => p.every(v => v >= 0 && v < PLACES) && !taken.has(p.join());
const exits = p => WAYS.filter(w => free(move(p, w)));

function light(p, paint, shade) {
  for (let k = 0; k < 3; k++) goal[(p[0] + p[1] * 20 + p[2] * 400) * 3 + k] = paint[k] * shade;
}
function joint({ at, paint }, round) { // around a place: a ball, or only the corner of an elbow
  const [x, y, z] = at.map(v => v * STEP), low = round ? 0 : 1, high = round ? 3 : 2;
  for (let a = low; a <= high; a++) for (let b = low; b <= high; b++) for (let c = low; c <= high; c++) {
    if ([a, b, c].filter(v => v === 0 || v === 3).length < 2) light([x + a, y + b, z + c], paint, [1, 0.95, 0.6, 0.4][b]); // light comes from above
  }
}
function slice({ at, way, paint }, n) { // the n-th piece of 2 x 2 LEDs on the way to the next place
  const axis = way.findIndex(Boolean), p = at.map(v => v * STEP + 1), [u, v] = [0, 1, 2].filter(i => i !== axis);
  p[axis] += way[axis] > 0 ? 1 + n : -n;
  for (const a of [0, 1]) for (const b of [0, 1]) {
    const q = [...p]; q[u] += a; q[v] += b;
    light(q, paint, (u === 1 ? a : v === 1 ? b : a) ? 0.55 : 1); // the lower half, or the right one if it goes up
  }
}
function begin() { // a new pipe somewhere, or nothing if there is no room
  const open = [];
  for (let i = 0; i < PLACES ** 3; i++) { const p = [i % PLACES, Math.floor(i / PLACES) % PLACES, Math.floor(i / PLACES ** 2)]; if (free(p) && exits(p).length) open.push(p); }
  if (!open.length) return null;
  const pipe = { at: any(open), way: null, done: 0, left: 8 + Math.floor(Math.random() * 14), paint: PAINT[next++ % PAINT.length] };
  taken.add(pipe.at.join());
  joint(pipe, true);
  return pipe;
}
function grow(pipe, dt) { // gives false when it is finished
  pipe.done += dt * SPEED * STEP;
  while (pipe.done >= 1) {
    if (!pipe.piece) { // at a place: where to?
      const open = exits(pipe.at), on = open.includes(pipe.way) && Math.random() < 0.55 ? pipe.way : any(open);
      if (!on || !pipe.left--) { joint(pipe, true); return false; }
      if (pipe.way && on !== pipe.way) joint(pipe, options.joint === 'ball' || (options.joint !== 'elbow' && Math.random() < 0.5));
      pipe.way = on;
      pipe.piece = 1;
      taken.add(move(pipe.at, on).join());
    }
    pipe.done--;
    slice(pipe, pipe.piece);
    if (pipe.piece++ === STEP) { pipe.at = move(pipe.at, pipe.way); pipe.piece = 0; }
  }
  return true;
}
function frame(t, dt) {
  if (resting) {
    resting += dt;
    if (resting > REST) goal.fill(0);
    if (resting > REST + FADE) { taken.clear(); pipes = []; resting = 0; }
  } else {
    pipes = pipes.filter(p => grow(p, dt));
    while (pipes.length < options.count && taken.size < FULL) { const p = begin(); if (!p) break; pipes.push(p); }
    if (!pipes.length) resting = dt || 0.001;
  }
  const soft = 1 - Math.exp(-dt * (resting > REST ? 4 / FADE : 9));
  for (let i = 0; i < 24000; i++) now[i] += (goal[i] - now[i]) * soft;
}
function voxel(x, y, z) {
  const i = (x + y * 20 + z * 400) * 3;
  if (now[i] + now[i + 1] + now[i + 2] > 0.02) return [now[i], now[i + 1], now[i + 2]];
}` },
  { id: 'line', name: 'One line', group: 'Geometry', view: { yaw: 0.26, pitch: 0.14, dist: 44 }, thumb: { options: { kind: 'koch', paint: 'rainbow', long: 100 }, code: LINE.replace('head = tail = rested = 0;', 'head = way.length; tail = rested = 0;') }, options: [
    { id: 'kind', type: 'choice', label: 'Pattern', choices: [['all', 'All in turn'], ['hilbert', 'Hilbert curve'], ['large', 'Hilbert curve, large'], ['spiral', 'Spiral'], ['koch', 'Koch snowflake'], ['sierpinski', 'Sierpinski triangle'], ['wool', 'Ball of wool'], ['knot', 'Trefoil knot'], ['zigzag', 'Zigzag'], ['walk', 'Random walk']], default: 'all' },
    { id: 'paint', type: 'choice', label: 'Colours', choices: [['rainbow', 'Rainbow along the line'], ['one', 'One colour'], ['two', 'From one colour to another']], default: 'rainbow' },
    { id: 'tint', type: 'colour', label: 'Colour', default: '#33aaff', needs: { paint: ['one', 'two'] } },
    { id: 'tint2', type: 'colour', label: 'Second colour', default: '#ff4000', needs: { paint: ['two'] } },
    { id: 'long', type: 'slider', label: 'Length of the line', min: 5, max: 100, step: 5, unit: '%', names: { 100: 'the whole way' }, default: 100 },
  ], code: LINE },
  { id: 'model', name: '3D model or scan', group: 'Geometry' },
  { id: 'text', name: 'Text', group: 'Text', thumb: { still: true, options: { text: 'Hi', way: 'all', size: 20, rainbow: true } }, options: [
    { id: 'text', type: 'text', label: 'Your text', max: 60, hint: 'Write something', default: 'Hello' },
    { id: 'way', type: 'choice', label: 'Show it', choices: [['all', 'All at once'], ['around', 'Around the box'], ['across', 'Across the front'], ['letters', 'Letter by letter']], default: 'all' },
    { id: 'size', type: 'slider', label: 'Letter size', min: 6, max: 20, names: { 6: 'automatic' }, unit: 'LEDs', default: 6 },
    { id: 'rainbow', label: 'Rainbow colours', default: true },
  ], code: `// Your text in the box: all at once, around it, across the front, or one letter after the other.
const PACE = 10, TURN = 0.6; // LEDs per second of a running text, seconds to turn to the next word or page
const FLY = 0.9, STAY = 0.7; // seconds a letter flies and stays in front
const SOLID = [1, 0.8, 0.65, 0.5], THIN = [1, 0.4]; // how bright each layer is, from front to back. Small letters blur if they are deep
let way, high, line, sheets, words, sign, near, loop, step = 0, moved = 0, said;

function frame(t, dt) {
  const text = options.text ?? 'Hello', now = options.way ?? 'all', size = options.size ?? 6;
  if (now !== way) { way = now; moved = step = 0; }
  const sizes = size > 6 ? [size] : { around: [20, 8], across: [20, 18, 16, 14, 12, 9] }[way] ?? [20];
  high = sizes.find(n => whole(text, n)) ?? sizes.at(-1); // the largest at which every word can be seen as a whole
  line = letters(text, high); // drawn once, then only looked up
  sheets = pages(text, size > 6 ? size : 20);
  words = way === 'around' && high < 10 && whole(text, high);
  if (way === 'all') { if (sheets.length > 1) turn(sheets.length, 2.4, dt); else step = 0; }
  else if (words) turn(words.length, 0.8, dt);
  else if (way === 'letters') {
    moved = (moved + dt / (FLY + STAY)) % (line.signs.length + 1); // one more, for a pause at the end
    sign = line.signs[Math.floor(moved)];
    near = Math.round(16 * Math.max(0, 1 - moved % 1 * (FLY + STAY) / FLY) ** 1.5); // slows down in front
  } else {
    loop = way === 'across' || high < 10 ? line.wide + 12 : Math.max(76, line.wide + 14); // 76 LEDs are once around the box
    moved = (moved + dt * PACE) % loop;
    step = Math.round(moved);
  }
  const hint = !line.wide ? 'Write a text and it appears here.' : way === 'all' && sheets.length > 1 ? 'Too long to read all at once, so it turns in ' + sheets.length + ' parts. About 15 letters fit.' : '';
  if (hint !== said) { said = hint; say(hint); }
}
function turn(count, rest, dt) { // stands still for a moment, then moves on by one side
  moved = (moved + dt / (rest + TURN)) % count;
  const go = Math.max(0, moved % 1 * (rest + TURN) - rest) / TURN;
  step = Math.round(20 * (Math.floor(moved) + go * go * (3 - 2 * go)));
}
function whole(text, high) { // the words, each as wide as one side of the box, if that is possible
  const all = text.trim().split(/\\s+/).map(word => [4, 3, 2].map(broad => letters(word, high, broad)).find(w => w.wide < 20));
  return all.every(Boolean) && all;
}

function voxel(x, y, z, t) {
  const middle = Math.floor((20 - high) / 2), shade = high > 12 ? SOLID : THIN;
  if (way === 'all') {
    if (sheets.length === 1) return light(sheets[0], x, y, (sheets[0].high > 12 ? SOLID : THIN)[z], t);
    const deep = Math.min(z, 19 - x), column = (deep === z ? x : 19 + z) + step; // one page in front, the next one on the right side
    return light(sheets[Math.floor(column / 20) % sheets.length], column % 20, y, THIN[deep], t);
  }
  if (way === 'letters') {
    const column = sign ? x - Math.floor((20 - sign.wide) / 2) : -1;
    return column >= 0 && column < sign.wide && light(line, sign.from + column, y - middle, shade[z - near], t);
  }
  if (way === 'across') return light(line, (x + step) % loop, y - middle, shade[z], t);
  if (high < 10) { // above for the front and the right side, below for the back and the left. So no text is behind another
    if (y >= 20 - high) { x = 19 - x; z = 19 - z; y -= 20 - high; }
    const deep = Math.min(z, 19 - x), column = (deep === z ? x : 19 + z) + step;
    if (!words) return light(line, column % loop, y, THIN[deep], t);
    const word = words[Math.floor(column / 20) % words.length];
    return light(word, column % 20 - Math.floor((20 - word.wide) / 2), y, THIN[deep], t);
  }
  // one long line over the front, the right, the back and the left, so it is the right way round from every side
  const deep = Math.min(x, z, 19 - x, 19 - z);
  const column = deep === z ? x : deep === 19 - x ? 19 + z : deep === 19 - z ? 57 - x : -z;
  return light(line, (column + step + loop) % loop, y - middle, THIN[deep], t);
}
function light(text, column, y, level, t) { // in a rainbow every letter has its own colour, a light one, so that blue is as easy to read. A gentle shine wanders over everything
  if (level) return text.at(column, y, options.rainbow ? n => hsv(n * 0.15 + t / 20, 0.7, 1) : colour)?.map(c => c * level * (0.9 + 0.1 * Math.sin(t * 1.3 - (column + y) * 0.25)));
}` },
  { id: 'clock', name: 'Clock', group: 'Text', fixed: true, thumb: { still: true }, code: `// The time of this device, in the middle of the box. Every 10 seconds it turns by 90 degrees, so that every side
// can read it in turn: front, right, back, left. In these 10 seconds the colour goes from green over yellow to red.
const STAY = 10, TURN = 0.8, HIGH = 11; // seconds from one turn to the next, seconds a turn takes, LEDs
const BARS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg']; // the lit bars of 0 to 9: a on top, then clockwise, g in the middle
const LEFT = [1, 5, 12, 16], TOP = 4, MIDDLE = 5; // where the four digits begin, and the bar in their middle
let lit = [], tint = [0, 1, 0], c = 1, s = 0;

function digit(n, x, y) { // 3 LEDs wide
  const on = bar => BARS[n].includes(bar);
  return (y === 0 && on('a')) || (y === MIDDLE && on('g')) || (y === HIGH - 1 && on('d'))
    || (y <= MIDDLE && (x === 0 && on('f') || x === 2 && on('b'))) || (y >= MIDDLE && (x === 0 && on('e') || x === 2 && on('c')));
}
function frame() {
  const now = new Date(), seconds = now.getSeconds() + now.getMilliseconds() / 1000, since = seconds % STAY;
  const time = [now.getHours(), now.getMinutes()].flatMap(n => [Math.floor(n / 10), n % 10]), dots = 0.65 + 0.35 * Math.cos(seconds * 2 * Math.PI);
  lit = Array.from({ length: 400 }, (_, i) => {
    const x = i % 20, y = Math.floor(i / 20) - TOP, at = LEFT.findIndex(left => x >= left && x < left + 3);
    if (at >= 0) return y >= 0 && y < HIGH && digit(time[at], x - LEFT[at], y) ? 1 : 0;
    return (x === 9 || x === 10) && (y === 3 || y === 7) ? dots : 0; // the colon breathes once per second
  });
  const part = Math.min(1, since / TURN), turned = part * part * (3 - 2 * part); // starts and ends gently
  const angle = (now.getMinutes() * 6 + Math.floor(seconds / STAY) - 1 + turned) * Math.PI / 2;
  c = Math.cos(angle); s = Math.sin(angle);
  tint = hsv(Math.min(turned, 1 - since / STAY) / 3, 1, 1); // a third is green, a sixth yellow, 0 red. Back to green during the turn
}
function voxel(x, y, z) { // turns the place of the LED back to where the clock looks to the front
  const across = (x - 9.5) * c + (z - 9.5) * s + 9.5, level = Math.min(1, 1.5 - Math.abs((z - 9.5) * c - (x - 9.5) * s)); // two LEDs thick
  if (level <= 0) return;
  const left = Math.floor(across + 0.001), rest = Math.max(0, across - left), at = i => (i >= 0 && i < 20 ? lit[i + y * 20] : 0);
  const light = level * (at(left) * (1 - rest) + at(left + 1) * rest);
  return light > 0.01 && tint.map(v => v * light);
}` },
  { id: 'own', name: 'JavaScript', group: 'Dev', bench: true, code: JS_EXAMPLES.find(e => e.id === 'js-helix').code },
  { id: 'script', name: 'Python', group: 'Dev', bench: true, lang: 'python', code: EXAMPLES.find(e => e.id === 'breathe').code },
  { id: 'check', name: 'Direction check', group: 'Dev', code: `// Red edge: x, green edge: y, blue edge: z, all starting at 0, 0, 0.
// The white layer walks from front (z = 0) to back (z = 19), one step per second.
// Count the steps you can see to learn how many layers the box really has.
function voxel(x, y, z, t) {
  if (y === 0 && z === 0) return [1, 0, 0];
  if (x === 0 && z === 0) return [0, 1, 0];
  if (x === 0 && y === 0) return [0, 0, 1];
  if (z === Math.floor(t) % 20) return [0.45, 0.45, 0.45];
}` },
].sort((a, b) => GROUPS.indexOf(groupOf(a)) - GROUPS.indexOf(groupOf(b)));
export const TILES = GROUPS.map(name => [name, PATTERNS.filter(p => groupOf(p) === name)]).filter(([, list]) => list.length); // what the page shows, in the order of PATTERNS
{ // on its tile the clock always looks to the front, whatever the time is
  const clock = PATTERNS.find(p => p.id === 'clock');
  clock.thumb.code = clock.code.replace(/const angle = .*;/, 'const angle = 0;');
}
