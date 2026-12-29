// node tests/camera.mjs. Checks how the camera preset turns a face into the box. The face is MediaPipe's canonical model with a flat colour, nobody real.
import { readFileSync } from 'node:fs';
const { makeFace } = await import('../static/face.js');
const { N, G, makeRelief, exposure } = await import('../static/relief.js');
const { FILES, LICENCES } = await import('../static/camera-files.js');

let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const model = JSON.parse(readFileSync(new URL('face.json', import.meta.url)));
const net = Array.from({ length: model.triangles.length / 3 }, (_, i) => model.triangles.slice(i * 3, i * 3 + 3));
const WIDTH = 640, HEIGHT = 480;

// The 478 points as the landmark model gives them: pixels, y down, z away from the camera. yaw > 0 turns the nose to the right of the picture, pitch > 0 looks down.
function points({ yaw = 0, pitch = 0, roll = 0, x = 320, y = 240, cm = 9, shut = false, open = 0 } = {}) {
  const p = Array.from({ length: 468 }, (_, i) => model.points.slice(i * 3, i * 3 + 3).map(v => v / 100)), rad = d => d * Math.PI / 180;
  if (shut) for (const [a, b] of [[159, 145], [158, 153], [160, 144], [386, 374], [385, 380], [387, 373]]) p[a][1] = p[b][1] + 0.1;
  if (open) for (const i of [95, 88, 178, 87, 14, 317, 402, 318, 324, 146, 91, 181, 84, 17, 314, 405, 321, 375, 152]) p[i][1] -= open;
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) p.push([s * 3.17, 2.63, 3.9]); // the irises are not in the canonical model
  return Float32Array.from(p.flatMap(q => {
    let [a, b, c] = [q[0], q[1], q[2] + 2.4];
    [b, c] = [b * Math.cos(rad(pitch)) - c * Math.sin(rad(pitch)), b * Math.sin(rad(pitch)) + c * Math.cos(rad(pitch))];
    [a, c] = [a * Math.cos(rad(yaw)) + c * Math.sin(rad(yaw)), c * Math.cos(rad(yaw)) - a * Math.sin(rad(yaw))];
    [a, b] = [a * Math.cos(rad(roll)) + b * Math.sin(rad(roll)), b * Math.cos(rad(roll)) - a * Math.sin(rad(roll))];
    return [x + a * cm, y - b * cm, -c * cm];
  }));
}
const flat = (colour, light = () => 1) => { // a picture of one colour, with uneven light if wanted
  const px = new Uint8ClampedArray(G * G * 4);
  for (let i = 0; i < G * G; i++) for (let k = 0; k < 3; k++) px[i * 4 + k] = colour[k] * light(i % G / G, Math.floor(i / G) / G);
  return px;
};
const LIGHT = [214, 164, 138], DARK = [96, 62, 44];
function see(pose = {}, { mirror = false, size = 1, colour = LIGHT, light, person, room = 1 } = {}) {
  const face = makeFace(net), square = face.place(points(pose), { width: WIDTH, mirror, size });
  return { square, ...face.build(flat(colour, light), person, room) };
}
const cells = r => [...r.level.keys()].filter(i => r.level[i] > 0.3), luma = (r, i) => 0.3 * r.rgb[i * 3] + 0.59 * r.rgb[i * 3 + 1] + 0.11 * r.rgb[i * 3 + 2];
const spread = r => { const on = cells(r), xs = on.map(i => i % N), ys = on.map(i => Math.floor(i / N)); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

// position and size
{
  const r = see(), [x0, x1, y0, y1] = spread(r);
  check('a face fills the front', x1 - x0 >= 13 && y1 - y0 >= 16 && y1 === 19, `columns ${x0} to ${x1}, rows ${y0} to ${y1}`);
  check('in the middle', Math.abs(x0 + x1 - 19) <= 1);
  const other = see({ x: 150, y: 330, cm: 4.5 });
  check('wherever it is in the picture and however far away', mean(cells(r).map(i => Math.abs(r.depth[i] - other.depth[i]))) < 0.01 && Math.abs(other.square.side / r.square.side - 0.5) < 0.01, `square of ${Math.round(r.square.side)} and ${Math.round(other.square.side)} pixels`);
  const nose = cells(r).reduce((a, b) => (r.depth[b] < r.depth[a] ? b : a));
  check('the nose is in front and looks out of the front', r.depth[nose] < 2 && Math.abs(nose % N - 9.5) < 1 && Math.max(...cells(r).map(i => r.depth[i])) > 8, `nose at ${r.depth[nose].toFixed(1)}, sides at ${Math.max(...cells(r).map(i => r.depth[i])).toFixed(1)}`);
  const holes = [];
  for (let y = y0; y <= y1; y++) { const row = cells(r).filter(i => Math.floor(i / N) === y).map(i => i % N); if (row.length !== row.at(-1) - row[0] + 1) holes.push(y); }
  check('no holes at eyes and mouth', !holes.length, holes.join(' '));
  const small = spread(see({}, { size: 0.5 }));
  check('the size slider', small[3] - small[2] >= 7 && small[3] - small[2] <= 10, `rows ${small[2]} to ${small[3]} at 50 %`);
}

// The angle of the head, measured in the LEDs: which turn of the model fits the depths best
function angle(r, name, sign = 1) {
  let best = [Infinity];
  for (let a = -60; a <= 60; a++) {
    const p = points({ [name]: a, cm: 0.95, x: 0, y: 0 });
    let sum = 0, n = 0;
    for (let i = 0; i < 468; i++) {
      const x = Math.round(p[i * 3] * sign + 9.5), y = Math.round(p[i * 3 + 1] + 9.9), z = p[i * 3 + 2] + 10.5, c = y * N + x;
      if (x < 0 || y < 0 || x >= N || y >= N || r.level[c] < 0.3) { sum += 2; n++; continue; }
      if (z > r.depth[c] + 2) continue; // hidden behind the nose or a cheek
      sum += Math.min(3, Math.abs(z - r.depth[c])); n++;
    }
    if (sum / n < best[0]) best = [sum / n, a];
  }
  return best[1];
}
for (const [name, list] of [['yaw', [-45, -30, 0, 30, 45]], ['pitch', [-25, 0, 25]]]) {
  const got = list.map(a => angle(see({ [name]: a }), name));
  check(name === 'yaw' ? 'a turned head is turned as far in the box' : 'and a nodding one', got.every((g, i) => Math.abs(g - list[i]) <= 4), `${list.join(' ')} gives ${got.join(' ')} degrees`);
}
{
  const plain = see({ yaw: 30 }), mirrored = see({ yaw: 30 }, { mirror: true }), tip = r => cells(r).reduce((a, b) => (r.depth[b] < r.depth[a] ? b : a)) % N;
  check('mirrored like a mirror', angle(mirrored, 'yaw') <= -26 && tip(plain) > 12 && tip(mirrored) < 7, `nose in column ${tip(plain)}, mirrored ${tip(mirrored)}`);
  const half = light => see({}, { mirror: true, light: (x, y) => light(x, y) }), left = r => mean(cells(r).filter(i => i % N < 5).map(i => luma(r, i)));
  const lamp = half(x => (x < 0.3 ? 1 : 0.02)); // a lamp at the left of the picture is at the right of the mirror
  check('and the picture with it', left(lamp) < mean(cells(lamp).filter(i => i % N > 14).map(i => luma(lamp, i))));
}

// a face has to be readable: eyes, brows and mouth against the skin
const at = (r, x, y) => luma(r, Math.round(y) * N + Math.round(x));
for (const [name, colour] of [['light', LIGHT], ['dark', DARK]]) {
  const r = see({}, { colour }), shut = see({ shut: true }, { colour }), wide = see({ open: 2.5 }, { colour });
  const skin = mean([[6, 4], [9, 4], [13, 4], [5, 12], [14, 12]].map(q => at(r, ...q))), row = (r, y, from, to) => Array.from({ length: to - from + 1 }, (_, i) => at(r, from + i, y));
  const eye = [7, 8, 9].map(y => row(r, y, 4, 8)).flat(), lid = [7, 8, 9].map(y => row(shut, y, 4, 8)).flat();
  check(`${name} skin: bright enough to see`, skin > 0.2 && skin < 0.9, skin.toFixed(2));
  check(`${name} skin: eyes have white and a dark middle, closed ones have not`, Math.max(...eye) > 1.2 * skin && Math.min(...eye) < 0.35 * Math.max(...eye) && Math.min(...eye) < 0.6 * skin && Math.max(...lid) < 1.05 * skin, `white ${Math.max(...eye).toFixed(2)}, dark ${Math.min(...eye).toFixed(2)}, skin ${skin.toFixed(2)}, brightest when closed ${Math.max(...lid).toFixed(2)}`);
  check(`${name} skin: brows are darker`, Math.min(...row(r, 5, 4, 8), ...row(r, 6, 4, 8)) < 0.5 * skin);
  check(`${name} skin: an open mouth is dark`, at(wide, 9.4, 16) < 0.25 * skin && at(r, 9.4, 14) > 0.25 * skin, `${at(wide, 9.4, 16).toFixed(2)} against skin ${skin.toFixed(2)}`);
}
{
  const side = r => [[4, 5, 6], [13, 14, 15]].map(c => mean(c.flatMap(x => [11, 12, 13].map(y => at(r, x, y)))));
  const before = [0.3, 0.7].map(x => 1 - 0.75 * x), after = side(see({}, { light: x => 1 - 0.75 * x }));
  check('light from the side is evened out', Math.max(...after) / Math.min(...after) < 1.2, `${(before[0] / before[1]).toFixed(1)} times brighter in the picture, ${(Math.max(...after) / Math.min(...after)).toFixed(2)} in the box`);
}
{
  const bare = see(), hair = see({}, { person: new Float32Array(G * G).fill(1), colour: [30, 22, 18] }), extra = cells(hair).filter(i => !bare.level[i]);
  check('hair and outline around the face, behind it', extra.length > 40 && extra.every(i => hair.depth[i] > 4), `${extra.length} more LEDs, black hair glows with ${mean(extra.map(i => luma(hair, i))).toFixed(2)}`);
}

// from the relief to the box
{
  const relief = makeRelief(), lit = new Map(), draw = (n = 1) => { for (let k = 0; k < n; k++) { lit.clear(); relief.draw({}, 1 / 30, (i, l) => lit.set(i, l)); } return lit; };
  check('empty before the first picture', draw().size === 0);
  relief.take(see({ yaw: 40 }), 0.03);
  const r = see({ yaw: 40 }), full = new Set(draw(20).keys()), columns = new Map();
  for (const i of full) columns.set(i % 400, Math.min(columns.get(i % 400) ?? 99, Math.floor(i / 400)));
  check('each LED lies at its depth, with body behind it', cells(r).every(i => Math.abs(columns.get(i) - r.depth[i]) <= 0.51 && full.has(i + (columns.get(i) + 1) * 400)), `${full.size} LEDs`);
  let gaps = 0;
  for (const i of cells(r)) if (i % N < 19 && r.level[i + 1] > 0.3 && Math.abs(r.depth[i] - r.depth[i + 1]) < 5) { const [a, b] = [columns.get(i), columns.get(i + 1)], [near, far, k] = a < b ? [a, b, i] : [b, a, i + 1]; for (let z = near; z < far; z++) if (!full.has(k + z * 400)) gaps++; }
  check('no gaps from the side where it is steep', gaps === 0, `${gaps} missing`);
  { // turned in the box: quarter turns move every LED to its exact new place, in between nothing gets lost
    const turned = set => { const m = new Map(); relief.draw(set, 0, (i, l) => m.set(i, l)); return m; }, start = turned({}), M = N - 1, id = (x, y, z) => x + y * N + z * N * N;
    const moved = to => { const m = new Map(); for (const [i, l] of start) m.set(id(...to(i % N, Math.floor(i / N) % N, Math.floor(i / N / N))), l); return m; };
    const same = (a, b) => a.size === b.size && [...a].every(([i, l]) => Math.abs((b.get(i) ?? 9) - l) < 1e-5);
    check('turned by 90 it looks to the right side, by -90 to the left, by 180 to the back', same(turned({ turn: 90 }), moved((x, y, z) => [M - z, y, x])) && same(turned({ turn: -90 }), moved((x, y, z) => [z, y, M - x])) && same(turned({ turn: 180 }), moved((x, y, z) => [M - x, y, M - z])));
    check('tilted by 90 its top points to the right', same(turned({ tilt: 90 }), moved((x, y, z) => [M - y, x, z])));
    const sum = m => [...m.values()].reduce((s, l) => s + l, 0), parts = [15, 30, 45, 60, 75].flatMap(d => [sum(turned({ turn: d })), sum(turned({ tilt: d })), sum(turned({ turn: d, tilt: d }))]).map(s => s / sum(start));
    check('nothing gets lost in between', Math.min(...parts) > 0.75 && Math.max(...parts) < 1.2, `${Math.min(...parts).toFixed(2)} to ${Math.max(...parts).toFixed(2)} of the light`);
  }
  relief.take(null);
  const after = Math.max(0, ...draw(15).values()); draw(60);
  check('fades out when the face is gone', after > 0.2 && after < 0.6 && lit.size === 0, `${after.toFixed(2)} after half a second, dark after 2.5`);
}

// Everything near: a drawn depth map with a near block, a slope behind it and a far wall
{
  const { makeNear } = await import('../static/near.js'), side = 98, wall = 0.5;
  const scene = ({ x = 30, scale = 1, shift = 0, noise = 0, seed = 1 } = {}) => Float32Array.from({ length: side * side }, (_, i) => {
    const c = i % side, r = Math.floor(i / side), near = c >= x && c < x + 24 && r >= 20 && r < 70;
    return ((near ? 10 : r >= 70 ? 6 + (r - 70) / 7 : wall) + noise * Math.sin(i * 12.9898 + seed * i * 1.37 + seed)) * scale + shift;
  });
  const look = (opts = {}, map = scene(opts.scene)) => { const n = makeNear(); let r; for (let k = 0; k < (opts.times ?? 1); k++) r = n.build(map, side, flat([200, 60, 40]), opts); return Object.assign(r, { small: n.picture(opts) }); };
  const mid = r => { const front = cells(r).filter(i => r.depth[i] < 1.5 && i < 280); return [mean(front.map(i => i % N)), front.length]; };
  const r = look(), [column, count] = mid(r);
  check('the nearest thing is in front', count > 30 && Math.abs(column - 8) < 1, `${count} LEDs around column ${column.toFixed(1)}`);
  check('mirrored too', Math.abs(mid(look({ mirror: true }))[0] - 11) < 1);
  check('the wall behind stays dark', cells(r).every(i => i >= 280 || Math.abs(i % N - column) < 4));
  check('no wall of LEDs between near and far', cells(r).filter(i => i < 260).every(i => r.depth[i] < 3), 'at the edge of the block');
  check('what is farther away lies deeper', r.depth[14 * N + 2] > r.depth[19 * N + 2] + 3 && r.depth[19 * N + 2] < 8, `the floor goes from ${r.depth[14 * N + 2].toFixed(1)} to ${r.depth[19 * N + 2].toFixed(1)}`);
  check('the slider brings the room in', cells(look({ reach: 1 })).length > cells(r).length + 100 && cells(look({ reach: 0.2 })).length < cells(r).length, `${[0.2, 0.6, 1].map(reach => cells(look({ reach })).length).join(', ')} LEDs at 20, 60 and 100 %`);
  const dull = makeNear(); let d; for (let k = 0; k < 50; k++) d = dull.build(scene(), side, flat([60, 90, 120]));
  const top = i => Math.max(d.rgb[i * 3], d.rgb[i * 3 + 1], d.rgb[i * 3 + 2]), front = cells(d).filter(i => d.depth[i] < 1.5 && i < 280);
  check('near parts are really bright, also dull ones', mean(front.map(top)) > 0.7 && front.every(i => d.rgb[i * 3 + 2] > d.rgb[i * 3 + 1] && d.rgb[i * 3 + 1] > d.rgb[i * 3]), `${mean(front.map(top)).toFixed(2)} from a picture with 0.47, the colour stays`);
  const n = makeNear(), runs = [];
  for (let k = 0; k < 60; k++) runs.push(n.build(scene({ scale: 1 + 0.06 * Math.sin(k * 2.4), shift: 0.4 * Math.sin(k * 1.7), noise: 0.3, seed: k }), side, flat([200, 60, 40])));
  const late = runs.slice(30), on = cells(late[0]).filter(i => late.every(q => q.level[i] > 0.3)), swing = mean(on.map(i => Math.max(...late.map(q => q.depth[i])) - Math.min(...late.map(q => q.depth[i]))));
  check('steady although the model jumps', swing < 1.5, `${swing.toFixed(2)} LEDs between nearest and farthest while the numbers of the model change by 6 % and more`);
  const small = Float32Array.from({ length: side * side }, (_, i) => (Math.hypot(i % side - 70, Math.floor(i / side) - 30) < 14 ? 10 : wall)), f = makeNear();
  let g; for (let k = 0; k < 100; k++) g = f.build(small, side, flat([200, 60, 40]));
  const [x0, x1, y0, y1] = spread(g);
  check('something small fills the box after a while', x1 - x0 >= 14 && y1 - y0 >= 14 && Math.abs(x0 + x1 - 19) < 4, `columns ${x0} to ${x1}, rows ${y0} to ${y1}`);
  const colour = (s, x, y) => [...s.data.slice((y * s.side + x) * 4, (y * s.side + x) * 4 + 3)], a = colour(r.small, 40, 40), b = colour(r.small, 5, 5);
  check('the depth picture: near is pink, far is cyan', a[0] > 200 && a[1] < 80 && b[2] > b[0] * 2 && b[1] > b[0] * 2, `${a} and ${b}`);
}

// through the engine
{
  const inbox = [];
  globalThis.onmessage = null; globalThis.postMessage = m => inbox.push(m);
  await import('../static/engine.js');
  const tell = data => globalThis.onmessage({ data }), frame = async () => { inbox.length = 0; while (inbox.filter(m => m.type === 'frame').length < 8) await new Promise(r => setTimeout(r, 5)); return inbox.findLast(m => m.type === 'frame'); };
  tell({ type: 'set', values: { model: { size: 1, spin: 0, look: 'solid', paint: 'file' } } });
  tell({ type: 'camera' });
  tell({ type: 'relief', relief: see(), glide: 0.03 });
  const paint = async name => { tell({ type: 'set', values: { model: { size: 1, spin: 0, look: 'solid', paint: name } } }); return (await frame()).data; };
  const pink = await paint('depth'), r0 = see(), nose = cells(r0).reduce((a, b) => (r0.depth[b] < r0.depth[a] ? b : a)), at3 = i => [0, 1, 2].map(k => pink[(i + Math.round(r0.depth[i]) * 400) * 3 + k]);
  check('painted by depth: the nose is pink, the sides are not', at3(nose)[0] > 4 * at3(nose)[1] && at3(12 * N + 3)[2] > at3(12 * N + 3)[0], `${at3(nose)} and ${at3(12 * N + 3)}`);
  await paint('file');
  const f = await frame(), on = f.data.reduce((n, v, i) => n + (i % 3 === 0 && v > 20), 0);
  check('the engine shows it', on > 200 && f.ms < 10, `${on} bright LEDs, ${f.ms.toFixed(1)} ms per frame`);

  // Everybody keeps the own skin tone, measured in the bytes for the box: five tones, in good light and in a dim room
  const TONES = [[246, 224, 208], [226, 184, 156], [190, 138, 106], [132, 88, 62], [72, 46, 34]];
  const hue = ([r, g, b]) => Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180 / Math.PI, chroma = c => 1 - Math.min(...c) / Math.max(...c);
  // the whole picture: a fifth is skin, the rest a room that is mid grey on average, as cameras expose it
  const room = (skin, dim) => { const px = new Uint8ClampedArray(32 * 24 * 4); for (let i = 0; i < 768; i++) for (let k = 0; k < 3; k++) px[i * 4 + k] = (i % 5 ? 30 + i * 37 % 175 : skin[k]) * dim; return px; };
  const rows = [];
  for (const dim of [1, 0.4]) {
    const row = [];
    for (const skin of TONES) {
      const relief = see({}, { colour: skin.map(v => v * dim), room: exposure(room(skin, dim)) });
      tell({ type: 'camera' }); tell({ type: 'relief', relief, glide: 0.001 });
      const { data } = await frame(), cheek = [0, 0, 0], cells = [[5, 12], [14, 12], [6, 4], [13, 4], [9, 4]];
      for (const [x, y] of cells) { const i = y * N + x, z = Math.round(relief.depth[i]); for (let k = 0; k < 3; k++) cheek[k] += (data[(i + z * 400) * 3 + k] / 255) ** (1 / 2.2) / cells.length; }
      row.push({ light: 0.3 * cheek[0] + 0.59 * cheek[1] + 0.11 * cheek[2], hue: Math.abs(hue(cheek) - hue(skin)), chroma: Math.abs(chroma(cheek) - chroma(skin)) });
    }
    rows.push(row);
    const name = dim === 1 ? 'good light' : 'dim room', list = row.map(t => t.light.toFixed(2)).join(' ');
    check(`${name}: five skin tones stay apart and in order`, row.every((t, i) => !i || t.light < row[i - 1].light * 0.92), `brightness ${list}`);
    check(`${name}: hue and strength of the colour stay`, row.every(t => t.hue < 6 && t.chroma < 0.08), `off by up to ${Math.max(...row.map(t => t.hue)).toFixed(1)} degrees and ${Math.max(...row.map(t => t.chroma)).toFixed(2)}`);
  }
  check('a tone looks about the same in both rooms', rows[0].every((t, i) => Math.abs(rows[1][i].light / t.light - 1) < 0.15), rows[0].map((t, i) => (rows[1][i].light / t.light).toFixed(2)).join(' '));
}
check('files of the camera have a fixed checksum and address', [...Object.values(FILES).flat(), ...LICENCES].every(f => /^[0-9a-f]{64}$/.test(f.sha256) && f.bytes > 0 && !/latest|main|master/.test(f.from)));
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
