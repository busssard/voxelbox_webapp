// node tests/stack.mjs [seed]. Plays Block stacker: pieces, walls, turning at the wall, landing, full layers, points, the end, a finger on the box, the computer at the controls, calm picture, colours, time.
import { STACK } from '../static/stack.js';

let failed = 0, seed = +process.argv[2] || 7;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; // the same games every time
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const DT = 1 / 30, SIZE = 5, HIGH = 6, WIDE = 4, TALL = 3, TOP = 1;
function make(code = STACK) { // one game with a view inside
  const log = { said: [], scores: [] };
  const game = new Function('say', 'score', 'digits', code + `
;return { start, next, frame, voxel, key, release, aim, touch, rotate, move, drop, fits, landing, think, light, glow, held, KINDS, WAYS, SLOW, MORE, REST, FADE, WORTH, WHITE,
  get now() { return { phase, piece, stack, points, layers, count, gone, lift, plan, since, grab }; }, set: (name, value) => ({ stack: v => stack = v, points: v => points = v, count: v => count = v, bag: v => bag = v })[name](value) };`)(
    text => log.said.push(text), (points, over = false) => log.scores.push([points, over]), text => [...String(text)].map((c, i) => [i, +c]));
  const run = (seconds, each) => { for (let i = 0; i < Math.round(seconds / DT); i++) { game.frame(0, DT); each?.(); } };
  const press = (...names) => { for (const name of names) { game.key(name); game.release(name); } };
  return Object.assign(game, log, { run, press });
}
const FULL = { kind: 0, id: -1 }; // a block of a well that was built for a test
const well = (game, rows) => game.set('stack', Array.from({ length: HIGH }, (_, y) => Array.from({ length: SIZE * SIZE }, (_, i) => (rows[y - HIGH + rows.length]?.(i % SIZE, Math.floor(i / SIZE)) ? FULL : null))));
const play = (kind, rows = []) => { // a new game with this piece in the middle of the top
  const game = make(); game.start(true); game.set('bag', [kind]); well(game, rows); game.next(); game.scores.length = 0; // instead of the first piece
  return game;
};
const cells = p => p.blocks.map(([a, b, c]) => [p.x + a, p.y / TALL + b, p.z + c]), span = (p, k) => { const list = cells(p).map(c => c[k]); return [Math.min(...list), Math.max(...list)]; };
const count = game => game.now.stack.flat().filter(Boolean).length, name = blocks => { const low = [0, 1, 2].map(k => Math.min(...blocks.map(b => b[k]))); return blocks.map(b => b.map((v, k) => v - low[k]).join('')).sort().join(' '); };

// 1. The pieces
const { KINDS, WAYS } = make();
function poses(kind) { // every position, and how many presses it takes
  const { cube, blocks } = KINDS[kind], list = [{ blocks, way: [] }], seen = new Set([name(blocks)]);
  for (const { blocks, way } of list) for (const w in WAYS) { const to = WAYS[w](blocks, cube - 1); if (!seen.has(name(to))) { seen.add(name(to)); list.push({ blocks: to, way: [...way, w] }); } }
  return list;
}
const ALL = KINDS.map((_, i) => poses(i));
{
  const whole = KINDS.every(({ blocks }) => { const seen = [blocks[0]]; for (const a of seen) for (const b of blocks) if (!seen.includes(b) && a.reduce((s, v, k) => s + Math.abs(v - b[k]), 0) === 1) seen.push(b); return seen.length === blocks.length && [3, 4].includes(blocks.length); });
  check('nine pieces of three and four blocks, each in one part, no two the same however they are turned', whole && KINDS.length === 9 && ALL.every((a, i) => ALL.every((b, j) => i === j || !a.some(p => name(p.blocks) === name(b[0].blocks)))));
  check('four turns bring everything back to its place', KINDS.every(({ cube, blocks }) => Object.values(WAYS).every(f => { let b = blocks; for (let i = 0; i < 4; i++) b = f(b, cube - 1); return String(b) === String(blocks); })));
  const most = Math.max(...ALL.flat().map(p => p.way.length)), one = Math.max(...ALL.map(a => a.length)) - 1;
  const across = play(0); across.press('tip'); check('Tip also stands a bar up that lies across', span(across.now.piece, 1).join() === '0,2');
  check('Turn and Tip reach every position quickly', most <= 5 && String(ALL.map(a => a.length)) === '3,12,3,24,12,12,8,12,12', `${ALL.map(a => a.length).join(', ')} positions, at most ${most} presses. With one key for all it would be up to ${one}`);
  const clock = make().WAYS.turn([[1, 0, 0]], 1)[0], over = make().WAYS.tip([[0, 0, 0]], 1)[0]; // the right end comes to the front, the top goes to the back
  check('Turn goes clockwise from above, Tip goes over to the back', String(clock) === '0,0,0' && String(over) === '0,0,1');
}

// 2. Moving
{
  const wrong = [], ends = { left: [0, 0], right: [0, 1], down: [2, 0], up: [2, 1] };
  for (let kind = 0; kind < KINDS.length; kind++) for (const { way } of ALL[kind]) for (const k in ends) {
    const g = play(kind); g.press(...way);
    for (let i = 0; i < 6; i++) g.press(k);
    if (span(g.now.piece, ends[k][0])[ends[k][1]] !== (ends[k][1] ? SIZE - 1 : 0)) wrong.push(`${kind} ${way} ${k}`);
  }
  check('every piece gets to every wall and not through it', !wrong.length, wrong[0] ?? `${ALL.flat().length} positions, four walls`);
  const g = play(0); g.key('left'); const once = g.now.piece.x; for (let i = 0; i < 5; i++) g.key('left'); // the keyboard repeats
  const still = g.now.piece.x; g.run(0.2); const soon = g.now.piece.x; g.run(0.5); const later = span(g.now.piece, 0)[0]; g.release('left');
  g.key('right'); g.key('up'); g.run(1.2); g.release('right'); g.release('up');
  check('a short press is one block, a held key goes on', once === still && still === soon && later === 0 && span(g.now.piece, 0)[1] === 4 && span(g.now.piece, 2)[1] === 4, 'also two directions at once');
  const quick = play(2); let steps = 0; for (let i = 0; i < 12; i++) { const { x } = quick.now.piece; quick.press(i % 2 ? 'left' : 'right'); steps += quick.now.piece.x !== x; quick.run(0.25); }
  check('back and forth works four times a second, for three seconds', steps === 12);
  const a = play(2); a.aim({ x: 0, y: 1 }); a.run(0.3); const front = [span(a.now.piece, 0)[0], span(a.now.piece, 2)[0]]; a.aim({ x: 1 }); a.aim({ y: 0 }); a.aim({ x: 7, y: NaN }); a.run(0.3);
  check('a knob gives the place', String(front) === '0,0' && span(a.now.piece, 0)[1] === 4 && span(a.now.piece, 2)[1] === 4);
  const tight = play(2, [(x, z) => x === 0 && z < 3]); tight.now.piece.y = 13; const before = { ...tight.now.piece }; tight.press('left'); // it has sunk one LED into the lowest layer, where a block is in the way
  check('a piece that has only begun to sink into a layer goes back up to pass over a block', before.x === 1 && tight.now.piece.x === 0 && tight.now.piece.y === 12);
}

// 3. Turning, also where there is no room for it
{
  const wrong = []; let kicked = 0, most = 0;
  for (let kind = 0; kind < KINDS.length; kind++) for (const { way } of ALL[kind]) for (const walls of [[], ['left'], ['right'], ['up'], ['down'], ['left', 'up'], ['left', 'down'], ['right', 'up'], ['right', 'down']]) for (const w of ['turn', 'tip']) {
    const g = play(kind); g.press(...way); for (const k of walls) for (let i = 0; i < 6; i++) g.press(k);
    const p = g.now.piece, was = { x: p.x, z: p.z, y: p.y }; g.press(w);
    const far = Math.abs(p.x - was.x) + Math.abs(p.z - was.z); kicked += far > 0; most = Math.max(most, far);
    if (name(p.blocks) !== name(WAYS[w](WAYS[w](WAYS[w](WAYS[w](WAYS[w](KINDS[kind].blocks, 2), 2), 2), 2), 2)) && !cells(p).every(([x, y, z]) => x >= 0 && z >= 0 && y >= 0 && x < SIZE && z < SIZE && y < HIGH)) wrong.push(`${kind} ${way} ${walls} ${w}`);
    g.press(w, w, w); if (!cells(p).every(([x, y, z]) => x >= 0 && z >= 0 && y >= 0 && x < SIZE && z < SIZE && y < HIGH)) wrong.push(`${kind} ${way} ${walls} ${w} four times`);
  }
  check('everything can be turned at every wall and in every corner', !wrong.length, wrong[0] ?? `it moved aside ${kicked} times, by at most ${most}`);
  let refused = 0, turned = 0; // in a narrow shaft
  const shaft = play(0, Array.from({ length: 5 }, () => (x, z) => x !== 2 || z !== 2)), { piece } = shaft.now; shaft.press('tip'); piece.x = 1; piece.z = 1; piece.y = 9; // upright in a hole of one block
  for (const w of ['turn', 'tip']) { const b = name(piece.blocks); shaft.press(w); if (name(piece.blocks) === b) refused++; else turned++; }
  check('in a shaft of one block a bar cannot tip over', refused === 2, `turned ${turned} times`);
}

// 4. Landing
{
  const g = play(0), falls = []; let { y } = g.now.piece, t = 0; while (g.now.count === 2) { g.run(DT); t += DT; if (g.now.piece?.id === 2 && g.now.piece.y !== y) { y = g.now.piece.y; falls.push(t); } }
  const pace = g.SLOW + g.MORE, rest = t - falls.at(-1);
  check('it sinks LED by LED to the ground and stays movable for a moment', falls.length === (HIGH - 1) * TALL && Math.abs(falls.at(-1) - falls.length / pace) < 0.1 && rest > g.REST - 0.05 && rest < g.REST + 0.1, `${falls.at(-1).toFixed(1)} seconds for ${falls.length} LEDs, then ${rest.toFixed(2)}`);
  check('then it is part of the stack, one point, and the next one comes', count(g) === 3 && String(g.scores) === '1,false' && g.now.piece.id === 3);
  const s = play(0); s.now.piece.y = 12; s.run(0.4); let moves = 0; for (let i = 0; i < 40; i++) { s.press(i % 2 ? 'left' : 'right'); s.run(0.4); if (s.now.count > 2) break; moves++; }
  check('moving a landed piece keeps it alive, but not forever', moves >= 5 && moves < 15, `${moves} times`);
  const speeds = [1, 2, 50, 51, 200, 201].map(n => { const p = play(0); p.set('count', n); let t = 0; while (p.now.piece.y < 12) { p.frame(0, 0.001); t += 0.001; } return 15 / t; });
  check('it gets faster evenly with every piece', [0, 2, 4].every(i => speeds[i + 1] >= speeds[i]) && Math.abs((speeds[2] - speeds[0]) / 49 - (speeds[4] - speeds[2]) / 150) < 0.003, `${speeds.filter((_, i) => i % 2 === 0).map(v => v.toFixed(1)).join(', ')} LEDs per second for piece 1, 50 and 200`);
  const wrong = []; // the outline tells the truth, on random stacks
  for (let n = 0; n < 200; n++) {
    const p = play(n % 9, [0, 0, 0].map(() => () => Math.random() < 0.4)); p.press(...ALL[n % 9][n % ALL[n % 9].length].way); for (let i = 0; i < n % 4; i++) p.press(['left', 'up', 'right', 'down'][n % 4]);
    p.frame(0, 0); const outline = new Set(); p.light.forEach((v, i) => { if (i % 3 === 0 && Math.abs(v - 0.6) < 1e-6 && Math.abs(p.light[i + 1] - 0.6) < 1e-6 && Math.abs(p.light[i + 2] - 0.6) < 1e-6) outline.add(`${Math.floor(i / 3 % 20 / WIDE)} ${Math.floor((Math.floor(i / 60) % 20 - TOP) / TALL)} ${Math.floor(Math.floor(i / 1200) / WIDE)}`); });
    const { id } = p.now.piece, old = new Set(p.now.stack.flat().filter(Boolean)); p.press('space'); let landed = null; for (let i = 0; i < 40 && !landed; i++) { p.run(DT); if (p.now.stack.flat().some(b => b?.id === id)) landed = p.now.stack.flatMap((row, y) => row.map((b, i) => (b?.id === id ? `${i % SIZE} ${y} ${Math.floor(i / SIZE)}` : ''))).filter(Boolean); }
    if (!landed || ![...outline].every(c => landed.includes(c)) || (outline.size && outline.size < 1) || !old) wrong.push(n);
  }
  check('a dropped piece lands exactly where the outline was', !wrong.length, wrong.length ? `not in ${wrong.slice(0, 5)}` : '200 random stacks');
  const h = play(2); h.key('space'); for (let i = 0; i < 90; i++) { h.key('space'); h.run(DT); } // the keyboard repeats
  check('a held Space drops only one piece', h.now.count === 3); h.release('space');
}

// 5. Full layers. A bar on its end falls into a shaft of one block, so it fills one, two or three layers at once
{
  const results = [1, 2, 3].map(n => {
    const g = play(0, [(x, z) => x === 4 && z === 4, ...[3, 2, 1].map(k => (x, z) => (x !== 2 || z !== 2) && (k <= n || x || z))]); // the lowest layers miss only the shaft, the others a corner too
    g.now.stack[2][24] = { kind: 3, id: 77 }; g.press('tip'); g.now.piece.x = 1; g.now.piece.z = 1;
    const before = count(g) + 3; g.press('space'); let faded = 0; const film = [];
    g.run(3, () => { if (g.now.gone) faded += DT; if (g.now.layers && !g.now.lift && !g.now.gone && !film.length) film.push(count(g), g.now.stack.map(row => row.findIndex(b => b?.id === 77)).findIndex(i => i === 24)); });
    return { n, points: g.scores[0]?.[0], layers: g.now.layers, left: film[0] - (before - 25 * n), row: g.now.stack.findIndex(row => row[24]?.id === 77), faded, said: g.said.at(-1), next: g.now.count };
  });
  check('one, two and three full layers go at once', results.every(r => r.layers === r.n && r.left === 0), results.map(r => r.said).join(' '));
  check('more points for several at once', String(results.map(r => r.points)) === '11,31,61', 'and one for the piece');
  check('what was above moves down by as many layers', results.every(r => r.row === 2 + r.n));
  check('they fade for less than a second, then the next piece comes', results.every(r => r.faded > 0.5 && r.faded < 1 && r.next === 3), `${results[0].faded.toFixed(2)} seconds`);
}

// 6. Whole games with random keys: nothing is lost, nothing overlaps
{
  const wrong = [], ends = []; let pieces = 0;
  for (let n = 0; n < 60; n++) {
    const g = make(); g.start(true); let blocks = 0, layers = 0, id = 0, last = 0;
    for (let i = 0; i < 40000 && g.now.phase === 'play'; i++) {
      if (Math.random() < 0.3) g.press(['left', 'right', 'up', 'down', 'turn', 'tip', 'space'][Math.floor(Math.random() * 7)]);
      g.run(DT); const { piece, stack, count: now, points } = g.now;
      if (piece && !g.fits(piece.blocks, piece.x, piece.y, piece.z)) wrong.push(`game ${n}: a piece in a block`);
      if (piece && piece.id !== id) { if (id) { const here = stack.flat().filter(Boolean).length; layers = g.now.layers; if (here !== blocks - 25 * layers) wrong.push(`game ${n}: ${here} blocks instead of ${blocks - 25 * layers}`); } id = piece.id; blocks += piece.blocks.length; pieces++; }
      if (points < last) wrong.push('points fell'); last = points;
    }
    ends.push([g.now.phase, g.scores.filter(s => s[1]).length, g.scores.at(-1)[0] === g.now.points, g.scores[0].join()]);
  }
  check('random keys: every block is counted, none in another one', !wrong.length, wrong[0] ?? `${pieces} pieces in 60 games`);
  check('every game ends once, with its points', ends.every(e => e.join() === 'over,1,true,0,false'));
}

// 7. The end and the next game
{
  const g = play(2, [(x, z) => (x < 1 || x > 2 || z < 1 || z > 2) && (x < 4 || z < 4), ...Array.from({ length: 5 }, () => (x, z) => x || z)]); g.set('bag', [2]); g.press('space'); g.run(0.5);
  check('without room for the next piece it is over', g.now.phase === 'over' && g.scores.at(-1)[1] === true && /^No room for the next piece\. 0 layers, 1 points\./.test(g.said.at(-1)), g.said.at(-1));
  g.press('left'); const early = g.now.phase; g.key('left'); g.run(2); g.key('left'); const held = g.now.phase; g.release('left');
  const number = g.light.filter((v, i) => i % 3 === 0 && v === 1 && Math.floor(i / 1200) === 7).length; g.press('left');
  check('the points stand in the box, and only a new press begins again', early === 'over' && held === 'over' && number === 1 && g.now.phase === 'play' && String(g.scores.at(-1)) === '0,false' && count(g) === 0);
  const beside = play(0, Array.from({ length: 6 }, () => (x, z) => x < 4 && z !== 2));
  check('a piece comes in beside the stack as long as there is room', beside.now.phase === 'play' && span(beside.now.piece, 2)[0] === 2 && play(2, Array.from({ length: 6 }, () => x => x < 3)).now.piece.x === 3);
  const m = play(0); m.set('points', 9998); m.press('space'); m.run(1); m.press('space'); m.run(1);
  check('the points stop at 9999', m.now.points === 9999 && m.scores.at(-1)[0] === 9999);
}

// 8. Plays by itself until somebody comes
{
  const times = [], games = []; let calls = 0;
  for (let n = 0; n < 4; n++) { const g = make(); for (let t = 0; t < 120 && g.now.phase === 'demo'; t += DT) { const t0 = performance.now(); g.frame(t, DT); times.push(performance.now() - t0); games[n] = [g.now.layers, g.now.count]; } calls += g.scores.length; }
  check('it plays by itself, clears layers and counts for nothing', games.every(([l]) => l >= 2) && !calls, `${games.map(([l, c]) => `${l} layers with ${c} pieces`).join(', ')} in two minutes`);
  check('any key begins', ['left', 'up', 'space', 'turn', 'tip'].every(k => { const g = make(); g.run(3); g.press(k); return g.now.phase === 'play' && g.now.count === 1 && String(g.scores) === '0,false'; }));
  times.sort((a, b) => a - b);
  check('fast enough for 30 pictures per second, thinking too', times[times.length * 0.998 | 0] < 25, `${times[times.length >> 1].toFixed(2)} ms in the middle, 998 of 1000 below ${times[times.length * 0.998 | 0].toFixed(1)} ms`);
}

// 9. A finger. eye() is the line of sight through a place in the box, from where somebody looks
const eye = (yaw, pitch, at, dist = 75) => { const from = [9.5 + Math.sin(yaw) * Math.cos(pitch) * dist, 9.5 - Math.sin(pitch) * dist, 9.5 - Math.cos(yaw) * Math.cos(pitch) * dist], way = at.map((v, i) => v - from[i]), long = Math.hypot(...way); return { from: from.map((v, i) => v + way[i] / long * (dist - 15)), to: from.map((v, i) => v + way[i] / long * (dist + 15)) }; };
{
  const seen = [], middle = g => [0, 1, 2].map(k => { const [a, b] = span(g.now.piece, k); return (a + b + 1) / 2 * (k === 1 ? TALL : WIDE) + (k === 1 ? TOP : 0); });
  const drag = (g, view, from, to, steps = 12) => { g.touch({ ...eye(...view, from), on: true, tap: false, swipe: '' }); g.run(0.15); for (let i = 1; i <= steps; i++) { g.touch({ ...eye(...view, from.map((v, k) => v + (to[k] - v) * i / steps)), on: true, tap: false, swipe: '' }); g.run(DT); } };
  const lift = (g, end = {}) => g.touch({ from: [0, 0, 0], to: [0, 0, 19], on: false, tap: false, swipe: '', ...end });
  for (const yaw of [0, 0.2, 0.8, -1.2, 2, 3.1]) for (const pitch of [0.35, 0.55, 1, 1.4]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]]) {
    const g = play(2), from = middle(g), { x, z } = g.now.piece; drag(g, [yaw, pitch], from, [from[0] + dx * WIDE, from[1], from[2] + dz * WIDE]); lift(g);
    if (g.now.piece.x - x !== dx || g.now.piece.z - z !== dz) seen.push(`yaw ${yaw} pitch ${pitch}: ${dx} ${dz} became ${g.now.piece.x - x} ${g.now.piece.z - z}`);
  }
  check('the piece stays under the finger, wherever one looks from', !seen.length, seen[0] ?? '24 places to look from, 5 directions');
  const flat = play(2); drag(flat, [0, 0.05], [9.5, 3, 9.5], [9.5, -3, 9.5]); check('looking from the front a finger that goes up pushes it away', flat.now.piece.z > 1 && flat.now.piece.x === 1);
  const tap = play(3), was = name(tap.now.piece.blocks); tap.touch({ ...eye(0.2, 0.55, [9, 9, 9]), on: true }); tap.run(0.1); lift(tap, { tap: true });
  check('a tap turns it and moves nothing', name(tap.now.piece.blocks) === name(WAYS.turn(KINDS[3].blocks, 2)) && name(tap.now.piece.blocks) !== was && tap.now.piece.x === 1 && tap.now.piece.z === 1);
  const d = play(3), shape = name(d.now.piece.blocks); drag(d, [0.2, 0.55], [9, 9, 9], [14, 9, 9]); lift(d, { tap: true });
  check('a drag is no tap', name(d.now.piece.blocks) === shape && d.now.piece.x === 2);
  const w = play(2), v = [0.2, 0.55]; drag(w, v, [9, 3, 9], [27, 3, 9]); const right = w.now.piece.x; w.touch({ ...eye(...v, [22, 3, 9]), on: true }); w.run(DT);
  check('at the wall the way back begins at once', right === 3 && w.now.piece.x === 2);
  const s = play(2), home = { x: s.now.piece.x, z: s.now.piece.z }; s.touch({ ...eye(...v, [9, 3, 9]), on: true }); for (let i = 1; i < 8; i++) { s.touch({ ...eye(...v, [9 + i * 0.3, 3, 9 - i * 1.4]), on: true }); s.run(DT); }
  const slid = s.now.piece.z; lift(s, { swipe: 'down' }); s.run(0.6);
  check('a swipe down drops it straight, whatever it did on the way', slid !== home.z && count(s) === 4 && s.now.stack[5][home.x + home.z * SIZE] !== null, `it had gone ${home.z - slid} blocks to the front`);
  const others = ['up', 'left', 'right', ''].map(swipe => { const g = play(2); g.touch({ ...eye(...v, [9, 3, 9]), on: true }); g.run(DT); lift(g, { swipe }); g.run(0.6); return count(g); });
  check('other swipes drop nothing', String(others) === '0,0,0,0');
  const n = play(2); drag(n, v, [9, 3, 9], [9, 3, 9]); n.press('space'); n.run(0.6); const { x: mid, id } = n.now.piece; drag(n, v, [9, 3, 9], [9 + WIDE * 2, 3, 9]);
  check('a finger that stays down has the next piece', id === 3 && n.now.piece.x > mid);
  const two = make(); two.run(1); two.touch({ ...eye(...v, [9, 9, 9]), on: true }); two.run(0.15); lift(two); const calm = two.now.phase; two.touch({ ...eye(...v, [9, 9, 9]), on: true }); two.run(0.1); lift(two, { tap: true });
  const long = make(); long.run(1); long.touch({ ...eye(...v, [9, 9, 9]), on: true }); long.run(0.4);
  check('a tap or a finger that stays begins a game, two fingers that turn the view do not', calm === 'demo' && two.now.phase === 'play' && long.now.phase === 'play');
}

// 10. What the eyes get
const LINEAR = 2.2, BRIGHT = 0.8, shine = (light, o) => 0.2126 * (BRIGHT * light[o]) ** LINEAR + 0.7152 * (BRIGHT * light[o + 1]) ** LINEAR + 0.0722 * (BRIGHT * light[o + 2]) ** LINEAR; // as in engine.js
{
  // A flash is a change of a tenth of the full brightness and back. More than three per second on a quarter of the picture could cause a seizure (WCAG 2.3.1). Seen from the front and from above
  let worst = 0, share = [], full = 0;
  for (let n = 0; n < 5; n++) {
    let most = 0; const game = make(), sides = [0, 1].map(() => ({ low: new Float32Array(400).fill(9), high: new Float32Array(400).fill(-9), way: new Int8Array(400), turns: Array.from({ length: 400 }, () => []) }));
    if (n) game.start(true); // the first one plays by itself, the others get ten wild presses per second: back and forth, turned all the time, or everything is dropped at once, or three layers are full every two seconds
    for (let t = 0, i = 0; t < 40; t += DT, i++) {
      if (n === 1 && i % 3 === 0) game.press(i % 2 ? 'up' : 'down');
      if (n === 2 && i % 3 === 0) game.press(i % 2 ? 'turn' : 'tip');
      if (n === 3 && i % 5 === 0) game.press('space');
      if (n === 4 && i % 60 === 0 && game.now.phase === 'play' && game.now.piece) { well(game, [1, 2, 3].map(() => (x, z) => x !== 2 || z !== 2)); Object.assign(game.now.piece, { kind: 0, blocks: [[0, 0, 0], [0, 1, 0], [0, 2, 0]], x: 2, y: 0, z: 2 }); game.press('space'); full++; }
      if (n && game.now.phase === 'over' && game.now.since > 1.6) game.press('left');
      game.frame(t, DT);
      sides.forEach(({ low, high, way, turns }, side) => {
        for (let p = 0; p < 400; p++) {
          let v = 0; for (let k = 0; k < 20; k++) v += shine(game.light, (side ? p % 20 + k * 20 + Math.floor(p / 20) * 400 : p + k * 400) * 3);
          v = Math.min(1, v); low[p] = Math.min(low[p], v); high[p] = Math.max(high[p], v);
          if (way[p] >= 0 && high[p] - v >= 0.1) { way[p] = -1; low[p] = v; turns[p].push(t); } else if (way[p] <= 0 && v - low[p] >= 0.1) { way[p] = 1; high[p] = v; turns[p].push(t); }
          while (turns[p][0] < t - 1) turns[p].shift();
        }
        most = Math.max(most, turns.filter(list => list.length > 6).length / 400);
      });
    }
    share.push(most); worst = Math.max(worst, most);
  }
  check('no flicker, also with wild keys', worst < 0.25 && full > 15, `by itself, back and forth, turned, dropped, full layers: at most ${share.map(v => (v * 100).toFixed(1)).join(', ')} % of the picture flash more than three times in a second, 25 % would be too much`);

  // At eye level only this tells how deep the piece is: its slice of the stack shines, and marks on the edges
  const ratios = [], marks = [];
  for (let z = 0; z < 4; z++) {
    const g = play(2, [0, 1, 2].map(() => () => true)); g.now.stack[3][0] = g.now.stack[4][0] = g.now.stack[5][0] = null; for (let i = 0; i < 6; i++) g.press('down'); for (let i = 0; i < z; i++) g.press('up'); g.run(0.5);
    const slice = k => { let v = 0; for (let y = TOP + 9; y < 19; y++) for (let x = 4; x < 19; x++) for (let c = 0; c < 3; c++) v += shine(g.light, (x + y * 20 + (k * WIDE + c) * 400) * 3); return v; };
    const all = [0, 1, 2, 3, 4].map(slice), near = k => k === z || k === z + 1; ratios.push(Math.min(...all.filter((_, k) => near(k))) / Math.max(...all.filter((_, k) => !near(k))));
    marks.push([0, 18].every(x => [0, 19].every(y => [0, 1, 2, 3, 4].every(k => (shine(g.light, (x + y * 20 + (k * WIDE + 1) * 400) * 3) > 0.1) === near(k)))));
  }
  check('from the front one sees how deep the piece is', Math.min(...ratios) > 2 && marks.every(Boolean), `its slice is ${Math.min(...ratios).toFixed(1)} times as bright as the others, and there are marks on four edges`);
  const g = play(4, [(x, z) => x < 2]); g.run(0.3); const bright = [...g.now.piece.blocks].every(([a, b, c]) => shine(g.light, ((g.now.piece.x + a) * WIDE + (TOP + g.now.piece.y + b * TALL) * 20 + (g.now.piece.z + c) * WIDE * 400) * 3) > 0.05);
  check('the piece has its full colour', bright);

  // colours as people see them who have no red, no green or no blue cones (Machado, Oliveira and Fernandes 2009), distance in CIELAB
  const EYES = { 'all cones': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 'no red': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    'no green': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]], 'no blue': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]] };
  const tints = [...new Map(KINDS.map(k => [String(k.tint), k.tint])).values(), [0.6, 0.6, 0.6]], found = [];
  for (const [who, m] of Object.entries(EYES)) {
    const lab = c => {
      const [r, g, b] = m.map(row => Math.min(1, Math.max(0, row.reduce((sum, v, i) => sum + v * c[i] ** LINEAR, 0)))), f = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
      const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map(f);
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const list = tints.map(lab); found.push([who, Math.min(...list.flatMap((a, i) => list.slice(0, i).map(b => Math.hypot(...a.map((v, k) => v - b[k])))))]);
  }
  check('colour blind people can tell the eight colours and the outline apart', tints.length === 9 && found.every(([, v]) => v > 20), `${found.map(([who, v]) => `${who} ${v.toFixed(0)}`).join(', ')} (the closest two, 2 is just visible)`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
