// Turns the 478 points of a face and the camera picture into a relief: a colour and a depth for each of the 20 x 20 LEDs of the front.
// Only plain numbers, no camera and no model in here, so that tests/camera.mjs can check it.
// Points are in pixels of the picture: x to the right, y down, z away from the camera. The box has the same directions.
import { N, S, G, steady, polygon, shrink } from './relief.js';

const LED = 0.95; // LEDs per cm, a head with hair is about 21 cm high
const AXIS = 10.5; // how deep the middle of the head sits in the box
const SIDES = [[234, 454], [127, 356], [93, 323]]; // pairs of points left and right on the head, they do not move with the expression
const RIGID = [[234, 454, 15.33], [33, 263, 8.89], [10, 2, 10.47], [127, 356, 15.27], [168, 2, 5.42]]; // two points and their distance in cm on an average head

const EYES = [
  { ring: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], wide: [33, 133], high: [[159, 145], [158, 153], [160, 144]], iris: 468 },
  { ring: [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466], wide: [263, 362], high: [[386, 374], [385, 380], [387, 373]], iris: 473 },
];
const BROWS = [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]];
const LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const MOUTH = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];

const fan = ring => ring.slice(2).map((_, i) => [ring[0], ring[i + 1], ring[i + 2]]);
const HOLES = [...EYES.map(e => e.ring), MOUTH].flatMap(fan); // the net of the model is open at the eyes and the mouth
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const luma = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;

// How much too dark the picture is, 1 if it is fine. Measured on the whole picture and not on the face, so that dark skin is not taken for a dark room.
// Both have to be dark, the average and the brightest parts: a white shirt in front of a dark wall is no dark room.
// A well exposed picture is mid grey on average, 0.46.
export function exposure(pixels) {
  const l = Array.from({ length: pixels.length / 4 }, (_, i) => luma(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]) / 255).sort((a, b) => a - b);
  return clamp(Math.min(0.46 / (l.reduce((s, v) => s + v, 0) / l.length), 0.8 / l[Math.floor(l.length * 0.95)]), 1, 2.8);
}

// How wide a face is in the picture, to pick the largest
export const faceSize = p => Math.hypot(p[454 * 3] - p[234 * 3], p[454 * 3 + 1] - p[234 * 3 + 1], p[454 * 3 + 2] - p[234 * 3 + 2]);

export function makeFace(net) {
  const triangles = [...net, ...HOLES], calm = steady(1.5, 1), calmUnit = steady(0.7, 0.05);
  const p = new Float32Array(478 * 3), depth = new Float32Array(G * G), kind = new Uint8Array(G * G);
  let head, flip;

  // Puts the head into the box: always in the middle and always the same size. Gives back the square of the picture that fills the front.
  function place(points, { width, mirror, size = 1, dt = 1 / 30 }) {
    flip = mirror;
    const raw = Float32Array.from(points);
    if (mirror) for (let i = 0; i < raw.length; i += 3) raw[i] = width - raw[i];
    const at = i => raw.subarray(i * 3, i * 3 + 3), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const cm = calmUnit([RIGID.reduce((s, [a, b]) => s + far(at(a), at(b)), 0) / RIGID.reduce((s, r) => s + r[2], 0)], dt)[0]; // pixels per cm
    const mid = [0, 1, 2].map(k => SIDES.reduce((s, [a, b]) => s + at(a)[k] + at(b)[k], 0) / SIDES.length / 2);
    const still = calm(raw.map((v, i) => (v - mid[i % 3]) / cm), dt), scale = LED * size;
    const middle = [N / 2, N / 2 + 0.4, AXIS]; // the chin ends at the bottom, hair at the top
    for (let i = 0; i < p.length; i++) p[i] = middle[i % 3] + still[i] * scale;
    head = { middle, scale, ...axes() };
    const side = N / scale * cm, x = mid[0] - middle[0] / scale * cm, y = mid[1] - middle[1] / scale * cm;
    return { x: mirror ? width - x - side : x, y, side };
  }
  const point = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  function axes() { // where the head points: its right in the picture, its up, and its back
    const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); }, sub = (a, b) => a.map((c, k) => c - b[k]);
    const mean = side => [0, 1, 2].map(k => SIDES.reduce((s, q) => s + p[q[side] * 3 + k], 0) / SIDES.length);
    const right = unit(sub(mean(1), mean(0)).map(c => (flip ? -c : c))), nose = sub(point(10), point(2)), along = nose.reduce((s, c, k) => s + c * right[k], 0);
    const up = unit(nose.map((c, k) => c - along * right[k]));
    const back = [up[1] * right[2] - up[2] * right[1], up[2] * right[0] - up[0] * right[2], up[0] * right[1] - up[1] * right[0]];
    return { right, up, back };
  }

  // pixels: the square from place(), G x G, red green blue alpha. person: how much each of them belongs to a person, 0 to 1, for the hair
  // light: from exposure()
  function build(pixels, person, light = 1) {
    surface();
    const from = i => (flip ? i - i % G + G - 1 - i % G : i); // a mirrored picture is read from the other side
    const rgb = new Float32Array(G * G * 3);
    for (let i = 0; i < G * G; i++) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = pixels[from(i) * 4 + k] / 255;
    features();
    skin(rgb, light);
    paintFeatures(rgb);
    if (person) hair(rgb, i => person[from(i)]);
    return shrink(depth, rgb, i => (kind[i] > LIP ? 3 : 1)); // eyes and an open mouth win over the skin beside them
  }

  function surface() { // the nearest part of the face for each pixel
    depth.fill(Infinity);
    for (const [a, b, c] of triangles) {
      const A = point(a), B = point(b), C = point(c);
      for (const q of [A, B, C]) { q[0] = q[0] * S - 0.5; q[1] = q[1] * S - 0.5; }
      const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      if (Math.abs(area) < 1e-6) continue;
      const x1 = Math.min(G - 1, Math.max(A[0], B[0], C[0])), y1 = Math.min(G - 1, Math.max(A[1], B[1], C[1]));
      for (let y = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))); y <= y1; y++) for (let x = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]))); x <= x1; x++) {
        const u = ((B[0] - x) * (C[1] - y) - (B[1] - y) * (C[0] - x)) / area, v = ((C[0] - x) * (A[1] - y) - (C[1] - y) * (A[0] - x)) / area;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const z = u * A[2] + v * B[2] + (1 - u - v) * C[2], i = y * G + x;
        if (z < depth[i]) depth[i] = z;
      }
    }
  }

  // Marks the pixels of eyes, brows and mouth. They are drawn larger than they are, otherwise they get lost on 20 LEDs.
  const BROW = 1, LIP = 2, GAP = 3, LID = 4, WHITE = 5, IRIS = 6;
  function features() {
    kind.fill(0);
    const { right, up, scale } = head, flat = (v, a) => v[0] * a[0] + v[1] * a[1];
    // stretches a ring of points along the face: wide to its sides, high upwards
    const mark = (ring, what, wide, high, only) => {
      const pts = ring.map(point), m = [0, 1, 2].map(k => pts.reduce((s, q) => s + q[k], 0) / pts.length);
      const grown = pts.map(q => {
        const d = [q[0] - m[0], q[1] - m[1]], a = flat(d, right) / Math.max(0.2, flat(right, right)), b = flat(d, up) / Math.max(0.2, flat(up, up));
        return [0, 1].map(k => (m[k] + right[k] * a * wide + up[k] * b * high) * S - 0.5);
      });
      polygon(grown, i => { if (depth[i] > m[2] - 2 * scale && (!only || only(i))) kind[i] = what; }); // not where the nose is in front
      return m;
    };
    for (const brow of BROWS) mark(brow, BROW, 1.05, 1.15);
    mark(LIPS, LIP, 1.1, 1.15);
    if (openMouth() > 0.04) mark(MOUTH, GAP, 1.1, 1.3);
    for (const eye of EYES) {
      const open = openEye(eye), tall = open / Math.max(0.05, eyeRatio(eye)) * 0.62; // an open eye always gets the same height, whatever its shape
      mark(eye.ring, LID, 1.4, 0.35 / Math.max(0.05, eyeRatio(eye)));
      if (open < 0.15) continue;
      mark(eye.ring, LID, 1.5, tall + 0.12);
      mark(eye.ring, WHITE, 1.4, tall);
      const c = point(eye.iris), r = 0.85 * scale;
      polygon(Array.from({ length: 12 }, (_, i) => [c[0] + r * Math.cos(i * Math.PI / 6), c[1] + r * 1.4 * Math.sin(i * Math.PI / 6)].map(v => v * S - 0.5)), i => { if (kind[i] === WHITE) kind[i] = IRIS; });
    }
  }
  const far = (a, b) => Math.hypot(...[0, 1, 2].map(k => p[a * 3 + k] - p[b * 3 + k]));
  const eyeRatio = eye => eye.high.reduce((s, [a, b]) => s + far(a, b), 0) / eye.high.length / far(...eye.wide);
  const openEye = eye => clamp((eyeRatio(eye) - 0.13) / 0.09);
  const openMouth = () => far(13, 14) / far(61, 291);

  // Evens out the light of the room: a smooth surface is fitted to the brightness of the skin and divided out.
  // The skin keeps its colour and its own brightness, only the room is corrected.
  let tone = 0;
  function skin(rgb, room) {
    const base = i => { const x = (i % G) / G * 2 - 1, y = Math.floor(i / G) / G * 2 - 1; return [1, x, y, x * x, x * y, y * y]; };
    const M = Array.from({ length: 6 }, () => new Float64Array(7));
    const seen = [];
    let low = 9, high = -9;
    for (let i = 0; i < G * G; i += 3) {
      if (depth[i] === Infinity || kind[i]) continue;
      const l = luma(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]), v = base(i), t = Math.log(0.03 + l);
      seen.push(l); low = Math.min(low, t); high = Math.max(high, t);
      for (let a = 0; a < 6; a++) { for (let b = 0; b < 6; b++) M[a][b] += v[a] * v[b]; M[a][6] += v[a] * t; }
    }
    const count = seen.length;
    if (count < 60) return;
    const own = seen.sort((a, b) => a - b)[Math.floor(count * 0.6)], want = 0.21 + 0.76 * clamp(own * room, 0.1, 0.9); // the darkest skin needs some light too, or its LEDs would look like switched off
    for (let a = 1; a < 6; a++) M[a][a] += count * (a < 3 ? 0.002 : 0.02); // a little pull towards flat light
    const fit = solve(M), mean = Math.log(0.03 + own);
    low = Math.max(low, mean - 0.9); high = Math.min(high, mean + 0.6); // the edge of the face must not blow up
    tone += (want - tone) * (tone ? 0.1 : 1);
    for (let i = 0; i < G * G; i++) {
      if (depth[i] === Infinity) continue;
      const v = base(i), light = clamp(fit.reduce((s, f, k) => s + f * v[k], 0), low, high), gain = tone / Math.max(0.04, Math.exp(light) - 0.03), c = [0, 1, 2].map(k => rgb[i * 3 + k] * gain);
      const l = luma(...c), shaped = clamp(tone + (l - tone) * 1.5, 0.04, Math.min(tone * 1.2, 0.92)) * relight(i); // more contrast
      for (let k = 0; k < 3; k++) rgb[i * 3 + k] = clamp(shaped * c[k] / Math.max(0.02, l));
    }
  }
  function relight(i) { // a lamp above the head, so that nose, brows and chin show
    const x = i % G, y = Math.floor(i / G), at = (a, b) => { const d = depth[clamp(b, 0, G - 1) * G + clamp(a, 0, G - 1)]; return d === Infinity ? depth[i] : d; };
    const dx = (at(x + 2, y) - at(x - 2, y)) / 4 * S, dy = (at(x, y + 2) - at(x, y - 2)) / 4 * S;
    return clamp(1 + (-0.3 * dy) / Math.hypot(dx, dy, 1) - 0.2 * Math.min(1, Math.abs(dx)), 0.45, 1.15);
  }
  function paintFeatures(rgb) {
    for (let i = 0; i < G * G; i++) {
      if (!kind[i] || depth[i] === Infinity) continue;
      const c = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]], l = luma(...c), down = (to, c) => c.map(v => v * Math.min(1, to / Math.max(0.02, l)));
      const paint = kind[i] === WHITE ? [0.66, 0.68, 0.7].map(v => v + 0.42 * tone) : kind[i] === IRIS ? [0.02, 0.02, 0.03]
        : kind[i] === GAP ? down(0.05, c) : kind[i] === BROW ? down(tone * 0.22, c) : kind[i] === LID ? down(tone * 0.4, c)
          : [1, 0.25, 0.29].map(v => v * clamp(0.28 + tone)); // lips
      for (let k = 0; k < 3; k++) rgb[i * 3 + k] = paint[k];
    }
  }

  // Hair, ears and the outline of the head: what belongs to the person around the face, on a skull that turns with it.
  function hair(rgb, person) {
    const { middle, scale, right, up, back } = head, radius = [8.8, 10.5, 9.5].map(r => r * scale), centre = middle.map((m, k) => m + (up[k] * 1.5 + back[k] * 2.5) * scale);
    for (let i = 0; i < G * G; i++) {
      if (depth[i] !== Infinity || person(i) < 0.5) continue;
      const d = [(i % G + 0.5) / S - centre[0], (Math.floor(i / G) + 0.5) / S - centre[1]];
      if (d[0] * up[0] + d[1] * up[1] < -6 * scale && Math.abs(d[0] * right[0] + d[1] * right[1]) < 8.5 * scale) continue; // the neck
      // where the line of sight enters the skull: (d + z * k) in the axes of the head, on an ellipsoid
      let a = 0, b = 0, c = -1;
      [right, up, back].forEach((axis, n) => { const o = (d[0] * axis[0] + d[1] * axis[1]) / radius[n], k = axis[2] / radius[n]; a += k * k; b += o * k; c += o * o; });
      const root = b * b - a * c;
      depth[i] = clamp(root > 0 ? centre[2] + (-b - Math.sqrt(root)) / a : centre[2] - b / a, 0, 17);
      const col = [0, 1, 2].map(k => rgb[i * 3 + k]), l = luma(...col), want = 0.2 + 0.55 * l; // black hair would be dark LEDs, so it glows a little
      for (let k = 0; k < 3; k++) rgb[i * 3 + k] = clamp(want * (1 + (col[k] / Math.max(0.06, l) - 1) * 0.9));
    }
  }
  return { place, build, axes: () => head, open: () => ({ eyes: EYES.map(openEye), mouth: openMouth() }) };
}

function solve(M) { // six equations, by elimination
  const n = M.length;
  for (let a = 0; a < n; a++) {
    let best = a;
    for (let b = a + 1; b < n; b++) if (Math.abs(M[b][a]) > Math.abs(M[best][a])) best = b;
    [M[a], M[best]] = [M[best], M[a]];
    if (Math.abs(M[a][a]) < 1e-9) continue;
    for (let b = 0; b < n; b++) { if (b === a) continue; const f = M[b][a] / M[a][a]; for (let c = a; c <= n; c++) M[b][c] -= f * M[a][c]; }
  }
  return M.map((row, a) => (Math.abs(row[a]) < 1e-9 ? 0 : row[n] / row[a]));
}
