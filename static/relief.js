// A relief: for each of the 20 x 20 LEDs of the front how much is there, how deep it lies, and its colour.
// The camera workers make them, the engine shows them. In between, small pictures of G x G pixels are used, S per LED.
export const N = 20, S = 4, G = N * S;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const luma = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;

// Depth as a colour: far is cyan (0), near is pink (1), violet in between
const NEON = [[0.18, 0.89, 0.9], [0.64, 0.29, 1], [1, 0.16, 0.46]];
export function neon(v) {
  const at = clamp(v) * 2, i = Math.min(1, Math.floor(at));
  return NEON[i].map((c, k) => c + (NEON[i + 1][k] - c) * (at - i));
}

// How much too dark the picture is, 1 if it is fine. Measured on the whole picture and not on the face, so that dark skin is not taken for a dark room.
// Both have to be dark, the average and the brightest parts: a white shirt in front of a dark wall is no dark room.
// A well exposed picture is mid grey on average, 0.46.
export function exposure(pixels) {
  const l = Array.from({ length: pixels.length / 4 }, (_, i) => luma(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]) / 255).sort((a, b) => a - b);
  return clamp(Math.min(0.46 / (l.reduce((s, v) => s + v, 0) / l.length), 0.8 / l[Math.floor(l.length * 0.95)]), 1, 2.8);
}

// A lamp above the relief, so that its shape shows: how bright pixel i is. depth is in LEDs, G x G pixels
export function lamp(depth, i) {
  const x = i % G, y = Math.floor(i / G), at = (a, b) => { const d = depth[clamp(b, 0, G - 1) * G + clamp(a, 0, G - 1)]; return d === Infinity ? depth[i] : d; };
  const dx = (at(x + 2, y) - at(x - 2, y)) / 4 * S, dy = (at(x, y + 2) - at(x, y - 2)) / 4 * S;
  return clamp(1 + (-0.3 * dy) / Math.hypot(dx, dy, 1) - 0.2 * Math.min(1, Math.abs(dx)), 0.45, 1.15);
}

// Calms values that tremble: slow changes are smoothed, quick ones pass (One Euro filter, Casiez 2012)
export function steady(calm, quick) {
  let x = null, speed;
  const share = (hz, dt) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
  return (v, dt) => {
    if (!x || x.length !== v.length || dt > 0.5) { x = Float32Array.from(v); speed = new Float32Array(v.length); return x; }
    for (let i = 0; i < x.length; i++) {
      speed[i] += share(1, dt) * ((v[i] - x[i]) / dt - speed[i]);
      x[i] += share(calm + quick * Math.abs(speed[i]), dt) * (v[i] - x[i]);
    }
    return x;
  };
}

// calls hit(index) for every pixel inside a ring of [x, y]
export function polygon(ring, hit) {
  const ys = ring.map(q => q[1]);
  for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= Math.min(G - 1, Math.max(...ys)); y++) {
    const cuts = [];
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; if ((a[1] > y) !== (b[1] > y)) cuts.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); });
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = Math.max(0, Math.ceil(cuts[k])); x <= Math.min(G - 1, cuts[k + 1]); x++) hit(y * G + x);
  }
}

// from G x G pixels to 20 x 20 LEDs. A depth of Infinity means nothing is there.
export function shrink(depth, rgb, weight = () => 1) {
  const out = { level: new Float32Array(N * N), depth: new Float32Array(N * N), rgb: new Float32Array(N * N * 3) };
  for (let i = 0; i < N * N; i++) {
    let hit = 0, z = 0, sum = 0;
    const c = [0, 0, 0];
    for (let q = 0; q < S * S; q++) {
      const j = (Math.floor(i / N) * S + Math.floor(q / S)) * G + (i % N) * S + q % S;
      if (depth[j] === Infinity) continue;
      const w = weight(j);
      hit++; z += depth[j]; sum += w;
      for (let k = 0; k < 3; k++) c[k] += w * rgb[j * 3 + k];
    }
    if (hit < S) continue; // less than a quarter
    out.level[i] = Math.min(1, hit / (S * S) * 1.3);
    out.depth[i] = z / hit;
    for (let k = 0; k < 3; k++) out.rgb[i * 3 + k] = c[k] / sum;
  }
  return out;
}

// Shows the newest relief in the box and glides between two of them. Same interface as a 3D model.
export function makeRelief() {
  let goal = null, glide = 0.03, gone = true;
  const level = new Float32Array(N * N), depth = new Float32Array(N * N), rgb = new Float32Array(N * N * 3), front = new Uint8Array(N * N), rear = new Uint8Array(N * N);
  return {
    get far() { return goal?.far; }, // the depth that counts as far for the colours
    shade(r, g, b) { const t = goal?.texture ?? 1; return 1 - t + t * Math.min(1, 1.7 * Math.max(r, g, b)); }, // in one colour, eyes and mouth still have to show
    take(relief, seconds) { gone = !relief; if (relief) { goal = relief; glide = seconds; } }, // nothing: fades out
    // turn: degrees around the upright axis, 90 looks to the right side of the box. tilt: around z, from front to back, 90 lies on its right side
    draw({ turn = 0, tilt = 0 }, dt, paint) {
      if (!goal) return;
      const k = 1 - Math.exp(-dt / glide), fade = Math.exp(-dt / 0.5);
      for (let i = 0; i < N * N; i++) {
        if (gone) level[i] *= fade;
        else {
          if (level[i] < 0.05) { depth[i] = goal.depth[i]; rgb.set(goal.rgb.subarray(i * 3, i * 3 + 3), i * 3); }
          level[i] += (goal.level[i] - level[i]) * k;
          if (goal.level[i]) { depth[i] += (goal.depth[i] - depth[i]) * k; for (let c = i * 3; c < i * 3 + 3; c++) rgb[c] += (goal.rgb[c] - rgb[c]) * k; }
        }
      }
      for (let i = 0; i < N * N; i++) {
        if (level[i] < 0.04) { front[i] = N; continue; }
        const x = i % N, y = Math.floor(i / N);
        front[i] = Math.round(clamp(depth[i], 0, N - 1));
        rear[i] = front[i] + 1; // a skin of two LEDs, thicker where it is steep, so that it has no holes from the side
        for (const [ok, j] of [[x, i - 1], [x < N - 1, i + 1], [y, i - N], [y < N - 1, i + N]]) if (ok && level[j] > 0.3) rear[i] = Math.max(rear[i], Math.min(front[i] + 5, Math.round(depth[j]) - 1));
      }
      // For each LED of the box: which part of the relief is there? Asked this way round, turning leaves no holes.
      const [ct, st, cl, sl] = [turn, tilt].flatMap(d => [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)]), mid = (N - 1) / 2;
      for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const a = (x - mid) * ct + (z - mid) * st, b = y - mid, at = (z - mid) * ct - (x - mid) * st + mid;
        const u = Math.round(a * cl + b * sl + mid), v = Math.round(b * cl - a * sl + mid), i = v * N + u;
        if (u < 0 || v < 0 || u >= N || v >= N || front[i] === N) continue;
        const cover = 1 - Math.max(0, front[i] - at, at - Math.min(N - 1, rear[i])); // an LED at the edge is partly covered
        if (cover < 0.01) continue;
        paint(x + y * N + z * N * N, level[i] * cover * (at < front[i] + 0.5 ? 1 : 0.55), y, rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], at);
      }
    },
  };
}
