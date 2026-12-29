// Turns the 33 points of a body into an averaged person: everybody gets the same average proportions, only the directions of the limbs are the visitor's.
// Only plain numbers, no camera and no model in here, so that tests/pose.mjs can check it.
// Metres, in the directions of the box: x to the right, y down, z away from the front.
import { N, steady, clamp } from './relief.js';

// The joints. Each one hangs on an earlier one: [which, how far, from these points of the model, to these, the direction if they are not seen]
// Without a direction the joint goes on straight: a hand above the picture is where the raised arm points to.
const JOINTS = [
  ['chest'],
  ['hips', 'chest', 0.48, [11, 12], [23, 24], [0, 1, 0]],
  ['head', 'chest', 0.33, [11, 12], [7, 8], [0, -1, 0]],
  ['shoulderL', 'chest', 0.2, [11, 12], [11], [1, 0, 0]], ['shoulderR', 'chest', 0.2, [11, 12], [12], [-1, 0, 0]],
  ['elbowL', 'shoulderL', 0.28, [11], [13], [0.35, 1, 0]], ['elbowR', 'shoulderR', 0.28, [12], [14], [-0.35, 1, 0]],
  ['handL', 'elbowL', 0.33, [13], [15]], ['handR', 'elbowR', 0.33, [14], [16]],
  ['hipL', 'hips', 0.1, [23, 24], [23], [1, 0, 0]], ['hipR', 'hips', 0.1, [23, 24], [24], [-1, 0, 0]],
  ['kneeL', 'hipL', 0.42, [23], [25], [0.12, 1, 0]], ['kneeR', 'hipR', 0.42, [24], [26], [-0.12, 1, 0]],
  ['footL', 'kneeL', 0.42, [25], [27], [0.02, 1, 0]], ['footR', 'kneeR', 0.42, [26], [28], [-0.02, 1, 0]],
  ['toesL', 'footL', 0.13, [29], [31], [0.2, 0.1, -1]], ['toesR', 'footR', 0.13, [30], [32], [-0.2, 0.1, -1]],
];
export const AT = Object.fromEntries(JOINTS.map(([name], i) => [name, i]));
const BONES = JOINTS.map(([, on, long, from, to, rest]) => ({ on: AT[on], long, from, to, rest }));
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };

// The joints of the averaged person, three numbers each, seen from the chest. directions: one per joint, without one it rests
export function build(directions = {}) {
  const p = new Float32Array(BONES.length * 3), way = [];
  BONES.forEach((b, i) => {
    if (!i) return;
    way[i] = unit(directions[JOINTS[i][0]] ?? b.rest ?? way[b.on]);
    for (let k = 0; k < 3; k++) p[i * 3 + k] = p[b.on * 3 + k] + way[i][k] * b.long;
  });
  return p;
}

// ROOM: so many metres to the side bring the figure from one end of its way to the other. Close to the camera, where the picture shows less than that, a part of the picture does.
// FOCUS: how far a camera seems to be behind its picture, in lengths of the longer side: 0.8 is a view of about 65 degrees.
const ROOM = 1.5, PART = 0.6, FOCUS = 0.8, FIRM = [0, 7, 8, 11, 12, 23, 24, 25, 26, 27, 28]; // FIRM: head, shoulders, hips and legs
export function makePose() {
  const calm = steady(2, 6), quick = steady(4, 12), calmPlace = steady(2, 6), trust = [];
  // points: the 33 of the model in metres. spots: the same in the picture, 0 to 1, with how well each one is seen
  return function place(points, spots, { width, height, mirror, dt = 1 / 30 }) {
    const raw = points.flatMap(q => [mirror ? -q.x : q.x, q.y, q.z]), p = Float32Array.from(calm(raw, dt));
    p.set(quick(raw.slice(13 * 3, 23 * 3), dt), 13 * 3); // the arms and hands
    const mean = list => [0, 1, 2].map(k => list.reduce((s, i) => s + p[i * 3 + k], 0) / list.length);
    const seen = i => { const s = spots[i]; return clamp((s.visibility - 0.3) / 0.3) * (i > 22 && Math.abs(s.y - 0.5) > 0.55 ? 0 : 1); }; // the model guesses legs outside of the picture and is often sure of them
    const directions = {}, way = [];
    BONES.forEach((b, i) => {
      if (!i) return;
      const now = Math.min(...b.from.map(seen), ...b.to.map(seen)), a = mean(b.from), c = mean(b.to), rest = unit(b.rest ? [mirror ? -b.rest[0] : b.rest[0], b.rest[1], b.rest[2]] : way[b.on]);
      trust[i] = trust[i] === undefined ? now : trust[i] + (now - trust[i]) * (1 - Math.exp(-dt / 0.25)); // what gets out of sight moves to its place, it does not jump
      const to = unit(c.map((v, k) => v - a[k]));
      directions[JOINTS[i][0]] = way[i] = unit(to.map((v, k) => v * trust[i] + rest[k] * (1 - trust[i])));
    });
    // Where the visitor stands, in metres from the camera: the hips are where all points fall on their spots in the picture, by least squares. x + X = u (z + Z), the same for y.
    // This also works for people who turn, crouch or stand behind a desk. The arms are left out, they move too much.
    const focus = FOCUS * Math.max(width, height), rows = FIRM.map(i => {
      const { x, y, z } = points[i], u = (spots[i].x - 0.5) * width / focus, v = (spots[i].y - 0.5) * height / focus;
      return [0.01 + seen(i), u, v, u * z - x, v * z - y];
    });
    const all = rows.reduce((s, r) => s + r[0], 0), [, mu, mv, mp, mq] = [0, 1, 2, 3, 4].map(k => rows.reduce((s, r) => s + r[0] * r[k], 0) / all);
    const away = -rows.reduce((s, [g, u, v, p, q]) => s + g * ((u - mu) * (p - mp) + (v - mv) * (q - mq)), 0) / Math.max(1e-6, rows.reduce((s, [g, u, v]) => s + g * ((u - mu) ** 2 + (v - mv) ** 2), 0));
    const off = mp + mu * away + (points[11].x + points[12].x) / 2, [x, far] = calmPlace([mirror ? -off : off, away], dt);
    return { joints: build(directions), x: clamp(x / Math.min(ROOM, PART * far * width / focus), -0.5, 0.5), away: far }; // x: of the chest, from -0.5 at the left end to 0.5 at the right
  };
}

// The shape around the joints: from, to, how thick in metres, what it is, and how thick at least in LEDs. A little stout, or it would be too thin for 20 LEDs
const both = (a, b, ...more) => ['L', 'R'].map(s => [a + s, b + s, ...more]);
const SHAPE = [
  ['chest', 'head', 0.08, 'head', 0.7], ['head', 'head', 0.2, 'head', 1.6],
  ...both('shoulder', 'hip', 0.11, 'body', 0.7), ['chest', 'hips', 0.13, 'body', 0.7], ['shoulderL', 'shoulderR', 0.1, 'body', 0.7],
  ...both('hip', 'knee', 0.12, 'leg', 0.7), ...both('knee', 'foot', 0.11, 'leg', 0.7), ...both('foot', 'toes', 0.1, 'leg', 0.7),
  ...both('shoulder', 'elbow', 0.08, 'arm', 0.7), ...both('elbow', 'hand', 0.075, 'arm', 0.7), ...both('hand', 'hand', 0.12, 'hand', 1.1),
].map(([a, b, ...more]) => [AT[a], AT[b], ...more]);

// Puts the person into the box, on its floor: gives back the joints in LEDs. scale: LEDs per metre, x: column of the chest, z: layer of the body
export function stand(joints, scale, x, z = (N - 1) / 2) {
  const p = new Float32Array(joints.length), low = Math.max(...['kneeL', 'kneeR', 'footL', 'footR', 'toesL', 'toesR'].map(n => joints[AT[n] * 3 + 1])) + 0.1, deep = joints[AT.hips * 3 + 2] / 2;
  for (let i = 0; i < p.length; i += 3) { p[i] = x + joints[i] * scale; p[i + 1] = N - 0.5 + (joints[i + 1] - low) * scale; p[i + 2] = z + (joints[i + 2] - deep) * scale; }
  return p;
}
// Calls put(x, y, z, level, part) for every LED of the person, some of them more than once. p: from stand()
export function fill(p, scale, put) {
  for (const [a, b, thick, part, least] of SHAPE) {
    const A = p.subarray(a * 3, a * 3 + 3), d = [0, 1, 2].map(k => p[b * 3 + k] - A[k]), long = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], most = Math.max(least, thick * scale) + 0.5;
    const [from, to] = [0, 1].map(end => [0, 1, 2].map(k => (end ? Math.min(N - 1, Math.floor(Math.max(A[k], A[k] + d[k]) + most)) : Math.max(0, Math.ceil(Math.min(A[k], A[k] + d[k]) - most)))));
    for (let z = from[2]; z <= to[2]; z++) for (let y = from[1]; y <= to[1]; y++) for (let x = from[0]; x <= to[0]; x++) {
      const t = long ? clamp(((x - A[0]) * d[0] + (y - A[1]) * d[1] + (z - A[2]) * d[2]) / long) : 0;
      const level = most - Math.hypot(x - A[0] - d[0] * t, y - A[1] - d[1] * t, z - A[2] - d[2] * t);
      if (level > 0.05) put(x, y, z, Math.min(1, level), part);
    }
  }
}

// Shows the newest body in the box and glides between two of them. Same interface as a 3D model.
const SCALE = 9.2, ASIDE = 7; // LEDs per metre: with raised hands the person just fits. How many LEDs it moves to the side
const COLOURS = { head: [1, 0.78, 0.5], arm: [1, 0.78, 0.5], hand: [1, 0.9, 0.7], body: [0.08, 0.5, 1], leg: [0.55, 0.28, 1] };
export function makeFigure() {
  let goal = null, now = null, glide = 0.03, gone = true, bright = 0;
  const level = new Float32Array(N ** 3), kind = new Array(N ** 3);
  return {
    body: true,
    take(figure, seconds) { gone = !figure; if (figure) { goal = figure; glide = seconds; } }, // nothing: fades out
    draw({ size = 1, turn = 0, tilt = 0 }, dt, paint) {
      if (!goal) return;
      if (bright < 0.05) now = { joints: goal.joints.slice(), x: goal.x };
      const k = 1 - Math.exp(-dt / glide), scale = SCALE * size;
      bright = gone ? bright * Math.exp(-dt / 0.5) : bright + (1 - bright) * k;
      if (gone && bright < 0.04) return;
      goal.joints.forEach((v, i) => { now.joints[i] += (v - now.joints[i]) * k; });
      now.x += (goal.x - now.x) * k;
      const mid = (N - 1) / 2, p = stand(now.joints, scale, mid + now.x * ASIDE), [ct, st, cl, sl] = [turn, tilt].flatMap(d => [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)]);
      for (let i = 0; i < p.length; i += 3) { // the same turns as in relief.js
        const [u, v, w] = [p[i] - mid, p[i + 1] - mid, p[i + 2] - mid], a = u * cl - v * sl;
        p[i] = a * ct - w * st + mid; p[i + 1] = u * sl + v * cl + mid; p[i + 2] = a * st + w * ct + mid;
      }
      level.fill(0);
      fill(p, scale, (x, y, z, l, part) => { const i = x + (y + z * N) * N; if (l > level[i]) { level[i] = l; kind[i] = part; } });
      for (let i = 0; i < level.length; i++) if (level[i]) paint(i, level[i] * bright, Math.floor(i / N) % N, ...COLOURS[kind[i]]);
    },
  };
}
