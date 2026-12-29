// node tests/pose.mjs. Checks the averaged person: known bodies give the right figure in the box. The bodies are calculated, nobody real.
const { AT, build, makePose, stand, fill, makeFigure } = await import('../static/pose.js');
const { N } = await import('../static/relief.js');

let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const WIDTH = 640, HEIGHT = 480, FOCUS = 500, DT = 1 / 30, rad = d => d * Math.PI / 180;

// A body in front of a camera, as the pose model gives it: 33 points in metres around the hips, and the same in the picture from 0 to 1.
// It faces the camera, so its left side is on the right of the picture. An arm is [degrees away from hanging down, the same for the forearm, turned to the front by].
function body({ left = [10, 10], right = [10, 10], crouch = 0, yaw = 0, x = 0, away = 2.6, tall = 1.75, hidden = [], noise = 0 } = {}) {
  const k = tall / 1.75, p = Array(33), plus = (a, b, s = 1) => a.map((v, i) => v + b[i] * s), rnd = () => (Math.random() + Math.random() - 1) * noise;
  const hips = [0, 0, 0], chest = [0, -0.5 * k, -0.15 * crouch], head = plus(chest, [0, -0.25 * k, 0]);
  for (let i = 0; i < 11; i++) p[i] = plus(head, [i === 7 ? 0.08 : i === 8 ? -0.08 : 0, 0, i === 7 || i === 8 ? 0 : -0.1], k);
  for (const [s, o, [up, fore, front = 0]] of [[1, 0, left], [-1, 1, right]]) {
    const way = a => [s * Math.sin(rad(a)) * Math.cos(rad(front)), Math.cos(rad(a)), -Math.sin(rad(a)) * Math.sin(rad(front))];
    p[11 + o] = plus(chest, [s * 0.18 * k, 0, 0]); p[13 + o] = plus(p[11 + o], way(up), 0.3 * k); p[15 + o] = plus(p[13 + o], way(fore), 0.26 * k);
    for (const i of [17, 19, 21]) p[i + o] = plus(p[15 + o], way(fore), 0.08 * k);
    const bend = rad(80 * crouch);
    p[23 + o] = plus(hips, [s * 0.1 * k, 0, 0]); p[25 + o] = plus(p[23 + o], [s * 0.04, Math.cos(bend), -Math.sin(bend)], 0.42 * k); p[27 + o] = plus(p[25 + o], [0, 1, 0], 0.42 * k);
    p[29 + o] = plus(p[27 + o], [0, 0.05, 0.04]); p[31 + o] = plus(p[27 + o], [s * 0.03, 0.06, -0.15]);
  }
  const floor = Math.max(p[27][1], p[28][1]), points = p.map(([a, b, c]) => [a * Math.cos(rad(yaw)) + c * Math.sin(rad(yaw)), b, c * Math.cos(rad(yaw)) - a * Math.sin(rad(yaw))]);
  return [points.map(q => ({ x: q[0] + rnd(), y: q[1] + rnd(), z: q[2] + rnd() })),
    points.map((q, i) => ({ x: 0.5 + FOCUS * (q[0] + x) / (away + q[2]) / WIDTH + rnd() / 4, y: 0.5 + FOCUS * (q[1] - floor + 1) / (away + q[2]) / HEIGHT + rnd() / 4, visibility: hidden.includes(i) ? 0.05 : 0.98 }))];
}
const ROOM = { width: WIDTH, height: HEIGHT, mirror: true, dt: DT }, SCALE = 9.2;
const see = (o, more) => makePose()(...body(o), { ...ROOM, ...more }), leds = f => stand(f.joints, SCALE, 9.5), at = (p, name) => [...p.subarray(AT[name] * 3, AT[name] * 3 + 3)], far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const cells = (p, scale = SCALE) => { const m = new Map(); fill(p, scale, (x, y, z, level, part) => { const i = x + (y + z * N) * N; if (level > (m.get(i)?.[0] ?? 0.5)) m.set(i, [level, part]); }); return m; };
const span = (m, k, ...parts) => { const list = [...m].filter(([, [, part]]) => !parts.length || parts.includes(part)).map(([i]) => Math.floor(i / N ** k) % N); return [Math.min(...list), Math.max(...list)]; };

// 1. The figure takes on the pose
{
  const p = leds(see()), m = cells(p), [top, bottom] = span(m, 1), [x0, x1] = span(m, 0, 'body'), [z0, z1] = span(m, 2, 'body');
  check('it stands on the floor and in the middle', bottom === 19 && top >= 1 && top <= 4 && x0 + x1 === 19 && z0 + z1 === 19, `rows ${top} to ${bottom}`);
  check('hanging hands are beside the legs', ['L', 'R'].every(s => at(p, 'hand' + s)[1] > at(p, 'hips')[1]) && span(m, 0, 'hand')[0] < x0 && span(m, 0, 'hand')[1] > x1);
  const up = leds(see({ left: [175, 178], right: [175, 178] })), high = cells(up);
  check('hands up are above the head and still in the box', ['L', 'R'].every(s => at(up, 'hand' + s)[1] < at(up, 'head')[1] - 1 && at(up, 'hand' + s)[1] > 0.5), `hands in row ${at(up, 'handL')[1].toFixed(1)}, head in row ${at(up, 'head')[1].toFixed(1)}`);
  check('two arms and a head can be told apart', [...Array(20).keys()].some(x => x > span(high, 0, 'head')[0] - 3 && ![...high.keys()].some(i => i % N === x && Math.floor(i / N) % N < at(up, 'head')[1])), 'a dark column between them');
  const wide = leds(see({ left: [90, 90], right: [90, 90] }));
  check('to the side: both at shoulder height, as wide as the box allows', ['L', 'R'].every(s => Math.abs(at(wide, 'hand' + s)[1] - at(wide, 'chest')[1]) < 0.6) && at(wide, 'handL')[0] < 3 && at(wide, 'handR')[0] > 16, `columns ${at(wide, 'handL')[0].toFixed(1)} and ${at(wide, 'handR')[0].toFixed(1)}`);
  const front = leds(see({ right: [90, 90, 90] }));
  check('a hand at the camera comes to the front', at(front, 'handR')[2] < at(front, 'shoulderR')[2] - 4.5, `layer ${at(front, 'handR')[2].toFixed(1)}`);
  const low = leds(see({ crouch: 1 }));
  check('crouching: lower, with both feet on the floor', at(low, 'head')[1] > at(p, 'head')[1] + 2.5 && span(cells(low), 1)[1] === 19 && at(low, 'kneeL')[2] < at(low, 'hipL')[2] - 2, `head in row ${at(low, 'head')[1].toFixed(1)} instead of ${at(p, 'head')[1].toFixed(1)}`);
  const side = leds(see({ yaw: 80 }));
  check('turned to the side: one shoulder in front of the other', Math.abs(at(side, 'shoulderL')[2] - at(side, 'shoulderR')[2]) > 3 && Math.abs(at(side, 'shoulderL')[0] - at(side, 'shoulderR')[0]) < 1);
}

// 2. Left and right, and the place in the room
{
  const one = { right: [170, 175] }, mirrored = leds(see(one)), straight = leds(see(one, { mirror: false }));
  check('left and right like in a mirror', at(mirrored, 'handR')[1] < at(mirrored, 'head')[1] && at(mirrored, 'handR')[0] > 10 && at(mirrored, 'handL')[1] > 10 && at(straight, 'handR')[0] < 9, 'the raised right hand is on the right, with the camera at the back of a phone on the left');
  const go = (x, away) => see({ x, away }).x, own = [-0.4, 0.4].map(x => go(x, 2.6)); // -0.4: to the left in the picture, which is the right of the person
  check('a step to the right goes to the right', own[0] > 0.2 && own[1] < -0.2 && Math.abs(go(0, 2.6)) < 0.01, `0.4 m give ${own.map(v => v.toFixed(2)).join(' and ')}, the ends are at 0.5`);
  check('as far from 2 m as from 3.5 m, and nearer in front of it', Math.abs(go(-0.4, 2) - go(-0.4, 3.5)) < 0.03 && go(-0.2, 1) > go(-0.2, 2.6) * 1.2, [1, 2, 2.6, 3.5].map(z => `${z} m: ${go(-0.2, z).toFixed(2)}`).join(', '));
  check('and not out of the box', go(-3, 3) === 0.5 && go(3, 3) === -0.5);
  const child = see({ tall: 1.15, left: [90, 90] }), adult = see({ tall: 1.95, left: [90, 90] });
  check('everybody becomes the same averaged person', child.joints.every((v, i) => Math.abs(v - adult.joints[i]) < 0.03), '1.15 m and 1.95 m tall');
}

// 3. What the camera does not see
{
  const legs = [23, 24, 25, 26, 27, 28, 29, 30, 31, 32], rest = leds(see()), desk = leds(see({ hidden: legs, left: [90, 90], crouch: 1 }));
  check('legs under a desk: the figure stands', Math.abs(at(desk, 'head')[1] - at(rest, 'head')[1]) < 0.7 && at(desk, 'footL')[1] > 17 && Math.abs(at(desk, 'handL')[1] - at(desk, 'chest')[1]) < 0.6, 'and the arms still move');
  const gone = leds(see({ hidden: [15, 17, 19, 21], left: [170, 90] }));
  check('a hand out of the picture is where its arm points to', at(gone, 'handL')[1] < at(gone, 'elbowL')[1] - 2.5);
  const place = makePose(); let last = null, most = 0, end;
  for (let i = 0; i < 90; i++) { const p = leds(place(...body({ crouch: 0.7, hidden: i > 30 && i < 60 ? legs : [] }), ROOM)); if (last) most = Math.max(most, ...Object.keys(AT).map(n => far(at(p, n), at(last, n)))); last = p; if (i === 59) end = at(p, 'head')[1]; }
  check('nothing jumps when the legs get out of sight and come back', most < 1 && Math.abs(end - at(rest, 'head')[1]) < 0.7, `at most ${most.toFixed(2)} LEDs from one picture to the next`);
}

// 4. Calm and quick
{
  const place = makePose(), seen = []; for (let i = 0; i < 90; i++) seen.push(leds(place(...body({ noise: 0.015 }), ROOM)));
  const shake = name => { const list = seen.slice(30).map(p => at(p, name)), mid = [0, 1, 2].map(k => list.reduce((s, q) => s + q[k], 0) / list.length); return Math.sqrt(list.reduce((s, q) => s + far(q, mid) ** 2, 0) / list.length); };
  check('stands still although the points tremble', shake('head') < 0.12 && shake('handL') < 0.25, `1.5 cm of noise: head ${shake('head').toFixed(2)}, hand ${shake('handL').toFixed(2)} LEDs`);
  const punch = makePose(), way = []; for (let i = 0; i < 40; i++) { const go = Math.min(1, Math.max(0, i - 20) / 5); way.push(at(leds(punch(...body({ right: [20 + 70 * go, 120 - 30 * go] }), ROOM)), 'handR')[0]); } // a punch to the side in 170 ms
  const real = Array.from({ length: 40 }, (_, i) => { const go = Math.min(1, Math.max(0, i - 20) / 5); return at(leds(see({ right: [20 + 70 * go, 120 - 30 * go] })), 'handR')[0]; }), half = list => { const goal = (list[19] + list.at(-1)) / 2, i = list.findIndex((v, k) => k > 19 && v >= goal); return i - (list[i] - goal) / (list[i] - list[i - 1]); };
  check('a punch is hardly later', (half(way) - half(real)) * DT < 0.03, `${((half(way) - half(real)) * DT * 1000).toFixed(0)} ms through the smoothing`);
}

// 5. In the engine
{
  const inbox = []; globalThis.onmessage = null; globalThis.postMessage = m => inbox.push(m);
  await import('../static/engine.js');
  const tell = data => globalThis.onmessage({ data }), frame = async (n = 8) => { inbox.length = 0; while (inbox.filter(m => m.type === 'frame').length < n) await new Promise(r => setTimeout(r, 5)); return inbox.findLast(m => m.type === 'frame'); };
  const lit = f => { const l = []; for (let i = 0; i < 8000; i++) if (Math.max(...f.data.subarray(i * 3, i * 3 + 3)) > 20) l.push(i); return l; }, set = (more = {}) => tell({ type: 'set', values: { model: { size: 1, look: 'solid', paint: 'file', turn: 0, tilt: 0, ...more } } });
  set(); tell({ type: 'camera' }); tell({ type: 'relief', relief: see({ right: [90, 90] }), glide: 0.03 });
  const f = await frame(), on = lit(f), blue = on.filter(i => f.data[i * 3 + 2] > 2 * f.data[i * 3]).length;
  check('the engine shows it', on.length > 120 && blue > 40 && f.ms < 10, `${on.length} bright LEDs, ${f.ms.toFixed(1)} ms per picture`);
  set({ turn: 90 }); const turned = new Set(lit(await frame())), want = on.map(i => 19 - Math.floor(i / 400) + Math.floor(i / 20) % 20 * 20 + i % 20 * 400);
  check('turned by 90 it looks to the right side of the box', want.filter(i => turned.has(i)).length > want.length * 0.95 && turned.size < want.length * 1.05);
  set({ size: 0.5 }); const small = lit(await frame()).map(i => Math.floor(i / 20) % 20);
  check('the size slider', Math.max(...small) === 19 && Math.min(...small) > 8, `rows ${Math.min(...small)} to 19 at 50 %`);
  set(); tell({ type: 'relief', relief: null }); await frame(80);
  check('nobody there: dark', lit(await frame(1)).length === 0);
  tell({ type: 'relief', relief: { level: new Float32Array(400).fill(1), depth: new Float32Array(400).fill(3), rgb: new Float32Array(1200).fill(1) }, glide: 0.03 });
  check('and back to a relief', lit(await frame(20)).length >= 400);
  const figure = makeFigure(), t0 = performance.now(), place = makePose(); for (let i = 0; i < 200; i++) { figure.take(place(...body({ left: [i % 180, i % 180] }), ROOM), 0.03); figure.draw({}, DT, () => {}); }
  check('fast enough', (performance.now() - t0) / 200 < 8, `${((performance.now() - t0) / 200).toFixed(2)} ms from the points to the LEDs`);
}
check('without directions it stands relaxed', build()[AT.handL * 3 + 1] > 0.4);
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
