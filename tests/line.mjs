// node tests/line.mjs. Checks the preset One line: every way is one connected line inside the box, visits no LED twice where that is promised, fills what it promises,
// ends calmly, the next pattern follows, nothing flashes, and the time per picture.
import { LINE } from '../static/line.js';
import { PATTERNS } from '../static/patterns.js';

let seed = 1; // the same random walks in every run, so that chance cannot stop a publish
Math.random = () => { let a = seed += 0x6d2b79f5; a = Math.imul(a ^ a >>> 15, a | 1); a ^= a + Math.imul(a ^ a >>> 7, a | 61); return ((a ^ a >>> 14) >>> 0) / 2 ** 32; };
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
function hsv(h, s, v) { // as in engine.js
  h = (((h % 1) + 1) % 1) * 6;
  v = Math.min(1, Math.max(0, v));
  const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), u = v * (1 - s * (1 - f));
  return [[v, u, p], [q, v, p], [p, v, u], [p, q, v], [u, p, v], [v, p, q]][i % 6];
}
const preset = PATTERNS.find(p => p.id === 'line'), DEFAULT = Object.fromEntries(preset.options.map(o => [o.id, o.default]));
function make(set = {}) { // the preset with a view inside
  const options = { ...DEFAULT, ...set }, said = [];
  return Object.assign(new Function('hsv', 'say', 'options', LINE + `
;return { WAYS, ORDER, REST, LEAVE, DARK, frame, voxel, goal, now, state: () => ({ way, head, tail, rested, place }) };`)(hsv, text => said.push(text), options), { options, said });
}
const { WAYS, ORDER } = make(), DT = 1 / 30;

check('every pattern can be chosen', preset.options[0].choices.map(([id]) => id).join() === ['all', ...ORDER].join(), ORDER.join(', '));

check('the small picture shows a finished pattern', preset.thumb.code !== LINE && preset.thumb.code.includes('head = way.length;'));

// 1. the ways. Steps go to one of the 6 LEDs right beside, never over an edge or a corner
const PROMISE = { hilbert: 8000, walk: 8000, large: 379, spiral: 2190, zigzag: 2110 }; // these never come back to an LED, and visit so many. The others may cross their own way
for (const kind of ORDER) {
  const way = WAYS[kind].make(), size = WAYS[kind].thick ?? 1, leds = new Set(way.map(p => p.join())).size;
  const near = way.every((p, i) => !i || p.reduce((s, v, k) => s + Math.abs(v - way[i - 1][k]), 0) === 1), inside = way.every(p => p.every(v => Number.isInteger(v) && v >= 0 && v + size <= 20));
  const span = [0, 1, 2].map(k => Math.max(...way.map(p => p[k])) + size - Math.min(...way.map(p => p[k])));
  check(`${kind}: one connected line inside the box`, near && inside && Math.min(...span) >= 17, `${way.length} steps, ${leds} LEDs, ${span.join(' x ')} large`);
  if (PROMISE[kind]) check(`${kind}: no LED twice`, leds === way.length && leds === PROMISE[kind]);
}
check('60 random walks, each finds all LEDs', Array.from({ length: 60 }, () => new Set(WAYS.walk.make().map(p => p.join())).size).every(n => n === 8000));

// 2. all in turn: each one grows, rests, runs out from its start, then the next one. No picture may change much of the light at once
{
  const p = make(), order = [], took = [], light = () => p.now.reduce((a, v) => a + v, 0);
  let last = -1, since = 0, jump = 0, before = 0, dark = 0, worst = 0;
  const ms = [], total = ORDER.reduce((s, k) => s + WAYS[k].seconds + p.REST + p.LEAVE + p.DARK, 0);
  for (let n = 0; n < (total + 3) / DT; n++) {
    const start = performance.now();
    p.frame(n * DT, DT);
    ms.push(performance.now() - start);
    const { place } = p.state(), now = light();
    if (place !== last) { if (last >= 0) { took.push(((n - since) * DT).toFixed(0)); dark = Math.max(dark, before); } order.push(ORDER[place]); last = place; since = n; }
    jump = Math.max(jump, Math.abs(now - before)); worst = Math.max(worst, now); before = now;
  }
  check('all patterns follow each other', order.join() === [...ORDER, ORDER[0]].join(), `${took.join(', ')} seconds each`);
  check('each says one sentence', p.said.length === ORDER.length + 1 && p.said.every(t => t.length > 20 && t.length < 90));
  check('the box is dark in between', dark < worst * 0.01, `${(100 * dark / worst).toFixed(2)} % of the most light`);
  check('calm: the light of the whole box never jumps', jump < worst * 0.05, `at most ${(100 * jump / worst).toFixed(1)} % of the most light in one picture`);
  ms.sort((a, b) => a - b);
  check('fast enough', ms[ms.length >> 1] < 8, `${ms[ms.length >> 1].toFixed(2)} ms in the middle, ${ms.at(-1).toFixed(0)} ms when a pattern begins`);
}

// 3. the settings
{
  const p = make({ kind: 'spiral', long: 10 });
  let most = 0;
  for (let n = 0; n < 60 / DT; n++) { p.frame(n * DT, DT); const { head, tail } = p.state(); most = Math.max(most, head - tail); }
  check('a short line keeps its length, and begins again', most < 2190 * 0.1 + 5 && p.said.length === 2, `${most.toFixed(0)} of 2190 steps`);
  for (const paint of ['rainbow', 'one', 'two']) {
    const q = make({ kind: 'koch', paint, tint: '#0000ff', tint2: '#ff0000' });
    for (let n = 0; n < 20 / DT; n++) q.frame(n * DT, DT);
    const sum = [0, 1, 2].map(k => q.now.reduce((a, v, i) => a + (i % 3 === k ? v : 0), 0));
    check(`colours: ${paint}`, paint === 'rainbow' ? sum[0] > 1 && sum[1] > 1 : paint === 'one' ? sum[2] > 5 * sum[0] : sum[2] > sum[1] && sum[0] > 2 * sum[1], sum.map(v => v.toFixed(0)).join(' '));
  }
  const r = make({ kind: 'hilbert' });
  for (let n = 0; n < 5 / DT; n++) r.frame(n * DT, DT);
  r.options.kind = 'koch';
  for (let n = 0; n < 2 / DT; n++) r.frame(n * DT, DT);
  check('another pattern begins at once when it is chosen', ORDER[r.state().place] === 'koch');
  const still = Float32Array.from(r.now), { head } = r.state();
  r.frame(9, 0);
  check('a pause stands still', r.state().head === head && r.now.every((v, i) => v === still[i]));
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
