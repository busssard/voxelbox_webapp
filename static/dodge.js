// The code of the game Block dodge, a preset in patterns.js. It runs in engine.js like every other pattern and can be changed in the page. The camera sends it the body of the visitor.
export const DODGE = `// Block dodge: your body is in the box. Step aside when a red block falls, or punch it with your green hands. Three hits and it is over.
// A second is 1 point, a punched block is 5. The red line on the floor shows where the next block comes down.
// A hand has to move to break a block: holding it above the head does not help. Arms and hands cannot be hit.
// Hold both hands above your head to begin, or press Start or Space. Without a camera it plays by itself.
// tests/pose.mjs plays it and checks that nobody is ever caught without a way out.
const LIVES = 3, SAFE = 2, PUNCH = 5, MOST = 9999; // hits, seconds without another one, points for a block, points that fit into the box
const SCALE = 6, WAY = 14, LEFT = 2.5, FIST = 1.5; // the figure: LEDs per metre, how far it can move to the side, and from where. How large a hand is
const NEAR = 4, FAR = 15; // blocks reach from this layer to that one, deeper than any arm, so front and back do not matter
const REACT = 0.6, MOVE = 6; // what a player needs: seconds from the line on the floor to the first step, with the delay of the camera, and LEDs per second
const FAST = 1; // metres per second: a hand that is slower does not break anything
const BLOCK = [1, 0.02, 0], HAND = [0.25, 1, 0.3], LIFE = [0.6, 0.85, 1], SPARK = [1, 0.75, 0.2]; // the check in tests/pose.mjs: colour blind people can tell them apart
const TINT = { head: [1, 0.85, 0.65], arm: [1, 0.85, 0.65], body: [0.1, 0.5, 1], leg: [0.55, 0.35, 1], hand: HAND };
const HEART = ['11011', '11111', '01110', '00100'], ARROW = ['00100', '01010', '10001'];
const { AT } = person, SIDES = ['L', 'R'];
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const light = new Float32Array(24000), level = new Float32Array(8000), part = new Array(8000), solid = new Uint8Array(400); // solid: where the body is, seen from the front
const hands = SIDES.map(side => ({ side, at: null, before: null, swing: 0 }));
let phase = 'demo', since = 0, blocks = [], sparks = [], lives = LIVES, safe = 0, time = 0, punched = 0, told = 0, next = 0, up = 0; // up: how long both hands have been above the head. phase: demo, wait, play or over
let goal = null, now = { joints: person.build(), x: 0 }, glide = 0.03, gone = 0, spot = [], acting = { L: 0, R: 0, walk: 0 }; // gone: seconds without a body

// blocks
const rnd = n => Math.random() * n, whole = n => Math.floor(rnd(n));
const speed = () => 9.5 - 4.5 * Math.exp(-time / 70), pause = () => 0.7 + 1.1 * Math.exp(-time / 50); // LEDs per second, and seconds from one to the next: quickly harder at first, then slowly
const block = (x, w, h) => ({ x: clamp(Math.round(x), 0, 20 - w), w, h, y: -h - 0.5 * speed(), v: speed() }); // half a second passes until it comes in at the top. The line on the floor is there at once
function idea() { // one or more blocks at a time
  const w = 3 + whole(3), h = 2 + whole(3), at = LEFT + (now.x + 0.5) * WAY, kind = rnd(1), hard = clamp(time / 60);
  if (kind < 0.5) return [block(at - w / 2 + rnd(4) - 2, w, h)]; // where the player stands
  if (kind < 1 - 0.35 * hard) return [block(rnd(20 - w), w, h)];
  const gap = 8 + whole(3), from = whole(21 - gap); // a wall with a gap
  return [[0, from], [from + gap, 20 - from - gap]].filter(([, wide]) => wide > 1).map(([x, wide]) => block(x, wide, 2));
}
// From which places a player still gets past all of these blocks, from REACT seconds on, with half an LED to spare. Backwards in time, in steps of a quarter of an LED.
function ways(list) {
  let free = new Array(WAY * 4 + 1).fill(true);
  for (let n = 130; n >= 0; n--) {
    const t = REACT + n * 0.25 / MOVE;
    const near = list.filter(b => b.y + b.v * t + b.h >= 9 && b.y + b.v * t <= 19); // from the head to the floor
    free = free.map((ok, i) => (ok || free[i - 1] || free[i + 1]) && !near.some(b => Math.abs(LEFT + i / 4 - b.x - b.w / 2 + 0.5) < b.w / 2 + 1.9));
  }
  return free;
}
function launch() {
  const old = blocks.filter(b => !b.done), before = ways(old);
  for (let i = 0; i < 8; i++) {
    const more = idea(), after = ways([...old, ...more]);
    if (before.every((ok, k) => !ok || after[k])) { blocks.push(...more); return pause(); } // whoever was safe still is
  }
  return 0.15; // too full at the moment
}

// the game
const points = () => Math.min(MOST, Math.floor(time) + punched * PUNCH);
const tellPlayer = text => { if (phase !== 'demo') say(text); };
function begin(to) {
  phase = to; since = punched = told = safe = up = 0; time = to === 'demo' ? 30 : 0; lives = LIVES; blocks = []; next = to === 'demo' ? 0 : 1.2;
  if (to === 'play') { score(0); say('Dodge the blocks, or punch them.'); }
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
    if (!goal || phase === 'demo') now = { joints: figure.joints.slice(), x: figure.x };
    if (phase === 'demo') begin('wait');
    else if (phase === 'play' && back) { blocks.forEach(crumble); blocks = []; next = 1.2; say('Go on.'); } // somebody who comes back does not walk into a block
    goal = figure; glide = slow; gone = 0;
    if (back && phase === 'over') hint();
  } else if (phase !== 'demo') {
    if (!gone) gone = 0.6; // so long the camera has waited already
    if (slow === 0) { goal = null; if (phase === 'play') finish(); else if (phase === 'wait') begin('demo'); }
  }
}
function crumble(b) { burst(b.x + b.w / 2 - 0.5, b.y + b.h / 2, BLOCK, 6); }
function burst(x, y, tint, n) { // sparks around one place, never a flash of the whole box
  for (let i = 0; i < n; i++) {
    const a = rnd(6.28), out = 3 + rnd(8);
    sparks.push({ x, y, z: NEAR + rnd(FAR - NEAR), a: Math.cos(a) * out, b: Math.sin(a) * out, left: 0.3 + rnd(0.5), tint });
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
    if (fist) { b.gone = true; punched++; burst(fist.at[0], fist.at[1], SPARK, 18); tellPlayer('Punch! ' + points() + ' points'); continue; }
    if (!touches(b)) continue;
    b.done = true; // what falls through you after a hit does not hurt any more, also later
    if (safe > 0) continue;
    b.gone = true; lives--; safe = SAFE;
    burst(b.x + b.w / 2 - 0.5, b.y + b.h, BLOCK, 24);
    tellPlayer('Hit. ' + (lives === 1 ? '1 life' : lives + ' lives') + ' left');
    if (!lives) return phase === 'demo' ? begin('demo') : finish();
  }
  blocks = blocks.filter(b => !b.gone);
}
function touches(b) { // the body, not the arms
  for (let y = Math.max(0, Math.ceil(b.y)); y <= Math.min(19, b.y + b.h - 1); y++) for (let x = b.x; x < b.x + b.w; x++) if (solid[x + y * 20]) return true;
  return false;
}
function meets(h, b) { // the way of the hand since the last picture, so that nothing is too quick
  for (let k = 0; k <= 4; k++) {
    const [x, y] = [0, 1].map(i => h.before[i] + (h.at[i] - h.before[i]) * k / 4);
    if (Math.hypot(x - clamp(x, b.x - 0.5, b.x + b.w - 0.5), y - clamp(y, b.y - 0.5, b.y + b.h - 0.5)) < FIST + 0.2) return true;
  }
  return false;
}

// the figure
function follow(dt) {
  const k = 1 - Math.exp(-dt / glide), was = now.joints.slice();
  goal.joints.forEach((v, i) => { now.joints[i] += (v - now.joints[i]) * k; });
  now.x += (goal.x - now.x) * k;
  shape(dt, was);
}
function shape(dt, was) { // the figure in LEDs
  spot = person.stand(now.joints, SCALE, LEFT + (now.x + 0.5) * WAY);
  level.fill(0); solid.fill(0);
  person.fill(spot, SCALE, (x, y, z, l, what) => {
    const i = x + y * 20 + z * 400;
    if (l > level[i]) { level[i] = l; part[i] = what; }
    if (l > 0.5 && what !== 'arm' && what !== 'hand') solid[x + y * 20] = 1;
  });
  for (const h of hands) {
    const i = AT['hand' + h.side] * 3, pace = Math.hypot(...[0, 1, 2].map(n => now.joints[i + n] - was[i + n])) / Math.max(dt, 0.001); // against the chest, so that a step is no punch
    h.swing = Math.max(dt ? pace : 0, h.swing * Math.exp(-dt / 0.08)); // a punch counts a moment longer than it lasts
    h.at = [...spot.subarray(i, i + 3)]; h.before ??= h.at;
  }
}
const raised = () => SIDES.every(s => now.joints[AT['hand' + s] * 3 + 1] < now.joints[AT.head * 3 + 1] - 0.05);
function act(dt) { // the demo: goes to the nearest place that stays free, and hits what falls beside it
  const free = ways(blocks.filter(b => !b.done)), here = (now.x + 0.5) * WAY * 4, was = now.joints.slice();
  let to = here, best = 99;
  free.forEach((ok, i) => { const far = Math.abs(i - here) + Math.abs(i - WAY * 2) * 0.4 + (free[i - 2] && free[i + 2] ? 0 : 4); if (ok && far < best) { best = far; to = i; } });
  const step = clamp(to - here, -4 * MOVE * dt, 4 * MOVE * dt), limbs = {};
  now.x = clamp(now.x + step / WAY / 4, -0.5, 0.5);
  acting.walk += Math.abs(step) * 0.25;
  for (const s of SIDES) {
    const side = s === 'L' ? -1 : 1, x = spot[AT['shoulder' + s] * 3], y = spot[AT['shoulder' + s] * 3 + 1];
    const b = blocks.find(o => { const dx = (clamp(x, o.x, o.x + o.w - 1) - x) * side; return dx > 1.4 && dx < 5 && o.y + o.h / 2 > y - 4 && o.y < y + 1; });
    const angle = b ? Math.atan2(Math.abs(clamp(x, b.x, b.x + b.w - 1) - x), b.y + b.h / 2 - y) : 0.35 + 0.1 * Math.sin(acting.walk);
    acting[s] += clamp(angle - acting[s], -9 * dt, 9 * dt);
    limbs['elbow' + s] = [side * Math.sin(acting[s]), Math.cos(acting[s]), -0.2];
    limbs['shoulder' + s] = [side, 0, 0]; limbs['hip' + s] = [side, 0, 0];
    const leg = Math.sin(acting.walk * 1.5) * side * 0.35;
    limbs['knee' + s] = [side * 0.12, 1, -Math.max(0, leg)]; limbs['foot' + s] = [0, 1, Math.max(0, leg)];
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
  for (const b of blocks) {
    const near = clamp((b.y + b.h + 5) / 15), dim = b.done ? 0.25 : 1;
    for (let x = b.x; x < b.x + b.w; x++) for (let z = NEAR; z <= FAR; z++) {
      const side = x === b.x || x === b.x + b.w - 1, end = z === NEAR || z === FAR;
      if (side || end) put(x, 19, z, BLOCK, (0.35 + 0.3 * near) * dim); // where it comes down
      for (let y = Math.max(0, Math.floor(b.y)); y <= Math.min(19, Math.ceil(b.y + b.h - 1)); y++) {
        const cover = Math.min(1, y - b.y + 1, b.y + b.h - y), flat = y - b.y < 1 || b.y + b.h - y < 2; // a hollow box, bright in front, behind and at the edges, so that one can look into it
        put(x, y, z, BLOCK, cover * dim * (end || side && flat ? 1 : side || flat ? 0.5 : 0));
      }
    }
  }
  const shine = gone ? 0.35 : safe > 0 ? 0.65 + 0.35 * Math.cos(safe * 4 * Math.PI) : 1; // pulses twice per second as long as nothing can hit it
  if (phase !== 'over') for (let i = 0; i < 8000; i++) if (level[i] > 0.05) {
    for (let k = 0; k < 3; k++) light[i * 3 + k] = Math.max(light[i * 3 + k] * (1 - level[i]), TINT[part[i]][k] * shine * level[i]);
  }
  if (phase !== 'over') for (const { at: [x, y, z], swing } of hands) for (let i = 0; i < 125; i++) { // the hands: green blobs, whiter while they are quick enough to break something
    const a = Math.round(x) + i % 5 - 2, b = Math.round(y) + Math.floor(i / 5) % 5 - 2, c = Math.round(z) + Math.floor(i / 25) - 2, l = clamp(FIST + 0.5 - dist(a, b, c, x, y, z));
    if (l) put(a, b, c, swing > FAST ? [0.7, 1, 0.7] : HAND, l * (gone ? 0.35 : 1));
  }
  for (const s of sparks) {
    s.left -= dt; s.x += s.a * dt; s.y += s.b * dt;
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
