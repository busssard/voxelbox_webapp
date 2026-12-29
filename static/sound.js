// The picture of the microphone preset: sound goes in, light for 20 x 20 x 20 LEDs comes out.
// Only plain numbers, no microphone in here, so that tests/mic.mjs can check it.
import { clamp, neon } from './relief.js';

const N = 20, GAMMA = 2.2, NONE = -100; // decibels: nothing at all. 0 is the loudest a microphone can say
export const PITCH = Array.from({ length: N }, (_, k) => 100 * 2 ** (k / 3)); // 100 Hz to 8 kHz in thirds of an octave, as sound engineers measure: one per column
export const PACE = 8; // layers per second, so the box shows the last 2.4 seconds
const HOLD = 0.35, CALM = 0.25; // seconds that a height stays before it sinks, and that the line takes for a new shape. Shorter, and loud beats would make large parts flash more than 3 times per second
const lerp = (a, b, s) => a + (b - a) * s;
const decibels = power => Math.max(NONE, 10 * Math.log10(power));

// Splits the sound into the 20 pitches. Filters answer at once, a Fourier transform would have to collect the low tones first.
function makeEar() {
  const now = new Float32Array(N), power = new Float32Array(N), kept = new Float32Array(8192);
  let filters = [], low = 0;
  const ear = { power, rate: 0, end: 0, fresh: false, silent: 0, // power: the loudest moment of each pitch since the last picture, so that no clap is missed. silent: seconds since the last sound
    hear(samples, rate) {
      if (ear.rate !== rate) {
        ear.rate = rate;
        filters = PITCH.map(hz => { // a band-pass from Robert Bristow-Johnson's cookbook, used twice
          const w = 2 * Math.PI * hz / rate, a = Math.sin(w) / 8.6;
          return hz < rate * 0.45 && { a: a / (1 + a), b: 2 * Math.cos(w) / (1 + a), c: (1 - a) / (1 + a), was: new Float64Array(6) };
        });
      }
      ear.fresh = true;
      if (samples.some(v => v)) ear.silent = 0;
      const clean = samples.map(v => v - (low += (v - low) * 377 / rate)); // without rumble below 60 Hz
      for (const v of clean) kept[ear.end++ % kept.length] = v;
      filters.forEach((f, k) => {
        if (!f) return;
        const { a, b, c, was: m } = f;
        let sum = 0;
        for (const x of clean) {
          const y = a * (x - m[1]) + b * m[2] - c * m[3], z = a * (y - m[3]) + b * m[4] - c * m[5];
          m[1] = m[0]; m[0] = x; m[3] = m[2]; m[2] = y; m[5] = m[4]; m[4] = z;
          sum += z * z;
        }
        now[k] += (sum / clean.length - now[k]) * (1 - Math.exp(-clean.length / rate / 0.01));
        power[k] = Math.max(power[k], now[k]);
      });
    },
    seen() { if (!ear.fresh) now.fill(0); ear.fresh = false; power.set(now); },
    at(place) { const i = Math.floor(place), n = kept.length; return i < 0 ? 0 : lerp(kept[i % n], kept[(i + 1) % n], place - i); }, // the sound between two samples
  };
  return ear;
}

// Loudness as a height from 0 to 1, the same in a quiet and in a loud room: 0 is what is there all the time, 1 is the loudest of the last seconds.
function makeMeter(n) {
  const floor = new Float32Array(n).fill(NONE), since = new Float32Array(n), now = new Float32Array(n), height = new Float32Array(n);
  let top = -50, age = 1; // age: at the beginning it learns fast what is always there
  return { now, height, step(loud, dt, more) {
    const most = Math.max(...loud);
    age = Math.min(15, age + dt);
    for (let k = 0; k < n; k++) {
      if (loud[k] <= NONE + 5) continue; // the microphone is not running yet
      if (floor[k] === NONE) floor[k] = Math.min(loud[k], Math.max(-60, loud[k] - 12)); // the first sound may be music already
      floor[k] = lerp(floor[k], loud[k], Math.min(1, dt / (loud[k] < floor[k] ? 0.3 : age)));
    }
    top = most > top ? lerp(top, most, Math.min(1, dt / 0.12)) : top - 4 * dt; // one clap does not make everything else small
    top = Math.max(top, -50, Math.max(...floor) + 8); // less than that is silence, and stays small
    for (let k = 0; k < n; k++) {
      const from = Math.max(floor[k] + 3, top - 30);
      now[k] = clamp(clamp((loud[k] - from) / (top + 3 - from)) ** 1.5 * more); // 3 decibels of room for what is louder than anything before
      if (now[k] >= height[k]) { height[k] = now[k]; since[k] = 0; }
      else if ((since[k] += dt) > HOLD) height[k] = Math.max(now[k], height[k] * Math.exp(-dt / 0.25));
    }
  } };
}

export function makeSound() {
  const ear = makeEar(), whole = makeMeter(1), parts = makeMeter(N), line = new Float32Array(N).fill(1);
  const past = []; // the pictures of the last seconds on their way to the back, the newest first
  let phase = 0, pitch = 6, tint = 6, jumped = 1; // phase: how far they are on the way to the next layer. pitch: the strongest one, as a column. jumped: seconds since the line took a new shape at once

  // The newest sound as a line, 1 to 3 waves wide whatever the pitch, or high tones would be nothing but noise on 20 LEDs.
  // It begins where it fits best to the line before, so that the waves stand still and make ridges that run straight back.
  function wave() {
    const waves = 1 + pitch / 10, period = ear.rate / (100 * 2 ** (pitch / 3)), wide = waves * period / N, many = Math.max(1, Math.round(wide));
    let best = -Infinity, found;
    for (let back = 0; back < 3; back += 1 / 12) {
      const from = ear.end - 2 - (back + waves) * period, raw = new Float32Array(N + 2);
      for (let x = 0; x < N + 2; x++) for (let j = 0; j < many; j++) raw[x] += ear.at(from + (x - 1 + (j + 0.5) / many) * wide);
      const soft = line.map((_, x) => raw[x] + 2 * raw[x + 1] + raw[x + 2]), mean = soft.reduce((a, b) => a + b) / N, now = soft.map(v => v - mean);
      const fit = now.reduce((sum, v, x) => sum + v * (line[x] + 0.3 * Math.sin((x - 9.5) / N * waves * 2 * Math.PI)), 0) / (Math.hypot(...now) || 1);
      if (fit > best) { best = fit; found = now; }
    }
    return even(found);
  }
  function even(v) { const high = Math.max(...v.map(Math.abs)) || 1; return v.map(a => a / high); } // the highest point is 1

  function step(dt, more) {
    if (!ear.fresh) ear.power.fill(0); // the microphone is off
    const power = Array.from(ear.power, decibels), before = whole.height[0];
    whole.step([decibels(ear.power.reduce((a, b) => a + b))], dt, more);
    parts.step(power.map((v, k) => (v > NONE ? v + k * 0.8 : v)), dt, more); // high tones are weaker in nearly every sound
    ear.seen();
    const [loud] = whole.now;
    jumped += dt;
    ear.silent += dt;
    if (!loud) return;
    const k = power.indexOf(Math.max(...power)), [a, b, c] = [k - 1, k, k + 1].map(i => power[clamp(i, 0, N - 1)]), bend = a - 2 * b + c;
    pitch = lerp(pitch, clamp(k + (bend < 0 ? clamp((a - c) / 2 / bend, -0.5, 0.5) : 0), 0, N - 1), before < 0.1 ? 1 : Math.min(1, dt / 0.08)); // also between two columns
    tint = lerp(tint, pitch, Math.min(1, dt / 0.3));
    const jump = loud > 1.5 * before && jumped > HOLD, share = jump ? 1 : Math.min(1, dt / CALM) * loud / whole.height[0]; // a sudden sound is there at once
    if (jump) jumped = 0;
    const next = wave();
    line.set(even(line.map((v, x) => lerp(v, next[x], share))));
  }

  // The front picture: how bright an LED is, and what gives it its colour: how loud it is there (0 to 1) and the pitch (0 to 19)
  const LOOKS = {
    wave(x, y) {
      const at = i => 10 - 9 * whole.height[0] * line[clamp(i, 0, N - 1)], v = at(x), l = (v + at(x - 1)) / 2, r = (v + at(x + 1)) / 2; // reaches half way to its neighbours, so the line has no gaps
      return [clamp(1 - Math.max(0, Math.min(v, l, r) - y, y - Math.max(v, l, r))), Math.abs(y - 10) / 8, tint];
    },
    bands(x, y, front) {
      const at = i => 19 - 18 * parts.height[clamp(i, 0, N - 1)], v = at(x), low = front ? 19 : Math.max(v, (v + at(x - 1)) / 2, (v + at(x + 1)) / 2); // bars in front, behind them a landscape
      return [clamp(1 - Math.max(0, v - y, y - low)) * (front && y > v + 1.5 ? 0.35 : 1), (19 - y) / 17, x];
    },
    tube(x, y) {
      const [loud] = whole.height;
      return [clamp(1.4 - Math.abs(Math.hypot(x - 9.5, y - 9.5) - 0.8 - 8.5 * loud)), loud, tint];
    },
  };
  function picture({ look, paint }, one, hsv, front) { // as light, which can be added. What is given to an LED is not its light, see GAMMA in engine.js
    const out = new Float32Array(N * N * 3);
    for (let i = 0; i < N * N; i++) {
      const [level, loud, high] = (LOOKS[look] ?? LOOKS.wave)(i % N, Math.floor(i / N), front);
      if (level) (paint === 'one' ? one : paint === 'pitch' ? hsv(high / 24, 1, 1) : neon(loud)).forEach((v, c) => { out[i * 3 + c] = (v * level) ** GAMMA; });
    }
    return out;
  }

  return {
    hear: ear.hear,
    get silent() { return ear.silent; }, get height() { return whole.height[0]; }, get pitch() { return pitch; },
    draw(dt, options, one, hsv) { // red, green and blue from 0 to 1 for every LED
      step(dt, (options.more ?? 100) / 100);
      for (phase += dt * PACE; phase >= 1; phase--) past.unshift(picture(options, one, hsv, false));
      past.length = Math.min(past.length, N);
      const newest = picture(options, one, hsv, true), out = new Float32Array(N * N * N * 3);
      for (let z = 0; z < N; z++) { // each picture lies between two layers and lights both, so that it moves evenly
        const k = Math.floor(z - phase), share = z - phase - k, a = z ? past[k] : newest, b = z ? past[k + 1] : null, fade = z ? lerp(0.8, 0.5, z / 19) : 1; // the newest is the brightest
        if (a) for (let i = 0; i < N * N * 3; i++) if (a[i] || b?.[i]) out[z * N * N * 3 + i] = fade * (z ? a[i] * (1 - share) + (b?.[i] ?? 0) * share : a[i]) ** (1 / GAMMA);
      }
      return out;
    },
  };
}
