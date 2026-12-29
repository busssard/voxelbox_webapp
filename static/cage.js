// The code of the preset Tiger and lion in patterns.js. It runs in engine.js like every other pattern and can be changed in the page.
export const CAGE = `// A tiger or a lion in its cage: it lies down, walks in circles or back and forth, gnaws on its bone and drinks from the pool in the corner.
// Tap on a place and it comes, tap on the bone or the water and it eats or drinks. The bone can be moved.
// There are no finished pictures of the cat, only a skeleton. Paws that stand stay where they are, everything else follows from that:
// the body runs along a path on the ground, the legs bend so that they reach the paws, and heights and angles swing softly to where they should be.
const GROUND = 18.5, TURN = 2 * Math.PI, MIDDLE = 9.5; // y of the ground, y runs from top to bottom. h is the height above it
const BODY = 6.2, LEG = 3, NECK = 2.1, FACE = 2.1, TAIL = 1.05; // lengths of the bones in LEDs: shoulders to hips, the two halves of a leg, neck, middle of the head to the nose, and each of the six bones of the tail
const HIGH = 5.4, LOW = 1.9; // the shoulders and hips when it stands and when it lies
const PACE = 3.3, STRIDE = 4.8, AIR = 0.32, BEND = 3; // LEDs per second, LEDs from one step of a paw to its next one, the share of this time it is in the air, and the tightest curve
const ORDER = [0.25, 0.75, 0, 0.5]; // when each paw steps: front left, front right, back left, back right. So a cat walks: back left, front left, back right, front right
const POOL = [19, 19, 5.2], CIRCLE = 5.9, LANES = [[13.3, 6.4, 0], [5.7, 12.4, Math.PI]]; // the corner of the water and how far it reaches, the big circle, and the two ends of back and forth
const STAYS = { rest: [16, 28], circle: [14, 24], pace: [0.4, 1.6], eat: [14, 22], drink: [6, 9], come: [4, 7] }; // seconds
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a), pick = list => list[Math.floor(Math.random() * list.length)];
const full = v => ((v % TURN) + TURN) % TURN, turnTo = v => full(v + Math.PI) - Math.PI; // an angle from 0 to a full turn, and one from half a turn left to half a turn right
const around = n => Array.from({ length: n }, (_, i) => i * TURN / n);

const light = new Float32Array(24000), rings = []; // rings: on the water, { x, z, age }
const bone = { x: 3.7, z: 3.7, a: -Math.PI / 4, shake: 0, up: 0 };
const mark = { x: MIDDLE, z: MIDDLE, left: 0, shine: 0, keys: new Set() }; // the light on the ground for the keys
let clock = 0, act = '', stage = '', since = 0, until = 0, asked = null, wish = 'self', rounds = 0; // act: what it does. stage: 'go' on the way there, 'do' while it does it
let grab = null, gaze = 0, glance = 0, sleepy = false, dressed = false;

// A soft spring: to(goal) moves on without a jump, also if the goal changes on the way
class Soft {
  constructor(v, stiff) { this.v = v; this.speed = 0; this.stiff = stiff; }
  to(goal, dt) { this.speed += ((goal - this.v) * this.stiff - this.speed * 2 * Math.sqrt(this.stiff)) * dt; return this.v += this.speed * dt; }
}
const pose = { front: new Soft(HIGH, 16), back: new Soft(HIGH, 16), elbow: new Soft(0, 9), neck: new Soft(0.4, 16), face: new Soft(0, 20), side: new Soft(0, 9), tail: new Soft(-0.9, 8), curl: new Soft(0.4, 8), swing: new Soft(0.2, 4), aside: new Soft(0, 7), lion: new Soft(0, 9) };

// The way: points on the ground, 0.1 LEDs apart, behind the cat and in front of it. The shoulders are at the length run, the hips follow behind on the same line
const STEP = 0.1;
let way = [], run = 14, pace = 0, step = 0, started = 14, retreat = 0; // step: grows by one with every full round of the four paws. retreat: LEDs it still walks backwards
for (let i = -140; i <= 0; i++) { const a = i * STEP / CIRCLE - Math.PI / 2; way.push([MIDDLE + Math.cos(a) * CIRCLE, MIDDLE + Math.sin(a) * CIRCLE, a + Math.PI / 2]); } // at first it stands on the big circle, in front
const end = () => (way.length - 1) * STEP;
function on(s) { // the place on the way at a length: x, z, direction
  const i = clamp(Math.floor(s / STEP), 0, way.length - 2), k = clamp(s / STEP - i), a = way[i], b = way[i + 1];
  return [mix(a[0], b[0], k), mix(a[1], b[1], k), a[2] + turnTo(b[2] - a[2]) * k];
}
const beside = ([x, z, a], far, side = 0) => [x + Math.cos(a) * far - Math.sin(a) * side, z + Math.sin(a) * far + Math.cos(a) * side]; // so far ahead of a place and to its right
function fits(p, turn = 0) { // does the cat fit in there: the nose, which looks into a curve, and both sides of the shoulders
  const nose = beside(p, 4.3, turn * 1.5), [a, b] = [beside(p, 0, 1.9), beside(p, 0, -1.9)];
  return Math.min(...nose) > 0.3 && Math.max(...nose) < 18.7 && Math.min(...a, ...b) > 0 && Math.max(...a, ...b) < 19;
}
function walkOn(list, from, turn, long) { // adds a curve to the right, 1, to the left, -1, or a straight line, 0
  let p = list.at(-1) ?? from;
  const n = Math.round(long / STEP), part = long / (n || 1), bend = turn * part / BEND;
  for (let i = 0; i < n; i++) { const a = p[2] + bend / 2; list.push(p = [p[0] + Math.cos(a) * part, p[1] + Math.sin(a) * part, p[2] + bend, turn]); }
}
function routes(from, to) { // the ways of a curve, a line and another curve between two places. Without looking at the walls
  const found = [];
  for (const first of [1, -1]) for (const last of [1, -1]) {
    const a = beside(from, 0, first * BEND), b = beside(to, 0, last * BEND), dx = b[0] - a[0], dz = b[1] - a[1], far = Math.hypot(dx, dz);
    if (first !== last && far < 2 * BEND) continue;
    const line = first === last ? far : Math.sqrt(far * far - 4 * BEND * BEND), course = Math.atan2(dz, dx) + (first === last ? 0 : Math.atan2(2 * first * BEND, line));
    const [one, two] = [full(first * (course - from[2])), full(last * (to[2] - course))].map(v => (v > TURN - 0.02 ? 0 : v * BEND));
    found.push({ long: one + line + two + (to[3] ?? 0), parts: [[first, one], [0, line], [last, two]] });
  }
  return found;
}
function go(places) { // to the nearest of these places: x, z, direction, and how much worse than the others it is. If no way leads there, it walks backwards a little and tries again
  const here = on(run);
  for (const { parts } of places.filter(p => fits(p)).flatMap(to => routes(here, to)).sort((a, b) => a.long - b.long)) {
    const list = [];
    for (const [turn, long] of parts) walkOn(list, here, turn, long);
    if (list.every((p, i) => i % 3 || fits(p, p[3]))) { follow(list); return; }
  }
  halt();
  retreat = 1.2;
}
function follow(list) { // leaves the old way where the cat is now
  const i = Math.max(2, Math.round(run / STEP)), here = on(run);
  if (pace < 0.05) started = i * STEP;
  way.length = i;
  way.push(here, ...list);
  run = i * STEP;
  if (i > 400) { way.splice(0, 200); run -= 20; started -= 20; }
}
function halt() { way.length = Math.min(way.length, Math.ceil((run + Math.max(0.2, pace * pace / 7 + 0.8 * Math.min(1, pace))) / STEP) + 1); } // stops on the way it has, with the next steps

// The paws. On the ground they stay, in the air they go to their next place
const paws = [0, 1, 2, 3].map(i => ({ front: i < 2, side: i % 2 ? 1 : -1, at: [0, 0, 0], air: false, part: 0, round: 0 }));
const hips = () => Math.sqrt(BODY * BODY - (pose.front.v - pose.back.v) ** 2); // how far behind the shoulders, less if one end is higher
function place(paw, s) { // where a paw belongs if its joint is at this length: below it, and when the cat lies the front paws are stretched and the back ones folded
  const down = clamp((HIGH - (paw.front ? pose.front.v : pose.back.v)) / (HIGH - LOW)), far = !paw.front ? 1 : act === 'drink' ? 0.9 : act === 'eat' ? 3 : 2.6;
  return beside(on(s), far * down, paw.side * (paw.front ? 1.15 - 0.1 * down : 1.25 + 0.5 * down));
}
const joint = paw => (paw.front ? run : run - hips()), misfit = paw => { const [x, z] = place(paw, joint(paw)); return Math.hypot(x - paw.at[0], z - paw.at[2]); };
for (const paw of paws) { const [x, z] = place(paw, joint(paw)); paw.at = [x, 0, z]; }
const soft = v => v * v * (3 - 2 * v); // starts and ends gently
function walk(dt) {
  const left = end() - run, up = pose.front.v > HIGH - 0.35 && pose.back.v > HIGH - 0.35, steady = paws.every(p => !p.air && misfit(p) < 0.8);
  if (retreat > 0 && up && pace < 0.02) { // backwards, slowly, and the paws come along one after the other
    const far = Math.min(retreat, 1.1 * dt); // LEDs
    retreat -= far; run -= far; way.length = Math.max(3, Math.min(way.length, Math.ceil(run / STEP) + 1));
    if (retreat <= 0) { retreat = 0; asked ??= [act, called, true]; }
  }
  const share = clamp(0.4 + 0.6 * Math.min(run - started + 0.3, left) / STRIDE, 0.4), stride = STRIDE * share; // the first steps and the last ones are short
  const want = left < 0.02 || retreat || !(up && (pace > 0.02 || steady)) ? 0 : Math.min(PACE * share, Math.sqrt(7 * left) + 0.1);
  pace = Math.max(0, pace + clamp(want - pace, -9 * dt, 4 * dt));
  const gone = Math.min(pace * dt, Math.max(0, left)), moves = pace > 0.02 && left > 0.02;
  run += gone; step += gone / stride;
  const lost = moves || paws.some(p => p.air) ? null : paws.map(p => [misfit(p), p]).sort((a, b) => b[0] - a[0])[0]; // it stands: the paw that is farthest from its place takes a step
  paws.forEach((paw, i) => {
    const number = Math.floor(step - ORDER[i]);
    if (!paw.air && (moves ? number > paw.round : lost?.[1] === paw && lost[0] > 0.45)) Object.assign(paw, { air: true, part: 0 });
    paw.round = number;
    if (!paw.air) return;
    const next = Math.min(1, paw.part + Math.max(moves ? gone / stride / AIR : 0, dt / (moves ? 0.9 : 0.4)));
    const goal = place(paw, moves ? Math.min(paw.front ? end() : end() - hips(), joint(paw) + stride * ((1 - paw.part) * AIR + (1 - AIR) / 2)) : joint(paw));
    const k = next === 1 ? 1 : (soft(next) - soft(paw.part)) / (1 - soft(paw.part));
    const dx = (goal[0] - paw.at[0]) * k, dz = (goal[1] - paw.at[2]) * k, fast = Math.hypot(dx, dz) / (13 * dt); // no paw is faster than 13 LEDs per second, rather it takes longer
    paw.at[0] += dx / Math.max(1, fast); paw.at[2] += dz / Math.max(1, fast);
    if (fast > 1) return;
    paw.at[1] = Math.sin(Math.PI * next) * (paw.front ? 1.2 : 0.95) * mix(0.6, 1, share);
    paw.part = next;
    if (next === 1) { paw.air = false; paw.at[1] = 0; }
  });
}

// What it does, one thing after the other
let called = null;
const settled = () => pace < 0.02 && end() - run < 0.02 && !retreat && paws.every(p => !p.air);
function begin(name, spot) {
  act = name; stage = 'go'; called = spot ?? null; retreat = 0;
  if (name === 'circle') go(around(16).flatMap(a => [1, -1].map(w => [MIDDLE + Math.cos(a) * CIRCLE, MIDDLE + Math.sin(a) * CIRCLE, a + w * Math.PI / 2])));
  else if (name === 'pace') { const here = on(run), last = LANES.findIndex(p => Math.hypot(p[0] - here[0], p[1] - here[1]) < 1.5); go(last < 0 ? LANES : [LANES[1 - last]]); }
  else if (name === 'eat') go(around(16).map(a => [...beside([bone.x, bone.z, a], -4.5), a, 6 * Math.abs(Math.cos(a - bone.a))])); // best from the side, so that the paws can hold it
  else if (name === 'drink') go([-0.3, -0.15, 0, 0.15, 0.3].map(a => [...beside([POOL[0] - 2.6, POOL[1] - 2.6, Math.PI / 4 + a], -3.3), Math.PI / 4 + a]));
  else if (name === 'come') go([4.4, 3.4, 5.4, 7].flatMap(far => around(16).map(a => [...beside([...spot, a], -far), a, Math.abs(far - 4.4) * 6])));
  else if (spot) go([spot]); else halt();
}
function live() {
  const does = options.does;
  if (does !== wish) { wish = does; if (does !== 'self') asked = [does]; }
  if (!act && !asked) asked = ['pace'];
  if (asked) { const [name, spot, again] = asked; asked = null; if (name !== act || spot || again) begin(name, spot); }
  if (act === 'circle') { // it goes on along the circle, always a little further than one can see
    if (stage === 'go' && !retreat && end() - run < 6) { stage = 'do'; until = clock + rnd(...STAYS.circle); }
    if (stage === 'do' && !retreat) {
      const p = way.at(-1);
      let a = Math.atan2(p[1] - MIDDLE, p[0] - MIDDLE);
      const w = Math.sign(turnTo(p[2] - a));
      while (end() - run < 9) { a += w * STEP / CIRCLE; way.push([MIDDLE + Math.cos(a) * CIRCLE, MIDDLE + Math.sin(a) * CIRCLE, a + w * Math.PI / 2]); }
    }
  } else if (stage === 'go' && settled()) {
    stage = 'do'; since = clock; until = clock + rnd(...STAYS[act]);
    if (act === 'pace' && rounds < 1) rounds = Math.floor(rnd(4, 8));
  }
  if (stage !== 'do' || clock < until || retreat) return;
  if (act === 'pace' && --rounds > 0) begin('pace');
  else if (does === act) { if (act === 'pace') begin('pace'); else until = clock + 8; } else if (does !== 'self') begin(does);
  else { const next = pick(['rest', 'rest', 'circle', 'pace', 'pace', 'eat', 'eat', 'drink'].filter(name => name !== act)); begin(next, next === 'rest' ? pick([[11.5, 8.5, 0], [7.5, 10.5, Math.PI], [10.5, 11, 0.3], [9, 8, 2.8]]) : null); }
}
function move(dt) { // the goals of all heights and angles, from what it does and where the body is right now
  const busy = stage === 'do' && !retreat, lies = busy && (act === 'rest' || act === 'eat'), walks = pace > 0.4, t = clock - since;
  if (clock > glance) { glance = clock + rnd(1.5, 5); gaze = Math.random() < 0.4 ? 0 : rnd(-0.9, 0.9); }
  const nod = walks ? 0.14 * Math.sin(step * 2 * TURN) : 0;
  pose.front.to((lies ? (pose.back.v < 3 ? LOW : HIGH) : busy && act === 'drink' ? 3.5 : HIGH) + nod, dt); // down: first the back, then the front
  pose.back.to((lies || pose.front.v < 3.2 ? LOW : HIGH) - nod, dt); // up: first the front, then the back
  pose.elbow.to((lies ? pose.back.v < 3 : pose.front.v < 3.2) ? 2.6 : 0, dt); // when it lies down the elbows go around the side and up
  const down = lies && pose.front.v < 2.7;
  sleepy = act === 'rest' && down && t % 26 > 9 && t % 26 < 22;
  let neck = walks ? 0.2 : 0.6, face = walks ? -0.12 : 0, side = walks ? turnTo(on(Math.min(end(), run + 2.6))[2] - on(run)[2]) * 0.8 : gaze, shake = 0;
  if (busy && act === 'come') { side = gaze * 0.3; neck = 0.8; face = 0.15; } // it looks up at whoever called
  if (sleepy) { neck = -0.2; face = -0.1; side = 0.3; }
  if (act === 'eat' && down && Math.hypot(bone.x - mouth[0], bone.z - mouth[1]) < 2.6) { // it gnaws, and now and then it chews with the head up
    if (t % 7 > 5.4) { neck = 0.3; face = -0.1; side = 0.1; } else { neck = -0.1; face = -0.85 + 0.16 * Math.sin(clock * 7.5); side = 0.16 * Math.sin(clock * 1.7); shake = 0.12 * Math.sin(clock * 7.5) * clamp(-pose.face.v * 2 - 0.6); }
  }
  bone.shake += (shake - bone.shake) * Math.min(1, dt * 12);
  if (busy && act === 'drink' && t > 0.3) {
    const laps = pose.neck.v < -0.55;
    neck = -0.95; face = -1 + (laps ? 0.14 * Math.sin(clock * 13) : 0); side = 0;
    if (laps && Math.random() < dt * 2.4) rings.push({ x: mouth[0], z: mouth[1], age: 0 });
  }
  pose.neck.to(neck, dt); pose.face.to(face, dt); pose.side.to(clamp(side, -1.1, 1.1), dt);
  pose.tail.to(down ? -0.35 : walks ? -0.75 : -1, dt); pose.curl.to(down ? 0.06 : 0.42, dt);
  pose.swing.to(sleepy ? 0.04 : down ? 0.16 : walks ? 0.2 : 0.26, dt);
  pose.aside.to((down ? 0.28 : 0) - turnTo(on(run - 1)[2] - on(run - 4)[2]) * 0.12, dt);
  pose.lion.to(options.animal === 'lion' ? 1 : 0, dt);
}

// The skeleton from the way, the paws and the angles. Points are x, h, z
let mouth = [0, 0];
const bones = {}, tail = Array.from({ length: 6 }, () => ({ yaw: new Soft(0, 45), lift: new Soft(0, 45) }));
function build(dt) {
  const back = hips(), reach = 2 * LEG - 0.03, high = [pose.front.v, pose.back.v], long = v => Math.hypot(...v), ends = [on(run), on(run - back)];
  const joints = paws.map(paw => beside(ends[paw.front ? 0 : 1], 0, paw.side * (paw.front ? 0.95 : 1.05)));
  paws.forEach((paw, i) => { // no leg gets longer, so the body gives way
    const flat = Math.hypot(joints[i][0] - paw.at[0], joints[i][1] - paw.at[2]), n = paw.front ? 0 : 1;
    high[n] = Math.min(high[n], Math.sqrt(Math.max(1, reach * reach - flat * flat)) + 0.4 + paw.at[1]);
  });
  bones.spine = [0, 1, 2, 3].map(k => { const [x, z] = on(run - back * k / 3); return [x, mix(high[0], high[1], k / 3) + 0.35 + (k % 3 ? 0.12 : 0), z]; });
  bones.legs = paws.map((paw, i) => {
    const j = [joints[i][0], high[paw.front ? 0 : 1], joints[i][1]], f = [paw.at[0], paw.at[1] + 0.4, paw.at[2]], d = f.map((v, k) => v - j[k]), far = long(d) || 1e-6, a = ends[paw.front ? 0 : 1][2];
    const fall = d[0] * Math.cos(a) + d[2] * Math.sin(a), turn = paw.front ? pose.elbow.v : Math.PI, side = paw.side * Math.sin(turn); // elbows point back, knees point forward.
    let bend = [Math.cos(a) * d[1], -fall, Math.sin(a) * d[1]].map(v => v / (Math.hypot(d[1], fall) || 1) * Math.cos(turn));
    bend = [bend[0] - Math.sin(a) * side, bend[1], bend[2] + Math.cos(a) * side];
    const along = bend.reduce((s, v, k) => s + v * d[k] / far, 0);
    bend = bend.map((v, k) => v - along * d[k] / far);
    const out = Math.sqrt(Math.max(0, LEG * LEG - far * far / 4)) / (long(bend) || 1);
    return [j, j.map((v, k) => v + d[k] / 2 + bend[k] * out), f];
  });
  const [x, z, a] = ends[0], turn = a + pose.side.v * 0.45, look = a + pose.side.v, cn = Math.cos(pose.neck.v), cf = Math.cos(pose.face.v);
  bones.base = [x + Math.cos(a) * 0.9, high[0] + 1, z + Math.sin(a) * 0.9];
  bones.head = [bones.base[0] + Math.cos(turn) * cn * NECK, bones.base[1] + Math.sin(pose.neck.v) * NECK, bones.base[2] + Math.sin(turn) * cn * NECK];
  bones.look = [Math.cos(look) * cf, Math.sin(pose.face.v), Math.sin(look) * cf];
  bones.nose = bones.head.map((v, k) => v + bones.look[k] * FACE);
  bones.course = a;
  mouth = [bones.nose[0], bones.nose[2]];
  bones.tail = [[...beside(ends[1], -1.5)].flatMap((v, i) => (i ? [high[1] + 0.7, v] : [v]))];
  let lift = pose.tail.v, to = ends[1][2] + Math.PI + pose.aside.v;
  tail.forEach((bone, k) => { // each bone goes on from the one before, away from the walls and the ground, and swings there softly
    to += pose.aside.v + pose.swing.v * Math.sin(clock * 1.5 - k * 0.55) * (0.3 + k * 0.14);
    const d = [Math.cos(to) * Math.cos(lift), Math.sin(lift), Math.sin(to) * Math.cos(lift)], q = bones.tail[k].map((v, i) => v + d[i] * TAIL), wall = v => clamp(1.8 - v, 0, 2.5) - clamp(v - 17.2, 0, 2.5);
    d[0] += wall(q[0]) * 0.8; d[1] += clamp(0.9 - q[1], 0, 2) * 1.2; d[2] += wall(q[2]) * 0.8;
    const yaw = bone.yaw.v, goal = [yaw + turnTo(Math.atan2(d[2], d[0]) - yaw), Math.atan2(d[1], Math.hypot(d[0], d[2]))];
    if (!dt) { bone.yaw.v = goal[0]; bone.lift.v = goal[1]; }
    for (let left = dt; left > 0; left -= 1 / 60) { bone.yaw.to(goal[0], Math.min(left, 1 / 60)); bone.lift.to(goal[1], Math.min(left, 1 / 60)); }
    const flat = Math.cos(bone.lift.v) * TAIL, last = bones.tail[k];
    bones.tail.push([last[0] + Math.cos(bone.yaw.v) * flat, last[1] + Math.sin(bone.lift.v) * TAIL, last[2] + Math.sin(bone.yaw.v) * flat]);
    lift += pose.curl.v;
  });
}

function frame(t, dt) {
  if (!dressed) { dressed = true; pose.lion.v = options.animal === 'lion' ? 1 : 0; build(0); }
  for (let n = Math.ceil(dt * 60), i = 0; i < n; i++) { clock += dt / n; live(); walk(dt / n); move(dt / n); }
  hand(dt);
  for (const r of rings) r.age += dt;
  while (rings.length && rings[0].age > 1.6) rings.shift();
  build(dt);
  draw();
}

// What people do
function where(from, to, h = 0) { // the place at this height that a line of sight meets, or comes nearest to
  const k = clamp((GROUND - h - from[1]) / (to[1] - from[1] || 1e-6));
  return [0, 2].map(i => clamp(mix(from[i], to[i], k), 0.5, 18.5));
}
function onBone(from, to) { // does the line of sight pass close to the bone. One looks from the side, so on the ground it ends far behind it
  const way = to.map((v, i) => v - from[i]), long = way.reduce((s, v) => s + v * v, 0) || 1;
  return [-2, 0, 2].some(s => {
    const p = [bone.x + Math.cos(bone.a) * s, GROUND - 0.75, bone.z + Math.sin(bone.a) * s], k = clamp(way.reduce((sum, v, i) => sum + v * (p[i] - from[i]), 0) / long);
    return Math.hypot(...p.map((v, i) => v - from[i] - way[i] * k)) < 1.7;
  });
}
const wet = (x, z) => Math.hypot(POOL[0] - x, POOL[1] - z) < POOL[2] + 0.5, atBone = (x, z) => Math.hypot(bone.x - x, bone.z - z) < 2.6;
function call(x, z) { asked = wet(x, z) ? ['drink'] : atBone(x, z) ? ['eat'] : ['come', [x, z]]; say(''); }
function touch({ from, to, on: down, tap }) {
  if (!down) {
    if (grab?.goal) grab.end = true; else { if (grab?.mine && tap) { asked = ['eat']; say(''); } grab = null; }
    return;
  }
  const fresh = !grab || grab.end, mine = fresh ? onBone(from, to) : grab.mine, [x, z] = where(from, to, mine ? 0.75 : wet(...where(from, to, 0.5)) ? 0.5 : 0);
  if (fresh) {
    grab = { x, z, mine, dx: bone.x - x, dz: bone.z - z };
    if (!mine) call(x, z);
  } else if (!mine) { if (Math.hypot(x - grab.x, z - grab.z) > 2.5) { Object.assign(grab, { x, z }); call(x, z); } } // it follows the finger
  else if (grab.goal || Math.hypot(x - grab.x, z - grab.z) > 1) { const to = [clamp(x + grab.dx, 3.2, 15.8), clamp(z + grab.dz, 3.2, 15.8)]; if (!grab.goal || !wet(...to)) grab.goal = to; }
}
function key(name) { if (name === 'space') { mark.left = 6; call(mark.x, mark.z); } else mark.keys.add(name); }
function release(name) { mark.keys.delete(name); }
function aim({ x, y }) { if (x !== undefined) mark.x = 1 + 17 * x; if (y !== undefined) mark.z = 18 - 17 * y; mark.left = 6; }
function hand(dt) {
  const [x, z] = ['left right', 'down up'].map(pair => { const [a, b] = pair.split(' '); return mark.keys.has(b) - mark.keys.has(a); });
  if (x || z) { mark.x = clamp(mark.x + x * 9 * dt, 1, 18); mark.z = clamp(mark.z + z * 9 * dt, 1, 18); mark.left = 6; }
  mark.left -= dt;
  mark.shine += clamp((mark.left > 0 ? 1 : 0) - mark.shine, -dt * 3, dt * 3);
  bone.up += ((grab?.goal && !grab.end ? 1.5 : 0) - bone.up) * Math.min(1, dt * 8);
  if (!grab?.goal) return;
  const k = 1 - Math.exp(-dt * 10);
  bone.x += (grab.goal[0] - bone.x) * k; bone.z += (grab.goal[1] - bone.z) * k;
  if (grab.end && Math.hypot(grab.goal[0] - bone.x, grab.goal[1] - bone.z) < 0.1) { grab = null; asked = ['eat', true]; } // the cat goes after it
}
say('Tap on a place and the cat comes. Tap on the bone or the water and it eats or drinks.');

// The picture
function put(x, y, z, c, k) { // lays a colour over what is there
  if (k <= 0.02 || x < 0 || y < 0 || z < 0 || x > 19 || y > 19 || z > 19) return;
  const o = (x + y * 20 + z * 400) * 3;
  for (let i = 0; i < 3; i++) light[o + i] += (c[i] - light[o + i]) * Math.min(1, k);
}
function tube(a, b, ra, rb, tint, slim = 1) { // everything around a line between two points. tint is a colour, or tint(along, up, far) gives it: along from 0 to 1, beyond that at the round ends, up from -1 below to 1 above, far from the middle. slim: so many times narrower than high
  const d = b.map((v, i) => v - a[i]), long = d.reduce((s, v) => s + v * v, 0) || 1e-6, most = Math.max(ra, rb) + 0.6, [x0, x1, z0, z1] = [0, 2].flatMap(i => [Math.max(0, Math.ceil(Math.min(a[i], b[i]) - most)), Math.min(19, Math.floor(Math.max(a[i], b[i]) + most))]);
  const y0 = Math.max(0, Math.ceil(GROUND - Math.max(a[1], b[1]) - most)), y1 = Math.min(18, Math.floor(GROUND - Math.min(a[1], b[1]) + most));
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x - a[0], ph = GROUND - y - a[1], pz = z - a[2], t = (px * d[0] + ph * d[1] + pz * d[2]) / long, k = clamp(t), r = mix(ra, rb, k), up = ph - d[1] * k, far = Math.hypot((px - d[0] * k) * slim, up, (pz - d[2] * k) * slim);
    const level = clamp((r - far) * 2 + 0.9);
    if (level > 0) put(x, y, z, typeof tint === 'function' ? tint(t, up / r, far / r) : tint, level);
  }
}
const COAT = [[1, 0.44, 0.02], [0.95, 0.6, 0.16]], BELLY = [[1, 0.9, 0.8], [1, 0.76, 0.42]], DARK = [0.06, 0.01, 0], MANE = [0.5, 0.13, 0.015], EYE = [0.75, 1, 0.2], NOSE = [0.9, 0.2, 0.25]; // tiger, lion
function draw() {
  light.fill(0);
  cage();
  const m = clamp(pose.lion.v), blend = ([a, b]) => a.map((v, i) => mix(v, b[i], m)), coat = blend(COAT), belly = blend(BELLY), stripe = blend([DARK, COAT[1]]), scruff = blend([COAT[0], MANE]); // from one animal to the other it changes its coat
  const breath = 0.12 * Math.sin(clock * (sleepy ? 1.6 : 2.4)), { spine, legs, tail, base, head, look, nose, course } = bones;
  for (let k = 0; k < 6; k++) tube(tail[k], tail[k + 1], 0.62, 0.6, k % 2 ? stripe : coat);
  if (m > 0.05) tube(tail[6], tail[6], 1.1 * m, 1.1 * m, MANE);
  legs.forEach(([a, b, c], i) => {
    tube(a, b, i < 2 ? 0.95 : 1.25, 0.6, t => (Math.abs(t - 0.6) < 0.22 ? stripe : coat));
    tube(b, c, 0.55, 0.5, coat);
    tube(c, [c[0] + Math.cos(course) * 0.4, c[1], c[2] + Math.sin(course) * 0.4], 0.55, 0.55, belly);
  });
  const THICK = [2, 1.8, 1.7, 1.85];
  for (let k = 0; k < 3; k++) tube(spine[k], spine[k + 1], THICK[k] + breath, THICK[k + 1] + breath, (t, up, far) => { // the body: stripes from the back down, and a light belly. Dim inside, or the stripes would drown in the light from behind them
    const along = (k + t) * BODY / 3 + 2.6, l = clamp(far * 1.6, 0.5, 1);
    return (up < -0.6 ? belly : up > -0.4 && Math.abs(along % 2.9 - 1.45) < 0.52 ? stripe : coat).map(v => v * l);
  }, 1.25);
  tube(spine[0], base, 1.75, 1.5, coat);
  if (m > 0.05) { const back = head.map((v, i) => v - look[i] * 0.9); tube(back, [back[0], back[1] - 0.8, back[2]], 2.9 * m, 2.6 * m, (t, up, far) => MANE.map(v => v * mix(1.25, 0.75, far))); }
  tube(base, head, 1.45, 1.5, (t, up) => (m < 0.5 && up > -0.3 && Math.abs(t - 0.2) < 0.25 ? stripe : scruff));
  tube(head, head.map((v, i) => v + look[i] * 0.5), 1.8, 1.65, (t, up, far) => (up > 0.1 && far > 0.55 && Math.abs(t + 1.1) < 0.9 ? stripe : coat)); // a dark band behind the ears
  const flat = Math.hypot(look[0], look[2]) || 1, spot = (a, b, c) => [head[0] + look[0] * a - look[0] * look[1] / flat * b - look[2] / flat * c, head[1] + look[1] * a + flat * b, head[2] + look[2] * a - look[2] * look[1] / flat * b + look[0] / flat * c]; // a place on the head: forward, up, to the side
  tube(spot(1.2, -0.45, 0), spot(1.7, -0.45, 0), 1.05, 0.95, belly);
  const one = ([x, h, z], c) => put(Math.round(x), Math.round(GROUND - h), Math.round(z), c, 1);
  for (const s of [-1, 1]) { tube(spot(-0.2, 1.7, 1.25 * s), spot(-0.2, 2.1, 1.35 * s), 0.6, 0.55, coat); one(spot(1.55, 0.55, 0.85 * s), sleepy ? stripe : EYE); }
  one(nose, NOSE);
}
function cage() { // grass, the pool in the corner, the bone, and the bars
  for (let z = 0; z < 20; z++) for (let x = 0; x < 20; x++) {
    const water = POOL[2] - Math.hypot(POOL[0] - x, POOL[1] - z), green = 0.2 + 0.07 * Math.sin(x * 1.7 + z * 2.3) + 0.05 * Math.sin(x * 0.6 - z * 0.9 + clock * 0.4);
    put(x, 19, z, [green * 0.35, green * 1.25, green * 0.2], 1);
    if (water < 0) continue;
    let l = 0.62 + 0.1 * Math.sin(x * 0.9 + clock * 0.9) * Math.sin(z * 0.8 - clock * 0.7);
    for (const r of rings) l += 0.45 * clamp(1 - Math.abs(Math.hypot(x - r.x, z - r.z) - 0.4 - r.age * 2.6)) * (1 - r.age / 1.6);
    put(x, 18, z, water < 0.9 ? [0.4, 0.42, 0.5] : [l * 0.12, l * 0.55, l], 1); // a rim of stone
  }
  const lift = 0.75 + Math.abs(bone.shake) + bone.up, turn = bone.a + bone.shake, [a, b] = [-1, 1].map(s => [bone.x + Math.cos(turn) * 2 * s, lift, bone.z + Math.sin(turn) * 2 * s]), white = [1, 0.95, 0.82];
  tube(a, b, 0.6, 0.6, white);
  for (const p of [a, b]) for (const s of [-1, 1]) { const q = [p[0] - Math.sin(turn) * 0.8 * s, p[1], p[2] + Math.cos(turn) * 0.8 * s]; tube(q, q, 0.8, 0.8, white); }
  if (options.bars) for (let y = 0; y < 19; y++) for (let i = 0; i < 20; i++) { // thin and dark, so that they do not hide the cat
    const post = i % 19 === 0;
    if (y && !post && i !== 6 && i !== 13) continue;
    const c = y === 0 ? [0.42, 0.44, 0.5] : post ? [0.36, 0.38, 0.44] : [0.2, 0.21, 0.25];
    for (const [x, z] of [[i, 0], [i, 19], [0, i], [19, i]]) if (y < 18 || !wet(x, z)) put(x, y, z, c, 1);
  }
  if (mark.shine > 0) for (let i = 0; i < 9; i++) { const x = Math.round(mark.x) + i % 3 - 1, z = Math.round(mark.z) + Math.floor(i / 3) - 1; put(x, 18, z, [1, 0.95, 0.75], mark.shine * clamp(1.4 - Math.hypot(x - mark.x, z - mark.z))); }
}
function voxel(x, y, z) { const o = (x + y * 20 + z * 400) * 3; return [light[o], light[o + 1], light[o + 2]]; }`;
