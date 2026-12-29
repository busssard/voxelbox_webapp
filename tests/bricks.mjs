// node tests/bricks.mjs. Checks the game Brick breaker: the ball never skips a brick, a wall or the paddle, points, balls, every level can be finished, extras, keys, finger and knobs, calm picture, colours, time per picture.
import { BRICKS } from '../static/bricks.js';
import { PATTERNS } from '../static/patterns.js';
import { BOARDS } from '../static/online.js';
import { createTouch } from '../static/touch.js';

let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const dist = (x, y, z, a, b, c) => Math.hypot(x - a, y - b, z - c), DT = 1 / 30;
const BLIND = BRICKS.replace('  draw(dt);\n', ''); // without the picture, for long games
const PLAIN = BLIND.replace('OFTEN = 0.22', 'OFTEN = 0'); // and without extras
if (BLIND === BRICKS || PLAIN === BLIND) check('the picture and the extras can be left out', false);
function make(code = BRICKS) { // one game with a view inside
  const log = { said: [], scores: [] };
  const game = new Function('dist', 'say', 'score', 'digits', code + `
;return { start, open, launch, fly, lands, leave, smash, take, frame, key, release, aim, touch, light, pad, LEVELS, PAD, HALF, WIDER, MOVE, GLIDE, R, NEAR, EDGE, BACK, SLOW, FAST, FASTER, CALM, HELP, LIVES, MOST, WARN, WAIT, FALL, EXTRA, PULL,
  tints: { bricks: { RED, ORANGE, YELLOW, GREEN, BLUE, VIOLET }, BALL, PADDLE, GIFT, SPOT },
  get now() { return { phase, level, bricks, balls, gifts, lives, points, pace, waiting, wide, since, place }; },
  set: (name, value) => ({ bricks: v => bricks = v, balls: v => balls = v, gifts: v => gifts = v, points: v => points = v, pace: v => pace = v, lives: v => lives = v, waiting: v => waiting = v, wide: v => wide = v })[name](value) };`)(
    dist, text => log.said.push(text), (points, over = false) => log.scores.push([points, over]), text => [...String(text)].map((c, i) => [i, +c]));
  return Object.assign(game, log);
}
const run = (game, seconds, each) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(i); game.frame(i * DT, DT); } };
const ready = game => { run(game, 2.2); return game; }; // until all bricks have appeared
const begun = (code, level = 0) => { const game = make(code); game.start(true, level); return ready(game); };
const follow = game => { const next = game.now.balls.map(game.lands).filter(Boolean).sort((a, b) => a.time - b.time)[0]; if (next) Object.assign(game.pad, { x: Math.min(19 - game.pad.half, Math.max(game.pad.half, next.x)), y: Math.min(19 - game.pad.half, Math.max(game.pad.half, next.y)) }); }; // the paddle is always under the next ball
const { R, NEAR, EDGE, BACK, SLOW, FAST, FASTER, LEVELS, HALF, WIDER, HELP, WARN, MOVE, GLIDE, PAD } = make(BLIND);

// 1. The levels
{
  const wrong = [], sizes = [];
  LEVELS.forEach(([name, build], n) => {
    const list = build(), cells = new Set();
    let lit = 0;
    for (const [x, y, z, w, h, d, c] of list) {
      if (x < 0 || y < 0 || x + w > 20 || y + h > 20 || z + d > 19 || z < 7 || w * h * d < 8 || c.length !== 3) wrong.push(`${name}: a brick at ${x} ${y} ${z}`);
      for (let k = z; k < z + d; k++) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { cells.add(i + j * 20 + k * 400); lit++; }
    }
    if (cells.size !== lit) wrong.push(name + ': bricks overlap');
    list.forEach((a, i) => list.slice(0, i).forEach(b => { if ([0, 1, 2].every(k => a[k] <= b[k] + b[k + 3] && b[k] <= a[k] + a[k + 3]) && [0, 1, 2].filter(k => a[k] === b[k] + b[k + 3] || b[k] === a[k] + a[k + 3]).length === 1) wrong.push(`${name}: no gap between bricks ${i}`); }));
    sizes.push(`${name.replace('the ', '')} ${list.length}`);
    if (list.length < 10 || list.length > 25) wrong.push(`${name}: ${list.length} bricks`);
  });
  check('every level is inside of the box, with a gap around each brick', !wrong.length && LEVELS.length === 8, wrong[0] ?? sizes.join(', '));
  const flat = LEVELS.map(([, build]) => JSON.stringify(build().map(b => b.slice(0, 6))));
  check('no level looks like another one', new Set(flat).size === LEVELS.length);
}

// 2. The ball
{
  // Every level at every speed and with pictures of different length: the middle of the ball is never inside of a brick or behind a wall, and the way does not depend on the pictures
  let deep = 0, out = 0, bounces = 0, broken = 0, apart = 0, flights = 0;
  for (let level = 0; level < LEVELS.length; level++) for (const speed of [SLOW, 16, 23, 30, FAST]) for (let n = 0; n < 12; n++) {
    const a = 0.3 + n * 0.55, slant = 0.15 + n % 4 * 0.3, long = Math.hypot(slant, 1), from = { p: [2 + n * 5 % 16, 2 + n * 7 % 16, NEAR], v: [Math.cos(a) * slant / long * speed, Math.sin(a) * slant / long * speed, speed / long] }, ends = [];
    for (const step of [1 / 240, 1 / 30, 0.1]) {
      const game = make(BLIND); game.start(true, level);
      const ball = { p: [...from.p], v: [...from.v], idle: 0, row: 0 };
      Object.assign(game.pad, { x: 99 }); // nobody is there, so the flight ends in front
      let before = [...ball.v];
      for (let t = 0; t < 3 - 1e-9; t += step) {
        const left = game.now.bricks.length;
        game.fly(ball, step);
        broken += left - game.now.bricks.length;
        if (ball.v.some((v, i) => v !== before[i])) bounces++;
        before = [...ball.v];
        if (ball.p.some((v, i) => v < (i === 2 ? (ball.lost ? -99 : NEAR) : EDGE) - 1e-6 || v > BACK + 1e-6)) out++;
        for (const b of game.now.bricks) deep = Math.max(deep, Math.min(...b.at.map((v, i) => Math.min(ball.p[i] - (v - 0.5 - R), v + b.size[i] - 0.5 + R - ball.p[i]))));
      }
      ends.push([...ball.p, game.now.bricks.length]);
    }
    flights++;
    apart = Math.max(apart, ...ends.slice(1).flatMap(e => e.map((v, i) => Math.abs(v - ends[0][i]))));
  }
  check('the ball never gets into a brick or through a wall', deep < 1e-6 && !out, `${flights} flights with 240, 30 and 10 pictures per second at ${SLOW} to ${FAST} LEDs per second, ${bounces} bounces, ${broken} bricks`);
  check('its way is the same for every length of a picture', apart < 1e-5, `at most ${apart.toExponential(1)} LEDs apart after 3 seconds`);

  // the paddle: caught exactly when the ball is within its reach, at every speed, also with ten pictures per second
  const wrong = [], reach = HALF + 1.2;
  let caught = 0, missed = 0;
  for (const speed of [SLOW, 20, FAST]) for (let x = -6; x <= 6; x += 0.5) for (let y = -6; y <= 6; y += 0.5) for (const dt of [DT, 0.1]) {
    const game = make(BLIND), ball = { p: [9.5 + x, 9.5 + y, 5 + x / 10], v: [0, 0, -speed], idle: 0, row: 0 };
    game.start(true); Object.assign(game.pad, { x: 9.5, y: 9.5 });
    for (let t = 0; t < 0.6; t += dt) game.fly(ball, dt);
    const back = !ball.lost;
    if (back) caught++; else missed++;
    if (back !== (Math.abs(x) <= reach && Math.abs(y) <= reach)) wrong.push([speed, x, y, dt].join(' '));
  }
  check('the paddle never lets a ball through that it touches', !wrong.length, wrong[0] ?? `${caught} caught, ${missed} beside it`);

  const game = begun(BLIND), way = (x, y) => { const b = { p: [9.5, 9.5, NEAR], v: [0, 0, -1], idle: 0, row: 3 }; game.set('pace', 20); game.leave(b, x, y); return b.v; };
  const middle = way(0, 0), right = way(1, 0), half = way(0.5, 0), corner = way(-1, 1);
  check('where it hits the paddle decides where it goes', Math.abs(middle[0]) + Math.abs(middle[1]) < 1e-9 && right[0] > half[0] && half[0] > 1 && corner[0] < -1 && corner[1] > 1 && [middle, right, half, corner].every(v => v[2] > 9 && Math.abs(Math.hypot(...v) - 20) < 1e-9),
    `from the edge ${Math.round(Math.atan2(right[0], right[2]) * 57.3)} degrees to that side, always the same speed`);
}

// 3. The rules
{
  const game = begun(PLAIN);
  check('the ball waits on the paddle', game.now.waiting > 0 && !game.now.balls.length && String(game.scores) === '0,false');
  game.key('space'); game.release('space');
  const speeds = [];
  const under = () => follow(game);
  run(game, 0.1, under); const from = game.now.pace; run(game, 2, under); speeds.push(game.now.pace - from); run(game, 2, under); speeds.push(game.now.pace - from - speeds[0]);
  check('Space starts it, slowly, and it gets faster evenly', Math.abs(from - SLOW) < 0.1 && speeds.every(v => Math.abs(v - 2 * FASTER) < 1e-6), `from ${SLOW}, ${FASTER} LEDs per second more in every second, at most ${FAST}`);
  const alone = begun(BLIND); run(alone, alone.WAIT);
  check('after a while it starts by itself', alone.now.waiting === null || alone.now.lives < 3, `${alone.WAIT} seconds, so nobody blocks the box by waiting`);

  const rows = begun(BLIND), ball = { p: [9.5, 9.5, 9], v: [0, 0, SLOW], idle: 1, row: 0 }, got = [];
  rows.set('waiting', null); rows.set('balls', [ball]);
  for (let i = 0; i < 7; i++) { const { points } = rows.now; rows.smash(rows.now.bricks[0], ball); got.push(rows.now.points - points); }
  rows.leave(ball, 0, 0); const { points } = rows.now; rows.smash(rows.now.bricks[0], ball); got.push(rows.now.points - points);
  check('points: 10, 20, 30, 40, 50 in one flight, then 10 again after the paddle', got.join() === '10,20,30,40,50,50,50,10', got.join(', '));
  check('the line below the picture tells the points', rows.said.at(-1) === `Level 1, the wall, ${rows.now.points} points`, rows.said.at(-1));
  rows.set('points', rows.MOST - 5); rows.smash(rows.now.bricks[0], ball);
  check('never more points than fit into the box, and the leaderboard takes them', rows.now.points === 9999 && BOARDS.bricks.most === rows.MOST && BOARDS.bricks.about === 'voxelbox-bricks');

  // a player who never catches anything
  const lazy = make(); lazy.start(true);
  const lives = [], lights = [];
  run(lazy, 60, () => { if (lazy.now.phase === 'play') { Object.assign(lazy.pad, { x: 3, y: 3 }); if (lazy.now.balls[0]?.p[2] < 5) Object.assign(lazy.pad, { x: lazy.now.balls[0].p[0] < 9.5 ? 16 : 3 }); if (lives.at(-1) !== lazy.now.lives) { lives.push(lazy.now.lives); lights.push([6, 7, 9, 10, 12, 13].filter(x => lazy.light[(x + 380) * 3] > 0.5).length); } } if (lazy.now.phase === 'over' && lazy.now.since > 2) lazy.done ??= [lazy.light.some(v => v > 0.9), lazy.now.points]; });
  check('three balls, then it is over, told once', lives.join() === '3,2,1' && lazy.scores.filter(s => s[1]).length === 1 && lazy.said.some(s => s.startsWith('Ball lost. 2 balls left')) && lazy.said.some(s => s.startsWith('Game over in level 1')), lazy.said.find(s => s.startsWith('Game over')));
  check('the lights at the bottom are the balls that are left', lights.slice(1).join() === '4,2', `${lights.slice(1).join(' and ')} LEDs when the second and the third ball begin`);
  check('the points stand in the box, later it plays by itself again', lazy.done?.[0] === true && lazy.now.phase === 'demo', `${lazy.done?.[1]} points`);

  const slower = begun(BLIND); slower.launch(); slower.set('pace', 30); slower.pad.x = 3; slower.set('balls', [{ p: [17, 17, 3], v: [0, 0, -30], idle: 0, row: 0 }]); run(slower, 0.5);
  check('after a lost ball it is slow again', slower.now.lives === 2 && slower.now.pace === SLOW && slower.now.waiting >= 0);
}

// 4. Every level can be finished, by a player that only keeps the middle of the paddle under the ball and never aims
{
  const res = [], WORST = HELP.length;
  let empty = 0, longest = 0; // with extras every second time: a second ball can take away the brick that the first one flies to, so only the others count here
  for (let level = 0; level < LEVELS.length; level++) {
    let slowest = 0;
    for (let n = 0; n < 6; n++) {
      const game = begun(n % 2 ? BLIND : PLAIN, level), bricks = game.now.bricks.length;
      let t = 0, since = 0, left = bricks;
      game.launch();
      for (; t < 300 && game.now.level === level && game.now.phase === 'play'; t += DT) {
        follow(game); game.frame(t, DT);
        if (!(n % 2)) for (const b of game.now.balls) empty = Math.max(empty, b.idle);
        if (game.now.bricks.length !== left) { left = game.now.bricks.length; since = t; }
        if (!(n % 2)) longest = Math.max(longest, t - since);
      }
      if (game.now.level !== level + 1) slowest = Infinity;
      slowest = Math.max(slowest, t);
    }
    res.push(slowest);
  }
  check('every level can be finished without aiming', res.every(t => t < 120), `longest of 6 games each: ${res.map(t => Math.round(t)).join(', ')} s`);
  check('no ball goes back and forth forever', empty <= WORST, `at most ${empty - 1} flights in a row without a brick, ${longest.toFixed(1)} s`);

  const all = make(BLIND); all.start(true); let most = 0;
  for (let t = 0; t < 1200 && all.now.level < 9; t += DT) { if (all.now.waiting > 1.7) all.launch(); follow(all); all.frame(t, DT); most = t; }
  check('the levels follow each other, after the last one the first comes again', all.now.level === 9 && all.said.filter(s => /^Level \d+, the \w+\. /.test(s)).length === 9 && all.said.at(-1).includes(LEVELS[1][0]), `ten levels in ${Math.round(most)} s, ${all.now.points} points. ${all.said.at(-1)}`);
}

// 5. The corners that show where the ball will arrive, and whether one can get there
{
  let off = 0, seen = 0, least = 9; const late = [];
  for (const speed of [SLOW, 14, 18, 24, FAST]) {
    let flights = 0, missed = 0;
    for (let n = 0; n < 40; n++) {
      const game = begun(BLIND, n % 8), ball = { p: [3 + n * 7 % 14, 3 + n * 5 % 14, NEAR], v: [0, 0, 1], idle: 0, row: 0 };
      game.set('pace', speed);
      for (let k = 0; k < 8 && game.now.bricks.length > 1; k++) { // the paddle hits it anywhere, then it has to get to where the ball comes back
        const [a, b] = [Math.sin(n * 3 + k * 5), Math.cos(n * 7 + k * 3)].map(v => v * 0.9), reach = HALF + 1.2, spot = [0, 1].map(i => Math.min(16, Math.max(3, ball.p[i] - [a, b][i] * reach)));
        game.leave(ball, (ball.p[0] - spot[0]) / reach, (ball.p[1] - spot[1]) / reach);
        const next = game.lands(ball), need = Math.max(Math.abs(next.x - spot[0]), Math.abs(next.y - spot[1])) - reach;
        flights++; if (0.4 + Math.max(0, need) / MOVE > Math.min(WARN, next.time)) missed++;
        if (speed === SLOW) least = Math.min(least, next.time);
        Object.assign(game.pad, { x: next.x, y: next.y }); // and what does happen
        while (ball.v[2] > 0 || ball.p[2] > NEAR + 0.5) game.fly(ball, 1 / 300); // stops just before the paddle
        const at = [0, 1].map(i => ball.p[i] + ball.v[i] * (ball.p[2] - NEAR) / -ball.v[2]).map(v => (v < EDGE ? 2 * EDGE - v : v > BACK ? 2 * BACK - v : v)); // the last bit is straight, or once off a wall
        off = Math.max(off, Math.hypot(at[0] - next.x, at[1] - next.y)); seen++;
        ball.p = [next.x, next.y, NEAR];
      }
    }
    late.push([speed, flights, missed]);
  }
  check('the corners are right from the first moment on', off < 1e-6 && seen > 1000, `${seen} flights, at most ${off.toExponential(1)} LEDs beside it`);
  check('a new ball can always be reached with the keys', !late[0][2] && !late[1][2], `0.4 s to react, then ${MOVE} LEDs per second, wherever it was hit. The first ones come back after ${least.toFixed(2)} s. Too far away: ${late.map(([v, all, n]) => `${Math.round(n / all * 100)} % at ${v}`).join(', ')} LEDs per second`);
}

// 6. Extras
{
  const give = what => { const game = begun(PLAIN); game.launch(); game.pad.x = game.pad.y = 9.5; game.set('gifts', [{ at: [9.5, 9.5, 3], what }]); game.set('pace', 25); run(game, 0.4); return game; };
  const wide = give('wide'), slow = give('slow'), more = give('more');
  const first = wide.pad.half; run(wide, wide.EXTRA + 0.5, () => follow(wide));
  check('extras: wider paddle for a while, slower ball, second ball', first === WIDER && wide.pad.half === HALF && slow.now.pace < 20 && more.now.balls.length === 2, `${2 * HALF + 1} to ${2 * WIDER + 1} LEDs for ${wide.EXTRA} s, 25 to ${slow.now.pace.toFixed(1)} LEDs per second`);
  const one = more; one.now.balls[0].p = [1, 1, 3]; one.now.balls[0].v = [0, 0, -20]; one.now.balls[1].v = [0, 0, 5]; one.now.balls[1].p = [9.5, 9.5, 4]; Object.assign(one.pad, { x: 16, y: 16 }); run(one, 0.4);
  check('with two balls only the last one counts', one.now.balls.length === 1 && one.now.lives === 3);
  const miss = begun(PLAIN); miss.launch(); Object.assign(miss.pad, { x: 3, y: 3 }); miss.set('gifts', [{ at: [16, 16, 3], what: 'wide' }]); run(miss, 0.5);
  check('one that is missed does nothing', miss.pad.half === HALF && !miss.now.gifts.length);
}

// 7. Keys, finger, knobs
const line = (x, y, yaw = 0.2) => { const way = [-Math.sin(yaw), 0.15, Math.cos(yaw)], at = [x, y, PAD]; return { from: at.map((v, i) => v - way[i] * 2), to: at.map((v, i) => v + way[i] * 18) }; }; // a line of sight that goes through this place of the paddle's plane
{
  const demo = make(); run(demo, 30);
  check('it plays by itself until somebody presses a key', demo.now.phase === 'demo' && !demo.scores.length && demo.light.some(v => v > 0.9) && demo.now.pace <= demo.CALM && demo.now.lives === 3, `level ${demo.now.level + 1} after 30 s, and no points are told`);
  demo.key('left'); check('the first key starts a game', demo.now.phase === 'play' && demo.now.level === 0 && String(demo.scores) === '0,false' && demo.now.waiting === 0);

  const game = begun(BLIND); Object.assign(game.pad, { x: 9.5, y: 9.5 });
  game.key('left'); game.release('left'); run(game, 0.2);
  const tapped = game.pad.x; game.key('right'); game.key('up'); run(game, 0.2, () => game.key('right')); const fast = (game.pad.x - tapped - 1) / 0.2; run(game, 1);
  check('a short press is one LED, held down it goes on to the edge', tapped === 8.5 && Math.abs(fast - MOVE) < 0.7 && game.pad.x === 19 - HALF && game.pad.y === HALF, `${MOVE} LEDs per second`);
  game.release('right'); game.release('up');
  game.aim({ x: 0 }); run(game, 1); const left = { ...game.pad }; game.aim({ y: 1 }); game.aim({ x: 0.5, y: 7 }); run(game, 1);
  check('a knob gives the place', left.x === HALF && left.y === HALF && game.pad.x === 9.5 && game.pad.y === 19 - HALF, 'one direction alone too, wrong numbers do nothing');

  const drag = begun(BLIND); Object.assign(drag.pad, { x: 9.5, y: 9.5 });
  drag.touch({ ...line(4, 15), on: true, tap: false }); run(drag, 0.3);
  const still = { ...drag.pad }; drag.touch({ ...line(6, 14), on: true, tap: false }); run(drag, 0.5);
  check('the paddle moves as the finger does, wherever it is', still.x === 9.5 && still.y === 9.5 && Math.abs(drag.pad.x - 9.5 - 2 * drag.PULL) < 1e-6 && Math.abs(drag.pad.y - 9.5 + drag.PULL) < 1e-6, `${drag.PULL} LEDs for each LED of the finger, nothing moves by the press alone`);
  let jump = 0; const was = { ...drag.pad }; drag.touch({ ...line(30, 14), on: true, tap: false }); let old = drag.pad.x; run(drag, 1, () => { jump = Math.max(jump, Math.abs(drag.pad.x - old)); old = drag.pad.x; });
  drag.touch({ ...line(29, 14), on: true, tap: false }); run(drag, 0.5);
  check('it follows quickly without jumping, and turns around at once at the edge', was.x < 13 && jump <= GLIDE * DT + 1e-6 && Math.abs(drag.pad.x - (19 - HALF - drag.PULL)) < 1e-6, `at most ${jump.toFixed(1)} LEDs per picture`);
  drag.touch({ ...line(29, 14), on: false, tap: false }); drag.touch({ ...line(2, 2), on: true, tap: false }); run(drag, 0.3);
  check('a finger that comes down somewhere else moves nothing', Math.abs(drag.pad.x - (19 - HALF - drag.PULL)) < 1e-6);
  drag.touch({ ...line(2, 2), on: false, tap: false }); const waits = drag.now.waiting !== null; drag.touch({ ...line(2, 2), on: true, tap: false }); drag.touch({ ...line(2, 2), on: false, tap: true }); run(drag, 0.1);
  check('a tap starts the ball, a drag does not', waits && drag.now.balls.length === 1);
  const aside = begun(BLIND); aside.touch({ ...line(5, 5, Math.PI / 2), on: true, tap: false }); aside.touch({ ...line(5, 8, Math.PI / 2), on: true, tap: false }); run(aside, 0.5);
  check('seen from the side it goes up and down, and stays sane', Number.isFinite(aside.pad.x) && aside.pad.y > 9.5 && aside.pad.y <= 19 - HALF, `${aside.pad.x.toFixed(1)}, ${aside.pad.y.toFixed(1)}`);

  const shown = make(); run(shown, 2); shown.touch({ ...line(5, 5), on: true, tap: false }); shown.touch({ ...line(5.5, 5), on: true, tap: false }); const quiet = shown.now.phase; shown.touch({ ...line(9, 5), on: true, tap: false });
  const tap = make(); run(tap, 2); tap.touch({ ...line(5, 5), on: true, tap: false }); tap.touch({ ...line(5, 5), on: false, tap: true });
  check('a finger starts a game too, by a drag or a tap', quiet === 'demo' && shown.now.phase === 'play' && tap.now.phase === 'play' && tap.now.waiting !== null);

  const over = begun(BLIND); over.set('lives', 1); over.key('left'); over.set('waiting', null); over.set('balls', [{ p: [17, 17, 3], v: [0, 0, -30], idle: 0, row: 0, lost: true }]); run(over, 1);
  const ended = over.now.phase; run(over, 2, () => over.key('left')); const held = over.now.phase; over.release('left'); over.key('left');
  check('a key held at the end does not begin the next game, a new press does', ended === 'over' && held === 'over' && over.now.phase === 'play');
  const pause = begun(); pause.launch(); run(pause, 0.5); const p = JSON.stringify(pause.now); pause.frame(1, 0); pause.frame(1, 0);
  check('nothing moves during a pause', p === JSON.stringify(pause.now) && pause.light.every(Number.isFinite));
}

// 8. The finger in the page: static/touch.js with and without drag
{
  const sent = [], handlers = [], view = { grip: g => handlers.push(g), ray: (x, y) => ({ from: [9.5, 9.5, -30], way: [(x - 100) / 100, (y - 100) / 100, 1].map((v, i, a) => v / Math.hypot(...a)) }) }; // the box is around 100, 100, and far out beside it nothing is hit
  const finger = createTouch({ canvas: { style: {} }, view: () => view, send: m => sent.push(m) }), press = (x, y, pointerType = 'touch', timeStamp = 0) => ({ clientX: x, clientY: y, pointerType, timeStamp });
  finger.show(true, true); let grip = handlers.at(-1);
  const at = grip.down(press(100, 100)), first = sent.length, out = grip.down(press(190, 100)), mouse = grip.down(press(190, 100, 'mouse'));
  grip.up(false, press(190, 100, 'touch', 100));
  const beside = sent.filter(m => m.on).at(-1);
  check('with drag a finger counts at once, also beside the box, a mouse there turns the view', at === true && first === 1 && out === true && mouse === false && Math.abs(beside.from[0] - 9.5) > 10 && sent.at(-1).tap === true);
  finger.show(true); grip = handlers.at(-1); sent.length = 0;
  check('without drag nothing has changed', grip.down(press(190, 100)) === false && grip.down(press(100, 100)) === true && sent.length === 0, 'beside the box the view turns, on it a finger waits for a second one');
  grip.up(true, press(100, 100)); finger.show(false);
  const entry = PATTERNS.find(p => p.id === 'bricks');
  check('the tile', entry.name === 'Brick breaker' && entry.group === 'Games' && entry.game && entry.drag && entry.act && !/breakout|arkanoid/i.test(BRICKS + entry.name));
}

// 9. What the eyes get: calm, and colours that stay apart
const LINEAR = 2.2, BRIGHT = 0.8, times = []; // as in engine.js
{
  // A flash is a change of a tenth of the full brightness and back. More than three per second on a quarter of the picture could cause a seizure (WCAG 2.3.1).
  let worst = 0; const hidden = []; let looked = 0;
  for (let n = 0; n < 8; n++) {
    const game = make(), low = new Float32Array(400).fill(9), high = new Float32Array(400).fill(-9), way = new Int8Array(400), turns = Array.from({ length: 400 }, () => []);
    game.start(n % 2 === 0, n); // half of them played by the box itself
    for (let t = 0; t < 25; t += DT) {
      const { phase, balls, waiting } = game.now, [next] = balls.map(game.lands).filter(Boolean).sort((a, b) => a.time - b.time);
      if (phase === 'play') { game.set('pace', Math.max(30, game.now.pace)); if (waiting > 1.7) game.launch(); if (next && n < 5) Object.assign(game.pad, { x: Math.min(16, Math.max(3, next.x + 2)), y: Math.min(16, Math.max(3, next.y - 2)) }); if (n === 0 && t > 5 && balls.length < 2 && balls.length) game.take('more'); }
      const t0 = performance.now(); game.frame(t, DT); times.push(performance.now() - t0);
      for (let i = 0; i < 400; i++) {
        let shine = 0;
        for (let z = 0; z < 20; z++) { const o = (i + z * 400) * 3; shine += 0.2126 * (BRIGHT * game.light[o]) ** LINEAR + 0.7152 * (BRIGHT * game.light[o + 1]) ** LINEAR + 0.0722 * (BRIGHT * game.light[o + 2]) ** LINEAR; }
        shine = Math.min(1, shine); low[i] = Math.min(low[i], shine); high[i] = Math.max(high[i], shine);
        if (way[i] >= 0 && high[i] - shine >= 0.1) { way[i] = -1; low[i] = shine; turns[i].push(t); } else if (way[i] <= 0 && shine - low[i] >= 0.1) { way[i] = 1; high[i] = shine; turns[i].push(t); }
        while (turns[i][0] < t - 1) turns[i].shift();
      }
      worst = Math.max(worst, turns.filter(list => list.length > 6).length / 400);
      if (game.now.phase === 'over') continue;
      const x = Math.round(game.pad.x), y = Math.round(game.pad.y), h = game.pad.half, lit = (a, b, z) => game.light.subarray((a + b * 20 + z * 400) * 3, (a + b * 20 + z * 400) * 3 + 3);
      looked++;
      for (let k = -h; k <= h; k++) if ([[k, -h], [k, h], [-h, k], [h, k]].some(([a, b]) => lit(x + a, y + b, PAD)[2] < 0.5)) { hidden.push(`level ${n + 1}, ${t.toFixed(1)} s`); break; }
      for (const b of game.now.balls) if (!b.lost && Math.min(...lit(...b.p.map(Math.round))) < 0.9) hidden.push(`ball in level ${n + 1}, ${t.toFixed(1)} s`);
    }
  }
  check('no flicker', worst < 0.25, `at most ${(worst * 100).toFixed(1)} % of the front flash more than three times in a second, 25 % would be too much`);
  check('paddle and ball are always there, and white is the ball', !hidden.length, hidden[0] ?? `${looked} pictures`);

  // colours as people see them who have no red, no green or no blue cones (Machado, Oliveira and Fernandes 2009), distance in CIELAB
  const EYES = { 'all cones': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 'no red': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    'no green': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]], 'no blue': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]] };
  const { tints } = make(BLIND), found = [], close = [], used = LEVELS.map(([name, build]) => [name, [...new Set(build().map(b => Object.keys(tints.bricks).find(k => String(tints.bricks[k]) === String(b[6]))))]]);
  for (const [name, m] of Object.entries(EYES)) {
    const lab = c => {
      const [r, g, b] = m.map(row => Math.min(1, Math.max(0, row.reduce((sum, v, i) => sum + v * c[i] ** LINEAR, 0)))), f = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
      const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map(f);
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const apart = (a, b) => dist(...lab(a), ...lab(b)), least = c => Math.min(...Object.values(tints.bricks).map(b => apart(b, c)));
    found.push([name, least(tints.BALL), least(tints.PADDLE), least(tints.GIFT), apart(tints.BALL, tints.PADDLE), apart(tints.BALL, tints.GIFT), apart(tints.PADDLE, tints.GIFT)].map(v => (v > 0 ? Math.round(v) : v)));
    for (const [level, names] of used) names.forEach((a, i) => names.slice(0, i).forEach(b => { const d = apart(tints.bricks[a], tints.bricks[b]); if (d < 12) close.push(`${level}: ${a} and ${b}, ${name} ${Math.round(d)}`); }));
  }
  check('colour blind people can tell ball, paddle, extras and bricks apart', found.every(([, ...all]) => Math.min(...all) > 12), `${found.map(([name, ...all]) => `${name} ${all.join(' ')}`).join(', ')} (brick to ball, to paddle, to extra, ball to paddle, ball to extra, paddle to extra; 2 is just visible)`);
  check('and the colours of the bricks within a level', !close.length, close.join('; '));
}
times.sort((a, b) => a - b);
check('fast enough for 30 pictures per second', times[times.length * 0.99 | 0] < 25, `${times[times.length >> 1].toFixed(2)} ms in the middle, 99 of 100 below ${times[times.length * 0.99 | 0].toFixed(1)} ms, ${times.length} pictures`);
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
