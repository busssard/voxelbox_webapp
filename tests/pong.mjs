// node tests/pong.mjs [folder with the page files]. Checks the rules of Pong, how two players find each other, and what is refused.
// Everything runs on this computer, no public relay is asked. Games and searches run on their own clock, so minutes take a moment.
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startRelay } from './relay.mjs';

const here = dirname(fileURLToPath(import.meta.url)), dir = resolve(process.argv[2] || here + '/../static');
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const wait = ms => new Promise(done => setTimeout(done, ms));
const until = async (test, ms = 4000) => { const end = Date.now() + ms; while (!test() && Date.now() < end) await wait(10); return Boolean(test()); };
const { PATTERNS } = await import(dir + '/patterns.js');
const { createPairing, readCall, isSdp } = await import(dir + '/pair.js');
const { seatsFor } = await import(dir + '/four.js');
const { createRoom, readSeat } = await import(dir + '/room.js');
const { readFast, readSay, goesOn, limiter, STUN, WIN } = await import(dir + '/peer.js');
const { connect, sign, readEvent, newSecret, drafts, seal, unseal, seconds, setClock } = await import(dir + '/online.js');
const { createRelayed, readVia } = await import(dir + '/relayed.js');
const { schnorr, etc } = await import(dir + '/secp256k1.js');
let seed = 1;
const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; // the same games every time

// the game, straight from the preset, with its own clock
const { code } = PATTERNS.find(p => p.id === 'pong'), DT = 1 / 30, clock = { now: 0 }, spoken = [];
const maths = Object.create(Math, { random: { value: random } });
const digits = text => [...String(text)].flatMap((c, i) => [i * 7, i * 7 + 1].map(x => [x, 5 + c.charCodeAt(0) % 10])); // a stand in, the real ones are checked in test.mjs
const build = new Function('dist', 'say', 'digits', 'tell', 'performance', 'Math', code + `;return { frame, key, release, aim, touch, hear, pads, SLOW, FAST, FASTER, MOVE, LIVES, enter, fly: dt => fly(balls[0], dt), get ball() { return balls[0]; },
  get: () => ({ points: [count[0], count[2]], count, balls, last, four, by, phase, lit, side, role, off: balls[0].off, auto, lead }) };`);
const make = (tell = () => {}) => build((x, y, z, a, b, c) => Math.hypot(x - a, y - b, z - c), text => spoken.push(text), digits, tell, { now: () => clock.now }, maths);
const put = (g, p, v) => { g.enter('play'); g.ball.p.splice(0, 3, ...p); g.ball.v.splice(0, 3, ...v); };
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9), speed = g => Math.hypot(...g.ball.v), show = v => v.map(n => n.toFixed(2)).join(' ');
{
  const g = make();
  put(g, [17, 9, 9], [10, 0, 1]); g.fly(0.2);
  check('bounces off a side', near(g.ball.p, [17, 9, 9.2]) && near(g.ball.v, [-10, 0, 1]), 'one LED to the wall and one back');
  put(g, [17, 2, 9], [10, -10, 1]); g.fly(0.2);
  check('and off an edge', near(g.ball.v, [-10, 10, 1]));
  let wrong = 0;
  for (let i = 0; i < 20000; i++) {
    const v = [(random() - 0.5) * 60, (random() - 0.5) * 60, 0]; put(g, [1 + random() * 17, 1 + random() * 17, 9], v); g.fly(random() * 2);
    wrong += g.ball.p.some((c, a) => a < 2 && (c < 1 - 1e-9 || c > 18 + 1e-9)) || Math.abs(speed(g) - Math.hypot(...v)) > 1e-9;
  }
  check('never leaves through the four sides', !wrong, '20000 random flights, always the same speed');

  const tones = [[[9, 17, 9], [0, 10, 0]], [[9, 2, 9], [0, -10, 0]], [[17, 9, 9], [10, 0, 0]], [[9.5, 9.5, 17], [0, 0, 10]]].map(([p, v]) => { Object.assign(g.pads[2], { x: 9.5, y: 9.5 }); g.ball.tone = 3; put(g, p, v); g.fly(0.2); return g.ball.tone; });
  check('a new colour at the bottom and at the top, not at the sides and the paddles', tones.join() === '0,0,3,3');

  Object.assign(g.pads[2], { x: 9.5, y: 9.5 });
  put(g, [9.5, 9.5, 17], [0, 0, 10]); const missed = g.fly(0.1);
  check('a paddle in the way sends it back, just as fast', missed === -1 && near(g.ball.v, [0, 0, -10]), show(g.ball.v));
  put(g, [12, 7.5, 17], [0, 0, 10]); g.fly(0.1);
  check('where it hits decides where it goes', g.ball.v[0] > 2 && g.ball.v[1] < -1 && g.ball.v[2] < -7, show(g.ball.v));
  put(g, [14, 9.5, 17], [0, 0, 10]);
  check('beside the paddle it is a miss', g.fly(0.1) === 2 && g.ball.v[2] > 0);

  { // the ball starts slowly and gets faster evenly with time, whatever it hits. After a miss it starts slowly again
    const h = make(), seen = []; h.enter('play'); let off = 0, hits = 0, way = h.ball.v[2] > 0;
    for (let n = 0; n <= 50 * 30; n++) {
      const want = Math.min(h.FAST, h.SLOW + h.FASTER * n * DT); off = Math.max(off, Math.abs(speed(h) - want));
      if (n % 300 === 0) seen.push(speed(h).toFixed(1));
      for (const at of [0, 2]) Object.assign(h.pads[at], { x: Math.max(2.5, Math.min(16.5, h.ball.p[0])), y: Math.max(2.5, Math.min(16.5, h.ball.p[1])) });
      h.frame(n * DT, DT); if (way !== h.ball.v[2] > 0) { way = !way; hits++; }
    }
    check('the ball gets faster evenly with time', off < 1e-6 && hits > 20 && h.get().phase === 'play', `${seen.join(', ')} LEDs per second after 0 to 50 s, ${hits} hits`);
    Object.assign(h.pads[2], { x: 2.5, y: 2.5 }); put(h, [16, 16, 17], [0, 0, 20]); h.frame(0, 0.05); const lost = h.get().phase; for (let n = 0; n < 30 * 9 && h.get().phase !== 'play'; n++) h.frame(0, DT);
    check('after a point it starts slowly again', lost === 'point' && h.get().phase === 'play' && speed(h) < h.SLOW + 0.1, `${speed(h).toFixed(1)} LEDs per second`);
  }

  // the paddle stands somewhere behind the place where the ball will arrive, at top speed and with long steps
  let through = 0, hits = 0, fastest = 0, flat = 0;
  const limit = v => Math.max(2.5, Math.min(16.5, v)), arrives = (p, v, time) => { const q = (((p - 1 + v * time) % 34) + 34) % 34; return 1 + (q > 17 ? 34 - q : q); };
  put(g, [9.5, 9.5, 9.5], [12, 12, Math.sqrt(g.FAST ** 2 - 288)]);
  for (const dt of [DT, 0.1, 0.25]) for (let i = 0; i < 40000; i++) {
    const { p, v } = g.ball, away = v[2] > 0, time = Math.abs(((away ? 17.5 : 1.5) - p[2]) / v[2]);
    Object.assign(g.pads[away ? 2 : 0], { x: limit(arrives(p[0], v[0], time) + (random() - 0.5) * 6), y: limit(arrives(p[1], v[1], time) + (random() - 0.5) * 6) });
    through += g.fly(Math.min(dt, time + 0.02)) >= 0 || g.ball.p[2] < 1.5 - 1e-9 || g.ball.p[2] > 17.5 + 1e-9; // one hit per step, the next one needs the other paddle in its place
    hits += away !== g.ball.v[2] > 0; fastest = Math.max(fastest, speed(g)); flat += Math.abs(g.ball.v[2]) < speed(g) * 0.7;
  }
  check('never flies through a paddle', !through && !flat && hits > 9000 && Math.abs(fastest - g.FAST) < 1e-6, `${hits} hits at up to ${fastest.toFixed(1)} LEDs per second, in steps of up to a quarter of a second`);
}
{ // points and the end
  const g = make(); g.key('up'); g.release('up');
  const lose = who => { Object.assign(g.pads[who], { x: 2.5, y: 2.5 }); put(g, [17, 17, who ? 17 : 2], [0, 0, who ? 11 : -11]); for (let i = 0; i < 30 && g.get().phase === 'play'; i++) g.frame(0, DT); };
  lose(2);
  check('a miss is a point for the other side', String(g.get().points) === '1,0' && g.get().phase === 'point', spoken.at(-1));
  let shown = 0; const layers = new Set();
  for (;;) { g.frame(0, DT); if (g.get().phase !== 'point') break; shown++; for (const i of g.get().lit.keys()) layers.add(Math.floor(i / 400)); }
  check('the score stands in the box for three seconds, four LEDs deep', Math.abs(shown * DT - 3) < 0.1 && layers.size === 4, `${(shown * DT).toFixed(1)} s, layers ${[...layers].sort((a, b) => a - b)}`);
  let rest = 0; while (g.get().phase === 'ready') { g.frame(0, DT); rest++; }
  check('then the ball waits a moment and flies to the one who scored', rest * DT < 1 && g.get().phase === 'play' && g.ball.v[2] < 0);
  for (let i = 1; i < WIN; i++) { lose(0); lose(2); }
  check(`${WIN} points end the game`, g.get().phase === 'over' && String(g.get().points) === `${WIN},${WIN - 1}`, spoken.at(-1));
  for (let i = 0; i < 300; i++) g.frame(i * DT, DT);
  check('and the result stays', g.get().phase === 'over' && g.get().lit.size > 0);
  g.key('left'); check('against the computer any key starts again', String(g.get().points) === '0,0' && g.get().phase === 'ready');
}
{ // which way the numbers face: the own side in the preview, everybody in turn on the real box
  const g = make(), left = () => { const near = [...g.get().lit.keys()].map(i => [i % 20, Math.floor(i / 400)]); return near; };
  const face = () => { g.frame(0, 0); const at = left(), z = [Math.min(...at.map(a => a[1])), Math.max(...at.map(a => a[1]))]; const bright = [...g.get().lit].reduce((a, b) => (Math.max(...b[1]) > Math.max(...a[1]) ? b : a)); return Math.floor(bright[0] / 400) === z[0] ? 'front' : 'back'; };
  g.hear({ role: 'host' }); const host = face(); g.hear({ role: 'guest' }); const guest = face(); g.hear({ cube: true }); const box = face();
  check('numbers face the own side, and the front when they go to the box', host === 'front' && guest === 'back' && box === 'front');
}
{ // two players on one device
  const told = [], g = make(m => told.push(m)), run = n => { for (let i = 0; i < n; i++) g.frame(0, DT); }, xs = () => [0, 2].map(at => g.pads[at].x), ys = () => [0, 2].map(at => g.pads[at].y);
  g.hear({ role: 'both' }); run(1);
  g.key('right', 1); g.key('up', 2); run(5); const [a, b] = [xs(), ys()]; g.release('right', 1); run(5); const c = [xs(), ys()];
  check('both steer at the same time, each the own paddle', a[0] > 11 && a[1] === 9.5 && b[0] === 9.5 && b[1] < 7 && c[0][0] === a[0] && c[1][1] < b[1]);
  g.release('up', 2); g.key('right', 2); run(5); check('right is right for the one behind the box too', xs()[1] < 9.5); g.release('right', 2);
  g.aim({ x: 0, y: 1 }, 1); g.aim({ x: 0, y: 0 }, 2); const from = xs()[0]; run(1); const step = from - xs()[0]; run(60);
  check('positions from 0 to 1, seen by each player', String([xs(), ys()]) === '2.5,16.5,16.5,2.5' && step > 0 && step <= g.MOVE * 1.5 * DT + 1e-9, `at most ${(step / DT).toFixed(0)} LEDs per second`);
  g.aim({ y: 0.5 }, 1); run(60); check('one of the two is enough, and nonsense is ignored', String(g.pads[0].x + ',' + g.pads[0].y) === '2.5,9.5' && (g.aim({ x: 7, y: NaN }, 1), run(10), g.pads[0].x === 2.5));
  g.key('right', 1); run(3); check('a key takes over from a position', g.pads[0].x > 2.5); g.release('right', 1);
  check('the page hears where the paddles are', ['0.00,0.50', '0.00,0.00'].every((want, i) => { g.aim({ x: 0, y: i ? 0 : 0.5 }, i + 1); run(60); return told.at(-1).aims[i].x.toFixed(2) + ',' + told.at(-1).aims[i].y.toFixed(2) === want; }));
  g.enter('over'); g.key('left', 2); run(1); const early = g.get().phase; run(60); g.key('left', 2); const held = g.get().phase; g.release('left', 2); g.key('left', 2);
  check('a new game begins with a new key press, not with one from the last ball', early === 'over' && held === 'over' && g.get().phase === 'count');
}
{ // against the computer on the box: a real game from the start, with numbers for everybody around it
  const g = make(), run = n => { for (let i = 0; i < n; i++) g.frame(0, DT); }, readable = () => { // from the front or from the back: the brightest layer is the one to read
    let top = [0, 0]; for (const [i, c] of g.get().lit) if (Math.max(...c) > top[1]) top = [i, Math.max(...c)]; return Math.floor(top[0] / 400) < 10 ? 'front' : 'back'; };
  run(100); const demo = g.get().auto; g.hear({ cube: true }); run(1);
  check('sending begins a game against the computer', demo && !g.get().auto && g.get().phase === 'count' && String(g.get().points) === '0,0' && readable() === 'front', spoken.at(-1));
  while (g.get().phase !== 'play') run(1);
  run(5); const p = String(g.ball.p), before = String(g.get().points); g.hear({ cube: false }); g.hear({ cube: true });
  check('stopping and sending again does not disturb it', g.get().phase === 'play' && String(g.ball.p) === p && String(g.get().points) === before);
  Object.assign(g.pads[2], { x: 2.5, y: 2.5 }); put(g, [17, 17, 17], [0, 0, 11]); while (g.get().phase === 'play') run(1);
  run(5); const first = readable(); run(50);
  check('the score shows to the front, then to the back', g.get().phase === 'point' && first === 'front' && readable() === 'back');
  check('whoever was sending goes on in a game for two, never both', [[0, 0], [1, 0], [0, 1], [1, 1]].map(s => goesOn(...s)).join() === ',host,guest,host');
}
{ // a finger or the mouse on the box: the line of sight goes in at one place and out at another
  const walkTo = (role, side, from, to) => { const g = make(); if (role) g.hear({ role, side, four: side % 2 === 1 }); g.touch({ from, to, on: true, tap: false }); for (let i = 0; i < 40; i++) g.frame(0, DT); const { x, y } = g.pads[side ?? 0]; return [x, y].map(v => v.toFixed(1)).join(); };
  check('the paddle goes to where a finger points, from each side of the box', walkTo('', 0, [5, 12, 0], [9, 9, 19]) === '5.0,12.0' && walkTo('guest', 2, [5, 12, 19], [9, 9, 0]) === '5.0,12.0' && walkTo('guest', 1, [19, 12, 5], [0, 9, 9]) === '5.0,12.0' && walkTo('guest', 3, [0, 12, 5], [19, 9, 9]) === '5.0,12.0');
  check('at the edge it stays in the box, and a line along the side does not matter', walkTo('', 0, [0, 0, 0], [9, 9, 19]) === '2.5,2.5' && walkTo('host', 0, [5, 0, 3], [5, 19, 3]) === '9.5,9.5');
  const g = make(), press = on => g.touch({ from: [5, 5, 0], to: [5, 5, 19], on, tap: !on });
  press(true); check('the first touch begins a game', !g.get().auto && g.get().phase === 'ready');
  const from = g.pads[0].x; g.frame(0, DT); check('it does not jump, that would be unfair against keys', from > g.pads[0].x && from - g.pads[0].x <= g.MOVE * 1.5 * DT + 1e-9);
  press(false); for (let i = 0; i < 40; i++) g.frame(0, DT); check('and stays when the finger lets go', g.pads[0].x === 5); g.key('right'); g.frame(0, DT); check('a key takes over', g.pads[0].x > 5); g.release('right');
  g.enter('over'); press(true); for (let i = 0; i < 60; i++) g.frame(0, DT); press(true); const still = g.get().phase; press(false); press(true);
  check('after the end a new touch begins the next game, not the one from the last ball', still === 'over' && g.get().phase !== 'over');
}
{ // the way over the public servers
  const net = [], log = [[], []], now = { t: 0 }, GAME = 'ab'.repeat(8);
  const ends = [0, 1].map(i => createRelayed({
    game: GAME, clock: () => now.t, sending: () => i === 1, pass: (m, sure) => { for (let k = 0; k < 2; k++) if (random() > (sure ? 0.3 : 0.4)) net.push({ to: 1 - i, at: now.t + 80 + random() * 200, text: JSON.stringify(m) }); }, // each one twice, and a third of them gets lost
    opened: (...sends) => log[i].push('opened ' + sends), fast: text => log[i].push('fast ' + text), said: m => log[i].push('said ' + JSON.stringify(m)), closed: () => log[i].push('closed') }));
  for (let i = 0; i < 300; i++) { // their timers run in real time, their clock faster
    now.t += 200; if (i === 60) for (const m of [{ away: true }, { away: false }, { again: true }]) ends[0].say(m); if (i > 80) ends[0].fast({ n: i });
    for (const m of net.filter(m => m.at <= now.t)) { net.splice(net.indexOf(m), 1); ends[m.to].receive(JSON.parse(m.text)); }
    await wait(8);
  }
  const words = log[1].filter(l => l.startsWith('said')), fasts = log[1].filter(l => l.startsWith('fast')).map(l => JSON.parse(l.slice(5)).n);
  check('over the servers both say hello, and know who sends to the box', log[0][0] === 'opened false,true' && log[1][0] === 'opened true,false' && log.every(l => l.filter(w => w.startsWith('opened')).length === 1));
  check('words arrive exactly once and in order, also if a third gets lost', words.join() === 'said {"away":true},said {"away":false},said {"again":true}', words.length + ' words');
  check('news of the game arrive, never an older one after a newer one', fasts.length > 5 && fasts.every((n, i) => !i || n > fasts[i - 1]), `${fasts.length} of them`);
  const good = { via: GAME, n: 1, a: 0, s: [[1, '{"bye":true}']], f: '{}' }, wrong = [null, { ...good, via: 'cd'.repeat(8) }, { ...good, n: 0 }, { ...good, n: 1.5 }, { ...good, a: -1 }, { ...good, f: 'x'.repeat(401) }, { ...good, f: 5 }, { ...good, s: 'x' }, { ...good, s: [[1, 'x'.repeat(201)]] }, { ...good, s: [[0, '']] }, { ...good, s: Array(9).fill([1, '']) }];
  check('refuses wrong messages of this way', readVia(good, GAME)?.n === 1 && !wrong.some(m => readVia(m, GAME)), `${wrong.length} of them`);
  const before = log[1].length; ends.forEach(e => e.close()); ends[1].receive({ ...good, n: 99999, s: [[4, '{"bye":true}']] }); check('after the end nothing arrives', log[1].length === before);
}
{ // keys
  const g = make(), walk = (n = 10) => Array.from({ length: n }, () => { g.frame(0, DT); return { ...g.pads[g.get().side] }; });
  g.key('right'); const steps = walk().map((p, i, a) => p.x - (i ? a[i - 1].x : 9.5));
  check('a held key moves the paddle evenly', steps.every(s => Math.abs(s - g.MOVE * DT) < 1e-9), `${steps[0].toFixed(2)} LEDs per frame`);
  g.key('right'); g.key('up'); const [both] = walk(1); g.release('right'); g.release('up'); const still = walk(5);
  check('two keys at once, and it stops when they are let go', both.y < 9.5 && still.every(p => p.x === both.x && p.y === both.y));
  g.key('right'); check('stays inside the box', walk(100).at(-1).x === 16.5); g.release('right');
  g.hear({ role: 'guest' }); g.key('right'); const [r] = walk(1); g.release('right'); g.key('up'); const [u] = walk(1); g.release('up');
  g.hear({ role: 'host' }); g.key('right'); const [h] = walk(1);
  check('right is right for both, up is up', r.x < 9.5 && u.y < 9.5 && h.x > 9.5, 'they look from opposite sides');
  g.hear({ role: '' }); walk(200); check('without a player the computer plays both sides', g.get().auto && g.get().role === '');
}

// two computers with a slow, unreliable line in between, both players steer with keys
for (const [name, delay, jitter, loss, every = 0, most10 = 10] of [['a fast line', 0.005, 0.005, 0], ['60 to 90 ms each way with one of ten messages lost', 0.06, 0.03, 0.1], ['the public servers, 8 messages per second, 80 to 250 ms each way', 0.08, 0.17, 0.05, 0.125, 25]]) {
  const line = [], keys = [{}, {}], aim = [], next = [0, 0];
  let bad = 0;
  const sides = [0, 1].map(i => make(m => { // checked and copied like over the real line
    const got = readFast(JSON.stringify(m), i === 0); bad += !got;
    if (clock.now < next[i]) return;
    next[i] = clock.now + every * 1000 - 5;
    if (got && random() >= loss) line.push({ to: 1 - i, at: clock.now + (delay + random() * jitter) * 1000, got });
  }));
  sides[0].hear({ role: 'host' }); sides[1].hear({ role: 'guest' });
  let tones = 0, plays = 0, late = 0, differ = 0, jumps = 0, frames = 0, last = null, sum = 0, most = 0;
  while (frames < 30 * 600 && sides.some(s => s.get().phase !== 'over')) {
    clock.now += 1000 / 30; frames++;
    for (const m of line.filter(m => m.at <= clock.now)) { line.splice(line.indexOf(m), 1); sides[m.to].hear({ ...m.got, from: m.to ? 0 : 2 }); }
    sides.forEach((g, i) => { // steers like a person: towards the ball, a bit off
      if (frames % 45 === 1) aim[i] = [0, 1].map(() => (random() - 0.5) * 9);
      const [x, y] = [0, 1].map(a => g.ball.p[a] + aim[i][a] - (a ? g.pads[i * 2].y : g.pads[i * 2].x)), across = i ? -x : x;
      for (const [k, want] of Object.entries({ right: across > 0.6, left: across < -0.6, down: y > 0.6, up: y < -0.6 })) if (want !== Boolean(keys[i][k])) { keys[i][k] = want; (want ? g.key : g.release)(k); }
      g.frame(clock.now / 1000, DT);
    });
    const [h, g] = sides.map(s => s.get());
    late = String(h.points) === String(g.points) ? 0 : late + 1; tones += h.phase === 'play' && sides[0].ball.tone !== sides[1].ball.tone; plays += h.phase === 'play'; differ += late > most10; // pictures until the score has arrived
    const p = g.phase === 'play' ? sides[1].ball.p.map((v, a) => v + g.off[a]) : null;
    jumps += Boolean(p && last && Math.hypot(...p.map((v, a) => v - last[a])) > 3); last = p;
    const gap = Math.hypot(sides[0].pads[2].x - sides[1].pads[2].x, sides[0].pads[2].y - sides[1].pads[2].y); sum += gap; most = Math.max(most, gap);
  }
  const [h, g] = sides.map(s => s.get());
  check(`a whole game over ${name}`, !bad && h.phase === 'over' && g.phase === 'over' && String(h.points) === String(g.points) && !differ, `${h.points.join(' to ')} on both sides after ${Math.round(frames / 30)} s`);
  check('both see the ball in the same colour', tones / plays < 0.12, `${(100 - 100 * tones / plays).toFixed(1)} % of the time, the guest is a moment ahead`);
  check('the ball hardly jumps for the guest', jumps <= 4, `${jumps} jumps of more than 3 LEDs in ${frames} frames, the guest shows the ball ${Math.round(g.lead * 1000)} ms ahead`);
  check('the paddle of the guest follows at the host', sum / frames < 2.5, `${(sum / frames).toFixed(2)} LEDs behind on average, ${most.toFixed(1)} at most`);
}
{ // four players
  const g = make(), run = n => { for (let i = 0; i < n; i++) g.frame(0, DT); }, sides = ['computer', 'computer', 'computer', 'computer'];
  const begin = (by = sides) => { g.hear({ role: 'host', side: 0, four: true, by: [...by] }); };
  begin(); check('four begin with three lives each', String(g.get().count) === '3,3,3,3' && g.get().phase === 'count');
  const to = [[9.5, 9.5, 2], [17, 9.5, 9.5], [9.5, 9.5, 17], [2, 9.5, 9.5]], way = [[0, 0, -10], [10, 0, 0], [0, 0, 10], [-10, 0, 0]];
  const back = to.map((p, at) => { Object.assign(g.pads[at], { x: 9.5, y: 9.5 }); put(g, p, way[at]); return g.fly(0.1) === -1 && way[at].every((v, i) => !v || Math.sign(g.ball.v[i]) === -Math.sign(v)); });
  const missed = to.map((p, at) => { Object.assign(g.pads[at], { x: 2.5, y: 2.5 }); put(g, p, way[at]); return g.fly(0.1); });
  check('each of the four paddles sends it back, and each side can miss', back.every(Boolean) && missed.join() === '0,1,2,3');
  const lose = at => { Object.assign(g.pads[at], { x: 2.5, y: 2.5 }); put(g, to[at], way[at]); for (let i = 0; i < 30 && g.get().phase === 'play'; i++) g.frame(0, DT); };
  lose(1); check('a miss costs a life', String(g.get().count) === '3,2,3,3' && g.get().phase === 'point', spoken.at(-1));
  for (let i = 0; i < 2; i++) lose(1);
  put(g, to[1], way[1]); check('without lives the side is a wall', g.get().count[1] === 0 && g.fly(0.3) === -1 && g.ball.v[0] < 0, spoken.at(-1));
  for (let i = 0; i < 3; i++) lose(3);
  let stuck = 0, seen = 0; for (let k = 0; k < 200; k++) { put(g, [9.5, 5 + random() * 9, 3 + random() * 13], [12, 0, 0]); let t = 0; while (g.fly(DT) === -1 && Math.abs(g.ball.v[2]) < 3 && t < 10) t += DT; seen = Math.max(seen, t); stuck += t >= 10; }
  check('a ball between two walls comes back to the players', !stuck, `after ${seen.toFixed(1)} s at most`);
  for (let i = 0; i < 3; i++) lose(2); check('the last one wins', g.get().phase === 'over' && g.get().last === 0 && String(g.get().count) === '3,0,0,0', spoken.at(-1));
  begin(['here', 'computer', 'computer', 'computer']); while (g.get().phase !== 'play') run(1);
  const amount = []; for (let i = 0; i < 30 * 30; i++) { const b = g.get().balls[0]; for (const [n, ball] of g.get().balls.entries()) { ball.p = [9.5, 9.5, 9.5 + n]; } run(1); amount.push(g.get().balls.length); }
  check('a second and a third ball join in', amount[0] === 1 && amount.indexOf(2) / 30 > 7 && amount.indexOf(3) / 30 > 17 && Math.max(...amount) === 3, `after ${(amount.indexOf(2) / 30).toFixed(0)} and ${(amount.indexOf(3) / 30).toFixed(0)} s`);
  const right = [0, 1, 2, 3].map(at => { g.hear({ role: 'host', side: at, four: true, by: sides.map((_, i) => (i === at ? 'here' : 'computer')) }); g.key('right'); run(5); return Math.sign(g.pads[at].x - 9.5); });
  check('right is right from every side', right.join() === '1,1,-1,-1');
  g.hear({ role: 'host', side: 0, four: true, by: ['here', 'far', 'computer', 'computer'] }); while (g.get().phase !== 'play') run(1);
  let n = 0; const tell = () => g.hear({ from: 1, n: ++n, at: 1, x: 16.5, y: 9.5, dx: 0, dy: 0 }); for (let i = 0; i < 40; i++) { tell(); run(1); if (g.get().phase !== 'play') break; } const kept = g.pads[1].x;
  put(g, [9.5, 3, 9.5], [0.01, 0, 0]); run(45); const alone = g.pads[1].x; tell(); run(20); const again = g.pads[1].x; g.hear({ seat: 1, by: 'computer' }); tell(); put(g, [9.5, 3, 9.5], [0.01, 0, 0]); run(40);
  check('the computer takes over for somebody who is silent, and for good for somebody who left', kept === 16.5 && alone < 15 && again > alone && g.pads[1].x < 15 && g.get().by[1] === 'computer');
}
for (const [name, delay, jitter, every, most10] of [['slow lines', 0.03, 0.05, 0, 10], ['the public servers, 8 messages per second', 0.08, 0.17, 0.12, 25]]) { // a host and three guests
  const next = [0, 0, 0, 0];
  const line = [], keys = [{}, {}, {}, {}], aim = [[0, 0], [0, 0], [0, 0], [0, 0]], seats = [2, 0, 1, 3]; let bad = 0; // the host sits at the back
  const post = (to, from, m, fromHost) => { const got = readFast(JSON.stringify(m), fromHost, true); bad += !got; if (got && random() > 0.05) line.push({ to, at: clock.now + (delay + random() * jitter) * 1000, got: { ...got, from } }); }, due = i => clock.now >= next[i] && Boolean(next[i] = clock.now + every * 1000 - 5);
  const all = seats.map((side, i) => make(m => { if (!due(i)) return; if (i) post(0, side, m, false); else seats.slice(1).forEach((s, k) => post(k + 1, 2, { ...m, echo: m.echoes[s], echoes: undefined }, true)); }));
  all[0].hear({ role: 'host', side: 2, four: true, by: ['far', 'far', 'here', 'far'] }); seats.slice(1).forEach((side, k) => all[k + 1].hear({ role: 'guest', side, four: true }));
  let frames = 0, late = 0, differ = 0, jumps = 0, last = null;
  while (frames < 30 * 900 && all.some(g => g.get().phase !== 'over')) {
    clock.now += 1000 / 30; frames++;
    for (const m of line.filter(m => m.at <= clock.now)) { line.splice(line.indexOf(m), 1); all[m.to].hear(m.got); }
    all.forEach((g, i) => {
      const at = seats[i], deep = at % 2 ? 0 : 2, a = 2 - deep, sign = at < 2 ? 1 : -1, high = at === 1 || at === 2;
      if (frames % 45 === 1) aim[i] = [0, 1].map(() => (random() - 0.5) * 9);
      const b = g.get().balls.filter(b => b.v[deep] > 0 === high)[0] ?? g.ball, x = (b.p[a] + aim[i][0] - g.pads[at].x) * sign, y = b.p[1] + aim[i][1] - g.pads[at].y;
      for (const [k, want] of Object.entries({ right: x > 0.6, left: x < -0.6, down: y > 0.6, up: y < -0.6 })) if (want !== Boolean(keys[i][k])) { keys[i][k] = want; (want ? g.key : g.release)(k); }
      g.frame(clock.now / 1000, DT);
    });
    const s = all.map(g => g.get()), same = s.every(v => String(v.count) === String(s[0].count));
    late = same ? 0 : late + 1; differ += late > most10;
    const p = s[1].phase === 'play' ? s[1].balls[0].p.map((v, i) => v + s[1].balls[0].off[i]) : null; jumps += Boolean(p && last && Math.hypot(...p.map((v, i) => v - last[i])) > 3); last = p;
  }
  const ends = all.map(g => g.get());
  check(`a whole game of four over ${name}, the same on all four screens`, !bad && !differ && ends.every(e => e.phase === 'over' && e.last === ends[0].last && String(e.count) === String(ends[0].count)), `lives ${ends[0].count.join(', ')} after ${Math.round(frames / 30)} s, ${jumps} jumps of the ball`);
}
{ // the host stands still while the opponent is away
  const g = make(), run = n => { for (let i = 0; i < n; i++) g.frame(0, DT); };
  g.hear({ role: 'host' }); while (g.get().phase !== 'play') run(1);
  run(10); g.hear({ hold: true }); run(1); const p = String(g.ball.p); run(90);
  const stood = p === String(g.ball.p) && g.get().phase === 'ready'; g.hear({ hold: false }); let n = 0; while (g.get().phase !== 'play') { run(1); n++; }
  check('stands still while someone is away, and goes on after a moment', stood && n > 15 && n < 40, `${(n * DT).toFixed(1)} s`);
}

// finding each other: every player is a pairing on a shared clock, the network delays, repeats and loses messages
const SDP = (setup = 'actpass') => `v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\na=setup:${setup}\r\n`;
const gameId = () => Array.from({ length: 16 }, () => Math.floor(random() * 16).toString(16)).join(''), name = n => String(n).padStart(2, '0').repeat(32); // a key, sorted by number
function world(keys, { delay = [0.05, 0.4], loss = 0, twice = 0.2 } = {}) {
  let now = 0; const queue = [], players = new Map(), between = ([a, b]) => a + random() * (b - a), later = (s, run) => queue.push({ at: now + s, run });
  const post = (to, run) => { if (random() < loss) return; later(between(delay), run); if (random() < twice) later(between(delay) + 0.2, run); };
  const w = {
    log: [], get now() { return now; }, get all() { return [...players.values()]; },
    join(me) {
      const p = { me, games: [], gone: 0, open: true };
      players.set(me, p);
      p.pairing = createPairing({
        me, now, random, newGame: gameId,
        look: on => { for (const o of players.values()) if (o !== p) post(o, () => o.open && o.pairing.looks(me, on)); },
        call: (to, m) => { w.log.push([me, to, m.type]); const o = players.get(to); if (o) post(o, () => o.open && o.pairing.heard(me, JSON.parse(JSON.stringify(m)))); },
        describe: offer => new Promise(done => later(between([0.1, 1]), () => done(SDP(offer && 'active')))),
        found: r => p.games.push(r), gone: () => p.gone++,
      });
      return p;
    },
    async run(seconds, stop = () => false) {
      for (const end = now + seconds; now < end && !stop();) {
        now += 0.05;
        for (const q of queue.filter(q => q.at <= now)) { queue.splice(queue.indexOf(q), 1); q.run(); }
        for (let i = 0; i < 4; i++) await null;
        for (const p of players.values()) if (p.open) p.pairing.tick(now);
      }
    },
    pairs() { const games = new Map(); for (const p of players.values()) for (const g of p.games) games.set(g.game, [...(games.get(g.game) ?? []), { me: p.me, host: g.host }]); return [...games.values()]; },
    proper: () => w.pairs().every(g => g.length === 2 && g.filter(p => p.host).length === 1) && w.all.every(p => p.games.length <= 1), // one host, one guest, nobody in two games
  };
  keys.forEach(k => w.join(name(k)));
  return w;
}
{
  const w = world([1, 2]); await w.run(5);
  check('two people get the same game, one is the host', w.proper() && w.pairs().length === 1);
  check('they never invite each other', w.log.filter(l => l[2] === 'invite').every(l => l[0] === name(1)), 'the smaller key invites');
  for (const [n, times] of [[3, 150], [8, 25]]) {
    let bad = 0, slowest = 0; const enough = w => () => w.pairs().filter(g => g.length === 2).length >= Math.floor(n / 2);
    for (let i = 0; i < times; i++) { const w = world(Array.from({ length: n }, (_, k) => k + 1).sort(() => random() - 0.5)); await w.run(120, enough(w)); slowest = Math.max(slowest, w.now); await w.run(10); bad += !w.proper() || w.pairs().length !== Math.floor(n / 2); }
    check(n === 3 ? 'three wait at once: exactly two are paired' : 'eight at once: everybody gets a game', !bad, `${times} times with other delays, the slowest took ${slowest.toFixed(1)} s`);
  }
  let twice = 0, none = 0, half = 0;
  for (let i = 0; i < 60; i++) { const w = world([1, 2, 3, 4], { loss: 0.2 }); await w.run(60); twice += w.all.some(p => p.games.length > 1); half += w.pairs().some(g => g.length !== 2); none += !w.pairs().some(g => g.length === 2); }
  check('one of five messages lost: still nobody is in two games', !twice && !none, `60 times, in ${half} of them one side thought it had a game and the time limit of the direct connection has to end it`);
}
// the waiting room for a game of four: the same network
function rooms(keys, { delay = [0.05, 0.4], loss = 0, twice = 0.2 } = {}) {
  let now = 1000; const queue = [], all = new Map(), between = ([a, b]) => a + random() * (b - a);
  const post = run => { if (random() < loss) return; queue.push({ at: now + between(delay), run }); if (random() < twice) queue.push({ at: now + between(delay) + 0.3, run }); };
  const w = {
    get now() { return now; }, get all() { return [...all.values()]; }, get(n) { return all.get(name(n)); }, starts: [],
    join(n, since = Math.round(now)) {
      const me = name(n), p = { n, me, open: true, awake: true, seat: null, game: '', places: [], said: 0, newest: new Map() };
      all.set(me, p);
      p.room = createRoom({ me, since, now, random, newGame: () => gameId(), newKey: () => newSecret(), ready: () => ({ wish: -1, sends: false }),
        look: s => { const n = ++p.said; for (const o of all.values()) if (o !== p) post(() => { if (o.open && o.awake && n > (o.newest.get(me) ?? 0)) { o.newest.set(me, n); o.room.looks(me, s > 0, s); } }); }, // online.js drops what is older too
        call: (to, m) => { const o = all.get(to); if (o) post(() => o.open && o.awake && o.room.heard(me, JSON.parse(JSON.stringify(m)))); },
        seated: s => { p.seat = s; }, back: () => { p.seat = null; },
        begin: g => { p.game = g.game; w.starts.push([p.n, ...g.guests.map(x => all.get(x.key).n)]); for (const x of g.guests) { const o = all.get(x.key); post2(() => { if (o.open && o.seat?.game === g.game && o.room.step === 'seated') { o.game = g.game; o.room.playing(); } }); } } });
      return p;
    },
    close(n) { w.get(n).open = false; },
    async run(seconds, stop = () => false) { for (const end = now + seconds; now < end && !stop();) { now += 0.05; for (const q of queue.filter(q => q.at <= now)) { queue.splice(queue.indexOf(q), 1); q.run(); } for (const p of all.values()) if (p.open && p.awake) { p.room.tick(now); if (p.room.step !== 'over') { const at = p.room.place + '/' + p.room.people; if (p.places.at(-1) !== at) p.places.push(at); } } } },
    games() { const by = new Map(); for (const p of all.values()) if (p.game) by.set(p.game, [...(by.get(p.game) ?? []), p.n]); return [...by.values()].map(g => g.sort((a, b) => a - b).join('')).sort(); },
  };
  const post2 = run => queue.push({ at: now + 0.2, run }); // the start goes over a connection that loses nothing
  keys.forEach(k => w.join(k));
  return w;
}
{
  const w = rooms([]); for (let i = 1; i <= 4; i++) { w.join(i); await w.run(3); } await w.run(5, () => w.games()[0] === '1234');
  check('four come one after the other and play', w.games().join() === '1234', `${(w.now - 1009).toFixed(1)} s after the fourth. What they read: ${w.all.map(p => p.places.join(' ')).join(' | ')}`);
}
{ let bad = 0, slow = 0, worse = 0; for (let i = 0; i < 100; i++) { const w = rooms([1, 2, 3, 4], { loss: 0.2 }); await w.run(60, () => w.games()[0] === '1234'); bad += w.games().join() !== '1234'; slow = Math.max(slow, w.now - 1000); } check('all at once, one of five messages lost', !bad, `100 times, ${bad} without a game, the slowest took ${slow.toFixed(1)} s`); }
{ let bad = 0; for (let i = 0; i < 60; i++) { const w = rooms([]); let fell = false; for (let n = 1; n <= 3; n++) { w.join(n); await w.run(2 + random() * 5); } await w.run(60); fell = w.all.some(p => { const nums = p.places.map(s => +s.split('/')[0]), settled = nums.indexOf(p.n); return settled < 0 || nums.slice(settled).some(v => v !== p.n); }); bad += fell; } check('three wait for a minute: everybody keeps the place', !bad, `60 times, ${bad} changed`); }
{ const w = rooms([]); for (let i = 1; i <= 3; i++) { w.join(i); await w.run(2); } w.get(2).awake = false; await w.run(40); const without = [w.get(1), w.get(3)].map(p => p.room.place + '/' + p.room.people).join(); w.get(2).awake = true; await w.run(4); check('a phone in the pocket: the place is there again', without === '1/2,2/2' && w.all.map(p => p.room.place + '/' + p.room.people).join() === '1/3,2/3,3/3', without); w.join(4); await w.run(8); check('and it plays along', w.games().join() === '1234'); }
{ const w = rooms([]); for (let i = 1; i <= 3; i++) { w.join(i); await w.run(2); } w.close(1); await w.run(1); w.join(4); await w.run(9); const early = w.games().length; w.join(5); await w.run(30, () => w.games().length); await w.run(0.5); check('the first one is gone without a word: the others find each other', !early && w.games().join() === '2345', w.games().join()); }
{ const w = rooms([1, 2, 3, 4, 5, 6, 7, 8, 9]); await w.run(60, () => w.games().length === 2); await w.run(5); check('nine at once: two games, and one goes on waiting as the first', w.games().length === 2 && w.games().every(g => g.length === 4) && w.all.filter(p => !p.game).map(p => p.room.place + '/' + p.room.people).join() === '1/1', w.games().join()); }
{ const w = rooms([1, 2, 3]); await w.run(5); w.get(3).room.start(); await w.run(8, () => w.games().length); await w.run(0.5); check('somebody wants to begin with three', w.games().join() === '123' && w.starts.length === 1, w.games().join()); }
{ const w = rooms([1, 2, 3]); await w.run(5); w.close(1); w.get(3).room.start(); await w.run(25, () => w.games().length); await w.run(0.5); check('also if the first one has just gone', w.games().join() === '23', w.games().join()); }
{ const w = rooms([1]); await w.run(3); w.get(1).room.start(); await w.run(2); check('alone it begins against the computer', w.games().join() === '1'); }
{ let two = 0, held = 0, lone = 0; for (let i = 0; i < 80; i++) { const w = rooms([1, 2, 3, 4, 5, 6, 7], { loss: 0.15 }); for (let k = 0; k < 8; k++) { await w.run(random() * 3); const free = w.all.filter(p => p.open && !p.game); if (random() < 0.4 && free.length) free[Math.floor(random() * free.length)].open = false; else w.join(10 + k); } await w.run(90); const left = w.all.filter(p => p.open && !p.game); held += left.length >= 4; two += w.games().some(g => g.length === 0); lone += w.all.some(p => p.open && p.room.step === 'seated'); } check('people come and go at any moment: in the end fewer than four wait, nobody hangs', !held && !lone, `80 times, ${held} held up, ${lone} hanging`); }
{ const good = { type: 'seat', game: 'a'.repeat(16), key: 'b'.repeat(64) }; check('refuses wrong messages', readSeat(good) && ![null, {}, { ...good, game: 'x' }, { ...good, key: 'b' }, { ...good, type: 'sit' }, { type: 'here' }].some(readSeat) && readSeat({ type: 'here', game: good.game, wish: 9, sends: 1 }).wish === -1); }
{ // two pick the same third
  const sent = [], none = () => {}, [a, b, c] = [1, 2, 9].map(name), one = gameId(), two = gameId();
  const p = createPairing({ me: c, look: none, call: (to, m) => sent.push([to, m.type]), describe: async () => SDP('active'), found: none, gone: none, newGame: gameId }), last = () => sent.splice(0).map(s => s[1]).join();
  p.heard(a, { type: 'invite', game: one }); p.heard(b, { type: 'invite', game: two });
  check('two invite the same third: the first gets a yes, the second a no', JSON.stringify(sent) === JSON.stringify([[a, 'yes'], [b, 'no']])); last();
  p.heard(b, { type: 'offer', game: one, sdp: SDP() }); p.heard(a, { type: 'offer', game: two, sdp: SDP() }); await wait(0);
  check('an offer from the wrong person or for another game changes nothing', p.step === 'yes' && last() === 'no,no');
  p.heard(a, { type: 'offer', game: one, sdp: SDP() }); await wait(0); check('the right one does', p.step === 'over' && last() === 'answer');
  p.heard(a, { type: 'offer', game: one, sdp: SDP() }); check('the same offer again: the answer is sent again', last() === 'answer');
  p.heard(b, { type: 'invite', game: two }); check('an invitation arriving late, during the game, gets a no', p.step === 'over' && last() === 'no');
}
{ // people who vanish
  const line = { twice: 0, delay: [0.05, 0.05] };
  let w = world([1, 2, 3], line), [a, b, c] = w.all;
  c.open = false; await w.run(20);
  check('one closed the page while waiting: the other two find each other', a.games.length === 1 && b.games.length === 1 && w.proper(), `${w.log.filter(l => l[2] === 'invite' && l[1] === c.me).length} invitations went nowhere`);
  w = world([1, 2], line); [a, b] = w.all; await w.run(5, () => b.pairing.step === 'yes'); a.open = false; const from = w.now; await w.run(20, () => b.pairing.step === 'look');
  check('the host vanishes after the yes: the guest looks on', !b.games.length && b.pairing.step === 'look' && w.now - from < 11, `after ${(w.now - from).toFixed(1)} s`);
  c = w.join(name(3)); await w.run(15); check('and finds the next one', c.games.length === 1 && b.games.length === 1 && w.proper());
  w = world([1, 2], line); [a, b] = w.all; await w.run(5, () => a.pairing.step === 'offer'); b.open = false; await w.run(12);
  check('the guest vanishes after the offer: the host looks on', a.pairing.step === 'look' && !a.games.length);
  w = world([1, 2], line); [a, b] = w.all; await w.run(5, () => b.pairing.step === 'yes'); a.pairing.stop(); await w.run(0.2);
  check('pressing stop frees the other one at once', b.pairing.step === 'look');
  w = world([1, 2], line); [a, b] = w.all; await w.run(5, () => b.games.length); a.pairing.stop(); await w.run(0.2);
  check('also after the answer', b.gone === 1);
}
{ // what is refused before the pairing sees it
  const game = gameId(), offer = sdp => ({ type: 'offer', game, sdp }), refused = { nothing: null, text: 'invite', 'other type': { type: 'hello', game }, 'no game': { type: 'invite' }, 'strange game': { type: 'yes', game: '../../etc' }, 'game as number': { type: 'yes', game: 5 },
    'offer without a description': { type: 'offer', game }, 'offer that is too long': offer(SDP() + 'a=x\r\n'.repeat(900)), 'offer with sound': offer(SDP() + 'm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'), 'only sound': offer(SDP().replace('m=application', 'm=audio')), 'offer with control characters': offer(SDP() + 'a=\u0000\r\n'), 'offer as list': offer([SDP()]), 'offer with eleven addresses': offer(SDP() + 'a=candidate:1 1 udp 1 10.0.0.1 22 typ host\r\n'.repeat(11)) };
  const passed = Object.keys(refused).filter(k => readCall(refused[k]) !== null);
  check('refuses wrong calls', !passed.length && isSdp(SDP()) && !('more' in readCall({ ...offer(SDP()), more: 1 })), passed.join(', ') || Object.keys(refused).join(', '));
  const pad = { n: 5, at: 1000, x: 9.5, y: 3, dx: 1, dy: 0 }, state = { ...pad, echo: 900, phase: 'play', left: 0, points: [1, 2], p: [1, 2, 3], v: [4, -5, 11] }, fast = (m, host) => readFast(typeof m === 'object' && !(m instanceof ArrayBuffer) ? JSON.stringify(m) : m, host);
  check('right messages of a game are read', fast(pad, false)?.x === 9.5 && fast(state, true)?.points[1] === 2 && fast({ ...state, tone: 2 }, true).tone === 2 && fast({ ...state, tone: 'red' }, true).tone === 0 && !['role', 'hold', 'cube', 'again'].some(k => k in fast({ ...state, role: 'host', hold: true, cube: true, again: true }, true)), 'without the words only the page may say');
  const wrong = [[{ ...pad, x: 25 }], [{ ...pad, x: '9' }], [{ ...pad, x: null }], [{ ...pad, dx: 5 }], [{ ...pad, n: 0.5 }], [{ ...pad, n: -1 }], [{ x: 1, y: 1 }], ['null'], ['[]'], ['{'], ['"x"'], ['{"n":1e999}'], [' '.repeat(500) + JSON.stringify(pad)], [new ArrayBuffer(8)],
    [pad, true], [{ ...state, phase: 'won' }, true], [{ ...state, points: [1, 8] }, true], [{ ...state, points: [1, 1.5] }, true], [{ ...state, points: [1] }, true], [{ ...state, points: { 0: 1, 1: 1, length: 2 } }, true], [{ ...state, p: [1, 2, 300] }, true], [{ ...state, v: [1, 2, 1e6] }, true], [{ ...state, v: [1, 2, null] }, true], [{ ...state, left: 99 }, true], [{ ...state, echo: 'x' }, true]];
  const taken = wrong.filter(([m, host]) => fast(m, Boolean(host)) !== null).map(w => JSON.stringify(w));
  check('refuses wrong messages of a game', !taken.length, taken.join(' ') || `${wrong.length} of them: outside the box, wrong types, impossible score, too long, not JSON`);
  const four = { n: 5, at: 1, echo: 0, phase: 'play', left: 0, last: 3, count: [3, 0, 2, 1], balls: [{ p: [1, 2, 3], v: [4, 5, 6], tone: 1 }], pads: [pad, pad, pad, pad] }, ball = four.balls[0], as4 = m => readFast(JSON.stringify(m), true, true);
  const wrong4 = [{ ...four, last: 4 }, { ...four, count: [3, 0, 2] }, { ...four, count: [4, 0, 2, 1] }, { ...four, count: [1.5, 0, 2, 1] }, { ...four, balls: [] }, { ...four, balls: [ball, ball, ball, ball] }, { ...four, balls: [{ ...ball, p: [1, 2] }] }, { ...four, balls: [null] }, { ...four, pads: [pad, pad, pad] }, { ...four, pads: [pad, pad, pad, { ...pad, x: 99 }] }, { ...four, phase: 'x' }, { ...four, n: '5' }, { ...four, x: 'y'.repeat(2000) }, state, pad, null].filter(m => as4(m) !== null);
  check('the same for a game of four', as4(four)?.count[2] === 2 && as4(four).pads[3].x === 9.5 && !('hold' in as4({ ...four, hold: true })) && !wrong4.length, wrong4.map(m => JSON.stringify(m)).join(' ') || '16 wrong ones refused');
  check('everybody gets the side of the own choice, or one that is left', [[-1, -1, -1, -1], [1, -1], [2, 2, 0], [-1, 3, 3, 3], [3]].map(w => seatsFor(w).join('')).join() === '0213,13,230,1302,3', [[1, -1], [2, 2, 0], [-1, 3, 3, 3]].map(w => `${w.join(' ')} gives ${seatsFor(w).join(' ')}`).join(', '));
  const four4 = ['{"go":4,"host":0,"holder":0}', '{"go":1,"holder":0}', '{"holder":-2}', '{"away":1}'].filter(t => readSay(t) !== null);
  check('and refuses wrong words for a game of four', !four4.length && readSay('{"go":1,"host":0,"holder":-1}').go === 1 && readSay('{"holder":-1}').holder === -1, four4.join(' '));
  const says = ['{"box":"mine"}', '{"box":1}', '{"away":"yes"}', '{"again":1}', '{"hello":5}', '{}', 'null', '5', 'x', '{"bye":' + ' '.repeat(300) + 'true}'].filter(t => readSay(t) !== null);
  check('refuses wrong words', !says.length && readSay('{"box":""}').box === '' && readSay('{"bye":true}').bye && readSay('{"hello":"a"}').sends === false && readSay('{"hello":"a","sends":1}').sends === false && readSay('{"hello":"a","sends":true}').sends, says.join(' '));
  let t = 0, read = 0; const may = limiter(60, () => t); for (let i = 0; i < 5000; i++) { t += 1; read += may(); }
  check('reads only so many messages', read > 300 && read < 430, `${read} of 5000 in 5 s`);
}

// messages over relays on this computer
const second = () => Math.floor(Date.now() / 1000), key = s => etc.bytesToHex(schnorr.getPublicKey(etc.hexToBytes(s)));
{
  const [ann, bob, eve] = [newSecret(), newSecret(), newSecret()], now = second(), offer = { type: 'offer', sdp: SDP() }, sealed = await seal(ann, key(bob), offer);
  check('only the two can read a sealed message', (await unseal(bob, key(ann), sealed))?.sdp === SDP() && (await unseal(ann, key(bob), sealed))?.sdp === SDP() && await unseal(eve, key(ann), sealed) === null && await unseal(eve, key(bob), sealed) === null && !atob(sealed).includes('webrtc') && sealed !== await seal(ann, key(bob), offer));
  const changed = sealed.slice(0, 40) + (sealed[40] === 'A' ? 'B' : 'A') + sealed.slice(41);
  check('a changed one is refused', await unseal(bob, key(ann), changed) === null && await unseal(bob, key(ann), 'no base64 !') === null && await unseal(bob, key(ann), '') === null);
  const way = 'a=candidate:4108316890 1 udp 2113937151 2001:0db8:85a3:0000:0000:8a2e:0370:7334 50526 typ srflx raddr 2001:0db8:85a3:0000:0000:8a2e:0370:7335 rport 50526 generation 0 network-id 1 network-cost 999\r\n', long = SDP() + way.repeat(10) + `a=x-${'x'.repeat(400)}\r\n`, size = (await seal(ann, key(bob), { type: 'answer', game: gameId(), sdp: long })).length;
  check('a description with ten long addresses fits', isSdp(long) && size <= 4000, `${long.length} characters become ${size}`);
  const call = (to, text, at = now) => sign(ann, drafts.call(to, text, at)), look = over => sign(ann, { ...drafts.look(true, now), ...over }), good = await call(key(bob), sealed);
  check('right events are read', (await readEvent(good))?.to === key(bob) && (await readEvent(await look()))?.looking === true && (await readEvent(await sign(ann, drafts.lookFour(now - 40, now))))?.since === now - 40 && (await readEvent(await sign(ann, drafts.lookFour(0, now))))?.looking === false);
  const wrong = { 'changed message': { ...good, content: changed }, 'sent on to someone else': { ...good, tags: [['d', 'voxelbox-pong-call'], ['p', key(eve)]] }, 'another sender': { ...good, pubkey: key(eve) }, 'too old': await call(key(bob), sealed, now - 120), 'from the future': await look({ created_at: now + 120 }), 'to nobody': await sign(ann, { ...drafts.call('', sealed, now), tags: [['d', 'voxelbox-pong-call']] }),
    'too long': await call(key(bob), 'A'.repeat(4001)), 'looking as text': await look({ content: '{"looking":"yes"}' }), 'five in a group of four': await sign(ann, { ...drafts.lookFour(2, now), content: '{"looking":true,"found":4}' }), 'waits since tomorrow': await sign(ann, drafts.lookFour(now + 86400, now)), 'waits since yesterday': await sign(ann, drafts.lookFour(now - 86400, now)), 'since as text': await sign(ann, { ...drafts.lookFour(2, now), content: '{"looking":true,"found":0,"since":"1"}' }), 'group without a number': await sign(ann, { ...drafts.lookFour(2, now), content: '{"looking":true}' }), 'long look': await look({ content: `{"looking":true,"x":"${'x'.repeat(300)}"}` }), 'as a score': await look({ kind: 38512 }) };
  const read = []; for (const k in wrong) if (await readEvent(wrong[k]) !== null) read.push(k);
  check('refuses wrong events', !read.length, read.join(', ') || Object.keys(wrong).join(', '));
}
{
  const relays = [await startRelay(), await startRelay()], links = [0, 1, 2].map(() => connect({ relays: relays.map(r => r.url), secret: newSecret() })), t0 = Date.now(), now = () => (Date.now() - t0) / 1000;
  await until(() => links.every(l => l.state === 'ready'));
  const players = await Promise.all(links.map(async link => {
    const p = { games: [], heard: 0, link };
    p.meeting = await link.meet({ looks: (k, on) => p.pairing?.looks(k, on), heard: (k, m) => { p.heard++; p.pairing?.heard(k, m); } });
    p.pairing = createPairing({ ...p.meeting, now: now(), newGame: () => newSecret().slice(0, 16), describe: async offer => SDP(offer && 'active'), found: r => p.games.push(r), gone: () => {} });
    p.timer = setInterval(() => p.pairing.tick(now()), 100);
    return p;
  }));
  const paired = () => players.filter(p => p.games.length);
  check('three over two relays: two get the same game', await until(() => paired().length === 2) && paired()[0].games[0].game === paired()[1].games[0].game && paired()[0].games[0].host !== paired()[1].games[0].host, `after ${Date.now() - t0} ms`);
  const third = players.find(p => !p.games.length);
  check('the third goes on looking, and the others know', await until(() => third?.pairing.step === 'look' && paired()[0].link.looking() === 1 && third.link.looking() === 0), 'shown as one person');
  const all = relays[0].got, calls = all.filter(e => e.tags[0][1] === 'voxelbox-pong-call');
  check('nothing but looking and sealed messages on the relay', calls.length >= 4 && calls.every(e => !atob(e.content).includes('webrtc')) && all.every(e => calls.includes(e) || /^{"looking":(true|false)}$/.test(e.content)), `${calls.length} sealed messages of up to ${Math.max(...calls.map(e => e.content.length))} characters`);
  check('every search has its own key', new Set(all.map(e => e.pubkey)).size === 3 && players.every(p => all.some(e => e.pubkey === p.meeting.me)));
  await third.link.here(false, 0); for (let i = 0; i < 90; i++) await third.meeting.call(paired()[0].meeting.me, { type: 'no', game: '0'.repeat(16) });
  await until(() => all.length > calls.length + 90); const ahead = Math.max(...all.map(e => e.created_at)) - second();
  check('many messages in a row keep the right time', ahead <= 12, `90 more, the newest one is ${ahead} s ahead, more than 60 would be refused`);
  third.pairing.stop(); third.meeting.leave(); await wait(150); const before = third.heard, old = newSecret();
  relays[0].pass(await sign(old, drafts.call(third.meeting.me, await seal(old, third.meeting.me, { type: 'invite', game: gameId() }), second()))); await wait(150);
  check('an old invitation reaches nobody after the search', third.heard === before);
  players.forEach(p => clearInterval(p.timer)); links.forEach(l => l.close()); relays.forEach(r => r.stop());
}

// a game over the relays: sealed, spread over all of them, and read without checking the signature, because only the opponent can seal for this key
{
  const relays = await Promise.all([1, 2, 3, 4, 5].map(() => startRelay())), links = [0, 1].map(() => connect({ relays: relays.map(r => r.url), secret: newSecret() }));
  await until(() => links.every(l => l.state === 'ready')); await wait(150);
  const got = [[], []], [a, b] = await Promise.all(links.map((l, i) => l.meet({ looks() {}, heard: (from, m) => got[i].push([from, m]) }))); a.play(b.me); b.play(a.me); await wait(150);
  const before = relays.map(r => r.got.length); for (let i = 0; i < 20; i++) await a.pass({ i }, false); await until(() => got[1].length >= 20); await wait(50); const each = relays.map((r, i) => r.got.length - before[i]);
  check('messages of a game take turns over the relays', each.every(n => n === 8) && got[1].length === 20 && got[1].every(([from, m]) => from === a.me && Number.isInteger(m.i)), `20 messages, on each relay ${each.join(', ')}, every one arrives once`);
  await b.pass({ word: 1 }, true); await until(() => got[0].length); await wait(50); check('what must arrive goes to all of them', got[0].length === 1 && relays.every((r, i) => r.got.length - before[i] === 9));
  const table = newSecret(); a.play([b.me], table); b.play([a.me], table); await wait(20); got[1].length = 0; await a.pass({ all: 1 }, false, [b.me]); await until(() => got[1].length); check('one message for a whole table, sealed with its key', got[1][0]?.[1].all === 1 && relays.flatMap(r => r.got).filter(e => e.content[0] === '*').length === 2);
  const last = relays.flatMap(r => r.got).filter(e => e.content[0] === '*').at(-1), liar = newSecret(); got[1].length = 0; relays[0].pass(await sign(liar, { kind: last.kind, tags: last.tags, content: last.content, created_at: second() })); relays[0].pass({ ...last, id: 'f'.repeat(64) }); await wait(150); check('it counts only with the signature of somebody at the table', !got[1].length);
  const eve = newSecret(), forged = await sign(eve, drafts.call(b.me, await seal(eve, b.me, { i: 99 }), second())); relays[0].pass({ ...forged, pubkey: a.me }); await wait(100);
  check('a stranger cannot speak for the opponent', !got[1].some(([, m]) => m.i === 99));
  const says = ahead => setClock(async () => ({ headers: new Headers({ date: new Date(Date.now() - ahead * 1000).toUTCString() }) })), off = () => Date.now() / 1000 - seconds();
  await says(90); const fast = off(); await says(-300); const slow = off(); await says(1); const right = off();
  check('a wrong clock is put right with the time of the server', Math.abs(fast - 90) < 2.5 && Math.abs(slow + 300) < 2.5 && right >= 0 && right < 1, `${fast.toFixed(1)} s ahead, ${(-slow).toFixed(1)} s behind`);
  links.forEach(l => l.close()); relays.forEach(r => r.stop());
}

// in the real engine: keys that are let go, and messages in both directions
{
  const inbox = []; globalThis.onmessage = null; globalThis.postMessage = m => inbox.push(m);
  await import(dir + '/engine.js');
  const say = m => globalThis.onmessage({ data: m }), told = () => inbox.filter(m => m.type === 'tell').map(m => m.data), listen = async ms => { inbox.length = 0; await wait(ms); return told(); };
  say({ type: 'thumbs', list: [{ id: 'pong', code }] }); say({ type: 'code', code, restart: true }); await wait(120);
  check('alone it tells nobody anything', !told().length && inbox.some(m => m.type === 'thumb') && !inbox.some(m => m.type === 'codeError'));
  say({ type: 'hear', data: { role: 'guest' } }); say({ type: 'key', name: 'up' }); await wait(250); say({ type: 'release', name: 'up' }); await wait(80);
  const still = await listen(150), y = still[0]?.y;
  check('a key goes down and up again', still.length > 2 && y < 9 && still.every(m => m.y === y && m.dy === 0 && readFast(JSON.stringify(m), false)), `the paddle stopped at ${y}`);
  say({ type: 'set', values: { paused: true } }); say({ type: 'key', name: 'up' }); check('no key during a pause', (await listen(100)).every(m => m.y === y)); say({ type: 'set', values: { paused: false } });
  say({ type: 'hear', data: { role: 'host' } }); const game = await listen(150);
  check('the host tells the whole game', game.length > 2 && game.every(m => readFast(JSON.stringify(m), true)?.phase === 'count'));
  say({ type: 'code', code: PATTERNS.find(p => p.id === 'snake').code, restart: true }); for (const m of [{ type: 'key', name: 'up' }, { type: 'release', name: 'up' }, { type: 'hear', data: { role: 'host' } }]) say(m);
  check('Snake does not mind', !(await listen(100)).length && !inbox.some(m => m.type === 'codeError') && inbox.some(m => m.type === 'frame' && m.data.some(v => v)));
}
check('two STUN servers from different companies', STUN.length === 2 && STUN.every(s => s.startsWith('stun:')), STUN.join(', '));
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
