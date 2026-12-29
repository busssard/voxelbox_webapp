// The water surface of the presets Fish tank and Bathtub. It is a part of their code, so it can be changed in the page too.
export const WATER = `// The water surface: one height for each of the 20 x 20 columns, in LEDs above the calm level, and how fast it rises.
// Each column is pulled to the middle of its four neighbours. That alone makes waves that run and are thrown back by the walls.
const WAVES = 9, REST = 0.5; // how fast waves run, in LEDs per second, and how quickly they come to rest
const high = new Float32Array(400), rise = new Float32Array(400), pull = new Float32Array(400);
function flow(dt, right = 0, back = 0) { // right, back: how much the whole box leans to these sides, the water then stands higher there by so much per LED
  for (let part = Math.ceil(dt * 60), n = part; n > 0; n--) { // small steps, or fast waves would blow up
    for (let i = 0; i < 400; i++) {
      const x = i % 20, h = high[i];
      pull[i] = (x > 0 ? high[i - 1] : h - right) + (x < 19 ? high[i + 1] : h + right) + (i > 19 ? high[i - 20] : h - back) + (i < 380 ? high[i + 20] : h + back) - 4 * h;
    }
    for (let i = 0; i < 400; i++) { rise[i] = (rise[i] + pull[i] * WAVES * WAVES * dt / part) * Math.exp(-REST * dt / part); high[i] += rise[i] * dt / part; }
  }
}
function dent(x, z, push, wide = 1.5) { // pushes the water down around a place, in LEDs per second. It comes up in a wide ring around it, exactly as much, so none gets lost
  let down = 0, up = 0;
  for (let i = 0; i < 400; i++) { down += pull[i] = Math.exp(-((i % 20 - x) ** 2 + (Math.floor(i / 20) - z) ** 2) / (wide * wide)); up += pull[i] ** 0.12; }
  for (let i = 0; i < 400; i++) rise[i] -= push * (pull[i] - pull[i] ** 0.12 * down / up);
}
function level(x, z) { // the height at any place, between the columns too
  x = Math.min(18.999, Math.max(0, x)); z = Math.min(18.999, Math.max(0, z));
  const i = Math.floor(x) + Math.floor(z) * 20, a = x % 1, b = z % 1;
  return (high[i] * (1 - a) + high[i + 1] * a) * (1 - b) + (high[i + 20] * (1 - a) + high[i + 21] * a) * b;
}
`;
