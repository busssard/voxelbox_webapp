// Draws a voxelised model into the 20x20x20 box: turned, scaled, with soft edges.
import { V } from './mesh.js';

const UP = { z: [1, 0, 0, 0, 0, 1, 0, -1, 0], y: [1, 0, 0, 0, 1, 0, 0, 0, 1] }; // rows: box right, up, towards you
const TURN = { forward: [1, 0, 0, 0, 0, -1, 0, 1, 0], side: [0, 1, 0, -1, 0, 0, 0, 0, 1] };
const mul = (a, b) => a.map((_, i) => [0, 1, 2].reduce((s, k) => s + a[Math.floor(i / 3) * 3 + k] * b[k * 3 + i % 3], 0));

export function makeModel(vol) {
  let o = UP[vol.up], fit = 1, angle = 0; // fit: LEDs per cell
  const measure = () => {
    let r = 1, h = 1;
    for (let z = 0; z < V; z++) for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) {
      if (!vol.shell[x + y * V + z * V * V]) continue;
      const m = [x + 0.5 - V / 2, y + 0.5 - V / 2, z + 0.5 - V / 2], w = [0, 3, 6].map(q => o[q] * m[0] + o[q + 1] * m[1] + o[q + 2] * m[2]);
      r = Math.max(r, Math.hypot(w[0], w[2])); h = Math.max(h, Math.abs(w[1]));
    }
    fit = 10 / Math.max(r, h); // stays inside the box at every angle
  };
  measure();
  return {
    tip(way) { o = mul(TURN[way], o); measure(); },
    transform(size) { // LED offset from the box centre (right, up, towards you) to grid cells
      const c = Math.cos(angle), s = Math.sin(angle), k = 1 / (fit * size), yaw = [c, 0, -s, 0, 1, 0, s, 0, c];
      const m = new Float64Array(9);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) for (let q = 0; q < 3; q++) m[j * 3 + i] += k * o[q * 3 + j] * yaw[q * 3 + i];
      return m;
    },
    // paint(index, level 0 to 1, y, red, green, blue) is called for every lit LED
    draw({ size, spin, look }, dt, paint) {
      angle += dt * spin / 60 * 2 * Math.PI;
      const m = this.transform(size), grid = look === 'shell' ? vol.shell : vol.solid, gain = look === 'shell' ? 3 : 1.5;
      const taps = [];
      for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1]) taps.push([0, 1, 2].map(j => (m[j * 3] * a + m[j * 3 + 1] * b + m[j * 3 + 2] * c) / 3));
      for (let i = 0; i < 8000; i++) {
        const y = Math.floor(i / 20) % 20, wx = i % 20 - 9.5, wy = 9.5 - y, wz = 9.5 - Math.floor(i / 400);
        const gx = m[0] * wx + m[1] * wy + m[2] * wz + V / 2, gy = m[3] * wx + m[4] * wy + m[5] * wz + V / 2, gz = m[6] * wx + m[7] * wy + m[8] * wz + V / 2;
        let hit = 0, r = 0, g = 0, b = 0;
        for (const t of taps) {
          const X = Math.floor(gx + t[0]), Y = Math.floor(gy + t[1]), Z = Math.floor(gz + t[2]);
          if (X < 0 || Y < 0 || Z < 0 || X >= V || Y >= V || Z >= V) continue;
          const c = X + Y * V + Z * V * V;
          if (!grid[c]) continue;
          hit++;
          if (vol.colour) { r += vol.colour[c * 3]; g += vol.colour[c * 3 + 1]; b += vol.colour[c * 3 + 2]; }
        }
        if (hit) paint(i, Math.min(1, hit / 27 * gain), y, r / hit / 255, g / hit / 255, b / hit / 255);
      }
    },
  };
}
