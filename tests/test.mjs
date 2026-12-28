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
await import(dir + '/engine.js');
const tell = m => globalThis.onmessage({ data: m });
const { PATTERNS } = await import(dir + '/patterns.js');
const { parseModel, voxelise, V } = await import(dir + '/mesh.js');
const { makeModel } = await import(dir + '/model.js');
const frames = async n => { inbox.length = 0; while (inbox.filter(m => m.type === 'frame').length < n) await new Promise(r => setTimeout(r, 5)); return inbox.filter(m => m.type === 'frame'); };

// every pattern compiles, lights something, and is fast enough for 30 fps
for (const p of PATTERNS.filter(p => p.code && !p.lang)) {
  inbox.length = 0;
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

// solid digits
{
  tell({ type: 'code', restart: true, code: 'let a; function frame() { a = new Set(digits(7).map(p => p.join())); } function voxel(x, y, z) { return z === 5 && a.has(x + "," + y) && [1, 1, 1]; }' });
  const f = (await frames(2)).at(-1).data, on = (x, y) => f[(x + y * 20 + 5 * 400) * 3] > 0;
  let n = 0;
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) n += on(x, y);
  check('a solid 7', n === 7 * 9 && on(6, 3) && on(12, 3) && on(12, 15) && !on(6, 15), n + ' LEDs on the front');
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

// real models against an independent method: count how often a ray from each LED crosses the surface (as trimesh.contains does)
for (const name of ['heart', 'rocket', 'fairydust']) {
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
