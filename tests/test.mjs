// node tests/test.mjs [folder with the page files]. Checks patterns, Snake steering, file readers and voxelising.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), dir = resolve(process.argv[2] || here + '/../static');
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };

// engine.js runs in a browser worker, so give it the two globals it expects
const inbox = [];
globalThis.onmessage = null;
globalThis.postMessage = m => inbox.push(m);
globalThis.score = () => {}; // Snake reports its points, checked in online.mjs
globalThis.OffscreenCanvas = class { // node cannot draw: every sign is a solid block, half as wide as it is high
  getContext() {
    let size;
    return { set font(f) { size = parseFloat(f.split(' ')[1]); }, clearRect() {}, resetTransform() {}, setTransform() {}, fillText() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
      measureText: text => ({ actualBoundingBoxAscent: size, actualBoundingBoxDescent: 0, actualBoundingBoxLeft: 0, actualBoundingBoxRight: text.trim() && size / 2 }) };
  }
};
await import(dir + '/engine.js');
const tell = m => globalThis.onmessage({ data: m });
const { PATTERNS, GROUPS, TILES, groupOf } = await import(dir + '/patterns.js');
{
  const without = PATTERNS.filter(p => !GROUPS.includes(p.group)).map(p => `add to "${p.id}" in static/patterns.js: group: '${groupOf(p)}'`);
  check('every preset names its group', !without.length, without.length ? `${without.join(', ')}. The groups are ${GROUPS.join(', ')}` : GROUPS.join(', '));
  check('a preset without a group, or with a misspelled one, still gets a place', groupOf({}) === 'Geometry' && groupOf({ group: 'games' }) === 'Geometry' && groupOf({ game: true }) === 'Games');
  const { forFingers } = await import(dir + '/words.js'), spoken = PATTERNS.flatMap(p => (p.code ?? '').match(/'[^'\n]*(arrow key|Space|Shift|W A S D|game key)[^'\n]*'/g) ?? []).filter(t => / /.test(t));
  check('on a phone no applet speaks of a keyboard', spoken.length >= 6 && !spoken.some(t => /arrow key|Space|Shift|W A S D|game key/.test(forFingers(t))), spoken.map(forFingers).join(' '));
  check('the tiles stand in the order of the list, so "the next one" is the next tile', TILES.flatMap(([, list]) => list).map(p => p.id).join() === PATTERNS.map(p => p.id).join() && TILES.map(([name]) => name).join() === GROUPS.filter(g => PATTERNS.some(p => groupOf(p) === g)).join());
}
const { parseModel, voxelise, V } = await import(dir + '/mesh.js');
const { makeModel } = await import(dir + '/model.js');
const frames = async n => { inbox.length = 0; while (inbox.filter(m => m.type === 'frame').length < n) await new Promise(r => setTimeout(r, 5)); return inbox.filter(m => m.type === 'frame'); };

// every pattern compiles, lights something, and is fast enough for 30 fps
for (const p of PATTERNS.filter(p => p.code && !p.lang)) {
  inbox.length = 0;
  tell({ type: 'set', values: { options: Object.fromEntries((p.options ?? []).map(o => [o.id, o.default])) } });
  tell({ type: 'code', code: p.code, restart: true });
  const err = inbox.find(m => m.type === 'codeError'), f = await frames(12), ms = f.map(m => m.ms).sort((a, b) => a - b)[6];
  check('pattern ' + p.id, !err && f.at(-1).data.length === 24000 && f.at(-1).data.some(v => v) && ms < 25, err ? err.text : `${ms.toFixed(1)} ms per frame`);
}

// the tesseract preset against tesseract.py
{
  tell({ type: 'set', values: { speed: 150, brightness: 1 } }); // 5 s of animation per frame
  const code = PATTERNS.find(p => p.id === 'tesseract').code;
  tell({ type: 'code', code, restart: true });
  const mine = (await frames(12)).map(m => m.data);
  const py = execFileSync('python3', ['-B', '-c', 'import sys; sys.path.insert(0, sys.argv[1]); import tesseract as t\nfor i in range(1, 13): sys.stdout.buffer.write(t.frame(i * 5))', here + '/../scripts'], { maxBuffer: 1e7 });
  let max = 0;
  mine.forEach((f, n) => f.forEach((v, i) => { max = Math.max(max, Math.abs(v - py[n * 24000 + i])); }));
  check('tesseract equals tesseract.py', max <= 3, `biggest difference ${max} of 255 over 12 frames`);
  tell({ type: 'set', values: { speed: 1, brightness: 0.8 } });
}

// Snake: turns are relative to the head, walls end the game or wrap, food makes it grow
{
  const { code, options: declared } = PATTERNS.find(p => p.id === 'snake'), options = {};
  const game = new Function('hsv', 'say', 'options', code + ';return { key, step, start, frame, get: () => ({ f, up, body, over, eaten, grow, lit }), feed: p => { food = p; }, put: (b, dir, u) => { start(); body = b; f = dir; up = u; food = [1, 1, 1]; } };')(() => [1, 1, 1], () => {}, options);
  const go = keys => { game.start(); for (const k of keys) { game.key(k); game.step(); } return game.get(); };
  const is = (s, f, up) => String(s.f) === String(f) && String(s.up.map(v => v + 0)) === String(up);
  check('snake starts away from you', is(go([]), [0, 0, 1], [0, -1, 0]));
  check('right turns to the right', is(go(['right']), [1, 0, 0], [0, -1, 0]));
  check('left turns to the left', is(go(['left']), [-1, 0, 0], [0, -1, 0]));
  check('up climbs', is(go(['up']), [0, -1, 0], [0, 0, -1]));
  check('up then right is still your right', is(go(['up', 'right']), [1, 0, 0], [0, 0, -1]));
  check('right then right comes back to you', is(go(['right', 'right']), [0, 0, -1], [0, -1, 0]));
  check('four ups close a loop', is(go(['up', 'up', 'up', 'up']), [0, 0, 1], [0, -1, 0]) && !game.get().over, 'a short snake may follow its own tail');
  game.start(); game.feed([9, 10, 5]); game.step(); check('eating', game.get().eaten === 1 && game.get().grow === 3);
  for (let i = 0; i < 3; i++) { game.feed([0, 0, 0]); game.step(); }
  check('grows by three', game.get().body.length === 7, 'length ' + game.get().body.length);
  for (let i = 0; i < 20; i++) game.step(); check('wall ends the game', game.get().over);
  game.key('up'); check('any arrow restarts', !game.get().over);

  // the four lights, in all 24 ways the snake can fly and lean
  const four = (h, f, u) => { // left, right, up, down
    const r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
    return [[r, -1, [0.6, 0, 0]], [r, 1, [0, 0.5, 0]], [u, 1, [0.1, 0.2, 0.8]], [u, -1, [0, 0.75, 0.8]]].every(([way, n, c]) =>
      String(game.get().lit.get(h.reduce((sum, v, i) => sum + (v + way[i] * n + 20) % 20 * 20 ** i, 0))) === String(c));
  };
  const ways = [0, 1, 2].flatMap(a => [1, -1].map(n => [0, 1, 2].map(i => (i === a ? n : 0))));
  const poses = ways.flatMap(f => ways.filter(u => !u.some((v, i) => v && f[i])).map(u => [f, u]));
  const lights = h => poses.filter(([f, u]) => { game.put([h], f, u); game.frame(0, 0); return four(h, f, u); }).length;
  check('red left, green right, blue up, cyan down', lights([10, 10, 10]) === 24, 'in 24 ways to fly');
  options.wrap = true;
  check('all four go through the walls', lights([0, 0, 0]) === 24 && lights([19, 19, 19]) === 24, 'from two corners, in 24 ways to fly');
  options.wrap = false;
  game.put([[10, 19, 10]], [0, 0, 1], [0, -1, 0]); game.frame(0, 0);
  check('with walls the down light stops there', game.get().lit.has(10 + 18 * 20 + 4000) && !game.get().lit.has(10 + 4000));

  // without walls
  const line = (a, way, from) => [0, 1, 2, 3].map(n => { const p = [10, 10, 10]; p[a] = from - n * way; return p; });
  const axis = (a, v) => [0, 1, 2].map(i => (i === a ? v : 0));
  const light = (x, y, z) => game.get().lit.get(x + y * 20 + z * 400);
  check('walls are the default', declared.find(o => o.id === 'wrap').default === false);
  for (const a of [0, 1, 2]) for (const way of [1, -1]) {
    const edge = way > 0 ? 19 : 0, fly = () => game.put(line(a, way, edge), axis(a, way), axis((a + 1) % 3, 1));
    options.wrap = true; fly(); game.step();
    const first = game.get().body[0][a], along = [first];
    for (let i = 0; i < 19; i++) { game.step(); along.push(game.get().body[0][a]); }
    const round = first === 19 - edge && new Set(along).size === 20 && along.at(-1) === edge && game.get().body[0].every((v, i) => i === a || v === 10) && !game.get().over;
    options.wrap = false; fly(); game.step();
    check(`${way > 0 ? 'high' : 'low'} ${'xyz'[a]} side`, round && game.get().over, 'wraps when on, ends the game when off');
  }
  options.wrap = true;
  game.put([[10, 10, 19], [10, 11, 19], [10, 11, 0], [10, 10, 0], [10, 9, 0]], [0, 0, 1], [0, -1, 0]); game.step();
  check('body on the other side of the wall ends the game', game.get().over && game.get().body.length === 5);
  game.put([[19, 0, 15], [19, 0, 14], [19, 0, 13]], [0, 0, 1], [0, -1, 0]); game.frame(0, 0);
  check('lights around the head wrap', light(0, 0, 15)?.[1] === 0.5 && light(18, 0, 15)?.[0] === 0.6 && light(19, 19, 15)?.[2] === 0.8);
  check('line ahead goes on behind the wall and ends', [17, 18, 19, 0, 1, 2, 3, 4, 5, 6].every(z => light(19, 0, z)?.[0] === 0.28) && !light(19, 0, 7) && !light(19, 0, 12));
  options.wrap = false; game.frame(0, 0);
  check('with walls the line and lights stop there', light(19, 0, 19) && !light(19, 0, 0) && !light(0, 0, 15) && !light(19, 19, 15));

  // switching in the running engine: no restart, and the walls come and go at once
  const said = () => inbox.filter(m => m.type === 'say').map(m => m.text), set = values => tell({ type: 'set', values });
  set({ speed: 0, options: { wrap: false } }); tell({ type: 'code', code, restart: true });
  const before = (await frames(2)).at(-1).data;
  set({ options: { wrap: true } });
  const after = (await frames(2)).at(-1).data, body = d => [1, 2, 3, 4].every(z => d[(9 + 10 * 20 + z * 400) * 3]);
  check('ticking keeps the snake where it is', body(before) && body(after) && !said().length);
  set({ speed: 30 }); await frames(30); // 30 s of play, about 100 steps straight on
  check('flies on without walls', !said().some(t => /over/.test(t)), 'about 100 steps');
  set({ options: { wrap: false } }); await frames(10);
  check('walls are back at once', said().some(t => /Game over/.test(t)) && !said().some(t => t.startsWith('0 eaten.')), said().join(' | '));
  set({ speed: 1 });

  // pause: the picture stands still but keeps coming, and turns pressed meanwhile are forgotten
  set({ speed: 10, options: { wrap: true } }); tell({ type: 'code', code, restart: true }); await frames(3);
  const same = (a, b) => a.every((v, i) => v === b[i]), track = d => [...d].map((v, i) => (i % 3 === 0 && v > 150 && v === d[i + 1] && v === d[i + 2] ? i / 3 : -1)).filter(i => i >= 0); // the white head
  set({ paused: true });
  const still = await frames(8);
  for (const name of ['up', 'up', 'left']) tell({ type: 'key', name });
  const later = await frames(8);
  check('pause stands still', still.slice(1).every(f => same(f.data, still[1].data)) && same(later.at(-1).data, still[1].data) && track(still[1].data).length === 1, '16 frames');
  set({ paused: false });
  const [from, to] = [track(still[1].data)[0], track((await frames(5)).at(-1).data)[0]];
  check('goes on straight after a pause', to !== from && to % 400 === from % 400, 'three turns pressed during the pause');
  tell({ type: 'key', name: 'right' });
  const [turned] = track((await frames(5)).at(-1).data);
  check('steers again after a pause', turned % 20 !== to % 20);
  set({ speed: 1, options: { wrap: false } });

  // an edited copy from before the option existed
  options.wrap = true; inbox.length = 0;
  tell({ type: 'code', code: code.replace(/^const wrap = .*$/m, 'const wrap = p => p;').replace('options.wrap ? 12 : 20', '20'), restart: true });
  check('a saved copy without the option still runs', !inbox.some(m => m.type === 'codeError') && (await frames(2)).at(-1).data.some(v => v));
}

// Game of life
{
  const { code, options: [{ choices: rules }, { choices: starts }] } = PATTERNS.find(p => p.id === 'life'), said = [];
  let seed = 1; // the same worlds in every run, so that a rare one cannot stop a publish: now and then one of Coral fills nearly half of the box
  const maths = Object.create(Math, { random: { value: () => (seed = seed * 48271 % 2147483647) / 2147483647 } });
  const run = (rule, start) => { // the pattern with a door to its inside. put(cells) replaces the world
    const options = { rule, start };
    return { options, ...new Function('dist', 'say', 'options', 'Math', code + `;return { frame, voxel, key, hear, begin, next, neighbours, at, shape, RULES, get: () => ({ cells, generation, rest, level }),
      put: list => { frame(0, 1 / 30); cells.fill(0); seen.clear(); generation = 0; for (const p of list) cells[at(...p)] = 1; } };`)((x, y, z, a, b, c) => Math.hypot(x - a, y - b, z - c), t => said.push(t), options, maths) };
  };
  const list = w => [...w.get().cells].flatMap((c, i) => (c ? [i] : [])), ids = (w, cells, by = [0, 0, 0]) => cells.map(p => w.at(...p.map((v, i) => v + by[i]))).sort((a, b) => a - b), same = (a, b) => String(a) === String(b);
  const steps = (w, n) => { for (let i = 0; i < n; i++) w.next(); return list(w); };
  const cube = Array.from({ length: 27 }, (_, k) => [k % 3 - 1, Math.floor(k / 3) % 3 - 1, Math.floor(k / 9) - 1]), round = cube.filter(p => p.some(v => v));

  { // neighbours, also through all sides, edges and corners, against counting them the slow way
    const w = run('sparks', 'cloud'), world = Uint8Array.from({ length: 8000 }, () => Math.random() < 0.3);
    let wrong = 0;
    for (let i = 0; i < 8000; i++) {
      const p = [i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400)], n = round.filter(d => { const [x, y, z] = p.map((v, a) => (v + d[a] + 20) % 20); return world[x + y * 20 + z * 400]; }).length;
      wrong += w.neighbours(i, world) !== n;
    }
    const one = new Uint8Array(8000); one[0] = 1; // one cell in the corner
    const near = Array.from(one, (_, i) => w.neighbours(i, one));
    check('life counts neighbours through the sides', !wrong && near[0] === 0 && near[7999] === 1 && near[19] === 1 && near.reduce((a, b) => a + b) === 26, '8000 cells, 26 neighbours each');
  }
  const block = [0, 1].flatMap(z => [0, 1].flatMap(y => [0, 1].map(x => [x, y, z]))), star = round.filter(p => Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]) === 1), bar = [0, 1].flatMap(z => [0, 1, 2].map(x => [x, 0, z])), hook = [[0, 0, 0], [1, 0, 0], [0, 1, 0]];
  const known = { sparks: [star, 1, 'a star of 6 stands still'], blocks: [bar, 2, 'a bar turns, two layers thick'], embers: [star, 1, 'a star of 6 stands still'], coral: [hook, 1, 'a hook of 3 stands still'] };
  const BORN = { sparks: '4,5/5', blocks: '5,6,7/6', embers: '4,5,10/5', coral: '2,5,6,7/6,9' };
  for (const [rule] of rules) {
    const w = run(rule, 'cloud'), found = [1, 0].map(alive => Array.from({ length: 27 }, (_, n) => n).filter(n => { // a cell in the corner with n neighbours
      if (n > 26) return false;
      w.put([...(alive ? [[0, 0, 0]] : []), ...round.slice(0, n)]); w.next();
      return w.get().cells[0];
    }).join()).join('/');
    const [cells, period, name] = known[rule];
    w.put(cells.map(p => p.map(v => v - 1))); // across the corner
    const before = list(w), after = Array.from({ length: period }, () => steps(w, 1));
    const still = run(rule, 'cloud'); still.put(block); const blockStays = same(steps(still, 1), ids(still, block));
    check(`life ${rule}`, found === BORN[rule] && same(after.at(-1), before) && (period === 1 || !same(after[0], before)) && blockStays === /7/.test(BORN[rule].split('/')[0]), `${found}, ${name}, a block of 8 ${blockStays ? 'stays' : 'does not'}`);

    const g = run(rule, 'cloud'), glider = g.shape(g.RULES[rule][2]); // the same shape again, one LED further along two axes, and home after a trip through two walls
    g.put(glider);
    const moved = steps(g, 4), way = cube.find(d => same(ids(g, glider, d), moved));
    check(`life ${rule}, its glider flies`, glider.length === 10 && way?.filter(v => v).length === 2 && !same(steps(g, 36), ids(g, glider)) && same(list(g), ids(g, glider, way.map(v => v * 10))) && same(steps(g, 40), ids(g, glider)), `10 cells, moves ${way} every 4 generations, back home after 80`);
  }

  const flat = { sparks: 14, blocks: 17, embers: 18, coral: 35 }; // so long lives at least the middle one of 40 worlds that start with the first layer only. Measured in 200: 20, 26, 26 and 58
  for (const [rule] of rules) {
    const w = run(rule, 'layer'), ages = [], filled = [];
    for (let i = 0; i < 40; i++) {
      w.begin(); const front = list(w); filled.push(front.every(c => c < 400) ? front.length : 0);
      while (w.get().rest === Infinity) w.next();
      ages.push(w.get().generation);
    }
    ages.sort((a, b) => a - b);
    check(`life ${rule}, only the first layer`, filled.every(n => n > 140 && n < 260) && ages[20] >= flat[rule], `${Math.min(...filled)} to ${Math.max(...filled)} cells, all at z = 0. Lives for ${ages[20]} generations (${ages[4]} to ${ages[35]})`);
  }

  // a finished world fades out and the next one comes by itself
  const film = (w, seconds, dt = 1 / 30) => Array.from({ length: Math.round(seconds * 30) }, () => { w.frame(0, dt); return w.get(); });
  for (const [name, cells, words, wait] of [['dies out', [[5, 5, 5]], /died out after 1 generations/, 5], ['stands still', block, /stands still after 1 generations/, 8], ['repeats itself', bar, /repeats itself every 2 generations/, 8]]) {
    const w = run('blocks', 'cloud'); w.put(cells); said.length = 0;
    const f = film(w, wait), low = f.findIndex(s => s.level === 0 && s.generation === 0), up = f.at(-1);
    check(`life ${name}, then a new world`, words.test(said[0]) && /new world/.test(said[1]) && low > 0 && up.level === 1 && list(w).length > 100, `${said[0]} After ${(low / 30).toFixed(1)} s.`);
  }
  for (const [rule] of rules) for (const [start] of starts.slice(1).filter(s => s[0] !== 'mine')) { // two minutes each, with nobody there
    const w = run(rule, start), ends = [];
    let dark = 0, longest = 0, most = 0, last = 0, jump = 0, slow = 0; said.length = 0;
    for (let i = 0; i < 3600; i++) {
      const before = performance.now(); w.frame(0, 1 / 30);
      let light = 0, lit = 0;
      for (let v = 0; v < 8000; v++) { const c = w.voxel(v % 20, Math.floor(v / 20) % 20, Math.floor(v / 400)); if (c) { const l = Math.max(...c); light += l; lit += l > 0.1; } }
      slow += performance.now() - before;
      dark = lit ? 0 : dark + 1; longest = Math.max(longest, dark); most = Math.max(most, lit); if (i) jump = Math.max(jump, Math.abs(light - last)); last = light;
    }
    const worlds = said.filter(t => /^Press/.test(t)).length;
    check(`life ${rule}, ${start}, two minutes alone`, worlds > 1 && longest < 90 && most < 4000 && jump < 160 && slow / 3600 < 5, `${worlds} worlds, dark for ${(longest / 30).toFixed(1)} s at most, ${Math.round(most / 80)} % of the LEDs lit at most, light changes by ${(jump / 80).toFixed(1)} % per frame at most, ${(slow / 3600).toFixed(2)} ms per frame`);
  }
  {
    const w = run('embers', 'turns'), kinds = [];
    for (let i = 0; i < 8; i++) { while (w.get().level < 1) w.frame(0, 1 / 30); kinds.push(list(w).every(c => c < 400) ? 'layer' : list(w).length > 50 ? 'cloud' : 'gliders'); w.key('space'); film(w, 1.7); }
    check('life takes turns with its starts', kinds.join() === 'cloud,cloud,gliders,layer,cloud,cloud,gliders,layer', 'cloud, mirrors, gliders, the first layer');
    const m = run('coral', 'mirror'); film(m, 3);
    check('life with mirrors stays the same on both sides', list(m).length > 50 && list(m).every(i => m.get().cells[m.at(19 - i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400))] && m.get().cells[m.at(i % 20, Math.floor(i / 20) % 20, 19 - Math.floor(i / 400))]));
    const h = run('embers', 'cloud'); film(h, 3); const held = Array.from({ length: 300 }, () => { h.key('space'); h.frame(0, 0.1); return h.get().level; }); // Space held down at three times the speed
    const dips = held.filter((v, i) => i && v === 0 && held[i - 1] > 0).length;
    check('life never flashes', dips <= 20, `Space held down for 10 s at full speed: ${dips} new worlds`);
    const fast = run('embers', 'gliders'); film(fast, 1, 0.1); const from = fast.get().generation; film(fast, 5, 0.1);
    check('life stays below 6 generations per second', fast.get().generation - from === 30, `${(fast.get().generation - from) / 5} per second at three times the speed`);
    const o = run('sparks', 'cloud'); film(o, 4); o.options.rule = 'coral'; const f = film(o, 2);
    check('life with another rule starts a new world', f.some(s => s.level === 0) && f.at(-1).generation < 5);
  }
  { // a drawing from the page
    const at = (x, y, z) => x + y * 20 + z * 400, light = w => Float32Array.from({ length: 8000 }, (_, i) => Math.max(0, ...(w.voxel(i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400)) || [0])));
    const lit = w => [...light(w)].flatMap((v, i) => (v > 0.7 ? [i] : [])), frame = [at(0, 0, 3), at(19, 19, 3)];
    const w = run('blocks', 'mine'), cells = [];
    film(w, 0.1); w.hear({ cells, frame, lives: false }); film(w, 1);
    let right = 0;
    for (const p of [[0, 0, 0], [7, 3, 0], [19, 19, 0], [4, 5, 19], [12, 0, 9]]) { cells.push(at(...p)); w.hear({ cells: [...cells], frame, lives: false }); film(w, 0.3); right += same(lit(w), [...cells].sort((a, b) => a - b)); }
    check('life, a drawing arrives cell by cell in the right place', right === 5, `${right} of 5`);
    check('life shows the frame of the layer in hand', frame.every(i => light(w)[i] > 0.5 && light(w)[i] < 0.7));
    const before = light(w); w.key('space'); film(w, 10, 0.1);
    check('life stands still while somebody draws', same(light(w), before) && w.get().generation === 0, '10 s at three times the speed, and Space changes nothing');
    cells.pop(); w.hear({ cells: [...cells], frame, lives: false }); film(w, 0.6);
    check('life, a cell can be taken away again', lit(w).length === 4 && !light(w)[at(12, 0, 9)]);
    const slow = run('blocks', 'mine'); slow.frame(0, 1 / 30); slow.hear({ cells, frame, lives: false }); film(slow, 2, 0); const seen = lit(slow).length; cells.push(at(1, 1, 1)); slow.hear({ cells: [...cells], frame, lives: false }); film(slow, 0.3, 0);
    check('life can be drawn while the speed is 0', seen === 4 && lit(slow).length === 5);

    const start = bar.map(([x, y, z]) => at(x + 5, y + 5, z + 5)), l = run('blocks', 'mine'); // turns by itself, so its first generation is known
    l.hear({ cells: start, frame, lives: false }); film(l, 2); said.length = 0;
    l.hear({ cells: start, frame, lives: true });
    while (!l.get().generation) l.frame(0, 1 / 30);
    const first = Uint8Array.from({ length: 8000 }, (_, i) => { const n = l.neighbours(i, Uint8Array.from({ length: 8000 }, (_, k) => start.includes(k))); return start.includes(i) ? [5, 6, 7].includes(n) : n === 6; });
    check('life, a drawing lives with the right first generation', same(l.get().cells, first) && list(l).length === 6 && !same(list(l), start), list(l).join());
    film(l, 0.7); check('life, the frame is gone then', frame.every(i => !light(l)[i]));
    const back = film(l, 12), again = back.findIndex((s, i) => i && s.generation === 0 && back[i - 1].generation > 0);
    check('life, the same drawing starts again after its end', again > 0 && back[again].level < 0.1 && said.some(t => /repeats itself.*Your drawing starts again/.test(t)) && same(back[again].cells, Uint8Array.from({ length: 8000 }, (_, k) => start.includes(k))), said.find(t => /^This/.test(t)));
    const d = run('embers', 'mine'); d.hear({ cells: [at(5, 5, 0)], frame, lives: false }); film(d, 2); d.hear({ cells: [at(5, 5, 0)], frame, lives: true });
    const life = film(d, 20), births = life.filter((s, i) => i && s.generation === 0 && life[i - 1].generation > 0).length;
    check('life, a drawing that dies at once comes back calmly', births >= 4 && births <= 10, `${births} times in 20 s`);
    film(l, 2); l.hear({ lives: false }); film(l, 1);
    check('life goes back to the drawing', same(lit(l), start) && l.get().generation === 0);

    // somebody hammers on the two buttons at full speed, in every rhythm that lets a generation through
    const many = Array.from({ length: 400 }, (_, i) => i).filter(i => i % 5 < 3);
    let worst = 0, jump = 0, lived = 0;
    for (const on of [8, 10, 11, 13, 16]) for (const off of [1, 3, 6]) {
      const f = run('coral', 'mine'), high = new Uint8Array(8000), count = new Uint8Array(8000);
      f.hear({ cells: many, frame, lives: false }); film(f, 2, 0.1);
      let old = light(f);
      for (let i = 0; i < 300; i++) {
        f.hear({ cells: many, frame, lives: i % (on + off) < on }); f.frame(0, 0.1);
        const now = light(f); let sum = 0;
        for (let k = 0; k < 8000; k++) { sum += now[k] - old[k]; if (high[k] && now[k] < 0.3) high[k] = 0; else if (!high[k] && now[k] > 0.6) { high[k] = 1; count[k]++; } }
        jump = Math.max(jump, Math.abs(sum)); lived = Math.max(lived, f.get().generation); old = now;
      }
      worst = Math.max(worst, Math.max(...count) / 10);
    }
    check('life does not flash when somebody hammers on the buttons', lived > 0 && worst <= 3, `at most ${worst} flashes per second, light changes by ${(jump / 80).toFixed(1)} % per frame at most, reached generation ${lived}`);
  }
  tell({ type: 'set', values: { options: { rule: 'coral', start: 'cloud' } } }); tell({ type: 'code', code, restart: true });
  const ms = (await frames(90)).map(m => m.ms).sort((a, b) => a - b);
  check('life in the engine', !inbox.some(m => m.type === 'codeError') && ms[85] < 25, `${ms[45].toFixed(1)} ms per frame, ${ms[85].toFixed(1)} in the slowest of 20, with the rule that has the most cells`);
}

// solid digits
{
  tell({ type: 'code', restart: true, code: 'let a; function frame() { a = new Set(digits(7).map(p => p.join())); } function voxel(x, y, z) { return z === 5 && a.has(x + "," + y) && [1, 1, 1]; }' });
  const f = (await frames(2)).at(-1).data, on = (x, y) => f[(x + y * 20 + 5 * 400) * 3] > 0;
  let n = 0;
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) n += on(x, y);
  check('a solid 7', n === 7 * 9 && on(6, 3) && on(12, 3) && on(12, 15) && !on(6, 15), n + ' LEDs on the front');
}

// text
{
  const { letters, pages } = await import(dir + '/letters.js'), { code } = PATTERNS.find(p => p.id === 'text'), rows = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const picture = (line, high) => rows(high, y => rows(line.wide, x => (line.at(x, y, [1, 1, 1]) ? '#' : '.')).join('')).join('\n');

  // the small capitals
  check('small letters, 5 high', picture(letters('Hey!', 5), 5) === ['#.#.###.#.#.#', '#.#.#...#.#.#', '###.##..###.#', '#.#.#....#...', '#.#.###..#..#'].join('\n'), 'always capitals');
  check('taller and broader letters keep thin strokes', picture(letters('O', 12, 4), 12) === ['####', ...Array(10).fill('#..#'), '####'].join('\n') && picture(letters('E', 9, 4), 9).split('\n').filter(r => r[3] === '#').length === 2);
  check('umlauts and accents', picture(letters('Ü', 7), 7) === ['#.#', '...', '#.#', '#.#', '#.#', '#.#', '###'].join('\n') && picture(letters('é', 7), 7).startsWith('..#\n.#.\n###') && letters('ß', 9).signs.length === 2, 'above the letter, which gets lower');
  const used = `ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:;!?-_+=*/()'"%#&€<>`;
  check('every small sign is different', new Set([...used].map(c => picture(letters(c, 9), 9))).size === used.length - 2, 'only O and 0, S and 5 are the same');

  // Where it goes. run() takes the place of the page, with the real letters or with one long line that answers with the column and row it was asked for.
  const run = (options, wide, signs = []) => {
    const line = { wide, signs, at: (column, y) => ({ map: shade => [column, y, shade(1)] }) }, asked = [];
    return { asked, ...new Function('letters', 'pages', 'hsv', 'say', 'options', 'colour', code + ';return { frame, voxel };')(wide ? t => { asked.push(t); return line; } : letters, pages, n => [1, n, 1], t => asked.push(t), { rainbow: false, ...options }, [1, 1, 1]) };
  };
  // the outer LEDs of one side, from left to right for someone who stands outside and looks at it. Same room as in view.js
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const seen = side => {
    const right = cross(side.map(v => -v), [0, 1, 0]), room = ([x, z]) => [x - 9.5, 0, 9.5 - z];
    return rows(400, i => [i % 20, Math.floor(i / 20)]).filter(p => dot(room(p), side) === 9.5).sort((a, b) => dot(room(a), right) - dot(room(b), right));
  };
  const SIDES = { front: [0, 0, 1], right: [1, 0, 0], back: [0, 0, -1], left: [-1, 0, 0] };
  const look = (p, side, top, high) => rows(high, y => seen(SIDES[side]).map(([x, z]) => (p.voxel(x, top + y, z, 0) ? '#' : '.')).join('')); // what this side shows in these rows
  const shows = (list, text, high) => { const word = picture([4, 3].map(n => letters(text, high, n)).find(l => l.wide < 20), high).split('\n'); return list.every((row, y) => row.includes(word[y])) && list.join('').split('#').length === word.join('').split('#').length; };

  { // around the box, word by word
    const p = run({ text: 'Hello 40C3', way: 'around', size: 6 }); p.frame(0, 0.01);
    const above = side => look(p, side, 0, 8), below = side => look(p, side, 12, 8);
    check('front and right side show a whole word each', shows(above('front'), 'HELLO', 8) && shows(above('right'), '40C3', 8), 'the right way round, seen from outside');
    check('back and left side too, further down', shows(below('back'), 'HELLO', 8) && shows(below('left'), '40C3', 8));
    const dark = list => list.every(row => !row.slice(2, 18).includes('#'));
    check('no text is behind another', dark(below('front')) && dark(below('right')) && dark(above('back')) && dark(above('left')));
    const film = rows(168, () => { p.frame(0, 1 / 30); return ['front', 'right'].flatMap(s => ['HELLO', '40C3'].map(w => shows(look(p, s, 0, 8), w, 8))); }); // two rounds of 2.8 seconds
    const waits = [0, 1].map(side => Math.max(...rows(84, from => Math.max(film.findIndex((f, i) => i >= from && f[side * 2]), film.findIndex((f, i) => i >= from && f[side * 2 + 1])) - from)) / 30);
    check('"Hello 40C3" can be read within 2 seconds', waits.every(w => w <= 2.05), `from one side alone and whenever someone looks up: at most ${waits.map(w => w.toFixed(1)).join(' and ')} s until both words have been there as a whole`);
  }
  { // all at once
    const rowsOf = text => pages(text).map(p => p.rows.join('/') + ' ' + p.high).join(' + ');
    const wanted = { A: 'A 20', Hello: 'Hello 12', 'Hello 40C3': 'Hello/40C3 9', 'I love LEDs': 'I love/LEDs 9', 'Hello World': 'Hello/World 9', 'yes we can': 'yes/we/can 6', Welcome: 'Wel-/come 9', VoxelBox: 'Voxel/Box 9', 'Grüß Gott': 'Grüß/Gott 8', 'Welcome to the VoxelBox': 'Wel-/come/to 6 + the/Voxel/Box 6' };
    const wrong = Object.keys(wanted).filter(t => rowsOf(t) !== wanted[t]);
    check('all at once: rows and size', !wrong.length, wrong.map(t => `${t}: ${rowsOf(t)}`).join('; ') || Object.values(wanted).slice(1, 6).join(', '));
    const p = run({ text: 'Hello 40C3', way: 'all', size: 6, rainbow: true }), leds = () => rows(8000, i => p.voxel(i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400), 0)); p.frame(0, 0.01);
    const lit = leds().map(Boolean).join();
    check('the whole text stands in front', shows(look(p, 'front', 0, 9), 'HELLO', 9) && shows(look(p, 'front', 11, 9), '40C3', 9) && leds().every((v, i) => !v || i < 800), 'and nothing is behind it');
    const film = rows(90, i => { p.frame(i / 30, 1 / 30); return rows(8000, k => p.voxel(k % 20, Math.floor(k / 20) % 20, Math.floor(k / 400), i / 30)); });
    check('it stands still, only its light moves', film.every(f => f.map(Boolean).join() === lit) && String(film[0].find(Boolean)) !== String(film[89].find(Boolean)), '3 seconds');
    const long = 'we are at the 40C3 and have fun with a box of 8000 LEDs, wow', all = pages(long), q = run({ text: long, way: 'all', size: 6 }), seenPages = new Map();
    check('a long text keeps every letter, on pages of readable size', all.map(p => p.rows.join(' ')).join(' ') === long && all.every(p => p.high >= 5 && p.rows.length < 4), `${all.length} pages: ${all.map(p => p.rows.join('/')).join(', ')}`);
    const face = i => rows(20, y => rows(20, x => (all[i].at(x, y, [1]) ? '#' : '.')).join('')).join();
    for (let i = 0; i < all.length * 90; i++) { q.frame(0, 1 / 30); const now = look(q, 'front', 0, 20).join(), n = all.findIndex((_, k) => face(k) === now); if (n >= 0) seenPages.set(n, (seenPages.get(n) ?? 0) + 1); }
    check('every page stands still in front, and the page says so', all.every((_, n) => seenPages.get(n) >= 70) && q.asked.some(t => t.includes(`in ${all.length} parts`)), `${Math.min(...seenPages.values())} frames or more each. ${q.asked.at(-1)}`);
    check('any text finds a place', ['', '-', 'W'.repeat(60), 'ÄÖÜ ÄÖÜ ÄÖÜ', 'a b c d e f g h', '👩‍👩‍👧'.repeat(9), 'x'.repeat(3000)].every(t => pages(t).every(p => p && p.high > 4)) && [7, 9, 12].every(n => pages('Hello 40C3', n)[0].high <= n), 'also with a size set by hand');
  }
  { // sizes
    const high = (options, seconds = 0) => { const p = run(options); p.frame(0, 0.01); const lit = rows(20, y => y).filter(y => rows(400, i => p.voxel(i % 20, y, Math.floor(i / 20), 0)).some(v => v)); return lit.at(-1) - lit[0] + 1; };
    const sizes = rows(14, i => high({ text: 'WELCOME', way: 'across', size: 7 + i }));
    check('the slider sets the size', sizes.every((v, i) => v === 7 + i), sizes.join(', '));
    const own = ['A', '40C3', 'HELLO', 'WELCOME'].map(text => high({ text, way: 'across', size: 6 }));
    check('automatic: short texts large, longer ones smaller', own.every((v, i) => !i || v <= own[i - 1]) && own[0] === 20 && own.at(-1) === 9, own.join(', ') + ' LEDs for A, 40C3, HELLO, WELCOME');
  }

  const follows = (list, loop) => list.slice(1).map((v, i) => (list[i] + 1) % loop === v);
  for (const [name, wide, loop] of [['short', 48, 76], ['long', 300, 314]]) { // large letters, one line around the box
    const p = run({ text: name, way: 'around', size: 20 }, wide);
    for (let i = 0; i < 7; i++) p.frame(0, 1 / 30);
    for (const side in SIDES) {
      const at = seen(SIDES[side]), columns = at.map(([x, z]) => p.voxel(x, 5, z, 0)[0]), from = side === 'left' && wide > 62 ? 1 : 0; // a long text begins and ends at the corner at the back left
      check(`${name} large text reads from left to right from the ${side}`, at.length === 20 && follows(columns.slice(from), loop).every(v => v), `columns ${columns[0]}, ${columns[1]} to ${columns[19]}`);
    }
    const ring = Object.values(SIDES).flatMap(s => seen(s).slice(0, -1)), columns = [...ring, ring[0]].map(([x, z]) => p.voxel(x, 5, z, 0)[0]), breaks = follows(columns, loop).map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
    check(`${name} large text has no gap at the corners`, ring.length === 76 && String(breaks) === (wide > 62 ? '57' : ''), wide > 62 ? 'it can only start and end somewhere: at the corner at the back left' : 'all 76 LEDs around the box in one line, closed');
    check(`${name} large text stands upright`, ring.every(([x, z]) => rows(20, y => p.voxel(x, y, z, 0)[1]).every((row, y) => row === y)));
  }
  { // small letters with a word that is too long for one side
    const p = run({ text: 'a', way: 'around', size: 8 }, 92); for (let i = 0; i < 7; i++) p.frame(0, 1 / 30);
    const line = (sides, y) => sides.flatMap((s, i) => seen(SIDES[s]).slice(i)).map(([x, z]) => p.voxel(x, y, z, 0)[0]);
    check('long small text runs over two sides without a gap', follows(line(['front', 'right'], 3), 104).every(v => v) && String(line(['back', 'left'], 15)) === String(line(['front', 'right'], 3)), 'above over the front and the right, below the same over the back and the left');
  }
  for (const [way, size, wide, loop] of [['around', 20, 48, 76], ['around', 20, 63, 77], ['around', 20, 300, 314], ['around', 8, 48, 60], ['around', 8, 300, 312], ['across', 20, 48, 60], ['across', 9, 300, 312]]) {
    const p = run({ text: 'a', way, size }, wide), y = size < 10 && way === 'around' ? 3 : 10, passed = [];
    for (let i = 0; i < loop * 3 + 30; i++) { p.frame(0, 1 / 30); passed.push(p.voxel(3, y, 0, 0)[0]); }
    const steps = passed.slice(3).map((v, i) => (v - passed[i] + loop) % loop);
    check(`${way}, ${size} high, ${wide} wide, runs on without a jump`, steps.every(v => v === 1) && new Set(passed).size === loop, `one LED every 3 frames, also from the end to the start, with ${loop - wide} dark ones in between`);
  }
  {
    const p = run({ text: 'a', way: 'across', size: 20 }, 48); p.frame(0, 0.01);
    check('across starts at once and gets darker behind', follows(rows(20, x => p.voxel(x, 5, 0, 0)[0]), 60).every(v => v) && p.voxel(0, 5, 0, 0)[0] === 0 && String(rows(5, z => p.voxel(0, 5, z, 0)?.[2]).map((v, _, all) => v && +(v / all[0]).toFixed(3))) === '1,0.8,0.65,0.5,');
  }
  { // letter by letter
    const signs = [{ from: 0, wide: 13 }, { from: 15, wide: 20 }, { from: 37, wide: 1 }], p = run({ text: 'abc', way: 'letters', size: 6 }, 38, signs), film = [];
    for (let i = 0; i < 190; i++) { // almost 4 times 1.6 seconds, before it starts again
      p.frame(0, 1 / 30);
      const z = rows(20, n => n).find(n => rows(20, x => p.voxel(x, 5, n, 0)).some(v => v));
      film.push(z === undefined ? null : { z, line: rows(20, x => p.voxel(x, 5, z, 0)?.[0] ?? '') });
    }
    const flights = signs.map(s => film.filter(f => f?.line.includes(s.from)));
    check('each letter flies from the back to the front', flights.every(f => f[0].z >= 14 && f.at(-1).z === 0 && f.every((v, i) => !i || v.z <= f[i - 1].z)), `${flights.map(f => f.length)} frames, of them ${flights.map(f => f.filter(v => v.z === 0).length)} in front`);
    check('one letter at a time, in the middle', signs.every((s, i) => flights[i].every(f => f.line.join() === rows(20, x => { const c = x - Math.floor((20 - s.wide) / 2); return c >= 0 && c < s.wide ? s.from + c : ''; }).join())));
    check('a pause after the last letter', film.slice(-40).every(f => !f));
  }
  {
    const p = run({}, 48); p.frame(0, 0.01);
    check('settings from before the size existed still run', p.asked.includes('Hello') && rows(400, i => p.voxel(i % 20, Math.floor(i / 20), 0, 0)).some(Boolean), 'all at once, automatic size');
    check('every setting is used, or the page would hide it', PATTERNS.every(p => !p.code || (p.options ?? []).every(o => p.code.includes('options.' + o.id))));
    check('defaults fit their own options', PATTERNS.flatMap(p => p.options ?? []).every(o => ({ choice: () => o.choices.some(([id]) => id === o.default), text: () => o.default.length <= o.max, slider: () => o.default >= o.min && o.default <= o.max, colour: () => /^#[0-9a-f]{6}$/.test(o.default) })[o.type]?.() ?? o.default === Boolean(o.default)));
  }

  // in the running engine
  const set = options => tell({ type: 'set', values: { options } }), middle = list => list.map(m => m.ms).sort((a, b) => a - b)[list.length >> 1].toFixed(1);
  const said = () => inbox.filter(m => m.type === 'say').map(m => m.text), wrong = () => inbox.some(m => m.type === 'codeError');
  set({ text: '  ', way: 'all', size: 6, rainbow: false }); inbox.length = 0; tell({ type: 'code', code, restart: true });
  const hint = said().join();
  check('an empty text is a dark box and a hint', (await frames(3)).every(f => !f.data.some(v => v)) && hint === 'Write a text and it appears here.', hint);
  inbox.length = 0; set({ text: 'Hi' });
  await new Promise(r => setTimeout(r, 100));
  check('typing shows up at once, without a restart', inbox.filter(m => m.type === 'frame').at(-1).data.some(v => v) && said().join() === '' && !wrong());
  const long = 'we are at the 40C3 and have fun with a box of 8000 LEDs, wow'; // 60 characters
  for (const [text, way, size] of [[long, 'all', 6], [long, 'around', 6], [long, 'across', 6], [long, 'letters', 6], [long, 'around', 20], ['W'.repeat(5000), 'around', 6], ['W'.repeat(5000), 'across', 20]]) {
    set({ text, way, size, rainbow: true });
    const f = await frames(40);
    check(`${text.length} characters, ${way}, ${size > 6 ? size + ' high' : 'automatic'}`, !wrong() && f.some(m => m.data.some(v => v)) && middle(f) < 10, `${middle(f)} ms per frame, ${Math.max(...f.map(m => m.ms)).toFixed(1)} ms the slowest`);
  }
  inbox.length = 0;
  tell({ type: 'code', code: `const a = letters('A\\u0308o\\u0308ü 👩‍👩‍👧🇩🇪'), b = letters('W'.repeat(5000)); say([a.signs.length, letters('x') === letters('x'), b.signs.length, a.at(-1, 0, [1, 1, 1]), a.at(0, 0, [0.5, 0, 0]), a.at(12, 0, n => [n, 0, 0])].join()); function voxel() {}` });
  check('letters() takes accents and emoji as one sign', said().join() === '6,true,200,,0.5,0,0,1,0,0', 'the same text is drawn only once, at most 200 signs, and a colour can depend on the letter');
  inbox.length = 0;
  tell({ type: 'code', code: 'const letters = 3; function voxel(x) { return x === letters && [1, 1, 1]; }' });
  check('code with its own variable called letters still runs', !wrong() && (await frames(2)).at(-1).data.some(v => v));
}

// file readers, all with the same cube of side 2
const P = [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [0, 0, 2], [2, 0, 2], [2, 2, 2], [0, 2, 2]];
const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const bytes = s => new TextEncoder().encode(s).buffer;
const join = (...a) => { const o = new Uint8Array(a.reduce((n, b) => n + b.byteLength, 0)); let i = 0; for (const b of a) { o.set(new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength), i); i += b.byteLength; } return o.buffer; };
const stlBin = new DataView(new ArrayBuffer(84 + 600)); stlBin.setUint32(80, 12, true);
F.forEach((f, i) => f.forEach((v, k) => P[v].forEach((c, a) => stlBin.setFloat32(96 + i * 50 + k * 12 + a * 4, c, true))));
const plyHead = (fmt, extra = '') => `ply\nformat ${fmt} 1.0\nelement vertex 8\nproperty float x\nproperty float y\nproperty float z\n${extra}element face 12\nproperty list uchar int vertex_indices\nend_header\n`;
const rgbProps = 'property uchar red\nproperty uchar green\nproperty uchar blue\n';
const le = (type, v) => { const n = { f: 4, i: 4, B: 1 }[type], d = new DataView(new ArrayBuffer(n)); type === 'f' ? d.setFloat32(0, v, true) : type === 'i' ? d.setInt32(0, v, true) : d.setUint8(0, v); return d; };
const glb = (() => {
  const pos = new Float32Array(P.flat()), idx = new Uint16Array(F.flat()), uv = new Float32Array(P.flatMap(p => [p[0] / 2 * 0.9, 0.5])), img = new Uint8Array([1, 2, 3, 4]);
  const bin = join(pos, idx, uv, img), views = []; let o = 0;
  for (const a of [pos, idx, uv, img]) { views.push({ buffer: 0, byteOffset: o, byteLength: a.byteLength }); o += a.byteLength; }
  const j = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ children: [1], scale: [3, 1, 1] }, { mesh: 0, translation: [5, 0, 0] }], buffers: [{ byteLength: bin.byteLength }], bufferViews: views,
    accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3' }, { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' }, { bufferView: 2, componentType: 5126, count: 8, type: 'VEC2' }],
    images: [{ bufferView: 3, mimeType: 'image/png' }], textures: [{ source: 0 }], materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 2 }, indices: 1, material: 0 }] }] };
  let s = JSON.stringify(j); while (s.length % 4) s += ' ';
  const u = (...v) => new Uint32Array(v);
  return join(u(0x46546c67, 2, 28 + s.length + bin.byteLength), u(s.length, 0x4e4f534a), new TextEncoder().encode(s), u(bin.byteLength, 0x004e4942), bin);
})();
const files = {
  'binary.stl': stlBin.buffer,
  'text.stl': bytes('solid a\n' + F.map(f => 'facet normal 0 0 0\nouter loop\n' + f.map(v => 'vertex ' + P[v].join(' ')).join('\n') + '\nendloop\nendfacet').join('\n') + '\nendsolid a'),
  'colour.obj': bytes(P.map(p => `v ${p.join(' ')} 1 0 0`).join('\n') + '\n' + F.map(f => 'f ' + f.map(v => `${v + 1}/1/1`).join(' ')).join('\n')),
  'text.ply': bytes(plyHead('ascii', rgbProps) + P.map(p => p.join(' ') + ' 255 0 0').join('\n') + '\n' + F.map(f => '3 ' + f.join(' ')).join('\n')),
  'binary.ply': join(new TextEncoder().encode(plyHead('binary_little_endian', rgbProps)), ...P.flatMap(p => [...p.map(v => le('f', v)), le('B', 255), le('B', 0), le('B', 0)]), ...F.flatMap(f => [le('B', 3), ...f.map(v => le('i', v))])),
};
const inner = vol => vol.solid[V / 2 + V / 2 * V + V / 2 * V * V] && !vol.shell[V / 2 + V / 2 * V + V / 2 * V * V];
for (const [name, buf] of Object.entries(files)) {
  const vol = voxelise(await parseModel(name, buf)), cells = vol.solid.reduce((a, b) => a + b, 0), red = !/obj|ply/.test(name) || (vol.colour[(V / 2 + V / 2 * V + V / 2 * V * V) * 3] === 255 && vol.colour[(V / 2 + V / 2 * V + V / 2 * V * V) * 3 + 1] === 0);
  check(name, vol.triangles === 12 && inner(vol) && Math.abs(cells - 61 ** 3) / 61 ** 3 < 0.03 && red, `${cells} filled cells, expected about ${61 ** 3}`);
}
{
  const vol = voxelise(await parseModel('scan.glb', glb, async () => ({ w: 2, h: 1, data: [255, 0, 0, 255, 0, 0, 255, 255] })));
  const at = (x, y, z) => vol.colour.slice((x + y * V + z * V * V) * 3, (x + y * V + z * V * V) * 3 + 3), wide = vol.shell.findIndex(v => v);
  check('glb with texture and nested scale', inner(vol) && at(4, 32, 32)[0] === 255 && at(60, 32, 32)[2] === 255 && !vol.solid[32 + 5 * V + 32 * V * V], `left ${at(4, 32, 32)}, right ${at(60, 32, 32)}`);
}
{
  const cloud = []; for (let i = 0; i < 40000; i++) { const a = i * 2.399963, y = 1 - 2 * (i + 0.5) / 40000, r = Math.sqrt(1 - y * y); cloud.push(`${r * Math.cos(a)} ${y} ${r * Math.sin(a)}`); }
  cloud[0] = '900 900 900'; // a stray point
  const vol = voxelise(await parseModel('points.ply', bytes(`ply\nformat ascii 1.0\nelement vertex 40000\nproperty float x\nproperty float y\nproperty float z\nend_header\n` + cloud.join('\n'))));
  check('point cloud with a stray point', vol.points === 40000 && inner(vol), 'the ball is filled');
}
for (const [name, buf] of [['a.usdz', new ArrayBuffer(9)], ['cut.stl', stlBin.buffer.slice(0, 300)], ['x.glb', new ArrayBuffer(40)], ['empty.obj', bytes('# nothing')]]) {
  let msg = ''; try { voxelise(await parseModel(name, buf)); } catch (e) { msg = e.message; }
  check('refuses ' + name, /[A-Z].*\.$/.test(msg) || msg.startsWith('.'), msg);
}

// turning a model: 5 degree steps, seen from the front
{
  const vol = voxelise(await parseModel('binary.stl', files['binary.stl'])), look = { size: 1, spin: 0, look: 'solid' };
  const m = makeModel(vol), seen = p => { const t = m.transform(1), k = Math.hypot(t[0], t[3], t[6]); return [0, 1, 2].map(i => +((t[i] * p[0] + t[3 + i] * p[1] + t[6 + i] * p[2]) / k).toFixed(6) + 0); };
  const front = [0, -1, 0]; // this STL has z up, so its front side points to minus y
  check('model starts with its front to you', String(seen(front)) === '0,0,1', seen(front));
  for (let i = 0; i < 18; i++) m.turn([0, 1, 0], 5);
  check('18 steps to the right turn the front to the right', String(seen(front)) === '1,0,0', seen(front));
  m.reset(); for (let i = 0; i < 18; i++) m.turn([1, 0, 0], 5);
  check('18 steps down tilt the front down', String(seen(front)) === '0,-1,0', seen(front));
  m.reset(); for (let i = 0; i < 72; i++) m.turn([1, 0, 0], 5);
  check('72 steps are a full circle', String(seen(front)) === '0,0,1' && String(seen([1, 0, 0])) === '1,0,0');
  m.reset(); m.draw({ ...look, spin: 10 }, 1.3, () => {}); const before = seen(front); m.hold(true); m.draw({ ...look, spin: 10 }, 1, () => {});
  check('no spinning while held', String(seen(front)) === String(before) && before[0] !== 0, before);
  m.turn([1, 0, 0], 90); check('tilts towards you even after spinning', Math.abs(seen(front)[1] + before[2]) < 1e-5 && Math.abs(seen(front)[0] - before[0]) < 1e-5, seen(front));
  let out = 0;
  for (const [a, b] of [[5, 0], [40, 35], [90, 45], [15, 85]]) {
    m.reset(); m.turn([0, 1, 0], a); m.turn([1, 0, 0], b); m.hold(false);
    for (let i = 0; i < 40; i++) m.draw(look, 0.1, () => {});
    for (let i = 0; i < 24; i++) { m.draw({ ...look, spin: 60 }, 1 / 24, () => {}); const s = m.transform(1), k = 1 / Math.hypot(s[0], s[3], s[6]); for (const x of [-30, 30]) for (const y of [-30, 30]) for (const z of [-30, 30]) if (Math.max(...seen([x, y, z]).map(Math.abs)) * k > 10.2) out++; }
  }
  check('stays inside the box at any angle', out === 0, `${out} corners outside`);
}

// Clock: the right time, readable from the side whose turn it is, and the colour of the seconds
{
  const { code } = PATTERNS.find(p => p.id === 'clock'), Real = Date; let at;
  const clock = new Function('hsv', 'Date', code + ';return { frame, voxel };')(h => (h * 6 < 1 ? [1, h * 6, 0] : [2 - h * 6, 1, 0]), class { constructor() { return new Real(at); } });
  const look = (h, m, s) => { at = new Real(2026, 11, 29, h, m, 0).getTime() + s * 1000; clock.frame(); const all = new Map(); for (let i = 0; i < 8000; i++) { const v = clock.voxel(i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400)); if (v) all.set(i, v); } return all; };
  const SIDES = [(u, d) => [u, d], (u, d) => [19 - d, u], (u, d) => [19 - u, 19 - d], (u, d) => [d, 19 - u]]; // front, right, back, left: x and z of column u, seen from there, d LEDs deep
  const seen = (all, side) => Array.from({ length: 20 }, (_, y) => Array.from({ length: 20 }, (_, u) => { for (let d = 0; d < 20; d++) { const [x, z] = SIDES[side](u, d); if (Math.max(...(all.get(x + y * 20 + z * 400) ?? [0])) > 0.99) return '#'; } return '.'; }).join(''));
  const right = seen(look(12, 34, 5), 0).slice(4, 15).map(r => r.slice(0, 9) + r.slice(11)); // without the colon
  check('clock shows 12:34', right.join('\n') === ['...#.###..###.#.#.', '...#...#....#.#.#.', '...#...#....#.#.#.', '...#...#....#.#.#.', '...#...#....#.#.#.', '...#.###..###.###.', '...#.#......#...#.', '...#.#......#...#.', '...#.#......#...#.', '...#.#......#...#.', '...#.###..###...#.'].join('\n'), '\n     ' + right.join('\n     '));
  const digits = rows => rows.map(r => r.slice(0, 9) + r.slice(11)).join('\n'), turns = [0, 1, 2, 3, 4, 5].map(n => SIDES.findIndex((_, side) => digits(seen(look(12, 34, n * 10 + 5), side)) === digits(seen(look(12, 34, 5), 0)))), next = [0, 1, 2].map(n => SIDES.findIndex((_, side) => digits(seen(look(12, 36, n * 10 + 5), side)) === digits(seen(look(12, 36, 5), 0))));
  check('clock turns by 90 degrees every 10 seconds: front, right, back, left', turns.join() === '0,1,2,3,0,1' && next.join() === '0,1,2', turns.join(' '));
  const colour = s => [...look(12, 34, s).values()].reduce((a, v) => (Math.max(...v) > Math.max(...a) ? v : a)).map(v => v.toFixed(1)).join(' ');
  check('clock goes from green over yellow to red', colour(0.8).startsWith('0.') && colour(5) === '1.0 1.0 0.0' && colour(9.99) === '1.0 0.0 0.0', `${colour(0.8)}, then ${colour(5)}, then ${colour(9.99)}`);
  const sum = all => [...all.values()].reduce((a, v) => a + Math.max(...v), 0), still = sum(look(12, 34, 5)), parts = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map(s => sum(look(12, 34, 10 + s)) / still);
  check('clock loses nothing while it turns', Math.min(...parts) > 0.85 && Math.max(...parts) < 1.15, `${Math.min(...parts).toFixed(2)} to ${Math.max(...parts).toFixed(2)} of the light`);
  const { thumb } = PATTERNS.find(p => p.id === 'clock'); check('the tile of the clock looks to the front', thumb.code !== code && thumb.code.includes('const angle = 0;'));
  let jump = 0; for (const [h, m] of [[12, 34], [12, 59], [23, 59]]) { let old; for (let s = 57; s < 63; s += 1 / 30) { const [d] = [look(h, m, s)], turn = [...d.keys()].reduce((a, i) => a + (i % 20 - 9.5) * (Math.floor(i / 400) - 9.5), 0); if (old !== undefined && (s < 59.9 || s > 60.9)) jump = Math.max(jump, Math.abs(turn - old)); old = turn; } }
  check('clock stands still between the turns, also over the hour and midnight', jump < 1e-6, String(jump));
}

// Pipes: they never cross, always go straight from place to place, end and begin again, and nothing jumps. The same random numbers in every run.
{
  const { code } = PATTERNS.find(p => p.id === 'pipes');
  for (const joint of ['mixed', 'ball', 'elbow']) {
    let seed = 7;
    const maths = Object.create(Math, { random: { value: () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; } } });
    for (const name of Object.getOwnPropertyNames(Math)) if (name !== 'random') maths[name] ??= Math[name];
    const p = new Function('options', 'Math', code + ';return { frame, goal, now, get: () => ({ taken, resting }) };')({ joint, count: 3 }, maths);
    let crossed = 0, worlds = 0, most = 0, step = 0;
    const was = new Float32Array(24000), glow = new Float32Array(24000), tone = (a, i) => { const top = Math.max(a[i], a[i + 1], a[i + 2]); return [0, 1, 2].map(k => Math.round(a[i + k] / top * 20)).join(); };
    for (let n = 0; n < 30 * 60; n++) {
      const rested = p.get().resting;
      p.frame(n / 30, 1 / 30);
      const { taken, resting } = p.get();
      if (rested && !resting) worlds++;
      most = Math.max(most, taken.size);
      for (let i = 0; i < 24000; i += 3) if (was[i] + was[i + 1] + was[i + 2] && p.goal[i] + p.goal[i + 1] + p.goal[i + 2] && (was[i] !== p.goal[i] || was[i + 1] !== p.goal[i + 1]) && tone(was, i) !== tone(p.goal, i)) crossed++; // another colour in the place of a pipe
      for (let i = 0; i < 24000; i++) step = Math.max(step, Math.abs(p.now[i] - glow[i]));
      was.set(p.goal); glow.set(p.now);
    }
    check(`pipes with joints ${joint}`, !crossed && worlds >= 2 && most >= 45 && most <= 85 && step < 0.3, `${worlds} times new in a minute, up to ${most} of 125 places taken, ${crossed} crossings, an LED changes by at most ${(step * 100).toFixed(0)} % per picture`);
  }
}

// real models against an independent method: count how often a ray from each LED crosses the surface (as trimesh.contains does)
for (const name of ['heart', 'rocket', 'fairydust', 'phoenix']) {
  const b = readFileSync(`${dir}/samples/${name}.stl`), model = await parseModel(name + '.stl', b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const t0 = performance.now(), vol = voxelise(model), ms = performance.now() - t0, m = makeModel(vol), T = m.transform(1), level = new Float32Array(8000), pos = model.parts[0].pos;
  m.draw({ size: 1, spin: 0, look: 'solid' }, 0, (i, l) => { level[i] = l; });
  const dir3 = [0.0123, 0.0217, 1];
  const isInside = w => {
    const q = [0, 1, 2].map(j => (T[j * 3] * w[0] + T[j * 3 + 1] * w[1] + T[j * 3 + 2] * w[2]) / vol.cellsPerUnit + vol.mid[j]);
    let inside = 0;
    for (let k = 0; k < pos.length; k += 9) { // project along the ray, then a 2D winding test
      const sx = a => pos[k + a * 3] - q[0] - dir3[0] * (pos[k + a * 3 + 2] - q[2]), sy = a => pos[k + a * 3 + 1] - q[1] - dir3[1] * (pos[k + a * 3 + 2] - q[2]);
      const ax = sx(0), ay = sy(0), bx = sx(1), by = sy(1), cx = sx(2), cy = sy(2), u = bx * cy - by * cx, v = cx * ay - cy * ax, x = ax * by - ay * bx;
      if (!((u > 0 && v > 0 && x > 0) || (u < 0 && v < 0 && x < 0))) continue;
      if ((u * pos[k + 2] + v * pos[k + 5] + x * pos[k + 8]) / (u + v + x) > q[2]) inside += u > 0 ? 1 : -1;
    }
    return inside !== 0;
  };
  const near = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  let both = 0, extra = 0, extraFar = 0, missing = 0, missingFar = 0;
  for (let i = 0; i < 8000; i++) {
    const w = [i % 20 - 9.5, 9.5 - Math.floor(i / 20) % 20, 9.5 - Math.floor(i / 400)], mine = level[i] >= 0.75, ref = isInside(w); // 0.75 is half covered
    both += mine && ref;
    if (mine === ref) continue;
    const edge = near.some(n => isInside(w.map((c, a) => c + n[a] * 0.5)) !== ref); // the surface passes within half an LED
    if (mine) { extra++; extraFar += !edge; } else { missing++; missingFar += !edge; }
  }
  // the grid is made to keep thin parts visible, so it may be up to half an LED thicker, but nothing may be missing or float elsewhere
  check(`${name}.stl against ray counting`, missing <= both * 0.02 && extraFar <= both * 0.03, `${both} LEDs agree, ${missing} missing, ${extra} extra (${extraFar} of them further than half an LED from the surface), ${pos.length / 9} triangles, read in ${Math.round(ms)} ms`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
