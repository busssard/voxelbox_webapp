// Draws a voxelised model into the 20x20x20 box: turned, scaled, with soft edges.
import { V } from './mesh.js';

const UP = { z: [1, 0, 0, 0, 0, 1, 0, -1, 0], y: [1, 0, 0, 0, 1, 0, 0, 0, 1] }; // rows: box right, up, towards you
const mul = (a, b) => a.map((_, i) => [0, 1, 2].reduce((s, k) => s + a[Math.floor(i / 3) * 3 + k] * b[k * 3 + i % 3], 0));

// turns around one axis of the box: x to the right, y up, z towards you
export function rotation([x, y, z], degrees) {
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = 1 - c;
  return [x * x * k + c, x * y * k - z * s, x * z * k + y * s, x * y * k + z * s, y * y * k + c, y * z * k - x * s, x * z * k - y * s, y * z * k + x * s, z * z * k + c];
}

export function makeModel(vol) {
  let o = UP[vol.up], angle = 0, held = false;
  const surface = [];
  for (let i = 0; i < V ** 3; i++) if (vol.shell[i]) surface.push(i % V + 0.5 - V / 2, Math.floor(i / V) % V + 0.5 - V / 2, Math.floor(i / V / V) + 0.5 - V / 2);
  const measure = () => { // LEDs per cell, so that the model stays inside the box at every angle
    let r = 1, h = 1;
    for (let i = 0; i < surface.length; i += 3) {
      const a = surface[i], b = surface[i + 1], c = surface[i + 2];
      r = Math.max(r, Math.hypot(o[0] * a + o[1] * b + o[2] * c, o[6] * a + o[7] * b + o[8] * c)); h = Math.max(h, Math.abs(o[3] * a + o[4] * b + o[5] * c));
    }
    return 10 / Math.max(r, h);
  };
  let target = measure(), fit = target;
  return {
    // turns what is visible now, so the current spin is taken out and put back in
    turn(axis, degrees) {
      const spin = angle * 180 / Math.PI;
      o = mul(rotation([0, 1, 0], -spin), mul(rotation(axis, degrees), mul(rotation([0, 1, 0], spin), o)));
      target = measure();
    },
    hold(on) { held = on; }, // no spinning while someone holds the handle
    reset() { o = UP[vol.up]; angle = 0; target = measure(); },
    transform(size) { // LED offset from the box centre (right, up, towards you) to grid cells
      const k = 1 / (fit * size), yaw = rotation([0, 1, 0], -angle * 180 / Math.PI);
      const m = new Float64Array(9);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) for (let q = 0; q < 3; q++) m[j * 3 + i] += k * o[q * 3 + j] * yaw[q * 3 + i];
      return m;
    },
    // paint(index, level 0 to 1, y, red, green, blue) is called for every lit LED
    draw({ size, spin, look }, dt, paint) {
      if (!held) angle += dt * spin / 60 * 2 * Math.PI;
      fit += (target - fit) * Math.min(1, dt * 8); // glides to its new size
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
