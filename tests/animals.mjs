// node tests/animals.mjs. Checks the presets with animals: they stay whole and inside of the box, eat, come, and hide, nothing jumps, nothing flashes, and it is fast enough.
import { PATTERNS } from '../static/patterns.js';

const DT = 1 / 30, LINEAR = 2.2, BRIGHT = 0.8; // as in engine.js
const times = {};
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
function chance(seed) { // the same in every run, so that luck cannot stop a publish
  Math.random = () => { let a = seed += 0x6d2b79f5; a = Math.imul(a ^ a >>> 15, a | 1); a ^= a + Math.imul(a ^ a >>> 7, a | 61); return ((a ^ a >>> 14) >>> 0) / 2 ** 32; };
}
function make(id, seed, options = {}, inside = '') { // a preset with a view inside
  const preset = PATTERNS.find(p => p.id === id), said = [];
  chance(seed);
  options = { ...Object.fromEntries(preset.options.map(o => [o.id, o.default])), ...options };
  const p = new Function('say', 'options', preset.code + `
;return { frame, voxel, touch, key, release, aim, light, ${inside} };`)(text => said.push(text), options);
  let t = 0;
  const run = (seconds, each = () => {}) => {
    for (let i = Math.round(seconds / DT); i > 0; i--) {
      const start = performance.now();
      p.frame(t += DT, DT);
      (times[id] ??= []).push(performance.now() - start);
      each(t);
    }
  };
  const press = (from, to, seconds, each) => { p.touch({ from, to, on: true, tap: false }); run(seconds, each); p.touch({ from, to, on: false, tap: seconds < 0.35 }); };
  return Object.assign(p, { said, options, run, press });
}
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const turned = (a, b) => Math.abs(((a - b) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);

// A flash is a change of a tenth of the full brightness and back. More than three per second on a quarter of the picture could cause a seizure (WCAG 2.3.1). Seen from three sides.
function flashes() {
  const eyes = [(x, y) => x + y * 20, (x, y, z) => z + y * 20, (x, y, z) => x + z * 20].map(cell => ({ cell, low: new Float32Array(400).fill(9), high: new Float32Array(400).fill(-9), way: new Int8Array(400), turns: Array.from({ length: 400 }, () => []), shine: new Float32Array(400) }));
  const f = { worst: 0, look(light, t) {
    for (const e of eyes) e.shine.fill(0);
    for (let i = 0; i < 8000; i++) {
      let v = 0;
      for (let k = 0; k < 3; k++) if (light[i * 3 + k] > 0) v += [0.2126, 0.7152, 0.0722][k] * (BRIGHT * light[i * 3 + k]) ** LINEAR;
      if (v) for (const e of eyes) e.shine[e.cell(i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400))] += v;
    }
    for (const { low, high, way, turns, shine } of eyes) {
      for (let i = 0; i < 400; i++) {
        const v = Math.min(1, shine[i]);
        low[i] = Math.min(low[i], v); high[i] = Math.max(high[i], v);
        if (way[i] >= 0 && high[i] - v >= 0.1) { way[i] = -1; low[i] = v; turns[i].push(t); } else if (way[i] <= 0 && v - low[i] >= 0.1) { way[i] = 1; high[i] = v; turns[i].push(t); }
        while (turns[i][0] < t - 1) turns[i].shift();
      }
      f.worst = Math.max(f.worst, turns.filter(list => list.length > 6).length / 400);
    }
  } };
  return f;
}
const calm = (name, worst) => check(`${name}: no flashes`, worst < 0.15, `at most ${(worst * 100).toFixed(1)} % of the picture flash more than three times in a second, 25 % would be too much`);

// Fish tank
{
  const tank = (seed, options) => make('fishtank', seed, options, 'fish, food, nose, finger, high, get clock() { return clock; }');
  const out = [-9, ''], step = [0, 0];
  let small = 0, worst = 0;
  for (const [seed, count, day] of [[1, 13, 'day'], [2, 20, 'turns'], [3, 3, 'night'], [4, 13, 'turns']]) { // a minute each, with food, a finger and knocks
    const p = tank(seed, { fish: count, light: day }), flash = flashes();
    let before = [], was = null;
    const each = t => {
      for (const f of p.fish) for (const end of [f.kind.long / 2, -f.kind.long / 2]) {
        const at = p.nose(f, end), beside = Math.max(...at.map((v, i) => (i === 1 ? Math.max(1 - v, v - 18.5) : Math.max(-v, v - 19))));
        if (beside > out[0]) out.splice(0, 2, beside, `${f.name} after ${t.toFixed(1)} s`);
      }
      const now = p.fish.map(f => [...f.at, f.yaw]);
      if (before.length === now.length) now.forEach((v, i) => { step[0] = Math.max(step[0], far(v.slice(0, 3), before[i].slice(0, 3))); step[1] = Math.max(step[1], turned(v[3], before[i][3])); });
      before = now;
      flash.look(p.light, t);
      if (was) { let change = 0; for (let i = 0; i < 24000; i++) change += Math.abs(p.light[i] - was[i]); small = Math.max(small, change); }
      was = p.light.slice();
    };
    for (let s = 0; s < 60; s++) {
      if (s % 13 === 5) p.press([s % 20, 8, -0.5], [s % 20, 9, 19.5], 0.1, each);
      if (s % 20 === 10) p.touch({ from: [19.5, 9, s % 17], to: [-0.5, 9, 9], on: true, tap: false });
      if (s % 20 === 16) p.touch({ from: [19.5, 9, 9], to: [-0.5, 9, 9], on: false, tap: false });
      if (s === 38) for (let i = 0; i < 3; i++) p.press([4, 9, -0.5], [4, 9, 19.5], 0.1, each);
      p.run(1, each);
    }
    worst = Math.max(worst, flash.worst);
    if (p.fish.length !== count) check('Fish tank: the number of fish', false, p.fish.length);
  }
  check('Fish tank: every fish stays whole and inside of the water', out[0] < 0.7, `the nearest to a wall is ${(-out[0]).toFixed(2)} LEDs away, ${out[1]}`);
  check('Fish tank: nothing jumps', step[0] < 0.6 && step[1] < 0.3 && small < 400, `at most ${step[0].toFixed(2)} LEDs and ${(step[1] * 57.3).toFixed(0)} degrees from picture to picture`);
  calm('Fish tank', worst);

  const eaten = [1, 2, 3, 4, 5, 6, 7, 8].map(seed => { // food falls where one taps, and somebody eats all of it
    const p = tank(seed, { light: 'day' }), x = 3 + seed * 1.7, z = 17 - seed * 1.7;
    p.run(2);
    p.press([x, 8, z - 5], [x, 9, z + 5], 0.1);
    const there = p.food.length === 6 && p.food.every(f => Math.hypot(f.at[0] - x, f.at[2] - z) < 3 && f.at[1] < 3);
    let t = 0;
    while (p.food.length && t < 30) { p.run(0.1); t += 0.1; }
    return there ? t : 99;
  });
  check('Fish tank: food falls where one taps and is eaten', Math.max(...eaten) < 25, `after ${Math.min(...eaten).toFixed(0)} to ${Math.max(...eaten).toFixed(0)} seconds`);

  const looking = [1, 2, 3, 4, 5, 6].map(seed => { // a finger that stays: they come and look at it
    const p = tank(seed), at = [[4, 9, -0.5], [19.5, 7, 12], [9, 12, 19.5]][seed % 3];
    p.run(3);
    p.press(at, at.map(v => 19 - v), 7);
    return p.fish.filter(f => f.name !== 'ray' && far(p.nose(f), p.finger.at) < 7 && turned(Math.atan2(p.finger.at[2] - f.at[2], p.finger.at[0] - f.at[0]), f.yaw) < 0.8).length / (p.fish.length - 1);
  });
  check('Fish tank: they come to a finger that stays', Math.min(...looking) >= 0.6, `at least ${(Math.min(...looking) * 100).toFixed(0)} % look at it after 7 seconds`);

  const p = tank(5), at = [9.5, 9, -0.5], to = [9.5, 9, 19.5]; // two taps are food, the third makes it a knock
  p.run(3);
  p.press(at, to, 0.1); p.press(at, to, 0.1);
  const brave = p.fish.every(f => !f.fear);
  p.press(at, to, 0.1);
  const afraid = p.fish.every(f => f.fear > 0);
  p.run(2);
  const swarm = p.fish.filter(f => f.name === 'small'), fast = swarm.reduce((s, f) => s + f.pace, 0) / swarm.length > 4;
  p.press(at, to, 0.1); p.press(at, to, 0.1); p.press(at, to, 0.1); // hammering does not keep them in fear
  p.run(5);
  check('Fish tank: three quick knocks frighten them, for a moment', brave && afraid && fast && p.fish.every(f => !f.fear));

  const k = tank(6); // the same with keys and with a MIDI knob
  k.run(1); k.key('left'); k.run(0.5); k.release('left');
  const moved = k.finger.at[0];
  k.run(0.5);
  const stays = k.finger.at[0] === moved && moved < 7;
  k.key('space');
  const fed = k.food.length === 6 && k.food.every(f => Math.abs(f.at[0] - moved) < 2);
  k.aim({ x: 1 });
  check('Fish tank: keys and knobs do the same', stays && fed && k.finger.at[0] === 18 && k.finger.at[1] === 9.5);
}

for (const [id, list] of Object.entries(times)) {
  list.sort((a, b) => a - b);
  check(`${id}: fast enough for 30 pictures per second`, list[list.length >> 1] < 12, `${list[list.length >> 1].toFixed(1)} ms in the middle, 99 of 100 below ${list[list.length * 0.99 | 0].toFixed(1)} ms`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
