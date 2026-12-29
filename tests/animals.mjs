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
  const p = new Function('hsv', 'say', 'options', preset.code + `
;return { frame, voxel, touch, key, release, aim, light, ${inside} };`)(hsv, text => said.push(text), options);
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
function hsv(h, s, v) { // as in engine.js
  h = (((h % 1) + 1) % 1) * 6;
  v = Math.min(1, Math.max(0, v));
  const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), u = v * (1 - s * (1 - f));
  return [[v, u, p], [q, v, p], [p, v, u], [p, q, v], [u, p, v], [v, p, q]][i % 6];
}
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const turned = (a, b) => Math.abs(((a - b) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);

// A flash is a change of a tenth of the full brightness and back. More than three per second on a quarter of the picture could cause a seizure (WCAG 2.3.1). Seen from three sides.
const SHINE = [0.2126, 0.7152, 0.0722].map(share => Float32Array.from({ length: 1025 }, (_, i) => share * (BRIGHT * i / 1024) ** LINEAR)); // how bright each colour looks
function flashes() {
  const eyes = [0, 1, 2].map(() => ({ low: new Float32Array(400).fill(9), high: new Float32Array(400).fill(-9), way: new Int8Array(400), turns: Array.from({ length: 400 }, () => []), shine: new Float32Array(400) }));
  const f = { worst: 0, look(light, t) {
    for (const e of eyes) e.shine.fill(0);
    for (let i = 0; i < 8000; i++) {
      let v = 0;
      for (let k = 0; k < 3; k++) v += SHINE[k][Math.min(1, Math.max(0, light[i * 3 + k])) * 1024 | 0];
      if (!v) continue;
      const x = i % 20, y = Math.floor(i / 20) % 20, z = Math.floor(i / 400);
      eyes[0].shine[x + y * 20] += v; eyes[1].shine[z + y * 20] += v; eyes[2].shine[x + z * 20] += v; // from the front, the side and above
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

// Bathtub
{
  const bath = (seed, options) => make('bathtub', seed, options, 'ducks, foam, soap, drops, high, rise, lean, flow, dent, level');
  const sum = p => p.high.reduce((s, v) => s + v, 0), size = p => Math.max(...p.high.map(Math.abs));

  const still = bath(1); // only the water: a push runs to the other side, the amount stays the same, and it comes to rest
  still.dent(3, 9, 28, 1.6);
  let there = 0, first = 0, most = 0;
  for (let i = 1; i <= 90; i++) { still.flow(DT); const v = Math.abs(still.level(17, 9)); if (!first && v > 0.05) first = i * DT; there = Math.max(there, v); most = Math.max(most, Math.abs(sum(still))); }
  for (let i = 0; i < 900; i++) still.flow(DT);
  check('Bathtub: a push reaches the other side and comes to rest', first > 0.8 && first < 2.5 && there > 0.1 && size(still) < 0.03, `there after ${first.toFixed(1)} s, ${there.toFixed(2)} LEDs high, after 33 s at most ${size(still).toFixed(3)}`);
  for (let i = 0; i < 900; i++) still.flow(DT, 0.28, 0);
  check('Bathtub: in a tilted tub the water stands higher on one side', still.level(18, 9) > 2 && still.level(1, 9) < -2 && Math.abs(sum(still)) < 0.1, `${still.level(1, 9).toFixed(1)} and ${still.level(18, 9).toFixed(1)} LEDs`);

  const out = [-9, ''], step = [0, 0], near = [9, '']; // two minutes with waves, pushed ducks, tilting and everything at once
  let worst = 0, high = 0, sink = 0;
  for (const [seed, count] of [[1, 3], [2, 5], [3, 1], [4, 4]]) {
    const p = bath(seed, { ducks: count }), flash = flashes();
    let before = [];
    const each = t => {
      const now = p.ducks.map(d => [d.x, d.y, d.z, d.yaw, d.nod, d.roll]);
      p.ducks.forEach((d, i) => {
        const beside = Math.max(1 - (d.x - d.r), d.x + d.r - 18, 1 - (d.z - d.r), d.z + d.r - 18);
        if (beside > out[0]) out.splice(0, 2, beside, `duck ${i + 1} of ${count} after ${t.toFixed(1)} s`);
        for (const o of p.ducks.slice(i + 1)) { const room = (Math.hypot(d.x - o.x, d.z - o.z)) / (d.r + o.r); if (room < near[0]) near.splice(0, 2, room, `after ${t.toFixed(1)} s`); }
        high = Math.max(high, d.y); sink = Math.min(sink, d.y);
        if (before[i]) { step[0] = Math.max(step[0], far(now[i].slice(0, 3), before[i].slice(0, 3))); step[1] = Math.max(step[1], ...[3, 4, 5].map(k => turned(now[i][k], before[i][k]))); }
      });
      before = now;
      most = Math.max(most, Math.abs(sum(p)));
      flash.look(p.light, t);
    };
    for (let s = 0; s < 30; s++) {
      if (s % 5 === 1) p.press([3 + s % 13, 0, s % 11 + 4], [3 + s % 13, 19, s % 11 + 4], 0.2, each);
      if (s % 7 === 2) for (let i = 0; i < 20; i++) { p.touch({ from: [3 + i * 0.7, 0, s % 11 + 4], to: [3 + i * 0.7, 19, s % 11 + 4], on: true }); p.run(DT, each); }
      if (s % 7 === 2) p.touch({ on: false });
      if (s % 9 === 4) { const d = p.ducks[s % count]; p.press([d.x, 0, d.z], [d.x, 19, d.z], 0.8, each); }
      if (s % 8 === 3) { const name = ['left', 'up', 'right', 'down'][s >> 3 & 3]; p.key(name); p.run(1, each); p.release(name); }
      if (s === 17 || s === 18) p.key('space');
      p.run(0.6, each);
    }
    worst = Math.max(worst, flash.worst);
    p.run(25);
    if (!p.ducks.every(d => Math.abs(d.y - p.level(d.x, d.z)) < 0.8 && Math.abs(d.nod) < 0.3 && Math.abs(d.roll) < 0.3)) check('Bathtub: the ducks float upright again', false, `${count} ducks`);
  }
  check('Bathtub: the water keeps its amount', most < 0.5, `at most ${most.toFixed(3)} of ${18 * 18 * 6} LEDs too many or too few`);
  check('Bathtub: the ducks stay in the tub and beside each other', out[0] < 0.6 && near[0] > 0.55, `at most ${out[0].toFixed(2)} LEDs into the edge (${out[1]}), at least ${(near[0] * 100).toFixed(0)} % of their distance ${near[1]}`);
  check('Bathtub: a duck that is pressed under pops up again', sink < -3 && high > 0.8 && high < 7, `from ${sink.toFixed(1)} to ${high.toFixed(1)} LEDs`);
  check('Bathtub: nothing jumps', step[0] < 0.9 && step[1] < 0.35, `at most ${step[0].toFixed(2)} LEDs and ${(step[1] * 57.3).toFixed(0)} degrees from picture to picture`);
  calm('Bathtub', worst);

  const p = bath(5, { ducks: 3 }), small = p.ducks; // what people do
  p.run(3);
  const d = small[2], before = [d.x, d.z];
  for (let i = 0; i <= 15; i++) { const x = d.x - 3 + i * 0.4, line = { from: [x, 0, before[1] + 2.4], to: [x, 19, before[1] + 2.4] }; p.touch({ ...line, on: true }); p.run(DT); }
  p.touch({ on: false }); p.run(0.5);
  const pushed = d.x - before[0];
  p.touch({ from: [2, 4, 10], to: [2, 4, 19.5], on: true }); p.touch({ on: false }); p.run(1.5);
  const runs = p.drops.length > 3;
  p.run(12);
  const closes = p.drops.length < 3;
  p.aim({ x: 1 }); p.run(6);
  const tilted = p.lean[0] > 0.25 && p.level(18, 9) > 1.5;
  p.aim({ x: 0.5 }); p.key('left'); p.run(1.5); const other = p.lean[0] < -0.2; p.release('left'); p.run(2);
  check('Bathtub: pushing, the water tap, keys and knobs', pushed > 0.7 && runs && closes && tilted && other && Math.abs(p.lean[0]) < 0.01, `a duck goes ${pushed.toFixed(1)} LEDs along`);
}

// Tiger and lion
{
  const cat = (seed, options) => make('cage', seed, options, 'bones, pose, paws, bone, place, misfit, rings, wet, build, mark, settled, on, BODY, LEG, NECK, FACE, TAIL, get act() { return act; }, get stage() { return stage; }, get pace() { return pace; }, get length() { return run; }, get asleep() { return sleepy; }');
  const STATES = ['rest', 'circle', 'pace', 'eat', 'drink'];
  const worst = { fast: [0, ''], bone: [0, ''], out: [-9, ''], slide: [0, ''], air: 0, lights: [0, ''], reach: [0, ''] };
  const more = (what, v, text) => { if (v > worst[what][0]) worst[what] = [v, text]; };
  function watch(p, label) { // looks at every picture: joints, lengths, paws and LEDs
    let before = null, was = null, ground = [];
    return t => {
      const { bones: b } = p, where = `${label} after ${t.toFixed(1)} s`, points = [...b.spine, ...b.legs.flat(), b.base, b.head, b.nose, ...b.tail];
      if (before) points.forEach((q, i) => more('fast', far(q, before[i]) / DT, `point ${i}, ${where}`));
      before = points;
      for (const [j, k, f] of b.legs) { more('bone', Math.abs(far(j, k) - p.LEG), `a leg, ${where}`); more('bone', Math.abs(far(k, f) - p.LEG), `a leg, ${where}`); }
      more('bone', Math.abs(far(b.base, b.head) - p.NECK), `the neck, ${where}`); more('bone', Math.abs(far(b.head, b.nose) - p.FACE), `the head, ${where}`);
      b.tail.slice(1).forEach((q, i) => more('bone', Math.abs(far(q, b.tail[i]) - p.TAIL), `the tail, ${where}`));
      points.forEach(([x, h, z], i) => more('out', Math.max(-x, x - 19, -z, z - 19, -h), `point ${i}, ${where}`));
      p.paws.forEach((paw, i) => {
        if (!paw.air && ground[i]) { more('slide', far(paw.at, ground[i]), where); more('reach', far(b.legs[i][2], [paw.at[0], 0.4, paw.at[2]]), where); }
        ground[i] = paw.air ? null : [...paw.at];
      });
      worst.air = Math.max(worst.air, p.paws.filter(paw => paw.air).length);
      if (was) { let change = 0; for (let i = 0; i < 24000; i++) change += Math.abs(p.light[i] - was[i]); more('lights', change, where); }
      was = p.light.slice();
    };
  }
  // from everything to everything else, once when it is there and once somewhere on the way
  let pairs = 0, seed = 0, late = 0;
  const lost = [];
  for (const from of STATES) for (const to of STATES) if (from !== to) for (const early of [30, 0.4 + (seed * 1.37) % 11]) {
    const p = cat(++seed, { does: from, animal: seed % 2 ? 'tiger' : 'lion' }), each = watch(p, `${from} to ${to}`);
    for (let i = 0; i < early * 10 && !(early === 30 && p.stage === 'do' && i > 50); i++) p.run(0.1, each);
    p.options.does = to;
    let t = 0;
    while (t < 40 && !(p.act === to && p.stage === 'do')) { p.run(0.1, each); t += 0.1; }
    p.run(2.5, each);
    late = Math.max(late, t); pairs++;
    if (t >= 40) lost.push(`${from} to ${to}, seed ${seed}`);
  }
  check('Cat: gets from everything to everything else', !lost.length, lost[0] ?? `${pairs} changes, half of them while it was still busy with the one before, after ${late.toFixed(0)} s at the latest`);

  const flash = flashes(), own = cat(100), seen = new Set(), all = watch(own, 'by itself'); // four minutes by itself
  let longest = 0, same = 0, last = '';
  own.run(240, t => { all(t); flash.look(own.light, t); seen.add(own.act); if (own.act === last) same += DT; else { longest = Math.max(longest, same); same = 0; last = own.act; } });
  check('Cat: by itself it does everything', STATES.every(s => seen.has(s)) && longest < 70, `${[...seen].join(', ')}, nothing for longer than ${longest.toFixed(0)} s`);

  const text = ([v, w], n = 2) => `${v.toFixed(n)} (${w})`;
  check('Cat: no joint moves too fast', worst.fast[0] < 22, `at most ${text(worst.fast, 1)} LEDs per second`);
  check('Cat: bones keep their length', worst.bone[0] < 0.02, `at most ${text(worst.bone, 3)} LEDs`);
  check('Cat: it stays in the cage', worst.out[0] < 0.5, `at most ${text(worst.out)} LEDs outside`);
  check('Cat: paws on the ground stay where they are', worst.slide[0] < 1e-6 && worst.reach[0] < 0.05 && worst.air <= 2, `they slide ${text(worst.slide, 3)} LEDs, the legs miss them by ${text(worst.reach, 3)}, at most ${worst.air} in the air`);
  check('Cat: the picture never changes at once', worst.lights[0] < 260, `at most ${text(worst.lights, 0)} of 24000 lights`);
  calm('Cat', flash.worst);

  // what it is good at: the walk, the bone, the water, the bed
  const w = cat(7, { does: 'circle' }), steps = [0, 0, 0, 0], order = [];
  w.run(15);
  const start = w.length, up = w.paws.map(() => false);
  let turn = 0, course = w.on(w.length)[2];
  w.run(20, () => { w.paws.forEach((paw, i) => { if (paw.air && !up[i]) { steps[i]++; order.push(i); } up[i] = paw.air; }); const now = w.on(w.length)[2]; turn += Math.atan2(Math.sin(now - course), Math.cos(now - course)); course = now; });
  const walked = w.length - start, regular = order.every((v, i) => i < 4 || v === order[i - 4]);
  check('Cat: four paws in turn, in a circle', regular && Math.min(...steps) > 10 && Math.abs(turn) > 2 * Math.PI, `${steps.join(', ')} steps on ${walked < 0 ? 'a way' : walked.toFixed(0) + ' LEDs'}, ${Math.abs(turn / 2 / Math.PI).toFixed(1)} times around`);
  const there = [], from = { from: [9.5, 0, 9.5], to: [9.5, 19, 9.5] };
  for (let n = 1; n < 6; n++) {
    const p = cat(20 + n), line = (x, z) => ({ from: [x, 0, z], to: [x, 19, z] }), tap = (x, z) => { p.touch({ ...line(x, z), on: true }); p.touch({ ...line(x, z), on: false, tap: true }); };
    const until = (name, more = 0) => { let t = 0; while (t < 40 && !(p.act === name && p.stage === 'do')) { p.run(0.1); t += 0.1; } p.run(more); return t < 40; };
    p.run(n * 2.3);
    tap(p.bone.x, p.bone.z);
    const eats = until('eat', 4), [mx, mh, mz] = p.bones.nose, at = Math.hypot(mx - p.bone.x, mz - p.bone.z), lies = p.pose.front.v < 2.2 && p.pose.back.v < 2.2;
    tap(17, 17);
    const drinks = until('drink', 3), [dx, dh, dz] = p.bones.nose, wet = p.wet(dx, dz) && p.pose.back.v > 4.5;
    const laps = p.rings.length;
    const [x, z] = [[5, 14], [15, 5], [9, 9], [3, 9], [12, 3]][n - 1];
    tap(x, z);
    const comes = until('come', 0.5), near = Math.hypot(p.bones.nose[0] - x, p.bones.nose[2] - z);
    there.push({ eats: eats && at < 1.6 && mh < 2.4 && lies, drinks: drinks && wet && dh < 1.8 && laps > 0, comes: comes && near < 3.6, text: `bone ${at.toFixed(1)} LEDs, ${mh.toFixed(1)} high, water ${dh.toFixed(1)} high, place ${near.toFixed(1)} LEDs` });
  }
  for (const what of ['eats', 'drinks', 'comes']) check(`Cat: it ${what} when one taps`, there.every(o => o[what]), there.map(o => o.text)[there.findIndex(o => !o[what])] ?? there[0].text);

  const flat = cat(41); // the page looks almost from the side: 1 LED down on 5 LEDs to the back
  const pointed = [[flat.bone.x, 0.75, flat.bone.z, 'eat'], [16.5, 0.5, 16.5, 'drink'], [10, 0, 8, 'come']].map(([x, h, z, act]) => {
    const line = { from: [x, 18.5 - h - (z + 0.5) / 5, -0.5], to: [x, 19.5, z + (1 + h) * 5] };
    flat.touch({ ...line, on: true }); flat.touch({ ...line, on: false, tap: true }); flat.run(0.1);
    return flat.act;
  });
  check('Cat: it knows what one points at, also in the flat view of the page', pointed.join() === 'eat,drink,come', pointed.join(', '));

  const p = cat(40, { does: 'rest' }), old = [p.bone.x, p.bone.z]; // the bone can be moved, and the cat goes after it
  p.run(12);
  const sleeps = p.asleep && p.pose.front.v < 2.1;
  for (let i = 0; i <= 20; i++) { p.touch({ from: [old[0] + i * 0.4, 0, old[1] + i * 0.2], to: [old[0] + i * 0.4, 19, old[1] + i * 0.2], on: true }); p.run(DT); }
  p.touch({ ...from, on: false, tap: false }); p.run(1);
  const moved = far([p.bone.x, p.bone.z], [old[0] + 8, old[1] + 4]) < 0.7;
  let t = 0;
  while (t < 40 && !(p.act === 'eat' && p.stage === 'do')) { p.run(0.1); t += 0.1; }
  p.run(4);
  check('Cat: the bone can be moved, and the cat goes there', sleeps && moved && Math.hypot(p.bones.nose[0] - p.bone.x, p.bones.nose[2] - p.bone.z) < 1.8, `after ${t.toFixed(0)} s`);
  p.key('left'); p.run(0.5); p.release('left'); p.run(0.2);
  const x = p.mark.x;
  p.key('space'); p.run(0.1);
  const calls = p.act === 'come' && x < 6;
  p.aim({ x: 1, y: 0 }); p.key('space'); p.run(0.1);
  check('Cat: keys and knobs do the same', calls && p.act === 'drink');
}

for (const [id, list] of Object.entries(times)) {
  list.sort((a, b) => a - b);
  check(`${id}: fast enough for 30 pictures per second`, list[list.length >> 1] < 12, `${list[list.length >> 1].toFixed(1)} ms in the middle, 99 of 100 below ${list[list.length * 0.99 | 0].toFixed(1)} ms`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
