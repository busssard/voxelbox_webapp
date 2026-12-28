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
await import(dir + '/engine.js');
const tell = m => globalThis.onmessage({ data: m });
const { PATTERNS } = await import(dir + '/patterns.js');
const { parseModel, voxelise, V } = await import(dir + '/mesh.js');
const { makeModel } = await import(dir + '/model.js');
const frames = async n => { inbox.length = 0; while (inbox.filter(m => m.type === 'frame').length < n) await new Promise(r => setTimeout(r, 5)); return inbox.filter(m => m.type === 'frame'); };

// every pattern compiles, lights something, and is fast enough for 30 fps
for (const p of PATTERNS.filter(p => p.code)) {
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

// Snake: turns are relative to the head, walls end the game, food makes it grow
{
  const code = PATTERNS.find(p => p.id === 'snake').code;
  const game = new Function('hsv', 'say', code + ';return { key, step, start, get: () => ({ f, up, body, over, eaten, grow }), feed: p => { food = p; } };')(() => [1, 1, 1], () => {});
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
