// node tests/sandbox.mjs. The Sandbox: nothing gets lost, no direction is preferred, every reaction in the list happens, and it stays fast.
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = resolve(process.argv[2] || dirname(fileURLToPath(import.meta.url)) + '/../static');
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const { createWorld, through } = await import(dir + '/sandbox.js');
const { WORLDS } = await import(dir + '/worlds.js');
const { PATTERNS } = await import(dir + '/patterns.js');
const code = PATTERNS.find(p => p.id === 'sandbox').code;
const { materials, reactions } = new Function('sandbox', code + ';return { materials, reactions };')(() => ({}));
const make = (seed = 1, start = '', more = {}) => createWorld({ materials, reactions, seed, start, ...more });
const run = (w, steps) => { for (let i = 0; i < steps; i++) w.step(); return w; };
const each = f => { for (let z = 0; z < 20; z++) for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) f(x, y, z); };
const height = (w, x, z, id) => { let n = 0; for (let y = 0; y < 20; y++) if (w.get(x, y, z) === id) n++; return n; };
const heights = (w, id) => Array.from({ length: 20 }, (_, z) => Array.from({ length: 20 }, (_, x) => height(w, x, z, id)));
const sum = (w, ...ids) => ids.reduce((n, id) => n + w.count(id), 0);
const dice = seed => () => { seed = seed * 48271 % 2147483647; return seed / 2147483647; }; // for the tests' own choices

// amounts
{
  const r = dice(7), w = make(3);
  each((x, y, z) => { if (r() < 0.4) w.put(['sand', 'oil', 'stone', 'glass'][Math.floor(r() * 4)], x, y, z); });
  const before = String(w.count());
  run(w, 300); w.hear({ order: 'shake' }); run(w, 200);
  for (let i = 0; i < 40; i++) { if (!i) w.hear({ order: 'turn' }); w.frame(0, 1 / 30); }
  w.hear({ gravity: [0.7, 0.7, 0] }); run(w, 200); w.hear({ gravity: null }); run(w, 200);
  check('nothing gets lost by falling, shaking, tilting and turning over', String(w.count()) === before, `${8000 - w.count('nothing')} cells of four materials, 940 steps`);

  const wet = make(4);
  each((x, y, z) => { if (y > 12) wet.put(['water', 'snow', 'salt', 'nothing', 'ice'][Math.floor(r() * 5)], x, y, z); else if (y < 2 && r() < 0.4) wet.put('steam', x, y, z); });
  const cold = ['water', 'snow', 'ice', 'steam', 'brine'], a = sum(wet, ...cold), salt = sum(wet, 'salt', 'brine'), first = String(cold.map(id => wet.count(id)));
  run(wet, 1500);
  check('water stays water, as snow, ice, steam or salt water, and so does salt', sum(wet, ...cold) === a && sum(wet, 'salt', 'brine') === salt, `${a} and ${salt} cells, from ${first} to ${cold.map(id => wet.count(id))} (${cold})`);
  each((x, y, z) => { if (wet.get(x, y, z) === 'nothing') wet.put('fire', x, y, z); });
  run(wet, 300);
  check('also when it is heated', sum(wet, ...cold) === a && sum(wet, 'salt', 'brine') === salt, `now ${cold.map(id => wet.count(id))}`);
}

// piles
{
  const sides = [0, 0, 0, 0], corners = [0, 0, 0, 0], runs = 30; let steep = 0, cells = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const w = make(seed * 7919);
    for (let i = 0; i < 400; i++) { if (w.get(9, 0, 9) === 'nothing') w.put('sand', 9, 0, 9); w.step(); }
    run(w, 60);
    const h = heights(w, 'sand');
    for (let z = 0; z < 20; z++) for (let x = 0; x < 20; x++) {
      const dx = x - 9, dz = z - 9;
      cells += h[z][x];
      if (dx && Math.abs(dx) > Math.abs(dz)) sides[dx > 0 ? 0 : 2] += h[z][x];
      if (dz && Math.abs(dz) > Math.abs(dx)) sides[dz > 0 ? 1 : 3] += h[z][x];
      if (dx && dz) corners[(dx > 0 ? 0 : 1) + (dz > 0 ? 0 : 2)] += h[z][x];
      if (x < 19) steep = Math.max(steep, Math.abs(h[z][x] - h[z][x + 1]));
      if (z < 19) steep = Math.max(steep, Math.abs(h[z][x] - h[z + 1][x]));
    }
  }
  const off = list => Math.max(...list.map(v => Math.abs(v / (list.reduce((a, b) => a + b) / 4) - 1)));
  check('sand piles up the same on all sides', off(sides) < 0.02 && off(corners) < 0.02 && cells === runs * 400, `${runs} piles of 400 grains, right ${sides[0]}, back ${sides[1]}, left ${sides[2]}, front ${sides[3]}, corners ${corners}, at most ${(100 * Math.max(off(sides), off(corners))).toFixed(1)} % off`);
  check('slopes of one cell per cell', steep === 1);
}

// drift of single cells: water on the floor, gas under the lid
for (const [id, y] of [['oil', 19], ['steam', 5]]) {
  const drift = [0, 0], tables = { materials, reactions: [] }; let n = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const w = createWorld({ ...tables, seed: seed * 104729 });
    for (let i = 0; i < 20; i++) w.put(id, 7 + 2 * (i % 4), y, 6 + 2 * Math.floor(i / 4) - (i % 4 > 1 ? 1 : 0));
    const mean = () => { const s = [0, 0]; let k = 0; each((x, y, z) => { if (w.get(x, y, z) === id) { s[0] += x; s[1] += z; k++; } }); return s.map(v => v / k); };
    const a = mean(); run(w, 40);
    if (!w.count(id)) continue;
    const b = mean(); drift[0] += b[0] - a[0]; drift[1] += b[1] - a[1]; n++;
  }
  check(`${id} does not drift to one side`, drift.every(v => Math.abs(v / n) < 0.15), `on average ${drift.map(v => (v / n).toFixed(2))} cells after 40 steps, ${n} runs`);
}

// levels
{
  const w = make(5);
  each((x, y, z) => { if (x < 6 && z < 6 && y > 2) w.put('water', x, y, z); if (x === 10 && y > 16 && (z < 3 || z > 6)) w.put('stone', x, y, z); });
  const n = w.count('water'); run(w, 900);
  const h = heights(w, 'water').flatMap((row, z) => row.filter((_, x) => x !== 10 || (z > 2 && z < 7))), low = Math.min(...h), high = Math.max(...h);
  check('water finds its level', w.count('water') === n && high - low <= 1, `${n} cells from a corner, over a low wall with a gap: ${low} to ${high} high`);
  const o = make(6);
  each((x, y, z) => { if (y > 15) o.put(y > 17 ? 'oil' : 'water', x, y, z); }); // oil below
  run(o, 600);
  let wrong = 0; each((x, y, z) => { if (y > 15 && o.get(x, y, z) !== (y > 17 ? 'water' : 'oil')) wrong++; });
  check('oil comes up and swims on water', wrong <= 8, `${wrong} of 1600 cells not there yet`);
}

// every row of the list, in a chamber of glass with room for two and for what comes out
{
  let rows = 0, slow = 0; const missing = [];
  for (const [i, [one, two, toOne, toTwo, , extra]] of reactions.entries()) for (const a of [one].flat()) for (const b of [two].flat()) {
    rows++;
    const wall = b === 'edge', want = {}, add = id => { want[id] = (want[id] ?? 0) + 1; };
    add(toOne === 'same' ? a : toOne); if (!wall) add(toTwo === 'same' ? b : toTwo); if (extra) add(extra);
    delete want.nothing;
    let seen = 0;
    const w = make(i + 1), y = wall ? 19 : 18;
    for (let t = 0; t < 4000 && !seen; t++) {
      const up = t % 2; w.empty();
      for (let k = 15; k < 20; k++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) w.put('glass', 10 + j, k, 10 + l);
      if (extra) w.put('nothing', 10, y - 2, 10);
      w.put(up || wall ? a : b, 10, y, 10); if (!wall) w.put(up ? b : a, 10, y - 1, 10);
      const base = w.count('glass');
      for (let s = 0; s < 60 && !seen; s++) {
        w.step();
        const have = {}; w.count().forEach((n, k) => { const id = w.table.names[k]; if (n && id !== 'nothing' && id !== 'edge') have[id] = n - (id === 'glass' ? base : 0); });
        if (!have.glass) delete have.glass;
        if (JSON.stringify(Object.entries(have).sort()) === JSON.stringify(Object.entries(want).sort())) seen = t * 60 + s + 1;
      }
    }
    if (!seen) missing.push(`${a} + ${b}`); slow = Math.max(slow, seen);
  }
  check('every reaction in the list happens', !missing.length, missing.length ? missing.join(', ') : `${rows} pairs, the slowest after ${slow} steps`);
}

// things that take more than two cells
{
  const w = make(8); w.hear({ found: [] });
  each((x, y, z) => { if (y > 17) w.put('sand', x, y, z); if (y === 17 && x % 5 === 2 && z % 5 === 2) w.put('seed', x, y, z); });
  let tall = 0, flowers = 0, drops = 0;
  for (let i = 0; i < 900; i++) { if (i % 3 === 0 && w.get(i * 7 % 20, 0, i * 11 % 20) === 'nothing') { w.put('water', i * 7 % 20, 0, i * 11 % 20); drops++; } w.step(); tall = Math.max(tall, w.count('plant')); flowers = Math.max(flowers, w.count('flower')); }
  check('seeds grow with water and get flowers', tall > 60 && flowers > 5, `16 seeds and ${drops} cells of water: up to ${tall} cells of plants, ${flowers} flowers`);

  const s = make(9);
  s.hear({ hand: { material: 'stone', size: 3, ray: { from: [9, -30, 9], way: [1e-9, 1, 1e-9] }, on: true } }); run(s, 60); s.hear({ hand: { on: false } }); run(s, 30);
  let air = 0; each((x, y, z) => { if (y < 19 && s.get(x, y, z) === 'stone' && s.get(x, y + 1, z) === 'nothing') air++; });
  check('stone falls and stays where it lands', !air && s.count('stone') > 50, `${s.count('stone')} cells, none in the air`);

  const g = make(10);
  each((x, y, z) => { if (y > 16) g.put(y === 19 ? 'gunpowder' : 'sand', x, y, z); });
  g.put('fire', 9, 16, 9); g.put('gunpowder', 9, 18, 9); g.put('gunpowder', 9, 17, 9); g.put('lava', 9, 16, 9);
  let top = 19; for (let i = 0; i < 120; i++) { g.step(); each((x, y, z) => { if (g.get(x, y, z) === 'sand') top = Math.min(top, y); }); }
  check('gunpowder throws sand up', top < 14, `sand was ${17 - top} cells above its place`);
}

// a wild mix with everything at once: the walls hold, the counts are right
{
  const w = make(11), r = dice(5), ids = Object.keys(materials), edges = [...w.cells].map((k, i) => (k === 1 ? i : -1)).filter(i => i >= 0);
  for (let i = 0; i < 900; i++) {
    if (i % 5 === 0) w.hear({ who: i % 2 ? 'a' : 'b', hand: { material: ids[Math.floor(r() * ids.length)], size: [1, 3, 5][i % 3], ray: { from: [r() * 60 - 20, -30, r() * 60 - 20], way: [r() - 0.5, 1, r() - 0.5] }, on: r() < 0.7, tap: r() < 0.1 } });
    if (i % 200 === 0) w.hear({ order: ['shake', 'turn'][i / 200 % 2], gravity: i % 400 ? null : [r() - 0.5, r(), r() - 0.5] });
    w.frame(0, 1 / 30);
  }
  const real = new Array(w.table.n).fill(0); for (const k of w.cells) real[k]++;
  real[1] -= edges.length;
  check('nothing leaves the box', edges.length === 22 ** 3 - 8000 && edges.every(i => w.cells[i] === 1) && String(real) === String([...w.count()]), `900 steps with two hands, taps, shaking, turning and tilting, ${8000 - w.count('nothing')} cells full at the end`);
  const full = make(12); each((x, y, z) => full.put(y > 9 ? 'sand' : 'water', x, y, z));
  const before = full.cells.join(); run(full, 300);
  check('a full box stays as it is', full.cells.join() === before && full.count('sand') === 4000, '300 steps, half sand, half water');
}

// the same seed and the same hands give the same world
{
  const play = seed => {
    const w = make(seed, 'volcano');
    for (let i = 0; i < 400; i++) { if (i === 50) w.hear({ hand: { material: 'gunpowder', size: 5, ray: { from: [4, -20, 4], way: [0.01, 1, 0.01] }, on: true } }); if (i === 150) w.hear({ hand: { on: false } }); w.step(); }
    return w.cells.join();
  };
  check('the same seed gives the same world', play(42) === play(42) && play(42) !== play(43), '400 steps of the volcano with gunpowder');
}

// pointing
{
  const w = make(13); each((x, y, z) => { if (x > 11 && y > 9) w.put('stone', x, y, z); }); run(w, 4);
  const hand = (from, to) => { const d = to.map((v, i) => v - from[i]), l = Math.hypot(...d); w.hear({ hand: { material: 'sand', size: 1, ray: { from, way: d.map(v => v / l) } } }); return w.hands.get('me').hit; };
  check('a hand points at what it meets first', String(hand([10, -30, -30], [15, 10, 8])) === '15,10,8' && String(hand([-20, -10, -30], [4, 19, 9])) === '4,19,9');
  check('a line beside the box meets nothing', !through([-20, 0, -30], [0, 0, 1]) && through([9, 9, -30], [0.001, 0.001, 1]));
  w.hear({ hand: { ray: { from: [4, -30, 9], way: [1e-9, 1, 1e-9] }, on: true, tap: true } }); w.hear({ hand: { on: false } });
  run(w, 100); const one = w.count('sand');
  w.hear({ hand: { on: true, tap: true } }); w.hear({ hand: { on: false } }); run(w, 100);
  check('a tap goes on alone until it is pressed again', one > 35 && !w.taps.length && w.count('sand') <= one + 1, `${one} grains`);
  w.key('right'); w.frame(0, 1 / 30); w.release('right'); w.hear({ hand: { away: [1, 0] } }); w.key('up'); w.frame(0, 1 / 30); w.release('up');
  check('keys move the place, as seen by the viewer', String([w.hands.get('me').hit[0], w.hands.get('me').hit[2]]) === '6,9', 'one to the right, then one away while looking along x');
}

// the lists
{
  const wrong = (m, r) => { try { createWorld({ materials: { ...materials, ...m }, reactions: [...reactions, ...r] }); return ''; } catch (e) { return e.message; } };
  const said = [wrong({ honey: { is: 'sticky', tint: [1, 1, 0] } }, []), wrong({}, [['sand', 'honey', 'same', 'same', 5]]), wrong({ honey: { is: 'liquid' } }, []), wrong({}, [['sand', 'water', 'same', 'same']])];
  check('mistakes in the lists are explained', said.every(Boolean), said.join(' | '));
  const w = make(14, 'garden'), sand = w.count('sand');
  w.use({ materials: { honey: { name: 'Honey', is: 'liquid', weight: 14, slow: 0.9, tint: [1, 0.6, 0] }, ...materials }, reactions: [['honey', 'water', 'same', 'same', 1], ...reactions] });
  w.put('honey', 3, 3, 3); run(w, 30);
  check('a new material comes into the running world', w.count('sand') === sand && w.count('honey') === 1 && w.get(10, 19, 10) === 'sand');
}

// light: colours that can be told apart, also with the two common kinds of colour blindness (Machado 2009, full strength), and no flashes
{
  const linear = c => c.map(v => v ** 2.2), see = { all: c => c,
    protan: c => [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]].map(m => Math.max(0, m[0] * c[0] + m[1] * c[1] + m[2] * c[2])),
    deutan: c => [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]].map(m => Math.max(0, m[0] * c[0] + m[1] * c[1] + m[2] * c[2])) };
  const lab = c => { // OKLab
    const [l, m, s] = [[0.4122, 0.5363, 0.0515], [0.2119, 0.6807, 0.1074], [0.0883, 0.2817, 0.6300]].map(k => Math.cbrt(k[0] * c[0] + k[1] * c[1] + k[2] * c[2]));
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.9780 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  };
  const pal = Object.entries(materials).filter(([, m]) => !m.tip).map(([id, m]) => [id, linear(Array.isArray(m.tint[0]) ? m.tint[0] : m.tint)]), near = {};
  for (const [eye, f] of Object.entries(see)) {
    let best = [9];
    for (const [i, [a, p]] of pal.entries()) for (const [b, q] of pal.slice(i + 1)) { const d = Math.hypot(...lab(f(p)).map((v, k) => v - lab(f(q))[k])); if (d < best[0]) best = [d, a, b]; }
    near[eye] = best;
  }
  check('the colours of the palette stay apart', near.all[0] > 0.1 && near.protan[0] > 0.05 && near.deutan[0] > 0.05, Object.entries(near).map(([e, [d, a, b]]) => `${e}: closest ${a} and ${b} ${d.toFixed(3)}`).join(', '));

  // a flash is a change of a tenth of full light and back, WCAG allows three per second
  const eye = Float32Array.from({ length: 1025 }, (_, i) => (i / 1024) ** 2.2), share = [0.2126, 0.7152, 0.0722];
  const flashes = (w, steps) => {
    let turns = 0, low = 1, high = 0, up = true, jump = 0, last = 0, most = 0;
    for (let i = 0; i < steps; i++) {
      w.frame(0, 1 / 30);
      let s = 0; w.light.forEach((v, k) => { s += share[k % 3] * eye[v * 1024 | 0]; });
      s /= 8000; if (i) jump = Math.max(jump, Math.abs(s - last)); last = s; most = Math.max(most, s);
      low = Math.min(low, s); high = Math.max(high, s);
      if (up && s < high - 0.1) { turns++; up = false; low = s; } else if (!up && s > low + 0.1) { turns++; up = true; high = s; }
    }
    return { turns, jump, most };
  };
  const powder = make(15); each((x, y, z) => { if (y > 3) powder.put('gunpowder', x, y, z); }); powder.put('lava', 9, 3, 9);
  const oil = make(16); each((x, y, z) => { if (y > 3) oil.put('oil', x, y, z); }); for (let i = 0; i < 40; i++) oil.put('fire', i * 7 % 20, 3, i * 3 % 20);
  const a = flashes(powder, 450), b = flashes(oil, 450), left = [powder.count('gunpowder'), oil.count('oil')];
  check('no flashes, even when a box full of gunpowder or oil burns', a.turns <= 2 && b.turns <= 2, `light of the whole box at most ${(a.most * 100).toFixed(0)} % and ${(b.most * 100).toFixed(0)} %, from one picture to the next at most ${(a.jump * 100).toFixed(1)} % and ${(b.jump * 100).toFixed(1)} %, ${a.turns} and ${b.turns} big changes in 15 s, ${left} cells left`);
}

// time
{
  const r = dice(9), ids = Object.keys(materials), time = (name, w, steps = 150) => {
    const ms = []; for (let i = 0; i < steps; i++) { const t = performance.now(); w.step(); const s = performance.now(); w.frame(0, 0); ms.push([s - t, performance.now() - s]); }
    const mid = k => ms.map(m => m[k]).sort((a, b) => a - b), a = mid(0), b = mid(1);
    return { name, step: a[steps >> 1], worst: a.at(-2), light: b[steps >> 1] };
  };
  const fill = (w, f) => { each((x, y, z) => { const id = f(x, y, z); if (id) w.put(id, x, y, z); }); return w; };
  const list = [time('warming up', make(1, 'volcano')), time('empty', make(1)), ...Object.keys(WORLDS).map(n => time(n, make(1, n))), time('half full of water', fill(make(1), (x, y) => y > 9 && 'water')),
    time('half full of sand and water, falling', fill(make(1), () => [0, 0, 'sand', 'water'][Math.floor(r() * 4)])), time('all full of steam', fill(make(1), () => 'steam')),
    time('everything mixed', fill(make(1), () => ids[Math.floor(r() * ids.length)])), time('exploding gunpowder', fill(make(1), (x, y, z) => (x + y + z) % 9 ? 'gunpowder' : 'lava'))].slice(1);
  check('fast enough', Math.max(...list.map(l => l.step)) < 10, 'ms per step, and for the light:');
  for (const l of list) console.log(`       ${l.name}: ${l.step.toFixed(2)}, slowest ${l.worst.toFixed(2)}, light ${l.light.toFixed(2)}`);
}

// in the engine: the world is still there after a look at something else
{
  const inbox = [];
  globalThis.onmessage = null; globalThis.postMessage = m => inbox.push(m);
  await import(dir + '/engine.js');
  const tell = m => globalThis.onmessage({ data: m }), frames = async n => { inbox.length = 0; while (inbox.filter(m => m.type === 'frame').length < n) await new Promise(r => setTimeout(r, 5)); return inbox.filter(m => m.type === 'frame').at(-1).data; };
  const lit = f => { let n = 0; for (let i = 0; i < 24000; i += 3) if (f[i] > 60 && f[i + 1] > f[i] * 0.35 && f[i + 1] < f[i] * 0.6 && f[i + 2] < 9) n++; return n; }; // sand at the surface
  tell({ type: 'code', code, restart: true }); tell({ type: 'hear', data: { palette: true } });
  check('the page gets the palette', inbox.some(m => m.type === 'sandbox' && m.palette?.length === Object.keys(materials).length));
  tell({ type: 'hear', data: { world: 'hourglass' } });
  const a = lit(await frames(10));
  tell({ type: 'thumbs', list: [{ id: 'sandbox', code }] });
  tell({ type: 'code', code: PATTERNS.find(p => p.id === 'waves').code, restart: true }); await frames(5);
  tell({ type: 'code', code, restart: true });
  const b = lit(await frames(5));
  check('the world stays while something else is shown', a > 40 && Math.abs(a - b) < a / 2, `${a} grains to be seen before, ${b} after`);
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
