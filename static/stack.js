// The code of the game Block stacker, a preset in patterns.js. It runs in engine.js like every other pattern and can be changed in the page.
export const STACK = `// Block stacker: pieces of three and four blocks sink into a well. Fill a whole layer and it is gone, everything above moves down.
// The arrow keys or W A S D move the piece, up is away from you. E turns it like on a table, Q tips it over to the back, Space drops it.
// On the box itself: drag to move, tap to turn, a quick swipe down to drop. The outline shows where the piece will land.
// The game ends when the next piece finds no room at the top. tests/stack.mjs plays it.
const SIZE = 5, HIGH = 6; // the well, counted in blocks: 5 x 5 on the ground, 6 layers
const WIDE = 4, TALL = 3, TOP = 1; // LEDs from one block to the next, across and down, and the row where the well begins. Between two pieces one LED stays dark
const SLOW = 1.6, MORE = 0.03, DROP = 60; // LEDs per second: the first piece, how much faster each next one is, and a dropped one
const REST = 0.6, PATIENCE = 8; // seconds a piece can still be moved after it has landed, and how often moving it starts them again
const FADE = 0.7, SINK = 12; // seconds until a full layer is gone, LEDs per second at which the ones above move down
const WORTH = [0, 10, 30, 60], MOST = 9999; // points for 1, 2 or 3 layers at once, every piece is 1 more. More does not fit into the box as a number
const WAIT = 0.25, AGAIN = 0.12; // seconds until a held key repeats, and from then on
const KINDS = [ // tint, the cube it turns in, and its blocks in there as [x, y, z]. The flat ones come first. tests/stack.mjs checks that colour blind people can tell them apart
  { tint: [0, 0.69, 1], cube: 3, blocks: [[0, 1, 1], [1, 1, 1], [2, 1, 1]] }, // bar
  { tint: [0.97, 0.79, 0.35], cube: 2, blocks: [[0, 0, 0], [1, 0, 0], [0, 0, 1]] }, // corner
  { tint: [0.85, 0.39, 0.03], cube: 2, blocks: [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1]] }, // square
  { tint: [0.03, 1, 0.68], cube: 3, blocks: [[0, 1, 1], [1, 1, 1], [2, 1, 1], [2, 1, 2]] }, // L
  { tint: [0.54, 0.08, 0.95], cube: 3, blocks: [[0, 1, 1], [1, 1, 1], [2, 1, 1], [1, 1, 2]] }, // T
  { tint: [0.88, 1, 0.06], cube: 3, blocks: [[0, 1, 1], [1, 1, 1], [1, 1, 2], [2, 1, 2]] }, // step
  { tint: [1, 0.04, 0.78], cube: 2, blocks: [[0, 1, 0], [1, 1, 0], [0, 1, 1], [0, 0, 0]] }, // tripod
  { tint: [0.91, 0.03, 0.29], cube: 2, blocks: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 0, 0]] }, // screw, and the same in a mirror
  { tint: [0.91, 0.03, 0.29], cube: 2, blocks: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
];
const FLAT = 6, EDGE = [0.5, 0.65, 1], WHITE = [1, 1, 1];
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v)), sign = v => (v > 0) - (v < 0);
const light = new Float32Array(24000), glow = Array(SIZE).fill(0), held = {}; // glow: how much each slice from front to back shines, 0 to 1
let stack, piece, bag, phase, points, layers, count, gone, lift, told, since, last = '', calm = 2, wait = 0, plan = null, goal = null, grab = null; // phase: demo, play or over. gone: full layers that fade. lift: how many LEDs a layer still has to sink. last, calm: the last step, and how often it may still go straight back

// the well: stack[layer][x + z * SIZE] is empty or { kind, id }
const layer = () => Array(SIZE * SIZE).fill(null);
const at = (x, row, z) => stack[row]?.[x + z * SIZE] ?? null;
function fits(blocks, x, y, z) { // y in LEDs: a piece between two layers needs room in both
  return blocks.every(([a, b, c]) => {
    const row = y / TALL + b, low = Math.ceil(row);
    return x + a >= 0 && x + a < SIZE && z + c >= 0 && z + c < SIZE && row >= 0 && low < HIGH && !at(x + a, Math.floor(row), z + c) && !at(x + a, low, z + c);
  });
}
function landing(blocks, x, y, z) { while (fits(blocks, x, y + 1, z)) y++; return y; }

// turning: the whole cube around the piece turns, so four turns bring everything back
const WAYS = {
  turn: (blocks, last) => blocks.map(([x, y, z]) => [z, y, last - x]), // like on a table, clockwise from above
  tip: (blocks, last) => blocks.map(([x, y, z]) => [x, z, last - y]), // over to the back
};
const KICKS = [-1, 0, 1].flatMap(y => [-1, 0, 1].flatMap(x => [-1, 0, 1].map(z => [x, y, z]))).sort((a, b) => far(a) - far(b)); // where it may go if there is no room: the shortest way first, rather aside than up or down
function far([x, y, z]) { return Math.abs(x) + Math.abs(z) + Math.abs(y) * 2.5; }
function rotate(way) {
  if (!piece || piece.drops) return false;
  const last = KINDS[piece.kind].cube - 1, same = list => list.every(b => piece.blocks.some(o => String(o) === String(b)));
  let blocks = WAYS[way](piece.blocks, last);
  if (way === 'tip' && same(blocks)) blocks = WAYS.tip(WAYS.turn(piece.blocks, last), last); // a bar that lies across stands up too
  const out = Math.min(...blocks.map(b => b[1])) * TALL + piece.y < 0;
  for (const y of new Set([piece.y, Math.floor(piece.y / TALL) * TALL])) for (const [a, b, c] of KICKS) {
    if (b > 0 && !out) continue; // down only if it would stick out at the top
    if (!fits(blocks, piece.x + a, y + b * TALL, piece.z + c)) continue;
    Object.assign(piece, { blocks, x: piece.x + a, y: y + b * TALL, z: piece.z + c });
    return moved();
  }
  return false;
}
function move(dx, dz) {
  const back = last === [-dx, -dz].join();
  if (!piece || piece.drops || (back && calm < 1)) return false; // two opposite keys in a wild hurry would make the picture flicker
  for (const y of new Set([piece.y, Math.floor(piece.y / TALL) * TALL])) if (fits(piece.blocks, piece.x + dx, y, piece.z + dz)) { // a piece that has only begun to sink into the next layer goes back up for it
    Object.assign(piece, { x: piece.x + dx, y, z: piece.z + dz });
    last = [dx, dz].join(); if (back) calm--;
    return moved();
  }
  return false;
}
function moved() { if (piece.rest && piece.again++ < PATIENCE) piece.rest = 0; return true; }
function drop() { if (piece) piece.drops = true; }

// one piece after the other. Every kind comes once before any comes again, the first round has only flat ones
function next() {
  if (!bag.length) {
    bag = KINDS.map((_, i) => i).filter(i => i < FLAT || count);
    if (count) bag = bag.filter(i => i !== KINDS.length - 1 - Math.floor(Math.random() * 2)); // the screw or its mirror image
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  }
  const kind = bag.pop(), { cube, blocks } = KINDS[kind], y = -Math.min(...blocks.map(b => b[1])) * TALL, mid = Math.floor((SIZE - cube) / 2);
  const places = Array.from({ length: (SIZE + 2) ** 2 }, (_, i) => [i % (SIZE + 2) - 1, Math.floor(i / (SIZE + 2)) - 1]).sort((a, b) => Math.hypot(a[0] - mid, a[1] - mid) - Math.hypot(b[0] - mid, b[1] - mid));
  const place = places.find(([x, z]) => fits(blocks, x, y, z)); // in the middle, or as near to it as there is room
  plan = goal = null; wait = 0;
  piece = place ? { kind, id: ++count, blocks, x: place[0], y, z: place[1], rest: 0, again: 0, drops: false } : null;
  if (!piece) end();
}
const pace = () => SLOW + MORE * (count - 1); // evenly faster with every piece
function sink(dt) {
  wait += dt * (piece.drops ? DROP : pace());
  for (; wait >= 1; wait--) if (fits(piece.blocks, piece.x, piece.y + 1, piece.z)) { piece.y++; piece.rest = 0; } else break;
  if (fits(piece.blocks, piece.x, piece.y + 1, piece.z)) return;
  wait = 0; piece.rest += dt;
  if (piece.drops || piece.rest > REST) settle();
}
function settle() {
  for (const [a, b, c] of piece.blocks) stack[piece.y / TALL + b][piece.x + a + (piece.z + c) * SIZE] = { kind: piece.kind, id: piece.id };
  piece = null;
  const rows = stack.map((_, i) => i).filter(i => stack[i].every(Boolean));
  add(1 + WORTH[rows.length]);
  if (!rows.length) return next();
  layers += rows.length;
  gone = { rows, age: 0 };
  tellPlayer((rows.length === 1 ? 'A full layer, ' : rows.length + ' layers at once, ') + WORTH[rows.length] + ' points more. You have ' + points + '.');
}
function clear(dt) { // first the full layers fade, then the ones above sink
  if (gone) {
    gone.age += dt;
    if (gone.age < FADE) return;
    const { rows } = gone;
    lift = stack.map((_, i) => rows.filter(r => r > i).length * TALL).filter((_, i) => !rows.includes(i));
    stack = stack.filter((_, i) => !rows.includes(i));
    for (const _ of rows) { stack.unshift(layer()); lift.unshift(0); }
    gone = null;
  }
  lift = lift.map(v => Math.max(0, v - SINK * dt));
  if (!lift.some(v => v > 0)) { lift = null; next(); }
}
const tellPlayer = text => { if (phase === 'play') say(text); };
function add(n) { points = Math.min(MOST, points + n); if (phase === 'play') score(points); }
function start(play) {
  phase = play ? 'play' : 'demo'; stack = Array.from({ length: HIGH }, layer); bag = []; points = layers = count = since = 0; gone = lift = null;
  if (play) score(0);
  next();
}
function begin() { start(true); say('Fill a whole layer and it is gone. E turns, Q tips it over, Space drops it.'); }
function end() {
  since = 0;
  if (phase === 'demo') { phase = 'over'; points = -1; return; } // only a short break
  phase = 'over'; score(points, true);
  say('No room for the next piece. ' + layers + (layers === 1 ? ' layer, ' : ' layers, ') + points + ' points. Press an arrow key to play again.');
}

// controls
const STEPS = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };
function wake() { // true if the press only begins a game
  if (phase === 'play') return false;
  if (phase === 'demo' || since > 1.5 || points < 0) begin();
  return true;
}
function key(name) {
  if (held[name] !== undefined) return; // the keyboard repeats it, this code does that itself
  held[name] = 0;
  if (wake()) return;
  if (name === 'space') return drop();
  if (WAYS[name]) return rotate(name);
  goal = null;
  if (STEPS[name]) move(...STEPS[name]);
}
function release(name) { delete held[name]; }
function repeat(dt) {
  for (const name in held) if (STEPS[name]) { held[name] += dt; if (held[name] > WAIT) { held[name] -= AGAIN; move(...STEPS[name]); } }
}
function aim({ x, y }) { // a place from a knob, 0 to 1
  if (wake() || !piece) return;
  goal ||= {};
  if (x >= 0 && x <= 1) goal.x = Math.min(SIZE - 1, Math.floor(x * SIZE));
  if (y >= 0 && y <= 1) goal.z = Math.min(SIZE - 1, Math.floor((1 - y) * SIZE));
}
function follow() { // to the place of the knob, one step for each axis and picture
  const mid = k => Math.floor((Math.min(...piece.blocks.map(b => b[k])) + Math.max(...piece.blocks.map(b => b[k]))) / 2);
  if (goal.x !== undefined) move(sign(goal.x - piece.x - mid(0)), 0);
  if (goal.z !== undefined) move(0, sign(goal.z - piece.z - mid(2)));
}
// A finger on the box: the piece goes as far as the finger goes, wherever it began, so the hand does not have to cover it.
function touch({ from, to, on, tap, swipe }) {
  if (!on) {
    const mine = grab && !grab.asleep && grab.id === piece?.id && !piece.drops;
    if (grab?.asleep && (tap || swipe)) wake();
    if (mine && swipe === 'down') { // the swipe itself moves nothing
      if (fits(piece.blocks, grab.x, piece.y, grab.z)) Object.assign(piece, { x: grab.x, z: grab.z });
      drop();
    } else if (mine && tap && !grab.moved) rotate('turn');
    grab = null;
    return;
  }
  if (!grab) { grab = { asleep: phase !== 'play', age: 0 }; goal = null; }
  Object.assign(grab, { from, to });
  if (!grab.asleep && piece && grab.id !== piece.id) hold(); // a finger that stays down has the next piece as soon as it moves
}
function hold() { // which way is right, up and far away for this eye, and what the finger points at
  const line = grab.to.map((v, i) => v - grab.from[i]), long = Math.hypot(...line) || 1, [a, b, c] = line.map(v => v / long), flat = Math.hypot(a, c), [fx, fz] = flat > 0.05 ? [a / flat, c / flat] : [0, 1];
  const mid = [piece.x, piece.y / TALL, piece.z].map((v, k) => { const list = piece.blocks.map(o => o[k]); return (v + (Math.min(...list) + Math.max(...list) + 1) / 2) * (k === 1 ? TALL : WIDE); });
  Object.assign(grab, { id: piece.id, x: piece.x, z: piece.z, age: 0, moved: false, done: [0, 0], mid, right: [fz, 0, -fx], up: [fx * b, -flat, fz * b], ahead: [fx, fz], steep: b < -0.3 ? b : Math.max(0.3, b) }); // from the front, up is away too
  grab.start = beside(grab);
}
function beside({ from, to, mid }) { // the point of the line of sight that is nearest to the piece
  const way = to.map((v, i) => v - from[i]), k = way.reduce((s, v, i) => s + v * (mid[i] - from[i]), 0) / (way.reduce((s, v) => s + v * v, 0) || 1);
  return from.map((v, i) => v + way[i] * k);
}
function drag(dt) {
  grab.age += dt;
  if (grab.asleep && grab.age > 0.25 && (phase === 'demo' || since > 1.5)) { grab.asleep = false; wake(); hold(); } // a game begins with a tap, or with a finger that stays: two fingers only turn the view
  if (grab.asleep || grab.id !== piece?.id) return;
  if (grab.age < 0.1) return; // it may become a swipe
  const way = beside(grab).map((v, i) => v - grab.start[i]), along = v => way.reduce((s, w, i) => s + w * v[i], 0), side = along(grab.right), away = along(grab.up) / grab.steep, { done } = grab;
  const far = [side * grab.right[0] + away * grab.ahead[0], side * grab.right[2] + away * grab.ahead[1]].map(v => v / WIDE); // in blocks, to the right and away
  for (let n = 0; n < 2 * SIZE; n++) {
    const left = far.map((v, k) => v - done[k]), k = Math.abs(left[1]) > Math.abs(left[0]) ? 1 : 0, go = sign(left[k]);
    if (Math.abs(left[k]) < 0.65) return; // more than half a block, so that a finger that trembles does not push it back and forth
    if (move(k ? 0 : go, k ? go : 0)) { done[k] += go; grab.moved = true; } else done[k] = far[k]; // at the wall, so the way back begins at once
    if (Math.abs(left[1 - k]) < 0.4) done[1 - k] = far[1 - k]; // a line that is only a little askew is meant to be straight
  }
}

// Plays by itself: tries every place in every position and takes the one that leaves the fewest holes. It has the same keys as everybody.
const HAND = 0.3; // seconds from one key to the next
function think() {
  const last = KINDS[piece.kind].cube - 1, low = (blocks, k) => Math.min(...blocks.map(b => b[k])), name = blocks => blocks.map(b => b.map((v, k) => v - low(blocks, k)).join('')).sort().join();
  const poses = [{ blocks: piece.blocks, way: [] }], seen = new Set([name(piece.blocks)]);
  let best = -Infinity;
  for (const { blocks, way } of poses) { // the list grows on the way
    for (const w in WAYS) { const to = WAYS[w](blocks, last); if (!seen.has(name(to))) { seen.add(name(to)); poses.push({ blocks: to, way: [...way, w] }); } }
    const top = -low(blocks, 1) * TALL;
    for (let x = -low(blocks, 0); x < SIZE; x++) for (let z = -low(blocks, 2); z < SIZE; z++) {
      if (!fits(blocks, x, top, z)) continue;
      const worth = judge(blocks, x, landing(blocks, x, top, z) / TALL, z) - way.length * 0.2;
      if (worth > best) { best = worth; plan = { way, x: x + low(blocks, 0), z: z + low(blocks, 2) }; }
    }
  }
  plan = { ...plan, wait: HAND * 2, left: 20 };
}
function judge(blocks, x, y, z) {
  for (const [a, b, c] of blocks) stack[y + b][x + a + (z + c) * SIZE] = WHITE; // only for the calculation
  let worth = 0;
  for (let i = 0; i < SIZE * SIZE; i++) {
    let roof = 0;
    for (let row = 0; row < HIGH; row++) { if (!stack[row][i]) worth -= roof ? 12 : 0; else if (!roof) { roof = HIGH - row; worth -= roof * roof * 0.35; } }
  }
  for (const row of stack) {
    if (row.every(Boolean)) worth += 30;
    for (let i = 0; i < SIZE * SIZE; i++) { if (i % SIZE && !row[i] !== !row[i - 1]) worth -= 0.7; if (i >= SIZE && !row[i] !== !row[i - SIZE]) worth -= 0.7; }
  }
  for (const [a, b, c] of blocks) stack[y + b][x + a + (z + c) * SIZE] = null;
  return worth;
}
function pilot(dt) {
  if (piece.drops) return;
  if (!plan) think();
  plan.wait -= dt;
  if (plan.wait > 0) return;
  plan.wait += HAND;
  if (plan.way.length) return rotate(plan.way.shift());
  const [dx, dz] = [plan.x - piece.x - Math.min(...piece.blocks.map(b => b[0])), plan.z - piece.z - Math.min(...piece.blocks.map(b => b[2]))];
  if (!plan.left-- || !(dx ? move(sign(dx), 0) : dz && move(0, sign(dz)))) drop();
}

// picture
function put(x, y, z, c, level) {
  if (x < 0 || y < 0 || z < 0 || x > 19 || y > 19 || z > 19) return;
  const o = (x + y * 20 + z * 400) * 3;
  for (let k = 0; k < 3; k++) light[o + k] = c[k] * level;
}
function block(own, x, y, z, paint) { // the LEDs of one block. The dark line between two blocks is filled if both belong to the same piece
  for (let i = 0; i < WIDE; i++) for (let k = 0; k < WIDE; k++) {
    const a = i === WIDE - 1, c = k === WIDE - 1;
    if ((a && !own(x + 1, y, z)) || (c && !own(x, y, z + 1)) || (a && c && !own(x + 1, y, z + 1))) continue;
    for (let j = 0; j < TALL; j++) paint(x * WIDE + i, y * TALL + j, z * WIDE + k, j);
  }
}
function shine(dt) { // what is as deep in the well as the piece shines, the rest steps back. So one sees from the front, at eye level, what it will land on
  const here = z => (!piece ? 0.4 : piece.blocks.some(b => piece.z + b[2] === z) ? 1 : 0);
  glow.forEach((v, z) => { glow[z] = v + clamp(here(z) - v, -3 * dt, 3 * dt); });
}
function drawWell() {
  const end = SIZE * WIDE - 2;
  for (let i = 0; i <= end; i++) for (const [x, z] of [[i, 0], [i, end], [0, i], [end, i]]) put(x, TOP + HIGH * TALL, z, EDGE, 0.3);
  for (let y = TOP; y < TOP + HIGH * TALL; y++) for (const [x, z] of [[0, 0], [end, 0], [0, end], [end, end]]) put(x, y, z, EDGE, 0.2);
  if (piece) for (const b of piece.blocks) for (let k = 0; k < WIDE - 1; k++) for (const x of [0, end]) for (const y of [0, TOP + HIGH * TALL]) put(x, y, (piece.z + b[2]) * WIDE + k, KINDS[piece.kind].tint, 0.9); // marks on the edges, as deep as the piece
}
function drawStack(level) {
  stack.forEach((row, y) => row.forEach((b, i) => {
    if (!b) return;
    const x = i % SIZE, z = Math.floor(i / SIZE), own = (a, r, c) => a < SIZE && c < SIZE && at(a, r, c)?.id === b.id, up = Math.round(lift?.[y] ?? 0);
    let open = true;
    for (let r = 0; r < y; r++) if (at(x, r, z)) open = false;
    const { tint } = KINDS[b.kind], fade = gone?.rows.includes(y) ? 1 - gone.age / FADE : 1;
    block(own, x, y, z, (a, r, c, j) => put(a, TOP + r - up, c, tint, level * fade * (open ? 1 : 0.6) * (0.4 + 0.35 * glow[z]) * (j === TALL - 1 ? 0.7 : 1)));
  }));
}
function drawPiece() {
  const { blocks, x, y, z, kind } = piece, dots = new Set(), own = (a, b, c) => blocks.some(o => o[0] === a && o[1] === b && o[2] === c), id = (a, b, c) => a + 30 + (b + 30) * 100 + (c + 30) * 10000;
  for (const b of blocks) block(own, ...b, (a, r, c) => dots.add(id(a, r, c)));
  const down = landing(blocks, x, y, z);
  for (const [to, show] of [[down, 0], [y, 1]]) for (const d of dots) {
    const a = d % 100 - 30, r = Math.floor(d / 100) % 100 - 30, c = Math.floor(d / 10000) - 30;
    const rim = !show && [1, 100, 10000].filter(s => !dots.has(d - s) || !dots.has(d + s)).length > 1; // the outline is only the edges
    if (show || rim) put(x * WIDE + a, TOP + to + r, z * WIDE + c, show ? KINDS[kind].tint : WHITE, show ? 1 : 0.6);
  }
}
function frame(t, dt) {
  since += dt; calm = Math.min(2, calm + 3.5 * dt);
  if (grab) drag(dt);
  if (phase !== 'over') {
    if (piece) { if (phase === 'demo') pilot(dt); else { repeat(dt); if (goal) follow(); } }
    if (gone || lift) clear(dt); else if (piece) sink(dt);
  }
  light.fill(0);
  if (phase === 'over' && points >= 0 && since > 1.5) { // the points as a solid number, until the next game
    if (since > 25) { start(false); return say(HINT); }
    for (const [x, y] of digits(points)) for (let z = 0; z < 3; z++) put(x, y, 7 + z, z ? [1, 0.5, 0] : [1, 0.85, 0.5], z ? 0.7 - z * 0.15 : 1);
    return;
  }
  shine(dt);
  drawWell();
  drawStack(phase === 'over' ? clamp(1 - since / 1.5) : 1);
  if (piece) drawPiece();
  if (phase === 'over' && points < 0 && since > 1.5) start(false);
}
function voxel(x, y, z) {
  const o = (x + y * 20 + z * 400) * 3;
  return [light[o], light[o + 1], light[o + 2]];
}
const HINT = 'Press an arrow key to play. E turns, Q tips it over, Space drops it.';
start(false);
say(HINT);`;

// For the small picture on the tile: a well with two layers and a piece that fits into the gap, all of it bright
export const STACK_TILE = STACK.replace('(0.4 + 0.35 * glow[z])', '1') + `
[[3, 3, -1, 5, 5], [0, 0, 0, 2, 2]].forEach((row, y) => row.forEach((kind, x) => { for (let z = 0; z < SIZE; z++) stack[4 + y][x + z * SIZE] = kind < 0 ? null : { kind, id: -kind }; }));
Object.assign(piece, { kind: 4, blocks: [[0, 0, 1], [1, 0, 1], [2, 0, 1], [1, 1, 1]], x: 1, y: 1, z: 1 });`;
