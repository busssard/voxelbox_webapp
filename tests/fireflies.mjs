// node tests/fireflies.mjs. Checks the preset Fireflies: the same steps as the Python program it comes from, who sees whom, the delay, the random walk, the colours and the time per picture.
// fireflies.json holds runs of that Python program (a swarm of phase oscillators with inertia, see the head of static/fireflies.js): the first state and the state after some steps, without the random walk.
import { readFileSync } from 'node:fs';
import { FIREFLIES } from '../static/fireflies.js';
import { PATTERNS } from '../static/patterns.js';

let seed = 1; // the same swarms in every run, so that chance cannot stop a publish
Math.random = () => { let a = seed += 0x6d2b79f5; a = Math.imul(a ^ a >>> 15, a | 1); a ^= a + Math.imul(a ^ a >>> 7, a | 61); return ((a ^ a >>> 14) >>> 0) / 2 ** 32; };
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
function hsv(h, s, v) { // as in engine.js
  h = (((h % 1) + 1) % 1) * 6;
  v = Math.min(1, Math.max(0, v));
  const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), u = v * (1 - s * (1 - f));
  return [[v, u, p], [q, v, p], [p, v, u], [p, q, v], [u, p, v], [v, p, q]][i % 6];
}
const preset = PATTERNS.find(p => p.id === 'fireflies'), sliders = Object.fromEntries(preset.options.map(o => [o.id, o]));
const DEFAULT = Object.fromEntries(preset.options.map(o => [o.id, o.default]));
function make(options = { ...DEFAULT }, clock = { now: () => 0 }) { // the preset with a view inside. Its clock stands still, so that a busy computer cannot make it leave out a step
  const said = [];
  const p = new Function('hsv', 'say', 'options', 'performance', FIREFLIES + `
;return { Swarm, frame, voxel, way, DT, STEPS, DEEP, EMBER, MOST, get swarm() { return swarm; }, put: s => { swarm = s; } };`)(hsv, text => said.push(text), options, clock);
  return Object.assign(p, { said, options });
}
const worst = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);
const QUIET = { coupling: 1, inertia: 0.3, range: 4, delay: 0.02, diffusion: 0 };
const { Swarm, DT, DEEP, EMBER, way } = make();
const swarmOf = (phase, place, own = phase.map(() => 6)) => { const s = new Swarm(phase.length); s.load(phase, own, own, place); return s; };

// 1. the same steps as the Python program
for (const run of JSON.parse(readFileSync(new URL('./fireflies.json', import.meta.url), 'utf8'))) {
  const s = new Swarm(run.phase.length);
  s.load(run.phase, run.pace, run.own, run.place);
  let steps = 0, off = 0;
  for (const then of run.then) {
    for (; steps < then.step; steps++) s.step(run.set);
    off = Math.max(off, worst(then.phase, s.phase), worst(then.pace, s.pace));
  }
  s.look(run.set.range);
  check(`as in Python: ${run.name}`, off < 1e-9 && s.pairs === run.pairs, `biggest difference ${off.toExponential(1)} after ${steps} steps, ${s.pairs} pairs`);
}

// 2. who sees whom, and what they do to each other
{
  const s = swarmOf([0, 1, 2], [1, 1, 1, 10, 10, 10, 19, 19, 19]), before = Float64Array.from(s.phase);
  s.step(QUIET);
  check('a firefly alone keeps exactly its own rhythm', s.seen[1] === 0 && s.phase[1] === before[1] + DT * s.own[1]);
  check('two see each other through the wall', s.pairs === 1 && s.seen[0] === 1 && s.seen[2] === 1 && Math.abs(s.far[0] - Math.sqrt(12)) < 1e-12, `${s.far[0].toFixed(3)} LEDs apart`);
}
{
  const s = swarmOf([0, 0.7], [5, 5, 5, 6, 5, 5]);
  s.step({ ...QUIET, delay: 0, coupling: 0 });
  check('each of a pair pulls the other, and as much', s.pull[0] === Math.sin(0.7) && s.pull[1] === -Math.sin(0.7));
  const late = swarmOf([0, 0], [5, 5, 5, 9, 5, 5]);
  for (let i = 0; i < 300; i++) late.step({ ...QUIET, coupling: 0, range: 5, delay: 0.25 });
  const back = (late.now - late.back(4, 0.25) / late.n + DEEP) % DEEP;
  check('light from 4 LEDs away with 0.25 s per LED is 1 s old', back === 125, `${back} steps`);
  check('the past is long enough for every slider', sliders.range.max * sliders.delay.max / DT <= DEEP - 2, `${sliders.range.max * sliders.delay.max / DT} of ${DEEP} steps`);
}

// 3. the random walk
{
  const s = new Swarm(600), from = Float64Array.from(s.place), D = 0.8;
  s.step({ ...QUIET, range: 0.5, diffusion: D });
  let squares = 0;
  for (let i = 0; i < from.length; i++) squares += way(s.place[i] - from[i]) ** 2;
  const part = squares / from.length / (2 * D * DT);
  check('one step of the walk is as wide as the diffusion says', Math.abs(part - 1) < 0.15, `${part.toFixed(2)} of 2 D dt`);
  for (let i = 0; i < 200; i++) s.step({ ...QUIET, range: 0.5, diffusion: 5 });
  check('nobody leaves the box', s.place.every(v => v >= 0 && v <= 20));
  const still = new Swarm(50), where = Float64Array.from(still.place);
  still.step(QUIET);
  check('without diffusion nobody moves', worst(where, still.place) === 0);
}

// 4. the pictures
{
  const p = make({ ...DEFAULT, count: 60 });
  for (let i = 0; i < 30; i++) p.frame(i / 30, 1 / 30);
  check('30 pictures are 125 steps', p.swarm.now === 125, `${p.swarm.now} steps`);
  p.frame(1, 0);
  check('a pause takes no step', p.swarm.now === 125);
  const first = p.swarm;
  Object.assign(p.options, { coupling: 2, range: 6, delay: 0.1, inertia: 1, diffusion: 1 });
  p.frame(1, 1 / 30);
  const kept = p.swarm === first;
  p.options.count = 100; p.frame(1, 1 / 30);
  check('only another number of fireflies starts a new swarm', kept && p.swarm !== first && p.swarm.n === 100);
  let lit = 0, dark = 0;
  for (let i = 0; i < 8000; i++) { const c = p.voxel(i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400)); if (c) lit++; else dark++; }
  check('an LED is lit only where a firefly is', lit > 50 && lit <= 100 && p.swarm.n === 100 && dark === 8000 - lit, `${lit} LEDs for 100 fireflies`);
  check('it says how much they blink together', /^Blinking together: \d+ %$/.test(p.said[0]), p.said[0]);
}
{
  const p = make({ ...DEFAULT, count: 2 });
  p.frame(0, 0);
  p.swarm.load([0, Math.PI], [6, 6], [6, 6], [3.5, 4.5, 5.5, 20, 0, 19.99]);
  p.frame(0, 0);
  const flash = p.voxel(3, 4, 5), ember = p.voxel(19, 0, 19), onBox = v => Math.round(255 * (v * 0.8) ** 2.2); // what engine.js makes of it at the usual brightness
  check('a flash is bright and a little white', Math.max(...flash) === 1 && Math.min(...flash) > 0.2, flash.map(v => v.toFixed(2)).join(' '));
  check('a dark firefly still glows on the box, so black means empty', Math.max(...ember) === Math.fround(EMBER) && onBox(EMBER) >= 1, `${onBox(EMBER)} of 255`);
  p.options.tint = '#0030a0'; p.frame(0, 0);
  const blue = p.voxel(3, 4, 5);
  check('another colour: a dark blue becomes a bright one', blue[2] === 1 && blue[0] < 0.3 && blue[1] > blue[0] && blue[1] < 0.6, blue.map(v => v.toFixed(2)).join(' '));
  check('green more than red, no blue to speak of', flash[1] > flash[0] && flash[0] > flash[2] && ember[1] > ember[0] && ember[0] > ember[2]);
}

// 5. what it is for: fireflies that move find a common rhythm where fireflies that sit still do not
{
  const together = diffusion => {
    const s = new Swarm(250);
    for (let i = 0; i < 40 * 125; i++) s.step({ coupling: 0.35, inertia: 0.3, range: 2, delay: 1 / 60, diffusion });
    return s.together();
  };
  const moving = together(2), still = together(0);
  check('moving helps to blink together', moving > 0.7 && still < 0.4, `${moving.toFixed(2)} moving, ${still.toFixed(2)} sitting still`);
  const found = Array.from({ length: 5 }, () => { // by chance, about one swarm in ten needs longer
    const s = new Swarm(300);
    for (let i = 0; i < 20 * 125; i++) s.step({ ...QUIET, diffusion: DEFAULT.diffusion });
    return s.together();
  });
  check('with the settings of the page most swarms find a common rhythm in 20 seconds', found.filter(v => v > 0.8).length >= 3, found.map(v => v.toFixed(2)).join(', '));
}

// 6. fast enough, also with every slider at its worst
{
  const p = make({ ...DEFAULT, count: sliders.count.max, range: sliders.range.max, delay: sliders.delay.max }, performance), times = [];
  for (let i = 0; i < 60; i++) {
    const start = performance.now();
    p.frame(i / 30, 3 / 30); // the speed slider at 3
    for (let v = 0; v < 8000; v++) p.voxel(v % 20, Math.floor(v / 20) % 20, Math.floor(v / 400));
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  check('fast enough for 30 pictures per second', times[54] < 25, `${times[30].toFixed(1)} ms in the middle, 9 of 10 below ${times[54].toFixed(1)} ms, with ${sliders.count.max} fireflies that all see each other`);
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
