// Turns a depth map and the camera picture into a relief: near things in front, far things deep in the box or dark.
// Only plain numbers, so that tests/camera.mjs can check it. The map is a square with one value per pixel, larger is nearer.
import { N, G, shrink, neon, clamp, lamp } from './relief.js';

export function makeNear() {
  const depth = new Float32Array(G * G);
  let bright = 0; // how bright the bright things are that the box shows
  let still = null, around = { x: 0.5, y: 0.5, edge: 1 }; // the part of the picture with the near things, 0 to 1

  // The model only knows nearer and farther, and its numbers jump between pictures. So each map is first fitted to the last one,
  // and drifts slowly to its own range, quickly only when something comes nearer than everything before. Gives [a, b] for a * map + b.
  function range(map, dt) {
    const some = Float32Array.from({ length: Math.floor(map.length / 11) }, (_, i) => map[i * 11]).sort(), near = some[Math.floor(some.length * 0.985)], far = some[Math.floor(some.length * 0.03)];
    const a = 1 / Math.max(1e-6, near - far), b = -far * a, last = still && fit(map);
    if (!last) return [a, b];
    const k = 1 - Math.exp(-dt / (last[0] * near + last[1] > 1.05 ? 0.3 : 1.5));
    return [last[0] + (a - last[0]) * k, last[1] + (b - last[1]) * k];
  }
  function fit(map) { // a line through (map, last picture), a second time without what moved
    let a, b, limit = Infinity;
    for (let round = 0; round < 3; round++) {
      let n = 0, x = 0, y = 0, xx = 0, xy = 0, off = 0;
      for (let i = 0; i < map.length; i += 5) {
        const miss = round ? Math.abs(a * map[i] + b - still[i]) : 0;
        if (miss > limit || still[i] <= 0 || still[i] >= 1) continue; // cut off values say nothing
        n++; x += map[i]; y += still[i]; xx += map[i] * map[i]; xy += map[i] * still[i]; off += miss;
      }
      if (n < map.length / 50) return null; // a new scene
      a = (n * xy - x * y) / (n * xx - x * x); b = (y - a * x) / n;
      if (!(a > 0)) return null;
      limit = round ? 0.02 + 1.5 * off / n : 0.15;
    }
    return [a, b];
  }

  // Follows the near things slowly, so that they fill the box. A quick movement still moves through the box.
  function follow(side, reach, dt) {
    const across = new Float32Array(side), down = new Float32Array(side);
    let sum = 0;
    for (let i = 0; i < still.length; i++) if (still[i] > 1 - reach * 0.9) { across[i % side]++; down[Math.floor(i / side)]++; sum++; }
    if (sum < still.length * 0.01) return;
    const ends = list => { let n = 0, a = -1, b = 0; list.forEach((c, k) => { n += c; if (a < 0 && n > sum * 0.02) a = k; if (n <= sum * 0.98) b = k + 1; }); return [a / side, (b + 1) / side]; };
    const [x0, x1] = ends(across), [y0, y1] = ends(down), k = 1 - Math.exp(-dt / 0.8);
    const edge = clamp(Math.max(x1 - x0, y1 - y0) * 1.08, 0.35, 1), half = edge / 2, to = { x: clamp((x0 + x1) / 2, half, 1 - half), y: clamp((y0 + y1) / 2, half, 1 - half), edge };
    for (const name in to) around[name] += (to[name] - around[name]) * k;
  }
  // the square of the picture that fills the front, 0 to 1. Ask before build() and cut the pixels from it.
  const view = (size = 1) => { const edge = around.edge / size; return { x: around.x - edge / 2, y: around.y - edge / 2, edge }; };

  // side: of the map. pixels: the square from view(), G x G. reach: how much of the room shows, 0 to 1. light: from exposure()
  function build(map, side, pixels, { mirror = false, size = 1, reach = 0.6, light = 1, dt = 1 / 25 } = {}) {
    if (still?.length !== map.length) still = null;
    const [a, b] = range(map, dt), v = still ?? (still = Float32Array.from(map, m => clamp(a * m + b)));
    for (let i = 0; i < v.length; i++) { const now = clamp(a * map[i] + b), d = now - v[i]; v[i] += d * (Math.abs(d) > 0.08 ? 0.9 : 0.35); } // trembling is smoothed, movement is not

    const rgb = new Float32Array(G * G * 3), at = view(size), raw = new Float32Array(G * G);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const from = mirror ? G - 1 - x : x, i = y * G + x, c = Math.floor((at.x + (from + 0.5) / G * at.edge) * side), r = Math.floor((at.y + (y + 0.5) / G * at.edge) * side);
      raw[i] = c < 0 || r < 0 || c >= side || r >= side ? Infinity : (1 - v[r * side + c]) / reach * (N - 1); // nothing outside of the picture
      for (let k = 0; k < 3; k++) rgb[i * 3 + k] = pixels[(y * G + from) * 4 + k] / 255;
    }
    for (let i = 0; i < G * G; i++) depth[i] = raw[i] > N - 1 || between(raw, i) ? Infinity : raw[i];
    const top = i => Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) * light, seen = [];
    for (let i = 0; i < G * G; i += 5) if (depth[i] !== Infinity) seen.push(top(i));
    if (seen.length) { const now = seen.sort((a, b) => a - b)[Math.floor(seen.length * 0.9)]; bright += (now - bright) * (bright ? 1 - Math.exp(-dt / 0.8) : 1); }
    const gain = clamp(1 / Math.max(0.1, bright), 1, 1.8); // the brightest things use the whole range of the LEDs
    for (let i = 0; i < G * G; i++) {
      if (depth[i] === Infinity) continue;
      const now = top(i), want = (0.3 + 0.7 * Math.min(1, now * gain) ** 0.7) * Math.min(1.1, lamp(depth, i) + 0.1) * (1 - 0.4 * depth[i] / (N - 1)); // middle tones are lifted, black things glow a little, near things are brighter
      for (let k = 0; k < 3; k++) rgb[i * 3 + k] = clamp(want * rgb[i * 3 + k] * light / Math.max(0.03, now));
    }
    follow(side, reach, dt);
    return { ...shrink(depth, rgb), far: N - 1, texture: 0.35 };
  }
  // At the edge of a near thing the map slides from near to far. In the box that would be a wall, so these pixels are left out.
  function between(raw, i) {
    let near = raw[i], far = raw[i];
    const x = i % G, y = Math.floor(i / G);
    for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
      if (x + a < 0 || y + b < 0 || x + a >= G || y + b >= G) continue;
      const d = raw[i + a + b * G];
      near = Math.min(near, d); far = Math.max(far, d);
    }
    return far - near > 4 && raw[i] > near + 1 && raw[i] < far - 1;
  }
  // the whole map in colours, for the small picture: what the box does not show is darker
  function picture({ mirror = false, reach = 0.6 } = {}) {
    const side = Math.sqrt(still.length), data = new Uint8ClampedArray(still.length * 4);
    const ink = Array.from({ length: 256 }, (_, n) => { const v = n / 255; return neon(v).map(c => c * 255 * (0.5 + 0.5 * v) * (1 - v > reach ? 0.5 : 1)); });
    for (let i = 0; i < still.length; i++) {
      const c = ink[Math.round(still[mirror ? i - i % side + side - 1 - i % side : i] * 255)];
      data[i * 4] = c[0]; data[i * 4 + 1] = c[1]; data[i * 4 + 2] = c[2]; data[i * 4 + 3] = 255;
    }
    return { side, data };
  }
  return { view, build, picture };
}
