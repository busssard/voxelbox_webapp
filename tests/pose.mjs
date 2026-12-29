// node tests/pose.mjs [minutes to play]. Checks the averaged person of the camera: known bodies give the right figure in the box. And the game Block dodge:
// hits, punches, lives, the start with raised hands, always a way out, no flicker, colours. The bodies are calculated, nobody real.
const { AT, build, makePose, stand, fill, makeFigure } = await import('../static/pose.js');
const { N } = await import('../static/relief.js');
const { DODGE } = await import('../static/dodge.js');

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

// The game Block dodge
const dist = (x, y, z, a, b, c) => Math.hypot(x - a, y - b, z - c);
let chance = 1; Math.random = () => (chance = chance * 16807 % 2147483647) / 2147483647; // the same numbers in every run
const HOME = 2.5; // metres from the camera where the players of these tests begin
function make(options = {}) { // one game with a view inside
  const log = { said: [], scores: [] };
  const game = new Function('dist', 'person', 'say', 'score', 'digits', 'options', DODGE + `
;return { frame, hear, key, light, solid, ways, launch, points, hands, FAST, SAFE, SCALE, WAY, LEFT, DEEP, REACT, BACK, AGAIN, WIDE, RED, YELLOW, HAND, LIFE, SPARK, TINT, inReach,
  get now() { return { phase, blocks, lives, safe, time, punched, spot, up, place: now }; }, set: (name, value) => ({ blocks: v => blocks = v, time: v => time = v, next: v => next = v, punched: v => punched = v, safe: v => safe = v })[name](value) };`)(
    dist, { build, stand, fill, AT }, text => log.said.push(text), (points, over = false) => log.scores.push([points, over]), text => [...String(text)].map((c, i) => [i, 2 + +c]), options);
  return Object.assign(game, log);
}
const STILL = build(), UP = build({ elbowL: [-0.2, -1, 0], elbowR: [0.2, -1, 0] }), show = (game, x = 0, joints = STILL, glide = 0.02, z = 0) => game.hear({ figure: { joints, x, away: HOME + z * game.DEEP }, glide });
const at2 = (v, t) => (typeof v === 'function' ? v(t) : v), run = (game, seconds, x, joints, z = 0) => { for (let t = 0; t < seconds - 1e-6; t += DT) { show(game, at2(x, t), at2(joints, t), 0.02, at2(z, t)); game.frame(t, DT); } };
const empty = (x, options) => { const game = make(options); run(game, 0.2, x); game.key(); run(game, 0.1, x); game.set('next', 1e9); return game; }; // a game without blocks of its own
const drop = (game, x, y, w = 4, v = 6, red = true, z = 8, d = 4) => { const b = { red, x, z, w, d, h: 3, y, v }; game.now.blocks.push(b); return b; };

// 6. Beginning and end
{
  const game = make(); for (let t = 0; t < 3; t += DT) game.frame(t, DT);
  check('without a camera it plays by itself, and that counts for nothing', game.now.phase === 'demo' && !game.scores.length && game.now.blocks.length > 0);
  game.key(); game.hear(null); check('Start without somebody in the picture does not begin a game', game.now.phase === 'demo', 'nor does the last word of the microphone, if that was on before');
  run(game, 2, 0); check('somebody in the picture: the game waits', game.now.phase === 'wait' && /hands up/.test(game.said.at(-1)) && !game.now.blocks.length);
  const one = build({ elbowL: [-0.2, -1, 0] }); run(game, 2, 0, one); run(game, 0.8, 0, UP); const early = game.now.phase; run(game, 0.6, 0, UP);
  check('both hands up for a second begin, one hand does not', early === 'wait' && game.now.phase === 'play' && String(game.scores) === '0,false' && /yellow/.test(game.said.at(-1)), game.said.at(-1));
  const calm = make(); run(calm, 0.5, 0); calm.key('start'); check('a key begins too', calm.now.phase === 'play');

  game.set('next', 1e9); game.set('blocks', []);
  const lives = []; for (let n = 0; n < 3; n++) { drop(game, 8, 2); drop(game, 7, 1, 6, 6, false); run(game, 1.6, 0); lives.push(game.now.lives); run(game, 2.2, 0); }
  check('a hit costs exactly one life, also from two blocks at once', String(lives) === '2,1,0', lives.join(', '));
  check('after three it is over, and that is told once', game.now.phase === 'over' && game.scores.filter(s => s[1]).length === 1 && game.scores.at(-1)[0] === game.points() && game.points() > 5, game.said.at(-1));
  const lit = [...Array(400).keys()].filter(i => game.light[(i + 7 * 400) * 3 + 2] > 0.9).length;
  check('the points stand in the box', lit === String(game.points()).length, 'one LED per digit here, the real digits are checked in test.mjs');
  run(game, 20, 0); const later = game.now.phase; run(game, 1.2, 0, UP); check('and stay until both hands are up again', later === 'over' && game.now.phase === 'play' && game.now.lives === 3 && game.points() === 0);
  const most = empty(0); most.set('punched', 5000); check('never more points than the leaderboard takes', most.points() === 9999);
}
{
  const game = empty(0); drop(game, 8, 1); game.hear({ figure: null, glide: 0.02 }); for (let t = 0; t < 5; t += DT) game.frame(t, DT);
  const waits = game.now.blocks[0].y === 1 && game.now.lives === 3; run(game, 0.5, 0);
  check('nobody in the picture: the game stands still, and what was falling is gone afterwards', waits && game.now.phase === 'play' && !game.now.blocks.length);
  game.hear({ figure: null, glide: 0 }); check('the camera goes off: the game ends and counts', game.now.phase === 'over' && game.scores.at(-1)[1] && /Press Start/.test(game.said.at(-1)));
}

// 7. To the front and back
{
  const place = makePose(), where = o => { let f; for (let i = 0; i < 15; i++) f = place(...body(o), ROOM); return f.away; }, base = where({}), off = o => (where(o) - base) * 100;
  const steps = [-0.5, -0.25, 0.25, 0.5].map(d => off({ away: 2.6 + d })), poses = { 'arms up': { left: [175, 178], right: [175, 178] }, crouching: { crouch: 1 }, 'turned by 60': { yaw: 60 }, 'turned by 90': { yaw: 90 }, 'legs hidden': { hidden: [25, 26, 27, 28, 29, 30, 31, 32] }, 'at the side': { x: 0.6 }, 'a fist at the camera': { right: [90, 90, 90] } };
  check('the distance to the camera is measured', steps.every((v, i) => Math.abs(v - [-50, -25, 25, 50][i]) < 2), `steps of 50 and 25 cm to the front and back: ${steps.map(v => v.toFixed(0)).join(', ')} cm`);
  check('and stays the same for every pose', Object.values(poses).every(o => Math.abs(off(o)) < 3), Object.entries(poses).map(([n, o]) => `${n} ${off(o).toFixed(1)}`).join(', ') + ' cm');
  const go = (z, seconds, game = empty(0), x = 0) => { run(game, seconds, x, STILL, z); return game.now.spot[AT.hips * 3 + 2]; }, moved = [-0.5, 0, 0.5].map(z => go(z, 1));
  check('one step nearer brings the figure to the front, one back to the back', Math.abs(moved[0] - 2.5) < 0.6 && Math.abs(moved[1] - 9.5) < 0.2 && Math.abs(moved[2] - 16.5) < 0.6, `0.6 m to each side: layers ${moved.map(v => v.toFixed(1)).join(', ')}`);
  const shaky = empty(0), seen = []; for (let i = 0; i < 90; i++) { run(shaky, DT, 0, STILL, 0.02 * Math.sin(i * 2.1)); seen.push(shaky.now.place.z); }
  check('a distance that trembles does not move it', Math.max(...seen) - Math.min(...seen) < 1e-6, '2.4 cm to both sides');
  const far = make(); run(far, 1.5, 0, STILL, 0.9); far.key(); run(far, 0.3, 0, STILL, 0.9); const start = far.now.place.z; run(far, 1.5, 0, STILL, 2.4); const wall = far.now.place.z; run(far, 1, 0, STILL, 2);
  check('wherever somebody begins is the middle, and who goes too far can come back at once', Math.abs(start) < 0.05 && wall > 0.49 && far.now.place.z < 0.2, `begins at ${start.toFixed(2)}, the end at ${wall.toFixed(2)}, half a step back at ${far.now.place.z.toFixed(2)}`);
  const flat = empty(0, { flat: true }); check('or only to the left and right', Math.abs(go(0.5, 1, flat) - 9.5) < 0.2 && (flat.set('next', 0), run(flat, 0.1, 0), flat.now.blocks.every(b => b.z === 4 && b.d === 12)), 'the blocks are deep then');
}

// 8. Hits and punches
{
  const beside = empty(0); drop(beside, 13, 1); drop(beside, 2, 1); drop(beside, 8, 1, 4, 6, true, 12); drop(beside, 8, 1, 4, 6, true, 3); run(beside, 4, 0);
  check('beside, in front of and behind the body: no hit, also not on the hanging arms', beside.now.lives === 3 && !beside.now.blocks.length && !beside.now.punched);
  const safe = empty(0); drop(safe, 8, 3); run(safe, 1.2, 0); drop(safe, 8, 6, 4, 2); run(safe, 6, 0);
  check('a block that touches while nothing can hit never hits later', safe.now.lives === 2, `${safe.SAFE} seconds without another hit, the slow block needs 6`);
  const swing = t => build({ elbowR: [Math.sin(Math.max(0, t - 0.5) * 12), Math.cos(Math.max(0, t - 0.5) * 12), 0] }), punch = red => { const game = empty(0); drop(game, 13, 8, 4, 2, red); run(game, 0.72, 0, swing); return game; }, yes = punch(false), no = punch(true); // the arm turns from hanging to over the head in 0.26 seconds
  check('a punch breaks a yellow block and gives 5 points', yes.now.punched === 1 && !yes.now.blocks.length && yes.points() >= 5 && /Punch!/.test(yes.said.at(-1)));
  check('a red one stays, and one sees that the hand bounces off', !no.now.punched && no.now.blocks.length === 1 && no.hands.some(h => h.dull) && no.said.at(-1) === 'Red ones do not break' && no.now.lives === 3);
  const slow = t => build({ elbowR: [Math.sin(t), Math.cos(t), 0] }), lift = empty(0); drop(lift, 13, 6, 4, 2, false); run(lift, 2, 0, slow);
  check('a slow hand breaks nothing', lift.now.punched === 0 && lift.now.lives === 3);
  const roof = empty(0); drop(roof, 6, -3, 8, 6, false); run(roof, 3, 0, UP); check('hands held over the head are no roof', roof.now.lives === 2 && !roof.now.punched);
  const step = empty(-0.4); drop(step, 1, 9, 2, 1, false); run(step, 0.8, t => -0.4 + t * 0.9); check('a quick step is no punch', step.now.punched === 0, 'the hands move with the body');
  let through = 0; for (let n = 0; n < 200; n++) { const g = empty(0); const b = drop(g, 5 + n % 8, 1 + n % 5, 3 + n % 3, 9.5, true, 6 + n % 7); for (let t = 0; t < 3; t += 0.1) { show(g); g.frame(t, 0.1); } const reaches = b.x <= 10 && b.x + b.w > 9 && b.z <= 10 && b.z + 4 > 9; if (reaches && g.now.lives === 3) through++; }
  check('nothing falls through the body, also with 10 pictures per second', !through);
  // what the game counts on: a hand that goes up beside the head breaks every yellow block that comes down on the body, from wherever it comes, once its lowest row is in reach
  let tries = 0, missed = 0; const lifts = t => build({ elbowL: [-Math.sin(Math.min(3, t * 20)) - 0.2, Math.cos(Math.min(3, t * 20)), 0], elbowR: [Math.sin(Math.min(3, t * 20)) + 0.2, Math.cos(Math.min(3, t * 20)), 0] });
  for (const x of [-4, -3, -2, 0, 2, 4, 5]) for (const z of [-4, -2, 0, 2, 5]) for (const low of [5.2, 5.8, 6.4]) { const g = empty(0.05), b = drop(g, 8 + x, low - 2, 4, 7, false, 8 + z); if (![[0.7, b.x], [0, b.z]].every(([v, at]) => Math.abs(9.5 + v - at - 1.5) < 2 + g.WIDE)) continue; tries++; run(g, 0.25, 0.05, lifts); if (!g.now.punched) missed++; }
  check('raised hands reach whatever comes down on the body', !missed && tries > 40, `${tries} places and heights, ${missed} missed`);
}

// 9. Always a way out, wherever somebody stands. The game itself looks before each block, here it is measured again with the real figure and twice as fine in place and time.
// A way out: from REACT seconds after the mark on the floor steps of 6 LEDs per second to the side or the front, 4.5 to the back, and at most one punch at a yellow block that comes down on the body.
{
  const FINE = 4, STEP = 1 / 24, probe = empty(0), { REACT, BACK, AGAIN, WAY, LEFT, SCALE, WIDE, inReach } = probe, P = WAY * FINE + 1, HALF = 29, MASK = 2 ** HALF - 1; // places: P x P, a quarter of an LED apart. A row is two numbers of 29 bits
  const parts = Array.from({ length: FINE * FINE }, (_, n) => { const list = [], own = stand(STILL, SCALE, 9 + n % FINE / FINE, 9 + Math.floor(n / FINE) / FINE); fill(own, SCALE, (x, y, z, l, part) => { if (l > 0.5 && part !== 'arm' && part !== 'hand') list.push([x - 9, y, z - 9]); }); return list; }); // the LEDs of the body for each part of an LED
  const known = new Map(), cut = new Map();
  const shut = (b, t, spare) => { // the places where this block meets the body at this time. spare: LEDs to spare beside the widest part of the body, else it is the real figure
    const y = b.y + b.v * (t - b.born), from = Math.max(0, Math.ceil(y)), to = Math.min(19, Math.floor(y + b.h - 1));
    if (to < 8 || from > 19) return null;
    const name = [b.x, b.z, b.w, b.d, spare || [from, to]].join(); if (known.has(name)) return known.get(name);
    const rows = new Int32Array(P * 2), add = (i, k) => { rows[k * 2 + (i >= HALF)] |= 1 << i % HALF; };
    if (spare) for (let k = 0; k < P; k++) for (let i = 0; i < P; i++) { if ([[i, b.x, b.w], [k, b.z, b.d]].every(([v, at, size]) => Math.abs(LEFT + v / FINE - at - size / 2 + 0.5) < size / 2 + WIDE - 0.5 + spare)) add(i, k); }
    if (!spare) for (let k = 0; k < P; k++) for (let i = 0; i < P; i++) {
      const [x, z] = [i, k].map(v => LEFT + v / FINE), n = x % 1 * FINE + z % 1 * FINE * FINE, id = `${n},${from},${to}`;
      if (!cut.has(id)) cut.set(id, [...new Set(parts[n].filter(c => c[1] >= from && c[1] <= to).map(c => `${c[0]},${c[2]}`))].map(c => c.split(',').map(Number)));
      if (cut.get(id).some(([a, c]) => { const q = Math.floor(x) + a - b.x, w = Math.floor(z) + c - b.z; return q >= 0 && q < b.w && w >= 0 && w < b.d; })) add(i, k);
    }
    known.set(name, rows); return rows;
  };
  const move = (free, back) => { let lo0 = 0, hi0 = 0; for (let k = 0; k < P * 2; k += 2) { const lo = free[k], hi = free[k + 1], next = back && k + 2 < P * 2; free[k] = (lo | lo << 1 | lo >> 1 | (hi & 1) << HALF - 1 | lo0 | (next ? free[k + 2] : 0)) & MASK; free[k + 1] = (hi | hi << 1 | hi >> 1 | lo >> HALF - 1 | hi0 | (next ? free[k + 3] : 0)) & MASK >> 1; lo0 = lo; hi0 = hi; } };
  const whole = () => { const all = new Int32Array(P * 2); for (let k = 0; k < P * 2; k += 2) { all[k] = MASK; all[k + 1] = MASK >> 1; } return all; };
  const escape = (list, from, { spare = 0, punch = true, ready = 0 } = {}) => { // the places at the time `from` from which there is a way
    const count = Math.ceil((Math.max(from, ...list.map(b => b.born + (20 - b.y) / b.v)) - from) / STEP), yellow = punch ? list.filter(b => !b.red) : [], out = new Int32Array(P * 2);
    for (const one of yellow.length ? yellow : [null]) {
      const free = whole(), broken = whole();
      for (let n = count; n >= 0; n--) {
        const t = from + n * STEP, back = (n + 1) * BACK % 1 < BACK;
        move(free, back); if (one) move(broken, back);
        for (const b of list) { const rows = shut(b, t, spare); if (rows) for (let k = 0; k < rows.length; k++) { free[k] &= ~rows[k]; if (b !== one) broken[k] &= ~rows[k]; } }
        if (one && t >= ready && inReach(one.y + one.v * (t - one.born) + one.h - 1)) { const above = shut({ ...one, born: 0, v: 0, y: 8 }, 0, 0.5); for (let k = 0; k < above.length; k++) free[k] |= broken[k] & above[k]; } // the hand gets there from everywhere below it, see above
      }
      for (let k = 0; k < out.length; k++) out[k] |= free[k];
    }
    return out;
  };
  const count = rows => rows.reduce((n, m) => { for (; m; m &= m - 1) n++; return n; }, 0);
  const minutes = +process.argv[2] || 4; let launched = 0, reds = 0, launches = 0, looks = 0, unfair = 0, fewest = P * P, needed = 0, quickest = 0, crowd = 0; const t0 = performance.now();
  for (let n = 0; n < minutes; n++) { // every minute at another level, somebody who wanders about, breaks the yellow ones that come down on them and cannot be hit, so that blocks come wherever they are
    chance = n * 7919 + 11; const game = empty(0), born = [], wrong = new Set(); let clock = 0; game.set('next', 0); game.set('time', [0, 60, 160, 900][n % 4]);
    for (let i = 0; i < 1800; i++, clock += DT) {
      const before = new Set(game.now.blocks); show(game, 0.5 * Math.sin(clock * (0.7 + n % 5 / 3) + n), STILL, 0.02, 0.5 * Math.sin(clock * (0.5 + n % 4 / 4))); game.set('safe', 9); game.frame(clock, DT); game.now.blocks.forEach(b => { if (b.done) wrong.add(b); b.done = false; });
      const { x, z } = game.now.place; game.set('blocks', game.now.blocks.filter(b => b.red || !inReach(b.y + b.h - 1) || [[x, b.x, b.w], [z, b.z, b.d]].some(([v, a, size]) => Math.abs(LEFT + (v + 0.5) * WAY - a - size / 2 + 0.5) >= size / 2 + WIDE)));
      const fresh = game.now.blocks.filter(b => !before.has(b)); if (!fresh.length) continue;
      const old = born.filter(b => game.now.blocks.includes(b.own)), more = fresh.map(b => ({ ...b, born: clock, own: b })), at = clock - DT + REACT, all = [...old, ...more]; born.push(...more); // the game decided before this step
      // whoever breaks a yellow block before the first step stands in a world without it, and cannot punch again at once
      const reached = (b, row) => b.born + (row - b.y - b.h + 1) / b.v, worlds = [[[], 0], ...old.filter(b => !b.red && reached(b, 5.2) < at && reached(b, 7.4) > clock - DT).map(b => [[b], reached(b, 7.4) + AGAIN])], ways = whole().fill(0), steps = whole().fill(0);
      for (const [gone, ready] of worlds) {
        const left = old.filter(b => !gone.includes(b)), now = [...left, ...more], was = escape(left, at, { spare: 0.75, ready }), is = escape(now, at, { ready }), alone = escape(now, at, { punch: false });
        if (was.some((m, k) => m & ~is[k])) unfair++;
        looks++; is.forEach((m, k) => { ways[k] |= m; steps[k] |= alone[k]; });
      }
      if (!game.now.blocks.some(b => wrong.has(b))) fewest = Math.min(fewest, count(ways)); // a real player would not stand in a red block
      launches++; launched += more.length; reds += more.filter(b => b.red).length; needed += ways.some((m, k) => m & ~steps[k]); quickest = Math.max(quickest, more[0].v); crowd = Math.max(crowd, all.length);
    }
  }
  check('always a way out', !unfair && launches > minutes * 25, `${launched} blocks, ${Math.round(reds / launched * 100)} % of them red, in ${minutes} minutes up to ${quickest.toFixed(1)} LEDs per second and ${crowd} at once: ${unfair} of ${looks} times it was closed for somebody who had one with three quarters of an LED to spare`);
  check('and never only in a corner', fewest > P * P * 0.1, `in the worst moment from ${Math.round(fewest / P / P * 100)} % of the floor. ${Math.round(needed / launches * 100)} % of the times some places need the punch, everywhere else steps are enough. ${Math.round(performance.now() - t0)} ms`);

  // Somebody who steps and punches with human delays: sees a block REACT seconds after its mark, walks 6 LEDs per second and 4.5 to the back, punches up to 0.1 seconds too early or too late and only every 0.7 seconds
  const play = (seed, length, options) => {
    chance = seed * 104729; const game = make(options), seen = [], pace = 6, late = new Map(); let x = 0, z = 0, clock = 0, plan = null, count = -1, arm = -9; run(game, 0.2, 0); game.key();
    const leds = v => LEFT + (v + 0.5) * WAY, meet = (b, y, px, pz, spare) => y + b.h - 1 >= 8 && y <= 19 && [[px, b.x, b.w], [pz, b.z, b.d]].every(([v, at, size]) => Math.abs(v - at - size / 2 + 0.5) < size / 2 + WIDE - 0.5 + spare);
    const walk = (from, to, dt) => { const d = to.map((v, i) => v - from[i]), long = Math.hypot(...d), most = Math.min(1, dt * pace / (long || 1), d[1] > 0 ? dt * 4.5 / d[1] : 9); return from.map((v, i) => v + d[i] * most); };
    const good = (told, to, wait) => { let at = [leds(x), leds(z)], fist = arm + 0.7 - clock; const broken = new Set(), end = Math.max(...told.map(b => (20 - b.y) / b.v)); for (let t = 0; t < end; t += 0.05) { if (t >= wait) at = walk(at, to, 0.05); for (const b of told) { const y = b.y + b.v * t; if (broken.has(b)) continue; if (!b.red && y + b.h - 1 > 6.2 && y + b.h - 1 < 7.6 && t >= fist && meet(b, 8, ...at, 0.3)) { broken.add(b); fist = t + 0.7; } else if (meet(b, y, ...at, 0.3)) return false; } } return true; };
    for (; clock < length && game.now.phase === 'play'; clock += DT) {
      for (const b of game.now.blocks) if (!seen.some(s => s.b === b)) { seen.push({ b, at: clock - DT }); late.set(b, (Math.random() - 0.5) * 0.2); }
      const told = seen.filter(s => clock - s.at >= REACT && game.now.blocks.includes(s.b) && !s.b.done).map(s => s.b), here = [leds(x), leds(z)];
      if (told.length !== count) { // something new: stay, or the nearest place to go to, now or a little later
        count = told.length; plan = null;
        if (told.length && !good(told, here, 0)) { const plans = []; for (let a = 2.5; a <= 16.5; a++) for (let c = options?.flat ? 9.5 : 2.5; c <= (options?.flat ? 9.5 : 16.5); c++) for (const wait of [0, 0.3, 0.6, 0.9]) plans.push([Math.hypot(a - here[0], c - here[1]) + wait * 4, [a, c], clock + wait]); plan = plans.sort((a, b) => a[0] - b[0]).find(q => good(told, q[1], q[2] - clock)) ?? null; }
      }
      if (plan && clock >= plan[2]) [x, z] = walk(here, plan[1], DT).map(v => (v - LEFT) / WAY - 0.5);
      const above = told.find(b => !b.red && meet(b, 8, ...here, 0.3) && b.y + b.h - 1 > 6.2 + late.get(b) * b.v - b.v * 0.1); if (above && clock - arm > 0.7) arm = clock;
      const up = Math.max(0, Math.min(1, (clock - arm) / 0.15, (0.5 - clock + arm) / 0.2)) * 3; // up in 0.15 seconds, and down again
      show(game, x, build({ elbowL: [-Math.sin(up) - 0.25, Math.cos(up), 0], elbowR: [Math.sin(up) + 0.25, Math.cos(up), 0] }), 0.001, z); game.frame(clock, DT); // the delay is in REACT already
    }
    return { clock, lives: game.now.lives, points: game.points(), punched: game.now.punched };
  };
  const games = [1, 2, 3].map(n => play(n, 120));
  check('somebody who steps and punches like a person can go on for two minutes', games.every(g => g.clock >= 119), games.map(g => `${Math.round(g.clock)} s, ${g.lives} lives, ${g.punched} punches`).join('; '));
  const flat = [1].map(n => play(n, 60, { flat: true }));
  check('also only to the left and right', flat.every(g => g.clock >= 59), flat.map(g => `${Math.round(g.clock)} s, ${g.lives} lives, ${g.punched} punches`).join('; '));
}

// 10. What the eyes get
{
  const game = empty(0), hearts = () => [0, 1, 2].map(i => { let n = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) if (game.light[(2 + i * 6 + x + y * 20) * 3 + 2] > 0.8) n++; return n; }).map(n => n > 10).filter(Boolean).length, seen = [hearts()];
  for (let n = 0; n < 2; n++) { drop(game, 8, 2); run(game, 1.5, 0); seen.push(hearts()); run(game, 2.5, 0); }
  check('the lives are hearts at the top of the front', String(seen) === '3,2,1', `rows 0 to 3, ${seen.join(', ')}`);
  const early = empty(0); early.set('next', 0); run(early, 0.1, 0); const [first] = early.now.blocks, wait = (-first.y - first.h) / first.v + 0.1, lone = empty(0), b = drop(lone, 14, -6, 5, 6, true, 13, 4); run(lone, 0.05, 0);
  const marks = []; for (let i = 0; i < 400; i++) if (lone.light[(i % 20 + 380 + Math.floor(i / 20) * 400) * 3] > 0.45 && i % 20 > 12) marks.push([i % 20, Math.floor(i / 20)]);
  check('the mark on the floor is there before the block, as wide and as deep as it is', wait > 0.7 && marks.length === 14 && marks.every(([x, z]) => x >= b.x && x < b.x + 5 && z >= b.z && z < b.z + 4), `${wait.toFixed(1)} seconds before, its outline has ${marks.length} LEDs`);
  drop(lone, 13, -4, 7, 6, false, 13, 6); run(lone, 0.05, 0); const under = marks.map(([x, z]) => lone.light[(x + 380 + z * 400) * 3 + 1]);
  check('a red mark also shows under a yellow one', Math.max(...under) < 0.1);
  const ring = red => { const g = empty(0); if (red) drop(g, 8, -3); run(g, 0.1, 0); let white = 0; for (let i = 7; i < 13; i++) for (const z of [7, 8, 11, 12]) white += Math.min(...g.light.subarray((i + 380 + z * 400) * 3, (i + 380 + z * 400) * 3 + 3)) > 0.95; return white; };
  check('the ring around the feet turns white when something comes down there', ring(true) > 6 && ring(false) === 0, `${ring(true)} white LEDs`);

  // A flash is a change of a tenth of the full brightness and back. More than three per second on a quarter of the picture could cause a seizure (WCAG 2.3.1).
  const LINEAR = 2.2, BRIGHT = 0.8, worst = { share: 0 }, times = []; // as in engine.js
  for (let n = 1; n <= 4; n++) {
    chance = n * 31337; const g = make(), low = new Float32Array(400).fill(9), high = new Float32Array(400).fill(-9), way = new Int8Array(400), turns = Array.from({ length: 400 }, () => []);
    if (n > 1) { run(g, 0.2, 0); g.key(); g.set('time', n * 40); }
    for (let t = 0; t < 40; t += DT) {
      const wild = Math.sin(t * 9) * 1.5 + 1.5, t1 = performance.now(); // hands that go up and down as fast as they can, and nobody who dodges
      if (n > 1) show(g, 0.4 * Math.sin(t * n), build({ elbowL: [-Math.sin(wild), Math.cos(wild), 0], elbowR: [Math.sin(wild), Math.cos(wild), 0] })); if (n > 2 && g.now.phase === 'over') g.key();
      g.frame(t, DT); times.push(performance.now() - t1);
      for (let i = 0; i < 400; i++) {
        let shine = 0; for (let z = 0; z < 20; z++) { const o = (i + z * 400) * 3; shine += 0.2126 * (BRIGHT * g.light[o]) ** LINEAR + 0.7152 * (BRIGHT * g.light[o + 1]) ** LINEAR + 0.0722 * (BRIGHT * g.light[o + 2]) ** LINEAR; }
        shine = Math.min(1, shine); low[i] = Math.min(low[i], shine); high[i] = Math.max(high[i], shine);
        if (way[i] >= 0 && high[i] - shine >= 0.1) { way[i] = -1; low[i] = shine; turns[i].push(t); } else if (way[i] <= 0 && shine - low[i] >= 0.1) { way[i] = 1; high[i] = shine; turns[i].push(t); }
        while (turns[i][0] < t - 1) turns[i].shift();
      }
      worst.share = Math.max(worst.share, turns.filter(list => list.length > 6).length / 400);
    }
  }
  check('no flicker', worst.share < 0.1, `at most ${(worst.share * 100).toFixed(1)} % of the front flash more than three times in a second, 25 % would be too much`);
  times.sort((a, b) => a - b); check('fast enough for 30 pictures per second', times[times.length * 0.99 | 0] < 20, `${times[times.length >> 1].toFixed(2)} ms in the middle, 99 of 100 below ${times[times.length * 0.99 | 0].toFixed(1)} ms`);

  // colours as people see them who have no red, no green or no blue cones (Machado, Oliveira and Fernandes 2009), distance in CIELAB, as in tests/rocks.mjs
  const EYES = { 'all cones': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 'no red': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    'no green': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]], 'no blue': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]] };
  const { RED, YELLOW, HAND, LIFE, TINT } = game, found = [];
  for (const [name, m] of Object.entries(EYES)) {
    const lab = c => { const [r, g, b] = m.map(row => Math.min(1, Math.max(0, row.reduce((sum, v, i) => sum + v * c[i] ** LINEAR, 0)))), f = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116), [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map(f); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
    const apart = (a, b) => Math.round(dist(...lab(a), ...lab(b)));
    const all = { red: RED, yellow: YELLOW, hand: HAND, life: LIFE, head: TINT.head, body: TINT.body, leg: TINT.leg }, pairs = Object.keys(all).flatMap((a, i) => Object.keys(all).slice(i + 1).map(b => [apart(all[a], all[b]), a + ' and ' + b])).filter(([, p]) => /red|yellow|hand/.test(p)).sort((a, b) => a[0] - b[0]);
    found.push([name, pairs[0], apart(RED, YELLOW), Math.round(lab(YELLOW)[0] - lab(RED)[0])]);
  }
  check('colour blind people can tell red, yellow, hands, lives and the body apart', found.every(([, [least], both, lighter]) => least > 20 && both > 35 && lighter > 20), found.map(([name, [least, pair], both, lighter]) => `${name}: closest are ${pair} with ${least}, red to yellow ${both}, yellow is lighter by ${lighter}`).join('; ') + ' (2 is just visible)');
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
