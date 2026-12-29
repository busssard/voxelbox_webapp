// The code of the game Block dodge, a preset in patterns.js. It runs in engine.js like every other pattern and can be changed in the page. The camera sends it the body of the visitor.
export const DODGE = `// Block dodge: your body is in the box. Punch the yellow blocks with your green hands, dodge the red ones: to the side, to the front and to the back. Three hits and it is over.
// A second is 1 point, a punched block is 5. The marks on the floor show where the next blocks come down, the ring is around your own feet.
// A hand has to move to break a block: holding it above the head does not help. Arms and hands cannot be hit.
// Hold both hands above your head to begin, or press Start or Space. Without a camera it plays by itself.
// tests/pose.mjs plays it and checks that nobody is ever caught without a way out.
const LIVES = 3, SAFE = 2, PUNCH = 5, MOST = 9999; // hits, seconds without another one, points for a block, points that fit into the box
const SCALE = 6, WAY = 14, LEFT = 2.5, WIDE = 1.9; // the figure: LEDs per metre, how far it can move to the side and to the back, from where, and half of its width with half an LED to spare
const DEEP = 1.2, SLACK = 0.03; // metres in the room from the front of the box to the back, and how much the distance may tremble before the figure moves
const FAST = 1, FIST = 1.6, REACH = 0.12; // metres per second: a hand that is slower does not break anything. How large a hand is, and how many metres in front of the wrist
const LEAD = 0.8, REACT = 0.6, BACK = 0.75, AGAIN = 0.7; // seconds from the mark on the floor to the block. What a player needs: seconds from the mark to the first step, with the delay of the camera.
// Steps to the back are slower than the 6 LEDs per second to the other sides. And seconds from one punch to the next
const RED = [0.9, 0.02, 0], YELLOW = [1, 0.8, 0], HAND = [0, 1, 0.5], DULL = [0.3, 0.4, 0.35], LIFE = [0.6, 0.85, 1], SPARK = [1, 0.9, 0.5]; // the check in tests/pose.mjs: colour blind people can tell them apart
const TINT = { head: [0.95, 0.9, 1], arm: [0.95, 0.9, 1], body: [0.1, 0.5, 1], leg: [0.55, 0.35, 1], hand: HAND };
const HEART = ['11011', '11111', '01110', '00100'], ARROW = ['00100', '01010', '10001'];
const { AT } = person, SIDES = ['L', 'R'];
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const light = new Float32Array(24000), level = new Float32Array(8000), part = new Array(8000), solid = new Uint8Array(8000); // solid: where the body is
const hands = SIDES.map(side => ({ side, at: null, before: null, swing: 0, dull: 0 })); // dull: seconds after a red block
let phase = 'demo', since = 0, blocks = [], sparks = [], lives = LIVES, safe = 0, time = 0, punched = 0, told = 0, next = 0, warned = -9, up = 0; // up: how long both hands have been above the head. phase: demo, wait, play or over
let goal = null, now = { joints: person.build(), x: 0, z: 0 }, middle = 0, glide = 0.03, gone = 0, spot = [], acting = { L: [-0.3, 1, 0], R: [0.3, 1, 0], walk: 0 }; // middle: the distance from the camera that is the middle of the box. gone: seconds without a body

// blocks
const rnd = n => Math.random() * n, whole = n => Math.floor(rnd(n)), spotOf = v => LEFT + (v + 0.5) * WAY; // from -0.5 to 0.5 into LEDs
const speed = () => 7 - 3 * Math.exp(-time / 80), pause = () => 0.9 + 0.9 * Math.exp(-time / 60); // LEDs per second, and seconds from one to the next: quickly harder at first, then slowly
const block = (red, x, z, w, d, h = 2 + whole(2)) => ({ red, x: clamp(Math.round(x), 0, 20 - w), z: options.flat ? 4 : clamp(Math.round(z), 0, 20 - d), w, d: options.flat ? 12 : d, h, y: -h - LEAD * speed(), v: speed() }); // flat: deeper than any step to the front or back
function idea() { // one or more blocks at a time
  const x = spotOf(now.x), z = spotOf(now.z), hard = clamp(time / 90), red = rnd(1) < 0.4, size = () => 4 + whole(2), kind = rnd(1);
  const at = (red, x, z, w = size(), d = size()) => block(red, x - (w - 1) / 2, z - (d - 1) / 2, w, d); // around a place
  if (kind < 0.4 - 0.15 * hard) return [at(red, x + rnd(3) - 1.5, z + rnd(3) - 1.5)]; // where the player stands
  if (kind < 0.6 - 0.2 * hard) return [at(red, rnd(19), rnd(19))];
  if (kind < 0.8 - 0.2 * hard) return rnd(1) < 0.5 ? [at(red, 9.5, z, 20, 4)] : [at(red, x, 9.5, 4, 20)]; // a beam from side to side, or from the front to the back
  if (kind < 0.9 - 0.1 * hard) { const s = rnd(1) < 0.5 ? [5, 0] : [0, 5]; return [-1, 0, 1].map(i => at(i !== 0, x + i * s[0], z + i * s[1], 5, 5)); } // a yellow one between two red ones
  const from = [whole(3), whole(3)], hole = whole(5); // four in a square, one or two of them red, sometimes with a hole
  return [0, 1, 2, 3].filter(i => i !== hole).map(i => block(i === from[0] || i === from[1] + 1, from[0] * 2 + (i % 2) * 8, from[1] * 2 + (i > 1) * 8, 7, 7, 2));
}
// From which places a player gets past all of these blocks, with steps alone or with steps and one punch at a yellow block that comes down on them. from: seconds until the first step.
// The places are half an LED apart: a list from the front to the back, and in it a number with one bit for each place to the side. Backwards in time, in steps of half an LED.
const SPOTS = WAY * 2 + 1, ALL = 2 ** SPOTS - 1;
function ways(list, from = REACT, ready = 0) { // ready: seconds until the next punch
  const shades = list.map(b => { // the places where it meets the body
    const [[x0, x1], [z0, z1]] = [[b.x, b.w], [b.z, b.d]].map(([at, size]) => [Math.max(0, Math.floor((at - 0.5 - WIDE - LEFT) * 2 + 1.001)), Math.min(SPOTS - 1, Math.ceil((at + size - 0.5 + WIDE - LEFT) * 2 - 1.001))]);
    return { b, z0, z1, bits: x1 < x0 ? 0 : (2 ** (x1 - x0 + 1) - 1) * 2 ** x0 };
  });
  const out = new Int32Array(SPOTS), last = Math.ceil(Math.max(0, ...list.map(b => (19 - b.y) / b.v - from)) * 12), yellow = shades.filter(s => !s.b.red);
  const step = (free, back) => { let before = 0; for (let z = 0; z < SPOTS; z++) { const here = free[z]; free[z] = (here | here << 1 | here >> 1 | before | (back ? free[z + 1] : 0)) & ALL; before = here; } };
  for (const one of yellow.length ? yellow : [null]) { // the block that gets the punch
    const free = new Int32Array(SPOTS).fill(ALL), broken = free.slice(); // the places while it is there, and after the punch
    for (let n = last; n >= 0; n--) {
      const t = from + n / 12;
      for (const map of one ? [free, broken] : [free]) {
        step(map, (n + 1) * BACK % 1 < BACK);
        for (const { b, z0, z1, bits } of shades) if (b.y + b.v * t + b.h >= 9 && b.y + b.v * t <= 19 && !(map === broken && b === one.b)) for (let z = z0; z <= z1; z++) map[z] &= ~bits;
      }
      if (one && t >= ready && inReach(one.b.y + one.b.v * t + one.b.h - 1)) for (let z = one.z0; z <= one.z1; z++) free[z] |= broken[z] & one.bits;
    }
    free.forEach((bits, z) => { out[z] |= bits; });
  }
  return out;
}
const inReach = low => low >= 5.2 && low <= 7.4; // the lowest row of a block that a raised hand meets before it is on the head
const until = (b, row) => (row - b.y - b.h + 1) / b.v; // seconds until its lowest row is there
function launch() {
  const old = blocks.filter(b => !b.done);
  // What the player does before the first step counts too: they may break a yellow block that is nearly there. So there are more worlds to look at, one without each of these
  const worlds = [[old, 0], ...old.filter(b => !b.red && until(b, 5.2) < REACT && until(b, 7.4) > 0).map(b => [old.filter(o => o !== b), until(b, 7.4) + AGAIN])].map(([list, ready]) => ({ list, ready, before: ways(list, REACT, ready) }));
  for (let i = 0; i < 8; i++) {
    const more = idea();
    if ([...old, ...more].reduce((s, b) => s + (b.red ? b.w * b.d : 0), 0) > 130) continue; // never more than a third of the floor under red ones
    if (worlds.every(({ list, ready, before }) => { const after = ways([...list, ...more], REACT, ready); return before.every((bits, z) => !(bits & ~after[z])); })) { blocks.push(...more); return pause(); } // whoever has a way out still has one
  }
  return 0.15; // too full at the moment
}

// the game
const points = () => Math.min(MOST, Math.floor(time) + punched * PUNCH);
const tellPlayer = text => { if (phase !== 'demo') say(text); };
function begin(to) {
  phase = to; warned = -9; since = punched = told = safe = up = 0; time = to === 'demo' ? 30 : 0; lives = LIVES; blocks = []; next = to === 'demo' ? 0 : 1.2;
  if (to === 'play') { score(0); say('Punch the yellow ones, dodge the red ones.'); }
  if (to === 'wait') hint();
}
function hint() { say(phase === 'wait' ? 'Hold both hands up to begin.' : points() + ' points. ' + (goal ? 'Hold both hands up' : 'Press Start') + ' to play again.'); }
function finish() {
  score(points(), true);
  phase = 'over'; since = up = 0; blocks.forEach(crumble); blocks = [];
  hint();
}
function key() { // Start, Space or any other game key
  if (gone < 1 && goal && (phase === 'wait' || (phase === 'over' && since > 1.5))) begin('play');
}
function hear(news) { // from the camera: the joints and the place of the visitor, nothing if nobody is there. 0 instead of the seconds to glide: the camera is off
  const { figure, glide: slow } = news ?? {};
  if (figure) {
    const back = gone > 0 || !goal;
    if (!goal || phase === 'demo') { now = { joints: figure.joints.slice(), x: figure.x, z: 0 }; middle = figure.away; }
    if (phase === 'demo') begin('wait');
    else if (phase === 'play' && back) { blocks.forEach(crumble); blocks = []; next = 1.2; say('Go on.'); } // somebody who comes back does not walk into a block
    goal = figure; glide = slow; gone = 0;
    if (back && phase === 'over') hint();
  } else if (phase !== 'demo') {
    if (!gone) gone = 0.6; // so long the camera has waited already
    if (slow === 0) { goal = null; if (phase === 'play') finish(); else if (phase === 'wait') begin('demo'); }
  }
}
function crumble(b) { burst([b.x + b.w / 2 - 0.5, b.y + b.h / 2, b.z + b.d / 2 - 0.5], b.red ? RED : YELLOW, 6); }
function burst([x, y, z], tint, n) { // sparks around one place, never a flash of the whole box
  for (let i = 0; i < n; i++) {
    const a = rnd(6.28), out = 3 + rnd(8);
    sparks.push({ x, y, z, a: Math.cos(a) * out, b: Math.sin(a) * out, c: rnd(10) - 5, left: 0.3 + rnd(0.5), tint });
  }
}
function play(dt) {
  time += dt; safe -= dt; next -= dt;
  if (next <= 0) next = launch();
  for (const b of blocks) {
    b.y += b.v * dt;
    if (b.y > 19.5) { b.gone = true; continue; }
    if (b.done || b.y + b.h < 0) continue;
    const fist = hands.find(h => h.swing > FAST && meets(h, b));
    if (fist && b.red) { // the hand bounces off
      if (!fist.dull) { burst(fist.at, DULL, 8); if (time - warned > 8) { warned = time; tellPlayer('Red ones do not break'); } }
      fist.dull = 0.4;
    } else if (fist) { b.gone = true; punched++; burst(fist.at, SPARK, 18); tellPlayer('Punch! ' + points() + ' points'); continue; }
    if (!touches(b)) continue;
    b.done = true; // what falls through you after a hit does not hurt any more, also later
    if (safe > 0) continue;
    b.gone = true; lives--; safe = SAFE;
    burst([spotOf(now.x), 9, spotOf(now.z)], RED, 24);
    tellPlayer('Hit. ' + (lives === 1 ? '1 life' : lives + ' lives') + ' left');
    if (!lives) return phase === 'demo' ? begin('demo') : finish();
  }
  blocks = blocks.filter(b => !b.gone);
}
function touches(b) { // the body, not the arms
  for (let y = Math.max(0, Math.ceil(b.y)); y <= Math.min(19, b.y + b.h - 1); y++) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) if (solid[x + y * 20 + z * 400]) return true;
  return false;
}
function meets(h, b) { // the way of the hand since the last picture, so that nothing is too quick. How far it is to the front or back is the least the camera knows, so that counts loosely
  for (let k = 0; k <= 4; k++) {
    const [x, y, z] = [['x', 'w'], ['y', 'h'], ['z', 'd']].map(([at, size], i) => { const v = h.before[i] + (h.at[i] - h.before[i]) * k / 4; return v - clamp(v, b[at] - 0.5, b[at] + b[size] - 0.5); });
    if (Math.hypot(x, y, Math.max(0, Math.abs(z) - 2)) < FIST + 0.3) return true;
  }
  return false;
}
const under = b => [[now.x, b.x, b.w], [now.z, b.z, b.d]].every(([v, at, size]) => Math.abs(spotOf(v) - at - size / 2 + 0.5) < size / 2 + WIDE); // whether it comes down on the player

// the figure
function follow(dt) {
  const k = 1 - Math.exp(-dt / glide), was = now.joints.slice();
  goal.joints.forEach((v, i) => { now.joints[i] += (v - now.joints[i]) * k; });
  now.x += (goal.x - now.x) * k;
  if (phase !== 'play') middle += (goal.away - middle) * (1 - Math.exp(-dt / 0.4)); // the place where somebody begins is the middle
  const off = options.flat ? 0 : goal.away - middle, half = DEEP / 2; // near the camera is in front, like in a mirror
  if (Math.abs(off) > half + SLACK) middle += off - Math.sign(off) * (half + SLACK); // who goes further takes the middle along
  if (dt) now.z += clamp((clamp(now.z * DEEP, off - SLACK, off + SLACK) - now.z * DEEP) / DEEP, -k, k);
  now.z = clamp(now.z, -0.5, 0.5);
  shape(dt, was);
}
function shape(dt, was) { // the figure in LEDs
  spot = person.stand(now.joints, SCALE, spotOf(now.x), spotOf(now.z));
  level.fill(0); solid.fill(0);
  person.fill(spot, SCALE, (x, y, z, l, what) => {
    const i = x + y * 20 + z * 400;
    if (l > level[i]) { level[i] = l; part[i] = what; }
    if (l > 0.5 && what !== 'arm' && what !== 'hand') solid[i] = 1;
  });
  for (const h of hands) {
    const i = AT['hand' + h.side] * 3, e = AT['elbow' + h.side] * 3, long = Math.hypot(...[0, 1, 2].map(n => spot[i + n] - spot[e + n])) || 1, pace = Math.hypot(...[0, 1, 2].map(n => now.joints[i + n] - was[i + n])) / Math.max(dt, 0.001); // against the chest, so that a step is no punch
    h.swing = Math.max(dt ? pace : 0, h.swing * Math.exp(-dt / 0.08)); // a punch counts a moment longer than it lasts
    h.at = [0, 1, 2].map(n => spot[i + n] + (spot[i + n] - spot[e + n]) / long * REACH * SCALE); h.before ??= h.at;
    h.dull = Math.max(0, h.dull - dt);
  }
}
const raised = () => SIDES.every(s => now.joints[AT['hand' + s] * 3 + 1] < now.joints[AT.head * 3 + 1] - 0.05);
function act(dt) { // the demo: goes to the nearest place where nothing red comes down, and hits the yellow ones
  const near = blocks.filter(b => !b.done), free = ways(near, 0), was = now.joints.slice(), here = [now.x, now.z].map(v => (v + 0.5) * WAY * 2);
  const ok = (x, z) => free[Math.round(z)] >> Math.round(x) & 1, calm = (x, z) => near.every(b => !b.red || [[x, b.x, b.w], [z, b.z, b.d]].some(([v, at, size]) => Math.abs(LEFT + v / 2 - at - size / 2 + 0.5) >= size / 2 + WIDE));
  let to = here, best = Infinity;
  for (let z = 0; z < SPOTS; z += 2) for (let x = 0; x < SPOTS; x += 2) {
    const far = Math.abs(x - here[0]) + Math.abs(z - here[1]) + Math.hypot(x - WAY, z - WAY) * 0.4 + (calm(x, z) ? 0 : 40);
    if (far < best && ok(x, z)) { best = far; to = [x, z]; }
  }
  const pace = 10 * dt, step = to.map((v, i) => clamp(v - here[i], -pace, pace)), go = [[step[0], step[1]], [step[0], 0], [0, step[1]]].find(([x, z]) => ok(here[0] + x, here[1] + z)) ?? (ok(...here) ? [0, 0] : step);
  now.x = clamp(now.x + go[0] / WAY / 2, -0.5, 0.5); now.z = clamp(now.z + go[1] / WAY / 2, -0.5, 0.5);
  acting.walk += Math.hypot(...go) * 0.5;
  const limbs = {}, leg = Math.sin(acting.walk * 1.5) * 0.35;
  for (const s of SIDES) {
    const side = s === 'L' ? -1 : 1, from = spot.subarray(AT['shoulder' + s] * 3, AT['shoulder' + s] * 3 + 3), way = o => ['x', 'y', 'z'].map((k, i) => clamp(from[i], o[k], o[k] + o['whd'[i]] - 1) - from[i]);
    const b = blocks.find(o => !o.red && !o.done && Math.hypot(...way(o)) < 5.5 && (way(o)[0] * side > -1 || !way(o)[0])), aim = b ? way(b) : [side * (0.35 + 0.1 * Math.sin(acting.walk)), 1, -0.2], long = Math.hypot(...aim) || 1;
    aim.forEach((v, i) => { acting[s][i] += clamp(v / long - acting[s][i], -8 * dt, 8 * dt); });
    limbs['elbow' + s] = acting[s];
    limbs['shoulder' + s] = [side, 0, 0]; limbs['hip' + s] = [side, 0, 0];
    limbs['knee' + s] = [side * 0.12, 1, -Math.max(0, leg * side)]; limbs['foot' + s] = [0, 1, Math.max(0, leg * side)];
  }
  now.joints = person.build(limbs);
  shape(dt, was);
}

// picture
function put(x, y, z, c, l) {
  if (x < 0 || y < 0 || z < 0 || x > 19 || y > 19 || z > 19) return;
  const o = (x + y * 20 + z * 400) * 3;
  for (let k = 0; k < 3; k++) light[o + k] = Math.max(light[o + k], c[k] * l);
}
function sign(rows, x, y, c, l) { // a small picture on the front
  rows.forEach((row, j) => [...row].forEach((on, i) => { if (on === '1') for (const z of [0, 1]) put(x + i, y + j, z, c, l); }));
}
function draw(dt, t) {
  light.fill(0);
  for (const b of [...blocks].sort((a, b) => a.red - b.red)) { // the red ones last
    const near = clamp((b.y + b.h + LEAD * b.v) / (9 + LEAD * b.v)), dim = b.done ? 0.25 : 1, tint = b.red ? RED : YELLOW;
    for (let x = b.x; x < b.x + b.w; x++) for (let z = b.z; z < b.z + b.d; z++) {
      const side = x === b.x || x === b.x + b.w - 1, end = z === b.z || z === b.z + b.d - 1;
      const mark = (side || end ? 0.55 + 0.45 * near : 0.6 * near) * dim, o = (x + 380 + z * 400) * 3; // on the floor. It fills up until the block is there
      if (b.red && mark > 0.3) light.fill(0, o, o + 3); // where a yellow one comes down too, one still sees the red
      put(x, 19, z, tint, mark);
      for (let y = Math.max(0, Math.floor(b.y)); y <= Math.min(19, Math.ceil(b.y + b.h - 1)); y++) {
        const cover = Math.min(1, y - b.y + 1, b.y + b.h - y), flat = y - b.y < 1 || b.y + b.h - y < 2, edges = side + end + flat;
        put(x, y, z, tint, cover * dim * (edges > 1 ? 1 : !edges ? 0 : b.red ? 0.3 : 0.75)); // a red one is a frame, a yellow one is full
      }
    }
  }
  if (phase !== 'over') { // the ring around the feet: thin as long as nothing comes down there, then white
    const [x, z] = [now.x, now.z].map(v => Math.round(spotOf(v))), hot = blocks.some(b => !b.done && under(b));
    for (let i = -2; i <= 2; i++) for (const s of [-2, 2]) for (const [a, c] of [[x + i, z + s], [x + s, z + i]]) put(a, 19, c, hot ? [1, 1, 1] : LIFE, hot ? 1 : 0.4);
  }
  const shine = gone ? 0.35 : safe > 0 ? 0.78 + 0.22 * Math.cos(safe * 4 * Math.PI) : 1; // pulses twice per second as long as nothing can hit it
  if (phase !== 'over') for (let i = 0; i < 8000; i++) if (level[i] > 0.05) {
    for (let k = 0; k < 3; k++) light[i * 3 + k] = Math.max(light[i * 3 + k] * (1 - level[i]), TINT[part[i]][k] * shine * level[i]);
  }
  if (phase !== 'over') for (const { at: [x, y, z], swing, dull } of hands) for (let i = 0; i < 125; i++) { // the hands: green blobs, whiter while they are quick enough to break something, grey after a red block
    const a = Math.round(x) + i % 5 - 2, b = Math.round(y) + Math.floor(i / 5) % 5 - 2, c = Math.round(z) + Math.floor(i / 25) - 2, l = clamp(FIST + 0.5 - dist(a, b, c, x, y, z));
    if (l) put(a, b, c, dull ? DULL : swing > FAST ? [0.7, 1, 0.8] : HAND, l * (gone ? 0.35 : 1));
  }
  for (const s of sparks) {
    s.left -= dt; s.x += s.a * dt; s.y += s.b * dt; s.z += s.c * dt;
    put(Math.round(s.x), Math.round(s.y), Math.round(s.z), s.tint, clamp(s.left * 3));
  }
  sparks = sparks.filter(s => s.left > 0);
  if (phase !== 'over') for (let i = 0; i < LIVES; i++) sign(HEART, 2 + i * 6, 0, LIFE, i < lives ? 1 : 0.1);
  if (!goal || (phase !== 'wait' && phase !== 'over')) return;
  for (const x of [0, 15]) sign(ARROW, x, phase === 'wait' ? 14 - Math.floor(t * 5 % 9) : 17, HAND, 1); // two arrows that climb: hands up
  for (let i = 0; i < 4; i++) if (up > i / 4 || !i && up) for (const x of [9 - i, 10 + i]) sign(['1'], x, 18, HAND, 1); // and how long still
}

function frame(t, dt) {
  since += dt;
  if (gone) gone += dt;
  if (phase === 'demo') { act(dt); play(dt); } else if (goal) follow(dt);
  if (phase === 'play' && !gone) play(dt);
  if (phase === 'play' && !gone && told !== points()) score(told = points());
  if (phase === 'wait' || (phase === 'over' && since > 1.5)) {
    up = goal && !gone && raised() ? up + dt : 0;
    if (up > 1) begin('play');
  }
  if (phase === 'play' && gone > 15) finish();
  if ((phase === 'wait' && gone > 20) || (phase === 'over' && since > 30 && (gone || !goal))) { begin('demo'); goal = null; say('Press Start and step back until the camera sees you.'); }
  for (const h of hands) h.before = h.at;
  draw(dt, t);
  if (phase !== 'over' || since < 1.2) return;
  for (const [x, y] of digits(points())) for (let z = 0; z < 3; z++) put(x, y - 1, 7 + z, LIFE, z ? 0.6 - z * 0.15 : 1); // the points, until the next game
}
function voxel(x, y, z) {
  const o = (x + y * 20 + z * 400) * 3;
  return [light[o], light[o + 1], light[o + 2]];
}
begin('demo');
shape(0, now.joints);
for (let i = 0; i < 70; i++) frame(0, 1 / 30); // something is going on already
say('Press Start and step back until the camera sees you.');`;
