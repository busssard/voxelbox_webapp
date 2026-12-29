// The code of the game Brick breaker, a preset in patterns.js. It runs in engine.js like every other pattern and can be changed in the page.
export const BRICKS = `// Brick breaker: the paddle is right in front of you, the bricks are at the back. Keep the ball in the box and break them all.
// The arrow keys or W A S D move the paddle, held down. Or drag on the box: the paddle moves as the finger does, wherever it is. Space or a tap starts the ball.
// Where the ball hits the paddle decides where it goes: in the middle straight ahead, further outside more to that side.
// Four corners close in on the place where the ball will arrive. When they meet, it is there.
// The first brick after the paddle is 10 points, the next one of the same flight 20, then 30, up to 50. tests/bricks.mjs plays it all.
const PAD = 1, HALF = 3, WIDER = 4, MOVE = 18, GLIDE = 45; // layer of the paddle, LEDs on each side of its middle, also with the plus, LEDs per second with keys, and with a finger or a knob
const R = 1.05, NEAR = 2.6, EDGE = 1, BACK = 18; // how far the middle of the ball stays away from bricks, where it meets the paddle, the walls, and the back
const SLOW = 11, FAST = 36, FASTER = 0.3, CALM = 16; // LEDs per second of a new ball, at most, how many more it gets in every second, and at most while the box plays by itself
const BEND = 1.1, HELP = [0, 0.4, 0.75, 1]; // how far to the side the edge of the paddle sends the ball, and how much a ball that broke nothing is drawn to a brick: after three such flights it always hits one
const LIVES = 3, MOST = 9999, WARN = 1.5, WAIT = 8; // balls, points that fit into the box, seconds the corners come before the ball, seconds until the ball starts by itself
const FALL = 7, EXTRA = 20, OFTEN = 0.22, PULL = 1.35; // LEDs per second of an extra, seconds it helps, how often a brick has one, LEDs of the paddle for one LED of the finger
const RED = [1, 0.1, 0.05], ORANGE = [1, 0.5, 0], YELLOW = [1, 0.9, 0.1], GREEN = [0.05, 0.8, 0.35], BLUE = [0.1, 0.25, 1], VIOLET = [0.65, 0.2, 1]; // bricks
const BALL = [1, 1, 1], PADDLE = [0, 0.85, 1], GIFT = [1, 0.1, 0.75], SPOT = [1, 0.95, 0.75]; // tests/bricks.mjs checks that colour blind people can tell them from the bricks
const SIGNS = { wide: ['..#..', '..#..', '#####', '..#..', '..#..'], slow: ['.....', '.....', '#####', '.....', '.....'], more: ['.....', '##.##', '##.##', '.....', '.....'] }; // plus: wider paddle, minus: slower ball, two dots: a second ball
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));

// The levels. A brick is x, y, z, how wide, high and deep, and its colour. None is nearer than z = 9, so that there is time to get to the ball
const FOUR = [0, 5, 11, 16], ALL = [0, 1, 2, 3], rim = (i, j) => i % 3 === 0 || j % 3 === 0; // four bricks of 4 LEDs in a row, with gaps
const grid = make => ALL.flatMap(j => ALL.map(i => make(i, j))).filter(Boolean);
const LEVELS = [
  ['the wall', () => [RED, ORANGE, YELLOW, GREEN].flatMap((c, j) => (j % 2 ? [[0, 3], [4, 5], [11, 5], [17, 3]] : [[0, 6], [7, 6], [14, 6]]).map(([x, w]) => [x, 2 + j * 4, 13, w, 3, 2, c]))],
  ['the pyramid', () => [...grid((i, j) => rim(i, j) && [FOUR[i], FOUR[j], 15, 4, 4, 2, RED]), ...grid((i, j) => !rim(i, j) && [FOUR[i], FOUR[j], 12, 4, 4, 2, ORANGE]), [8, 8, 9, 4, 4, 2, YELLOW]]],
  ['the checkerboard', () => grid((i, j) => ((i + j) % 2 ? [FOUR[i], FOUR[j], 15, 4, 4, 2, BLUE] : [FOUR[i], FOUR[j], 10, 4, 4, 2, ORANGE]))],
  ['the heart', () => [[3, 1, 5], [12, 1, 5], [0, 4, 5], [6, 4, 8], [15, 4, 5], [0, 7, 8], [9, 7, 2], [12, 7, 8], [3, 10, 5], [9, 10, 2], [12, 10, 5], [6, 13, 8], [9, 16, 2]].map(([x, y, w]) => [x, y, 13, w, 2, 3, RED])],
  ['the towers', () => [...[9, 12, 15].flatMap((z, n) => [[1, 1], [14, 1], [1, 14], [14, 14]].map(([x, y]) => [x, y, z, 5, 5, 2, [YELLOW, GREEN, BLUE][n]])), [8, 8, 15, 4, 4, 2, ORANGE]]],
  ['the cube', () => [9, 13, 17].flatMap((z, k) => [2, 8, 14].flatMap((y, j) => [2, 8, 14].map((x, i) => (i === 1) + (j === 1) + (k === 1) < 2 && [x, y, z, 4, 4, k < 2 ? 3 : 2, (i === 1) + (j === 1) + (k === 1) ? BLUE : YELLOW]))).filter(Boolean)],
  ['the spiral', () => [...[[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1]].map(([i, j], n) => [FOUR[i], FOUR[j], 9 + Math.floor(n * 0.6), 4, 4, 2, [YELLOW, ORANGE, RED, VIOLET][Math.floor(n / 3)]]), [8, 8, 14, 4, 4, 2, GREEN]]],
  ['the crater', () => [...grid((i, j) => rim(i, j) && [FOUR[i], FOUR[j], 9, 4, 4, 2, VIOLET]), ...grid((i, j) => !rim(i, j) && [FOUR[i], FOUR[j], 12, 4, 4, 2, ORANGE]), [8, 8, 15, 4, 4, 2, YELLOW]]],
];

const light = new Float32Array(24000), pad = { x: 9.5, y: 9.5, half: HALF };
let phase, level, bricks, balls, gifts, dust, lives, points, pace, since, waiting, wide, place, grab, goal, quiet = 0; // quiet: seconds until the points may replace the last message. phase: demo, play or over. waiting: how long the ball has been lying on the paddle, or null. place: where a finger or a knob wants the paddle
let held = {};

function start(play, at = 0) {
  phase = play ? 'play' : 'demo'; lives = LIVES; points = since = wide = 0; pace = SLOW; dust = []; place = grab = null; pad.half = HALF;
  if (play) score(0);
  open(at);
}
function open(n) { // the next level
  level = n; goal = null;
  bricks = LEVELS[n % LEVELS.length][1]().map(([x, y, z, w, h, d, c], i) => ({ at: [x, y, z], size: [w, h, d], c, age: -0.3 - i * 0.04 })); // they appear one after the other
  rest();
}
const name = () => 'Level ' + (level + 1) + ', ' + LEVELS[level % LEVELS.length][0];
const tellPlayer = (text, long = 3) => { if (phase === 'play') { say(text); quiet = long; } };
function rest() { balls = []; gifts = []; waiting = 0; }
const ready = () => waiting !== null && bricks.every(b => b.age > 0);
function launch() { // from the paddle to a brick
  waiting = null;
  const ball = { p: [pad.x, pad.y, NEAR], v: [0, 0, pace], idle: HELP.length - 1, row: 0 };
  leave(ball, 0, 0);
  balls = [ball];
}

// Moves a ball from one bounce to the next, so it never skips a wall, a brick or the paddle, however fast it is.
// look: only wants to know where and when it will reach the paddle, nothing breaks then
function fly(ball, left, look) {
  const { p, v } = ball, gone = new Set();
  let time = 0;
  for (let n = 0; n < 400 && left > 1e-9; n++) {
    let wait = left, axis = -1, hit = null, near = 9;
    for (let i = 0; i < 3; i++) {
      if (!v[i] || (i === 2 && v[2] < 0 && ball.lost)) continue; // past the paddle it flies out of the box
      const w = Math.max(0, ((v[i] > 0 ? 19 - EDGE : i === 2 ? NEAR : EDGE) - p[i]) / v[i]);
      if (w <= wait) { wait = w; axis = i; }
    }
    for (const b of bricks) {
      if (gone.has(b)) continue;
      const [when, side] = meets(b, p, v);
      if (when > wait + 1e-9) continue;
      const off = [0, 1, 2].reduce((sum, i) => sum + Math.max(0, Math.abs(p[i] + v[i] * when - b.at[i] - b.size[i] / 2 + 0.5) - b.size[i] / 2), 0); // of two that it touches at once, the one that is more in its way
      if (hit && when > wait - 1e-9 && off >= near) continue;
      wait = Math.min(wait, when); axis = side; hit = b; near = off;
    }
    for (let i = 0; i < 3; i++) p[i] += v[i] * wait;
    left -= wait; time += wait;
    if (axis < 0) return null;
    if (axis === 2 && v[2] < 0 && !hit) {
      if (look) return { x: p[0], y: p[1], time };
      strike(ball);
      continue;
    }
    v[axis] = -v[axis];
    if (hit && look) gone.add(hit); else if (hit) smash(hit, ball);
  }
  return null;
}
function meets(b, p, v) { // when the ball touches this brick, and on which axis it comes in
  let from = -Infinity, to = Infinity, side = -1;
  for (let i = 0; i < 3; i++) {
    const low = b.at[i] - 0.5 - R - p[i], high = b.at[i] + b.size[i] - 0.5 + R - p[i];
    if (!v[i]) { if (low >= 0 || high <= 0) return [Infinity]; continue; }
    const a = Math.min(low / v[i], high / v[i]), z = Math.max(low / v[i], high / v[i]);
    if (a > from) { from = a; side = i; }
    to = Math.min(to, z);
  }
  return from < to && from > -1e-6 ? [Math.max(0, from), side] : [Infinity];
}
function strike(ball) { // does the paddle hit?
  const x = ball.p[0] - pad.x, y = ball.p[1] - pad.y, reach = pad.half + 1.2;
  if (Math.abs(x) > reach || Math.abs(y) > reach) { ball.lost = true; return; }
  leave(ball, x / reach, y / reach);
}
function leave(ball, x, y) { // away from the paddle. x and y: where it was hit, from -1 to 1
  const help = HELP[Math.min(ball.idle, HELP.length - 1)], way = [x * BEND, y * BEND];
  if (help && bricks.length) { // a ball that breaks nothing is drawn to the brick that is nearest to its way, so it never goes back and forth forever
    const [to] = bricks.map(b => slope(b, ball.p)).sort((a, b) => Math.hypot(a[0] - way[0], a[1] - way[1]) - Math.hypot(b[0] - way[0], b[1] - way[1]));
    for (let i = 0; i < 2; i++) way[i] += (to[i] - way[i]) * help;
  }
  const long = Math.hypot(way[0], way[1], 1);
  [way[0], way[1], 1].forEach((v, i) => { ball.v[i] = v / long * pace; }); // in place, fly() goes on with it
  ball.idle++; ball.row = 0;
}
function slope(b, p) { const [x, y, z] = b.at.map((v, i) => v + (b.size[i] - 1) / 2 - p[i]); return [x / z, y / z]; }
function smash(b, ball) {
  bricks.splice(bricks.indexOf(b), 1);
  ball.idle = 0; ball.row = Math.min(5, ball.row + 1);
  if (phase === 'play') score(points = Math.min(MOST, points + 10 * ball.row));
  if (quiet <= 0) tellPlayer(name() + ', ' + points + ' points', 0);
  dust.push({ ...b, left: 0.3 });
  const at = b.at.map((v, i) => v + (b.size[i] - 1) / 2);
  for (let i = 0; i < 8; i++) dust.push({ spark: at.map((v, k) => v + (Math.random() - 0.5) * b.size[k]), v: [0, 1, 2].map(k => (Math.random() - (k === 2 ? 0.7 : 0.5)) * 14), c: b.c, left: 0.3 + Math.random() * 0.4 });
  if (!gifts.length && bricks.length > 2 && Math.random() < OFTEN) gifts.push({ at, what: ['wide', 'slow', 'more'][Math.floor(Math.random() * 3)] });
}
function play(dt) { // the rules
  for (const b of bricks) b.age += dt;
  quiet -= dt;
  wide = Math.max(0, wide - dt); pad.half = wide ? WIDER : HALF; move(0, 0);
  if (waiting !== null) {
    waiting += dt;
    if (ready() && waiting > (phase === 'demo' ? 1.2 : WAIT)) launch();
    return;
  }
  pace = Math.min(phase === 'demo' ? CALM : FAST, pace + FASTER * dt); // evenly with time
  for (const ball of balls) {
    const now = Math.hypot(...ball.v);
    ball.v = ball.v.map(v => v * pace / now);
    fly(ball, dt);
  }
  balls = balls.filter(b => b.p[2] > -3);
  for (const g of gifts) {
    g.at[2] -= FALL * dt;
    if (g.at[2] > PAD + 0.5 || g.done) continue;
    g.done = true;
    if (Math.abs(g.at[0] - pad.x) < pad.half + 2 && Math.abs(g.at[1] - pad.y) < pad.half + 2) take(g.what); else g.missed = true;
  }
  gifts = gifts.filter(g => !g.done);
  if (!bricks.length) {
    open(level + 1);
    return tellPlayer(name() + '. ' + points + ' points');
  }
  if (balls.length) return;
  lives--; pace = SLOW; wide = 0; goal = null; rest();
  if (lives > 0) return tellPlayer('Ball lost. ' + (lives > 1 ? lives + ' balls left.' : 'This is the last one.'));
  if (phase === 'demo') return start(false, level);
  phase = 'over'; since = 0; score(points, true);
  say('Game over in level ' + (level + 1) + ' with ' + points + ' points. Press an arrow key or tap the box to play again.');
}
function take(what) { // an extra that the paddle has caught
  if (what === 'wide') { wide = EXTRA; tellPlayer('Wider paddle for ' + EXTRA + ' seconds'); }
  if (what === 'slow') { pace = Math.max(SLOW, pace - 6); tellPlayer('Slower ball'); }
  if (what === 'more' && balls.length) { const [b] = balls; balls.push({ ...b, p: [...b.p], v: [-b.v[0], -b.v[1], b.v[2]] }); tellPlayer('Second ball. The game goes on as long as you keep one of them'); }
}

// steering
const begins = () => phase === 'demo' || (phase === 'over' && since > 1.5);
function begin() { start(true); tellPlayer(name() + '. The arrow keys move the paddle, Space starts the ball.', 5); }
function key(name) {
  const fresh = !held[name];
  held[name] = true;
  if (fresh && begins()) return begin();
  if (name === 'space') { if (fresh && phase === 'play' && ready()) launch(); return; }
  place = null;
  if (fresh) move((name === 'right') - (name === 'left'), (name === 'down') - (name === 'up')); // a short press is one LED
}
function release(name) { held[name] = false; }
function move(dx, dy) { pad.x = clamp(pad.x + dx, pad.half, 19 - pad.half); pad.y = clamp(pad.y + dy, pad.half, 19 - pad.half); }
function aim(to) { // a position from a knob, 0 to 1
  if (begins()) begin();
  place ||= { x: pad.x, y: pad.y };
  for (const a of ['x', 'y']) if (to[a] >= 0 && to[a] <= 1) place[a] = pad.half + to[a] * (19 - 2 * pad.half);
}
function touch({ from, to, on, tap }) { // The paddle moves as the finger does, so nobody has to cover it with the finger
  const way = to.map((v, i) => v - from[i]), side = Math.abs(way[2]) < Math.hypot(...way) * 0.3, s = side ? 0.5 : (PAD - from[2]) / way[2]; // from the side the paddle is only a line, then up and down is left
  const at = { x: from[0] + way[0] * s, y: from[1] + way[1] * s };
  if (!on) {
    if (tap && grab?.may && phase !== 'play') begin(); else if (tap && phase === 'play' && ready()) launch();
    grab = null;
    return;
  }
  grab ||= { ...at, from: at, may: begins() };
  if (phase !== 'play' && grab.may && Math.hypot(at.x - grab.from.x, at.y - grab.from.y) > 2) begin();
  if (phase === 'play') {
    place ||= { x: pad.x, y: pad.y };
    for (const a of ['x', 'y']) place[a] = clamp(place[a] + (at[a] - (grab?.[a] ?? at[a])) * PULL, pad.half, 19 - pad.half);
  }
  grab = { ...grab, ...at };
}
function steer(far, to) { // to: a place to go to, otherwise the keys
  if (to) move(clamp(to.x - pad.x, -far, far), clamp(to.y - pad.y, -far, far));
  else move(((held.right ? 1 : 0) - (held.left ? 1 : 0)) * far, ((held.down ? 1 : 0) - (held.up ? 1 : 0)) * far);
}
const lands = ball => (ball.lost ? null : fly({ p: [...ball.p], v: [...ball.v] }, 20, true)); // where and when it will be at the paddle
function pilot() { // plays by itself: goes to where the next ball arrives, and turns the paddle so that it flies to a brick
  const next = balls.map(lands).filter(Boolean).sort((a, b) => a.time - b.time)[0];
  if (!next) return waiting === null ? null : { x: 9.5, y: 9.5 };
  if (!bricks.includes(goal)) goal = bricks[Math.floor(Math.random() * bricks.length)];
  const reach = pad.half + 1.2, off = goal ? slope(goal, [next.x, next.y, NEAR]).map(v => clamp(v / BEND, -0.75, 0.75) * reach) : [0, 0];
  return { x: next.x - off[0], y: next.y - off[1] };
}

// picture
function put(x, y, z, c, shine) {
  if (x < 0 || y < 0 || z < 0 || x > 19 || y > 19 || z > 19 || shine <= 0) return;
  const o = (x + y * 20 + z * 400) * 3;
  for (let k = 0; k < 3; k++) light[o + k] = Math.max(light[o + k], c[k] * shine);
}
function block({ at: [x, y, z], size: [w, h, d], c }, shine) { // the front is bright, what is behind it darker, so the edges can be seen from every side
  for (let k = 0; k < d; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, z + k, c, shine * (k ? 0.6 : 1));
}
function sphere([x, y, z], c, shine) {
  for (let k = Math.floor(z) - 1; k <= z + 2; k++) for (let j = Math.floor(y) - 1; j <= y + 2; j++) for (let i = Math.floor(x) - 1; i <= x + 2; i++) put(i, j, k, c, clamp(2.1 - dist(i, j, k, x, y, z)) * shine);
}
function draw(dt) {
  light.fill(0);
  for (const b of bricks) if (b.age > -0.3) block(b, clamp((b.age + 0.3) / 0.3));
  for (const s of dust) {
    s.left -= dt;
    if (!s.spark) { block(s, clamp(s.left / 0.3) * 0.8); continue; }
    s.spark = s.spark.map((v, k) => v + s.v[k] * dt);
    put(...s.spark.map(Math.round), s.c, clamp(s.left * 3));
  }
  dust = dust.filter(s => s.left > 0);
  for (const g of gifts) SIGNS[g.what].forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') put(Math.round(g.at[0]) + i - 2, Math.round(g.at[1]) + j - 2, Math.round(g.at[2]), GIFT, 1); }));
  if (phase !== 'over') drawPaddle();
  for (const ball of balls) {
    const { p, v } = ball, next = lands(ball);
    for (let k = 1; k < 5; k++) put(...p.map((a, i) => Math.round(a - v[i] * k * 0.05)), BALL, 0.5 - k * 0.1); // a short tail
    sphere(p, BALL, 1);
    if (next && next.time < WARN) drawSpot(next);
  }
  for (let i = 0; i < LIVES; i++) for (let k = 0; k < 2; k++) put(6 + i * 3 + k, 19, 0, BALL, i < lives ? 0.9 : 0.15); // the balls that are left, at the bottom
}
function drawPaddle() { // a frame, so that everything behind it can be seen
  const x = Math.round(pad.x), y = Math.round(pad.y), h = pad.half;
  for (let j = -h; j <= h; j++) for (let i = -h; i <= h; i++) {
    const edge = Math.abs(i) === h || Math.abs(j) === h;
    if (edge) put(x + i, y + j, PAD, PADDLE, wide && wide < 3 ? 0.8 + 0.2 * Math.cos(wide * 2 * Math.PI) : 1);
  }
  put(x, y, PAD, PADDLE, 0.45); // its middle
  if (waiting !== null) sphere([pad.x, pad.y, NEAR], BALL, 1);
}
function drawSpot({ x, y, time }) { // four corners that close in
  const far = 1 + time / WARN * 4, shine = 1 - 0.35 * time / WARN;
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const i = Math.round(x + a * far), j = Math.round(y + b * far);
    put(i, j, PAD, SPOT, shine); put(i - a, j, PAD, SPOT, shine); put(i, j - b, PAD, SPOT, shine);
  }
}

function frame(t, dt) {
  const to = phase === 'demo' ? pilot() : place;
  if (phase !== 'over') for (let left = dt; left > 1e-6; left -= 1 / 60) {
    const step = Math.min(left, 1 / 60);
    steer((phase === 'demo' ? MOVE * 0.8 : place ? GLIDE : MOVE) * step, to);
    play(step);
    if (phase === 'over') break;
  }
  draw(dt);
  if (phase !== 'over') return;
  since += dt;
  if (since > 25) { start(false, level); return say('Press an arrow key or tap the box to play.'); }
  if (since < 1.2) return;
  light.fill(0); // the points as a solid number, until the next game
  for (const [x, y] of digits(points)) for (let z = 0; z < 3; z++) put(x, y, 7 + z, z ? ORANGE : [1, 0.85, 0.5], z ? 0.7 - z * 0.15 : 1);
}
function voxel(x, y, z) {
  const o = (x + y * 20 + z * 400) * 3;
  return [light[o], light[o + 1], light[o + 2]];
}
start(false);
say('Press an arrow key or tap the box to play.');`;
