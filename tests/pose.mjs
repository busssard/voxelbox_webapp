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
function make() { // one game with a view inside
  const log = { said: [], scores: [] };
  const game = new Function('dist', 'person', 'say', 'score', 'digits', DODGE + `
;return { frame, hear, key, light, solid, ways, launch, points, hands, FAST, SAFE, SCALE, WAY, LEFT, REACT, MOVE, BLOCK, HAND, LIFE, SPARK, TINT,
  get now() { return { phase, blocks, lives, safe, time, punched, spot, up }; }, set: (name, value) => ({ blocks: v => blocks = v, time: v => time = v, next: v => next = v, punched: v => punched = v, safe: v => safe = v })[name](value) };`)(
    dist, { build, stand, fill, AT }, text => log.said.push(text), (points, over = false) => log.scores.push([points, over]), text => [...String(text)].map((c, i) => [i, 2 + +c]));
  return Object.assign(game, log);
}
const STILL = build(), UP = build({ elbowL: [-0.2, -1, 0], elbowR: [0.2, -1, 0] }), show = (game, x = 0, joints = STILL, glide = 0.02) => game.hear({ figure: { joints, x }, glide });
const run = (game, seconds, x, joints) => { for (let t = 0; t < seconds - 1e-6; t += DT) { show(game, typeof x === 'function' ? x(t) : x, typeof joints === 'function' ? joints(t) : joints); game.frame(t, DT); } };
const empty = x => { const game = make(); run(game, 0.2, x); game.key(); run(game, 0.1, x); game.set('next', 1e9); return game; }; // a game without blocks of its own
const drop = (game, x, y, w = 4, v = 6) => { const b = { x, w, h: 3, y, v }; game.now.blocks.push(b); return b; };

// 6. Beginning and end
{
  const game = make(); for (let t = 0; t < 3; t += DT) game.frame(t, DT);
  check('without a camera it plays by itself, and that counts for nothing', game.now.phase === 'demo' && !game.scores.length && game.now.blocks.length > 0);
  game.key(); game.hear(null); check('Start without somebody in the picture does not begin a game', game.now.phase === 'demo', 'nor does the last word of the microphone, if that was on before');
  run(game, 2, 0); check('somebody in the picture: the game waits', game.now.phase === 'wait' && /hands up/.test(game.said.at(-1)) && !game.now.blocks.length);
  const one = build({ elbowL: [-0.2, -1, 0] }); run(game, 2, 0, one); run(game, 0.8, 0, UP); const early = game.now.phase; run(game, 0.6, 0, UP);
  check('both hands up for a second begin, one hand does not', early === 'wait' && game.now.phase === 'play' && String(game.scores) === '0,false');
  const calm = make(); run(calm, 0.5, 0); calm.key('start'); check('a key begins too', calm.now.phase === 'play');

  game.set('next', 1e9); game.set('blocks', []);
  const lives = []; for (let n = 0; n < 3; n++) { drop(game, 8, 2); drop(game, 7, 1, 6); run(game, 1.6, 0); lives.push(game.now.lives); run(game, 2.2, 0); }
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

// 7. Hits and punches
{
  const beside = empty(0); drop(beside, 13, 1); drop(beside, 2, 1); run(beside, 4, 0);
  check('beside the body: no hit, also not on the hanging arms', beside.now.lives === 3 && !beside.now.blocks.length && !beside.now.punched);
  const safe = empty(0); drop(safe, 8, 3); run(safe, 1.2, 0); drop(safe, 8, 6, 4, 2); run(safe, 6, 0);
  check('a block that touches while nothing can hit never hits later', safe.now.lives === 2, `${safe.SAFE} seconds without another hit, the slow block needs 6`);
  const swing = t => build({ elbowR: [Math.sin(Math.max(0, t - 0.5) * 12), Math.cos(Math.max(0, t - 0.5) * 12), 0] }), punch = empty(0); // the arm turns from hanging to over the head in 0.26 seconds
  drop(punch, 13, 8, 4, 2); run(punch, 0.72, 0, swing);
  check('a punch breaks a block and gives 5 points', punch.now.punched === 1 && !punch.now.blocks.length && punch.points() >= 5 && /Punch/.test(punch.said.at(-1)));
  const slow = t => build({ elbowR: [Math.sin(t), Math.cos(t), 0] }), lift = empty(0); drop(lift, 13, 6, 4, 2); run(lift, 2, 0, slow);
  check('a slow hand does not', lift.now.punched === 0 && lift.now.lives === 3);
  const roof = empty(0); drop(roof, 6, -3, 8); run(roof, 3, 0, UP); check('hands held over the head are no roof', roof.now.lives === 2 && !roof.now.punched);
  const step = empty(-0.4); drop(step, 1, 9, 2, 1); run(step, 0.8, t => -0.4 + t * 0.9); check('a quick step is no punch', step.now.punched === 0, 'the hands move with the body');
  let through = 0; for (let n = 0; n < 200; n++) { const g = empty(0); g.set('blocks', []); const b = drop(g, 5 + n % 8, 1 + n % 5, 3 + n % 3, 9.5); for (let t = 0; t < 3; t += 0.1) { show(g); g.frame(t, 0.1); } const reaches = b.x <= 10 && b.x + b.w > 9; if (reaches && g.now.lives === 3) through++; }
  check('nothing falls through the body, also with 10 pictures per second', !through);
}

// 8. Always a way out, without a single punch. The game itself looks before each block, here it is measured again with the real figure, in finer steps.
// Somebody is safe if they can still get past everything that is in the air, with half an LED to spare: they begin REACT seconds after the line on the floor and move MOVE LEDs per second.
{
  const FINE = 4, STEP = 1 / 60, probe = empty(0), { REACT, MOVE, WAY, LEFT, SCALE } = probe, PLACES = WAY * FINE + 1; // places: every quarter of an LED
  const bodies = Array.from({ length: PLACES }, (_, i) => { const m = new Int32Array(20); fill(stand(STILL, SCALE, LEFT + i / FINE), SCALE, (x, y, z, l, part) => { if (l > 0.5 && part !== 'arm' && part !== 'hand') m[y] |= 1 << x; }); return m; });
  const widest = bodies.map(m => m.reduce((s, r) => s | r, 0)), high = bodies[0].findIndex(r => r);
  const known = new Map(), blocked = (b, t, spare) => { // the places where it touches the body at this time
    const y = b.y + b.v * (t - b.born), from = Math.max(0, Math.ceil(y)), to = Math.min(19, Math.floor(y + b.h - 1)), name = [b.x, b.w, from, to, spare].join();
    if (known.has(name)) return known.get(name);
    const bits = (1 << b.w) - 1 << b.x, hit = (i, r) => (spare && r >= high ? widest[i] : bodies[i][r]) & bits, out = new Uint8Array(PLACES);
    for (let i = 0; i < PLACES; i++) for (let r = from; r <= to; r++) if (hit(i, r)) for (let k = Math.max(0, i - spare); k <= Math.min(PLACES - 1, i + spare); k++) out[k] = 1;
    known.set(name, out);
    return out;
  };
  const pace = MOVE * STEP * FINE; // quarters of an LED per step
  const escape = (list, from, spare = 0) => { // the places at the time `from` from which there is a way past all of the list. spare: quarters of an LED that stay free beside the widest part of the body
    const steps = Math.ceil((Math.max(...list.map(b => b.born + (20 - b.y) / b.v)) - from) / STEP); let free = new Uint8Array(PLACES).fill(1), owed = 0;
    for (let n = steps; n >= 0; n--) {
      const t = from + n * STEP;
      owed += pace; const far = Math.floor(owed); owed -= far;
      const next = new Uint8Array(PLACES), shut = list.map(b => blocked(b, t, spare));
      for (let i = 0; i < PLACES; i++) { let ok = 0; for (let k = Math.max(0, i - far); k <= Math.min(PLACES - 1, i + far); k++) ok |= free[k]; next[i] = ok && !shut.some(s => s[i]) ? 1 : 0; }
      free = next;
    }
    return free;
  };
  const minutes = +process.argv[2] || 12; let launched = 0, unfair = 0, narrow = 99; const t0 = performance.now(), quickest = [];
  for (let n = 0; n < minutes; n++) { // every minute at another level, somebody who wanders about and is never hit, so that blocks come wherever they are
    chance = n * 7919 + 11; const game = empty(0), born = []; let clock = 0; game.set('next', 0); game.set('time', n % 6 * 60);
    for (let i = 0; i < 1800; i++, clock += DT) {
      const before = new Set(game.now.blocks); show(game, 0.5 * Math.sin(clock * (0.7 + n % 5 / 3) + n)); game.set('safe', 9); game.frame(clock, DT); game.now.blocks.forEach(b => { b.done = false; });
      const fresh = game.now.blocks.filter(b => !before.has(b)); if (!fresh.length) continue;
      const old = born.filter(b => b.y + b.v * (clock - b.born) < 19.5), more = fresh.map(b => ({ x: b.x, w: b.w, h: b.h, v: b.v, y: b.y, born: clock })); born.push(...more); launched += more.length;
      const was = old.length ? escape(old, clock - DT + REACT, 2) : new Uint8Array(PLACES).fill(1), is = escape([...old, ...more], clock - DT + REACT); // the game decided before this step
      if (was.some((ok, k) => ok && !is[k])) { unfair++; } narrow = Math.min(narrow, is.reduce((s, v) => s + v, 0) / FINE); quickest.push(more[0].v);
    }
  }
  check('always a way out, without a punch', !unfair && launched > minutes * 30, `${launched} blocks in ${minutes} minutes up to ${Math.max(...quickest).toFixed(1)} LEDs per second, from every place with a way out that has half an LED to spare, with ${REACT} s to react and ${MOVE} LEDs per second. At least ${narrow.toFixed(1)} of ${WAY} LEDs were safe. ${unfair} times not, ${Math.round(performance.now() - t0)} ms`);

  // somebody who only steps aside, as late and as slowly as that
  const games = []; for (let n = 1; n <= 6; n++) {
    chance = n * 104729; const game = make(), seen = []; let x = 0, clock = 0; run(game, 0.2, 0); game.key();
    for (; clock < 120 && game.now.phase === 'play'; clock += DT) {
      for (const b of game.now.blocks) if (!seen.some(s => s.b === b)) seen.push({ b, at: clock - DT });
      const told = seen.filter(s => clock - s.at >= REACT && game.now.blocks.includes(s.b) && !s.b.done).map(s => ({ ...s.b, born: clock })), reach = MOVE * DT / WAY;
      if (told.length) { // the nearest place to go to and stand, now or a little later, without meeting anything known
        const here = (x + 0.5) * WAY * FINE, fast = MOVE * FINE, last = Math.max(...told.map(b => (20 - b.y) / b.v)), plans = [];
        for (let goal = 0; goal < PLACES; goal += 2) for (let wait = 0; wait < 1.3; wait += 0.2) plans.push([Math.abs(goal - here) + wait * fast * 0.6, goal, wait]);
        const free = (goal, wait) => { for (let t = 0; t < last; t += DT) { const p = Math.round(here + Math.max(-Math.max(0, t - wait) * fast, Math.min(Math.max(0, t - wait) * fast, goal - here))); if (told.some(b => blocked(b, clock + t, 1)[p])) return false; } return true; };
        const plan = told.some(b => blocked(b, clock, 1)[Math.round(here)]) || !free(here, 0) ? plans.sort((a, b) => a[0] - b[0]).find(q => free(q[1], q[2])) : null;
        if (plan && plan[2] < 0.1) x += Math.max(-reach, Math.min(reach, (plan[1] - here) / FINE / WAY));
      }
      show(game, x, STILL, 0.001); game.frame(clock, DT); // the delay is in REACT already
    }
    games.push(`${Math.round(clock)} s with ${game.now.lives} lives`);
  }
  check('somebody who only steps aside can go on for two minutes', games.every(g => /^120 s with [23]/.test(g)), games.join(', '));
}

// 9. What the eyes get
{
  const game = empty(0), hearts = () => [0, 1, 2].map(i => { let n = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) if (game.light[(2 + i * 6 + x + y * 20) * 3 + 2] > 0.8) n++; return n; }).map(n => n > 10).filter(Boolean).length, seen = [hearts()];
  for (let n = 0; n < 2; n++) { drop(game, 8, 2); run(game, 1.5, 0); seen.push(hearts()); run(game, 2.5, 0); }
  check('the lives are hearts at the top of the front', String(seen) === '3,2,1', `rows 0 to 3, ${seen.join(', ')}`);
  let red = 0; const early = empty(0); early.set('next', 0); run(early, 0.1, 0); const b = early.now.blocks[0]; for (let x = b.x; x < b.x + b.w; x++) if (early.light[(x + 19 * 20 + 4 * 400) * 3] > 0.3) red++;
  check('the line on the floor is there before the block', b.y + b.h < 0 && red === b.w);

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
  const { BLOCK, HAND, LIFE, TINT } = game, found = [];
  for (const [name, m] of Object.entries(EYES)) {
    const lab = c => { const [r, g, b] = m.map(row => Math.min(1, Math.max(0, row.reduce((sum, v, i) => sum + v * c[i] ** LINEAR, 0)))), f = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116), [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map(f); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
    const apart = (a, b) => Math.round(dist(...lab(a), ...lab(b)));
    found.push([name, apart(BLOCK, HAND), apart(BLOCK, LIFE), Math.min(...Object.values(TINT).map(c => apart(BLOCK, c))), apart(HAND, LIFE), Math.min(apart(HAND, TINT.head), apart(HAND, TINT.body), apart(HAND, TINT.leg)), Math.round(lab(HAND)[0] - lab(BLOCK)[0])]);
  }
  check('colour blind people can tell blocks, hands, lives and the body apart', found.every(([, ...all]) => Math.min(...all) > 15), `${found.map(([name, ...all]) => `${name} ${all.join(' ')}`).join(', ')} (block to hand, block to life, block to body, hand to life, hand to body, and how much lighter a hand is than a block; 2 is just visible)`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
